import bpy,sys,json,os,math
from mathutils import Matrix,Vector
root=os.path.dirname(__file__)
with open(os.path.join(root,'project/export/channels.json'),encoding='utf-8') as f:ch=json.load(f)
s=bpy.context.scene;c=Matrix.Rotation(math.pi/2,4,'X');camera_error=0;train_error=0;signal=[]
for frame in range(ch['frames']):
 s.frame_set(frame);e=ch['camera']['matrixWorld'][frame*16:(frame+1)*16]
 expected=c@Matrix([[e[r+4*k] for k in range(4)] for r in range(4)])
 camera_error=max(camera_error,max(abs(s.camera.matrix_world[r][k]-expected[r][k]) for r in range(4) for k in range(4)))
 rec=ch['nodes']['train']['loc'];v=rec['const'] if isinstance(rec,dict) else rec[frame*3:(frame+1)*3]
 train_error=max(train_error,(bpy.data.objects['train'].location-Vector((v[0],-v[2],v[1]))).length)
 if frame in [6,18,30,60,90,135]:signal.append({'frame':frame,'strength':[bpy.data.materials[f'signal_red_{i}'].node_tree.nodes['ai3d_emissiveIntensity'].outputs[0].default_value for i in [0,1]]})
assert camera_error<1e-5,(camera_error,'camera')
assert train_error<1e-5,(train_error,'train')
assert all(min(x['strength'])<.1 and max(x['strength'])>3 for x in signal)
assert signal[0]['strength']!=signal[1]['strength']
assert s.render.engine=='BLENDER_EEVEE' and not s.render.use_motion_blur
report={'frames_checked':ch['frames'],'camera_matrix_max_error':camera_error,'train_position_max_error':train_error,'signal_samples':signal,'engine':s.render.engine,'resolution':[s.render.resolution_x,s.render.resolution_y],'motion_blur':s.render.use_motion_blur}
with open(os.path.join(root,'transfer_validation.json'),'w',encoding='utf-8') as f:json.dump(report,f,indent=2,ensure_ascii=False)
print('[검증]',json.dumps(report,ensure_ascii=False))
