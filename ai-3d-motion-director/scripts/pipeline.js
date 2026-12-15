'use strict';
// 스타일은 scene.js에서 정한다. 출력은 독립 HTML이 기본이다.
// node scripts/pipeline.js <프로젝트> [--output html|mp4|blender] [--skip-check]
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

function outputMode(o) {
  const legacy = o.quality !== undefined || o.samples !== undefined || o['skip-preview'];
  const output = o.output ?? (legacy ? 'blender' : 'html');
  if (!['html', 'mp4', 'blender'].includes(output)) throw Error('출력은 html, mp4, blender 중 선택하세요.');
  if (output !== 'blender' && legacy) throw Error('--quality, --samples, --skip-preview는 Blender 출력 전용입니다.');
  return output;
}

module.exports = { outputMode };
if (require.main === module) main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['quality', 'samples', 'output'], flags: ['skip-check', 'skip-preview'] });
  const dir = o._[0];
  if (!dir) throw new Error('사용법: node scripts/pipeline.js <프로젝트> [--output html|mp4|blender]');
  const output = outputMode(o);
  const quality = o.quality || 'semi';
  if (!['semi', 'draft'].includes(quality)) throw new Error(quality === 'real' || quality === 'both'
    ? 'Cycles(real/both)는 이 스킬에서 지원하지 않습니다. --quality semi 또는 draft 를 쓰세요.'
    : `알 수 없는 품질: ${quality} (--quality semi 또는 draft)`);
  if (!o['skip-check']) await step('check.js', [dir]);
  if (output === 'html') return step('export-html.js', [dir]);
  if (output === 'mp4') return step('render-preview.js', [dir]);
  if (!o['skip-preview']) await step('render-preview.js', [dir]);
  await step('blender-upgrade.js', [dir, '--quality', quality, '--re-export', ...(o.samples ? ['--samples', o.samples] : [])]);
  await step('compare.js', [dir]);
  console.log('\n[완료] out/ 폴더의 영상과 transfer-report.md, out/compare/sheet_*.png 를 확인하세요.');
});
