// 세미리얼리스틱 PBR 재질 프리셋.
// 프리셋 이름은 Blender 업그레이드 모듈(blender/presets.py)과 같다. 재질의 userData.upgrade 로 전달된다.
import * as THREE from 'three';
import { mulberry32 } from '../director.js';

export const PRESETS = {
  aluminum:      { color: '#c9ccd1', metalness: 1, roughness: 0.32 },
  steel:         { color: '#9aa0a6', metalness: 1, roughness: 0.38 },
  chrome:        { color: '#e8eaed', metalness: 1, roughness: 0.06 },
  gold:          { color: '#e3b55a', metalness: 1, roughness: 0.22 },
  copper:        { color: '#c8714a', metalness: 1, roughness: 0.28 },
  'plastic-gloss': { color: '#2b2f36', metalness: 0, roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.12 },
  'plastic-matte': { color: '#3a3f47', metalness: 0, roughness: 0.62 },
  rubber:        { color: '#1c1e21', metalness: 0, roughness: 0.85 },
  glass:         { color: '#ffffff', metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.4, ior: 1.5 },
  'glass-tinted': { color: '#a8c8e8', metalness: 0, roughness: 0.04, transmission: 0.92, thickness: 0.6, ior: 1.5 },
  ceramic:       { color: '#f2efe9', metalness: 0, roughness: 0.25, clearcoat: 0.4 },
  paint:         { color: '#c0392b', metalness: 0.2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 },
  rock:          { color: '#7a6f66', metalness: 0, roughness: 0.92, noise: 0.5 },
  sand:          { color: '#d9c49a', metalness: 0, roughness: 0.95, noise: 0.35 },
  soil:          { color: '#5b4636', metalness: 0, roughness: 0.96, noise: 0.45 },
  wood:          { color: '#9b6a43', metalness: 0, roughness: 0.6, noise: 0.3 },
  fabric:        { color: '#5c6b7a', metalness: 0, roughness: 0.9, sheen: 0.6 },
  skin:          { color: '#e0ac8f', metalness: 0, roughness: 0.48 },
  tissue:        { color: '#b8414a', metalness: 0, roughness: 0.38, clearcoat: 0.5 },
  foliage:       { color: '#4f7a3a', metalness: 0, roughness: 0.7 },
  water:         { color: '#2a6f8f', metalness: 0, roughness: 0.04, transmission: 0.7, ior: 1.33, thickness: 1 },
  ice:           { color: '#dceefa', metalness: 0, roughness: 0.12, transmission: 0.6, ior: 1.31 },
  lava:          { color: '#2a1410', metalness: 0, roughness: 0.8, emissive: '#ff4a12', emissiveIntensity: 2.2, noise: 0.6 },
  emissive:      { color: '#111111', metalness: 0, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 2 },
  screen:        { color: '#05070a', metalness: 0, roughness: 0.08, clearcoat: 1, emissive: '#000000', emissiveIntensity: 1 },
  pcb:           { color: '#1f5a3a', metalness: 0.1, roughness: 0.45, noise: 0.25 },
  matte:         { color: '#9aa3ad', metalness: 0, roughness: 0.75 },
};

let noiseCache = null;
/** 고정 시드 노이즈 텍스처(256², mipmap+anisotropy). 거칠기 미세 편차로 '플라스틱 장난감' 느낌을 없앤다. */
export function noiseTexture(renderer, seed = 11) {
  if (noiseCache) return noiseCache;
  const size = 256, rng = mulberry32(seed);
  const g = new Float32Array(33 * 33).map(() => rng());
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const at = (x, y) => g[(y % 32) * 33 + (x % 32)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5, f = 1 / 32;
    for (let o = 0; o < 4; o++) {
      const fx = x * f * 4 * (1 << o) / 4, fy = y * f * 4 * (1 << o) / 4;
      const ix = Math.floor(fx), iy = Math.floor(fy), ux = fx - ix, uy = fy - iy;
      const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy);
      const a = at(ix, iy), b = at(ix + 1, iy), cc = at(ix, iy + 1), d = at(ix + 1, iy + 1);
      v += amp * (a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy);
      amp *= 0.5;
    }
    const k = (y * size + x) * 4, val = Math.round(v / 0.9375 * 255);
    img.data[k] = img.data[k + 1] = img.data[k + 2] = val; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 8;
  tex.colorSpace = THREE.NoColorSpace;
  noiseCache = tex;
  return tex;
}

/**
 * 프리셋 재질 생성. mat(ctx, 'aluminum', { color: '#8899aa' })
 * 옵션은 프리셋 값을 덮어쓴다. name 을 주면 재질 이름이 된다(Blender 재질 이름).
 */
export function mat(ctx, preset, overrides = {}) {
  const base = PRESETS[preset];
  if (!base) throw new Error(`알 수 없는 재질 프리셋: ${preset}`);
  const { noise, name, ...o } = { ...base, ...overrides };
  const m = new THREE.MeshPhysicalMaterial();
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined) continue;
    if (k === 'color' || k === 'emissive' || k === 'sheenColor') m[k] = new THREE.Color(v);
    else m[k] = v;
  }
  if (o.sheen) m.sheenColor = new THREE.Color(o.color).multiplyScalar(1.2);
  if (noise && ctx) {
    // 노이즈는 거칠기 변화로만 쓴다(bumpMap 은 glTF 로 이전되지 않으므로 Blender 쪽 프리셋이 따로 만든다).
    m.roughnessMap = noiseTexture(ctx.renderer);
    m.roughness = Math.min(1, (m.roughness || 0.5) + noise * 0.08);
  }
  m.name = name || '';
  m.userData.upgrade = { material: preset, ...(overrides.upgrade || {}) };
  delete m.upgrade;
  return m;
}
