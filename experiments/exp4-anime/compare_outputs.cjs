// 실험 폴더 안에서만 이미지 합성·영상 인코딩·출력 검사를 수행한다.
'use strict';
require('./local_bootstrap.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { runFFmpeg, launchBrowser, contactSheet } = require('C:/Users/hyunseung/.claude/skills/ai-3d-motion-director/scripts/lib.js');
const root = __dirname;
process.chdir(root);
const file = name => path.join(root, name);
const times = [.5, 2, 3, 4.5];
const tag = t => t.toFixed(1).replace('.', '_');

async function stills(browser) {
  for (const t of times) await runFFmpeg(['-ss', String(t), '-i', file('A_threejs_toon.mp4'), '-frames:v', '1', file(`A_t${tag(t)}.png`)]);
  await contactSheet(browser, ['A', 'B2'].flatMap(row => times.map(t => ({
    file: file(`${row === 'A' ? 'A' : 'B2_anime'}_t${tag(t)}.png`),
    label: `${row === 'A' ? 'A · Three.js toon' : 'B2 · Blender 애니메이션풍'} · ${t.toFixed(1)}초`,
  }))), { columns: 4, cellWidth: 720, title: '실험 4 · 같은 장면 / 같은 카메라 / 같은 시각', out: file('stills_compare.png') });
  const stages = ['cell', 'lines', 'background'];
  await contactSheet(browser, [...stages.map((s, i) => ({file: file(`B2_${s}_on_00060.png`), label: ['(가) 셀 음영만', '(나) + 가까운 선', '(다) + 배경 처리'][i]})),
    {file: file('B2_anime_t2_0.png'), label: '(라) + 후처리 전부'}],
    {columns: 4, cellWidth: 960, title: '2.0초 · 효과를 차례로 더한 결과', out: file('B2_breakdown_t2_0.png')});
  await contactSheet(browser, [
    {file:file('B2_full_kuwahara_00060.png'),label:'배경 Kuwahara 끔'},
    {file:file('B2_anime_t2_0.png'),label:'배경 Kuwahara 켬 · 크기 3'},
  ], {columns:2,cellWidth:960,title:'Kuwahara 비교 · 전경은 사용자 AOV 마스크로 제외',out:file('B2_kuwahara_compare_t2_0.png')});
  await contactSheet(browser, [
    {file:file('project/out/check/t2_00.png'),label:'A · 현재 Three.js toon'},
    {file:file('B1_blender_toon_t2_0.png'),label:'B1 · 기존 Blender toon'},
    {file:file('B2_anime_t2_0.png'),label:'B2 · 새 애니메이션 룩'},
  ], {columns:3,cellWidth:800,title:'현재 toon에서 새 룩까지 · 2.0초',out:file('stills_A_B1_B2.png')});
}

async function video() {
  const framesDir = file('frames_anime');
  const frames = (await fs.readdir(framesDir)).filter(s=>/^\d{5}\.png$/.test(s));
  assert.equal(frames.length,150,'전체 150프레임이 있어야 한다');
  await runFFmpeg(['-framerate','30','-start_number','0','-i',path.join(framesDir,'%05d.png'),'-frames:v','150','-c:v','libx264','-crf','16','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart',file('B2_blender_anime.mp4')]);
  const font = path.relative(root,'C:/Windows/Fonts/malgun.ttf').replaceAll('\\','/');
  const filters = `[0:v]scale=960:540,pad=960:584:0:44:color=0x111827,drawtext=fontfile='${font}':text='A  Three.js toon':fontcolor=white:fontsize=25:x=24:y=9[a];`+
    `[1:v]scale=960:540,pad=960:584:0:44:color=0x111827,drawtext=fontfile='${font}':text='B2  Blender anime':fontcolor=white:fontsize=25:x=24:y=9[b];[a][b]hstack=inputs=2[v]`;
  await runFFmpeg(['-i',file('A_threejs_toon.mp4'),'-i',file('B2_blender_anime.mp4'),'-filter_complex',filters,'-map','[v]','-an','-frames:v','150','-c:v','libx264','-crf','17','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart',file('compare_AB.mp4')]);
  const checks={};
  for (const name of ['A_threejs_toon.mp4','B2_blender_anime.mp4','compare_AB.mp4']) {
    // ffprobe가 없는 PC이므로 기존 ffmpeg로 끝까지 디코딩하여 실제 프레임 수를 센다.
    const r=spawnSync('ffmpeg',['-nostdin','-hide_banner','-i',file(name),'-map','0:v:0','-progress','pipe:1','-nostats','-f','null','-'],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,0,r.stderr);
    const stream=r.stderr.split(/\r?\n/).find(s=>/Stream #0:.*Video:/.test(s));
    assert(stream,`비디오 스트림 없음: ${name}`);
    const size=stream.match(/\b(\d{2,5})x(\d{2,5})\b/), rate=stream.match(/([\d.]+) fps/);
    const duration=r.stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
    const count=[...r.stdout.matchAll(/^frame=(\d+)/gm)].at(-1);
    assert(size&&rate&&duration&&count,`메타데이터를 해석하지 못함: ${name}`);
    const info={width:Number(size[1]),height:Number(size[2]),fps:Number(rate[1]),frames:Number(count[1]),duration:Number(duration[1])*3600+Number(duration[2])*60+Number(duration[3]),audio:false,validation:'ffmpeg 전체 디코딩'};
    assert.equal(info.frames,150);assert.equal(info.fps,30);assert.equal(info.duration,5);
    assert(!/Stream #0:.*Audio:/.test(r.stderr));
    checks[name]=info;
  }
  await fs.writeFile(file('output_validation.json'),JSON.stringify(checks,null,2));
  console.log(checks);
}

(async()=>{
  if(process.argv[2]==='video') return video();
  const browser=await launchBrowser({quiet:true});
  try {await stills(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
