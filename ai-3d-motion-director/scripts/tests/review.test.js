'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reviewPlan, inspectBeats, motionWarnings } = require('../review');
const { verdict, renderMarkdown } = require('../compare');

const meta = { width:100, height:100, duration:3 };
const scenes = [{start:0, end:3}];
const p = {cx:50, cy:50, x0:40, y0:40, x1:60, y1:60};
const ch = { frames:30, fps:10, projections:{mark:Array(30).fill(p)} };
const plan = beats => reviewPlan({...meta, beats}, scenes, ch);

test('기존 장면의 기준 시각과 끝점', () => {
  assert.deepEqual(plan().frames, [0,15,29]);
  assert.deepEqual(plan([{t:3, label:'정착', span:0.1}]).frames,[0,15,28,29]);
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
