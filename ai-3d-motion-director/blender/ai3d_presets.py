# Blender 업그레이드 프리셋 — 재질·바닥·월드·소프트박스·컴포지터·장치 선택
# 원칙: 연출(위치·움직임·타이밍·색 의도)은 건드리지 않고 표면·빛·공기만 좋아지게 한다.
#       프리셋은 Three.js 의 기본색(채널 값)을 그대로 쓰고 그 위에 미세 디테일을 얹는다.
import bpy
import math
from math import pi as math_pi, cos, sin
from mathutils import Vector

INPUT = {'color': 'Base Color', 'emissive': 'Emission Color', 'emissiveIntensity': 'Emission Strength', 'opacity': 'Alpha',
         'roughness': 'Roughness', 'metalness': 'Metallic', 'transmission': 'Transmission Weight'}
FX = 'ai3d_fx'  # 업그레이드가 추가한 노드 표시(다시 적용할 때 지운다)
K_EMISSION = 1.0


def bsdf_of(m):
    if not m.use_nodes:
        m.use_nodes = True
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return n
    return None


def linked_from(sock):
    return sock.links[0].from_socket if sock.is_linked else None


def set_param(node, prop, v):
    if node.type == 'RGB':
        node.outputs[0].default_value = (v[0], v[1], v[2], 1.0)
    else:
        node.outputs[0].default_value = float(v) * (K_EMISSION if prop == 'emissiveIntensity' else 1.0)


def ensure_param_nodes(m, rec, info):
    """재질 채널마다 값 노드(ai3d_<prop>)를 만들어 BSDF 입력에 연결한다. 텍스처가 연결된 입력은 건드리지 않는다."""
    b = bsdf_of(m)
    if b is None:
        return None
    nt = m.node_tree
    params = {}
    y = 300
    for prop, inp_name in INPUT.items():
        if prop not in rec:
            continue
        inp = b.inputs.get(inp_name)
        if inp is None:
            continue
        animated = not isinstance(rec[prop], dict)
        if inp.is_linked and prop in ('color', 'roughness', 'metalness') and not animated:
            continue  # 텍스처 유지
        tex = None
        mul = nt.nodes.get(f'ai3d_{prop}_mul')
        if prop == 'emissive' and (mul is not None or inp.is_linked):
            # 발광 질감(간판 글자·창 안쪽 그림)은 유지하고 채널 색을 곱한다(2026-11-19 rain-neon: 끊으면 간판이 흰 판이 됨)
            tex = mul.inputs[6].links[0].from_socket if mul is not None and mul.inputs[6].is_linked else linked_from(inp)
        if inp.is_linked:
            for l in list(inp.links):
                nt.links.remove(l)
        name = f'ai3d_{prop}'
        node = nt.nodes.get(name)
        if node is None:
            node = nt.nodes.new('ShaderNodeRGB' if prop in ('color', 'emissive') else 'ShaderNodeValue')
            node.name = node.label = name
            node.location = (b.location.x - 700, y)
            y -= 160
        v0 = rec[prop]['const'] if isinstance(rec[prop], dict) else rec[prop][0]
        if prop == 'transmission' and hasattr(m, 'use_raytrace_refraction'):
            vals = [rec[prop]['const']] if isinstance(rec[prop], dict) else rec[prop]
            if max(vals) > 0:
                m.use_raytrace_refraction = True
                if hasattr(m, 'thickness_mode'):
                    m.thickness_mode = 'SLAB'  # 얇은 판(유리) — 기본(SPHERE)은 화면이 크게 굴절돼 아래층이 겹쳐 보인다
        set_param(node, prop, v0)
        if tex is not None:
            if mul is None:
                mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
                mul.name = mul.label = f'ai3d_{prop}_mul'; mul.inputs[0].default_value = 1.0
                mul.location = (b.location.x - 350, y)
            if not mul.inputs[6].is_linked:
                nt.links.new(tex, mul.inputs[6])
            nt.links.new(node.outputs[0], mul.inputs[7])
            nt.links.new(mul.outputs[2], inp)
        else:
            nt.links.new(node.outputs[0], inp)
        params[prop] = node
    op = rec.get('opacity')
    if op is not None:
        vals = [op['const']] if isinstance(op, dict) else op
        if min(vals) < 0.999 or info.get('transparent'):
            m.surface_render_method = 'BLENDED' if not isinstance(op, dict) else 'DITHERED'
            m.use_transparency_overlap = True
    return params


def find_params(m):
    if not m.use_nodes:
        return {}
    return {n.name[5:]: n for n in m.node_tree.nodes if n.name.startswith('ai3d_') and n.name[5:] in INPUT}


def _clear_fx(m):
    nt = m.node_tree
    for n in [n for n in nt.nodes if n.label == FX]:
        nt.nodes.remove(n)


def _node(nt, kind, loc, **props):
    n = nt.nodes.new(kind)
    n.label = FX
    n.location = loc
    for k, v in props.items():
        setattr(n, k, v)
    return n


def _source(b, name, params, prop):
    """BSDF 입력의 현재 값 소스(값 노드·텍스처 출력). 없으면 기본값으로 Value 노드를 만든다."""
    inp = b.inputs[name]
    s = linked_from(inp)
    if s is not None:
        return s
    nt = b.id_data
    v = _node(nt, 'ShaderNodeValue' if inp.type == 'VALUE' else 'ShaderNodeRGB', (b.location.x - 600, b.location.y))
    if inp.type == 'VALUE':
        v.outputs[0].default_value = inp.default_value
    else:
        v.outputs[0].default_value = tuple(inp.default_value)
    return v.outputs[0]


def _coords(nt, x, y, scale=1.0):
    tc = _node(nt, 'ShaderNodeTexCoord', (x - 400, y))
    mp = _node(nt, 'ShaderNodeMapping', (x - 200, y))
    mp.inputs['Scale'].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    return mp.outputs['Vector']


def _noise(nt, x, y, scale, detail=6.0, rough=0.55, vec=None):
    n = _node(nt, 'ShaderNodeTexNoise', (x, y))
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    if vec is not None:
        nt.links.new(vec, n.inputs['Vector'])
    return n


def _rough_variation(b, params, amount, scale=40.0):
    nt = b.id_data
    src = _source(b, 'Roughness', params, 'roughness')
    n = _noise(nt, b.location.x - 900, b.location.y - 300, scale, vec=_coords(nt, b.location.x - 900, b.location.y - 300))
    mr = _node(nt, 'ShaderNodeMapRange', (b.location.x - 600, b.location.y - 300))
    mr.inputs['To Min'].default_value = -amount
    mr.inputs['To Max'].default_value = amount
    nt.links.new(n.outputs['Fac'], mr.inputs['Value'])
    add = _node(nt, 'ShaderNodeMath', (b.location.x - 300, b.location.y - 250), operation='ADD', use_clamp=True)
    nt.links.new(src, add.inputs[0])
    nt.links.new(mr.outputs['Result'], add.inputs[1])
    nt.links.new(add.outputs[0], b.inputs['Roughness'])


def _bump(b, strength, scale, distance=0.002, detail=8.0):
    nt = b.id_data
    n = _noise(nt, b.location.x - 900, b.location.y - 650, scale, detail=detail, vec=_coords(nt, b.location.x - 900, b.location.y - 650))
    bp = _node(nt, 'ShaderNodeBump', (b.location.x - 300, b.location.y - 600))
    bp.inputs['Strength'].default_value = strength
    bp.inputs['Distance'].default_value = distance
    nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return bp


def _color_variation(b, params, amount, scale=6.0):
    nt = b.id_data
    src = _source(b, 'Base Color', params, 'color')
    n = _noise(nt, b.location.x - 900, b.location.y + 250, scale, vec=_coords(nt, b.location.x - 900, b.location.y + 250))
    mr = _node(nt, 'ShaderNodeMapRange', (b.location.x - 600, b.location.y + 250))
    mr.inputs['To Min'].default_value = 1 - amount
    mr.inputs['To Max'].default_value = 1 + amount
    nt.links.new(n.outputs['Fac'], mr.inputs['Value'])
    mul = _node(nt, 'ShaderNodeMix', (b.location.x - 300, b.location.y + 250))
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0
    nt.links.new(src, mul.inputs[6])
    comb = _node(nt, 'ShaderNodeCombineColor', (b.location.x - 450, b.location.y + 120))
    for i in range(3):
        nt.links.new(mr.outputs['Result'], comb.inputs[i])
    nt.links.new(comb.outputs[0], mul.inputs[7])
    nt.links.new(mul.outputs[2], b.inputs['Base Color'])


def _set(b, name, value, params, prop=None):
    """값 노드(애니메이션)가 연결돼 있지 않을 때만 기본값을 바꾼다."""
    if prop and prop in params:
        return
    inp = b.inputs.get(name)
    if inp is not None and not inp.is_linked:
        inp.default_value = value


def _origins(b):
    """BSDF 입력마다 업그레이드(FX) 노드를 거슬러 올라간 원래 소스(정점색·텍스처·값 노드). 프리셋을 다시 적용할 때 되살린다."""
    res = {}
    for inp in b.inputs:
        if not inp.is_linked:
            continue
        s = inp.links[0].from_socket
        for _ in range(20):
            if s is None or s.node.label != FX:
                break
            cands = [i for i in s.node.inputs if i.is_linked]
            pref = [i for i in cands if i.identifier in ('A_Color', 'A_Float', 'A_Vector', 'Normal', 'Color')] or cands
            s = pref[0].links[0].from_socket if pref else None
        if s is not None and s.node.label != FX:
            res[inp.name] = s
    return res


def upgrade_material(m, preset, info, params, force=False):
    if m is None:
        return
    if m.get('ai3d_preset') == (preset or 'generic') and not force:
        return
    b = bsdf_of(m)
    if b is None:
        return
    origins = _origins(b)
    _clear_fx(m)
    # 지운 노드와 함께 끊긴 원래 소스(정점색·텍스처)를 되살린다 — 끊기면 기본색(흰색)만 남는다
    for name, src in origins.items():
        inp = b.inputs.get(name)
        if inp is not None and not inp.is_linked:
            b.id_data.links.new(src, inp)
    # 지운 노드와 함께 끊긴 값 노드(애니메이션 채널) 연결을 되살린다
    params = {**find_params(m), **(params or {})}
    for prop, node in params.items():
        inp = b.inputs.get(INPUT[prop])
        if inp is not None and not inp.is_linked:
            b.id_data.links.new(node.outputs[0], inp)
    p = preset or 'generic'
    m['ai3d_preset'] = p
    metals = ('aluminum', 'steel', 'chrome', 'gold', 'copper')
    if p in metals:
        _set(b, 'Metallic', 1.0, params, 'metalness')
        if p in ('aluminum', 'steel'):
            _set(b, 'Anisotropic', 0.35, params)
            _rough_variation(b, params, 0.05, 30)
            _bump(b, 0.04, 260, 0.001)
        elif p == 'chrome':
            _rough_variation(b, params, 0.015, 20)
        else:
            _rough_variation(b, params, 0.04, 25)
            _bump(b, 0.02, 200, 0.001)
    elif p in ('glass', 'glass-tinted', 'water', 'ice'):
        _set(b, 'Transmission Weight', 1.0 if p != 'water' else 0.95, params, 'transmission')
        _set(b, 'Roughness', 0.0 if p == 'glass' else 0.02, params, 'roughness')
        _set(b, 'IOR', {'water': 1.333, 'ice': 1.31}.get(p, 1.5), params)
        if hasattr(m, 'use_raytrace_refraction'):
            m.use_raytrace_refraction = True
        if hasattr(m, 'thickness_mode'):
            m.thickness_mode = 'SLAB'
        if p == 'ice':
            _bump(b, 0.08, 18, 0.01)
    elif p == 'glass-back':
        # 무광(서리) 유리 뒷판: 기본색 유지, 거친 바탕 + 매끈한 코팅
        _set(b, 'Roughness', 0.32, params, 'roughness')
        _set(b, 'Coat Weight', 1.0, params)
        _set(b, 'Coat Roughness', 0.03, params)
        _rough_variation(b, params, 0.05, 60)
    elif p == 'plastic-gloss':
        _set(b, 'Coat Weight', 0.6, params)
        _set(b, 'Coat Roughness', 0.06, params)
        _rough_variation(b, params, 0.03, 40)
    elif p in ('plastic-matte', 'rubber', 'matte'):
        _rough_variation(b, params, 0.07, 50)
        _bump(b, 0.06 if p != 'rubber' else 0.1, 380, 0.0008)
    elif p == 'pcb':
        _pcb(b, params)
    elif p == 'screen':
        _screen(b, params)
    elif p in ('paint', 'ceramic'):
        _set(b, 'Coat Weight', 1.0 if p == 'paint' else 0.5, params)
        _set(b, 'Coat Roughness', 0.05, params)
        _rough_variation(b, params, 0.03, 30)
    elif p in ('rock', 'sand', 'soil'):
        _color_variation(b, params, 0.18, 5.0)
        _rough_variation(b, params, 0.06, 12)
        _bump(b, 0.5 if p == 'rock' else 0.25, 14 if p == 'rock' else 60, 0.02)
    elif p == 'wood':
        _color_variation(b, params, 0.15, 3.0)
        _bump(b, 0.08, 120, 0.002)
    elif p == 'fabric':
        _set(b, 'Sheen Weight', 0.6, params)
        _bump(b, 0.12, 500, 0.0006)
    elif p in ('skin', 'tissue'):
        _set(b, 'Subsurface Weight', 0.35 if p == 'skin' else 0.5, params)
        _set(b, 'Subsurface Scale', 0.05, params)
        _rough_variation(b, params, 0.06, 25)
        _bump(b, 0.05, 300, 0.0008)
    elif p == 'lava':
        _color_variation(b, params, 0.3, 4.0)
        _bump(b, 0.6, 8, 0.03)
    elif p == 'foliage':
        _set(b, 'Subsurface Weight', 0.2, params)
        _color_variation(b, params, 0.15, 8.0)
    elif p == 'emissive':
        pass
    else:  # generic: '플라스틱 장난감' 느낌만 없앤다
        _rough_variation(b, params, 0.03, 35)


def _pcb(b, params):
    nt = b.id_data
    _set(b, 'Roughness', 0.42, params, 'roughness')
    vec = _coords(nt, b.location.x - 1300, b.location.y + 500, 1.0)
    vor = _node(nt, 'ShaderNodeTexVoronoi', (b.location.x - 1000, b.location.y + 500))
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.voronoi_dimensions = '2D'
    vor.inputs['Scale'].default_value = 44.0
    nt.links.new(vec, vor.inputs['Vector'])
    ramp = _node(nt, 'ShaderNodeValToRGB', (b.location.x - 750, b.location.y + 500))
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
    ramp.color_ramp.elements[1].position = 0.03
    ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
    nt.links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
    src = _source(b, 'Base Color', params, 'color')
    mix = _node(nt, 'ShaderNodeMix', (b.location.x - 400, b.location.y + 400))
    mix.data_type = 'RGBA'
    nt.links.new(ramp.outputs['Color'], mix.inputs['Factor'])
    nt.links.new(src, mix.inputs[6])
    mix.inputs[7].default_value = (0.55, 0.42, 0.12, 1.0)  # 구리 배선
    nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    m2 = _node(nt, 'ShaderNodeMath', (b.location.x - 400, b.location.y + 200), operation='MULTIPLY')
    m2.inputs[1].default_value = 0.7
    nt.links.new(ramp.outputs['Color'], m2.inputs[0])
    nt.links.new(m2.outputs[0], b.inputs['Metallic'])
    bp = _node(nt, 'ShaderNodeBump', (b.location.x - 300, b.location.y - 600))
    bp.inputs['Strength'].default_value = 0.25
    bp.inputs['Distance'].default_value = 0.002
    nt.links.new(ramp.outputs['Color'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])


def _screen(b, params):
    """화면: 유리 코팅 + 발광색을 대각선 그라데이션으로 살짝 변조(배경화면 느낌). 발광색·세기 채널(애니메이션)은 그대로 쓴다."""
    nt = b.id_data
    _set(b, 'Roughness', 0.05, params, 'roughness')
    _set(b, 'Coat Weight', 1.0, params)
    _set(b, 'Coat Roughness', 0.02, params)
    src = _source(b, 'Emission Color', params, 'emissive')
    tc = _node(nt, 'ShaderNodeTexCoord', (b.location.x - 1200, b.location.y - 900))
    sep = _node(nt, 'ShaderNodeSeparateXYZ', (b.location.x - 1000, b.location.y - 900))
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    add = _node(nt, 'ShaderNodeMath', (b.location.x - 800, b.location.y - 900), operation='ADD')
    nt.links.new(sep.outputs['X'], add.inputs[0])
    nt.links.new(sep.outputs['Y'], add.inputs[1])
    mr = _node(nt, 'ShaderNodeMapRange', (b.location.x - 600, b.location.y - 900))
    mr.inputs['From Max'].default_value = 2.0
    mr.inputs['To Min'].default_value = 0.65
    mr.inputs['To Max'].default_value = 1.3
    nt.links.new(add.outputs[0], mr.inputs['Value'])
    mix = _node(nt, 'ShaderNodeMix', (b.location.x - 300, b.location.y - 850))
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    comb = _node(nt, 'ShaderNodeCombineColor', (b.location.x - 450, b.location.y - 1000))
    for i in range(3):
        nt.links.new(mr.outputs['Result'], comb.inputs[i])
    nt.links.new(src, mix.inputs[6])
    nt.links.new(comb.outputs[0], mix.inputs[7])
    nt.links.new(mix.outputs[2], b.inputs['Emission Color'])


def add_bevel(obj, width):
    if obj.modifiers.get('ai3d_bevel'):
        return
    md = obj.modifiers.new('ai3d_bevel', 'BEVEL')
    md.width = float(width)
    md.segments = 3
    md.limit_method = 'ANGLE'
    md.angle_limit = math.radians(35)
    md.use_clamp_overlap = True
    md.harden_normals = False


def add_subsurf(obj, levels):
    if levels <= 0 or obj.modifiers.get('ai3d_subsurf'):
        return
    md = obj.modifiers.new('ai3d_subsurf', 'SUBSURF')
    md.levels = min(levels, 2)
    md.render_levels = levels


def setup_ground(obj, up, mode, manifest):
    mats = [s.material for s in obj.material_slots if s.material]
    if up.get('shadowOnly'):
        obj.is_shadow_catcher = True
        for m in mats:
            b = bsdf_of(m)
            if b:
                b.inputs['Alpha'].default_value = 1.0
        return
    if mode == 'upgrade':
        for m in mats:
            b = bsdf_of(m)
            if b is None:
                continue
            _clear_fx(m)
            # 스튜디오 바닥: 약한 반사 + 넓은 거칠기 변화(얼룩 없는 매끈함 방지)
            _rough_variation(b, find_params(m), 0.12, 0.6)
            _bump(b, 0.03, 4.0, 0.01)


def build_world(w, env, bg, env_int, ambient, mode, quality, env_map=None, sky_camera=False):
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    out.location = (600, 0)
    cam_bg = nt.nodes.new('ShaderNodeBackground')
    cam_bg.location = (200, 200)
    cam_bg.inputs['Color'].default_value = (*bg, 1.0)
    light_bg = nt.nodes.new('ShaderNodeBackground')
    light_bg.location = (200, -100)
    amb = Vector(ambient)
    if env_map:
        # Three.js 반사 환경을 구운 HDR: 조명·반사를 원본과 같게 만든다(카메라에는 배경색)
        tex = nt.nodes.new('ShaderNodeTexEnvironment')
        tex.location = (-300, -100)
        tex.image = bpy.data.images.load(env_map, check_existing=True)
        tex.interpolation = 'Cubic'
        nt.links.new(tex.outputs['Color'], light_bg.inputs['Color'])
        light_bg.inputs['Strength'].default_value = env_int + amb.length
        if sky_camera:
            # 야외 하늘: Three.js 에서 카메라가 보던 하늘 = 같은 HDR(세기 1, environmentIntensity 는 조명에만 적용)
            nt.links.new(tex.outputs['Color'], cam_bg.inputs['Color'])
            cam_bg.inputs['Strength'].default_value = 1.0
    elif env in ('outdoor', 'sky'):
        sky = nt.nodes.new('ShaderNodeTexSky')
        sky.location = (-100, -100)
        try:
            sky.sky_type = 'MULTIPLE_SCATTERING'
        except Exception:
            pass
        nt.links.new(sky.outputs['Color'], light_bg.inputs['Color'])
        light_bg.inputs['Strength'].default_value = 0.25 * max(env_int, 0.2)
        cam_bg.inputs['Color'].default_value = (*bg, 1.0)
    else:
        # 스튜디오형 환경: 위가 밝고 아래가 어두운 그라데이션(RoomEnvironment 의 평균 밝기에 맞춘 값)
        tc = nt.nodes.new('ShaderNodeTexCoord')
        tc.location = (-700, -100)
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        sep.location = (-500, -100)
        nt.links.new(tc.outputs['Generated'], sep.inputs[0])
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.location = (-300, -100)
        top = {'studio-light': 1.0, 'space': 0.05, 'night': 0.12, 'underwater': 0.35}.get(env, 0.75)
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = (0.08, 0.08, 0.09, 1)
        ramp.color_ramp.elements[1].position = 0.75
        ramp.color_ramp.elements[1].color = (top, top, top * 1.02, 1)
        if env == 'underwater':
            ramp.color_ramp.elements[1].color = (0.05, 0.25, 0.35, 1)
        nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], light_bg.inputs['Color'])
        light_bg.inputs['Strength'].default_value = env_int * (1.0 if mode == 'restore' else 0.8) + amb.length * 0.3
    lp = nt.nodes.new('ShaderNodeLightPath')
    lp.location = (200, 450)
    mix = nt.nodes.new('ShaderNodeMixShader')
    mix.location = (400, 0)
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(light_bg.outputs['Background'], mix.inputs[1])
    nt.links.new(cam_bg.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


def scene_bounds():
    pts = []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH' or o.hide_render:
            continue
        if max(o.dimensions) > 50:  # 바닥 제외
            continue
        for c in o.bound_box:
            pts.append(o.matrix_world @ Vector(c))
    if not pts:
        return Vector((0, 0, 0)), 2.0
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return (mn + mx) / 2, max((mx - mn).length / 2, 0.5)


def add_studio_softboxes(manifest, ch, quality):
    """스튜디오 환경에서만: 큰 사각 소프트박스 2개(위-앞 키, 뒤 림). 금속·유리에 길고 부드러운 반사를 만든다."""
    env = manifest.get('look', {}).get('environment', 'studio-dark')
    if not env.startswith('studio'):
        return
    bpy.context.scene.frame_set(0)
    center, r = scene_bounds()
    # 보조광 수준으로만 쓴다: 반사가 화면(발광)·핵심 대상을 덮으면 내용이 바뀐다(검증에서 확인된 실패).
    specs = [('ai3d_softbox_top', Vector((0.2, 0.35, 1.0)), 1.6 * r, 3.0),
             ('ai3d_softbox_back', Vector((-0.6, 0.9, 0.45)), 1.2 * r, 2.5)]
    for name, d, size, k in specs:
        dist = 3.2 * r
        ld = bpy.data.lights.new(name, 'AREA')
        ld.shape = 'RECTANGLE'
        ld.size = size
        ld.size_y = size * 0.6
        ld.energy = k * dist * dist
        ld.color = (1.0, 0.97, 0.93) if 'top' in name else (0.85, 0.92, 1.0)
        lo = bpy.data.objects.new(name, ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.location = center + d.normalized() * dist
        lo.rotation_euler = (center - lo.location).to_track_quat('-Z', 'Y').to_euler()
        ld.specular_factor = 0.15  # 확산 보조광으로만 — 정반사 하이라이트가 화면·유리를 덮지 않게
        try:
            lo.visible_glossy = False  # 반사에 사각형 광원이 비치지 않게
        except Exception:
            pass
        try:
            lo.visible_camera = False
        except Exception:
            pass


def setup_compositor(sc, bloom=True):
    if not bloom:
        return
    try:
        ng = bpy.data.node_groups.new('ai3d_compositor', 'CompositorNodeTree')
        ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl = ng.nodes.new('CompositorNodeRLayers')
        rl.location = (-300, 0)
        gl = ng.nodes.new('CompositorNodeGlare')
        gl.location = (0, 0)
        gl.inputs['Type'].default_value = 'Bloom'
        gl.inputs['Quality'].default_value = 'High'
        gl.inputs['Threshold'].default_value = 1.2
        gl.inputs['Strength'].default_value = 0.35
        gl.inputs['Size'].default_value = 0.6
        out = ng.nodes.new('NodeGroupOutput')
        out.location = (300, 0)
        ng.links.new(rl.outputs['Image'], gl.inputs['Image'])
        ng.links.new(gl.outputs['Image'], out.inputs[0])
        sc.compositing_node_group = ng
    except Exception as e:  # API 차이(구버전) — 블룸 없이 진행
        print(f"[경고] 블룸 컴포지터를 만들지 못했습니다: {e}")


# ---------------------------------------------------------------- 정점·셰이더 움직임 재현(GLB 로 넘어오지 않는 것)
def _clear_custom_normals(obj):
    me = obj.data
    try:
        with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj], selected_editable_objects=[obj]):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception as e:
        print(f"[경고] {obj.name}: 사용자 법선 제거 실패 {e}")
    try:
        me.shade_smooth()
    except Exception:
        for p in me.polygons:
            p.use_smooth = True


def add_wave_nodes(obj, waves, falloff=(700.0, 2000.0)):
    """Three.js 바다 정점 셰이더와 같은 식: y += Σ A·sin(k·(dx·x + dz·z) − ω·t + φ) · (1 − smoothstep(r0, r1, |xz|)).
    Blender 좌표: x = x, z_three = −y, 높이 = z. 시간 = 장면 시간(초)."""
    ng = bpy.data.node_groups.new('ai3d_waves', 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = ng.nodes
    L = ng.links
    gin = N.new('NodeGroupInput'); gin.location = (-900, 0)
    gout = N.new('NodeGroupOutput'); gout.location = (900, 0)
    pos = N.new('GeometryNodeInputPosition'); pos.location = (-900, -300)
    sep = N.new('ShaderNodeSeparateXYZ'); sep.location = (-700, -300)
    L.new(pos.outputs[0], sep.inputs[0])
    tim = N.new('GeometryNodeInputSceneTime'); tim.location = (-900, -600)

    def math(op, a, b=None, c=None, loc=(0, 0)):
        n = N.new('ShaderNodeMath'); n.operation = op; n.location = loc
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = float(v)
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    X, Yb = sep.outputs['X'], sep.outputs['Y']
    T = tim.outputs['Seconds']
    total = None
    for i, w in enumerate(waves):
        k = 2 * math_pi / w['L']
        dx, dz = cos(w['dir']), sin(w['dir'])
        om = (9.8 * k) ** 0.5
        ph = i * 1.7
        # k·(dx·x + dz·(−y)) − ω·t + φ
        p1 = math('MULTIPLY', X, k * dx, loc=(-500, -200 * i))
        p2 = math('MULTIPLY', Yb, -k * dz, loc=(-500, -200 * i - 80))
        p3 = math('ADD', p1, p2, loc=(-300, -200 * i))
        p4 = math('MULTIPLY_ADD', T, -om, p3, loc=(-150, -200 * i))
        p5 = math('ADD', p4, ph, loc=(0, -200 * i))
        sn = math('SINE', p5, loc=(150, -200 * i))
        term = math('MULTIPLY', sn, w['A'], loc=(300, -200 * i))
        total = term if total is None else math('ADD', total, term, loc=(450, -200 * i))
    r = math('SQRT', math('ADD', math('MULTIPLY', X, X), math('MULTIPLY', Yb, Yb)), loc=(0, 300))
    mr = N.new('ShaderNodeMapRange'); mr.location = (200, 300)
    mr.interpolation_type = 'SMOOTHSTEP'
    mr.inputs['From Min'].default_value = falloff[0]
    mr.inputs['From Max'].default_value = falloff[1]
    mr.inputs['To Min'].default_value = 1.0
    mr.inputs['To Max'].default_value = 0.0
    L.new(r, mr.inputs['Value'])
    hz = math('MULTIPLY', total, mr.outputs['Result'], loc=(600, 0))
    comb = N.new('ShaderNodeCombineXYZ'); comb.location = (700, -150)
    L.new(hz, comb.inputs['Z'])
    sp = N.new('GeometryNodeSetPosition'); sp.location = (750, 0)
    L.new(gin.outputs[0], sp.inputs['Geometry'])
    L.new(comb.outputs[0], sp.inputs['Offset'])
    L.new(sp.outputs[0], gout.inputs[0])
    _clear_custom_normals(obj)
    mod = obj.modifiers.new('ai3d_waves', 'NODES')
    mod.node_group = ng
    return mod


def animate_uv_flow(obj, flow, frames, fps):
    """Three.js 텍스처 offset.v = flow.v·t 를 Blender Mapping 위치로(glTF 가져오기는 v 를 뒤집으므로 부호 반대)."""
    vps = float(flow.get('v', 0.0))
    done = 0
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        nt = m.node_tree
        for n in list(nt.nodes):
            if n.type != 'TEX_IMAGE':
                continue
            mp = None
            if n.inputs['Vector'].is_linked and n.inputs['Vector'].links[0].from_node.type == 'MAPPING':
                mp = n.inputs['Vector'].links[0].from_node
            else:
                uv = nt.nodes.new('ShaderNodeUVMap'); uv.location = (n.location.x - 500, n.location.y)
                mp = nt.nodes.new('ShaderNodeMapping'); mp.location = (n.location.x - 300, n.location.y)
                nt.links.new(uv.outputs[0], mp.inputs['Vector'])
                nt.links.new(mp.outputs[0], n.inputs['Vector'])
            loc = mp.inputs['Location']
            base_y = loc.default_value[1]
            for f in (0, frames - 1):
                loc.default_value[1] = base_y - vps * (f / fps)
                loc.keyframe_insert('default_value', frame=f)
            done += 1
    return done


def upgrade_water_surface(obj, role):
    """업그레이드: 바다·강을 얕은 곳은 비치고 깊은 곳은 색이 짙은 물로. 형상 밖(먼바다)은 어두운 해저면이 받친다."""
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b is None:
            continue
        b.inputs['Transmission Weight'].default_value = 0.55 if role == 'water' else 0.35
        b.inputs['IOR'].default_value = 1.333
        b.inputs['Roughness'].default_value = 0.035
        try:
            m.surface_render_method = 'DITHERED'
            m.use_raytrace_refraction = True
            m.thickness_mode = 'SLAB'
        except Exception:
            pass


def add_seabed(z=-30.0, size=12000.0, color=(0.006, 0.05, 0.11)):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    o = bpy.context.active_object
    o.name = 'ai3d_seabed'
    m = bpy.data.materials.new('ai3d_seabed')
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color, 1.0)
    bs.inputs['Roughness'].default_value = 1.0
    o.data.materials.append(m)
    return o

# ----------------------------------------------------------------------- 스타일 (references/styles.md)
def apply_style(style, manifest, quality, mode):
    """스타일별 Blender 처리. 반환: 적용 내용 목록(요약 보고용).
    semi      : 추가 처리 없음(기본 업그레이드 프리셋, 피사계 심도는 카메라에서)
    toon      : 외곽선(Solidify 뒤집은 껍질 + 뒷면 투명) + 면 계단 음영(Shader to RGB → 상수 램프, EEVEE 전용 노드)
    miniature : 피사계 심도(카메라, setup_camera)
    iso       : 직교 카메라(setup_camera)"""
    done = []
    if style != 'toon':
        return done
    toon = manifest.get('toon') or {}
    width = float(toon.get('outline', 0.025))
    ink = toon.get('outlineColor', '#1f1a24').lstrip('#')
    ink = [int(ink[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    ink = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in ink]
    suns = [o.data.energy for o in bpy.context.scene.objects if o.type == 'LIGHT' and o.data.type == 'SUN']
    norm = (max(suns) if suns else 3.0) / math.pi
    n = 0
    for m in list(bpy.data.materials):
        if m.users and m.name != 'ai3d_toon_ink' and _toon_shade(m, norm):
            n += 1
    done.append(f"계단 음영 {n}개 재질")
    ink_mat = _ink_material(ink)
    skip = {o['id'] for o in manifest.get('objects', [])
            if (o.get('upgrade') or {}).get('role') == 'ground' or (o.get('upgrade') or {}).get('outline') is False}
    k = 0
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        anc = obj
        skipped = False
        while anc is not None:
            if anc.name in skip:
                skipped = True
                break
            anc = anc.parent
        if skipped:
            continue
        mats = [sl.material for sl in obj.material_slots if sl.material]
        if any(getattr(mt, 'surface_render_method', '') == 'BLENDED' for mt in mats):
            continue  # 반투명 물체에는 외곽선을 두지 않는다(Three 미리보기와 같게)
        local = (manifest.get('toonOutline') or {}).get(obj.name)
        if local is None:
            continue  # Three 미리보기에서 외곽선을 두지 않은 메시(반투명·제외 지정·효과)
        if len(obj.material_slots) == 0:
            continue
        obj.data.materials.append(ink_mat)
        mod = obj.modifiers.new('ai3d_outline', 'SOLIDIFY')
        mod.thickness = local  # Three 가 build 시점(정지 크기) 기준으로 계산한 로컬 두께 — 등장 scale 0 에 영향받지 않게
        mod.offset = 1.0
        mod.use_flip_normals = True
        mod.use_rim = False
        mod.use_even_offset = True
        mod.material_offset = len(obj.material_slots) - 1
        k += 1
    done.append(f"외곽선 {k}개 메시 (폭 {width}m)")
    return done


def _ink_material(col):
    m = bpy.data.materials.get('ai3d_toon_ink') or bpy.data.materials.new('ai3d_toon_ink')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*col, 1.0)
    em.inputs['Strength'].default_value = 1.0
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    # 뒤집은 껍질: 카메라 쪽 면은 뒷면(Backfacing=1) → 투명, 물체 뒤로 비어져 나온 가장자리만 잉크색
    nt.links.new(geo.outputs['Backfacing'], mix.inputs['Fac'])
    nt.links.new(em.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = True
    for attr, val in (('use_backface_culling_shadow', True), ('surface_render_method', 'DITHERED')):
        try:
            setattr(m, attr, val)
        except Exception:
            pass
    return m


def _toon_shade(m, norm):
    """Principled 결과 대신: 흰 Diffuse 가 받은 빛 → 밝기 → 3단 상수 램프 × 기본색 (Three MeshToonMaterial 3단 그라데이션과 같은 생각)."""
    b = bsdf_of(m)
    if b is None:
        return False
    nt = m.node_tree
    outs = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']
    out = next((n for n in outs if n.is_active_output), outs[0] if outs else None)
    if out is None:
        return False
    x, y = b.location.x + 300, b.location.y - 500
    col = _source(b, 'Base Color', {}, 'color')
    dif = _node(nt, 'ShaderNodeBsdfDiffuse', (x, y))
    dif.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = _node(nt, 'ShaderNodeShaderToRGB', (x + 180, y))
    bw = _node(nt, 'ShaderNodeRGBToBW', (x + 360, y))
    div = _node(nt, 'ShaderNodeMath', (x + 520, y), operation='DIVIDE')
    div.inputs[1].default_value = max(norm, 1e-3)
    ramp = _node(nt, 'ShaderNodeValToRGB', (x + 680, y))
    cr = ramp.color_ramp
    cr.interpolation = 'CONSTANT'
    # 0단(빛을 거의 못 받는 곳): 아주 어둡게 — 밤 장면이 회색 낮이 되지 않게(2026-11-19 rain-neon)
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.1, 0.1, 0.1, 1)
    cr.elements[1].position = 0.05
    cr.elements[1].color = (0.43, 0.43, 0.43, 1)    # 110/255 (Three 그라데이션 1단)
    e2 = cr.elements.new(0.22)
    e2.color = (0.725, 0.725, 0.725, 1)  # 185/255
    e3 = cr.elements.new(0.6)
    e3.color = (1, 1, 1, 1)
    mul = _node(nt, 'ShaderNodeMix', (x + 960, y), data_type='RGBA', blend_type='MULTIPLY')
    mul.inputs['Factor'].default_value = 1.0
    lit = _node(nt, 'ShaderNodeEmission', (x + 1140, y))
    lit.inputs['Strength'].default_value = norm
    nt.links.new(dif.outputs[0], s2r.inputs[0])
    nt.links.new(s2r.outputs['Color'], bw.inputs[0])
    nt.links.new(bw.outputs[0], div.inputs[0])
    nt.links.new(div.outputs[0], ramp.inputs['Fac'])
    nt.links.new(col, mul.inputs['A'])
    nt.links.new(ramp.outputs['Color'], mul.inputs['B'])
    # 받은 빛의 색(등불 주황·네온 분홍·달빛 파랑)을 곱한다 — 밝기는 계단, 색은 빛 그대로
    mx = _node(nt, 'ShaderNodeMath', (x + 360, y - 160), operation='MAXIMUM'); mx.inputs[1].default_value = 1e-4
    nt.links.new(bw.outputs[0], mx.inputs[0])
    cmb = _node(nt, 'ShaderNodeCombineXYZ', (x + 520, y - 160))
    for i in range(3):
        nt.links.new(mx.outputs[0], cmb.inputs[i])
    vd = _node(nt, 'ShaderNodeVectorMath', (x + 680, y - 160), operation='DIVIDE')
    nt.links.new(s2r.outputs['Color'], vd.inputs[0]); nt.links.new(cmb.outputs[0], vd.inputs[1])
    vmn = _node(nt, 'ShaderNodeVectorMath', (x + 820, y - 160), operation='MINIMUM'); vmn.inputs[1].default_value = (2.0, 2.0, 2.0)
    nt.links.new(vd.outputs[0], vmn.inputs[0])
    fac = _node(nt, 'ShaderNodeMath', (x + 680, y - 300), operation='MULTIPLY'); fac.inputs[1].default_value = 8.0; fac.use_clamp = True
    nt.links.new(div.outputs[0], fac.inputs[0])
    tint = _node(nt, 'ShaderNodeMix', (x + 960, y - 160), data_type='RGBA', blend_type='MIX')
    tint.inputs[6].default_value = (1, 1, 1, 1)
    nt.links.new(fac.outputs[0], tint.inputs['Factor']); nt.links.new(vmn.outputs[0], tint.inputs[7])
    mul2 = _node(nt, 'ShaderNodeMix', (x + 1060, y), data_type='RGBA', blend_type='MULTIPLY')
    mul2.inputs['Factor'].default_value = 1.0
    nt.links.new(mul.outputs[2], mul2.inputs[6]); nt.links.new(tint.outputs[2], mul2.inputs[7])
    nt.links.new(mul2.outputs[2], lit.inputs['Color'])
    shader = lit.outputs[0]
    # 발광은 그대로 더한다
    em = _node(nt, 'ShaderNodeEmission', (x + 1140, y - 180))
    nt.links.new(_source(b, 'Emission Color', {}, 'emissive'), em.inputs['Color'])
    nt.links.new(_source(b, 'Emission Strength', {}, 'emissiveIntensity'), em.inputs['Strength'])
    add = _node(nt, 'ShaderNodeAddShader', (x + 1320, y))
    nt.links.new(shader, add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    shader = add.outputs[0]
    a = b.inputs['Alpha']
    if a.is_linked or a.default_value < 0.999:
        tr = _node(nt, 'ShaderNodeBsdfTransparent', (x + 1320, y - 200))
        mx = _node(nt, 'ShaderNodeMixShader', (x + 1500, y))
        nt.links.new(_source(b, 'Alpha', {}, 'opacity'), mx.inputs['Fac'])
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(shader, mx.inputs[2])
        shader = mx.outputs[0]
    for l in list(out.inputs['Surface'].links):
        nt.links.remove(l)
    nt.links.new(shader, out.inputs['Surface'])
    return True
