// (가) 내용 뼈대 — 스타일과 무관한 부분. 네 스타일 프로젝트가 이 파일을 똑같이 쓴다(복사본: <스타일>/content.js).
// 주제: 초3 사회 "옛날 교통수단과 오늘날 교통수단의 변화" — 강 마을 하나, 왼쪽 = 옛날(나룻배·소달구지), 오른쪽 = 오늘날(다리 위 자동차·KTX)
// 여기에는 장면 순서·시간·핵심 메시지·화면 글자·탈것이 언제 어디서 어디로 가는지·소리 신호만 둔다.
// 카메라·움직임의 "방식"(부드럽게/계단식/칸 단위/통통 튀게)·전환·강조는 각 스타일의 scene.js (나) 층이 정한다.
import { mat } from './runtime/kit/materials.js';
import { formKit } from './runtime/kit/form.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CONTENT = {
  title: '옛날과 오늘날의 교통수단',
  duration: 10,
  message: '사람과 동물의 힘으로 천천히 오가던 길이, 기계의 힘으로 더 빠르고 더 멀리 가는 길로 바뀌었다.',
  scenes: [
    { id: 's1', label: '강 마을 전경', start: 0, end: 2 },
    { id: 's2', label: '옛날 교통수단', start: 2, end: 5 },
    { id: 's3', label: '오늘날 교통수단', start: 5, end: 8 },
    { id: 's4', label: '정리', start: 8, end: 10 },
  ],
  // 화면 글자(한국어 초당 7~9자 기준으로 길이 확인)
  captions: [
    { id: 'cap_title', text: '옛날과 오늘날의 교통수단', t0: 0.25, t1: 1.9, role: 'title' },
    { id: 'cap_old', text: '옛날: 나룻배와 소달구지', t0: 2.25, t1: 4.85, role: 'caption' },
    { id: 'cap_new', text: '오늘날: 자동차와 KTX', t0: 5.25, t1: 7.85, role: 'caption' },
    { id: 'cap_end', text: '더 빠르게, 더 멀리!', t0: 8.2, t1: 9.95, role: 'caption' },
  ],
  names: { boat: '나룻배', oxcart: '소달구지', car: '자동차', ktx: 'KTX' },
  zones: { old: { x: [-12, -2.2], name: '옛날' }, new: { x: [2.2, 12], name: '오늘날' } },
  // 탈것 이동(내용): 언제·어디서·어디로. 이동 "방식"은 스타일 층이 정한다.
  moves: {
    boat:   { t0: 2.0, t1: 5.0, from: [-1.35, -0.12, 0.8], to: [1.25, -0.12, 0.8] },   // 강 건너기(사람의 힘, 느림)
    oxcart: { t0: 2.0, t1: 5.0, from: [-11.2, 0, 1.25], to: [-5.4, 0, 1.25] },        // 흙길(동물의 힘, 느림)
    car:    { t0: 5.15, t1: 7.6, from: [-3.6, 0.12, -3.5], to: [10.6, 0.12, -3.5] },   // 다리 건너기(빠름)
    ktx:    { t0: 5.3, t1: 7.85, from: [8, 1.2, -8.3], to: [8, 1.2, 4.6] },            // 터널에서 나와 역에 도착(빠름, 감속 정차)
  },
  // 소리 신호(내용 층). 스타일 층 소리(전환 휙·등장 뿅·라벨 똑)는 각 sound.json 에 layer:"style" 로 덧붙인다.
  sound: {
    ambience: [{ file: '../_shared/sound/river_ambience.wav', start: 0, end: 10, gain: -2, fade: 0.8,
      title: '강물·새소리 환경음', creator: 'Agent Audio(Stable Audio 3 Medium) 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 데모 안에서만 사용, 스킬에 번들하지 않음' }],
    cues: [
      { t: 2.05, type: 'oar', sound: '../_shared/sound/oar.wav', gain: -3, dur: 2.6, desc: '나룻배 노 젓는 물소리', layer: 'content',
        title: '노 젓는 소리', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 데모 안에서만 사용' },
      { t: 2.3, type: 'cart', sound: '../_shared/sound/cart.wav', gain: -5, dur: 2.6, desc: '소달구지 바퀴 삐걱', layer: 'content',
        title: '달구지 바퀴 소리', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 데모 안에서만 사용' },
      { t: 5.15, type: 'car', sound: '../_shared/sound/car.wav', gain: -3, dur: 2.4, desc: '자동차가 다리를 지나감', layer: 'content',
        title: '자동차 지나가는 소리', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 데모 안에서만 사용' },
      { t: 5.45, type: 'train', sound: '../_shared/sound/train.wav', gain: -2, dur: 2.5, desc: 'KTX 도착', layer: 'content',
        title: '고속열차 소리', creator: 'Agent Audio 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 데모 안에서만 사용' },
      { t: 8.2, type: 'success', sound: 'sfx:ding/fs-571513-soft-notifications-bell-ding-d.ogg', gain: -12, desc: '정리 문장 등장', layer: 'content' },
    ],
  },
};

/** 시간 t 의 이동 진행도(0~1, 이징 없음). 스타일 층이 이징·계단·칸 이동으로 바꾼다. */
export function progress(move, t) { return Math.min(1, Math.max(0, (t - move.t0) / (move.t1 - move.t0))); }
export const lerp3 = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);

// ------------------------------------------------------------------ 팔레트(스타일별 색 — 같은 물건, 다른 색감)
export function palette(style) {
  const base = {
    grass: '#6f8f4a', grassNew: '#7b9656', soil: '#8d6b48', dirt: '#a5835a', bank: '#6b5238', riverbed: '#5a4c3a', water: '#3f7d96',
    plaster: '#e6dcc4', thatch: '#c9a45c', wood: '#8a5a35', woodDark: '#5b3a22', stone: '#9a948a',
    asphalt: '#3a3e44', line: '#f2f2ee', concrete: '#b8bbbf', apt: ['#d9dde3', '#cfd8e2', '#e4d9c8'], win: '#2f4a63',
    car: '#c8372c', ktx: '#f1f3f6', ktxStripe: '#2b5aa3', tire: '#1c1d20', ox: '#8b5a2b', horn: '#e8dcc0',
    foliage: '#4c7a37', pine: '#3d6a3a', mountain: '#5c7d47', rock: '#857b6f', skin: '#d9a37e', cloth: '#e9e4d6', hat: '#c9a45c', field: '#8fb35a',
  };
  if (style === 'toon') return { ...base, grass: '#7fcf62', grassNew: '#8fd86f', dirt: '#e0b277', bank: '#b07a4d', water: '#4fb6ea', riverbed: '#3e7fa8',
    plaster: '#fff4dc', thatch: '#f2c14e', car: '#ff4b3e', ktxStripe: '#2f6bff', foliage: '#4fbf4a', pine: '#2fa35a', mountain: '#6cc46a', apt: ['#ffe7c2', '#c9e6ff', '#ffd1dc'], win: '#3d6fb6', field: '#b6e36a' };
  if (style === 'miniature') return { ...base, grass: '#7fae55', grassNew: '#8ab862', dirt: '#c49a68', water: '#4b93ad', foliage: '#4f8f3c', field: '#a7c85e', car: '#d8402f' };
  if (style === 'iso') return { ...base, grass: '#9fcf7c', grassNew: '#a9d68a', dirt: '#e2c08f', bank: '#c9a77c', riverbed: '#6aa9c9', water: '#78c2e6',
    asphalt: '#59606b', concrete: '#d6dae0', foliage: '#6fbf5a', pine: '#58a85f', mountain: '#8cc77a', apt: ['#eef1f5', '#dfe8f2', '#f3ead9'], field: '#c3e08a' };
  return base;
}

// ------------------------------------------------------------------ 세계(강 마을) 만들기
// 좌표: x 왼쪽(−)=옛날 / 오른쪽(+)=오늘날, 강은 x∈[−2.2, 2.2] 를 따라 앞뒤(z)로 흐른다. 산은 뒤(z<−8). 단위 m.
// opts.base: 'open'(넓은 땅, 세미리얼·애니메이션풍) | 'board'(나무 판 위 모형, 미니어처) | 'slab'(떠 있는 판, 아이소메트릭)
export async function buildWorld(ctx, style, opts = {}) {
  const { THREE } = ctx;
  const P = palette(style);
  const base = opts.base || 'open';
  // 형태 다듬기(references/form-refinement.md): 모서리·곡면 분할·비례·받침·표면 레시피를 스타일 규칙으로(kit/form.js)
  const F = formKit(ctx, style);
  // recipe: 표면 디테일 레시피(미리보기엔 가볍게, Blender 는 스타일 규칙대로 완전하게), rep: 미리보기 노멀맵 반복
  const M = (preset, color, extra = {}) => { const { recipe, rep, str, ...e } = extra; const m = mat(ctx, preset, { color, ...e }); if (recipe) F.surface(m, recipe, { repeat: rep || [2, 2], strength: str ?? 1 }); return m; };
  const shadow = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  const rbox = (w, h, d, r, m) => F.box(w, h, d, m, { r });
  const pbox = (w, h, d, m) => F.box(w, h, d, m); // 소품 상자: 스타일 규칙 모서리(땅·길·물은 box 로 각지게)
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const assets = {};
  const generated = {};
  if (style === 'semi') {
    await Promise.all(['Facade018A', 'Road012A', 'Grass005'].map(async (set) => {
      const files = { map: 'Color', normalMap: 'NormalGL', roughnessMap: 'Roughness', aoMap: 'AmbientOcclusion' };
      if (set === 'Facade018A') files.metalnessMap = 'Metalness';
      assets[set] = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([slot, suffix]) => {
        const texture = await ctx.textureLoader.loadAsync(`./assets/tex/${set}/${set}_${suffix}.jpg`);
        texture.colorSpace = slot === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy();
        // r170에서는 AO도 같은 사진 타일의 기본 uv(채널 0)를 사용한다.
        texture.channel = 0;
        return [slot, texture];
      })));
    }));
    await Promise.all(['tree_a', 'tree_b', 'tree_c', 'ktx_head', 'ktx_mid', 'viaduct_span', 'viaduct_pier', 'boatman'].map(async (name) => {
      generated[name] = await ctx.loadGLB(`./assets/gen/${name}.glb`);
    }));
  }
  const leafShadows = new Map();
  const modelClone = (source) => {
    // clone은 형상·재질을 공유한다. 나무마다 사진 텍스처와 버퍼를 다시 만들지 않는다.
    const model = source.clone(true);
    model.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (!material.name.includes('단풍잎')) continue;
        material.alphaTest = 0.5;
        material.transparent = false;
        material.side = material.shadowSide = THREE.DoubleSide;
        if (!leafShadows.has(material)) leafShadows.set(material, {
          depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: material.map, alphaTest: 0.5, side: THREE.DoubleSide }),
          distance: new THREE.MeshDistanceMaterial({ map: material.map, alphaTest: 0.5, side: THREE.DoubleSide }),
        });
        mesh.customDepthMaterial = leafShadows.get(material).depth;
        mesh.customDistanceMaterial = leafShadows.get(material).distance;
      }
    });
    return model;
  };
  const localBounds = (group) => {
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert();
    const bounds = new THREE.Box3();
    group.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)));
    });
    return bounds;
  };
  const fitModel = (source, target) => {
    const model = modelClone(source);
    const bounds = new THREE.Box3().setFromObject(model, true);
    const size = bounds.getSize(new THREE.Vector3());
    if (size.toArray().some((n) => !Number.isFinite(n) || n <= 0)) throw new Error('생성 모델의 경계 상자가 유효하지 않습니다.');
    model.scale.multiply(target.getSize(new THREE.Vector3()).divide(size));
    bounds.setFromObject(model, true);
    model.position.add(target.getCenter(new THREE.Vector3()).sub(bounds.getCenter(new THREE.Vector3())));
    return model;
  };
  const replaceHeight = (group, source) => {
    const target = localBounds(group);
    const model = modelClone(source);
    const bounds = new THREE.Box3().setFromObject(model, true);
    const height = bounds.max.y - bounds.min.y;
    if (!Number.isFinite(height) || height <= 0) throw new Error('생성 모델의 높이가 유효하지 않습니다.');
    const scale = (target.max.y - target.min.y) / height;
    model.scale.multiplyScalar(scale);
    model.position.y = target.min.y - bounds.min.y * scale;
    group.children.forEach((child) => { child.visible = false; });
    group.add(model);
    return model;
  };
  const textured = (name, set, repeat, color = '#ffffff') => {
    const maps = Object.fromEntries(Object.entries(assets[set]).map(([slot, source]) => {
      const texture = source.clone();
      texture.repeat.set(...repeat);
      return [slot, texture];
    }));
    return new THREE.MeshStandardMaterial({ name, color, ...maps, roughness: 1, metalness: maps.metalnessMap ? 1 : 0 });
  };
  const ext = base === 'open' ? 60 : 0; // 넓은 땅: 판 바깥으로 더 이어지게
  const zBack = base === 'open' ? -40 : -13, zFront = base === 'open' ? 30 : 8;

  // 땅: 왼쪽 둑, 오른쪽 둑, 강바닥, 물
  const bankH = 0.6;
  const grassRepeat = [(9.8 + ext) / 2.5, (zFront - zBack) / 2.5];
  const mGrass = style === 'semi'
    ? textured('grass_old', 'Grass005', grassRepeat, new THREE.Color('#ffffff').lerp(new THREE.Color(P.grass), 0.15))
    : M('foliage', P.grass, { name: 'grass_old', roughness: 0.95, recipe: 'grass', rep: [60, 60] });
  const mGrassNew = style === 'semi'
    ? textured('grass_new', 'Grass005', grassRepeat, new THREE.Color('#ffffff').lerp(new THREE.Color(P.grassNew), 0.15))
    : M('foliage', P.grassNew, { name: 'grass_new', roughness: 0.9, recipe: 'grass', rep: [60, 60] });
  const mBank = M('soil', P.bank, { name: 'bank_soil', recipe: 'soil', rep: [40, 1] });
  const bankMats = (top) => [mBank, mBank, top, mBank, mBank, mBank];
  const xl0 = -12 - ext, xr1 = 12 + ext, d = zFront - zBack, zc = (zFront + zBack) / 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(-2.2 - xl0, bankH, d), bankMats(mGrass));
  ctx.add('bank_left', shadow(at(left, (xl0 - 2.2) / 2, -bankH / 2, zc)), { label: '왼쪽 둑(옛날 마을)', upgrade: { outline: false, role: 'terrain' } });
  const right = new THREE.Mesh(new THREE.BoxGeometry(xr1 - 2.2, bankH, d), bankMats(mGrassNew));
  ctx.add('bank_right', shadow(at(right, (xr1 + 2.2) / 2, -bankH / 2, zc)), { label: '오른쪽 둑(오늘날 도시)', upgrade: { outline: false, role: 'terrain' } });
  const bed = box(4.4, 0.2, d, M('sand', P.riverbed, { name: 'riverbed' }));
  ctx.add('riverbed', shadow(at(bed, 0, -0.5, zc)), { upgrade: { outline: false, role: 'sand' } });
  const waterMat = style === 'semi'
    ? M('water', P.water, { name: 'river_water', transmission: 0.55, roughness: 0.06, thickness: 0.4, recipe: 'water', rep: [2, 14], str: 0.45 })
    : M('plastic-gloss', P.water, { name: 'river_water', roughness: 0.18, clearcoat: 0.3, recipe: 'water', rep: [2, 14], str: 0.45 });
  const water = box(4.4, 0.05, d, waterMat);
  water.receiveShadow = true;
  ctx.add('river_water', at(water, 0, -0.145, zc), { label: '강', upgrade: { outline: false } });

  if (base === 'board') {
    // 미니어처: 나무 판(받침) + 탁자
    const board = F.plinth({ w: 25.2, d: 22.2, h: 0.9, y: -0.61 + 1.06 }) || box(25.2, 0.9, 22.2, M('wood', '#7a5434', { name: 'board_wood', roughness: 0.55 }));
    ctx.add('board', shadow(at(board, 0, -1.06, -2.5)), { label: '모형 받침', upgrade: { outline: false } });
    const table = box(80, 0.4, 60, M('wood', '#4a3424', { name: 'table_wood', roughness: 0.5 }));
    table.receiveShadow = true;
    ctx.add('table', at(table, 0, -1.72, -2.5), { upgrade: { outline: false } });
  } else if (base === 'slab') {
    // 아이소메트릭: 땅 판 아래 흙 층(단면이 보이는 블록)
    const slab = box(24, 1.2, 21, M('soil', P.bank, { name: 'slab_soil' }));
    ctx.add('slab', shadow(at(slab, 0, -1.2, -2.5)), { label: '땅 단면', upgrade: { outline: false } });
  }

  // 산(뒤): 왼쪽 산, 오른쪽 산(KTX 터널)
  const mMount = M('foliage', P.mountain, { name: 'mountain', roughness: 0.92 });
  const hill = (r, sy, x, z, id) => {
    const g = new THREE.SphereGeometry(r, F.seg(40), F.seg(20), 0, Math.PI * 2, 0, Math.PI / 2);
    const m = new THREE.Mesh(g, mMount); m.scale.y = sy; return ctx.add(id, shadow(at(m, x, -0.02, z)), { label: '산' });
  };
  hill(4.6, 0.85, -7.2, -11.2, 'mountain_left');
  hill(3.8, 1.35, 8.2, -10.6, 'mountain_right');
  hill(3.0, 0.9, -11.0, -9.6, 'hill_far_left');
  if (base === 'open') {
    const far = M('foliage', '#6f8c6a', { name: 'mountain_far', roughness: 0.95 });
    [[-22, -34, 14, 0.6], [0, -38, 16, 0.55], [22, -33, 13, 0.65], [40, -20, 12, 0.5], [-40, -18, 12, 0.5]].forEach(([x, z, r, sy], i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, F.seg(32), F.seg(14), 0, Math.PI * 2, 0, Math.PI / 2), far); m.scale.y = sy;
      ctx.add(`mountain_far_${i}`, at(m, x, -0.3, z), { upgrade: { outline: false } });
    });
  }

  // 옛날 마을: 흙길, 나루터, 초가집, 논, 나무
  const mDirt = M('soil', P.dirt, { name: 'dirt_road', roughness: 1, recipe: 'soil', rep: [12, 1] });
  const road = box(12 + ext * 0.0 - 2.4 + (base === 'open' ? 6 : 0), 0.03, 1.3, mDirt);
  road.receiveShadow = true;
  ctx.add('road_dirt', at(road, (-12 - (base === 'open' ? 6 : 0) - 2.4) / 2 + 0.0, 0.015, 1.25), { label: '흙길', upgrade: { outline: false } });
  const mWood = M('wood', P.wood, { name: 'wood' });
  const mWoodDark = M('wood', P.woodDark, { name: 'wood_dark' });
  const dock = new THREE.Group();
  dock.add(at(pbox(1.4, 0.08, 1.1, M('wood', P.wood, { name: 'dock_plank', recipe: 'plank' })), -0.1, 0, 0));
  for (const [px, pz] of [[-0.7, -0.45], [-0.7, 0.45], [0.5, -0.45], [0.5, 0.45]]) dock.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, F.seg(10)), mWoodDark), px, -0.26, pz));
  ctx.add('dock', shadow(at(dock, -2.3, -0.02, 0.8)), { label: '나루터' });

  const mPlaster = M('ceramic', P.plaster, { name: 'plaster', roughness: 0.85, clearcoat: 0, recipe: 'plaster' });
  const mThatch = M('fabric', P.thatch, { name: 'thatch', roughness: 1, sheen: 0.3, recipe: 'straw', rep: [3, 3] });
  const house = (id, x, z, rot, s = 1) => {
    const g = new THREE.Group();
    g.add(shadow(at(rbox(2.2, 1.0, 1.5, 0.06, mPlaster), 0, 0.5, 0)));
    for (const px of [-1.05, 1.05]) for (const pz of [-0.72, 0.72]) g.add(shadow(at(pbox(0.12, 1.0, 0.12, mWoodDark), px, 0.5, pz)));
    g.add(at(pbox(0.45, 0.72, 0.04, mWoodDark), 0.2, 0.36, 0.76));
    g.add(at(pbox(0.35, 0.3, 0.04, M('wood', '#d9c9a0', { name: 'paper_window', roughness: 0.9 })), -0.6, 0.6, 0.76));
    const roof = new THREE.Mesh(new THREE.SphereGeometry(1, F.seg(40), F.seg(18), 0, Math.PI * 2, 0, Math.PI / 2), mThatch);
    roof.scale.set(F.chunk(1.55), 0.78, F.chunk(1.12)); roof.position.y = 0.92;
    g.add(shadow(roof));
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.7, F.seg(12)), M('fabric', '#a9853f', { name: 'thatch_rope', roughness: 1 }));
    ridge.rotation.z = Math.PI / 2; ridge.position.y = 1.68; g.add(ridge);
    g.rotation.y = rot; g.scale.setScalar(s);
    return ctx.add(id, at(g, x, 0, z), { label: '초가집' });
  };
  house('house_1', -8.6, -5.0, 0.15);
  house('house_2', -5.0, -6.0, -0.1, 0.9);
  house('house_3', -9.6, -1.6, 0.35, 0.95);
  house('house_4', -5.6, -2.7, -0.25, 0.85);
  // 돌담
  const wallGeo = [];
  for (let i = 0; i < 14; i++) { const g = F.boxGeometry(0.46, 0.34, 0.36, { r: 0.1 }); g.translate(-11 + i * 0.48, 0.17 + (i % 2) * 0.01, -3.95); wallGeo.push(g); }
  ctx.add('stone_wall', shadow(new THREE.Mesh(mergeGeometries(wallGeo), M('rock', P.stone, { name: 'stone_wall', recipe: 'stone' }))), { label: '돌담' });
  // 논(앞쪽 왼편): 물 댄 논 + 모 줄
  const paddy = box(5.6, 0.04, 3.4, M('foliage', '#557f50', { name: 'paddy_water', roughness: 0.95, recipe: 'grass', rep: [4, 3], str: 0.6 }));
  ctx.add('paddy', at(paddy, -8.4, 0.02, 4.8), { label: '논', upgrade: { outline: false } });
  const rows = [];
  for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) { const g = new THREE.ConeGeometry(0.07, 0.22, 5); g.translate(-10.9 + i * 0.62, 0.13, 3.4 + k * 0.55); rows.push(g); }
  ctx.add('paddy_rice', new THREE.Mesh(mergeGeometries(rows), M('foliage', P.field, { name: 'rice' })), { upgrade: { outline: false } });

  // 나무
  const mTrunk = M('wood', '#6b4a2e', { name: 'trunk' });
  const mLeaf = M('foliage', P.foliage, { name: 'leaf' });
  const mPine = M('foliage', P.pine, { name: 'pine_leaf' });
  const tree = (id, x, z, s = 1, kind = 'round') => {
    const g = new THREE.Group();
    g.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(F.chunk(0.09), F.chunk(0.13), 0.9, F.seg(10)), mTrunk), 0, 0.45, 0)));
    if (kind === 'pine') {
      for (let i = 0; i < 3; i++) g.add(shadow(at(new THREE.Mesh(new THREE.ConeGeometry(F.chunk(0.75 - i * 0.18), 0.95, F.seg(16)), mPine), 0, 1.0 + i * 0.5, 0)));
    } else {
      for (const [ox, oy, oz, r] of [[0, 1.35, 0, 0.62], [0.32, 1.12, 0.12, 0.42], [-0.3, 1.18, -0.1, 0.45]]) g.add(shadow(at(new THREE.Mesh(new THREE.IcosahedronGeometry(F.chunk(r), F.ico(2)), mLeaf), ox, oy, oz)));
    }
    g.scale.setScalar(s);
    if (style === 'semi') {
      const hash = ((Math.round((x + 100) * 10) * 73856093) ^ (Math.round((z + 100) * 10) * 19349663)) >>> 0;
      const model = replaceHeight(g, generated[['tree_a', 'tree_b', 'tree_c'][hash % 3]]);
      model.rotation.y = hash / 4294967296 * Math.PI * 2;
    }
    return ctx.add(id, at(g, x, 0, z), { label: '나무' });
  };
  [[-10.8, -6.8, 1.1, 'pine'], [-3.4, -4.6, 0.9, 'round'], [-7.0, -7.4, 1.0, 'pine'], [-11.2, 0.0, 0.9, 'round'], [-3.6, 3.2, 0.8, 'round'], [-6.9, -0.6, 0.75, 'round'],
   [3.4, 2.4, 0.75, 'round'], [5.6, 3.8, 0.8, 'round'], [3.6, 5.6, 0.7, 'round'], [11.2, -1.8, 0.75, 'round']].forEach(([x, z, s, k], i) => tree(`tree_${i + 1}`, x, z, s, k));

  // 오늘날 도시: 다리, 포장도로, 아파트·건물, 고가 철로, 터널, 역
  const mConcrete = M('matte', P.concrete, { name: 'concrete', roughness: 0.8, recipe: 'concrete' });
  const roadLen = 12 - 3.6 + (base === 'open' ? 20 : 0);
  const mAsphalt = style === 'semi'
    ? textured('asphalt', 'Road012A', [roadLen / 2, 1.5 / 2])
    : M('rock', P.asphalt, { name: 'asphalt', roughness: 0.85, recipe: 'asphalt', rep: [10, 1] });
  const bridge = new THREE.Group();
  bridge.add(shadow(at(rbox(7.2, 0.3, 1.7, 0.05, mConcrete), 0, -0.03, 0)));
  bridge.add(at(box(7.2, 0.012, 1.3, style === 'semi' ? textured('asphalt_bridge', 'Road012A', [7.2 / 2, 1.3 / 2]) : mAsphalt), 0, 0.127, 0));
  for (const px of [-1.1, 1.1]) bridge.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.6, F.seg(16)), mConcrete), px, -0.45, 0)));
  for (const pz of [-0.8, 0.8]) bridge.add(shadow(at(pbox(7.2, 0.08, 0.07, M('steel', '#c4c9cf', { name: 'rail_steel' })), 0, 0.42, pz)));
  for (let i = 0; i < 9; i++) for (const pz of [-0.8, 0.8]) bridge.add(at(pbox(0.05, 0.3, 0.05, M('steel', '#c4c9cf', { name: 'rail_steel' })), -3.4 + i * 0.85, 0.27, pz));
  ctx.add('bridge', at(bridge, 0, 0, -3.5), { important: true, label: '다리' });
  const road2 = new THREE.Group();
  road2.add(at(box(roadLen, 0.04, 1.5, mAsphalt), 0, 0, 0));
  const dash = [];
  for (let i = 0; i < Math.floor(roadLen / 1.0); i++) { const g = new THREE.BoxGeometry(0.5, 0.01, 0.07); g.translate(-roadLen / 2 + 0.4 + i * 1.0, 0.025, 0); dash.push(g); }
  road2.add(new THREE.Mesh(mergeGeometries(dash), M('matte', P.line, { name: 'road_line', roughness: 0.6 })));
  road2.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
  ctx.add('road_modern', at(road2, 3.6 + roadLen / 2, 0.02, -3.5), { label: '포장도로', upgrade: { outline: false } });
  const leftApproach = box(1.6, 0.04, 1.5, style === 'semi' ? textured('asphalt_left', 'Road012A', [1.6 / 2, 1.5 / 2]) : mAsphalt);
  leftApproach.receiveShadow = true;
  ctx.add('road_bridge_left', at(leftApproach, -4.4, 0.02, -3.5), { upgrade: { outline: false } });

  const mWin = M('glass-tinted', P.win, { name: 'window_glass', transmission: 0, roughness: 0.12, metalness: 0.3 });
  const mRoof = style === 'semi' ? M('matte', P.concrete, { name: 'roof_concrete', roughness: 1 }) : mConcrete;
  const building = (id, x, z, w, h, dpt, color, rows, cols) => {
    const g = new THREE.Group();
    const facade = style === 'semi' && ['apt_1', 'apt_2', 'tower'].includes(id);
    if (facade) {
      const front = textured(`facade_${id}_front`, 'Facade018A', [cols / 6, rows / 7]);
      const side = textured(`facade_${id}_side`, 'Facade018A', [cols * dpt / w / 6, rows / 7]);
      g.add(shadow(at(rbox(w, h, dpt, 0.08, [side, side, mRoof, mRoof, front, front]), 0, h / 2, 0)));
    } else {
      g.add(shadow(at(rbox(w, h, dpt, 0.08, M('ceramic', color, { name: `wall_${id}`, roughness: 0.7, clearcoat: 0, recipe: 'plaster' })), 0, h / 2, 0)));
      const win = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const gx = -w / 2 + (c + 0.5) * (w / cols), gy = 0.45 + r * ((h - 0.7) / rows);
        const a = new THREE.BoxGeometry(w / cols * 0.55, 0.3, 0.03); a.translate(gx, gy, dpt / 2 + 0.01); win.push(a);
        const b2 = new THREE.BoxGeometry(0.03, 0.3, dpt / cols * 0.0 + 0.3); b2.translate(w / 2 + 0.01, gy, -dpt / 2 + (c + 0.5) * (dpt / cols)); if (c < Math.max(1, Math.floor(cols * dpt / w))) win.push(b2);
      }
      g.add(new THREE.Mesh(mergeGeometries(win), mWin));
    }
    g.add(shadow(at(pbox(w * 1.02, 0.08, dpt * 1.02, facade ? mRoof : mConcrete), 0, h + 0.04, 0)));
    return ctx.add(id, at(g, x, 0, z), { label: '건물' });
  };
  building('apt_1', 4.3, -6.2, 1.5, 3.6, 1.2, P.apt[0], 8, 4);
  building('apt_2', 6.2, -6.6, 1.5, 4.4, 1.2, P.apt[1], 10, 4);
  building('tower', 10.8, -5.6, 1.5, 5.2, 1.5, P.apt[2], 12, 3);
  building('shop_1', 11.0, 0.6, 1.4, 1.3, 1.6, P.apt[1], 2, 3);
  building('shop_2', 11.0, 3.2, 1.4, 1.1, 1.6, P.apt[0], 2, 3);

  // 고가 철로(x=8, z −8 → 7) + 터널 입구 + 역
  const via = new THREE.Group();
  const zs = -8, ze = 7, L = ze - zs;
  via.add(shadow(at(rbox(1.4, 0.26, L, 0.05, mConcrete), 0, 1.13, (zs + ze) / 2)));
  for (const px of [-0.3, 0.3]) via.add(at(box(0.06, 0.06, L, M('steel', '#8d939a', { name: 'rail' })), px, 1.29, (zs + ze) / 2));
  for (let z = zs + 1.5; z < ze; z += 3) via.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.0, F.seg(14)), mConcrete), 0, 0.5, z)));
  ctx.add('viaduct', at(via, 8, 0, 0), { label: '고가 철로' });
  if (style === 'semi') {
    via.children.forEach((child) => { child.visible = false; });
    for (let z = zs; z < ze; z += 3) {
      via.add(fitModel(generated.viaduct_span, new THREE.Box3(new THREE.Vector3(-0.7, 1, z), new THREE.Vector3(0.7, 1.32, z + 3))));
      via.add(fitModel(generated.viaduct_pier, new THREE.Box3(new THREE.Vector3(-0.24, 0, z + 1.5 - 0.24), new THREE.Vector3(0.24, 1, z + 1.5 + 0.24))));
    }
  }
  const portal = new THREE.Group();
  portal.add(shadow(at(rbox(2.2, 2.3, 0.6, 0.08, mConcrete), 0, 1.15, 0)));
  portal.add(at(box(1.4, 1.35, 0.62, M('matte', '#0b0c0e', { name: 'tunnel_dark', roughness: 1 })), 0, 1.68, 0.01));
  ctx.add('tunnel', at(portal, 8, 0, -8.15), { label: '터널' });
  const station = new THREE.Group();
  station.add(shadow(at(rbox(1.3, 0.9, 6.2, 0.04, mConcrete), 0, 0.45, 0)));
  station.add(shadow(at(pbox(1.6, 0.08, 6.4, M('plastic-matte', '#2f6db0', { name: 'station_roof' })), -0.15, 2.4, 0)));
  for (const pz of [-2.8, 0, 2.8]) station.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 10), M('steel', '#c4c9cf', { name: 'rail_steel' })), 0.4, 1.65, pz)));
  ctx.add('station', at(station, 9.4, 0, 2.6), { label: 'KTX 역' });
  // 가로등
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.6, 8), M('steel', '#7c838b', { name: 'pole' })), 0, 0.8, 0));
    g.add(at(pbox(0.32, 0.06, 0.12, M('steel', '#7c838b', { name: 'pole' })), 0.12, 1.6, 0));
    ctx.add(`lamp_${i + 1}`, shadow(at(g, 4.2 + i * 2.1, 0, -2.55)), { upgrade: { outline: true } });
  }

  // 흩뿌림: 옛날 둑 = 풀 + 자갈, 오늘날 둑 = 잔디. 미리보기는 성기게, Blender 는 같은 힌트로 촘촘하게(보이는 곳만, 물체 발자국은 피함)
  F.scatter('scatter_old', { on: 'bank_left', area: [-14, -9.5, -2.45, 8], kinds: ['grass', 'pebble'], size: 0.1, count: 320, color: P.grass,
    avoid: ['road_dirt', 'dock', 'paddy', 'stone_wall', 'house_1', 'house_2', 'house_3', 'house_4'] });
  F.scatter('scatter_new', { on: 'bank_right', area: [2.45, -9.5, 14, 8], kinds: ['grass'], size: 0.08, count: 200, color: P.grassNew, density: 0.6,
    avoid: ['road_modern', 'road_bridge_left', 'station', 'viaduct', 'apt_1', 'apt_2', 'tower', 'shop_1', 'shop_2'] });

  // ---------------------------------------------------------------- 탈것(주인공)
  // 나룻배 + 사공
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, F.seg(40), F.seg(16), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mWood);
  hull.scale.set(1.0, 0.32, 0.42); hull.position.y = 0.2;
  boat.add(shadow(hull));
  boat.add(at(box(1.6, 0.03, 0.62, mWoodDark), 0, 0.17, 0));
  boat.add(at(pbox(0.08, 0.05, 0.7, mWoodDark), 0.35, 0.2, 0));
  const man = new THREE.Group();
  man.add(shadow(at(new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.4, F.seg(6), F.seg(14)), M('fabric', P.cloth, { name: 'cloth' })), 0, 0.4, 0)));
  man.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.14, 0.26, F.seg(16)), M('fabric', '#6b5a48', { name: 'vest' })), 0, 0.5, 0)));
  man.add(shadow(at(new THREE.Mesh(new THREE.SphereGeometry(0.11, F.seg(20), F.seg(14)), M('skin', P.skin, { name: 'skin' })), 0, 0.82, 0)));
  man.add(shadow(at(new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.15, F.seg(24)), M('fabric', P.hat, { name: 'straw_hat' })), 0, 0.94, 0)));
  ctx.add('boat', at(boat, ...CONTENT.moves.boat.from), { important: true, label: CONTENT.names.boat });
  man.scale.setScalar(0.85);
  ctx.add('boatman', at(man, -0.55, 0.16, 0), { parent: 'boat', label: '사공' });
  if (style === 'semi') replaceHeight(man, generated.boatman);
  const oar = new THREE.Group();
  oar.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.5, 8), mWoodDark), 0, -0.55, 0));
  oar.add(at(box(0.05, 0.3, 0.14, mWoodDark), 0, -1.25, 0));
  oar.rotation.z = 0.5;
  ctx.add('oar', at(oar, -0.75, 0.72, -0.22), { parent: 'boat', label: '노' });

  // 소달구지: 소 + 수레(바퀴 회전은 스타일 층 update 에서)
  const oxcart = new THREE.Group();
  ctx.add('oxcart', at(oxcart, ...CONTENT.moves.oxcart.from), { important: true, label: CONTENT.names.oxcart });
  const mOx = M('fabric', P.ox, { name: 'ox_hide', roughness: 0.9, sheen: 0.2 });
  const ox = new THREE.Group();
  ox.add(shadow(at(rbox(1.15, 0.52, 0.5, 0.2, mOx), 0, 0.72, 0)));
  ox.add(shadow(at(rbox(0.42, 0.34, 0.32, 0.12, mOx), 0.72, 0.86, 0)));
  ox.add(at(rbox(0.16, 0.14, 0.24, 0.06, M('skin', '#d8b49a', { name: 'ox_nose' })), 0.94, 0.8, 0));
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 10), M('ceramic', P.horn, { name: 'horn' })); h.rotation.x = s * 0.9; ox.add(at(h, 0.66, 1.06, s * 0.17)); }
  const legs = [];
  for (const lx of [-0.4, 0.4]) for (const lz of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 10), mOx);
    leg.position.set(lx, 0.25, lz); leg.castShadow = true; legs.push(leg);
  }
  legs.forEach((l, i) => { ox.add(l); });
  ctx.add('ox', at(ox, 0.9, 0, 0), { parent: 'oxcart', label: '소' });
  legs.forEach((l, i) => ctx.add(`ox_leg_${i + 1}`, l, { parent: 'ox' }));
  const cart = new THREE.Group();
  cart.add(shadow(at(rbox(1.3, 0.12, 0.9, 0.03, mWood), 0, 0.62, 0)));
  for (const pz of [-0.42, 0.42]) cart.add(shadow(at(pbox(1.3, 0.22, 0.05, mWood), 0, 0.78, pz)));
  cart.add(shadow(at(pbox(0.05, 0.22, 0.9, mWood), -0.63, 0.78, 0)));
  for (const pz of [-0.28, 0.28]) cart.add(shadow(at(pbox(1.2, 0.05, 0.05, mWoodDark), 0.95, 0.62, pz)));
  // 짐(볏짚 단)
  for (let i = 0; i < 3; i++) cart.add(shadow(at(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.7, F.seg(14)), mThatch), -0.35 + i * 0.36, 0.86, 0))).children;
  cart.children.slice(-3).forEach((m) => { m.rotation.x = Math.PI / 2; });
  ctx.add('cart', at(cart, -0.55, 0, 0), { parent: 'oxcart', label: '수레' });
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, F.chunk(0.045), F.seg(10), F.seg(32)), mWoodDark));
    for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 6), mWood); sp.rotation.z = (k / 6) * Math.PI; w.add(sp); }
    w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12).rotateX(Math.PI / 2), mWoodDark));
    shadow(w);
    ctx.add(`cart_wheel_${s < 0 ? 'l' : 'r'}`, at(w, -0.55, 0.42, s * 0.52), { parent: 'oxcart', label: '수레바퀴' });
  }

  // 자동차
  const car = new THREE.Group();
  const mPaint = M('paint', P.car, { name: 'car_paint' });
  car.add(shadow(at(rbox(1.2, 0.3, 0.6, 0.1, mPaint), 0, 0.27, 0)));
  car.add(shadow(at(rbox(0.66, 0.26, 0.54, 0.09, mWin), -0.08, 0.5, 0)));
  car.add(at(box(0.04, 0.08, 0.14, M('emissive', '#fff6d8', { name: 'headlight', emissive: '#fff2c4', emissiveIntensity: 1.2 })), 0.6, 0.3, 0.18));
  car.add(at(box(0.04, 0.08, 0.14, M('emissive', '#fff6d8', { name: 'headlight', emissive: '#fff2c4', emissiveIntensity: 1.2 })), 0.6, 0.3, -0.18));
  ctx.add('car', at(car, ...CONTENT.moves.car.from), { important: true, label: CONTENT.names.car });
  const mTire = M('rubber', P.tire, { name: 'tire' });
  [[0.38, 0.29], [0.38, -0.29], [-0.38, 0.29], [-0.38, -0.29]].forEach(([wx, wz], i) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, F.seg(20)).rotateX(Math.PI / 2), mTire);
    w.castShadow = true;
    ctx.add(`car_wheel_${i + 1}`, at(w, wx, 0.13, wz), { parent: 'car' });
  });
  if (style === 'semi') {
    const original = new THREE.Box3().setFromObject(car, true).translate(car.position.clone().negate());
    const model = await ctx.loadGLB('./assets/car/CarConcept.glb');
    // 모델의 앞(+z)을 진행 방향(+x)으로 돌리며 원본 루트 변환은 보존한다.
    model.rotation.y = Math.PI / 2;
    const bounds = new THREE.Box3().setFromObject(model, true);
    const scale = (original.max.x - original.min.x) / (bounds.max.x - bounds.min.x);
    if (!Number.isFinite(scale) || scale <= 0) throw new Error('자동차 모델의 길이가 유효하지 않습니다.');
    model.scale.setScalar(scale);
    bounds.setFromObject(model, true);
    const center = bounds.getCenter(new THREE.Vector3());
    const target = original.getCenter(new THREE.Vector3());
    model.position.set(target.x - center.x, original.min.y - bounds.min.y, target.z - center.z);
    car.children.forEach((child) => { child.visible = false; });
    car.add(shadow(model));
    car.userData.assetScale = scale;
    for (const [i, name] of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].entries()) {
      const wheel = model.getObjectByName(name);
      if (!wheel) throw new Error(`자동차 바퀴 그룹을 찾지 못했습니다: ${name}`);
      const wheelBounds = new THREE.Box3();
      // 바퀴 로컬 x가 차축이다. 회전된 월드 AABB 대신 차축 기준 실제 반지름을 잰다.
      const inverse = wheel.matrixWorld.clone().invert();
      wheel.traverse((part) => {
        if (!part.isMesh) return;
        part.geometry.computeBoundingBox();
        wheelBounds.union(part.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(part.matrixWorld)));
      });
      const radius = Math.max(Math.abs(wheelBounds.min.y), Math.abs(wheelBounds.max.y), Math.abs(wheelBounds.min.z), Math.abs(wheelBounds.max.z)) * scale;
      if (!Number.isFinite(radius) || radius <= 0) throw new Error(`자동차 바퀴 반지름이 유효하지 않습니다: ${name}`);
      wheel.userData.roll = { radius, quaternion: wheel.quaternion.toArray() };
      ctx.add(`car_asset_wheel_${i + 1}`, wheel);
    }
  }

  // KTX: 3량(앞이 +z), 그룹 위치 = 맨 앞 차량 앞 끝
  const ktx = new THREE.Group();
  ctx.add('ktx', at(ktx, ...CONTENT.moves.ktx.from), { label: CONTENT.names.ktx });
  const mKtx = M('paint', P.ktx, { name: 'ktx_body', roughness: 0.3 });
  const mStripe = M('paint', P.ktxStripe, { name: 'ktx_stripe' });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Group();
    c.add(shadow(at(rbox(0.62, 0.62, 2.45, 0.16, mKtx), 0, 0.42, -1.3)));
    c.add(at(box(0.635, 0.07, 2.3, mStripe), 0, 0.32, -1.3));
    c.add(at(box(0.635, 0.13, 2.1, mWin), 0, 0.56, -1.3));
    if (i === 0) {
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.31, F.seg(32), F.seg(16), 0, Math.PI * 2, 0, Math.PI / 2), mKtx);
      nose.rotation.x = Math.PI / 2; nose.scale.set(1, 2.4, 1); nose.position.set(0, 0.42, -0.08);
      c.add(shadow(nose));
      c.add(at(box(0.5, 0.12, 0.3, mWin), 0, 0.58, -0.25));
    }
    c.position.z = -i * 2.62;
    ctx.add(`ktx_${i + 1}`, c, { parent: 'ktx', important: i === 0, label: `KTX ${i + 1}호차` });
    if (style === 'semi') {
      const model = fitModel(generated[i === 0 ? 'ktx_head' : 'ktx_mid'], localBounds(c));
      c.children.forEach((child) => { child.visible = false; });
      c.add(model);
    }
  }
}

/** KTX 차량이 터널(산 속)을 다 빠져나오기 전에는 산 뒤로 튀어나와 보이지 않게 숨긴다(차량 뒤끝이 z > −13 일 때만 보임). */
export function ktxVisibility(ctx) {
  const z = ctx.get('ktx').position.z;
  for (let i = 0; i < 3; i++) ctx.get(`ktx_${i + 1}`).visible = z - i * 2.62 - 2.6 > -13;
}

/** 내용상 가시성: 자동차는 '오늘날' 장면부터 나온다(옛날 장면에 섞이지 않게). 모든 스타일 timeline 에서 호출. */
export function contentKeys(tl) {
  tl.key('car', 'visible', [[0, false], [CONTENT.moves.car.t0 - 0.15, true]]);
}
