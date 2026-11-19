'use strict';
// 보관함 목록·프로젝트 복사·Blender 재생성·무결성 확인.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ROOT, copyDir, inside, projectPaths, findBlender, runBlender, main } = require('./lib');
const ASSETS = path.join(ROOT, 'assets');
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function catalog() {
  return fs.readdirSync(ASSETS, { withFileTypes: true }).filter((entry) => entry.isDirectory())
    .map((entry) => path.join(ASSETS, entry.name, 'asset.json')).filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8'))).sort((a, b) => a.id.localeCompare(b.id));
}

function modelDir(id) {
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`에셋 id가 올바르지 않습니다: ${id}`);
  return path.join(ASSETS, id);
}

function verifyAsset(asset) {
  const dir = modelDir(asset.id);
  for (const file of ['asset.json', 'model.glb', 'preview.png']) {
    if (!fs.existsSync(path.join(dir, file))) throw new Error(`${asset.id}: ${file}이 없습니다.`);
  }
  const model = path.join(dir, 'model.glb');
  if (hash(model) !== asset.sha256) throw new Error(`${asset.id}: model.glb의 sha256이 다릅니다.`);
  if (fs.statSync(model).size !== asset.fileBytes || asset.fileBytes > 4_000_000) throw new Error(`${asset.id}: 모델 용량 기록 또는 4MB 예산을 확인하세요.`);
  if (fs.statSync(path.join(dir, 'preview.png')).size > 200_000) throw new Error(`${asset.id}: 미리보기가 200KB를 넘습니다.`);
  const script = path.resolve(ASSETS, asset.source.script);
  if (!inside(path.join(ASSETS, '_src'), script) || !fs.existsSync(script)) throw new Error(`${asset.id}: 생성 스크립트가 없습니다.`);
}

function surfaceRecord(name) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error(`텍스처 이름이 올바르지 않습니다: ${name}`);
  const files = ['Color', 'NormalGL', 'Roughness'].map((suffix) => `${name}_${suffix}.jpg`);
  const digest = crypto.createHash('sha256');
  for (const file of files) {
    const full = path.join(ASSETS, 'textures', name, file);
    if (!fs.existsSync(full)) throw new Error(`표면 텍스처가 없습니다: ${full}`);
    digest.update(file + '\0'); digest.update(fs.readFileSync(full));
  }
  return { id: `textures/${name}`, version: 1, sha256: digest.digest('hex'), license: 'CC0 1.0', url: `https://ambientcg.com/a/${name}` };
}

main(async () => {
  const [command, ...args] = process.argv.slice(2);
  const assets = catalog();
  if (command === 'list') {
    if (args.some((arg) => arg !== '--json')) throw new Error('사용법: assets.js list [--json]');
    if (args.includes('--json')) console.log(JSON.stringify(assets, null, 2));
    else {
      for (const a of assets) console.log(`${a.id} | ${a.kind} | ${a.tags.join(', ')} | ${Object.values(a.size).map((n) => n.toFixed(3)).join(' × ')} m | 삼각형 ${a.triangles.toLocaleString()} | ${(a.fileBytes / 1e6).toFixed(3)} MB | ${a.limits}`);
      console.log(`[표면] ${fs.readdirSync(path.join(ASSETS, 'textures')).map((name) => `textures/${name}`).join(', ')}`);
    }
  } else if (command === 'verify') {
    if (args.length) throw new Error('사용법: assets.js verify');
    if (!assets.length) throw new Error('보관함에 asset.json이 없습니다.');
    for (const asset of assets) { verifyAsset(asset); console.log(`[확인] ${asset.id}`); }
    for (const name of fs.readdirSync(path.join(ASSETS, 'textures'))) surfaceRecord(name);
    function bytes(dir) { return fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => sum + (entry.isDirectory() ? bytes(path.join(dir, entry.name)) : fs.statSync(path.join(dir, entry.name)).size), 0); }
    const total = bytes(ASSETS);
    if (total > 40_000_000) throw new Error(`보관함이 40MB를 넘습니다: ${total} bytes`);
    console.log(`[완료] 모델 ${assets.length}개·표면 텍스처 확인, 보관함 ${(total / 1e6).toFixed(3)} MB`);
  } else if (command === 'add') {
    const [project, ...ids] = args;
    if (!project || !ids.length) throw new Error('사용법: assets.js add <프로젝트> <id...|textures/이름...>');
    const { project: dest } = projectPaths(project);
    if (inside(ASSETS, dest)) throw new Error('보관함 안에는 프로젝트 사본을 만들 수 없습니다.');
    const selected = [...new Set(ids)].map((id) => {
      if (id.startsWith('textures/')) return surfaceRecord(id.slice('textures/'.length));
      const asset = assets.find((a) => a.id === id);
      if (!asset) throw new Error(`보관함에 없는 에셋입니다: ${id} (list로 확인하세요)`);
      verifyAsset(asset);
      return asset;
    });
    const log = path.join(dest, 'assets', 'ASSETS.md');
    let text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '# 프로젝트 에셋 사본\n\n보관함 갱신은 이 사본에 영향을 주지 않습니다. 표면 묶음 sha256은 Color→NormalGL→Roughness 순으로 파일명+NUL+파일 내용을 합친 해시입니다.\n\n| id | 버전 | sha256 | 라이선스 |\n|---|---:|---|---|\n';
    for (const a of selected) {
      const target = path.join(dest, 'assets', a.id);
      if (fs.existsSync(target)) throw new Error(`이미 프로젝트 사본이 있습니다: ${a.id}. 기존 영상을 보호하려고 덮어쓰지 않습니다.`);
    }
    for (const a of selected) {
      copyDir(path.join(ASSETS, a.id), path.join(dest, 'assets', a.id));
      text += `| ${a.id} | ${a.version} | ${a.sha256} | ${a.license} |\n`;
      fs.writeFileSync(log, text, 'utf8');
      console.log(`[복사] ${a.id} → ${dest}`);
    }
  } else if (command === 'build') {
    const selected = args.length ? [...new Set(args)].map((id) => {
      const asset = assets.find((a) => a.id === id);
      if (!asset) throw new Error(`보관함에 없는 에셋입니다: ${id}`);
      return asset;
    }) : assets;
    const blender = findBlender();
    if (!blender) {
      console.error('[안내] Blender가 없어 새 모델을 만들 수 없습니다. 보관함의 기존 모델은 add로 복사해 바로 사용할 수 있습니다. 설치된 Blender가 있다면 BLENDER_PATH에 실행 파일 경로를 지정하세요.');
      process.exitCode = 2; return;
    }
    for (const a of selected) {
      const script = path.resolve(ASSETS, a.source.script);
      if (!inside(path.join(ASSETS, '_src'), script)) throw new Error('생성 스크립트는 assets/_src 안에 있어야 합니다.');
      const seed = /^--seed (-?\d+)$/.exec(a.source.args);
      if (!seed) throw new Error(`${a.id}: source.args는 --seed 정수 형식이어야 합니다.`);
      const dir = modelDir(a.id);
      console.log(`[제작] ${a.id}`);
      await runBlender(blender, script, ['--out', path.join(dir, 'model.glb'), '--seed', seed[1], '--preview', path.join(dir, 'preview.png')], { onLine: (line) => { if (line.startsWith('[측정]')) console.log(line); } });
      verifyAsset(JSON.parse(fs.readFileSync(path.join(dir, 'asset.json'), 'utf8')));
    }
  } else throw new Error('사용법: assets.js list [--json] | add <프로젝트> <id...> | build [id...] | verify');
});
