'use strict';
// Three.js 장면 → Blender 이전 패키지.
//   node scripts/export-scene.js <프로젝트> [--fps 30] [--no-layers] [--ref-times 0,2.5]
// 결과(export/):
//   scene.glb       형상·재질·계층(t=0, 조명·카메라·합성 효과 제외)
//   channels.json   프레임별 상태(노드 TRS·가시성, 재질 값, 카메라 행렬·FOV, 조명) — 애니메이션 베이킹
//   manifest.json   장면 설명(오브젝트 id·역할·업그레이드 힌트·효과 이전 방식·경고)
//   reference/      비교용 Three.js 기준 프레임(base 레이어: 합성 효과·글자 제외)
//   layers/fx-add, fx-alpha, overlay   합성 레이어 PNG 시퀀스(있을 때만)
const fs = require('node:fs/promises');
const path = require('node:path');
const { openProject, captureAt, setLayer, writeJSON, parseArgs, main } = require('./lib');

/** Radiance RGBE(.hdr, 비압축 스캔라인). data: Float32 RGBA, 위쪽 행부터 */
function encodeHDR(width, height, data) {
  const header = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`, 'ascii');
  const px = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const v = Math.max(r, g, b);
    if (!(v > 1e-32)) continue;
    const e = Math.ceil(Math.log2(v) + 1e-9);
    const sc = 256 / Math.pow(2, e);
    px[i * 4] = Math.min(255, Math.floor(r * sc)); px[i * 4 + 1] = Math.min(255, Math.floor(g * sc)); px[i * 4 + 2] = Math.min(255, Math.floor(b * sc)); px[i * 4 + 3] = e + 128;
  }
  return Buffer.concat([header, px]);
}

async function exportProject(dir, { fps, layers = true, refTimes, quiet = false } = {}) {
  const h = await openProject(dir, { quiet });
  const { page, meta, errors, paths } = h;
  try {
    const exp = paths.exportDir;
    await fs.rm(exp, { recursive: true, force: true });
    await fs.mkdir(exp, { recursive: true });
    fps = fps || meta.fps;
    const b64 = await page.evaluate(async () => {
      const bytes = await window.__director.exportGLB();
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    });
    await fs.writeFile(path.join(exp, 'scene.glb'), Buffer.from(b64, 'base64'));
    const channels = await page.evaluate((f) => window.__director.bake(f), fps);
    await writeJSON(path.join(exp, 'channels.json'), channels);
    const manifest = await page.evaluate(() => window.__director.manifest());
    // 반사 환경 -> Radiance HDR (Blender 월드 조명)
    const env = await page.evaluate(() => {
      const e = window.__director.exportEnvironment(1024);
      if (!e) return null;
      const u8 = new Uint8Array(e.data.buffer);
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return { width: e.width, height: e.height, intensity: e.intensity, b64: btoa(s) };
    });
    if (env) {
      const buf = Buffer.from(env.b64, 'base64');
      const data = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
      await fs.writeFile(path.join(exp, 'environment.hdr'), encodeHDR(env.width, env.height, data));
      manifest.look.environmentMap = 'environment.hdr';
      manifest.look.envIntensity = env.intensity;
    }
    const scenes = manifest.scenes;
    // 비교 기준 시각: 시작·장면 경계 중간·끝 (프레임 격자에 맞춤)
    let times = refTimes;
    if (!times) {
      const set = new Set([0]);
      for (const s of scenes) set.add(Math.round(((s.start + s.end) / 2) * fps) / fps);
      for (const s of scenes.slice(1)) set.add(Math.round(s.start * fps) / fps);
      set.add((channels.frames - 1) / fps);
      times = [...set].sort((a, b) => a - b);
    }
    manifest.referenceFrames = times.map((t) => Math.round(t * fps));
    manifest.exportFps = fps;
    await fs.mkdir(path.join(exp, 'reference'), { recursive: true });
    await setLayer(page, 'base');
    for (const f of manifest.referenceFrames) await fs.writeFile(path.join(exp, 'reference', `base_${String(f).padStart(5, '0')}.png`), await captureAt(page, f / fps));
    await setLayer(page, 'beauty');
    for (const f of manifest.referenceFrames) await fs.writeFile(path.join(exp, 'reference', `beauty_${String(f).padStart(5, '0')}.png`), await captureAt(page, f / fps));

    manifest.layerDirs = {};
    if (layers) {
      const want = [['fx-add', manifest.layers.fxAdd, false], ['fx-alpha', manifest.layers.fxAlpha, true], ['overlay', manifest.layers.overlay, true]];
      for (const [name, on, transparent] of want) {
        if (!on) continue;
        const d = path.join(paths.layersDir, name);
        await fs.mkdir(d, { recursive: true });
        await setLayer(page, name);
        if (!quiet) console.log(`[레이어] ${name} ${channels.frames}프레임`);
        for (let i = 0; i < channels.frames; i++) {
          await fs.writeFile(path.join(d, `${String(i).padStart(5, '0')}.png`), await captureAt(page, i / fps, { omitBackground: transparent }));
        }
        manifest.layerDirs[name] = path.relative(exp, d).split(path.sep).join('/');
      }
      await setLayer(page, 'beauty');
    }
    manifest.errors = [...new Set(errors)];
    await writeJSON(path.join(exp, 'manifest.json'), manifest);
    const size = (await fs.stat(path.join(exp, 'scene.glb'))).size;
    if (!quiet) {
      console.log(`[완료] ${exp}`);
      console.log(`  scene.glb ${(size / 1024).toFixed(0)}KB · 노드 ${Object.keys(channels.nodes).length} · 재질 ${Object.keys(channels.materials).length} · 조명 ${Object.keys(channels.lights).length} · ${channels.frames}프레임@${fps}`);
      console.log(`  합성 레이어: ${Object.keys(manifest.layerDirs).join(', ') || '없음'} · 기준 프레임 ${manifest.referenceFrames.join(', ')}`);
      for (const w of manifest.warnings) console.log(`[경고] ${w}`);
      for (const e of manifest.errors) console.log(`[오류] ${e}`);
    }
    return { manifest, channels, paths };
  } finally { await h.close(); }
}

if (require.main === module) {
  main(async () => {
    const o = parseArgs(process.argv.slice(2), { values: ['fps', 'ref-times'], flags: ['no-layers'] });
    if (!o._[0]) throw new Error('사용법: node scripts/export-scene.js <프로젝트 폴더>');
    await exportProject(o._[0], { fps: Number(o.fps) || undefined, layers: !o['no-layers'], refTimes: o['ref-times'] ? o['ref-times'].split(',').map(Number) : undefined });
  });
}
module.exports = { exportProject };
