# AI 3D Motion Director — Blender 장면 복원 + 그래픽 업그레이드 + 렌더
# -----------------------------------------------------------------------------
# blender -b --factory-startup -P ai3d_build.py -- --project <프로젝트> [옵션]
#   --quality draft|semi        draft=빠른 확인(EEVEE 저샘플), semi=EEVEE 고품질 (엔진은 EEVEE 만 쓴다)
#   --mode upgrade|restore      restore=Three.js 모습 그대로 복원(이전 검증용), upgrade=재질·조명·렌더 업그레이드
#   --frames all|ref|0,10,20    렌더할 프레임 (ref=manifest.referenceFrames)
#   --scale 100                 해상도 % (25~200)
#   --samples N                 EEVEE TAA 샘플 수
#   --exposure EV               노출 보정(자동 보정값을 node 스크립트가 넘긴다)
#   --view "ACES 1.3"           색 변환(기본 ACES 1.3 = Three.js ACESFilmic 과 같은 계열)
#   --out <폴더>                프레임 PNG 출력 폴더
#   --save <파일.blend>         .blend 저장 경로
#   --no-render                 장면만 만들고 저장
#   --no-form                   형태 다듬기 끄기(스타일별 표면·미세 디테일·흩뿌림 — ai3d_form.py, references/form-refinement.md)
# 좌표 변환: Three.js(Y-up) → Blender(Z-up)  (x, y, z) → (x, -z, y)
# 세부 규칙: references/blender-transfer.md
# -----------------------------------------------------------------------------
import bpy, sys, os, json, math, time, argparse
from mathutils import Matrix, Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ai3d_presets as presets  # noqa: E402
import ai3d_form as form  # noqa: E402
import ai3d_realism as realism
import ai3d_shinkai as shinkai  # noqa: E402

C = Matrix.Rotation(math.radians(90.0), 4, 'X')  # Three.js 월드 → Blender 월드
# 조명 단위 환산(Three.js 물리 단위 → Blender). 데모 장면으로 보정한 값: references/blender-transfer.md §조명
K_SUN = 1.0                # DirectionalLight intensity(lux 유사) → Sun strength(W/m²)
K_POINT = 4 * math.pi      # Point/Spot intensity(cd) → watt  (P = 4π·I)
K_EMISSION = 1.0           # emissiveIntensity → Emission Strength
THREE_ACES_EV = math.log2(1 / 0.6)
EXPORT_DIR = ''  # Three.js ACESFilmic 은 노출에 1/0.6 을 곱한다


def log(kind, msg):
    print(f"[{kind}] {msg}", flush=True)


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--project', required=True)
    p.add_argument('--quality', default='semi', choices=['draft', 'semi'])
    p.add_argument('--mode', default='upgrade', choices=['upgrade', 'restore'])
    p.add_argument('--frames', default='all')
    p.add_argument('--scale', type=int, default=100)
    p.add_argument('--samples', type=int, default=0)
    p.add_argument('--exposure', type=float, default=0.0)
    p.add_argument('--view', default='ACES 1.3')
    p.add_argument('--out', default='')
    p.add_argument('--save', default='')
    p.add_argument('--no-render', action='store_true')
    p.add_argument('--no-form', action='store_true')  # 형태 다듬기 끄기(비교용·문제 때)
    p.add_argument('--summary', default='')
    return p.parse_args(argv)


# ----------------------------------------------------------------------- 변환
def conv_loc(v):
    return Vector((v[0], -v[2], v[1]))


def conv_quat(q):  # q = (w, x, y, z) Three.js
    return Quaternion((q[0], q[1], -q[3], q[2]))


def conv_scale(s):
    return Vector((s[0], s[2], s[1]))


def conv_dir(d):
    return Vector((d[0], -d[2], d[1]))


def three_matrix(elems, i=0):
    e = elems[i * 16:(i + 1) * 16]  # column-major
    return Matrix(((e[0], e[4], e[8], e[12]), (e[1], e[5], e[9], e[13]), (e[2], e[6], e[10], e[14]), (e[3], e[7], e[11], e[15])))


def channel(rec, key, width, frame):
    v = rec.get(key)
    if v is None:
        return None
    if isinstance(v, dict):
        return v['const']
    return v[frame * width:(frame + 1) * width]


def is_const(rec, key):
    v = rec.get(key)
    return v is None or isinstance(v, dict)


def list_value(v, frame):
    if isinstance(v, dict):
        return v['const']
    return v[frame]


def srgb_hex_to_linear(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


# ----------------------------------------------------------------------- 장면
def reset_scene(meta, args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = int(round(meta['exportFps']))
    sc.render.fps_base = 1.0
    sc.frame_start = 0
    sc.frame_end = meta['frames_export'] - 1
    sc.render.resolution_x = meta['width']
    sc.render.resolution_y = meta['height']
    sc.render.resolution_percentage = max(10, min(200, args.scale))
    sc.unit_settings.system = 'METRIC'
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    return sc


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path, import_shading='NORMALS', merge_vertices=False, import_pack_images=True)
    created = [o for o in bpy.data.objects if o not in before]
    return created


def apply_node_channels(ch, report):
    nodes = ch['nodes']
    frames = ch['frames']
    missing = []
    animated = 0
    for name, rec in nodes.items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            missing.append(name)
            continue
        obj.rotation_mode = 'QUATERNION'
        any_anim = False
        for key, width, conv, prop in (('loc', 3, conv_loc, 'location'), ('quat', 4, conv_quat, 'rotation_quaternion'), ('scale', 3, conv_scale, 'scale')):
            if key not in rec:
                continue
            if is_const(rec, key):
                setattr(obj, prop, conv(rec[key]['const']))
                continue
            any_anim = True
            prev = None
            for f in range(frames):
                val = conv(channel(rec, key, width, f))
                if key == 'quat' and prev is not None and prev.dot(val) < 0:
                    val.negate()
                setattr(obj, prop, val)
                obj.keyframe_insert(prop, frame=f)
                prev = val
        vis = rec.get('vis')
        if vis is not None:
            if isinstance(vis, dict):
                hidden = vis['const'][0] < 0.5
                obj.hide_render = hidden
                obj.hide_viewport = hidden
            else:
                any_anim = True
                last = None
                for f in range(frames):
                    h = vis[f] < 0.5
                    if h != last or f == frames - 1:
                        obj.hide_render = h
                        obj.hide_viewport = h
                        obj.keyframe_insert('hide_render', frame=f)
                        obj.keyframe_insert('hide_viewport', frame=f)
                        last = h
        animated += 1 if any_anim else 0
    report['nodes_total'] = len(nodes)
    report['nodes_missing'] = missing
    report['nodes_animated'] = animated


def setup_materials(ch, manifest, report, mode):
    """재질 값 노드(ai3d_*)를 만들어 BSDF 에 연결하고, 프레임 채널을 키프레임한다."""
    frames = ch['frames']
    mats = ch['materials']
    info = manifest.get('materials', {})
    done, missing = [], []
    for name, rec in mats.items():
        m = bpy.data.materials.get(name)
        if m is None:
            missing.append(name)
            continue
        params = presets.ensure_param_nodes(m, rec, info.get(name, {}))
        if params is None:
            missing.append(name + '(BSDF 없음)')
            continue
        # 키프레임: 값이 바뀌는 채널만
        for prop, node in params.items():
            v = rec.get(prop)
            if v is None or isinstance(v, dict):
                continue
            for f in range(frames):
                presets.set_param(node, prop, v[f])
                node.outputs[0].keyframe_insert('default_value', frame=f)
        if mode == 'upgrade':
            preset = (info.get(name, {}).get('upgrade') or {}).get('material')
            presets.upgrade_material(m, preset, info.get(name, {}), params)
        done.append(name)
    report['materials'] = done
    report['materials_missing'] = missing


def object_upgrades(manifest, report, mode):
    """manifest.objects[].upgrade 의 형상 힌트(bevel, subdivide, smooth, role, material)를 적용한다."""
    applied = []
    for o in manifest['objects']:
        up = o.get('upgrade') or {}
        obj = bpy.data.objects.get(o['id'])
        if obj is None:
            continue
        if up.get('role') == 'ground':
            presets.setup_ground(obj, up, mode, manifest)
            applied.append(f"{o['id']}: 바닥")
            continue
        # 움직임 재현(연출 보존이므로 복원·업그레이드 모두): 정점 셰이더 물결, 흐르는 텍스처
        if up.get('waves') and obj.type == 'MESH':
            presets.add_wave_nodes(obj, up['waves'])
            applied.append(f"{o['id']}: 물결 재현(지오메트리 노드, 같은 식)")
        if isinstance(up.get('flow'), dict) and obj.type == 'MESH':
            n = presets.animate_uv_flow(obj, up['flow'], manifest['frames'], manifest['fps'])
            applied.append(f"{o['id']}: 흐름 재현(텍스처 {n}개)")
        if mode == 'upgrade' and up.get('role') in ('water', 'river') and obj.type == 'MESH':
            presets.upgrade_water_surface(obj, up['role'])
            if up['role'] == 'water' and not bpy.data.objects.get('ai3d_seabed'):
                presets.add_seabed()
        if mode != 'upgrade':
            continue
        if up.get('material') and obj.type == 'MESH':
            # 오브젝트 단위 재질 프리셋 지정(재질 쪽 힌트보다 우선) — 그 오브젝트 자신의 재질에만
            for t in [obj]:
                for slot in t.material_slots:
                    if slot.material:
                        presets.upgrade_material(slot.material, up['material'], manifest['materials'].get(slot.material.name, {}), presets.find_params(slot.material), force=True)
        for t in ([obj] if obj.type == 'MESH' else []):
            if up.get('bevel'):
                presets.add_bevel(t, up['bevel'])
            if up.get('subdivide'):
                presets.add_subsurf(t, int(up['subdivide']))
        if up:
            applied.append(f"{o['id']}: {', '.join(k for k in up.keys())}")
    report['object_upgrades'] = applied


def setup_camera(ch, meta, args, report):
    cd = bpy.data.cameras.new('DirectorCamera')
    cam = bpy.data.objects.new('DirectorCamera', cd)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    cd.sensor_fit = 'VERTICAL'
    cd.sensor_height = (meta.get('camera') or {}).get('sensorHeightMm', 24.0)
    cd.sensor_width = cd.sensor_height * meta['width'] / meta['height']
    cd.clip_start = max(0.01, ch['camera']['near'])
    cd.clip_end = ch['camera']['far']
    cam.rotation_mode = 'QUATERNION'
    frames = ch['frames']
    mw = ch['camera']['matrixWorld']
    fov = ch['camera']['fov']
    focus = ch['camera']['focus']
    prev = None
    # 직교(아이소메트릭): Three OrthographicCamera 의 보이는 세로 높이 = ortho_scale (sensor_fit VERTICAL 이라 세로 기준)
    ortho = ch['camera'].get('type') == 'ortho'
    oh = ch['camera'].get('orthoHeight', {'const': 0})
    if ortho:
        cd.type = 'ORTHO'
    oh_anim = ortho and not isinstance(oh, dict)
    # 피사계 심도: Three 미리보기와 같은 조리개(f-stop)·초점 거리. 복원·업그레이드 모두(연출의 일부)
    fstop = ch['camera'].get('fstop')
    if fstop and not ortho:
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = float(fstop)
        cd.dof.aperture_blades = 7
    lens_anim = not ortho and not isinstance(fov, dict)
    for f in range(frames):
        M = C @ three_matrix(mw, f)
        loc, rot, _ = M.decompose()
        if prev is not None and prev.dot(rot) < 0:
            rot.negate()
        prev = rot
        cam.location = loc
        cam.rotation_quaternion = rot
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_quaternion', frame=f)
        if ortho:
            cd.ortho_scale = list_value(oh, f)
            if oh_anim or f == 0:
                cd.keyframe_insert('ortho_scale', frame=f)
        else:
            fv = list_value(fov, f)
            cd.lens = (cd.sensor_height / 2) / math.tan(math.radians(fv) / 2)
            if lens_anim or f == 0:
                cd.keyframe_insert('lens', frame=f)
        cd.dof.focus_distance = list_value(focus, f)
        if not isinstance(focus, dict):
            cd.dof.keyframe_insert('focus_distance', frame=f)
    report['camera'] = {'frames': frames, 'type': 'ORTHO' if ortho else 'PERSP', 'fov_animated': lens_anim, 'ortho_animated': oh_anim,
                        'dof_fstop': float(fstop) if fstop and not ortho else None}
    return cam


def setup_lights(ch, manifest, mode, report):
    frames = ch['frames']
    made = []
    ambient = Vector((0, 0, 0))
    for lid, rec in ch['lights'].items():
        t = rec['type']
        if t in ('AmbientLight', 'HemisphereLight'):
            col = channel(rec, 'color', 3, 0) or [1, 1, 1]
            inten = channel(rec, 'intensity', 1, 0)[0]
            ambient += Vector(col) * inten
            made.append(f"{lid}: 월드 환경광으로 흡수")
            continue
        kind = {'DirectionalLight': 'SUN', 'SpotLight': 'SPOT', 'PointLight': 'POINT', 'RectAreaLight': 'AREA'}.get(t)
        if not kind:
            made.append(f"{lid}: 지원하지 않는 조명({t})")
            continue
        ld = bpy.data.lights.new(lid, kind)
        lo = bpy.data.objects.new(lid, ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.rotation_mode = 'QUATERNION'
        animated = [k for k in ('pos', 'dir', 'color', 'intensity') if not is_const(rec, k)]
        cast = next((l.get('castShadow') for l in manifest.get('lights', []) if l['id'] == lid), True)
        hint = next((l.get('upgrade') or {} for l in manifest.get('lights', []) if l['id'] == lid), {})
        ld.use_shadow = bool(hint.get('shadow', True)) if mode == 'upgrade' else bool(cast)
        ex = rec.get('extra', {})
        if kind == 'SUN':
            ld.angle = math.radians(2.0 if mode == 'restore' else 4.0)
        if kind in ('POINT', 'SPOT'):
            ld.shadow_soft_size = 0.05 if mode == 'restore' else 0.25
        if kind == 'AREA':
            ld.shape = 'RECTANGLE'
            ld.size, ld.size_y = ex.get('width', 1), ex.get('height', 1)
        for f in range(frames if animated else 1):
            pos = channel(rec, 'pos', 3, f)
            lo.location = conv_loc(pos)
            d = channel(rec, 'dir', 3, f)
            if d:
                lo.rotation_quaternion = conv_dir(d).to_track_quat('-Z', 'Y')
            elif kind == 'AREA' and ex.get('quat'):
                q = ex['quat'][f * 4:(f + 1) * 4] if len(ex['quat']) > 4 else ex['quat'][:4]
                lo.rotation_quaternion = (C @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4()).to_quaternion()
            col = channel(rec, 'color', 3, f)
            ld.color = col
            inten = channel(rec, 'intensity', 1, f)[0]
            ld.energy = inten * (K_SUN if kind == 'SUN' else K_POINT if kind in ('POINT', 'SPOT') else 1.0)
            if kind == 'SPOT':
                ld.spot_size = 2 * list_value(ex.get('angle', {'const': math.pi / 4}), f)
                a = list_value(ex.get('angle', {'const': math.pi / 4}), f)
                pen = list_value(ex.get('penumbra', {'const': 0.3}), f)
                # Three.js penumbra(각도 비율) → Blender spot_blend(cos 범위 비율)
                ld.spot_blend = max(0.0, min(1.0, (math.cos(a * (1 - pen)) - math.cos(a)) / max(1e-6, 1 - math.cos(a))))
            if animated:
                for k in animated:
                    if k == 'pos':
                        lo.keyframe_insert('location', frame=f)
                    elif k == 'dir':
                        lo.keyframe_insert('rotation_quaternion', frame=f)
                    elif k == 'color':
                        ld.keyframe_insert('color', frame=f)
                    elif k == 'intensity':
                        ld.keyframe_insert('energy', frame=f)
        made.append(f"{lid}: {t}→{kind}" + (f" (애니메이션: {', '.join(animated)})" if animated else ''))
    report['lights'] = made
    return ambient


def setup_world(manifest, ambient, mode, quality):
    look = manifest.get('look', {})
    env = look.get('environment', 'studio-dark')
    bg = srgb_hex_to_linear(manifest.get('background', '#101318'))
    env_int = look.get('envIntensity', 0.5)
    w = bpy.data.worlds.new('DirectorWorld')
    bpy.context.scene.world = w
    env_map = look.get('environmentMap')
    env_path = os.path.join(EXPORT_DIR, env_map) if env_map else None
    presets.build_world(w, env, bg, env_int, ambient, mode, quality, env_path if env_path and os.path.exists(env_path) else None,
                        sky_camera=bool(look.get('skyCamera')))


def setup_render(sc, args, manifest):
    q = args.quality
    view = args.view
    try:
        sc.view_settings.view_transform = view
    except TypeError:
        sc.view_settings.view_transform = 'AgX'
    ev = args.exposure + (THREE_ACES_EV if view.startswith('ACES') else 0.0) + math.log2(max(1e-3, manifest.get('exposure', 1.0)))
    sc.view_settings.exposure = ev
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.film_transparent = False
    sc.render.use_persistent_data = True
    device = 'GPU'  # EEVEE 는 항상 그래픽 카드로 그린다
    sc.render.engine = 'BLENDER_EEVEE'
    e = sc.eevee
    e.taa_render_samples = args.samples or (16 if q == 'draft' else 32)  # 2026-11-20: 96 은 큰 밤 장면에서 30초/프레임, 32 로 충분(rain-alley-v2 검증)
    e.use_raytracing = True  # 유리 굴절·반사에 필요(빠른 확인도 켠다)
    e.use_shadows = True
    # 그림자 메모리: 기본 512MB 는 그림자 조명이 많으면(2026-11-20 rain-alley-v2: 24개) "Shadow buffer full" 로 일부 그림자가 조용히 빠진다
    n_sh = sum(1 for o in sc.objects if o.type == 'LIGHT' and o.data.use_shadow)
    pool = '512' if n_sh <= 8 else ('1024' if n_sh <= 20 else '2048')
    try:
        e.shadow_pool_size = pool
    except Exception:
        pass
    e.shadow_ray_count = 1 if q == 'draft' else 3
    e.shadow_step_count = 6 if q == 'draft' else 12
    e.use_fast_gi = q == 'semi'
    e.ray_tracing_method = 'SCREEN'
    e.ray_tracing_options.resolution_scale = '1' if q == 'semi' else '2'
    if q == 'semi':
        e.ray_tracing_options.trace_max_roughness = 0.6
        e.fast_gi_method = 'GLOBAL_ILLUMINATION'
    sc.render.use_motion_blur = q == 'semi' and args.mode == 'upgrade'
    e.motion_blur_steps = 4
    # 스타일별 셔터: 애니메이션풍은 외곽선이 뭉개지지 않게 아주 짧게, 도식(아이소메트릭)·모형은 짧게, 세미리얼은 영화 셔터에 가깝게
    sc.render.motion_blur_shutter = {'toon': 0.08, 'iso': 0.15, 'miniature': 0.25}.get(manifest.get('style') or 'semi', 0.35)
    if args.mode == 'upgrade' and q != 'draft':
        presets.setup_compositor(sc, bloom=True)
    compensate_background(sc, manifest)
    return device


def aces_fit_inverse(y):
    # Three.js RRTAndODTFit 의 역함수(채널별 근사): a/b = y 를 v 에 대해 푼 양의 근
    y = min(max(y, 0.0), 0.98)
    A = 1 - 0.983729 * y
    B = 0.0245786 - 0.432951 * y
    Cc = -(0.000090537 + 0.238081 * y)
    return (-B + math.sqrt(B * B - 4 * A * Cc)) / (2 * A)


def compensate_background(sc, manifest):
    # Three.js 는 scene.background 색을 톤매핑 없이 그대로 칠한다. Blender 는 카메라 배경도 색 변환을 거치므로
    # 화면에 같은 sRGB 값이 나오도록 역톤매핑한 값을 카메라 배경에 넣는다.
    w = sc.world
    if w is None or not w.use_nodes:
        return
    target = srgb_hex_to_linear(manifest.get('background', '#101318'))
    gain = 2 ** sc.view_settings.exposure
    # 밝은 원색 배경(예: 하늘색 #9edcff)은 한 채널이 1 에 가까워 역변환이 잘리며 색상이 틀어진다 →
    # 가장 밝은 채널이 0.92 를 넘으면 비율을 유지한 채 낮춰 색상(hue)을 지킨다(조금 어두워지는 대신 색이 같다)
    mx = max(target)
    if mx > 0.92:
        target = [t * 0.92 / mx for t in target]
    if sc.view_settings.view_transform.startswith('ACES'):
        col = [aces_fit_inverse(t) / gain for t in target]
    else:
        col = [t / gain for t in target]
    for n in w.node_tree.nodes:
        if n.type == 'BACKGROUND' and n.location.y > 100 and not n.inputs['Color'].is_linked:  # 카메라용 배경 노드(하늘 HDR 이 연결됐으면 그대로)
            n.inputs['Color'].default_value = (*col, 1.0)


def project_reference(manifest, frames, sc):
    """Three.js Box3.setFromObject(..., true)와 같이 실제 월드 정점의 최솟값·최댓값을 쓴다."""
    import numpy as np
    W, H = manifest['width'], manifest['height']
    ids = manifest.get('trackedIds', [o['id'] for o in manifest['objects'] if o.get('important') or o.get('track')])
    out = {i: {} for i in ids}
    cam = sc.camera
    deps = bpy.context.evaluated_depsgraph_get()
    for f in frames:
        sc.frame_set(f)
        deps = bpy.context.evaluated_depsgraph_get()
        for i in ids:
            obj = bpy.data.objects.get(i)
            if obj is None:
                out[i][f] = None
                continue
            pts = []
            for o in [obj] + list(obj.children_recursive):
                if o.type != 'MESH' or o.hide_render:
                    continue
                ev = o.evaluated_get(deps)
                # 로컬 경계상자만 회전하면 비대칭 물체의 중심이 어긋난다.
                vertices = ev.data.vertices
                if not len(vertices):
                    continue
                coords = np.empty(len(vertices) * 3, dtype=np.float32)
                vertices.foreach_get("co", coords)
                matrix = np.asarray(ev.matrix_world, dtype=np.float32)
                world = coords.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]
                pts.extend((Vector(world.min(axis=0)), Vector(world.max(axis=0))))
            if not pts:
                out[i][f] = None
                continue
            mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
            mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
            corners = [Vector((mx.x if k & 1 else mn.x, mx.y if k & 2 else mn.y, mx.z if k & 4 else mn.z)) for k in range(8)]
            sp = [world_to_camera_view(sc, cam, c) for c in corners]
            cc = world_to_camera_view(sc, cam, (mn + mx) / 2)
            xs = [p.x * W for p in sp]
            ys = [(1 - p.y) * H for p in sp]
            out[i][f] = {'cx': round(cc.x * W, 2), 'cy': round((1 - cc.y) * H, 2), 'behind': cc.z < 0,
                         'x0': round(min(xs), 1), 'y0': round(min(ys), 1), 'x1': round(max(xs), 1), 'y1': round(max(ys), 1)}
    return out


def main():
    args = parse()
    t_start = time.time()
    proj = os.path.abspath(args.project)
    exp = os.path.join(proj, 'export')
    global EXPORT_DIR
    EXPORT_DIR = exp
    with open(os.path.join(exp, 'manifest.json'), encoding='utf-8') as fp:
        manifest = json.load(fp)
    with open(os.path.join(exp, 'channels.json'), encoding='utf-8') as fp:
        ch = json.load(fp)
    manifest['exportFps'] = ch['fps']
    manifest['frames_export'] = ch['frames']
    report = {'quality': args.quality, 'mode': args.mode, 'warnings': []}

    sc = reset_scene(manifest, args)
    created = import_glb(os.path.join(exp, 'scene.glb'))
    report['imported_objects'] = len(created)
    log('진행', f"GLB 가져옴: 오브젝트 {len(created)}개")
    apply_node_channels(ch, report)
    log('진행', f"애니메이션 채널 적용: 노드 {report['nodes_total']}개 중 움직이는 것 {report['nodes_animated']}개, 누락 {len(report['nodes_missing'])}개")
    setup_materials(ch, manifest, report, args.mode)
    object_upgrades(manifest, report, args.mode)
    setup_camera(ch, manifest, args, report)
    ambient = setup_lights(ch, manifest, args.mode, report)
    setup_world(manifest, ambient, args.mode, args.quality)
    if args.mode == 'upgrade':
        presets.add_studio_softboxes(manifest, ch, args.quality)
    # 스타일(references/styles.md): toon = 계단 음영 + 외곽선. 외곽선은 연출의 일부라 복원 모드에도 넣는다.
    style = manifest.get('style') or manifest.get('look', {}).get('style') or 'semi'
    report['style'] = style
    # 형태 다듬기(references/form-refinement.md): 스타일다운 표면·미세 디테일·흩뿌림. 스타일 처리(toon 음영·외곽선)보다 먼저.
    t_form = time.time()
    # 일본 애니메이션풍(anime) = 실사 형태·재질·사실감 보강을 그대로 하고, 렌더 설정 뒤에 하늘·풀밭·색·공기 마감(ai3d_shinkai)을 얹는다
    real = 'semi' if style in ('anime', 'photoreal') else style
    report['form_applied'] = form.apply_form(manifest, real, args.mode, ch['frames'], proj, enabled=not args.no_form)
    report['form_seconds'] = round(time.time() - t_form, 2)
    # 사실감 보강(references/realism.md): 바깥 장면의 인공물 풍화·부피 구름·능선 산·풀 바람(뿌리 기준) + 튐/단색 재질 검사
    if args.mode == 'upgrade' and real == 'semi' and not args.no_form:
        report['realism'] = realism.apply_scene(manifest, args.quality, form.family_map(manifest),
                                              'outdoor' if style == 'anime' and form.setting_of(manifest) == 'studio' else form.setting_of(manifest), ch['frames'])
        for d in report['realism'].get('drift_problems', []):
            report['warnings'].append(f"인스턴스 뿌리가 움직입니다(튐): {d[0]} 최대 {d[2]}cm")
        for mn, frac in report['realism'].get('flat_materials', {}).items():
            report['warnings'].append(f"단색 재질(화면 {frac * 100:.0f}%): {mn} — 역할·프리셋을 붙이거나 이름을 알아보게")
        log('진행', f"사실감 보강: {', '.join(k for k in report['realism'] if report['realism'][k])}")
    report['style_applied'] = presets.apply_style(style, manifest, args.quality, args.mode)
    # 3D 카툰 + 비: 실사 보강(젖은 길)을 건너뛰므로 카툰식 젖은 바닥을 따로 얹는다(2026-11-20)
    if args.mode == 'upgrade' and style == 'toon' and ((manifest.get('look') or {}).get('weather') or '') == 'rain':
        report['toon_wet'] = realism.toon_wet_surfaces(manifest, puddle=float((manifest.get('look') or {}).get('puddle', 0.45)))
        log('진행', f"카툰 젖은 바닥: {report['toon_wet']}")
    device = setup_render(sc, args, manifest)
    if args.mode == 'upgrade' and style == 'anime':
        report['anime'] = shinkai.apply(manifest, args.quality, ch['frames'])
    report['device'] = device
    report['engine'] = sc.render.engine
    report['view'] = sc.view_settings.view_transform
    report['exposure'] = sc.view_settings.exposure
    report['fx_layers'] = manifest.get('layerDirs', {})
    for w in manifest.get('warnings', []):
        report['warnings'].append(w)

    if args.save:
        os.makedirs(os.path.dirname(os.path.abspath(args.save)), exist_ok=True)
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.save), compress=True)
        log('진행', f"저장: {args.save}")

    if args.frames == 'all':
        frames = list(range(ch['frames']))
    elif args.frames == 'ref':
        frames = manifest.get('referenceFrames', [0])
    else:
        frames = [int(x) for x in args.frames.split(',') if x.strip()]
    report['frames'] = frames
    ref = manifest.get('referenceFrames', [])
    report['projections'] = project_reference(manifest, ref, sc)

    if not args.no_render:
        out = os.path.abspath(args.out or os.path.join(proj, 'blender', f'render_{args.quality}'))
        os.makedirs(out, exist_ok=True)
        t0 = time.time()
        cuts = {b['frame'] for b in manifest.get('review', {}).get('beats', []) if b.get('cut')}
        blur = sc.render.use_motion_blur
        for n, f in enumerate(frames):
            sc.frame_set(f)
            # 컷 경계 양쪽에서 카메라가 중간 공간을 가로지르는 잔상을 없앤다.
            sc.render.use_motion_blur = blur and f not in cuts and f + 1 not in cuts
            sc.render.filepath = os.path.join(out, f'{f:05d}.png')
            bpy.ops.render.render(write_still=True)
            el = time.time() - t0
            log('진행', f"렌더 {n + 1}/{len(frames)} (프레임 {f}) · 경과 {el:.1f}s · 프레임당 {el / (n + 1):.2f}s")
        report['render_seconds'] = round(time.time() - t0, 2)
        report['seconds_per_frame'] = round((time.time() - t0) / max(1, len(frames)), 3)
        report['out'] = out
        # 핵심 순간과 장면 경계까지 확인한다. 의도된 단색 연출은 시트에서 최종 판정한다.
        if args.mode == 'upgrade' and style == 'anime' and frames:
            mid = frames[len(frames) // 2]
            limit = 0.6 if (manifest.get('anime') or {}).get('time') == 'night' else 0.75
            report['anime_grades'] = {}
            for frame in sorted(set(frames).intersection(ref) | {mid}):
                ga = shinkai.grade_audit(os.path.join(out, f'{frame:05d}.png'), limit)
                report['anime_grades'][frame] = ga
                if ga.get('error'):
                    report['warnings'].append(f"색 측정 불가 (프레임 {frame}): {ga['error']}")
                elif ga.get('warn'):
                    report['warnings'].append(f"애니풍 색 쏠림 (프레임 {frame}) — {ga['top_hue_deg']}°가 유채색 화소의 {ga['share']:.0%}")
            report['anime_grade'] = report['anime_grades'][mid]
    report['total_seconds'] = round(time.time() - t_start, 2)
    summary = args.summary or os.path.join(proj, 'blender', f'summary_{args.quality}.json')
    os.makedirs(os.path.dirname(summary), exist_ok=True)
    with open(summary, 'w', encoding='utf-8') as fp:
        json.dump(report, fp, ensure_ascii=False, indent=1)
    log('완료', f"요약: {summary}")


if __name__ == '__main__':
    main()
