'use strict';
// 실행: NODE_PATH에 기존 playwright-core 경로를 지정한 뒤 node experiments/exp3-skill-assets/test-assets.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const lib = require('../../ai-3d-motion-director/scripts/lib');
const script = path.join(lib.ROOT, 'scripts', 'assets.js');

async function cacheChecks() {
  const root = path.join(__dirname, '가상 프로젝트');
  const paths = { project: root, exportDir: path.join(root, 'export') };
  const source = fs.readFileSync(path.join(lib.ROOT, 'scripts', 'blender-upgrade.js'), 'utf8');
  const code = source.slice(source.indexOf('async function ensureExport('), source.indexOf('const linMean'));
  const files = new Map([
    ['scene.js', 10], ['content.js', 10], ['sound.json', 10], ['extra.js', 10],
    ['assets/tree/model.glb', 10], ['assets/tree/asset.json', 10], ['assets/textures/Grass005/Grass005_Color.jpg', 10],
    ['export/scene.glb', 20], ['export/manifest.json', 20], ['out/frame.png', 99],
  ].map(([file, time]) => [path.join(root, file), time]));
  let exports = 0;
  const context = {
    path, console: { log() {} }, exportProject: async () => { exports++; }, readJSON: async () => ({}),
    fsSync: {
      existsSync: (file) => files.has(file) || [...files.keys()].some((p) => p.startsWith(file + path.sep)),
      statSync: (file) => ({ mtimeMs: files.get(file) }),
      readdirSync: (dir, opts) => {
        const names = [...new Set([...files.keys()].filter((p) => p.startsWith(dir + path.sep)).map((p) => path.relative(dir, p).split(path.sep)[0]))];
        return opts ? names.map((name) => ({ name, isDirectory: () => !files.has(path.join(dir, name)), isFile: () => files.has(path.join(dir, name)) })) : names;
      },
    },
  };
  vm.runInNewContext(code, context);
  await context.ensureExport(paths, false);
  assert.equal(exports, 0);
  for (const file of ['scene.js', 'content.js', 'sound.json', 'extra.js', 'assets/tree/model.glb', 'assets/tree/asset.json', 'assets/textures/Grass005/Grass005_Color.jpg']) {
    files.set(path.join(root, file), 30);
    const before = exports;
    await context.ensureExport(paths, false);
    assert.equal(exports, before + 1, `${file}의 수정 감지`);
    files.set(path.join(root, file), 10);
  }
  await context.ensureExport(paths, true);
  assert.equal(exports, 8);
  files.delete(path.join(root, 'export/manifest.json'));
  await context.ensureExport(paths, false);
  assert.equal(exports, 9);
  console.log('[통과] 내보내기 캐시: 장면·내용·소리·추가 JS·하위 에셋·강제·누락');
}

async function cliChecks() {
  const fixture = path.join(__dirname, '복사 검사');
  fs.mkdirSync(fixture, { recursive: true });
  fs.writeFileSync(path.join(fixture, 'index.html'), '<!doctype html><html lang="ko"></html>');
  const filtered = path.join(fixture, '필터 복사');
  lib.copyDir(path.join(lib.ROOT, 'assets/_src'), filtered, { filter: (file) => !file.endsWith('.py') && path.basename(file) !== '__pycache__' });
  assert(fs.existsSync(path.join(filtered, 'build.sh')));
  assert(!fs.existsSync(path.join(filtered, 'common.py')));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', windowsHide: true });
  const list = run('list', '--json');
  assert.equal(list.status, 0, list.stderr);
  assert.equal(JSON.parse(list.stdout).length, 8);
  const model = path.join(fixture, 'assets/viaduct_pier/model.glb');
  if (!fs.existsSync(model)) {
    const add = run('add', fixture, 'viaduct_pier', 'textures/Concrete049');
    assert.equal(add.status, 0, add.stderr);
  }
  const previous = fs.readFileSync(model);
  assert.notEqual(run('add', fixture, 'viaduct_pier').status, 0);
  assert.deepEqual(fs.readFileSync(model), previous);
  assert.notEqual(run('add', fixture, 'textures/../../_src').status, 0);
  assert.notEqual(run('add', fixture, '없는_에셋').status, 0);
  assert(fs.readFileSync(path.join(fixture, 'assets/ASSETS.md'), 'utf8').includes('CC0 1.0'));
  let pending;
  const processStub = { argv: ['node', script, 'build'], exitCode: 0 };
  const context = {
    require: (id) => id === './lib' ? { ...lib, findBlender: () => null, main: (fn) => { pending = fn(); } } : require(id),
    process: processStub, console: { log() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(script, 'utf8'), context);
  await pending;
  assert.equal(processStub.exitCode, 2);
  console.log('[통과] 한글·필터 복사, JSON 목록, 모델·표면 복사, 기존 사본 보호, 경로 검사, Blender 없음 종료 2');
}

async function runtimeChecks() {
  const handle = await lib.openProject(path.join(__dirname, '에셋 시험'), { quiet: true });
  try {
    const result = await handle.page.evaluate(async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const { loadAsset, loadSurface } = await import('./runtime/kit/assets.js');
      const ok = (value, message) => { if (!value) throw new Error(message); };
      const near = (a, b) => Math.abs(a - b) < 1e-4;
      let loads = 0;
      const ctx = {
        THREE, loadGLB: async (url) => { loads++; return (await new GLTFLoader().loadAsync(url)).scene; },
        textureLoader: new THREE.TextureLoader(), renderer: { capabilities: { getMaxAnisotropy: () => 8 } },
      };
      const [a, b] = await Promise.all([loadAsset(ctx, 'tree_broadleaf_a', { fit: { height: 6 } }), loadAsset(ctx, 'tree_broadleaf_a')]);
      ok(loads === 1 && a !== b, '동시 로드 캐시');
      const meshes = (object) => { const list = []; object.traverse((o) => { if (o.isMesh) list.push(o); }); return list; };
      const ma = meshes(a), mb = meshes(b);
      ok(ma.every((m, i) => m.geometry === mb[i].geometry && m.material === mb[i].material), '형상·재질 공유');
      ok(ma.every((m) => m.castShadow && m.receiveShadow), '메시 그림자');
      const mask = ma.flatMap((m) => Array.isArray(m.material) ? m.material : [m.material]).filter((m) => m.alphaTest > 0);
      ok(mask.length && mask.every((m) => !m.transparent && m.side === THREE.DoubleSide), '잎 MASK 양면');
      const bounds = new THREE.Box3().setFromObject(a, true);
      ok(near(bounds.getSize(new THREE.Vector3()).y, 6) && near(bounds.min.y, 0) && near(bounds.min.x + bounds.max.x, 0), '높이·바닥 중심');
      ok(a.userData.assetId === 'tree_broadleaf_a', '에셋 id');
      const train = await loadAsset(ctx, 'train_highspeed_head', { rotateY: Math.PI / 2, fit: { length: 10, axis: 'x' } });
      ok(near(new THREE.Box3().setFromObject(train, true).getSize(new THREE.Vector3()).x, 10), '회전 후 길이');
      ok(train.scale.x === train.scale.y && train.scale.y === train.scale.z, '균일 축척');
      const target = new THREE.Box3(new THREE.Vector3(1, 2, 3), new THREE.Vector3(9, 8, 13));
      const boxed = await loadAsset(ctx, 'tree_broadleaf_a', { fit: { box: target } });
      const box = new THREE.Box3().setFromObject(boxed, true), center = box.getCenter(new THREE.Vector3());
      ok(near(center.x, 5) && near(center.z, 8) && near(box.min.y, 2), '상자 바닥 중심');
      const bs = box.getSize(new THREE.Vector3()), ts = target.getSize(new THREE.Vector3());
      ok(bs.x <= ts.x + 1e-4 && bs.y <= ts.y + 1e-4 && bs.z <= ts.z + 1e-4, '상자 안 맞춤');
      for (const options of [{ fit: { height: -1 } }, { fit: { height: 1, length: 2 } }, { fit: { length: 1, axis: 'q' } }, { rotateY: NaN }]) {
        let failed = false;
        try { await loadAsset(ctx, 'tree_broadleaf_a', options); } catch { failed = true; }
        ok(failed, '잘못된 크기·회전 거부');
      }
      let failed = false;
      try { await loadAsset(ctx, '../tree_broadleaf_a'); } catch { failed = true; }
      ok(failed, '경로 탈출 거부');
      const surface = await loadSurface(ctx, 'Grass005', { repeat: [3, 5] });
      ok(surface.isMeshStandardMaterial && surface.map.colorSpace === THREE.SRGBColorSpace && surface.normalMap.colorSpace === THREE.NoColorSpace, '표면 색 공간');
      ok([surface.map, surface.normalMap, surface.roughnessMap].every((t) => t.repeat.x === 3 && t.repeat.y === 5 && t.anisotropy === 8 && t.wrapS === THREE.RepeatWrapping), '표면 반복·anisotropy');
      let attempts = 0;
      const retry = { THREE, loadGLB: async () => { if (++attempts === 1) throw new Error('검사용 실패'); return b.children[0]; } };
      try { await loadAsset(retry, 'retry'); } catch {}
      await loadAsset(retry, 'retry');
      ok(attempts === 2, '실패 캐시 재시도');
      return { loads, meshes: ma.length, masks: mask.length };
    });
    console.log('[통과] 런타임 캐시·공유·그림자·잎 알파·모든 fit·회전·입력 검사·표면·재시도', result);
  } finally { await handle.close(); }
}

(async () => { await cacheChecks(); await cliChecks(); await runtimeChecks(); })().catch((error) => { console.error(error); process.exitCode = 1; });
