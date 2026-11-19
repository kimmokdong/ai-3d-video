// (나) 스타일 층. 하나의 책상에서 카메라가 움직이며 결과물을 소개한다.
import { CONTENT } from './content.js';
import { mat } from './runtime/kit/materials.js';
import { studio, ground, threePoint } from './runtime/kit/env.js';
import { formKit } from './runtime/kit/form.js';
import { EASE, clamp } from './runtime/kit/ease.js';
import { fadeOverlay } from './runtime/kit/motion.js';

const COLOR = { ink: '#29283c', cream: '#fff3df', wood: '#edcaa0', white: '#fffdf5', orange: '#ff8a3d', purple: '#7c5cff', green: '#2fbf71', yellow: '#ffd23f', navy: '#1b1630', soil: '#82573d', grass: '#b6e86f' };
const ZONES = { slides: [-4.05, 0, -0.15], video: [0, 0, -2.65], game: [4.05, 0, -0.15] };
const SOURCE = [0, 1.65, 0.5];
// 정지 구도와 빠른 이동을 한 배열에 넣어 장면 경계에서도 경로를 잇는다.
const CAMERA = {
  position: [[0, [0.5, 5.1, 13]], [1.0, [0, 3.8, 10.8], 'outCubic'], [5, [0, 3.8, 10.8]],
    [5.6, [-5.5, 4.6, 10.8], 'inOutCubic'], [12.5, [-5.5, 4.6, 10.8]],
    [13.1, [0.8, 6.8, 11.5], 'inOutCubic'], [20, [0.8, 6.8, 11.5]],
    [20.6, [5.4, 5.2, 12.3], 'inOutCubic'], [26.5, [5.4, 5.2, 12.3]],
    [27.2, [0, 7.7, 16.8], 'inOutCubic'], [30, [0, 7.7, 16.8]]],
  target: [[0, [0, 1, 1]], [5, [0, 1, 1]], [5.6, [-2.5, 1.05, 0], 'inOutCubic'],
    [12.5, [-2.5, 1.05, 0]], [13.1, [0, 1.9, -1.1], 'inOutCubic'], [20, [0, 1.9, -1.1]],
    [20.6, [1.5, 1.1, -0.2], 'inOutCubic'], [26.5, [1.5, 1.1, -0.2]],
    [27.2, [0, 0.9, -0.1], 'inOutCubic'], [30, [0, 0.9, -0.1]]],
};
const FLIGHTS = [
  ...CONTENT.appearances.slides.map((t, i) => ({ id: `slide_card_${i + 1}`, t, zone: 'slides', to: [(i - 1) * 0.13, 2.2 + i * 0.11, 0.45 - i * 0.19] })),
  { id: 'video_screen', t: CONTENT.appearances.video[0], zone: 'video', to: [0.3, 1.3, 0] },
  { id: 'clapper_board', t: CONTENT.appearances.video[1], zone: 'video', to: [-1.75, 1.75, 0.73] },
  // 무대는 키가 커서 기본 포물선 높이로는 별이 화면 위로 잘린다.
  { id: 'game_stage', t: CONTENT.appearances.game[0], zone: 'game', to: [0, 0.55, -0.45], arc: 0.55 },
  { id: 'gamepad', t: CONTENT.appearances.game[1], zone: 'game', to: [0.15, 0.55, 1.5] },
];
const unit = (t, a, b) => clamp((t - a) / (b - a));
const pulse = (t, at, duration = 0.65) => {
  const p = unit(t, at, at + duration);
  return Math.sin(p * Math.PI) * Math.exp(-p * 2);
};
const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default {
  meta: { title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'toon', background: COLOR.cream, fov: 36, exposure: 1,
    toon: { outline: 0.022, outlineColor: COLOR.ink }, form: { detail: 'none' },
    look: { environment: 'studio-light', setting: 'interior', mood: '따뜻한 교실 책상 위에서 말이 수업 자료로 튀어나온다' } },
  scenes: CONTENT.scenes,

  build(ctx) {
    const T = ctx.THREE, F = formKit(ctx, 'toon');
    studio(ctx, { intensity: 0.4 });
    ground(ctx, { id: 'classroom_floor', color: COLOR.cream, y: -1.4 });
    ctx.get('classroom_floor').material = new T.MeshBasicMaterial({ color: COLOR.cream, toneMapped: false, name: 'cream_backdrop' });
    threePoint(ctx, { key: [-5, 10, 7], keyIntensity: 2.1, fillIntensity: 0.65, rimIntensity: 1, shadowSize: 9, target: [0, 0, 0] });
    const materials = {};
    for (const [name, color] of Object.entries(COLOR)) materials[name] = mat(ctx, 'plastic-matte', { color, noise: 0, name: `toon_${name}` });
    materials.screen = mat(ctx, 'screen', { color: '#1d223e', emissive: '#d9eaff', emissiveIntensity: 0.75, name: 'lit_screen', noise: 0 });
    materials.dark_screen = mat(ctx, 'screen', { color: '#1d223e', emissive: '#1d223e', emissiveIntensity: 0.15, name: 'video_display', noise: 0 });
    const group = (id, parent, position = [0, 0, 0], important = false, label = '') => {
      const g = new T.Group(); g.position.fromArray(position); ctx.add(id, g, { parent, important, label }); return g;
    };
    const mesh = (id, geo, material, position, parent, outline = true) => {
      const m = new T.Mesh(geo, material); m.position.fromArray(position); m.castShadow = true; m.receiveShadow = true;
      // 작은 화면 부품은 검은 외곽선 대신 색 대비로 읽히게 한다.
      m.userData.outline = outline; ctx.add(id, m, { parent, upgrade: { detail: 'none', outline } }); return m;
    };
    const box = (id, size, color, p, parent, r = 0.07, outline = true) => mesh(id, F.boxGeometry(...size, { r }), materials[color], p, parent, outline);
    const disc = (id, radius, depth, color, p, parent, outline = true) => {
      const m = mesh(id, new T.CylinderGeometry(radius, radius, depth, 32), materials[color], p, parent, outline); m.rotation.x = Math.PI / 2; return m;
    };
    const polygon = (id, points, color, p, parent, depth = 0.1) => {
      const s = new T.Shape(); s.moveTo(...points[0]); points.slice(1).forEach((v) => s.lineTo(...v)); s.closePath();
      return mesh(id, new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, steps: 1, curveSegments: 16 }), materials[color], p, parent);
    };
    const star = (id, radius, p, parent) => polygon(id, Array.from({ length: 10 }, (_, i) => {
      const a = Math.PI / 2 + i * Math.PI / 5, r = radius * (i % 2 ? 0.47 : 1); return [Math.cos(a) * r, Math.sin(a) * r];
    }), 'yellow', p, parent);

    box('desk_top', [14.4, 0.36, 8.8], 'wood', [0, -0.18, 0]);
    box('desk_edge', [14.1, 0.18, 8.5], 'cream', [0, -0.43, 0]);
    for (const x of [-5.8, 5.8]) for (const z of [-3.1, 3.1]) box(`desk_leg_${x < 0 ? 'l' : 'r'}_${z < 0 ? 'b' : 'f'}`, [0.42, 0.95, 0.42], 'wood', [x, -0.94, z]);

    group('laptop', undefined, [0, 0, 1.4], true, '노트북');
    box('laptop_base', [3.25, 0.22, 2.15], 'ink', [0, 0.15, 0], 'laptop', 0.1);
    box('laptop_deck', [3.08, 0.06, 1.96], 'purple', [0, 0.285, 0], 'laptop', 0.025, false);
    const keys = F.repeat(() => F.boxGeometry(0.21, 0.045, 0.16, { r: 0.025 }), { cols: 10, rows: 3, dx: 0.265, dy: 0.235, axis: 'xz', origin: [-1.19, 0.34, -0.58] });
    mesh('keyboard_keys', keys, materials.cream, [0, 0, 0], 'laptop', false);
    box('keyboard_space', [1.1, 0.04, 0.15], 'cream', [0, 0.34, 0.17], 'laptop', 0.02, false);
    box('trackpad', [0.84, 0.025, 0.44], 'ink', [0, 0.33, 0.65], 'laptop', 0.02, false);
    group('laptop_lid', 'laptop', [0, 0.32, -0.88]).rotation.x = -0.13;
    box('laptop_bezel', [3.25, 2.18, 0.19], 'ink', [0, 1.09, 0], 'laptop_lid', 0.09);
    box('laptop_screen', [2.93, 1.84, 0.04], 'screen', [0, 1.1, 0.12], 'laptop_lid', 0.07, false);
    disc('webcam', 0.035, 0.025, 'purple', [0, 2.08, 0.12], 'laptop_lid', false);
    box('chat_header', [1, 0.12, 0.035], 'purple', [-0.72, 1.72, 0.16], 'laptop_lid', 0.02, false);
    box('chat_response', [1.8, 0.32, 0.035], 'white', [0.22, 1.28, 0.17], 'laptop_lid', 0.07, false);
    box('chat_input', [2.48, 0.31, 0.04], 'white', [0, 0.58, 0.17], 'laptop_lid', 0.08, false);
    box('chat_cursor', [0.045, 0.18, 0.025], 'purple', [-1.02, 0.58, 0.21], 'laptop_lid', 0.01, false);
    polygon('chat_send', [[-0.07, -0.07], [0.09, 0], [-0.07, 0.07]], 'purple', [1.03, 0.58, 0.2], 'laptop_lid', 0.02);

    group('slides_group', undefined, ZONES.slides, true, '발표 스크린과 슬라이드 세 장');
    box('slide_foot', [2.6, 0.16, 1.35], 'orange', [0, 0.1, 0], 'slides_group');
    box('slide_post', [0.16, 1.5, 0.18], 'ink', [0, 0.87, -0.22], 'slides_group');
    box('presentation_screen', [3.55, 2.12, 0.16], 'orange', [0, 2.18, -0.23], 'slides_group');
    box('presentation_paper', [3.3, 1.86, 0.055], 'white', [0, 2.18, -0.12], 'slides_group', 0.04, false);
    for (let i = 0; i < 3; i++) {
      const id = `slide_card_${i + 1}`;
      group(id, 'slides_group');
      box(`card_${i + 1}_rim`, [3.05, 1.72, 0.12], 'orange', [0, 0, 0], id);
      box(`card_${i + 1}_paper`, [2.87, 1.55, 0.05], 'white', [0, 0, 0.09], id, 0.03, false);
      box(`card_${i + 1}_heading`, [1.85, 0.17, 0.04], 'orange', [-0.28, 0.53, 0.14], id, 0.03, false);
      if (i === 0) {
        for (let j = 0; j < 3; j++) box(`chart_bar_${j + 1}`, [0.4, 0.35 + j * 0.22, 0.06], ['yellow', 'orange', 'purple'][j], [-0.75 + j * 0.65, -0.48 + (0.35 + j * 0.22) / 2, 0.15], id, 0.04, false);
      } else if (i === 1) {
        disc('slide_circle', 0.36, 0.05, 'purple', [-0.52, -0.14, 0.16], id, false);
        polygon('slide_triangle', [[-0.38, -0.33], [0.38, -0.33], [0, 0.35]], 'yellow', [0.52, -0.08, 0.14], id, 0.035);
      } else {
        for (let j = 0; j < 3; j++) {
          disc(`bullet_${j + 1}`, 0.065, 0.04, 'orange', [-1.05, 0.14 - j * 0.3, 0.15], id, false);
          box(`bullet_line_${j + 1}`, [1.6 - j * 0.22, 0.1, 0.04], 'purple', [-0.02 - j * 0.11, 0.14 - j * 0.3, 0.15], id, 0.02, false);
        }
      }
    }

    group('video_group', undefined, ZONES.video, true, '클래퍼보드와 영상 화면');
    box('video_plinth', [4, 1.24, 2], 'purple', [0, 0.64, 0], 'video_group', 0.16);
    box('clapper_pedestal', [1.65, 0.44, 1.0], 'purple', [-1.55, 1.5, 0.6], 'video_group');
    group('video_screen', 'video_group');
    box('video_stand', [1.7, 0.15, 0.85], 'ink', [0.28, 0.1, 0], 'video_screen');
    box('video_neck', [0.24, 0.46, 0.24], 'purple', [0.28, 0.37, -0.16], 'video_screen');
    box('video_frame', [3.5, 2.25, 0.22], 'purple', [0.28, 1.68, -0.16], 'video_screen', 0.12);
    box('video_picture', [3.23, 1.96, 0.05], 'dark_screen', [0.28, 1.68, -0.01], 'video_screen', 0.07, false);
    disc('video_play_disc', 0.37, 0.035, 'white', [0.28, 1.68, 0.06], 'video_screen', false);
    polygon('video_play_triangle', [[-0.10, -0.16], [0.17, 0], [-0.10, 0.16]], 'purple', [0.28, 1.68, 0.09], 'video_screen', 0.025);
    mesh('video_ball', new T.SphereGeometry(0.22, 28, 18), materials.orange, [-0.8, 1.7, 0.12], 'video_screen');
    box('video_cube', [0.38, 0.38, 0.28], 'green', [1.3, 1.75, 0.15], 'video_screen');
    star('video_star', 0.23, [0.3, 2.22, 0.14], 'video_screen');
    box('playback_track', [2.8, 0.075, 0.045], 'white', [0.28, 0.95, 0.05], 'video_screen', 0.02, false);
    group('playback_fill', 'video_screen', [-1.12, 0.95, 0.09]);
    box('playback_color', [2.8, 0.08, 0.035], 'yellow', [1.4, 0, 0], 'playback_fill', 0.02, false);
    disc('film_reel', 0.52, 0.17, 'cream', [1.45, 0.55, 0.58], 'video_screen');
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      disc(`reel_hole_${i + 1}`, 0.115, 0.02, 'ink', [1.45 + Math.cos(a) * 0.3, 0.55 + Math.sin(a) * 0.3, 0.68], 'video_screen', false);
    }
    group('clapper_board', 'video_group');
    box('clapper_body', [1.5, 1.04, 0.17], 'ink', [0, 0.61, 0], 'clapper_board');
    box('clapper_label', [1.15, 0.12, 0.04], 'purple', [0, 0.77, 0.11], 'clapper_board', 0.02, false);
    box('clapper_rule', [0.84, 0.075, 0.04], 'cream', [-0.15, 0.48, 0.11], 'clapper_board', 0.02, false);
    group('clapper_arm', 'clapper_board', [-0.74, 1.22, 0]);
    box('clapper_arm_body', [1.5, 0.26, 0.2], 'white', [0.74, 0, 0], 'clapper_arm');
    for (let i = 0; i < 4; i++) box(`clapper_stripe_${i + 1}`, [0.19, 0.23, 0.025], 'ink', [0.2 + i * 0.34, 0, 0.12], 'clapper_arm', 0.015, false).rotation.z = -0.42;

    group('game_group', undefined, ZONES.game, true, '게임패드와 별을 모으는 무대');
    group('game_stage', 'game_group');
    box('stage_base', [3.8, 0.91, 2.8], 'navy', [0, -0.075, -0.15], 'game_stage', 0.15);
    box('stage_inset', [3.5, 0.08, 2.5], 'cream', [0, 0.42, -0.15], 'game_stage', 0.04, false);
    for (let i = 0; i < 3; i++) {
      box(`platform_${i + 1}`, [0.88, 0.26 + i * 0.28, 0.9], 'soil', [-1.1 + i * 1.1, 0.58 + i * 0.14, -0.48], 'game_stage', 0.035);
      box(`platform_band_${i + 1}`, [0.9, 0.04, 0.92], 'white', [-1.1 + i * 1.1, 0.70 + i * 0.28, -0.48], 'game_stage', 0.015, false);
      box(`platform_grass_${i + 1}`, [0.94, 0.1, 0.96], 'grass', [-1.1 + i * 1.1, 0.76 + i * 0.28, -0.48], 'game_stage', 0.025, false);
      star(`collect_star_${i + 1}`, 0.27, [-1.1 + i * 1.1, 1.93 + i * 0.28, -0.48], 'game_stage');
    }
    group('game_character', 'game_stage');
    box('character_body', [0.55, 0.62, 0.48], 'yellow', [0, 0.31, 0], 'game_character', 0.12);
    for (const [side, x] of [['l', -0.13], ['r', 0.13]]) {
      disc(`character_eye_${side}`, 0.085, 0.035, 'white', [x, 0.4, 0.25], 'game_character', false);
      disc(`character_pupil_${side}`, 0.042, 0.025, 'ink', [x + 0.015, 0.4, 0.28], 'game_character', false);
    }
    box('character_smile', [0.13, 0.045, 0.03], 'ink', [0, 0.21, 0.27], 'game_character', 0.015, false);
    group('gamepad', 'game_group');
    const pad = new T.Shape();
    pad.moveTo(-1.0, 0.43); pad.bezierCurveTo(-1.55, 0.52, -1.63, -0.7, -1.15, -0.73);
    pad.bezierCurveTo(-0.8, -0.74, -0.77, -0.28, -0.48, -0.23); pad.lineTo(0.48, -0.23);
    pad.bezierCurveTo(0.77, -0.28, 0.8, -0.74, 1.15, -0.73); pad.bezierCurveTo(1.63, -0.7, 1.55, 0.52, 1.0, 0.43); pad.closePath();
    const shell = group('gamepad_shell', 'gamepad'); shell.rotation.x = -0.38; shell.scale.setScalar(0.8);
    mesh('controller_body', new T.ExtrudeGeometry(pad, { depth: 0.28, bevelEnabled: true, bevelSegments: 5, bevelSize: 0.13, bevelThickness: 0.12, curveSegments: 24, steps: 1 }), materials.green, [0, 0, 0], 'gamepad_shell');
    box('dpad_horizontal', [0.6, 0.18, 0.08], 'ink', [-0.85, 0.02, 0.45], 'gamepad_shell', 0.035, false);
    box('dpad_vertical', [0.18, 0.6, 0.08], 'ink', [-0.85, 0.02, 0.46], 'gamepad_shell', 0.035, false);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      disc(`gamepad_button_${i + 1}`, 0.12, 0.09, ['yellow', 'orange', 'purple', 'white'][i], [0.87 + Math.cos(a) * 0.24, 0.02 + Math.sin(a) * 0.24, 0.46], 'gamepad_shell', false);
    }
    box('gamepad_select', [0.26, 0.08, 0.06], 'cream', [0, 0.08, 0.46], 'gamepad_shell', 0.025, false);

    // 별 입자를 하나의 Points로 묶는다. 난수는 build에서만 사용한다.
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 7 : 30; const x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.closePath(); g.fill();
    const texture = new T.CanvasTexture(canvas);
    ctx.sparkles = [];
    const bursts = [
      { id: 'fx_first_result', t: CONTENT.appearances.slides[0], p: SOURCE, count: 12, radius: 0.65 },
      ...CONTENT.events.stars.map((t, i) => ({ id: `fx_star_${i + 1}`, t, p: [ZONES.game[0] - 1.1 + i * 1.1, 2.48 + i * 0.28, ZONES.game[2] - 0.93], count: 5, radius: 0.45 })),
    ];
    for (const b of bursts) {
      const geo = new T.BufferGeometry(), positions = new Float32Array(b.count * 3), velocity = [];
      for (let i = 0; i < b.count; i++) { const a = ctx.rng() * Math.PI * 2, r = b.radius * (0.6 + ctx.rng() * 0.4); velocity.push([Math.cos(a) * r, 0.6 + ctx.rng() * 1.8, Math.sin(a) * r * 0.38]); }
      geo.setAttribute('position', new T.BufferAttribute(positions, 3));
      const points = new T.Points(geo, new T.PointsMaterial({ color: COLOR.yellow, size: b.radius > 1 ? 0.3 : 0.16, map: texture, transparent: true, depthWrite: false, alphaTest: 0.05 }));
      points.frustumCulled = false; ctx.fx(b.id, points, { mode: 'composite', blend: 'normal' });
      ctx.sparkles.push({ ...b, points, positions, velocity });
    }
    // Sprite는 GPU의 점 크기 제한을 받지 않아 마지막 별 세 개가 또렷하게 보인다.
    const finale = new T.Group();
    ctx.fx('fx_final_sparkles', finale, { mode: 'composite', blend: 'normal' });
    ctx.finalSparkles = [[-4.05, 3.65, -0.1], [0, 4.7, -2.65], [4.05, 3.3, -0.6]].map((origin, i) => {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, color: [COLOR.yellow, COLOR.purple, COLOR.green][i], transparent: true, depthWrite: false, toneMapped: false }));
      finale.add(sprite);
      return { sprite, origin };
    });
    for (const c of CONTENT.captions) ctx.overlay(c.id, {
      html: escape(c.role === 'title' ? CONTENT.title : c.text), className: c.role ? 'ov-title cap-toon-title' : 'ov-caption cap-toon',
      x: 960, y: c.role === 'title' ? 104 : 950,
      style: { fontSize: c.role === 'title' ? '88px' : c.role === 'final' ? '70px' : '50px', maxWidth: '1760px', textAlign: 'center', ...(c.role ? { color: COLOR.navy, WebkitTextStroke: '0px', textShadow: 'none' } : {}) },
    });
    ctx.overlay('cap_presenter', { html: escape(CONTENT.presenter), className: 'cap-toon-title', x: 960, y: 194, style: { fontSize: '52px', lineHeight: '1', fontWeight: '650', color: COLOR.navy, WebkitTextStroke: '0px', textShadow: 'none' } });
    for (const b of CONTENT.bubbles) ctx.overlay(b.id, { html: escape(b.text), className: 'ov-bubble', anchor: 'laptop', offset: [0, 2.58, -0.1], style: { fontSize: '44px' } });
  },

  timeline(tl) {
    tl.camera(CAMERA);
    for (const c of CONTENT.captions) {
      if (c.role === 'final') {
        tl.key(c.id, 'opacity', [[c.t0, 0], [c.t0 + 0.24, 1, 'outCubic']]);
        tl.key(c.id, 'dy', [[c.t0, 18], [c.t0 + 0.24, 0, 'outCubic']]);
      } else fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.24, rise: 18 });
    }
    fadeOverlay(tl, 'cap_presenter', { t0: CONTENT.captions[0].t0, t1: CONTENT.captions[0].t1, dur: 0.24, rise: 18 });
    for (const b of CONTENT.bubbles) {
      tl.key(b.id, 'opacity', [[b.t0, 0], [b.t0 + 0.12, 1, 'linear'], [b.t1 - 0.18, 1], [b.t1, 0, 'linear']]);
      tl.key(b.id, 'scale', [[b.t0, 0], [b.t0 + 0.3, 1, 'outBack'], [b.t1 - 0.18, 1], [b.t1, 0, 'inBack']]);
      tl.key(b.id, 'dy', [[b.t0, 0], [b.t1 - 0.18, 0], [b.t1, 130, 'inCubic']]);
    }
    for (const [id, t] of [['slides_group', 5], ['video_group', 12.5], ['game_group', 20]]) tl.key(id, 'visible', [[0, false], [t, true]]);
    tl.key('laptop_screen', 'material.emissiveIntensity', [[0, 0.02], [CONTENT.events.screenOn - 0.05, 0.02], [CONTENT.events.screenOn, 0.85, 'outCubic']]);
    tl.key('video_picture', 'material.emissiveIntensity', [[0, 0.15], [CONTENT.events.clapper, 0.15], [CONTENT.events.clapper + 0.07, 0.75, 'outCubic']]);
  },

  update(t, ctx) {
    const laptop = ctx.get('laptop'), land = CONTENT.events.laptopLand;
    const falling = 1 - unit(t, 0, land), squash = pulse(t, land, 0.42);
    laptop.position.set(0, 1.7 * falling * falling + 0.18 * pulse(t, land), 1.4);
    laptop.scale.set(1 + 0.13 * squash, 1 - 0.19 * squash, 1 + 0.1 * squash);
    ctx.get('laptop_lid').scale.setScalar(1 + pulse(t, CONTENT.events.screenOn, 0.45) * 0.06);
    ctx.get('chat_cursor').visible = t >= CONTENT.events.screenOn && Math.floor(t * 2.5) % 2 === 0;
    for (const id of ['chat_header', 'chat_response', 'chat_input', 'chat_send']) ctx.get(id).visible = t >= CONTENT.events.screenOn;
    for (const f of FLIGHTS) {
      const o = ctx.get(f.id), zone = ZONES[f.zone], u = unit(t, f.t, f.t + 0.66);
      const from = SOURCE.map((v, i) => v - zone[i]);
      o.visible = t >= f.t;
      o.position.set(from[0] + (f.to[0] - from[0]) * u, from[1] + (f.to[1] - from[1]) * u + (f.arc ?? 1.05) * 4 * u * (1 - u), from[2] + (f.to[2] - from[2]) * u);
      const hit = pulse(t, f.t + 0.66, 0.55), size = t <= f.t ? 0 : EASE.outBack(unit(t, f.t, f.t + 0.4));
      o.scale.set(size * (1 + hit * 0.17), size * (1 - hit * 0.24), size * (1 + hit * 0.13));
      o.rotation.set(0, 0, (1 - u) * Math.sin(u * Math.PI) * (f.zone === 'slides' ? -0.28 : 0.22));
    }
    // 카드를 가로로 넘긴 뒤 뒤쪽에 보관해 다음 그림을 드러낸다.
    for (let i = 0; i < 3; i++) {
      const card = ctx.get(`slide_card_${i + 1}`), a = unit(t, CONTENT.events.slideTurns[0], CONTENT.events.slideTurns[0] + 0.45), b = unit(t, CONTENT.events.slideTurns[1], CONTENT.events.slideTurns[1] + 0.45);
      if (t >= CONTENT.appearances.slides[i] + 0.66) {
        const turn = i === 0 ? a : i === 1 ? b : 0;
        card.position.x = (i - 1) * 0.13 - Math.sin(turn * Math.PI) * 1.1;
        card.position.z = 0.45 - i * 0.19 - turn * 0.85 + (i === 1 ? a * 0.25 : i === 2 ? b * 0.5 : 0);
        card.rotation.y = -Math.sin(turn * Math.PI) * 0.65;
      }
    }
    const clap = CONTENT.events.clapper, movie = Math.max(0, t - clap);
    ctx.get('clapper_arm').rotation.z = 0.62 * (1 - EASE.outBack(unit(t, clap - 0.16, clap)));
    ctx.get('video_ball').position.set(-0.8 + Math.sin(movie * 2) * 0.18, 1.6 + Math.abs(Math.sin(movie * 3.4)) * 0.38, 0.12);
    ctx.get('video_cube').rotation.set(movie * 0.5, movie * 0.7, Math.sin(movie * 1.5) * 0.2);
    ctx.get('video_star').rotation.z = movie * 0.65;
    ctx.get('playback_fill').scale.x = unit(t, clap, 20);
    const character = ctx.get('game_character');
    let x = -1.65, y = 0.46, squashCharacter = 0;
    for (let i = 0; i < 3; i++) {
      const collect = CONTENT.events.stars[i], start = collect - 0.62, end = collect;
      if (t >= start) {
        const u = unit(t, start, end), fromX = i === 0 ? -1.65 : -1.1 + (i - 1) * 1.1, fromY = i === 0 ? 0.46 : 0.81 + (i - 1) * 0.28;
        x = fromX + (-1.1 + i * 1.1 - fromX) * u;
        y = fromY + (0.81 + i * 0.28 - fromY) * u + 3.4 * u * (1 - u);
        squashCharacter = pulse(t, end, 0.35);
      }
      const s = ctx.get(`collect_star_${i + 1}`), u = unit(t, collect, collect + 0.24);
      s.visible = t < collect + 0.24;
      s.scale.setScalar(t < collect ? 1 + Math.sin(t * 3 + i) * 0.08 : (1 - u) * (1 + 2 * Math.sin(u * Math.PI)));
      s.rotation.y = Math.sin(t * 2 + i) * 0.22;
    }
    character.position.set(x, y, -0.48);
    character.scale.set(1 + squashCharacter * 0.16, 1 - squashCharacter * 0.24, 1 + squashCharacter * 0.16);
    for (const [i, zone] of Object.keys(ZONES).entries()) {
      const g = ctx.get(`${zone}_group`), hop = pulse(t, CONTENT.events.finale + i * 0.1);
      g.position.set(ZONES[zone][0], hop * 0.23, ZONES[zone][2]);
    }
    for (const s of ctx.sparkles) {
      const age = t - s.t, u = unit(t, s.t, s.t + 0.95);
      s.points.visible = age >= 0 && age < 0.95;
      s.points.material.opacity = Math.sin(u * Math.PI);
      for (let i = 0; i < s.count; i++) s.positions.set([s.p[0] + s.velocity[i][0] * u, s.p[1] + s.velocity[i][1] * u - 0.65 * u * u, s.p[2] + s.velocity[i][2] * u], i * 3);
      s.points.geometry.attributes.position.needsUpdate = true;
    }
    const finalAge = t - CONTENT.events.finale, finalU = unit(t, CONTENT.events.finale, CONTENT.events.finale + 1);
    ctx.get('fx_final_sparkles').visible = finalAge >= 0 && finalAge < 1;
    for (const [i, { sprite, origin }] of ctx.finalSparkles.entries()) {
      sprite.position.set(origin[0] + (i - 1) * 0.65 * finalU, origin[1] + 0.7 * finalU, origin[2]);
      sprite.scale.setScalar(0.64 * Math.sin(finalU * Math.PI));
      sprite.material.opacity = Math.sin(finalU * Math.PI);
      sprite.material.rotation = (i - 1) * finalU * 0.8;
    }
    const roll = 0.06 * unit(t, 5, 5.6) - 0.12 * unit(t, 12.5, 13.1) + 0.11 * unit(t, 20, 20.6) - 0.05 * unit(t, 26.5, 27.2);
    ctx.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    // 타임라인이 매번 카메라 위치를 복원하므로 아래 미동도 누적되지 않는다.
    const p = ctx.camera.position.toArray();
    ctx.camera.position.set(p[0] + Math.sin(t * 1.2) * 0.018, p[1] + Math.sin(t * 0.8) * 0.012, p[2]);
  },
};
