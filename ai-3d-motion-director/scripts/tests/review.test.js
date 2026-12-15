'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reviewPlan, inspectBeats, motionWarnings, photorealReview } = require('../review');
const { verdict, renderMarkdown } = require('../compare');
const { inspectReferences } = require('../photo-references');

const row = {target:'도자기 유약',kind:'photo',query:'glazed ceramic side light',
  source:'https://example.org/pottery',opened:true,observation:'가장자리에 가는 빛띠',
  application:'유약과 굽 재질을 분리',comparison:'1초에 굽은 무광이고 빛띠가 사진보다 넓다'};
const refs = {search:'google-images',location:'not-applicable',targets:[row.target],photos:[row]};
test('사진 대조는 행 수가 아닌 대상별 누락을 세고 관찰과 렌더 재비교를 구분한다',()=>{
  const other={...row,target:'천',comparison:' '};
  const result=inspectReferences({...refs,targets:[row.target,'천','조명'],photos:[row,row,other]});
  assert.equal(result.observed,2);
  assert.equal(result.compared,1);
  assert.deepEqual(result.uncovered,['천','조명']);
  assert.ok(result.warnings.length);
  assert.deepEqual(inspectReferences(refs).warnings,[]);
});
test('빈 양식·미열람·생성 그림·검색 결과·일반적인 썸네일은 사진 관찰로 집계하지 않는다',()=>{
  for(const data of [null,{}, {targets:[null],photos:[null]}, require('../../templates/project/photo-references.json')])
    assert.ok(inspectReferences(data).warnings.length);
  for(const change of [{opened:false},{kind:'generated'},{source:' '},{observation:''},
    {source:'https://www.google.co.kr/search?q=pottery'},{source:'https://encrypted-tbn0.gstatic.com/images?q=x'}]){
    const result=inspectReferences({...refs,photos:[{...row,...change}]});
    assert.equal(result.observed,0);
    assert.equal(result.compared,0);
    assert.ok(result.warnings.length);
  }
});
test('오프라인 열람과 실제 장소 확인은 조사 경로별로 기록한다',()=>{
  const local={...refs,search:'offline',photos:[{...row,kind:'local-photo',source:'직접 촬영.jpg',query:''}]};
  assert.ok(inspectReferences(local).warnings.length);
  assert.deepEqual(inspectReferences({...local,limitations:'사용자가 웹 검색을 허용하지 않음'}).warnings,[]);
  const place={...refs,location:'street-view'};
  assert.ok(inspectReferences(place).warnings.length);
  const view={...row,kind:'street-view',query:'가마터 앞',source:'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=37.5,127.0'};
  assert.deepEqual(inspectReferences({...place,photos:[row,view]}).warnings,[]);
  const plainMap={...view,source:'https://www.google.com/maps/search/pottery'};
  assert.ok(inspectReferences({...place,photos:[row,plainMap]}).warnings.length);
  assert.ok(inspectReferences({...refs,search:'offline',limitations:'로컬 자료'}).warnings.length);
  assert.ok(inspectReferences({...refs,location:'alternative'}).warnings.length);
});

const meta = { width:100, height:100, duration:3 };
const scenes = [{start:0, end:3}];
const p = {cx:50, cy:50, x0:40, y0:40, x1:60, y1:60};
const ch = { frames:30, fps:10, projections:{mark:Array(30).fill(p)} };
const plan = beats => reviewPlan({...meta, beats}, scenes, ch);

test('기존 장면의 기준 시각과 끝점', () => {
  assert.deepEqual(plan().frames, [0,15,29]);
  assert.deepEqual(plan([{t:3, label:'정착', span:0.1}]).frames,[0,15,28,29]);
});
test('실사 전용 기준을 공통 원본 표본에 덧붙인다', () => {
  const m = {...meta,style:'photoreal',fps:10,beats:[{t:1.02,label:'전환',cut:true}]};
  const shots = [{start:0,end:2},{start:2,end:3}];
  const list = Array(30).fill(p);
  list[17] = {...p,x0:3,x1:97};
  const bake = {...ch,projections:{mark:list}};
  const common = reviewPlan(m,shots,bake);
  const original = common.frames.slice();
  const photo = photorealReview(m,shots,bake,common);
  const frames = photo.samples.map(s=>s.frame);
  for (const f of [10,11,12,17,19,20,21,29]) assert.ok(frames.includes(f));
  assert.deepEqual(frames,[...new Set(frames)].sort((a,b)=>a-b));
  assert.equal(photo.visualReview,'pending');
  assert.equal(photo.scope,'full');
  assert.deepEqual(common.frames,original);
  for (const style of ['semi','anime','toon','iso','miniature'])
    assert.equal(photorealReview({...m,style},shots,bake,common),null);
});
test('실사 원테이크의 표본 간격과 수동·저속 시험을 구분한다', () => {
  const m = {...meta,style:'photoreal',fps:10,duration:30};
  const shots = [{start:0,end:30}];
  const bake = {...ch,frames:300,projections:{}};
  const base = reviewPlan(m,shots,bake);
  const full = photorealReview(m,shots,bake,base);
  const frames = full.samples.map(s=>s.frame);
  assert.ok(frames.every((f,i)=>!i || f-frames[i-1]<=20));
  const part = photorealReview(m,shots,bake,reviewPlan(m,shots,bake,[0,10]),true);
  assert.equal(part.scope,'partial');
  assert.deepEqual(part.samples.map(s=>s.frame),[0,100]);
  assert.equal(photorealReview({...m,fps:30},shots,bake,base).scope,'partial');
});
test('시각 양쪽, 중복 프레임, 컷 직전 프레임', () => {
  const result = plan([{t:0.4, label:'회전', span:0.2}, {t:0.4, label:'다른 대상', cut:true}]);
  assert.deepEqual(result.frames,[0,2,3,4,6,15,29]);
  assert.equal(result.beats.length,2);
});
test('기준 시점 사이에서 잠깐 보이는 대상', () => {
  const list = Array(30).fill(null);
  list[6] = {...p,cx:85}; list[7]=p;
  const result = reviewPlan(meta,scenes,{...ch, projections:{x:list}});
  assert.deepEqual(result.automatic,[{id:'x',frame:7}]);
  assert.ok(result.frames.includes(7));
});
test('핵심 순간이 많아도 생략하지 않음', () => {
  const full = plan(Array.from({length:30}, (_,i) => ({t:i/10,label:'변화'})));
  assert.equal(full.frames.length,30);
});
test('잘못된 시각·id·간격은 오류', () => {
  assert.throws(()=>plan([{t:1,label:'관찰',subjects:['absent']}]));
  assert.throws(()=>plan([{t:3.1,label:'초과'}]));
  assert.throws(()=>plan([{t:1,label:'간격',span:-1}]));
  assert.throws(()=>plan([{t:1,label:'  '}]));
});
test('수동 시험은 선택하지 않은 사건을 검증으로 세지 않음', () => {
  const result=reviewPlan({...meta,beats:[{t:1,label:'회전'}]}, scenes,ch,[0,0.5,0.5]);
  assert.deepEqual(result.frames,[0,5]);
  const review = inspectBeats(result,meta,ch.projections);
  assert.equal(review.events[0].sampled,false);
  assert.ok(review.issues.length);
});
test('전체 공간을 지정하면 인위적인 주인공을 요구하지 않음', () => {
  const review = inspectBeats(plan([{t:1,label:'공간이 넓어진다'}]),meta,{});
  assert.equal(review.measured,0);
  assert.equal(review.issues.length,0);
  assert.ok(inspectBeats(plan(),meta,{}).issues.length);
});
test('중심이 보이는 대상도 가려졌으면 경고', () => {
  const result=plan([{t:1,label:'중심',subjects:['mark']}]);
  const check = ratio => inspectBeats(result,meta,ch.projections,{10:{mark:{ratio}}});
  assert.equal(check(0).issues.length,1);
  assert.equal(check(null).issues.length,1);
  assert.equal(check(0.9).issues.length,0);
  assert.equal(check(0).measured,1);
});
test('컷을 명시한 시각에서만 회전·급이동을 허용', () => {
  const worlds=Array.from({length:30},(_,i) => [1,0,0,0,0,1,0,0,0,0,i<5?1:-1,0,0,0,1,1]).flat();
  const channels={...ch,camera:{matrixWorld:worlds},projections:{mark:ch.projections.mark.map((a,i)=>i<5?a:{...a,cx:90})}};
  assert.equal(motionWarnings(channels,meta,plan()).length,2);
  assert.equal(motionWarnings(channels,meta,plan([{t:0.5,label:'컷',cut:true}])).length,0);
});
const r={nodesMissing:[],visibilityMismatch:0,unmeasured:[],warnings:[],missingFrames:[],materialsMissing:[],centerErrMaxPx:1};
test('구도 판정은 미측정·누락·타이밍 오류를 구분', () => {
  assert.equal(verdict(r),'일치');
  assert.equal(verdict({...r,centerErrMaxPx:null}),'측정 불가');
  assert.equal(verdict({...r,unmeasured:['x']}),'경고');
  assert.equal(verdict({...r,missingFrames:[1]}),'경고');
  assert.equal(verdict({...r,video:{timingOk:false}}),'실패');
  assert.equal(verdict({...r,visibilityMismatch:1}),'실패');
});
test('측정할 물체가 없을 때 보고서가 검증 성공을 주장하지 않음', () => {
  const tag={...r, label:'시험',centerErrMaxPx:null,measured:0,perObject:{},sheet:'out/test.png'};
  const md=renderMarkdown({title:'전체',project:'.',referenceFrames:[0],fps:10,tags:{test:tag}},
    {...meta,objects:[],overlays:[],review:{beats:[]}});
  assert.match(md,/측정 불가/);
  assert.doesNotMatch(md,/투영 위치로 검증|불일치 0건/);
});
