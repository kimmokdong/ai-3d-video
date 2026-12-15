// 이 모듈의 결과는 같은 시각이면 항상 같다. 매 프레임의 이전 상태가 필요 없다.
import * as THREE from 'three';
import { EASE } from './ease.js';

/** 곡선의 길이 기준으로 이동한다. 모델 로컬 +Z가 앞, +Y가 위.
 * 처음의 위 방향을 경로를 따라 평행 이동해 수직·나선 구간에서 좌우가 뒤집히지 않게 한다. */
export function pathMotion(points, { t0 = 0, t1, ease = 'linear', up = [0,1,0], samples = 128 } = {}) {
  if (!Array.isArray(points) || points.length < 2 || !points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) ||
      !Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0 || !Object.hasOwn(EASE, ease) ||
      !Number.isInteger(samples) || samples < 2 || !Array.isArray(up) || up.length !== 3 || !up.every(Number.isFinite))
    throw Error('pathMotion의 좌표·시간·이징·분할 수를 확인하세요.');
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  curve.arcLengthDivisions = samples * 4;
  const length = curve.getLength();
  if (length < 1e-8) throw Error('경로의 길이가 0입니다.');
  const poses = [], y = new THREE.Vector3(...up).normalize(), x = new THREE.Vector3();
  let last;
  for (let i=0; i<=samples; i++) {
    const z = curve.getTangentAt(i / samples);
    if (last) y.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(last,z));
    if (x.crossVectors(y,z).lengthSq() < 1e-10) x.crossVectors(Math.abs(z.x) < 0.9 ?
      new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0), z);
    x.normalize();
    y.crossVectors(z,x).normalize();
    poses.push(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z)));
    last = z;
  }
  return function at(t, object) {
    const phase = THREE.MathUtils.clamp((t-t0)/(t1-t0),0,1);
    const u = THREE.MathUtils.clamp(EASE[ease](phase),0,1);
    const j = Math.min(samples-1, Math.floor(u*samples));
    const position = curve.getPointAt(u), orientation = poses[j].clone().slerp(poses[j+1], u*samples-j);
    if (object) { object.position.copy(position); object.quaternion.copy(orientation); }
    return { position, orientation, distance: u * length, length, u };
  };
}

/** 두 지점을 잇는 등가속도 비행. t0 전과 t1 후에는 각 끝점에 정착한다. */
export function flight(from, to, { t0 = 0, t1, gravity = [0,-9.81,0] } = {}) {
  if (![from,to,gravity].every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) ||
      !Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) throw Error('flight의 좌표·시간을 확인하세요.');
  const duration = t1 - t0;
  return t => {
    const dt = THREE.MathUtils.clamp(t-t0,0,duration);
    return from.map((v,i) => v + (to[i]-v)*dt/duration + gravity[i]*dt*(dt-duration)/2);
  };
}

/** 충격 후의 감쇠 진동. 발생 지점부터의 거리와 전파 속도를 주면 이동하는 파동이 된다. */
export function response(t, { at = 0, amplitude = 1, frequency = 3, decay = 4, distance = 0, speed = 1 } = {}) {
  if (![t,at,amplitude,frequency,decay,distance,speed].every(Number.isFinite) || speed <= 0 || distance < 0 || decay < 0 || frequency < 0)
    throw Error('response의 속도는 양수, 거리·감쇠율·진동수는 0 이상이어야 합니다.');
  const dt = t-at-distance/speed;
  return dt <= 0 ? 0 : amplitude * Math.exp(-decay * dt) * Math.sin(2*Math.PI*frequency*dt);
}
