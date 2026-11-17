// (나) 스타일 연출 층 — 애니메이션풍(toon). 내용 뼈대는 content.js(네 스타일 공통), 연출 설계서는 director.md.
// 애니메이션풍 규칙(references/styles.md): 역동적 구도(기울임·빠른 밀고 당기기·멈춤), 찌그러졌다 늘어나는 움직임, 통통 튀는 등장, 말풍선, 밝은 강조색.
import { CONTENT, buildWorld, ktxVisibility, contentKeys } from './content.js';
import { fadeOverlay } from './runtime/kit/motion.js';
import { bounceIn, squashMove } from './runtime/kit/style.js';

const MV = CONTENT.moves;
// 말풍선(스타일 층): 탈것이 내는 소리를 글자로 — 내용(이름·순서)은 바꾸지 않는다
const BUBBLES = [
  { id: 'bub_boat', anchor: 'boatman', offset: [0, 1.45, 0], text: '영차, 영차!', t0: 2.35, t1: 3.45 },
  { id: 'bub_ox', anchor: 'ox', offset: [0.5, 1.55, 0], text: '음매~', t0: 3.65, t1: 4.9 },
  { id: 'bub_car', anchor: 'car', offset: [0, 1.25, 0], text: '부릉!', t0: 5.35, t1: 6.35 },
  { id: 'bub_ktx', anchor: 'ktx_1', offset: [0, 1.6, -0.6], text: '슝~ 도착!', t0: 6.55, t1: 7.95 },
];
// 마을이 통통 튀며 세워지는 순서(0.1~1.5초)
const POP = ['house_3', 'house_1', 'tree_1', 'house_4', 'house_2', 'tree_3', 'tree_6', 'tree_2', 'tree_4', 'tree_5', 'apt_1', 'apt_2', 'tower',
  'tree_7', 'tree_8', 'tree_9', 'shop_1', 'shop_2', 'tree_10', 'station', 'boat', 'oxcart'];

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'toon', fov: 34, exposure: 1.0, background: '#9edcff',
    toon: { outline: 0.03, outlineColor: '#26203a' },
    look: { environment: 'studio-light', mood: '맑은 한낮 만화, 선명한 원색과 굵은 외곽선' },
  },
  scenes: CONTENT.scenes,

  build(ctx) {
    const { THREE } = ctx;
    const sun = new THREE.DirectionalLight('#fff8ec', 3.2);
    sun.position.set(-14, 26, 18); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    ctx.light('sun', sun); sun.target.position.set(0, 0, -2);
    ctx.light('sky_fill', new THREE.HemisphereLight('#dff3ff', '#8a7a5a', 1.1));
    buildWorld(ctx, 'toon', { base: 'open' });
    for (const c of CONTENT.captions) {
      ctx.overlay(c.id, c.role === 'title'
        ? { html: c.text, className: 'ov-title cap-toon-title', x: 960, y: 175 }
        : { html: c.text, className: 'ov-caption cap-toon', x: 960, y: 960 });
    }
    for (const b of BUBBLES) ctx.overlay(b.id, { html: b.text, className: 'ov-bubble', anchor: b.anchor, offset: b.offset });
  },

  timeline(tl, ctx) {
    // 카메라: 위에서 휙 내려와(0~1.6) → 나룻배 근접(멈춤) → 빠른 휙 이동 → 소달구지(기울임) → 다리 위 자동차 낮은 각도 → KTX 영웅 구도 → 높이 빠지며 전체
    tl.camera({
      position: [
        [0, [7, 13, 19]], [1.6, [2.6, 4.4, 11.5], 'outBack'],
        [2.0, [2.6, 4.4, 11.5]], [2.5, [0.9, 1.7, 4.7], 'outCubic'], [3.4, [0.6, 1.6, 4.4], 'linear'],
        [3.75, [-5.0, 1.8, 5.8], 'inOutCubic'], [4.95, [-5.4, 1.6, 5.4], 'linear'],
        [5.35, [-0.8, 0.9, 1.6], 'inOutCubic'], [6.4, [3.8, 0.9, 1.0], 'linear'],
        [6.75, [5.6, 0.75, 7.6], 'inOutCubic'], [7.95, [5.2, 0.8, 7.2], 'linear'],
        [8.6, [0.5, 11, 17.5], 'inOutCubic'], [10, [0.0, 11.6, 18.2], 'linear'],
      ],
      target: [
        [0, [0, 0, -3]], [1.6, [-0.6, 0.6, -2.2], 'outBack'],
        [2.0, [-0.6, 0.6, -2.2]], [2.5, [-0.6, 0.45, 0.8], 'outCubic'], [3.4, [-0.1, 0.45, 0.8], 'linear'],
        [3.75, [-7.6, 0.7, 1.25], 'inOutCubic'], [4.95, [-5.9, 0.7, 1.25], 'linear'],
        [5.35, [1.0, 0.5, -3.5], 'inOutCubic'], [6.4, [5.2, 0.5, -3.5], 'linear'],
        [6.75, [8.0, 1.6, 2.4], 'inOutCubic'], [7.95, [8.0, 1.7, 3.0], 'linear'],
        [8.6, [0, 0, -2.6], 'inOutCubic'], [10, [0, 0, -2.6], 'linear'],
      ],
    });
    // 통통 튀는 등장(마을 세우기)
    POP.forEach((id, i) => {
      const s = ctx.get(id).scale.toArray();
      bounceIn(tl, id, { t: id === 'boat' ? 1.75 : id === 'oxcart' ? 1.85 : 0.08 + i * 0.065, dur: 0.5, base: s, amount: 0.3 });
    });
    // 탈것: 출발·도착 때 찌그러짐, 이동은 가속-감속이 뚜렷하게
    tl.key('boat', 'position', [[MV.boat.t0, MV.boat.from], [MV.boat.t1, MV.boat.to, 'inOutQuad']]);
    tl.key('oxcart', 'position', [[MV.oxcart.t0, MV.oxcart.from], [MV.oxcart.t1, MV.oxcart.to, 'inOutQuad']]);
    contentKeys(tl);
    tl.key('car', 'position', [[MV.car.t0, MV.car.from], [MV.car.t1, MV.car.to, 'inOutCubic']]);
    squashMove(tl, 'car', { t0: MV.car.t0 + 0.12, t1: MV.car.t1, axis: 0, amount: 0.22 });
    tl.key('ktx', 'position', [[MV.ktx.t0, MV.ktx.from], [MV.ktx.t1, MV.ktx.to, 'outBack']]);
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.25, rise: 30 });
    for (const b of BUBBLES) {
      tl.key(b.id, 'opacity', [[b.t0, 0], [b.t0 + 0.08, 1, 'linear'], [b.t1 - 0.12, 1], [b.t1, 0, 'linear']]);
      tl.key(b.id, 'scale', [[b.t0, 0.3], [b.t0 + 0.28, 1, 'outBack'], [b.t1 - 0.12, 1], [b.t1, 0.6, 'inBack']]);
    }
  },

  update(t, ctx) {
    // 화면 기울임(더치 각): 장면마다 다른 방향 — 박진감. 카메라 up 벡터를 기울인다(Blender 로 그대로 베이크)
    const roll = t < 2.3 ? 0 : t < 3.5 ? 0.07 : t < 5.1 ? -0.09 : t < 6.5 ? 0.06 : t < 8.2 ? -0.1 : 0;
    ctx.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    // 배: 통통 흔들림, 노 젓기 과장
    const boat = ctx.get('boat');
    boat.position.y += Math.abs(Math.sin(t * 3.2)) * 0.05;
    boat.rotation.set(0, 0, Math.sin(t * 3.2) * 0.07);
    ctx.get('oar').rotation.set(0, Math.cos(t * 6) * 0.6, 0.5 + Math.sin(t * 6) * 0.35);
    ctx.get('boatman').scale.setScalar(0.85 * (1 + Math.sin(t * 6) * 0.05));
    // 소: 깡충 걸음(통통), 바퀴 회전
    const oc = ctx.get('oxcart');
    const walk = oc.position.x - MV.oxcart.from[0];
    const ph = walk * 4.5;
    for (let i = 0; i < 4; i++) ctx.get(`ox_leg_${i + 1}`).rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 * Math.min(1, walk * 3);
    ctx.get('ox').position.y = Math.abs(Math.sin(ph)) * 0.08;
    for (const s of ['l', 'r']) ctx.get(`cart_wheel_${s}`).rotation.z = -walk / 0.4;
    const cd = ctx.get('car').position.x - MV.car.from[0];
    for (let i = 1; i <= 4; i++) ctx.get(`car_wheel_${i}`).rotation.z = -cd / 0.13;
    ktxVisibility(ctx);
  },
};
