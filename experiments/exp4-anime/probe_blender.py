import bpy, json, os

결과 = {'version': bpy.app.version_string, '노드': {}}
트리 = bpy.data.node_groups.new('API확인', 'CompositorNodeTree')
for 이름 in ['CompositorNodeRLayers', 'CompositorNodeComposite', 'NodeGroupOutput',
             'CompositorNodeKuwahara', 'CompositorNodeGlare', 'CompositorNodeBlur',
             'CompositorNodeSunBeams', 'CompositorNodeEllipseMask', 'CompositorNodeMixRGB',
             'CompositorNodeTexture', 'CompositorNodeColorBalance', 'CompositorNodeIDMask']:
    try:
        노드 = 트리.nodes.new(이름)
        결과['노드'][이름] = {'inputs': [(s.name, s.identifier) for s in 노드.inputs],
                            'outputs': [s.name for s in 노드.outputs],
                            'properties': [p.identifier for p in 노드.bl_rna.properties]}
    except Exception as e:
        결과['노드'][이름] = str(e)
결과['scene'] = [p.identifier for p in bpy.context.scene.bl_rna.properties if 'compos' in p.identifier or 'node' in p.identifier]
결과['eevee'] = [p.identifier for p in bpy.context.scene.eevee.bl_rna.properties]
결과['material'] = [p.identifier for p in bpy.data.materials.new('확인').bl_rna.properties if 'render' in p.identifier or 'surface' in p.identifier]
결과['freestyle'] = bpy.app.build_options.freestyle
with open(os.path.join(os.path.dirname(__file__), 'blender_api.json'), 'w', encoding='utf-8') as f:
    json.dump(결과, f, ensure_ascii=False, indent=2)
print(json.dumps(결과, ensure_ascii=False, indent=2))
