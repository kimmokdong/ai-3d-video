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

/**
 * 젖은 바닥 반사(미리보기 전용 — userData.export=false, Blender 는 wet_surfaces 가 실제 반사로 처리).
 * 실제 거울 반사를 물웅덩이 무늬(mask)·거칠기 흔들림으로 섞어 얹는다. 바닥 바로 위(1~2mm)에 수평으로 놓는다.
 * opts: { size:[w,d], position, rotationY, strength(웅덩이 반사 세기), film(웅덩이 밖 젖은 막 반사), puddle(웅덩이 비율 0~1), scale(웅덩이 크기 m), resolution, seed }
 */
export async function wetReflector(ctx, id, { size = [20, 20], position = [0, 0.002, 0], rotationY = 0, strength = 0.85, film = 0.22, puddle = 0.45, scale = 2.5, resolution = 0.5, seed = 3 } = {}) {
  const { Reflector } = await import('three/addons/objects/Reflector.js');
  const W = ctx.renderer.domElement.width, Hh = ctx.renderer.domElement.height;
  const geo = new THREE.PlaneGeometry(size[0], size[1]);
  const r = new Reflector(geo, { textureWidth: Math.round(W * resolution), textureHeight: Math.round(Hh * resolution), color: 0xffffff });
  const m = r.material;
  m.transparent = true; m.depthWrite = false;
  m.uniforms.uStrength = { value: strength }; m.uniforms.uFilm = { value: film }; m.uniforms.uPuddle = { value: puddle };
  m.uniforms.uScale = { value: new THREE.Vector2(size[0] / scale, size[1] / scale) }; m.uniforms.uSeed = { value: seed };
  m.vertexShader = m.vertexShader.replace('void main() {', 'varying vec2 vMaskUv;\nvoid main() {\n  vMaskUv = uv;');
  m.fragmentShader = m.fragmentShader
    .replace('void main() {', `uniform float uStrength, uFilm, uPuddle, uSeed; uniform vec2 uScale; varying vec2 vMaskUv;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21) + uSeed); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      void main() {`)
    .replace(/gl_FragColor = vec4\( blendOverlay\( base\.rgb, color \), 1\.0 \);/, `vec2 q = vMaskUv * uScale;
      float nse = vn(q) * 0.6 + vn(q * 2.7) * 0.3 + vn(q * 7.1) * 0.1;
      float pud = smoothstep(1.0 - uPuddle - 0.04, 1.0 - uPuddle + 0.04, nse);
      float a = mix(uFilm, uStrength, pud);
      // 젖은 길의 반사는 세로로 길게 번지고(잔물결) 웅덩이 밖은 더 흐리다: 화면 세로 방향 여러 번 샘플 + 잔물결 흔들림
      vec4 pu = vUv; float wob = (vn(q * 11.0 + vec2(0.0, uSeed)) - 0.5) * 0.012 * pu.w;
      pu.x += wob; vec3 acc = vec3(0.0); float wsum = 0.0; float spread = mix(0.05, 0.012, pud) * pu.w;
      for (int k = -4; k <= 4; k++) { float fk = float(k); float wk = 1.0 - abs(fk) / 5.0; vec4 tu = pu; tu.y += fk * spread * 0.25; acc += texture2DProj(tDiffuse, tu).rgb * wk; wsum += wk; }
      gl_FragColor = vec4( acc / wsum, a );`);
  r.rotation.x = -Math.PI / 2; r.rotation.z = rotationY; r.position.fromArray(position);
  r.userData.export = false;
  ctx.add(id, r, { upgrade: { role: 'preview-only' } });
  return r;
}
