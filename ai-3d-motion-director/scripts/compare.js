'use strict';
// Three.js 원본 ↔ Blender 결과 비교 보고서.
//   node scripts/compare.js <프로젝트> [--tags restore_semi,upgrade_semi]
// 검사: 중요 오브젝트 화면 위치(투영 중심 오차 px, bbox 겹침), 노드 이전 누락, 프레임 수·길이(MP4), 밝기,
//       효과·글자 이전 방식. 결과: out/compare/*.png, out/compare/report.json, out/transfer-report.md
// 그림 비교(sheet_*.png)는 반드시 직접 열어 보고 references/verification.md §Blender 이전 으로 판정한다.
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { projectPaths, launchBrowser, contactSheet, imageStats, readJSON, writeJSON, probe, runFFmpeg, hasFFmpeg, parseArgs, main } = require('./lib');

const pad = (f) => String(f).padStart(5, '0');
const LABEL = { restore_draft: 'Blender 복원(빠른)', restore_semi: 'Blender 복원(EEVEE)', upgrade_draft: 'Blender 빠른 확인', upgrade_semi: 'Blender EEVEE 업그레이드' };

function iou(a, b) {
  const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x1, b.x1), y1 = Math.min(a.y1, b.y1);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const area = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
  return inter / Math.max(1e-6, area(a) + area(b) - inter);
}

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['tags'], flags: [] });
  if (!o._[0]) throw new Error('사용법: node scripts/compare.js <프로젝트>');
  const paths = projectPaths(o._[0]);
  const manifest = await readJSON(path.join(paths.exportDir, 'manifest.json'));
  const channels = await readJSON(path.join(paths.exportDir, 'channels.json'));
  const fps = channels.fps;
  const ref = manifest.referenceFrames;
  let tags = o.tags ? o.tags.split(',') : fsSync.existsSync(paths.blenderDir)
    ? fsSync.readdirSync(paths.blenderDir).filter((d) => fsSync.existsSync(path.join(paths.blenderDir, d, 'summary.json'))) : [];
  tags = tags.sort((a, b) => (a.startsWith('restore') ? -1 : 1) - (b.startsWith('restore') ? -1 : 1) || a.localeCompare(b));
  if (!tags.length) throw new Error('Blender 결과가 없습니다. 먼저 scripts/blender-upgrade.js 를 실행하세요.');
  const outDir = path.join(paths.outDir, 'compare');
  await fs.mkdir(outDir, { recursive: true });
  const browser = await launchBrowser({ quiet: true });
  const report = { project: paths.project, title: manifest.title, fps, frames: channels.frames, duration: manifest.duration, referenceFrames: ref, tags: {} };
  try {
    for (const tag of tags) {
      const work = path.join(paths.blenderDir, tag);
      const summary = await readJSON(path.join(work, 'summary.json'));
      const framesDir = summary.out || path.join(work, 'frames');
      const r = { label: LABEL[tag] || tag, engine: summary.engine, device: summary.device, exposure: summary.exposure, autoEV: summary.exposure_auto,
        nodesTotal: summary.nodes_total, nodesMissing: summary.nodes_missing, materials: summary.materials?.length, materialsMissing: summary.materials_missing,
        lights: summary.lights, objectUpgrades: summary.object_upgrades, secondsPerFrame: summary.seconds_per_frame, renderSeconds: summary.render_seconds, perObject: {}, frames: {} };
      // 투영 비교
      const errs = [];
      for (const [id, list] of Object.entries(channels.projections)) {
        const bl = summary.projections?.[id];
        if (!bl) continue;
        const per = [];
        for (const f of ref) {
          const a = list[f], b = bl[String(f)];
          if (!a && !b) continue;
          if (!a || !b) { per.push({ frame: f, visibility: a ? 'Blender 에서 안 보임' : 'Three 에서 안 보임' }); continue; }
          // 화면 밖·카메라 뒤(중심 투영이 불안정) 프레임은 오차 통계에서 뺀다 — 구도 비교 대상이 아니다
          const W = manifest.width, H = manifest.height;
          if (a.behind || a.cx < 0 || a.cx > W || a.cy < 0 || a.cy > H) { per.push({ frame: f, offscreen: true }); continue; }
          const d = Math.hypot(a.cx - b.cx, a.cy - b.cy);
          errs.push(d);
          per.push({ frame: f, centerErrPx: +d.toFixed(2), iou: +iou(a, b).toFixed(3) });
        }
        r.perObject[id] = per;
      }
      r.centerErrMeanPx = errs.length ? +(errs.reduce((a, b) => a + b, 0) / errs.length).toFixed(2) : null;
      r.centerErrMaxPx = errs.length ? +Math.max(...errs).toFixed(2) : null;
      r.visibilityMismatch = Object.values(r.perObject).flat().filter((p) => p.visibility).length;
      // 밝기
      const bufs = [];
      for (const f of ref) {
        bufs.push(await fs.readFile(path.join(paths.exportDir, 'reference', `base_${pad(f)}.png`)));
        const bf = path.join(framesDir, `${pad(f)}.png`);
        bufs.push(fsSync.existsSync(bf) ? await fs.readFile(bf) : null);
      }
      const st = await imageStats(browser, bufs);
      ref.forEach((f, i) => { const a = st[i * 2], b = st[i * 2 + 1]; r.frames[f] = { threeMean: +a.mean.toFixed(3), blenderMean: b ? +b.mean.toFixed(3) : null }; });
      // 영상
      const video = path.join(paths.outDir, `blender-${tag}.mp4`);
      if (fsSync.existsSync(video)) {
        const p = probe(video);
        r.video = { file: video, ...p, expectedFrames: channels.frames, expectedDuration: manifest.duration,
          timingOk: p && p.frames === channels.frames && Math.abs(p.fps - fps) < 0.01 };
      }
      report.tags[tag] = r;
      // 원본 대 결과(효과·글자 제외) 비교판
      const cells = [];
      for (const f of ref) {
        cells.push({ file: path.join(paths.exportDir, 'reference', `base_${pad(f)}.png`), label: `${(f / fps).toFixed(2)}s · Three.js 원본` });
        cells.push({ file: path.join(framesDir, `${pad(f)}.png`), label: `${(f / fps).toFixed(2)}s · ${r.label}` });
      }
      r.sheet = await contactSheet(browser, cells, { columns: 4, cellWidth: 520, title: `${manifest.title} — Three.js(왼쪽) vs ${r.label}(오른쪽) · 효과·글자 합성 전`, out: path.join(outDir, `sheet_${tag}.png`) });
    }
    // 최종 영상 비교판(합성 후): Three.js 미리보기 + 각 Blender 영상
    if (hasFFmpeg()) {
      const finals = [];
      const sel = ref.map((f) => `eq(n\\,${f})`).join('+');
      const sources = [['three', path.join(paths.outDir, 'threejs-preview.mp4'), 'Three.js 미리보기']];
      for (const tag of tags) sources.push([tag, path.join(paths.outDir, `blender-${tag}.mp4`), LABEL[tag] || tag]);
      for (const [key, file, label] of sources) {
        if (!fsSync.existsSync(file)) continue;
        const d = path.join(outDir, `final_${key}`);
        await fs.rm(d, { recursive: true, force: true });
        await fs.mkdir(d, { recursive: true });
        await runFFmpeg(['-i', file, '-vf', `select='${sel}'`, '-vsync', '0', path.join(d, '%02d.png')]);
        finals.push({ d, label });
      }
      if (finals.length > 1) {
        const cells = [];
        ref.forEach((f, i) => finals.forEach((x) => cells.push({ file: path.join(x.d, `${String(i + 1).padStart(2, '0')}.png`), label: `${(f / fps).toFixed(2)}s · ${x.label}` })));
        report.finalSheet = await contactSheet(browser, cells, { columns: finals.length, cellWidth: 560, title: `${manifest.title} — 최종 영상 비교(효과·글자 합성 후)`, out: path.join(outDir, 'sheet_final.png') });
      }
    }
  } finally { await browser.close(); }
  await writeJSON(path.join(outDir, 'report.json'), report);
  const md = renderMarkdown(report, manifest, channels);
  // 사람이(또는 AI 가 이미지를 보고) 확인한 차이를 out/transfer-notes.md 에 쓰면 보고서 끝에 붙는다
  const notesFile = path.join(paths.outDir, 'transfer-notes.md');
  const notes = fsSync.existsSync(notesFile) ? '\n' + (await fs.readFile(notesFile, 'utf8'))
    : ['', '## 직접 확인한 차이', '', '(비교 시트를 열어 보고 out/transfer-notes.md 에 적은 뒤 compare.js 를 다시 실행)', ''].join('\n');
  await fs.writeFile(path.join(paths.outDir, 'transfer-report.md'), md + notes, 'utf8');
  for (const [tag, r] of Object.entries(report.tags)) {
    console.log(`[${r.label}] 위치 오차 ${r.centerErrMeanPx == null ? '잴 물체 없음(important:true 로 등록한 물체가 없어 위치 비교를 건너뜀 — 주인공에 important 를 붙이면 잰다)' : `평균 ${r.centerErrMeanPx}px / 최대 ${r.centerErrMaxPx}px`} · 가시성 불일치 ${r.visibilityMismatch} · 노드 누락 ${r.nodesMissing.length} · ${r.video ? (r.video.timingOk ? '영상 타이밍 일치' : '영상 타이밍 불일치!') : '영상 없음'}`);
    console.log(`   비교판: ${r.sheet}`);
  }
  if (report.finalSheet) console.log(`[최종 비교판] ${report.finalSheet}`);
  console.log(`[완료] ${path.join(paths.outDir, 'transfer-report.md')}`);
});

function verdict(r) {
  if (r.nodesMissing.length || r.visibilityMismatch) return '확인 필요';
  if (r.centerErrMaxPx === null) return '측정 불가';
  if (r.centerErrMaxPx <= 6) return '일치';
  if (r.centerErrMaxPx <= 20) return '대체로 일치';
  return '차이 큼';
}

function renderMarkdown(rep, manifest, ch) {
  const L = [];
  L.push(`# Blender 이전 보고서 — ${rep.title}`, '');
  L.push(`- 길이 ${rep.duration}초 · ${rep.fps}fps · ${rep.frames}프레임 · ${manifest.width}×${manifest.height}`);
  L.push(`- 비교 프레임: ${rep.referenceFrames.map((f) => `${(f / rep.fps).toFixed(2)}s`).join(', ')}`, '');
  L.push('## 결과 요약', '', '| 결과물 | 엔진 | 위치 오차 평균/최대 | 판정 | 영상 타이밍 | 프레임당 렌더 |', '|---|---|---|---|---|---|');
  for (const r of Object.values(rep.tags)) {
    L.push(`| ${r.label} | ${/EEVEE/.test(r.engine || 'EEVEE') ? 'EEVEE' : r.engine} (${r.device}) | ${r.centerErrMeanPx ?? '-'} / ${r.centerErrMaxPx ?? '-'} px | ${verdict(r)} | ${r.video ? (r.video.timingOk ? `일치 (${r.video.frames}프레임, ${r.video.duration?.toFixed(2)}s)` : `불일치 (${r.video.frames}/${r.video.expectedFrames})`) : '영상 없음'} | ${r.secondsPerFrame ?? '-'}s |`);
  }
  L.push('', '위치 오차 = 중요 오브젝트의 3D 경계상자 중심을 화면에 투영한 위치 차이(1920 기준 px). 6px 이하면 같은 구도로 본다.', '');
  L.push('## 요소별 이전 결과', '', '| 요소 | 방식 | 결과 |', '|---|---|---|');
  const anyTag = Object.values(rep.tags)[0];
  L.push(`| 형상·계층 (${anyTag.nodesTotal}노드) | GLB | ${anyTag.nodesMissing.length ? `누락 ${anyTag.nodesMissing.join(', ')}` : '전부 이전'} |`);
  L.push(`| 오브젝트 움직임 | 프레임별 TRS 베이킹(channels.json) → 키프레임 | 투영 위치로 검증(위 표) |`);
  L.push(`| 가시성(등장·소멸) | 프레임별 가시성 → hide_render 키 | 불일치 ${anyTag.visibilityMismatch}건 |`);
  L.push(`| 카메라 위치·방향·화각 | 월드 행렬·FOV 베이킹 → 새 카메라(세로 센서 기준 렌즈) | 투영 위치로 검증 |`);
  L.push(`| 재질 (${anyTag.materials}개) | GLB(Principled BSDF) + 값 노드(ai3d_*) 키프레임 | ${anyTag.materialsMissing?.length ? `누락 ${anyTag.materialsMissing.join(', ')}` : '전부 이전'} |`);
  L.push(`| 조명 | 재생성(태양·스폿·점광, 세기 환산) | ${(anyTag.lights || []).join('; ')} |`);
  const fx = manifest.objects.filter((x) => x.kind === 'fx');
  if (fx.length) L.push(`| 효과 ${fx.map((x) => x.id).join(', ')} | ${fx.map((x) => x.fx.mode === 'composite' ? `Three.js 레이어 합성(${x.fx.blend})` : x.fx.mode).join(', ')} | Blender 형상으로 가려지는 부분은 Three.js 형상 기준(미세 차이 가능) |`);
  if (manifest.overlays.length) L.push(`| 화면 글자 ${manifest.overlays.length}개 | HTML 레이어 합성 | 위치는 Three.js 카메라 기준 — Blender 카메라와 같으므로 일치 |`);
  for (const w of manifest.warnings || []) L.push(`| 경고 | - | ${w} |`);
  L.push('', '## 업그레이드 내용');
  for (const [tag, r] of Object.entries(rep.tags)) {
    if (!tag.startsWith('upgrade')) continue;
    L.push('', `### ${r.label}`, `- 노출 자동 보정 ${r.autoEV >= 0 ? '+' : ''}${r.autoEV} EV (Three.js 밝기 인상 유지) · 최종 노출 ${(+r.exposure).toFixed(2)}`);
    L.push(`- 형상: ${(r.objectUpgrades || []).join(' / ') || '없음'}`);
    L.push(`- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)`);
    L.push(`- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸`);
  }
  L.push('', '## 프레임별 위치 오차(px)', '', `| 오브젝트 | ${Object.keys(rep.tags).map((t) => rep.tags[t].label).join(' | ')} |`, `|---|${Object.keys(rep.tags).map(() => '---').join('|')}|`);
  const ids = Object.keys(anyTag.perObject);
  for (const id of ids) {
    L.push(`| ${id} | ${Object.values(rep.tags).map((r) => { const p = r.perObject[id].filter((x) => x.centerErrPx !== undefined); return p.length ? `평균 ${(p.reduce((a, b) => a + b.centerErrPx, 0) / p.length).toFixed(1)} · 최대 ${Math.max(...p.map((x) => x.centerErrPx)).toFixed(1)} · IoU ${Math.min(...p.map((x) => x.iou)).toFixed(2)}↑` : '-'; }).join(' | ')} |`);
  }
  L.push('', '## 비교 이미지', '');
  for (const r of Object.values(rep.tags)) L.push(`- ${r.label}: ${path.relative(path.dirname(path.join(rep.project, 'out', 'x')), r.sheet).split(path.sep).join('/')}`);
  if (rep.finalSheet) L.push(`- 최종 영상 비교: compare/${path.basename(rep.finalSheet)}`);
  L.push('', '## 완벽히 같을 수 없는 부분(자동 판정 아님 — 이미지로 확인)', '',
    '- 재질·조명 표현: Three.js 실시간 PBR 과 Blender(EEVEE)는 그림자 부드러움·반사·굴절 계산이 달라 색감과 대비가 다르다. 업그레이드는 이 차이를 의도적으로 키운다.',
    '- 노출: 기준 프레임 평균 밝기를 맞췄을 뿐, 톤 곡선(Three.js ACES 근사 ↔ Blender ACES 1.3)은 미세하게 다르다.',
    '- 합성 효과의 가림: 효과 레이어는 Three.js 형상으로 가려지므로 Blender 에서 베벨·세분화로 커진 가장자리와 몇 px 어긋날 수 있다.',
    '- 셰이더 기반 효과(onBeforeCompile/ShaderMaterial)는 자동 이전되지 않는다(manifest 경고 참고).', '');
  return L.join('\n');
}
