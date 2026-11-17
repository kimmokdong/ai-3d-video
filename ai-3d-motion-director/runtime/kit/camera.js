// 카메라 경로 헬퍼 — 키프레임 배열을 만들어 tl.camera({ position }) 에 넣는다.
// 경로는 시간의 연속 함수 하나로 만든다(장면별 트윈을 이어 붙이지 않는다).
import { EASE } from './ease.js';

/** 궤도 이동: center 를 중심으로 angle0→angle1(도) 회전. 샘플 키를 촘촘히 만들어 원호를 유지한다. */
export function orbit({ center = [0, 0, 0], radius = 8, height = 2, from = 0, to = 60, t0 = 0, t1 = 5, ease = 'inOutSine', radiusTo, heightTo, step = 1 / 15 }) {
  const keys = [];
  const n = Math.max(2, Math.ceil((t1 - t0) / step));
  for (let i = 0; i <= n; i++) {
    const u = i / n, e = EASE[ease](u);
    const a = ((from + (to - from) * e) * Math.PI) / 180;
    const r = radius + ((radiusTo ?? radius) - radius) * e;
    const h = height + ((heightTo ?? height) - height) * e;
    keys.push([t0 + (t1 - t0) * u, [center[0] + Math.sin(a) * r, center[1] + h, center[2] + Math.cos(a) * r], 'linear']);
  }
  return keys;
}

/** Catmull-Rom 스플라인 경로: points 를 부드럽게 지나는 비행/탐험 카메라. */
export function spline(THREE, points, { t0 = 0, t1 = 5, ease = 'inOutSine', step = 1 / 15 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const keys = [];
  const n = Math.max(2, Math.ceil((t1 - t0) / step));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    keys.push([t0 + (t1 - t0) * u, curve.getPointAt(EASE[ease](u)).toArray(), 'linear']);
  }
  return keys;
}

/** 숨 쉬는 카메라(BangMotion B1 의 3D 판): 정지 구간에서도 미세하게 떠 있게 한다. update(t) 안에서 호출. */
export function breathe(camera, t, { amp = 0.03, freq = 0.35 } = {}) {
  camera.position.x += Math.sin(t * Math.PI * 2 * freq) * amp;
  camera.position.y += Math.sin(t * Math.PI * 2 * freq * 0.7 + 1.3) * amp * 0.6;
}

/**
 * 시각을 지정한 경로: keys = [[t, [x,y,z]], ...] 를 Catmull-Rom 으로 부드럽게 잇는다(각 점을 그 시각에 지난다, 점에서 멈추지 않음).
 * spline() 은 경로 길이 기준 등속, timedPath() 는 "몇 초에 어디" 가 정해진 연출(장면 경계에 맞춘 카메라)에 쓴다. 위치·target 모두 가능.
 */
export function timedPath(THREE, keys, { step = 1 / 30 } = {}) {
  const pts = keys.map((k) => new THREE.Vector3(...k[1]));
  if (pts.length < 2) return keys.map((k) => [k[0], k[1], 'linear']);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const t0 = keys[0][0], t1 = keys[keys.length - 1][0], n = keys.length - 1;
  const out = [];
  for (let t = t0; t <= t1 + 1e-6; t += step) {
    let i = 0;
    while (i < n - 1 && t > keys[i + 1][0]) i++;
    const u = (i + Math.min(1, Math.max(0, (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0])))) / n;
    out.push([+t.toFixed(4), curve.getPoint(u).toArray(), 'linear']);
  }
  return out;
}
