'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { launchBrowser } = require('../lib');
const { run } = require('../revision-compare');

function example(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'ai3d-revisions-'));
  t.after(()=>{
    if (path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('ai3d-revisions-'))
      fs.rmSync(dir,{force:true,recursive:true});
  });
  const check = path.join(dir,'out','check');
  fs.mkdirSync(check,{recursive:true});
  const frames = ['t0_00.png','t1_00.png'].map(file=>path.join(check,file));
  const img = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLFsAAAAASUVORK5CYII=','base64');
  frames.forEach(file=>fs.writeFileSync(file,img));
  const report={frames,meta:{duration:2,style:'toon'},review:{fps:24,plan:{frames:[0,24]}}};
  const saveReport=()=>fs.writeFileSync(path.join(check,'report.json'),JSON.stringify(report));
  saveReport();
  return {dir,report,saveReport};
}

test('샘플 보관 시 원본 보존과 폴더 경계·손상 검사를 지킨다',async t=>{
  const {dir,report,saveReport}=example(t);
  for(const name of ['..','../escape','D:/tmp','bad\\file','초안.','CON'])
    await assert.rejects(run([dir,'--save',name]));
  const save=()=>run([dir,'--save','초안']);
  const dest=await save();
  await assert.rejects(save(),{code:'EEXIST'});
  const file=report.frames[1];
  fs.writeFileSync(file,'png');
  await assert.rejects(run([dir,'--save','미완성']),/PNG/);
  assert.ok(fs.statSync(path.join(dest,path.basename(file))).size>3);
  report.frames[1]=path.join(dest,path.basename(file));
  saveReport();
  await assert.rejects(run([dir,'--save','밖']),/PNG/);
});

test('검사 이후 원본이 바뀌면 새 검수로 보관하지 않는다',async t=>{
  const {dir,report,saveReport}=example(t);
  const {createHash}=require('node:crypto');
  report.review.quality={scope:'full',samples:report.frames.map((file,i)=>({
    file:path.basename(file),frame:report.review.plan.frames[i],
    sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  }))};
  saveReport();
  await run([dir,'--save','검사본']);
  report.review.quality.samples[0].sha256='00';
  saveReport();
  await assert.rejects(run([dir,'--save','변경본']),/일치하지/);
  await assert.rejects(run([dir,'--against','검사본']),/일치하지/);
});

test('기존 보고서와 새 보고서를 오프라인에서 초 단위로 맞추고 누락을 표시한다',async t=>{
  const {dir,report,saveReport}=example(t);
  await run([dir,'--save','첫 시도']);
  report.review.fps=30;
  report.review.plan.frames=[15,30];
  report.meta={style:'iso',duration:3};
  report.review.quality={scope:'partial',samples:[{reasons:['중간']},{reasons:['</script><img src=x>']}]};
  saveReport();
  const url=pathToFileURL(await run([dir,'--against','첫 시도'])).href;
  const browser=await launchBrowser({});
  try {
    const p=await browser.newPage({offline:true,viewport:{width:390,height:840}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url);
    assert.equal(await p.locator('img').count(),2);
    await p.evaluate(()=>Promise.all([...document.images].map(x=>x.decode())));
    assert.match(await p.locator('#info').innerText(),/toon.*2초.*24fps.*iso.*3초.*30fps.*부분/);
    assert.deepEqual(await p.locator('option').allTextContents(),['0초 · 수정 전만','0.5초 · 수정 후만','1초']);
    assert.equal(await p.locator('#time').inputValue(),'2');
    assert.match(await p.locator('#why').innerText(),/<\/script>/);
    await p.locator('#split').press('ArrowRight');
    assert.equal(await p.locator('#stage').evaluate(el=>el.style.getPropertyValue('--split')),'51%');
    await p.locator('#prev').click();
    assert.ok(await p.locator('#split').isDisabled());
    assert.equal(await p.locator('#left').getAttribute('href'),null);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
