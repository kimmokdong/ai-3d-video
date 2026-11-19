// 비 오는 골목, 네온 거리 — 공통 (가) 내용 뼈대 + 세계 만들기. 세 형태(semi 실사형 · anime 일본 애니메이션풍 · toon 3D 카툰)가 같이 쓴다.
// node ../_shared/sync.js 로 각 폴더에 복사한다(각 폴더의 content.js 는 사본 — 여기서 고친다).
// 장면: 비 내리는 밤, 좁은 뒷골목 바닥 가까이에서 출발 → 골목 끝의 불빛을 향해 천천히 걸어 나감 → 큰길로 나서며 오른쪽으로 고개를 들면
//       맞은편 건물들의 세로 간판·네온이 쏟아진다. 택시 한 대가 젖은 길에 불빛을 끌며 지나간다. 사람·동물 없음(늦은 밤 비 — 자연스러운 빈 거리).
// 좌표: y 위, 골목은 z 0~26(카메라는 −z 로 걸어 나옴), 큰길은 x 방향(차도 z −14~−4), 맞은편 건물 앞면 z = −18.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { formKit } from './runtime/kit/form.js';
import { mat } from './runtime/kit/materials.js';
import { rain, particles } from './runtime/kit/fx.js';
import { wetReflector } from './runtime/kit/env.js';
import { loadSurface } from './runtime/kit/assets.js';
import { EASE } from './runtime/kit/ease.js';

// ---------------------------------------------------------------- (가) 내용 뼈대 — 스타일과 무관
export const CONTENT = {
  duration: 12,
  scenes: [
    { id: 's1', label: '빗속 뒷골목', start: 0, end: 4 },
    { id: 's2', label: '골목 끝의 불빛', start: 4, end: 8 },
    { id: 's3', label: '네온 번화가', start: 8, end: 12 },
  ],
  // 카메라 걸음(위치·시선). 골목 바닥 가까이 → 눈높이 → 큰길에서 오른쪽 위로
  camera: {
    position: [[0, [0.35, 0.42, 19.5]], [2.5, [0.25, 0.7, 15.5]], [4.5, [0.1, 1.15, 11]], [7, [-0.05, 1.55, 4.2]], [8.6, [0.0, 1.62, 0.6]], [10.2, [0.25, 1.64, -1.6]], [12, [0.55, 1.66, -2.7]]],
    target: [[0, [0.15, 1.0, 0]], [4.5, [0.0, 1.9, -8]], [7, [0.2, 2.6, -17]], [8.6, [1.8, 2.6, -17]], [10.4, [6.0, 3.8, -17]], [12, [11.5, 8.2, -17]]],
  },
  taxi: { t0: 8.4, t1: 12, x0: -17, x1: 26, z: -6.6 },   // 가까운 차로(+x 방향 주행) 약 43 km/h — 9.6~10.6초에 화면을 가로지름
  signal: { green: 6.5 },                                  // 횡단보도 신호가 빨강 → 초록
  flicker: [[2.1, 2.45], [6.05, 6.25], [10.9, 11.0]],      // 골목 '호프' 간판이 지직거리는 구간
};

// ---------------------------------------------------------------- 배치 상수
export const ALLEY = { x0: -1.5, x1: 1.5, z0: 0, z1: 26 };
export const ROAD = { z0: -14, z1: -4, y: -0.15 };
export const FAR_Z = -18;
export const groundY = (x, z) => (z < ROAD.z1 && z > ROAD.z0 ? ROAD.y : 0);

const smooth = (a, b, u) => a + (b - a) * EASE.inOutSine(Math.min(1, Math.max(0, u)));
export function lerpKeys(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [ta, a] = keys[i - 1], [tb, b] = keys[i]; return a.map((v, k) => smooth(v, b[k], (t - ta) / (tb - ta))); }
  return keys[keys.length - 1][1];
}

// ---------------------------------------------------------------- 형태 도우미
const merged = (list) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }), false);
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r, h, x = 0, y = 0, z = 0, seg = 12, axis = 'y') => { const g = new THREE.CylinderGeometry(r, r, h, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
const tube = (pts, r, seg = 24, rad = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad, false);
/** 늘어진 전선(두 점 사이 처짐) */
const wire = (a, b, sag, r = 0.012) => { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]); } return tube(pts, r, 16, 4); };
/** 월드 좌표로 UV(면 방향별 상자 투영) — 큰 벽·바닥의 질감이 크기와 상관없이 같은 비율로 */
function worldUV(geo, s = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / s; uv[i * 2 + 1] = v / s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 재질별로 모아 하나의 그룹(재질당 메시 1개)으로. 질감 있는 재질은 월드 UV. */
function assembly() {
  const parts = new Map();
  return {
    put(m, ...geos) { if (!parts.has(m)) parts.set(m, []); for (const g of geos) parts.get(m).push(m.userData.uvScale ? worldUV(g, m.userData.uvScale) : g); },
    build({ cast = true, receive = true } = {}) {
      const g = new THREE.Group();
      for (const [m, list] of parts) { const mesh = new THREE.Mesh(merged(list), m); mesh.name = (m.name || 'part'); mesh.castShadow = cast; mesh.receiveShadow = receive; g.add(mesh); }
      return g;
    },
  };
}

// ---------------------------------------------------------------- 캔버스 질감(사진 질감이 없는 벽·간판) — GLB 에 그대로 실려 Blender 로 간다
function canvasTex(w, h, draw, { repeat = true, srgb = true, styleAware = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; t.userData.styleAware = styleAware; return t;
}
function grime(g, w, h, r, { stains = 40, streaks = 60, base = 0.12 } = {}) {
  for (let i = 0; i < stains; i++) { const x = r() * w, y = r() * h, s = 20 + r() * 90; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(30,25,20,${0.06 + r() * 0.1})`); gr.addColorStop(1, 'rgba(30,25,20,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
  for (let i = 0; i < streaks; i++) { const x = r() * w, len = 30 + r() * h * 0.5, y = r() * h * 0.6; const gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, `rgba(20,18,16,${base + r() * 0.12})`); gr.addColorStop(1, 'rgba(20,18,16,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 3, len); }
}
function plasterTex(color, seed) {
  const r = mulberry(seed);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); }
    for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * h, rr = 60 + r() * 160; const gr = g.createRadialGradient(x, y, 0, x, y, rr); const lt = r() < 0.5; gr.addColorStop(0, `rgba(${lt ? '255,250,240' : '40,36,30'},${0.05 + r() * 0.07})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    g.fillStyle = 'rgba(40,36,30,0.12)'; for (let y = 128; y < h; y += 128) g.fillRect(0, y, w, 2);   // 미장 이음
    grime(g, w, h, r, { stains: 30, streaks: 14, base: 0.05 });
    for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(30,28,25,${0.15 + r() * 0.2})`; g.lineWidth = 0.8; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 30; y += r() * 20; g.lineTo(x, y); } g.stroke(); }
  });
}
function brickTex(seed) {
  const r = mulberry(seed);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5a4a40'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 21;
    for (let row = 0; row * bh < h; row++) for (let col = -1; col * bw < w; col++) {
      const x = col * bw + (row % 2) * bw / 2, y = row * bh; const k = 0.75 + r() * 0.35;
      g.fillStyle = `rgb(${Math.round(132 * k)},${Math.round(66 * k)},${Math.round(48 * k)})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
    grime(g, w, h, r, { stains: 30, streaks: 40, base: 0.08 });
  });
}
function tileTex(color, seed) {
  const r = mulberry(seed);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f8a82'; g.fillRect(0, 0, w, h);
    const s = 32; const c = new THREE.Color(color);
    for (let y = 0; y < h; y += s / 2) for (let x = 0; x < w; x += s) { const k = 0.92 + r() * 0.14; g.fillStyle = `rgb(${Math.round(c.r * 255 * k)},${Math.round(c.g * 255 * k)},${Math.round(c.b * 255 * k)})`; g.fillRect(x + 1.5, y + 1.5, s - 3, s / 2 - 3); }
    grime(g, w, h, r, { stains: 25, streaks: 80, base: 0.1 });
  });
}
/** 간판 글자 질감. vertical 이면 한 글자씩 세로로. glow = 글자 주위 번짐 */
/** 형태별로 다르게 그리는 간판 글자 질감(스타일 사각지대 규칙: 스스로 빛나는 그림은 형태 처리가 닿지 않으므로 형태마다 따로 그린다).
 *  semi  : 실제 아크릴 빛 상자 — 형광등 줄 때문에 고르지 않은 밝기, 가장자리 어둡게, 먼지·벌레 자국, 번짐 없는 글자
 *  anime : 깨끗한 판 + 부드러운 글자 번짐(그림처럼 정돈된 간판)
 *  toon  : 둥근 판, 굵은 테두리 글자(흰 외곽 + 진한 그림자), 번짐 없음 */
let LOOK = 'semi';
function signTex(text, { bg = '#101418', fg = '#ffffff', w = 512, h = 128, vertical = false, font = '900', border = null, sub = null } = {}) {
  const look = LOOK, r = mulberry([...text].reduce((a, c) => a + c.charCodeAt(0), 7));
  return canvasTex(w, h, (g) => {
    const fam = look === 'toon' ? '"Jua","Malgun Gothic","Apple SD Gothic Neo",sans-serif' : '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    if (look === 'toon') { const rr = Math.min(w, h) * 0.22; g.fillStyle = '#1a1426'; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, rr); g.fill(); }
    else { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (look === 'semi') { // 형광등 줄(세로판이면 가로줄, 가로판이면 세로줄)과 가장자리 어둠
      for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; const gr = vertical ? g.createLinearGradient(0, h * t - h * 0.12, 0, h * t + h * 0.12) : g.createLinearGradient(w * t - w * 0.1, 0, w * t + w * 0.1, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
      const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
    }
    if (border) { g.strokeStyle = border; g.lineWidth = Math.min(w, h) * (look === 'toon' ? 0.07 : 0.05); if (look === 'toon') { g.beginPath(); g.roundRect(g.lineWidth * 1.5, g.lineWidth * 1.5, w - g.lineWidth * 3, h - g.lineWidth * 3, Math.min(w, h) * 0.18); g.stroke(); } else g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const draw = (txt, x, y) => {
      if (look === 'toon') { g.lineJoin = 'round'; g.strokeStyle = '#1a1426'; g.lineWidth = g.measureText('가').width * 0.22; g.strokeText(txt, x + g.lineWidth * 0.15, y + g.lineWidth * 0.2); g.strokeStyle = '#ffffff'; g.lineWidth *= 0.45; g.strokeText(txt, x, y); g.fillStyle = fg; g.fillText(txt, x, y); }
      else { g.shadowColor = fg; g.shadowBlur = look === 'anime' ? Math.min(w, h) * 0.08 : 0; g.fillStyle = fg; g.fillText(txt, x, y); g.shadowBlur = 0; }
    };
    if (vertical) {
      const chars = [...text]; const step = h / (chars.length + 0.6); const fs = Math.min(w * (look === 'toon' ? 0.66 : 0.72), step * 0.86);
      g.font = `${font} ${fs}px ${fam}`; chars.forEach((ch, i) => draw(ch, w / 2, step * (i + 0.8)));
    } else {
      const fs = Math.min(h * (sub ? 0.58 : look === 'toon' ? 0.62 : 0.72), (w * 0.88) / Math.max(1, [...text].length) * 1.05);
      g.font = `${font} ${fs}px ${fam}`; draw(text, w / 2, sub ? h * 0.4 : h * 0.54);
      if (sub) { g.globalAlpha = 0.85; g.font = `600 ${h * 0.2}px ${fam}`; g.fillStyle = fg; g.fillText(sub, w / 2, h * 0.8); g.globalAlpha = 1; }
    }
    if (look === 'semi') { for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,16,10,${0.08 + r() * 0.2})`; g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * 2.2, 0, 7); g.fill(); } const dg = g.createLinearGradient(0, h * 0.75, 0, h); dg.addColorStop(0, 'rgba(30,24,16,0)'); dg.addColorStop(1, 'rgba(30,24,16,0.35)'); g.fillStyle = dg; g.fillRect(0, 0, w, h); }
  }, { repeat: false, styleAware: true });
}
/** 불 켜진 창 안쪽(커튼·블라인드·사무실 천장등·TV 빛) — 단색 네모가 아니라 방 안이 보이게 */
function interiorTex(kind, seed) {
  const r = mulberry(seed);
  if (LOOK === 'toon') return canvasTex(64, 64, (g, w, h) => { const c = { warm: '#ffd27a', cool: '#d8ecff', blinds: '#ffe0a0', tv: '#8fb8ff' }[kind]; g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(80,40,90,0.35)'; g.fillRect(0, h * 0.62, w, h); if (kind === 'blinds') for (let y = 4; y < h; y += 10) { g.fillStyle = 'rgba(120,70,40,0.5)'; g.fillRect(0, y, w, 4); } }, { repeat: false, styleAware: true });
  return canvasTex(128, 128, (g, w, h) => {
    const pal = { warm: ['#ffcf8f', '#9a5a2a'], cool: ['#e4eeff', '#6c7d99'], blinds: ['#ffe2b0', '#5a4026'], tv: ['#7fa6ff', '#141c3a'] }[kind];
    const gr = g.createRadialGradient(w * (0.3 + r() * 0.4), h * 0.25, 4, w / 2, h / 2, w * 0.8); gr.addColorStop(0, pal[0]); gr.addColorStop(1, pal[1]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (kind === 'cool') { g.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) g.fillRect(10 + i * 40, 6, 28, 5); g.fillStyle = 'rgba(30,35,50,0.85)'; for (let i = 0; i < 4; i++) g.fillRect(r() * 100, 80 + r() * 20, 20 + r() * 20, 50); }
    if (kind === 'warm') { g.fillStyle = 'rgba(90,40,20,0.75)'; g.fillRect(0, 0, 26 + r() * 10, h); g.fillRect(w - 28 - r() * 10, 0, 40, h); g.fillStyle = 'rgba(40,20,10,0.6)'; g.fillRect(40 + r() * 30, 70 + r() * 20, 30, 60); }
    if (kind === 'blinds') { const open = 0.3 + r() * 0.5; for (let y = 0; y < h; y += 9) { g.fillStyle = `rgba(60,40,20,${0.55 + open * 0.3})`; g.fillRect(0, y, w, 9 * (1 - open)); } g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, h * (0.4 + r() * 0.5), w, h); }
    if (kind === 'tv') { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, h); const x = 30 + r() * 50; const tg = g.createRadialGradient(x, 70, 2, x, 70, 60); tg.addColorStop(0, 'rgba(150,190,255,0.9)'); tg.addColorStop(1, 'rgba(150,190,255,0)'); g.fillStyle = tg; g.fillRect(0, 0, w, h); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(w / 2 - 2, 0, 4, h);  // 창살(가운데 문틀 그림자)
  }, { repeat: false, styleAware: true });
}
/** 가게 안(천장등·진열대·물건·계산대) — 진열창 너머로 보이는 실내 */
function shopTex(color, seed) {
  const r = mulberry(seed);
  return canvasTex(512, 160, (g, w, h) => {
    const c = new THREE.Color(color);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, '#' + c.getHexString()); gr.addColorStop(1, '#' + c.clone().multiplyScalar(0.45).getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; for (let x = 20; x < w; x += 90) g.fillRect(x, 8, 60, 5);
    const cols = ['#d23a2e', '#2e7bd2', '#f2c230', '#2fa35a', '#f0f0f0', '#7a3fb0', '#f07a22', '#333333'];
    for (let sx = 10; sx < w - 60; sx += 120 + r() * 40) {
      g.fillStyle = 'rgba(60,60,70,0.85)'; g.fillRect(sx, 40, 90, 110);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(sx + 4 + i * 9.5, 46 + row * 26, 7, 18); }
    }
    g.fillStyle = 'rgba(30,25,22,0.8)'; g.fillRect(w * (0.55 + r() * 0.3), 100, 90, 60);
  }, { repeat: false });
}
function vendingTex() {
  const r = mulberry(5);
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#e9f2fb'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8262c'; g.fillRect(0, 0, w, 54); g.fillStyle = '#fff'; g.font = '900 34px "Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.fillText('음료', w / 2, 39);
    const cols = ['#d23a2e', '#2e7bd2', '#f2c230', '#2fa35a', '#eeeeee', '#7a3fb0', '#f07a22', '#111111'];
    for (let row = 0; row < 6; row++) for (let i = 0; i < 6; i++) { const x = 14 + i * 38, y = 72 + row * 58; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, y, 26, 42); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 3, y + 3, 5, 36); g.fillStyle = '#334'; g.fillRect(x + 4, y + 46, 18, 5); }
    g.fillStyle = '#2b2f36'; g.fillRect(0, 430, w, 82); g.fillStyle = '#9aa'; g.fillRect(150, 448, 70, 40);
  }, { repeat: false });
}

// ---------------------------------------------------------------- 스타일별 색·재질
function styleKit(ctx, style) {
  const F = formKit(ctx, style);
  const toon = style === 'toon', anime = style === 'anime';
  const C = (hex) => { if (!toon) return hex; const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * 1.3 + 0.05), Math.min(0.85, hsl.l * 1.15 + 0.04)); return '#' + c.getHexString(); };
  const cache = new Map();
  /** 일반 재질. tex = 캔버스/사진 질감(toon 은 단색), uv = 질감 1장 크기(m) */
  const M = (name, preset, color, { tex = null, uv = 0, rough, extra = {}, anime: an = {} } = {}) => {
    if (cache.has(name)) return cache.get(name);
    const m = mat(ctx, preset, { color: C(color), name, ...(rough != null ? { roughness: rough } : {}), ...extra });
    if (tex && !toon) { m.map = tex; m.color = new THREE.Color('#ffffff'); m.userData.uvScale = uv || 1; }
    m.userData.anime = an; cache.set(name, m); return m;
  };
  /** 발광 재질(간판·창·등). intensity 는 Three.js 기준(Blender 는 같은 값) */
  const E = (name, color, intensity = 2, { map = null, base = '#111111' } = {}) => {
    if (cache.has(name)) return cache.get(name);
    const m = mat(ctx, 'emissive', { color: base, emissive: color, emissiveIntensity: intensity * (toon ? 0.9 : 1), name, roughness: 0.4 });
    if (map) { m.map = map; m.emissiveMap = map; m.color = new THREE.Color('#ffffff'); m.emissive = new THREE.Color('#ffffff'); m.userData.styleAware = !!map.userData.styleAware; }
    m.userData.anime = { fog: false }; cache.set(name, m); return m;
  };
  /** 둥근 상자(형태 규칙) — toon 은 크게 둥글고 통통하게 */
  const RB = (w, h, d, x = 0, y = 0, z = 0, r) => F.boxGeometry(w, h, d, r != null ? { r } : {}).translate(x, y, z);
  /** 3D 카툰: 건물·물체가 살짝 기울고 덩어리가 부풀게(형태부터 다르다) */
  const lean = (geo, amt, seed) => { if (!toon) return geo; const r = mulberry(seed); const a = (r() - 0.5) * amt; const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + p.getY(i) * a); geo.computeVertexNormals(); return geo; };
  return { F, M, E, C, RB, lean, toon, anime };
}

// ---------------------------------------------------------------- 가게 실내(진열창 너머 — 실제 형태라 형태별 처리가 그대로 먹는다)
function shopInterior(ctx, S, MAT, a, { x0, x1, z, depth, kind, light, seed, id }) {
  const r = mulberry(seed), { M, E, RB } = S, w = x1 - x0, cx = (x0 + x1) / 2, zb = z - depth;
  a.put(MAT.shopFloor, box(w, 0.04, depth, cx, 0.02, z - depth / 2));
  a.put(MAT.shopWall, box(w, 3.1, 0.06, cx, 1.55, zb + 0.03));
  a.put(MAT.shopWall, box(w, 0.04, depth, cx, 3.08, z - depth / 2));
  for (let x = x0 + 0.8; x < x1 - 0.4; x += 1.6) a.put(E('shop_ceiling_panel', '#ffffff', 2.4), box(0.6, 0.03, 0.6, x, 3.05, z - depth * 0.5));
  const prod = ['#d23a2e', '#2e7bd2', '#f2c230', '#2fa35a', '#efefef', '#7a3fb0', '#f07a22', '#3a3a3a'].map((c, i) => M(`product_box_${i}`, 'plastic-matte', c, { rough: 0.55 }));
  const shelfUnit = (sx, sz, len, alongX = true) => {        // 철제 진열대 + 물건(작은 상자)
    for (let k = 0; k < 4; k++) { const y = 0.25 + k * 0.45; a.put(MAT.shelf, alongX ? box(len, 0.03, 0.42, sx, y, sz) : box(0.42, 0.03, len, sx, y, sz));
      for (let u = -len / 2 + 0.07; u < len / 2 - 0.05; u += 0.09 + r() * 0.05) { if (r() < 0.12) continue; const bh = 0.12 + r() * 0.2, bw = 0.06 + r() * 0.04; a.put(prod[Math.floor(r() * prod.length)], alongX ? box(bw, bh, 0.22, sx + u, y + bh / 2 + 0.015, sz + (r() - 0.5) * 0.12) : box(0.22, bh, bw, sx + (r() - 0.5) * 0.12, y + bh / 2 + 0.015, sz + u)); } }
    a.put(MAT.shelf, alongX ? box(len, 1.75, 0.04, sx, 0.9, sz - 0.2) : box(0.04, 1.75, len, sx - 0.2, 0.9, sz));
  };
  if (kind === 'store' || kind === 'pharmacy') {
    for (let x = x0 + 1.2; x < x1 - 1.0; x += 1.7) shelfUnit(x, z - depth * 0.55, 1.4, false);
    shelfUnit(cx, zb + 0.32, w - 0.6, true);
    a.put(MAT.counter, RB(1.2, 1.0, 0.6, x1 - 0.9, 0.5, z - 0.8, 0.03));
    if (kind === 'store') { for (let k = 0; k < 3; k++) { const fx = x0 + 0.6 + k * 0.75; a.put(MAT.fridge, box(0.7, 2.0, 0.6, fx, 1.0, zb + 0.35)); a.put(E('fridge_inner_light', '#f4fbff', 1.4), box(0.6, 1.7, 0.02, fx, 1.05, zb + 0.08)); a.put(MAT.shopGlass, box(0.62, 1.8, 0.02, fx, 1.05, zb + 0.66)); } }
  } else if (kind === 'cafe') {
    for (let x = x0 + 1.0; x < x1 - 0.8; x += 1.9) for (const zz of [z - 1.0, z - 2.4]) { a.put(MAT.table, cyl(0.38, 0.04, x, 0.74, zz, 20)); a.put(MAT.stool, cyl(0.03, 0.72, x, 0.37, zz, 8)); for (const s of [-1, 1]) { a.put(MAT.table, RB(0.4, 0.05, 0.4, x + s * 0.55, 0.46, zz, 0.02)); a.put(MAT.stool, cyl(0.02, 0.44, x + s * 0.55, 0.22, zz, 6)); } }
    a.put(MAT.counter, RB(w * 0.5, 1.05, 0.6, cx + w * 0.2, 0.52, zb + 0.5, 0.03));
    a.put(MAT.fridge, RB(0.5, 0.45, 0.4, cx + w * 0.3, 1.27, zb + 0.5, 0.03));
    for (let k = 0; k < 3; k++) a.put(E('cafe_pendant', '#ffd9a0', 4), cyl(0.09, 0.12, x0 + w * (0.25 + k * 0.25), 2.55, z - 1.6, 12));
  } else {   // restaurant: 식탁·의자, 안쪽 주방 카운터
    for (let x = x0 + 0.9; x < x1 - 0.7; x += 1.6) for (const zz of [z - 0.9, z - 2.1]) { a.put(MAT.table, box(0.9, 0.04, 0.7, x, 0.72, zz)); a.put(MAT.stool, box(0.04, 0.7, 0.04, x - 0.4, 0.35, zz - 0.3), box(0.04, 0.7, 0.04, x + 0.4, 0.35, zz + 0.3)); for (const s of [-1, 1]) a.put(MAT.stool, cyl(0.16, 0.04, x, 0.45, zz + s * 0.52, 14), cyl(0.025, 0.44, x, 0.22, zz + s * 0.52, 6)); }
    a.put(MAT.counter, box(w - 0.4, 1.0, 0.5, cx, 0.5, zb + 0.45));
    a.put(MAT.fridge, box(w - 0.6, 0.06, 0.4, cx, 1.8, zb + 0.25));
  }
  const L = new THREE.PointLight(light, 10, 7, 2); L.position.set(cx, 2.6, z - depth * 0.5); ctx.light(`${id}_inside`, L);
}

// ---------------------------------------------------------------- 세계 만들기
export async function buildWorld(ctx, style) {
  LOOK = style;
  const S = styleKit(ctx, style);
  const { M, E, RB, toon } = S;
  const T = toon ? null : {
    asphalt: await loadSurface(ctx, 'Road012A', { repeat: [1, 1] }),
    paving: await loadSurface(ctx, 'Concrete049', { repeat: [1, 1] }),
  };
  const surf = (name, srcMat, color, uv, rough) => {
    if (toon) return M(name, 'matte', color, { rough: rough ?? 0.7 });
    const m = srcMat.clone(); m.name = name; m.userData.uvScale = uv; m.color = new THREE.Color(color); m.userData.upgrade = { material: 'matte' }; m.userData.anime = {};
    return m;
  };
  const MAT = {
    asphalt: surf('road_asphalt', T?.asphalt, '#8d8d8d', 4, 0.9),
    alleyFloor: surf('alley_floor_asphalt', T?.asphalt, '#7d7a76', 3.2, 0.9),
    paving: surf('sidewalk_paving', T?.paving, '#b8b2a8', 1.6, 0.85),
    curb: M('curb_concrete', 'rock', '#8e8a84', { rough: 0.8 }),
    paintW: M('road_paint_white', 'matte', '#d9d9d2', { rough: 0.6 }),
    paintY: M('road_paint_yellow', 'matte', '#d8b23a', { rough: 0.6 }),
    plasterA: M('wall_plaster_cream', 'matte', '#c8bba3', { tex: plasterTex('#c8bba3', 11), uv: 4 }),
    plasterB: M('wall_plaster_gray', 'matte', '#9a9890', { tex: plasterTex('#9a9890', 12), uv: 4 }),
    plasterC: M('wall_plaster_green', 'matte', '#8e9c8a', { tex: plasterTex('#8e9c8a', 13), uv: 4 }),
    brick: M('wall_brick', 'matte', '#87503c', { tex: brickTex(14), uv: 2.6 }),
    tileBeige: M('wall_tile_beige', 'ceramic', '#d6c7a8', { tex: tileTex('#d6c7a8', 15), uv: 2.4, rough: 0.45 }),
    tileWhite: M('wall_tile_white', 'ceramic', '#d9d9d4', { tex: tileTex('#dcdcd6', 16), uv: 2.4, rough: 0.45 }),
    concDark: M('wall_concrete_dark', 'matte', '#5f6166', { tex: plasterTex('#666870', 17), uv: 5 }),
    trim: M('wall_concrete_trim', 'matte', '#a9a59c', { rough: 0.75 }),
    roof: M('roof_concrete_slab', 'matte', '#6f6d68'),
    glass: M('window_glass', 'plastic-gloss', '#18212b', { rough: 0.06 }),
    frame: M('window_frame_metal', 'aluminum', '#8f9399', { rough: 0.45 }),
    bars: M('window_bars_steel', 'steel', '#3d4045', { rough: 0.6 }),
    door: M('metal_door_green', 'paint', '#4f6a5c', { rough: 0.5 }),
    doorGray: M('metal_door_gray', 'paint', '#7c8085', { rough: 0.5 }),
    pipe: M('pipe_steel_gray', 'steel', '#8a8d90', { rough: 0.55 }),
    gas: M('pipe_gas_yellow', 'paint', '#d9b52a', { rough: 0.45 }),
    acBody: M('ac_unit_plastic', 'plastic-matte', '#d8d6cf'),
    acGrille: M('ac_grille_steel', 'steel', '#2e3136', { rough: 0.5 }),
    meter: M('meter_box_metal', 'paint', '#9aa0a3'),
    cable: M('cable_black_rubber', 'rubber', '#14161a'),
    crateG: M('crate_plastic_green', 'plastic-gloss', '#2f8a45', { rough: 0.35 }),
    crateY: M('crate_plastic_yellow', 'plastic-gloss', '#d9a520', { rough: 0.35 }),
    binBlue: M('bin_plastic_blue', 'plastic-matte', '#2c5f94'),
    binGray: M('bin_plastic_gray', 'plastic-matte', '#5d6266'),
    bag: M('trashbag_black', 'plastic-gloss', '#16171a', { rough: 0.25 }),
    bagW: M('trashbag_white', 'plastic-gloss', '#c9cdd0', { rough: 0.3 }),
    cardboard: M('cardboard_box', 'matte', '#a37c4f', { rough: 0.9 }),
    styro: M('styrofoam_box', 'matte', '#e6e6e0', { rough: 0.9 }),
    plant: M('plant_leaves', 'foliage', '#3c6b2f'),
    awning: M('awning_fabric_red', 'fabric', '#8c2a26'),
    awningB: M('awning_fabric_blue', 'fabric', '#264f7a'),
    shutter: M('shutter_steel', 'steel', '#8b9095', { rough: 0.45 }),
    pole: M('pole_concrete', 'rock', '#9a9792', { rough: 0.8 }),
    poleMetal: M('pole_metal_gray', 'steel', '#6d7176', { rough: 0.5 }),
    wire: M('wire_black', 'rubber', '#0d0e10'),
    tank: M('roof_water_tank', 'plastic-matte', '#4f7fb0'),
    rail: M('rail_steel_dark', 'steel', '#2a2d31'),
    grate: M('gutter_grate_iron', 'steel', '#2b2c2e', { rough: 0.6 }),
    signBack: M('sign_frame_metal', 'aluminum', '#3a3d42', { rough: 0.5 }),
    shopGlass: M('shopfront_pane', 'glass', '#ffffff', { rough: 0.04 }),
    shopFloor: M('shop_floor_tile', 'ceramic', '#c9c4ba', { rough: 0.3 }),
    shopWall: M('shop_wall_paint', 'matte', '#e9e4da'),
    shelf: M('shelf_steel_white', 'paint', '#dfe2e4', { rough: 0.4 }),
    counter: M('counter_wood', 'wood', '#8a5a3a'),
    stool: M('stool_steel', 'steel', '#9a9ea3'),
    table: M('table_top_wood', 'wood', '#a5764c'),
    fridge: M('fridge_steel', 'steel', '#c2c6ca', { rough: 0.35 }),
  };
  const LAMP = E('lamp_warm_bulb', '#ffbe78', 6);
  const LAMP_LED = E('lamp_led_street', '#e9f0ff', 7);
  // 이름에 window·glass 를 넣지 않는다(Blender 사실감 보강이 유리 재질로 바꾸지 않게)
  const winWarm = E('interior_lit_warm', '#ffffff', 1.25, { map: interiorTex('warm', 31) });
  const winCool = E('interior_lit_cool', '#ffffff', 1.0, { map: interiorTex('cool', 32) });
  const winTv = E('interior_lit_tv', '#ffffff', 0.9, { map: interiorTex('tv', 33) });
  const winBlind = E('interior_lit_blinds', '#ffffff', 1.1, { map: interiorTex('blinds', 34) });

  // ---------- 바닥: 차도·보도·골목·연석
  {
    const a = assembly();
    a.put(MAT.asphalt, box(160, 0.3, ROAD.z1 - ROAD.z0, 10, ROAD.y - 0.15, (ROAD.z0 + ROAD.z1) / 2));
    a.put(MAT.paving, box(160, 0.3, 4, 10, -0.15, -2), box(160, 0.3, 4, 10, -0.15, -16));
    a.put(MAT.curb, box(160, 0.17, 0.18, 10, -0.075, ROAD.z1 + 0.09), box(160, 0.17, 0.18, 10, -0.075, ROAD.z0 - 0.09));
    // 차선: 가운데 노란 겹선, 가장자리 흰 선, 횡단보도(x 19~23)
    a.put(MAT.paintY, box(150, 0.01, 0.12, 10, ROAD.y + 0.005, -8.92), box(150, 0.01, 0.12, 10, ROAD.y + 0.005, -9.12));
    a.put(MAT.paintW, box(150, 0.01, 0.12, 10, ROAD.y + 0.005, -4.5), box(150, 0.01, 0.12, 10, ROAD.y + 0.005, -13.5));
    for (let z = -13.2; z < -4.6; z += 1.0) a.put(MAT.paintW, box(4, 0.012, 0.5, 21, ROAD.y + 0.006, z));
    a.put(MAT.paintW, box(0.4, 0.012, 4.4, 17.2, ROAD.y + 0.006, -6.8)); // 정지선
    // 빗물받이(연석 옆 쇠살대), 맨홀
    for (const x of [-14, -2, 9, 27, 40]) { a.put(MAT.grate, box(0.9, 0.02, 0.4, x, ROAD.y + 0.004, ROAD.z1 - 0.3), box(0.9, 0.02, 0.4, x + 3, ROAD.y + 0.004, ROAD.z0 + 0.3)); }
    a.put(MAT.grate, cyl(0.33, 0.02, 4.5, ROAD.y + 0.004, -11, 24), cyl(0.33, 0.02, 30, ROAD.y + 0.004, -7, 24));
    const g = a.build({ cast: false });
    ctx.add('street_ground', g, { label: '큰길(차도·보도)', upgrade: { role: 'road' } });
  }
  {
    const a = assembly();
    a.put(MAT.alleyFloor, box(ALLEY.x1 - ALLEY.x0, 0.3, ALLEY.z1 - ALLEY.z0 + 0.2, 0, -0.15, (ALLEY.z0 + ALLEY.z1) / 2));
    // 가운데 배수로(쇠살대 띠)와 양쪽 벽 밑 턱
    a.put(MAT.grate, box(0.28, 0.02, ALLEY.z1 - 1, 0.15, 0.006, ALLEY.z1 / 2 + 0.5));
    a.put(MAT.curb, box(0.22, 0.09, ALLEY.z1, ALLEY.x0 + 0.11, 0.045, ALLEY.z1 / 2), box(0.22, 0.09, ALLEY.z1, ALLEY.x1 - 0.11, 0.045, ALLEY.z1 / 2));
    for (const z of [4.5, 15]) a.put(MAT.grate, cyl(0.3, 0.02, -0.55, 0.008, z, 24));
    ctx.add('alley_floor', a.build({ cast: false }), { label: '골목 바닥', upgrade: { role: 'alley' } });
  }
  // 젖은 바닥 반사(미리보기 전용)
  await wetReflector(ctx, 'wet_walk', { size: [100, 30], position: [10, 0.004, 11], strength: toon ? 0.6 : 0.8, film: 0.25, puddle: 0.42, scale: 2.4, seed: 2 });
  await wetReflector(ctx, 'wet_road', { size: [140, 10], position: [10, ROAD.y + 0.004, -9], strength: toon ? 0.65 : 0.85, film: 0.38, puddle: 0.5, scale: 3.2, seed: 7 });

  // ---------- 골목 양옆 건물(골목 쪽 벽이 첫 장면의 주인공)
  const alleyWall = (id, side, x0, x1, h, wallMat, upper, seed) => {
    const r = mulberry(seed); const a = assembly();
    const wx = side < 0 ? ALLEY.x0 : ALLEY.x1;           // 골목 쪽 벽면 x
    const cx = (x0 + x1) / 2, w = x1 - x0, face = -side;  // face: 골목을 향하는 방향(+x 또는 −x)
    a.put(wallMat, S.lean(RB(w, 3.4, ALLEY.z1, cx, 1.7, ALLEY.z1 / 2, 0.03), 0.02, seed));
    a.put(upper, S.lean(RB(w, h - 3.4, ALLEY.z1, cx, 3.4 + (h - 3.4) / 2, ALLEY.z1 / 2, 0.03), 0.025, seed + 1));
    a.put(MAT.trim, box(0.12, 0.18, ALLEY.z1, wx + face * 0.05, 3.42, ALLEY.z1 / 2));
    a.put(MAT.trim, box(w + 0.3, 0.35, ALLEY.z1 + 0.3, cx, h + 0.17, ALLEY.z1 / 2));                    // 옥상 난간
    a.put(MAT.roof, box(w - 0.4, 0.05, ALLEY.z1 - 0.4, cx, h + 0.02, ALLEY.z1 / 2));
    // 창(층마다): 방범창 + 유리 + 일부 불 켜짐
    for (let fy = 4.6; fy < h - 1.2; fy += 3.1) for (let z = 1.6; z < ALLEY.z1 - 1; z += 3.3 + r() * 1.2) {
      const ww = 0.9 + r() * 0.5, wh = 1.1 + r() * 0.3, gx = wx;
      const lit = r(); a.put(lit < 0.2 ? winWarm : lit < 0.3 ? winBlind : lit < 0.37 ? winCool : MAT.glass, box(0.02, wh, ww, gx + face * 0.012, fy, z));
      a.put(MAT.frame, box(0.09, 0.06, ww + 0.1, gx + face * 0.045, fy + wh / 2, z), box(0.09, 0.06, ww + 0.1, gx + face * 0.045, fy - wh / 2, z), box(0.09, wh, 0.06, gx + face * 0.045, fy, z - ww / 2), box(0.09, wh, 0.06, gx + face * 0.045, fy, z + ww / 2));
      if (r() < 0.6) for (let k = 0; k <= 4; k++) a.put(MAT.bars, box(0.03, wh + 0.1, 0.025, gx + face * 0.12, fy, z - ww / 2 + (ww * k) / 4));
      if (r() < 0.6) a.put(MAT.bars, box(0.03, 0.025, ww + 0.1, gx + face * 0.12, fy + wh / 2 - 0.05, z), box(0.03, 0.025, ww + 0.1, gx + face * 0.12, fy - wh / 2 + 0.05, z));
      a.put(MAT.trim, box(0.16, 0.06, ww + 0.25, gx + face * 0.06, fy - wh / 2 - 0.05, z));            // 창턱
    }
    // 1층 작은 창(방범창)
    for (let z = 3 + r() * 2; z < ALLEY.z1 - 2; z += 5 + r() * 3) { a.put(MAT.glass, box(0.02, 0.6, 0.9, wx + face * 0.012, 2.3, z)); for (let k = 0; k < 6; k++) a.put(MAT.bars, box(0.03, 0.7, 0.025, wx + face * 0.08, 2.3, z - 0.45 + k * 0.18)); }
    // 세로 빗물관 + 꺾임
    for (const z of [2.2 + r(), 10 + r() * 2, 19 + r() * 2]) { a.put(MAT.pipe, cyl(0.055, h, wx + face * 0.14, h / 2, z, 10), cyl(0.07, 0.12, wx + face * 0.14, h - 0.6, z, 10), tube([[wx + face * 0.14, 0.4, z], [wx + face * 0.2, 0.15, z], [wx + face * 0.42, 0.06, z]], 0.055, 8, 8)); }
    // 노란 가스관(가로) + 계량기
    const gy = 2.25 + r() * 0.2;
    a.put(MAT.gas, cyl(0.03, ALLEY.z1 - 2, wx + face * 0.1, gy, ALLEY.z1 / 2, 8, 'z'));
    for (const z of [5 + r() * 2, 14 + r() * 3]) { a.put(MAT.meter, RB(0.18, 0.32, 0.26, wx + face * 0.14, gy - 0.35, z, 0.02)); a.put(MAT.gas, cyl(0.025, 0.5, wx + face * 0.12, gy - 0.25, z + 0.18, 8)); }
    // 실외기(받침대 위) + 냉매관
    for (let k = 0; k < 3; k++) {
      const z = 3.5 + k * 7 + r() * 2.5, y = 2.9 + r() * 1.4 + (k % 2) * 3.1, x = wx + face * 0.42;
      a.put(MAT.acBody, RB(0.62, 0.58, 0.8, x, y, z, 0.03));
      a.put(MAT.acGrille, cyl(0.24, 0.02, x + face * 0.31, y + 0.02, z - 0.08, 20, 'x'));
      for (let i = -3; i <= 3; i++) a.put(MAT.acGrille, box(0.015, 0.5, 0.012, x + face * 0.32, y + 0.02, z - 0.08 + i * 0.07));
      a.put(MAT.bars, box(0.6, 0.04, 0.04, x - face * 0.05, y - 0.31, z - 0.35), box(0.6, 0.04, 0.04, x - face * 0.05, y - 0.31, z + 0.35));
      a.put(MAT.pipe, tube([[x - face * 0.3, y + 0.1, z + 0.3], [wx + face * 0.08, y + 0.15, z + 0.45], [wx + face * 0.08, y + 2.2, z + 0.5]], 0.018, 12, 6));
    }
    // 전선 다발(벽을 타고 비스듬히)
    a.put(MAT.cable, tube([[wx + face * 0.06, h - 0.5, 1], [wx + face * 0.06, h - 1.6, 8], [wx + face * 0.07, h - 1.2, 16], [wx + face * 0.06, h - 2.4, 25]], 0.02, 40, 5));
    a.put(MAT.cable, tube([[wx + face * 0.08, 3.6, 0.5], [wx + face * 0.08, 3.3, 7], [wx + face * 0.08, 3.5, 12], [wx + face * 0.08, 3.1, 20]], 0.015, 30, 5));
    ctx.add(id, a.build(), { label: side < 0 ? '골목 왼쪽 건물' : '골목 오른쪽 건물', upgrade: { role: 'building' } });
  };
  alleyWall('alley_bldg_left', -1, -13, ALLEY.x0, 11.5, MAT.plasterB, MAT.brick, 21);
  alleyWall('alley_bldg_right', 1, ALLEY.x1, 14, 14.5, MAT.plasterA, MAT.tileBeige, 22);
  // 골목 끝 벽
  {
    const a = assembly();
    a.put(MAT.plasterC, RB(4, 9, 0.6, 0, 4.5, ALLEY.z1 + 0.3, 0.03));
    a.put(MAT.doorGray, RB(1.0, 2.1, 0.08, -0.4, 1.05, ALLEY.z1 - 0.02, 0.02));
    a.put(LAMP, cyl(0.07, 0.14, 0.45, 2.45, ALLEY.z1 - 0.1, 10));
    ctx.add('alley_end_wall', a.build(), { label: '골목 끝 벽', upgrade: { role: 'building' } });
  }

  // ---------- 골목 소품: 뒷문·등, 맥주 상자, 쓰레기통·봉투, 스티로폼 화분, 자판기, 간판
  const props = assembly();
  const doors = [[-1, 6.2], [1, 12.8], [-1, 19.5]];
  for (const [side, z] of doors) {
    const wx = side < 0 ? ALLEY.x0 : ALLEY.x1, f = -side;
    props.put(side < 0 ? MAT.door : MAT.doorGray, RB(0.08, 2.1, 1.0, wx + f * 0.04, 1.05, z, 0.02));
    props.put(MAT.frame, box(0.06, 2.2, 0.06, wx + f * 0.05, 1.1, z - 0.53), box(0.06, 2.2, 0.06, wx + f * 0.05, 1.1, z + 0.53), box(0.06, 0.06, 1.12, wx + f * 0.05, 2.2, z));
    props.put(MAT.doorGray, box(0.02, 0.06, 0.18, wx + f * 0.1, 1.05, z + 0.32));
    props.put(MAT.awningB, RB(0.7, 0.06, 1.4, wx + f * 0.35, 2.55, z, 0.02).rotateZ(0));
    props.put(MAT.bars, box(0.7, 0.03, 0.03, wx + f * 0.35, 2.5, z - 0.68), box(0.7, 0.03, 0.03, wx + f * 0.35, 2.5, z + 0.68));
    props.put(LAMP, cyl(0.06, 0.12, wx + f * 0.2, 2.35, z + 0.65, 12));
    props.put(MAT.bars, cyl(0.075, 0.16, wx + f * 0.2, 2.35, z + 0.65, 6));
    const l = new THREE.PointLight('#ffb070', 5.5, 9, 2); l.position.set(wx + f * 0.3, 2.25, z + 0.65);
    ctx.light(`lamp_door_${z.toFixed(0)}`, l);
  }
  // 맥주 상자 쌓기
  const crate = (x, y, z, m, rot = 0) => { const g = RB(0.42, 0.3, 0.32, 0, 0, 0, 0.02); g.rotateY(rot); g.translate(x, y + 0.15, z); props.put(m, g); };
  [[-1.2, 0, 7.4], [-1.2, 0.3, 7.4], [-1.2, 0.6, 7.4], [-1.2, 0, 7.75], [-1.2, 0.3, 7.75], [-0.78, 0, 7.55]].forEach(([x, y, z], i) => crate(x + 0.1, y, z, i % 3 === 2 ? MAT.crateY : MAT.crateG, (i % 2) * 0.08));
  // 큰 쓰레기통(바퀴 달린) 2개 + 봉투
  for (const [x, z, m] of [[1.05, 9.5, MAT.binBlue], [1.08, 10.4, MAT.binGray]]) { props.put(m, RB(0.6, 1.0, 0.7, x, 0.55, z, 0.04), RB(0.66, 0.06, 0.76, x, 1.08, z, 0.02)); props.put(MAT.cable, cyl(0.09, 0.05, x - 0.22, 0.09, z - 0.28, 12, 'x'), cyl(0.09, 0.05, x - 0.22, 0.09, z + 0.28, 12, 'x')); }
  // 쓰레기봉투: 둥근 몸통(낮은 주파수로 울퉁불퉁) + 납작한 바닥 + 묶은 매듭
  const bag = (x, z, s, m, seed) => {
    const g = new THREE.SphereGeometry(s, 20, 14); const r = mulberry(seed); const ph = [r() * 6, r() * 6, r() * 6]; const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i) / s, vy = p.getY(i) / s, vz = p.getZ(i) / s;
      const k = 1 + 0.09 * Math.sin(vx * 3.1 + ph[0]) * Math.cos(vz * 2.7 + ph[1]) + 0.05 * Math.sin(vy * 5 + ph[2]);
      const yy = Math.max(-0.62, vy * (vy > 0 ? 0.92 - 0.25 * Math.max(0, vy - 0.6) : 1));
      p.setXYZ(i, vx * s * k * (1 + 0.12 * (vy < 0 ? -vy : 0)), yy * s * 0.9, vz * s * k * (1 + 0.12 * (vy < 0 ? -vy : 0)));
    }
    g.computeVertexNormals(); g.translate(x, s * 0.56, z); props.put(m, g);
    const knot = new THREE.ConeGeometry(s * 0.18, s * 0.42, 8); knot.translate(x, s * 1.33, z); props.put(m, knot);
  };
  bag(0.75, 11.2, 0.32, MAT.bag, 1); bag(0.95, 11.6, 0.28, MAT.bagW, 2); bag(0.6, 11.7, 0.25, MAT.bag, 3); bag(-1.0, 20.6, 0.3, MAT.bag, 4); bag(-0.85, 21.1, 0.26, MAT.bagW, 5);
  // 납작하게 접은 상자 더미, 스티로폼 화분(상추·파)
  for (let i = 0; i < 5; i++) props.put(MAT.cardboard, RB(0.9, 0.04, 0.6, 1.0, 0.03 + i * 0.045, 16.3 + (i % 2) * 0.05, 0.005));
  for (const [x, z] of [[-1.15, 14.2], [-1.15, 14.9], [-1.15, 15.6]]) { props.put(MAT.styro, RB(0.36, 0.25, 0.6, x, 0.13, z, 0.01)); for (let k = 0; k < 7; k++) { const g = new THREE.ConeGeometry(0.05, 0.28, 5); g.translate(x - 0.12 + (k % 3) * 0.12, 0.38, z - 0.22 + k * 0.075); props.put(MAT.plant, g); } }
  // 플라스틱 의자
  props.put(MAT.binBlue, RB(0.4, 0.04, 0.4, 0.95, 0.45, 14.2, 0.02)); for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) props.put(MAT.binBlue, cyl(0.02, 0.45, 0.95 + dx, 0.22, 14.2 + dz, 6));
  // 골목을 가로지르는 전선·줄
  for (const [y, z, s] of [[5.4, 3.2, 0.5], [6.1, 8.5, 0.6], [4.9, 14.5, 0.4], [7.2, 22, 0.7], [5.8, 1.0, 0.45]]) props.put(MAT.wire, wire([ALLEY.x0 + 0.05, y, z], [ALLEY.x1 - 0.05, y + 0.3, z + 0.6], s, 0.011));
  ctx.add('alley_props', props.build(), { label: '골목 소품' });
  // 자판기(골목 입구 왼쪽) — 차가운 흰빛
  {
    const a = assembly();
    a.put(MAT.doorGray, RB(0.75, 1.85, 0.9, ALLEY.x0 + 0.42, 0.93, 2.6, 0.03));
    const vx = ALLEY.x0 + 0.8, pc = ['#d23a2e', '#2e7bd2', '#f2c230', '#2fa35a', '#eeeeee', '#7a3fb0'].map((c, i) => M(`vending_can_${i}`, 'plastic-gloss', c, { rough: 0.25 }));
    a.put(M('vending_back_white', 'matte', '#f2f4f6'), box(0.02, 1.25, 0.7, vx - 0.08, 1.15, 2.6));
    for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) a.put(pc[(row * 7 + i * 3) % 6], cyl(0.032, 0.12, vx - 0.03, 0.66 + row * 0.24, 2.33 + i * 0.105, 10));
    for (let row = 0; row < 5; row++) a.put(MAT.shelf, box(0.08, 0.012, 0.7, vx - 0.04, 0.59 + row * 0.24, 2.6));
    a.put(E('vending_light_strip', '#e8f2ff', 3), box(0.03, 0.03, 0.66, vx - 0.02, 1.76, 2.6));
    a.put(MAT.shopGlass, box(0.012, 1.28, 0.72, vx + 0.01, 1.15, 2.6));
    a.put(M('vending_panel_red', 'paint', '#b8242a'), box(0.03, 0.2, 0.72, vx, 1.9, 2.6), box(0.03, 0.42, 0.72, vx, 0.28, 2.6));
    ctx.add('vending_machine', a.build(), { label: '자판기' });
    const l = new THREE.PointLight('#d9ecff', 4, 6, 2); l.position.set(ALLEY.x0 + 1.3, 1.2, 2.6); const li = new THREE.PointLight('#f2f8ff', 1.5, 1.4, 2); li.position.set(ALLEY.x0 + 0.62, 1.2, 2.6); ctx.light('lamp_vending_inside', li); ctx.light('lamp_vending', l);
  }
  // 골목 벽의 작은 돌출 간판(빛 상자) — 하나는 지직거림(타임라인)
  const boxSign = (id, x, y, z, text, fg, bg, w = 0.9, h = 0.55, flick = false) => {
    const g = new THREE.Group();
    const back = new THREE.Mesh(RB(0.12, h, w, 0, 0, 0, 0.03), MAT.signBack); g.add(back);
    const tex = signTex(text, { bg, fg, w: 256, h: 160, border: fg });
    const face = E(`sign_${id}`, '#ffffff', 2.2, { map: tex });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), face); p.position.set(s * 0.065, 0, 0); p.rotation.y = s * Math.PI / 2; g.add(p); }
    g.add(new THREE.Mesh(box(0.5, 0.04, 0.04, x < 0 ? -0.3 : 0.3, h / 2 - 0.05, 0), MAT.bars));
    g.position.set(x, y, z); g.rotation.y = Math.PI / 2;  // 판이 골목 축(z)을 향하게 — 카메라에서 정면
    ctx.add(id, g, { label: `간판 ${text}` });
    return g;
  };
  boxSign('sign_hof', ALLEY.x1 - 0.55, 3.1, 7.8, '호프', '#ffd25a', '#3a0d0d', 0.9, 0.55, true);
  boxSign('sign_noodle', ALLEY.x0 + 0.55, 2.9, 12.6, '칼국수', '#ffffff', '#1d4f8a', 1.0, 0.5);
  boxSign('sign_bar', ALLEY.x1 - 0.5, 3.6, 3.2, 'BAR', '#ff4fd1', '#14081a', 0.8, 0.45);
  // 증기(오른쪽 벽 아래 환기구)
  particles(ctx, 'vent_steam', { count: 260, seed: 4, emitter: [ALLEY.x1 - 0.25, 0.45, 9.0], radius: 0.06, dir: [-0.6, 1, 0], spread: 0.35, speed: 0.5, gravity: 0.25, drag: 0.6, life: 2.6, t0: -3, t1: 12, color: '#2a2e36', size: 0.55, blend: 'add' }); // 등불에 비친 옅은 김(더하기)

  // ---------- 큰길 이쪽(골목 양옆 건물의 앞면) — 마지막에 곁눈으로만 보인다
  {
    const a = assembly();
    for (const [x0, x1, h, m] of [[-40, -13, 13, MAT.tileWhite], [-13, ALLEY.x0, 11.5, MAT.plasterB], [ALLEY.x1, 14, 14.5, MAT.tileBeige], [14, 60, 16, MAT.concDark]]) {
      a.put(m, RB(x1 - x0, h, 1.2, (x0 + x1) / 2, h / 2, 0.6, 0.03));
      a.put(E('shop_glow_near', '#ffe2b8', 0.9, { base: '#2a2620' }), box(x1 - x0 - 0.8, 2.6, 0.04, (x0 + x1) / 2, 1.5, -0.02));
    }
    ctx.add('near_fronts', a.build(), { label: '이쪽 건물 앞면', upgrade: { role: 'building' } });
  }
  // 골목 입구 모서리의 세로 간판(골목 안에서 끝에 걸려 보임)
  const vSign = (id, x, y, z, text, fg, bg, h = 4, w = 0.75, dir = 'z', tubeColor = null, intensity = 2.4) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(RB(w + 0.08, h + 0.08, 0.34, 0, 0, 0, toon ? 0.12 : 0.03), MAT.signBack));
    const face = E(`vsign_${id}`, '#ffffff', intensity, { map: signTex(text, { bg, fg, w: 128, h: Math.round(128 * h / w), vertical: true, border: fg }) });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face); p.position.z = s * 0.175; if (s < 0) p.rotation.y = Math.PI; g.add(p); }
    if (tubeColor) {
      const tm = E(`neon_${id}`, tubeColor, 4.5);
      const hw = w / 2 + 0.07, hh = h / 2 + 0.07;
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => new THREE.Vector3(a, b, s * 0.2)), true, 'catmullrom', 0.02);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.022, 6, true), tm));
      }
    }
    for (const yy of [h / 2 - 0.4, -h / 2 + 0.4]) g.add(new THREE.Mesh(box(0.34, 0.06, 0.06, -(w / 2 + 0.17), yy, 0), MAT.bars)); // 벽에 고정하는 팔
    g.position.set(x, y, z); if (dir === 'x') g.rotation.y = Math.PI / 2;
    ctx.add(id, g, { label: `세로 간판 ${text}` });
    return g;
  };
  vSign('vsign_corner_l', ALLEY.x0 - 0.6, 6.5, -0.75, '노래연습장', '#7ff3ff', '#0a1a2a', 4.2, 0.8, 'x', '#39d5ff');
  vSign('vsign_corner_r', ALLEY.x1 + 0.9, 7.6, -0.75, '24시해장국', '#ffd36b', '#2b1408', 4.6, 0.8, 'x', '#ff9a3c');

  // ---------- 맞은편 건물 줄(앞면 z = FAR_Z) — 마지막 장면의 주인공
  const FAR = [
    { x0: -26, x1: -12, h: 16, wall: MAT.tileBeige, signs: [['약국', '#ffffff', '#1f7a43'], ['한의원', '#1c3b2a', '#e8efe2']], v: ['한의원', '#ffffff', '#2a6b45', '#4dff9a'], shop: '#e8fff4', kind: 'pharmacy' },
    { x0: -12, x1: -3, h: 22, wall: MAT.concDark, signs: [['당구장', '#ffe14d', '#1a1a1a'], ['스크린골프', '#ffffff', '#0d4d2b']], v: ['노래방', '#ff7ad9', '#1a0618', '#ff2fb8'], shop: '#eef6ff', kind: 'store', shopSign: ['24 편의점', '#ffffff', '#0d6bd1'] },
    { x0: -3, x1: 5, h: 14, wall: MAT.brick, signs: [['호프 BAR', '#ff5a4d', '#170606']], v: ['PC방', '#5ff6ff', '#041820', '#19d9ff'], shop: '#ffd9a8', kind: 'restaurant', shopSign: ['원조 순대국밥', '#fff3d6', '#8c1d14'] },
    { x0: 5, x1: 17, h: 28, wall: MAT.tileWhite, signs: [['피아노 학원', '#1d2b6b', '#f4f1e8'], ['치과', '#ffffff', '#1e66b8'], ['영어 학원', '#ffffff', '#c23b2b']], v: ['스터디카페', '#ffffff', '#3a2a7a', '#9a7bff'], shop: '#ffe2bd', kind: 'cafe', shopSign: ['CAFE', '#ffffff', '#3b2416'] },
    { x0: 17, x1: 26, h: 18, wall: MAT.brick, signs: [['치킨 · 맥주', '#ffffff', '#e0661c']], v: ['노래연습장', '#ffef7a', '#2a2208', '#ffd400'], shop: '#ffd0a0', kind: 'restaurant', shopSign: ['통닭', '#fff1c2', '#b4321e'], billboard: true },
    { x0: 26, x1: 38, h: 24, wall: MAT.concDark, signs: [['헬스 · 필라테스', '#ffffff', '#111111'], ['사우나', '#ff4040', '#f5efe6']], v: ['사우나', '#ffffff', '#b31919', '#ff3b3b'], shop: null },
    { x0: 38, x1: 54, h: 20, wall: MAT.tileBeige, signs: [['한식 뷔페', '#3b1a08', '#f2c14e']], v: ['모범식당', '#ffffff', '#1c5e7a', '#3fd0ff'], shop: '#ffe6b8', kind: 'restaurant', shopSign: ['분식', '#ffffff', '#d23a2e'] },
  ];
  const winMats = [winWarm, winCool, winTv, winBlind];
  FAR.forEach((B, bi) => {
    const r = mulberry(100 + bi); const a = assembly();
    const w = B.x1 - B.x0, cx = (B.x0 + B.x1) / 2, z = FAR_Z - (bi % 3) * 0.35, d = 14;
    a.put(B.wall, S.lean(RB(w - 0.1, B.h - 4, d, cx, 4 + (B.h - 4) / 2, z - d / 2, 0.04), 0.03, 200 + bi));
    const ID = 3.4;   // 가게 깊이(m)
    if (B.shop) {     // 1층을 비워 실제 실내를 넣는다: 뒤쪽 덩어리 + 양옆 기둥 + 천장 슬래브
      a.put(MAT.concDark, RB(w - 0.1, 4, d - ID, cx, 2, z - ID - (d - ID) / 2 - 0.05, 0.03));
      a.put(MAT.concDark, box(0.6, 4, ID, B.x0 + 0.35, 2, z - ID / 2), box(0.6, 4, ID, B.x1 - 0.35, 2, z - ID / 2), box(w - 0.1, 0.9, ID, cx, 3.55, z - ID / 2));
    } else a.put(MAT.concDark, RB(w - 0.1, 4, d, cx, 2, z - d / 2 - 0.05, 0.03));
    a.put(MAT.trim, box(w + 0.2, 0.4, 0.5, cx, B.h + 0.2, z - 0.2), box(w, 0.25, 0.3, cx, 4.0, z + 0.12));      // 옥상 난간, 1층 위 띠
    // 창(층마다) + 실외기 일부
    const cols = Math.max(2, Math.floor((w - 1) / 2.3));
    for (let fy = 5.6, fl = 0; fy < B.h - 1.2; fy += 3.2, fl++) {
      a.put(MAT.trim, box(w - 0.3, 0.12, 0.18, cx, fy - 1.05, z + 0.06));
      for (let c = 0; c < cols; c++) {
        const x = B.x0 + 0.5 + (w - 1) * (c + 0.5) / cols, ww = (w - 1) / cols * 0.72, wh = 1.55;
        const lit = r(); a.put(lit < 0.42 ? winMats[Math.floor(r() * 4)] : MAT.glass, box(ww, wh, 0.02, x, fy, z + 0.012));
        a.put(MAT.frame, box(ww + 0.1, 0.07, 0.1, x, fy + wh / 2, z + 0.05), box(ww + 0.1, 0.07, 0.1, x, fy - wh / 2, z + 0.05), box(0.07, wh, 0.1, x - ww / 2, fy, z + 0.05), box(0.07, wh, 0.1, x + ww / 2, fy, z + 0.05), box(0.05, wh, 0.06, x, fy, z + 0.04));
        if (r() < 0.22) { a.put(MAT.acBody, RB(0.8, 0.6, 0.32, x + (r() - 0.5) * 0.4, fy - 1.25, z + 0.3, 0.03)); a.put(MAT.acGrille, cyl(0.22, 0.02, x, fy - 1.25, z + 0.47, 18, 'z')); }
      }
    }
    // 층별 가로 간판(2·3층 벽에 붙은 넓은 판)
    B.signs.forEach(([text, fg, bg], k) => {
      const y = 5.6 + k * 3.2 + 1.15, sw = Math.min(w - 1.2, 2.2 + [...text].length * 0.95);
      const sm = E(`sign_far_${bi}_${k}`, '#ffffff', 1.8, { map: signTex(text, { fg, bg, w: 512, h: 112 }) });
      a.put(MAT.signBack, RB(sw + 0.12, 0.92, 0.16, cx - (w - sw) * 0.18, y, z + 0.09, 0.02));
      a.put(sm, new THREE.PlaneGeometry(sw, 0.8).translate(cx - (w - sw) * 0.18, y, z + 0.175));
    });
    // 1층 가게: 밝은 유리 진열창 + 간판 + 차양, 또는 내린 셔터
    if (B.shop) {
      shopInterior(ctx, S, MAT, a, { x0: B.x0 + 0.65, x1: B.x1 - 0.65, z, depth: ID, kind: B.kind, light: B.shop, seed: 300 + bi, id: `shop_${bi + 1}` });
      const nm = Math.round((w - 1.4) / 1.6);
      for (let k = 0; k <= nm; k++) a.put(MAT.frame, box(0.08, 3.0, 0.1, B.x0 + 0.7 + k * (w - 1.4) / nm, 1.5, z + 0.05));
      a.put(MAT.frame, box(w - 1.3, 0.1, 0.12, cx, 3.05, z + 0.05), box(w - 1.3, 0.12, 0.14, cx, 0.06, z + 0.05));
      if (!toon) a.put(MAT.shopGlass, box(w - 1.4, 2.95, 0.02, cx, 1.52, z + 0.02));   // 거리가 비치는 진열창 유리(카툰은 유리 없이 열린 진열창)
      if (B.shopSign) { const [tx, fg, bg] = B.shopSign; a.put(E(`shopsign_${bi}`, '#ffffff', 2.0, { map: signTex(tx, { fg, bg, w: 640, h: 96 }) }), new THREE.PlaneGeometry(w - 1.0, 0.75).translate(cx, 3.45, z + 0.32)); a.put(MAT.signBack, RB(w - 0.9, 0.85, 0.26, cx, 3.45, z + 0.17, 0.02)); }
      if (bi % 2 === 0) a.put(bi % 4 === 0 ? MAT.awning : MAT.awningB, RB(w - 1.2, 0.08, 1.1, cx, 3.0, z + 0.62, 0.03));
    } else {
      for (let k = 0; k < 18; k++) a.put(MAT.shutter, box(w - 1.4, 0.13, 0.05, cx, 0.2 + k * 0.155, z + 0.06));
      a.put(MAT.signBack, RB(w - 0.9, 0.85, 0.26, cx, 3.45, z + 0.17, 0.02));
    }
    // 옥상: 물탱크·계단실·광고판
    if (bi % 2 === 1) { a.put(MAT.tank, cyl(0.8, 1.4, cx + w * 0.25, B.h + 0.7, z - 4, 20)); a.put(MAT.rail, cyl(0.04, 1.5, cx + w * 0.25 - 0.5, B.h + 0.3, z - 3.5, 6)); }
    a.put(MAT.concDark, RB(3, 2.6, 3, cx - w * 0.2, B.h + 1.3, z - 6, 0.03));
    if (B.billboard) { a.put(MAT.rail, box(0.12, 3, 0.12, cx - 3, B.h + 1.5, z - 1), box(0.12, 3, 0.12, cx + 3, B.h + 1.5, z - 1)); a.put(E('billboard_far', '#ffffff', 1.6, { map: signTex('맛있는 치킨 1588-0000', { fg: '#ffffff', bg: '#d44a12', w: 1024, h: 256, sub: '배달 24시간' }) }), new THREE.PlaneGeometry(8, 2.2).translate(cx, B.h + 3.6, z - 0.9)); a.put(MAT.signBack, RB(8.3, 2.5, 0.2, cx, B.h + 3.6, z - 1.05, 0.03)); }
    ctx.add(`far_bldg_${bi + 1}`, a.build(), { label: `맞은편 건물 ${bi + 1}`, upgrade: { role: 'building' } });
    // 세로 간판(건물 모서리에서 길 쪽으로 튀어나옴) + 네온 테두리
    const [vt, vfg, vbg, vtube] = B.v;
    const vh = Math.min(B.h - 6, 3.2 + [...vt].length * 1.05);
    vSign(`vsign_far_${bi + 1}`, B.x1 - 0.6, 5.2 + vh / 2, z + 0.84, vt, vfg, vbg, vh, 1.0, 'x', vtube, 2.6);
    // 가게 불빛이 젖은 보도·차도에 번지게(색 조명)
    const tint = new THREE.Color(vtube).lerp(new THREE.Color(B.shop || '#ffffff'), 0.4);
    const L = new THREE.PointLight(tint, 14, 16, 2); L.position.set(B.x1 - 1.0, 4.2, z + 2.2); ctx.light(`spill_far_${bi + 1}`, L);
  });

  // ---------- 가로등·전봇대·전선·신호등
  {
    const a = assembly();
    const lamps = [[-14, -14.7, 1], [4, -14.7, 1], [22, -14.7, 1], [40, -14.7, 1], [-6, -3.3, -1], [13, -3.3, -1], [31, -3.3, -1]];
    lamps.forEach(([x, z, s], i) => {
      a.put(MAT.poleMetal, cyl(0.09, 7.6, x, 3.8, z, 12), tube([[x, 7.4, z], [x, 7.9, z + s * 0.6], [x, 7.95, z + s * 1.6]], 0.06, 12, 8));
      a.put(MAT.poleMetal, RB(0.35, 0.14, 0.7, x, 7.88, z + s * 1.75, 0.03)); a.put(LAMP_LED, box(0.26, 0.03, 0.58, x, 7.8, z + s * 1.75));
      const l = new THREE.PointLight('#e6eeff', 9, 18, 2); l.position.set(x, 7.5, z + s * 1.75); ctx.light(`street_lamp_${i + 1}`, l);
    });
    // 전봇대(콘크리트) + 변압기 + 전선
    const poles = [[-9, -0.55], [11, -0.55], [31, -0.55], [-2, -15.6], [18, -15.6], [38, -15.6]];
    for (const [x, z] of poles) { a.put(MAT.pole, new THREE.CylinderGeometry(0.15, 0.22, 11, 12).translate(x, 5.5, z)); a.put(MAT.poleMetal, box(1.6, 0.1, 0.1, x, 10.2, z), box(1.2, 0.1, 0.1, x, 9.5, z)); a.put(MAT.binGray, cyl(0.28, 0.9, x + 0.35, 8.4, z, 14)); }
    for (let i = 0; i < 2; i++) for (const off of [-0.7, -0.2, 0.3, 0.7]) a.put(MAT.wire, wire([poles[i][0] + off, 10.25, poles[i][1]], [poles[i + 1][0] + off, 10.25, poles[i + 1][1]], 0.6));
    for (let i = 3; i < 5; i++) for (const off of [-0.7, 0, 0.7]) a.put(MAT.wire, wire([poles[i][0] + off, 10.25, poles[i][1]], [poles[i + 1][0] + off, 10.25, poles[i + 1][1]], 0.7));
    for (const [p, q] of [[1, 4], [0, 3], [2, 5]]) a.put(MAT.wire, wire([poles[p][0], 9.5, poles[p][1]], [poles[q][0], 9.5, poles[q][1]], 0.9, 0.014));
    a.put(MAT.wire, wire([poles[0][0], 9.0, poles[0][1]], [ALLEY.x0, 6.8, 1.5], 0.4), wire([poles[1][0], 9.0, poles[1][1]], [ALLEY.x1, 7.5, 1.2], 0.4));
    // 신호등(차량용 팔 + 보행자 신호) 기둥
    a.put(MAT.poleMetal, cyl(0.12, 6.2, 24.2, 3.1, -14.8, 12), box(0.12, 0.12, 6.5, 24.2, 6.0, -11.6));
    a.put(MAT.poleMetal, cyl(0.1, 3, 18.2, 1.5, -3.4, 10));
    ctx.add('street_furniture', a.build(), { label: '가로등·전봇대·신호등', upgrade: { role: 'steel' } });
  }
  const sigBox = (id, x, y, z, rot, colors) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(RB(0.36, 0.36 * colors.length + 0.1, 0.3, 0, 0, 0, 0.04), MAT.rail));
    g.position.set(x, y, z); g.rotation.y = rot; ctx.add(id, g, { label: '신호등' });
    colors.forEach(([cid, c], k) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), E(`sig_${id}_${cid}`, c, 0.05)); m.position.set(0, (colors.length - 1) * 0.18 - k * 0.36, 0.152); g.add(m); ctx.add(`sig_${id}_${cid}`, m, { parent: id }); });
    return g;
  };
  sigBox('signal_road', 24.2, 5.55, -9.2, -Math.PI / 2, [['r', '#ff2a1a'], ['y', '#ffb21a'], ['g', '#2affb0']]);
  sigBox('signal_walk', 18.2, 3.2, -3.55, Math.PI, [['r', '#ff2a1a'], ['g', '#2affb0']]);

  // ---------- 택시(+x 로 지나감) — 전조등이 젖은 길을 쓸고 간다
  {
    const g = new THREE.Group(); const tx = new THREE.Group(); g.add(tx);
    const paint = M('taxi_body_paint', 'paint', '#d77a23', { rough: 0.3 });
    const glassM = M('taxi_window_glass', 'plastic-gloss', '#0f141a', { rough: 0.05 });
    const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; tx.add(o); return o; };
    // 옆모습 윤곽을 밀어낸 차체(바퀴 아치·후드·트렁크) + 유리 온실 + 지붕·기둥
    const ext = (pts, depth, bevel) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); const g2 = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: toon ? 4 : 2, curveSegments: 10 }); g2.translate(0, 0, -depth / 2); return g2; };
    const arch = (cx) => { const out = []; for (let i = 0; i <= 10; i++) { const a = Math.PI - (i / 10) * Math.PI; out.push([cx + Math.cos(a) * 0.42, 0.3 + Math.sin(a) * 0.42]); } return out; }; // 바퀴 아치(뒤→앞)
    const bodyPts = [[2.28, 0.3], [2.36, 0.56], [2.22, 0.78], [0.95, 0.92], [-1.72, 0.97], [-2.3, 0.9], [-2.36, 0.58], [-2.28, 0.3], ...arch(-1.45), [1.05, 0.3], ...arch(1.45), [2.28, 0.3]];
    add(ext(bodyPts, 1.62, toon ? 0.14 : 0.07), paint);
    add(ext([[0.95, 0.93], [0.3, 1.36], [-1.0, 1.38], [-1.7, 0.98]], 1.5, 0.03), glassM);
    add(RB(1.42, 0.06, 1.6, -0.36, 1.41, 0, 0.03), paint);
    for (const s of [-1, 1]) { add(box(0.09, 0.44, 0.04, -0.32, 1.16, s * 0.77), paint); add(box(0.22, 0.12, 0.08, 0.82, 1.0, s * 0.92), paint); add(box(1.9, 0.02, 0.01, -0.2, 0.62, s * 0.88), M('taxi_trim_dark', 'rubber', '#222428')); }
    add(RB(0.7, 0.24, 0.32, -0.35, 1.56, 0, 0.05), E('taxi_roof_sign', '#ffffff', 1.8, { map: signTex('개인택시', { fg: '#1a1a1a', bg: '#ffd84a', w: 256, h: 96 }) }));
    for (const [x, zz] of [[1.45, -0.8], [1.45, 0.8], [-1.45, -0.8], [-1.45, 0.8]]) { add(cyl(0.34, 0.24, x, 0.34, zz, 24, 'z'), M('taxi_tire_rubber', 'rubber', '#151515')); add(cyl(0.21, 0.25, x, 0.34, zz, 16, 'z'), M('taxi_wheel_chrome', 'chrome', '#cfd3d8')); }
    for (const s of [-1, 1]) { add(RB(0.08, 0.13, 0.4, 2.3, 0.68, s * 0.58, 0.03), E('taxi_headlight', '#fff4e0', 6)); add(RB(0.08, 0.12, 0.38, -2.32, 0.76, s * 0.6, 0.03), E('taxi_taillight', '#ff1a10', 3)); }
    add(RB(0.12, 0.16, 1.7, 2.34, 0.4, 0, 0.04), M('taxi_bumper_rubber', 'rubber', '#202226')); add(RB(0.12, 0.16, 1.7, -2.34, 0.42, 0, 0.04), M('taxi_bumper_rubber', 'rubber', '#202226'));
    add(box(0.02, 0.1, 0.5, 2.37, 0.52, 0), M('taxi_grille_dark', 'plastic-matte', '#15171a'));
    g.position.set(CONTENT.taxi.x0, ROAD.y, CONTENT.taxi.z);
    ctx.add('taxi', g, { label: '택시', important: true, upgrade: { role: 'vehicle' } });
    for (const s of [-1, 1]) { const sp = new THREE.SpotLight('#fff1d8', 40, 30, 0.45, 0.6, 2); sp.position.set(2.3, 0.8, s * 0.6); ctx.light(`taxi_head_${s < 0 ? 'l' : 'r'}`, sp, { parent: 'taxi' }); sp.target.position.set(12, -0.6, s * 1.2); tx.add(sp.target); sp.target.userData.export = false; }
    const tl = new THREE.PointLight('#ff2010', 2.5, 5, 2); tl.position.set(-2.6, 0.7, 0); ctx.light('taxi_tail_glow', tl, { parent: 'taxi' });
  }

  // ---------- 밤 하늘·주변광·달빛(약하게)
  const hemi = new THREE.HemisphereLight('#28324f', '#0b0c10', toon ? 0.7 : 0.45); ctx.light('night_ambient', hemi);
  const moon = new THREE.DirectionalLight('#9bb0de', toon ? 0.5 : 0.3); moon.position.set(-14, 30, 18); moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -30, right: 40, top: 30, bottom: -30, near: 1, far: 90 }); moon.shadow.bias = -0.0004;
  ctx.light('moon_light', moon); moon.target.position.set(4, 0, 0);
  // 하늘 쪽 배경(구름 낀 도시 밤하늘: 불빛에 물든 낮은 구름) — 큰 반구 하나, 위로 갈수록 어둡게
  {
    const geo = new THREE.SphereGeometry(400, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2); const col = []; const p = geo.attributes.position;
    const lo = new THREE.Color(S.C('#3a2f45')), hi = new THREE.Color(S.C('#0b0f1c'));
    for (let i = 0; i < p.count; i++) { const k = Math.pow(Math.max(0, p.getY(i)) / 400, 0.45); const c = lo.clone().lerp(hi, k); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, name: 'night_sky_dome' }); m.userData.styleAware = true; // 색이 S.C() 로 형태별
    const dome = new THREE.Mesh(geo, m); dome.position.set(10, -20, -10);
    ctx.add('night_sky', dome, { upgrade: { role: 'sky' } });
  }
  // 비(효과 레이어 — 세 형태 공통으로 Blender 결과 위에 합성)
  rain(ctx, 'rain', { box: [-8, -0.3, -22, 12, 12, 24], count: toon ? 3500 : 7000, speed: toon ? 7 : 9.5, length: toon ? 0.5 : 0.42, wind: [0.9, 0.4],
    color: toon ? '#d8ecff' : '#b9c6da', opacity: toon ? 0.7 : 0.5, splashes: 1100, splashBox: [-6, -15, 10, 22], groundY, seed: 23 });
  return S;
}

/** 내용 쪽 움직임(카메라 제외): 택시 주행, 신호 바뀜, 간판 지직거림 */
export function contentKeys(tl) {
  const { t0, t1, x0, x1, z } = CONTENT.taxi;
  tl.key('taxi', 'position', [[0, [x0, ROAD.y, z]], [t0, [x0, ROAD.y, z], 'step'], [t1, [x1, ROAD.y, z], 'linear']]);
  tl.key('taxi', 'visible', [[0, false], [t0 - 0.01, true, 'step']]);
  const g = CONTENT.signal.green;
  tl.key('sig_signal_walk_r', 'material.emissiveIntensity', [[0, 4], [g, 0.05, 'step']]);
  tl.key('sig_signal_walk_g', 'material.emissiveIntensity', [[0, 0.05], [g, 4, 'step']]);
  tl.key('sig_signal_road_r', 'material.emissiveIntensity', [[0, 0.05], [g - 2.2, 0.05], [g - 0.01, 4, 'step']]);
  tl.key('sig_signal_road_y', 'material.emissiveIntensity', [[0, 0.05], [g - 2.2, 4, 'step'], [g - 0.01, 0.05, 'step']]);
  tl.key('sig_signal_road_g', 'material.emissiveIntensity', [[0, 4], [g - 2.2, 0.05, 'step']]);
  const fk = [[0, 2.2]];
  for (const [a, b] of CONTENT.flicker) { fk.push([a, 2.2]); fk.push([a + 0.04, 0.2, 'step']); fk.push([a + (b - a) * 0.4, 1.6, 'step']); fk.push([a + (b - a) * 0.55, 0.15, 'step']); fk.push([b, 2.2, 'step']); }
  tl.key('sign_hof', 'material.emissiveIntensity', fk);
}
