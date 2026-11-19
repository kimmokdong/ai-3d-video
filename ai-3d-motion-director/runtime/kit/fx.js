// 결정적 시각효과. 모든 효과는 t 의 순수 함수로 움직인다.
// 기본 이전 방식은 'composite'(Three.js 로 효과 레이어만 렌더 → Blender 결과 위에 합성).
import * as THREE from 'three';
import { mulberry32 } from '../director.js';

let dotTex = null;
function softDot() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}

/**
 * 입자 분출/흐름. emitter 에서 t0~t1 동안 생성, life 초 동안 날아가며 사라진다.
 * opts: { count, seed, emitter:[x,y,z], radius, dir:[x,y,z], spread(0..1), speed, gravity, life, t0, t1, color, size, blend:'add'|'normal', mode }
 */
export function particles(ctx, id, opts = {}) {
  const o = { count: 400, seed: 3, emitter: [0, 0, 0], radius: 0.1, dir: [0, 1, 0], spread: 0.6, speed: 2, gravity: -1, drag: 0.4, life: 1.5,
    t0: 0, t1: 2, color: '#ffd9a0', size: 0.06, blend: 'add', mode: 'composite', parent: undefined, ...opts };
  const rng = mulberry32(o.seed);
  const n = o.count;
  const birth = new Float32Array(n), vel = new Float32Array(n * 3), start = new Float32Array(n * 3), life = new Float32Array(n);
  const d = new THREE.Vector3(...o.dir).normalize();
  for (let i = 0; i < n; i++) {
    birth[i] = o.t0 + (o.t1 - o.t0) * (i / n);
    const r = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
    const v = d.clone().lerp(r, o.spread).normalize().multiplyScalar(o.speed * (0.6 + rng() * 0.8));
    vel.set([v.x, v.y, v.z], i * 3);
    const p = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).multiplyScalar(o.radius);
    start.set([o.emitter[0] + p.x, o.emitter[1] + p.y, o.emitter[2] + p.z], i * 3);
    life[i] = o.life * (0.6 + rng() * 0.8);
  }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const base = new THREE.Color(o.color);
  const material = new THREE.PointsMaterial({ size: o.size, map: softDot(), vertexColors: true, transparent: true, depthWrite: false,
    blending: o.blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true, name: `fx_${id}` });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  ctx.fx(id, points, { mode: o.mode, blend: o.blend, recipe: 'particles', params: { ...o }, parent: o.parent });
  ctx.procedural((t) => {
    for (let i = 0; i < n; i++) {
      const age = t - birth[i];
      const alive = age >= 0 && age <= life[i];
      const k = alive ? 1 - age / life[i] : 0;
      // 감쇠 이동: x = v(1-e^{-drag·a})/drag, 중력은 a² 항
      const a = Math.max(0, Math.min(age, life[i]));
      const f = o.drag > 0 ? (1 - Math.exp(-o.drag * a)) / o.drag : a;
      pos[i * 3] = start[i * 3] + vel[i * 3] * f;
      pos[i * 3 + 1] = start[i * 3 + 1] + vel[i * 3 + 1] * f + 0.5 * o.gravity * a * a;
      pos[i * 3 + 2] = start[i * 3 + 2] + vel[i * 3 + 2] * f;
      const b = alive ? Math.min(1, age / 0.08) * k : 0; // 짧게 켜졌다가 수명 동안 어두워진다
      col[i * 3] = base.r * b; col[i * 3 + 1] = base.g * b; col[i * 3 + 2] = base.b * b;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  });
  return points;
}

/** 발광 점(스프라이트). 강조 표시·광원 표현. */
export function glow(ctx, id, { position = [0, 0, 0], color = '#9fd0ff', size = 1, opacity = 1, parent } = {}) {
  const m = new THREE.SpriteMaterial({ map: softDot(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, name: `fx_${id}` });
  const s = new THREE.Sprite(m);
  s.position.fromArray(position); s.scale.setScalar(size);
  ctx.fx(id, s, { mode: 'composite', blend: 'add', recipe: 'glow', params: { color, size }, parent });
  return s;
}

/** 퍼지는 파동 고리(일반 메시라 Blender 로 그대로 이전된다). 시간 키는 호출자가 scale/opacity 로 준다. */
export function ring(ctx, id, { radius = 1, width = 0.04, color = '#7fd6ff', position = [0, 0.01, 0], parent } = {}) {
  const geo = new THREE.RingGeometry(radius - width, radius, 96);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, name: `ring_${id}` });
  const mesh = new THREE.Mesh(geo, m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.fromArray(position);
  ctx.add(id, mesh, { upgrade: { material: 'emissive' }, parent });
  return mesh;
}

/**
 * 비(빗줄기 + 바닥 물방울 파문). 카메라 주변 상자 안에서 t 의 순수 함수로 떨어진다(결정적).
 * 기본 이전 방식 composite: Three.js 로 비 레이어만 렌더(다른 물체는 깊이로 가림) → Blender 결과 위에 더한다 — 실사형·애니풍·3D 카툰 공통.
 * opts: { box:[x0,y0,z0,x1,y1,z1] 빗줄기 상자, count, speed(m/s), length(m), wind:[x,z](m/s), color, opacity,
 *         splashes(파문 수), splashBox:[x0,z0,x1,z1], groundY(x,z)=>y 또는 숫자, splashRate(초당 1개 파문의 주기 배수), seed }
 * Blender 쪽 젖은 바닥(물웅덩이·잔물결)은 manifest.look.weather='rain' 으로 ai3d_realism.wet_surfaces 가 만든다.
 */
export function rain(ctx, id, opts = {}) {
  const o = { box: [-8, 0, -20, 8, 10, 20], count: 5000, speed: 9, length: 0.45, wind: [0.8, 0.3], color: '#c9d4e4', opacity: 0.55,
    splashes: 600, splashBox: null, groundY: 0, splashRate: 1.6, seed: 17, mode: 'composite', parent: undefined, ...opts };
  const rng = mulberry32(o.seed);
  const [x0, y0, z0, x1, y1, z1] = o.box, H = y1 - y0;
  const v = new THREE.Vector3(o.wind[0], -o.speed, o.wind[1]); const vn = v.clone().normalize();
  const n = o.count, base = new Float32Array(n * 3), phase = new Float32Array(n), bright = new Float32Array(n);
  for (let i = 0; i < n; i++) { base.set([x0 + (x1 - x0) * rng(), y1, z0 + (z1 - z0) * rng()], i * 3); phase[i] = rng(); bright[i] = 0.35 + 0.65 * rng(); }
  const g = new THREE.Group(); g.name = id;
  const pos = new Float32Array(n * 6), col = new Float32Array(n * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const c = new THREE.Color(o.color);
  for (let i = 0; i < n; i++) { const b = bright[i] * o.opacity; col.set([c.r * b * 0.15, c.g * b * 0.15, c.b * b * 0.15, c.r * b, c.g * b, c.b * b], i * 6); }
  const lm = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, name: `fx_${id}_streak` });
  const lines = new THREE.LineSegments(geo, lm); lines.frustumCulled = false; g.add(lines);
  // 파문: 8각 고리, 커지며 사라짐
  const S = o.splashes, SEG = 8, sb = o.splashBox || [x0, z0, x1, z1];
  const sp = new Float32Array(S * 2), sph = new Float32Array(S), sy = new Float32Array(S);
  const gy = typeof o.groundY === 'function' ? o.groundY : () => o.groundY;
  for (let i = 0; i < S; i++) { const x = sb[0] + (sb[2] - sb[0]) * rng(), z = sb[1] + (sb[3] - sb[1]) * rng(); sp.set([x, z], i * 2); sph[i] = rng(); sy[i] = gy(x, z) + 0.008; }
  const rpos = new Float32Array(S * SEG * 6), rcol = new Float32Array(S * SEG * 6);
  const rgeo = new THREE.BufferGeometry();
  rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rgeo.setAttribute('color', new THREE.BufferAttribute(rcol, 3));
  const rings = new THREE.LineSegments(rgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, name: `fx_${id}_ripple` }));
  rings.frustumCulled = false; if (S) g.add(rings);
  ctx.fx(id, g, { mode: o.mode, blend: 'add', recipe: 'rain', params: { ...o, groundY: typeof o.groundY === 'number' ? o.groundY : null }, parent: o.parent });
  ctx.procedural((t) => {
    for (let i = 0; i < n; i++) {
      const fall = (phase[i] * H + o.speed * t) % H;          // 상자 높이를 돌며 떨어진다
      const k = fall / o.speed;
      const hx = base[i * 3] + v.x * k, hy = y1 + v.y * k, hz = base[i * 3 + 2] + v.z * k;
      pos.set([hx - vn.x * o.length, hy - vn.y * o.length, hz - vn.z * o.length, hx, hy, hz], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
    for (let i = 0; i < S; i++) {
      const u = (t * o.splashRate + sph[i]) % 1, r = 0.015 + 0.16 * u, a = (1 - u) * (1 - u) * o.opacity * 0.9;
      for (let s = 0; s < SEG; s++) {
        const a0 = (s / SEG) * Math.PI * 2, a1 = ((s + 1) / SEG) * Math.PI * 2, j = (i * SEG + s) * 6;
        rpos.set([sp[i * 2] + Math.cos(a0) * r, sy[i], sp[i * 2 + 1] + Math.sin(a0) * r, sp[i * 2] + Math.cos(a1) * r, sy[i], sp[i * 2 + 1] + Math.sin(a1) * r], j);
        rcol.set([c.r * a, c.g * a, c.b * a, c.r * a, c.g * a, c.b * a], j);
      }
    }
    if (S) { rgeo.attributes.position.needsUpdate = true; rgeo.attributes.color.needsUpdate = true; }
  });
  return g;
}
