'use strict';
// 확정된 연출을 한 번에: 검사 → Three.js 미리보기 MP4 → Blender 업그레이드(+합성) → 비교 보고서
//   node scripts/pipeline.js <프로젝트> [--quality semi|draft] [--samples N] [--skip-check] [--skip-preview]
const path = require('node:path');
const { spawn } = require('node:child_process');
const { parseArgs, main } = require('./lib');

function step(script, args) {
  return new Promise((resolve, reject) => {
    console.log(`\n▶ ${script} ${args.join(' ')}`);
    const child = spawn(process.execPath, [path.join(__dirname, script), ...args], { stdio: 'inherit', windowsHide: true });
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${script} 실패 (${code})`))));
  });
}

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['quality', 'samples'], flags: ['skip-check', 'skip-preview'] });
  const dir = o._[0];
  if (!dir) throw new Error('사용법: node scripts/pipeline.js <프로젝트> [--quality semi|draft]');
  const quality = o.quality || 'semi';
  if (!['semi', 'draft'].includes(quality)) throw new Error(quality === 'real' || quality === 'both'
    ? 'Cycles(real/both)는 이 스킬에서 지원하지 않습니다. --quality semi 또는 draft 를 쓰세요.'
    : `알 수 없는 품질: ${quality} (--quality semi 또는 draft)`);
  if (!o['skip-check']) await step('check.js', [dir]);
  if (!o['skip-preview']) await step('render-preview.js', [dir]);
  await step('blender-upgrade.js', [dir, '--quality', quality, '--re-export', ...(o.samples ? ['--samples', o.samples] : [])]);
  await step('compare.js', [dir]);
  console.log('\n[완료] out/ 폴더의 영상과 transfer-report.md, out/compare/sheet_*.png 를 확인하세요.');
});
