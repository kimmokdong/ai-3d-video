// 종이비행기와 철교 — 일본 애니메이션 배경풍(meta.style: 'anime') 시험 장면
// 낮, 들판 위를 종이비행기가 오른쪽으로 미끄러지듯 날고, 카메라가 그 옆을 따라가며 들판을 훑는다.
// 멀리 강을 건너는 붉은 트러스 철교 위로 전철이 같은 방향으로 지나간다. 사람·동물 없음.
// 형태는 실제 비례(협궤 선로·트러스·가선주·4량 전동차), 칠은 kit/anime.js(2단 칠·하늘빛 그림자·대기 원근).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { animeSky, animeCloud, animeGrass, animeWater, animeTree, lumpGeometry, mulberry, createAnimeState } from './runtime/kit/anime.js';
import { EASE } from './runtime/kit/ease.js';
import { loadAsset } from './runtime/kit/assets.js';

// ---------------------------------------------------------------- (가) 내용 뼈대 — 스타일과 무관
const CONTENT = {
  duration: 12,
  scenes: [
    { id: 's1', label: '풀잎 위 종이비행기', start: 0, end: 3.5 },
    { id: 's2', label: '들판이 열리고 전철 등장', start: 3.5, end: 8 },
    { id: 's3', label: '철교를 건너는 전철', start: 8, end: 12 },
  ],
  // 종이비행기 경로: [시각, [x, y, z]] — 오른쪽(+x)으로 날며 천천히 강 쪽으로 오른다
  plane: [[0, [-34, 1.0, 6]], [2, [-24.5, 1.25, 5]], [4, [-12, 1.8, 3]], [6, [3, 2.5, 0.5]], [8, [21, 3.3, -2.5]], [10, [43, 4.7, -6.5]], [12, [69, 6.8, -12]]],
  train: { cars: 4, carLen: 20, head0: -234, speed: 32 }, // 머리 x = head0 + speed·t (약 115 km/h)
};

// ---------------------------------------------------------------- 지형(강·둑) 상수
const RAIL_Z = -120, RAIL_Y = 5.3, EMB_H = 5;
const riverX = (z) => 70 + 14 * Math.sin(z * 0.011 + 0.6);
const BRIDGE = { x0: 16, x1: 106 }; // riverX(-120) ≈ 61 을 가운데로 3경간 30m
const PATH_Z = -30;
function groundY(x, z) {
  const d = Math.abs(x - riverX(z));
  if (d < 22) return -2.2;
  if (d < 30) { const u = (d - 22) / 8; return -2.2 + 2.2 * (u * u * (3 - 2 * u)); }
  const away = Math.min(1, (d - 30) / 25);
  return away * (0.35 * Math.sin(x * 0.031) * Math.sin(z * 0.027 + 1.1) + 0.2 * Math.sin(x * 0.07 + z * 0.05));
}

// ---------------------------------------------------------------- 경로 함수(타임라인과 공유)
const planeCurve = new THREE.CatmullRomCurve3(CONTENT.plane.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
function planeAt(t) {
  const K = CONTENT.plane, n = K.length - 1;
  let i = 0;
  while (i < n - 1 && t > K[i + 1][0]) i++;
  const u = (i + Math.min(1, Math.max(0, (t - K[i][0]) / (K[i + 1][0] - K[i][0])))) / n;
  return planeCurve.getPoint(u);
}
const smooth = (a, b, u) => a + (b - a) * EASE.inOutSine(Math.min(1, Math.max(0, u)));
function lerp3(keys, t) { // [[t,[x,y,z]],...] 부드러운 보간
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [ta, a] = keys[i - 1], [tb, b] = keys[i]; const u = (t - ta) / (tb - ta); return a.map((v, k) => smooth(v, b[k], u)); }
  return keys[keys.length - 1][1];
}
// 카메라: 종이비행기 기준 상대 위치(뒤·왼쪽 낮게 → 점점 물러나며 높게), 시선은 비행기에서 철교 쪽으로 조금씩
const CAM_OFFSET = [[0, [-0.9, 0.2, 1.15]], [3.5, [-1.15, 0.3, 1.6]], [7, [-0.95, 0.38, 2.0]], [10, [-0.7, 0.45, 2.3]], [12, [-0.6, 0.5, 2.6]]];
const LOOK_BLEND = [[0, [0, 0, 0]], [5, [0, 0, 0]], [12, [0.015, 0, 0]]];
const BRIDGE_C = new THREE.Vector3((BRIDGE.x0 + BRIDGE.x1) / 2, 7, RAIL_Z);

// ---------------------------------------------------------------- 형태 도우미
/** a→b 사이 좌표 목록. bands = [[이 값 미만이면, 간격], ...] 구간별 간격(강 주변만 촘촘하게), 그 밖은 last */
function steps(a, b, bands, last) { const out = []; let v = a; while (v < b) { out.push(v); const band = bands.find(([end]) => v < end); v += band ? band[1] : last; } out.push(b); return out; }
/** xs × zs 격자 땅(y=0, 위를 향함) */
function gridGeometry(xs, zs) {
  const pos = [], idx = [];
  for (const z of zs) for (const x of xs) pos.push(x, 0, z);
  const W = xs.length;
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1);
function beam(a, b, t = 0.35, t2 = t) { // a→b 를 잇는 각재
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  _q.setFromUnitVectors(Z, d.normalize());
  return new THREE.BoxGeometry(t, t2, L).applyMatrix4(_m.compose(A.clone().add(B).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1)));
}
const merged = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);
function M(name, color, anime = {}, extra = {}) { const m = new THREE.MeshStandardMaterial({ color, name, ...extra }); m.userData.anime = anime; return m; }
function mesh(geo, mat, { cast = true, receive = true } = {}) { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = receive; return o; }

export default {
  meta: {
    title: '종이비행기와 철교', duration: CONTENT.duration, fps: 30, aspect: '16:9', fov: 40, background: '#cfe6f6',
    style: 'semi', // 신카이식 애니메이션풍 시험: 사실풍으로 내보내 Blender 에서 촘촘한 풀·사진 질감 + 애니 색감 마감(shinkai_look.py)
    form: { detail: 'none' },
    anime: { time: 'day', bloom: 0.3, diffusion: 0.1, saturation: 1.1, vignette: 0.2 },
    look: { mood: '맑은 여름 낮, 큰 뭉게구름, 바람에 흔들리는 들판' },
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    if (!ctx.anime) ctx.anime = createAnimeState(ctx.meta); // kit/anime.js 도형 도구만 빌려 쓴다(칠 변환은 하지 않음)
    const P = ctx.anime.palette;
    animeSky(ctx, { elevation: 30, azimuth: 68, haze: [70, 1100], hazeMax: 0.8, shadowArea: 45, sunDisc: false });

    // ---- 땅: 강바닥·둑(강가 비탈)·들판의 완만한 기복. 정점색으로 강바닥(갈색)·비탈(짙은 풀)·들판(풀)
    const gGeo = gridGeometry(steps(-700, 900, [[20, 10], [125, 1.5]], 10), steps(-1150, 250, [[-300, 15]], 4));
    const gp = gGeo.attributes.position, gc = [];
    const cField = new THREE.Color('#72a74b'), cField2 = new THREE.Color('#93bd5e'), cField3 = new THREE.Color('#5f9443'), cBank = new THREE.Color('#477f37'), cBed = new THREE.Color('#8a7a5a');
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i), z = gp.getZ(i), y = groundY(x, z);
      gp.setY(i, y);
      const d = Math.abs(x - riverX(z));
      // 들판의 큰 붓 얼룩: 밝은 황록 / 짙은 녹색 구역이 수십 m 단위로 번갈아
      const patch = 0.5 + 0.5 * Math.sin(x * 0.018 + Math.sin(z * 0.011) * 2.2) * Math.cos(z * 0.021 - x * 0.006);
      const field = patch > 0.5 ? cField.clone().lerp(cField2, (patch - 0.5) * 1.6) : cField.clone().lerp(cField3, (0.5 - patch) * 1.4);
      const c = d < 23 ? cBed : d < 31 ? cBank.clone().lerp(field, (d - 23) / 8) : field;
      gc.push(c.r, c.g, c.b);
    }
    gGeo.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
    gGeo.computeVertexNormals();
    const ground = mesh(gGeo, M('field_ground', '#ffffff', { paint: 0.12, paintScale: 0.05 }, { vertexColors: true }), { cast: false });
    ctx.add('field_ground', ground, { upgrade: { role: 'ground' } });

    // ---- 강: 하늘·철교가 비치는 물
    animeWater(ctx, 'river', { size: [84, 1400], position: [70, -1.15, -450], tint: '#3f7dbf', reflect: 0.45, sparkle: 0.7 });

    // ---- 농로(흙길)와 전봇대·전선
    const pathGeo = new THREE.PlaneGeometry(304, 3.2, 152, 1).rotateX(-Math.PI / 2).translate(-108, 0, PATH_Z);   // 강둑(x≈46)에서 끝난다
    const pp = pathGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setY(i, groundY(pp.getX(i), pp.getZ(i)) + 0.04);
    pathGeo.computeVertexNormals();
    ctx.add('farm_path', mesh(pathGeo, M('farm_path', '#c4a774', { paint: 0.1, paintScale: 0.2 }), { cast: false }), { upgrade: { role: 'ground' } });
    const poleXs = [-150, -112, -74, -36, 2, 40];
    const wood = M('pole_wood', '#7b6450', { paint: 0.05 });
    const poles = [], tops = [];
    for (const x of poleXs) {
      const z = PATH_Z - 3, y0 = groundY(x, z);
      poles.push(box(0.26, 9, 0.26, x, y0 + 4.5, z), box(0.14, 0.14, 1.9, x, y0 + 8.4, z), box(0.18, 0.1, 0.1, x, y0 + 7.6, z));
      tops.push([x, y0 + 8.5, z]);
    }
    ctx.add('utility_poles', mesh(merged(poles), wood), { label: '전봇대' });
    const wires = [];
    for (const dx of [-0.8, 0, 0.8]) for (let i = 0; i < tops.length - 1; i++) {
      const a = new THREE.Vector3(tops[i][0], tops[i][1], tops[i][2] + dx * 0), b = new THREE.Vector3(tops[i + 1][0], tops[i + 1][1], tops[i + 1][2]);
      a.y += dx === 0 ? 0.05 : 0; b.y += dx === 0 ? 0.05 : 0; a.x += 0; const off = new THREE.Vector3(0, 0, 0); // 같은 높이 세 가닥(크로스암 끝 + 가운데)
      const sag = (u) => 0.9 * 4 * u * (1 - u);
      const pts = [];
      for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * u + off.x, a.y + (b.y - a.y) * u - sag(u), a.z + dx)); }
      wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 4, false));
    }
    ctx.add('field_wires', mesh(merged(wires), M('wire_dark', '#3a3f4c', { paint: 0 }), { cast: false, receive: false }), { label: '전선' });

    // ---- 철도 둑(양쪽) + 자갈 + 침목·레일 + 가선주·전차선
    const embMat = M('embankment', '#5f9442', { paint: 0.1, paintScale: 0.08 });
    const ballast = M('ballast', '#9a958c', { paint: 0.12, paintScale: 0.9 });
    const shape = new THREE.Shape([new THREE.Vector2(-11.5, -1.2), new THREE.Vector2(11.5, -1.2), new THREE.Vector2(4, EMB_H), new THREE.Vector2(-4, EMB_H)]);
    const embGeos = [], balGeos = [];
    for (const [xa, xb] of [[-800, BRIDGE.x0], [BRIDGE.x1, 900]]) {
      const L = xb - xa;
      embGeos.push(new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false }).rotateY(Math.PI / 2).translate(xa, -0.1, RAIL_Z));
      balGeos.push(box(L, 0.45, 7, (xa + xb) / 2, EMB_H - 0.1, RAIL_Z));
    }
    // 둑 끝: 수직 단면(잘린 단면처럼 보임) 대신 강 쪽으로 비스듬히 내려가는 경사면 + 콘크리트 교대(실제 철교 구조)
    const endSlope = (x, dir) => {
      const run = 9, top = EMB_H - 0.1, foot = -1.3, g = new THREE.BufferGeometry();
      const P = [[x, foot, RAIL_Z - 11.5], [x, foot, RAIL_Z + 11.5], [x, top, RAIL_Z + 4], [x, top, RAIL_Z - 4],
        [x + dir * run, foot, RAIL_Z - 6.5], [x + dir * run, foot, RAIL_Z + 6.5]];
      const tri = [[3, 2, 5], [3, 5, 4], [0, 3, 4], [1, 5, 2], [0, 4, 5], [0, 5, 1]];
      const pos = [];
      for (const t of (dir > 0 ? tri : tri.map(([a, b, c]) => [a, c, b]))) for (const i of t) pos.push(...P[i]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); g.computeVertexNormals();   // 합치기 위해 압출 메시와 같은 속성
      return g;
    };
    embGeos.push(endSlope(BRIDGE.x0, 1), endSlope(BRIDGE.x1, -1));
    ctx.add('embankment', mesh(merged(embGeos.map((g) => g.index ? g.toNonIndexed() : g)), embMat), { label: '철도 둑' });
    const abutMat = M('abutment_concrete', '#a8a49a', { paint: 0.08 });
    ctx.add('abutments', mesh(merged([box(2.2, EMB_H + 1.6, 9.6, BRIDGE.x0 + 0.6, (EMB_H - 1.4) / 2, RAIL_Z), box(2.2, EMB_H + 1.6, 9.6, BRIDGE.x1 - 0.6, (EMB_H - 1.4) / 2, RAIL_Z)]), abutMat), { label: '교대', upgrade: { role: 'concrete' } });
    ctx.add('ballast', mesh(merged(balGeos), ballast, { cast: false }));
    const sleeperGeo = new THREE.BoxGeometry(0.24, 0.16, 2.1);
    const sleepers = new THREE.InstancedMesh(sleeperGeo, M('sleeper', '#7c7468', { paint: 0.05 }), 2800);
    let si = 0;
    for (let x = -800; x < 900 && si < 2800; x += 0.62) { _m.makeTranslation(x, RAIL_Y - 0.2, RAIL_Z); sleepers.setMatrixAt(si++, _m); }
    sleepers.count = si; sleepers.receiveShadow = true;
    ctx.add('sleepers', sleepers);
    const railGeo = merged([box(1700, 0.16, 0.08, 50, RAIL_Y, RAIL_Z - 0.533), box(1700, 0.16, 0.08, 50, RAIL_Y, RAIL_Z + 0.533)]);
    ctx.add('rails', mesh(railGeo, M('rail', '#8e8f94', { paint: 0, hi: 0.4 }), { cast: false }));
    const cat = [];
    for (let x = -790; x < 900; x += 45) {
      if (x > BRIDGE.x0 - 6 && x < BRIDGE.x1 + 6) continue; // 철교 위는 트러스 문틀에 단다
      cat.push(box(0.32, 7, 0.32, x, RAIL_Y + 3.2, RAIL_Z - 3.4), box(0.16, 0.16, 4.6, x, RAIL_Y + 6.2, RAIL_Z - 1.4), beam([x, RAIL_Y + 6.6, RAIL_Z - 3.3], [x, RAIL_Y + 6.25, RAIL_Z - 0.6], 0.09));
    }
    ctx.add('catenary_poles', mesh(merged(cat), M('catenary', '#8a8f98', { paint: 0.04 }), { cast: false }), { label: '가선주' });
    const cw = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-800, RAIL_Y + 5.0, RAIL_Z), new THREE.Vector3(900, RAIL_Y + 5.0, RAIL_Z), new THREE.Vector3(-800, RAIL_Y + 5.75, RAIL_Z), new THREE.Vector3(900, RAIL_Y + 5.75, RAIL_Z)]);
    ctx.add('catenary_wires', new THREE.LineSegments(cw, new THREE.LineBasicMaterial({ color: '#4a5263', name: 'cat_wire' })), { label: '전차선' }); // 멀리 있는 가는 선은 면이 아니라 1px 선(끊김 방지)

    // ---- 붉은 트러스 철교(3경간 30m, 워런 트러스) + 교각
    // 실제 리벳 트러스의 구조 단서: 부재 = 두 장의 강판(사이가 비침) + 띠판, 절점마다 연결판(거싯), 아래는 가로보·세로보·수평 가새, 한쪽 점검 통로·난간
    const tr = [], H = 6.2, half = 2.7, yb = RAIL_Y - 0.25;
    const plate = (a, b, depth, thick, zoff) => { // 트러스 면(xy) 안의 판: a→b 길이, depth 폭, thick 두께, z 로 띄움
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      return box(L, depth, thick).rotateZ(Math.atan2(dy, dx)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] + zoff);
    };
    const member = (a, b, depth, w, battens = true) => { // 조립 부재: 두 웨브 판 + 일정 간격 띠판
      tr.push(plate(a, b, depth, 0.05, -w / 2), plate(a, b, depth, 0.05, w / 2));
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / 1.1));
      if (battens) for (let i = 1; i < n; i++) {
        const u = i / n, c = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2]];
        tr.push(plate([c[0] - 0.12 * (b[0] - a[0]) / L, c[1] - 0.12 * (b[1] - a[1]) / L, c[2]], [c[0] + 0.12 * (b[0] - a[0]) / L, c[1] + 0.12 * (b[1] - a[1]) / L, c[2]], depth * 0.92, w, 0));
      }
    };
    const chord = (a, b, depth, w) => { // 현재: 두 웨브 + 위 덮개판(빗물이 고이는 면)
      member(a, b, depth, w, false);
      tr.push(plate([a[0], a[1] + depth / 2, a[2]], [b[0], b[1] + depth / 2, b[2]], 0.04, w + 0.12, 0));
    };
    const gusset = (x, y, z, up) => { for (const zo of [-0.3, 0.3]) tr.push(box(1.7, 1.25, 0.03, x, y + (up ? -0.3 : 0.3), z + zo)); };
    for (let s = 0; s < 3; s++) {
      const x0 = BRIDGE.x0 + s * 30;
      for (const zz of [RAIL_Z - half, RAIL_Z + half]) {
        chord([x0, yb, zz], [x0 + 30, yb, zz], 0.75, 0.5);                 // 아래 현
        chord([x0 + 5, yb + H, zz], [x0 + 25, yb + H, zz], 0.6, 0.5);      // 위 현
        member([x0, yb, zz], [x0 + 5, yb + H, zz], 0.5, 0.48); member([x0 + 30, yb, zz], [x0 + 25, yb + H, zz], 0.5, 0.48); // 끝 경사재
        for (let k = 0; k < 4; k++) {
          const xa = x0 + 5 + k * 5;
          member([xa, yb + H, zz], [xa + 2.5, yb, zz], 0.34, 0.4); member([xa + 2.5, yb, zz], [xa + 5, yb + H, zz], 0.34, 0.4); // 사재(W)
          member([xa + 5, yb, zz], [xa + 5, yb + H, zz], 0.26, 0.36);      // 수직재
        }
        for (let k = 0; k <= 6; k++) gusset(x0 + k * 5, yb, zz, false);  // 아래 절점
        for (let k = 1; k <= 5; k++) gusset(x0 + k * 5, yb + H, zz, true); // 위 절점
        for (let k = 0; k < 6; k++) gusset(x0 + 2.5 + k * 5, yb, zz, false);
      }
      for (let k = 1; k <= 5; k++) tr.push(beam([x0 + k * 5, yb + H, RAIL_Z - half], [x0 + k * 5, yb + H, RAIL_Z + half], 0.25)); // 위 가로보
      for (let k = 1; k < 5; k++) tr.push(beam([x0 + k * 5, yb + H, RAIL_Z - half], [x0 + k * 5 + 5, yb + H, RAIL_Z + half], 0.1), beam([x0 + k * 5, yb + H, RAIL_Z + half], [x0 + k * 5 + 5, yb + H, RAIL_Z - half], 0.1)); // 위 수평 가새(X)
      for (let k = 0; k <= 12; k++) tr.push(box(0.35, 0.95, 2 * half, x0 + k * 2.5, yb - 0.2, RAIL_Z)); // 가로보
      tr.push(box(30, 0.8, 0.28, x0 + 15, yb - 0.1, RAIL_Z - 0.55), box(30, 0.8, 0.28, x0 + 15, yb - 0.1, RAIL_Z + 0.55)); // 세로보
      for (let k = 0; k < 6; k++) tr.push(beam([x0 + k * 5, yb - 0.6, RAIL_Z - half], [x0 + k * 5 + 5, yb - 0.6, RAIL_Z + half], 0.12), beam([x0 + k * 5, yb - 0.6, RAIL_Z + half], [x0 + k * 5 + 5, yb - 0.6, RAIL_Z - half], 0.12)); // 아래 수평 가새
      tr.push(box(30, 0.06, 0.9, x0 + 15, yb + 0.15, RAIL_Z + half + 0.75)); // 점검 통로(바깥쪽)
      for (let k = 0; k <= 15; k++) tr.push(box(0.05, 1.1, 0.05, x0 + k * 2, yb + 0.7, RAIL_Z + half + 1.17));
      tr.push(box(30, 0.05, 0.05, x0 + 15, yb + 1.25, RAIL_Z + half + 1.17), box(30, 0.04, 0.04, x0 + 15, yb + 0.75, RAIL_Z + half + 1.17)); // 난간
    }
    const truss = mesh(merged(tr), M('truss_red', '#b34c37', { paint: 0.05, hi: 0.25, hiThreshold: 0.85 }));
    ctx.add('truss_bridge', truss, { label: '철교', important: true });
    const piers = [];
    for (const x of [BRIDGE.x0 + 30, BRIDGE.x0 + 60]) piers.push(box(3.2, 8.2, 8.4, x, RAIL_Y - 0.6 - 4.1, RAIL_Z), box(3.8, 0.5, 9, x, RAIL_Y - 0.85, RAIL_Z));
    for (const x of [BRIDGE.x0 - 1.5, BRIDGE.x1 + 1.5]) piers.push(box(3, 7, 9, x, RAIL_Y - 4.1, RAIL_Z));
    ctx.add('bridge_piers', mesh(merged(piers), M('pier_concrete', '#c9c1b0', { paint: 0.08, paintScale: 0.5 })));

    // ---- 전철 4량(협궤 통근형 전동차: 은색 차체·녹색 띠·창 띠·출입문·지붕 냉방기·팬터그래프·대차)
    const train = new THREE.Group();
    const silver = M('train_body', '#dfe3e8', { hi: 0.5, paint: 0.02 }), stripe = M('train_stripe', '#2f9a62', { paint: 0 }), glass = M('train_glass', '#3c4d68', { paint: 0, hi: 0.3 });
    const dark = M('train_under', '#3b3f47', { paint: 0 }), roofM = M('train_roof', '#a9adb5', { paint: 0.02 }), door = M('train_door', '#c9ced6', { paint: 0 });
    const { cars, carLen } = CONTENT.train, W = 2.9, floorY = RAIL_Y + 1.15, bodyH = 2.95;
    for (let c = 0; c < cars; c++) {
      const x0 = -c * (carLen + 0.6), cx = x0 - carLen / 2;
      const body = [box(carLen, bodyH, W, cx, floorY + bodyH / 2, 0)], st = [], gl = [], un = [], rf = [], dr = [];
      for (const s of [-1, 1]) {
        const zf = s * (W / 2 + 0.012);
        st.push(box(carLen - 0.2, 0.22, 0.03, cx, floorY + 0.95, zf), box(carLen - 0.2, 0.08, 0.03, cx, floorY + bodyH - 0.35, zf));
        for (let d = 0; d < 4; d++) { // 출입문 4개(양쪽)
          const dx = x0 - 2.2 - d * 5.2;
          dr.push(box(1.3, 1.95, 0.04, dx, floorY + 1.05, zf));
          gl.push(box(0.42, 0.8, 0.05, dx - 0.32, floorY + 1.6, zf), box(0.42, 0.8, 0.05, dx + 0.32, floorY + 1.6, zf));
        }
        for (let w = 0; w < 3; w++) gl.push(box(3.4, 0.95, 0.05, x0 - 4.8 - w * 5.2, floorY + 1.6, zf)); // 문 사이 큰 창
        gl.push(box(0.9, 0.9, 0.05, x0 - 0.9, floorY + 1.6, zf), box(0.9, 0.9, 0.05, x0 - carLen + 0.9, floorY + 1.6, zf));
      }
      rf.push(box(carLen - 0.4, 0.25, W - 0.3, cx, floorY + bodyH + 0.1, 0));
      for (const ax of [0.25, 0.5, 0.75]) rf.push(box(2.4, 0.45, 1.9, x0 - carLen * ax, floorY + bodyH + 0.42, 0)); // 냉방기
      un.push(box(carLen - 5, 0.6, W - 0.5, cx, floorY - 0.35, 0));
      for (const bx of [x0 - 3, x0 - carLen + 3]) { // 대차 + 바퀴
        un.push(box(2.6, 0.45, 2.3, bx, RAIL_Y + 0.55, 0));
        for (const wx of [-0.95, 0.95]) for (const wz of [-0.55, 0.55]) un.push(new THREE.CylinderGeometry(0.43, 0.43, 0.12, 14).rotateX(Math.PI / 2).translate(bx + wx, RAIL_Y + 0.43, wz));
      }
      if (c === 0) { // 앞머리: 운전실 창·전조등
        gl.push(box(0.05, 1.0, 2.2, x0 + 0.02, floorY + 1.75, 0));
        st.push(box(0.05, 0.3, W - 0.2, x0 + 0.02, floorY + 0.95, 0));
      }
      if (c === 1 || c === 2) { // 싱글암 팬터그래프
        const px = x0 - carLen * 0.5, top = RAIL_Y + 5.0;
        un.push(box(1.2, 0.25, 1.2, px, floorY + bodyH + 0.35, 0));
        un.push(beam([px - 0.6, floorY + bodyH + 0.45, 0], [px + 0.7, (floorY + bodyH + top) / 2, 0], 0.08), beam([px + 0.7, (floorY + bodyH + top) / 2, 0], [px - 0.2, top - 0.08, 0], 0.07));
        un.push(box(0.15, 0.08, 1.9, px - 0.2, top - 0.05, 0));
      }
      const car = new THREE.Group();
      car.add(mesh(merged(body), silver), mesh(merged(st), stripe), mesh(merged(gl), glass, { cast: false }), mesh(merged(un), dark), mesh(merged(rf), roofM), mesh(merged(dr), door, { cast: false }));
      train.add(car);
    }
    train.position.set(CONTENT.train.head0, 0, RAIL_Z);
    ctx.add('train', train, { label: '전철', important: true });

    // ---- 들판 너머: 농가, 나무, 숲 띠, 먼 산
    const rnd = mulberry(41);
    const wall = M('house_wall', '#ece4d2', { paint: 0.04 }), roofs = [M('roof_blue', '#4d6189', { paint: 0.05, hi: 0.2 }), M('roof_red', '#9c4a3c', { paint: 0.05, hi: 0.2 })], hwin = M('house_window', '#5b6b84', { paint: 0 });
    const houses = [[-235, -168, 0.2], [-205, -182, -0.1], [-120, -205, 0.05], [168, -160, 0.3], [205, -178, -0.2], [262, -170, 0.1], [-300, -150, 0]];
    houses.forEach(([x, z, ry], i) => {
      const g = new THREE.Group(), w = 9 + rnd() * 3, d = 6.5 + rnd() * 2, h = 4.8 + rnd();
      g.add(mesh(box(w, h, d, 0, h / 2, 0), wall));
      const roofShape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.6, 0), new THREE.Vector2(d / 2 + 0.6, 0), new THREE.Vector2(0, 2.6)]);
      g.add(mesh(new THREE.ExtrudeGeometry(roofShape, { depth: w + 1, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-(w + 1) / 2, h, 0), roofs[i % 2]));
      g.add(mesh(merged([box(1.6, 1.1, 0.05, -w * 0.25, h * 0.55, d / 2 + 0.03), box(1.6, 1.1, 0.05, w * 0.2, h * 0.55, d / 2 + 0.03)]), hwin, { cast: false }));
      g.position.set(x, groundY(x, z), z); g.rotation.y = ry;
      ctx.add(`house_${i + 1}`, g, { label: '농가' });
    });
    // 들판의 큰 나무 한 그루(왼쪽 가운데)와 둑 앞뒤 나무들
    // 보관함 활엽수(Blender 스크립트 제작 + CC0 사진 잎·껍질): 들판의 큰 나무, 강둑·철도 둑을 따라 나무 줄
    const TREES = ['tree_broadleaf_a', 'tree_broadleaf_b', 'tree_broadleaf_c'];
    const spots = [[-58, -52, 13], [-170, -98, 10], [-140, -150, 12], [-60, -150, 9], [130, -98, 11], [145, -148, 13], [230, -150, 10], [10, -95, 8], [118, -60, 9],
      [-120, -100, 9], [-95, -97, 11], [-30, -99, 8], [150, -100, 10], [175, -97, 12], [205, -101, 9], [255, -99, 11], [112, -20, 10], [108, 10, 8], [-200, -150, 12], [-100, -160, 11], [190, -160, 12], [300, -150, 11]];
    for (let i = 0; i < spots.length; i++) {
      const [x, z, h] = spots[i];
      const tree = await loadAsset(ctx, TREES[i % 3], { fit: { height: h }, rotateY: (i * 1.7) % 6.28 });
      tree.position.set(x, groundY(x, z), z);
      tree.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      ctx.add(i === 0 ? 'tree_field' : `tree_${i}`, tree, { upgrade: { detail: 'none' }, label: '나무' });
    }
    // 숲 띠(먼 나무 줄): 덩어리 하나로 이어진 수관
    [[-420, -260, 520, 22, 0.28, 3], [330, -280, 460, 20, 0.3, 4], [-40, -420, 900, 26, 0.45, 5], [500, -520, 700, 24, 0.5, 6]].forEach(([x, z, w, h, haze, s], i) => {
      const m = M(`forest_${i + 1}`, '#3f7d3a', { hi: 0.2, rim: 0.2, haze, paint: 0.05, paintScale: 0.05 });
      const f = mesh(lumpGeometry({ size: [w, h, 40], lumps: Math.round(w / 25), seed: s, detail: 1, flatBottom: true, bumps: 0.1 }), m, { cast: false });
      f.position.set(x, -0.5, z);
      ctx.add(`forest_${i + 1}`, f, { label: '먼 숲' });
    });
    // 먼 산 두 겹(가까운 쪽 진하게, 먼 쪽 하늘색에 묻히게)
    [[-950, '#6c8fb9', 0.35, 140, 9], [-1350, '#9cb7d6', 0.55, 230, 13]].forEach(([z, color, haze, peak, s], i) => {
      const r = mulberry(s), pts = [new THREE.Vector2(-2200, -20)];
      for (let x = -2200; x <= 2200; x += 40) pts.push(new THREE.Vector2(x, peak * (0.35 + 0.4 * Math.abs(Math.sin(x * 0.0021 + s)) + 0.25 * Math.sin(x * 0.0063 + s * 2) ** 2) + r() * 6));
      pts.push(new THREE.Vector2(2200, -20));
      const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
      const m = M(`mountain_${i + 1}`, color, { haze, fog: false, paint: 0.04, paintScale: 0.01, shade: color, lit: color });
      const o = mesh(geo, m, { cast: false, receive: false });
      o.position.set(150, 0, z);
      ctx.add(`mountain_${i + 1}`, o, { label: '먼 산' });
    });

    // ---- 뭉게구름
    animeCloud(ctx, 'cloud_main', { position: [260, 70, -1150], size: [460, 300, 220], lumps: 11, seed: 3, haze: 0.08 });
    animeCloud(ctx, 'cloud_left', { position: [-430, 95, -1250], size: [400, 210, 200], lumps: 9, seed: 8, haze: 0.12 });
    animeCloud(ctx, 'cloud_small_1', { position: [-80, 330, -950], size: [170, 55, 90], lumps: 6, seed: 12, haze: 0.05 });
    animeCloud(ctx, 'cloud_small_2', { position: [120, 420, -800], size: [120, 40, 70], lumps: 5, seed: 15, haze: 0.04 });
    animeCloud(ctx, 'cloud_low', { position: [700, 30, -1450], size: [600, 110, 200], lumps: 12, seed: 21, haze: 0.4, hi: 0.3 });

    // ---- 풀밭(종이비행기가 지나는 띠를 촘촘하게)
    animeGrass(ctx, 'grass_field', {
      area: [-75, -108, 165, 40], count: 56000, blades: 3, height: 0.42, width: 0.026, sway: 0.1, flowers: 0.01, seed: 7,
      colors: ['#7aae52', '#88b95a', '#98c463', '#6aa24b', '#afd173', '#8fbe5c'],
      density: (x, z) => {
        const d = Math.abs(x - riverX(z));
        if (d < 27) return 0;
        if (Math.abs(z - PATH_Z) < 2.2) return 0;
        const near = Math.abs(z - (6 - (x + 34) * 0.17)) < 16 ? 1 : 0.28;
        return d < 31 ? near * (d - 27) / 4 : near;
      },
      heightAt: groundY,
    });

    // ---- 종이비행기(실제 다트형 접기: 날개 두 장·접힌 용골, 접힌 선은 가는 선으로)
    const pv = (x, y, z) => new THREE.Vector3(x, y, z);
    const N = pv(0, 0.004, 0.15), T = pv(0, 0.006, -0.13), Lt = pv(-0.105, 0.022, -0.13), Rt = pv(0.105, 0.022, -0.13), Lm = pv(-0.036, 0.012, -0.13), Rm = pv(0.036, 0.012, -0.13), K = pv(0, -0.038, -0.13), Kn = pv(0, -0.006, 0.1);
    const tri = [N, Lm, T, N, Lt, Lm, N, T, Rm, N, Rm, Rt, Kn, T, K, N, T, Kn];
    const pg = new THREE.BufferGeometry().setFromPoints(tri);
    pg.computeVertexNormals();
    const paper = M('paper', '#f6f4ee', { hi: 0.6, hiThreshold: 0.7, paint: 0, shade: '#b9c1e0' }, { side: THREE.DoubleSide });
    const plane = new THREE.Group();
    const body = mesh(pg, paper);
    plane.add(body);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(pg, 1), new THREE.LineBasicMaterial({ color: '#7d86a6', name: 'paper_fold' }));
    edges.userData.export = false;
    plane.add(edges);
    plane.rotation.order = 'YXZ';
    plane.scale.setScalar(1.5); // 큰 종이(B4)로 접은 비행기, 길이 약 42cm
    ctx.add('paper_plane', plane, { label: '종이비행기', important: true });
  },

  timeline(tl) {
    const dt = 1 / 30, T = CONTENT.duration;
    const pos = [], rot = [], cam = [], tgt = [];
    for (let t = 0; t <= T + 1e-6; t += dt) {
      const p = planeAt(t), q = planeAt(Math.min(T, t + 0.05)), r = planeAt(Math.max(0, t - 0.05));
      const v = q.clone().sub(r);
      // 진행 방향을 보고(yaw), 오르면 코가 들리고(pitch), 바람에 살짝 기울며 흔들린다(roll)
      const yaw = Math.atan2(v.x, v.z), pitch = -Math.atan2(v.y, Math.hypot(v.x, v.z)) * 0.8;
      const roll = 0.16 * Math.sin(t * 1.25) + 0.06 * Math.sin(t * 3.1 + 0.7);
      const bob = 0.07 * Math.sin(t * 1.7);
      pos.push([+t.toFixed(4), [p.x, p.y + bob, p.z], 'linear']);
      rot.push([+t.toFixed(4), [pitch + 0.05 * Math.sin(t * 2.3), yaw, roll], 'linear']);
      const off = lerp3(CAM_OFFSET, t), w = lerp3(LOOK_BLEND, t)[0];
      cam.push([+t.toFixed(4), [p.x + off[0], p.y + off[1] + bob * 0.3, p.z + off[2]], 'linear']);
      const look = p.clone().lerp(BRIDGE_C, w);
      tgt.push([+t.toFixed(4), [look.x, look.y + 0.05, look.z], 'linear']);
    }
    tl.key('paper_plane', 'position', pos);
    tl.key('paper_plane', 'rotation', rot);
    tl.camera({ position: cam, target: tgt });
    const { head0, speed } = CONTENT.train;
    tl.key('train', 'position', [[0, [head0, 0, RAIL_Z]], [T, [head0 + speed * T, 0, RAIL_Z], 'linear']]);
  },
};
