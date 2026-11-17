'use strict';
// Three.js 미리보기 영상(MP4). 실시간 녹화가 아니라 프레임마다 renderAt(t) → 캡처라 프레임 드롭이 없다.
//   node scripts/render-preview.js <프로젝트> [--out out/threejs-preview.mp4] [--fps 30] [--scale 1] [--layer beauty] [--no-sound]
// sound.json 이 있으면 scripts/sound.js 믹스(out/sound/mix.wav)를 넣고 MP4 에서 음량을 잰다.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { openProject, captureAt, setLayer, hasFFmpeg, runFFmpeg, parseArgs, main } = require('./lib');
const { muxInto } = require('./sound');

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['out', 'fps', 'scale', 'layer'], flags: ['no-sound'] });
  if (!o._[0]) throw new Error('사용법: node scripts/render-preview.js <프로젝트 폴더>');
  if (!hasFFmpeg()) throw new Error('ffmpeg 가 없습니다. (Windows: winget install Gyan.FFmpeg)');
  const h = await openProject(o._[0], { scale: Number(o.scale) || 1 });
  const { page, meta, paths } = h;
  const frames = await fs.mkdtemp(path.join(os.tmpdir(), 'ai3d-preview-'));
  try {
    if (o.layer) await setLayer(page, o.layer);
    const fps = Number(o.fps) || meta.fps;
    const count = Math.round(meta.duration * fps);
    let last = -1;
    for (let i = 0; i < count; i++) {
      await fs.writeFile(path.join(frames, `${String(i).padStart(5, '0')}.png`), await captureAt(page, i / fps));
      const p = Math.floor(((i + 1) / count) * 100);
      if (p >= last + 10) { console.log(`[진행] ${p}% (${i + 1}/${count})`); last = p; }
    }
    const out = path.resolve(o.out || path.join(paths.outDir, 'threejs-preview.mp4'));
    await fs.mkdir(path.dirname(out), { recursive: true });
    await runFFmpeg(['-framerate', String(fps), '-i', path.join(frames, '%05d.png'), '-vf', `scale=${meta.width}:${meta.height}:flags=lanczos,format=yuv420p`,
      '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', out]);
    if (!o['no-sound'] && !o.layer) await muxInto(paths.project, out, { duration: meta.duration });
    console.log(`[완료] ${out}`);
  } finally {
    await h.close();
    await fs.rm(frames, { recursive: true, force: true });
  }
});
