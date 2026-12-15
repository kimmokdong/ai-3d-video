// 스스로 빛나는 것들(간판·화면·진열창·창 안쪽)을 형태(semi·anime·toon)마다 따로 만드는 도구.
// 왜 필요한가(references/verification.md §스타일 사각지대): 형태 처리(카툰 계단 음영·외곽선 / 실사 풍화·반사 / 애니 색 마감)는
// '빛을 받는 표면'에만 작용한다. 스스로 빛나는 그림·빛을 안 받는 재질·그려 넣은 질감은 세 형태가 같은 이미지를 그대로 쓰므로,
// 그런 것이 화면에서 밝고 넓으면 형태를 바꿔도 인상이 똑같다. 그래서 이런 요소는
//   (1) 형태별로 따로 그린 그림(이 kit 의 signTex/windowTex — userData.styleAware 표시) 이거나
//   (2) 실제 형태(room — 실내를 진짜 선반·탁자·조명으로 만들어 형태 처리가 그대로 먹게)
// 로 만든다. check.js 의 '스타일 사각지대' 검사가 둘 중 어느 것도 아닌 요소를 찾아 준다.
//
//   const L = litKit(ctx, meta.style);
//   const m = L.sign('sign_cafe', '카페', { fg:'#ffe6b0', bg:'#3a1f12', w:512, h:128 });   // 형태별로 다르게 그린 간판 재질
//   mesh.material = m;                                                                      // (판 + 테두리 상자는 직접)
//   const win = L.windowMat('win_warm', 'warm', 7);                                         // 멀리 보이는 창 안쪽(작게 보일 때만)
//   L.place("shop_1_room", L.room({ width: 6, depth: 3.4, height: 3, kind: "store", light: "#eef6ff", seed: 3, prefix: "shop_1" }), { position: [x, 0, z] });
//   → 진열창(유리)·문틀은 L.storefront({ width, height }) 로 앞에 붙인다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './materials.js';
import { mulberry32 } from '../director.js';

/** 형태별 그리기 규칙(표). 새 형태를 추가하면 여기 한 줄을 더한다. */
export const LIT_LOOK = {
  photoreal: { glowBlur: 0, tubes: true, dirt: 0.18, round: 0, outline: 0, sat: 0.92, signE: 1.12, winE: 0.72, font: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif' },
  semi:  { glowBlur: 0,    tubes: true,  dirt: 0.25, round: 0,    outline: 0,    sat: 1.0,  signE: 1.3, winE: 0.9, font: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif' },
  anime: { glowBlur: 0.08, tubes: false, dirt: 0,    round: 0.06, outline: 0,    sat: 1.15, signE: 2.0, winE: 1.1, font: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif' },
  toon:  { glowBlur: 0,    tubes: false, dirt: 0,    round: 0.22, outline: 0.22, sat: 1.3,  signE: 1.6, winE: 1.0, font: '"Jua","Malgun Gothic","Apple SD Gothic Neo",sans-serif' },
};
const lookOf = (style) => LIT_LOOK[style] || LIT_LOOK.semi;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.styleAware = true; return t;
}
const satHex = (hex, k) => { if (k === 1) return hex; const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * k), hsl.l); return '#' + c.getHexString(); };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r, h, x, y, z, n = 12) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);

export function litKit(ctx, style = ctx?.meta?.style ?? 'semi') {
  const K = lookOf(style), toon = style === 'toon', cache = new Map();
  const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const seedOf = (s) => [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 7);

  /** 간판 글자 질감 — 형태마다 다르게 그린다.
   *  semi: 실제 아크릴 빛 상자(형광등 줄 때문에 고르지 않은 밝기, 가장자리 어둠, 먼지·벌레 자국, 번짐 없는 글자)
   *  anime: 깨끗한 판 + 부드러운 글자 번짐 / toon: 둥근 판, 굵은 테두리 글자(진한 외곽 + 흰 띠), 번짐 없음 */
  function signTex(text, { bg = '#101418', fg = '#ffffff', w = 512, h = 128, vertical = false, weight = '900', border = null, sub = null } = {}) {
    const r = mulberry32(seedOf(text)); fg = satHex(fg, K.sat); bg = satHex(bg, K.sat);
    return canvasTex(w, h, (g) => {
      const rr = Math.min(w, h) * K.round;
      if (rr > 0) { g.fillStyle = toon ? '#1a1426' : bg; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, rr); g.fill(); }
      else { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
      if (K.tubes) {
        for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; const gr = vertical ? g.createLinearGradient(0, h * t - h * 0.12, 0, h * t + h * 0.12) : g.createLinearGradient(w * t - w * 0.1, 0, w * t + w * 0.1, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
        const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
      }
      if (border) { const lw = Math.min(w, h) * (toon ? 0.07 : 0.05); g.strokeStyle = satHex(border, K.sat); g.lineWidth = lw; if (rr > 0) { g.beginPath(); g.roundRect(lw * 1.5, lw * 1.5, w - lw * 3, h - lw * 3, rr * 0.8); g.stroke(); } else g.strokeRect(lw, lw, w - lw * 2, h - lw * 2); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const draw = (txt, x, y) => {
        if (K.outline > 0) { g.lineJoin = 'round'; const lw = g.measureText('가').width * K.outline; g.strokeStyle = '#1a1426'; g.lineWidth = lw; g.strokeText(txt, x + lw * 0.15, y + lw * 0.2); g.strokeStyle = '#ffffff'; g.lineWidth = lw * 0.45; g.strokeText(txt, x, y); g.fillStyle = fg; g.fillText(txt, x, y); }
        else { g.shadowColor = fg; g.shadowBlur = Math.min(w, h) * K.glowBlur; g.fillStyle = fg; g.fillText(txt, x, y); g.shadowBlur = 0; }
      };
      if (vertical) { const chars = [...text]; const step = h / (chars.length + 0.6); const fs = Math.min(w * (toon ? 0.66 : 0.72), step * 0.86); g.font = `${weight} ${fs}px ${K.font}`; chars.forEach((ch, i) => draw(ch, w / 2, step * (i + 0.8))); }
      else {
        const fs = Math.min(h * (sub ? 0.58 : toon ? 0.62 : 0.72), (w * 0.88) / Math.max(1, [...text].length) * 1.05);
        g.font = `${weight} ${fs}px ${K.font}`; draw(text, w / 2, sub ? h * 0.4 : h * 0.54);
        if (sub) { g.globalAlpha = 0.85; g.font = `600 ${h * 0.2}px ${K.font}`; g.fillStyle = fg; g.fillText(sub, w / 2, h * 0.8); g.globalAlpha = 1; }
      }
      if (K.dirt > 0) { for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,16,10,${(0.3 + r() * 0.8) * K.dirt})`; g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * 2.2, 0, 7); g.fill(); } const dg = g.createLinearGradient(0, h * 0.75, 0, h); dg.addColorStop(0, 'rgba(30,24,16,0)'); dg.addColorStop(1, `rgba(30,24,16,${K.dirt * 1.4})`); g.fillStyle = dg; g.fillRect(0, 0, w, h); }
    });
  }

  /** 간판 재질(스스로 빛남, 형태별 그림, 형태별 밝기). intensity 를 주면 형태별 기본값 대신 쓴다. */
  function sign(name, text, opts = {}) {
    return once('sign:' + name, () => {
      const map = signTex(text, opts);
      const m = mat(ctx, 'emissive', { color: '#ffffff', emissive: '#ffffff', emissiveIntensity: opts.intensity ?? K.signE, roughness: 0.4, name });
      m.map = map; m.emissiveMap = map; m.userData.styleAware = true; m.userData.anime = { fog: false }; return m;
    });
  }

  /** 멀리 보이는 창 안쪽 그림(화면 높이 5% 미만으로 작게 보이는 창에만). 가까운 진열창·창은 room() 으로 실제 실내를 만든다.
   *  kind: warm(전등) · cool(형광등) · blinds(블라인드) · tv(푸른 화면빛) */
  function windowTex(kind = 'warm', seed = 1) {
    const r = mulberry32(seed);
    if (toon) return canvasTex(64, 64, (g, w, h) => { const c = { warm: '#ffd27a', cool: '#d8ecff', blinds: '#ffe0a0', tv: '#8fb8ff' }[kind]; g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(80,40,90,0.35)'; g.fillRect(0, h * 0.62, w, h); if (kind === 'blinds') for (let y = 4; y < h; y += 10) { g.fillStyle = 'rgba(120,70,40,0.5)'; g.fillRect(0, y, w, 4); } });
    // anime: 배경화식 두 단 칠 — 밝은 빛 웅덩이(타원, 또렷한 경계) + 어두운 바탕, 한쪽 커튼. 실사형의 세로 그라데이션·물건 그림자 무늬와 다르게(2026-11-20 style-diff 로 확인)
    if (style === 'anime') return canvasTex(128, 128, (g, w, h) => {
      const c = { warm: ['#ffe6ae', '#e89a56'], cool: ['#f4faff', '#93b8de'], blinds: ['#fff2cc', '#d99e62'], tv: ['#c4e2ff', '#4f74c8'] }[kind];
      g.fillStyle = c[1]; g.fillRect(0, 0, w, h);
      g.fillStyle = c[0]; g.beginPath(); g.ellipse(w * (0.35 + r() * 0.3), h * 0.28, w * 0.6, h * 0.4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(110,60,100,0.5)'; g.fillRect(r() < 0.5 ? 0 : w * 0.76, 0, w * 0.24, h);
      if (kind === 'blinds') for (let y = 6; y < h; y += 14) { g.fillStyle = 'rgba(150,90,60,0.4)'; g.fillRect(0, y, w, 5); }
      g.fillStyle = 'rgba(60,40,70,0.4)'; g.fillRect(w / 2 - 3, 0, 6, h);
    });
    return canvasTex(128, 128, (g, w, h) => {
      const base = { warm: ['#ffcf8a', '#a8642a'], cool: ['#e8f2ff', '#7d93a8'], blinds: ['#ffe2b0', '#9a6a3a'], tv: ['#9fc4ff', '#2a3a66'] }[kind];
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, base[0]); gr.addColorStop(1, base[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (kind === 'blinds') for (let y = 0; y < h; y += 7) { g.fillStyle = 'rgba(70,40,20,0.35)'; g.fillRect(0, y, w, 2); }
      else { g.fillStyle = 'rgba(30,20,15,0.55)'; for (let i = 0; i < 3; i++) g.fillRect(r() * w * 0.8, h * (0.45 + r() * 0.3), w * (0.12 + r() * 0.2), h); }
      if (style === 'semi' || style === 'photoreal') { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, w, h * 0.08); }
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(w / 2 - 2, 0, 4, h);
    });
  }
  function windowMat(name, kind = 'warm', seed = 1, intensity) {
    return once('win:' + name, () => { const map = windowTex(kind, seed); const m = mat(ctx, 'emissive', { color: '#ffffff', emissive: '#ffffff', emissiveIntensity: intensity ?? K.winE, roughness: 0.3, name }); m.map = map; m.emissiveMap = map; m.userData.styleAware = true; return m; });
  }

  /** 실제 실내(진열창 너머 보이는 가게·방). 원점 = 바닥 앞 가운데, 안쪽은 −z. 형태 처리(카툰 계단 음영·실사 반사·애니 색)가 그대로 먹는다.
   *  kind: store(진열대·냉장고·계산대) · pharmacy · cafe(원탁·의자·펜던트 등) · restaurant(식탁·의자·주방 카운터) · office(책상·모니터) · home(소파·탁자·스탠드) */
  function room({ width = 6, depth = 3.4, height = 3, kind = 'store', light = '#fff2dc', lightIntensity = 10, seed = 1, prefix = 'room' } = {}) {
    const r = mulberry32(seed), parts = new Map(), w = width, zb = -depth, x0 = -w / 2, x1 = w / 2;
    const M = (key, preset, color, extra = {}) => once(`${prefix}:${key}`, () => mat(ctx, preset, { color, name: `${prefix}_${key}`, ...extra }));
    const E = (key, color, ei) => once(`${prefix}:${key}`, () => { const m = mat(ctx, 'emissive', { color: '#ffffff', emissive: color, emissiveIntensity: ei, name: `${prefix}_${key}` }); m.userData.styleAware = true; return m; });  // 조명 기구 자체(작은 면)
    const put = (m, ...g) => { if (!parts.has(m)) parts.set(m, []); parts.get(m).push(...g); };
    const floor = M('floor', kind === 'cafe' || kind === 'home' ? 'wood' : 'ceramic', kind === 'cafe' || kind === 'home' ? '#8d6a4a' : '#c9c4ba', { roughness: 0.35 });
    const wall = M('wall', 'matte', kind === 'cafe' ? '#d9c3a5' : '#e9e4da'), shelf = M('shelf', 'paint', '#dfe2e4', { roughness: 0.4 });
    const wood = M('wood', 'wood', '#8a5a3a'), steel = M('steel', 'steel', '#9a9ea3'), glass = M('glass', 'glass', '#ffffff');
    const prod = ['#d23a2e', '#2e7bd2', '#f2c230', '#2fa35a', '#efefef', '#7a3fb0', '#f07a22', '#3a3a3a'].map((c, i) => M('product_' + i, 'plastic-matte', c, { roughness: 0.55 }));
    put(floor, box(w, 0.04, depth, 0, 0.02, -depth / 2));
    put(wall, box(w, height, 0.06, 0, height / 2, zb + 0.03), box(0.06, height, depth, x0 + 0.03, height / 2, -depth / 2), box(0.06, height, depth, x1 - 0.03, height / 2, -depth / 2), box(w, 0.04, depth, 0, height - 0.02, -depth / 2));
    for (let x = x0 + 0.8; x < x1 - 0.4; x += 1.6) put(E('ceiling_light', '#ffffff', 2.4), box(0.6, 0.03, 0.6, x, height - 0.05, -depth * 0.5));
    const shelfUnit = (sx, sz, len, alongX) => {
      for (let k = 0; k < 4; k++) { const y = 0.25 + k * 0.45; put(shelf, alongX ? box(len, 0.03, 0.42, sx, y, sz) : box(0.42, 0.03, len, sx, y, sz));
        for (let u = -len / 2 + 0.07; u < len / 2 - 0.05; u += 0.09 + r() * 0.05) { if (r() < 0.12) continue; const bh = 0.12 + r() * 0.2, bw = 0.06 + r() * 0.04; put(prod[Math.floor(r() * prod.length)], alongX ? box(bw, bh, 0.22, sx + u, y + bh / 2 + 0.015, sz + (r() - 0.5) * 0.12) : box(0.22, bh, bw, sx + (r() - 0.5) * 0.12, y + bh / 2 + 0.015, sz + u)); } }
      put(shelf, alongX ? box(len, 1.75, 0.04, sx, 0.9, sz - 0.2) : box(0.04, 1.75, len, sx - 0.2, 0.9, sz));
    };
    const chairs = (x, zz, n = 2) => { for (let s = 0; s < n; s++) { const a = (s / n) * Math.PI * 2, cx = x + Math.cos(a) * 0.55, cz = zz + Math.sin(a) * 0.55; put(wood, box(0.4, 0.05, 0.4, cx, 0.46, cz)); put(steel, cyl(0.02, 0.44, cx, 0.22, cz, 6)); } };
    if (kind === 'store' || kind === 'pharmacy') {
      for (let x = x0 + 1.2; x < x1 - 1.0; x += 1.7) shelfUnit(x, -depth * 0.55, Math.min(1.4, depth * 0.45), false);
      shelfUnit(0, zb + 0.32, w - 0.6, true);
      put(wood, box(1.2, 1.0, 0.6, x1 - 0.9, 0.5, -0.8));
      if (kind === 'store') for (let k = 0; k < 3 && x0 + 0.6 + k * 0.75 < x1 - 2; k++) { const fx = x0 + 0.6 + k * 0.75; put(steel, box(0.7, 2.0, 0.6, fx, 1.0, zb + 0.35)); put(E('fridge_light', '#f4fbff', 1.4), box(0.6, 1.7, 0.02, fx, 1.05, zb + 0.08)); put(glass, box(0.62, 1.8, 0.02, fx, 1.05, zb + 0.66)); }
    } else if (kind === 'cafe') {
      for (let x = x0 + 1.0; x < x1 - 0.8; x += 1.9) for (const zz of [-1.0, -Math.min(2.4, depth - 0.9)]) { put(wood, cyl(0.38, 0.04, x, 0.74, zz, 20)); put(steel, cyl(0.03, 0.72, x, 0.37, zz, 8)); chairs(x, zz, 2); }
      put(wood, box(w * 0.5, 1.05, 0.6, w * 0.2, 0.52, zb + 0.5));
      for (let k = 0; k < 3; k++) put(E('pendant', '#ffd9a0', 4), cyl(0.09, 0.12, x0 + w * (0.25 + k * 0.25), height - 0.45, -depth * 0.47, 12));
    } else if (kind === 'office') {
      for (let x = x0 + 1.0; x < x1 - 0.6; x += 1.6) for (const zz of [-1.0, -Math.min(2.3, depth - 0.8)]) { put(wood, box(1.2, 0.04, 0.7, x, 0.74, zz)); put(steel, box(0.04, 0.72, 0.6, x - 0.55, 0.37, zz), box(0.04, 0.72, 0.6, x + 0.55, 0.37, zz)); put(M('monitor', 'plastic-matte', '#222428'), box(0.55, 0.34, 0.03, x, 1.0, zz - 0.2)); put(E('monitor_glow', '#bcd4ff', 1.2), box(0.5, 0.29, 0.005, x, 1.0, zz - 0.18)); }
    } else if (kind === 'home') {
      put(M('sofa', 'fabric', '#6a7a8a'), box(2.0, 0.42, 0.85, 0, 0.21, zb + 0.6), box(2.0, 0.5, 0.2, 0, 0.62, zb + 0.15));
      put(wood, box(1.0, 0.04, 0.55, 0, 0.42, zb + 1.6), box(0.04, 0.4, 0.04, -0.45, 0.2, zb + 1.4), box(0.04, 0.4, 0.04, 0.45, 0.2, zb + 1.8));
      put(steel, cyl(0.015, 1.4, x1 - 0.6, 0.7, zb + 0.4, 6)); put(E('lamp_shade', '#ffd9a0', 3), cyl(0.18, 0.25, x1 - 0.6, 1.45, zb + 0.4, 14));
      shelfUnit(x0 + 0.5, -depth * 0.5, Math.min(1.6, depth * 0.5), false);
    } else { // restaurant
      for (let x = x0 + 0.9; x < x1 - 0.7; x += 1.6) for (const zz of [-0.9, -Math.min(2.1, depth - 1.0)]) { put(wood, box(0.9, 0.04, 0.7, x, 0.72, zz)); put(steel, box(0.04, 0.7, 0.04, x - 0.4, 0.35, zz - 0.3), box(0.04, 0.7, 0.04, x + 0.4, 0.35, zz + 0.3)); for (const s of [-1, 1]) put(steel, cyl(0.16, 0.04, x, 0.45, zz + s * 0.52, 14), cyl(0.025, 0.44, x, 0.22, zz + s * 0.52, 6)); }
      put(wood, box(w - 0.4, 1.0, 0.5, 0, 0.5, zb + 0.45));
      put(steel, box(w - 0.6, 0.06, 0.4, 0, 1.8, zb + 0.25));
    }
    const g = new THREE.Group(); g.name = prefix;
    for (const [m, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list.map((x) => x.index ? x.toNonIndexed() : x)), m); mesh.name = m.name; mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }
    const L = new THREE.PointLight(light, lightIntensity, Math.max(6, depth * 2.2), 2); L.position.set(0, height - 0.4, -depth * 0.5); L.name = `${prefix}_light`; g.add(L);
    g.userData.lights = [L]; return g;
  }

  /** 진열창 앞면(유리 + 세로 문틀 + 위아래 틀). 원점 = 바닥 앞 가운데. toon 은 유리를 빼고 열린 진열창(굴절 유리가 카툰 음영을 가린다). */
  function storefront({ width = 6, height = 3, mullion = 1.6, frame = '#2a2d31', name = 'storefront' } = {}) {
    const fm = once(`${name}:frame`, () => mat(ctx, 'aluminum', { color: frame, roughness: 0.45, name: `${name}_frame` }));
    const gm = once(`${name}:glass`, () => mat(ctx, 'glass', { color: '#ffffff', roughness: 0.04, name: `${name}_pane` }));
    const n = Math.max(1, Math.round(width / mullion)), fl = [];
    for (let k = 0; k <= n; k++) fl.push(box(0.08, height, 0.1, -width / 2 + k * width / n, height / 2, 0.05));
    fl.push(box(width + 0.1, 0.1, 0.12, 0, height, 0.05), box(width + 0.1, 0.12, 0.14, 0, 0.06, 0.05));
    const g = new THREE.Group(); g.name = name;
    const f = new THREE.Mesh(mergeGeometries(fl.map((x) => x.toNonIndexed())), fm); f.name = `${name}_frame`; f.castShadow = true; g.add(f);
    if (!toon) { const p = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.1, 0.02).translate(0, height / 2, 0.02), gm); p.name = `${name}_pane`; g.add(p); }
    return g;
  }

  /** room()/storefront() 묶음을 등록한다(안의 조명도 따로 등록해야 Blender 로 넘어간다). */
  function place(id, group, { position = [0, 0, 0], rotationY = 0, upgrade = { role: 'interior' } } = {}) {
    group.position.fromArray(position); group.rotation.y = rotationY;
    ctx.add(id, group, { upgrade });
    (group.userData.lights || []).forEach((l, i) => ctx.light(`${id}_light${i ? i : ''}`, l));
    return group;
  }

  return { look: K, signTex, sign, windowTex, windowMat, room, storefront, place };
}
