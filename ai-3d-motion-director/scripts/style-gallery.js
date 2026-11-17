'use strict';
// 스타일 갤러리 만들기: 같은 내용 뼈대로 만든 스타일 데모 4편에서 장면을 뽑아 gallery/ 에 그림·HTML 을 만든다.
//   node scripts/style-gallery.js [--demo examples/transport-styles] [--times 3.5,6.5] [--source blender|preview]
// 결과: gallery/<style>.jpg(대표 장면), gallery/<style>_<n>.jpg, gallery/styles.png(2×2 비교판), gallery/styles.html
// 스타일 질문 때 styles.png 를 사용자에게 보여 준다(references/styles.md §1).
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { ROOT, launchBrowser, contactSheet, runFFmpeg, parseArgs, main } = require('./lib');

const STYLES = [
  ['semi', '세미리얼', '실제에 가까운 재질과 빛, 낮고 느린 다큐멘터리 카메라'],
  ['toon', '애니메이션풍', '선명한 색과 외곽선, 통통 튀는 등장과 말풍선'],
  ['miniature', '미니어처 모형', '내려다보는 모형, 앞뒤가 흐린 틸트시프트'],
  ['iso', '아이소메트릭', '원근 없는 고정 각도 도식, 구역 강조와 이름표'],
];

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['demo', 'times', 'source'], flags: [] });
  const demo = path.resolve(o.demo || path.join(ROOT, 'examples', 'transport-styles'));
  const times = (o.times || '3.5,6.5').split(',').map(Number);
  const out = path.join(ROOT, 'gallery');
  await fs.mkdir(out, { recursive: true });
  const cells = [], cards = [];
  for (const [id, name, desc] of STYLES) {
    const proj = path.join(demo, id);
    const blender = path.join(proj, 'out', 'blender-upgrade_semi.mp4');
    const preview = path.join(proj, 'out', 'threejs-preview.mp4');
    const src = o.source === 'preview' ? preview : (fsSync.existsSync(blender) ? blender : preview);
    if (!fsSync.existsSync(src)) throw new Error(`${id}: 영상이 없습니다(${src}). render-preview.js 또는 blender-upgrade.js 를 먼저 실행하세요.`);
    const imgs = [];
    for (let i = 0; i < times.length; i++) {
      const f = path.join(out, `${id}_${i + 1}.jpg`);
      await runFFmpeg(['-ss', String(times[i]), '-i', src, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '3', f]);
      imgs.push(f);
    }
    await fs.copyFile(imgs[imgs.length - 1], path.join(out, `${id}.jpg`));
    const png = path.join(out, `_${id}.png`);
    await runFFmpeg(['-ss', String(times[times.length - 1]), '-i', src, '-frames:v', '1', '-vf', 'scale=960:-2', png]);
    cells.push({ file: png, label: `${name} — ${desc}` });
    cards.push({ id, name, desc, imgs: imgs.map((f) => path.basename(f)),
      preview: path.relative(out, preview).split(path.sep).join('/'), blender: fsSync.existsSync(blender) ? path.relative(out, blender).split(path.sep).join('/') : null,
      engine: src === blender ? 'Blender EEVEE' : 'Three.js 미리보기' });
  }
  const browser = await launchBrowser({ quiet: true });
  try {
    await contactSheet(browser, cells, { columns: 2, cellWidth: 900, title: '스타일 고르기 — 같은 내용(옛날과 오늘날의 교통수단), 다른 스타일 · 5번째 선택지: AI 추천', out: path.join(out, 'styles.png') });
  } finally { await browser.close(); }
  for (const [id] of STYLES) await fs.rm(path.join(out, `_${id}.png`), { force: true });
  await fs.writeFile(path.join(out, 'styles.html'), html(cards, times), 'utf8');
  console.log(`[완료] ${path.join(out, 'styles.png')}\n       ${path.join(out, 'styles.html')}`);
});

function html(cards, times) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>3D 스타일 갤러리</title>
<style>
:root { --bg:#f5f3ef; --fg:#1d1f24; --muted:#5d636e; --card:#fff; --line:#e2ddd3; --accent:#c8553d; }
@media (prefers-color-scheme: dark) { :root { --bg:#14161a; --fg:#eceef2; --muted:#9aa2ae; --card:#1d2026; --line:#2b3039; --accent:#ff8a65; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font-family:"Pretendard","Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif; line-height:1.55; }
main { max-width:1200px; margin:0 auto; padding:32px 16px 48px; }
h1 { font-size:28px; margin:0 0 6px; letter-spacing:-0.01em; }
p.lead { color:var(--muted); margin:0 0 24px; }
.grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr)); gap:18px; }
.card { background:var(--card); border:1px solid var(--line); border-radius:14px; overflow:hidden; }
.card img { display:block; width:100%; aspect-ratio:16/9; object-fit:cover; background:#000; }
.thumbs { display:grid; grid-template-columns:repeat(${times.length - 1 || 1},1fr); gap:2px; }
.body { padding:14px 16px 16px; }
.body h2 { margin:0 0 4px; font-size:20px; }
.body h2 small { font-size:13px; color:var(--muted); font-weight:500; margin-left:6px; }
.body p { margin:0 0 10px; color:var(--muted); }
.links a { color:var(--accent); margin-right:14px; font-weight:600; text-decoration:none; }
.ai { margin-top:18px; padding:14px 16px; border:1px dashed var(--line); border-radius:14px; color:var(--muted); }
</style></head><body><main>
<h1>3D 스타일 고르기</h1>
<p class="lead">같은 내용(초3 사회 "옛날과 오늘날의 교통수단")을 네 가지 스타일로 만든 10초 데모입니다. 위쪽 큰 그림은 ${times[times.length - 1]}초, 작은 그림은 ${times.slice(0, -1).join('·')}초 장면입니다.</p>
<div class="grid">
${cards.map((c) => `<section class="card">
  <img src="${esc(c.imgs[c.imgs.length - 1])}" alt="${esc(c.name)} 스타일 ${times[times.length - 1]}초 장면">
  <div class="thumbs">${c.imgs.slice(0, -1).map((f, i) => `<img src="${esc(f)}" alt="${esc(c.name)} ${times[i]}초 장면">`).join('')}</div>
  <div class="body"><h2>${esc(c.name)}<small>${esc(c.id)} · ${esc(c.engine)}</small></h2><p>${esc(c.desc)}</p>
  <div class="links"><a href="${esc(c.preview)}">미리보기 영상</a>${c.blender ? `<a href="${esc(c.blender)}">Blender 영상</a>` : ''}</div></div>
</section>`).join('\n')}
</div>
<div class="ai"><b>AI 추천</b> — 주제·대상·목적에 맞춰 AI 가 고릅니다(제품·과학 실물 → 세미리얼, 저학년·이야기 → 애니메이션풍, 마을·장소 전경 → 미니어처, 구조·배치·비교 → 아이소메트릭).</div>
</main></body></html>
`;
}
