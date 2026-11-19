import bpy,json,os
ng=bpy.data.node_groups.new('probe','CompositorNodeTree');d={}
for typ,inp in [('CompositorNodeGlare','Type'),('CompositorNodeBlur','Type'),('CompositorNodeKuwahara','Type')]:
 n=ng.nodes.new(typ)
 try:n.inputs[inp].default_value='INVALID'
 except Exception as e:d[typ]=str(e)
print(json.dumps(d,indent=2))
