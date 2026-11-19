// (나) 스타일 연출 층 — 3D 카툰(toon). 내용 뼈대는 content.js(세 형태 공통), 연출 설계서 director.md.
// 카툰 규칙(styles.md §2): 형태부터 통통하게(content.js buildWorld 'toon' → formKit chunk·큰 둥근 모서리), 3단 음영·외곽선(런타임 자동),
// 역동적 구도 — 같은 기준점을 지나되 빠르게 밀고 멈춤(outBack·outCubic + hold), 약한 화면 기울임, 낮은 영웅 각도,
// 말풍선으로 소리를 글자로, 밝은 강조색 자막(cap-toon).
import { CONTENT, buildWorld, contentKeys } from './content.js';
import { fadeOverlay } from './runtime/kit/motion.js';
import { rain } from './runtime/kit/fx.js';
import { wetReflector } from './runtime/kit/env.js';

const BUBBLES = [
  { id: 'bub_flicker', anchor: 'alley_bar_sign', offset: [-0.3, 0.7, 0], text: '지직… 지직!', t0: 1.2, t1: 2.5 },
  { id: 'bub_taxi', anchor: 'taxi', offset: [0, 2.3, 0], text: '촤아악~ 부웅!', t0: 5.3, t1: 6.5 },
  { id: 'bub_cafe', anchor: 'bld_3_shop_sign', offset: [0, 1.3, 0], text: '아직 영업 중!', t0: 7.6, t1: 9.0 },
];
// 기준점 사이를 '빨리 가서 멈추는' 카메라: 다음 기준점에 0.55초 먼저 도착(outBack/outCubic) 후 잠깐 머문다(살짝 떠 있는 hold)
function punchy(keys, { lead = 0.55, drop = 0, ease = ['outCubic', 'outCubic', 'outBack', 'outCubic'] } = {}) {
  const out = [[keys[0][0], keys[0][1].map((v, i) => (i === 1 ? v + drop : v))]];
  for (let i = 1; i < keys.length; i++) {
    const [t, p] = keys[i], p2 = p.map((v, k) => (k === 1 ? v + drop : v)), prev = out[out.length - 1][1];
    const arrive = Math.max(keys[i - 1][0] + 0.4, t - lead);
    out.push([arrive, p2.map((v, k) => prev[k] + (v - prev[k]) * 0.96), ease[(i - 1) % ease.length]]);
    out.push([t, p2, 'inOutSine']);
  }
  return out;
}

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'toon', fov: 44, exposure: 1.1, background: '#1b1640',
    toon: { outline: 0.03, outlineColor: '#1a1430' },
    look: { environment: 'night', setting: 'urban', weather: 'rain', puddle: 0.4, mood: '비 오는 밤 만화 — 보라빛 하늘, 통통한 골목, 굵은 외곽선과 선명한 네온' },
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    const { THREE } = ctx;
    ctx.scene.background = new THREE.Color('#1b1640');
    buildWorld(ctx, 'toon');
    // 카툰은 계단 음영이 읽혀야 한다 → 실사보다 밝은 달빛·하늘빛(보라 밤)
    const moon = new THREE.DirectionalLight('#b8b0ff', 1.1);
    moon.position.set(-18, 40, 26); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
    moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
    ctx.light('moon', moon); moon.target.position.set(4, 0, -6);
    ctx.light('night_sky_fill', new THREE.HemisphereLight('#6a5ad0', '#2a1a40', 0.9));
    await wetReflector(ctx, 'wet_alley', { size: [3.4, 21], position: [0, 0.003, 9.5], strength: 0.55, film: 0.15, puddle: 0.4, scale: 2.2, seed: 3 });
    await wetReflector(ctx, 'wet_street', { size: [110, 15], position: [30, 0.003, -7.5], strength: 0.6, film: 0.18, puddle: 0.4, scale: 4, seed: 9 });
    rain(ctx, 'rain', { box: [-9, 0, -18, 16, 14, 20], count: 2600, speed: 9, length: 0.6, wind: [0.4, 0.1], color: '#e4ecff', opacity: 0.85, splashes: 300, splashBox: [-1.6, -14, 14, 18], groundY: 0 });
    for (const c of CONTENT.captions) ctx.overlay(c.id, c.role === 'title'
      ? { html: c.text, className: 'ov-title cap-toon-title', x: 960, y: 925, style: { fontSize: '70px' } }
      : { html: c.text, className: 'ov-caption cap-toon', x: 960, y: 960 });
    for (const b of BUBBLES) ctx.overlay(b.id, { html: b.text, className: 'ov-bubble', anchor: b.anchor, offset: b.offset });
  },

  timeline(tl, ctx) {
    tl.camera({ position: punchy(CONTENT.camera.position, { drop: -0.35 }), target: punchy(CONTENT.camera.target, { drop: 0.2 }) });
    contentKeys(tl);
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.25, rise: 30 });
    for (const b of BUBBLES) {
      tl.key(b.id, 'opacity', [[b.t0, 0], [b.t0 + 0.08, 1, 'linear'], [b.t1 - 0.12, 1], [b.t1, 0, 'linear']]);
      tl.key(b.id, 'scale', [[b.t0, 0.3], [b.t0 + 0.28, 1, 'outBack'], [b.t1 - 0.12, 1], [b.t1, 0.6, 'inBack']]);
    }
    // 택시: 지나갈 때 앞으로 늘어났다 줄어드는 찌그러짐(카툰 움직임) — 이동 경로·시각은 내용 그대로
    tl.key('taxi', 'scale', [[4.6, [1, 1, 1]], [4.9, [1.12, 0.92, 1], 'outQuad'], [6.8, [1.12, 0.92, 1]], [7.1, [0.92, 1.06, 1], 'outQuad'], [7.4, [1, 1, 1], 'outBack']]);
  },

  update(t, ctx) {
    // 화면 기울임(더치 각): 골목에선 약하게, 번화가 공개 순간 반대로 크게 → 정착
    const roll = t < 3 ? 0.04 : t < 6.3 ? -0.05 : t < 9.2 ? 0.08 * Math.min(1, (t - 6.3) / 0.5) : 0.08 * Math.max(0, 1 - (t - 9.2) / 1.2);
    ctx.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    // 간판이 통통 숨 쉼(카툰 보조 동작)
    const s = 1 + Math.max(0, Math.sin(t * 5.2)) * 0.04;
    ctx.get('sign_pocha').scale.set(1, s, s);
  },
};
