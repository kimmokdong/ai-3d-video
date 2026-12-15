'use strict';
// 렌더러는 점수를 만들지 않는다. 사람이든 에이전트든 실제로 본 화면과 재생 근거를 먼저 남긴다.
const fs = require('node:fs/promises');
const {createReadStream} = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {main, parseArgs, projectPaths, readJSON, writeJSON} = require('./lib');

const axes = ['스타일의 고유한 인상','주요 대상과 형태','공간과 배경','빛·색·표면','카메라와 움직임'];
const cues = {
  photoreal: ['촬영 자료와 비교한 크기·광학·공기감','실물 비례와 접합부·하중','근경과 원경의 밀도·가림·거리','광원과 소재별 반사·마모·투과','관성·시차·초점 이동과 반사 속 움직임'],
  semi: ['물리적으로 납득되는 선택적 단순화','필요한 부품·작동 원리와 비례','공간 관계와 배경의 정보량','재질 구분과 읽기 쉬운 명암','무게·접촉·동작 순서를 보여 주는 시점'],
  anime: ['배경화와 움직이는 대상의 그림체 통일','포즈·선의 강약과 실루엣','앞뒤 겹의 시차와 배경의 묘사 밀도','빛과 그림자의 색면·공기 원근','멈춤과 가속의 리듬·선과 색 경계의 안정성'],
  toon: ['작게 봐도 읽히는 과장과 감정','덩어리·비례·핵심 포즈','배경과 주체의 분리·시선 유도','명확한 색 묶음·윤곽·광택','예비 동작과 반동·정지·표정 타이밍'],
  miniature: ['손으로 만든 작은 세계의 척도','두께·이음새·모형다운 손맛','배치와 받침·주변에서 읽히는 크기','도색·재료 크기와 접촉 그림자','작은 세계의 시점·초점·의도적인 움직임 간격'],
  iso: ['평행한 축과 일정한 축척','일관된 모듈과 면·간격','구역·연결 경로·이름표 가독성','면별 명도와 의미에 맞는 색 구분','이동과 조립 중 방향·순서·가림 유지']
};
function criteriaFor(style) {
  const prompts = Object.hasOwn(cues,style) ? cues[style] :
    ['지정한 표현과 피할 인상','비례와 윤곽','공간의 깊이와 정보량','색과 표면 규칙','시점과 시간의 규칙'];
  return axes.map((axis,i)=>({axis, prompt:prompts[i]}));
}

function qualitySheet({review,issues}) {
  const q=review.quality;
  const safe=v=>String(v).replace(/[\r\n|<>]/g,' ');
  return [
    '# '+safe(q.style)+' 시각 검수 대기',
    '', q.scope==='full'?'전체 구간 표본 · 원본과 정상 속도 재생을 확인한다.':'**부분 시험** · 최종 판정 전 옵션 없이 다시 검사한다.',
    '기술·구도 검사 결과는 '+review.status+'이다. 이 표는 실행할 때마다 바뀐다.',
    q.sheets.map((s,i)=>'[시트 '+(i+1)+'](./'+s+')').join(' · '),
    '', '## 스타일별 확인 사항', '',
    ...q.criteria.map(c=>'- '+c.axis+' — '+c.prompt),
    ...q.goals.map(goal=>'- 필수 표현 — '+safe(goal)),
    '', '## 재생하면서 볼 구간', '',
    ...q.shots.map(s=>'- '+safe(s.label)+' · '+s.first+'–'+s.last+' 프레임'),
    ...review.events.map(b=>'- '+safe(b.label)+' · '+b.frame+' 프레임'+(b.sampled?'':' (미확인)')),
    '', '## 기술 오류와 확인할 경고', '',
    ...issues.map(i=>'- '+safe(i.what)+' '+safe(i.at??'')),
    '', '## 전체 시점의 원본', '',
    '| 프레임 | 초 | 해상도 | 선택 이유 |','|---|---:|---|---|',
    ...q.samples.map(s=>'| ['+s.frame+'](./'+s.file+') | '+s.t.toFixed(4)+' | '+s.width+'×'+s.height+' | '+safe(s.reasons.join(' · '))+' |'),
    '', '점수는 자동 산출하지 않는다. 최종 파일을 만든 뒤 quality-review.js --prepare로 근거를 적을 양식을 만든다.', ''
  ].join('\n');
}

function form(report, output, sha256, target=90) {
  if(!Number.isInteger(target)||target<1||target>100) throw Error('목표는 1~100 사이 정수로 지정하세요.');
  const q=report.review.quality;
  return {
    id:q.id, style:q.style, output, sha256, target,
    reference:'', signature:'', playback:'', limitations:'',
    goals:(q.goals??[]).map(goal=>({goal,frame:null,evidence:'',ok:null})),
    shots:q.shots.map(({first,last,label})=>({first,last,label,frame:null,still:'',motion:'',ok:null})),
    moments:report.review.events.map(({frame,label})=>({frame,label,observation:'',ok:null})),
    warnings:report.issues.filter(i=>i.level==='warn').map(({what,at})=>({what,at,reason:'',ok:null})),
    scores:q.criteria.map(({axis,prompt})=>({axis,prompt,points:null,frame:null,evidence:''})),
    intentMet:null, styleMet:null, finalMatches:null
  };
}

const filled = s=>typeof s==='string' && s.trim().length>0;
function assess(report, input, {output,sha256,playback,changed=false}) {
  const missing=[], defects=[];
  const q=report.review.quality;
  const expected=form(report,output,sha256);
  const observed=new Set(q.samples.map(s=>s.frame));
  const check=(value,name)=>{
    if (value===false) defects.push(name);
    else if(value!==true) missing.push(name);
  };
  if(q.scope!=='full'||!q.shots.length||!q.samples.length) missing.push('전체 구간 검사');
  if(changed || input.id!==q.id || input.style!==q.style || input.output!==output || input.sha256!==sha256)
    missing.push('이번 검사와 동일한 원본·출력 파일');
  if(report.issues.some(i=>i.level==='error')) defects.push('기술 오류');
  if(report.review.events.some(e=>!e.sampled)) missing.push('누락된 핵심 순간');
  if(q.style==='photoreal'){
    const refs=report.review.photoreal?.references;
    if(!refs?.targets||refs.compared!==refs.targets||refs.warnings?.length) missing.push('촬영 사진 대조와 재확인');
  }
  if(output==='html'){
    if(!playback || playback.sha256!==sha256 || playback.width!==report.meta.width ||
        playback.height!==report.meta.height || playback.duration!==report.meta.duration) missing.push('같은 파일의 원본 해상도 전체 재생');
    else check(playback.ok && playback.loop,'오프라인 전체 재생');
  }
  for(const [key,name] of [['reference','참고 자료와 관찰'],['signature','스타일 단서'],['playback','전달 파일의 재생 관찰'],['limitations','남은 차이와 한계']])
    if(!filled(input[key])) missing.push(name);
  check(input.intentMet,'필수 연출과 금지 조건');
  check(input.styleMet,'핵심 스타일 유지');
  check(input.finalMatches,'전달본의 화면·타이밍·소리');
  const rows=(key,fn)=>{
    const list=input[key];
    if(!Array.isArray(list)||list.length!==expected[key].length){missing.push(key+' 항목 수');return;}
    expected[key].forEach((item,i)=>fn(item,list[i]??{},i));
  };
  rows('goals',(s,r,i)=>{
    if(r.goal!==s.goal||!observed.has(r.frame)||!filled(r.evidence)) missing.push('필수 표현 '+(i+1)+' 근거');
    check(r.ok,'필수 표현 '+(i+1));
  });
  rows('shots',(s,r,i)=>{
    if(s.first!==r.first || s.last!==r.last || !observed.has(r.frame)||r.frame<s.first||r.frame>s.last||
        !filled(r.still)||!filled(r.motion)) missing.push('구간 '+(i+1)+' 원본과 재생 근거');
    check(r.ok,'구간 '+(i+1));
  });
  rows('moments',(s,r,i)=>{
    if(r.label!==s.label||r.frame!==s.frame||!observed.has(s.frame)||!filled(r.observation)) missing.push('핵심 순간 '+(i+1)+' 확인');
    check(r.ok,'핵심 순간 '+(i+1));
  });
  rows('warnings',(s,r,i)=>{
    if(r.what!==s.what||r.at!==s.at||!filled(r.reason)) missing.push('경고 '+(i+1)+' 원인과 확인 근거');
    check(r.ok,'경고 '+(i+1));
  });
  let total=0;
  rows('scores',(s,r)=>{
    if(r.axis!==s.axis||!Number.isInteger(r.points)||r.points<0||r.points>20||
        !filled(r.evidence)||!observed.has(r.frame)) missing.push(s.axis+' 점수와 근거');
    else total+=r.points;
  });
  if(!Number.isInteger(input.target)||input.target<1||input.target>100) missing.push('목표 점수');
  const score=missing.length?null:total;
  if(score!==null && input.scores[0].points*5<input.target) defects.push('스타일 고유 인상이 목표 비율 미달');
  if(score!==null && score<input.target) defects.push('목표 점수 미달');
  // 기술 오류나 실패한 컷을 평균으로 덮지 않는다. 확인하지 않은 항목이 있으면 점수도 발표하지 않는다.
  const status=defects.length?'미통과':missing.length?'판정 보류':'목표 통과';
  return {id:q.id,style:q.style,output,sha256,status,score,target:input.target,missing,defects,
    basis:'제작자가 입력한 시각 평가와 검증 기록을 집계했다. 프로그램은 실제 관찰 내용의 진위를 판별하지 않는다.'};
}

async function hash(file){
  const h=createHash('sha256');
  for await(const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
module.exports={criteriaFor, qualitySheet, form, assess, hash};

if(require.main===module) main(async()=>{
  const o=parseArgs(process.argv.slice(2),{values:['target','output'],flags:['prepare']});
  if(o._.length!==1 || (!o.prepare && o.target!==undefined))
    throw Error('사용법: node scripts/quality-review.js <프로젝트> [--output html|mp4|blender] [--prepare --target 90]');
  const output=o.output??'html';
  const files={html:'scene.html',mp4:'threejs-preview.mp4',blender:'blender-upgrade_semi.mp4'};
  if(!Object.hasOwn(files,output)) throw Error('출력 종류를 확인하세요.');
  const {outDir,project}=projectPaths(o._[0]);
  const dir=path.join(outDir,'check'), history=path.join(outDir,'reviews');
  const report=await readJSON(path.join(dir,'report.json'));
  const q=report.review?.quality;
  if(!q||!/^[a-f0-9-]{36}$/.test(q.id))throw Error('현재 버전의 check.js로 먼저 검사하세요.');
  const file=path.join(outDir,files[output]);
  const sha256=await hash(file);
  const base=path.join(history,q.id+'-'+output);
  const record=base+'.json';
  if(o.prepare){
    await fs.mkdir(history,{recursive:true});
    const data=form(report,output,sha256,Number(o.target??90));
    try{await fs.writeFile(record,JSON.stringify(data,null,2)+'\n',{flag:'wx'});}
    catch(e){if(e.code!=='EEXIST')throw e;console.log('[보존] 이미 있는 양식을 유지합니다.');}
    console.log('[판정 보류] 원본과 실제 전달본을 보고 채울 파일 '+record);
    return;
  }
  const input=JSON.parse((await fs.readFile(record,'utf8')).replace(/^\uFEFF/,''));
  const playback=output==='html'?await readJSON(path.join(dir,'playback.json')).catch(()=>null):null;
  let changed=await hash(path.join(project,'scene.js'))!==q.sourceHash;
  if((await fs.stat(file)).mtimeMs < q.started) changed=true;
  for(const s of q.samples){
    if(!/^t[0-9_]+\.png$/.test(s.file) || await hash(path.join(dir,s.file)).catch(()=>null)!==s.sha256){
      changed=true;break;
    }
  }
  if(q.style==='photoreal' && await hash(path.join(project,'photo-references.json')).catch(()=>null)!==q.photoHash) changed=true;
  const result=assess(report,input,{output,sha256,playback,changed});
  if(changed) result.missing.push('검사 후 원본이나 입력이 바뀌었거나 전달 파일이 검사보다 오래되었습니다. 전체 검사와 출력을 다시 진행하세요.');
  await writeJSON(base+'.result.json',result);
  console.log(JSON.stringify(result,null,2));
  if(result.status!=='목표 통과')process.exitCode=2;
});
