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

/**
 * 야외 하늘(물리 기반 대기 산란). 보이는 하늘 + 같은 하늘을 반사 환경으로 굽는다(Blender 에서는 HDR 월드가 카메라 배경까지 맡는다).
 * 반환: { sun: Vector3(해 방향, 단위벡터), sky }
 */
export async function sky(ctx, { elevation = 30, azimuth = 200, turbidity = 6, rayleigh = 1.6, mie = 0.005, mieG = 0.8, intensity = 1, gain = 1, saturation = 1, size = 1800, exposure } = {}) {
  // size: 보이는 하늘 상자 크기(카메라가 멀리 날면 키운다. camera.far 는 자동으로 상자 대각선보다 크게)
  // gain: 하늘 밝기 배율(보이는 하늘·반사 환경·Blender HDR 모두 같은 값). 하늘이 하얗게 날아가면 0.5~0.7
  const { Sky } = await import('three/addons/objects/Sky.js');
  const phi = THREE.MathUtils.degToRad(90 - elevation), theta = THREE.MathUtils.degToRad(azimuth);
  const sun = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  const make = (scale) => {
    const s = new Sky();
    s.scale.setScalar(scale);
    const u = s.material.uniforms;
    u.turbidity.value = turbidity; u.rayleigh.value = rayleigh; u.mieCoefficient.value = mie; u.mieDirectionalG.value = mieG;
    u.sunPosition.value.copy(sun);
    if (gain !== 1 || saturation !== 1) {
      // saturation: 지평선 쪽이 회색으로 바래면 1.3~1.8 (보이는 하늘·반사 환경 모두 같은 하늘)
      s.material.fragmentShader = s.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );',
        `retColor = max(mix(vec3(dot(retColor, vec3(0.2126, 0.7152, 0.0722))), retColor, ${saturation.toFixed(4)}), 0.0); gl_FragColor = vec4( retColor * ${gain.toFixed(4)}, 1.0 );`);
      s.material.needsUpdate = true;
    }
    s.userData.export = false;
    return s;
  };
  const visible = make(size);
  visible.name = 'sky_dome';
  ctx.scene.add(visible);
  ctx.scene.background = null;
  ctx.camera.far = Math.max(ctx.camera.far, size * 1.8);
  const envScene = new THREE.Scene();
  envScene.add(make(60));
  const pmrem = new THREE.PMREMGenerator(ctx.renderer);
  ctx.scene.environment = pmrem.fromScene(envScene, 0).texture;
  ctx.scene.environmentIntensity = intensity;
  ctx.envScene = envScene;
  ctx.meta.look.environment = ctx.meta.look.environment === 'studio-dark' ? 'outdoor' : ctx.meta.look.environment;
  ctx.meta.look.envIntensity = intensity;
  ctx.meta.look.skyCamera = true; // Blender: 카메라도 HDR 하늘을 본다
  if (exposure !== undefined) ctx.renderer.toneMappingExposure = exposure;
  return { sun, sky: visible };
}
