// (가) 내용 뼈대 — 스타일과 무관한 부분. 세 형태(semi·anime·toon) 프로젝트가 이 파일을 똑같이 쓴다(복사본: <형태>/content.js, _shared/sync.js).
// 주제: "비 오는 도시 뒷골목에서 골목을 따라 나오면 네온사인이 휘황찬란한 번화가의 건물들이 보이는 장면"
// 사람 없이도 자연스러운 상황: 새벽 1시 + 밤새 내리는 비(전광판 일기예보), 셔터 내린 가게, 벽에 기대 둔 우산, 열린 주방 뒷문의 불빛,
// 빗속을 지나가는 빈 택시 한 대. 카메라 = 골목을 걸어 나오는 '나'의 눈높이(보는 사람이 곧 그 사람).
// 좌표(m, Y 위): 골목은 z 축을 따라 x∈[-1.7,1.7], 막힌 끝 z=20 → 골목 입구 z=0. 큰길은 x 축 방향, z∈[0,-15](앞 인도 0~-3, 차도 -3~-12, 건너편 인도 -12~-15).
// 건너편 건물 정면은 z=-15(+z 를 봄). 카메라는 골목 안에서 −z 를 보며 나오다가 입구에서 오른쪽(+x)·위로 돌아 건너편 건물을 올려다본다.
import * as THREE from 'three';
import { mat } from './runtime/kit/materials.js';
import { formKit } from './runtime/kit/form.js';
import { litKit } from './runtime/kit/lit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CONTENT = {
  title: '비 오는 골목 끝, 네온 거리',
  duration: 12,
  message: '어둡고 젖은 뒷골목을 빠져나오는 순간, 빗속에 번지는 번화가의 불빛이 한꺼번에 열린다.',
  scenes: [
    { id: 's1', label: '뒷골목', start: 0, end: 3 },
    { id: 's2', label: '골목 끝의 빛', start: 3, end: 6.5 },
    { id: 's3', label: '번화가 공개', start: 6.5, end: 9.5 },
    { id: 's4', label: '빗속의 네온', start: 9.5, end: 12 },
  ],
  captions: [
    { id: 'cap_time', text: '새벽 1시, 비', t0: 0.5, t1: 2.8, role: 'caption' },
    { id: 'cap_end', text: '비 오는 밤, 골목 끝의 불빛', t0: 9.9, t1: 11.9, role: 'title' },
  ],
  // 카메라가 언제 어디에 있는지(공유 경로의 기준점). 경로를 '어떻게' 지나는지(부드럽게/밀고 멈춤/기울임)는 형태별 scene.js 가 정한다.
  camera: {
    position: [[0, [-0.35, 1.5, 17.5]], [3.0, [-0.3, 1.52, 11.8]], [6.5, [0.0, 1.58, 4.6]], [9.0, [-0.3, 1.68, -1.6]], [12, [-1.3, 2.0, -2.7]]],
    target:   [[0, [0.0, 1.55, 5]],    [3.0, [0.0, 1.75, 0]],    [6.5, [0.8, 2.5, -10]],   [9.0, [8.0, 4.6, -14]],    [12, [18, 6.0, -8.5]]],
  },
  // 빈 택시: 빗속을 오른쪽으로 지나간다(골목 입구 너머로 보임)
  taxi: { keys: [[0, [-34, 0, -7.2]], [4.6, [-22, 0, -7.2]], [7.0, [16, 0, -7.2]], [9.6, [44, 0, -7.2]]] },
  // 골목 BAR 간판이 지직거린다(내용: 낡은 간판)
  flicker: [[0, 1], [1.15, 1], [1.2, 0.15], [1.28, 1], [1.36, 0.25], [1.42, 1], [4.1, 1], [4.14, 0.2], [4.2, 1]],
  sound: {
    ambience: [
      { file: '../_shared/sound/rain_alley.wav', start: 0, end: 12, gain: -6, fade: 0.6, title: '골목의 비·물받이 소리', creator: 'Agent Audio(Stable Audio 3 Medium) 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 프로젝트 안에서만' },
      { file: '../_shared/sound/street_rain.wav', start: 4.4, end: 12, gain: -7, fade: 1.6, title: '빗속 번화가 먼 소음', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 프로젝트 안에서만' },
    ],
    cues: [
      { t: 1.15, type: 'neon', sound: '../_shared/sound/neon_buzz.wav', gain: -9, dur: 1.4, desc: '골목 BAR 간판 지직', layer: 'content', title: '네온 지직', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 프로젝트 안에서만' },
      { t: 5.0, type: 'car', sound: '../_shared/sound/car_wet_pass.wav', gain: -3, dur: 3.6, desc: '빈 택시가 젖은 길을 지나감', layer: 'content', title: '젖은 길 차 지나감', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 프로젝트 안에서만' },
    ],
  },
};

// ------------------------------------------------------------------ 팔레트(형태별 색 — 같은 물건, 다른 색감)
export function palette(style) {
  const base = {
    walls: ['#5d5a55', '#6b645c', '#4f5358', '#77706a', '#454a4f', '#6a5d52', '#5a5f66'], alleyL: '#57514a', alleyR: '#4d5054',
    asphalt: '#26282b', sidewalk: '#4b4b48', curb: '#7a7874', paint: '#d8d4c8', metal: '#2f3236', pipe: '#646a6c', dumpster: '#2f4a3a',
    bag: '#121315', crate: '#2a5a9a', ac: '#b9b9b2', door: '#3b4045', umbrella: '#7a1f2a', taxi: '#d9792a', shutter: '#8a8d90', roof: '#3a3c3f',
    sky: '#0a0e17', tower: ['#2a2e36', '#30343c', '#262a31'], cable: '#151618',
  };
  if (style === 'anime') return { ...base, walls: ['#4b5070', '#5a587a', '#404b66', '#67617c', '#3b435c', '#5c5372', '#4d5a74'], alleyL: '#434763', alleyR: '#3c4560',
    asphalt: '#1d2136', sidewalk: '#363b55', curb: '#5d6383', dumpster: '#2e5a5a', crate: '#2f66b8', ac: '#b9c0d8', door: '#353b56', umbrella: '#b02a4a', taxi: '#f08a2a',
    shutter: '#7c86a4', roof: '#2c3048', sky: '#0d1530', tower: ['#232a46', '#2a3150', '#1f2640'] };
  if (style === 'toon') return { ...base, walls: ['#7a5fa8', '#4f7fc4', '#c56a8c', '#4fa392', '#cf9a4f', '#6a6fd0', '#d06a5a'], alleyL: '#5c4f8f', alleyR: '#4a5a9a',
    asphalt: '#2c2852', sidewalk: '#4a447c', curb: '#8a84c0', paint: '#fff2c4', metal: '#3a3460', pipe: '#8c86c8', dumpster: '#3fae6a', bag: '#2a2448', crate: '#ff8a3a',
    ac: '#ecebf6', door: '#6a5ab0', umbrella: '#ff4f6a', taxi: '#ffb02e', shutter: '#b8b4e0', roof: '#3a3266', sky: '#1b1640', tower: ['#3a3270', '#33407a', '#2c2a60'], cable: '#1f1a34' };
  return base;
}

// 큰 전광판 그림(형태별로 따로 그림 — styles.md §3-1 '화면·광고판 내용'): semi 사진 느낌+주사선, anime 정리된 그림+번짐, toon 단순 색면·굵은 글자
function screenTex(style) {
  const w = 1024, h = 576, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const font = style === 'toon' ? '"Jua","Malgun Gothic",sans-serif' : '"Malgun Gothic","Noto Sans KR",sans-serif';
  if (style === 'toon') {
    g.fillStyle = '#2f6bff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd84a'; g.fillRect(0, h * 0.68, w, h * 0.32);
    g.fillStyle = '#ff4f6a'; g.beginPath(); g.arc(w * 0.3, h * 0.46, h * 0.26, Math.PI, 0); g.fill();   // 우산
    g.strokeStyle = '#1a1426'; g.lineWidth = 14; g.beginPath(); g.arc(w * 0.3, h * 0.46, h * 0.26, Math.PI, 0); g.closePath(); g.stroke();
    g.fillStyle = '#1a1426'; g.fillRect(w * 0.3 - 7, h * 0.46, 14, h * 0.2);
    g.font = `900 ${h * 0.2}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = '#1a1426'; g.lineWidth = 22; g.strokeText('밤새 비!', w * 0.68, h * 0.42); g.fillStyle = '#ffffff'; g.fillText('밤새 비!', w * 0.68, h * 0.42);
    g.font = `900 ${h * 0.13}px ${font}`; g.fillStyle = '#1a1426'; g.fillText('강수 확률 90%', w * 0.5, h * 0.84);
  } else {
    const gr = g.createLinearGradient(0, 0, 0, h);
    if (style === 'anime') { gr.addColorStop(0, '#1d2f6e'); gr.addColorStop(0.6, '#4b6fc0'); gr.addColorStop(1, '#9fb8ff'); }
    else { gr.addColorStop(0, '#07101e'); gr.addColorStop(0.55, '#1c3550'); gr.addColorStop(1, '#5d7488'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 빗방울 맺힌 유리 너머 도시(사진 느낌) / 구름과 빗줄기(그림)
    const r = mulberry(5);
    if (style === 'anime') {
      g.fillStyle = 'rgba(230,238,255,0.85)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(120 + i * 55, 150 + Math.sin(i) * 20, 60 + (i % 3) * 18, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(220,235,255,0.7)'; g.lineWidth = 4; for (let i = 0; i < 40; i++) { const x = r() * w * 0.55, y = 230 + r() * 260; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 10, y + 36); g.stroke(); }
      g.shadowColor = '#ffffff'; g.shadowBlur = 26;
    } else {
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${200 + r() * 55},${150 + r() * 80},${90 + r() * 120},${0.08 + r() * 0.25})`; g.beginPath(); g.arc(r() * w, h * 0.45 + r() * h * 0.5, 4 + r() * 26, 0, 7); g.fill(); }
      for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.18})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, 7); g.fill(); }
    }
    g.font = `800 ${h * 0.17}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
    g.fillText('밤새 비', w * 0.72, h * 0.36); g.shadowBlur = 0;
    g.font = `600 ${h * 0.09}px ${font}`; g.fillStyle = style === 'anime' ? '#fff3c4' : '#d8e6f0'; g.fillText('강수 확률 90%', w * 0.72, h * 0.6);
    if (style === 'semi') { for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y, w, 1.5); } const vg = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = vg; g.fillRect(0, 0, w, h); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.styleAware = true; return t;
}

export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ 세계 만들기 (형태별 차이: 팔레트·형태 규칙(F)·간판/실내 그리기(L)·표면)
// opts.surfaces: { wall, road } — semi 만 사진 표면(loadSurface) 재질을 넘긴다.
export function buildWorld(ctx, style, opts = {}) {
  const P = palette(style), F = formKit(ctx, style), L = litKit(ctx, style), toon = style === 'toon';
  const rnd = mulberry(11);
  const M = (preset, color, extra = {}) => { const { recipe, rep, ...e } = extra; const m = mat(ctx, preset, { color, ...e }); if (recipe) F.surface(m, recipe, { repeat: rep || [2, 2] }); return m; };
  const shadow = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const plain = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const geoBox = (w, h, d, x, y, z, r) => F.boxGeometry(w, h, d, r == null ? { round: 0 } : { r }).translate(x, y, z);
  const merged = (list, m) => shadow(new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), m));
  const K = (v) => F.chunk(v);      // toon 은 소품 비례를 통통하게(위치·간격에는 쓰지 않는다)

  // ---------------- 바닥: 골목 바닥·차도·인도·연석·차선
  const mAlley = opts.surfaces?.alley || M('rock', '#2e2d2b', { name: 'alley_floor_concrete', roughness: 0.8, recipe: 'concrete', rep: [2, 14] });
  if (!opts.surfaces?.alley) mAlley.color.set(style === 'toon' ? '#3a3468' : style === 'anime' ? '#262a40' : '#2e2d2b');
  const alleyFloor = plain(3.4, 0.1, 21, mAlley); alleyFloor.receiveShadow = true;
  ctx.add('alley_floor', at(alleyFloor, 0, -0.05, 9.5), { label: '골목 바닥', upgrade: { role: 'alley', outline: false } });
  const mRoad = opts.surfaces?.road || M('rock', P.asphalt, { name: 'street_asphalt', roughness: 0.75, recipe: 'asphalt', rep: [30, 6] });
  const road = plain(170, 0.1, 9, mRoad); road.receiveShadow = true;
  ctx.add('street_road', at(road, 30, -0.05, -7.5), { label: '차도', upgrade: { role: 'road', outline: false } });
  const mWalk = M('rock', P.sidewalk, { name: 'sidewalk_paving', roughness: 0.7, recipe: 'concrete', rep: [40, 2] });
  const walkN = plain(170, 0.12, 3, mWalk), walkS = plain(170, 0.12, 3, mWalk);
  walkN.receiveShadow = walkS.receiveShadow = true;
  ctx.add('sidewalk_near', at(walkN, 30, -0.04, -1.5), { upgrade: { role: 'sidewalk', outline: false } });
  ctx.add('sidewalk_far', at(walkS, 30, -0.04, -13.5), { upgrade: { role: 'sidewalk', outline: false } });
  const mCurb = M('rock', P.curb, { name: 'curb_stone', roughness: 0.65, recipe: 'concrete' });
  ctx.add('curbs', merged([geoBox(170, 0.16, 0.18, 30, 0.05, -3.0), geoBox(170, 0.16, 0.18, 30, 0.05, -12.0)], mCurb), { upgrade: { role: 'concrete', outline: false } });
  const mPaint = M('paint', P.paint, { name: 'road_paint', roughness: 0.5, clearcoat: 0, metalness: 0 });
  const lines = []; for (let x = -40; x < 112; x += 6) lines.push(geoBox(3, 0.012, 0.15, x, 0.006, -7.5));
  for (let k = 0; k < 7; k++) lines.push(geoBox(0.5, 0.012, 7.6, -5.5 + k * 1.1, 0.006, -7.5));   // 건널목
  ctx.add('road_marks', merged(lines, mPaint), { upgrade: { outline: false, role: 'road' } });

  // ---------------- 골목 양쪽 벽(왼쪽 벽엔 주방 뒷문 구멍 — 실제 실내를 넣는다)
  const wallL = opts.surfaces?.wallL || M('rock', P.alleyL, { name: 'alley_wall_left_plaster', roughness: 0.92, recipe: 'plaster', rep: [6, 4] });
  const wallR = opts.surfaces?.wallR || M('rock', P.alleyR, { name: 'alley_wall_right_concrete', roughness: 0.9, recipe: 'concrete', rep: [6, 4] });
  const doorZ0 = 8.6, doorZ1 = 9.8, doorH = 2.2;
  ctx.add('alley_wall_left', merged([
    geoBox(0.4, 12, 20 - doorZ1, -1.9, 6, (20 + doorZ1) / 2), geoBox(0.4, 12, doorZ0 - 0.4, -1.9, 6, (doorZ0 + 0.4) / 2),
    geoBox(0.4, 12 - doorH, doorZ1 - doorZ0, -1.9, doorH + (12 - doorH) / 2, (doorZ0 + doorZ1) / 2),
  ], wallL), { label: '골목 왼쪽 벽', upgrade: { role: 'building' } });
  ctx.add('alley_wall_right', merged([geoBox(0.4, 14, 19.6, 1.9, 7, 10.2)], wallR), { label: '골목 오른쪽 벽', upgrade: { role: 'building' } });
  ctx.add('alley_end_wall', at(plain(4.2, 10, 0.4, wallR), 0, 5, 20.2), { upgrade: { role: 'building' } });
  // 골목 입구 모서리 건물(큰길 쪽 정면 z=0, -z 를 봄)
  const mNearL = M('rock', P.walls[3], { name: 'near_left_building_plaster', roughness: 0.9, recipe: 'plaster', rep: [8, 4] });
  const mNearR = M('rock', P.walls[1], { name: 'near_right_building_tile', roughness: 0.6, recipe: 'concrete', rep: [8, 4] });
  ctx.add('near_left_block', merged([geoBox(30, 12, 20, -17.1, 6, 10.0, 0.05)], mNearL), { upgrade: { role: 'building' } });
  // 오른쪽 모서리 건물: 1층 x 9~19 는 가게(실제 실내가 들어갈 자리를 비움), 위층은 통째
  ctx.add('near_right_block', merged([geoBox(7.3, 4, 19.4, 5.35, 2, 10.3, 0.05), geoBox(10, 4, 16.2, 14, 2, 11.9, 0.05), geoBox(9, 4, 19.4, 23.5, 2, 10.3, 0.05),
    geoBox(26, 14, 19.4, 15.1, 11, 10.3, 0.05), geoBox(26, 0.18, 0.5, 15.1, 4.05, 0.45)], mNearR), { upgrade: { role: 'building' } });
  // 오른쪽 모서리 건물 1층: 셔터 내린 가게(영업 종료 — 사람이 없는 이유)
  const mShutter = M('steel', P.shutter, { name: 'shutter_metal', roughness: 0.55, recipe: 'metal-panel' });
  const ribs = F.repeat(() => new THREE.BoxGeometry(5.6, 0.05, 0.05), { rows: 30, dy: 0.1, origin: [6.0, 0.15, 0.62] });
  ctx.add('closed_shutter', merged([geoBox(5.8, 3.1, 0.06, 6.0, 1.55, 0.6), ribs], mShutter), { label: '셔터 내린 가게', upgrade: { role: 'metal' } });

  // 큰길 이쪽(오른쪽 모서리 건물 정면 z=0.6, -z 를 봄): 1층 가게(실제 실내) + 돌출 간판 + 위층 창 — 마지막 장면에서 거리 양쪽이 다 번화가로 보이게
  L.place('near_shop', L.room({ width: 9.6, depth: 3.4, height: 3.3, kind: 'restaurant', light: '#ffd9b0', lightIntensity: toon ? 20 : 16, seed: 21, prefix: 'near_shop' }), { position: [14, 0, 0.42], rotationY: Math.PI });
  ctx.add('near_storefront', at(L.storefront({ width: 9.6, height: 3.25, name: 'near_front' }), 14, 0, 0.42), { upgrade: { role: 'interior' } });
  ctx.get('near_storefront').rotation.y = Math.PI;
  const nsf = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 0.62), L.sign('near_shop_sign', '골목 곱창', { fg: '#ffe6b8', bg: '#5a120e', border: '#ff8a5a', w: 768, h: 128 }));
  nsf.rotation.y = Math.PI; ctx.add('near_shop_sign', at(nsf, 14, 3.66, 0.0), { label: '골목 곱창', upgrade: { outline: false } });
  const nearSigns = [];
  [[9.2, '노래연습장', '#7affd8', '#032a22', 5.2], [19.6, '찜질방', '#ffb0f0', '#2a0626', 5.6], [26.2, '코인 PC', '#ffe36a', '#1a1402', 5.0]].forEach(([x, t, fg, bg, y0], i) => {
    const sm = L.sign(`near_sign_${i}`, t, { fg, bg, vertical: true, w: 160, h: 160 * [...t].length + 60, border: fg });
    const g = new THREE.Group(), H = K(0.95 * [...t].length + 0.6), W = K(1.0);
    g.add(shadow(F.box(W + 0.12, H + 0.12, 0.22, M('steel', P.metal, { name: 'near_sign_frame_metal' }), { r: 0.03 })));
    for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sm); p.position.z = side * 0.115; if (side < 0) p.rotation.y = Math.PI; g.add(p); }
    g.rotation.y = Math.PI / 2; ctx.add(`near_sign_${i}`, at(g, x, y0 + H / 2, 0.6 - W / 2 - 0.25), { label: `간판 ${t}`, upgrade: { role: 'metal' } });
    nearSigns.push([x, fg]);
  });
  nearSigns.forEach(([x, c], i) => { const l = new THREE.PointLight(c, toon ? 30 : 22, 12, 2); l.position.set(x, 4.5, -2.2); ctx.light(`near_sign_light_${i}`, l); });
  // ---------------- 골목 소품(사실 비례 / toon 은 통통하게)
  const mMetal = M('steel', P.metal, { name: 'dark_metal', roughness: 0.6, recipe: 'metal' });
  const mPipe = M('steel', P.pipe, { name: 'pipe_metal', roughness: 0.5, recipe: 'metal' });
  // 물받이 홈통(세로 관) 3개
  const pipes = [];
  for (const [x, z] of [[-1.62, 15.2], [1.62, 12.6], [1.62, 5.1]]) { pipes.push(new THREE.CylinderGeometry(K(0.06), K(0.06), 11, F.seg(14)).translate(x, 5.5, z)); pipes.push(new THREE.CylinderGeometry(K(0.08), K(0.08), 0.12, F.seg(14)).translate(x, 3.5, z), new THREE.CylinderGeometry(K(0.08), K(0.08), 0.12, F.seg(14)).translate(x, 7.5, z)); }
  pipes.push(new THREE.CylinderGeometry(K(0.04), K(0.04), 3.0, F.seg(10)).rotateX(Math.PI / 2).translate(1.58, 2.7, 9.0));   // 가스관
  ctx.add('drain_pipes', merged(pipes, mPipe), { label: '홈통', upgrade: { role: 'metal' } });
  // 실외기 3대(벽에 붙음)
  const mAC = M('plastic-matte', P.ac, { name: 'ac_unit_plastic', roughness: 0.55, recipe: 'plastic' });
  const acs = [], grills = [];
  for (const [x, y, z, side] of [[1.42, 3.2, 14.2, 1], [1.42, 5.6, 7.4, 1], [-1.42, 4.4, 4.2, -1]]) {
    acs.push(geoBox(K(0.36), K(0.62), K(0.8), x - side * 0.02, y, z, 0.03));
    grills.push(new THREE.TorusGeometry(K(0.2), K(0.018), 6, F.seg(20)).rotateY(Math.PI / 2).translate(x - side * K(0.19), y, z - 0.05));
    grills.push(new THREE.CylinderGeometry(0.015, 0.015, K(0.4), 6).translate(x - side * K(0.19), y, z - 0.05));
  }
  ctx.add('ac_units', merged(acs, mAC), { label: '실외기', upgrade: { role: 'plastic' } });
  ctx.add('ac_grills', merged(grills, mMetal), { upgrade: { role: 'metal' } });
  // 쓰레기 수거함(녹색) + 뚜껑, 검은 봉투 더미, 플라스틱 상자 탑
  const mDump = M('paint', P.dumpster, { name: 'dumpster_paint', roughness: 0.55, clearcoat: 0.2, recipe: 'paint' });
  const dumpster = new THREE.Group();
  dumpster.add(shadow(F.box(K(1.0), K(1.05), K(1.7), mDump, { r: 0.04 }))); dumpster.children[0].position.y = K(1.05) / 2 + 0.12;
  const lid = shadow(F.box(K(1.08), 0.06, K(1.78), M('plastic-matte', style === 'toon' ? '#2a7a52' : '#1d2a22', { name: 'dumpster_lid_plastic' }), { r: 0.02 })); lid.position.set(0, K(1.05) + 0.16, 0); lid.rotation.z = -0.06; dumpster.add(lid);
  for (const [dx, dz] of [[-0.35, -0.65], [0.35, -0.65], [-0.35, 0.65], [0.35, 0.65]]) { const w = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, F.seg(12)).rotateZ(Math.PI / 2), mMetal)); w.position.set(K(dx), 0.06, K(dz)); dumpster.add(w); }
  ctx.add('dumpster', at(dumpster, 1.08, 0, 11.6), { label: '쓰레기 수거함', important: false, upgrade: { role: 'metal' } });
  const mBag = M('plastic-gloss', P.bag, { name: 'trash_bag_plastic', roughness: 0.28, clearcoat: 0.4 });
  const bags = [];
  for (let i = 0; i < 6; i++) { const g = new THREE.IcosahedronGeometry(K(0.28 + rnd() * 0.12), F.ico(2)); g.scale(1, 0.8, 1.05); g.translate(1.15 + (rnd() - 0.5) * 0.5, K(0.22) + (i > 3 ? 0.3 : 0), 12.4 + i * 0.32 + (rnd() - 0.5) * 0.2); bags.push(g); }
  ctx.add('trash_bags', merged(bags, mBag), { label: '쓰레기 봉투', upgrade: { role: 'plastic' } });
  const mCrate = M('plastic-matte', P.crate, { name: 'crate_plastic', roughness: 0.5, recipe: 'plastic' });
  const crates = []; for (let i = 0; i < 4; i++) crates.push(geoBox(K(0.55), K(0.32), K(0.4), -1.3 + (i % 2) * 0.02, K(0.16) + i * K(0.33), 6.6 + (i % 2) * 0.05, 0.02));
  crates.push(geoBox(K(0.55), K(0.32), K(0.4), -1.3, K(0.16), 7.15, 0.02));
  ctx.add('crates', merged(crates, mCrate), { label: '상자 더미', upgrade: { role: 'plastic' } });
  // 벽에 기대 둔 우산(누군가 두고 간 흔적)
  const mUmb = M('fabric', P.umbrella, { name: 'umbrella_fabric', roughness: 0.6 });
  const umb = new THREE.Group();
  const canopy = shadow(new THREE.Mesh(new THREE.ConeGeometry(K(0.09), 0.72, F.seg(8)), mUmb)); canopy.position.y = 0.52; umb.add(canopy);
  const shaft = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.95, 6), mMetal)); shaft.position.y = 0.48; umb.add(shaft);
  const handle = shadow(new THREE.Mesh(new THREE.TorusGeometry(K(0.045), K(0.012), 6, 12, Math.PI), M('wood', '#3a2418', { name: 'umbrella_handle_wood' }))); handle.position.y = 0.98; handle.rotation.z = Math.PI; umb.add(handle);
  umb.rotation.z = 0.2; ctx.add('umbrella', at(umb, -1.55, 0, 10.6), { label: '두고 간 우산', upgrade: { role: 'fabric' } });
  // 주방 뒷문: 열린 철문 + 문틀 + 계단 + 그 위 갓등(따뜻한 빛) — 문 너머는 실제 실내(L.room)
  const mDoor = M('steel', P.door, { name: 'back_door_metal', roughness: 0.5, recipe: 'metal-panel' });
  const door = shadow(F.box(0.05, 2.1, 1.12, mDoor, { r: 0.01 })); door.geometry.translate(0, 1.05, 0.56);
  ctx.add('back_door', at(door, -1.68, 0.02, doorZ1 - 0.04), { label: '열린 뒷문', upgrade: { role: 'metal' } });
  ctx.get('back_door').rotation.y = 0.45;   // 골목 쪽으로 조금 열림(빛이 새어 나옴)
  ctx.add('door_step', shadow(at(F.box(0.5, 0.14, 1.5, M('rock', '#56534e', { name: 'door_step_concrete', recipe: 'concrete' }), { r: 0.02 }), -1.45, 0.07, (doorZ0 + doorZ1) / 2)), { upgrade: { role: 'concrete' } });
  const kitchen = L.room({ width: 3.2, depth: 3.0, height: 2.8, kind: 'restaurant', light: '#ffcf96', lightIntensity: 16, seed: 4, prefix: 'kitchen' });
  L.place('kitchen_room', kitchen, { position: [-2.1, 0, (doorZ0 + doorZ1) / 2], rotationY: Math.PI / 2 });
  const lampMat = L.sign('lamp_bulb_glow', ' ', { bg: '#ffd9a0', fg: '#ffd9a0', w: 32, h: 32, intensity: toon ? 2.2 : 3 });
  const lamp = new THREE.Group();
  lamp.add(shadow(new THREE.Mesh(new THREE.ConeGeometry(K(0.22), K(0.16), F.seg(16), 1, true), M('steel', '#3a3d40', { name: 'lamp_shade_metal', side: THREE.DoubleSide })))); lamp.children[0].position.y = 0.1;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(K(0.06), F.seg(12), 8), lampMat); bulb.position.y = 0.02; lamp.add(bulb);
  const arm = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6).rotateZ(Math.PI / 2), mMetal)); arm.position.set(-0.25, 0.18, 0); lamp.add(arm);
  ctx.add('door_lamp', at(lamp, -1.25, 2.65, (doorZ0 + doorZ1) / 2), { label: '뒷문 갓등', upgrade: { role: 'metal' } });
  const doorLight = new THREE.PointLight('#ffc98a', toon ? 9 : 7, 9, 2); doorLight.position.set(-1.25, 2.5, (doorZ0 + doorZ1) / 2); ctx.light('door_lamp_light', doorLight);
  // 골목 BAR 간판(오른쪽 벽, 작고 낡음 — 지직거림)
  const barSign = new THREE.Group();
  barSign.add(shadow(F.box(0.12, K(0.5), K(1.25), mMetal, { r: 0.02 })));
  const barFace = new THREE.Mesh(new THREE.PlaneGeometry(K(1.15), K(0.42)), L.sign('sign_alley_bar', 'BAR 끝집', { fg: '#7ff3ff', bg: '#062028', w: 512, h: 192, border: '#2fd9ff' }));
  barFace.rotation.y = -Math.PI / 2; barFace.position.x = -0.065; barSign.add(barFace);
  ctx.add('alley_bar_sign', at(barSign, 1.64, 3.0, 4.0), { label: '골목 BAR 간판', upgrade: { role: 'metal' } });
  const barLight = new THREE.PointLight('#4fe3ff', 6, 7, 2); barLight.position.set(1.2, 2.9, 4.0); ctx.light('alley_bar_light', barLight);
  // 골목 위 전깃줄(가는 관) — 하늘 앞의 선
  const mCable = M('rubber', P.cable, { name: 'overhead_cable_rubber' });
  const cables = [];
  for (const [z0, z1, y0, sag] of [[16, 14.5, 6.2, 0.5], [11, 12.2, 7.0, 0.7], [6.5, 5.8, 5.6, 0.45], [2.4, 3.1, 7.6, 0.8], [13, 4, 8.8, 0.3]]) {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-1.7, y0, z0), new THREE.Vector3(0, y0 - sag, (z0 + z1) / 2), new THREE.Vector3(1.7, y0 + 0.2, z1));
    cables.push(new THREE.TubeGeometry(c, 16, toon ? 0.03 : 0.014, 5, false));
  }
  ctx.add('overhead_cables', merged(cables, mCable), { upgrade: { role: 'metal', outline: false } });

  // ---------------- 건너편 번화가 건물(정면 z=-15). 1층 = 실제 실내(가게) 또는 셔터, 위층 = 창(먼 창은 형태별로 그린 그림), 간판(형태별 그림)
  const winGeo = { dark: [], warm: [], cool: [], blinds: [], tv: [] };
  const frames = [];
  { const r2 = mulberry(31); for (let fy = 5.2; fy < 16.5; fy += 3) for (let x = 3.0; x < 27.5; x += 1.9) { const r = r2(); const kind = r < 0.5 ? 'dark' : r < 0.72 ? 'warm' : r < 0.86 ? 'cool' : r < 0.95 ? 'blinds' : 'tv';
    winGeo[kind].push(new THREE.BoxGeometry(K(1.1), 1.45, 0.04).translate(x, fy + 0.75, 0.58)); frames.push(geoBox(K(1.26), 0.1, 0.16, x, fy - 0.02, 0.54)); } }
  const BUILD = [
    { id: 'bld_1', x: -13, w: 8, h: 18, shop: null, signs: [{ t: '노래방', fg: '#ff7ae0', bg: '#2a0626', v: true, side: 'L', h: 6 }] },
    { id: 'bld_2', x: -4.5, w: 9, h: 24, shop: { kind: 'store', light: '#eef6ff', name: '24시 편의점', fg: '#ffffff', bg: '#0b6b3a', border: '#7cffb0' }, signs: [{ t: 'PC방', fg: '#7fd0ff', bg: '#051a2e', v: false, y: 9.5, w: 4.2, hh: 1.4 }] },
    { id: 'bld_3', x: 4.5, w: 9, h: 30, shop: { kind: 'cafe', light: '#ffd7a3', name: '커피 숲', fg: '#ffe9c0', bg: '#3a1f12', border: '#ffb86a' }, screen: true, signs: [{ t: '호프', fg: '#ffd04a', bg: '#2a1a02', v: true, side: 'R', h: 5 }] },
    { id: 'bld_4', x: 13.5, w: 9, h: 21, shop: { kind: 'pharmacy', light: '#f2fff6', name: '온누리 약국', fg: '#ffffff', bg: '#0a5a2a', border: '#9effc0' }, signs: [{ t: '당구장', fg: '#ff5a5a', bg: '#2a0606', v: false, y: 8.4, w: 4.6, hh: 1.3 }, { t: '라멘', fg: '#fff2d0', bg: '#9a1010', v: true, side: 'R', h: 3.6, y0: 4.6 }] },
    { id: 'bld_5', x: 22.5, w: 9, h: 26, shop: { kind: 'restaurant', light: '#ffe2b8', name: '밤부엌', fg: '#fff0d8', bg: '#4a1a10', border: '#ff9a5a' }, signs: [{ t: 'BAR 月', fg: '#c9a0ff', bg: '#16082a', v: true, side: 'L', h: 5.5 }] },
    { id: 'bld_6', x: 31.5, w: 9, h: 17, shop: null, signs: [{ t: '치킨', fg: '#ffb03a', bg: '#2a1402', v: false, y: 6.0, w: 3.6, hh: 1.3 }] },
    { id: 'bld_7', x: 40.5, w: 9, h: 23, shop: { kind: 'store', light: '#eaf4ff', name: '마트 24', fg: '#ffffff', bg: '#123a8a', border: '#7ab0ff' }, signs: [{ t: '모텔', fg: '#ff6ab0', bg: '#2a0618', v: true, side: 'L', h: 4.4 }] },
    { id: 'bld_8', x: 49.5, w: 9, h: 28, shop: null, signs: [{ t: '노래방', fg: '#6affff', bg: '#022424', v: false, y: 7.0, w: 4.4, hh: 1.4 }] },
  ];
  const signLights = [];
  BUILD.forEach((b, bi) => {
    const D = 13, z0 = -15, mWall = M('rock', P.walls[bi % P.walls.length], { name: `${b.id}_facade_concrete`, roughness: 0.8 + rnd() * 0.15, recipe: bi % 2 ? 'concrete' : 'plaster', rep: [4, 6] });
    const parts = [geoBox(b.w, b.h - 4, D, b.x, 4 + (b.h - 4) / 2, z0 - D / 2, 0.04)];
    parts.push(geoBox(0.5, 4, 3.6, b.x - b.w / 2 + 0.25, 2, z0 - 1.8), geoBox(0.5, 4, 3.6, b.x + b.w / 2 - 0.25, 2, z0 - 1.8), geoBox(b.w, 4, D - 3.6, b.x, 2, z0 - 3.6 - (D - 3.6) / 2));
    parts.push(geoBox(b.w, 0.18, 0.5, b.x, 4.05, z0 + 0.2));   // 층 사이 띠
    ctx.add(b.id, merged(parts, mWall), { label: `건너편 건물 ${bi + 1}`, upgrade: { role: 'building' } });
    // 위층 창
    const cols = Math.floor((b.w - 1) / 1.9), dx = (b.w - 1) / cols;
    for (let fy = 5.2; fy < b.h - 1.2; fy += 3) for (let c = 0; c < cols; c++) {
      const wx = b.x - (b.w - 1) / 2 + dx * (c + 0.5), r = rnd();
      const kind = r < 0.55 ? 'dark' : r < 0.75 ? 'warm' : r < 0.87 ? 'cool' : r < 0.95 ? 'blinds' : 'tv';
      winGeo[kind].push(new THREE.BoxGeometry(K(1.1), 1.45, 0.04).translate(wx, fy + 0.75, z0 + 0.02));
      frames.push(geoBox(K(1.26), 0.1, 0.16, wx, fy - 0.02, z0 + 0.06), geoBox(K(1.26), 0.08, 0.1, wx, fy + 1.52, z0 + 0.04));
    }
    // 1층 가게: 실제 실내 + 진열창 + 가게 이름 간판(형태별 그림)
    const sw = b.w - 1.0;
    if (b.shop) {
      L.place(`${b.id}_shop`, L.room({ width: sw, depth: 3.4, height: 3.3, kind: b.shop.kind, light: b.shop.light, lightIntensity: toon ? 20 : 16, seed: 3 + bi, prefix: `${b.id}_shop` }), { position: [b.x, 0, z0] });
      ctx.add(`${b.id}_storefront`, at(L.storefront({ width: sw, height: 3.25, name: `${b.id}_front` }), b.x, 0, z0 + 0.02), { upgrade: { role: 'interior' } });
      const fascia = new THREE.Mesh(new THREE.PlaneGeometry(sw * 0.8, 0.62), L.sign(`${b.id}_shop_sign`, b.shop.name, { fg: b.shop.fg, bg: b.shop.bg, border: b.shop.border, w: 768, h: 128 }));
      ctx.add(`${b.id}_shop_sign`, at(fascia, b.x, 3.66, z0 + 0.46), { label: b.shop.name, upgrade: { outline: false } });
    } else {
      ctx.add(`${b.id}_shutter`, merged([geoBox(sw, 3.2, 0.06, b.x, 1.6, z0 + 0.03), F.repeat(() => new THREE.BoxGeometry(sw - 0.1, 0.05, 0.05), { rows: 30, dy: 0.105, origin: [b.x, 0.15, z0 + 0.07] })], mShutter), { upgrade: { role: 'metal' } });
    }
    // 간판
    b.signs.forEach((s, si) => {
      const sid = `${b.id}_sign_${si}`;
      const sm = L.sign(sid, s.t, { fg: s.fg, bg: s.bg, vertical: s.v, w: s.v ? 160 : 640, h: s.v ? 160 * [...s.t].length + 60 : 200, border: s.fg });
      const g = new THREE.Group();
      if (s.v) {   // 돌출 세로 간판(벽에서 튀어나옴, 양면)
        const H = K(s.h), W = K(1.05), y0 = s.y0 ?? 5.0;
        g.add(shadow(F.box(W + 0.12, H + 0.12, 0.22, mMetal, { r: 0.03 })));
        for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sm); p.position.z = side * 0.115; if (side < 0) p.rotation.y = Math.PI; g.add(p); }
        g.rotation.y = Math.PI / 2;
        at(g, b.x + (s.side === 'L' ? -b.w / 2 + 0.6 : b.w / 2 - 0.6), y0 + H / 2, z0 + W / 2 + 0.25);
      } else {     // 정면 가로 간판
        const W = K(s.w), H = K(s.hh);
        g.add(shadow(F.box(W + 0.14, H + 0.14, 0.18, mMetal, { r: 0.03 })));
        const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sm); p.position.z = 0.095; g.add(p);
        at(g, b.x + (si % 2 ? 1.2 : -0.8), s.y, z0 + 0.12);
      }
      ctx.add(sid, g, { label: `간판 ${s.t}`, upgrade: { role: 'metal' } });
      signLights.push([g.position.clone(), s.fg]);
    });
    // 전광판
    if (b.screen) {
      const sm = mat(ctx, 'emissive', { color: '#ffffff', emissive: '#ffffff', emissiveIntensity: style === 'semi' ? 1.1 : style === 'anime' ? 1.5 : 1.3, roughness: 0.3, name: 'led_billboard_screen' });
      sm.map = screenTex(style); sm.emissiveMap = sm.map; sm.userData.styleAware = true; sm.userData.anime = { fog: false };
      const scr = new THREE.Group();
      scr.add(shadow(F.box(K(7.4), K(4.3), 0.3, mMetal, { r: 0.05 })));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(K(7.0), K(3.94)), sm); face.position.z = 0.16; scr.add(face);
      ctx.add('led_billboard', at(scr, b.x, 15.5, z0 + 0.25), { label: '전광판', upgrade: { role: 'metal' } });
      const sl = new THREE.PointLight('#8fb8ff', toon ? 60 : 45, 26, 2); sl.position.set(b.x, 14, z0 + 3); ctx.light('billboard_light', sl);
    }
    // 옥상 난간
    ctx.add(`${b.id}_roof`, merged([geoBox(b.w + 0.2, 0.5, 0.25, b.x, b.h + 0.25, z0 + 0.1, 0.03), geoBox(K(1.6), K(1.4), K(1.6), b.x + b.w * 0.25, b.h + 0.7, z0 - 4, 0.05)], M('rock', P.roof, { name: `${b.id}_roof_concrete`, recipe: 'concrete' })), { upgrade: { role: 'building' } });
  });
  // 창(먼 창 = 형태별로 그린 그림, 어두운 창 = 실제 유리)
  const mDarkWin = M('glass-tinted', '#141a22', { name: 'dark_window_glass', transmission: 0, roughness: 0.08, metalness: 0.2 });
  if (style !== 'semi') mDarkWin.color.set(style === 'toon' ? '#2a2a5a' : '#1a2140');
  ctx.add('far_windows_dark', merged(winGeo.dark, mDarkWin), { upgrade: { role: 'glass', outline: false } });
  ['warm', 'cool', 'blinds', 'tv'].forEach((k, i) => { if (winGeo[k].length) ctx.add(`far_windows_${k}`, new THREE.Mesh(mergeGeometries(winGeo[k]), L.windowMat(`lit_pane_${k}`, k, 20 + i)), { upgrade: { outline: false } }); });
  ctx.add('far_window_frames', merged(frames, M('aluminum', '#3c4046', { name: 'window_frame_aluminum', roughness: 0.5 })), { upgrade: { role: 'metal' } });
  // 간판 빛이 젖은 길을 물들이게 실제 조명(색광) — 간판 몇 개에만
  [0, 1, 3, 5, 7].forEach((k, i) => { const s = signLights[k]; if (!s) return; const pl = new THREE.PointLight(s[1], toon ? 40 : 30, 16, 2); pl.position.set(s[0].x, Math.min(s[0].y, 7), -11.5); ctx.light(`sign_glow_${i}`, pl); });

  // 골목 입구 오른쪽 모서리 돌출 간판(포차) — 골목 안에서 보이는 첫 번째 강한 색
  const pocha = new THREE.Group();
  const pm = L.sign('sign_pocha', '포차', { fg: '#ffdf6a', bg: '#b0121c', vertical: true, w: 160, h: 380, border: '#ffe9a0' });
  pocha.add(shadow(F.box(0.22, K(3.2), K(1.0), mMetal, { r: 0.03 })));
  for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(K(0.9), K(3.0)), pm); p.position.x = side * 0.115; p.rotation.y = side * Math.PI / 2; pocha.add(p); }
  ctx.add('sign_pocha', at(pocha, 2.4, 4.6, -0.6), { label: '포차 간판', upgrade: { role: 'metal' } });
  const pl = new THREE.PointLight('#ff5a3a', toon ? 34 : 26, 12, 2); pl.position.set(1.6, 3.6, -1.0); ctx.light('pocha_light', pl);
  // 왼쪽 모서리: 분홍 네온 띠(관 모양) — 골목 입구 왼쪽 벽을 물들임
  const neonM = mat(ctx, 'emissive', { color: '#ffffff', emissive: '#ff4fd8', emissiveIntensity: toon ? 2.2 : 2.6, name: 'neon_tube_pink' });
  const pts = []; for (let i = 0; i <= 24; i++) pts.push(new THREE.Vector3(-2.1 - i * 0.25, 3.4 + Math.sin(i * 0.8) * 0.18, -0.08));
  ctx.add('neon_tube_left', new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, toon ? 0.05 : 0.025, 8), neonM), { upgrade: { outline: false } });
  const nl = new THREE.PointLight('#ff4fd8', toon ? 22 : 16, 10, 2); nl.position.set(-3.5, 3.2, -1.2); ctx.light('neon_left_light', nl);

  // 가로등(건너편 인도) 2개
  const mPole = M('steel', '#3a3e44', { name: 'street_lamp_pole_steel', roughness: 0.45, recipe: 'metal' });
  const lampHead = L.sign('street_lamp_head', ' ', { bg: '#ffcf8a', fg: '#ffcf8a', w: 32, h: 32, intensity: toon ? 2 : 2.6 });
  [[-8, 'a'], [18, 'b']].forEach(([x, k]) => {
    const g = new THREE.Group();
    g.add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(K(0.08), K(0.11), 7, F.seg(12)).translate(0, 3.5, 0), mPole)));
    g.add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8).rotateX(Math.PI / 2).translate(0, 7, 0.8), mPole)));
    const hd = new THREE.Mesh(F.boxGeometry(K(0.4), 0.12, K(0.7), { r: 0.03 }).translate(0, 6.95, 1.6), lampHead); g.add(hd);
    ctx.add(`street_lamp_${k}`, at(g, x, 0, -12.6), { upgrade: { role: 'metal' } });
    const l = new THREE.PointLight('#ffc070', toon ? 40 : 34, 14, 2); l.position.set(x, 6.6, -11.0); ctx.light(`street_lamp_${k}_light`, l);
  });

  // 먼 고층 건물(스카이라인) — 창은 그림, 옥상 항공 경고등
  const towerWin = { warm: [], cool: [] }, towers = [];
  for (let i = 0; i < 7; i++) {
    const x = -20 + i * 9 + rnd() * 3, w = 7 + rnd() * 4, h = 34 + rnd() * 26, z = -36 - rnd() * 8;
    towers.push(geoBox(w, h, 8, x, h / 2, z - 4));
    for (let fy = 6; fy < h - 2; fy += 2.6) for (let c = 0; c < Math.floor(w / 1.6); c++) { if (rnd() < 0.7) continue; (rnd() < 0.6 ? towerWin.warm : towerWin.cool).push(new THREE.BoxGeometry(0.9, 1.2, 0.04).translate(x - w / 2 + 0.8 + c * 1.6, fy, z + 0.03)); }
  }
  ctx.add('skyline_towers', merged(towers, M('rock', P.tower[0], { name: 'skyline_tower_concrete', roughness: 0.85 })), { label: '먼 고층 건물', upgrade: { role: 'building' } });
  ctx.add('skyline_windows_warm', new THREE.Mesh(mergeGeometries(towerWin.warm), L.windowMat('lit_pane_far_warm', 'warm', 40, 0.7)), { upgrade: { outline: false } });
  ctx.add('skyline_windows_cool', new THREE.Mesh(mergeGeometries(towerWin.cool), L.windowMat('lit_pane_far_cool', 'cool', 41, 0.6)), { upgrade: { outline: false } });

  // 거리 저 멀리(x 58~110) 양쪽으로 이어지는 건물 줄 — 길 끝이 빈 하늘로 끝나지 않게(창·작은 간판은 형태별 그림)
  { const r3 = mulberry(77), blocks = [], wW = [], wC = [];
    for (const side of [-1, 1]) for (let x = side < 0 ? 58 : 32.5; x < 112; x += 7 + r3() * 3) {
      const w = 6 + r3() * 3, h = 12 + r3() * 18, zf = side < 0 ? -15 : 0.6, d = 12, zc = side < 0 ? zf - d / 2 : zf + d / 2;
      blocks.push(geoBox(w, h, d, x, h / 2, zc));
      for (let fy = 5; fy < h - 1.5; fy += 3) for (let c = 0; c < Math.floor(w / 1.9); c++) { if (r3() < 0.55) continue; (r3() < 0.6 ? wW : wC).push(new THREE.BoxGeometry(1.0, 1.3, 0.04).translate(x - w / 2 + 1.0 + c * 1.9, fy + 0.7, zf - side * 0.03)); }
      if (r3() < 0.6) { const t = ['술집', '고기', 'PC', '노래', '24시', '분식', '호텔'][Math.floor(r3() * 7)], fg = ['#ff6ad0', '#6affe0', '#ffd24a', '#ff5a5a', '#8ab4ff'][Math.floor(r3() * 5)];
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(K(3.2), K(1.0)), L.sign(`far_row_sign_${blocks.length}`, t, { fg, bg: '#120a14', w: 384, h: 120, border: fg }));
        if (side > 0) sg.rotation.y = Math.PI; ctx.add(`far_row_sign_${blocks.length}`, at(sg, x, 3.7 + r3() * 3, zf - side * 0.08), { upgrade: { outline: false } }); }
    }
    ctx.add('far_row_blocks', merged(blocks, M('rock', P.tower[1], { name: 'far_row_concrete', roughness: 0.85 })), { label: '먼 거리 건물 줄', upgrade: { role: 'building' } });
    ctx.add('far_row_windows_warm', new THREE.Mesh(mergeGeometries(wW), L.windowMat('lit_pane_row_warm', 'warm', 50, 0.8)), { upgrade: { outline: false } });
    ctx.add('far_row_windows_cool', new THREE.Mesh(mergeGeometries(wC), L.windowMat('lit_pane_row_cool', 'cool', 51, 0.7)), { upgrade: { outline: false } });
  }

  // ---------------- 빈 택시(지붕 표시등 = 형태별 간판 그림)
  const mTaxi = M('paint', P.taxi, { name: 'taxi_body_paint', roughness: 0.3, recipe: 'paint' });
  const mTire = M('rubber', '#141416', { name: 'taxi_tire_rubber' });
  const taxi = new THREE.Group();
  taxi.add(shadow(at(F.box(4.5, K(0.75), K(1.8), mTaxi, { r: 0.12 }), 0, 0.68, 0)));
  taxi.add(shadow(at(F.box(K(2.3), K(0.62), K(1.62), M('glass-tinted', '#1a222c', { name: 'taxi_cabin_glass', transmission: 0, roughness: 0.06, metalness: 0.3 }), { r: 0.14 }), -0.2, 1.28, 0)));
  for (const [dx, dz] of [[-1.45, 0.82], [1.45, 0.82], [-1.45, -0.82], [1.45, -0.82]]) taxi.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(K(0.33), K(0.33), 0.24, F.seg(18)).rotateX(Math.PI / 2), mTire), dx, 0.33, dz)));
  const roofSign = new THREE.Mesh(F.boxGeometry(K(0.7), K(0.22), K(0.3), { r: 0.04 }), L.sign('taxi_roof_sign', '빈차', { fg: '#ff3a3a', bg: '#fff6e0', w: 256, h: 96 }));
  roofSign.position.set(-0.2, 1.72, 0); taxi.add(roofSign);
  const hlMat = L.sign('taxi_headlight', ' ', { bg: '#fffbe8', fg: '#fffbe8', w: 32, h: 32, intensity: 4 }), tlMat = L.sign('taxi_taillight', ' ', { bg: '#ff2020', fg: '#ff2020', w: 32, h: 32, intensity: 3 });
  for (const dz of [0.6, -0.6]) { taxi.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.36), hlMat), 2.26, 0.75, dz)); taxi.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.4), tlMat), -2.26, 0.8, dz)); }
  ctx.add('taxi', at(taxi, ...CONTENT.taxi.keys[0][1]), { label: '빈 택시', important: false, upgrade: { role: 'vehicle' } });
  const hl = new THREE.PointLight('#fff2d0', 30, 14, 2); hl.position.set(3.4, 0.9, 0); ctx.light('taxi_headlight_light', hl, { parent: 'taxi' });

  return { P, F, L };
}

/** 내용 키프레임(택시 이동, 간판 지직) — 이동 '방식'은 내용이라 세 형태가 같다. */
export function contentKeys(tl) {
  tl.key('taxi', 'position', CONTENT.taxi.keys.map(([t, p], i) => [t, p, i ? 'linear' : undefined]));
  tl.key('alley_bar_light', 'intensity', CONTENT.flicker.map(([t, v]) => [t, 6 * v, 'step']));
  tl.key('alley_bar_sign', 'material.emissiveIntensity', CONTENT.flicker.map(([t, v]) => [t, 1.6 * v, 'step']));
}
