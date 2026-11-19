'use strict';
// 스킬 설치: node scripts/install.js [--claude] [--codex] [--antigravity] [--all]   (아무것도 안 주면 --claude)
// 예제의 대용량 중간 산출물(렌더 프레임, 합성 레이어)은 복사하지 않는다.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { copyDir } = require('./lib');

const NAME = 'ai-3d-motion-director';
const SRC = path.resolve(__dirname, '..');
const TARGETS = {
  claude: path.join(os.homedir(), '.claude', 'skills', NAME),
  codex: path.join(os.homedir(), '.codex', 'skills', NAME),
  antigravity: path.join(os.homedir(), '.gemini', 'config', 'skills', NAME),
};
const SKIP_NAMES = new Set(['node_modules', '.git']);
const SKIP_IN_EXAMPLES = /[\\/]examples[\\/][^\\/]+[\\/](blender[\\/][^\\/]+[\\/](frames|calib)|export[\\/]layers|out[\\/]compare[\\/]final_[^\\/]+)$/;

const args = process.argv.slice(2).map((a) => a.replace(/^--/, ''));
const unknown = args.filter((a) => a !== 'all' && !(a in TARGETS));
if (unknown.length) { console.error(`알 수 없는 옵션: ${unknown.join(', ')}`); process.exit(2); }
const chosen = args.includes('all') ? Object.keys(TARGETS) : args.length ? args : ['claude'];

for (const key of chosen) {
  const dest = TARGETS[key];
  if (path.resolve(dest) === SRC) { console.log(`[건너뜀] ${key}: 이미 그 위치에서 실행 중`); continue; }
  fs.mkdirSync(dest, { recursive: true });
  copyDir(SRC, dest, { filter: (p) => !SKIP_NAMES.has(path.basename(p)) && !SKIP_IN_EXAMPLES.test(p) });
  const npm = spawnSync('npm install --silent --no-fund --no-audit', { cwd: path.join(dest, 'scripts'), stdio: 'inherit', shell: true });
  console.log(`[설치] ${key} → ${dest}${npm.status === 0 ? '' : '  (npm install 실패: scripts/ 에서 직접 실행하세요)'}`);
}
