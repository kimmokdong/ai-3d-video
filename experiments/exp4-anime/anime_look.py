"""실험 4. 복원된 .blend 위에 EEVEE 애니메이션 룩만 적용한다.

blender -b project/blender/scene_upgrade_draft.blend -P anime_look.py -- --frames 15,60,90,135
--stage cell|lines|background|full, --disable kuwahara,grain, --sequence
스위치: 아래 OPTIONS 또는 --disable. 설치본과 카메라/물체 채널은 수정하지 않는다.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
OPTIONS = dict(cell=True, lines=True, background=True, kuwahara=True,
               glow=True, diffusion=True, flare=True, grade=True, vignette=True, grain=True)


def rgba(h):
    rgb = [int(h.lstrip('#')[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb) + (1,)


def node(nt, kind, label):
    n = nt.nodes.new(kind)
    n.name = n.label = 'anime_' + label
    n.location = (len(nt.nodes)*130, 0)
    return n


def mix(nt, a, b, factor, mode='MIX', label='mix'):
    n = node(nt, 'ShaderNodeMix', label)
    n.data_type = 'RGBA'
    n.blend_type = mode
    n.clamp_result = False
    for sock, val in ((n.inputs[0], factor), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(val, (int, float, tuple, list)):
            sock.default_value = val
        else:
            nt.links.new(val, sock)
    return n.outputs[2]


def ramp(nt, source, stops, label, interpolation='CONSTANT'):
    n = node(nt, 'ShaderNodeValToRGB', label)
    n.color_ramp.interpolation = interpolation
    for idx, (pos, col) in enumerate(stops):
        e = n.color_ramp.elements[idx] if idx < 2 else n.color_ramp.elements.new(pos)
        e.position = pos
        e.color = rgba(col) if isinstance(col, str) else col
    nt.links.new(source, n.inputs[0])
    return n.outputs['Color']


def emit(nt, color, strength=1, label='paint'):
    n = node(nt, 'ShaderNodeEmission', label)
    if isinstance(color, tuple):
        n.inputs['Color'].default_value = color
    else:
        nt.links.new(color, n.inputs['Color'])
    if isinstance(strength, (int, float)):
        n.inputs['Strength'].default_value = strength
    else:
        nt.links.new(strength, n.inputs['Strength'])
    return n.outputs[0]


def palette(name, base):
    chosen = {
        'train_ivory': ('#86829e', '#f5d8ae'), 'train_stripe': ('#4e607d', '#94b1ab'),
        'pole': ('#41475f', '#a89a9e'), 'rail_ink': ('#292e48', '#4c526b'),
        'grass': ('#364b57', '#788477'), 'bank': ('#454c64', '#99927a'),
        'ballast': ('#48465e', '#9a8a9b'), 'village': ('#646882', '#a58d9e'),
        'village_roof': ('#5a607c', '#867c96'), 'warning_yellow': ('#87758b', '#ffd08a'),
    }
    if name in chosen:
        return tuple(rgba(c) for c in chosen[name])
    if name.startswith('cloud_'):
        return rgba('#b08aa8'), rgba('#ffdcbb')
    # 요청 없는 재질별 설정을 늘리지 않고 기본색에 보라/노을색을 섞는다.
    shadow = tuple(base[i]*.48 + (.065, .055, .13)[i] for i in range(3)) + (1,)
    light = tuple(min(1, base[i]*(1.1, .99, .91)[i]+.025) for i in range(3)) + (1,)
    return shadow, light


def paint_material(m, info, opt):
    if m.name == 'sky_gradient' or m.name == 'ai3d_toon_ink' or not m.use_nodes:
        return
    if not opt['cell']:
        return
    nt = m.node_tree
    base = info.get('color', [.3, .3, .3])
    shadow, light = palette(m.name, base)
    geom = node(nt, 'ShaderNodeNewGeometry', 'normal')
    if m.name.startswith('cloud_'):
        sep = node(nt, 'ShaderNodeSeparateXYZ', 'cloud_top')
        nt.links.new(geom.outputs['Position'], sep.inputs[0])
        height = node(nt, 'ShaderNodeMapRange', 'cloud_shared_shadow_height')
        center = [24, 29, 22][int(m.name.split('_')[1])]
        height.inputs['From Min'].default_value = center-6
        height.inputs['From Max'].default_value = center+6
        nt.links.new(sep.outputs['Z'], height.inputs[0])
        value = height.outputs[0]
        threshold = .62
    else:
        diffuse = node(nt, 'ShaderNodeBsdfDiffuse', 'lighting')
        diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
        s2r = node(nt, 'ShaderNodeShaderToRGB', 'eevee_light')
        nt.links.new(diffuse.outputs[0], s2r.inputs[0])
        bw = node(nt, 'ShaderNodeRGBToBW', 'light_value')
        nt.links.new(s2r.outputs[0], bw.inputs[0])
        value = bw.outputs[0]
        threshold = .21
    color = ramp(nt, value, [(0, shadow), (threshold, light)], 'two_colors')
    if m.name.startswith('signal_red_'):
        color = nt.nodes['ai3d_color'].outputs[0]
    far = m.name.startswith(('mountain_', 'cloud_')) or m.name in ('village', 'village_roof')
    if opt['background'] and far:
        if m.name.startswith('mountain_'):
            layer = int(m.name[-1])
            color = mix(nt, rgba(['#9988a5', '#837c9b', '#72758f'][layer]), rgba('#edafac'), .12, label='aerial_perspective')
        elif m.name in ('village', 'village_roof'):
            color = mix(nt, color, rgba('#b6a0b4'), .10, label='aerial_perspective')
        if m.name.startswith('cloud_'):
            # 형태는 그대로 두고 태양 쪽 가장자리에만 밝은 띠를 그린다.
            lw = node(nt, 'ShaderNodeLayerWeight', 'cloud_edge')
            rim = ramp(nt, lw.outputs['Facing'], [(0, (0, 0, 0, 1)), (.80, (1, 1, 1, 1))], 'thin_rim')
            dot = node(nt, 'ShaderNodeVectorMath', 'sunward')
            dot.operation = 'DOT_PRODUCT'
            dot.inputs[1].default_value = (.6, .3, .74)
            nt.links.new(geom.outputs['Normal'], dot.inputs[0])
            mul = node(nt, 'ShaderNodeMath', 'rim_sun_mask')
            mul.operation = 'MULTIPLY'
            nt.links.new(rim, mul.inputs[0])
            nt.links.new(dot.outputs['Value'], mul.inputs[1])
            mul.use_clamp = True
            color = mix(nt, color, rgba('#ffe9bf'), mul.outputs[0], label='sunlit_rim')
        noise = node(nt, 'ShaderNodeTexNoise', 'paint_variation')
        noise.inputs['Scale'].default_value = 1.8
        noise.inputs['Detail'].default_value = 2
        nt.links.new(geom.outputs['Position'], noise.inputs['Vector'])
        color = mix(nt, color, noise.outputs['Fac'], .025, 'SOFT_LIGHT', 'paint_wash')
    shader = emit(nt, color)
    if any(v > 0 for v in info.get('emissive', [])):
        # 경보등의 원래 발광 애니메이션 값 노드를 다시 연결한다.
        ecolor = nt.nodes.get('ai3d_emissive')
        estrength = nt.nodes.get('ai3d_emissiveIntensity')
        ec = ecolor.outputs[0] if ecolor else tuple(info['emissive'])+(1,)
        es = estrength.outputs[0] if estrength else info.get('emissiveIntensity', 1)
        emission = emit(nt, ec, es, 'original_emission')
        add = node(nt, 'ShaderNodeAddShader', 'emission_plus_paint')
        nt.links.new(shader, add.inputs[0]); nt.links.new(emission, add.inputs[1])
        shader = add.outputs[0]
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    nt.links.new(shader, out.inputs['Surface'])


def background_materials(opt):
    if not opt['background']:
        return
    sky = bpy.data.materials['sky_gradient']
    nt = sky.node_tree
    geom = node(nt, 'ShaderNodeNewGeometry', 'world_height')
    sep = node(nt, 'ShaderNodeSeparateXYZ', 'height')
    nt.links.new(geom.outputs['Position'], sep.inputs[0])
    remap = node(nt, 'ShaderNodeMapRange', 'sky_height')
    remap.inputs['From Min'].default_value = -3
    remap.inputs['From Max'].default_value = 60
    nt.links.new(sep.outputs['Z'], remap.inputs[0])
    color = ramp(nt, remap.outputs[0], [(0, '#ffbc87'), (.22, '#d293af'), (.55, '#776995'), (1, '#343e68')], 'sunset_gradient', 'LINEAR')
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    nt.links.new(emit(nt, color), out.inputs['Surface'])
    # 물의 반사는 코드로 만든 수평 노을색 띠로 근사한다.
    water = bpy.data.materials['paddy_water']; nt = water.node_tree
    tc = node(nt, 'ShaderNodeNewGeometry', 'water_coords')
    sep = node(nt, 'ShaderNodeSeparateXYZ', 'water_depth')
    nt.links.new(tc.outputs['Position'], sep.inputs[0])
    depth = node(nt, 'ShaderNodeMapRange', 'reflection_depth')
    depth.inputs['From Min'].default_value = -22
    depth.inputs['From Max'].default_value = -4
    nt.links.new(sep.outputs['Y'], depth.inputs[0])
    color = ramp(nt, depth.outputs[0], [(0, '#7f839f'), (.5, '#b6a0ba'), (1, '#edb2a1')], 'sky_reflection', 'LINEAR')
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    nt.links.new(emit(nt, color), out.inputs['Surface'])


def compositor(sc, opt, width, height):
    nt = bpy.data.node_groups.new('anime_compositor', 'CompositorNodeTree')
    nt.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    sc.compositing_node_group = nt
    rl = node(nt, 'CompositorNodeRLayers', 'beauty')
    rl.scene = sc
    cur = rl.outputs['Image']
    if opt['background'] and opt['kuwahara']:
        assert 'FarMask' in rl.outputs, 'EEVEE 사용자 AOV 패스 없음'
        kw = node(nt, 'CompositorNodeKuwahara', 'background_brush')
        kw.inputs['Type'].default_value = 'Anisotropic'
        kw.inputs['Size'].default_value = 3
        nt.links.new(cur, kw.inputs['Image'])
        cur = mix(nt, cur, kw.outputs['Image'], rl.outputs['FarMask'], label='background_only')
    if opt['glow']:
        gl = node(nt, 'CompositorNodeGlare', 'glow')
        gl.inputs['Type'].default_value = 'Fog Glow'
        gl.inputs['Quality'].default_value = 'High'
        gl.inputs['Threshold'].default_value = 1.15
        gl.inputs['Strength'].default_value = .32
        gl.inputs['Size'].default_value = .60
        nt.links.new(cur, gl.inputs['Image']); cur = gl.outputs['Image']
    if opt['diffusion']:
        blur = node(nt, 'CompositorNodeBlur', 'diffusion')
        blur.inputs['Size'].default_value = (7, 7)
        nt.links.new(cur, blur.inputs['Image'])
        cur = mix(nt, cur, blur.outputs[0], .075, label='soft_diffusion')
    if opt['flare']:
        # 5.2에서는 SunBeams 노드 대신 Glare의 Sun Beams 모드를 사용한다.
        pos = world_to_camera_view(sc, sc.camera, bpy.data.objects['sun_disc'].matrix_world.translation)
        mask = node(nt, 'CompositorNodeEllipseMask', 'sun_only')
        mask.inputs['Position'].default_value = (pos.x, pos.y)
        mask.inputs['Size'].default_value = (.056, .10)
        sun = mix(nt, (0, 0, 0, 1), cur, mask.outputs[0], label='isolate_sun')
        gl = node(nt, 'CompositorNodeGlare', 'sun_rays')
        gl.inputs['Type'].default_value = 'Sun Beams'
        gl.inputs['Sun Position'].default_value = (pos.x, pos.y)
        gl.inputs['Size'].default_value = .13
        gl.inputs['Threshold'].default_value = 1.1
        gl.inputs['Strength'].default_value = .2
        nt.links.new(sun, gl.inputs['Image'])
        cur = mix(nt, cur, gl.outputs['Glare'], .12, 'ADD', 'subtle_sun_rays')
    if opt['grade']:
        cb = node(nt, 'CompositorNodeColorBalance', 'warm_lights_cool_shadows')
        # 이름이 중복되는 소켓은 identifier로 지정한다.
        sockets = {s.identifier: s for s in cb.inputs}
        sockets['Color Lift'].default_value = (.995, .997, 1.008, 1)
        sockets['Color Gamma'].default_value = (1.004, 1, 1.004, 1)
        sockets['Color Gain'].default_value = (1.025, 1.008, .99, 1)
        nt.links.new(cur, cb.inputs['Image']); cur = cb.outputs[0]
    if opt['vignette']:
        mask = node(nt, 'CompositorNodeEllipseMask', 'vignette_ellipse')
        mask.inputs['Size'].default_value = (1.14, 1.25)
        blur = node(nt, 'CompositorNodeBlur', 'soft_vignette')
        blur.inputs['Size'].default_value = (250, 250)
        nt.links.new(mask.outputs[0], blur.inputs['Image'])
        cur = mix(nt, cur, blur.outputs[0], .085, 'MULTIPLY', 'vignette')
    grain_image = None
    if opt['grain']:
        grain_image = bpy.data.images.new('anime_frame_seeded_grain', width=width, height=height, float_buffer=True)
        grain_image.colorspace_settings.name = 'Non-Color'
        img = node(nt, 'CompositorNodeImage', 'grain')
        img.image = grain_image
        cur = mix(nt, cur, img.outputs[0], .014, 'OVERLAY', 'fine_grain')
    out = node(nt, 'NodeGroupOutput', 'output')
    nt.links.new(cur, out.inputs[0])
    return grain_image


def snapshot(sc, objects):
    values = []
    for f in [0, 15, 60, 90, 135, 149]:
        sc.frame_set(f)
        values.append([list(v for row in o.matrix_world for v in row) for o in objects])
    return np.asarray(values)


def configure(sc, opt, width, height, samples):
    with open(os.path.join(ROOT, 'project/export/manifest.json'), encoding='utf-8') as f:
        manifest = json.load(f)
    tracked = [o for o in sc.objects if o.type in ('MESH', 'EMPTY', 'CAMERA', 'LIGHT')]
    before = snapshot(sc, tracked)
    for obj in sc.objects:
        obj.pass_index = 1 if obj.name.startswith(('sky_', 'mountain_', 'cloud_', 'house_', 'roof_')) else 0
        for mod in obj.modifiers:
            if mod.name == 'ai3d_outline':
                mod.show_render = opt['lines']
                mod.thickness = .014 if obj.parent and obj.parent.name == 'train' else .023 if obj.name.startswith(('signal_', 'crossing_', 'post_', 'crossbuck_')) else .011
    for m in list(bpy.data.materials):
        if m.name in manifest['materials']:
            paint_material(m, manifest['materials'][m.name], opt)
    background_materials(opt)
    ink = bpy.data.materials.get('ai3d_toon_ink')
    if ink:
        for n in ink.node_tree.nodes:
            if n.type == 'EMISSION':
                n.inputs['Color'].default_value = rgba('#30334c')
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.use_motion_blur = False
    sc.eevee.taa_render_samples = samples
    sc.eevee.use_raytracing = False
    sc.eevee.use_fast_gi = False
    sc.render.resolution_x = width; sc.render.resolution_y = height; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
    aov = sc.view_layers[0].aovs.add()
    aov.name = 'FarMask'; aov.type = 'VALUE'
    for m in bpy.data.materials:
        if m.name == 'sky_gradient' or m.name.startswith(('mountain_', 'cloud_')) or m.name in ('village', 'village_roof'):
            a = node(m.node_tree, 'ShaderNodeOutputAOV', 'background_mask')
            a.aov_name = 'FarMask'; a.inputs['Value'].default_value = 1
    sc.view_layers[0].update_render_passes()
    sc.frame_set(60)
    grain = compositor(sc, opt, width, height)
    after = snapshot(sc, tracked)
    err = float(np.max(np.abs(before-after)))
    assert err < 1e-7, f'룩 적용 중 변환이 바뀜: {err}'
    return grain, {'transform_max_error': err, 'tracked_objects': len(tracked), 'samples': samples,
                   'engine': sc.render.engine, 'motion_blur': sc.render.use_motion_blur, 'options': opt}


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--frames', default='15,60,90,135')
    p.add_argument('--sequence', action='store_true')
    p.add_argument('--stage', choices=['cell', 'lines', 'background', 'full'], default='full')
    p.add_argument('--disable', default='')
    p.add_argument('--width', type=int, default=1920)
    p.add_argument('--samples', type=int, default=48)
    p.add_argument('--out', default=ROOT)
    p.add_argument('--save', action='store_true')
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    opt = OPTIONS.copy()
    if args.stage == 'cell': opt['lines'] = False
    if args.stage in ('cell', 'lines'): opt['background'] = opt['kuwahara'] = False
    if args.stage != 'full':
        for key in ['glow', 'diffusion', 'flare', 'grade', 'vignette', 'grain']: opt[key] = False
    for key in filter(None, args.disable.split(',')):
        assert key in opt, f'알 수 없는 효과: {key}'
        opt[key] = False
    frames = list(range(150)) if args.sequence else [int(v) for v in args.frames.split(',')]
    assert all(0 <= f < 150 for f in frames)
    width, height = args.width, round(args.width*9/16)
    sc = bpy.context.scene
    grain, report = configure(sc, opt, width, height, args.samples)
    out = os.path.abspath(args.out); os.makedirs(out, exist_ok=True)
    elapsed = []
    for f in frames:
        sc.frame_set(f)
        # 카메라의 아주 느린 이동에도 해 광선 중심을 정확히 맞춘다.
        pos = world_to_camera_view(sc, sc.camera, bpy.data.objects['sun_disc'].matrix_world.translation)
        for key, inp in [('sun_only', 'Position'), ('sun_rays', 'Sun Position')]:
            n = sc.compositing_node_group.nodes.get('anime_'+key)
            if n: n.inputs[inp].default_value = (pos.x, pos.y)
        if grain:
            rng = np.random.default_rng(f)
            arr = np.empty((height, width, 4), dtype=np.float32)
            arr[:, :, :3] = rng.uniform(.15, .85, (height, width, 1)); arr[:, :, 3] = 1
            grain.pixels.foreach_set(arr.ravel()); grain.update()
        name = f'{f:05d}.png' if args.sequence else (f'B2_anime_t{f/30:.1f}'.replace('.', '_')+'.png' if args.stage == 'full' and not args.disable else f'B2_{args.stage}_{args.disable or "on"}_{f:05d}.png')
        sc.render.filepath = os.path.join(out, name)
        t0 = time.perf_counter(); bpy.ops.render.render(write_still=True); dt = time.perf_counter()-t0
        elapsed.append(dt)
        print(f'[측정] frame={f} seconds={dt:.3f} file={name}', flush=True)
    report.update(frames=frames, width=width, height=height, render_seconds=sum(elapsed),
                  seconds_per_frame=sum(elapsed)/len(elapsed), per_frame_seconds=elapsed,
                  warm_seconds_per_frame=sum(elapsed[1:])/max(1, len(elapsed)-1))
    report_path = os.path.join(out, f'measure_{args.stage}_{args.disable or "on"}.json')
    with open(report_path, 'w', encoding='utf-8') as f: json.dump(report, f, indent=2, ensure_ascii=False)
    if args.save:
        sc.render.use_file_extension = True
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'B2_anime.blend'), compress=True)
    print('[완료] '+report_path, flush=True)


if __name__ == '__main__':
    main()
