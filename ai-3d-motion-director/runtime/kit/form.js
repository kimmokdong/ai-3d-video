// 형태 다듬기(미리보기 쪽) — references/form-refinement.md
// 원칙: 디테일은 "그 스타일다움"을 또렷하게 하려고 넣는다(더 사실적으로가 아니다).
//   모양·실루엣 수준(둥근 정도·비례·받침·소품·반복 무늬) → 여기 helper 로 scene.js 에서 만든다(미리보기에서 보이고 고칠 수 있게, Blender 로 그대로 이전).
//   표면·미세 디테일 → 미리보기에는 가볍게(노멀맵·성긴 흩뿌림), Blender 는 같은 힌트로 완전하게(blender/ai3d_form.py).
// 사용: const F = formKit(ctx, meta.style);  F.box(...), F.seg(32), F.surface(material, 'wood'), F.scatter('grass_s', {...})
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 스타일별 형태 규칙. round = 짧은 변 대비 모서리 반지름 비율, roundMax = 반지름 상한(m), curve = 곡면 분할 배수,
 *  chunk = 비례 과장(애니메이션풍 통통함), surface = 미리보기 표면 노멀맵 종류, scatter = 흩뿌림 밀도 배수 */
export const FORM = {
  photoreal: { round: 0.018, roundMax: 0.012, seg: 5, curve: 1.4, chunk: 1, surface: 'real', scatter: 1.35, detail: 'high' },
  semi:      { round: 0.08, roundMax: 0.06, seg: 3, curve: 1.0,  chunk: 1.0,  surface: 'real',  scatter: 1.0, detail: 'high' },
  toon:      { round: 0.30, roundMax: 0.45, seg: 4, curve: 1.25, chunk: 1.12, surface: null,    scatter: 0,   detail: 'none' },
  miniature: { round: 0.16, roundMax: 0.12, seg: 2, curve: 0.75, chunk: 1.05, surface: 'model', scatter: 0.5, detail: 'low' },
  iso:       { round: 0,    bevel: 0.03,    seg: 1, curve: 0.5,  chunk: 1.0,  surface: null,    scatter: 0,   detail: 'none' },
  // 애니메이션 배경풍: 형태는 사실 비례(작은 베벨, 과장 없음), 표면 노멀맵·흩뿌림은 쓰지 않는다(칠은 kit/anime.js, 풀밭은 animeGrass)
  anime:     { round: 0.05, roundMax: 0.03, seg: 3, curve: 1.0,  chunk: 1.0,  surface: null,    scatter: 0,   detail: 'none' },
};

/** 재질·역할 → 표면 레시피 이름(미리보기·Blender 공통 이름표). references/form-refinement.md §3 의 표와 같다. */
export const PRESET_RECIPE = {
  wood: 'wood', aluminum: 'metal', steel: 'metal', chrome: 'metal', gold: 'metal', copper: 'metal',
  'plastic-gloss': 'plastic', 'plastic-matte': 'plastic', rubber: 'rubber', glass: 'glass', 'glass-tinted': 'glass',
  ceramic: 'ceramic', paint: 'paint', rock: 'stone', sand: 'sand', soil: 'soil', fabric: 'fabric', skin: 'organic',
  tissue: 'organic', foliage: 'foliage', water: 'water', ice: 'glass', matte: 'generic', pcb: 'none', screen: 'none', emissive: 'none', lava: 'none',
};

const texCache = new Map();

export function formKit(ctx, style = ctx?.meta?.style ?? 'semi') {
  const R = FORM[style] || FORM.semi;
  const rng0 = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  const F = {
    style, rules: R,
    /** 스타일 규칙대로 둥근 상자. opts.round 로 비율만 바꿀 수 있다(0 = 각진 상자).
     *  opts.r = 설계자가 정한 반지름: 세미리얼은 그대로 쓰고, 애니메이션풍·미니어처는 규칙값보다 작으면 키우고, 아이소는 무시(모든 모서리 같은 폭). */
    boxGeometry(w, h, d, opts = {}) {
      const m = Math.min(w, h, d);
      const rule = Math.min(R.roundMax ?? 1, m * (opts.round ?? R.round));
      let r = style === 'iso' ? Math.min(R.bevel, m * 0.25)
        : opts.r == null ? rule
          : style === 'semi' || style === 'photoreal' || style === 'anime' ? opts.r : Math.max(opts.r, rule);
      if (opts.round === 0) r = 0;
      if (r <= 1e-4) return new THREE.BoxGeometry(w, h, d);
      return new RoundedBoxGeometry(w, h, d, R.seg, Math.min(r, m / 2) * 0.999);
    },
    box(w, h, d, material, opts) { return new THREE.Mesh(F.boxGeometry(w, h, d, opts), material); },
    /** 곡면 분할 수(원기둥·구의 둘레 분할): 애니메이션풍은 매끈한 실루엣(많이), 아이소는 정돈된 면(적게). */
    seg(n) { return Math.max(style === 'iso' ? 6 : 8, Math.round(n * R.curve)); },
    /** 다면체(Icosahedron) 분할: 애니메이션풍 +1(매끈한 덩어리), 미니어처 −1(폼 뭉치), 아이소 −2(깎은 면). */
    ico(det) { return Math.max(0, det + ({ toon: 1, miniature: -1, iso: -2 }[style] || 0)); },
    /** 비례 과장 — 나무 덩어리·바퀴·지붕처럼 "귀엽게 통통한" 부분에만 곱한다(위치·간격에는 쓰지 않는다). */
    chunk(v) { return v * R.chunk; },
    /** 모형 받침(미니어처). 다른 스타일에서는 null. 둥근 모서리 판 + 가장자리 띠. */
    plinth({ w, d, h = 0.6, color = '#7a5434', trim = '#3c2a1c', y = 0 } = {}) {
      if (style !== 'miniature') return null;
      const g = new THREE.Group();
      const board = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.18, h * 0.3)), new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3, name: 'plinth_wood' }));
      board.material.userData.upgrade = { material: 'wood', recipe: 'wood' };
      board.position.y = y - h / 2;
      const band = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, h * 0.28, d + 0.08, 2, 0.05), new THREE.MeshPhysicalMaterial({ color: trim, roughness: 0.45, clearcoat: 0.5, name: 'plinth_trim' }));
      band.material.userData.upgrade = { material: 'paint', recipe: 'paint' };
      band.position.y = y - h + h * 0.14;
      board.castShadow = board.receiveShadow = band.receiveShadow = true;
      g.add(board, band);
      return g;
    },
    /** 반복 무늬(창문 줄·지붕 기와·난간): make(i, j) 가 BufferGeometry 를 돌려주면 위치를 맞춰 하나로 합친다. */
    repeat(make, { cols = 1, rows = 1, dx = 1, dy = 1, axis = 'xy', origin = [0, 0, 0] } = {}) {
      const list = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const g = make(i, j); if (!g) continue;
        const o = [...origin];
        if (axis === 'xy') { o[0] += i * dx; o[1] += j * dy; } else if (axis === 'xz') { o[0] += i * dx; o[2] += j * dy; } else { o[2] += i * dx; o[1] += j * dy; }
        g.translate(o[0], o[1], o[2]); list.push(g);
      }
      return list.length ? mergeGeometries(list) : null;
    },
    /** 표면 디테일(미리보기에서는 가볍게). recipe: wood|plank|stone|concrete|plaster|metal|plastic|fabric|straw|soil|sand|grass|foliage|organic|paint|generic
     *  재질의 userData.upgrade.recipe 에 기록 → Blender 가 스타일 규칙대로 완전한 디테일을 만든다. 미리보기 노멀맵은 GLB 로 내보내지 않는다. */
    surface(material, recipe, { repeat = [2, 2], strength = 1 } = {}) {
      material.userData.upgrade = { ...(material.userData.upgrade || {}), recipe };
      if (!R.surface || !material.isMeshStandardMaterial) return material;
      const kind = R.surface === 'model' ? (['grass', 'foliage', 'soil', 'sand', 'terrain'].includes(recipe) ? 'flock' : 'paint') : recipe;
      const tex = previewNormal(kind).clone();
      tex.needsUpdate = true;
      tex.repeat.set(repeat[0], repeat[1]);
      tex.userData.previewDetail = true;
      material.normalMap = tex;
      const s = (R.surface === 'model' ? 0.35 : 0.5) * strength;
      material.normalScale = new THREE.Vector2(s, s);
      material.needsUpdate = true;
      return material;
    },
    /**
     * 흩뿌림(풀·자갈·조개·잔해·모형 솜뭉치). 미리보기에는 성긴 InstancedMesh, Blender 는 같은 힌트로 촘촘하게 다시 만든다.
     * opts: { area:[x0,z0,x1,z1] 또는 on:'바닥 id', y, kinds:['grass','pebble'], size(풀 한 포기 높이 m), count(미리보기 개수), avoid:['id',...] 또는 [[x0,z0,x1,z1]], color, seed }
     * 스타일 규칙상 흩뿌림이 없는 스타일(애니메이션풍·아이소)에서는 아무것도 만들지 않는다(null).
     */
    scatter(id, opts = {}) {
      if (!R.scatter) return null;
      const kinds = style === 'miniature' ? (opts.kinds || ['grass']).map((k) => (k === 'grass' || k === 'leaf' ? 'flock' : k)) : (opts.kinds || ['grass']);
      const size = opts.size ?? 0.08;
      const area = opts.area || (() => { const b = new THREE.Box3().setFromObject(ctx.get(opts.on)); return [b.min.x, b.min.z, b.max.x, b.max.z]; })();
      const y = opts.y ?? (opts.on ? new THREE.Box3().setFromObject(ctx.get(opts.on)).max.y : 0);
      const avoid = (opts.avoid || []).map((a) => {
        if (Array.isArray(a)) return a;
        const b = new THREE.Box3().setFromObject(ctx.get(a)); return [b.min.x, b.min.z, b.max.x, b.max.z];
      });
      const n = Math.round((opts.count ?? 240) * R.scatter);
      const rnd = rng0(opts.seed ?? 7);
      const group = new THREE.Group();
      const hint = { kinds, size, area, y, on: opts.on || null, avoidIds: (opts.avoid || []).filter((a) => typeof a === 'string'), avoid, color: opts.color || null, seed: opts.seed ?? 7, density: opts.density ?? 1 };
      kinds.forEach((kind, ki) => {
        const geo = scatterGeometry(kind, size);
        const m = new THREE.MeshStandardMaterial({ color: opts.color && (kind === 'grass' || kind === 'flock') ? opts.color : SCATTER_COLOR[kind], roughness: 0.85, name: `scatter_${kind}` });
        const share = kinds.length > 1 ? (ki === 0 ? 0.7 : 0.3 / (kinds.length - 1)) : 1;
        const cnt = Math.max(1, Math.round(n * share));
        const im = new THREE.InstancedMesh(geo, m, cnt);
        const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
        let k = 0, guard = 0;
        while (k < cnt && guard++ < cnt * 40) {
          const x = area[0] + rnd() * (area[2] - area[0]), z = area[1] + rnd() * (area[3] - area[1]);
          if (avoid.some((a) => x > a[0] - size && x < a[2] + size && z > a[1] - size && z < a[3] + size)) continue;
          const sc = 0.7 + rnd() * 0.6;
          e.set(0, rnd() * Math.PI * 2, 0); q.setFromEuler(e); s.set(sc, sc, sc); p.set(x, y, z);
          im.setMatrixAt(k++, M4.compose(p, q, s));
        }
        im.count = k;
        im.castShadow = false; im.receiveShadow = true;
        im.userData.export = false; im.userData.outline = false;
        group.add(im);
      });
      group.userData.export = false;
      ctx.add(id, group, { export: false, upgrade: { scatter: hint, outline: false } });
      return group;
    },
  };
  return F;
}

const SCATTER_COLOR = { grass: '#5f8f3e', flock: '#6f9a45', pebble: '#8a8378', shell: '#e8dcc6', debris: '#7d7a74', leaf: '#8a6a32' };

function scatterGeometry(kind, s) {
  const parts = [];
  if (kind === 'grass') {
    for (let i = 0; i < 4; i++) {
      const g = new THREE.ConeGeometry(s * 0.07, s * (0.75 + i * 0.12), 3);
      g.translate(0, s * (0.75 + i * 0.12) / 2, 0);
      g.rotateZ((i - 1.5) * 0.22); g.rotateY(i * 1.7); g.translate(Math.cos(i * 2.1) * s * 0.06, 0, Math.sin(i * 2.1) * s * 0.06);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }
  if (kind === 'flock') { const g = new THREE.IcosahedronGeometry(s * 0.32, 1); g.scale(1, 0.75, 1); g.translate(0, s * 0.18, 0); return g; }
  if (kind === 'pebble') { const g = new THREE.IcosahedronGeometry(s * 0.2, 0); g.scale(1.2, 0.5, 0.9); g.translate(0, s * 0.05, 0); return g; }
  if (kind === 'shell') { const g = new THREE.ConeGeometry(s * 0.16, s * 0.08, 7); g.translate(0, s * 0.04, 0); return g; }
  if (kind === 'debris') { const g = new THREE.BoxGeometry(s * 0.22, s * 0.12, s * 0.16); g.translate(0, s * 0.06, 0); return g; }
  const g = new THREE.PlaneGeometry(s * 0.3, s * 0.18); g.rotateX(-Math.PI / 2); g.translate(0, s * 0.01, 0); return g; // leaf
}

// ------------------------------------------------------------ 미리보기 노멀맵(결정적, 256², 높이장 → 법선)
function previewNormal(kind) {
  if (texCache.has(kind)) return texCache.get(kind);
  const N = 256, h = new Float32Array(N * N);
  let a = 1234 + kind.length * 97; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const grid = (cells) => { const g = new Float32Array((cells + 1) * (cells + 1)); for (let i = 0; i < g.length; i++) g[i] = rnd(); for (let i = 0; i <= cells; i++) { g[i * (cells + 1) + cells] = g[i * (cells + 1)]; g[cells * (cells + 1) + i] = g[i]; } return g; };
  const vnoise = (g, cells, x, y) => { const fx = x * cells, fy = y * cells, ix = Math.floor(fx) % cells, iy = Math.floor(fy) % cells, ux = fx - Math.floor(fx), uy = fy - Math.floor(fy);
    const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy), at = (i, j) => g[j * (cells + 1) + i];
    const p = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1); return p + (b - p) * sx + (c - p) * sy + (p - b - c + d) * sx * sy; };
  const g8 = grid(8), g32 = grid(32), g64 = grid(64);
  const pts = Array.from({ length: 22 }, () => [rnd(), rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let val = 0;
    switch (kind) {
      case 'wood': case 'plank': {
        val = 0.5 + 0.5 * Math.sin((v * 18 + vnoise(g8, 8, u * 0.3, v) * 3) * Math.PI * 2) * 0.6 + vnoise(g64, 64, u * 0.25, v) * 0.3;
        if (kind === 'plank' && (v * 4) % 1 < 0.04) val = 0; break; }
      case 'stone': case 'concrete': case 'plaster': {
        let d1 = 9, d2 = 9; for (const p of pts) { let dx = Math.abs(u - p[0]); dx = Math.min(dx, 1 - dx); let dy = Math.abs(v - p[1]); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        val = (kind === 'stone' ? Math.min(1, (d2 - d1) * 14) : 1) * 0.6 + vnoise(g64, 64, u, v) * (kind === 'plaster' ? 0.25 : 0.4); break; }
      case 'metal': val = vnoise(g64, 64, u * 8 % 1, v) * 0.5 + vnoise(g32, 32, u * 0.1, v) * 0.2; break;
      case 'fabric': case 'straw': val = kind === 'fabric' ? 0.5 + 0.25 * Math.sin(u * 64 * Math.PI * 2) * Math.sin(v * 64 * Math.PI * 2) + vnoise(g64, 64, u, v) * 0.2
        : vnoise(g64, 64, u * 0.15, v) * 0.8 + 0.2 * Math.sin(u * 90); break;
      case 'paint': val = vnoise(g8, 8, u, v * 0.25) * 0.6 + vnoise(g32, 32, u, v * 0.3) * 0.25; break; // 붓자국(모형 도색)
      case 'flock': val = rnd() * 0.6 + vnoise(g32, 32, u, v) * 0.4; break;                          // 모형용 정전기 풀·솜
      case 'soil': case 'sand': case 'grass': case 'foliage': case 'terrain': val = vnoise(g8, 8, u, v) * 0.4 + vnoise(g32, 32, u, v) * 0.35 + vnoise(g64, 64, u, v) * 0.25; break;
      default: val = vnoise(g32, 32, u, v) * 0.5 + vnoise(g64, 64, u, v) * 0.5;
    }
    h[y * N + x] = val;
  }
  const c = document.createElement('canvas'); c.width = c.height = N;
  const cx = c.getContext('2d'), img = cx.createImageData(N, N), k = 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * k, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k;
    const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.anisotropy = 8;
  texCache.set(kind, t);
  return t;
}
