# 신카이식 애니메이션 배경 룩(시험) — 복원된 .blend 위에 "사실적인 에셋 + 애니 색감 마감"을 얹는다.
# 실행: blender -b blender/scene_upgrade_draft.blend -P shinkai_look.py -- --frames 0,240 --out out/shinkai [--pct 100] [--samples 48] [--save]
# 원칙: 형태·재질은 사실적으로(촘촘한 실제 풀, 사진 질감, 반사하는 물), 색과 빛은 애니메이션 배경처럼(진한 하늘색, 푸른 그림자, 따뜻한 빛, 빛 번짐, 약한 붓 질감).
import bpy, sys, os, math, time
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
FRAMES = [f for part in arg('--frames', '240').split(',') for f in (range(int(part.split('-')[0]), int(part.split('-')[1]) + 1) if '-' in part else [int(part)])]   # 0,240 또는 0-359
OUT = os.path.abspath(arg('--out', 'out/shinkai'))
PCT = int(arg('--pct', '100'))
SAMPLES = int(arg('--samples', '48'))
OFF = set((arg('--off', '') or '').split(','))   # 효과 끄기: grass,haze,grade,brush,glow
SKILL = os.path.expanduser(r'~\.claude\skills\ai-3d-motion-director\assets')
os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1.0,)

# ---------------------------------------------------------------- 지형 함수(scene.js 와 같은 식, Three 좌표)
def riverX(z): return 70 + 14 * np.sin(z * 0.011 + 0.6)
def groundY(x, z):
    d = np.abs(x - riverX(z))
    u = np.clip((d - 22) / 8, 0, 1)
    bank = -2.2 + 2.2 * (u * u * (3 - 2 * u))
    away = np.clip((d - 30) / 25, 0, 1)
    field = away * (0.35 * np.sin(x * 0.031) * np.sin(z * 0.027 + 1.1) + 0.2 * np.sin(x * 0.07 + z * 0.05))
    return np.where(d < 30, bank, field)

# ---------------------------------------------------------------- 정리: 스튜디오 조명·빈 하늘 돔 제거
for name in ('ai3d_softbox_back', 'ai3d_softbox_top', 'anime_sky'):
    o = bpy.data.objects.get(name)
    if o: bpy.data.objects.remove(o, do_unlink=True)
sun = bpy.data.objects['anime_sun']
sun.data.energy = 3.6
sun.data.angle = math.radians(0.6)
sun.data.color = lin('#fff3e0')[:3]
sun_dir = (sun.matrix_world.to_3x3() @ __import__('mathutils').Vector((0, 0, -1))).normalized() * -1  # 해가 있는 쪽

# ---------------------------------------------------------------- 재질 도우미
def new_tree(mat_name):
    m = bpy.data.materials.get(mat_name) or bpy.data.materials.new(mat_name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return m, nt, out
def N(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        if k in n.inputs: n.inputs[k].default_value = v
    return n
L = lambda nt, a, b: nt.links.new(a, b)
def img(nt, path, non_color=False, proj='BOX'):
    i = nt.nodes.new('ShaderNodeTexImage')
    i.image = bpy.data.images.load(path, check_existing=True)
    if non_color: i.image.colorspace_settings.name = 'Non-Color'
    i.projection = proj; i.projection_blend = 0.25
    return i
def tex_bsdf(nt, folder, scale, tint=None, rough_mul=1.0, normal=1.0, base_extra=None):
    name = os.path.basename(folder)
    tc = N(nt, 'ShaderNodeTexCoord'); mp = N(nt, 'ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale, scale, scale)
    L(nt, tc.outputs['Object'], mp.inputs['Vector'])
    c = img(nt, os.path.join(folder, f'{name}_Color.jpg')); L(nt, mp.outputs[0], c.inputs[0])
    b = N(nt, 'ShaderNodeBsdfPrincipled')
    col = c.outputs['Color']
    if tint:
        mx = N(nt, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        L(nt, col, mx.inputs[6]); mx.inputs[7].default_value = lin(tint); col = mx.outputs[2]
    if base_extra is not None:
        col = base_extra(col)
    L(nt, col, b.inputs['Base Color'])
    rp = os.path.join(folder, f'{name}_Roughness.jpg')
    if os.path.exists(rp):
        r = img(nt, rp, True); L(nt, mp.outputs[0], r.inputs[0])
        mm = N(nt, 'ShaderNodeMath', ); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = rough_mul
        L(nt, r.outputs['Color'], mm.inputs[0]); L(nt, mm.outputs[0], b.inputs['Roughness'])
    npth = os.path.join(folder, f'{name}_NormalGL.jpg')
    if os.path.exists(npth) and normal > 0:
        nm = img(nt, npth, True); L(nt, mp.outputs[0], nm.inputs[0])
        nn = N(nt, 'ShaderNodeNormalMap'); nn.inputs['Strength'].default_value = normal
        L(nt, nm.outputs['Color'], nn.inputs['Color']); L(nt, nn.outputs[0], b.inputs['Normal'])
    return b
def simple(mat_name, color, rough=0.5, metal=0.0, spec=0.5, noise=0.0, noise_scale=2.0, bump=0.0):
    if mat_name not in bpy.data.materials: return
    m, nt, out = new_tree(mat_name)
    b = N(nt, 'ShaderNodeBsdfPrincipled', Roughness=rough, Metallic=metal)
    b.inputs['Specular IOR Level'].default_value = spec
    col = None
    if noise > 0 or bump > 0:
        tc = N(nt, 'ShaderNodeTexCoord'); nz = N(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = noise_scale; nz.inputs['Detail'].default_value = 8
        L(nt, tc.outputs['Object'], nz.inputs['Vector'])
    if noise > 0:
        cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements
        c0 = lin(color); e[0].color = tuple(v * (1 - noise) for v in c0[:3]) + (1,); e[1].color = tuple(min(1, v * (1 + noise * 0.5)) for v in c0[:3]) + (1,)
        L(nt, nz.outputs['Fac'], cr.inputs[0]); L(nt, cr.outputs[0], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = lin(color)
    if bump > 0:
        bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
        L(nt, nz.outputs['Fac'], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    L(nt, b.outputs[0], out.inputs['Surface'])

T = lambda *p: os.path.join(SKILL, *p)

# ---------------------------------------------------------------- 땅·길·둑: 사진 질감 + 원래 정점색(강가·들판 얼룩)
def ground_mat(mat_name, folder, scale, tint, use_vc=True):
    if mat_name not in bpy.data.materials: return
    m, nt, out = new_tree(mat_name)
    def extra(col):
        if not use_vc: return col
        vc = N(nt, 'ShaderNodeVertexColor')
        mx = N(nt, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 0.85
        L(nt, col, mx.inputs[6]); L(nt, vc.outputs['Color'], mx.inputs[7])
        g = N(nt, 'ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = 1; g.inputs[7].default_value = (2.2, 2.2, 2.2, 1)
        L(nt, mx.outputs[2], g.inputs[6]); return g.outputs[2]
    b = tex_bsdf(nt, folder, scale, tint=tint, base_extra=extra, normal=0.6)
    L(nt, b.outputs[0], out.inputs['Surface'])
ground_mat('field_ground', T('textures', 'Grass005'), 0.35, '#c8d8a8')
ground_mat('embankment', T('textures', 'Grass005'), 0.4, '#a9c48a', use_vc=False)
m, nt, out = new_tree('farm_path')   # 농로 → 시골 아스팔트 길(레퍼런스의 갈라진 아스팔트)
L(nt, tex_bsdf(nt, T('textures', 'Road012A'), 0.25, tint='#d6d2cc', normal=0.8).outputs[0], out.inputs['Surface'])
m, nt, out = new_tree('pier_concrete')
L(nt, tex_bsdf(nt, T('_tex', 'Concrete049'), 0.35, tint='#f1ece2').outputs[0], out.inputs['Surface'])
m, nt, out = new_tree('pole_wood')
L(nt, tex_bsdf(nt, T('_tex', 'Bark016'), 1.2, tint='#c8b8a6').outputs[0], out.inputs['Surface'])
simple('ballast', '#8f8a82', rough=0.9, noise=0.35, noise_scale=18, bump=0.35)
simple('sleeper', '#6f6a62', rough=0.85, noise=0.2, noise_scale=6)
simple('rail', '#7d7c7a', rough=0.32, metal=0.85)
simple('catenary', '#8b9098', rough=0.45, metal=0.6, noise=0.1)
simple('cat_wire', '#2f3338', rough=0.4, metal=0.5)
simple('wire_dark', '#2b2e33', rough=0.45)
simple('truss_red', '#a83a28', rough=0.48, spec=0.4, noise=0.18, noise_scale=1.4, bump=0.04)
simple('train_body', '#d9dde2', rough=0.28, metal=0.55, noise=0.04)
simple('train_stripe', '#21905a', rough=0.35, spec=0.6)
simple('train_glass', '#26354a', rough=0.06, spec=1.0)
simple('train_under', '#2d3036', rough=0.7, noise=0.15)
simple('train_roof', '#9a9ea6', rough=0.5, metal=0.3, noise=0.12)
simple('train_door', '#c4c9d0', rough=0.3, metal=0.5)
simple('house_wall', '#ebe3d2', rough=0.85, noise=0.12, noise_scale=3, bump=0.05)
simple('roof_blue', '#45597d', rough=0.45, noise=0.15, noise_scale=8, bump=0.1)
simple('roof_red', '#94443a', rough=0.45, noise=0.15, noise_scale=8, bump=0.1)
simple('house_window', '#33445c', rough=0.08, spec=1.0)

# 종이: 하얗고 빛이 살짝 비치는 종이
if 'paper' in bpy.data.materials:
    m, nt, out = new_tree('paper')
    b = N(nt, 'ShaderNodeBsdfPrincipled', Roughness=0.75); b.inputs['Base Color'].default_value = lin('#f7f5ef')
    b.inputs['Subsurface Weight'].default_value = 0.15
    tr = N(nt, 'ShaderNodeBsdfTranslucent'); tr.inputs['Color'].default_value = lin('#fff8ea')
    mx = N(nt, 'ShaderNodeMixShader'); mx.inputs[0].default_value = 0.25
    L(nt, b.outputs[0], mx.inputs[1]); L(nt, tr.outputs[0], mx.inputs[2]); L(nt, mx.outputs[0], out.inputs['Surface'])

# 잎 덩어리(나무 수관·먼 숲): 잎 뭉치 요철 + 색 얼룩 + 빛 투과
def foliage(mat_name, color, far=False):
    if mat_name not in bpy.data.materials: return
    m, nt, out = new_tree(mat_name)
    tc = N(nt, 'ShaderNodeTexCoord')
    vo = N(nt, 'ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 0.35 if far else 1.6
    L(nt, tc.outputs['Object'], vo.inputs['Vector'])
    nz = N(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.08 if far else 0.4; nz.inputs['Detail'].default_value = 6
    L(nt, tc.outputs['Object'], nz.inputs['Vector'])
    cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements
    c = lin(color); e[0].color = tuple(v * 0.55 for v in c[:3]) + (1,); e[1].color = tuple(min(1, v * 1.35) for v in c[:3]) + (1,)
    L(nt, nz.outputs['Fac'], cr.inputs[0])
    b = N(nt, 'ShaderNodeBsdfPrincipled', Roughness=0.7); b.inputs['Subsurface Weight'].default_value = 0.25
    L(nt, cr.outputs[0], b.inputs['Base Color'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.9
    L(nt, vo.outputs['Distance'], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    L(nt, b.outputs[0], out.inputs['Surface'])
for mname in list(bpy.data.materials.keys()):
    if mname.endswith('_leaf'): foliage(mname, '#4a8a36')
    elif mname.endswith('_bark'):
        m, nt, out = new_tree(mname); L(nt, tex_bsdf(nt, T('_tex', 'Bark016'), 0.8).outputs[0], out.inputs['Surface'])
    elif mname.startswith('forest_'): foliage(mname, '#3f7a35', far=True)

# 먼 산: 수풀 얼룩이 있는 산 + 아래로 갈수록 대기색(그림 같은 공기 원근)
for i, (near_col, haze_col) in enumerate((('#5b86b5', '#b9d6ef'), ('#8fb2d8', '#cfe3f4'))):
    mn = f'mountain_{i + 1}'
    if mn not in bpy.data.materials: continue
    m, nt, out = new_tree(mn)
    tc = N(nt, 'ShaderNodeTexCoord'); sep = N(nt, 'ShaderNodeSeparateXYZ'); L(nt, tc.outputs['Object'], sep.inputs[0])
    mr = N(nt, 'ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -10; mr.inputs['From Max'].default_value = 160 + i * 80
    L(nt, sep.outputs['Z'], mr.inputs[0])
    cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].color = lin(haze_col); e[1].color = lin(near_col)
    L(nt, mr.outputs[0], cr.inputs[0])
    nz = N(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.02; nz.inputs['Detail'].default_value = 10
    L(nt, tc.outputs['Object'], nz.inputs['Vector'])
    mx = N(nt, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 0.22 - i * 0.1
    L(nt, cr.outputs[0], mx.inputs[6]); L(nt, nz.outputs['Color'], mx.inputs[7])
    em = N(nt, 'ShaderNodeEmission'); L(nt, mx.outputs[2], em.inputs['Color'])
    L(nt, em.outputs[0], out.inputs['Surface'])

# 뭉게구름: 그림처럼 부드러운 명암(해 쪽 흰빛 → 푸른 그림자) + 덩어리 표면의 작은 혹
for mname in [k for k in bpy.data.materials.keys() if k.endswith('_cloud')]:
    m, nt, out = new_tree(mname)
    tc = N(nt, 'ShaderNodeTexCoord')
    nz = N(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.025; nz.inputs['Detail'].default_value = 12; nz.inputs['Roughness'].default_value = 0.6
    L(nt, tc.outputs['Object'], nz.inputs['Vector'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.55; L(nt, nz.outputs['Fac'], bp.inputs['Height'])
    df = N(nt, 'ShaderNodeBsdfDiffuse'); df.inputs['Color'].default_value = (1, 1, 1, 1); L(nt, bp.outputs[0], df.inputs['Normal'])
    s2r = N(nt, 'ShaderNodeShaderToRGB'); L(nt, df.outputs[0], s2r.inputs[0])
    bw = N(nt, 'ShaderNodeRGBToBW'); L(nt, s2r.outputs['Color'], bw.inputs[0])
    mr = N(nt, 'ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.15; mr.inputs['From Max'].default_value = 1.6
    L(nt, bw.outputs[0], mr.inputs[0])
    cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements
    e[0].position = 0.0; e[0].color = lin('#8ea9d8'); e[1].position = 0.62; e[1].color = lin('#ffffff')
    mid = e.new(0.33); mid.color = lin('#d5e2f4')
    L(nt, mr.outputs[0], cr.inputs[0])
    em = N(nt, 'ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.05; L(nt, cr.outputs[0], em.inputs['Color'])
    L(nt, em.outputs[0], out.inputs['Surface'])

# ---------------------------------------------------------------- 강: 하늘·철교를 비추는 잔물결 수면
river = bpy.data.objects.get('river')
if river:
    for ch in river.children_recursive:
        if ch.type != 'MESH': continue
        wm = bpy.data.materials.new('river_water'); wm.use_nodes = True; nt = wm.node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        b = N(nt, 'ShaderNodeBsdfPrincipled', Roughness=0.05, IOR=1.33); b.inputs['Base Color'].default_value = lin('#24463f')   # 실제 강물: 짙은 청록·탁함(새파란 단색 금지)
        b.inputs['Specular IOR Level'].default_value = 1.0
        tc = N(nt, 'ShaderNodeTexCoord'); mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.35, 1.6, 1)
        L(nt, tc.outputs['Object'], mp.inputs['Vector'])
        nz = N(nt, 'ShaderNodeTexNoise'); nz.noise_dimensions = '4D'; nz.inputs['Scale'].default_value = 1.4; nz.inputs['Detail'].default_value = 6
        L(nt, mp.outputs[0], nz.inputs['Vector'])
        fc = nz.inputs['W'].driver_add('default_value'); fc.driver.expression = 'frame / 30 * 0.35'
        bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.22; L(nt, nz.outputs['Fac'], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
        L(nt, b.outputs[0], out.inputs['Surface'])
        ch.data.materials.clear(); ch.data.materials.append(wm)
        ch.location.z += 0.0

# ---------------------------------------------------------------- 하늘(월드): 진한 하늘색 그라데이션 — 그림자에 푸른빛을 주는 조명도 겸한다
w = sc.world; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputWorld')
tc = N(nt, 'ShaderNodeTexCoord'); sep = N(nt, 'ShaderNodeSeparateXYZ'); L(nt, tc.outputs['Generated'], sep.inputs[0])
cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; cr.color_ramp.interpolation = 'B_SPLINE'
e[0].position = 0.0; e[0].color = lin('#d9eefb'); e[1].position = 1.0; e[1].color = lin('#1d58c2')
for pos, c in ((0.06, '#a9d3f3'), (0.2, '#5e9fe6'), (0.5, '#2c6dd2')):
    x = e.new(pos); x.color = lin(c)
L(nt, sep.outputs['Z'], cr.inputs[0])
bg = N(nt, 'ShaderNodeBackground'); bg.inputs['Strength'].default_value = 1.0; L(nt, cr.outputs[0], bg.inputs['Color'])
L(nt, bg.outputs[0], out.inputs['Surface'])

# ---------------------------------------------------------------- 풀: 실제 풀잎 수십만 포기(카메라 경로 가까이 촘촘하게, 거리별 3단계 상세도)
def clump(name, blades, segs, seed, h_rng=(0.28, 0.75), spread=0.11):
    rng = np.random.default_rng(seed)
    verts, faces, gh = [], [], []
    for _ in range(blades):
        a = rng.uniform(0, 2 * np.pi); r = spread * np.sqrt(rng.uniform())
        bx, by = r * np.cos(a), r * np.sin(a)
        h = rng.uniform(*h_rng); wdt = rng.uniform(0.006, 0.012)
        lean = rng.uniform(0.15, 0.55) * h; la = a + rng.uniform(-0.6, 0.6)
        px, py = -np.sin(la), np.cos(la)
        base = len(verts)
        for s in range(segs + 1):
            t = s / segs
            cx = bx + np.cos(la) * lean * t * t; cy = by + np.sin(la) * lean * t * t; cz = h * (t - 0.12 * t * t)
            ww = wdt * (1 - t) ** 0.8 + 0.0006
            verts += [(cx - px * ww, cy - py * ww, cz), (cx + px * ww, cy + py * ww, cz)]
            gh += [t, t]
        for s in range(segs):
            i0 = base + s * 2; faces.append((i0, i0 + 1, i0 + 3, i0 + 2))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    at = me.attributes.new('gh', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.array(gh, dtype=np.float32))
    for p in me.polygons: p.use_smooth = True
    return me

gm = bpy.data.materials.new('grass_blades'); gm.use_nodes = True; nt = gm.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial')
at = N(nt, 'ShaderNodeAttribute'); at.attribute_name = 'gh'
pw = N(nt, 'ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 0.8; L(nt, at.outputs['Fac'], pw.inputs[0])
cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements
e[0].color = lin('#1f4416'); e[1].color = lin('#b6d36a'); m1 = e.new(0.55); m1.color = lin('#6aa33a')
L(nt, pw.outputs[0], cr.inputs[0])
oi = N(nt, 'ShaderNodeObjectInfo')
vr = N(nt, 'ShaderNodeValToRGB'); ev = vr.color_ramp.elements
ev[0].color = (0.82, 0.95, 0.75, 1); ev[1].color = (1.18, 1.08, 0.7, 1); mm = ev.new(0.5); mm.color = (1, 1, 1, 1)
L(nt, oi.outputs['Random'], vr.inputs[0])
mx = N(nt, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
L(nt, cr.outputs[0], mx.inputs[6]); L(nt, vr.outputs[0], mx.inputs[7])
b = N(nt, 'ShaderNodeBsdfPrincipled', Roughness=0.55); b.inputs['Specular IOR Level'].default_value = 0.35
L(nt, mx.outputs[2], b.inputs['Base Color'])
tr = N(nt, 'ShaderNodeBsdfTranslucent'); L(nt, mx.outputs[2], tr.inputs['Color'])
ms = N(nt, 'ShaderNodeMixShader'); ms.inputs[0].default_value = 0.3
L(nt, b.outputs[0], ms.inputs[1]); L(nt, tr.outputs[0], ms.inputs[2]); L(nt, ms.outputs[0], out.inputs['Surface'])

stats = {}
if 'grass' not in OFF:
    src = bpy.data.collections.new('grass_src'); sc.collection.children.link(src)
    lods = [(26, 4), (12, 2), (6, 1)]
    k = 0
    for li, (bl, sg) in enumerate(lods):
        for v in range(3):
            me = clump(f'gc_{k}', bl, sg, 100 + k); me.materials.append(gm)
            ob = bpy.data.objects.new(f'gc_{k}', me); src.objects.link(ob); k += 1
    src.hide_render = True; src.hide_viewport = True
    # 카메라 경로(Blender 좌표)
    cams = []
    for f in range(0, sc.frame_end + 1, 6):
        sc.frame_set(f); p = sc.camera.matrix_world.translation; cams.append((p.x, p.y))
    cams = np.array(cams)
    rng = np.random.default_rng(7)
    # 후보를 넉넉히 뽑고 밀도로 거른다: 밀도(포기/m²) = 1.2 + 55·e^(−d/5) + 9·e^(−d/22)
    x0, x1, z0, z1 = -75.0, 165.0, -108.0, 40.0     # Three 좌표 범위(scene.js 풀밭과 같음)
    area = (x1 - x0) * (z1 - z0)
    n_cand = int(area * 66)
    X = rng.uniform(x0, x1, n_cand); Zt = rng.uniform(z0, z1, n_cand)
    Yb = -Zt
    d = np.full(n_cand, 1e9)
    for cx, cy in cams:
        d = np.minimum(d, np.hypot(X - cx, Yb - cy))
    dens = 1.2 + 55 * np.exp(-d / 5) + 9 * np.exp(-d / 22)
    keep = rng.uniform(0, 66, n_cand) < dens
    dr = np.abs(X - riverX(Zt))
    keep &= dr > 26.5
    keep &= np.abs(Zt + 30) > 2.0
    X, Zt, d = X[keep], Zt[keep], d[keep]
    H = groundY(X, Zt)
    lod = np.where(d < 10, 0, np.where(d < 35, 1, 2))
    variant = (lod * 3 + rng.integers(0, 3, len(X))).astype(np.int32)
    n = len(X)
    pm = bpy.data.meshes.new('grass_points')
    pts = np.stack([X, -Zt, H - 0.02], 1).astype(np.float32)
    pm.vertices.add(n); pm.vertices.foreach_set('co', pts.ravel())
    for nm, vals, typ in (('variant', variant, 'INT'), ('rot', rng.uniform(0, 2 * np.pi, n).astype(np.float32), 'FLOAT'),
                          ('scl', (rng.uniform(0.75, 1.35, n) * np.where(lod == 2, 1.25, 1.0)).astype(np.float32), 'FLOAT')):
        a = pm.attributes.new(nm, typ, 'POINT'); a.data.foreach_set('value', vals)
    po = bpy.data.objects.new('grass_field_dense', pm); sc.collection.objects.link(po)
    ng = bpy.data.node_groups.new('grass_instancer', 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = ng.nodes.new('NodeGroupInput'); go = ng.nodes.new('NodeGroupOutput')
    ci = ng.nodes.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = src
    ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    iop = ng.nodes.new('GeometryNodeInstanceOnPoints'); iop.inputs['Pick Instance'].default_value = True
    def named(nm, dt):
        a = ng.nodes.new('GeometryNodeInputNamedAttribute'); a.data_type = dt; a.inputs['Name'].default_value = nm; return a
    va, ra, sa = named('variant', 'INT'), named('rot', 'FLOAT'), named('scl', 'FLOAT')
    cxyz = ng.nodes.new('ShaderNodeCombineXYZ')
    ng.links.new(ra.outputs['Attribute'], cxyz.inputs['Z'])
    ng.links.new(gi.outputs['Geometry'], iop.inputs['Points'])
    ng.links.new(ci.outputs['Instances'], iop.inputs['Instance'])
    ng.links.new(va.outputs['Attribute'], iop.inputs['Instance Index'])
    ng.links.new(cxyz.outputs[0], iop.inputs['Rotation'])
    ng.links.new(sa.outputs['Attribute'], iop.inputs['Scale'])
    ng.links.new(iop.outputs['Instances'], go.inputs['Geometry'])
    mod = po.modifiers.new('grass', 'NODES'); mod.node_group = ng
    tris = sum(len(bpy.data.objects[f'gc_{i}'].data.polygons) * 2 for i in range(9))
    stats['grass_clumps'] = int(n); stats['lod_counts'] = [int((lod == i).sum()) for i in range(3)]
    stats['grass_triangles_est'] = int(sum((lod == li).sum() * len(bpy.data.objects[f'gc_{li * 3}'].data.polygons) * 2 for li in range(3)))

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)) if '__file__' in dir() else os.getcwd(), 'shinkai_extra.py'), encoding='utf-8').read())  # 2차 보강: 식생·바람·입체 산

# ---------------------------------------------------------------- 렌더 설정
sc.render.engine = 'BLENDER_EEVEE'
ee = sc.eevee
ee.taa_render_samples = SAMPLES
for attr, val in (('use_raytracing', True), ('use_shadows', True), ('shadow_resolution_scale', 1.0)):
    try: setattr(ee, attr, val)
    except Exception as ex: print('[경고] eevee', attr, ex)
try: ee.ray_tracing_options.resolution_scale = '1'
except Exception: pass
sc.render.use_motion_blur = False
sc.view_settings.view_transform = 'Standard'
try: sc.view_settings.look = 'None'
except Exception: pass
sc.view_settings.exposure = 0.0
sc.render.resolution_percentage = PCT
sc.render.film_transparent = False
vl = sc.view_layers[0]; vl.use_pass_mist = True; vl.use_pass_z = True
w.mist_settings.start = 80; w.mist_settings.depth = 1500; w.mist_settings.falloff = 'QUADRATIC'

# ---------------------------------------------------------------- 애니 마감(합성)
def cnode(nt, kind):
    n = nt.nodes.new(kind); n.location = (len(nt.nodes) * 160, 0); return n
def cmix(nt, a, b, fac, mode='MIX'):
    n = cnode(nt, 'ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_result = False
    for sock, val in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(val, (int, float, tuple, list)): sock.default_value = val
        else: nt.links.new(val, sock)
    return n.outputs[2]
ct = bpy.data.node_groups.new('shinkai_comp', 'CompositorNodeTree')
ct.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
sc.compositing_node_group = ct
rl = cnode(ct, 'CompositorNodeRLayers'); rl.scene = sc
cur = rl.outputs['Image']
if 'haze' not in OFF:   # 대기 원근: 멀수록 지평선 하늘색으로. 하늘은 제외하되, 깊이 문턱값(계단) 대신 매끄러운 알파로 나눈다
    # (깊이 문턱값은 경계 픽셀이 계단이라 능선에 검은 테두리가 생겼다 — 2026-11-19). 투명 배경으로 렌더 → 물체만 안개 → 환경(하늘) 패스 위에 얹기
    sc.render.film_transparent = True; vl.use_pass_environment = True
    al = rl.outputs['Alpha']
    f = cnode(ct, 'ShaderNodeMath'); f.operation = 'MULTIPLY'; f.inputs[1].default_value = 0.62; ct.links.new(rl.outputs['Mist'], f.inputs[0])
    hz = cmix(ct, lin('#c6e0f4'), al, 1.0, 'MULTIPLY')                 # 안개색 × 알파(미리 곱한 색)
    cur = cmix(ct, cur, hz, f.outputs[0])
    inv = cnode(ct, 'ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; ct.links.new(al, inv.inputs[1])
    env = cmix(ct, rl.outputs['Environment'], inv.outputs[0], 1.0, 'MULTIPLY')
    cur = cmix(ct, cur, env, 1.0, 'ADD')
if 'glow' not in OFF:
    gl = cnode(ct, 'CompositorNodeGlare'); gl.inputs['Type'].default_value = 'Fog Glow'; gl.inputs['Quality'].default_value = 'High'
    gl.inputs['Threshold'].default_value = 0.85; gl.inputs['Strength'].default_value = 0.22; gl.inputs['Size'].default_value = 0.7
    ct.links.new(cur, gl.inputs['Image']); cur = gl.outputs['Image']
if 'grade' not in OFF:  # 신카이식: 그림자 청록, 밝은 곳 따뜻하게, 채도 올림
    cb = cnode(ct, 'CompositorNodeColorBalance'); s = {x.identifier: x for x in cb.inputs}
    s['Color Lift'].default_value = (0.97, 1.0, 1.05, 1); s['Color Gamma'].default_value = (1.0, 1.01, 1.03, 1); s['Color Gain'].default_value = (1.06, 1.02, 0.96, 1)
    ct.links.new(cur, cb.inputs['Image']); cur = cb.outputs[0]
    hs = cnode(ct, 'CompositorNodeHueSat')
    for k2, v2 in (('Saturation', 1.18), ('Value', 1.02)):
        if k2 in hs.inputs: hs.inputs[k2].default_value = v2
    ct.links.new(cur, hs.inputs['Image']); cur = hs.outputs[0]
if 'brush' not in OFF:  # 약한 붓 질감: 사실 묘사를 "그린 그림"으로 묶는다
    kw = cnode(ct, 'CompositorNodeKuwahara'); kw.inputs['Type'].default_value = 'Anisotropic'; kw.inputs['Size'].default_value = 4
    ct.links.new(cur, kw.inputs['Image']); cur = cmix(ct, cur, kw.outputs['Image'], 0.7)
em = cnode(ct, 'CompositorNodeEllipseMask'); em.inputs['Size'].default_value = (1.2, 1.3)
bl = cnode(ct, 'CompositorNodeBlur'); bl.inputs['Size'].default_value = (260, 260); ct.links.new(em.outputs[0], bl.inputs['Image'])
cur = cmix(ct, cur, bl.outputs[0], 0.12, 'MULTIPLY')
og = cnode(ct, 'NodeGroupOutput'); ct.links.new(cur, og.inputs[0])

# ---------------------------------------------------------------- 렌더
if '--save' in argv:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('blender/shinkai.blend'))
if '--no-audit' not in argv:   # 스킬 검사: 인스턴스 뿌리 튐, 화면에 크게 보이는 단색 재질
    f0 = FRAMES[0]
    drift = R.audit_instance_drift((f0, f0 + 1))
    print('[검사] 인스턴스 뿌리 이동(cm 평균/최대):', [(n, a, b) for n, a, b, bad in drift], '문제:', [n for n, a, b, bad in drift if bad], flush=True)
    print('[검사] 단색 재질(화면 비율):', R.audit_flat_materials(0.01, [f0]), flush=True)
    print('[검사] 먼 배경 시차(px, 6 넘으면 너무 가까움):', stats.get('backdrop_parallax_px'), '확대', stats.get('backdrop_scale'), flush=True)
if 'camfreeze' in OFF:   # 진단용: 카메라를 첫 프레임 위치에 고정(물체 자체의 움직임만 보기)
    sc.frame_set(FRAMES[0]); cam = sc.camera; mw = cam.matrix_world.copy(); lens = cam.data.lens
    cam.animation_data_clear(); cam.data.animation_data_clear(); cam.parent = None; cam.matrix_world = mw; cam.data.lens = lens
times = []
for f in FRAMES:
    sc.frame_set(f)
    sc.render.filepath = os.path.join(OUT, f'f{f:04d}.png')
    t0 = time.time(); bpy.ops.render.render(write_still=True); times.append(round(time.time() - t0, 2))
    print(f'[렌더] 프레임 {f} → {sc.render.filepath} ({times[-1]}s)', flush=True)
print('[통계]', stats, '시간', times, flush=True)
