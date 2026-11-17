// (나) 스타일 연출 층 — 아이소메트릭(iso). 내용 뼈대는 content.js(네 스타일 공통), 연출 설계서는 director.md.
// 아이소메트릭 규칙(references/styles.md): 고정 각도(회전 없음)·원근 없음(직교 카메라), 평행 이동(pan)과 축척만, 칸 단위로 끊어 움직임,
// 블록이 솟아 조립되는 등장, 구역 강조(옛날/오늘날 바닥 색), 도식 이름표(지시선).
import { CONTENT, buildWorld, ktxVisibility, contentKeys } from './content.js';
import { studio } from './runtime/kit/env.js';
import { fadeOverlay } from './runtime/kit/motion.js';
import { gridPath, riseIn } from './runtime/kit/style.js';

const MV = CONTENT.moves;
// 진짜 아이소메트릭 방향(방위 45°, 고도 35.264°) — 장면 내내 같은 방향
const DIR = [Math.SQRT1_2 * Math.cos(Math.atan(1 / Math.SQRT2)), Math.sin(Math.atan(1 / Math.SQRT2)), Math.SQRT1_2 * Math.cos(Math.atan(1 / Math.SQRT2))];
const DIST = 60;
const cam = (tgt) => tgt.map((x, i) => x + DIR[i] * DIST);
// 이동(pan) 목표 + 축척(보이는 세로 높이 m)
const VIEW = [
  [0, [0, 0, -2.5], 19], [2.0, [0, 0, -2.5], 19], [2.6, [-5.6, 0, 0.6], 11.5], [4.9, [-4.6, 0, 0.6], 11.5],
  [5.5, [5.6, 0, -1.6], 12.5], [7.9, [6.4, 0, -0.6], 12.5], [8.6, [0, 0, -2.5], 19], [10, [0, 0, -2.5], 19],
];
const LABELS = [ // 도식 이름표: 내용의 이름(content.names) 그대로
  { id: 'lbl_boat', anchor: 'boat', key: 'boat', t0: 2.5, t1: 4.9 },
  { id: 'lbl_oxcart', anchor: 'oxcart', key: 'oxcart', t0: 2.8, t1: 4.9 },
  { id: 'lbl_car', anchor: 'car', key: 'car', t0: 5.5, t1: 7.9 },
  { id: 'lbl_ktx', anchor: 'ktx_1', key: 'ktx', t0: 5.9, t1: 7.9 },
];
const RISE = ['house_1', 'house_2', 'house_3', 'house_4', 'stone_wall', 'dock', 'tree_1', 'tree_2', 'tree_3', 'tree_4', 'tree_5', 'tree_6',
  'bridge', 'apt_1', 'apt_2', 'tower', 'viaduct', 'tunnel', 'station', 'shop_1', 'shop_2', 'tree_7', 'tree_8', 'tree_9', 'tree_10'];

/** 이동을 칸 단위 계단으로: 시작~끝을 n 칸으로 나눠 칸마다 짧게 움직이고 잠깐 멈춘다 */
function cells(mv, n, axis) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(mv.from.map((v, k) => v + (mv.to[k] - v) * (i / n)));
  const per = (mv.t1 - mv.t0) / n;
  // gridPath 는 [x,z] 칸 좌표를 받으므로 y 를 고정해 쓴다
  return gridPath(out.map((p) => [p[0], p[2]]), { t0: mv.t0, move: per * 0.62, hold: per * 0.38, y: mv.from[1], grid: 1, ease: 'inOutQuad' });
}

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'iso', camera: 'ortho', orthoHeight: 19, exposure: 1.0, background: '#eaf1f6',
    look: { environment: 'studio-light', mood: '밝은 도식, 그림자 짧은 정오 조명' },
  },
  scenes: CONTENT.scenes,

  build(ctx) {
    const { THREE } = ctx;
    studio(ctx, { intensity: 0.8 });
    const sun = new THREE.DirectionalLight('#ffffff', 2.6);
    sun.position.set(-10, 30, 16); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
    ctx.light('sun', sun); sun.target.position.set(0, 0, -2);
    buildWorld(ctx, 'iso', { base: 'slab' });
    // 구역 강조판(스타일 층): 옛날 = 주황, 오늘날 = 파랑
    const zone = (id, x0, x1, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.02, 20.4), new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0, roughness: 1, name: `${id}_mat`, depthWrite: false }));
      m.position.set((x0 + x1) / 2, 0.05, -2.5); m.renderOrder = 2;
      return ctx.add(id, m, { label: id === 'zone_old' ? '옛날 구역' : '오늘날 구역', upgrade: { outline: false } });
    };
    zone('zone_old', -11.9, -2.3, '#ffb547');
    zone('zone_new', 2.3, 11.9, '#4aa3ff');
    ctx.overlay('zone_old_name', { html: CONTENT.zones.old.name, className: 'ov-zone', anchor: 'zone_old', offset: [-1.5, 0.3, 7.5], style: { background: '#e8912a' } });
    ctx.overlay('zone_new_name', { html: CONTENT.zones.new.name, className: 'ov-zone', anchor: 'zone_new', offset: [2.5, 0.3, 7.5], style: { background: '#2f86e0' } });
    for (const l of LABELS) ctx.overlay(l.id, { html: CONTENT.names[l.key], className: 'ov-diagram', anchor: l.anchor, offset: [0, 0.8, 0] });
    for (const c of CONTENT.captions) {
      ctx.overlay(c.id, c.role === 'title'
        ? { html: c.text, className: 'ov-title cap-iso-title', x: 960, y: 120 }
        : { html: c.text, className: 'ov-caption cap-iso', x: 960, y: 985 });
    }
  },

  timeline(tl, ctx) {
    tl.camera({
      position: VIEW.map(([t, g]) => [t, cam(g), 'inOutCubic']),
      target: VIEW.map(([t, g]) => [t, g, 'inOutCubic']),
      height: VIEW.map(([t, , h]) => [t, h, 'inOutCubic']),
    });
    // 블록이 아래에서 솟아 조립(0.1~1.7초)
    RISE.forEach((id, i) => riseIn(tl, ctx, id, { t: 0.1 + i * 0.06, dur: 0.42, depth: 1.6, ease: 'outBack' }));
    // 칸 단위 이동
    tl.key('boat', 'position', cells(MV.boat, 4));
    tl.key('oxcart', 'position', cells(MV.oxcart, 6));
    contentKeys(tl);
    tl.key('car', 'position', cells(MV.car, 7));
    tl.key('ktx', 'position', cells(MV.ktx, 6));
    // 구역 강조: 옛날(s2) → 오늘날(s3) → 정리 때 둘 다 약하게
    tl.key('zone_old', 'opacity', [[2.0, 0], [2.4, 0.42], [4.9, 0.42], [5.2, 0.08], [8.2, 0.08], [8.6, 0.3]]);
    tl.key('zone_new', 'opacity', [[4.9, 0], [5.3, 0.42], [7.9, 0.42], [8.2, 0.08], [8.6, 0.3]]);
    fadeOverlay(tl, 'zone_old_name', { t0: 2.2, t1: 4.95, dur: 0.25, rise: 10 });
    fadeOverlay(tl, 'zone_new_name', { t0: 5.2, t1: 7.95, dur: 0.25, rise: 10 });
    for (const l of LABELS) {
      tl.key(l.id, 'opacity', [[l.t0, 0], [l.t0 + 0.2, 1, 'linear'], [l.t1 - 0.2, 1], [l.t1, 0, 'linear']]);
      tl.key(l.id, 'dy', [[0, -101]]);
    }
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.25, rise: 0 });
  },

  update(t, ctx) {
    // 아이소메트릭은 보조 흔들림을 최소로(도식). 바퀴만 이동 거리만큼 돈다
    const walk = ctx.get('oxcart').position.x - MV.oxcart.from[0];
    for (const s of ['l', 'r']) ctx.get(`cart_wheel_${s}`).rotation.z = -walk / 0.4;
    const cd = ctx.get('car').position.x - MV.car.from[0];
    for (let i = 1; i <= 4; i++) ctx.get(`car_wheel_${i}`).rotation.z = -cd / 0.13;
    ktxVisibility(ctx);
  },
};
