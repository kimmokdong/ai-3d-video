// 무인도 주변 환경 v2 — 큰 섬(지름 약 400m) 40초 탐험(글자 없음)
// 흐름: 바다에서 접근 → 서쪽 해변 → 들판 → 강을 거슬러 정글 속으로 → 강이 시작되는 동굴 입구 → 산꼭대기로 상승 → 섬 전체 조망
// 계약: <스킬>/references/scene-contract.md — 화면은 renderAt(t) 의 순수 함수. 무작위는 ctx.rng 와 정수 해시만.
// 단위: 1 = 1m (야자수 6~9m 기준). x 동쪽, z 남쪽.  v1(작은 섬 20초)은 scene.v1-small-island.js.bak
import { mat } from './runtime/kit/materials.js';
import { sky } from './runtime/kit/env.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- 결정적 노이즈
function hash2(ix, iz, s = 0) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (u) => u * u * (3 - 2 * u);
function vnoise(x, z, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = fade(x - ix), fz = fade(z - iz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function fbm(x, z, s = 0, oct = 4) {
  let v = 0, amp = 0.5, fq = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += amp * vnoise(x * fq, z * fq, s + i * 17); n += amp; amp *= 0.5; fq *= 2.03; }
  return v / n;
}
function vnoise3(x, y, z, s) {
  const iy = Math.floor(y), fy = fade(y - iy);
  const a = vnoise(x, z, s + iy * 31), b = vnoise(x, z, s + (iy + 1) * 31);
  return a + (b - a) * fy;
}
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
const f5 = (v) => v.toFixed(5);

// ---------------------------------------------------------------- 섬 지도
const R = 230;                       // 해안선 기준 반지름(실제 해안 ≈ 200m)
const PEAK1 = [70, -60], PEAK2 = [-20, -125];
const FIELD = [-112, -18];           // 들판 중심
const CAVE = [18, -8];               // 동굴 입구(강의 발원지)
const CAVE_AXIS = [0.7071, -0.7071]; // 입구에서 산 안쪽 방향
const RIVER_PTS = [[18, -8], [2, 10], [-20, 30], [-50, 42], [-85, 50], [-120, 62], [-150, 78], [-180, 88], [-215, 96], [-260, 102]];

function fieldMask(x, z) {
  const q = Math.hypot((x - FIELD[0]) / 78, (z - FIELD[1]) / 56) + (fbm(x * 0.02, z * 0.02, 61) - 0.5) * 0.45;
  return 1 - smooth(0.78, 1.0, q);
}
function mountain(x, z) {
  const g1 = Math.exp(-((x - PEAK1[0]) ** 2 + (z - PEAK1[1]) ** 2) / (2 * 62 * 62));
  const g2 = Math.exp(-((x - PEAK2[0]) ** 2 + (z - PEAK2[1]) ** 2) / (2 * 42 * 42));
  const ridge = 1 - Math.abs(fbm(x * 0.018, z * 0.018, 31) * 2 - 1);
  const crag = 1 - Math.abs(fbm(x * 0.06, z * 0.06, 39) * 2 - 1);
  return (g1 * 108 + g2 * 64) * (0.74 + 0.34 * ridge) + (g1 + g2) * (fbm(x * 0.07, z * 0.07, 37) - 0.4) * 12 + (g1 ** 2 + g2 ** 2) * crag * 9;
}
function coastD(x, z) {
  const r = Math.hypot(x * 0.92, z * 1.08);
  return r / R + (fbm(x * 0.006, z * 0.006, 3) - 0.5) * 0.42 + (fbm(x * 0.025, z * 0.025, 5) - 0.5) * 0.07;
}
/** 강을 파기 전의 지형 높이 */
function base(x, z) {
  const d = coastD(x, z);
  const e = 1 - smooth(0.78, 1.04, d);
  let h = -4 + e * 5.4;
  if (d > 1.04) h -= (d - 1.04) * 70;
  const inl = 1 - smooth(0.5, 0.88, d);
  h += inl * (1.5 + fbm(x * 0.014, z * 0.014, 11) * 11);
  const fm = fieldMask(x, z);
  if (fm > 0) h = lerp(h, 5.5 + fbm(x * 0.03, z * 0.03, 13) * 3.2 + inl * 1.5, fm * 0.75);
  h += mountain(x, z) * (1 - smooth(0.55, 0.95, d));
  return h;
}

// ---------------------------------------------------------------- 바다 물결(정점 셰이더, 시간 uniform)
const WAVES = [
  { A: 0.22, L: 52, dir: 0.6 }, { A: 0.15, L: 29, dir: 1.3 }, { A: 0.08, L: 15, dir: -0.4 }, { A: 0.045, L: 8, dir: 2.2 },
].map((w, i) => { const k = (2 * Math.PI) / w.L; return { ...w, k, dx: Math.cos(w.dir), dz: Math.sin(w.dir), w: Math.sqrt(9.8 * k), ph: i * 1.7 }; });
const timeU = { value: 0 };

/** 단조 3차 보간(Fritsch–Carlson): 시간→이동거리. 속도가 매끄럽게 바뀌고 되돌아가지 않는다. */
function pchip(xs, ys, startK = 1, endK = 1) {
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0] * startK; m[n - 1] = d[n - 2] * endK;
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) continue;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return (x) => {
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const t = Math.min(1, Math.max(0, (x - xs[i]) / h[i])), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

let W = null; // build 에서 만든 세계 데이터(timeline·update 가 쓴다)

export default {
  meta: {
    title: '무인도 주변 환경', duration: 40, fps: 30, aspect: '16:9', background: '#9cc6e4', fov: 42, exposure: 0.5,
    look: { environment: 'outdoor', mood: '따뜻한 오후 햇빛, 맑은 하늘, 청록색 얕은 바다, 울창한 정글' },
  },
  scenes: [
    { id: 's1', label: '바다에서 섬으로', start: 0, end: 5 },
    { id: 's2', label: '해변', start: 5, end: 11 },
    { id: 's3', label: '들판', start: 11, end: 17 },
    { id: 's4', label: '강과 정글', start: 17, end: 24.5 },
    { id: 's5', label: '동굴 입구', start: 24.5, end: 30 },
    { id: 's6', label: '산 위로', start: 30, end: 34 },
    { id: 's7', label: '섬 전체', start: 34, end: 40 },
  ],

  async build(ctx) {
    const { THREE } = ctx;
    const rng = ctx.rng;
    const C = (h) => new THREE.Color(h);
    const col = new THREE.Color();
    const { sun } = await sky(ctx, { elevation: 30, azimuth: 300, turbidity: 1.8, rayleigh: 3.2, mie: 0.0025, mieG: 0.8, intensity: 1.1, gain: 0.5, saturation: 2.4, size: 7000 });
    ctx.camera.near = 0.3;
    ctx.scene.fog = new THREE.Fog(new THREE.Color().setRGB(0.47, 0.48, 0.50, THREE.LinearSRGBColorSpace), 1100, 6500);

    const sunLight = new THREE.DirectionalLight('#ffe2b8', 2.6);
    sunLight.position.copy(sun).multiplyScalar(600);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(4096, 4096);
    sunLight.shadow.bias = -0.0003; sunLight.shadow.normalBias = 0.05;
    ctx.light('sun', sunLight);

    // ================================================================ 지형 격자(1m)
    const TS = 560, TN = 560, G0 = -TS / 2;
    const NV = (TN + 1) * (TN + 1);
    const Hb = new Float32Array(NV);
    for (let iz = 0; iz <= TN; iz++) for (let ix = 0; ix <= TN; ix++) Hb[iz * (TN + 1) + ix] = base(G0 + ix, G0 + iz);
    const sampleGrid = (A, x, z) => {
      const fx = Math.min(TN - 1e-3, Math.max(0, x - G0)), fz = Math.min(TN - 1e-3, Math.max(0, z - G0));
      const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, i = iz * (TN + 1) + ix;
      return lerp(lerp(A[i], A[i + 1], u), lerp(A[i + TN + 1], A[i + TN + 2], u), v);
    };

    // ---- 강: 동굴 입구에서 바다까지. 수면 높이는 아래로만 내려간다.
    const rcurve = new THREE.CatmullRomCurve3(RIVER_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const RN = 240, rp = rcurve.getSpacedPoints(RN);
    const RX = rp.map((p) => p.x), RZ = rp.map((p) => p.z);
    const Lc = Math.max(8, Math.min(26, sampleGrid(Hb, CAVE[0], CAVE[1]) - 22));
    const RL = new Float32Array(RN + 1), RW = new Float32Array(RN + 1);
    for (let i = 0; i <= RN; i++) {
      const u = i / RN;
      const want = Math.min(Lc * Math.pow(1 - u, 1.15) + 0.4 * (1 - u), sampleGrid(Hb, RX[i], RZ[i]) - 2.4);
      RL[i] = i === 0 ? Lc : Math.min(RL[i - 1], want);
      RW[i] = 3.6 + 7.5 * Math.pow(u, 1.2);
    }
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < RN; i++) RL[i] = Math.min(RL[i - 1], (RL[i - 1] + RL[i] + RL[i + 1]) / 3);
    for (let i = 0; i <= RN; i++) RL[i] = Math.max(-0.35, RL[i]);
    const riverAt = (x, z) => {
      let best = 1e9, bi = 0, bt = 0;
      for (let i = 0; i < RN; i++) {
        const ax = RX[i], az = RZ[i], bx = RX[i + 1] - ax, bz = RZ[i + 1] - az;
        let t = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - ax - bx * t, dz = z - az - bz * t, d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; bt = t; }
      }
      return { d: Math.sqrt(best), i: bi, t: bt, u: (bi + bt) / RN, L: lerp(RL[bi], RL[bi + 1], bt) };
    };
    const caveLocal = (x, z) => { const dx = x - CAVE[0], dz = z - CAVE[1]; return { a: dx * CAVE_AXIS[0] + dz * CAVE_AXIS[1], b: -dx * CAVE_AXIS[1] + dz * CAVE_AXIS[0] }; };
    const lateral = (a) => (a < 10 ? 0 : ((a - 10) / 35) ** 1.5 * 9);
    const cavePoint = (a, y, b = 0) => { const bb = lateral(a) + b; return new THREE.Vector3(CAVE[0] + CAVE_AXIS[0] * a - CAVE_AXIS[1] * bb, y, CAVE[1] + CAVE_AXIS[1] * a + CAVE_AXIS[0] * bb); };

    const H = new Float32Array(NV), RD = new Float32Array(NV).fill(999);
    for (let iz = 0; iz <= TN; iz++) for (let ix = 0; ix <= TN; ix++) {
      const k = iz * (TN + 1) + ix, x = G0 + ix, z = G0 + iz;
      let h = Hb[k];
      if (x > -290 && x < 60 && z > -60 && z < 160) {
        const r = riverAt(x, z);
        RD[k] = r.d;
        const w = lerp(RW[r.i], RW[r.i + 1], r.t);
        const slope = 0.42 + 0.8 * Math.pow(1 - r.u, 6);
        const target = r.d < w ? r.L - 1.7 * (1 - (r.d / w) ** 2) : r.L + (r.d - w) * slope + Math.max(0, r.d - w - 6) * 0.15;
        if (target < h) h = target; // 강 골짜기는 동굴 자리에서 둥근 골짜기 끝으로 닫힌다(그 위를 바위 언덕이 덮는다)
      }
      H[k] = h;
    }
    const heightAt = (x, z) => sampleGrid(H, x, z);
    const slopeAt = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    const riverDistAt = (x, z) => (x > -290 && x < 60 && z > -60 && z < 160 ? sampleGrid(RD, x, z) : 999);
    const faceUp = (g) => { g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); } return g; };

    /** 동굴 안처럼 하늘빛이 닿지 않는 곳: 정점 속성 envFade(0~1)로 환경광(간접 확산·반사)을 줄인다. Blender 는 실제 가림을 계산하므로 무시해도 된다 */
    const envFadeMat = (m, key) => {
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev(sh, r);
        sh.vertexShader = 'attribute float envFade;\nvarying float vEnvFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEnvFade = envFade;');
        sh.fragmentShader = 'varying float vEnvFade;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vEnvFade;\nreflectedLight.indirectSpecular *= vEnvFade;');
      };
      m.customProgramCacheKey = () => key;
      return m;
    };

    const tgeo = new THREE.PlaneGeometry(TS, TS, TN, TN);
    tgeo.rotateX(-Math.PI / 2);
    tgeo.deleteAttribute('uv');
    const tp = tgeo.attributes.position;
    for (let i = 0; i < tp.count; i++) tp.setY(i, H[i]); // PlaneGeometry 정점 순서 = (iz, ix) 격자 순서
    tgeo.computeVertexNormals();
    { // 동굴 터널 자리의 지형 삼각형을 뚫는다(터널 천장보다 낮은 것만)
      const idx = tgeo.index.array, keep = [];
      for (let t = 0; t < idx.length; t += 3) {
        const a0 = idx[t], a1 = idx[t + 1], a2 = idx[t + 2];
        const ylo = Math.min(tp.getY(a0), tp.getY(a1), tp.getY(a2));
        if (ylo < Lc + 9.8 && [a0, a1, a2].some((q) => { const cl = caveLocal(tp.getX(q), tp.getZ(q)); return cl.a > -0.5 && cl.a < 47 && Math.abs(cl.b - lateral(cl.a)) < 7.5; })) continue;
        keep.push(a0, a1, a2);
      }
      tgeo.setIndex(keep);
    }
    const tn = tgeo.attributes.normal;
    const tcol = new Float32Array(tp.count * 3), FM = new Float32Array(NV);
    const P = {
      wet: C('#bea478'), sand: C('#e8d6a6'), dune: C('#cfc08a'), grass: C('#6f8f3a'), field: C('#97ad4c'), field2: C('#b7b25a'),
      jungle: C('#2d5424'), jungle2: C('#3d6a2a'), scrub: C('#5f7a3c'), rock: C('#8a7d6c'), rockD: C('#635a4e'), moss: C('#4d6b33'), mud: C('#6b5b40'),
    };
    const tmpA = new THREE.Color(), tmpB = new THREE.Color();
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), ny = tn.getY(i);
      const v = fbm(x * 0.08, z * 0.08, 41), fm = (FM[i] = fieldMask(x, z));
      if (y < 0.3) col.copy(P.wet).lerp(P.sand, smooth(-0.8, 0.3, y));
      else if (y < 1.8) col.copy(P.sand).lerp(P.dune, smooth(1.0, 1.8, y) * 0.7);
      else {
        col.copy(P.dune).lerp(P.grass, smooth(1.8, 3.0, y));
        col.lerp(tmpA.copy(P.jungle).lerp(P.jungle2, v), (1 - fm) * smooth(3, 5, y) * (1 - smooth(55, 75, y)));
        col.lerp(tmpB.copy(P.field).lerp(P.field2, fbm(x * 0.05, z * 0.05, 71)), fm * smooth(2.5, 4, y));
        col.lerp(P.scrub, smooth(70, 95, y));
      }
      if (RD[i] < 20 && y > -2) col.lerp(P.mud, (1 - smooth(5, 16, RD[i])) * 0.55);
      const rocky = Math.max(smooth(0.62, 0.42, ny) * smooth(3, 8, y), smooth(108, 125, y) * smooth(0.95, 0.75, ny));
      if (rocky > 0) col.lerp(tmpA.copy(P.rock).lerp(P.rockD, v).lerp(P.moss, (1 - smooth(70, 110, y)) * smooth(0.4, 0.7, fbm(x * 0.09, z * 0.09 + y * 0.15, 43)) * 0.85), rocky * (0.75 + 0.25 * v));
      col.multiplyScalar(0.9 + v * 0.2);
      tcol[i * 3] = col.r; tcol[i * 3 + 1] = col.g; tcol[i * 3 + 2] = col.b;
    }
    tgeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
    const terrain = new THREE.Mesh(tgeo, mat(ctx, 'soil', { color: '#ffffff', vertexColors: true, roughness: 0.94, name: 'island_mat' }));
    terrain.castShadow = true; terrain.receiveShadow = true;
    ctx.add('island', terrain, { important: true, label: '무인도 지형', upgrade: { material: 'soil', role: 'terrain' } });
    const fieldAt = (x, z) => sampleGrid(FM, x, z);

    // ================================================================ 바다(중심 1.7m 격자, 바깥으로 갈수록 성긴 격자 하나)
    const ON = 500, IN = 340, OUT = 4500;
    const ogeo = new THREE.PlaneGeometry(2, 2, ON, ON);
    ogeo.rotateX(-Math.PI / 2);
    ogeo.deleteAttribute('uv');
    const warp = (u) => { const a = Math.abs(u), s = Math.sign(u); return s * (IN * a / 0.8 + (a > 0.8 ? (OUT - IN / 0.8) * ((a - 0.8) / 0.2) ** 3 : 0)); };
    const op = ogeo.attributes.position;
    for (let i = 0; i < op.count; i++) { op.setX(i, warp(op.getX(i))); op.setZ(i, warp(op.getZ(i))); }
    const ocol = new Float32Array(op.count * 3);
    const shallow = C('#86e6d8'), lagoon = C('#2cc3c6'), mid = C('#1690b4'), deep = C('#0b4c7c'), foam = C('#d9f6ee');
    for (let i = 0; i < op.count; i++) {
      const x = op.getX(i), z = op.getZ(i);
      const depth = -(Math.abs(x) < 279 && Math.abs(z) < 279 ? heightAt(x, z) : base(x, z));
      if (depth < 0.6) col.copy(foam).lerp(shallow, smooth(0.05, 0.6, depth));
      else if (depth < 2.5) col.copy(shallow).lerp(lagoon, smooth(0.6, 2.5, depth));
      else if (depth < 7) col.copy(lagoon).lerp(mid, smooth(2.5, 7, depth));
      else col.copy(mid).lerp(deep, smooth(7, 22, depth));
      ocol[i * 3] = col.r; ocol[i * 3 + 1] = col.g; ocol[i * 3 + 2] = col.b;
    }
    ogeo.setAttribute('color', new THREE.BufferAttribute(ocol, 3));
    const oceanMat = mat(ctx, 'water', { color: '#ffffff', vertexColors: true, transmission: 0, thickness: 0, roughness: 0.09, name: 'ocean_mat' });
    oceanMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      const sum = WAVES.map((w) => `{ float a = ${f5(w.k)} * dot(vec2(${f5(w.dx)}, ${f5(w.dz)}), position.xz) - ${f5(w.w)} * uTime + ${f5(w.ph)}; wy += ${f5(w.A)} * sin(a); wg += ${f5(w.A * w.k)} * cos(a) * vec2(${f5(w.dx)}, ${f5(w.dz)}); }`).join('\n');
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `float wf = 1.0 - smoothstep(700.0, 2000.0, length(position.xz));
          float wy = 0.0; vec2 wg = vec2(0.0);
          ${sum}
          wy *= wf; wg *= wf;
          vec3 objectNormal = normalize(vec3(-wg.x, 1.0, -wg.y));
          #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
          #endif`)
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y + wy, position.z);');
    };
    oceanMat.customProgramCacheKey = () => 'ocean_waves_v2';
    const ocean = new THREE.Mesh(ogeo, oceanMat);
    ocean.receiveShadow = false;
    ctx.add('ocean', ocean, { label: '바다', upgrade: { material: 'water', role: 'water', waves: WAVES.map(({ A, L, dir }) => ({ A, L, dir })) } });

    // ================================================================ 강 수면(흐르는 잔물결 = 노멀맵 이동)
    const NT = 128, nmData = new Uint8Array(NT * NT * 4);
    {
      const per = (x, y, p, s) => { // 주기 p 로 반복되는 값 노이즈
        const ix = Math.floor(x), iy = Math.floor(y), fx = fade(x - ix), fy = fade(y - iy), m = (a) => ((a % p) + p) % p;
        const a = hash2(m(ix), m(iy), s), b = hash2(m(ix + 1), m(iy), s), c = hash2(m(ix), m(iy + 1), s), d = hash2(m(ix + 1), m(iy + 1), s);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
      };
      const hgt = (x, y) => { let v = 0, a = 1; for (let o = 0, p = 4; o < 4; o++, p *= 2) { v += a * per((x / NT) * p, (y / NT) * p * 0.5, p, 900 + o); a *= 0.5; } return v; };
      for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) {
        const dx = (hgt(x + 1, y) - hgt(x - 1, y)) * 3, dy = (hgt(x, y + 1) - hgt(x, y - 1)) * 3;
        const l = Math.hypot(dx, dy, 1), k = (y * NT + x) * 4;
        nmData[k] = (-dx / l * 0.5 + 0.5) * 255; nmData[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nmData[k + 2] = (1 / l * 0.5 + 0.5) * 255; nmData[k + 3] = 255;
      }
    }
    const rippleTex = new THREE.DataTexture(nmData, NT, NT, THREE.RGBAFormat);
    rippleTex.wrapS = rippleTex.wrapT = THREE.RepeatWrapping; rippleTex.magFilter = THREE.LinearFilter; rippleTex.minFilter = THREE.LinearMipmapLinearFilter; rippleTex.generateMipmaps = true; rippleTex.needsUpdate = true;
    {
      const across = 6, pos = [], uv = [], cl = [], fd = [], idx = [];
      const deepC = C('#24665c'), edgeC = C('#4f9a86');
      // 터널 속(a=40→1) + 강(입구→바다)을 한 줄로
      const XS = [], ZS = [], LS = [], WS = [], FS = [];
      for (let a = 40; a >= 1; a--) { const q = cavePoint(a, 0); XS.push(q.x); ZS.push(q.z); LS.push(Lc); WS.push(6.4); FS.push(1 - 0.96 * smooth(-1, 16, a)); }
      for (let i = 0; i <= RN; i++) { XS.push(RX[i]); ZS.push(RZ[i]); LS.push(RL[i]); WS.push(RW[i] + 1.8); FS.push(0.45 + 0.55 * smooth(0.15, 0.7, i / RN)); }
      const NS = XS.length - 1;
      let acc = 0;
      for (let i = 0; i <= NS; i++) {
        const tx = XS[Math.min(NS, i + 1)] - XS[Math.max(0, i - 1)], tz = ZS[Math.min(NS, i + 1)] - ZS[Math.max(0, i - 1)], tl = Math.hypot(tx, tz);
        const nx = -tz / tl, nz = tx / tl, half = WS[i];
        if (i > 0) acc += Math.hypot(XS[i] - XS[i - 1], ZS[i] - ZS[i - 1]);
        for (let j = 0; j <= across; j++) {
          const s = (j / across) * 2 - 1;
          pos.push(XS[i] + nx * s * half, LS[i], ZS[i] + nz * s * half);
          uv.push((s * half) / 9, acc / 9);
          col.copy(deepC).lerp(edgeC, Math.abs(s) ** 2).multiplyScalar(0.15 + 0.85 * Math.min(1, FS[i] / 0.45));
          cl.push(col.r, col.g, col.b);
          fd.push(FS[i]);
          if (i < NS && j < across) { const a = i * (across + 1) + j, b = a + across + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      g.setAttribute('envFade', new THREE.Float32BufferAttribute(fd, 1));
      g.setIndex(idx); faceUp(g);
      const rm = envFadeMat(mat(ctx, 'water', { color: '#ffffff', vertexColors: true, transmission: 0, thickness: 0, roughness: 0.08, name: 'river_mat' }), 'river_envfade');
      rm.normalMap = rippleTex; rm.normalScale = new THREE.Vector2(0.45, 0.45);
      const river = new THREE.Mesh(g, rm);
      river.receiveShadow = true;
      ctx.add('river', river, { label: '강', upgrade: { material: 'water', role: 'river', flow: { v: -0.22 } } });
    }

    // ================================================================ 동굴(강이 흘러나오는 입구 + 안쪽으로 어두워지는 터널)
    {
      const curve = new THREE.CatmullRomCurve3([-0.3, 8, 20, 32, 46].map((a) => cavePoint(a, Lc + 3 - Math.max(0, a - 20) * 0.04)));
      const seg = 80, rad = 22;
      const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
      g.deleteAttribute('uv');
      const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
      const ccol = new Float32Array(p.count * 3), cfade = new Float32Array(p.count), rockC = C('#8a8074'), mossC = C('#5f6d44');
      for (let i = 0; i <= seg; i++) {
        const u = i / seg; curve.getPointAt(u, c);
        const a = -0.3 + u * 46.3, taper = 1 - smooth(0.78, 1.0, u) * 0.96, dark = 1 - 0.94 * smooth(-1, 20, a);
        for (let j = 0; j <= rad; j++) {
          const k = i * (rad + 1) + j;
          v.fromBufferAttribute(p, k).sub(c);
          const n = 1 + 0.22 * (vnoise3(v.x * 2 + i * 0.35, v.y * 2, v.z * 2, 77) - 0.5) * 2 + 0.08 * (vnoise3(v.x * 6 + i, v.y * 6, v.z * 6, 79) - 0.5);
          v.set(v.x * 7.2 * n * taper, v.y * 6.6 * n * taper, v.z * 7.2 * n * taper).add(c);
          v.y = Math.max(v.y, Lc - 1.6 + vnoise(v.x, v.z, 81) * 0.4);
          p.setXYZ(k, v.x, v.y, v.z);
          col.copy(rockC).lerp(mossC, smooth(0.3, 1, (v.y - Lc) / 9) * (1 - smooth(0, 6, a)) * 0.6).multiplyScalar(dark * (0.85 + 0.3 * vnoise3(v.x, v.y, v.z, 83)));
          ccol[k * 3] = col.r; ccol[k * 3 + 1] = col.g; ccol[k * 3 + 2] = col.b;
          cfade[k] = 0.05 + 0.95 * (1 - smooth(-1, 12, a));
        }
      }
      g.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
      g.setAttribute('envFade', new THREE.BufferAttribute(cfade, 1));
      g.computeVertexNormals();
      const tunnel = new THREE.Mesh(g, envFadeMat(mat(ctx, 'rock', { color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, roughness: 0.96, name: 'cave_mat' }), 'cave_envfade'));
      tunnel.castShadow = true; tunnel.receiveShadow = true;
      ctx.add('cave_tunnel', tunnel, { label: '동굴', upgrade: { material: 'rock', role: 'cave' } });
    }

    // 동굴 바위 언덕: 앞면(아치 입구) + 지붕이 뒤쪽 산비탈 속으로 묻힌다. 안쪽 골짜기 끝과 터널 입구를 덮는다
    const HB = 30, HA = 27;
    const underHood = (x, z) => { const cl = caveLocal(x, z); return Math.abs(cl.b) < HB + 3 && cl.a > -3 && cl.a < HA + 2; };
    const hoodTop = [];
    {
      const NB = 220, NV2 = 150, VF = 0.5, Y0 = Lc - 2.6, YT = Lc + 20;
      const archN = (b, y) => (vnoise(b * 0.55 + 3, y * 0.55, 95) - 0.5) * 0.9;
      const archE = (b, y) => { const n = archN(b, y); return (b / (5.9 + n)) ** 2 + (Math.max(0, y - Y0) / (9.2 + n)) ** 2; };
      const relief = (b, y) => (fbm(b * 0.13, y * 0.13, 97) - 0.5) * 3.4 + (vnoise(b * 0.9, y * 0.9, 98) - 0.5) * 0.9;
      const front = (b, y) => { const yn = (y - Y0) / (YT - Y0), e = Math.sqrt(archE(b, y)); return -0.8 + (b / HB) ** 2 * 5 + yn ** 2 * 2.5 - relief(b, y) - 1.3 * Math.exp(-(((e - 1) / 0.32) ** 2)); };
      const surf = (b, v) => { // (b, v) → [a, y]
        if (v <= VF) { const y = Y0 + (YT - Y0) * (v / VF); return [front(b, y), y]; }
        const w = (v - VF) / (1 - VF), a0 = front(b, YT);
        const y = YT + Math.sin(w * Math.PI) * 3.5 + w * 3 - (b / HB) ** 2 * 7 + (fbm(b * 0.12 + 40, w * 3, 101) - 0.5) * 3;
        return [a0 + (HA - a0) * w, y];
      };
      const pos = [], cl = [], idx = [], ok = [];
      const rockC = C('#7a6e60'), darkC = C('#463f37'), mossC = C('#4f6f34'), topC = C('#3f6a2c');
      for (let j = 0; j <= NV2; j++) for (let i = 0; i <= NB; i++) {
        const b = -HB + (2 * HB * i) / NB, v = j / NV2, [a, y] = surf(b, v), q = cavePoint(a, y, b);
        pos.push(q.x, q.y, q.z);
        const e = v <= VF ? archE(b, y) : 9;
        const roof = smooth(VF - 0.05, VF + 0.12, v);
        col.copy(rockC).lerp(mossC, smooth(0.35, 0.9, fbm(b * 0.2, y * 0.25, 99)) * 0.75).lerp(topC, roof * (0.6 + 0.4 * fbm(b * 0.15, v * 9, 102)));
        col.lerp(darkC, v <= VF ? Math.exp(-(((Math.sqrt(e) - 1) / 0.5) ** 2)) * 0.5 + (1 - smooth(Y0, Y0 + 2, y)) * 0.4 : 0);
        col.multiplyScalar(0.85 + 0.3 * vnoise(b * 0.7, y * 0.7 + v * 5, 96));
        cl.push(col.r, col.g, col.b);
        ok.push(v > VF || e > 1 || y > Y0 + 9.5);
        if (v > VF + 0.06 && v < 0.94 && i % 7 === 3 && j % 6 === 0 && Math.abs(b) < HB - 6) hoodTop.push([q.x, q.y, q.z]);
      }
      const snapped = ok.slice();
      for (let j = 0; j <= NV2; j++) for (let i = 0; i <= NB; i++) {
        const k = j * (NB + 1) + i;
        const b0 = -HB + (2 * HB * i) / NB, [, y0] = surf(b0, j / NV2);
        if (ok[k] || y0 < Lc - 0.4) continue;
        const nb = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([a2, b3]) => a2 >= 0 && a2 <= NB && b3 >= 0 && b3 <= NV2 && ok[b3 * (NB + 1) + a2]);
        if (!nb) continue;
        let b = b0, y = y0;
        for (let it = 0; it < 4; it++) { const sc = 1 / Math.sqrt(Math.max(1e-4, archE(b, y))); b *= sc; y = Y0 + (y - Y0) * sc; }
        const q = cavePoint(front(b, y) - 0.2, y, b);
        pos[k * 3] = q.x; pos[k * 3 + 1] = q.y; pos[k * 3 + 2] = q.z;
        snapped[k] = true;
      }
      for (let j = 0; j < NV2; j++) for (let i = 0; i < NB; i++) {
        const a = j * (NB + 1) + i, b2 = a + NB + 1;
        if (!(snapped[a] && snapped[a + 1] && snapped[b2] && snapped[b2 + 1])) continue;
        if (!ok[a] && !ok[a + 1] && !ok[b2] && !ok[b2 + 1]) continue;
        idx.push(a, a + 1, b2, a + 1, b2 + 1, b2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      g.setIndex(idx); g.computeVertexNormals();
      const hoodMesh = new THREE.Mesh(g, mat(ctx, 'rock', { color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, name: 'cliff_mat' }));
      hoodMesh.castShadow = true; hoodMesh.receiveShadow = true;
      ctx.add('cave_cliff', hoodMesh, { important: true, label: '동굴 바위 언덕', upgrade: { material: 'rock', role: 'cliff' } });
    }

    // ================================================================ 카메라 경로(지형이 정해진 뒤 계산)
    const caveFront = (d, y) => cavePoint(-d, y);
    const KEYS = [ // [시간, 위치, 바라보는 점]  y=null 은 아래에서 지형·강 기준으로 채운다
      [0, [-640, 16, 70], [-40, 40, -10]],
      [5, [-262, 5.5, -18], [-196, 3, 6]],
      [7.5, [-226, 3.4, 4], [-198, 2.6, 26]],
      [10, [-214, 4.2, 34], [-188, 3.5, 50]],
      [12.5, [-176, null, 20], [-120, 7, -8]],
      [15, [-132, null, -4], [-82, 12, 18]],
      [17.5, [-98, null, 40], [-58, null, 42]],
      [20, [-60, null, 44], [-24, null, 32]],
      [22.5, [-26, null, 33], [2, null, 10]],
      [25, [-4, null, 15], [18, null, -8]],
      [27.5, caveFront(14, Lc + 3.4).toArray(), cavePoint(14, Lc + 2.2).toArray()],
      [29, caveFront(10.5, Lc + 3.1).toArray(), cavePoint(16, Lc + 2).toArray()],
      [30.6, caveFront(30, Lc + 13).toArray(), cavePoint(4, Lc + 18).toArray()],
      [32.3, [-8, Lc + 46, 36], [60, 88, -50]],
      [34, [26, 150, 12], [70, 104, -60]],
      [37, [-180, 290, 270], [10, 30, -20]],
      [40, [-360, 400, 430], [-6, 18, -6]],
    ];
    for (const k of KEYS) {
      const t = k[0];
      if (k[1][1] === null) k[1][1] = t >= 17.5 ? riverAt(k[1][0], k[1][2]).L + 5.5 : heightAt(k[1][0], k[1][2]) + 3.6;
      if (k[2][1] === null) k[2][1] = riverAt(k[2][0], k[2][2]).L + 3.5;
      if (t >= 5 && t <= 10) k[1][1] = Math.max(k[1][1], heightAt(k[1][0], k[1][2]) + 2.6);
    }
    const camCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
    const camPathKeep = [];
    for (let i = 0; i <= 600; i++) { const p = camCurve.getPoint(i / 600); if (p.y - heightAt(p.x, p.z) < 26) camPathKeep.push([p.x, p.z]); }
    const clearOfPath = (x, z, r = 7) => camPathKeep.every(([cx, cz]) => (x - cx) ** 2 + (z - cz) ** 2 > r * r);

    // ================================================================ 기하 도구
    const keepPNC = (g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
    const paint = (g, c, shadeFn) => {
      const p = g.attributes.position, a = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const s = shadeFn ? shadeFn(p.getX(i), p.getY(i), p.getZ(i)) : 1; a[i * 3] = c.r * s; a[i * 3 + 1] = c.g * s; a[i * 3 + 2] = c.b * s; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return keepPNC(g);
    };
    function blob(r, seed, flat = 0.75, detail = 2) {
      const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'));
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const k = 0.66 + 0.5 * vnoise3(x * 2.4, y * 2.4, z * 2.4, seed) + 0.22 * vnoise3(x * 6.5, y * 6.5, z * 6.5, seed + 1);
        p.setXYZ(i, x * k * r, Math.max(-0.35, y) * k * r * flat, z * k * r);
      }
      g.computeVertexNormals();
      return g;
    }
    function trunkGeo(curve, len, r0, seg = 20, rad = 8) {
      const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
      const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i <= seg; i++) {
        const u = i / seg; curve.getPointAt(u, c);
        const rr = r0 * (1.35 - 0.5 * u + 0.25 * Math.exp(-u * 18)) * (1 + 0.07 * Math.pow(Math.abs(Math.sin(u * len * 3.4)), 8));
        for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(rr).add(c); p.setXYZ(k, v.x, v.y, v.z); }
      }
      g.computeVertexNormals();
      return g;
    }
    function frondGeo(L, pitch, droop, N = 16) {
      const pos = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N, x = L * s, y = L * (pitch * s - droop * s * s);
        const w = L * 0.17 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08 + 0.04)), 0.8) * (i % 2 ? 0.32 : 1);
        pos.push(x, y, 0, x + w * 0.15, y - w * 0.45, w, x + w * 0.15, y - w * 0.45, -w);
        if (i < N) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1, a, a + 2, b, b, a + 2, b + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    function crownGeo(N = 16) {
      const parts = [], n = 9 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) { const g = frondGeo(3.0 + rng() * 1.2, 0.32 + rng() * 0.25, 0.62 + rng() * 0.3, N); g.rotateX((rng() - 0.5) * 0.5); g.rotateY((k / n) * Math.PI * 2 + rng() * 0.4); parts.push(g); }
      for (let k = 0; k < 4; k++) { const g = frondGeo(1.6 + rng() * 0.6, 0.95, 0.55, N); g.rotateY((k / 4) * Math.PI * 2 + 0.6); parts.push(g); }
      return mergeGeometries(parts);
    }
    function nutsGeo() {
      const parts = [];
      for (let k = 0; k < 4; k++) { const g = new THREE.SphereGeometry(0.17, 10, 7); const a = (k / 4) * Math.PI * 2 + rng(); g.translate(Math.cos(a) * 0.22, -0.18 - rng() * 0.12, Math.sin(a) * 0.22); parts.push(g); }
      return mergeGeometries(parts);
    }
    const palmCurve = (len, lean) => new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.25, len * 0.35, 0), new THREE.Vector3(lean * 0.7, len * 0.72, 0), new THREE.Vector3(lean, len, 0)]);
    function palmVariant() { // 줄기+잎+열매를 정점색으로 합친 인스턴스용 야자수(+x 로 기운다)
      const len = 5.8 + rng() * 2.6, lean = 1.0 + rng() * 1.8, curve = palmCurve(len, lean);
      const trunk = paint(trunkGeo(curve, len, 0.17), C('#8d7152'), (x, y) => 0.8 + 0.25 * Math.pow(Math.abs(Math.sin(y * 3.4)), 6));
      const crown = paint(crownGeo(12), C('#4e8a30').offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.06), (x, y) => 0.7 + 0.35 * smooth(-2, 1, y));
      crown.translate(lean, len, 0);
      const nuts = paint(nutsGeo(), C('#5f5a2c')); nuts.translate(lean, len, 0);
      return mergeGeometries([trunk, crown, nuts]);
    }
    function treeVariant(Ht, spread, hue) { // 정글 활엽수: 굽은 줄기 + 덩어리 수관
      const parts = [];
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.5, 0), new THREE.Vector3((rng() - 0.5) * 1.2, Ht * 0.45, (rng() - 0.5) * 1.2), new THREE.Vector3((rng() - 0.5) * 1.6, Ht, (rng() - 0.5) * 1.6)]);
      const tr = new THREE.TubeGeometry(curve, 10, 1, 7, false), trp = tr.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i <= 10; i++) { curve.getPointAt(i / 10, c); const r = 0.32 * (1.6 - i / 10) * (1 + 0.5 * Math.exp(-i * 0.9)) * (Ht / 12); for (let j = 0; j <= 7; j++) { const k = i * 8 + j; v.fromBufferAttribute(trp, k).sub(c).multiplyScalar(r).add(c); trp.setXYZ(k, v.x, v.y, v.z); } }
      tr.computeVertexNormals();
      parts.push(paint(tr, C('#5a4a3a')));
      const top = curve.getPointAt(1), nb = 6 + Math.floor(rng() * 4);
      for (let b = 0; b < nb; b++) {
        const a = rng() * 6.28, lift = b === 0 ? 0.15 : -0.45 * rng(), rr = b === 0 ? 0 : spread * (0.35 + rng() * 0.55) * (1 + lift);
        const g = blob(spread * (0.42 + rng() * 0.3), 300 + Math.floor(rng() * 999), 0.72);
        const cc = new THREE.Color().setHSL(hue + (rng() - 0.5) * 0.04, 0.42 + rng() * 0.2, 0.17 + rng() * 0.08);
        paint(g, cc, (x, y, z) => 0.55 + 0.5 * smooth(-spread * 0.4, spread * 0.5, y) * (0.8 + 0.4 * vnoise3(x, y, z, 5)));
        g.translate(top.x * (1 + lift) + Math.cos(a) * rr, top.y + lift * Ht * 0.55 + spread * 0.1, top.z * (1 + lift) + Math.sin(a) * rr);
        parts.push(g);
      }
      return mergeGeometries(parts);
    }
    function rockGeo(seed, detail = 2) {
      const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'));
      const p = g.attributes.position, cuts = [];
      for (let c = 0; c < 7; c++) cuts.push([new THREE.Vector3(hash2(seed, c, 1) - 0.5, hash2(seed, c, 2) * 0.8 - 0.1, hash2(seed, c, 3) - 0.5).normalize(), 0.62 + hash2(seed, c, 4) * 0.25]);
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        v.multiplyScalar(0.85 + 0.3 * vnoise3(v.x * 1.3 + 5, v.y * 1.3, v.z * 1.3, seed) + 0.12 * vnoise3(v.x * 5, v.y * 5, v.z * 5, seed + 3));
        for (const [n, d] of cuts) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e * 0.9); }
        if (v.y < -0.25) v.y = -0.25 + (v.y + 0.25) * 0.25;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      const out = g.toNonIndexed(); out.computeVertexNormals();
      return out;
    }
    // 인스턴스는 타일로 나눠 화면 밖 타일을 그리지 않게 한다
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3();
    const xform = (x, y, z, ry, sc, tilt = 0, sy = sc) => { e4.set((rng() - 0.5) * tilt, ry, (rng() - 0.5) * tilt, 'YXZ'); q4.setFromEuler(e4); return m4.compose(v4.set(x, y, z), q4, s4.set(sc, sy, sc)).clone(); };
    function scatter(idBase, geo, material, mats, { cast = true, receive = true, tile = 140, upgrade, label } = {}) {
      const buckets = new Map(), p = new THREE.Vector3();
      for (const m of mats) { p.setFromMatrixPosition(m); const key = `${Math.floor((p.x + 300) / tile)}_${Math.floor((p.z + 300) / tile)}`; if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(m); }
      let k = 0;
      for (const list of buckets.values()) {
        const im = new THREE.InstancedMesh(geo, material, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox();
        im.castShadow = cast; im.receiveShadow = receive;
        ctx.add(`${idBase}_${k++}`, im, { upgrade, label });
      }
      return mats.length;
    }
    const windify = (material, amp, freq, key) => {
      material.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = timeU;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
          #else
          vec2 ip = vec2(0.0);
          #endif
          float sw = sin(uTime * ${f5(freq)} + ip.x * 0.11 + ip.y * 0.07) + 0.45 * sin(uTime * ${f5(freq * 2.3)} + ip.x * 0.37 - ip.y * 0.21);
          transformed.x += sw * ${f5(amp)} * max(transformed.y, 0.0);
          transformed.z += sw * ${f5(amp * 0.6)} * max(transformed.y, 0.0);`);
      };
      material.customProgramCacheKey = () => key;
    };
    const vcMat = (preset, name, extra = {}) => mat(ctx, preset, { color: '#ffffff', vertexColors: true, name, ...extra });
    const counts = {};

    // ================================================================ 식생 배치
    // 1) 야자수(인스턴스): 해안 띠 + 정글에 드문드문
    const palmGeos = [palmVariant(), palmVariant(), palmVariant()];
    const palmMat = vcMat('foliage', 'palm_mat', { side: THREE.DoubleSide, roughness: 0.66 });
    const palmMats = [[], [], []];
    for (let gx = -240; gx <= 240; gx += 6.5) for (let gz = -240; gz <= 240; gz += 6.5) {
      const x = gx + (hash2(gx * 2, gz * 2, 1) - 0.5) * 5.5, z = gz + (hash2(gx * 2, gz * 2, 2) - 0.5) * 5.5, h = heightAt(x, z);
      const coast = h > 0.6 && h < 3.4 && slopeAt(x, z) < 0.35 && hash2(gx * 2, gz * 2, 4) < 0.62;
      const jung = h > 3.4 && h < 30 && fieldAt(x, z) < 0.2 && hash2(gx * 2, gz * 2, 3) < 0.1;
      if (!coast && !jung) continue;
      if (riverDistAt(x, z) < 12 || !clearOfPath(x, z) || underHood(x, z)) continue;
      const out = Math.atan2(-z, x); // 섬 중심 반대(바다) 쪽으로 기울게
      palmMats[Math.floor(hash2(gx * 2, gz * 2, 5) * 3)].push(xform(x, h - 0.2, z, (coast ? out : rng() * 6.28) + (rng() - 0.5) * 0.9, 0.85 + rng() * 0.35, 0.06));
    }
    counts.palms = palmMats.reduce((s, m, i) => s + scatter(`palms_${i}`, palmGeos[i], palmMat, m, { upgrade: { material: 'foliage' }, label: '야자수' }), 0);
    // 2) 정글 활엽수
    const treeGeos = [treeVariant(11, 4.2, 0.27), treeVariant(14, 5.0, 0.30), treeVariant(9, 3.6, 0.24), treeVariant(19, 6.0, 0.29), treeVariant(6, 2.8, 0.25)];
    const treeMat = vcMat('foliage', 'jungle_tree_mat', { roughness: 0.78 });
    const treeMats = [[], [], [], [], []];
    for (let gx = -240; gx <= 240; gx += 5.6) for (let gz = -240; gz <= 240; gz += 5.6) {
      const x = gx + (hash2(gx * 3, gz * 3, 11) - 0.5) * 5, z = gz + (hash2(gx * 3, gz * 3, 12) - 0.5) * 5, h = heightAt(x, z);
      if (h < 3.2 || h > 92 || fieldAt(x, z) > 0.15 || slopeAt(x, z) > 1.15) continue;
      const dens = 0.62 + 0.4 * fbm(x * 0.03, z * 0.03, 91) - smooth(60, 92, h) * 0.75 - (fieldAt(x, z) > 0.02 ? 0.4 : 0);
      if (hash2(gx * 3, gz * 3, 13) > dens) continue;
      const cl = caveLocal(x, z);
      if (riverDistAt(x, z) < 13 || !clearOfPath(x, z, 8) || (Math.abs(cl.b) < 22 && cl.a > -40 && cl.a < 8) || underHood(x, z)) continue;
      const hv = hash2(gx * 3, gz * 3, 14), v = hv < 0.1 ? 3 : hv < 0.3 ? 4 : Math.floor(hash2(gx * 3, gz * 3, 15) * 3);
      treeMats[v].push(xform(x, h, z, rng() * 6.28, 0.75 + rng() * 0.55, 0.05));
    }
    counts.trees = treeMats.reduce((s, m, i) => s + scatter(`jungle_trees_${i}`, treeGeos[i], treeMat, m, { upgrade: { material: 'foliage' }, label: '정글 나무' }), 0);
    // 2b) 정글 아래층 덤불(나무 사이를 채운다)
    const underGeos = [0, 1, 2].map((s) => paint(blob(1.25, 700 + s, 0.8, 1), new THREE.Color().setHSL(0.25 + s * 0.02, 0.45, 0.19 + s * 0.03), (x, y) => 0.55 + 0.5 * smooth(-0.8, 1.0, y)));
    const underMats = [[], [], []];
    for (let gx = -240; gx <= 240; gx += 3.4) for (let gz = -240; gz <= 240; gz += 3.4) {
      const x = gx + (hash2(gx * 6, gz * 6, 51) - 0.5) * 3, z = gz + (hash2(gx * 6, gz * 6, 52) - 0.5) * 3, h = heightAt(x, z);
      if (h < 3.4 || h > 95 || fieldAt(x, z) > 0.1 || slopeAt(x, z) > 1.45 || hash2(gx * 6, gz * 6, 53) > 0.6 - smooth(70, 95, h) * 0.4) continue;
      if (riverDistAt(x, z) < 8 || !clearOfPath(x, z, 4) || underHood(x, z)) continue;
      underMats[Math.floor(hash2(gx * 6, gz * 6, 54) * 3)].push(xform(x, h - 0.2, z, rng() * 6.28, 0.9 + rng() * 1.4, 0.2, 0.7 + rng() * 1.1));
    }
    hoodTop.forEach(([x, y, z], k) => underMats[k % 3].push(xform(x, y - 0.5, z, rng() * 6.28, 0.9 + rng() * 1.3, 0.2, 0.7 + rng() * 0.9)));
    counts.under = underMats.reduce((s, m, i) => s + scatter(`understory_${i}`, underGeos[i], treeMat, m, { upgrade: { material: 'foliage' }, label: '정글 덤불' }), 0);
    // 3) 정글 바닥 고사리(강 주변)
    const fernParts = [];
    for (let k = 0; k < 7; k++) { const g = frondGeo(1.3 + rng() * 0.5, 0.6, 0.95, 8); g.rotateY((k / 7) * 6.28 + rng() * 0.3); fernParts.push(g); }
    const fernGeo = paint(mergeGeometries(fernParts), C('#3f7a2c'), (x, y) => 0.6 + 0.5 * smooth(-0.5, 0.6, y));
    const fernMat = vcMat('foliage', 'fern_mat', { side: THREE.DoubleSide, roughness: 0.7 });
    windify(fernMat, 0.05, 1.6, 'wind_fern');
    const fernMats = [];
    for (let gx = -150; gx <= 40; gx += 2.6) for (let gz = -40; gz <= 120; gz += 2.6) {
      const x = gx + (hash2(gx * 5, gz * 5, 21) - 0.5) * 2.4, z = gz + (hash2(gx * 5, gz * 5, 22) - 0.5) * 2.4, h = heightAt(x, z);
      const r = riverDistAt(x, z);
      if (h < 2.5 || r > 55 || fieldAt(x, z) > 0.3 || slopeAt(x, z) > 1.4 || hash2(gx * 5, gz * 5, 23) > 0.75) continue;
      const rr = riverAt(x, z);
      if (rr.d < lerp(RW[rr.i], RW[rr.i + 1], rr.t) + 1.2 || underHood(x, z)) continue;
      fernMats.push(xform(x, h - 0.05, z, rng() * 6.28, 0.7 + rng() * 0.8, 0.2));
    }
    counts.ferns = scatter('ferns', fernGeo, fernMat, fernMats, { cast: false, upgrade: { material: 'foliage' }, label: '고사리' });
    // 4) 들판 풀(바람에 흔들림) + 꽃 + 외딴 나무
    const blades = [];
    for (let k = 0; k < 7; k++) {
      const hgt = 0.45 + rng() * 0.5, a = rng() * 6.28, r = rng() * 0.18, lx = Math.cos(a) * r, lz = Math.sin(a) * r, lean = 0.15 + rng() * 0.2, dir = rng() * 6.28;
      const ox = Math.cos(dir) * lean * hgt, oz = Math.sin(dir) * lean * hgt, w = 0.045, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([lx - px, 0, lz - pz, lx + px, 0, lz + pz, lx - px * 0.6 + ox * 0.5, hgt * 0.55, lz - pz * 0.6 + oz * 0.5, lx + px * 0.6 + ox * 0.5, hgt * 0.55, lz + pz * 0.6 + oz * 0.5, lx + ox, hgt, lz + oz], 3));
      g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); // 풀은 위를 향한 법선으로 밝게
      blades.push(g);
    }
    const grassGeo = paint(mergeGeometries(blades), C('#9bb54e'), (x, y) => 0.45 + 0.75 * smooth(0, 0.9, y));
    const grassMat = vcMat('foliage', 'grass_mat', { side: THREE.DoubleSide, roughness: 0.85 });
    windify(grassMat, 0.16, 1.9, 'wind_grass');
    const grassMats = [], flowerMats = [[], [], []];
    for (let gx = -200; gx <= -30; gx += 0.72) for (let gz = -90; gz <= 50; gz += 0.72) {
      const hx = Math.round(gx * 10), hz = Math.round(gz * 10);
      const x = gx + (hash2(hx, hz, 31) - 0.5) * 0.7, z = gz + (hash2(hx, hz, 32) - 0.5) * 0.7, fm = fieldAt(x, z);
      if (fm < 0.25 || hash2(hx, hz, 33) > fm * 1.1) continue;
      const h = heightAt(x, z);
      if (h < 2.6) continue;
      grassMats.push(xform(x, h - 0.05, z, rng() * 6.28, 0.8 + rng() * 0.6, 0.1, 0.7 + rng() * 0.7));
      if (hash2(hx, hz, 34) < 0.05 && fbm(x * 0.06, z * 0.06, 35) > 0.45) flowerMats[Math.floor(hash2(hx, hz, 36) * 3)].push(xform(x, h + 0.35 + rng() * 0.25, z, rng() * 6.28, 0.8 + rng() * 0.5));
    }
    counts.grass = scatter('field_grass', grassGeo, grassMat, grassMats, { cast: false, tile: 60, upgrade: { material: 'foliage' }, label: '들판 풀' });
    const petal = mergeGeometries([0, 1, 2, 3, 4].map((k) => { const g = new THREE.SphereGeometry(0.07, 6, 4); g.scale(1, 0.35, 0.6); g.translate(0.07, 0, 0); g.rotateY(k * 1.2566); return keepPNC(g); }));
    counts.flowers = ['#f4f1e6', '#f2cf4a', '#d65a9a'].reduce((s, c, i) => s + scatter(`flowers_${i}`, petal, mat(ctx, 'matte', { color: c, roughness: 0.6, name: `flower_mat_${i}` }), flowerMats[i], { cast: false, tile: 80, label: '들꽃' }), 0);
    const loneMats = [];
    for (const [x, z] of [[-150, -40], [-88, -52], [-72, 6], [-132, 28], [-104, -70], [-160, 4]]) if (clearOfPath(x, z, 10)) loneMats.push(xform(x, heightAt(x, z), z, rng() * 6.28, 1.15, 0));
    counts.lone = scatter('field_trees', treeGeos[1], treeMat, loneMats, { upgrade: { material: 'foliage' }, label: '들판 나무' });
    // 5) 산 비탈 관목·바위
    const shrubGeos = [0, 1].map((s) => paint(blob(1.4, 500 + s, 0.7), C('#55683a'), (x, y) => 0.6 + 0.45 * smooth(-0.6, 0.9, y)));
    const shrubMat = vcMat('foliage', 'shrub_mat', { roughness: 0.8 });
    const shrubMats = [[], []], rockMats = [[], [], [], []];
    for (let gx = -240; gx <= 240; gx += 4) for (let gz = -240; gz <= 240; gz += 4) {
      const x = gx + (hash2(gx * 4, gz * 4, 41) - 0.5) * 3.5, z = gz + (hash2(gx * 4, gz * 4, 42) - 0.5) * 3.5, h = heightAt(x, z), sl = slopeAt(x, z);
      if (h > 55 && h < 125 && sl < 1.6 && !underHood(x, z) && hash2(gx * 4, gz * 4, 43) < 0.7 * smooth(55, 75, h)) shrubMats[hash2(gx * 4, gz * 4, 44) < 0.5 ? 0 : 1].push(xform(x, h, z, rng() * 6.28, 0.7 + rng() * 0.9, 0.2));
      const rocky = (h > 40 && sl > 1.0) || h > 110 ? 0.06 : h > 0.2 && h < 2 ? 0.012 : 0.004;
      if (hash2(gx * 4, gz * 4, 45) < rocky && clearOfPath(x, z) && Math.hypot(x - CAVE[0], z - CAVE[1]) > 45) rockMats[Math.floor(hash2(gx * 4, gz * 4, 46) * 4)].push(xform(x, h - 0.3, z, rng() * 6.28, 0.6 + rng() * 2.2, 0.4, 0.4 + rng() * 1.2));
    }
    counts.shrubs = shrubMats.reduce((s, m, i) => s + scatter(`shrubs_${i}`, shrubGeos[i], shrubMat, m, { upgrade: { material: 'foliage' }, label: '관목' }), 0);
    const rockMat = mat(ctx, 'rock', { color: '#766c61', roughness: 0.95, name: 'rock_mat' });
    const rockGeos = [rockGeo(101), rockGeo(202), rockGeo(303), rockGeo(404)];
    counts.rocks = rockMats.reduce((s, m, i) => s + scatter(`rocks_${i}`, rockGeos[i], rockMat, m, { upgrade: { material: 'rock' }, label: '바위' }), 0);
    // 동굴 입구 테두리의 큰 바위(터널 가장자리를 가린다): [a, b, y, 크기]
    [[-6, 7.5, Lc - 0.6, 1.6], [-9, -6.8, Lc - 0.5, 2.0], [-15, 8.5, Lc - 0.4, 1.2]].forEach(([a, b, y, s], i) => {
      const m = new THREE.Mesh(rockGeos[i % 4], rockMat);
      m.position.copy(cavePoint(a, y, b)); m.scale.set(s * 1.3, s, s * 1.1); m.rotation.y = i * 1.7;
      m.castShadow = true; m.receiveShadow = true;
      ctx.add(`cave_rock_${i}`, m, { label: '동굴 입구 바위', upgrade: { material: 'rock' } });
    });

    // 6) 해변 주인공 야자수(개별, 잎 흔들림) + 통나무·상자
    const woodMat = mat(ctx, 'wood', { color: '#8d7152', roughness: 0.85, name: 'palm_trunk_mat' });
    const leafMat = mat(ctx, 'foliage', { color: '#4e8a30', roughness: 0.62, side: THREE.DoubleSide, name: 'palm_leaf_mat' });
    const nutMat = mat(ctx, 'wood', { color: '#5f5a2c', roughness: 0.55, name: 'coconut_mat' });
    const heroPalms = [], heroSpots = [];
    for (let z = -24; z <= 64; z += 5.5) {
      for (let tries = 0; tries < 40; tries++) {
        const x = -222 + rng() * 45, zz = z + (rng() - 0.5) * 4, h = heightAt(x, zz);
        if (h > 0.9 && h < 2.8 && riverDistAt(x, zz) > 12 && clearOfPath(x, zz, 5)) { heroSpots.push([x, zz, h]); break; }
      }
    }
    heroSpots.forEach(([x, z, h], i) => {
      const id = `palm_hero_${String(i).padStart(2, '0')}`, g = new THREE.Group();
      g.position.set(x, h - 0.15, z);
      g.rotation.y = Math.PI + (rng() - 0.5) * 0.9; // 바다(서쪽)로 기울게
      const len = 6 + rng() * 2.5, lean = 1.2 + rng() * 1.6, curve = palmCurve(len, lean);
      ctx.add(id, g, { label: '해변 야자수' });
      const trunk = new THREE.Mesh(trunkGeo(curve, len, 0.17, 28, 10), woodMat); trunk.castShadow = trunk.receiveShadow = true;
      ctx.add(id + '_trunk', trunk, { parent: id, upgrade: { material: 'wood' } });
      const crown = new THREE.Mesh(crownGeo(30), leafMat); crown.position.set(lean, len, 0); crown.castShadow = crown.receiveShadow = true;
      ctx.add(id + '_crown', crown, { parent: id, upgrade: { material: 'foliage' } });
      const nuts = new THREE.Mesh(nutsGeo(), nutMat); nuts.castShadow = true; crown.add(nuts);
      ctx.add(id + '_nuts', nuts, { parent: id + '_crown' });
      heroPalms.push({ crown, ph: rng() * 6.28, ph2: rng() * 6.28, amp: 0.035 + rng() * 0.025 });
    });
    const logP = [-205, 30], crateP = [-207, 14];
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.2, 18, 6), mat(ctx, 'wood', { color: '#a8977f', roughness: 0.9, name: 'driftwood_mat' }));
    { const p = log.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.08 * Math.sin(y * 3.1) + 0.05 * vnoise(y * 2, Math.atan2(p.getZ(i), p.getX(i)) * 2, 9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } log.geometry.computeVertexNormals(); }
    log.rotation.set(0, 0.7, Math.PI / 2); log.position.set(logP[0], heightAt(...logP) + 0.22, logP[1]); log.castShadow = log.receiveShadow = true;
    ctx.add('driftwood', log, { label: '통나무', upgrade: { material: 'wood' } });
    const crate = new THREE.Group(), boardMat = mat(ctx, 'wood', { color: '#8b6a45', roughness: 0.8, name: 'crate_mat' });
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1.1), boardMat); b.position.y = 0.17 + k * 0.32; b.castShadow = b.receiveShadow = true; crate.add(b); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.32, 0.12), boardMat); b.position.set(sx * 0.63, 0.66, sz * 0.53); b.castShadow = true; crate.add(b); }
    crate.position.set(crateP[0], heightAt(...crateP) - 0.25, crateP[1]); crate.rotation.set(0.08, 0.5, -0.12);
    ctx.add('crate', crate, { label: '나무 상자', upgrade: { material: 'wood', bevel: 0.02 } });

    // ================================================================ 갈매기(해변 위 4마리, 산꼭대기 위 3마리)
    const gullMat = mat(ctx, 'matte', { color: '#f3f2ee', roughness: 0.7, side: THREE.DoubleSide, name: 'gull_mat' });
    const tipMat = mat(ctx, 'matte', { color: '#3b3d40', roughness: 0.7, side: THREE.DoubleSide, name: 'gull_tip_mat' });
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.12); wingShape.lineTo(0.55, 0.06); wingShape.lineTo(0.95, -0.08); wingShape.lineTo(0.5, -0.12); wingShape.lineTo(0, -0.14);
    const wingGeo = new THREE.ShapeGeometry(wingShape); wingGeo.rotateX(-Math.PI / 2);
    const gulls = [];
    [{ c: [-206, 30], y: 17, n: 4, r: 22, sp: 0.36, sc: 2.2 }, { c: PEAK1, y: heightAt(...PEAK1) + 22, n: 3, r: 45, sp: 0.22, sc: 3.2 }].forEach((fl, fi) => {
      for (let i = 0; i < fl.n; i++) {
        const id = `gull_${fi}_${i}`, g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), gullMat); body.scale.set(0.11, 0.1, 0.36); body.castShadow = true; g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), gullMat); head.position.set(0, 0.04, 0.33); g.add(head);
        const wings = [];
        for (const side of [1, -1]) {
          const w = new THREE.Mesh(wingGeo, gullMat); w.scale.set(side, 1, 1);
          const tip = new THREE.Mesh(wingGeo, tipMat); tip.scale.set(0.35, 1, 0.9); tip.position.set(0.62, 0.002, 0); w.add(tip);
          const pivot = new THREE.Group(); pivot.add(w); g.add(pivot); wings.push({ pivot, side });
        }
        g.scale.setScalar(fl.sc);
        ctx.add(id, g, { label: '갈매기' });
        wings.forEach((w, k) => ctx.add(`${id}_wing_${k ? 'r' : 'l'}`, w.pivot, { parent: id }));
        gulls.push({ g, wings, cx: fl.c[0], cz: fl.c[1], r: fl.r * (0.8 + i * 0.15), y: fl.y + i * 1.6, ph: i * (6.28 / fl.n) + fi, sp: fl.sp * (1 + i * 0.08), fp: rng() * 6.28 });
      }
    });

    W = { KEYS, Lc, heightAt, riverAt, rippleTex, heroPalms, gulls, sunLight, sun, counts };
    window.__island = W; // 점검용(카메라 높이·개수 확인)
  },

  timeline(tl, ctx) {
    const { THREE } = ctx;
    const K = W.KEYS, n = K.length;
    const cp = new THREE.CatmullRomCurve3(K.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
    const ct = new THREE.CatmullRomCurve3(K.map((k) => new THREE.Vector3(...k[2])), false, 'centripetal');
    // 위치는 곡선 길이를 따라, 시간→거리는 단조 3차 보간으로(속도가 매끄럽게 변하고 동굴 앞에서 느려진다)
    const DIV = (n - 1) * 200;
    cp.arcLengthDivisions = DIV;
    const lens = cp.getLengths(DIV), total = lens[DIV];
    const S = K.map((_, i) => lens[i * 200]);
    const sOf = pchip(K.map((k) => k[0]), S, 0.6, 0.12);
    const D = ctx.meta.duration, pos = [], tgt = [];
    for (let i = 0; i <= D * 15; i++) {
      const t = i / 15, s = Math.min(total, Math.max(0, sOf(t))), p = cp.getUtoTmapping(s / total);
      pos.push([t, cp.getPoint(p).toArray(), 'linear']);
      tgt.push([t, ct.getPoint(p).toArray(), 'linear']);
    }
    // 낮게 나는 구간: 키 사이에서 지면이 솟아도 최소 높이를 지키고, 높이 변화는 부드럽게
    const clear = (t) => (t < 10 ? 2.4 : t < 17 ? 3.4 : t < 30 ? 4.5 : 6);
    const floor = pos.map(([t, p]) => W.heightAt(p[0], p[2]) + clear(t));
    let ys = pos.map(([, p], i) => Math.max(p[1], floor[i]));
    for (let pass = 0; pass < 3; pass++) ys = ys.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - 8); j <= Math.min(ys.length - 1, i + 8); j++) { s += ys[j]; c++; } return Math.max(s / c, floor[i]); });
    pos.forEach((k, i) => { k[1][1] = ys[i]; });
    tl.camera({ position: pos, target: tgt });
  },

  update(t, ctx) {
    if (!W || !W.gulls) return;
    timeU.value = t;
    W.rippleTex.offset.set(0, -t * 0.22); // 무늬가 하류(uv.y 증가 방향)로 흐른다
    // 그림자 범위를 카메라가 보는 곳에 맞춘다(가까이선 선명하게, 멀리선 넓게)
    const tg = ctx.target, dist = ctx.camera.position.distanceTo(tg), ext = Math.min(420, Math.max(45, dist * 0.85 + 25));
    const sl = W.sunLight, sc = sl.shadow.camera;
    sl.target.position.copy(tg);
    sl.position.copy(W.sun).multiplyScalar(900).add(tg);
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 10; sc.far = 2000;
    sc.updateProjectionMatrix();
    for (const p of W.heroPalms) {
      p.crown.rotation.z = p.amp * Math.sin(t * 1.25 + p.ph);
      p.crown.rotation.x = p.amp * 0.8 * Math.sin(t * 0.97 + p.ph2);
      p.crown.rotation.y = 0.02 * Math.sin(t * 0.6 + p.ph);
    }
    for (const g of W.gulls) {
      const a = g.ph + t * g.sp;
      g.g.position.set(g.cx + Math.cos(a) * g.r, g.y + Math.sin(t * 0.7 + g.ph) * 0.8, g.cz + Math.sin(a) * g.r);
      g.g.rotation.set(0, -a, 0.32, 'YXZ');
      const glide = 0.5 + 0.5 * Math.sin(t * 0.9 + g.fp);
      const flap = Math.sin(t * 7.5 + g.fp) * 0.55 * smooth(0.35, 0.75, glide);
      for (const w of g.wings) w.pivot.rotation.z = w.side * (flap + 0.12);
    }
  },
};
