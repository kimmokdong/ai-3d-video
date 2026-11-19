// (나) 스타일 연출 층 — 일본 애니메이션풍(anime). 내용 뼈대는 content.js(세 형태 공통), 연출 설계서 director.md.
// 애니풍 규칙(styles.md §2): 형태는 실사형과 같은 사실 비례(content.js buildWorld 'anime'), 칠만 그림처럼(2단 칠·하늘빛 그림자 — 런타임 자동),
// 하늘은 animeSky(밤 팔레트), 실사 영화처럼 낮고 느린 따라가기(흔들림 없이 미끄러지듯), 하늘 앞 전깃줄, 간판은 깨끗한 판 + 부드러운 번짐(lit.js).
// 완성은 Blender(실사 업그레이드 + ai3d_shinkai 애니 마감). 미리보기 2단 칠은 구도 확인용.
import { CONTENT, buildWorld, contentKeys } from './content.js';
import { timedPath } from './runtime/kit/camera.js';
import { fadeOverlay } from './runtime/kit/motion.js';
import { rain } from './runtime/kit/fx.js';
import { wetReflector } from './runtime/kit/env.js';
import { animeSky } from './runtime/kit/anime.js';

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'anime', fov: 42, exposure: 1.05,
    anime: { time: 'night', mist: [40, 420], glow: 0.45, bloom: 0.5, saturation: 1.15 },
    look: { environment: 'night', setting: 'urban', weather: 'rain', puddle: 0.5, mood: '비 오는 밤, 골목 끝에서 번지는 네온 — 애니메이션 배경화처럼 맑은 색과 빛 번짐' },
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    const { THREE } = ctx;
    buildWorld(ctx, 'anime');
    // 밤 하늘(애니 팔레트 night): 달빛은 카메라 옆·뒤(카메라가 −z 를 봄 → azimuth 30~70)에서, 아주 약하게
    const { key } = animeSky(ctx, { elevation: 38, azimuth: 40, haze: [18, 260], hazeMax: 0.7, shadowArea: 40, sunDisc: true, sunSize: 0.02 });
    key.intensity = 0.45;
    ctx.get('anime_skylight').intensity = 0.3;
    await wetReflector(ctx, 'wet_alley', { size: [3.4, 21], position: [0, 0.003, 9.5], strength: 0.8, film: 0.3, puddle: 0.5, scale: 1.8, seed: 3 });
    await wetReflector(ctx, 'wet_street', { size: [110, 15], position: [30, 0.003, -7.5], strength: 0.85, film: 0.35, puddle: 0.5, scale: 3.2, seed: 9 });
    rain(ctx, 'rain', { box: [-9, 0, -18, 16, 14, 20], count: 5000, speed: 11, length: 0.7, wind: [0.9, 0.2], color: '#d6e2ff', opacity: 0.6, splashes: 600, splashBox: [-1.6, -14, 14, 18], groundY: 0 });
    for (const c of CONTENT.captions) ctx.overlay(c.id, c.role === 'title'
      ? { html: c.text, className: 'ov-title', x: 960, y: 930, style: { fontSize: '66px', fontWeight: 700, textShadow: '0 0 24px rgba(160,190,255,.85), 0 3px 10px rgba(10,14,40,.8)' } }
      : { html: c.text, className: 'ov-caption', x: 960, y: 965, style: { background: 'rgba(20,28,70,.45)' } });
  },

  timeline(tl, ctx) {
    const { THREE } = ctx;
    tl.camera({ position: timedPath(THREE, CONTENT.camera.position), target: timedPath(THREE, CONTENT.camera.target) });
    contentKeys(tl);
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.7, rise: 14 });
  },
};
