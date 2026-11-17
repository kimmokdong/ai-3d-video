'use strict';
// 새 영상 프로젝트 만들기.  node scripts/new-project.js <폴더> --title "제목" [--duration 10]
// 기존 프로젝트의 runtime/vendor 만 최신으로:  node scripts/new-project.js <폴더> --update-runtime
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, parseArgs, main } = require('./lib');

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['title', 'duration'], flags: ['update-runtime', 'force'] });
  const dir = o._[0];
  if (!dir) throw new Error('사용법: node scripts/new-project.js <폴더> --title "제목" [--duration 10]');
  const dest = path.resolve(dir);
  const exists = fs.existsSync(path.join(dest, 'index.html'));
  const copyRuntime = () => {
    fs.rmSync(path.join(dest, 'runtime'), { recursive: true, force: true });
    fs.cpSync(path.join(ROOT, 'runtime'), path.join(dest, 'runtime'), { recursive: true });
    if (!fs.existsSync(path.join(dest, 'vendor', 'three')) || o['update-runtime']) {
      fs.cpSync(path.join(ROOT, 'vendor', 'three'), path.join(dest, 'vendor', 'three'), { recursive: true, force: true });
    }
  };
  if (o['update-runtime']) {
    if (!exists) throw new Error('index.html 이 있는 기존 프로젝트 폴더가 아닙니다.');
    copyRuntime();
    console.log(`[갱신] runtime/, vendor/three → ${dest}`);
    return;
  }
  if (exists && !o.force) throw new Error(`이미 프로젝트가 있습니다: ${dest} (runtime 만 갱신하려면 --update-runtime)`);
  const title = o.title || path.basename(dest);
  const duration = String(Number(o.duration) > 0 ? Number(o.duration) : 10);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of ['index.html', 'scene.js', 'director.md', 'sound.json']) {
    const text = fs.readFileSync(path.join(ROOT, 'templates', 'project', f), 'utf8')
      .replaceAll('__TITLE__', title.replace(/[<>"`]/g, '')).replaceAll('__DURATION__', duration);
    fs.writeFileSync(path.join(dest, f), text);
  }
  copyRuntime();
  console.log(`[생성] ${dest}\n  scene.js 를 편집한 뒤: node "${path.join(ROOT, 'scripts', 'serve.js')}" "${dest}" --open`);
});
