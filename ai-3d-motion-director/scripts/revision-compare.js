'use strict';
// node scripts/revision-compare.js <프로젝트> --save 초안 | --against 초안
// 원본 PNG와 보고서를 보존하고, 같은 프레임 번호가 아닌 같은 재생 시각을 비교한다.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { main, parseArgs } = require('./lib');

async function safe(item, directory = false) {
  const stat = await fs.lstat(item);
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile()))
    throw Error('실제 검수 폴더와 일반 파일만 사용할 수 있습니다. ' + item);
  return item;
}

async function inspect(folder, saved = false) {
  await safe(folder, true);
  const raw = await fs.readFile(await safe(path.join(folder, 'report.json')));
  const { frames, review, meta } = JSON.parse(raw);
  const fps = review.fps, ids = review.plan.frames;
  if (!(Number.isFinite(fps) && fps > 0 && Array.isArray(ids) && ids.length &&
        Array.isArray(frames) && ids.length === frames.length))
    throw Error('검수 시각과 원본 파일 목록을 확인하세요.');
  const quality = review.quality ?? review.photoreal;
  const items = new Map(), seen = new Set();
  for (const [i, file] of frames.entries()) {
    const name = path.basename(file);
    if (seen.has(name.toLowerCase()) || !/^[\p{L}\p{N}_.-]+\.png$/iu.test(name) ||
        (!saved && path.resolve(file) !== path.join(folder, name)))
      throw Error('검수 폴더 안의 원본 PNG만 허용합니다. ' + file);
    seen.add(name.toLowerCase());
    const frame = ids[i], t = frame / fps;
    if (!Number.isSafeInteger(frame) || frame < 0 || items.has(t.toFixed(8)))
      throw Error('잘못되었거나 중복된 검수 시각입니다.');
    const data = await fs.readFile(await safe(path.join(folder, name)));
    if (data.length < 57 || data.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
        data.toString('ascii', 12, 16) !== 'IHDR' || !data.readUInt32BE(16) || !data.readUInt32BE(20) ||
        data.toString('hex', data.length - 12) !== '0000000049454e44ae426082')
      throw Error('원본 PNG 형식을 확인하세요. ' + name);
    const sample = quality?.samples?.[i], reasons = sample?.reasons ?? [];
    if (sample?.sha256 && (sample.file !== name || sample.frame !== frame ||
        createHash('sha256').update(data).digest('hex') !== sample.sha256))
      throw Error('검사 당시 원본과 일치하지 않습니다. ' + name);
    items.set(t.toFixed(8), { name, why: reasons.join(' · '), size: data.readUInt32BE(16)+'×'+data.readUInt32BE(20) });
  }
  const label = [meta.style || '기본', meta.duration+'초', fps+'fps',
    ({partial:'부분 검사', full:'전체 검사'})[quality?.scope] || '검사 범위 미기록'].join(' · ');
  return { raw, items, label };
}

function comparison(before, after, name) {
  const union = new Set([...before.items.keys(), ...after.items.keys()]);
  const rows = [...union].sort((a,b)=>a-b).map(t=>[+t,before.items.get(t),after.items.get(t)]);
  const pairs = rows.filter(([,a,b])=>a && b).length;
  const data = JSON.stringify({name, rows, before:before.label, after:after.label}).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>수정 전후 비교</title>
<style>
*{box-sizing:border-box}body{max-width:1200px;margin:auto;padding:4vw 3vw;background:#111518;color:#e1e9ed;font:16px/1.6 system-ui}
h1{font-size:clamp(22px,4vw,36px);margin:0}b,a{color:#9fe1ce}p{margin:.5em 0;color:#c0c9d0}
nav,footer{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:1em 0}button,select{font:inherit;color:inherit;background:#232d34;border:1px solid #55616a;border-radius:9px;padding:6px 12px;cursor:pointer}
select{flex:1;min-width:100px}button:disabled{opacity:.4}figure{position:relative;margin:0;background:black;overflow:hidden;border-radius:10px;--split:50%}
img{width:100%;display:block}#old{position:absolute;inset:0;height:100%;object-fit:contain;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
figure:after{content:"";position:absolute;inset:0 auto 0 var(--split);width:2px;background:#fff9}
input{width:100%;accent-color:#9fe1ce;cursor:ew-resize}footer{justify-content:space-between}
</style>
<h1>수정 전후 비교</h1><p id="info"></p>
<b>동일 시각 ${pairs}개 · 수정 전만 ${before.items.size-pairs}개 · 수정 후만 ${after.items.size-pairs}개</b>
<nav><button id="prev">이전</button><select id="time" aria-label="비교 시각"></select><button id="next">다음</button></nav>
<figure id="stage"><img id="fresh" alt="수정 후"><img id="old" alt="수정 전"></figure>
<input id="split" aria-label="왼쪽 수정 전 화면 비율" type="range" value="50" min="0" max="100">
<footer><a id="left" target="_blank" rel="noopener"></a><a id="right" target="_blank" rel="noopener"></a></footer>
<p id="why"></p>
<script>
const {name,rows,before,after}=${data};
const el=id=>document.getElementById(id), time=el('time'), split=el('split');
el('info').textContent='수정 전 ('+name+') '+before+'  →  수정 후 '+after;
rows.forEach(([t,a,b],i)=>time.add(new Option(t+'초'+(!a?' · 수정 후만':!b?' · 수정 전만':''),i)));
function show(i){
 time.selectedIndex=i;
 const [,a,b]=rows[i];
 el('prev').disabled=i===0;el('next').disabled=i===rows.length-1;
 for(const [v,id,txt,prefix] of [[a,'left','수정 전','../revisions/'+encodeURIComponent(name)+'/'],[b,'right','수정 후','./']]){
  const link=el(id);link.textContent=txt+(v?' 원본 '+v.size+' ↗':' 표본 없음');
  if(v)link.href=prefix+encodeURIComponent(v.name);else link.removeAttribute('href');
 }
 el('fresh').src=(b?el('right'):el('left')).href;el('old').src=(a?el('left'):el('right')).href;
 split.disabled=!a||!b;split.oninput();
 el('why').textContent=[a&&b&&a.size!==b.size?'해상도가 다릅니다. 원본도 확인하세요.':'',b?.why||a?.why].filter(Boolean).join(' ');
}
split.oninput=()=>el('stage').style.setProperty('--split',(split.disabled?0:split.value)+'%');
time.onchange=()=>show(time.selectedIndex);
el('prev').onclick=()=>show(time.selectedIndex-1);el('next').onclick=()=>show(time.selectedIndex+1);
show(Math.max(0,rows.findIndex(([,a,b])=>a&&b)));
</script></html>`;
}

async function run(argv) {
  const args = parseArgs(argv,{values:['save','against']});
  const name = args.save ?? args.against;
  if (args._.length !== 1 || (args.save != null) === (args.against != null) ||
      !/^[\p{L}\p{N}_-][\p{L}\p{N}_. -]{0,63}$/u.test(name) || /[. ]$/.test(name) ||
      /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))
    throw Error('사용법은 revision-compare.js <프로젝트> --save <이름> 또는 --against <이름>입니다.');
  const out = await safe(path.resolve(args._[0],'out'),true);
  const check = path.join(out,'check'), root = path.join(out,'revisions'), dest = path.join(root,name);
  const current = await inspect(check);
  if (args.save) await fs.mkdir(root,{recursive:true});
  await safe(root,true);
  if (args.save) {
    await fs.mkdir(dest);
    for (const {name:file} of current.items.values())
      await fs.copyFile(path.join(check,file),path.join(dest,file),fs.constants.COPYFILE_EXCL);
    await fs.writeFile(path.join(dest,'report.json'),current.raw,{flag:'wx'});
    return dest;
  }
  const previous = await inspect(dest,true);
  const file = path.join(check,'compare.html');
  const tmp = path.join(check,'.compare-'+process.pid+'.tmp');
  await fs.writeFile(tmp,comparison(previous,current,name),{flag:'wx'});
  await fs.rename(tmp,file);
  return file;
}
module.exports = { run };
if (require.main === module) main(async()=>console.log('[완료]',await run(process.argv.slice(2))));
