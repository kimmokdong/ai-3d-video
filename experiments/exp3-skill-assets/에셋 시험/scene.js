// 보관함의 프로젝트 사본만 사용하는 5초 야외 검증 장면.
import { loadAsset, loadSurface } from './runtime/kit/assets.js';
import { sky, threePoint } from './runtime/kit/env.js';
import { orbit } from './runtime/kit/camera.js';

export default {
  meta: {
    title: '에셋 시험', duration: 5, fps: 30, aspect: '16:9', style: 'semi', fov: 44,
    look: { environment: 'outdoor', setting: 'outdoor' },
  },
  scenes: [{ id: 's1', label: '풀밭의 에셋 보관함', start: 0, end: 5 }],
  async build(ctx) {
    const { THREE } = ctx;
    await sky(ctx, { elevation: 35, azimuth: 150, intensity: 0.7, gain: 0.7 });
    threePoint(ctx, { key: [15, 25, 12], target: [0, 3, 0], shadowSize: 24, keyIntensity: 3, fillIntensity: 0.6, rimIntensity: 0.7 });
    const grass = await loadSurface(ctx, 'Grass005', { repeat: [100, 100] });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), grass);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ctx.add('grass', ground, { upgrade: { detail: 'none' } });
    const tree = await loadAsset(ctx, 'tree_broadleaf_a', { fit: { height: 7 } });
    tree.position.set(6, 0, -2);
    ctx.add('tree', tree, { important: true, upgrade: { detail: 'none' } });
    const span = await loadAsset(ctx, 'viaduct_span');
    span.position.y = 4.11;
    ctx.add('span', span, { important: true, upgrade: { detail: 'none' } });
    for (const [index, z] of [-4.4, 4.4].entries()) {
      const pier = await loadAsset(ctx, 'viaduct_pier');
      pier.position.z = z;
      ctx.add(`pier_${index}`, pier, { upgrade: { detail: 'none' } });
    }
    const train = await loadAsset(ctx, 'train_highspeed_head', { fit: { length: 11, axis: 'z' } });
    train.position.y = 5.39;
    ctx.add('train', train, { important: true, upgrade: { detail: 'none' } });
    const person = await loadAsset(ctx, 'person_boatman', { rotateY: 0.4 });
    person.position.set(-4, 0, 6);
    ctx.add('person', person, { important: true, upgrade: { detail: 'none' } });
  },
  timeline(tl) {
    tl.camera({
      position: orbit({ center: [0, 2.8, 0], radius: 22, height: 7, from: 48, to: 60, t0: 0, t1: 5 }),
      target: [[0, [0, 2.8, 0]]],
    });
  },
};
