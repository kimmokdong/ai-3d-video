'use strict';
// 미리보기 서버.  node scripts/serve.js <프로젝트 폴더> [--open] [--port 5180]
const { spawn } = require('node:child_process');
const { startServer, projectPaths, parseArgs, main } = require('./lib');

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['port'], flags: ['open'] });
  const p = projectPaths(o._[0] || '.');
  const server = await startServer(p.project, { port: Number(o.port) || 5180 });
  const url = `${server.url}/index.html`;
  console.log(`[미리보기] ${url}`);
  console.log('  Space 재생/정지 · ←/→ 한 프레임 · Shift+←/→ 0.5초 · 1~9 장면 재생 · ?t=2.5 특정 시각 고정');
  if (o.open) {
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
    spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  }
});
