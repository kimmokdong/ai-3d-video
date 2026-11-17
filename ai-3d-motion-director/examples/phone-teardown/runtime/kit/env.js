// 환경(조명 환경·바닥·안개). manifest.look.environment 이름과 Blender 월드 프리셋이 짝을 이룬다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** 스튜디오 반사 환경(PMREM). 금속·유리가 반사할 대상을 준다. */
export function studio(ctx, { intensity = 0.6, background } = {}) {
  const pmrem = new THREE.PMREMGenerator(ctx.renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  ctx.envScene = room; // Blender 이전 때 HDR 로 구워 월드 조명으로 쓴다(export/environment.hdr)
  ctx.scene.environment = env;
  ctx.scene.environmentIntensity = intensity;
  if (background) ctx.scene.background = new THREE.Color(background);
  ctx.meta.look.envIntensity = intensity;
  return env;
}

/** 그림자를 받는 바닥. shadowOnly=true 면 그림자만 보이는 투명 바닥(Blender 에서는 실제 바닥/그림자 받이로 바뀐다). */
export function ground(ctx, { id = 'ground', y = 0, size = 160, color = '#1a1d22', roughness = 0.85, shadowOnly = false, opacity = 0.35 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size);
  const material = shadowOnly
    ? new THREE.ShadowMaterial({ opacity, name: 'ground_shadow' })
    : new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, name: 'ground' });
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  ctx.add(id, mesh, { upgrade: { role: 'ground', shadowOnly, color } });
  return mesh;
}

/** 기본 3점 조명(키·필·림). 주광 1개 방향을 정하고 색온도를 대비시킨다. */
export function threePoint(ctx, { key = [6, 9, 5], keyColor = '#fff1e0', keyIntensity = 3, fill = [-7, 4, 3], fillColor = '#bcd4ff', fillIntensity = 0.8,
  rim = [-3, 6, -8], rimColor = '#ffffff', rimIntensity = 2.2, target = [0, 0.5, 0], shadowSize = 12 } = {}) {
  const { THREE: T } = ctx;
  const k = new T.DirectionalLight(keyColor, keyIntensity);
  k.position.fromArray(key); k.castShadow = true;
  k.shadow.mapSize.set(2048, 2048);
  Object.assign(k.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, near: 0.5, far: 60 });
  k.shadow.bias = -0.0002; k.shadow.normalBias = 0.02;
  ctx.light('key_light', k);
  k.target.position.fromArray(target);
  const f = new T.DirectionalLight(fillColor, fillIntensity);
  f.position.fromArray(fill); ctx.light('fill_light', f); f.target.position.fromArray(target);
  const r = new T.DirectionalLight(rimColor, rimIntensity);
  r.position.fromArray(rim); ctx.light('rim_light', r); r.target.position.fromArray(target);
  return { key: k, fill: f, rim: r };
}

export function fog(ctx, { color = '#101318', near = 20, far = 80 } = {}) {
  ctx.scene.fog = new THREE.Fog(color, near, far);
  return ctx.scene.fog;
}
