'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {reviewPlan,visualSamples,inspectBeats}=require('../review');
const {criteriaFor,form,assess}=require('../quality-review');

function trial(style='anime',target=90){
  const meta={style,width:160,height:90,fps:10,duration:3,beats:[{t:1.02,label:'다음 컷',cut:true}]};
  const scenes=[{start:0,end:3,label:'장면'}], pose={cx:80,cy:45,x0:64,y0:40,x1:92,y1:52};
  const list=Array(30).fill(pose);
  list[22]={...pose,x0:1,x1:134};
  const bake={fps:10,frames:30,projections:{shape:list}};
  const plan=reviewPlan(meta,scenes,bake);
  const q=visualSamples(meta,scenes,bake,plan);
  Object.assign(q,{style,id:'run',criteria:criteriaFor(style)});
  const review={...inspectBeats(plan,meta,bake.projections),quality:q};
  if(style==='photoreal')review.photoreal={references:{targets:1,compared:1,warnings:[]}};
  const report={meta,review,issues:[{level:'warn',what:'구도 확인'}]};
  const input=form(report,'html','sample',target);
  const proof={output:'html',sha256:'sample',playback:{width:160,height:90,duration:3,ok:true,loop:true,sha256:'sample'}};
  const result=()=>assess(report,input,proof);
  const fill=()=>{
    Object.assign(input,{reference:'작업 보드 2',signature:'경계가 분명한 두 색면',playback:'전환 후 밝은 면 유지',limitations:'먼 선이 얇음',intentMet:true,styleMet:true,finalMatches:true});
    input.shots.forEach(r=>Object.assign(r,{ok:true,frame:r.first,still:'앞뒤 면 분리',motion:'선의 떨림 없음'}));
    Object.assign(input.moments[0],{observation:'전환 뒤 윤곽 유지',ok:true});
    Object.assign(input.warnings[0],{reason:'의도한 확대 구도',ok:true});
    input.scores.forEach(r=>Object.assign(r,{points:18,frame:22,evidence:'앞뒤 색면의 대비가 드러남'}));
  };
  return {report,input,proof,result,fill,bake,scenes,plan};
}

test('등록한 모든 스타일에 서로 다른 다섯 질문과 컷 전후·최대 면적 표본을 제공한다',async()=>{
  const {STYLES}=await import('../../runtime/kit/style.js');
  const unique=new Set();
  for(const style of Object.keys(STYLES)){
    const {report,input,fill,result}=trial(style);
    const q=report.review.quality;
    assert.equal(q.criteria.length,5);
    unique.add(JSON.stringify(q.criteria));
    assert.equal(input.moments[0].frame,11);
    assert.deepEqual(q.shots.map(s=>[s.first,s.last]),[[0,10],[11,29]]);
    for(const f of [10,11,12,22])assert.ok(q.samples.find(s=>s.frame===f));
    assert.equal(result().score,null);
    fill();assert.equal(result().status,'목표 통과');
    assert.equal(result().score,90);
  }
  assert.equal(unique.size,Object.keys(STYLES).length);
});

test('높은 총점도 스타일 부재·핵심 누락·기술 실패·낮은 고유 인상을 덮지 못한다',()=>{
  for(const breakIt of [
    t=>t.input.styleMet=false,t=>t.input.intentMet=false,t=>t.input.finalMatches=false,
    t=>t.input.moments[0].ok=false,t=>t.input.shots[1].ok=false,t=>t.input.warnings[0].ok=false,
    t=>t.report.issues.push({level:'error'}),t=>t.proof.playback.ok=false,
    t=>t.input.scores[0].points=16
  ]){
    const t=trial(); t.fill();
    t.input.scores.forEach(r=>r.points=20);
    breakIt(t);
    assert.equal(t.result().status,'미통과');
  }
  const high=trial('iso',95); high.fill();
  assert.equal(high.result().status,'미통과');
  high.input.scores.forEach(r=>r.points=19); assert.equal(high.result().status,'목표 통과');
});

test('부분 검사·누락·오래된 근거·잘못된 점수는 판정과 총점 보류',()=>{
  for(const change of [
    t=>t.report.review.quality.scope='partial',t=>t.input.shots.pop(),t=>t.input.shots[0].frame=11,
    t=>t.input.shots[0].motion='',t=>t.input.moments[0].observation=' ',t=>t.input.warnings[0].reason='',
    t=>t.input.scores[0].points=21,t=>t.input.scores[2].points='20',t=>t.input.scores[2].frame=999,
    t=>t.input.scores[3].evidence='',t=>t.input.reference='',t=>t.input.target=0,t=>t.proof.changed=true,
    t=>t.input.id='old',t=>t.proof.playback=null,t=>t.proof.playback.sha256='older',
    t=>t.proof.sha256='different',t=>t.report.review.photoreal.references.compared=0
  ]){
    const t=trial('photoreal'); t.fill();change(t);
    assert.equal(t.result().status,'판정 보류');
    assert.equal(t.result().score,null);
  }
});

test('다른 스타일의 실제 부분·전체 검사, HTML과 판정 기록의 연결 및 이전 기록 보존',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ai3d-judge-'));
  t.after(()=>{if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('ai3d-judge-'))
    fs.rmSync(dir,{recursive:true,force:true});});
  function run(script,code,...args){
    const r=spawnSync(process.execPath,[path.join(__dirname,'..',script+'.js'),dir,...args],{encoding:'utf8'});
    assert.equal(r.status,code,r.stdout+r.stderr);
  }
  const out=path.join(dir,'out'),check=path.join(out,'check');
  const read=filename=>JSON.parse(fs.readFileSync(filename,'utf8'));
  const get=()=>read(path.join(check,'report.json'));
  run('new-project',0,'--style','iso');
  fs.writeFileSync(path.join(dir,'scene.js'),`
    export default {
      meta:{title:'조립',style:'iso',duration:1,width:480,height:270,fps:20,look:{styleGoals:['접은 종이 단면','평행한 축']},beats:[{t:.51,label:'두 번째',cut:true}]},
      build(ctx){const T=ctx.THREE;ctx.add('shape',new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial()));},
      timeline(tl){tl.camera({position:[[0,[3,3,3]]],target:[[0,[0,0,0]]]});}
    };`);
  fs.writeFileSync(path.join(dir,'sound.json'),'{"mode":"none"}');
  run('check',0,'--times','0.25');
  assert.equal(get().review.quality.scope,'partial');
  assert.equal(get().frames.length,1);
  run('check',0);
  const report=get(), q=report.review.quality;
  assert.equal(q.scope,'full');
  assert.ok(q.samples.some(s=>s.frame===12));
  assert.ok(q.samples.every(s=>s.width===480 && s.height===270));
  assert.ok(!report.review.photoreal);
  run('revision-compare',0,'--save','초안');
  run('export-html',0);
  run('playback-check',0);
  run('quality-review',0,'--prepare','--target','95');
  const file=path.join(out,'reviews',q.id+'-html.json'), data=read(file);
  assert.equal(data.target,95);
  assert.deepEqual(data.goals.map(g=>g.goal),['접은 종이 단면','평행한 축']);
  run('quality-review',2);
  data.signature='평행한 축';
  fs.writeFileSync(file,JSON.stringify(data));run('quality-review',0,'--prepare');
  assert.equal(read(file).signature,data.signature);
  // 평가 도구의 연결 시험에 한해서만 합성 기록을 쓴다.
  Object.assign(data,{reference:'시험 그림',intentMet:true,styleMet:true,finalMatches:true,playback:'시험 재생',limitations:'테스트용'});
  data.shots.forEach(s=>Object.assign(s,{ok:true,frame:s.first,still:'시험 정지',motion:'시험 움직임'}));
  data.moments.forEach(s=>Object.assign(s,{ok:true,observation:'시험 순간'}));
  data.warnings.forEach(s=>Object.assign(s,{ok:true,reason:'시험 사유'}));
  data.scores.forEach(s=>Object.assign(s,{points:19,frame:0,evidence:'시험 근거'}));
  fs.writeFileSync(file,JSON.stringify(data));
  run('quality-review',2);
  data.goals.forEach(g=>Object.assign(g,{frame:0,evidence:'필수 단서 시험',ok:true}));
  fs.writeFileSync(file,JSON.stringify(data));
  run('quality-review',0);
  data.goals[0].ok=false;
  fs.writeFileSync(file,JSON.stringify(data));
  run('quality-review',2);
  assert.equal(read(file.replace(/\.json$/,'.result.json')).status,'미통과');
  data.goals[0].ok=true;
  fs.writeFileSync(file,JSON.stringify(data));
  fs.appendFileSync(path.join(out,'scene.html'),' ');
  run('quality-review',2);
  const result=read(file.replace(/\.json$/,'.result.json'));
  assert.equal(result.score,null);
});
