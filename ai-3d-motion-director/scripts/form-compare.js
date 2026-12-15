'use strict';
// 형태 다듬기 전후 비교(references/form-refinement.md §6)
//   node scripts/form-compare.js <프로젝트> [--frames 60,150,240] [--scale 50] [--samples 24] [--re-export]
//     → 같은 기준 프레임을 Blender 업그레이드로 두 번(--no-form / 형태 다듬기) 렌더해 out/form/sheet.png(왼쪽 전, 오른쪽 후)와
//       out/form/report.json(적용 내용·프레임당 시간 차이)을 만든다.
//   node scripts/form-compare.js --thumbs <데모폴더> [--styles semi,toon,miniature,iso]
//     → 각 스타일 프로젝트의 out/form/ 결과를 작은 썸네일로 모아 out/form-thumbs.png(위 = 전, 아래 = 후)를 만든다.
//       "섬네일 크기에서도 스타일이 바로 구별되는가, 형태 다듬기가 그 차이를 키웠는가"를 보는 판.
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { ROOT, projectPaths, findBlender, runBlender, launchBrowser, contactSheet, readJSON, parseArgs, main } = require('./lib');
const { exportProject } = require('./export-scene');

const BUILD = path.join(ROOT, 'blender', 'ai3d_build.py');
const NAME = { photoreal: '실사', semi: '세미리얼', anime: '일본 애니메이션풍', toon: '3D 카툰', miniature: '미니어처 모형', iso: '아이소메트릭' };

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['frames', 'scale', 'samples', 'thumbs', 'styles', 'exposure'], flags: ['re-export'] });
  if (o.thumbs) return thumbs(path.resolve(o.thumbs), (o.styles || 'semi,toon,miniature,iso').split(','));
  if (!o._[0]) throw new Error('사용법: node scripts/form-compare.js <프로젝트> [--frames 60,150,240]');
  const paths = projectPaths(o._[0]);
  const blender = findBlender();
  if (!blender) throw new Error('Blender 를 찾지 못했습니다.');
  const glb = path.join(paths.exportDir, 'scene.glb');
  if (o['re-export'] || !fsSync.existsSync(glb) || fsSync.statSync(path.join(paths.project, 'scene.js')).mtimeMs > fsSync.statSync(glb).mtimeMs) {
    console.log('[진행] Three.js 장면 내보내기');
    await exportProject(paths.project, {});
  }
  const manifest = await readJSON(path.join(paths.exportDir, 'manifest.json'));
  const ref = manifest.referenceFrames || [0];
  const frames = o.frames ? o.frames.split(',').map(Number) : [...new Set([ref[Math.floor(ref.length * 0.3)], ref[Math.floor(ref.length * 0.55)], ref[ref.length - 1]])];
  // 노출: 이전 업그레이드의 자동 보정값이 있으면 같은 값(두 판에 똑같이)
  let exposure = o.exposure != null ? Number(o.exposure) : 0;
  const prev = path.join(paths.blenderDir, 'upgrade_semi', 'summary.json');
  if (o.exposure == null && fsSync.existsSync(prev)) exposure = (await readJSON(prev)).exposure_auto ?? 0;
  const outDir = path.join(paths.outDir, 'form');
  await fs.mkdir(outDir, { recursive: true });
  const res = {};
  for (const [tag, extra] of [['off', ['--no-form']], ['on', []]]) {
    const dir = path.join(paths.blenderDir, 'form-check', tag);
    await fs.rm(dir, { recursive: true, force: true });
    const summary = path.join(dir, 'summary.json');
    const t0 = Date.now();
    console.log(`[진행] Blender ${tag === 'on' ? '형태 다듬기 켬' : '형태 다듬기 끔'} — 프레임 ${frames.join(',')}`);
    await runBlender(blender, BUILD, ['--project', paths.project, '--quality', 'semi', '--mode', 'upgrade', '--frames', frames.join(','),
      '--scale', String(o.scale || 50), '--samples', String(o.samples || 24), '--exposure', String(exposure), '--out', dir, '--summary', summary, ...extra], {
      onLine: (line) => { if (/형태 다듬기|오류|Error|Traceback/.test(line)) console.log('  ' + line); },
    });
    const s = await readJSON(summary);
    res[tag] = { seconds: Math.round((Date.now() - t0) / 1000), secondsPerFrame: s.seconds_per_frame, form: s.form_applied, formSeconds: s.form_seconds };
  }
  const cells = [];
  for (const f of frames) {
    const n = String(f).padStart(5, '0');
    cells.push({ file: path.join(paths.blenderDir, 'form-check', 'off', `${n}.png`), label: `${(f / manifest.fps).toFixed(2)}s · 형태 다듬기 전` });
    cells.push({ file: path.join(paths.blenderDir, 'form-check', 'on', `${n}.png`), label: `${(f / manifest.fps).toFixed(2)}s · 형태 다듬기 후` });
  }
  const browser = await launchBrowser({ quiet: true });
  try {
    await contactSheet(browser, cells, { columns: 2, cellWidth: 900, title: `${manifest.title} — 형태 다듬기 전/후 (${NAME[manifest.style] || manifest.style}, Blender EEVEE ${o.scale || 50}%)`, out: path.join(outDir, 'sheet.png') });
  } finally { await browser.close(); }
  for (const [i, f] of frames.entries()) {
    const n = String(f).padStart(5, '0');
    for (const tag of ['off', 'on']) await fs.copyFile(path.join(paths.blenderDir, 'form-check', tag, `${n}.png`), path.join(outDir, `${tag}_${i + 1}.png`));
  }
  const report = { style: manifest.style, frames, exposure, scale: o.scale || 50, samples: o.samples || 24, ...res,
    renderTimeChange: res.off.secondsPerFrame ? +(res.on.secondsPerFrame / res.off.secondsPerFrame).toFixed(2) : null };
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  console.log(`[결과] 프레임당 ${res.off.secondsPerFrame}s → ${res.on.secondsPerFrame}s (×${report.renderTimeChange}), 형태 다듬기 준비 ${res.on.formSeconds}s`);
  console.log(`[완료] ${path.join(outDir, 'sheet.png')}`);
});

async function thumbs(demo, styles) {
  const cells = [];
  for (const tag of ['off', 'on']) for (const st of styles) {
    const f = path.join(demo, st, 'out', 'form', `${tag}_2.png`);
    cells.push({ file: f, label: `${NAME[st] || st} · ${tag === 'on' ? '후' : '전'}` });
  }
  const browser = await launchBrowser({ quiet: true });
  const out = path.join(demo, 'out-form-thumbs.png');
  try {
    await contactSheet(browser, cells, { columns: styles.length, cellWidth: 320, title: '썸네일 크기 비교 — 위: 형태 다듬기 전, 아래: 후', out });
  } finally { await browser.close(); }
  console.log(`[완료] ${out}`);
}
