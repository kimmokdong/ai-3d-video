'use strict';
// PNG 메타데이터를 제외하고 기준 프레임과 영상용 원본 픽셀을 비교한다.
const {spawnSync} = require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
function pixels(name){
  const r=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-i',name,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{maxBuffer:32*1024*1024,windowsHide:true});
  assert.equal(r.status,0,r.stderr.toString());return r.stdout;
}
const results=[];
for(const [name,frame] of [['0_5',15],['2_0',60],['3_0',90],['4_5',135]]){
  const a=pixels(`B2_anime_t${name}.png`),b=pixels(`frames_anime/${String(frame).padStart(5,'0')}.png`);
  assert.equal(a.length,b.length);let sum=0,max=0,count=0;
  for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d;max=Math.max(max,d);if(d)count++;}
  results.push({frame,mean_absolute_difference_255:sum/a.length,max_channel_difference_255:max,changed_channel_fraction:count/a.length});
}
fs.writeFileSync('pixel_validation.json',JSON.stringify(results,null,2));
console.log(results);
assert(results.every(r=>r.mean_absolute_difference_255===0),'기준 프레임과 시퀀스 픽셀 불일치');
