// 일본 애니메이션 배경풍(meta.style: 'anime') — references/styles.md §애니메이션 배경풍
// -----------------------------------------------------------------------------
// 원칙: "형태는 사실적으로, 칠은 그림처럼".
//  - 모양은 실제 비례·부품을 살린다(통통한 toon 이 아니다). 사진 텍스처·때·긁힘은 쓰지 않는다.
//  - 칠: 밝은 면/그림자 면 2단(경계 또렷), 그림자는 검정·회색이 아니라 하늘색 쪽으로 물든 색, 밝은 면은 햇빛 색.
//  - 배경: 하늘 그라데이션, 덩어리가 많은 뭉게구름, 멀수록 하늘색에 섞이는 대기 원근, 하늘이 비치는 물.
//  - 마감: 빛 번짐·채도·비네트(director.js 합성 단계).
// 모든 움직임(풀 흔들림·물결)은 t 의 순수 함수다. 이 스타일은 Three.js 가 완성본이다(Blender 이전 안 함).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** 시간대별 팔레트. shade = 그림자 면에 곱하는 색(하늘빛), lit = 밝은 면에 곱하는 색(햇빛), haze = 대기 원근 색. */
export const ANIME_PALETTES = {
  day: {
    skyTop: '#2c63c9', skyMid: '#5d9be3', skyHorizon: '#cfe6f6', sun: '#fff7e8', sunDisc: '#fffdf6',
    shade: '#8c9ee0', lit: '#fff9f0', hi: '#ffffff', haze: '#c9e0f2', cloudShade: '#a9b9e3', cloudLit: '#ffffff', water: '#5f97cf',
  },
  sunset: {
    skyTop: '#2f3470', skyMid: '#c47fa6', skyHorizon: '#f6b27c', sun: '#ffd29e', sunDisc: '#fff1d6',
    shade: '#958ac2', lit: '#ffd8b0', hi: '#ffe9cc', haze: '#e4a7a6', cloudShade: '#a07fb4', cloudLit: '#ffd9a8', water: '#9a7fb8',
  },
  night: {
    skyTop: '#0b1433', skyMid: '#1d3266', skyHorizon: '#3d5b8f', sun: '#b9cdf5', sunDisc: '#eef4ff',
    shade: '#3d4f8c', lit: '#9fb5e6', hi: '#d6e2ff', haze: '#2d4473', cloudShade: '#2a3a68', cloudLit: '#7f97c9', water: '#22386a',
  },
};

const LUMA = new THREE.Vector3(0.2126, 0.7152, 0.0722);
const col = (c) => (c && c.isColor ? c.clone() : new THREE.Color(c));

/** director.js 가 build 전에 만든다. 모든 애니메이션풍 재질이 같은 전역 값(팔레트·주광 밝기·시간)을 공유한다. */
export function createAnimeState(meta) {
  const P = { ...(ANIME_PALETTES[meta.anime.time] || ANIME_PALETTES.day), ...(meta.anime.palette || {}) };
  const u = {
    uAnimeKeyLum: { value: 1 },
    uAnimeShadeTint: { value: col(P.shade) },
    uAnimeLitTint: { value: col(P.lit) },
    uAnimeHiTint: { value: col(P.hi) },
    uAnimeHaze: { value: col(P.haze) },
    uAnimeSkyRef: { value: col(P.skyHorizon).lerp(col(P.skyMid), 0.35) }, // 반짝이는 재질이 비추는 하늘색
    uAnimeThreshold: { value: meta.anime.threshold },
    uAnimeSoft: { value: meta.anime.soft },
    uAnimeTime: { value: 0 },
  };
  return { palette: P, uniforms: u, paint: meta.anime.paint, key: null, sunDir: new THREE.Vector3(0.4, 0.6, 0.3).normalize(), materials: new Map() };
}

// ---------------------------------------------------------------- 재질
const NOISE_GLSL = /* glsl */`
float animeHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float animeNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(animeHash(i), animeHash(i + vec3(1,0,0)), f.x), mix(animeHash(i + vec3(0,1,0)), animeHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(animeHash(i + vec3(0,0,1)), animeHash(i + vec3(1,0,1)), f.x), mix(animeHash(i + vec3(0,1,1)), animeHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 animeSat(vec3 c, float s){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(vec3(0.0), mix(vec3(l), c, s)); }
`;

/**
 * 재질 하나를 애니메이션 배경풍 칠로 바꾼다(새 MeshToonMaterial 을 돌려준다).
 * 재질별 조정은 원래 재질의 userData.anime 에: {
 *   shade: '#색'   그림자 면 색을 손으로 고름(없으면 바탕색 × 팔레트 shade, 채도 약간 올림)
 *   lit:   '#색'   밝은 면 색(없으면 바탕색 × 팔레트 lit)
 *   hi:    0~1     3단째(가장 밝은 면) 세기. 구름·하얀 차체에 0.4~0.7
 *   paint: 0~0.3   붓으로 칠한 듯한 큰 얼룩(밝기 흔들림). 기본 meta.anime.paint
 *   paintScale     얼룩 크기(1/m). 기본 0.35
 *   haze:  0~1     대기 원근을 추가로 섞음(안개와 별개, 먼 구름·산에)
 *   rim:   0~1     하늘을 등진 가장자리 빛 테
 *   sway:  m       풀처럼 끝이 흔들림(정점 높이에 비례). 인스턴스 위치마다 위상이 다르다
 *   fog:   false   안개 제외(하늘·먼 구름) }
 */
export function animeMaterial(state, src, defaults = {}) {
  const o = { ...defaults, ...(src.userData?.anime || {}) };
  const m = new THREE.MeshToonMaterial({
    color: src.color ? src.color.clone() : new THREE.Color('#ffffff'), map: src.map || null, alphaMap: src.alphaMap || null,
    emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0), emissiveIntensity: src.emissiveIntensity ?? 1, emissiveMap: src.emissiveMap || null,
    vertexColors: !!src.vertexColors, transparent: !!src.transparent || (src.transmission || 0) > 0.05, opacity: (src.transmission || 0) > 0.05 ? Math.min(src.opacity ?? 1, 0.55) : (src.opacity ?? 1),
    side: src.side ?? THREE.FrontSide, alphaTest: src.alphaTest || 0, depthWrite: src.depthWrite ?? true, name: src.name || 'anime', fog: o.fog !== false && src.fog !== false,
  });
  m.userData = { ...(src.userData || {}), animeConverted: true };
  const S = state.uniforms;
  const U = {
    ...S,
    uShade: { value: o.shade ? col(o.shade) : new THREE.Color(0) }, uUseShade: { value: o.shade ? 1 : 0 },
    uLit: { value: o.lit ? col(o.lit) : new THREE.Color(0) }, uUseLit: { value: o.lit ? 1 : 0 },
    uHi: { value: o.hi ?? 0 }, uHiThr: { value: o.hiThreshold ?? 0.82 },
    uPaint: { value: o.paint ?? state.paint ?? 0.08 }, uPaintScale: { value: o.paintScale ?? 0.35 },
    uShadeSat: { value: o.shadeSat ?? 1.06 }, uHazeMix: { value: o.haze ?? 0 }, uRim: { value: o.rim ?? 0 },
    // 반사: 금속·매끈한 재질(물·유리·도장)은 하늘색을 머금게 칠한다(실제 반사 대신 그림식 처리). 기본값은 원래 재질의 금속도·거칠기로 정한다
    uReflect: { value: o.reflect ?? Math.min(0.55, Math.max(0, (src.metalness ?? 0) * 0.6, (0.3 - (src.roughness ?? 1)) * 2, (src.transmission ?? 0) * 0.5)) },
    uSway: { value: o.sway ?? 0 },
  };
  m.userData.animeUniforms = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAnimeWorld;\nuniform float uAnimeTime;\nuniform float uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 animeBase = vec3(0.0);
        #ifdef USE_INSTANCING
          animeBase = instanceMatrix[3].xyz;
        #endif
        if (uSway > 0.0) {
          vec3 b = (modelMatrix * vec4(animeBase, 1.0)).xyz;
          float ph = b.x * 0.37 + b.z * 0.23;
          float w = sin(uAnimeTime * 1.9 + ph) * 0.65 + sin(uAnimeTime * 3.1 + ph * 1.7) * 0.35;
          transformed.x += w * uSway * max(position.y, 0.0);
          transformed.z += w * uSway * 0.4 * max(position.y, 0.0);
        }`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 aw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            aw = instanceMatrix * aw;
          #endif
          vAnimeWorld = (modelMatrix * aw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAnimeWorld;
        uniform float uAnimeKeyLum, uAnimeThreshold, uAnimeSoft, uUseShade, uUseLit, uHi, uHiThr, uPaint, uPaintScale, uShadeSat, uHazeMix, uRim, uReflect;
        uniform vec3 uAnimeShadeTint, uAnimeLitTint, uAnimeHiTint, uAnimeHaze, uAnimeSkyRef, uShade, uLit;
        ${NOISE_GLSL}`)
      .replace('#include <lights_toon_pars_fragment>', `
        varying vec3 vViewPosition;
        struct ToonMaterial { vec3 diffuseColor; };
        float animeLit = 0.0;
        void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
          float nl = max(dot(geometryNormal, directLight.direction), 0.0);
          animeLit += nl * dot(directLight.color, vec3(0.2126, 0.7152, 0.0722)) / max(uAnimeKeyLum, 1e-4);
        }
        void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {}
        #define RE_Direct RE_Direct_Toon
        #define RE_IndirectDiffuse RE_IndirectDiffuse_Toon`)
      .replace('#include <opaque_fragment>', `{
          vec3 base = diffuseColor.rgb;
          float n = animeNoise(vAnimeWorld * uPaintScale) * 0.65 + animeNoise(vAnimeWorld * uPaintScale * 3.1) * 0.35;
          base *= 1.0 + (n - 0.5) * 2.0 * uPaint;
          float k = smoothstep(uAnimeThreshold - uAnimeSoft, uAnimeThreshold + uAnimeSoft, animeLit);
          vec3 shade = uUseShade > 0.5 ? uShade * (1.0 + (n - 0.5) * 2.0 * uPaint) : animeSat(base * uAnimeShadeTint, uShadeSat);
          vec3 lit = uUseLit > 0.5 ? uLit * (1.0 + (n - 0.5) * 2.0 * uPaint) : base * uAnimeLitTint;
          vec3 c = mix(shade, lit, k);
          if (uHi > 0.0) c = mix(c, max(lit, base) * uAnimeHiTint * 1.08, smoothstep(uHiThr - uAnimeSoft, uHiThr + uAnimeSoft, animeLit) * uHi);
          if (uRim > 0.0) { float r = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0); c = mix(c, uAnimeHiTint, smoothstep(0.55, 0.75, r) * uRim * (0.4 + 0.6 * k)); }
          if (uReflect > 0.0) { float fr = 0.35 + 0.65 * pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0); c = mix(c, uAnimeSkyRef, uReflect * fr); }
          c = mix(c, uAnimeHaze, uHazeMix);
          outgoingLight = c + totalEmissiveRadiance;
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'anime1';
  return m;
}

/** 장면 전체 재질 변환(director.js 가 build 직후 부른다). userData.noAnime 인 재질·셰이더 재질은 그대로 둔다. */
export function convertSceneToAnime(state, scene) {
  const cache = state.materials;
  const conv = (m) => {
    if (!m || m.userData?.noAnime || m.userData?.animeConverted || m.isShaderMaterial || m.isMeshBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isShadowMaterial) return m;
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial)) return m;
    if (!cache.has(m)) cache.set(m, animeMaterial(state, m, { paint: state.paint }));
    return cache.get(m);
  };
  scene.traverse((o) => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); });
}

/** 매 프레임: 주광 밝기(그림자 판정 기준)와 시간 갱신. */
export function updateAnime(state, t) {
  state.uniforms.uAnimeTime.value = t;
  const k = state.key;
  if (k) state.uniforms.uAnimeKeyLum.value = Math.max(1e-4, k.intensity * new THREE.Vector3(k.color.r, k.color.g, k.color.b).dot(LUMA));
}

// ---------------------------------------------------------------- 하늘·해·주광
/**
 * 애니메이션풍 하늘과 해, 주광, 대기 원근(안개)을 한 번에 만든다.
 * sun: 해 방향 { elevation(도), azimuth(도, 0=+z 쪽, 90=+x 쪽) }. 해가 화면에 보이게 하려면 카메라가 보는 방향 쪽 낮은 고도.
 * haze: [near, far] m — 이 거리에서 하늘 지평선 색으로 섞인다. follow: 그림자를 따라갈 대상 id(움직이는 카메라 장면).
 */
export function animeSky(ctx, { elevation = 35, azimuth = 210, haze = [60, 900], hazeMax = 0.85, shadowArea = 60, shadowMap = 4096, follow = null, sunDisc = true, sunSize = 0.035, radius = 1800 } = {}) {
  const st = ctx.anime, P = st.palette;
  const el = THREE.MathUtils.degToRad(elevation), az = THREE.MathUtils.degToRad(azimuth);
  const sun = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  st.sunDir.copy(sun);
  ctx.camera.far = Math.max(ctx.camera.far, radius * 1.2);
  // 하늘 돔: 높이에 따른 3색 그라데이션 + 해 주변 빛무리 + 해 원반(가장자리가 또렷한 그림 같은 해)
  const skyMat = new THREE.ShaderMaterial({
    name: 'anime_sky', side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: col(P.skyTop) }, mid: { value: col(P.skyMid) }, hor: { value: col(P.skyHorizon) }, sunCol: { value: col(P.sun) }, disc: { value: col(P.sunDisc) }, sunDir: { value: sun }, sunSize: { value: sunDisc ? sunSize : 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 top, mid, hor, sunCol, disc, sunDir; uniform float sunSize; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(hor, mid, smoothstep(0.0, 0.28, h)) : hor;
        c = mix(c, top, smoothstep(0.22, 0.85, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 12.0) * 0.28 + pow(s, 90.0) * 0.45) * (0.6 + 0.4 * (1.0 - smoothstep(0.0, 0.5, h)));
        if (sunSize > 0.0) c = mix(c, disc * 1.6, smoothstep(cos(sunSize), cos(sunSize * 0.92), s));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), skyMat);
  dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.anime = { fog: false };
  ctx.add('anime_sky', dome, { upgrade: { outline: false, role: 'sky' } });
  ctx.scene.background = col(P.skyHorizon);
  // 대기 원근
  ctx.scene.fog = new THREE.Fog(col(P.haze), haze[0], haze[1] / Math.max(0.05, hazeMax));
  // 주광(그림자) + 약한 하늘빛(셰이더 재질이 아닌 것용)
  const key = new THREE.DirectionalLight(col(P.sun), 3);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowMap, shadowMap);
  Object.assign(key.shadow.camera, { left: -shadowArea, right: shadowArea, top: shadowArea, bottom: -shadowArea, near: 1, far: shadowArea * 6 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04;
  ctx.light('anime_sun', key);
  st.key = key;
  const hemi = new THREE.HemisphereLight(col(P.skyMid), col(P.shade), 0.6);
  ctx.light('anime_skylight', hemi);
  const placeKey = (focus) => {
    // 그림자 영역이 대상(또는 카메라 시선 끝)을 따라가되, 그림자 텍셀 단위로 맞춰 떨림을 막는다.
    const texel = (shadowArea * 2) / shadowMap;
    const f = focus.clone();
    f.x = Math.round(f.x / texel) * texel; f.z = Math.round(f.z / texel) * texel; f.y = Math.round(f.y / texel) * texel;
    key.target.position.copy(f);
    key.position.copy(f).addScaledVector(sun, shadowArea * 3);
  };
  placeKey(new THREE.Vector3());
  ctx.procedural((t, c) => {
    dome.position.copy(c.camera.position);
    placeKey(follow ? c.get(follow).getWorldPosition(new THREE.Vector3()) : c.target);
  });
  return { sun, key, dome, palette: P };
}

// ---------------------------------------------------------------- 덩어리 모양(구름·나무 수관 공용)
/** 크고 작은 혹이 많은 덩어리(아랫면 평평). 가장자리가 울퉁불퉁해 손으로 그린 구름·나무 실루엣이 된다. 반환: BufferGeometry(로컬, 아랫면 y=0) */
export function lumpGeometry({ size = [10, 6, 6], lumps = 9, seed = 1, detail = 2, flatBottom = true, bumps = 0.07, smoothShade = 0.55 } = {}) {
  // smoothShade: 법선을 덩어리 전체의 둥근 법선 쪽으로 섞는 비율. 0 이면 혹마다 따로 명암이 갈라져 "팝콘"처럼 보이고,
  // 0.5 안팎이면 그림처럼 큰 그림자 덩어리 하나에 혹의 윤곽만 남는다(애니메이션 뭉게구름·나무 수관의 칠 방식).
  const rnd = mulberry(seed * 9973 + 7);
  const [W, H, D] = size;
  const S = Math.min(W * 0.55, H * 1.6);
  const geos = [];
  const gn = new THREE.Vector3(), ln = new THREE.Vector3();
  const add = (x, y, z, r) => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position, nrm = [];
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const k = 1 + bumps * Math.sin((vx / r) * 6 + seed) * Math.cos((vz / r) * 6 - seed);
      let wy = y + vy * k * 0.85;
      const flat = flatBottom && wy < 0;
      if (flat) wy = 0;
      const px = x + vx * k, pz = z + vz * k;
      p.setXYZ(i, px, wy, pz);
      ln.set(vx, vy * 1.15, vz).normalize();
      if (flat) ln.set(0, -1, 0);
      gn.set(px / (W * 0.5), (wy - H * 0.3) / Math.max(1e-3, H * 0.7), pz / (D * 0.5)).normalize();
      ln.lerp(gn, smoothShade).normalize();
      nrm.push(ln.x, ln.y, ln.z);
    }
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geos.push(g.index ? g.toNonIndexed() : g);
  };
  for (let i = 0; i < lumps; i++) { // 큰 덩어리(가운데가 높게)
    const u = lumps === 1 ? 0.5 : i / (lumps - 1);
    const x = (u - 0.5) * W * 0.8 + (rnd() - 0.5) * W * 0.08;
    const center = 1 - Math.abs(u - 0.5) * 1.5;
    const r = (0.18 + 0.2 * center + rnd() * 0.08) * S;
    add(x, r * 0.45 * center + H * 0.05, (rnd() - 0.5) * D * 0.5, r);
  }
  for (let i = 0, n = Math.max(3, Math.round(lumps * 1.3)); i < n; i++) { // 위로 솟는 중간 덩어리 — 큰 덩어리에 반쯤 묻혀야 "얹힌 공"이 아니라 솟은 혹이 된다
    const x = (rnd() - 0.5) * W * 0.7, center = Math.max(0, 1 - Math.abs(x / (W * 0.5)));
    const r = (0.13 + 0.1 * rnd()) * S;
    add(x, H * (0.18 + 0.32 * center * rnd()) + r * 0.2, (rnd() - 0.5) * D * 0.4, r);
  }
  for (let i = 0; i < lumps * 2; i++) { // 가장자리의 작은 혹
    add((rnd() - 0.5) * W, H * 0.08 + rnd() * H * 0.3, (rnd() - 0.5) * D * 0.6 + D * 0.25, (0.05 + 0.06 * rnd()) * S);
  }
  const geo = mergeGeometries(geos, false);
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------- 뭉게구름
/**
 * 덩어리가 많은 뭉게구름. 아랫면은 평평하고 위로 솟는다. 윗면 = 팔레트 cloudLit(+가장 밝은 3단째), 아랫면 = cloudShade.
 * size: [가로, 높이, 깊이] m. 하늘 돔(반지름 1800) 안쪽 300~1500m 에 둔다. haze: 지평선 쪽 구름일수록 크게.
 */
export function animeCloud(ctx, id, { position = [0, 120, -400], size = [120, 50, 60], lumps = 9, seed = 1, haze = 0.15, hi = 0.55, rim = 0.35, detail = 2 } = {}) {
  const P = ctx.anime.palette;
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', name: `${id}_cloud` });
  m.userData.anime = { shade: P.cloudShade, lit: P.cloudLit, hi, rim, haze, fog: false, paint: 0.03, hiThreshold: 0.75 };
  const mesh = new THREE.Mesh(lumpGeometry({ size, lumps, seed, detail }), m);
  mesh.position.fromArray(position);
  mesh.castShadow = false; mesh.receiveShadow = false;
  ctx.add(id, mesh, { upgrade: { outline: false, role: 'cloud' } });
  return mesh;
}

// ---------------------------------------------------------------- 나무
/**
 * 활엽수 한 그루: 줄기·굵은 가지 + 덩어리 수관(밝은 윗면·푸른 그림자 아랫면·가장자리 빛 테).
 * height: 전체 높이 m. 먼 숲은 여러 그루를 겹쳐 놓고 haze 를 올린다.
 */
export function animeTree(ctx, id, { position = [0, 0, 0], height = 9, width, seed = 1, leaf = '#4f8f3a', bark = '#5a4a3c', haze = 0, castShadow = true, detail = 1 } = {}) {
  const rnd = mulberry(seed * 131 + 3);
  const g = new THREE.Group();
  g.position.fromArray(position);
  const trunkH = height * (0.38 + rnd() * 0.08), w = width ?? height * (0.75 + rnd() * 0.25);
  const barkM = new THREE.MeshStandardMaterial({ color: bark, name: `${id}_bark` });
  barkM.userData.anime = { haze, paint: 0.05 };
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.022, height * 0.035, trunkH, 8), barkM);
  trunk.position.y = trunkH / 2; trunk.castShadow = castShadow;
  g.add(trunk);
  for (let i = 0; i < 3; i++) { // 굵은 가지(수관 아래로 살짝 보이게)
    const br = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.008, height * 0.016, trunkH * 0.6, 6), barkM);
    const a = rnd() * Math.PI * 2;
    br.position.set(Math.cos(a) * w * 0.08, trunkH * 0.95, Math.sin(a) * w * 0.08);
    br.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
    br.castShadow = castShadow; g.add(br);
  }
  const leafM = new THREE.MeshStandardMaterial({ color: leaf, name: `${id}_leaf` });
  leafM.userData.anime = { hi: 0.35, rim: 0.25, haze, paint: 0.06, paintScale: 0.6 };
  const crown = new THREE.Mesh(lumpGeometry({ size: [w, height - trunkH * 0.75, w * 0.8], lumps: 5, seed: seed + 17, detail, flatBottom: false, bumps: 0.12 }), leafM);
  crown.position.y = trunkH * 0.75; crown.castShadow = castShadow; crown.receiveShadow = true;
  g.add(crown);
  ctx.add(id, g, { upgrade: { outline: false, role: 'tree' } });
  return g;
}

// ---------------------------------------------------------------- 풀밭
/**
 * 그림 같은 풀밭: 가는 풀잎 다발을 인스턴스로 깔고, 다발마다 색을 조금씩 다르게(손으로 찍은 붓 자국 느낌).
 * area: [x0, z0, x1, z1]. count: 다발 수(미리보기 예산: 다발 1개 = 삼각형 blades 개).
 * density(x, z) → 0~1 (선택): 길·물·건물 자리에서 0. heightAt(x, z) → y (선택).
 * near: [x, z, r] (선택) 이 반경 안에 다발의 60% 를 모은다(카메라가 지나가는 곳을 촘촘하게).
 */
export function animeGrass(ctx, id, { area = [-50, -50, 50, 50], count = 20000, blades = 5, height = 0.45, width = 0.05, colors = ['#4f9a3a', '#5fae43', '#78bf4f', '#3f8a35', '#8cc85a'], sway = 0.12, density = null, heightAt = null, near = null, seed = 3, flowers = 0, flowerColors = ['#ffffff', '#ffe27a'] } = {}) {
  const rnd = mulberry(seed * 7919 + 11);
  // 풀잎 다발 하나(로컬, 높이 1): 가늘고 끝이 뾰족한 삼각형 여러 장, 바깥으로 기울게
  const pos = [], colr = [], nor = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rnd() * 0.8;
    const lean = 0.18 + rnd() * 0.25, h = 0.65 + rnd() * 0.45, w = width * (0.7 + rnd() * 0.6);
    const ox = Math.cos(a) * 0.03, oz = Math.sin(a) * 0.03;
    const px = Math.cos(a + Math.PI / 2) * w, pz = Math.sin(a + Math.PI / 2) * w;
    const tx = ox + Math.cos(a) * lean * h, tz = oz + Math.sin(a) * lean * h;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, tx, h, tz);
    colr.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.12, 1.12, 1.12); // 뿌리 어둡게, 끝 밝게
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); // 모두 위를 향한 법선 → 풀밭 전체가 하나의 색면처럼 칠해진다(그림자만 경계)
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, name: `${id}_grass` });
  m.userData.anime = { sway, paint: 0.1, paintScale: 0.08 };
  const mesh = new THREE.InstancedMesh(geo, m, count);
  const pal = colors.map(col);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const [x0, z0, x1, z1] = area;
  let n = 0, guard = 0;
  while (n < count && guard++ < count * 8) {
    let x, z;
    if (near && rnd() < 0.6) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * near[2]; x = near[0] + Math.cos(a) * r; z = near[1] + Math.sin(a) * r; if (x < x0 || x > x1 || z < z0 || z > z1) continue; }
    else { x = x0 + rnd() * (x1 - x0); z = z0 + rnd() * (z1 - z0); }
    if (density && rnd() > density(x, z)) continue;
    const y = heightAt ? heightAt(x, z) : 0;
    const s = height * (0.6 + rnd() * 0.8);
    Q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    S.set(s, s, s); Pv.set(x, y, z);
    M.compose(Pv, Q, S);
    mesh.setMatrixAt(n, M);
    // 큰 얼룩(넓은 붓 자국) + 다발별 흔들림 → 색 선택
    const patch = 0.5 + 0.5 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.09 - x * 0.03);
    const c = pal[Math.min(pal.length - 1, Math.floor((patch * 0.7 + rnd() * 0.3) * pal.length))].clone();
    if (flowers > 0 && rnd() < flowers) c.copy(col(flowerColors[Math.floor(rnd() * flowerColors.length)]));
    mesh.setColorAt(n, c);
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.userData.export = false;
  mesh.layers.set(1); ctx.camera.layers.enable(1); // 물 반사(레이어 0만 그림)에서 제외 — 풀 수십만 장을 두 번 그리지 않는다
  ctx.add(id, mesh, { upgrade: { outline: false, role: 'ground' } });
  return mesh;
}

// ---------------------------------------------------------------- 물
/**
 * 하늘과 주변이 비치는 물(실제 반사 + 그림처럼 칠한 색 + 가로 물결 반짝임).
 * size: [가로, 세로] m. position: 수면 중심. tint: 물빛(없으면 팔레트). reflect: 반사 세기 0~1.
 */
export function animeWater(ctx, id, { size = [200, 40], position = [0, 0, 0], rotationY = 0, tint, reflect = 0.55, sparkle = 0.6, resolution = 0.5 } = {}) {
  const P = ctx.anime.palette;
  const group = new THREE.Group();
  group.position.fromArray(position); group.rotation.y = rotationY;
  const geo = new THREE.PlaneGeometry(size[0], size[1]);
  const w = ctx.meta.width, h = ctx.meta.height; // 출력 해상도 기준(build 시점 캔버스 크기는 아직 정해지지 않음)
  const mirror = new Reflector(geo, { textureWidth: Math.round(w * resolution), textureHeight: Math.round(h * resolution), color: 0xffffff });
  mirror.rotation.x = -Math.PI / 2;
  mirror.userData.export = false;
  group.add(mirror);
  // 그 위의 반투명 칠: 물빛 + 가로 물결 줄무늬 반짝임(t 의 함수)
  const paint = new THREE.ShaderMaterial({
    name: `${id}_paint`, transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: col(tint || P.water) }, hor: { value: col(P.skyHorizon) }, hi: { value: col(P.hi) }, amount: { value: 1 - reflect }, sparkle: { value: sparkle } }]),
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform vec3 tint, hor, hi; uniform float amount, sparkle, time; varying vec3 vW;
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(v.y, 0.0), 3.0);
        vec3 c = mix(tint, hor, fres * 0.6);
        float a = clamp(amount + (1.0 - fres) * 0.25, 0.0, 1.0);
        // 가로로 긴 반짝임 조각(그림 같은 물결 하이라이트)
        vec2 g = vec2(vW.x * 0.12, vW.z * 1.6);
        vec2 cell = floor(g); float r = hsh(cell);
        float lineV = smoothstep(0.5, 0.0, abs(fract(g.y) - 0.5) * 2.0 - 0.6);
        float on = step(0.86, r) * smoothstep(0.0, 0.25, fract(g.x)) * smoothstep(1.0, 0.7, fract(g.x)) * lineV;
        float pulse = 0.55 + 0.45 * sin(time * 2.2 + r * 40.0);
        c = mix(c, hi, on * pulse * sparkle);
        a = max(a, on * pulse * sparkle * 0.9);
        gl_FragColor = vec4(c, a);
        #include <fog_fragment>
      }`,
  });
  paint.uniforms.time = ctx.anime.uniforms.uAnimeTime;
  const top = new THREE.Mesh(geo.clone(), paint);
  top.rotation.x = -Math.PI / 2; top.position.y = 0.01; top.renderOrder = 1; top.name = `${id}_paint`;
  group.add(top);
  ctx.add(id, group, { upgrade: { outline: false, role: 'water' } });
  return group;
}

// ---------------------------------------------------------------- 보조
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** 그라데이션 정점색(높이에 따라 아래 어둡게) — 먼 산·건물 실루엣에 쓰면 그림 같은 깊이가 생긴다. */
export function verticalGradient(geometry, bottom = 0.75, topV = 1.05) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, p = geometry.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const u = (p.getY(i) - min.y) / Math.max(1e-6, max.y - min.y); const v = bottom + (topV - bottom) * u; c.push(v, v, v); }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geometry;
}
