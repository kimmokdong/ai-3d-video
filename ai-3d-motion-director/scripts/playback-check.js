'use strict';
// node scripts/playback-check.js <프로젝트> — 내보낸 HTML의 첫 바퀴만 검사한다.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { launchBrowser, projectPaths, inside, main, parseArgs, writeJSON } = require('./lib');

async function digest(file) {
  const hash = createHash('sha256');
  for await (const data of fs.createReadStream(file)) hash.update(data);
  return hash.digest('hex');
}

// 재생 시계를 바꾸거나 장면을 미리 탐색하지 않는다. 소리가 있으면 음소거로 함께 돌린다.
async function measure() {
  const d = window.__director, audio = document.querySelector('audio');
  const canvas = document.querySelector('.d3-stage canvas');
  if (!canvas || canvas.width !== d.meta.width || canvas.height !== d.meta.height)
    throw Error('HTML 렌더 버퍼가 원본 해상도와 다릅니다.');
  if (audio) {
    audio.muted = true;
    document.querySelector('#sound').click();
  }
  const slowFrames = [], thresholdMs = 90;
  let prev = 0, frames = 0, longestMs = 0, driftMs = 0, audioFrames = 0;
  const start = performance.now();
  let lastTick = start;
  d.play();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('반복 재생 시간 초과')), d.duration * 1000 + 5000);
    requestAnimationFrame(function sample(now) {
      const t = d.time;
      const elapsed = (now - start) / 1000;
      if (!d.playing || !Number.isFinite(t) || t < 0 || t > d.duration)
        return reject(Error('영상이 멈췄거나 재생 시각이 유효하지 않습니다.'));
      if (audio?.error) return reject(Error('음원 디코딩 실패'));
      const loop = t < prev;
      const gap = Math.max(0, now - lastTick);
      lastTick = now;
      if (!loop && Math.abs(elapsed - t) > .15)
        return reject(Error('영상이 정상 속도로 진행되지 않습니다.'));
      longestMs = Math.max(longestMs, gap);
      if (gap > thresholdMs) slowFrames.push({at:prev, ms:gap});
      frames++;
      if (audio && !audio.paused && !audio.seeking && audio.readyState >= 2 && !loop) {
        audioFrames++;
        driftMs = Math.max(driftMs, Math.abs(t - audio.currentTime) * 1000);
      }
      if (loop) {
        clearTimeout(timer);
        d.pause();
        if (elapsed < d.duration - .15 || elapsed > d.duration + gap / 1000 + .15)
          return reject(Error('한 바퀴 재생 시간과 원본 길이가 다릅니다.'));
        if (audio && (!audioFrames || Math.abs(audio.duration - d.duration) > .1))
          return reject(Error('내장 음원 재생 또는 길이 불일치'));
        return resolve({loop, elapsed, frames, longestMs, thresholdMs, slowFrames,
          audio:audio ? {duration:audio.duration, frames:audioFrames, maxDriftMs:driftMs, muted:true} : null});
      }
      prev = t;
      requestAnimationFrame(sample);
    });
  });
}

async function playbackCheck(dir) {
  const { project, outDir } = projectPaths(dir);
  const file = path.join(outDir, 'scene.html'), output = path.join(outDir, 'check', 'playback.json');
  const root = fs.realpathSync(project);
  for (const name of [outDir, file, path.dirname(output), output])
    if (fs.existsSync(name) && !inside(root, fs.realpathSync(name))) throw Error('프로젝트 밖의 검사 경로입니다.');
  const errors = [], report = {ok:false, sha256:null, duration:null, width:null, height:null, errors};
  let browser;
  try {
    report.sha256 = await digest(file);
    browser = await launchBrowser();
    const url = pathToFileURL(file).href;
    const page = await browser.newPage({offline:true, deviceScaleFactor:1});
    page.on('pageerror', e => errors.push(e.message.slice(0,240)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,240)); });
    page.on('request', r => {
      if (r.url() !== url && !/^(data|blob):/.test(r.url())) errors.push('외부 요청 ' + r.url().slice(0,180));
    });
    // 시작 신호가 나는 즉시 첫 프레임에서 멈춘 뒤 원본 크기로 창을 맞춘다.
    await page.addInitScript(() => {
      Object.defineProperty(window, '__portableReady', {configurable:true, set(value) {
        const d = window.__director;
        window.__autoStarted = d?.playing && d.time === 0;
        d?.pause();
        Object.defineProperty(window, '__portableReady', {value, writable:true});
      }});
    });
    await page.goto(url);
    await page.waitForFunction(() => window.__portableReady || window.__portableError, null, {timeout:45000});
    const meta = await page.evaluate(() => {
      if (window.__portableError) throw Error(window.__portableError);
      if (!window.__autoStarted) throw Error('첫 프레임 자동 재생 실패');
      const {width, height, duration} = window.__director.meta;
      return {width, height, duration};
    });
    Object.assign(report, meta);
    if (!Number.isFinite(meta.duration) || meta.duration <= 0) throw Error('잘못된 영상 길이');
    await page.setViewportSize({width:meta.width, height:meta.height});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
    Object.assign(report, await page.evaluate(measure));
    if (await digest(file) !== report.sha256) errors.push('검사 중 HTML이 변경됐습니다.');
  } catch (e) {
    errors.push(e.message.slice(0,320));
  } finally {
    await browser?.close();
  }
  report.ok = errors.length === 0;
  await writeJSON(output, report);
  if (!report.ok) throw Error('전체 재생 검사 실패 — ' + errors.slice(0,3).join(' / '));
  console.log('[확인] 오프라인 한 바퀴 ' + report.elapsed.toFixed(3) + '초 · 90ms 초과 ' +
    report.slowFrames.length + '회 · 시각 판정 별도 · ' + output);
  return report;
}

module.exports = { playbackCheck };
if (require.main === module) main(async () => {
  const { _ } = parseArgs(process.argv.slice(2));
  if (_.length !== 1) throw Error('사용법: node scripts/playback-check.js <프로젝트>');
  await playbackCheck(_[0]);
});
