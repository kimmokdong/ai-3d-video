// AI 3D Motion Director — Three.js 장면 런타임
// -----------------------------------------------------------------------------
// 장면 정의(scene.js)를 받아 결정적(deterministic) 3D 애니메이션을 만든다.
//  - 화면 상태는 renderAt(t) 의 순수 함수다. 브라우저 프레임 속도와 무관하다.
//  - 모든 오브젝트는 고유 id 로 등록되고, Blender 이전용 GLB + 채널(키프레임) 데이터로 내보낼 수 있다.
//  - 계약 세부: references/scene-contract.md
// URL 파라미터
//  ?t=2.5     그 시각에 고정       ?paused=1  0초에서 정지
//  ?clean=1   플레이어 UI 없음, 1920×1080 논리 스테이지를 창에 꽉 채움(캡처·렌더용)
//  ?layer=beauty|base|fx-add|fx-alpha|overlay   렌더 레이어(내보내기·합성용)
// -----------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { EASE } from './kit/ease.js';
import { visibilityMask } from './kit/visibility.js';
import { createAnimeState, convertSceneToAnime, updateAnime } from './kit/anime.js';

import { STYLES } from './kit/style.js';
export const VERSION = '1.8.0';
const ID_RE = /^[a-z][a-z0-9_]{0,47}$/;
const MATERIAL_PROPS = ['color', 'emissive', 'emissiveIntensity', 'opacity', 'roughness', 'metalness', 'transmission'];
const LAYERS = ['beauty', 'base', 'fx-add', 'fx-alpha', 'overlay'];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- 값 보간
function toValue(v, path) {
  if (typeof v === 'boolean') return { kind: 'bool', v };
  if (typeof v === 'number' && !isColorPath(path)) return { kind: 'num', v };
  if (isColorPath(path) || typeof v === 'string') {
    const c = new THREE.Color(v); // 문자열/hex 는 sRGB 로 해석되어 선형으로 저장된다
    return { kind: 'color', v: c };
  }
  if (Array.isArray(v)) return { kind: 'vec', v: v.slice() };
  throw new Error(`지원하지 않는 키프레임 값: ${JSON.stringify(v)} (${path})`);
}
function isColorPath(path) { return /(^|\.)(color|emissive)$/.test(path); }

function evalTrack(track, t) {
  const k = track.keys;
  if (t <= k[0].t) return k[0].val;
  const last = k[k.length - 1];
  if (t >= last.t) return last.val;
  let i = 1;
  while (i < k.length && k[i].t < t) i++;
  const a = k[i - 1], b = k[i];
  const span = b.t - a.t;
  const u = span <= 0 ? 1 : (t - a.t) / span;
  const e = (EASE[b.ease] || EASE.inOutCubic)(u);
  return mix(a.val, b.val, e);
}
function mix(a, b, e) {
  if (a.kind === 'bool') return e >= 1 ? b : a;
  if (a.kind === 'num') return { kind: 'num', v: a.v + (b.v - a.v) * e };
  if (a.kind === 'color') return { kind: 'color', v: a.v.clone().lerp(b.v, e) };
  return { kind: 'vec', v: a.v.map((x, i) => x + (b.v[i] - x) * e) };
}

// ---------------------------------------------------------------- 부트
export async function boot(def, options = {}) {
  const q = new URLSearchParams(location.search);
  const meta = normalizeMeta(def.meta || {});
  const subjects = new Set(meta.beats.flatMap(b => b.subjects || []));
  const clean = q.has('clean') || options.clean;
  let layer = LAYERS.includes(q.get('layer')) ? q.get('layer') : 'beauty';
  document.documentElement.classList.toggle('clean', !!clean);
  document.documentElement.dataset.layer = layer;

  // 스테이지
  const root = document.getElementById('app') || document.body;
  const stage = document.createElement('div');
  stage.className = 'd3-stage';
  const overlayRoot = document.createElement('div');
  overlayRoot.className = 'd3-overlay';
  overlayRoot.style.width = meta.width + 'px';
  overlayRoot.style.height = meta.height + 'px';
  root.appendChild(stage);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // 애니메이션 배경풍은 색면이 탁해지지 않게 중립 톤매핑(ACES 는 채도·색상을 바꾼다)
  renderer.toneMapping = meta.style === 'anime' ? THREE.NeutralToneMapping
    : meta.style === 'photoreal' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = meta.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.appendChild(renderer.domElement);
  stage.appendChild(overlayRoot);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(meta.background);
  // 카메라: 기본 원근. meta.camera === 'ortho' 면 직교(아이소메트릭) — 보이는 세로 높이(m) = orthoHeight(트랙 'height')
  const ortho = meta.camera === 'ortho';
  const camera = ortho ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000) : new THREE.PerspectiveCamera(meta.fov, meta.width / meta.height, 0.05, 2000);
  camera.name = 'camera';
  let orthoHeight = meta.orthoHeight;
  function applyOrtho() {
    if (!ortho) return;
    const h = orthoHeight / 2, w = h * meta.width / meta.height;
    camera.left = -w; camera.right = w; camera.top = h; camera.bottom = -h;
  }
  applyOrtho();
  const cameraTarget = new THREE.Vector3(0, 0, 0);

  // 피사계 심도(meta.dof = { fstop, maxblur }) — 원근 카메라 beauty 레이어에만. 흐림량은 Blender 카메라 조리개(f-stop)와 같은 렌즈 식으로 계산한다.
  // (base/fx/overlay 레이어와 비교 기준 프레임은 흐림 없이 그린다)
  let dof = null;
  // 합성 단계: 피사계 심도(meta.dof) · 애니메이션풍 마감(빛 번짐·확산·채도·색 나눔·비네트). beauty 레이어에만.
  const anime = meta.style === 'anime';
  if ((meta.dof && !ortho) || anime) {
    const [{ EffectComposer }, { RenderPass }, { BokehPass }, { OutputPass }, { UnrealBloomPass }, { ShaderPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/BokehPass.js'), import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/ShaderPass.js')]);
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    let bokeh = null;
    if (meta.dof && !ortho) { bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0, maxblur: meta.dof.maxblur }); composer.addPass(bokeh); }
    if (anime) {
      const A = meta.anime;
      const size = new THREE.Vector2(meta.width, meta.height);
      if (A.diffusion > 0) composer.addPass(new UnrealBloomPass(size, A.diffusion, 0.9, 0.55)); // 화면 전체의 옅은 확산(밝은 곳이 부드럽게 번짐)
      if (A.bloom > 0) composer.addPass(new UnrealBloomPass(size, A.bloom, 0.45, 0.92));       // 해·창문·등불의 빛 번짐
      composer.addPass(new ShaderPass({
        uniforms: { tDiffuse: { value: null }, sat: { value: A.saturation }, vig: { value: A.vignette }, aspect: { value: meta.width / meta.height },
          warm: { value: new THREE.Color(A.gradeWarm) }, cool: { value: new THREE.Color(A.gradeCool) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, vig, aspect; uniform vec3 warm, cool; varying vec2 vUv;
          void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
            c.rgb = max(vec3(0.0), mix(vec3(l), c.rgb, sat));
            c.rgb *= mix(cool, warm, smoothstep(0.05, 0.7, l));
            vec2 d = (vUv - 0.5) * vec2(aspect, 1.0); c.rgb *= 1.0 - smoothstep(0.55, 1.3, length(d)) * vig;
            gl_FragColor = c; }`,
      }));
    }
    composer.addPass(new OutputPass());
    dof = { composer, bokeh };
    renderer.info.autoReset = false;
  }

  // 레지스트리: id → 항목
  const registry = new Map();
  const tracks = [];
  const procedural = [];
  const warnings = [];
  const rng = mulberry32(meta.seed);

  function register(id, object, kind, opts = {}) {
    if (!ID_RE.test(id)) throw new Error(`id 는 영문 소문자로 시작하는 a-z0-9_ 48자 이내여야 합니다: "${id}"`);
    if (registry.has(id)) throw new Error(`중복 id: ${id}`);
    const entry = { id, object, kind, opts, important: !!opts.important, upgrade: opts.upgrade || null, label: opts.label || '' };
    registry.set(id, entry);
    if (object && object.isObject3D) {
      object.name = id;
      object.userData.director = { id, kind, upgrade: opts.upgrade || null, important: !!opts.important, label: opts.label || '' };
      const parent = opts.parent ? getObject(opts.parent) : scene;
      if (!object.parent && kind !== 'camera') parent.add(object);
      else if (opts.parent && object.parent !== parent) parent.add(object);
    }
    return object;
  }
  function getEntry(id) {
    const e = registry.get(id);
    if (!e) throw new Error(`등록되지 않은 id: ${id}`);
    return e;
  }
  function getObject(id) { return getEntry(id).object; }

  register('camera', camera, 'camera', { important: false });

  const ctx = {
    THREE, scene, camera, renderer, meta, rng, params: Object.fromEntries(q.entries()),
    /** 오브젝트(메시·그룹) 등록. opts: { parent, important, upgrade:{material, subdivide, bevel, ...}, label } */
    add: (id, object, opts) => register(id, object, object.isLight ? 'light' : 'object', opts),
    /** 조명 등록. DirectionalLight/SpotLight 의 target 은 자동으로 장면에 추가된다. */
    light: (id, light, opts = {}) => {
      register(id, light, 'light', opts);
      if (light.target && !light.target.parent) { light.target.name = id + '_target'; light.target.userData.export = false; scene.add(light.target); }
      return light;
    },
    /** 효과 등록. opts.mode: 'composite'(Three 렌더를 합성, 기본) | 'transfer'(일반 오브젝트처럼 Blender 로 이전) | 'recreate'(Blender 레시피로 재현)
     *  opts.blend: 'add' | 'normal', opts.recipe: Blender 재현 레시피 이름 */
    fx: (id, object, opts = {}) => {
      const o = { mode: 'composite', blend: 'add', ...opts };
      register(id, object, o.mode === 'transfer' ? 'object' : 'fx', o);
      return object;
    },
    /** HTML 오버레이(글자·라벨). opts: { html, x, y, anchor:'objectId', offset:[x,y,z], className, style } */
    overlay: (id, opts = {}) => {
      const el = document.createElement('div');
      el.className = 'd3-ov ' + (opts.className || 'ov-label');
      el.innerHTML = opts.html || '';
      if (opts.style) Object.assign(el.style, opts.style);
      overlayRoot.appendChild(el);
      const state = { x: opts.x ?? meta.width / 2, y: opts.y ?? meta.height / 2, opacity: opts.opacity ?? 1, scale: 1, visible: true };
      register(id, null, 'overlay', { ...opts, el, state });
      return el;
    },
    /** 매 프레임 호출되는 절차적 애니메이션. fn(t, ctx) 는 t 의 순수 함수여야 한다. */
    procedural: (fn) => procedural.push(fn),
    get: getObject,
    target: cameraTarget,
    warn: (msg) => warnings.push(msg),
    // 단일 HTML에서는 포장된 리소스를, 편집 중에는 원래 URL을 쓴다.
    assetURL: url => THREE.DefaultLoadingManager.resolveURL(url),
    loadGLB: async (url) => (await new GLTFLoader().loadAsync(url)).scene,
    textureLoader: new THREE.TextureLoader(),
  };

  // 타임라인 DSL
  const tl = {
    /** keys: [[t, value, ease?], ...] — ease 는 직전 키에서 이 키로 갈 때 쓰는 이징(기본 inOutCubic) */
    key(id, path, keys) {
      const entry = getEntry(id);
      if (!Array.isArray(keys) || !keys.length) throw new Error(`${id}.${path}: 키가 비었습니다.`);
      const norm = keys.map((k) => {
        const [t, v, ease] = k;
        if (!Number.isFinite(t)) throw new Error(`${id}.${path}: 시간 값이 숫자가 아닙니다.`);
        if (ease && !EASE[ease]) throw new Error(`${id}.${path}: 알 수 없는 이징 "${ease}"`);
        return { t, val: toValue(v, path), ease: ease || (typeof v === 'boolean' ? 'step' : 'inOutCubic') };
      }).sort((a, b) => a.t - b.t);
      tracks.push({ id, path, entry, keys: norm });
      if (path === 'opacity' || path.startsWith('material.')) entry.ownMaterials = true;
      return tl;
    },
    camera({ position, target, fov, focus, height } = {}) {
      if (position) tl.key('camera', 'position', position);
      if (target) tl.key('camera', 'target', target);
      if (fov) tl.key('camera', 'fov', fov);
      if (focus) tl.key('camera', 'focus', focus);
      if (height) { if (!ortho) throw new Error("camera height 트랙은 직교 카메라(meta.camera:'ortho')에서만 씁니다."); tl.key('camera', 'height', height); }
      return tl;
    },
  };

  if (anime) ctx.anime = createAnimeState(meta);
  await def.build(ctx);
  if (meta.style === 'toon') applyToon();
  if (anime) applyAnime();
  if (def.timeline) def.timeline(tl, ctx);
  if (def.update) procedural.push(def.update);

  // 재질 분리: 재질 트랙이 있는 오브젝트는 다른 오브젝트와 재질을 공유하지 않게 복제한다.
  for (const entry of registry.values()) {
    if (!entry.ownMaterials || !entry.object) continue;
    entry.object.traverse((o) => {
      if (!o.isMesh) return;
      const clone = (m) => { const c = m.clone(); c.name = `${m.name || 'mat'}_${entry.id}`; c.transparent = c.transparent || tracks.some((tr) => tr.entry === entry && tr.path === 'opacity'); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
    });
  }
  nameEverything();

  const scenes = normalizeScenes(def.scenes, meta.duration);

  // -------------------------------------------------------------- 상태 적용
  const _v = new THREE.Vector3();
  let camFocus = null;
  function applyTrack(tr, val) {
    const { entry, path } = tr;
    const v = val.v;
    if (entry.kind === 'overlay') { entry.opts.state[path] = v; return; }
    const o = entry.object;
    if (entry.kind === 'camera') {
      if (path === 'target') { cameraTarget.fromArray(v); return; }
      if (path === 'fov') { if (!ortho) camera.fov = v; return; }
      if (path === 'focus') { camFocus = v; return; }
      if (path === 'height') { orthoHeight = Math.max(0.01, v); return; }
    }
    if (entry.kind === 'light' && path === 'target' && o.target) { o.target.position.fromArray(v); return; }
    switch (path) {
      case 'position': o.position.fromArray(v); return;
      case 'rotation': o.rotation.set(v[0], v[1], v[2]); return;
      case 'scale': typeof v === 'number' ? o.scale.setScalar(Math.max(v, 1e-5)) : o.scale.fromArray(v.map((x) => Math.max(x, 1e-5))); return;
      case 'visible': o.visible = v; return;
      case 'intensity': o.intensity = v; return;
      case 'color': o.color.copy(v); return;
      case 'opacity': forMaterials(o, (m) => { m.opacity = v; m.transparent = true; m.depthWrite = v > 0.98; }); return;
      default:
        if (path.startsWith('material.')) {
          const p = path.slice(9);
          forMaterials(o, (m) => { if (m[p] && m[p].isColor) m[p].copy(v); else m[p] = v; });
          return;
        }
        // 임의 속성 경로 (예: 'userData.wave')
        setPath(o, path, v);
    }
  }

  function renderAt(t, { draw = true } = {}) {
    const time = Math.min(Math.max(t, 0), meta.duration);
    camFocus = null;
    // 레이어 처리로 바꿔 둔 재질·가시성을 먼저 원복해야 트랙이 원래 재질에 적용된다.
    for (const [mesh, mat] of swapped) mesh.material = mat;
    swapped.clear();
    for (const [o, v] of forcedHidden) o.visible = v;
    forcedHidden.clear();
    for (const tr of tracks) applyTrack(tr, evalTrack(tr, time));
    for (const fn of procedural) fn(time, ctx);
    camera.lookAt(cameraTarget);
    applyOrtho();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true); // 카메라는 장면 그래프 밖이라 직접 갱신해야 베이크 값이 한 프레임 늦지 않는다
    scene.updateMatrixWorld(true);
    applyLayer();
    if (draw) {
      if (dof && layer === 'beauty') renderComposed();
      else renderer.render(scene, camera);
      drawOverlays();
    }
    state.time = time;
    return time;
  }

  function forMaterials(o, fn) {
    o.traverse((m) => { if (m.isMesh || m.isPoints || m.isSprite) (Array.isArray(m.material) ? m.material : [m.material]).forEach(fn); });
  }

  // -------------------------------------------------------------- 피사계 심도
  function renderComposed() {
    if (dof.bokeh) setBokeh();
    renderer.info.reset(); // 합성 단계마다 자동 초기화되면 마지막 화면 사각형만 세게 된다 → 한 프레임 전체를 센다
    dof.composer.render();
  }
  function setBokeh() {
    // 렌즈: 세로 센서 24mm 기준 초점거리 f(m), 초점 거리 s(m), 조리개 N.
    // 착란원(센서 위) c = f²·|d−s| / (N·(s−f)·d). BokehShader 의 x 방향 최대 오프셋 = 0.4·aperture·|d−s| (화면 폭 비율)
    // → c/2 ÷ 센서 폭 과 같게: aperture = f² / (N·(s−f)·s) / (0.8·센서 폭)
    const sensor = (meta.photo?.sensorHeightMm ?? 24) * .001;
    const f = (sensor / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const s = Math.max(f * 1.5, camFocus ?? camera.position.distanceTo(cameraTarget));
    const sensorW = sensor * meta.width / meta.height;
    const u = dof.bokeh.uniforms;
    u.focus.value = s;
    u.aperture.value = (f * f) / (meta.dof.fstop * (s - f) * s) / (0.8 * sensorW);
    u.maxblur.value = meta.dof.maxblur;
  }

  // -------------------------------------------------------------- 애니메이션풍(toon)
  // 재질 → MeshToonMaterial(3단 음영), 외곽선 = 바깥으로 부풀린 뒤집힌 껍질(내보내기 제외 — Blender 는 Solidify 외곽선으로 재현)
  function applyToon() {
    const ramp = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 185, 185, 185, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.generateMipmaps = false; ramp.needsUpdate = true;
    const conv = new Map();
    const toToon = (m) => {
      if (!m || !m.isMeshStandardMaterial || m.userData.noToon || (m.transmission || 0) > 0.05) return m;
      if (conv.has(m)) return conv.get(m);
      const t = new THREE.MeshToonMaterial({ color: m.color.clone(), emissive: m.emissive.clone(), emissiveIntensity: m.emissiveIntensity, map: m.map, emissiveMap: m.emissiveMap, vertexColors: m.vertexColors, alphaMap: m.alphaMap, alphaTest: m.alphaTest,
        transparent: m.transparent, opacity: m.opacity, side: m.side, gradientMap: ramp, name: m.name, depthWrite: m.depthWrite });
      t.userData = { ...m.userData };
      conv.set(m, t);
      return t;
    };
    addOutlines((e) => e.upgrade?.outline !== false && e.upgrade?.role !== 'ground', meta.toon.outline, meta.toon.outlineColor,
      (o) => { o.material = Array.isArray(o.material) ? o.material.map(toToon) : toToon(o.material); });
  }

  // 외곽선 = 바깥으로 부풀린 뒤집힌 껍질. pick(entry) 로 고른 등록 물체에만. prep(mesh) 는 껍질을 만들기 전에 할 일(재질 변환 등)
  function addOutlines(pick, width, color, prep = () => {}) {
    const ink = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, name: 'toon_outline' });
    const hull = new Map();
    for (const e of registry.values()) {
      if (e.kind !== 'object' || !e.object || !pick(e)) continue;
      e.object.updateMatrixWorld(true);
      e.object.traverse((o) => {
        if (!o.isMesh || o.userData.outline === false || o.userData.export === false || o.userData.hasOutline) return;
        o.userData.hasOutline = true;
        prep(o);
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (mats.some((m) => m.transparent && m.opacity < 0.99)) return;
        let g = hull.get(o.geometry);
        if (!g) {
          const base = new THREE.BufferGeometry();
          base.setAttribute('position', o.geometry.getAttribute('position'));
          if (o.geometry.index) base.setIndex(o.geometry.index);
          g = mergeVertices(base, 1e-4);
          g.computeVertexNormals();
          hull.set(o.geometry, g);
        }
        const sc = o.getWorldScale(new THREE.Vector3());
        const w = width / Math.max(1e-4, (Math.abs(sc.x) + Math.abs(sc.y) + Math.abs(sc.z)) / 3);
        const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
        const shell = new THREE.BufferGeometry();
        const arr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) for (let k = 0; k < 3; k++) arr[i * 3 + k] = pos.array[i * 3 + k] + nor.array[i * 3 + k] * w;
        shell.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        if (g.index) shell.setIndex(g.index);
        o.userData.outlineLocal = +w.toFixed(6); // Blender Solidify 두께(로컬 단위) — manifest.toonOutline 으로 전달
        const m = new THREE.Mesh(shell, ink);
        m.userData.export = false; m.userData.outline = false; m.castShadow = false; m.receiveShadow = false;
        m.name = 'toon_ol'; m.raycast = () => {};
        o.add(m);
      });
    }
  }

  // -------------------------------------------------------------- 애니메이션 배경풍(anime)
  // 재질 → 2단 칠(kit/anime.js animeMaterial). 선은 meta.anime.outline > 0 일 때 upgrade.outline:true 인 물체에만(배경화는 대부분 선이 없다).
  function applyAnime() {
    const st = ctx.anime;
    if (!st.key) { // animeSky 를 안 쓴 장면: 가장 밝은 주광을 그림자 판정 기준으로
      let best = null;
      scene.traverse((o) => { if (o.isDirectionalLight && (!best || o.intensity > best.intensity)) best = o; });
      st.key = best;
    }
    convertSceneToAnime(st, scene);
    if (meta.anime.outline > 0) addOutlines((e) => e.upgrade?.outline === true, meta.anime.outline, meta.anime.outlineColor);
    procedural.unshift((t) => updateAnime(st, t));
  }

  // -------------------------------------------------------------- 레이어
  const holdout = new THREE.MeshBasicMaterial({ colorWrite: false });
  const swapped = new Map();
  const forcedHidden = new Map();
  const hide = (o) => { if (!forcedHidden.has(o)) forcedHidden.set(o, o.visible); o.visible = false; };
  let appliedLayer = 'beauty';
  const sceneBackground = scene.background;
  function fxEntries() { return [...registry.values()].filter((e) => e.kind === 'fx'); }
  function applyLayer() {
    if (appliedLayer !== layer) { appliedLayer = layer; document.documentElement.dataset.layer = layer; }
    const fxSet = new Set(fxEntries().map((e) => e.object));
    const inFx = (o) => { for (let p = o; p; p = p.parent) if (fxSet.has(p)) return p; return null; };
    if (layer === 'beauty') { scene.background = sceneBackground; renderer.setClearColor(0x000000, 1); renderer.domElement.style.visibility = 'visible'; return; }
    if (layer === 'overlay') { renderer.domElement.style.visibility = 'hidden'; return; }
    renderer.domElement.style.visibility = 'visible';
    if (layer === 'base') {
      scene.background = sceneBackground;
      for (const e of fxEntries()) if (e.opts.mode === 'composite' || e.opts.mode === 'recreate') hide(e.object);
      return;
    }
    // fx-add: 검은 배경 위 가산 합성용, fx-alpha: 투명 배경 일반 합성용
    const want = layer === 'fx-add' ? 'add' : 'normal';
    scene.background = layer === 'fx-add' ? new THREE.Color(0x000000) : null;
    renderer.setClearColor(0x000000, layer === 'fx-add' ? 1 : 0);
    for (const e of fxEntries()) {
      if (e.opts.mode !== 'composite' || (e.opts.blend || 'add') !== want) hide(e.object);
    }
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      if (inFx(o)) return;
      if (!swapped.has(o)) { swapped.set(o, o.material); }
      o.material = o.isMesh ? holdout : holdoutFor(o);
    });
  }
  const holdoutOther = new THREE.PointsMaterial({ colorWrite: false });
  function holdoutFor(o) { return o.isPoints ? holdoutOther : holdout; }

  // -------------------------------------------------------------- 오버레이
  const _p = new THREE.Vector3();
  function overlayPosition(entry) {
    const s = entry.opts.state;
    if (entry.opts.anchor) {
      const obj = getObject(entry.opts.anchor);
      const off = entry.opts.offset || [0, 0, 0];
      _p.set(off[0], off[1], off[2]);
      obj.localToWorld(_p);
      _p.project(camera);
      return { x: (_p.x * 0.5 + 0.5) * meta.width + (s.dx || 0), y: (-_p.y * 0.5 + 0.5) * meta.height + (s.dy || 0), behind: _p.z > 1 };
    }
    return { x: s.x + (s.dx || 0), y: s.y + (s.dy || 0), behind: false };
  }
  function drawOverlays() {
    for (const e of registry.values()) {
      if (e.kind !== 'overlay') continue;
      const s = e.opts.state;
      const pos = overlayPosition(e);
      const hidden = s.visible === false || s.opacity <= 0.001 || pos.behind || layer === 'base' || layer.startsWith('fx');
      e.opts.el.style.display = hidden ? 'none' : '';
      e.opts.el.style.opacity = String(s.opacity);
      e.opts.el.style.transform = `translate(${pos.x}px, ${pos.y}px) translate(-50%, -50%) scale(${s.scale})`;
    }
  }

  // -------------------------------------------------------------- 크기
  function resize() {
    const bar = clean ? 0 : (document.querySelector('.d3-bar')?.offsetHeight || 0);
    const W = window.innerWidth, H = Math.max(1, window.innerHeight - bar);
    const s = Math.min(W / meta.width, H / meta.height);
    const w = Math.round(meta.width * s), h = Math.round(meta.height * s);
    stage.style.width = w + 'px'; stage.style.height = h + 'px';
    stage.style.left = Math.round((W - w) / 2) + 'px'; stage.style.top = Math.round((H - h) / 2) + 'px';
    const dpr = clean ? (window.devicePixelRatio || 1) : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    if (dof) { dof.composer.setPixelRatio(dpr); dof.composer.setSize(w, h); }
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    overlayRoot.style.transform = `scale(${s})`;
    camera.aspect = meta.width / meta.height;
    renderAt(state.time);
  }

  // -------------------------------------------------------------- 내보내기
  function nameEverything() {
    // 모든 노드·재질 이름을 고유하게 만든다(GLB 노드 이름 = Blender 오브젝트 이름 = 채널 키).
    const used = new Set();
    for (const e of registry.values()) if (e.object) used.add(e.object.name);
    const matNames = new Map();
    const usedMat = new Set();
    for (const e of registry.values()) {
      if (!e.object || e.kind === 'camera') continue;
      let k = 0;
      e.object.traverse((o) => {
        if (o !== e.object && isRegistered(o)) { /* 따로 등록된 하위 오브젝트 */ }
        else if (o !== e.object && (!o.name || used.has(o.name))) {
          let name;
          do { name = `${e.id}__${o.name ? o.name.replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 16) + '_' : 'n'}${k++}`; } while (used.has(name));
          o.name = name; used.add(name);
        } else used.add(o.name);
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of mats) {
          if (matNames.has(m.uuid)) continue;
          let base = (m.name || `m_${e.id}`).replace(/[^A-Za-z0-9_\-]/g, '_').slice(0, 56);
          let name = base, n = 2;
          while (usedMat.has(name)) name = `${base}_${n++}`;
          m.name = name; usedMat.add(name); matNames.set(m.uuid, name);
        }
      });
    }
  }
  function isRegistered(o) { const d = o.userData.director; return d && registry.get(d.id)?.object === o; }

  function exportRoots() {
    // GLB 에 넣을 것: 일반 오브젝트(조명·카메라·합성용 효과·도우미 제외)
    const skip = new Set();
    for (const e of registry.values()) {
      if (e.kind === 'light' || e.kind === 'camera' || e.kind === 'overlay') { if (e.object) skip.add(e.object); }
      if (e.kind === 'fx' && e.opts.mode !== 'transfer') skip.add(e.object);
      if (e.opts.export === false && e.object) skip.add(e.object);
    }
    scene.traverse((o) => { if (o.isLight || o.userData.export === false) skip.add(o); });
    return skip;
  }

  async function exportGLB() {
    const t0 = state.time;
    renderAt(0, { draw: false });
    const skip = exportRoots();
    // onlyVisible 로 제외할 것만 숨기고, 나머지는 모두 보이게 한 뒤 내보낸다(가시성은 채널로 이전).
    const saved = [];
    scene.traverse((o) => { saved.push([o, o.visible]); o.visible = !skip.has(o); });
    // 미리보기용 표면 노멀맵(kit/form.js surface)은 내보내지 않는다 — Blender 가 같은 레시피로 완전한 디테일을 만든다
    const strip = [];
    scene.traverse((o) => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.normalMap?.userData?.previewDetail) { strip.push([m, m.normalMap]); m.normalMap = null; } });
    // anime: 2단 칠(MeshToonMaterial)은 Blender 로 옮기지 않는다 — 원래(사실풍) 재질을 내보내고 Blender 가 실사 업그레이드 + 애니 마감(ai3d_shinkai)을 한다
    const unconv = animeOriginals();
    const swappedBack = [];
    if (unconv.size) scene.traverse((o) => { if (!o.isMesh || !o.material) return; const arr = Array.isArray(o.material); const ms = arr ? o.material : [o.material];
      if (ms.some((m) => unconv.has(m))) { swappedBack.push([o, o.material]); const back = ms.map((m) => unconv.get(m) || m); o.material = arr ? back : back[0]; } });
    const exporter = new GLTFExporter();
    const glb = await exporter.parseAsync(scene, { binary: true, onlyVisible: true, embedImages: true, maxTextureSize: 4096, includeCustomExtensions: false });
    for (const [o, v] of saved) o.visible = v;
    for (const [m, t] of strip) m.normalMap = t;
    for (const [o, m] of swappedBack) o.material = m;
    renderAt(t0);
    return new Uint8Array(glb);
  }

  function exportNodes() {
    const skip = exportRoots();
    const nodes = [];
    const walk = (o, parentName) => {
      if (skip.has(o)) return;
      if (o !== scene) nodes.push({ name: o.name, parent: parentName, object: o });
      for (const c of o.children) walk(c, o === scene ? null : o.name);
    };
    walk(scene, null);
    return nodes;
  }

  function animeOriginals() { // 변환된 애니 재질 → 원래 재질
    const r = new Map();
    if (ctx.anime?.materials) for (const [orig, conv] of ctx.anime.materials) r.set(conv, orig);
    return r;
  }

  function allMaterials() {
    const unconv = animeOriginals();
    const set = new Map();
    for (const n of exportNodes()) {
      const o = n.object;
      if (!o.material) continue;
      for (const m0 of Array.isArray(o.material) ? o.material : [o.material]) { const m = unconv.get(m0) || m0; set.set(m.name, m); }
    }
    return set;
  }

  function materialSnapshot(m) {
    const r = {};
    for (const p of MATERIAL_PROPS) {
      if (m[p] === undefined) continue;
      r[p] = m[p] && m[p].isColor ? [m[p].r, m[p].g, m[p].b] : m[p];
    }
    return r;
  }

  /** 프레임 단위 상태 샘플링(애니메이션 베이킹). 결과는 export/channels.json 이 된다. */
  function bake(fps = meta.fps, { reviewOnly = false } = {}) {
    const t0 = state.time;
    const frames = Math.round(meta.duration * fps);
    // 미리보기 검사는 카메라와 대상만 필요하다. 큰 장면에서 모든 채널을 메모리에 쌓지 않는다.
    const nodes = reviewOnly ? [] : exportNodes();
    const materials = reviewOnly ? [] : allMaterials();
    const out = { fps, frames, duration: meta.duration, nodes: {}, materials: {}, camera: { type: ortho ? 'ortho' : 'perspective', matrixWorld: [], fov: [], near: camera.near, far: camera.far, focus: [], orthoHeight: [], fstop: dof?.bokeh ? meta.dof.fstop : null }, lights: {}, projections: {} };
    for (const n of nodes) out.nodes[n.name] = { parent: n.parent, loc: [], quat: [], scale: [], vis: [] };
    for (const [name] of materials) out.materials[name] = {};
    const lights = reviewOnly ? [] : [...registry.values()].filter((e) => e.kind === 'light');
    for (const e of lights) out.lights[e.id] = { type: e.object.type, pos: [], dir: [], color: [], intensity: [], extra: {} };
    const tracked = [...registry.values()].filter((e) => e.kind === 'object' && e.object && (e.important || e.opts.track || subjects.has(e.id)));
    for (const e of tracked) out.projections[e.id] = [];
    const prevQuat = new Map();
    const box = new THREE.Box3();
    for (let i = 0; i < frames; i++) {
      renderAt(i / fps, { draw: false });
      for (const n of nodes) {
        const o = n.object, rec = out.nodes[n.name];
        rec.loc.push(o.position.x, o.position.y, o.position.z);
        const q = o.quaternion.clone();
        const pq = prevQuat.get(n.name);
        if (pq && pq.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); // 부호 연속성
        prevQuat.set(n.name, q);
        rec.quat.push(q.w, q.x, q.y, q.z);
        rec.scale.push(o.scale.x, o.scale.y, o.scale.z);
        rec.vis.push(effectiveVisible(o) ? 1 : 0);
      }
      for (const [name, m] of materials) {
        const snap = materialSnapshot(m);
        const rec = out.materials[name];
        for (const [p, v] of Object.entries(snap)) (rec[p] ||= []).push(v);
      }
      out.camera.matrixWorld.push(...camera.matrixWorld.elements);
      out.camera.fov.push(ortho ? 0 : camera.fov);
      out.camera.orthoHeight.push(ortho ? orthoHeight : 0);
      out.camera.focus.push(camFocus ?? camera.position.distanceTo(cameraTarget));
      for (const e of lights) {
        const l = e.object, rec = out.lights[e.id];
        l.getWorldPosition(_v); rec.pos.push(_v.x, _v.y, _v.z);
        if (l.target) { const tp = new THREE.Vector3(); l.target.getWorldPosition(tp); const d = tp.sub(_v).normalize(); rec.dir.push(d.x, d.y, d.z); }
        rec.color.push(l.color.r, l.color.g, l.color.b);
        rec.intensity.push(l.visible ? l.intensity : 0);
        if (l.isSpotLight) { (rec.extra.angle ||= []).push(l.angle); (rec.extra.penumbra ||= []).push(l.penumbra); }
        if (l.isHemisphereLight) { (rec.extra.groundColor ||= []).push(l.groundColor.r, l.groundColor.g, l.groundColor.b); }
        if (l.isRectAreaLight) { rec.extra.width = l.width; rec.extra.height = l.height; (rec.extra.quat ||= []).push(...l.getWorldQuaternion(new THREE.Quaternion()).toArray()); }
        if (l.isPointLight || l.isSpotLight) { rec.extra.distance = l.distance; rec.extra.decay = l.decay; }
      }
      for (const e of tracked) out.projections[e.id].push(projectBox(e.object, box));
    }
    // 상수 채널 압축
    for (const rec of Object.values(out.nodes)) compress(rec, ['loc', 'quat', 'scale', 'vis'], { loc: 3, quat: 4, scale: 3, vis: 1 });
    for (const rec of Object.values(out.materials)) for (const p of Object.keys(rec)) rec[p] = constOrList(rec[p]);
    for (const rec of Object.values(out.lights)) compress(rec, ['pos', 'dir', 'color', 'intensity'], { pos: 3, dir: 3, color: 3, intensity: 1 });
    out.camera.fov = constOrList(out.camera.fov);
    out.camera.focus = constOrList(out.camera.focus);
    out.camera.orthoHeight = constOrList(out.camera.orthoHeight);
    renderAt(t0);
    return out;
  }
  function effectiveVisible(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
  function compress(rec, keys, widths) {
    for (const k of keys) {
      const arr = rec[k], w = widths[k];
      if (!arr || !arr.length) { delete rec[k]; continue; }
      let same = true;
      for (let i = w; i < arr.length && same; i++) if (Math.abs(arr[i] - arr[i % w]) > 1e-7) same = false;
      rec[k] = same ? { const: arr.slice(0, w) } : arr.map((x) => +x.toFixed(6));
    }
  }
  function constOrList(list) {
    const s = JSON.stringify(list[0]);
    return list.every((x) => JSON.stringify(x) === s) ? { const: list[0] } : list;
  }
  function projectBox(obj, box) {
    if (!effectiveVisible(obj)) return null;
    box.setFromObject(obj, true);
    if (box.isEmpty()) return null;
    const pts = [];
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      pts.push([(_v.x * 0.5 + 0.5) * meta.width, (-_v.y * 0.5 + 0.5) * meta.height, _v.z]);
    }
    const c = box.getCenter(new THREE.Vector3()).project(camera);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { cx: +((c.x * 0.5 + 0.5) * meta.width).toFixed(2), cy: +((-c.y * 0.5 + 0.5) * meta.height).toFixed(2), behind: c.z > 1,
      x0: +Math.min(...xs).toFixed(1), y0: +Math.min(...ys).toFixed(1), x1: +Math.max(...xs).toFixed(1), y1: +Math.max(...ys).toFixed(1) };
  }

  /** 반사 환경(ctx.envScene)을 Blender 월드 좌표계의 등장방형(equirect) 선형 HDR 로 굽는다. 결과: { width, height, data(Float32 RGBA, 위쪽 행부터) } */
  function exportEnvironment(width = 1024) {
    if (!ctx.envScene) return null;
    const height = width / 2;
    const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(0.05, 100, cubeRT);
    cc.update(renderer, ctx.envScene);
    const rt = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType });
    const material = new THREE.ShaderMaterial({
      uniforms: { cube: { value: cubeRT.texture } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // Blender 등장방형: u=0.5-atan2(y,x)/2pi, v=0.5+elevation/pi (Z-up). Blender 방향 -> Three 방향 (x, z, -y)
      fragmentShader: `uniform samplerCube cube; varying vec2 vUv;
        void main(){ float az = (0.5 - vUv.x) * 6.28318530718; float el = (vUv.y - 0.5) * 3.14159265359;
          vec3 b = vec3(cos(az) * cos(el), sin(az) * cos(el), sin(el));
          gl_FragColor = vec4(textureCube(cube, vec3(b.x, b.z, -b.y)).rgb, 1.0); }`,
      depthTest: false, depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    const sc = new THREE.Scene(); sc.add(quad);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(sc, new THREE.Camera());
    const raw = new Float32Array(width * height * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, width, height, raw);
    renderer.setRenderTarget(prev);
    const data = new Float32Array(width * height * 4);
    for (let y = 0; y < height; y++) data.set(raw.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    cubeRT.dispose(); rt.dispose(); material.dispose();
    return { width, height, data, intensity: scene.environmentIntensity ?? 1 };
  }

  /** 장면 설명서(manifest.json). Blender 업그레이드 모듈이 읽는다. */
  function manifest() {
    renderAt(0, { draw: false });
    const objects = [];
    for (const e of registry.values()) {
      if (e.kind === 'camera' || e.kind === 'overlay' || e.kind === 'light') continue;
      const o = e.object;
      const mats = new Set();
      o.traverse((m) => { if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x.name)); });
      objects.push({ id: e.id, kind: e.kind, type: o.type, parent: o.parent && o.parent !== scene ? o.parent.name : null, important: e.important, track: !!e.opts.track || subjects.has(e.id), label: e.label,
        upgrade: e.upgrade, materials: [...mats], fx: e.kind === 'fx' ? { mode: e.opts.mode, blend: e.opts.blend, recipe: e.opts.recipe || null, params: e.opts.params || null } : null,
        customShader: o.userData.export !== false && hasCustomShader(o) });
    }
    const materials = {};
    for (const [name, m] of allMaterials()) {
      materials[name] = { type: m.type, ...materialSnapshot(m), transparent: m.transparent, side: m.side, map: !!m.map, normalMap: !!m.normalMap && !m.normalMap.userData?.previewDetail, previewDetail: !!m.normalMap?.userData?.previewDetail, ior: m.ior, thickness: m.thickness, clearcoat: m.clearcoat, upgrade: m.userData.upgrade || null };
    }
    const lights = [...registry.values()].filter((e) => e.kind === 'light').map((e) => ({ id: e.id, type: e.object.type, castShadow: !!e.object.castShadow, upgrade: e.upgrade }));
    const overlays = [...registry.values()].filter((e) => e.kind === 'overlay').map((e) => ({ id: e.id, anchor: e.opts.anchor || null, text: e.opts.el.textContent }));
    const fx = objects.filter((o) => o.kind === 'fx');
    const toonOutline = {};
    if (meta.style === 'toon') scene.traverse((o) => { if (o.isMesh && o.userData.outlineLocal) toonOutline[o.name] = o.userData.outlineLocal; });
    if (!anime) for (const o of objects) if (o.customShader) warnings.push(`${o.id}: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요.`);
    return {
      format: 'ai3d-director/1', runtime: VERSION, title: meta.title, duration: meta.duration, fps: meta.fps,
      frames: Math.round(meta.duration * meta.fps), width: meta.width, height: meta.height, coordinate: 'three-y-up', unit: 'meter',
      look: { ...meta.look, style: meta.style }, style: meta.style, camera: { sensorHeightMm: meta.photo?.sensorHeightMm ?? 24, type: ortho ? 'ortho' : 'perspective', orthoHeight: ortho ? meta.orthoHeight : null }, dof: dof?.bokeh ? { ...meta.dof } : null, toon: meta.style === 'toon' ? { ...meta.toon } : null, toonOutline, anime: anime ? { time: meta.anime.time, brush: meta.anime.brush ?? 0.7, grass: meta.anime.blenderGrass !== false, mist: meta.anime.mist || null, glow: meta.anime.glow ?? null } : null, form: { ...meta.form }, background: sceneBackground && sceneBackground.isColor ? '#' + sceneBackground.getHexString() : meta.background, exposure: meta.exposure, toneMapping: meta.style === 'photoreal' ? 'AgX' : anime ? 'Neutral' : 'ACESFilmic',
      fog: scene.fog ? { type: scene.fog.isFogExp2 ? 'exp2' : 'linear', color: '#' + scene.fog.color.getHexString(), near: scene.fog.near, far: scene.fog.far, density: scene.fog.density } : null,
      scenes, beats: meta.beats, objects, materials, lights, overlays, fx: fx.map((o) => o.id),
      layers: { fxAdd: fxEntries().some((e) => e.opts.mode === 'composite' && (e.opts.blend || 'add') === 'add'), fxAlpha: fxEntries().some((e) => e.opts.mode === 'composite' && e.opts.blend === 'normal'), overlay: overlays.length > 0 },
      warnings: [...new Set(warnings)],
    };
  }
  function hasCustomShader(o) {
    let found = false;
    o.traverse((m) => { if (!m.material) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (x.isShaderMaterial || (x.onBeforeCompile && x.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)) found = true; });
    return found;
  }

  // -------------------------------------------------------------- 스타일 사각지대 검사(references/verification.md §스타일 사각지대)
  // 형태 처리(카툰 계단 음영·외곽선 / 실사 풍화·반사 / 애니 색 마감)는 '빛을 받는 표면의 모양·재질 값'에만 작용한다.
  // 스스로 빛나는 그림(간판·실내 그림), 빛을 안 받는 재질(하늘 돔·선·점), 그려 넣은 질감은 세 형태가 같은 이미지를 그대로 쓴다 →
  // 화면에서 그런 요소가 밝고 넓으면 형태를 바꿔도 인상이 같다(2026-11-19 rain-neon: 가게 안 그림·간판). 설계자가 형태별로 따로 만든 것은
  // material.userData.styleAware = true 로 표시한다.
  function styleBlindReason(m) {
    if (!m || m.userData?.styleAware) return null;
    if (m.isShaderMaterial && !m.userData?.animeConverted) return 'unlit-shader';
    if (m.isMeshBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial) return 'unlit';
    if (m.emissiveMap) return 'self-lit-picture';
    if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) / 3 * (m.emissiveIntensity ?? 1) > 0.35) return 'self-lit';
    if (m.map && (m.map.isCanvasTexture || m.map.image)) return 'picture';
    return null;
  }
  function styleAudit(t, w = 480, { image = false } = {}) {
    const h = Math.round(w * meta.height / meta.width);
    renderAt(t, { draw: false });
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType });
    const hidden = [];
    scene.traverse((o) => { if (o.visible && (o.userData.export === false || o.userData.outline === false && o.isMesh && o.material?.side === THREE.BackSide)) { hidden.push(o); o.visible = false; } });
    for (const e of registry.values()) if (e.kind === 'fx' && e.object.visible) { hidden.push(e.object); e.object.visible = false; }
    const read = () => { const px = new Uint8Array(w * h * 4); renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(null); return px; };
    const tm = renderer.toneMapping; const lum0 = read();
    const ids = new Map(), swapped = [], list = [{ name: null }];
    // Blender 가 통째로 바꾸는 물체는 사각지대가 아니다: anime 의 하늘(role sky·grass-blades → Blender 하늘·실제 풀, ai3d_shinkai)
    const replaced = new Set();
    if (meta.style === 'anime') for (const e of registry.values()) if (['sky', 'grass-blades'].includes(e.upgrade?.role) && e.object?.isObject3D) e.object.traverse((x) => replaced.add(x));
    scene.traverse((o) => {
      if (!o.material || !o.visible) return;
      const one = (m) => { const r = replaced.has(o) ? null : styleBlindReason(m); if (!r) return new THREE.MeshBasicMaterial({ color: 0x000000, side: m.side }); if (!ids.has(m)) { ids.set(m, list.length); list.push({ name: m.name || m.type, reason: r }); } const k = ids.get(m); return new THREE.MeshBasicMaterial({ color: new THREE.Color(((k >> 16) & 255) / 255, ((k >> 8) & 255) / 255, (k & 255) / 255), side: m.side, toneMapped: false }); };
      swapped.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
    const bg = scene.background, fog = scene.fog; scene.background = new THREE.Color(0); scene.fog = null;
    renderer.toneMapping = THREE.NoToneMapping; const outCS = renderer.outputColorSpace; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const idpx = read();
    renderer.toneMapping = tm; renderer.outputColorSpace = outCS; scene.background = bg; scene.fog = fog;
    for (const [o, m] of swapped) { if (Array.isArray(o.material)) o.material.forEach((x) => x.dispose()); else o.material.dispose(); o.material = m; }
    for (const o of hidden) o.visible = true;
    rt.dispose();
    let totalL = 0; const acc = list.map(() => ({ px: 0, lum: 0 }));
    for (let i = 0; i < w * h; i++) {
      const L = (0.2126 * lum0[i * 4] + 0.7152 * lum0[i * 4 + 1] + 0.0722 * lum0[i * 4 + 2]) / 255; totalL += L;
      const k = (idpx[i * 4] << 16) | (idpx[i * 4 + 1] << 8) | idpx[i * 4 + 2];
      if (k > 0 && k < acc.length) { acc[k].px++; acc[k].lum += L; }
    }
    renderAt(t);
    let img = null;
    if (image) {   // 사각지대 표시 그림: 보통 화면을 어둡게 + 사각지대(자홍) · 그려 넣은 질감(노랑)
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g2 = cv.getContext('2d'); const id = g2.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (h - 1 - y) * w + x, o = (y * w + x) * 4, k = (idpx[i * 4] << 16) | (idpx[i * 4 + 1] << 8) | idpx[i * 4 + 2];
        const R = lum0[i * 4], G = lum0[i * 4 + 1], B = lum0[i * 4 + 2], L = 0.3 * R + 0.59 * G + 0.11 * B;
        const it = k > 0 && k < list.length ? list[k] : null;
        if (!it) { id.data[o] = R * 0.35; id.data[o + 1] = G * 0.35; id.data[o + 2] = B * 0.35; }
        else if (it.reason === 'picture') { id.data[o] = 90 + L * 0.6; id.data[o + 1] = 80 + L * 0.55; id.data[o + 2] = 10; }
        else { id.data[o] = 140 + L * 0.45; id.data[o + 1] = 10 + L * 0.2; id.data[o + 2] = 120 + L * 0.5; }
        id.data[o + 3] = 255;
      }
      g2.putImageData(id, 0, 0); img = cv.toDataURL('image/png');
    }
    const aware = [];
    scene.traverse((o) => { if (!o.material || !o.visible) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.userData?.styleAware && !aware.includes(m.name || m.type)) aware.push(m.name || m.type); });
    const N = w * h, items = list.slice(1).map((x, i) => ({ ...x, area: acc[i + 1].px / N, light: totalL > 0 ? acc[i + 1].lum / totalL : 0 })).filter((x) => x.area > 0.0005).sort((a, b) => b.light - a.light);
    const sum = (f) => items.filter(f).reduce((s, x) => s + x.light, 0);
    return { t, style: meta.style, blindLight: sum((x) => x.reason !== 'picture'), pictureLight: sum((x) => x.reason === 'picture'), blindArea: items.filter((x) => x.reason !== 'picture').reduce((s, x) => s + x.area, 0), items: items.slice(0, 12), styleAware: aware, image: img };
  }

  // -------------------------------------------------------------- 재생 상태·API
  const state = { time: 0, playing: false, speed: 1, loop: true, range: null };
  let last = performance.now();
  const api = {
    version: VERSION, meta, scenes, get duration() { return meta.duration; }, get fps() { return meta.fps; },
    get time() { return state.time; }, get playing() { return state.playing; },
    renderAt: (t) => renderAt(t),
    seek(t) { state.playing = false; state.range = null; renderAt(t); emit(); },
    play() { if (state.time >= meta.duration - 1e-6) state.time = 0; state.playing = true; last = performance.now(); emit(); },
    pause() { state.playing = false; emit(); },
    playScene(id) { const s = scenes.find((x) => x.id === id); if (!s) return; state.range = s; renderAt(s.start); state.playing = true; last = performance.now(); emit(); },
    setSpeed(x) { state.speed = x; emit(); }, setLoop(b) { state.loop = b; emit(); },
    setLayer(name) { if (!LAYERS.includes(name)) throw new Error('알 수 없는 레이어 ' + name); layer = name; renderAt(state.time); },
    exportGLB, bake, manifest, styleAudit,
    visibilityAt(t, id) {
      renderAt(t, { draw: false });
      return visibilityMask(THREE, renderer, scene, camera, getObject(id), meta.width / meta.height);
    },
    importantIds: [...registry.values()].filter(e => e.kind === 'object' && e.important).map(e => e.id),
    get scene() { return scene; },   // 읽기 전용 검사용(scripts/style-diff.js)
    exportEnvironment(width) { const e = exportEnvironment(width); renderAt(state.time); return e; },
    project: (id) => projectBox(getObject(id), new THREE.Box3()),
    ids: () => [...registry.keys()],
    info: () => ({ objects: registry.size, tracks: tracks.length, procedural: procedural.length, triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }),
    on(fn) { listeners.push(fn); },
    ctx,
  };
  const listeners = [];
  function emit() { for (const fn of listeners) fn(state); }
  window.__director = api;
  // 기존 BangMotion 스크립트 호환(window.__demo)
  window.__demo = { get duration() { return meta.duration; }, get time() { return state.time; }, seek: (t) => api.seek(t), play: () => api.play(), pause: () => api.pause() };

  // 플레이어 UI
  if (!clean) {
    const { createPlayer } = await import('./player.js');
    createPlayer(api, state, root);
  }
  window.addEventListener('resize', resize);
  resize();

  last = performance.now();
  const t0 = q.has('t') ? parseFloat(q.get('t')) || 0 : 0;
  state.time = t0;
  state.playing = !q.has('t') && !q.has('paused') && !clean;
  function frame(now) {
    if (state.playing) {
      let t = state.time + (Math.max(0, now - last) / 1000) * state.speed;
      const end = state.range ? state.range.end : meta.duration;
      if (t >= end) {
        if (state.range) { t = end; state.playing = false; state.range = null; }
        else if (state.loop) t = 0;
        else { t = meta.duration; state.playing = false; }
      }
      renderAt(t);
      emit();
    }
    last = now;
    requestAnimationFrame(frame);
  }
  renderAt(t0);
  emit();
  requestAnimationFrame(frame);
  window.__demoReady = true;
  window.__directorReady = true;
  return api;
}

function normalizeMeta(m) {
  if (m.beats != null && !Array.isArray(m.beats)) throw Error('meta.beats는 배열이어야 합니다.');
  const style = m.style ?? 'semi';
  if (typeof style !== 'string' || !Object.hasOwn(STYLES, style)) throw Error(`알 수 없는 style: ${style}`);
  // 실제 렌즈의 세로 화각. 명시된 화각과 시점 트랙이 항상 우선한다.
  const photo = style === 'photoreal' ? { focalMm: 40, sensorHeightMm: 24, ev: 0, ...m.photo } : null;
  if (photo && (![photo.focalMm, photo.sensorHeightMm].every(x => Number.isFinite(x) && x > 0) ||
      !Number.isFinite(photo.ev) || Math.abs(photo.ev) > 20)) throw Error('photo 렌즈·센서 높이는 양수, 노출 보정은 ±20 EV 이내여야 합니다.');
  const fov = m.fov ?? (photo ? 360 / Math.PI * Math.atan(photo.sensorHeightMm / (2 * photo.focalMm)) : 35);
  const aspect = m.aspect || '16:9';
  const [w, h] = aspect === '9:16' ? [1080, 1920] : aspect === '1:1' ? [1080, 1080] : [1920, 1080];
  return {
    title: m.title || 'untitled', duration: m.duration || 5, fps: m.fps || 30, aspect, width: m.width || w, height: m.height || h,
    background: m.background || '#101318', exposure: (m.exposure ?? 1) * 2 ** (photo?.ev ?? 0), fov, seed: m.seed ?? 7,
    beats: m.beats ?? [],
    look: { environment: 'studio-dark', quality: 'semi', ...(m.look || {}) },
    style, photo,
    camera: m.camera === 'ortho' || m.style === 'iso' && m.camera !== 'perspective' ? 'ortho' : 'perspective',
    orthoHeight: m.orthoHeight || 10,
    dof: m.dof ? { fstop: 2.8, maxblur: 0.02, ...m.dof } : null,
    toon: { outline: 0.025, outlineColor: '#1f1a24', ...(m.toon || {}) },
    // 애니메이션 배경풍(kit/anime.js): time 팔레트(day|sunset|night), threshold·soft = 밝은/그림자 면 경계, paint = 붓 얼룩,
    // outline = 선 굵기(m, 0 이면 없음 — upgrade.outline:true 인 가까운 물체에만), 마감 bloom·diffusion·saturation·vignette·gradeWarm/Cool
    anime: { time: 'day', threshold: 0.32, soft: 0.03, paint: 0.07, outline: 0, outlineColor: '#2c3352', bloom: 0.35, diffusion: 0.12, saturation: 1.08, vignette: 0.22,
      gradeWarm: '#fff6ea', gradeCool: '#e8eeff', ...(m.anime || {}) },
    // 형태 다듬기(references/form-refinement.md): Blender 업그레이드의 표면·미세 디테일 수준. 기본은 스타일별(semi high · miniature low · toon/iso none)
    form: { detail: m.form?.detail || ({ photoreal: 'high', semi: 'high', miniature: 'low', toon: 'none', iso: 'none', anime: 'high' }[m.style || 'semi'] || 'high'), ...(m.form || {}) },
  };
}
function normalizeScenes(list, duration) {
  if (!list || !list.length) return [{ id: 's1', label: '전체', start: 0, end: duration }];
  return list.map((s, i) => ({ id: s.id || `s${i + 1}`, label: s.label || `장면 ${i + 1}`, start: s.start ?? 0, end: s.end ?? duration, note: s.note || '' }));
}
function setPath(o, path, v) {
  const parts = path.split('.');
  let cur = o;
  for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
  const k = parts[parts.length - 1];
  if (cur[k] && cur[k].isColor) cur[k].copy(v);
  else if (cur[k] && cur[k].isVector3 && Array.isArray(v)) cur[k].fromArray(v);
  else cur[k] = v;
}
