// (나) 스타일 연출 층 — 미니어처 모형(miniature). 내용 뼈대는 content.js(네 스타일 공통), 연출 설계서는 director.md.
// 미니어처 규칙(references/styles.md): 위에서 내려다보는 시점, 틸트시프트처럼 앞뒤가 흐린 얕은 심도, 장난감처럼 살짝 끊기는(계단식) 움직임,
// 초점 이동(rack focus)으로 주인공을 바꾼다. 카메라 자체는 부드럽게(진짜 카메라가 모형을 찍는 느낌).
import { CONTENT, buildWorld, ktxVisibility, contentKeys } from './content.js';
import { studio } from './runtime/kit/env.js';
import { fadeOverlay } from './runtime/kit/motion.js';
import { stepped, steppedKeys } from './runtime/kit/style.js';

const MV = CONTENT.moves;
const STEP_FPS = 8; // 장난감 움직임: 초당 8번만 자세가 바뀐다
// 카메라 자리(부드럽게 이동) + 초점 대상(빠르게 옮김 = rack focus)
const CAM = [
  [0, [2.0, 23.0, 24.0], [0, 0, -2.5]],
  [2.0, [0.0, 21.0, 22.0], [-1.0, 0, -1.5]],
  [5.0, [-3.5, 17.0, 18.0], [-4.0, 0, 0.0]],
  [8.0, [4.2, 17.0, 17.5], [5.0, 0, -1.0]],
  [10, [1.0, 24.0, 25.0], [0, 0, -2.5]],
]
const FOCUS = [ // [시각, 초점을 맞출 점] — 장면이 바뀌면 0.5초 동안 초점이 옮겨 간다
  [0, [0, 0.5, -2.5]], [2.0, [0, 0.5, -2.5]], [2.5, [-1.0, 0, 0.8]], [3.6, [-1.0, 0, 0.8]], [4.1, [-6.8, 0.6, 1.25]],
  [5.2, [-6.0, 0.6, 1.25]], [5.7, [2.5, 0.3, -3.5]], [6.6, [5.0, 0.3, -3.5]], [7.1, [8.0, 1.5, 2.6]], [8.2, [8.0, 1.5, 2.6]], [8.8, [0, 0.4, -1.5]], [10, [0, 0.4, -1.5]],
];

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'miniature', fov: 26, exposure: 1.05, background: '#2e2620',
    dof: { fstop: 0.12, maxblur: 0.025 },
    look: { environment: 'studio-dark', mood: '따뜻한 작업실 조명 아래 나무 판 위의 강 마을 모형' },
  },
  scenes: CONTENT.scenes,

  build(ctx) {
    const { THREE } = ctx;
    studio(ctx, { intensity: 0.55 });
    const sun = new THREE.DirectionalLight('#ffe9cc', 3.0);
    sun.position.set(-12, 22, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
    ctx.light('lamp_key', sun); sun.target.position.set(0, 0, -2);
    const fill = new THREE.DirectionalLight('#cfe0ff', 0.7);
    fill.position.set(14, 10, 12); ctx.light('lamp_fill', fill); fill.target.position.set(0, 0, -2);
    buildWorld(ctx, 'miniature', { base: 'board' });
    for (const c of CONTENT.captions) {
      ctx.overlay(c.id, c.role === 'title'
        ? { html: c.text, className: 'ov-title cap-mini-title', x: 960, y: 150 }
        : { html: c.text, className: 'ov-caption cap-mini', x: 960, y: 970 });
    }
  },

  timeline(tl, ctx) {
    tl.camera({
      position: CAM.map(([t, p]) => [t, p, 'inOutSine']),
      target: CAM.map(([t, , q]) => [t, q, 'inOutSine']),
    });
    // 초점: 카메라 위치(위 키와 같은 보간)와 초점 대상 사이 거리(0.1초 간격) — 대상이 바뀌는 0.5초 동안 초점이 미끄러진다(rack focus)
    const seg = (keys, t) => { // keys = [[t, [x,y,z]], ...] 를 inOutSine 으로 보간
      let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++;
      const [ta, a] = keys[i - 1], [tb, b] = keys[i];
      const u = Math.min(1, Math.max(0, (t - ta) / (tb - ta))), e = -(Math.cos(Math.PI * u) - 1) / 2;
      return a.map((x, k) => x + (b[k] - x) * e);
    };
    const camKeys = CAM.map(([t, p]) => [t, p]);
    const focusKeys = [];
    for (let k = 0; k <= 100; k++) {
      const t = k / 10, c = seg(camKeys, t), f = seg(FOCUS, t);
      focusKeys.push([t, Math.hypot(c[0] - f[0], c[1] - f[1], c[2] - f[2]), 'linear']);
    }
    tl.camera({ focus: focusKeys });
    // 탈것: 계단식(초당 8회) 위치 — 손으로 한 칸씩 옮기는 스톱모션 모형 느낌
    tl.key('boat', 'position', steppedKeys([[MV.boat.t0, MV.boat.from], [MV.boat.t1, MV.boat.to, 'inOutSine']], STEP_FPS));
    tl.key('oxcart', 'position', steppedKeys([[MV.oxcart.t0, MV.oxcart.from], [MV.oxcart.t1, MV.oxcart.to, 'linear']], STEP_FPS));
    contentKeys(tl);
    tl.key('car', 'position', steppedKeys([[MV.car.t0, MV.car.from], [MV.car.t1, MV.car.to, 'inOutQuad']], STEP_FPS));
    tl.key('ktx', 'position', steppedKeys([[MV.ktx.t0, MV.ktx.from], [MV.ktx.t1, MV.ktx.to, 'outCubic']], STEP_FPS));
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.3, rise: 10 });
  },

  update(t, ctx) {
    const ts = stepped(t, STEP_FPS); // 보조 움직임도 계단식
    const boat = ctx.get('boat');
    boat.rotation.set(0, 0, Math.sin(ts * 2.4) * 0.04);
    ctx.get('oar').rotation.set(0, Math.cos(ts * 4) * 0.45, 0.5 + Math.sin(ts * 4) * 0.25);
    const walk = ctx.get('oxcart').position.x - MV.oxcart.from[0];
    const ph = walk * 4.2;
    for (let i = 0; i < 4; i++) ctx.get(`ox_leg_${i + 1}`).rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.3 * Math.min(1, walk * 3);
    for (const s of ['l', 'r']) ctx.get(`cart_wheel_${s}`).rotation.z = -walk / 0.4;
    const cd = ctx.get('car').position.x - MV.car.from[0];
    for (let i = 1; i <= 4; i++) ctx.get(`car_wheel_${i}`).rotation.z = -cd / 0.13;
    ktxVisibility(ctx);
  },
};
