# 사실감 보강(Blender 쪽) — references/realism.md
# 2026-11-19 anime-shinkai 에서 드러난 실패를 스킬 전체 규칙으로 만든 모듈. 어느 장면이든 업그레이드 단계에서 쓴다.
#   1) 바람: 풀·갈대 인스턴스는 "뿌리"를 기준으로만 흔든다. 나무·건물은 통째로 흔들지 않는다.
#      (실패: 회전 기준점이 월드 원점 → 원점에서 490m 떨어진 나무가 한 프레임에 최대 4m 미끄러짐 → 화면 전체가 튐)
#   2) 인공물(철교·차량·기둥·지붕): 단색 재질 금지. 모서리 베벨 + 닳은 모서리 + 틈의 때 + 흘러내린 녹·물때 + 큰 색 얼룩 + 미세 요철.
#      (실패: 미리보기용 단색 재질이 그대로 → 바로 옆의 사진 질감 풀과 묘사 밀도 차이 → 장난감처럼 보임)
#   3) 구름: 속이 찬 표면(마시멜로) 대신 부피 구름(빛이 스며들고 가장자리가 흩어짐).
#   4) 먼 산: 사인 곡선 언덕 대신 능선·골짜기가 있는 지형 + 숲 무늬 + 골짜기 그늘.
#   5) 검사: 인스턴스 뿌리 이동(튐)과 단색 재질을 자동으로 찾아 보고한다.
import bpy
import math
import numpy as np

TAG = 'ai3d_realism'


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1.0,)


# ====================================================================== 1) 바람
def _math(ng, op, a, b=None):
    m = ng.nodes.new('ShaderNodeMath'); m.operation = op
    for i, src in enumerate((a, b)):
        if src is None:
            continue
        if isinstance(src, (int, float)):
            m.inputs[i].default_value = src
        else:
            ng.links.new(src, m.inputs[i])
    return m.outputs[0]


def add_root_wind(obj, amp=0.07, speed=1.0, fps=30, direction=(1.0, 0.35)):
    """obj 의 지오메트리 노드에서 Instance on Points 뒤에 바람 회전을 끼운다.
    회전 기준점 = 각 인스턴스의 위치(뿌리). 바람 방향은 월드 기준으로 모든 포기가 같고, 위상만 위치에 따라 다르다.
    시간 = frame / fps 의 순수 함수(결정적). 같은 obj 에 두 번 걸지 않는다."""
    md = next((m for m in obj.modifiers if m.type == 'NODES' and m.node_group), None)
    if md is None:
        return False
    ng = md.node_group
    if any(n.name == TAG + '_wind' for n in ng.nodes):
        return False
    iop = next((n for n in ng.nodes if n.bl_idname == 'GeometryNodeInstanceOnPoints'), None)
    if iop is None:
        return False
    targets = [lk.to_socket for lk in ng.links if lk.from_socket == iop.outputs['Instances']]
    tv = ng.nodes.new('ShaderNodeValue'); tv.name = TAG + '_time'
    fc = tv.outputs[0].driver_add('default_value'); fc.driver.expression = f'frame / {fps}'
    pos = ng.nodes.new('GeometryNodeInputPosition')
    sp = ng.nodes.new('ShaderNodeSeparateXYZ'); ng.links.new(pos.outputs[0], sp.inputs[0])
    t = tv.outputs[0]
    ph = _math(ng, 'ADD', _math(ng, 'MULTIPLY', sp.outputs['X'], 0.23), _math(ng, 'MULTIPLY', sp.outputs['Y'], 0.17))
    gust = _math(ng, 'SINE', _math(ng, 'ADD', _math(ng, 'MULTIPLY', t, 1.6 * speed), ph))
    flick = _math(ng, 'SINE', _math(ng, 'ADD', _math(ng, 'MULTIPLY', t, 3.1 * speed), _math(ng, 'MULTIPLY', ph, 2.2)))
    bend = _math(ng, 'MULTIPLY', _math(ng, 'ADD', _math(ng, 'MULTIPLY', gust, 0.75), _math(ng, 'MULTIPLY', flick, 0.25)), amp)
    dx, dy = direction
    nrm = math.hypot(dx, dy) or 1.0
    # 바람이 (dx,dy) 방향으로 불면 그 방향으로 눕는다: 축 = (-dy, dx) 둘레 회전
    rc = ng.nodes.new('ShaderNodeCombineXYZ')
    ng.links.new(_math(ng, 'MULTIPLY', bend, -dy / nrm), rc.inputs['X'])
    ng.links.new(_math(ng, 'MULTIPLY', bend, dx / nrm), rc.inputs['Y'])
    rot = ng.nodes.new('GeometryNodeRotateInstances'); rot.name = TAG + '_wind'
    rot.inputs['Local Space'].default_value = False
    ng.links.new(iop.outputs['Instances'], rot.inputs['Instances'])
    ng.links.new(rc.outputs[0], rot.inputs['Rotation'])
    ng.links.new(pos.outputs[0], rot.inputs['Pivot Point'])   # ← 핵심: 기준점 = 인스턴스 자신의 위치
    for s in targets:
        ng.links.new(rot.outputs['Instances'], s)
    return True


def audit_instance_drift(frames=(100, 101), limit_m=0.005, sample=300):
    """인스턴스 뿌리(위치)가 프레임 사이에 움직이는지 잰다. 흩뿌린 풀·나무·돌은 움직이면 안 된다(바람은 회전만).
    반환: [(부모 이름, 평균 cm, 최대 cm, 문제 여부)]"""
    sc = bpy.context.scene
    cur = sc.frame_current

    def roots(f):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        out = {}
        for inst in dg.object_instances:
            if inst.is_instance and inst.parent is not None:
                lst = out.setdefault(inst.parent.name, [])
                if len(lst) < sample:
                    lst.append(tuple(inst.matrix_world.translation))
        return out
    a, b = roots(frames[0]), roots(frames[1])
    sc.frame_set(cur)
    res = []
    for name, pa in a.items():
        pb = b.get(name)
        if not pb or len(pb) != len(pa):
            continue
        d = np.linalg.norm(np.array(pb) - np.array(pa), axis=1)
        res.append((name, round(float(d.mean() * 100), 2), round(float(d.max() * 100), 2), bool(d.max() > limit_m)))
    return res


# ====================================================================== 2) 인공물 마감
# 재질 이름 → 가족(프리셋·역할 힌트가 없을 때의 안전망). 먼저 맞는 것.
NAME_FAMILY = [
    (('glass', 'window', 'windshield', '유리', '창'), 'glass'),
    (('rail', 'track', 'catenary', 'pole_metal', 'pipe', 'steel', 'iron', 'metal', 'truss', 'girder', 'bridge', '철', '금속', '트러스'), 'steel-paint'),
    (('train', 'car_', 'car-', 'bus', 'tram', 'vehicle', 'body', 'door', '차량', '기차', '전철'), 'vehicle'),
    (('roof', 'tile', '지붕'), 'roofing'),
    (('concrete', 'pier', 'pillar', 'abutment', 'wall', 'sleeper', '콘크리트', '교각', '벽'), 'concrete'),
    (('wood', 'plank', 'pole_wood', 'fence', '나무판', '목재'), 'wood'),
    (('rubber', 'tire', 'tyre', 'under', '고무'), 'grime'),
]
SKIP_NAMES = ('cloud', 'sky', 'water', 'river', 'sea', 'grass', 'leaf', 'foliage', 'flower', 'paper', 'mountain', 'forest', 'ground', 'field', 'terrain',
              'ink', 'outline', 'emissive', 'screen', 'light', 'lamp', 'ai3d_', 'ballast')


def infer_family(name):
    n = name.lower()
    if any(k in n for k in SKIP_NAMES):
        return None
    for keys, fam in NAME_FAMILY:
        if any(k in n for k in keys):
            return fam
    return None


def _bsdf(m):
    if not m or not m.use_nodes:
        return None
    return next((n for n in m.node_tree.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)


def _src(nt, b, name):
    """Principled 입력의 현재 값(연결 있으면 그 소켓, 없으면 상수 노드)을 소켓으로."""
    s = b.inputs[name]
    if s.is_linked:
        return s.links[0].from_socket
    if s.type == 'RGBA':
        n = nt.nodes.new('ShaderNodeRGB'); n.outputs[0].default_value = tuple(s.default_value)
    else:
        n = nt.nodes.new('ShaderNodeValue'); n.outputs[0].default_value = float(s.default_value)
    return n.outputs[0]


def _mix(nt, a, b, fac, mode='MIX', kind='RGBA'):
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = kind; mx.blend_type = mode
    if kind == 'RGBA':
        ia, ib, out = 6, 7, 2
    else:
        ia, ib, out = 2, 3, 0
    for sock, v in ((mx.inputs[0], fac), (mx.inputs[ia], a), (mx.inputs[ib], b)):
        if isinstance(v, (int, float)):
            sock.default_value = v
        elif isinstance(v, tuple):
            sock.default_value = v
        else:
            nt.links.new(v, sock)
    return mx.outputs[out]


def _ramp(nt, src, lo, hi):
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.clamp = True
    mr.inputs['From Min'].default_value = lo; mr.inputs['From Max'].default_value = hi
    nt.links.new(src, mr.inputs[0])
    return mr.outputs[0]


def _noise(nt, vec, scale, detail=6.0, rough=0.55, kind=None):
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    if kind:
        n.noise_type = kind
    nt.links.new(vec, n.inputs['Vector'])
    return n.outputs['Fac']


def _vec(nt, scale=(1, 1, 1), space='Object'):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale
    nt.links.new(tc.outputs[space], mp.inputs['Vector'])
    return mp.outputs[0]


def add_bevel(obj, width=None, segments=2):
    """모서리 베벨(빛을 받는 둥근 모서리). 크기 비례 폭. 이미 있으면 건너뜀."""
    if obj.type != 'MESH' or any(m.type == 'BEVEL' for m in obj.modifiers):
        return False
    d = sorted(obj.dimensions)
    if d[2] <= 0:
        return False
    w = width if width is not None else max(0.004, min(0.05, d[0] * 0.08 if d[0] > 0 else d[1] * 0.05))
    md = obj.modifiers.new(TAG + '_bevel', 'BEVEL')
    md.width = w; md.segments = segments; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(35)
    md.use_clamp_overlap = True; md.harden_normals = True
    try:
        obj.data.shade_auto_smooth()
    except Exception:
        pass
    return True


def add_convexity(obj):
    """모서리(볼록) 정도를 점 속성 'ai3d_convex'(라디안)로 저장 — 셰이더의 '닳은 모서리' 마스크. EEVEE 에는 Bevel/Pointiness 가 없어서."""
    if obj.type != 'MESH' or any(m.name == TAG + '_convex' for m in obj.modifiers):
        return False
    ng = bpy.data.node_groups.get(TAG + '_convex_ng')
    if ng is None:
        ng = bpy.data.node_groups.new(TAG + '_convex_ng', 'GeometryNodeTree')
        ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
        ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
        gi = ng.nodes.new('NodeGroupInput'); go = ng.nodes.new('NodeGroupOutput')
        ea = ng.nodes.new('GeometryNodeInputMeshEdgeAngle')
        st = ng.nodes.new('GeometryNodeStoreNamedAttribute'); st.data_type = 'FLOAT'; st.domain = 'POINT'
        st.inputs['Name'].default_value = 'ai3d_convex'
        ng.links.new(gi.outputs[0], st.inputs['Geometry']); ng.links.new(ea.outputs['Signed Angle'], st.inputs['Value'])
        ng.links.new(st.outputs[0], go.inputs[0])
    obj.modifiers.new(TAG + '_convex', 'NODES').node_group = ng   # 베벨 뒤에 둔다(베벨 면에 모서리 값이 모인다)
    return True


FAMILY_LOOK = {
    #             모서리 닳음색(밝게/바탕색), 때 색,       흐름(녹·물때) 색, 녹 반점, 거칠기 +, 금속
    'steel-paint': dict(edge=(1.25, 1.18, 1.1), grime='#3b3129', streak='#6b3f22', rust=0.35, rough=0.18, seams=False, fade=0.22),
    'vehicle':     dict(edge=(1.12, 1.12, 1.12), grime='#3d3d3a', streak='#5a554c', rust=0.0, rough=0.12, seams=True, fade=0.06),
    'roofing':     dict(edge=(1.15, 1.12, 1.08), grime='#2e2c29', streak='#3f3a33', rust=0.15, rough=0.15, seams=False, fade=0.15),
    'concrete':    dict(edge=(1.12, 1.1, 1.06), grime='#3a3833', streak='#4a463e', rust=0.0, rough=0.08, seams=False),
    'wood':        dict(edge=(1.2, 1.15, 1.05), grime='#2c241c', streak='#3a2f25', rust=0.0, rough=0.1, seams=False),
    'grime':       dict(edge=(1.1, 1.1, 1.1), grime='#1e1d1b', streak='#2e2b27', rust=0.0, rough=0.1, seams=False),
}


def weather_material(m, fam, obj_long_axis='X', amount=1.0):
    """단색 인공물 재질 위에 사실 마감을 얹는다(색·거칠기·노멀). 원래 바탕색은 유지 — 연출 보존."""
    b = _bsdf(m)
    if b is None or fam not in FAMILY_LOOK or m.get(TAG):
        return False
    m[TAG] = fam
    L = FAMILY_LOOK[fam]
    nt = m.node_tree
    base = _src(nt, b, 'Base Color')
    rough = _src(nt, b, 'Roughness')
    vo = _vec(nt)
    # 큰 색 얼룩(햇빛 바램·도장 차이) ±
    big = _noise(nt, vo, 0.35, 4.0)
    col = _mix(nt, base, _mix(nt, base, (1.12, 1.1, 1.06, 1), 1.0, 'MULTIPLY'), _ramp(nt, big, 0.35, 0.75))
    col = _mix(nt, col, _mix(nt, col, (0.85, 0.85, 0.85, 1), 1.0, 'MULTIPLY'), _ramp(nt, big, 0.55, 0.25))
    # 햇빛 바램: 오래 칠한 도장은 원색보다 채도가 낮고 고르지 않다(바탕색 자체는 유지, 채도만 일부 낮춤)
    if L.get('fade', 0) > 0:
        hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = 1.0 - L['fade']; hs.inputs['Value'].default_value = 0.97
        nt.links.new(col, hs.inputs['Color'])
        col = _mix(nt, col, hs.outputs[0], _ramp(nt, big, 0.25, 0.65))
    # 흘러내린 자국(세로로 늘인 잡음) — 아래로 갈수록 진하게
    st = _noise(nt, _vec(nt, (6.0, 6.0, 0.25)), 1.0, 3.0, 0.6)
    tc = nt.nodes.new('ShaderNodeTexCoord'); sz = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sz.inputs[0])
    low = _ramp(nt, sz.outputs['Z'], 0.9, 0.0)
    streak = _math_s(nt, 'MULTIPLY', _ramp(nt, st, 0.52, 0.68), _math_s(nt, 'ADD', _math_s(nt, 'MULTIPLY', low, 0.6), 0.25))
    col = _mix(nt, col, lin(L['streak']), _math_s(nt, 'MULTIPLY', streak, 0.55 * amount))
    # 틈의 때(AO)
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.4
    cav = _ramp(nt, ao.outputs['AO'], 0.85, 0.35)
    col = _mix(nt, col, lin(L['grime']), _math_s(nt, 'MULTIPLY', cav, 0.6 * amount))
    # 녹 반점(강철)
    if L['rust'] > 0:
        rs = _noise(nt, vo, 2.2, 8.0, 0.65)
        rust = _ramp(nt, rs, 0.6, 0.72)
        col = _mix(nt, col, lin('#7a3b1d'), _math_s(nt, 'MULTIPLY', rust, L['rust'] * amount))
    else:
        rust = None
    # 닳은 모서리(볼록한 곳만, 잡음으로 끊어서)
    at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'ai3d_convex'; at.attribute_type = 'GEOMETRY'
    brk = _noise(nt, vo, 9.0, 4.0)
    edge = _math_s(nt, 'MULTIPLY', _ramp(nt, at.outputs['Fac'], 0.25, 0.9), _ramp(nt, brk, 0.35, 0.6))
    col = _mix(nt, col, _mix(nt, col, L['edge'] + (1,), 1.0, 'MULTIPLY'), _math_s(nt, 'MULTIPLY', edge, 0.9 * amount))
    # 차량 판 이음(긴 축을 따라 일정 간격의 가는 홈)
    seam_h = None
    if L['seams']:
        sx = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sx.inputs[0])
        fr = _math_s(nt, 'FRACT', _math_s(nt, 'DIVIDE', sx.outputs[obj_long_axis], 1.7))
        seam_h = _ramp(nt, _math_s(nt, 'ABSOLUTE', _math_s(nt, 'SUBTRACT', fr, 0.5)), 0.493, 0.5)
        col = _mix(nt, col, _mix(nt, col, (0.55, 0.55, 0.55, 1), 1.0, 'MULTIPLY'), seam_h)
    nt.links.new(col, b.inputs['Base Color'])
    # 거칠기: 때·녹·흘림은 거칠게, 닳은 모서리는 매끈하게
    r = _math_s(nt, 'ADD', rough, _math_s(nt, 'MULTIPLY', cav, L['rough']))
    r = _math_s(nt, 'ADD', r, _math_s(nt, 'MULTIPLY', streak, 0.15))
    if rust is not None:
        r = _math_s(nt, 'ADD', r, _math_s(nt, 'MULTIPLY', rust, 0.35))
    r = _math_s(nt, 'SUBTRACT', r, _math_s(nt, 'MULTIPLY', edge, 0.12))
    r = _math_s(nt, 'ADD', r, _math_s(nt, 'MULTIPLY', _noise(nt, vo, 25.0, 3.0), 0.08))
    clampr = nt.nodes.new('ShaderNodeClamp'); nt.links.new(r, clampr.inputs['Value'])
    nt.links.new(clampr.outputs[0], b.inputs['Roughness'])
    # 미세 요철(도장 결·녹 부풂·판 이음)
    hgt = _math_s(nt, 'MULTIPLY', _noise(nt, vo, 120.0, 4.0), 0.3)
    if rust is not None:
        hgt = _math_s(nt, 'ADD', hgt, _math_s(nt, 'MULTIPLY', rust, 0.6))
    if seam_h is not None:
        hgt = _math_s(nt, 'SUBTRACT', hgt, seam_h)
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.35; bp.inputs['Distance'].default_value = 0.004
    nt.links.new(hgt, bp.inputs['Height'])
    if b.inputs['Normal'].is_linked:
        nt.links.new(b.inputs['Normal'].links[0].from_socket, bp.inputs['Normal'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return True


def _math_s(nt, op, a, b=None):
    m = nt.nodes.new('ShaderNodeMath'); m.operation = op
    for i, src in enumerate((a, b)):
        if src is None:
            continue
        if isinstance(src, (int, float)):
            m.inputs[i].default_value = src
        else:
            nt.links.new(src, m.inputs[i])
    return m.outputs[0]


def glass_window(m, interior='#2a3442'):
    """창유리: 반사(프레넬) + 안쪽 어둠 + 얼룩. 단색 검은 판 → 실제 창."""
    b = _bsdf(m)
    if b is None or m.get(TAG):
        return False
    m[TAG] = 'glass'
    nt = m.node_tree
    vo = _vec(nt)
    smudge = _noise(nt, vo, 4.0, 5.0)
    tw = b.inputs.get('Transmission Weight')
    tv = (tw.links[0].from_node.outputs[0].default_value if tw.is_linked and tw.links[0].from_node.type == 'VALUE' else tw.default_value) if tw is not None else 0.0
    # 투명 유리(진열창 등 안이 보여야 하는 유리)는 맑게 — 어두운 '안쪽 색'은 불투명 창에만(2026-11-19 rain-neon)
    b.inputs['Base Color'].default_value = (0.93, 0.96, 0.97, 1.0) if tv > 0.5 else lin(interior)
    b.inputs['Metallic'].default_value = 0.0
    b.inputs['Specular IOR Level'].default_value = 1.0
    if 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = 0.6; b.inputs['Coat Roughness'].default_value = 0.02
    nt.links.new(_math_s(nt, 'ADD', _math_s(nt, 'MULTIPLY', _ramp(nt, smudge, 0.45, 0.8), 0.18), 0.03), b.inputs['Roughness'])
    return True


def finish_hard_surfaces(report=None, families=None, bevel=True):
    """장면의 모든 메시 재질을 가족으로 분류해 마감한다(프리셋·역할이 없으면 이름으로 추정). 반환: 적용 목록."""
    done = {}
    families = families or {}
    for obj in [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('ai3d_')]:
        fams = []
        for slot in obj.material_slots:
            m = slot.material
            if not m:
                continue
            fam = families.get(m.name) or infer_family(m.name)
            if fam == 'glass':
                if glass_window(m):
                    done[m.name] = 'glass'
                continue
            if fam:
                fams.append(fam)
                d = obj.dimensions
                axis = 'XYZ'[int(np.argmax([d.x, d.y, d.z]))]
                if weather_material(m, fam, axis):
                    done[m.name] = fam
        if fams:
            if bevel:
                add_bevel(obj)
            add_convexity(obj)
    if report is not None:
        report['realism_materials'] = done
    return done


# ====================================================================== 3) 부피 구름
def volume_cloud(obj, density=0.9, voxels=72, erosion=0.55, seed=0):
    """구름 메시를 부피로 바꾼다: 메시 → 부피(GN) → 잡음으로 가장자리를 갉아 흩어지게. 원래 위치·크기·움직임 유지."""
    if obj.type != 'MESH' or any(m.name == TAG + '_cloudvol' for m in obj.modifiers):
        return False
    size = max(obj.dimensions) / max(obj.scale)
    mat = bpy.data.materials.new(obj.name + '_cloudvol'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (1, 1, 1, 1); pv.inputs['Anisotropy'].default_value = 0.15
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (seed * 13.1, seed * 7.7, 0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    big = _noise(nt, mp.outputs[0], 3.0 / size, 6.0, 0.6)
    fine = _noise(nt, mp.outputs[0], 14.0 / size, 8.0, 0.65)
    # 메시 부피(안쪽=1)에서 잡음을 빼 가장자리를 갉는다 → 솜털 같은 윤곽
    vat = nt.nodes.new('ShaderNodeAttribute'); vat.attribute_name = 'density'; vat.attribute_type = 'GEOMETRY'
    noise = _math_s(nt, 'ADD', _math_s(nt, 'MULTIPLY', big, 0.65), _math_s(nt, 'MULTIPLY', fine, 0.35))
    d = _math_s(nt, 'SUBTRACT', vat.outputs['Fac'], _math_s(nt, 'MULTIPLY', noise, erosion))
    d = _ramp(nt, d, 0.02, 0.35)
    nt.links.new(_math_s(nt, 'MULTIPLY', d, density / max(1.0, size / 60.0)), pv.inputs['Density'])
    nt.links.new(pv.outputs[0], out.inputs['Volume'])
    ng = bpy.data.node_groups.new(obj.name + '_cloudvol', 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = ng.nodes.new('NodeGroupInput'); go = ng.nodes.new('NodeGroupOutput')
    mv = ng.nodes.new('GeometryNodeMeshToVolume')
    mv.inputs['Resolution Mode'].default_value = 'Amount'
    mv.inputs['Voxel Amount'].default_value = voxels
    mv.inputs['Interior Band Width'].default_value = 0.2
    mv.inputs['Density'].default_value = 1.0
    sm = ng.nodes.new('GeometryNodeSetMaterial'); sm.inputs['Material'].default_value = mat
    # 떨어져 떠 있는 작은 덩어리(가장 큰 덩어리의 20% 미만인 섬)는 지운다 — '공 하나가 떠 있는' 구름 방지.
    # 겹친 덩어리들은 앞의 복셀 재구성(REMESH)으로 이미 하나로 붙어 있다.
    isl = ng.nodes.new('GeometryNodeInputMeshIsland')
    acc = ng.nodes.new('GeometryNodeAccumulateField'); acc.inputs[0].default_value = 1.0
    ng.links.new(isl.outputs['Island Index'], acc.inputs['Group ID'] if 'Group ID' in acc.inputs else acc.inputs[1])
    stat = ng.nodes.new('GeometryNodeAttributeStatistic'); stat.data_type = 'FLOAT'; stat.domain = 'POINT'
    ng.links.new(gi.outputs[0], stat.inputs['Geometry']); ng.links.new(acc.outputs['Total'], stat.inputs['Attribute'])
    thr = ng.nodes.new('ShaderNodeMath'); thr.operation = 'MULTIPLY'; thr.inputs[1].default_value = 0.2
    ng.links.new(stat.outputs['Max'], thr.inputs[0])
    cmp = ng.nodes.new('FunctionNodeCompare'); cmp.data_type = 'FLOAT'; cmp.operation = 'LESS_THAN'
    ng.links.new(acc.outputs['Total'], cmp.inputs[0]); ng.links.new(thr.outputs[0], cmp.inputs[1])
    dl = ng.nodes.new('GeometryNodeDeleteGeometry'); dl.domain = 'POINT'
    ng.links.new(gi.outputs[0], dl.inputs['Geometry']); ng.links.new(cmp.outputs[0], dl.inputs['Selection'])
    ng.links.new(dl.outputs[0], mv.inputs['Mesh']); ng.links.new(mv.outputs[0], sm.inputs['Geometry']); ng.links.new(sm.outputs[0], go.inputs[0])
    rm = obj.modifiers.new(TAG + '_merge', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = size / 90
    obj.modifiers.new(TAG + '_cloudvol', 'NODES').node_group = ng
    obj.visible_shadow = False
    return True


def surface_cloud(obj, seed=0):
    """빠른 구름(부피 대비 약 1/15 시간): 덩어리를 하나로 녹이고(복셀 재구성) 콜리플라워 요철을 얹은 뒤,
    빛이 속으로 스며드는 재질(표면 아래 산란) + 윤곽 쪽으로 갈수록 비치게(솜털 가장자리) + 아래쪽은 회청색 그늘."""
    if obj.type != 'MESH' or any(m.name == TAG + '_melt' for m in obj.modifiers):
        return False
    size = max(obj.dimensions) / max(obj.scale)
    rm = obj.modifiers.new(TAG + '_melt', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = size / 150; rm.use_smooth_shade = True
    for i, (ns, st) in enumerate(((size / 14, size / 32), (size / 45, size / 110))):   # 큰 봉우리 + 작은 콜리플라워
        tx = bpy.data.textures.new(f'{obj.name}_puff{i}', 'CLOUDS'); tx.noise_scale = ns; tx.noise_depth = 2; tx.noise_basis = 'ORIGINAL_PERLIN'
        dp = obj.modifiers.new(f'{TAG}_puff{i}', 'DISPLACE'); dp.texture = tx; dp.strength = st; dp.mid_level = 0.4; dp.texture_coords = 'OBJECT'
    sm = obj.modifiers.new(TAG + '_soft', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 2
    m = bpy.data.materials.new(obj.name + '_cloudsurf'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    b.inputs['Roughness'].default_value = 1.0; b.inputs['Specular IOR Level'].default_value = 0.0
    b.inputs['Subsurface Weight'].default_value = 1.0; b.inputs['Subsurface Scale'].default_value = size / 12
    b.inputs['Subsurface Radius'].default_value = (1.0, 1.0, 1.0)
    tc = nt.nodes.new('ShaderNodeTexCoord'); sz = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sz.inputs[0])
    col = _mix(nt, lin('#b9c6da'), (1.0, 1.0, 1.0, 1), _ramp(nt, sz.outputs['Z'], 0.05, 0.55))
    nt.links.new(col, b.inputs['Base Color']); nt.links.new(col, b.inputs['Subsurface Radius'])
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    edge = _ramp(nt, lw.outputs['Facing'], 0.55, 0.92)          # 윤곽(시선과 나란한 면) → 비침
    fz = _noise(nt, _vec(nt), 40.0 / size, 4.0)
    edge = _math_s(nt, 'MULTIPLY', edge, _ramp(nt, fz, 0.3, 0.6))
    tp = nt.nodes.new('ShaderNodeBsdfTransparent'); ms = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(edge, ms.inputs[0]); nt.links.new(b.outputs[0], ms.inputs[1]); nt.links.new(tp.outputs[0], ms.inputs[2])
    nt.links.new(ms.outputs[0], out.inputs['Surface'])
    m.surface_render_method = 'BLENDED'
    obj.data.materials.clear(); obj.data.materials.append(m)
    obj.visible_shadow = False
    return True


TILE = {'draft': '8', 'semi': '4', 'high': '4', 'final': '2'}


def setup_volumes(far=4000.0, quality='high'):
    ee = bpy.context.scene.eevee
    ee.volumetric_end = far
    ee.volumetric_start = 1.0
    # 측정(1080p, RX 6750 XT): 타일 2·128 단계·그림자 32 = 프레임당 약 60초 / 타일 4·64·16 = 아래 결과로 기본값 결정
    ee.volumetric_tile_size = TILE.get(quality, '4')
    ee.volumetric_samples = 64
    ee.volumetric_sample_distribution = 0.95
    ee.use_volumetric_shadows = True
    ee.volumetric_shadow_samples = 16


# ====================================================================== 4) 먼 산(지형)
def _vnoise(x, y, seed):
    """결정적 값 잡음(격자 해시 + 부드러운 보간), numpy."""
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    xf, yf = x - xi, y - yi

    def h(i, j):
        v = (i * 374761393 + j * 668265263 + seed * 2147483647) & 0xFFFFFFFF
        v = (v ^ (v >> 13)) * 1274126177 & 0xFFFFFFFF
        return (v & 0xFFFF) / 65535.0
    u, v = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)
    a, b, c, d = h(xi, yi), h(xi + 1, yi), h(xi, yi + 1), h(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


def ridged(x, y, seed, octaves=7, lac=2.05, gain=0.5):
    tot, amp, freq, prev = 0.0, 0.5, 1.0, 1.0
    for o in range(octaves):
        n = 1 - np.abs(_vnoise(x * freq, y * freq, seed + o * 31) * 2 - 1)
        n = n * n * prev
        tot = tot + n * amp
        prev = np.clip(n * 1.6, 0, 1)
        freq *= lac; amp *= gain
    return tot


def mountain_range(name, x0, x1, y_near, depth, peak, seed=1, res=8.0, base_z=-20.0, forest='#3f6b45', rock='#7d7a72', haze_far=False):
    """능선·골짜기가 있는 산줄기 메시(Blender 좌표: 깊이 = +Y 방향). 정점 속성 'ai3d_valley'(골짜기 0~1), 'ai3d_h'(높이 비율)."""
    nx = int((x1 - x0) / res) + 1; ny = int(depth / res) + 1
    xs = np.linspace(x0, x1, nx); ys = np.linspace(0, depth, ny)
    X, Y = np.meshgrid(xs, ys)
    k = 1.0 / 900.0
    r = ridged(X * k, Y * k * 1.3, seed)
    macro = 0.55 + 0.45 * _vnoise(X / 2600.0, Y / 2600.0 + 3, seed + 99)
    prof = np.clip(np.sin(np.clip(Y / depth, 0, 1) * math.pi) ** 0.7, 0, 1)   # 앞뒤 끝은 땅으로
    ex = np.clip(np.minimum(X - x0, x1 - X) / ((x1 - x0) * 0.12), 0, 1)      # 좌우 끝도 땅으로(뚝 잘린 단면이 화면에 들어오면 '산이 솟는' 것처럼 보인다)
    prof = prof * (ex * ex * (3 - 2 * ex))
    Z = base_z + peak * (r / r.max()) * macro * prof * 1.4
    # 골짜기/능선 정도: 라플라시안
    lap = np.zeros_like(Z)
    lap[1:-1, 1:-1] = (Z[1:-1, :-2] + Z[1:-1, 2:] + Z[:-2, 1:-1] + Z[2:, 1:-1] - 4 * Z[1:-1, 1:-1])
    valley = np.clip(lap / (np.percentile(np.abs(lap), 95) + 1e-6), -1, 1) * 0.5 + 0.5
    hrat = (Z - Z.min()) / (Z.max() - Z.min() + 1e-6)
    verts = np.stack([X.ravel(), (y_near + Y).ravel(), Z.ravel()], 1).astype(np.float32)
    ii = np.arange(nx * ny).reshape(ny, nx)
    q = np.stack([ii[:-1, :-1].ravel(), ii[:-1, 1:].ravel(), ii[1:, 1:].ravel(), ii[1:, :-1].ravel()], 1)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(len(q) * 4); me.loops.foreach_set('vertex_index', q.ravel().astype(np.int32))
    me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, len(q) * 4, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(q), dtype=bool))
    for nm, arr in (('ai3d_valley', valley), ('ai3d_h', hrat)):
        a = me.attributes.new(nm, 'FLOAT', 'POINT'); a.data.foreach_set('value', arr.ravel().astype(np.float32))
    me.materials.append(mountain_material(name + '_mat', forest, rock, crown=max(12.0, res * 1.2)))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def mountain_material(name, forest, rock, crown=12.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = 0.9; b.inputs['Specular IOR Level'].default_value = 0.2
    vo = _vec(nt)
    va = nt.nodes.new('ShaderNodeAttribute'); va.attribute_name = 'ai3d_valley'; va.attribute_type = 'GEOMETRY'
    ha = nt.nodes.new('ShaderNodeAttribute'); ha.attribute_name = 'ai3d_h'; ha.attribute_type = 'GEOMETRY'
    # 숲 수관: 지름 ~12m 의 셀 + 셀 경계 그늘
    cr = nt.nodes.new('ShaderNodeTexVoronoi'); cr.inputs['Scale'].default_value = 1.0 / crown; nt.links.new(vo, cr.inputs['Vector'])   # 셀 = 화면에서 몇 px 이상(멀수록 숲 덩어리)
    crown_m = _ramp(nt, cr.outputs['Distance'], 0.0, 0.5)
    patch = _noise(nt, vo, 0.33 / crown / 8, 5.0)
    fc = lin(forest)
    dark = tuple(v * 0.45 for v in fc[:3]) + (1,); light = tuple(min(1, v * 1.35) for v in fc[:3]) + (1,)
    col = _mix(nt, dark, light, crown_m)
    col = _mix(nt, col, _mix(nt, col, (0.8, 0.95, 0.75, 1), 1.0, 'MULTIPLY'), _ramp(nt, patch, 0.4, 0.7))
    # 가파른 곳은 바위
    nz = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(nz.outputs['Normal'], sep.inputs[0])
    steep = _ramp(nt, sep.outputs['Z'], 0.72, 0.55)
    col = _mix(nt, col, lin(rock), _math_s(nt, 'MULTIPLY', steep, 0.8))
    # 골짜기는 어둡게(그늘·습한 숲), 능선은 밝게
    col = _mix(nt, col, _mix(nt, col, (0.55, 0.6, 0.62, 1), 1.0, 'MULTIPLY'), _ramp(nt, va.outputs['Fac'], 0.55, 0.85))
    col = _mix(nt, col, _mix(nt, col, (1.18, 1.15, 1.05, 1), 1.0, 'MULTIPLY'), _ramp(nt, va.outputs['Fac'], 0.45, 0.2))
    nt.links.new(col, b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 2.0
    nt.links.new(cr.outputs['Distance'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    return m


# ====================================================================== 5) 단색 재질 검사
def _is_flat(m):
    b = _bsdf(m)
    if b is None:
        return False
    return not any(b.inputs[k].is_linked for k in ('Base Color', 'Roughness', 'Normal') if k in b.inputs)


def audit_flat_materials(min_frac=0.01, frames=None):
    """카메라에 크게(화면의 min_frac 이상) 보이는 메시 중 질감·요철이 전혀 없는 재질을 찾는다."""
    from bpy_extras.object_utils import world_to_camera_view
    sc = bpy.context.scene; cam = sc.camera
    frames = frames or [sc.frame_current]
    flagged = {}
    for f in frames:
        sc.frame_set(f)
        for obj in sc.objects:
            if obj.type != 'MESH' or obj.hide_render or not obj.material_slots:
                continue
            pts = [world_to_camera_view(sc, cam, obj.matrix_world @ __import__('mathutils').Vector(c)) for c in obj.bound_box]
            if all(p.z <= 0 for p in pts):
                continue
            xs = [min(max(p.x, 0), 1) for p in pts if p.z > 0]; ys = [min(max(p.y, 0), 1) for p in pts if p.z > 0]
            if not xs:
                continue
            frac = (max(xs) - min(xs)) * (max(ys) - min(ys))
            if frac < min_frac:
                continue
            for s in obj.material_slots:
                if s.material and _is_flat(s.material) and not s.material.name.startswith('ai3d_'):
                    flagged[s.material.name] = max(flagged.get(s.material.name, 0), round(frac, 3))
    return flagged


# ====================================================================== 스킬 업그레이드 단계에서 한 번에 적용
OUTDOOR = ('outdoor', 'urban', 'industrial', 'ruins')
FORM_TO_WEATHER = {'metal': 'steel-paint', 'metal-panel': 'steel-paint', 'paint': 'vehicle', 'concrete': 'concrete', 'plaster': 'concrete',
                   'stone': 'concrete', 'asphalt': None, 'wood': 'wood', 'plank': 'wood', 'rubber': 'grime', 'glass': 'glass'}
ROLE_WEATHER = {'vehicle': 'vehicle', 'car-body': 'vehicle', 'train': 'vehicle', 'bridge': 'steel-paint', 'steel': 'steel-paint',
                'truss': 'steel-paint', 'pole': 'steel-paint', 'roof': 'roofing', 'building': 'concrete', 'concrete': 'concrete', 'wall': 'concrete'}


def apply_scene(manifest, quality, form_families=None, setting='studio', frames_total=1):
    """ai3d_build 가 업그레이드 모드(세미리얼)에서 부른다. 반환: 보고용 dict.
    - 바깥 장면(outdoor·urban·industrial·ruins)에서만 인공물 풍화(제품·스튜디오 장면은 깨끗해야 하므로 건드리지 않음)
    - 역할 cloud → 부피 구름, mountain → 능선 지형, 흩뿌린 풀 → 뿌리 기준 바람
    - 마지막에 검사(인스턴스 뿌리 이동, 단색 재질)"""
    rep = {}
    roles = {}
    for o in manifest.get('objects', []):
        r = (o.get('upgrade') or {}).get('role')
        if r:
            roles[o['id']] = r
    if setting in OUTDOOR:
        fams = {}
        for name, (fam, lvl) in (form_families or {}).items():
            if lvl and FORM_TO_WEATHER.get(fam):
                fams[name] = FORM_TO_WEATHER[fam]
        for o in manifest.get('objects', []):
            w = ROLE_WEATHER.get(roles.get(o['id'], ''))
            if w:
                for mn in o.get('materials', []):
                    fams[mn] = w
        rep['weathered'] = finish_hard_surfaces(families=fams)
    clouds = [bpy.data.objects.get(i) for i, r in roles.items() if r == 'cloud']
    clouds = [c for c in clouds if c]
    for c in clouds:
        for t in ([c] if c.type == 'MESH' else []) + [x for x in c.children_recursive if x.type == 'MESH']:
            volume_cloud(t, density=1.8, voxels=96, erosion=0.5, seed=len(t.name))
    if clouds:
        setup_volumes(far=6000.0, quality=quality)
        rep['volume_clouds'] = len(clouds)
    mounts = [bpy.data.objects.get(i) for i, r in roles.items() if r == 'mountain']
    made = 0
    for k, mo in enumerate([m for m in mounts if m]):
        parts = [mo] + list(mo.children_recursive)
        pts = [p.matrix_world @ __import__('mathutils').Vector(c) for p in parts if p.type == 'MESH' for c in p.bound_box]
        if not pts:
            continue
        xs, ys, zs = [p.x for p in pts], [p.y for p in pts], [p.z for p in pts]
        for p in parts:
            p.hide_render = True
        width = max(xs) - min(xs)
        mountain_range(f'ai3d_range_{mo.name}', min(xs) - width * 0.1, max(xs) + width * 0.1, min(ys), max(60.0, (max(ys) - min(ys)) * 1.6),
                       max(20.0, (max(zs) - min(zs)) * 1.05), seed=k + 3, res=max(4.0, width / 600), base_z=min(zs) - 5)
        made += 1
    if made:
        rep['mountains'] = made
    backdrop = [o for o in bpy.context.scene.objects if o.name.startswith('ai3d_range_')]
    if backdrop:
        rep['backdrop_scale'] = round(push_far(backdrop), 2)
        rep['backdrop_parallax'] = audit_backdrop_parallax(backdrop)
    if setting in OUTDOOR:
        n = 0
        for o in bpy.context.scene.objects:
            if o.name.startswith('ai3d_scatter_') and '_grass' in o.name and not o.name.startswith('ai3d_scatter_src'):
                n += add_root_wind(o, amp=0.06)
        if n:
            rep['wind'] = n
    if ((manifest.get('look') or {}).get('weather') or '') == 'rain':
        rep['wet'] = wet_surfaces(manifest, puddle=float((manifest.get('look') or {}).get('puddle', 0.45)))
    f0 = max(0, frames_total // 2)
    drift = audit_instance_drift((f0, f0 + 1))
    rep['drift_problems'] = [d for d in drift if d[3]]
    rep['flat_materials'] = audit_flat_materials(0.01, [f0])
    return rep



# ====================================================================== 7) 비 오는 장면: 젖은 바닥·물웅덩이·빗방울 잔물결·젖은 벽 (2026-11-19 rain-neon)
# manifest.look.weather == 'rain' 이면 apply_scene 이 부른다(실사형·애니풍 공통). 빗줄기 자체는 Three.js 효과 레이어(kit/fx.js rain)가 합성된다.
WET_ROLES = {'road', 'asphalt', 'street', 'sidewalk', 'pavement', 'alley', 'plaza', 'ground', 'parking'}
WET_NAMES = ('road', 'asphalt', 'street', 'sidewalk', 'pavement', 'alley_floor', 'curb', 'manhole', 'crosswalk', 'road_paint', 'gutter', 'paving')
DRY_SKIP = ('glass', 'window', 'neon', 'sign', 'screen', 'lamp', 'light', 'emiss', 'rain', 'fx_', 'interior', 'billboard')


def _time_value(nt, fps=30):
    tv = nt.nodes.new('ShaderNodeValue'); tv.name = TAG + '_time'
    fc = tv.outputs[0].driver_add('default_value'); fc.driver.expression = f'frame / {fps}'
    return tv.outputs[0]


def wet_ground(m, puddle=0.45, scale=2.6, ripple=True, fps=30):
    """바닥 재질 → 젖은 막(어둡고 매끈) + 물웅덩이(거울에 가까움, 더 어둡고 평평) + 빗방울 파문(웅덩이 안, 시간 = frame/fps).
    웅덩이 위치는 월드 좌표 잡음이라 물체가 달라도 이어진다."""
    b = _bsdf(m)
    if b is None or m.get(TAG + '_wet'):
        return False
    m[TAG + '_wet'] = 1
    nt = m.node_tree
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale, 1 / scale, 1 / scale)
    nt.links.new(geo.outputs['Position'], mp.inputs['Vector'])
    nz = _noise(nt, mp.outputs[0], 1.0, 4.0, 0.5)
    pud = _ramp(nt, nz, 1.0 - puddle - 0.035, 1.0 - puddle + 0.035)
    # 웅덩이는 위를 보는 면에만(벽·연석 옆면 제외)
    up = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Normal'], up.inputs[0])
    pud = _math_s(nt, 'MULTIPLY', pud, _ramp(nt, up.outputs['Z'], 0.85, 0.97))
    col = _src(nt, b, 'Base Color')
    wet = _mix(nt, col, (0.0, 0.0, 0.0, 1.0), 0.38)                 # 젖으면 어두워진다
    wet = _mix(nt, wet, (0.0, 0.0, 0.0, 1.0), _math_s(nt, 'MULTIPLY', pud, 0.45))
    nt.links.new(wet, b.inputs['Base Color'])
    rough = _src(nt, b, 'Roughness')
    film = _math_s(nt, 'MULTIPLY', rough, 0.42)
    r = _mix(nt, film, 0.025, pud, kind='FLOAT')
    nt.links.new(r, b.inputs['Roughness'])
    b.inputs['Specular IOR Level'].default_value = max(0.55, b.inputs['Specular IOR Level'].default_value)
    nrm_src = b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].is_linked else geo.outputs['Normal']
    vm = nt.nodes.new('ShaderNodeMix'); vm.data_type = 'VECTOR'
    nt.links.new(pud, vm.inputs[0]); nt.links.new(nrm_src, vm.inputs[4]); nt.links.new(geo.outputs['Normal'], vm.inputs[5])
    nrm = vm.outputs[1]
    if ripple:
        t = _time_value(nt, fps)
        mp2 = nt.nodes.new('ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (3.2, 3.2, 3.2)
        nt.links.new(geo.outputs['Position'], mp2.inputs['Vector'])
        vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.voronoi_dimensions = '2D'
        nt.links.new(mp2.outputs[0], vo.inputs['Vector'])
        rnd = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(vo.outputs['Color'], rnd.inputs[0])
        age = _math_s(nt, 'FRACT', _math_s(nt, 'ADD', _math_s(nt, 'MULTIPLY', t, 1.4), rnd.outputs[0]))
        rad = _math_s(nt, 'MULTIPLY', age, 0.48)
        dd = _math_s(nt, 'ABSOLUTE', _math_s(nt, 'SUBTRACT', vo.outputs['Distance'], rad))
        ring = _math_s(nt, 'SUBTRACT', 1.0, _ramp(nt, dd, 0.0, 0.035))
        h = _math_s(nt, 'MULTIPLY', _math_s(nt, 'MULTIPLY', ring, _math_s(nt, 'SUBTRACT', 1.0, age)), pud)
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.35; bp.inputs['Distance'].default_value = 0.01
        nt.links.new(h, bp.inputs['Height']); nt.links.new(nrm, bp.inputs['Normal'])
        nrm = bp.outputs['Normal']
    nt.links.new(nrm, b.inputs['Normal'])
    return True


def _is_emissive(b):
    """발광 재질인지(채널 값 노드·질감 연결까지 따라가서 판단)."""
    st = b.inputs['Emission Strength']
    if not st.is_linked and st.default_value <= 0.05:
        return False
    if st.is_linked:
        n = st.links[0].from_node
        if n.type == 'VALUE' and n.outputs[0].default_value <= 0.05:
            return False
    c = b.inputs['Emission Color']
    if not c.is_linked:
        return max(c.default_value[:3]) > 0.01
    n = c.links[0].from_node
    if n.type == 'RGB':
        return max(n.outputs[0].default_value[:3]) > 0.01
    return True


def wet_wall(m, amount=0.5):
    """비에 젖은 벽·물체: 조금 어둡고 덜 거칠게(물기). 유리·발광·간판은 그대로."""
    b = _bsdf(m)
    if b is None or m.get(TAG + '_wet') or any(k in m.name.lower() for k in DRY_SKIP):
        return False
    if _is_emissive(b):
        return False
    m[TAG + '_wet'] = 1
    nt = m.node_tree
    nt.links.new(_mix(nt, _src(nt, b, 'Base Color'), (0.0, 0.0, 0.0, 1.0), 0.18 * amount), b.inputs['Base Color'])
    nt.links.new(_math_s(nt, 'MULTIPLY', _src(nt, b, 'Roughness'), 1.0 - 0.35 * amount), b.inputs['Roughness'])
    return True


def wet_surfaces(manifest, puddle=0.45):
    """역할·재질 이름으로 바닥을 찾아 wet_ground, 나머지 바깥 재질은 wet_wall. 넓고 평평한 바닥에는 평면 반사 프로브.
    반환: {'wet_ground': n, 'wet_walls': n, 'planar': n}"""
    from mathutils import Vector
    roles = {o['id']: (o.get('upgrade') or {}).get('role') for o in manifest.get('objects', [])}
    ground_mats, ground_objs = set(), []
    for o in manifest.get('objects', []):
        if roles.get(o['id']) in WET_ROLES:
            ground_mats.update(o.get('materials', []))
            ob = bpy.data.objects.get(o['id'])
            if ob:
                ground_objs += [x for x in [ob] + list(ob.children_recursive) if x.type == 'MESH']
    for m in bpy.data.materials:
        if any(k in m.name.lower() for k in WET_NAMES):
            ground_mats.add(m.name)
    n_g = sum(1 for mn in ground_mats if bpy.data.materials.get(mn) and wet_ground(bpy.data.materials[mn], puddle))
    n_w = sum(1 for m in list(bpy.data.materials) if m.users and wet_wall(m))
    n_p = 0
    for ob in ground_objs:
        d = ob.dimensions
        if d.x * d.y < 30 or d.z > 0.6:
            continue
        pts = [ob.matrix_world @ Vector(v) for v in ob.bound_box]
        c = sum(pts, Vector()) / 8
        pr = bpy.data.lightprobes.new(ob.name + '_wetplane', 'PLANE'); po = bpy.data.objects.new(ob.name + '_wetplane', pr)
        po.location = (c.x, c.y, max(p.z for p in pts) + 0.002)
        po.scale = (d.x / 2 + 1, d.y / 2 + 1, 1)
        bpy.context.scene.collection.objects.link(po); n_p += 1
    return {'wet_ground': n_g, 'wet_walls': n_w, 'planar': n_p}


def toon_wet_ground(m, puddle=0.45, scale=2.6):
    """3D 카툰용 젖은 바닥(2026-11-20 rain-alley-v2: toon 은 실사 보강을 건너뛰어 Blender 에서 젖은 길이 사라졌다).
    계단 음영(presets._toon_shade) 뒤에 부른다. 지금 표면 셰이더를 어둡게 + 반사(Glossy → Shader to RGB → 3단으로 끊음)를 더한다.
    웅덩이는 경계가 또렷한 평평한 모양(만화식), 웅덩이 안은 반사가 더 강하다."""
    if not m or not m.use_nodes or m.get(TAG + '_toonwet'):
        return False
    nt = m.node_tree
    outs = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']
    out = next((n for n in outs if n.is_active_output), outs[0] if outs else None)
    if out is None or not out.inputs['Surface'].is_linked:
        return False
    m[TAG + '_toonwet'] = 1
    cur = out.inputs['Surface'].links[0].from_socket
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale, 1 / scale, 1 / scale)
    nt.links.new(geo.outputs['Position'], mp.inputs['Vector'])
    nz = _noise(nt, mp.outputs[0], 1.0, 2.0, 0.4)
    pud = _ramp(nt, nz, 1.0 - puddle - 0.006, 1.0 - puddle + 0.006)       # 또렷한 경계
    up = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Normal'], up.inputs[0])
    pud = _math_s(nt, 'MULTIPLY', pud, _ramp(nt, up.outputs['Z'], 0.85, 0.97))
    black = nt.nodes.new('ShaderNodeEmission'); black.inputs['Color'].default_value = (0, 0, 0, 1)
    dark = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(_math_s(nt, 'ADD', _math_s(nt, 'MULTIPLY', pud, 0.25), 0.3), dark.inputs['Fac'])
    nt.links.new(cur, dark.inputs[1]); nt.links.new(black.outputs[0], dark.inputs[2])
    gl = nt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.06; gl.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = nt.nodes.new('ShaderNodeShaderToRGB'); nt.links.new(gl.outputs[0], s2r.inputs[0])
    snap = nt.nodes.new('ShaderNodeVectorMath'); snap.operation = 'SNAP'; snap.inputs[1].default_value = (0.25, 0.25, 0.25)
    nt.links.new(s2r.outputs['Color'], snap.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(snap.outputs[0], em.inputs['Color'])
    nt.links.new(_math_s(nt, 'ADD', _math_s(nt, 'MULTIPLY', pud, 0.55), 0.3), em.inputs['Strength'])
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(dark.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])
    return True


def toon_wet_surfaces(manifest, puddle=0.45):
    """toon + 비: 바닥 재질을 찾아 toon_wet_ground, 넓은 바닥에 평면 반사 프로브. 벽은 손대지 않는다(카툰은 면이 평평해야 읽힌다).
    반환: {'toon_wet_ground': n, 'planar': n}"""
    from mathutils import Vector
    roles = {o['id']: (o.get('upgrade') or {}).get('role') for o in manifest.get('objects', [])}
    ground_mats, ground_objs = set(), []
    for o in manifest.get('objects', []):
        if roles.get(o['id']) in WET_ROLES:
            ground_mats.update(o.get('materials', []))
            ob = bpy.data.objects.get(o['id'])
            if ob:
                ground_objs += [x for x in [ob] + list(ob.children_recursive) if x.type == 'MESH']
    for m in bpy.data.materials:
        if any(k in m.name.lower() for k in WET_NAMES):
            ground_mats.add(m.name)
    n_g = sum(1 for mn in ground_mats if bpy.data.materials.get(mn) and toon_wet_ground(bpy.data.materials[mn], puddle))
    n_p = 0
    for ob in ground_objs:
        d = ob.dimensions
        if d.x * d.y < 30 or d.z > 0.6:
            continue
        pts = [ob.matrix_world @ Vector(v) for v in ob.bound_box]
        c = sum(pts, Vector()) / 8
        pr = bpy.data.lightprobes.new(ob.name + '_wetplane', 'PLANE'); po = bpy.data.objects.new(ob.name + '_wetplane', pr)
        po.location = (c.x, c.y, max(p.z for p in pts) + 0.002)
        po.scale = (d.x / 2 + 1, d.y / 2 + 1, 1)
        bpy.context.scene.collection.objects.link(po); n_p += 1
    return {'toon_wet_ground': n_g, 'planar': n_p}


# ====================================================================== 6) 먼 배경은 실제 거리로 (2026-11-19 "뒤의 산이 솟아오른다")
# 실패: 먼 산을 1~2km 에 두고 크기만 산처럼 → 카메라가 옆으로 90m 가는 동안 앞산·뒷산이 서로 수십 px 엇갈려 뒷산이 '솟아오르는' 것처럼 보임.
# 실제 먼 산은 10~30km. 같은 화면 크기를 유지하며 멀리 보내면(카메라 기준 확대) 엇갈림이 거의 사라진다.
def camera_center(frames):
    sc = bpy.context.scene; cur = sc.frame_current; pts = []
    for f in frames:
        sc.frame_set(f); pts.append(sc.camera.matrix_world.translation.copy())
    sc.frame_set(cur)
    c = pts[0] * 0
    for p in pts:
        c += p
    return c / len(pts)


def push_far(objs, target=None, frames=None, clip=200000.0, limit_px=10.0):
    """objs(산·먼 숲 등 배경)를 카메라 경로 중심 기준으로 확대해 가장 가까운 점이 target(m) 이 되게 한다.
    카메라에서 본 크기·방향은 그대로(중심에서 확대), 카메라 이동에 따른 시차만 줄어든다."""
    from mathutils import Vector, Matrix
    sc = bpy.context.scene
    frames = frames or list(range(sc.frame_start, sc.frame_end + 1, max(1, (sc.frame_end - sc.frame_start) // 12)))
    c = camera_center(frames)

    def nearest(o):   # 바운딩 박스 위 가장 가까운 점(모서리가 아니라 — 넓은 산줄기는 정면이 가장 가깝다)
        li = o.matrix_world.inverted() @ c
        bb = [Vector(v) for v in o.bound_box]
        lo = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); hi = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        q = Vector((min(max(li.x, lo.x), hi.x), min(max(li.y, lo.y), hi.y), min(max(li.z, lo.z), hi.z)))
        return ((o.matrix_world @ q) - c).length
    near = min(nearest(o) for o in objs)
    if target is None:   # 카메라 이동 거리로 필요한 거리 계산: 이동 × 초점(px) / 허용 px
        sc.frame_set(frames[0]); p0 = sc.camera.matrix_world.translation.copy()
        travel = max((sc.camera.matrix_world.translation - p0).length for f in frames if sc.frame_set(f) is None)
        focal_px = sc.camera.data.lens / sc.camera.data.sensor_width * sc.render.resolution_x
        target = max(8000.0, travel * focal_px / limit_px)
    if near <= 0 or near >= target:
        return 1.0
    k = target / near
    M = Matrix.Translation(c) @ Matrix.Scale(k, 4) @ Matrix.Translation(-c)
    for o in objs:
        o.matrix_world = M @ o.matrix_world
    for cam in [o for o in sc.objects if o.type == 'CAMERA']:
        cam.data.clip_end = max(cam.data.clip_end, clip)
    sc.frame_set(frames[0])
    return k


def audit_backdrop_parallax(objs, frames=None, limit_px=12.0):
    """배경(산 등)이 카메라 '이동'만으로 화면에서 얼마나 미끄러지는지(px). 회전 효과는 빼고 잰다.
    limit_px 를 넘으면 그 배경은 너무 가깝다 → push_far 로 멀리."""
    from mathutils import Vector
    sc = bpy.context.scene; cam = sc.camera
    frames = frames or list(range(sc.frame_start, sc.frame_end + 1, max(1, (sc.frame_end - sc.frame_start) // 12)))
    cur = sc.frame_current
    sc.frame_set(frames[0])
    focal_px = cam.data.lens / cam.data.sensor_width * sc.render.resolution_x
    c0 = cam.matrix_world.translation.copy()
    out = []
    for o in objs:
        p = o.matrix_world @ (sum((Vector(v) for v in o.bound_box), Vector()) / 8)
        worst = 0.0
        for f in frames:
            sc.frame_set(f); ct = cam.matrix_world.translation
            a = (p - c0).normalized(); b = (p - ct).normalized()
            worst = max(worst, math.acos(max(-1.0, min(1.0, a.dot(b)))) * focal_px)
        out.append((o.name, round(worst, 1), worst > limit_px))
    sc.frame_set(cur)
    return out
