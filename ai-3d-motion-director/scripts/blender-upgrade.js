'use strict';
// Blender 그래픽 업그레이드 + 렌더 + 합성 → MP4
//   node scripts/blender-upgrade.js <프로젝트> [--quality semi|draft] [--mode upgrade|restore]
//        [--frames all|ref] [--samples N] [--scale 100] [--exposure auto|EV] [--view "ACES 1.3"]
//        [--no-composite] [--estimate] [--no-sound] [--no-form]
// 엔진은 EEVEE 만 쓴다(semi=고품질 완성본, draft=빠른 확인). Cycles 는 이 스킬에서 지원하지 않는다.
// 순서: (export 가 없거나 장면 코드·소리·에셋보다 오래됐으면) 내보내기 → 노출 자동 보정 → 본 렌더 → 합성 → MP4
// 결과: blender/scene_<모드>_<품질>.blend, blender/<모드>_<품질>/frames/*.png, summary.json, out/blender-<모드>_<품질>.mp4
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { ROOT, projectPaths, findBlender, runBlender, hasFFmpeg, runFFmpeg, launchBrowser, imageStats, readJSON, parseArgs, main } = require('./lib');
const { exportProject } = require('./export-scene');
const { muxInto } = require('./sound');

const BUILD = path.join(ROOT, 'blender', 'ai3d_build.py');

async function ensureExport(paths, force) {
  const glb = path.join(paths.exportDir, 'scene.glb');
  const inputs = fsSync.readdirSync(paths.project)
    .filter((name) => name.endsWith('.js') || name === 'sound.json')
    .map((name) => path.join(paths.project, name));
  function assetFiles(dir) {
    if (!fsSync.existsSync(dir)) return;
    for (const entry of fsSync.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) assetFiles(file);
      else if (entry.isFile()) inputs.push(file);
    }
  }
  assetFiles(path.join(paths.project, 'assets'));
  assetFiles(path.join(paths.project, 'runtime'));
  inputs.push(path.join(__dirname, 'review.js'), path.join(__dirname, 'export-scene.js'));
  const stale = !fsSync.existsSync(glb) || !fsSync.existsSync(path.join(paths.exportDir, 'manifest.json')) ||
    inputs.some((file) => fsSync.statSync(file).mtimeMs > fsSync.statSync(glb).mtimeMs);
  if (stale || force) {
    console.log('[진행] Three.js 장면 내보내기(GLB + 채널 + 레이어)');
    await exportProject(paths.project, {});
  }
  return readJSON(path.join(paths.exportDir, 'manifest.json'));
}

const linMean = (s) => s.lum.reduce((a, v) => a + Math.pow(v, 2.2), 0) / s.lum.length;

async function calibrate(blender, paths, manifest, q, mode, opts) {
  const ref = manifest.referenceFrames;
  const pick = [...new Set([ref[Math.floor(ref.length * 0.25)], ref[Math.floor(ref.length * 0.5)], ref[Math.floor(ref.length * 0.75)]])];
  const dir = path.join(paths.blenderDir, `${mode}_${q}`, 'calib');
  await fs.rm(dir, { recursive: true, force: true });
  const summary = path.join(dir, 'summary.json');
  await runBlender(blender, BUILD, ['--project', paths.project, '--quality', q, '--mode', mode, '--frames', pick.join(','), '--scale', '25',
    '--samples', '16', '--exposure', '0', '--view', opts.view, ...(opts.noForm ? ['--no-form'] : []), '--out', dir, '--summary', summary], { onLine: () => {} });
  const browser = await launchBrowser({ quiet: true });
  try {
    const bufs = [];
    for (const f of pick) {
      bufs.push(await fs.readFile(path.join(paths.exportDir, 'reference', `base_${String(f).padStart(5, '0')}.png`)));
      bufs.push(await fs.readFile(path.join(dir, `${String(f).padStart(5, '0')}.png`)));
    }
    const st = await imageStats(browser, bufs);
    let three = 0, blend = 0;
    for (let i = 0; i < st.length; i += 2) { three += linMean(st[i]); blend += linMean(st[i + 1]); }
    const ev = Math.max(-2, Math.min(2, Math.log2(three / Math.max(blend, 1e-6))));
    const s = await readJSON(summary);
    return { ev: +ev.toFixed(3), frames: pick, threeMean: three / pick.length, blenderMean: blend / pick.length, secondsPerFrameAt25: s.seconds_per_frame };
  } finally { await browser.close(); }
}

async function composite(paths, manifest, framesDir, out, scale) {
  const W = manifest.width, H = manifest.height, fps = manifest.exportFps;
  const inputs = ['-framerate', String(fps), '-i', path.join(framesDir, '%05d.png')];
  const filters = [`[0:v]scale=${W}:${H}:flags=lanczos,format=gbrp[base]`];
  let cur = 'base', idx = 1;
  const L = manifest.layerDirs || {};
  if (L['fx-add']) {
    inputs.push('-framerate', String(fps), '-i', path.join(paths.exportDir, L['fx-add'], '%05d.png'));
    filters.push(`[${idx}:v]scale=${W}:${H},format=gbrp[fxa]`, `[${cur}][fxa]blend=all_mode=addition[c${idx}]`);
    cur = `c${idx}`; idx++;
  }
  for (const name of ['fx-alpha', 'overlay']) {
    if (!L[name]) continue;
    inputs.push('-framerate', String(fps), '-i', path.join(paths.exportDir, L[name], '%05d.png'));
    filters.push(`[${idx}:v]scale=${W}:${H},format=rgba[l${idx}]`, `[${cur}][l${idx}]overlay=format=auto[c${idx}]`);
    cur = `c${idx}`; idx++;
  }
  filters.push(`[${cur}]format=yuv420p[v]`);
  await fs.mkdir(path.dirname(out), { recursive: true });
  await runFFmpeg([...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-frames:v', String(manifest.frames),
    '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', '-movflags', '+faststart', '-r', String(fps), out]);
}

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['quality', 'mode', 'frames', 'samples', 'scale', 'exposure', 'view'], flags: ['no-composite', 'estimate', 're-export', 'no-sound', 'no-form'] });
  if (!o._[0]) throw new Error('사용법: node scripts/blender-upgrade.js <프로젝트> [--quality semi|draft]');
  const quality = o.quality || 'semi';
  if (quality === 'real' || quality === 'both') throw new Error('Cycles(real/both)는 이 스킬에서 지원하지 않습니다. --quality semi 또는 draft 를 쓰세요.');
  if (!['semi', 'draft'].includes(quality)) throw new Error(`알 수 없는 품질: ${quality} (--quality semi 또는 draft)`);
  const paths = projectPaths(o._[0]);
  const blender = findBlender();
  if (!blender) throw new Error('Blender 를 찾지 못했습니다. 설치(Windows: winget install BlenderFoundation.Blender) 후 다시 실행하거나 BLENDER_PATH 를 지정하세요.');
  console.log(`[정보] Blender: ${blender}`);
  let manifest = await ensureExport(paths, o['re-export']);
  // 일본 애니메이션풍: 원래(사실풍) 재질로 내보낸 것이어야 한다(런타임 1.3+ 의 manifest.anime). 예전 내보내기면 다시 내보낸다.
  if (manifest.style === 'anime' && !manifest.anime) manifest = await ensureExport(paths, true);
  if (manifest.style === 'anime' && (o.mode || 'upgrade') !== 'upgrade') throw new Error('일본 애니메이션풍은 업그레이드 모드만 됩니다(Blender 가 실사 업그레이드 + 애니 마감을 한다).');
  const channels = await readJSON(path.join(paths.exportDir, 'channels.json'));
  manifest.exportFps = channels.fps;
  const mode = o.mode || 'upgrade';
  const qualities = [quality];
  const opts = { view: o.view || (manifest.style === 'photoreal' ? 'AgX' : 'ACES 1.3'), noForm: !!o['no-form'] };
  const results = [];
  for (const q of qualities) {
    const tag = `${mode}_${q}`;
    const work = path.join(paths.blenderDir, tag);
    const framesDir = path.join(work, 'frames');
    console.log(`\n[진행] ${tag} — ${q === 'semi' ? 'EEVEE(고품질)' : 'EEVEE 빠른 확인'}`);
    let exposure = 0, calib = null;
    if (manifest.style === 'anime' && (!o.exposure || o.exposure === 'auto')) {
      console.log('[정보] 일본 애니메이션풍: 노출 자동 보정 생략(애니 마감이 하늘·해·색을 새로 정한다)');
    } else if (!o.exposure || o.exposure === 'auto') {
      calib = await calibrate(blender, paths, manifest, q, mode, opts);
      exposure = calib.ev;
      console.log(`[정보] 노출 자동 보정 ${exposure >= 0 ? '+' : ''}${exposure} EV (Three.js 기준 프레임 밝기에 맞춤) · 저해상도 프레임당 ${calib.secondsPerFrameAt25}s`);
    } else exposure = Number(o.exposure);
    if (o.estimate) {
      const frames = o.frames === 'ref' ? manifest.referenceFrames.length : manifest.frames;
      console.log(calib?.secondsPerFrameAt25
        ? `[정보] 예상: ${frames}프레임 × (해상도 100% 기준 대략 ${(calib.secondsPerFrameAt25 * 3).toFixed(1)}s) — 실제 시간은 첫 프레임 진행 로그로 확인`
        : `[정보] ${frames}프레임 · 시간 측정 전입니다. --quality draft --frames ref 로 먼저 확인하세요.`);
      continue;
    }
    await fs.rm(framesDir, { recursive: true, force: true });
    const blend = path.join(paths.blenderDir, `scene_${tag}.blend`);
    const t0 = Date.now();
    await runBlender(blender, BUILD, ['--project', paths.project, '--quality', q, '--mode', mode, '--frames', o.frames || 'all',
      '--scale', String(o.scale || 100), ...(o.samples ? ['--samples', String(o.samples)] : []), '--exposure', String(exposure),
      '--view', opts.view, ...(opts.noForm ? ['--no-form'] : []), '--out', framesDir, '--save', blend, '--summary', path.join(work, 'summary.json')], {
      onLine: (line) => {
        if (!/^\[(진행|정보|경고|오류|완료)\]/.test(line) && !/Traceback|Error:/.test(line)) return;
        const m = line.match(/렌더 (\d+)\/(\d+)/);
        if (m && !(m[1] === '1' || Number(m[1]) % 15 === 0 || m[1] === m[2])) return;
        console.log('  ' + line);
      },
    });
    const summary = await readJSON(path.join(work, 'summary.json'));
    for (const msg of summary.warnings || []) console.log('[경고] ' + msg);
    summary.calibration = calib;
    summary.exposure_auto = exposure;
    await fs.writeFile(path.join(work, 'summary.json'), JSON.stringify(summary, null, 1));
    let video = null;
    if ((o.frames || 'all') === 'all' && !o['no-composite'] && hasFFmpeg()) {
      video = path.join(paths.outDir, `blender-${tag}.mp4`);
      await composite(paths, manifest, framesDir, video, Number(o.scale) || 100);
      if (!o['no-sound']) await muxInto(paths.project, video, { duration: manifest.duration });
      console.log(`[완료] ${video}`);
    }
    results.push({ tag, blend, video, seconds: Math.round((Date.now() - t0) / 1000), spf: summary.seconds_per_frame, device: summary.device });
  }
  for (const r of results) console.log(`[결과] ${r.tag}: ${r.seconds}초 (프레임당 ${r.spf}s, ${r.device}) · ${r.video || '(영상 없음)'} · ${r.blend}`);
  if (results.length) console.log(`[다음] 비교 보고서: node "${path.join(ROOT, 'scripts', 'compare.js')}" "${paths.project}"`);
});
