'use strict';
// 기존 데모와 동봉한 애니메이션풍 스틸로 갤러리를 만든다. --reuse 는 기존 JPG로 표시만 갱신한다.
//   node scripts/style-gallery.js [--demo examples/transport-styles] [--times 3.5,6.5] [--source blender|preview]
// 결과: gallery/<style>.jpg(대표 장면), gallery/<style>_<n>.jpg, gallery/styles.png(표현 4종·시점 변형 2종), gallery/styles.html
// 스타일 질문 때 styles.png 를 사용자에게 보여 준다(references/styles.md §1).
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT, launchBrowser, runFFmpeg, parseArgs, main } = require('./lib');

const STYLES = [
  ['photoreal', '실사 (포토리얼)', '촬영한 듯한 렌즈와 빛, 거리와 재질에 따라 달라지는 반사'],
  ['semi', '세미리얼', '실제에 가까운 재질과 빛, 낮고 느린 다큐멘터리 카메라'],
  ['anime', '일본 애니메이션풍', '사실적인 비례에 그림 같은 색과 빛, 서정적인 분위기'],
  ['toon', '3D 카툰', '선명한 색과 외곽선, 통통 튀는 등장과 말풍선'],
  ['miniature', '미니어처 모형', '내려다보는 모형, 앞뒤가 흐린 틸트시프트'],
  ['iso', '아이소메트릭', '원근 없는 고정 각도 도식, 구역 강조와 이름표'],
];

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['demo', 'times', 'source'], flags: ['reuse'] });
  const demo = path.resolve(o.demo || path.join(ROOT, 'examples', 'transport-styles'));
  const times = (o.times || '3.5,6.5').split(',').map(Number);
  const out = path.join(ROOT, 'gallery');
  await fs.mkdir(out, { recursive: true });
  const cards = [];
  for (const [id, name, desc] of STYLES) {
    if (id === 'photoreal') {
      cards.push({id, name, desc, imgs:['photoreal.jpg'], engine:'별도 풍경 예시 · 실시간 3D'});
      continue;
    }
    if (id === 'anime') {
      cards.push({id, name, desc, imgs:['anime.jpg'], engine:'별도 풍경 예시 · Blender EEVEE'});
      continue;
    }
    const proj = path.join(demo, id);
    const blender = path.join(proj, 'out', 'blender-upgrade_semi.mp4');
    const preview = path.join(proj, 'out', 'threejs-preview.mp4');
    const src = o.source === 'preview' ? preview : (fsSync.existsSync(blender) ? blender : preview);
    if (!o.reuse && !fsSync.existsSync(src)) throw new Error(`${id}: 영상이 없습니다(${src}). render-preview.js 또는 blender-upgrade.js 를 먼저 실행하세요.`);
    const imgs = [];
    for (let i = 0; i < times.length; i++) {
      const f = path.join(out, `${id}_${i + 1}.jpg`);
      if (!o.reuse) await runFFmpeg(['-ss', String(times[i]), '-i', src, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '3', f]);
      imgs.push(f);
    }
    if (!o.reuse) await fs.copyFile(imgs[imgs.length - 1], path.join(out, `${id}.jpg`));
    cards.push({ id, name, desc, imgs: imgs.map((f) => path.basename(f)),
      preview: fsSync.existsSync(preview) ? path.relative(out, preview).split(path.sep).join('/') : null, blender: fsSync.existsSync(blender) ? path.relative(out, blender).split(path.sep).join('/') : null,
      engine: src === blender ? 'Blender EEVEE' : 'Three.js 미리보기' });
  }
  const file = path.join(out, 'styles.html');
  await fs.writeFile(file, html(cards, times), 'utf8');
  const browser = await launchBrowser({quiet:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:810},colorScheme:'dark'});
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(async () => {
      document.body.classList.add('sheet');
      await Promise.all([...document.images].map(i => i.decode()));
      await document.fonts.ready;
    });
    await page.locator('main').screenshot({path:path.join(out,'styles.png')});
    await page.evaluate(() => document.body.classList.remove('sheet'));
    for (const width of [360,1280]) {
      await page.setViewportSize({width,height:800});
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('갤러리 너비 초과');
    }
  } finally { await browser.close(); }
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
.grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,355px),1fr)); gap:18px; }
.card { background:var(--card); border:1px solid var(--line); border-radius:14px; overflow:hidden; }
.card img { display:block; width:100%; aspect-ratio:16/9; object-fit:cover; background:#000; }
.thumbs { display:grid; grid-template-columns:repeat(${times.length - 1 || 1},1fr); gap:2px; }
.body { padding:14px 16px 16px; }
.body h2 { margin:0 0 4px; font-size:20px; }
.body h2 small { font-size:13px; color:var(--muted); font-weight:500; margin-left:6px; }
.body p { margin:0 0 10px; color:var(--muted); }
.links a { color:var(--accent); margin-right:14px; font-weight:600; text-decoration:none; }
.delivery { margin:18px 0 0; color:var(--muted); font-size:15px } .delivery b{color:var(--fg)}
.sheet main { max-width:1440px; padding:24px 32px; } .sheet .body {padding:9px 14px} .sheet .grid{gap:14px} .sheet p.lead{margin:0 0 12px}
.sheet .thumbs,.sheet .links,.sheet small { display:none; }
.sheet .body p { margin:0; }
</style></head><body><main>
<h1>3D 스타일 고르기</h1>
<p class="lead">원하는 분위기를 고르거나 추천을 요청하세요. 실사와 일본 애니메이션풍은 별도의 풍경 예시입니다.</p>
<div class="grid">
${cards.map((c) => `<section class="card">
  <img src="${esc(c.imgs[c.imgs.length - 1])}" alt="${esc(c.name)} 대표 장면">
  <div class="thumbs">${c.imgs.slice(0, -1).map((f, i) => `<img src="${esc(f)}" alt="${esc(c.name)} ${times[i]}초 장면">`).join('')}</div>
  <div class="body"><h2>${esc(c.name)}<small>${esc(c.id)} · ${esc(c.engine)}</small></h2><p>${esc(c.desc)}</p>
  <div class="links">${c.preview ? `<a href="${esc(c.preview)}">미리보기 영상</a>` : ''}${c.blender ? `<a href="${esc(c.blender)}">Blender 영상</a>` : ''}</div></div>
</section>`).join('\n')}
</div>
<p class="delivery"><b>출력 방식</b>　단일 HTML 기본　·　빠른 MP4　·　Blender 고품질 MP4</p>
</main></body></html>
`;
}
