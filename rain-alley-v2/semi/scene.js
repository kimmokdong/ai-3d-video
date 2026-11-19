// (나) 스타일 연출 층 — 실사형(semi). 내용 뼈대는 content.js(세 형태 공통), 연출 설계서 director.md.
// 실사형 규칙(styles.md §2): 낮은 다큐멘터리 시점(눈높이), 느린 따라가기(timedPath — 장면 경계에서 멈추지 않음), 얕은 피사계 심도(근접에서만),
// 무게감 있는 움직임(걷는 듯한 미세한 상하 흔들림), 재질이 보이는 근접(젖은 콘크리트·금속), 글자는 아래쪽 반투명 캡션.
import { CONTENT, buildWorld, contentKeys } from './content.js';
import { timedPath } from './runtime/kit/camera.js';
import { fadeOverlay } from './runtime/kit/motion.js';
import { rain } from './runtime/kit/fx.js';
import { wetReflector } from './runtime/kit/env.js';
import { loadSurface } from './runtime/kit/assets.js';

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'semi', fov: 42, exposure: 1.15, background: '#0a0e17',
    dof: { fstop: 2.4, maxblur: 0.008 },
    form: { detail: 'high' },
    look: { environment: 'night', setting: 'urban', weather: 'rain', puddle: 0.5, mood: '새벽 1시, 비에 젖은 좁은 뒷골목에서 네온 번화가로 걸어 나오는 눈높이 다큐 시점' },
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    const { THREE } = ctx;
    ctx.scene.background = new THREE.Color('#0a0e17');
    const S = async (name, rep, matName, color) => { const m = await loadSurface(ctx, name, { repeat: rep }); m.name = matName; if (color) m.color.set(color); return m; };
    const surfaces = {
      alley: await S('Concrete049', [1, 6], 'alley_floor_concrete', '#6a6864'),
      road: await S('Road012A', [24, 2], 'street_asphalt', '#8a8a8a'),
      wallL: await S('Concrete049', [3, 3], 'alley_wall_left_concrete', '#9a9188'),
      wallR: await S('Concrete049', [3, 3], 'alley_wall_right_concrete', '#8a8c90'),
    };
    buildWorld(ctx, 'semi', { surfaces });
    // 달빛(아주 약한 푸른 주광) + 하늘빛 — 밤이 회색 낮이 되지 않게 낮게
    const moon = new THREE.DirectionalLight('#9fb4e0', 0.35);
    moon.position.set(-20, 40, 25); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
    moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
    ctx.light('moon', moon); moon.target.position.set(4, 0, -6);
    ctx.light('night_sky_fill', new THREE.HemisphereLight('#2a3550', '#120e0c', 0.35));
    // 젖은 바닥 반사(미리보기 전용 — Blender 는 look.weather='rain' 으로 실제 물웅덩이)
    await wetReflector(ctx, 'wet_alley', { size: [3.4, 21], position: [0, 0.003, 9.5], strength: 0.8, film: 0.25, puddle: 0.5, scale: 1.8, seed: 3 });
    await wetReflector(ctx, 'wet_street', { size: [70, 15], position: [8, 0.003, -7.5], strength: 0.85, film: 0.3, puddle: 0.45, scale: 3.2, seed: 9 });
    rain(ctx, 'rain', { box: [-9, 0, -18, 16, 14, 20], count: 7000, speed: 10, length: 0.4, wind: [0.6, 0.2], color: '#b8c6dc', opacity: 0.5, splashes: 700, splashBox: [-1.6, -14, 14, 18], groundY: 0 });
    for (const c of CONTENT.captions) ctx.overlay(c.id, c.role === 'title'
      ? { html: c.text, className: 'ov-title', x: 960, y: 930, style: { fontSize: '64px', fontWeight: 600 } }
      : { html: c.text, className: 'ov-caption', x: 960, y: 965 });
  },

  timeline(tl, ctx) {
    const { THREE } = ctx;
    tl.camera({ position: timedPath(THREE, CONTENT.camera.position), target: timedPath(THREE, CONTENT.camera.target) });
    contentKeys(tl);
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.6, rise: 10 });
  },

  update(t, ctx) {
    // 걷는 사람의 눈: 한 걸음마다 아주 작은 상하·좌우 흔들림(골목 안에서만, 큰길에 서면 잦아든다)
    const walk = Math.max(0, Math.min(1, (8.8 - t) / 1.5));
    ctx.camera.position.y += Math.sin(t * Math.PI * 2 * 1.7) * 0.018 * walk;
    ctx.camera.position.x += Math.sin(t * Math.PI * 1.7) * 0.012 * walk;
  },
};
