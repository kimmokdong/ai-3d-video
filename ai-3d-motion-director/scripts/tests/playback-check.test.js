'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { playbackCheck } = require('../playback-check');

test('단일 HTML의 원본 크기와 첫 바퀴, 내장 음원, 재생 중 오류를 검증한다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai3d-loop-'));
  t.after(() => {
    if (path.dirname(dir) === path.resolve(os.tmpdir()) && path.basename(dir).startsWith('ai3d-loop-'))
      fs.rmSync(dir, {recursive:true, force:true});
  });
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname,'..',args[0]),dir,...args.slice(1)], {stdio:'pipe'});
  run('new-project.js', '--style','toon', '--duration','1');
  fs.writeFileSync(path.join(dir,'scene.js'), `
    export default {
      meta:{title:'시험',style:'toon',duration:1,width:480,height:270},
      build(ctx){const T=ctx.THREE;ctx.add('box',new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial()));},
      timeline(tl){tl.camera({position:[[0,[0,0,4]]],target:[[0,[0,0,0]]]});}
    };`);
  const file = path.join(dir,'out','scene.html');
  const read = () => JSON.parse(fs.readFileSync(path.join(dir,'out','check','playback.json'),'utf8'));
  fs.writeFileSync(path.join(dir,'sound.json'),JSON.stringify({mode:'none'}));
  run('export-html.js');
  run('playback-check.js');
  const first = read();
  assert.deepEqual([first.ok,first.loop,first.width,first.height,first.duration,first.audio],[true,true,480,270,1,null]);
  assert.equal(first.sha256, createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
  // 1초짜리 PCM 음원을 함께 내보내 디코딩과 시계 측정을 확인한다.
  const wav = Buffer.alloc(16044);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(wav.length-44,40);
  fs.writeFileSync(path.join(dir,'sound.json'),'{}');
  fs.mkdirSync(path.join(dir,'out','sound'), {recursive:true});
  fs.writeFileSync(path.join(dir,'out','sound','mix.wav'), wav);
  run('export-html.js');
  const second = await playbackCheck(dir);
  assert.notEqual(second.sha256,first.sha256);
  assert.ok(second.audio.muted && second.audio.frames > 0 && Number.isFinite(second.audio.maxDriftMs));
  fs.appendFileSync(file, '<script>const check=setInterval(()=>{if(window.__director?.time>.45){clearInterval(check);throw Error("중간 재생 오류")}},16)</script>');
  await assert.rejects(playbackCheck(dir), /중간 재생 오류/);
  assert.equal(read().ok,false);
});
