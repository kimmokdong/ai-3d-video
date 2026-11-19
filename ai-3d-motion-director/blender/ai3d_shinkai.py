# 일본 애니메이션풍(신카이 계열) Blender 마감 — references/styles.md §일본 애니메이션풍, references/realism.md
# 공식(2026-11-19 anime-shinkai 에서 사용자 판정으로 확인): "형태·질감·식생은 실사처럼, 색과 공기만 그림처럼".
#   Three.js 2단 칠만으로는 "3D 카툰 같다"는 판정 → 실사 업그레이드(ai3d_form semi + ai3d_realism) 위에 이 마감을 얹는다.
# 장면 전용 값(강 위치·땅 높이)은 쓰지 않는다: 땅 = 역할(terrain·field·grass…)·재질 이름, 높이 = 레이캐스트, 물·길 = 막는 물체 레이캐스트.
import bpy
import math
import os
import glob
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

import ai3d_realism as R

lin = R.lin
GROUND_ROLES = {'terrain', 'field', 'grass', 'lawn', 'soil', 'dirt', 'meadow', 'embankment', 'grass-blades'}
GROUND_NAMES = ('field', 'ground', 'grass', 'lawn', 'meadow', 'embank', 'terrain', 'hill')
BLOCK_ROLES = {'water', 'river', 'road', 'asphalt', 'path', 'rail', 'building', 'concrete'}
BLOCK_NAMES = ('water', 'river', 'road', 'path', 'asphalt', 'ballast', 'rail', 'sleeper', 'concrete', 'pier', 'abut')
PALETTE = {
    'day':    dict(sky=[(0.0, '#d9eefb'), (0.06, '#a9d3f3'), (0.2, '#5e9fe6'), (0.5, '#2c6dd2'), (1.0, '#1d58c2')], haze='#c6e0f4', sun='#ffecd2', sun_e=4.2,
                   lift=(0.97, 1.0, 1.05), gain=(1.06, 1.02, 0.96), sat=1.18, water='#24463f'),
    'sunset': dict(sky=[(0.0, '#ffd2a1'), (0.06, '#f6a87c'), (0.2, '#c7839f'), (0.5, '#5d5f9e'), (1.0, '#2b3473')], haze='#f1c3a4', sun='#ffb27a', sun_e=3.2,
                   lift=(1.0, 0.96, 1.06), gain=(1.1, 1.0, 0.9), sat=1.15, water='#3a3d55'),
    # 밤 도시. 2026-11-20 rain-alley-v2: 예전 값(남색 안개 #18203a·파란 lift 1.05·채도 1.28·노출 +0.35)은 화면 전체를 남색 한 가지로 덮고
    # 간판은 번져 덩어리가 됐다 → 안개는 거의 무채색 보라회색으로 옅게, lift 는 중립, gain 은 살짝 따뜻하게(불빛 색 유지), 채도·노출·빛 번짐을 낮춘다.
    # 애니 밤 배경의 색 대비는 '어두운 청보라 그늘 + 따뜻한 불빛'이지 '전부 파랑'이 아니다.
    'night':  dict(sky=[(0.0, '#3b4566'), (0.1, '#2a3150'), (0.4, '#1a1f36'), (1.0, '#0b0d18')], haze='#2e2b3a', sun='#b4c4ef', sun_e=0.5,
                   lift=(1.0, 0.99, 1.02), gain=(1.05, 1.0, 0.96), sat=1.06, water='#141a2b',
                   haze_k=0.24, glow_thr=0.8, exposure=0.12, sky_e=0.22),
}

# 밤 장면 기본 빛 번짐 세기(manifest.anime.glow 로 덮어씀). 0.45 는 간판을 덩어리로 번지게 했다(2026-11-20).
NIGHT_GLOW = 0.28


def grade_audit(path, max_hue_share=0.6):
    """완성 프레임 한 장의 색 쏠림 검사: 밝기 0.04 이상 화소의 색상(hue) 12칸 막대그래프에서 한 칸이 max_hue_share 를 넘으면 경고.
    애니풍 밤이 '남색 한 가지'로 덮였는지 숫자로 잡는다. 반환: {'top_hue_deg', 'share', 'warn'}"""
    try:
        img = bpy.data.images.load(path, check_existing=False)
    except Exception as ex:
        return {'error': str(ex)}
    px = list(img.pixels); w, h = img.size; bpy.data.images.remove(img)
    bins = [0] * 12; n = 0
    step = max(1, (w * h) // 40000) * 4
    import colorsys
    for i in range(0, len(px), step):
        r, g, b = px[i], px[i + 1], px[i + 2]
        hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
        if vv < 0.04 or ss < 0.12:
            continue
        bins[int(hh * 12) % 12] += 1; n += 1
    if not n:
        return {'top_hue_deg': None, 'share': 0.0, 'warn': False}
    k = max(range(12), key=lambda j: bins[j])
    share = bins[k] / n
    return {'top_hue_deg': k * 30 + 15, 'share': round(share, 3), 'warn': share > max_hue_share}


def log(msg):
    print(f'[진행] 애니 마감: {msg}', flush=True)


def _roles(manifest):
    return {o['id']: (o.get('upgrade') or {}).get('role') for o in manifest.get('objects', [])}


def _meshes_of(obj):
    return [o for o in [obj] + list(obj.children_recursive) if o.type == 'MESH']


def _by_role(manifest, roles):
    out = []
    for oid, r in _roles(manifest).items():
        if r in roles and bpy.data.objects.get(oid):
            out += _meshes_of(bpy.data.objects[oid])
    return out


def _by_matname(keys):
    out = []
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and not o.hide_render and any(s.material and any(k in s.material.name.lower() for k in keys) for s in o.material_slots):
            out.append(o)
    return out


def _bvh(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for o in objs:
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        mw = o.matrix_world; base = len(verts)
        verts += [mw @ v.co for v in me.vertices]
        polys += [[base + i for i in p.vertices] for p in me.polygons]
        ev.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys) if polys else None


# ---------------------------------------------------------------------- 하늘·해
def setup_sky_sun(pal):
    w = bpy.context.scene.world; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sp.inputs[0])
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'B_SPLINE'; e = cr.color_ramp.elements
    stops = pal['sky']
    e[0].position, e[0].color = stops[0][0], lin(stops[0][1]); e[1].position, e[1].color = stops[-1][0], lin(stops[-1][1])
    for pos, c in stops[1:-1]:
        x = e.new(pos); x.color = lin(c)
    nt.links.new(sp.outputs['Z'], cr.inputs[0])
    bg = nt.nodes.new('ShaderNodeBackground'); nt.links.new(cr.outputs[0], bg.inputs['Color']); bg.inputs['Strength'].default_value = pal.get('sky_e', 1.0); nt.links.new(bg.outputs[0], out.inputs['Surface'])
    suns = [o for o in bpy.context.scene.objects if o.type == 'LIGHT' and o.data.type == 'SUN']
    if suns:
        s = max(suns, key=lambda o: o.data.energy)
        s.data.energy = pal['sun_e']; s.data.color = lin(pal['sun'])[:3]; s.data.angle = math.radians(0.6)
        for o in suns:
            if o is not s:
                o.hide_render = True
    for o in list(bpy.context.scene.objects):   # 스튜디오 소프트박스는 야외 장면에 맞지 않는다
        if o.name.startswith('ai3d_softbox'):
            o.hide_render = True


# ---------------------------------------------------------------------- 풀·식물 메시
def _plant_mat(name, root, mid, tip, transl=0.3, rough=0.55):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'gh'
    cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements
    e[0].color = lin(root); e[1].color = lin(tip); x = e.new(0.55); x.color = lin(mid)
    nt.links.new(at.outputs['Fac'], cr.inputs[0])
    oi = nt.nodes.new('ShaderNodeObjectInfo'); vr = nt.nodes.new('ShaderNodeValToRGB'); ev = vr.color_ramp.elements
    ev[0].color = (0.82, 0.95, 0.75, 1); ev[1].color = (1.18, 1.08, 0.7, 1)
    nt.links.new(oi.outputs['Random'], vr.inputs[0])
    col = R._mix(nt, cr.outputs[0], vr.outputs[0], 1.0, 'MULTIPLY')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.35
    nt.links.new(col, b.inputs['Base Color'])
    tr = nt.nodes.new('ShaderNodeBsdfTranslucent'); nt.links.new(col, tr.inputs['Color'])
    ms = nt.nodes.new('ShaderNodeMixShader'); ms.inputs[0].default_value = transl
    nt.links.new(b.outputs[0], ms.inputs[1]); nt.links.new(tr.outputs[0], ms.inputs[2]); nt.links.new(ms.outputs[0], out.inputs['Surface'])
    return m


def _strips(name, strips, mats):
    verts, faces, gh, mi = [], [], [], []
    for pts, ws, idx, side in strips:
        base = len(verts); n = len(pts)
        for i, (p, wv) in enumerate(zip(pts, ws)):
            verts += [(p[0] - side[0] * wv, p[1] - side[1] * wv, p[2]), (p[0] + side[0] * wv, p[1] + side[1] * wv, p[2])]
            gh += [i / max(1, n - 1)] * 2
        for i in range(n - 1):
            a = base + i * 2; faces.append((a, a + 1, a + 3, a + 2)); mi.append(idx)
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    me.attributes.new('gh', 'FLOAT', 'POINT').data.foreach_set('value', np.array(gh, dtype=np.float32))
    for p, k in zip(me.polygons, mi):
        p.use_smooth = True; p.material_index = k
    for m in mats:
        me.materials.append(m)
    return me


def _blade(rng, bx, by, h, wdt, lean, la, segs):
    pts, ws = [], []
    for s in range(segs + 1):
        t = s / segs
        pts.append((bx + math.cos(la) * lean * t * t, by + math.sin(la) * lean * t * t, h * (t - 0.12 * t * t)))
        ws.append(wdt * (1 - t) ** 0.8 + 0.0006)
    return pts, ws, (-math.sin(la), math.cos(la))


def _grass_clump(name, blades, segs, seed, mat, h=(0.28, 0.75), spread=0.11):
    rng = np.random.default_rng(seed); st = []
    for _ in range(blades):
        a = rng.uniform(0, 2 * np.pi); r = spread * math.sqrt(rng.uniform())
        hh = rng.uniform(*h)
        p, w, sd = _blade(rng, r * math.cos(a), r * math.sin(a), hh, rng.uniform(0.006, 0.012), rng.uniform(0.15, 0.55) * hh, a + rng.uniform(-0.6, 0.6), segs)
        st.append((p, w, 0, sd))
    return _strips(name, st, [mat])


def _tall_clump(name, seed, kind, mats):
    rng = np.random.default_rng(seed); st = []
    if kind == 'weed':
        for _ in range(22):
            a = rng.uniform(0, 2 * np.pi); r = 0.18 * math.sqrt(rng.uniform()); h = rng.uniform(0.6, 1.3)
            p, w, sd = _blade(rng, r * math.cos(a), r * math.sin(a), h, rng.uniform(0.012, 0.028), rng.uniform(0.25, 0.7) * h, a + rng.uniform(-0.5, 0.5), 4)
            st.append((p, w, 0, sd))
    elif kind == 'pampas':
        for _ in range(14):
            a = rng.uniform(0, 2 * np.pi); r = 0.15 * math.sqrt(rng.uniform()); h = rng.uniform(1.3, 2.1); la = a + rng.uniform(-0.3, 0.3)
            p, w, sd = _blade(rng, r * math.cos(a), r * math.sin(a), h, 0.006, rng.uniform(0.1, 0.35) * h, la, 5); st.append((p, w, 0, sd))
            tip = p[-1]
            for k in range(9):
                fa = la + rng.uniform(-0.9, 0.9); fl = rng.uniform(0.18, 0.35)
                pts = [(tip[0] + math.cos(fa) * fl * u * 0.6, tip[1] + math.sin(fa) * fl * u * 0.6, tip[2] - 0.0125 * k - fl * u * u * 0.6) for u in np.linspace(0, 1, 4)]
                st.append((pts, [0.012 * (1 - u * 0.6) for u in np.linspace(0, 1, 4)], 1, (-math.sin(fa), math.cos(fa))))
    else:   # flower
        for _ in range(7):
            a = rng.uniform(0, 2 * np.pi); r = 0.12 * math.sqrt(rng.uniform()); h = rng.uniform(0.25, 0.5)
            p, w, sd = _blade(rng, r * math.cos(a), r * math.sin(a), h, 0.0025, 0.06, a, 3); st.append((p, w, 0, sd))
            tip = p[-1]; ofs = rng.uniform(0, 1.2)
            for k in range(5):
                ang = ofs + k * 2 * math.pi / 5; ca, sa = math.cos(ang), math.sin(ang)
                st.append(([tip, (tip[0] + ca * 0.011, tip[1] + sa * 0.011, tip[2] + 0.002), (tip[0] + ca * 0.018, tip[1] + sa * 0.018, tip[2] + 0.001)], [0.002, 0.0065, 0.003], 1, (-sa, ca)))
    return _strips(name, st, mats)


def _instancer(name, coll, P, variant, rot, scl):
    n = len(P); pm = bpy.data.meshes.new(name)
    pm.vertices.add(n); pm.vertices.foreach_set('co', P.astype(np.float32).ravel())
    for nm, vals, typ in (('variant', variant.astype(np.int32), 'INT'), ('rot', rot.astype(np.float32), 'FLOAT'), ('scl', scl.astype(np.float32), 'FLOAT')):
        pm.attributes.new(nm, typ, 'POINT').data.foreach_set('value', vals)
    po = bpy.data.objects.new(name, pm); bpy.context.scene.collection.objects.link(po)
    ng = bpy.data.node_groups.new(name + '_gn', 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    g = ng.nodes; L = ng.links.new
    gi = g.new('NodeGroupInput'); go = g.new('NodeGroupOutput')
    ci = g.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll
    ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    iop = g.new('GeometryNodeInstanceOnPoints'); iop.inputs['Pick Instance'].default_value = True

    def named(nm, dt):
        a = g.new('GeometryNodeInputNamedAttribute'); a.data_type = dt; a.inputs['Name'].default_value = nm; return a
    va, ra, sa = named('variant', 'INT'), named('rot', 'FLOAT'), named('scl', 'FLOAT')
    cz = g.new('ShaderNodeCombineXYZ'); L(ra.outputs['Attribute'], cz.inputs['Z'])
    L(gi.outputs[0], iop.inputs['Points']); L(ci.outputs['Instances'], iop.inputs['Instance'])
    L(va.outputs['Attribute'], iop.inputs['Instance Index']); L(cz.outputs[0], iop.inputs['Rotation']); L(sa.outputs['Attribute'], iop.inputs['Scale'])
    L(iop.outputs['Instances'], go.inputs[0])
    po.modifiers.new('inst', 'NODES').node_group = ng
    return po


def _src_collection(name):
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c


# ---------------------------------------------------------------------- 풀밭(카메라 경로 근처 촘촘히, 땅에 레이캐스트)
def scatter_vegetation(grounds, blockers, frames, near_r=45.0, far_r=170.0, max_points=420000, wind=True):
    sc = bpy.context.scene
    cams = []
    for f in frames:
        sc.frame_set(f); p = sc.camera.matrix_world.translation; cams.append((p.x, p.y))
    cams = np.array(cams)
    gb = _bvh(grounds); bb = _bvh(blockers) if blockers else None
    if gb is None:
        return {}
    allv = np.array([o.matrix_world @ Vector(v) for o in grounds for v in o.bound_box])
    zt = allv[:, 2].max() + 50
    rng = np.random.default_rng(7)

    def sample(r, dens):
        x0, x1 = cams[:, 0].min() - r, cams[:, 0].max() + r; y0, y1 = cams[:, 1].min() - r, cams[:, 1].max() + r
        x0, x1 = max(x0, allv[:, 0].min()), min(x1, allv[:, 0].max()); y0, y1 = max(y0, allv[:, 1].min()), min(y1, allv[:, 1].max())
        n = int(max(0, (x1 - x0) * (y1 - y0)) * dens)
        return rng.uniform(x0, x1, n), rng.uniform(y0, y1, n)
    xa, ya = sample(near_r, 60.0); xb, yb = sample(far_r, 8.0)
    X = np.concatenate([xa, xb]); Y = np.concatenate([ya, yb]); w = np.concatenate([np.full(len(xa), 60.0), np.full(len(xb), 8.0)])
    d = np.full(len(X), 1e9)
    for cx, cy in cams:
        d = np.minimum(d, np.hypot(X - cx, Y - cy))
    inside_near = d < near_r
    dens = 1.2 + 55 * np.exp(-d / 5) + 9 * np.exp(-d / 22)
    # 두 표본이 겹치는 곳(가까운 띠)은 촘촘한 표본만 쓴다
    keep = np.where(w > 10, inside_near, ~inside_near) & (rng.uniform(0, 1, len(X)) * w < dens) & (d < far_r)
    X, Y, d = X[keep], Y[keep], d[keep]
    if len(X) > max_points:
        idx = np.argsort(d)[:max_points]; X, Y, d = X[idx], Y[idx], d[idx]
    Z = np.full(len(X), np.nan)
    down = Vector((0, 0, -1))
    for i in range(len(X)):
        o = Vector((X[i], Y[i], zt))
        h = gb.ray_cast(o, down)
        if h[0] is None:
            continue
        if bb is not None:
            hb = bb.ray_cast(o, down)
            if hb[0] is not None and hb[0].z >= h[0].z - 0.05:
                continue   # 물·길·자갈 위
        Z[i] = h[0].z
    ok = ~np.isnan(Z)
    X, Y, Z, d = X[ok], Y[ok], Z[ok], d[ok]
    rep = {'grass': int(len(X))}
    gm = _plant_mat('ai3d_grass_blades', '#1f4416', '#6aa33a', '#b6d36a')
    src = _src_collection('ai3d_grass_src'); k = 0
    for bl, sg in ((26, 4), (12, 2), (6, 1)):
        for v in range(3):
            ob = bpy.data.objects.new(f'ai3d_gc_{k}', _grass_clump(f'ai3d_gc_{k}', bl, sg, 100 + k, gm)); src.objects.link(ob); k += 1
    src.hide_render = True; src.hide_viewport = True
    lod = np.where(d < 10, 0, np.where(d < 35, 1, 2))
    po = _instancer('ai3d_scatter_grass_field', src, np.stack([X, Y, Z - 0.02], 1), lod * 3 + rng.integers(0, 3, len(X)),
                    rng.uniform(0, 2 * np.pi, len(X)), rng.uniform(0.75, 1.35, len(X)) * np.where(lod == 2, 1.25, 1.0))
    # 키 큰 풀·억새·들꽃: 얼룩(잡음) 무리 + 막는 물체(물·길) 가장자리. 카메라 경로 5.5m 안은 비운다(가리지 않게)
    weed = _plant_mat('ai3d_weed', '#1b3a12', '#4f7d2a', '#93b04e', 0.25)
    reed = _plant_mat('ai3d_reed', '#2a4a18', '#7f9a4a', '#c9c58a', 0.2)
    plume = _plant_mat('ai3d_plume', '#d9cfae', '#efe6c8', '#fffaf0', 0.55, 0.8)
    fw = _plant_mat('ai3d_flower_w', '#f2f2ea', '#ffffff', '#ffffff', 0.4); fy = _plant_mat('ai3d_flower_y', '#e8c23a', '#f6d64c', '#fff0a0', 0.4)
    tall = _src_collection('ai3d_tall_src')
    for j, (kind, mats) in enumerate((('weed', [weed]), ('weed', [weed]), ('pampas', [reed, plume]), ('pampas', [reed, plume]), ('flower', [reed, fw]), ('flower', [reed, fy]))):
        ob = bpy.data.objects.new(f'ai3d_tc_{j}', _tall_clump(f'ai3d_tc_{j}', 300 + j, kind, mats)); tall.objects.link(ob)
    tall.hide_render = True; tall.hide_viewport = True
    edge = np.zeros(len(X))
    if bb is not None:   # 막는 물체 가장자리(강둑·길섶): 옆으로 2~5m 안에 막는 물체가 있으면
        for i in range(0, len(X)):
            if d[i] < 5.5 or d[i] > 120:
                continue
            for ang in (0, 1.57, 3.14, 4.71):
                h = bb.ray_cast(Vector((X[i] + 3.5 * math.cos(ang), Y[i] + 3.5 * math.sin(ang), zt)), down)
                if h[0] is not None:
                    edge[i] = 1; break
    patch = 0.5 + 0.5 * np.sin(X * 0.09 + np.sin(Y * 0.07) * 2.0) * np.cos(Y * 0.11 - X * 0.03)
    gap = np.clip((0.5 + 0.5 * np.sin(X * 0.11 + Y * 0.07 + np.sin(X * 0.031) * 4)) * 1.6 - 0.25, 0, 1)
    pt = (edge * 0.5 * gap + np.clip((patch - 0.72) * 2.4, 0, 1) * 0.3) * np.clip((d - 5.5) / 3, 0, 1)
    kt = rng.uniform(0, 1, len(X)) < pt * 0.35
    kind = rng.uniform(0, 1, kt.sum())
    var = np.where(kind < 0.5, (kind * 100 % 2).astype(int), np.where(kind < 0.85, 2 + (kind * 100 % 2).astype(int), 4 + (kind * 100 % 2).astype(int)))
    if kt.sum():
        _instancer('ai3d_scatter_grass_tall', tall, np.stack([X[kt], Y[kt], Z[kt] - 0.03], 1), var, rng.uniform(0, 6.28, kt.sum()), rng.uniform(0.8, 1.25, kt.sum()))
    kf = (rng.uniform(0, 1, len(X)) < 0.06 * np.exp(-d / 18) * np.clip((d - 2.5) / 2, 0, 1)) & ~kt
    if kf.sum():
        _instancer('ai3d_scatter_grass_flower', tall, np.stack([X[kf], Y[kf], Z[kf] - 0.02], 1), 4 + rng.integers(0, 2, kf.sum()), rng.uniform(0, 6.28, kf.sum()), rng.uniform(0.8, 1.2, kf.sum()))
    rep['tall'] = int(kt.sum()); rep['flowers'] = int(kf.sum())
    if wind:
        for nm, amp in (('ai3d_scatter_grass_field', 0.07), ('ai3d_scatter_grass_tall', 0.09), ('ai3d_scatter_grass_flower', 0.08)):
            o = bpy.data.objects.get(nm)
            if o:
                R.add_root_wind(o, amp=amp, direction=(1.0, 0.3))
    for o in grounds:   # 땅 바탕: 풀색 바탕(사이로 보이는 흙·그늘)
        for s in o.material_slots:
            b = R._bsdf(s.material)
            if b is not None and not b.inputs['Base Color'].is_linked:
                b.inputs['Base Color'].default_value = lin('#2f5a22')
    return rep


# ---------------------------------------------------------------------- 나무: 덩어리 나무(role tree) → 보관함 활엽수
def swap_trees(manifest):
    skill = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    glbs = sorted(glob.glob(os.path.join(skill, 'assets', 'tree_broadleaf_*', 'model.glb')))
    trees = [bpy.data.objects[i] for i, r in _roles(manifest).items() if r == 'tree' and bpy.data.objects.get(i)]
    if not glbs or not trees:
        return 0
    protos = []
    for g in glbs:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=g)
        new = [o for o in bpy.data.objects if o not in before]
        meshes = [o for o in new if o.type == 'MESH']
        top = max(max((o.matrix_world @ Vector(v)).z for v in o.bound_box) for o in meshes)
        protos.append((new, meshes, top))
    for k, t in enumerate(trees):
        pts = [m.matrix_world @ Vector(v) for m in _meshes_of(t) for v in m.bound_box]
        if not pts:
            continue
        h = max(p.z for p in pts) - min(p.z for p in pts)
        base = Vector((sum(p.x for p in pts) / len(pts), sum(p.y for p in pts) / len(pts), min(p.z for p in pts)))
        new, meshes, top = protos[k % len(protos)]
        for m in meshes:
            c = m.copy(); c.data = m.data; c.parent = None
            bpy.context.scene.collection.objects.link(c)
            c.matrix_world = Matrix.Translation(base) @ Matrix.Rotation(k * 1.7, 4, 'Z') @ Matrix.Scale(h / max(0.1, top), 4) @ m.matrix_world
        for m in _meshes_of(t):
            m.hide_render = True
    for new, meshes, top in protos:
        for o in new:
            o.hide_render = True; o.hide_viewport = True
    return len(trees)


LEAF_NAMES = ('leaf', 'leaves', 'foliage', 'tree', 'bush', 'shrub', 'plant', 'canopy', 'crown', '잎', '수관', '활엽')


def leaf_translucency():
    """잎 카드(알파 있는 잎 재질)에 빛 투과 — 역광에서 검게 죽지 않게. 알파는 유지."""
    n = 0
    for m in bpy.data.materials:
        b = R._bsdf(m)
        if b is None or m.get('ai3d_leaf') or not b.inputs['Alpha'].is_linked:
            continue
        # 잎 재질만(2026-11-19 rain-neon: 알파가 연결된 간판·벽 질감 116개에 걸려 프레임당 42초 + 벽이 비쳐 보임)
        if not any(k in m.name.lower() for k in LEAF_NAMES):
            continue
        nt = m.node_tree; out = next((x for x in nt.nodes if x.bl_idname == 'ShaderNodeOutputMaterial'), None)
        if out is None:
            continue
        m['ai3d_leaf'] = 1
        a_src = b.inputs['Alpha'].links[0].from_socket
        tr = nt.nodes.new('ShaderNodeBsdfTranslucent')
        if b.inputs['Base Color'].is_linked:
            hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = 1.6
            nt.links.new(b.inputs['Base Color'].links[0].from_socket, hs.inputs['Color']); nt.links.new(hs.outputs[0], tr.inputs['Color'])
        ms = nt.nodes.new('ShaderNodeMixShader'); ms.inputs[0].default_value = 0.35
        nt.links.new(b.outputs[0], ms.inputs[1]); nt.links.new(tr.outputs[0], ms.inputs[2])
        tp = nt.nodes.new('ShaderNodeBsdfTransparent'); ma = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(a_src, ma.inputs[0]); nt.links.new(tp.outputs[0], ma.inputs[1]); nt.links.new(ms.outputs[0], ma.inputs[2])
        nt.links.new(ma.outputs[0], out.inputs['Surface']); n += 1
    return n


# ---------------------------------------------------------------------- 물: 탁한 청록 + 잔물결 + 평면 반사
def water(manifest, pal):
    ws = _by_role(manifest, {'water', 'river'})
    for o in ws:
        for s in o.material_slots:
            b = R._bsdf(s.material)
            if b is None:
                continue
            nt = s.material.node_tree
            b.inputs['Base Color'].default_value = lin(pal['water']); b.inputs['Roughness'].default_value = 0.05
            if not b.inputs['Normal'].is_linked:
                nz = R._noise(nt, R._vec(nt, (0.35, 1.6, 1)), 1.4, 6.0)
                bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.22
                nt.links.new(nz, bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    for o in ws:
        if o.dimensions.x * o.dimensions.y < 50 or o.dimensions.z > 2.0:
            continue
        pr = bpy.data.lightprobes.new(o.name + '_plane', 'PLANE'); po = bpy.data.objects.new(o.name + '_plane', pr)
        c = sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8
        po.location = c; po.scale = (o.dimensions.x / 2 + 2, o.dimensions.y / 2 + 2, 1); bpy.context.scene.collection.objects.link(po)
    return len(ws)


# ---------------------------------------------------------------------- 합성: 안개 → 빛 번짐 → 색 나눔 → 채도 → 붓 질감 → 비네트
def compositor(pal, brush=0.7, mist=(80.0, 1500.0), glow=0.22):
    sc = bpy.context.scene; vl = sc.view_layers[0]
    vl.use_pass_mist = True; vl.use_pass_environment = True
    w = sc.world; w.mist_settings.start = mist[0]; w.mist_settings.depth = mist[1]; w.mist_settings.falloff = 'QUADRATIC'
    sc.render.film_transparent = True
    ct = bpy.data.node_groups.new('ai3d_anime_comp', 'CompositorNodeTree')
    ct.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    sc.compositing_node_group = ct

    def node(kind):
        return ct.nodes.new(kind)

    def mix(a, b, fac, mode='MIX'):
        n = node('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_result = False
        for sock, val in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(val, (int, float, tuple, list)):
                sock.default_value = val
            else:
                ct.links.new(val, sock)
        return n.outputs[2]
    rl = node('CompositorNodeRLayers'); rl.scene = sc
    al = rl.outputs['Alpha']
    f = node('ShaderNodeMath'); f.operation = 'MULTIPLY'; f.inputs[1].default_value = pal.get('haze_k', 0.62); ct.links.new(rl.outputs['Mist'], f.inputs[0])
    cur = mix(rl.outputs['Image'], mix(lin(pal['haze']), al, 1.0, 'MULTIPLY'), f.outputs[0])   # 물체에만 안개(알파로 매끄럽게)
    inv = node('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; ct.links.new(al, inv.inputs[1])
    cur = mix(cur, mix(rl.outputs['Environment'], inv.outputs[0], 1.0, 'MULTIPLY'), 1.0, 'ADD')   # 하늘(환경 패스) 위에 얹기
    gl = node('CompositorNodeGlare'); gl.inputs['Type'].default_value = 'Fog Glow'
    gl.inputs['Threshold'].default_value = pal.get('glow_thr', 0.85); gl.inputs['Strength'].default_value = glow; gl.inputs['Size'].default_value = 0.7
    ct.links.new(cur, gl.inputs['Image']); cur = gl.outputs['Image']
    cb = node('CompositorNodeColorBalance'); s = {x.identifier: x for x in cb.inputs}
    s['Color Lift'].default_value = pal['lift'] + (1,); s['Color Gain'].default_value = pal['gain'] + (1,)
    ct.links.new(cur, cb.inputs['Image']); cur = cb.outputs[0]
    hs = node('CompositorNodeHueSat'); hs.inputs['Saturation'].default_value = pal['sat']; ct.links.new(cur, hs.inputs['Image']); cur = hs.outputs[0]
    if brush > 0:
        kw = node('CompositorNodeKuwahara'); kw.inputs['Type'].default_value = 'Anisotropic'; kw.inputs['Size'].default_value = 4
        ct.links.new(cur, kw.inputs['Image']); cur = mix(cur, kw.outputs['Image'], brush)
    em = node('CompositorNodeEllipseMask'); em.inputs['Size'].default_value = (1.2, 1.3)
    bl = node('CompositorNodeBlur'); bl.inputs['Size'].default_value = (260, 260); ct.links.new(em.outputs[0], bl.inputs['Image'])
    cur = mix(cur, bl.outputs[0], 0.12, 'MULTIPLY')
    go = node('NodeGroupOutput'); ct.links.new(cur, go.inputs[0])
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = pal.get('exposure', 0.0)
    try:
        sc.view_settings.look = 'None'
    except Exception:
        pass


# ---------------------------------------------------------------------- 한 번에
def apply(manifest, quality, frames_total, opts=None):
    """ai3d_build 가 style 'anime' 업그레이드에서 부른다(실사 업그레이드·사실감 보강 뒤). 반환: 보고 dict."""
    opts = opts or {}
    a = manifest.get('anime') or {}
    pal = PALETTE.get(a.get('time', 'day'), PALETTE['day'])
    rep = {}
    for o in _by_role(manifest, {'sky', 'grass-blades'}):   # Three.js 하늘 돔·미리보기 풀 → Blender 하늘·실제 풀로 바뀜
        o.hide_render = True
    setup_sky_sun(pal)
    def blocked_name(o):
        names = [o.name.lower()] + [s.material.name.lower() for s in o.material_slots if s.material]
        return any(k in n for n in names for k in BLOCK_NAMES)
    # role 'ground' 는 길·마당도 포함하는 넓은 뜻 → 이름이 길·물·자갈이면 땅(풀밭)에서 빼고 막는 물체로
    loose = [o for o in _by_role(manifest, {'ground'}) if not blocked_name(o)]
    grounds = [o for o in (_by_role(manifest, GROUND_ROLES) + loose + _by_matname(GROUND_NAMES)) if not o.hide_render and not blocked_name(o)]
    grounds = list({o.name: o for o in grounds if o.dimensions.x * o.dimensions.y > 20}.values())
    blockers = list({o.name: o for o in (_by_role(manifest, BLOCK_ROLES | {'ground'}) + _by_matname(BLOCK_NAMES)) if o not in grounds and not o.hide_render}.values())
    step = max(1, frames_total // 60)
    if grounds and a.get('grass', True):
        rep.update(scatter_vegetation(grounds, blockers, list(range(0, frames_total, step)),
                                      max_points=120000 if quality == 'draft' else 420000))
    rep['trees_swapped'] = swap_trees(manifest)
    rep['leaf_mats'] = leaf_translucency()
    rep['water'] = water(manifest, pal)
    # 도시·골목처럼 가까운 장면은 안개 시작·깊이를 짧게(manifest.anime.mist = [시작m, 깊이m]), 밤 네온은 빛 번짐을 키운다
    mist = a.get('mist') or ([25.0, 260.0] if a.get('time') == 'night' else [80.0, 1500.0])
    compositor(pal, brush=float(a.get('brush', 0.7)), mist=tuple(mist), glow=float(a.get('glow') or (NIGHT_GLOW if a.get('time') == 'night' else 0.22)))
    sc = bpy.context.scene
    if sc.eevee.volumetric_end < 3000:
        sc.eevee.volumetric_end = 4000
    log(', '.join(f'{k} {v}' for k, v in rep.items()))
    return rep
