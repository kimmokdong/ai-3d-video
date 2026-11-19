import bpy
s=bpy.context.scene;v=s.view_layers[0];v.use_pass_object_index=True
print('AOVMETHODS',dir(v.aovs));print('OPS',[x for x in dir(bpy.ops.scene) if 'aov' in x]);print('VLPROPS',[p.identifier for p in v.bl_rna.properties if 'aov' in p.identifier])
bpy.ops.scene.view_layer_add_aov();v.active_aov.name='FarMask';v.active_aov.type='VALUE'
v.update_render_passes()
nt=bpy.data.node_groups.new('pass_probe','CompositorNodeTree');n=nt.nodes.new('CompositorNodeRLayers');n.scene=s
print('PASSES',[(x.name,x.identifier) for x in n.outputs]);print('AOV',[(a.name,a.type,a.is_valid) for a in v.aovs])
