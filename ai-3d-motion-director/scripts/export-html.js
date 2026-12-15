'use strict';
// 표준 프로젝트를 한 파일로 묶는다. 열어 본 장면의 리소스만 수집하고 배포 전에 file:로 다시 검증한다.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {randomUUID} = require('node:crypto');
const {ensureMix} = require('./sound');
const {init, parse} = require('es-module-lexer');
const {ROOT, inside, projectPaths, launchBrowser, openProject, main, parseArgs} = require('./lib');

const media = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif',
  gif:'image/gif',hdr:'application/octet-stream',exr:'application/octet-stream',glb:'model/gltf-binary',
  bin:'application/octet-stream',json:'application/json',wav:'audio/wav',mp3:'audio/mpeg',ogg:'audio/ogg'};
function readLocal(root, file) {
  if (!inside(root,file) || !inside(root,fs.realpathSync(file))) throw Error('프로젝트 밖 참조 ' + file);
  return fs.readFileSync(file);
}
const dataURI = (mime,bytes) => 'data:' + mime + ';base64,' + bytes.toString('base64');
const json = data => JSON.stringify(data).replaceAll('<','\\u003c');

// 순환 의존성을 허용한다. 분석기가 찾은 import 경로만 바꾸므로 주석·문자열·GLSL은 유지된다.
async function modules(root) {
  await init;
  const names = new Map(), imports = {};
  function add(file) {
    if (names.has(file)) return names.get(file);
    if (!/\.m?js$/i.test(file)) throw Error('JS 모듈만 지원합니다 ' + file);
    const id = 's' + names.size;
    names.set(file,id);
    let code = readLocal(root,file).toString('utf8');
    const [refs] = parse(code,file);
    for (const {s,e,n,d} of refs.reverse()) {
      if (d === -2) continue; // import.meta
      if (!n) throw Error('동적 import 경로를 문자열로 지정하세요 ' + path.relative(root,file));
      const dest = n === 'three' ? path.join(root,'vendor/three/build/three.module.min.js')
        : n.startsWith('three/addons/') ? path.join(root,'vendor/three/examples/jsm',n.slice(13))
        : /^\.\.?\//.test(n) ? path.resolve(path.dirname(file),n) : null;
      if (!dest) throw Error('지원하지 않는 모듈 경로 ' + n);
      const alias = add(dest);
      code = code.slice(0,s) + (d < 0 ? alias : JSON.stringify(alias)) + code.slice(e);
    }
    imports[id] = dataURI('text/javascript;charset=utf-8',Buffer.from(code));
    return id;
  }
  const three = add(path.join(root,'vendor/three/build/three.module.min.js'));
  const boot = add(path.join(root,'runtime/director.js'));
  const scene = add(path.join(root,'scene.js'));
  return {imports,three,boot,scene};
}

async function collect(root,browser) {
  const files = new Map(), invalid = new Set();
  const h = await openProject(root,{browser,quiet:true,width:800,height:450,
    async beforeNavigate(page,origin) {
      await page.route('**/*',route=>{
        const u = new URL(route.request().url());
        if (u.protocol === 'blob:' || u.protocol === 'data:') return route.continue();
        if (u.origin !== origin) { invalid.add(u.origin); return route.abort(); }
        const name = decodeURIComponent(u.pathname.slice(1));
        const type = media[path.extname(name).slice(1).toLowerCase()];
        if (type) files.set(name,type);
        else if (!/^(?:index\.html|runtime\/player\.css)$|\.m?js$/i.test(name)) invalid.add(name);
        return route.continue();
      });
    }});
  try {
    if (h.errors.length || invalid.size) throw Error([...invalid,...h.errors].join(' | '));
    return {meta:h.meta,files};
  } finally { await h.close(); }
}

async function mixForHTML(root,duration) {
  const file=path.join(root,'sound.json');
  const cfg=fs.existsSync(file)?JSON.parse(readLocal(root,file).toString('utf8').replace(/^\uFEFF/,'')):{};
  if (cfg.mode==='none') return null;
  const mix=path.join(root,'out/sound/mix.wav');
  const configured=cfg.music?.file || cfg.ambience?.length || cfg.cues?.length || cfg.voice?.length;
  if (configured) {
    const res=await ensureMix(root,{duration});
    return res?.mix ?? null;
  }
  // 미리 섞어 둔 단일 음원도 그대로 쓸 수 있다.
  return fs.existsSync(mix) ? mix : null;
}

function markup(root,graph,{meta,files},mix) {
  const mediaMap = Object.create(null);
  for (const [name,mime] of files) mediaMap[name] = dataURI(mime,readLocal(root,path.resolve(root,name)));
  const sound = mix ? dataURI('audio/wav',readLocal(root,mix)) : null;
  const notices = [fs.readFileSync(path.join(ROOT,'LICENSE'),'utf8'),readLocal(root,path.join(root,'vendor/three/LICENSE')).toString('utf8')];
  const audioCredits = path.join(root,'out/sound/CREDITS.txt');
  if (mix && fs.existsSync(audioCredits)) notices.push(readLocal(root,audioCredits).toString('utf8'));
  const credits = path.join(root,'credits.txt');
  if (fs.existsSync(credits)) notices.push(readLocal(root,credits).toString('utf8'));
  const fields = {
    title:meta.title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    credits:notices.join('\n\n').replaceAll('-->','-- >'),
    css:readLocal(root,path.join(root,'runtime/player.css')).toString('utf8').replace(/<\/style/gi,'<\\/style'),
    map:json({imports:graph.imports}), resources:json(mediaMap), sound:json(sound),
    three:graph.three,boot:graph.boot,scene:graph.scene
  };
  return fs.readFileSync(path.join(ROOT,'templates/portable.html'),'utf8').replace(/\{\{(\w+)\}\}/g,(_,key)=>fields[key]);
}

async function verify(browser,file,meta) {
  const url = pathToFileURL(file).href;
  const ctx = await browser.newContext({offline:true,viewport:{width:800,height:450}});
  const errors = [];
  try {
    const page = await ctx.newPage();
    page.on('request',r=>{if (r.url() !== url && !/^(data|blob):/.test(r.url())) errors.push(r.url().slice(0,200));});
    page.on('pageerror',e=>errors.push(e.message.slice(0,250)));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,250));});
    await page.goto(url);
    await page.waitForFunction(()=>window.__portableReady || window.__portableError,null,{timeout:45000});
    const result = await page.evaluate(async ()=>{
      if (window.__portableError) throw Error(window.__portableError);
      const d=window.__director;
      if(!d.playing) throw Error('자동 재생 실패');
      const points=[0,d.duration*.5,...(d.meta.beats||[]).map(b=>b.t),d.duration-1/d.fps];
      for(const t of points) d.seek(t);
      d.seek(0);
      d.play();
      const audio=document.querySelector('audio');
      if(audio) {
        audio.muted=true;
        document.querySelector('#sound').click();
        if (audio.error) throw Error('소리 디코딩 실패');
        if (audio.readyState < 2) await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('소리 준비 시간 초과')),8000);
          audio.onloadeddata=()=>{clearTimeout(timer);resolve();};
          audio.onerror=()=>{clearTimeout(timer);reject(Error('소리 디코딩 실패'));};
        });
        if (audio.paused) throw Error('내장 소리 재생 실패');
      }
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return [d.meta.style,d.duration,!!document.querySelector('.d3-stage canvas')];
    });
    if (errors.length) throw Error(errors.join(' | '));
    if (result[0]!==meta.style || result[1]!==meta.duration || !result[2]) throw Error('원본과 HTML의 장면 정보가 다릅니다.');
  } catch(e) {
    throw Error('오프라인 재생 검사 실패 ' + [e.message,...errors].join(' | ').slice(0,700));
  } finally { await ctx.close(); }
}

async function exportHTML(dir) {
  const paths = projectPaths(dir), root = fs.realpathSync(paths.project);
  const graph = await modules(root);
  const out = path.join(root,'out');
  fs.mkdirSync(out,{recursive:true});
  if (!inside(root,fs.realpathSync(out))) throw Error('out 경로가 프로젝트 밖입니다.');
  const dest = path.join(out,'scene.html'),tmp = path.join(out,'.player-'+randomUUID()+'.html');
  const browser = await launchBrowser({quiet:true});
  try {
    const info = await collect(root,browser);
    const mix = await mixForHTML(root,info.meta.duration);
    fs.writeFileSync(tmp,markup(root,graph,info,mix),{flag:'wx'});
    await verify(browser,tmp,info.meta);
    fs.renameSync(tmp,dest);
    console.log('[완료] ' + dest + ' · ' + info.meta.style + ' · ' + (fs.statSync(dest).size / 1e6).toFixed(2) + 'MB · 오프라인 로딩·탐색 시험 완료. 전체 재생과 시각 판정은 별도입니다.');
    return dest;
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    await browser.close();
  }
}

module.exports = {exportHTML,modules,mixForHTML};
if (require.main === module) main(async()=>{
  const o = parseArgs(process.argv.slice(2));
  if (o._.length !== 1) throw Error('사용법: node scripts/export-html.js <프로젝트>');
  await exportHTML(o._[0]);
});
