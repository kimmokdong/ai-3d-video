// 비 오는 골목, 네온 거리 — 3D 카툰(meta.style 'toon'). 내용·배치는 content.js(공통), 여기는 스타일 층만.
// 3D 카툰: 통통 튀는 걸음(위아래 흔들림 2Hz), 넓은 렌즈 48°, 통통한 형태·외곽선·계단 음영.
import { CONTENT, buildWorld, contentKeys, lerpKeys } from './content.js';

const STYLE = 'toon';
const SWAY = 0, BOB = 0.045, BOB_HZ = 2;

export default {
  meta: {
    title: '비 오는 골목, 네온 거리', duration: CONTENT.duration, fps: 30, aspect: '16:9', fov: 48, background: '#0a0e18', exposure: 1.2,
    style: STYLE,
    look: { environment: 'night', setting: 'urban', weather: 'rain', puddle: 0.42, mood: '비 내리는 늦은 밤, 젖은 골목 끝에서 쏟아지는 네온' },
    toon: { outline: 0.03, outlineColor: '#1a1426' },
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    await buildWorld(ctx, STYLE);
    ctx.scene.fog = new ctx.THREE.Fog('#1e1838', 22, 130);
  },

  timeline(tl) {
    // 카메라: 내용 뼈대의 걸음 경로 + 스타일별 흔들림(t 의 순수 함수)
    const pos = [], tgt = [];
    for (let i = 0; i <= CONTENT.duration * 15; i++) {
      const t = i / 15;
      const p = lerpKeys(CONTENT.camera.position, t), q = lerpKeys(CONTENT.camera.target, t);
      const walk = Math.min(1, t / 0.6) * Math.min(1, (CONTENT.duration - t) / 0.8 + 0.25);
      const bob = BOB * Math.abs(Math.sin(t * Math.PI * BOB_HZ)) * walk;
      const sx = SWAY * (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 2.9 + 1.1)), sy = SWAY * 0.6 * Math.sin(t * 1.7 + 0.4);
      pos.push([t, [p[0] + sx, p[1] + bob + sy, p[2]], 'linear']);
      tgt.push([t, [q[0] + sx * 2, q[1] + sy * 2 + bob * 0.5, q[2]], 'linear']);
    }
    tl.camera({ position: pos, target: tgt });
    contentKeys(tl);
  },
};
