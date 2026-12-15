'use strict';
// 형태별로 따로 그렸다고 표시한(styleAware) 그림이 실제로 형태마다 다른지 비교한다(2026-11-20).
//   node scripts/style-diff.js <형태A 프로젝트> <형태B 프로젝트> [--threshold 0.97]
// 같은 내용 뼈대를 semi·anime·toon 처럼 여러 형태로 만들 때, 이름이 같은 styleAware 재질의 그림(map)을 16×16 으로 줄여
// 밝기 무늬(상관계수)와 평균 색을 비교한다. 무늬가 거의 같고(상관 ≥ threshold) 색도 비슷하면 "형태별로 안 바뀐 그림"으로 본다.
// rain-alley-v2 에서 먼 창 그림이 실사형·애니풍에서 색감만 다르고 같았는데 styleAware 표시 때문에 check 를 통과했다 → 이 비교로 잡는다.
// 결과: <형태A>/out/check/style_diff.json. 같은 그림이 하나라도 있으면 경고(종료 코드 0, 판정은 사람이 — 형태와 상관없어야 하는 그림이면 그대로 둔다).
const path = require('node:path');
const { openProject, writeJSON, parseArgs, main } = require('./lib');

async function signatures(dir) {
  const h = await openProject(dir);
  try {
    const style = h.meta.style || 'semi';
    const list = await h.page.evaluate(() => {
      const out = {}, cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d', { willReadFrequently: true });
      window.__director.scene.traverse((o) => {
        if (!o.material) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!m.userData?.styleAware || out[m.name]) continue;
          const img = (m.map || m.emissiveMap)?.image;
          if (!img || !(img.width > 0)) { out[m.name] = { noMap: true }; continue; }
          g.clearRect(0, 0, 16, 16); g.drawImage(img, 0, 0, 16, 16);
          const d = g.getImageData(0, 0, 16, 16).data, lum = [], rgb = [0, 0, 0];
          for (let i = 0; i < 256; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; lum.push(0.2126 * r + 0.7152 * gg + 0.0722 * b); rgb[0] += r; rgb[1] += gg; rgb[2] += b; }
          out[m.name] = { lum, rgb: rgb.map((v) => v / 256) };
        }
      });
      return out;
    });
    return { style, list };
  } finally { await h.close(); }
}

function corr(a, b) {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  if (saa < 1e-6 && sbb < 1e-6) return Math.abs(ma - mb) < 8 ? 1 : 0;   // 둘 다 단색
  return saa < 1e-6 || sbb < 1e-6 ? 0 : sab / Math.sqrt(saa * sbb);
}

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['threshold'], flags: [] });
  const [A, B] = o._;
  if (!A || !B) throw new Error('사용법: node scripts/style-diff.js <형태A 프로젝트> <형태B 프로젝트>');
  const thr = Number(o.threshold) || 0.97;
  const a = await signatures(A), b = await signatures(B);
  const pairs = [], same = [];
  for (const [name, sa] of Object.entries(a.list)) {
    const sb = b.list[name];
    if (!sb || sa.noMap || sb.noMap) continue;
    const c = corr(sa.lum, sb.lum), dc = Math.max(...sa.rgb.map((v, i) => Math.abs(v - sb.rgb[i]))) / 255;
    const p = { name, corr: +c.toFixed(3), colorDiff: +dc.toFixed(3), same: c >= thr && dc < 0.12 };
    pairs.push(p); if (p.same) same.push(p);
  }
  const onlyA = Object.keys(a.list).filter((n) => !b.list[n]).length, onlyB = Object.keys(b.list).filter((n) => !a.list[n]).length;
  const share = pairs.length ? +(same.length / pairs.length).toFixed(3) : null;
  const report = { a: { project: path.resolve(A), style: a.style }, b: { project: path.resolve(B), style: b.style }, threshold: thr, compared: pairs.length, same: same.length, share, onlyA, onlyB, pairs };
  const out = path.join(path.resolve(A), 'out', 'check', 'style_diff.json');
  await writeJSON(out, report);
  if (!pairs.length) {
    console.log('[결과] 측정 불가 · 비교할 공통 재질 그림이 없습니다. 같은 시각의 시트를 직접 비교하세요.');
    return;
  }
  console.log(`[정보] ${a.style} 대 ${b.style}: 이름이 같은 styleAware 그림 ${pairs.length}쌍 비교, 사실상 같은 그림 ${same.length}쌍(${(share * 100).toFixed(0)}%) · 한쪽에만 있는 재질 ${onlyA}/${onlyB}`);
  if (same.length) console.log(`[정보] 같은 그림: ${same.slice(0, 12).map((p) => `${p.name}(상관 ${p.corr})`).join(', ')}${same.length > 12 ? ' …' : ''}`);
  if (same.length) console.log(`[경고] styleAware 로 표시했지만 ${a.style}·${b.style} 에서 같은 그림 ${same.length}개 — 형태별 그리기(kit/lit.js LIT_LOOK 등)를 실제로 다르게 하세요. 색 보정만 다른 것은 형태 차이가 아닙니다.`);
  else console.log('[결과] 비교한 재질 그림 중 같은 그림이 없습니다.');
  console.log(`[완료] ${out}`);
});
