# Diagnostic only (project folder): does "Shadow buffer full" drop shadows? Render the same frame with the shipped pool size and a bigger one.
import bpy, sys, os
out = sys.argv[sys.argv.index('--') + 1]; frame = int(sys.argv[sys.argv.index('--') + 2])
sc = bpy.context.scene; e = sc.eevee
print('POOL_DEFAULT', e.shadow_pool_size, 'ENUM', [i.identifier for i in e.bl_rna.properties['shadow_pool_size'].enum_items])
sc.frame_set(frame)
print('SETTINGS res', sc.render.resolution_percentage, 'samples', e.taa_render_samples, 'mblur', sc.render.use_motion_blur, 'comp', sc.render.use_compositing)
lights = [o for o in sc.objects if o.type == 'LIGHT']
print('LIGHTS', len(lights), 'SHADOWED', sum(1 for o in lights if o.data.use_shadow))
def r(tag):
    sc.render.filepath = os.path.join(out, f'{tag}_{frame:05d}.png'); bpy.ops.render.render(write_still=True); print('WROTE', tag)
r('pool_default')
e.shadow_pool_size = '1024'
r('pool_1024')
