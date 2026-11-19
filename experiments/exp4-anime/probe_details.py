import bpy,json,os
root=os.path.dirname(__file__); ng=bpy.data.node_groups.new('probe','CompositorNodeTree'); data={}
for name in ['ShaderNodeMix','CompositorNodeMix','CompositorNodeMixColor','ShaderNodeTexNoise','CompositorNodeNoise','CompositorNodeMath','ShaderNodeMath','CompositorNodeRGB','CompositorNodeImage','CompositorNodeSetAlpha','CompositorNodeSepRGBA','CompositorNodeSeparateColor','CompositorNodeCombineColor','CompositorNodePosition','CompositorNodeTranslate','CompositorNodeScale']:
 try:
  n=ng.nodes.new(name);data[name]={'inputs':[(s.name,s.identifier,str(getattr(s,'default_value',''))) for s in n.inputs],'outputs':[s.name for s in n.outputs]}
 except Exception as e:data[name]=str(e)
for name in ['CompositorNodeGlare','CompositorNodeBlur','CompositorNodeKuwahara','CompositorNodeEllipseMask','CompositorNodeColorBalance']:
 n=ng.nodes.new(name);data[name]=[]
 for s in n.inputs:
  item={'name':s.name,'id':s.identifier,'value':str(getattr(s,'default_value',''))}
  try:item['choices']=[(i.identifier,i.name) for i in s.bl_rna.properties['default_value'].enum_items]
  except:pass
  data[name].append(item)
with open(os.path.join(root,'api_details.json'),'w',encoding='utf-8') as f:json.dump(data,f,indent=2,ensure_ascii=False)
