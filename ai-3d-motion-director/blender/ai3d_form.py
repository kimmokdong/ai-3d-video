# 형태 다듬기(Blender 쪽) — references/form-refinement.md
# 목적: "더 사실적으로"가 아니라 "그 스타일답게 더 완성된" 결과. 디테일을 하나 넣을 때마다 "이게 <스타일>로 더 또렷하게 읽히나?"를 따진다.
#   semi      물리적 그럴듯함 — 마모·불완전함·크기에 맞는 미세 디테일(결·균열·긁힘·때·흩뿌림)
#   miniature 손으로 만든 모형 단서 — 두툼한 둥근 모서리, 도색·플라스틱·종이 마감, 정전기 풀(플록), 레진 물. 실제 미세 디테일은 넣지 않는다
#   toon      깔끔한 실루엣 — 매끈한 곡면·통통한 비례는 미리보기(kit/form.js)가 만들고, 여기서는 미세 디테일을 일부러 지운다
#   iso       또렷하고 균일한 형상 — 같은 폭의 모서리, 평평하고 깨끗한 면. 미세 디테일 없음
# 연출 보존: 오브젝트 id·위치·애니메이션은 그대로. 실루엣을 바꾸는 것은 작은 베벨·아래로만 꺼지는 지형 변위뿐 → compare.js 기준 안.
# 모양·실루엣 수준(비례·받침·소품·반복 무늬)은 Three.js(kit/form.js)에서 이미 만들어져 넘어온다. 여기서는 표면·미세 디테일과 흩뿌림을 완성한다.
import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix

import ai3d_presets as P

FX = P.FX

# 재질 프리셋 → 레시피 가족(kit/form.js PRESET_RECIPE 와 같은 표)
PRESET_FAMILY = {
    'wood': 'wood', 'aluminum': 'metal', 'steel': 'metal', 'chrome': 'metal', 'gold': 'metal', 'copper': 'metal',
    'plastic-gloss': 'plastic', 'plastic-matte': 'plastic', 'rubber': 'rubber', 'glass': 'glass', 'glass-tinted': 'glass',
    'glass-back': 'glass', 'ceramic': 'ceramic', 'paint': 'paint', 'rock': 'stone', 'sand': 'sand', 'soil': 'soil',
    'fabric': 'fabric', 'skin': 'organic', 'tissue': 'organic', 'foliage': 'foliage', 'water': 'water', 'ice': 'glass',
    'matte': 'generic', 'pcb': 'none', 'screen': 'none', 'emissive': 'none', 'lava': 'none',
}
# 오브젝트 upgrade.role / 재질 upgrade.recipe → 가족
ROLE_FAMILY = {
    # ground = 스튜디오 바닥(presets.setup_ground 가 처리) → 형태 다듬기 제외
    'terrain': 'terrain', 'ground': 'none', 'grass': 'terrain', 'field': 'terrain', 'lawn': 'terrain',
    'soil': 'soil', 'dirt': 'soil', 'sand': 'sand', 'seabed': 'sand', 'beach': 'sand',
    'rock': 'stone', 'stone': 'stone', 'brick': 'stone', 'cliff': 'stone',
    'concrete': 'concrete', 'building': 'concrete', 'plaster': 'plaster', 'wall': 'plaster',
    'asphalt': 'asphalt', 'road': 'asphalt',
    'wood': 'wood', 'plank': 'plank', 'wood-plank': 'plank', 'deck': 'plank',
    'straw': 'straw', 'thatch': 'straw', 'rope': 'straw',
    'metal': 'metal', 'metal-panel': 'metal-panel', 'machine': 'metal-panel',
    'paint': 'paint', 'vehicle': 'paint', 'car-body': 'paint',
    'plastic': 'plastic', 'rubber': 'rubber', 'fabric': 'fabric', 'cloth': 'fabric',
    'glass': 'glass', 'water': 'water', 'river': 'water', 'foliage': 'foliage', 'leaf': 'foliage',
    'organic': 'organic', 'tissue': 'organic', 'skin': 'organic', 'ceramic': 'ceramic', 'generic': 'generic',
    'screen': 'none', 'emissive': 'none', 'none': 'none',
}
TERRAIN = ('terrain', 'soil', 'sand')
# 장소(look.setting, 없으면 look.environment 에서 추정) → 흩뿌림 기본 종류와 환경 마감
SETTING_FROM_ENV = {'outdoor': 'outdoor', 'night': 'outdoor', 'underwater': 'underwater', 'space': 'space',
                    'studio-dark': 'studio', 'studio-light': 'studio'}
SETTING_SCATTER = {'outdoor': ['grass', 'pebble'], 'underwater': ['shell', 'pebble'], 'ruins': ['debris', 'pebble'],
                   'industrial': ['debris'], 'urban': [], 'interior': [], 'studio': [], 'space': [], 'lab': [], 'organic': []}
LEVEL = {'none': 0, 'low': 1, 'high': 2}
# 진단용: AI3D_FORM_SKIP=ao,disp,scatter,recipes (쉼표로) — 부분별 렌더 비용을 잴 때
SKIP = set(filter(None, os.environ.get('AI3D_FORM_SKIP', '').split(',')))


def log(msg):
    print('[진행] ' + msg, flush=True)


# ------------------------------------------------------------------ 공통
def setting_of(manifest):
    look = manifest.get('look') or {}
    return look.get('setting') or SETTING_FROM_ENV.get(look.get('environment', ''), 'studio')


def family_map(manifest):
    """재질 이름 → (가족, 디테일 수준). 우선순위: 재질 upgrade.recipe > 그 재질을 쓰는 오브젝트의 upgrade.role > 재질 프리셋."""
    base = LEVEL.get((manifest.get('form') or {}).get('detail', 'high'), 2)
    roles, levels = {}, {}
    for o in manifest.get('objects', []):
        up = o.get('upgrade') or {}
        for mn in o.get('materials', []):
            if up.get('role') and mn not in roles:
                roles[mn] = up['role']
            if up.get('detail') in LEVEL:
                levels[mn] = LEVEL[up['detail']]
    out = {}
    for name, info in (manifest.get('materials') or {}).items():
        up = info.get('upgrade') or {}
        fam = None
        if up.get('recipe'):
            fam = ROLE_FAMILY.get(up['recipe'], up['recipe'])
        elif name in roles:
            fam = ROLE_FAMILY.get(roles[name])
        if not fam:
            fam = PRESET_FAMILY.get(up.get('material') or '', 'generic')
        lvl = LEVEL.get(up.get('detail'), levels.get(name, base))
        out[name] = (fam, lvl)
    return out


def strip_detail(m):
    """업그레이드 프리셋이 얹은 미세 디테일(FX 노드)을 지우고 원래 소스·채널 연결을 되살린다(애니메이션풍·아이소·미니어처)."""
    b = P.bsdf_of(m)
    if b is None:
        return None
    origins = P._origins(b)
    P._clear_fx(m)
    for name, src in origins.items():
        inp = b.inputs.get(name)
        if inp is not None and not inp.is_linked and name != 'Normal':
            m.node_tree.links.new(src, inp)
    for prop, node in P.find_params(m).items():
        inp = b.inputs.get(P.INPUT[prop])
        if inp is not None and not inp.is_linked:
            m.node_tree.links.new(node.outputs[0], inp)
    return b


def _vec(nt, b, scale=(1, 1, 1), space='Object', y=0):
    tc = P._node(nt, 'ShaderNodeTexCoord', (b.location.x - 1700, b.location.y + y))
    mp = P._node(nt, 'ShaderNodeMapping', (b.location.x - 1500, b.location.y + y))
    mp.inputs['Scale'].default_value = scale
    nt.links.new(tc.outputs[space], mp.inputs['Vector'])
    return mp.outputs['Vector']


def _bump(nt, b, height, strength, dist):
    """높이 신호를 BSDF 법선에 더한다. 이미 연결된 법선(프리셋 bump·노멀맵)이 있으면 그 위에 겹친다."""
    bp = P._node(nt, 'ShaderNodeBump', (b.location.x - 250, b.location.y - 700 - 60 * len(nt.nodes) % 300))
    bp.inputs['Strength'].default_value = strength
    bp.inputs['Distance'].default_value = dist
    nt.links.new(height, bp.inputs['Height'])
    prev = b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].is_linked else None
    if prev is not None:
        nt.links.new(prev, bp.inputs['Normal'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])


def _tint(nt, b, fac, color, amount, params=None):
    """기본색을 fac 만큼 color 쪽으로(곱하기 섞기). fac: 0..1 소켓."""
    src = P._source(b, 'Base Color', params or {}, 'color')
    mul = P._node(nt, 'ShaderNodeMath', (b.location.x - 700, b.location.y + 420), operation='MULTIPLY')
    nt.links.new(fac, mul.inputs[0])
    mul.inputs[1].default_value = amount
    mix = P._node(nt, 'ShaderNodeMix', (b.location.x - 450, b.location.y + 380))
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    nt.links.new(mul.outputs[0], mix.inputs['Factor'])
    nt.links.new(src, mix.inputs[6])
    mix.inputs[7].default_value = (*color, 1.0)
    nt.links.new(mix.outputs[2], b.inputs['Base Color'])


def _rough_add(nt, b, fac, amount, params=None):
    src = P._source(b, 'Roughness', params or {}, 'roughness')
    mul = P._node(nt, 'ShaderNodeMath', (b.location.x - 600, b.location.y - 250), operation='MULTIPLY')
    nt.links.new(fac, mul.inputs[0])
    mul.inputs[1].default_value = amount
    add = P._node(nt, 'ShaderNodeMath', (b.location.x - 400, b.location.y - 250), operation='ADD', use_clamp=True)
    nt.links.new(src, add.inputs[0])
    nt.links.new(mul.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], b.inputs['Roughness'])


def _ramp(nt, b, fac, lo, hi, invert=False, y=0):
    mr = P._node(nt, 'ShaderNodeMapRange', (b.location.x - 900, b.location.y + y))
    mr.inputs['From Min'].default_value = lo
    mr.inputs['From Max'].default_value = hi
    mr.inputs['To Min'].default_value = 1.0 if invert else 0.0
    mr.inputs['To Max'].default_value = 0.0 if invert else 1.0
    nt.links.new(fac, mr.inputs['Value'])
    return mr.outputs['Result']


def _noise(nt, b, vec, scale, detail=6.0, rough=0.55, y=0):
    n = P._node(nt, 'ShaderNodeTexNoise', (b.location.x - 1200, b.location.y + y))
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    nt.links.new(vec, n.inputs['Vector'])
    return n.outputs['Fac']


def _voronoi_edge(nt, b, vec, scale, y=0):
    v = P._node(nt, 'ShaderNodeTexVoronoi', (b.location.x - 1200, b.location.y + y))
    v.feature = 'DISTANCE_TO_EDGE'
    v.inputs['Scale'].default_value = scale
    nt.links.new(vec, v.inputs['Vector'])
    return v.outputs['Distance']


def _crevice(nt, b, distance=0.15, y=0):
    """오목한 곳(틈·접촉부) 마스크 — EEVEE 의 Ambient Occlusion 노드. 1 = 가려진 곳."""
    if 'ao' in SKIP:
        v = P._node(nt, 'ShaderNodeValue', (b.location.x - 1000, b.location.y + y))
        v.outputs[0].default_value = 0.0
        return v.outputs[0]
    ao = P._node(nt, 'ShaderNodeAmbientOcclusion', (b.location.x - 1200, b.location.y + y))
    ao.inputs['Distance'].default_value = distance
    inv = P._node(nt, 'ShaderNodeMath', (b.location.x - 1000, b.location.y + y), operation='SUBTRACT')
    inv.inputs[0].default_value = 1.0
    nt.links.new(ao.outputs['AO'], inv.inputs[1])
    return inv.outputs[0]


def _base_gradient(nt, b, height=0.22, y=0):
    """물체 아래쪽 마스크(Generated Z 0 → 1): 바닥에 닿는 부분의 때·먼지(도시·공장·폐허)."""
    tc = P._node(nt, 'ShaderNodeTexCoord', (b.location.x - 1500, b.location.y + y))
    sep = P._node(nt, 'ShaderNodeSeparateXYZ', (b.location.x - 1300, b.location.y + y))
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    return _ramp(nt, b, sep.outputs['Z'], 0.0, height, invert=True, y=y)


# ------------------------------------------------------------------ 레시피: 세미리얼(물리적 그럴듯함)
def semi_recipe(m, fam, lvl, setting):
    b = P.bsdf_of(m)
    if b is None or fam == 'none' or lvl == 0:
        return None
    nt = m.node_tree
    hi = lvl >= 2
    done = fam
    if fam in ('wood', 'plank'):
        vec = _vec(nt, b, (1.0, 1.0, 1.0), y=600)
        w = P._node(nt, 'ShaderNodeTexWave', (b.location.x - 1200, b.location.y + 600))
        w.wave_type = 'BANDS'
        w.bands_direction = 'X'
        w.inputs['Scale'].default_value = 6.0
        w.inputs['Distortion'].default_value = 7.0
        w.inputs['Detail'].default_value = 3.0
        nt.links.new(vec, w.inputs['Vector'])
        _tint(nt, b, w.outputs['Fac'], (0.78, 0.7, 0.62), 0.55)
        _bump(nt, b, w.outputs['Fac'], 0.18 if hi else 0.1, 0.002)
        if fam == 'plank':
            br = P._node(nt, 'ShaderNodeTexBrick', (b.location.x - 1200, b.location.y + 900))
            br.inputs['Scale'].default_value = 4.0
            br.inputs['Mortar Size'].default_value = 0.012
            br.inputs['Brick Width'].default_value = 2.5
            br.inputs['Row Height'].default_value = 0.25
            nt.links.new(_vec(nt, b, (1, 1, 1), y=900), br.inputs['Vector'])
            gap = _ramp(nt, b, br.outputs['Fac'], 0.0, 1.0, invert=False, y=900)
            _tint(nt, b, gap, (0.35, 0.3, 0.26), 1.0)
            _bump(nt, b, br.outputs['Fac'], 0.6, 0.003)
            done += '(판자 틈)'
    elif fam in ('stone', 'concrete', 'plaster', 'asphalt'):
        vec = _vec(nt, b, (1, 1, 1), y=600)
        if fam == 'stone':
            edge = _voronoi_edge(nt, b, vec, 3.0, y=600)
            crack = _ramp(nt, b, edge, 0.0, 0.035, invert=True, y=600)
            _tint(nt, b, crack, (0.55, 0.53, 0.5), 0.8)
            _bump(nt, b, edge, 0.35, 0.01)
        chips = _noise(nt, b, vec, 60.0 if fam != 'asphalt' else 160.0, detail=4.0, y=300)
        _bump(nt, b, chips, 0.25 if fam != 'plaster' else 0.12, 0.003)
        if hi:
            blot = _noise(nt, b, vec, 1.5, detail=3.0, y=900)
            _tint(nt, b, _ramp(nt, b, blot, 0.45, 0.75, y=900), (0.86, 0.85, 0.83), 0.6)
    elif fam in TERRAIN:
        vec = _vec(nt, b, (1, 1, 1), y=600)
        big = _noise(nt, b, vec, 0.35, detail=3.0, y=600)
        _tint(nt, b, _ramp(nt, b, big, 0.35, 0.7, y=600), (0.84, 0.86, 0.8), 0.7)
        fine = _noise(nt, b, vec, 45.0, detail=6.0, y=300)
        _bump(nt, b, fine, 0.3, 0.004)
    elif fam in ('metal', 'metal-panel'):
        grime = _crevice(nt, b, 0.12, y=600)
        _tint(nt, b, grime, (0.62, 0.6, 0.58), 0.7)
        _rough_add(nt, b, grime, 0.2)
        scratch = _noise(nt, b, _vec(nt, b, (60, 60, 3), y=300), 1.0, detail=2.0, y=300)
        _rough_add(nt, b, _ramp(nt, b, scratch, 0.6, 0.66, y=300), 0.12)
        if fam == 'metal-panel':
            br = P._node(nt, 'ShaderNodeTexBrick', (b.location.x - 1200, b.location.y + 900))
            br.inputs['Scale'].default_value = 3.0
            br.inputs['Mortar Size'].default_value = 0.008
            nt.links.new(_vec(nt, b, y=900), br.inputs['Vector'])
            _bump(nt, b, br.outputs['Fac'], 0.5, 0.002)
            done += '(판 이음)'
    elif fam == 'paint':
        peel = _noise(nt, b, _vec(nt, b, y=300), 260.0, detail=2.0, y=300)
        _bump(nt, b, peel, 0.04, 0.0008)
        grime = _crevice(nt, b, 0.08, y=600)
        _tint(nt, b, grime, (0.6, 0.6, 0.6), 0.45)
    elif fam in ('plastic', 'rubber', 'ceramic'):
        sc = _noise(nt, b, _vec(nt, b, (40, 40, 2), y=300), 1.0, detail=2.0, y=300)
        _rough_add(nt, b, _ramp(nt, b, sc, 0.62, 0.66, y=300), 0.08)
    elif fam in ('fabric', 'straw'):
        vec = _vec(nt, b, (1, 1, 1) if fam == 'fabric' else (1, 1, 0.08), y=600)
        if fam == 'fabric':
            w1 = P._node(nt, 'ShaderNodeTexWave', (b.location.x - 1200, b.location.y + 600))
            w1.inputs['Scale'].default_value = 90.0
            w1.bands_direction = 'X'
            w2 = P._node(nt, 'ShaderNodeTexWave', (b.location.x - 1200, b.location.y + 800))
            w2.inputs['Scale'].default_value = 90.0
            w2.bands_direction = 'Y'
            nt.links.new(vec, w1.inputs['Vector'])
            nt.links.new(vec, w2.inputs['Vector'])
            mul = P._node(nt, 'ShaderNodeMath', (b.location.x - 900, b.location.y + 700), operation='MULTIPLY')
            nt.links.new(w1.outputs['Fac'], mul.inputs[0])
            nt.links.new(w2.outputs['Fac'], mul.inputs[1])
            _bump(nt, b, mul.outputs[0], 0.3, 0.001)
        else:
            fib = _noise(nt, b, vec, 70.0, detail=3.0, y=600)
            _bump(nt, b, fib, 0.45, 0.004)
            _tint(nt, b, _ramp(nt, b, fib, 0.4, 0.7, y=600), (0.82, 0.78, 0.7), 0.6)
    elif fam == 'glass':
        sm = _noise(nt, b, _vec(nt, b, y=300), 3.0, detail=4.0, y=300)
        _rough_add(nt, b, _ramp(nt, b, sm, 0.5, 0.8, y=300), 0.06)
    elif fam == 'water':
        rip = _noise(nt, b, _vec(nt, b, (3, 0.6, 3), y=300), 2.5, detail=5.0, y=300)
        _bump(nt, b, rip, 0.12, 0.01)
    elif fam == 'foliage':
        cells = _voronoi_edge(nt, b, _vec(nt, b, y=600), 9.0, y=600)
        _bump(nt, b, cells, 0.35, 0.01)
        _tint(nt, b, _ramp(nt, b, cells, 0.0, 0.08, invert=True, y=600), (0.6, 0.66, 0.55), 0.7)
    elif fam == 'organic':
        vec = _vec(nt, b, y=600)
        vein = _noise(nt, b, vec, 6.0, detail=8.0, rough=0.7, y=600)
        ridge = _ramp(nt, b, vein, 0.48, 0.52, y=600)
        _tint(nt, b, ridge, (0.7, 0.45, 0.45), 0.35)
        pores = _noise(nt, b, vec, 220.0, detail=2.0, y=300)
        _bump(nt, b, pores, 0.06, 0.0006)
        P._set(b, 'Subsurface Weight', 0.45, {})
    else:
        return None
    # 장소 마감(물리적 맥락): 도시·공장·폐허 = 아래쪽 때 / 폐허 = 먼지 / 우주 = 미세 운석 자국
    if setting in ('urban', 'industrial', 'ruins') and fam in ('concrete', 'plaster', 'stone', 'metal', 'metal-panel', 'paint', 'wood', 'plank'):
        _tint(nt, b, _base_gradient(nt, b, 0.2, y=-900), (0.55, 0.52, 0.48), 0.6)
        done += '+아래쪽 때'
    if setting == 'space' and fam in ('stone', 'metal', 'metal-panel'):
        pit = P._node(nt, 'ShaderNodeTexVoronoi', (b.location.x - 1200, b.location.y - 1100))
        pit.inputs['Scale'].default_value = 25.0
        nt.links.new(_vec(nt, b, y=-1100), pit.inputs['Vector'])
        _bump(nt, b, _ramp(nt, b, pit.outputs['Distance'], 0.0, 0.08, invert=True, y=-1100), 0.4, 0.004)
        done += '+운석 자국'
    return done


# ------------------------------------------------------------------ 레시피: 미니어처(손으로 만든 모형 단서)
def miniature_recipe(m, fam, lvl):
    if fam in ('none',):
        return None
    b = strip_detail(m)
    if b is None:
        return None
    nt = m.node_tree
    if fam in TERRAIN or fam == 'foliage':
        # 정전기 풀·폼 나무 — 촘촘한 알갱이 요철과 얼룩
        speck = _noise(nt, b, _vec(nt, b, y=300), 90.0, detail=2.0, rough=0.9, y=300)
        _bump(nt, b, speck, 0.45, 0.002)
        _tint(nt, b, _ramp(nt, b, speck, 0.3, 0.7, y=300), (0.82, 0.86, 0.78), 0.5)
        P._set(b, 'Roughness', 0.95, P.find_params(m), 'roughness')
        return '플록(정전기 풀·폼)'
    if fam == 'water':
        P._set(b, 'Roughness', 0.03, P.find_params(m), 'roughness')
        P._set(b, 'Coat Weight', 1.0, {})
        P._set(b, 'Coat Roughness', 0.02, {})
        return '레진 물'
    if fam == 'glass':
        return '투명 플라스틱'
    if fam in ('metal', 'metal-panel'):
        P._set(b, 'Metallic', 0.55, P.find_params(m), 'metalness')
        P._set(b, 'Roughness', 0.42, P.find_params(m), 'roughness')
        return '도색한 금속(모형)'
    # 나무·돌·벽·차체·천 등: 붓으로 칠한 무광~반광 도색 + 붓자국
    P._set(b, 'Roughness', 0.52, P.find_params(m), 'roughness')
    P._set(b, 'Coat Weight', 0.18, {})
    P._set(b, 'Coat Roughness', 0.35, {})
    brush = _noise(nt, b, _vec(nt, b, (1.5, 1.5, 10.0), y=300), 2.0, detail=3.0, y=300)
    _bump(nt, b, brush, 0.08 if lvl < 2 else 0.12, 0.004)
    return '붓 도색'


# ------------------------------------------------------------------ 레시피: 애니메이션풍·아이소(미세 디테일 억제)
def flat_recipe(m, fam, style):
    b = strip_detail(m)
    if b is None:
        return None
    if style == 'iso' and fam not in ('glass', 'water', 'none'):
        P._set(b, 'Roughness', 0.68, P.find_params(m), 'roughness')
        P._set(b, 'Coat Weight', 0.0, {})
    return '미세 디테일 제거(깨끗한 면)'


# ------------------------------------------------------------------ 형상(모디파이어)
def _dims(obj):
    d = obj.dimensions
    return sorted([d.x, d.y, d.z])


def geometry_pass(manifest, style, report):
    skip_ids = {o['id'] for o in manifest.get('objects', []) if (o.get('upgrade') or {}).get('detail') == 'none'}
    terrain_ids = {o['id'] for o in manifest.get('objects', []) if ROLE_FAMILY.get((o.get('upgrade') or {}).get('role') or '') in TERRAIN}
    hero = {o['id'] for o in manifest.get('objects', []) if o.get('important')}
    n_bevel = n_disp = 0

    def owner(obj):
        a = obj
        while a is not None:
            if a.name in skip_ids or a.name in terrain_ids or a.name in hero:
                return a.name
            a = a.parent
        return None

    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH' or obj.name.startswith('ai3d_'):
            continue
        own = owner(obj)
        if own in skip_ids:
            continue
        dims = _dims(obj)
        if own in terrain_ids or obj.name in terrain_ids:
            if style == 'semi' and 'disp' not in SKIP and LEVEL.get((manifest.get('form') or {}).get('detail', 'high'), 2) >= 2 and dims[2] > 3.0:
                _displace_terrain(obj, dims)
                n_disp += 1
            continue
        if obj.modifiers.get('ai3d_bevel') or obj.modifiers.get('ai3d_form_bevel'):
            continue
        if style == 'miniature':
            md = obj.modifiers.new('ai3d_form_bevel', 'BEVEL')
            md.width = max(0.004, min(0.04, dims[0] * 0.08 if dims[0] > 0 else 0.01))
            md.segments = 3
            md.limit_method = 'ANGLE'
            md.angle_limit = math.radians(40)
            md.use_clamp_overlap = True
            n_bevel += 1
        elif style == 'iso':
            md = obj.modifiers.new('ai3d_form_bevel', 'BEVEL')
            md.width = 0.012
            md.segments = 1
            md.limit_method = 'ANGLE'
            md.angle_limit = math.radians(35)
            md.use_clamp_overlap = True
            n_bevel += 1
        elif style == 'semi' and own in hero:
            md = obj.modifiers.new('ai3d_form_bevel', 'BEVEL')
            md.width = max(0.0015, min(0.006, dims[0] * 0.03 if dims[0] > 0 else 0.003))
            md.segments = 2
            md.limit_method = 'ANGLE'
            md.angle_limit = math.radians(35)
            md.use_clamp_overlap = True
            n_bevel += 1
        # toon: Blender 에서 세분화하지 않는다. 매끈한 실루엣은 미리보기(F.seg ×1.25, F.ico +1, F.chunk)에서 이미 만들어져 넘어온다.
        # (시험 결과: GLB 메시를 붙여 세분화하면 열린 반구(산)의 외곽선 껍질이 앞면으로 보이고, 합친 창문이 동그랗게 뭉개지며, 렌더가 ×8 느려졌다)
    out = []
    if n_bevel:
        out.append(f"베벨 {n_bevel}개 메시")
    if n_disp:
        out.append(f"지형 실제 변위 {n_disp}개(아래로만)")
    return out


def _displace_terrain(obj, dims):
    if obj.modifiers.get('ai3d_form_disp'):
        return
    lv = max(2, min(7, math.ceil(math.log2(max(dims) / 0.25))))
    sub = obj.modifiers.new('ai3d_form_subdiv', 'SUBSURF')
    sub.subdivision_type = 'SIMPLE'
    sub.levels = min(lv, 4)
    sub.render_levels = lv
    tex = bpy.data.textures.get('ai3d_terrain_clouds') or bpy.data.textures.new('ai3d_terrain_clouds', 'CLOUDS')
    tex.noise_scale = 1.6
    tex.noise_depth = 2
    md = obj.modifiers.new('ai3d_form_disp', 'DISPLACE')
    md.texture = tex
    md.texture_coords = 'GLOBAL'
    md.mid_level = 1.0   # 값 0..1 → 변위 (v-1)*strength ≤ 0 : 아래로만 꺼진다(위에 놓인 길·물체를 뚫지 않는다)
    md.strength = 0.035
    md.direction = 'NORMAL'


# ------------------------------------------------------------------ 흩뿌림(Blender 에서 촘촘하게 다시 만든다)
def _scatter_mesh(kind, s, name):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rnd = random.Random(3)
    if kind == 'grass':
        for i in range(7):
            h = s * (0.65 + rnd.random() * 0.5)
            r = bmesh.ops.create_cone(bm, cap_ends=False, segments=3, radius1=s * 0.055, radius2=0.0, depth=h)
            vs = r['verts']
            bmesh.ops.translate(bm, verts=vs, vec=(0, 0, h / 2))
            ang = rnd.uniform(-0.35, 0.35)
            bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'X' if i % 2 else 'Y'))
            bmesh.ops.translate(bm, verts=vs, vec=(rnd.uniform(-1, 1) * s * 0.12, rnd.uniform(-1, 1) * s * 0.12, 0))
    elif kind in ('pebble', 'flock'):
        r = bmesh.ops.create_icosphere(bm, subdivisions=1 if kind == 'pebble' else 2, radius=s * (0.2 if kind == 'pebble' else 0.32))
        for v in r['verts']:
            v.co.z *= 0.5 if kind == 'pebble' else 0.75
            v.co.z += s * (0.04 if kind == 'pebble' else 0.18)
            if kind == 'pebble':
                v.co.x *= 1.2
    elif kind == 'shell':
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=s * 0.16, radius2=0.0, depth=s * 0.08)
        bmesh.ops.translate(bm, verts=r['verts'], vec=(0, 0, s * 0.04))
    else:  # debris
        r = bmesh.ops.create_cube(bm, size=s * 0.2)
        for v in r['verts']:
            v.co.z = v.co.z * 0.6 + s * 0.06
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = kind in ('pebble', 'flock')
    return me


SCATTER_COLOR = {'grass': (0.32, 0.5, 0.16), 'flock': (0.38, 0.55, 0.2), 'pebble': (0.42, 0.4, 0.37), 'shell': (0.86, 0.8, 0.7),
                 'debris': (0.45, 0.44, 0.42), 'leaf': (0.5, 0.36, 0.15)}


def _hex_lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def _scatter_material(kind, color, style):
    m = bpy.data.materials.new(f'ai3d_scatter_{kind}')
    m.use_nodes = True
    nt = m.node_tree
    b = P.bsdf_of(m)
    base = color or SCATTER_COLOR.get(kind, (0.5, 0.5, 0.5))
    # 개체마다 조금씩 다른 색(Object Info Random)
    oi = nt.nodes.new('ShaderNodeObjectInfo')
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    # 땅색에 가까운 범위(0.95~1.4배) — 멀리서 어두운 점이 아니라 땅의 결로 읽히게
    mix.inputs[6].default_value = (*[c * 0.95 for c in base], 1)
    mix.inputs[7].default_value = (*[min(1, c * 1.4) for c in base], 1)
    nt.links.new(oi.outputs['Random'], mix.inputs['Factor'])
    nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.95 if style == 'miniature' else 0.75
    if kind == 'grass':
        b.inputs['Subsurface Weight'].default_value = 0.3
        b.inputs['Subsurface Radius'].default_value = (0.4, 0.8, 0.2)
    return m


def _gn_instancer(name, inst_obj, rot_z=True, tilt=0.12):
    ng = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = ng.nodes.new('NodeGroupInput')
    go = ng.nodes.new('NodeGroupOutput')
    info = ng.nodes.new('GeometryNodeObjectInfo')
    info.inputs['Object'].default_value = inst_obj
    iop = ng.nodes.new('GeometryNodeInstanceOnPoints')
    rv = ng.nodes.new('FunctionNodeRandomValue')
    rv.data_type = 'FLOAT_VECTOR'
    vin = [i for i in rv.inputs if i.type == 'VECTOR']
    vin[0].default_value = (-tilt, -tilt, 0.0)
    vin[1].default_value = (tilt, tilt, 2 * math.pi if rot_z else 0.0)
    rs = ng.nodes.new('FunctionNodeRandomValue')
    rs.data_type = 'FLOAT'
    fin = [i for i in rs.inputs if i.type == 'VALUE' and i.name in ('Min', 'Max')]
    fin[0].default_value = 0.65
    fin[1].default_value = 1.35
    for i in rs.inputs:
        if i.name == 'Seed':
            i.default_value = 5
    vout = next(o for o in rv.outputs if o.type == 'VECTOR')
    fout = next(o for o in rs.outputs if o.type == 'VALUE')
    ng.links.new(gi.outputs[0], iop.inputs['Points'])
    ng.links.new(info.outputs['Geometry'], iop.inputs['Instance'])
    ng.links.new(vout, iop.inputs['Rotation'])
    ng.links.new(fout, iop.inputs['Scale'])
    ng.links.new(iop.outputs['Instances'], go.inputs[0])
    return ng


def _footprints(exclude, frames_sample, gz, s):
    """흩뿌림을 피할 발자국(월드 XY 상자): 땅에 닿아 있는 모든 메시. 움직이는 물체는 여러 프레임의 위치를 모두 넣는다."""
    sc = bpy.context.scene
    boxes = []
    for f in frames_sample:
        sc.frame_set(f)
        for obj in sc.objects:
            if obj.type != 'MESH' or obj.name.startswith('ai3d_') or obj.hide_render:
                continue
            a, skip = obj, False
            while a is not None:
                if a.name in exclude:
                    skip = True
                    break
                a = a.parent
            if skip:
                continue
            ws = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
            zs = [w.z for w in ws]
            if min(zs) > gz + s * 2 or max(zs) < gz - s:
                continue  # 땅에 닿지 않는 것(공중·물속)
            xs = [w.x for w in ws]
            ys = [w.y for w in ws]
            boxes.append((min(xs), min(ys), max(xs), max(ys)))
    return boxes


def _view_proj(sc, cam):
    dg = bpy.context.evaluated_depsgraph_get()
    r = sc.render
    pm = cam.calc_matrix_camera(dg, x=r.resolution_x, y=r.resolution_y, scale_x=r.pixel_aspect_x, scale_y=r.pixel_aspect_y)
    return pm @ cam.matrix_world.inverted()


def _ground_window(sc, cam, gz, far):
    """화면 격자 광선(5×5)이 땅(z=gz)과 만나는 점들의 범위(지금 프레임). 지평선 위 광선은 far 거리에서 자른다."""
    cd = cam.data
    mw = cam.matrix_world
    frame = [Vector(v) for v in cd.view_frame(scene=sc)]
    pts2 = []
    for a in range(5):
        for b in range(5):
            u, v = a / 4, b / 4
            top = frame[1].lerp(frame[0], u)
            bot = frame[2].lerp(frame[3], u)
            loc = bot.lerp(top, v)
            if cd.type == 'ORTHO':
                o = mw @ Vector((loc.x, loc.y, 0.0))
                d = (mw.to_3x3() @ Vector((0, 0, -1))).normalized()
            else:
                o = mw.translation.copy()
                d = (mw @ loc - o).normalized()
            t = min((gz - o.z) / d.z, far) if d.z < -1e-4 else far
            pts2.append(o + d * t)
    return min(p.x for p in pts2), min(p.y for p in pts2), max(p.x for p in pts2), max(p.y for p in pts2)


def scatter_pass(manifest, style, report, frames_total):
    from mathutils.bvhtree import BVHTree
    sc = bpy.context.scene
    lvl = LEVEL.get((manifest.get('form') or {}).get('detail', 'high'), 2)
    hints = [o for o in manifest.get('objects', []) if (o.get('upgrade') or {}).get('scatter')]
    if not hints or style in ('toon', 'iso') or lvl == 0 or 'scatter' in SKIP:
        return []
    cam = sc.camera
    fs = sorted({0, frames_total // 5, 2 * frames_total // 5, 3 * frames_total // 5, 4 * frames_total // 5, max(0, frames_total - 1)})
    terrain_ids = {o['id'] for o in manifest.get('objects', []) if ROLE_FAMILY.get((o.get('upgrade') or {}).get('role') or '') in TERRAIN}
    out = []
    coll = bpy.data.collections.new('ai3d_scatter')
    sc.collection.children.link(coll)
    src_coll = bpy.data.collections.new('ai3d_scatter_src')
    sc.collection.children.link(src_coll)
    dg = bpy.context.evaluated_depsgraph_get()
    for h in hints:
        hint = h['upgrade']['scatter']
        s = float(hint.get('size', 0.08))
        x0, z0, x1, z1 = hint['area']
        ax0, ax1, ay0, ay1 = x0, x1, -z1, -z0     # Three(x, z) → Blender(x, -y)
        gz = float(hint.get('y', 0.0))
        # 붙일 표면: hint.on(바닥 id) 또는 역할이 지형인 오브젝트들 — 변위된 실제 표면에 레이캐스트로 붙인다
        surf_ids = [hint['on']] if hint.get('on') else sorted(terrain_ids)
        bvhs = []
        for sid in surf_ids:
            so = bpy.data.objects.get(sid)
            if so is not None and so.type == 'MESH':
                bvhs.append((so, BVHTree.FromObject(so, dg)))
        exclude = set(terrain_ids) | set(surf_ids)
        boxes = _footprints(exclude, fs, gz, s)
        for a in hint.get('avoid', []):
            boxes.append((a[0], -a[3], a[2], -a[1]))
        # 보이는 땅 범위(여러 프레임 합) ∩ 흩뿌림 영역
        far = s * 400
        win = None
        vps = []
        for f in fs:
            sc.frame_set(f)
            w = _ground_window(sc, cam, gz, far)
            win = w if win is None else (min(win[0], w[0]), min(win[1], w[1]), max(win[2], w[2]), max(win[3], w[3]))
            vps.append((_view_proj(sc, cam), cam.matrix_world.translation.copy(), cam.data.type == 'ORTHO'))
        sc.frame_set(0)
        bx0, by0, bx1, by1 = max(ax0, win[0]), max(ay0, win[1]), min(ax1, win[2]), min(ay1, win[3])
        if bx1 <= bx0 or by1 <= by0:
            out.append(f"{h['id']}: 흩뿌림 영역이 화면에 없음")
            continue
        # 피할 곳 격자(빠른 판정)
        pad = s * 0.8
        cell = max(s * 0.5, max(bx1 - bx0, by1 - by0) / 700)
        nx, ny = int((bx1 - bx0) / cell) + 1, int((by1 - by0) / cell) + 1
        occ = bytearray(nx * ny)
        for b0 in boxes:
            i0, i1 = int((b0[0] - pad - bx0) / cell), int((b0[2] + pad - bx0) / cell)
            j0, j1 = int((b0[1] - pad - by0) / cell), int((b0[3] + pad - by0) / cell)
            if i1 < 0 or j1 < 0 or i0 >= nx or j0 >= ny:
                continue
            for j in range(max(0, j0), min(ny - 1, j1) + 1):
                row = j * nx
                for i in range(max(0, i0), min(nx - 1, i1) + 1):
                    occ[row + i] = 1
        kinds = hint.get('kinds') or SETTING_SCATTER.get(setting_of(manifest), ['grass'])
        if style == 'miniature':
            kinds = ['flock' if k in ('grass', 'leaf') else k for k in kinds]
        mini = style == 'miniature'
        if mini:
            s = s * 2.0   # 모형 플록은 실제 풀보다 크다(손으로 붙인 덩어리) — 보이는 크기가 모형 단서
        per_m2 = (1.0 / (s * s)) * (0.9 if lvl >= 2 else (0.6 if mini else 0.35)) * float(hint.get('density', 1.0))
        tries = min(int((bx1 - bx0) * (by1 - by0) * per_m2), 400000)
        cap = 40000 if lvl >= 2 else 10000
        d_ref = s * (150 if mini else 70)   # 이 거리보다 먼 곳은 거리 제곱에 반비례해 성기게(모형은 전체를 한눈에 보므로 덜 줄인다)
        rnd = random.Random(int(hint.get('seed', 7)))
        pts = {k: [] for k in kinds}
        n = 0
        for _ in range(tries):
            if n >= cap:
                break
            x = bx0 + rnd.random() * (bx1 - bx0)
            y = by0 + rnd.random() * (by1 - by0)
            if occ[int((y - by0) / cell) * nx + int((x - bx0) / cell)]:
                continue
            p4 = Vector((x, y, gz, 1.0))
            vis, near = False, 1e9
            for vp, cpos, ortho in vps:
                c = vp @ p4
                if c.w > 0 and abs(c.x / c.w) < 1.06 and abs(c.y / c.w) < 1.06:
                    vis = True
                    near = min(near, d_ref if ortho else (Vector((x, y, gz)) - cpos).length)
            if not vis or rnd.random() > min(1.0, (d_ref / near) ** 2):
                continue
            z = None
            for so, bvh in bvhs:
                inv = so.matrix_world.inverted()
                o = inv @ Vector((x, y, gz + s * 20))
                d = (inv.to_3x3() @ Vector((0, 0, -1))).normalized()
                hit = bvh.ray_cast(o, d, s * 60)
                if hit[0] is not None:
                    hz = (so.matrix_world @ hit[0]).z
                    nz = (so.matrix_world.to_3x3() @ hit[1]).normalized().z
                    if nz > 0.6 and (z is None or hz > z):
                        z = hz
            if z is None:
                continue
            k = kinds[0] if (len(kinds) == 1 or rnd.random() < 0.72) else kinds[1 + int(rnd.random() * (len(kinds) - 1))]
            pts[k].append((x, y, z))
            n += 1
        made = []
        for k, plist in pts.items():
            if not plist:
                continue
            me = bpy.data.meshes.new(f"ai3d_scatter_pts_{h['id']}_{k}")
            me.from_pydata(plist, [], [])
            holder = bpy.data.objects.new(f"ai3d_scatter_{h['id']}_{k}", me)
            coll.objects.link(holder)
            src_me = _scatter_mesh(k, s, f"ai3d_scatter_src_{k}")
            src = bpy.data.objects.new(f"ai3d_scatter_src_{h['id']}_{k}", src_me)
            src_coll.objects.link(src)
            src.hide_render = True
            col = _hex_lin(hint['color']) if hint.get('color') and k in ('grass', 'flock') else None
            src_me.materials.append(_scatter_material(k, col, style))
            mod = holder.modifiers.new('ai3d_scatter', 'NODES')
            mod.node_group = _gn_instancer(f"ai3d_scatter_{h['id']}_{k}", src, tilt=0.15 if k == 'grass' else 0.3)
            made.append(f"{k} {len(plist)}")
        src_coll.hide_viewport = True
        out.append(f"{h['id']}: 흩뿌림 " + (', '.join(made) or '0'))
    return out


# ------------------------------------------------------------------ 선택: CC0 에셋 교체(upgrade.asset)
def asset_swap_pass(manifest, project_dir):
    """upgrade.asset = '프로젝트 기준 .glb/.gltf 경로' 인 오브젝트를 그 에셋으로 바꾼다(실험적).
    에셋을 원래 오브젝트의 경계 상자에 맞춰(가장 긴 변 기준 균일 축척, 바닥 중심 정렬) 자식으로 붙이고 원래 메시는 렌더에서 숨긴다 → 움직임·id 는 그대로."""
    done = []
    for o in manifest.get('objects', []):
        path = (o.get('upgrade') or {}).get('asset')
        tgt = bpy.data.objects.get(o['id'])
        if not path or tgt is None:
            continue
        full = path if os.path.isabs(path) else os.path.join(project_dir, path)
        if not os.path.exists(full):
            done.append(f"{o['id']}: 에셋 없음({path}) — 건너뜀")
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=full)
        new = [x for x in bpy.data.objects if x not in before]
        roots = [x for x in new if x.parent is None or x.parent not in new]
        bpy.context.view_layer.update()

        def bbox(objs):
            ws = [x.matrix_world @ Vector(c) for x in objs if x.type == 'MESH' for c in x.bound_box]
            mn = Vector((min(w.x for w in ws), min(w.y for w in ws), min(w.z for w in ws)))
            mx = Vector((max(w.x for w in ws), max(w.y for w in ws), max(w.z for w in ws)))
            return mn, mx
        bpy.context.scene.frame_set(0)
        tmn, tmx = bbox([tgt] + [c for c in tgt.children_recursive])
        amn, amx = bbox(new)
        k = max(tmx - tmn) / max(1e-6, max(amx - amn))
        for r in roots:
            r.scale = r.scale * k
        bpy.context.view_layer.update()
        amn, amx = bbox(new)
        shift = Vector(((tmn.x + tmx.x) / 2 - (amn.x + amx.x) / 2, (tmn.y + tmx.y) / 2 - (amn.y + amx.y) / 2, tmn.z - amn.z))
        for r in roots:
            r.location = r.location + shift
            mw = r.matrix_world.copy()
            r.parent = tgt
            r.matrix_world = mw
        for x in [tgt] + list(tgt.children_recursive):
            if x.type == 'MESH' and x not in new:
                x.hide_render = True
        done.append(f"{o['id']}: 에셋 교체({os.path.basename(path)}, 축척 {k:.3f})")
    return done


# ------------------------------------------------------------------ 진입점
def apply_form(manifest, style, mode, frames_total, project_dir, enabled=True):
    """업그레이드 모드에서만(복원 모드 = Three 모습 그대로). 반환: 보고용 목록."""
    if mode != 'upgrade' or not enabled:
        return ['형태 다듬기 꺼짐' + ('(복원 모드)' if mode != 'upgrade' else '(--no-form)')]
    setting = setting_of(manifest)
    fams = family_map(manifest)
    counts = {}
    for name, (fam, lvl) in fams.items():
        m = bpy.data.materials.get(name)
        if m is None or not m.users:
            continue
        if 'recipes' in SKIP:
            r = None
        elif style == 'semi':
            r = semi_recipe(m, fam, lvl, setting)
        elif style == 'miniature':
            r = miniature_recipe(m, fam, lvl)
        else:
            r = flat_recipe(m, fam, style)
        if r:
            counts[r] = counts.get(r, 0) + 1
    out = [f"장소 {setting} · 디테일 {(manifest.get('form') or {}).get('detail', 'high')}"]
    out += [f"재질 {k} ×{v}" for k, v in sorted(counts.items())]
    out += geometry_pass(manifest, style, {})
    out += scatter_pass(manifest, style, {}, frames_total)
    out += asset_swap_pass(manifest, project_dir)
    for line in out:
        log('형태 다듬기: ' + line)
    return out
