'use strict';
// 소리 믹스: 프로젝트의 sound.json → out/sound/mix.wav (+ CREDITS.txt, SOUND.md, report.json, waveform.png)
//   node scripts/sound.js <프로젝트>                 믹스 만들기(미리보기 플레이어가 이 파일을 t 에 맞춰 재생한다)
//   node scripts/sound.js <프로젝트> --measure a.mp4  내보낸 MP4 의 음량 측정(통합 LUFS, 실제 피크, 모노)
// 규칙(references/sound-guide.md): 음성 > 효과음 > 음악. 목표 −16 LUFS, 실제 피크 −4 dBFS 이하(sound-effects 스킬 기준).
// 측정은 최종 MP4 에서 한 번 더 한다(render-preview.js / blender-upgrade.js 가 섞은 뒤 자동으로).
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT, projectPaths, runFFmpeg, hasFFmpeg, readJSON, writeJSON, parseArgs, main } = require('./lib');

const SFX_DIR = path.join(ROOT, 'sound', 'sfx');
const TARGET = { lufs: -16, truePeak: -4, lra: 11 };
const MODES = { 'music-sfx': '음악·효과음만', narration: '내레이션', dialogue: '대화·이야기', none: '소리 없음' };
const LEAD = { movement: 2 / 30, scene_cut: 2 / 30 }; // 휙 소리는 움직임보다 2프레임 먼저(sound-effects 규칙)
let sfxManifest = null;

function loadManifest() {
  if (!sfxManifest) sfxManifest = JSON.parse(fsSync.readFileSync(path.join(SFX_DIR, 'manifest.json'), 'utf8'));
  return sfxManifest;
}

/** 소리 경로 해석: 'sfx:kit/pop.ogg' = 스킬 번들, 그 외 = 프로젝트 기준 상대 경로. 반환 { file, meta } */
function resolveSound(ref, project) {
  if (!ref) return null;
  if (ref.startsWith('sfx:')) {
    const rel = ref.slice(4);
    const m = loadManifest();
    const meta = m.bundled.find((b) => b.file === rel) || m.default_kit.find((b) => b.file === rel && b.bundled);
    return { file: path.join(SFX_DIR, rel), bundled: true,
      meta: meta ? { title: meta.title || path.basename(rel), creator: meta.creator || meta.attribution, source: meta.source_url, license: meta.license, credit: meta.credit || meta.attribution } : null };
  }
  return { file: path.resolve(project, ref), bundled: false, meta: null };
}

/** 큐 종류 → 기본 키트 소리(sfx/manifest.json category_map + default_kit) */
function defaultFor(type) {
  const m = loadManifest();
  const cat = m.category_map[type] || type;
  const k = m.default_kit.find((x) => x.category === cat && x.bundled);
  if (k) return 'sfx:' + k.file;
  const b = m.bundled.find((x) => x.category === cat);
  return b ? 'sfx:' + b.file : null;
}

function durationOf(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true });
  return Number(r.stdout.trim()) || 0;
}

/** ebur128 로 통합 음량·실제 피크 측정. mono=true 면 모노로 합친 결과(폰 스피커 확인용) */
function measure(file, { mono = false } = {}) {
  const args = ['-hide_banner', '-nostats', '-i', file, ...(mono ? ['-ac', '1'] : []), '-af', 'ebur128=peak=true', '-f', 'null', '-'];
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const text = r.stderr || '';
  const sum = text.slice(text.lastIndexOf('Summary:'));
  const num = (re) => { const m = sum.match(re); return m ? Number(m[1]) : null; };
  return { file, lufs: num(/I:\s+(-?[\d.]+) LUFS/), lra: num(/LRA:\s+(-?[\d.]+) LU/), truePeak: num(/Peak:\s+(-?[\d.]+) dBFS/) };
}

function judge(m, target = TARGET) {
  const issues = [];
  if (m.lufs === null) issues.push('음량 측정 실패');
  else if (Math.abs(m.lufs - target.lufs) > 1) issues.push(`통합 음량 ${m.lufs} LUFS (목표 ${target.lufs}±1)`);
  if (m.truePeak !== null && m.truePeak > target.truePeak) issues.push(`실제 피크 ${m.truePeak} dBFS (목표 ${target.truePeak} 이하)`);
  return issues;
}

/** sound.json → 믹스. 반환 { mix, report } 또는 null(sound.json 없음 / 소리 없음 모드) */
async function buildMix(projectDir, opts = {}) {
  const quiet = !!opts.quiet;
  const paths = projectPaths(projectDir);
  const cfgFile = path.join(paths.project, 'sound.json');
  if (!fsSync.existsSync(cfgFile)) { if (!quiet) console.log('[정보] sound.json 이 없어 소리 없이 진행합니다.'); return null; }
  if (!hasFFmpeg()) throw new Error('ffmpeg 가 없습니다.');
  const cfg = await readJSON(cfgFile);
  const outDir = path.join(paths.outDir, 'sound');
  await fs.mkdir(outDir, { recursive: true });
  const mixFile = path.join(outDir, 'mix.wav');
  if ((cfg.mode || 'music-sfx') === 'none') {
    await fs.rm(mixFile, { force: true });
    if (!quiet) console.log('[정보] 설명 방식 "소리 없음" — 믹스를 만들지 않습니다.');
    return null;
  }
  const meta = await readSceneMeta(paths.project);
  const D = Number(cfg.duration || opts.duration || meta.duration);
  if (!(D > 0)) throw new Error('영상 길이를 알 수 없습니다(scene.js meta.duration 또는 sound.json duration).');
  const target = { ...TARGET, ...(cfg.target || {}) };
  const warnings = [];
  const used = []; // CREDITS 용
  const inputs = [];
  const chains = [];
  const voiceLabels = [];
  const otherLabels = [];
  let musicLabel = null;
  const addInput = (file, loop) => { inputs.push(...(loop ? ['-stream_loop', '-1'] : []), '-i', file); return inputs.filter((x) => x === '-i').length - 1; };
  const credit = (role, ref, entry, r) => {
    const m = r.meta || {};
    const lic = entry.license || m.license || null;
    const src = entry.source || m.source || null;
    if (!lic) warnings.push(`라이선스 미확인: ${ref} (${role}) — 출처·라이선스를 sound.json 에 적기 전에는 공개하지 말 것`);
    used.push({ role, ref, title: entry.title || m.title || path.basename(r.file), creator: entry.artist || entry.creator || m.creator || '', source: src, license: lic, credit: entry.credit || m.credit || '' });
  };
  const fmt = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';
  const ms = (t) => Math.max(0, Math.round(t * 1000));

  // 음악
  if (cfg.music && cfg.music.file) {
    const r = resolveSound(cfg.music.file, paths.project);
    if (!fsSync.existsSync(r.file)) throw new Error(`음악 파일이 없습니다: ${r.file}`);
    const mu = { offset: 0, gain: -12, fadeIn: 0.6, fadeOut: 1.5, start: 0, ...cfg.music };
    const len = D - mu.start;
    const i = addInput(r.file, true);
    chains.push(`[${i}:a]${fmt},atrim=start=${mu.offset}:duration=${len.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=${mu.fadeIn},afade=t=out:st=${Math.max(0, len - mu.fadeOut).toFixed(3)}:d=${mu.fadeOut},volume=${mu.gain}dB,adelay=${ms(mu.start)}:all=1[mus]`);
    musicLabel = 'mus';
    credit('음악', cfg.music.file, cfg.music, r);
  }
  // 바탕 소리(환경음)
  (cfg.ambience || []).forEach((a, k) => {
    const r = resolveSound(a.file, paths.project);
    if (!fsSync.existsSync(r.file)) throw new Error(`환경음 파일이 없습니다: ${r.file}`);
    const st = a.start || 0, en = Math.min(D, a.end ?? D), len = en - st, fade = a.fade ?? 0.8;
    const i = addInput(r.file, true);
    chains.push(`[${i}:a]${fmt},atrim=start=${a.offset || 0}:duration=${len.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=${fade},afade=t=out:st=${Math.max(0, len - fade).toFixed(3)}:d=${fade},volume=${a.gain ?? -18}dB,adelay=${ms(st)}:all=1[amb${k}]`);
    otherLabels.push(`amb${k}`);
    credit('환경음', a.file, a, r);
  });
  // 효과음 큐
  const cueRows = [];
  (cfg.cues || []).forEach((c, k) => {
    const ref = c.sound || defaultFor(c.type);
    if (!ref) { warnings.push(`큐 ${k} (${c.type}) 에 맞는 소리가 없습니다 — 건너뜀`); return; }
    const r = resolveSound(ref, paths.project);
    if (!fsSync.existsSync(r.file)) throw new Error(`효과음 파일이 없습니다: ${r.file}`);
    const lead = c.lead ?? LEAD[c.type] ?? 0;
    const at = Math.max(0, c.t - lead);
    const len = durationOf(r.file);
    const dur = c.dur ? Math.min(c.dur, len) : len;
    const fo = Math.min(0.25, dur * 0.3);
    const trim = c.dur ? `,atrim=0:${dur.toFixed(3)},afade=t=out:st=${Math.max(0, dur - fo).toFixed(3)}:d=${fo.toFixed(3)}` : '';
    const i = addInput(r.file, false);
    chains.push(`[${i}:a]${fmt}${trim},asetpts=PTS-STARTPTS,volume=${c.gain ?? -8}dB,adelay=${ms(at)}:all=1[c${k}]`);
    otherLabels.push(`c${k}`);
    if (at + dur > D + 0.05) warnings.push(`큐 ${k} (${c.desc || c.type}) 이 영상 끝(${D}s)을 넘습니다 — 잘림`);
    cueRows.push({ k, t: c.t, at: +at.toFixed(3), dur: +dur.toFixed(3), type: c.type || '', desc: c.desc || '', ref, gain: c.gain ?? -8, scene: c.scene || '' });
    credit('효과음', ref, c, r);
  });
  // 음성(내레이션·대사) — TTS 연결 자리: references/sound-guide.md §음성
  (cfg.voice || []).forEach((v, k) => {
    let file = v.file ? path.resolve(paths.project, v.file) : null;
    if (!file || !fsSync.existsSync(file)) {
      file = synthesizeVoice(v, path.join(outDir, `voice_${k}.wav`));
      if (!file) { warnings.push(`음성 ${k} "${(v.text || '').slice(0, 20)}…": 녹음 파일 없음, TTS 미연결 — 화면 글자로만 전달됩니다`); return; }
    }
    const i = addInput(file, false);
    chains.push(`[${i}:a]${fmt},asetpts=PTS-STARTPTS,volume=${v.gain ?? 0}dB,adelay=${ms(v.t)}:all=1[v${k}]`);
    voiceLabels.push(`v${k}`);
    used.push({ role: '음성', ref: v.file || '(TTS)', title: v.speaker || '내레이션', creator: v.speaker || '', source: v.source || 'TTS', license: v.license || '자체 제작', credit: '' });
  });
  if (!inputs.length) { if (!quiet) console.log('[정보] sound.json 에 소리가 없습니다.'); return null; }

  // 음성이 있으면 음악을 8~12dB 눌러 준다(사이드체인 덕킹)
  const bus = [];
  if (voiceLabels.length) {
    chains.push(`${voiceLabels.map((l) => `[${l}]`).join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=longest,asplit=2[vox][voxsc]`);
    if (musicLabel) { chains.push(`[${musicLabel}][voxsc]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=400:makeup=1[musd]`); bus.push('musd'); }
    else chains.push('[voxsc]anullsink');
    bus.push('vox');
  } else if (musicLabel) bus.push(musicLabel);
  bus.push(...otherLabels);
  chains.push(`${bus.map((l) => `[${l}]`).join('')}amix=inputs=${bus.length}:normalize=0:duration=longest,apad=whole_dur=${D},atrim=0:${D},asetpts=PTS-STARTPTS[pre]`);
  const premix = path.join(outDir, 'premix.wav');
  await runFFmpeg([...inputs, '-filter_complex', chains.join(';'), '-map', '[pre]', '-ar', '48000', '-c:a', 'pcm_f32le', premix]);

  // 음량 정규화 2회 측정 방식(loudnorm). 피크 여유 0.5dB 를 더 두고 내보낸 뒤 MP4 에서 다시 잰다.
  const tp = target.truePeak - 0.5;
  const pass1 = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', premix, '-af', `loudnorm=I=${target.lufs}:TP=${tp}:LRA=${target.lra}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true });
  const js = JSON.parse(pass1.stderr.slice(pass1.stderr.lastIndexOf('{'), pass1.stderr.lastIndexOf('}') + 1));
  const gain = target.lufs - Number(js.input_i);
  if (Number(js.input_tp) + gain <= tp) {
    // 피크 여유가 충분: 선형 정규화(소리 모양 그대로)
    const af = `loudnorm=I=${target.lufs}:TP=${tp}:LRA=${target.lra}:measured_I=${js.input_i}:measured_TP=${js.input_tp}:measured_LRA=${js.input_lra}:measured_thresh=${js.input_thresh}:offset=${js.target_offset}:linear=true,aresample=48000`;
    await runFFmpeg(['-i', premix, '-af', af, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', mixFile]);
  } else {
    // 짧은 효과음 피크 때문에 선형으로는 목표 음량에 못 미침 → 이득을 준 뒤 리미터로 피크만 누른다(4배 오버샘플 후 제한해 실제 피크 근사).
    // 리미터가 깎은 만큼 음량이 내려가므로 측정→이득 보정을 최대 4번 반복한다.
    const lim = Math.pow(10, (tp - 0.4) / 20).toFixed(4);
    let g = gain;
    for (let k = 0; k < 4; k++) {
      await runFFmpeg(['-i', premix, '-af', `volume=${g.toFixed(2)}dB,aresample=192000,alimiter=limit=${lim}:attack=2:release=80:level=disabled,aresample=48000`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', mixFile]);
      const got = measure(mixFile).lufs;
      if (got === null || Math.abs(got - target.lufs) < 0.3) break;
      g += target.lufs - got;
    }
  }
  await fs.rm(premix, { force: true });
  const m = measure(mixFile);
  const mono = measure(mixFile, { mono: true });

  // 파형 + 큐 위치(검증용 그림): 세로선 = 큐 시각
  const wave = path.join(outDir, 'waveform.png');
  const W = 1600, H = 300;
  const marks = cueRows.map((c) => `drawbox=x=${Math.round((c.t / D) * W)}:y=0:w=2:h=${H}:color=0xffb347@0.9:t=fill`).join(',');
  await runFFmpeg(['-i', mixFile, '-filter_complex', `showwavespic=s=${W}x${H}:split_channels=0:scale=sqrt:colors=0x6fb6ff${marks ? ',' + marks : ''}`, '-frames:v', '1', wave]).catch(() => {});

  // 사람이 헤드폰으로 확인할 5개 시각: 큰 소리·긴 소리·겹치는 곳 순
  const risky = [...cueRows].sort((a, b) => (b.gain + b.dur * 2) - (a.gain + a.dur * 2)).slice(0, 5).map((c) => ({ t: c.t, why: `${c.desc || c.type} (${path.basename(c.ref)}, ${c.gain}dB, ${c.dur}s)` }));
  const report = { mode: cfg.mode || 'music-sfx', modeName: MODES[cfg.mode || 'music-sfx'], duration: D, target, mix: { ...m, mono }, issues: judge(m, target), warnings, cues: cueRows, used, risky, mixFile, waveform: wave };
  await writeJSON(path.join(outDir, 'report.json'), report);
  await fs.writeFile(path.join(outDir, 'CREDITS.txt'), creditsText(used), 'utf8');
  await fs.writeFile(path.join(outDir, 'SOUND.md'), soundMd(report), 'utf8');
  if (!quiet) {
    console.log(`[완료] ${mixFile}  (${m.lufs} LUFS, 실제 피크 ${m.truePeak} dBFS · 모노 ${mono.lufs} LUFS / ${mono.truePeak} dBFS)`);
    for (const w of warnings) console.log(`[경고] ${w}`);
    for (const w of report.issues) console.log(`[경고] ${w}`);
  }
  return { mix: mixFile, report };
}

/** TTS 연결 자리. 환경변수 AI3D_TTS_CMD 가 있으면 "{text}" "{out}" "{speaker}" 를 바꿔 실행한다(예: 사용자의 drama-studio TTS). 없으면 null. */
function synthesizeVoice(v, out) {
  const cmd = process.env.AI3D_TTS_CMD;
  if (!cmd || !v.text) return null;
  const q = (s) => '"' + String(s).replace(/"/g, '\\"') + '"';
  const line = cmd.replaceAll('{text}', q(v.text)).replaceAll('{out}', q(out)).replaceAll('{speaker}', q(v.speaker || 'narrator'));
  const r = spawnSync(line, { shell: true, stdio: 'inherit', windowsHide: true });
  return r.status === 0 && fsSync.existsSync(out) ? out : null;
}

function creditsText(used) {
  const seen = new Set();
  const lines = ['소리 출처 (영상 설명란에 붙여 넣을 수 있음)', ''];
  for (const u of used) {
    const key = u.ref;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`- [${u.role}] ${u.credit || `"${u.title}"${u.creator ? ' by ' + u.creator : ''}`}${u.source && !(u.credit || '').includes(u.source) ? ' — ' + u.source : ''} · ${u.license || '라이선스 미확인'}`);
  }
  lines.push('', 'CC0 소리는 출처 표기가 필요 없지만 출처 증빙으로 남깁니다. CC BY 음악은 위 표기를 영상 설명에 꼭 넣어야 합니다.');
  return lines.join('\n') + '\n';
}

function soundMd(r) {
  const L = [`# 소리 보고서`, '', `- 설명 방식: ${r.modeName} · 길이 ${r.duration}초`,
    `- 믹스(mix.wav): ${r.mix.lufs} LUFS, 실제 피크 ${r.mix.truePeak} dBFS, 모노 ${r.mix.mono.lufs} LUFS / ${r.mix.mono.truePeak} dBFS (목표 ${r.target.lufs} LUFS, 피크 ${r.target.truePeak} dBFS 이하)`,
    `- 최종 MP4 측정은 render-preview.js / blender-upgrade.js 가 out/sound/final-*.json 에 남긴다`, ''];
  if (r.issues.length || r.warnings.length) { L.push('## 경고', ''); for (const w of [...r.issues, ...r.warnings]) L.push(`- ${w}`); L.push(''); }
  L.push('## 효과음 큐', '', '| # | 시각 | 실제 시작 | 길이 | 종류 | 설명 | 소리 | 음량 |', '|---|---|---|---|---|---|---|---|');
  for (const c of r.cues) L.push(`| ${c.k} | ${c.t}s | ${c.at}s | ${c.dur}s | ${c.type} | ${c.desc} | ${c.ref} | ${c.gain}dB |`);
  L.push('', '## 사용한 소리·라이선스', '', '| 역할 | 소리 | 출처 | 라이선스 |', '|---|---|---|---|');
  const seen = new Set();
  for (const u of r.used) { if (seen.has(u.ref)) continue; seen.add(u.ref); L.push(`| ${u.role} | ${u.title}${u.creator ? ' — ' + u.creator : ''} | ${u.source || '-'} | ${u.license || '**미확인**'} |`); }
  L.push('', '## 헤드폰으로 확인할 5개 시각', '', 'AI 는 소리를 들을 수 없다. 아래 시각은 숫자로만 확인했으므로 사람이 들어 보고 판단한다.', '');
  for (const x of r.risky) L.push(`- ${x.t.toFixed(2)}초 — ${x.why}`);
  return L.join('\n') + '\n';
}

/** scene.js 의 meta(duration 등)를 브라우저 없이 읽는다(정규식, 숫자 리터럴만). */
async function readSceneMeta(project) {
  const text = await fs.readFile(path.join(project, 'scene.js'), 'utf8').catch(() => '');
  const d = text.match(/duration\s*:\s*([\d.]+)/);
  return { duration: d ? Number(d[1]) : null };
}

/** mix.wav 가 sound.json·소리 파일보다 오래됐으면 다시 만든다. */
async function ensureMix(projectDir, opts = {}) {
  const paths = projectPaths(projectDir);
  const cfgFile = path.join(paths.project, 'sound.json');
  if (!fsSync.existsSync(cfgFile)) return null;
  const mix = path.join(paths.outDir, 'sound', 'mix.wav');
  const newest = Math.max(fsSync.statSync(cfgFile).mtimeMs, fsSync.statSync(path.join(paths.project, 'scene.js')).mtimeMs);
  if (fsSync.existsSync(mix) && fsSync.statSync(mix).mtimeMs > newest && !opts.force) return { mix, report: await readJSON(path.join(paths.outDir, 'sound', 'report.json')) };
  return buildMix(projectDir, opts);
}

/** 영상에 믹스를 넣는다(영상은 다시 인코딩하지 않음). 결과 MP4 의 음량을 재서 out/sound/final-<이름>.json 에 남긴다. */
async function muxInto(projectDir, video, opts = {}) {
  const res = await ensureMix(projectDir, opts);
  if (!res) return null;
  const tmp = video.replace(/\.mp4$/i, '.tmp-audio.mp4');
  const dur = durationOf(video);
  const target = res.report.target || TARGET;
  // AAC 인코딩은 실제 피크를 0.5~1dB 올릴 수 있다. 목표를 넘으면 넘은 만큼(+0.3dB) 낮춰 한 번 더 넣는다(영상은 그대로 복사).
  const src = video.replace(/\.mp4$/i, '.tmp-src.mp4');
  await fs.rename(video, src);
  let m, cut = 0;
  for (let k = 0; k < 2; k++) {
    await runFFmpeg(['-i', src, '-i', res.mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...(cut ? ['-af', `volume=-${cut.toFixed(2)}dB`] : []), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(dur), '-movflags', '+faststart', tmp]);
    m = measure(tmp);
    if (m.truePeak === null || m.truePeak <= target.truePeak) break;
    cut += m.truePeak - target.truePeak + 0.3;
  }
  await fs.rename(tmp, video);
  await fs.rm(src, { force: true });
  const mono = measure(video, { mono: true });
  if (cut) m.peakTrimDb = +cut.toFixed(2);
  const issues = judge(m, target);
  const rec = { video, ...m, mono, target, issues };
  await writeJSON(path.join(projectPaths(projectDir).outDir, 'sound', `final-${path.basename(video, '.mp4')}.json`), rec);
  console.log(`[소리] ${path.basename(video)}: ${m.lufs} LUFS · 실제 피크 ${m.truePeak} dBFS · 모노 ${mono.lufs} LUFS / ${mono.truePeak} dBFS${issues.length ? ' · ' + issues.join(', ') : ' · 목표 안'}`);
  return rec;
}

if (require.main === module) {
  main(async () => {
    const o = parseArgs(process.argv.slice(2), { values: ['measure'], flags: [] });
    if (!o._[0] && !o.measure) throw new Error('사용법: node scripts/sound.js <프로젝트> [--measure 영상.mp4]');
    if (o.measure) {
      const m = measure(o.measure), mono = measure(o.measure, { mono: true });
      console.log(JSON.stringify({ ...m, mono, issues: judge(m) }, null, 1));
      return;
    }
    await buildMix(o._[0]);
  });
}
module.exports = { buildMix, ensureMix, muxInto, measure, resolveSound, TARGET };
