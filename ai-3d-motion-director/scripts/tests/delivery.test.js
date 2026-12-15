'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('../lib');
const {outputMode} = require('../pipeline');
const {modules,mixForHTML} = require('../export-html');
const {readReferences} = require('../photo-references');

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'ai3d-html-'));
  t.after(()=>{
    if(path.dirname(root)===path.resolve(os.tmpdir()) && path.basename(root).startsWith('ai3d-html-'))
      fs.rmSync(root,{recursive:true,force:true});
  });
  const dir = path.join(root,'소재 시험');
  const run = (name,...args)=>execFileSync(process.execPath,[path.join(__dirname,'..',name),...args],{encoding:'utf8',stdio:'pipe'});
  return {root,dir,run};
}

test('기본은 HTML, MP4와 Blender는 별도 선택, 이전의 품질 옵션은 Blender로 연결',()=>{
  assert.equal(outputMode({}),'html');
  assert.equal(outputMode({output:'mp4'}),'mp4');
  assert.equal(outputMode({output:'blender'}),'blender');
  assert.equal(outputMode({quality:'draft'}),'blender');
  assert.throws(()=>outputMode({output:'html',samples:'8'}));
  assert.throws(()=>outputMode({output:'photoreal'}));
});

test('실사 전용 기록을 만들어 두고 재생성 때 보존하며 파일 누락·파싱 실패는 경고한다',async t=>{
  const {dir,run}=project(t);
  const file=path.join(dir,'photo-references.json');
  run('new-project.js',dir,'--style','semi');
  assert.ok(!fs.existsSync(file));
  assert.ok((await readReferences(dir)).warnings.length);
  run('new-project.js',dir,'--style','photoreal','--force');
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).targets,[]);
  fs.writeFileSync(file,'{"기록중":');
  run('new-project.js',dir,'--style','photoreal','--force');
  assert.equal(fs.readFileSync(file,'utf8'),'{"기록중":');
  assert.ok((await readReferences(dir)).warnings.length);
});

test('실사 검사에서 원본·컷 양쪽·단색 임시 형상을 기록하되 실사 합격으로 처리하지 않는다',t=>{
  const {dir,run}=project(t);
  run('new-project.js',dir,'--style','photoreal','--duration','2');
  fs.writeFileSync(path.join(dir,'scene.js'),`
    export default {
      meta:{title:'전환',width:640,height:360,fps:20,duration:2,style:'photoreal',
        beats:[{t:.5,cut:true,label:'첫 컷'},{t:1.25,cut:true,label:'둘째 컷'}]},
      build(ctx){
        const T=ctx.THREE;
        ctx.add('cube',new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()),{important:true});
        ctx.light('lamp',new T.HemisphereLight(0xffffff,0x888888,2));
      },
      timeline(tl){tl.camera({position:[[0,[0,0,4]]],target:[[0,[0,0,0]]]});}
    };`);
  run('check.js',dir);
  const out=path.join(dir,'out','check');
  const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
  const photo=report.review.photoreal;
  assert.equal(photo.visualReview,'pending');
  assert.equal(photo.scope,'full');
  assert.deepEqual(photo.audit.canvas,[640,360]);
  assert.equal(photo.references.compared,0);
  assert.ok(report.issues.some(i=>i.code==='photo_references'));
  assert.ok(report.issues.some(i=>i.code==='photo_plain' && i.ids.includes('cube')));
  assert.ok([9,10,11,24,25,26].every(f=>photo.samples.some(s=>s.frame===f)));
  const md=fs.readFileSync(path.join(out,'photoreal.md'),'utf8');
  assert.ok(md.includes('(../../photo-references.json)'));
  for(const s of photo.samples){
    const png=fs.readFileSync(path.join(out,s.file));
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[640,360]);
    assert.ok(md.includes('(./'+s.file+')'));
  }
  assert.equal(photo.sheets.length,2);
  for(const name of photo.sheets) assert.ok(fs.existsSync(path.join(out,name)));
});

test('모듈 분석 시 프로젝트 밖 파일과 동적 경로를 거부한다',async t=>{
  const {root,dir,run}=project(t);
  run('new-project.js',dir);
  assert.throws(()=>run('new-project.js',path.join(root,'wrong'),'--style','unknown'));
  fs.writeFileSync(path.join(root,'other.js'),'export const x=1;');
  fs.writeFileSync(path.join(dir,'scene.js'),"import '../other.js'");
  await assert.rejects(modules(fs.realpathSync(dir)),/프로젝트 밖/);
  fs.writeFileSync(path.join(dir,'scene.js'),"const x='./a.js';import(x)");
  await assert.rejects(modules(fs.realpathSync(dir)),/동적 import/);
});

test('무음 선택 시 이전 믹스를 내장하지 않는다', async t=>{
  const {dir,run}=project(t);
  run('new-project.js',dir);
  fs.mkdirSync(path.join(dir,'out','sound'),{recursive:true});
  const wav=path.join(dir,'out','sound','mix.wav');
  fs.writeFileSync(wav,'test');
  fs.writeFileSync(path.join(dir,'sound.json'),JSON.stringify({mode:'none'}));
  assert.equal(await mixForHTML(dir,2),null);
  assert.ok(fs.existsSync(wav));
});

test('실사 렌즈와 PBR, GLB, 소리를 포함한 기본 HTML을 별도 폴더에서 오프라인 재생한다',async t=>{
  const {root,dir,run}=project(t);
  run('new-project.js',dir,'--style','photoreal','--duration','2','--title','빛 & 유리');
  run('assets.js','add',dir,'viaduct_pier','textures/Concrete049');
  fs.writeFileSync(path.join(dir,'설정.json'),'{"size":1}');
  fs.writeFileSync(path.join(dir,'scene.js'),[
    "import {loadAsset,loadSurface} from './runtime/kit/assets.js';",
    "import {formKit} from './runtime/kit/form.js';",
    "export default {meta:{title:'빛 & 유리',style:'photoreal',photo:{focalMm:50,sensorHeightMm:30,ev:1},duration:2},",
    "async build(ctx){",
    "const cfg=await (await fetch(ctx.assetURL('./설정.json'))).json();",
    "const obj=await loadAsset(ctx,'viaduct_pier',{fit:{height:cfg.size}});",
    "const mat=await loadSurface(ctx,'Concrete049');",
    "ctx.add('stone',new ctx.THREE.Mesh(formKit(ctx).boxGeometry(1,.1,1),mat));",
    "ctx.add('arch',obj);ctx.light('lamp',new ctx.THREE.HemisphereLight(0xffeedd,0x888888,2));",
    "},timeline(tl){tl.camera({position:[[0,[1,1,3]],[2,[0,1,2]]],target:[[0,[0,.5,0]]]});}};"
  ].join('\n'));
  const wav=Buffer.alloc(32044);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  fs.mkdirSync(path.join(dir,'out','sound'),{recursive:true});
  fs.writeFileSync(path.join(dir,'out','sound','mix.wav'),wav);
  run('pipeline.js',dir,'--skip-check');
  assert.deepEqual(fs.readdirSync(path.join(dir,'out')).sort(),['scene.html','sound']);
  const name=path.join(root,'재생 파일.html');
  fs.copyFileSync(path.join(dir,'out','scene.html'),name);
  const browser=await launchBrowser({quiet:true});
  try {
    const p=await browser.newPage({offline:true,viewport:{width:800,height:450}});
    const errors=[],requests=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(!/^(blob|data):/.test(r.url()))requests.push(r.url())});
    await p.goto(pathToFileURL(name).href);
    await p.waitForFunction(()=>window.__portableReady);
    const result=await p.evaluate(()=>{
      const d=window.__director;
      d.seek(.8);
      const {meta,ctx}=d;
      return [meta.style,meta.fov,meta.exposure,ctx.renderer.toneMapping===ctx.THREE.AgXToneMapping,
        !!ctx.get('stone').material.normalMap,ctx.get('arch').userData.assetId,d.time,!!document.querySelector('audio')];
    });
    assert.deepEqual(result,['photoreal',360/Math.PI*Math.atan(.3),2,true,true,'viaduct_pier',.8,true]);
    await p.evaluate(()=>{document.querySelector('audio').muted=true;});
    await p.keyboard.press('m');
    await p.keyboard.press('Space');
    await p.waitForFunction(()=>!document.querySelector('audio').paused&&window.__director.playing);
    await p.keyboard.press('Space');
    assert.ok(await p.evaluate(()=>document.querySelector('audio').paused));
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[pathToFileURL(name).href]);
  } finally {await browser.close();}
});
