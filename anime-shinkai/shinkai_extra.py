# shinkai_look.py 에 끼워 넣는 2차 보강(같은 전역 이름 사용): 식생 다양화·바람·입체 산
# ---------------------------------------------------------------- 식물 재질(풀과 같은 높이 그라데이션 셰이더, 색만 다름)
def plant_mat(name, root, mid, tip, transl=0.3, rough=0.6):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    at = N(nt, 'ShaderNodeAttribute'); at.attribute_name = 'gh'
    cr = N(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements
    e[0].color = lin(root); e[1].color = lin(tip); x = e.new(0.5); x.color = lin(mid)
    L(nt, at.outputs['Fac'], cr.inputs[0])
    oi = N(nt, 'ShaderNodeObjectInfo'); vr = N(nt, 'ShaderNodeValToRGB'); ev = vr.color_ramp.elements
    ev[0].color = (0.85, 0.93, 0.8, 1); ev[1].color = (1.15, 1.06, 0.8, 1)
    L(nt, oi.outputs['Random'], vr.inputs[0])
    mx = N(nt, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    L(nt, cr.outputs[0], mx.inputs[6]); L(nt, vr.outputs[0], mx.inputs[7])
    b = N(nt, 'ShaderNodeBsdfPrincipled', Roughness=rough); b.inputs['Specular IOR Level'].default_value = 0.3
    L(nt, mx.outputs[2], b.inputs['Base Color'])
    tr = N(nt, 'ShaderNodeBsdfTranslucent'); L(nt, mx.outputs[2], tr.inputs['Color'])
    ms = N(nt, 'ShaderNodeMixShader'); ms.inputs[0].default_value = transl
    L(nt, b.outputs[0], ms.inputs[1]); L(nt, tr.outputs[0], ms.inputs[2]); L(nt, ms.outputs[0], out.inputs['Surface'])
    return m

def strip_mesh(name, strips, mats=None):
    """strips: [(points[(x,y,z)...], widths[...], mat_index)] → 리본 메시(gh = 높이 비율)"""
    verts, faces, gh, mi = [], [], [], []
    for pts, ws, idx, side in strips:
        base = len(verts); n = len(pts)
        for i, (p, wv) in enumerate(zip(pts, ws)):
            verts += [(p[0] - side[0] * wv, p[1] - side[1] * wv, p[2]), (p[0] + side[0] * wv, p[1] + side[1] * wv, p[2])]
            gh += [i / max(1, n - 1)] * 2
        for i in range(n - 1):
            a = base + i * 2; faces.append((a, a + 1, a + 3, a + 2)); mi.append(idx)
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    at = me.attributes.new('gh', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.array(gh, dtype=np.float32))
    for p, k in zip(me.polygons, mi): p.use_smooth = True; p.material_index = k
    for m in (mats or []): me.materials.append(m)
    return me

def blade(rng, bx, by, h, wdt, lean, la, segs):
    px, py = -np.sin(la), np.cos(la); pts, ws = [], []
    for s in range(segs + 1):
        t = s / segs
        pts.append((bx + np.cos(la) * lean * t * t, by + np.sin(la) * lean * t * t, h * (t - 0.1 * t * t)))
        ws.append(wdt * (1 - t) ** 0.7 + 0.0008)
    return pts, ws, (px, py)

weed_m = plant_mat('weed_leaves', '#1b3a12', '#4f7d2a', '#93b04e', 0.25)
reed_m = plant_mat('reed_stalk', '#2a4a18', '#7f9a4a', '#c9c58a', 0.2)
plume_m = plant_mat('pampas_plume', '#d9cfae', '#efe6c8', '#fffaf0', 0.55, 0.8)
flower_w = plant_mat('flower_white', '#f2f2ea', '#ffffff', '#ffffff', 0.4)
flower_y = plant_mat('flower_yellow', '#e8c23a', '#f6d64c', '#fff0a0', 0.4)

def weed_clump(name, seed):          # 키 큰 잡초: 넓은 잎이 휘어진 덤불(0.7~1.3m)
    rng = np.random.default_rng(seed); strips = []
    for _ in range(22):
        a = rng.uniform(0, 2 * np.pi); r = 0.18 * np.sqrt(rng.uniform())
        h = rng.uniform(0.6, 1.3); la = a + rng.uniform(-0.5, 0.5)
        p, w, sd = blade(rng, r * np.cos(a), r * np.sin(a), h, rng.uniform(0.012, 0.028), rng.uniform(0.25, 0.7) * h, la, 4)
        strips.append((p, w, 0, sd))
    return strip_mesh(name, strips, [weed_m])

def pampas_clump(name, seed):        # 억새·갈대: 가는 줄기 + 끝의 깃털 이삭(1.4~2.1m)
    rng = np.random.default_rng(seed); strips = []
    for _ in range(14):
        a = rng.uniform(0, 2 * np.pi); r = 0.15 * np.sqrt(rng.uniform())
        h = rng.uniform(1.3, 2.1); la = a + rng.uniform(-0.3, 0.3); lean = rng.uniform(0.1, 0.35) * h
        p, w, sd = blade(rng, r * np.cos(a), r * np.sin(a), h, 0.006, lean, la, 5); strips.append((p, w, 0, sd))
        tip = p[-1]
        for k in range(9):              # 이삭: 끝에서 아래로 늘어진 가는 깃털
            fa = la + rng.uniform(-0.9, 0.9); fl = rng.uniform(0.18, 0.35)
            pts = [(tip[0] + np.cos(fa) * fl * u * 0.6, tip[1] + np.sin(fa) * fl * u * 0.6, tip[2] - 0.05 * k * 0.25 - fl * u * u * 0.6) for u in np.linspace(0, 1, 4)]
            strips.append((pts, [0.012 * (1 - u * 0.6) for u in np.linspace(0, 1, 4)], 1, (-np.sin(fa), np.cos(fa))))
        for _ in range(4):              # 아래쪽 잎
            p2, w2, sd2 = blade(rng, r * np.cos(a), r * np.sin(a), h * 0.55, 0.01, 0.5 * h * 0.55, la + rng.uniform(-1, 1), 3); strips.append((p2, w2, 0, sd2))
    return strip_mesh(name, strips, [reed_m, plume_m])

def flower_clump(name, seed, mat):   # 들꽃: 가는 줄기 + 꽃잎 5장(작은 별 모양, 지름 3~4cm)
    rng = np.random.default_rng(seed); strips = []
    for _ in range(7):
        a = rng.uniform(0, 2 * np.pi); r = 0.12 * np.sqrt(rng.uniform()); h = rng.uniform(0.25, 0.5)
        p, w, sd = blade(rng, r * np.cos(a), r * np.sin(a), h, 0.0025, 0.06, a, 3); strips.append((p, w, 0, sd))
        tip = p[-1]; ofs = rng.uniform(0, 1.2)
        for k in range(5):
            ang = ofs + k * 2 * np.pi / 5; ca, sa = np.cos(ang), np.sin(ang)
            pts = [(tip[0], tip[1], tip[2]), (tip[0] + ca * 0.011, tip[1] + sa * 0.011, tip[2] + 0.002), (tip[0] + ca * 0.018, tip[1] + sa * 0.018, tip[2] + 0.001)]
            strips.append((pts, [0.002, 0.0065, 0.003], 1, (-sa, ca)))
    return strip_mesh(name, strips, [reed_m, mat])

def instancer(obj_name, coll, X, Yb, Z, variant, rot, scl, wide=1.0):
    n = len(X); pm = bpy.data.meshes.new(obj_name)
    pm.vertices.add(n); pm.vertices.foreach_set('co', np.stack([X, Yb, Z], 1).astype(np.float32).ravel())
    for nm, vals, typ in (('variant', variant.astype(np.int32), 'INT'), ('rot', rot.astype(np.float32), 'FLOAT'), ('scl', scl.astype(np.float32), 'FLOAT')):
        a = pm.attributes.new(nm, typ, 'POINT'); a.data.foreach_set('value', vals)
    po = bpy.data.objects.new(obj_name, pm); sc.collection.objects.link(po)
    ng = bpy.data.node_groups.new(obj_name + '_gn', 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    g = ng.nodes; Lk = ng.links.new
    gi = g.new('NodeGroupInput'); go = g.new('NodeGroupOutput')
    ci = g.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll
    ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    iop = g.new('GeometryNodeInstanceOnPoints'); iop.inputs['Pick Instance'].default_value = True
    def named(nm, dt):
        a = g.new('GeometryNodeInputNamedAttribute'); a.data_type = dt; a.inputs['Name'].default_value = nm; return a
    va, ra, sa = named('variant', 'INT'), named('rot', 'FLOAT'), named('scl', 'FLOAT')
    cz = g.new('ShaderNodeCombineXYZ'); Lk(ra.outputs['Attribute'], cz.inputs['Z'])
    Lk(gi.outputs['Geometry'], iop.inputs['Points']); Lk(ci.outputs['Instances'], iop.inputs['Instance'])
    Lk(va.outputs['Attribute'], iop.inputs['Instance Index']); Lk(cz.outputs[0], iop.inputs['Rotation']); sv = g.new('ShaderNodeCombineXYZ')
    for ax, f in (('X', wide), ('Y', wide), ('Z', 1.0)):
        mm = g.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = f; Lk(sa.outputs['Attribute'], mm.inputs[0]); Lk(mm.outputs[0], sv.inputs[ax])
    Lk(sv.outputs[0], iop.inputs['Scale'])
    Lk(iop.outputs['Instances'], go.inputs['Geometry'])   # 바람은 스킬 공용 R.add_root_wind 로(뿌리 기준) — 나무 줄에는 걸지 않는다
    po.modifiers.new('inst', 'NODES').node_group = ng
    return po


if 'grass' not in OFF:
    tall = bpy.data.collections.new('tall_src'); sc.collection.children.link(tall)
    k = 0
    for maker in (lambda n, s: weed_clump(n, s), lambda n, s: weed_clump(n, s), lambda n, s: pampas_clump(n, s), lambda n, s: pampas_clump(n, s),
                  lambda n, s: flower_clump(n, s, flower_w), lambda n, s: flower_clump(n, s, flower_y)):
        me = maker(f'tc_{k}', 300 + k); ob = bpy.data.objects.new(f'tc_{k}', me); tall.objects.link(ob); k += 1
    tall.hide_render = True; tall.hide_viewport = True
    rng2 = np.random.default_rng(21)
    cand = 260000
    X = rng2.uniform(-75, 165, cand); Zt = rng2.uniform(-108, 40, cand); Yb = -Zt
    dcam = np.full(cand, 1e9)
    for cx, cy in cams: dcam = np.minimum(dcam, np.hypot(X - cx, Yb - cy))
    dr = np.abs(X - riverX(Zt)); dpath = np.abs(Zt + 30)
    # 덤불 띠: 농로 가장자리·강둑, 들판 곳곳의 큰 얼룩(붓 자국처럼 모인 무리)
    patch = 0.5 + 0.5 * np.sin(X * 0.09 + np.sin(Zt * 0.07) * 2.0) * np.cos(Zt * 0.11 - X * 0.03)
    # 띠 경계를 잡음으로 흔들고 띠 안에서도 끊기게(곧은 줄 금지 — 실제 둑의 억새는 무리지어 끊긴다)
    wob = np.sin(X * 0.21 + np.sin(Zt * 0.13) * 3) * 1.6 + np.sin(Zt * 0.37 + X * 0.05) * 1.0
    gap = np.clip((0.5 + 0.5 * np.sin(X * 0.11 + Zt * 0.07 + np.sin(X * 0.031) * 4)) * 1.6 - 0.25, 0, 1)
    p_edge = (np.where((dpath > 2.0) & (dpath < 4.0 + wob * 0.8), 0.5, 0) + np.where((dr > 26.5) & (dr < 30.5 + wob), 0.6, 0)) * gap
    p_patch = np.clip((patch - 0.72) * 2.4, 0, 1) * 0.35
    prob = np.clip(p_edge + p_patch, 0, 0.9) * np.clip((dcam - 5.5) / 3, 0, 1)   # 카메라 경로 5.5m 안에는 키 큰 풀 없음(가리지 않게)
    keep = (rng2.uniform(0, 1, cand) < prob) & (dr > 26.5) & (dpath > 2.0)
    X, Zt, Yb, dr = X[keep], Zt[keep], Yb[keep], dr[keep]
    H = groundY(X, Zt)
    kind = rng2.uniform(0, 1, len(X))
    variant = np.where(dr < 32, np.where(kind < 0.55, 2 + (kind * 100 % 2).astype(int), (kind * 100 % 2).astype(int)),   # 강둑: 억새·갈대 많이
                       np.where(kind < 0.62, (kind * 100 % 2).astype(int), np.where(kind < 0.8, 2 + (kind * 100 % 2).astype(int), 4 + (kind * 100 % 2).astype(int))))
    instancer('tall_plants', tall, X, Yb, H - 0.03, variant, rng2.uniform(0, 2 * np.pi, len(X)), rng2.uniform(0.8, 1.25, len(X)))
    # 들꽃: 카메라 가까운 풀 사이에 드문드문
    rng3 = np.random.default_rng(33); cand = 120000
    X = rng3.uniform(-75, 165, cand); Zt = rng3.uniform(-108, 40, cand); Yb = -Zt
    dcam = np.full(cand, 1e9)
    for cx, cy in cams: dcam = np.minimum(dcam, np.hypot(X - cx, Yb - cy))
    keep = (rng3.uniform(0, 1, cand) < 0.45 * np.exp(-dcam / 18) * np.clip((dcam - 2.5) / 2, 0, 1)) & (np.abs(X - riverX(Zt)) > 27) & (np.abs(Zt + 30) > 2.0)
    X, Zt, Yb = X[keep], Zt[keep], Yb[keep]
    instancer('wild_flowers', tall, X, Yb, groundY(X, Zt) - 0.02, 4 + rng3.integers(0, 2, len(X)), rng3.uniform(0, 6.28, len(X)), rng3.uniform(0.8, 1.2, len(X)))
    # 철도 둑 비탈의 풀(먼 거리용 단순 다발)
    rng4 = np.random.default_rng(44); cand = 90000
    X = rng4.uniform(-160, 300, cand); dz = rng4.uniform(4.0, 11.5, cand) * np.where(rng4.uniform(0, 1, cand) < 0.5, -1, 1)
    keep = (X < 16) | (X > 106)
    X, dz = X[keep], dz[keep]
    Zt = -120 + dz; Hh = (11.5 - np.abs(dz)) / 7.5 * 6.2 - 1.3
    instancer('embank_grass', bpy.data.collections['grass_src'], X, -Zt, Hh - 0.03, 6 + rng4.integers(0, 3, len(X)), rng4.uniform(0, 6.28, len(X)), rng4.uniform(1.4, 2.0, len(X)))
    stats['tall'] = int(len(bpy.data.objects['tall_plants'].data.vertices)); stats['flowers'] = int(len(bpy.data.objects['wild_flowers'].data.vertices))

sun.data.energy = 4.2
sun.data.color = lin('#ffecd2')[:3]

# ---------------------------------------------------------------- 먼 숲: 덩어리(forest_) 대신 보관함 나무를 줄지어 인스턴스로
from mathutils import Matrix
tl_src = bpy.data.collections.new('treeline_src'); sc.collection.children.link(tl_src)
for root_name, h in (('tree_field', 13), ('tree_1', 10), ('tree_2', 12)):
    root = bpy.data.objects.get(root_name)
    if not root: continue
    base = root.matrix_world.translation.copy(); copies = []
    for o in [c for c in root.children_recursive if c.type == 'MESH']:
        c = o.copy(); c.data = o.data.copy(); c.parent = None; c.animation_data_clear()
        mw = o.matrix_world.copy(); mw.translation -= base
        c.data.transform(Matrix.Scale(1 / h, 4) @ mw); c.matrix_world = Matrix.Identity(4)
        tl_src.objects.link(c); copies.append(c)
    with bpy.context.temp_override(active_object=copies[0], object=copies[0], selected_objects=copies, selected_editable_objects=copies):
        bpy.ops.object.join()
    copies[0].name = 'tl_' + root_name
tl_src.hide_render = True; tl_src.hide_viewport = True
rng6 = np.random.default_rng(66); TX, TZ, TH = [], [], []
for (fx, fz, fw, fh) in ((-420, -260, 520, 19), (330, -280, 460, 18), (-40, -420, 900, 22), (500, -520, 700, 21)):
    n = int(fw / 1.6)
    TX.append(fx + rng6.uniform(-fw / 2, fw / 2, n)); TZ.append(fz + rng6.uniform(-34, 34, n)); TH.append(fh * rng6.uniform(0.5, 1.0, n))
TX, TZ, TH = np.concatenate(TX), np.concatenate(TZ), np.concatenate(TH)
sink = np.where(rng6.uniform(0, 1, len(TX)) < 0.4, TH * rng6.uniform(0.2, 0.4, len(TX)), 0)   # 절반은 땅에 묻어 수관만 — 줄기 사이 빈틈을 덤불처럼 메운다
instancer('treeline', tl_src, TX, -TZ, groundY(TX, TZ) - 0.5 - sink, rng6.integers(0, 3, len(TX)), rng6.uniform(0, 6.28, len(TX)), TH, wide=1.45)
for o in bpy.data.objects:
    if o.name.startswith('forest_'): o.hide_render = True
stats['treeline'] = int(len(TX))

# 나무 잎: 빛이 비쳐 보이게(뒤에서 오는 햇빛) — 잎 카드의 알파는 그대로 둔다
done = set()
for o in bpy.data.objects:
    if o.type != 'MESH' or not (o.name.startswith('tree_') or o.name.startswith('tl_')): continue
    for slot in o.material_slots:
        m = slot.material
        if not m or m.name in done or not m.use_nodes: continue
        done.add(m.name); nt = m.node_tree
        pb = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None); out = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'), None)
        if not pb or not out or not pb.inputs['Alpha'].is_linked: continue
        alpha_src = pb.inputs['Alpha'].links[0].from_socket
        col_src = pb.inputs['Base Color'].links[0].from_socket if pb.inputs['Base Color'].is_linked else None
        tr = nt.nodes.new('ShaderNodeBsdfTranslucent')
        if col_src:
            hb = nt.nodes.new('ShaderNodeHueSaturation'); hb.inputs['Value'].default_value = 1.6; hb.inputs['Saturation'].default_value = 1.1
            nt.links.new(col_src, hb.inputs['Color']); nt.links.new(hb.outputs[0], tr.inputs['Color'])
        ms = nt.nodes.new('ShaderNodeMixShader'); ms.inputs[0].default_value = 0.35
        nt.links.new(pb.outputs[0], ms.inputs[1]); nt.links.new(tr.outputs[0], ms.inputs[2])
        tp = nt.nodes.new('ShaderNodeBsdfTransparent'); ma = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(alpha_src, ma.inputs[0]); nt.links.new(tp.outputs[0], ma.inputs[1]); nt.links.new(ms.outputs[0], ma.inputs[2])
        nt.links.new(ma.outputs[0], out.inputs['Surface'])
stats['leaf_mats'] = len(done)

# 강: 평면 반사 프로브(화면 밖 물체도 정확히 비친다)
rv = bpy.data.objects.get('river')
if rv:
    zs = [ (ch.matrix_world @ v.co).z for ch in rv.children_recursive if ch.type == 'MESH' for v in ch.data.vertices[:4] ]
    if zs:
        pr = bpy.data.lightprobes.new('river_plane', 'PLANE'); po = bpy.data.objects.new('river_plane', pr)
        po.location = (70 - 0, 450, sum(zs) / len(zs) + 0.01); po.scale = (60, 720, 1); sc.collection.objects.link(po)
        stats['river_z'] = round(sum(zs) / len(zs), 2)

# ---------------------------------------------------------------- 스킬 공용 사실감 보강(ai3d_realism) — 바람·인공물 마감·부피 구름·산·검사
import importlib, sys as _sys
_sk = os.path.expanduser(r'~\.claude\skillsi-3d-motion-directorlender')
_dev = os.path.join(os.path.dirname(os.getcwd()), 'ai-3d-motion-director', 'blender')
for _p in (_dev, _sk):
    if os.path.isdir(_p) and _p not in _sys.path: _sys.path.insert(0, _p)
import ai3d_realism as R
importlib.reload(R)
if 'wind' not in OFF:
    for nm, amp in (('grass_field_dense', 0.07), ('tall_plants', 0.09), ('wild_flowers', 0.08), ('embank_grass', 0.06)):
        o = bpy.data.objects.get(nm)
        if o: R.add_root_wind(o, amp=amp, direction=(1.0, 0.3))
stats['realism'] = R.finish_hard_surfaces()
# 구름: --cloud surface(기본, 빠름) | volume(느림, 프레임당 약 60초)
CLOUD = arg('--cloud', 'volume')
for o in [o for o in bpy.data.objects if o.type == 'MESH' and any(s.material and s.material.name.endswith('_cloud') for s in o.material_slots)]:
    if CLOUD == 'volume': R.volume_cloud(o, density=1.8, voxels=96, erosion=0.5, seed=len(o.name))
    else: R.surface_cloud(o, seed=len(o.name))
if CLOUD == 'volume': R.setup_volumes(far=4000.0)
# 먼 산 → 능선·골짜기 지형(앞: 숲, 뒤: 더 높고 대기에 묻힘)
for o in [o for o in bpy.data.objects if o.name.startswith('mountain_')]:
    o.hide_render = True
R.mountain_range('range_near', -2400, 2600, 900, 520, 190, seed=3, res=8.0, forest='#3d6a45')
R.mountain_range('range_far', -2800, 3000, 1350, 700, 330, seed=7, res=12.0, forest='#4a6f62')
_rng = [bpy.data.objects['range_near'], bpy.data.objects['range_far']]
stats['backdrop_scale'] = [round(R.push_far([_rng[0]], target=15000.0), 2), round(R.push_far([_rng[1]], target=22000.0), 2)]   # 실제 먼 산 거리로(화면 크기 유지, 시차만 제거). 두 겹 거리 비율은 유지
stats['backdrop_parallax_px'] = R.audit_backdrop_parallax(_rng)
