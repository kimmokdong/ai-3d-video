'use strict';
// Three.js 장면 자동 검증 + Contact Sheet.
//   node scripts/check.js <프로젝트> [--times 0,1.5,3] [--columns 4]
// 검사: 로드/콘솔 오류, 길이, 결정성(같은 t → 같은 픽셀), 중요 오브젝트 화면 이탈·잘림·과소,
//       카메라 순간이동, 단색(빈) 화면, 오버레이 글자 화면 밖. 결과: out/check/report.json, sheet.png
// 코드가 돈다고 통과가 아니다. sheet.png 를 반드시 직접 열어 보고 references/verification.md 로 판정한다.
const fs = require('node:fs/promises');
const path = require('node:path');
const { openProject, captureAt, contactSheet, imageStats, writeJSON, parseArgs, main } = require('./lib');

main(async () => {
  const o = parseArgs(process.argv.slice(2), { values: ['times', 'columns', 'fps'], flags: [] });
  const dir = o._[0];
  if (!dir) throw new Error('사용법: node scripts/check.js <프로젝트 폴더>');
  const h = await openProject(dir);
  const { page, meta, errors, paths, browser } = h;
  const outDir = path.join(paths.outDir, 'check');
  await fs.mkdir(outDir, { recursive: true });
  const issues = [], notes = [];
  try {
    const scenes = await page.evaluate(() => window.__director.scenes);
    const D = meta.duration;
    notes.push(`길이 ${D}초 · ${meta.fps}fps · ${meta.width}×${meta.height} · 장면 ${scenes.length}개`);
    if (scenes.some((s) => s.end > D + 1e-6 || s.start < 0 || s.end <= s.start)) issues.push({ level: 'error', what: '장면 구간이 영상 길이와 맞지 않습니다', scenes });
    for (let i = 1; i < scenes.length; i++) if (Math.abs(scenes[i].start - scenes[i - 1].end) > 1e-6) issues.push({ level: 'warn', what: `장면 ${i}와 ${i + 1} 사이에 빈 구간/겹침`, at: scenes[i].start });

    // 결정성
    const mid = +(D * 0.53).toFixed(3);
    const a = await captureAt(page, mid);
    await captureAt(page, D * 0.1);
    const b = await captureAt(page, mid);
    const st = await imageStats(browser, [a, b]);
    const diff = st[0].lum.reduce((s, v, i) => s + Math.abs(v - st[1].lum[i]), 0) / st[0].lum.length;
    if (diff > 0.002) issues.push({ level: 'error', what: `결정성 실패: 같은 시각(${mid}s) 두 번 렌더가 다릅니다 (평균 차 ${diff.toFixed(4)}). update(t) 안의 누적 상태·Math.random·Date 를 확인하세요.` });
    else notes.push(`결정성 통과 (t=${mid}s 재렌더 차 ${diff.toFixed(5)})`);

    // 프레임 단위 상태 샘플링(중요 오브젝트 투영, 카메라 경로)
    const fps = Number(o.fps) || 10;
    const bake = await page.evaluate((f) => {
      const b = window.__director.bake(f);
      return { frames: b.frames, projections: b.projections, cam: b.camera.matrixWorld };
    }, fps);
    const W = meta.width, H = meta.height, mx = W * 0.04, my = H * 0.04;
    for (const [id, list] of Object.entries(bake.projections)) {
      let off = [], clipped = [], tiny = [], behind = [];
      list.forEach((p, i) => {
        const t = +(i / fps).toFixed(2);
        if (!p) return; // 보이지 않는 구간
        if (p.behind) { behind.push(t); return; }
        const inside = p.cx >= 0 && p.cx <= W && p.cy >= 0 && p.cy <= H;
        if (!inside) off.push(t);
        else if (p.x0 < -mx || p.x1 > W + mx || p.y0 < -my || p.y1 > H + my) clipped.push(t);
        const size = Math.max(p.x1 - p.x0, p.y1 - p.y0);
        if (inside && size < H * 0.03) tiny.push(t);
      });
      const span = (arr) => (arr.length ? `${arr[0]}~${arr[arr.length - 1]}s (${arr.length}샘플)` : '');
      if (off.length) issues.push({ level: 'warn', what: `중요 오브젝트 "${id}" 중심이 화면 밖`, at: span(off) });
      if (behind.length) issues.push({ level: 'warn', what: `중요 오브젝트 "${id}" 가 카메라 뒤`, at: span(behind) });
      if (clipped.length > list.length * 0.3) issues.push({ level: 'warn', what: `중요 오브젝트 "${id}" 가 화면 가장자리에서 자주 잘림`, at: span(clipped) });
      if (tiny.length > list.length * 0.5) issues.push({ level: 'warn', what: `중요 오브젝트 "${id}" 가 너무 작게 보임(화면 높이 3% 미만)`, at: span(tiny) });
    }
    // 카메라 순간이동: 프레임 간 이동량이 중앙값의 6배 이상이고 절대량도 큰 경우
    const pos = [];
    for (let i = 0; i < bake.frames; i++) pos.push([bake.cam[i * 16 + 12], bake.cam[i * 16 + 13], bake.cam[i * 16 + 14]]);
    const steps = pos.slice(1).map((p, i) => Math.hypot(p[0] - pos[i][0], p[1] - pos[i][1], p[2] - pos[i][2]));
    const sorted = steps.slice().sort((x, y) => x - y);
    const med = sorted[Math.floor(sorted.length / 2)] || 0;
    const scale = Math.max(...pos.map((p) => Math.hypot(...p))) || 1;
    steps.forEach((s, i) => { if (s > Math.max(med * 6, scale * 0.08)) issues.push({ level: 'warn', what: '카메라 순간이동(튐) 의심', at: `${(i / fps).toFixed(2)}→${((i + 1) / fps).toFixed(2)}s`, step: +s.toFixed(3) }); });

    // 대표 프레임 + Contact Sheet
    let times = o.times ? o.times.split(',').map(Number) : null;
    if (!times) {
      const set = new Set([0]);
      for (const s of scenes) { set.add(+s.start.toFixed(2)); set.add(+((s.start + s.end) / 2).toFixed(2)); }
      set.add(+(D - 1 / meta.fps).toFixed(3));
      times = [...set].sort((x, y) => x - y);
      while (times.length > 12) times = times.filter((_, i) => i % 2 === 0 || i === times.length - 1);
    }
    const cells = [];
    for (const t of times) {
      const buf = await captureAt(page, t);
      const file = path.join(outDir, `t${t.toFixed(2).replace('.', '_')}.png`);
      await fs.writeFile(file, buf);
      const sc = scenes.find((s) => t >= s.start && t < s.end) || scenes[scenes.length - 1];
      cells.push({ buffer: buf, label: `${t.toFixed(2)}s · ${sc.label}`, file });
    }
    const stats = await imageStats(browser, cells.map((c) => c.buffer));
    stats.forEach((s, i) => { if (s.std < 0.025) issues.push({ level: 'warn', what: `거의 단색 화면(빈 화면 의심)`, at: `${times[i]}s`, std: +s.std.toFixed(4) }); });
    // 오버레이 글자 화면 밖
    const ov = await page.evaluate((ts) => ts.map((t) => {
      window.__director.seek(t);
      return [...document.querySelectorAll('.d3-ov')].filter((e) => e.style.display !== 'none' && Number(e.style.opacity) > 0.05).map((e) => {
        const r = e.getBoundingClientRect(), s = document.querySelector('.d3-stage').getBoundingClientRect();
        return { text: e.textContent.trim().slice(0, 20), x0: r.left - s.left, y0: r.top - s.top, x1: r.right - s.left, y1: r.bottom - s.top, W: s.width, H: s.height };
      });
    }), times);
    ov.forEach((list, i) => list.forEach((r) => { if (r.x0 < r.W * 0.03 || r.y0 < r.H * 0.03 || r.x1 > r.W * 0.97 || r.y1 > r.H * 0.97) issues.push({ level: 'warn', what: `글자 "${r.text}" 가 화면 가장자리(3%) 밖`, at: `${times[i]}s` }); }));

    const sheet = await contactSheet(browser, cells, { columns: Number(o.columns) || 4, cellWidth: 560, title: `${meta.title} — Three.js 미리보기 점검`, out: path.join(outDir, 'sheet.png') });
    const info = await page.evaluate(() => window.__director.info());
    notes.push(`오브젝트 ${info.objects}개 · 트랙 ${info.tracks}개 · 삼각형 ${info.triangles.toLocaleString()} · 드로우콜 ${info.calls}`);
    for (const e of [...new Set(errors)]) issues.unshift({ level: 'error', what: `페이지 오류: ${e}` });
    const report = { project: paths.project, meta, notes, issues, sheet, frames: cells.map((c) => c.file) };
    await writeJSON(path.join(outDir, 'report.json'), report);
    for (const n of notes) console.log(`[정보] ${n}`);
    for (const i of issues) console.log(`[${i.level === 'error' ? '오류' : '경고'}] ${i.what}${i.at ? ` @ ${i.at}` : ''}`);
    console.log(`[완료] Contact Sheet: ${sheet}`);
    console.log(issues.some((i) => i.level === 'error') ? '[결과] 오류 있음 — 고친 뒤 다시 검사' : `[결과] 자동 검사 통과(경고 ${issues.length}건). Contact Sheet 를 눈으로 확인하세요.`);
    if (issues.some((i) => i.level === 'error')) process.exitCode = 2;
  } finally { await h.close(); }
});
