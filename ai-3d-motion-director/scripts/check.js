'use strict';
// Three.js 장면 자동 검증 + Contact Sheet.
//   node scripts/check.js <프로젝트> [--times 0,1.5,3] [--columns 4]
// 검사: 로드/콘솔 오류, 길이, 결정성(같은 t → 같은 픽셀), 중요 오브젝트 화면 이탈·잘림·과소,
//       카메라 순간이동, 단색(빈) 화면, 오버레이 글자 화면 밖. 결과: out/check/report.json, sheet.png
// 코드가 돈다고 통과가 아니다. sheet.png 를 반드시 직접 열어 보고 references/verification.md 로 판정한다.
const fs = require('node:fs/promises');
const path = require('node:path');
const { openProject, captureAt, contactSheet, imageStats, writeJSON, parseArgs, main } = require('./lib');
const { reviewPlan, inspectBeats, motionWarnings } = require('./review');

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
    const fps = Number(o.fps) || meta.fps;
    const bake = await page.evaluate((f) => {
      const b = window.__director.bake(f, {reviewOnly:true});
      return { fps: b.fps, frames: b.frames, projections: b.projections, camera: { matrixWorld: b.camera.matrixWorld },
        important: window.__director.importantIds ?? Object.keys(b.projections) };
    }, fps);
    const plan = reviewPlan(meta, scenes, bake, o.times ? o.times.split(',').map(Number) : undefined);
    const masks = await page.evaluate(({plan, fps}) => {
      const masks = {};
      const d = window.__director;
      for (const b of plan.beats) if (plan.frames.includes(b.frame) && d.visibilityAt) {
        const row = masks[b.frame] ||= {};
        for (const id of b.subjects) row[id] ??= d.visibilityAt(b.frame / fps, id);
      }
      return masks;
    }, {plan, fps});
    const review = inspectBeats(plan, meta, bake.projections, masks);
    issues.push(...review.issues, ...motionWarnings(bake, meta, plan));
    notes.push('구도 측정 ' + review.measured + '/' + review.tracked.length + '개 · 핵심 순간 ' + plan.beats.length + '개 · 자동 추가 ' + plan.automatic.length + '개');
    for (const b of plan.beats) notes.push('직접 확인 ' + (b.frame / fps).toFixed(3) + 's · ' + b.label);
    const W = meta.width, H = meta.height, mx = W * 0.04, my = H * 0.04;
    for (const [id, list] of Object.entries(bake.projections)) {
      if (!bake.important.includes(id)) continue; // 잠깐 등장하는 대상은 지정 시점에만 화면 안에 있으면 된다.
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
    const times = plan.frames.map(f => f / fps);
    const cells = [];
    for (const t of times) {
      const buf = await captureAt(page, t);
      const file = path.join(outDir, `t${t.toFixed(fps > 100 ? 4 : 2).replace('.', '_')}.png`);
      await fs.writeFile(file, buf);
      const sc = scenes.find((s) => t >= s.start && t < s.end) || scenes[scenes.length - 1];
      const labels = plan.beats.filter(b => b.frame === Math.round(t * fps)).map(b => b.label);
      cells.push({ buffer: buf, label: `${t.toFixed(2)}s · ${labels.join(' / ') || sc.label}`, file });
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

    // 스타일 사각지대: 형태 처리가 닿지 않는 요소(스스로 빛나는 그림·빛을 안 받는 재질·그려 넣은 질감)가 화면 밝기를 얼마나 차지하나
    const audits = await page.evaluate((ts) => window.__director.styleAudit ? ts.map((t) => window.__director.styleAudit(t)) : [], times);
    if (!audits.length) issues.push({level:'warn', what:'이전 런타임에서 스타일 사각지대 측정 불가. 시트를 직접 확인하세요.'});
    else {
    // 그림을 저장할 시각: 사각지대가 가장 큰 때. 모두 0% 면 그려 넣은 질감이 가장 큰 때, 그것도 0 이면 가운데 시각(예전엔 0초 첫 장면이 저장돼 쓸모없었다, 2026-11-20)
    let worst = audits.reduce((a, b) => (b.blindLight > a.blindLight ? b : a), audits[0]);
    if (!(worst.blindLight > 0.001)) { const pic = audits.reduce((a, b) => (b.pictureLight > a.pictureLight ? b : a), audits[0]); worst = pic.pictureLight > 0.001 ? pic : audits[Math.floor(audits.length / 2)]; }
    const agg = new Map();
    for (const au of audits) for (const it of au.items) { const g = agg.get(it.name) || { ...it, light: 0, n: 0 }; g.light = Math.max(g.light, it.light); g.n++; agg.set(it.name, g); }
    const top = [...agg.values()].filter((x) => x.reason !== 'picture').sort((a, b) => b.light - a.light).slice(0, 8);
    notes.push(`스타일 사각지대: 화면 밝기의 최대 ${(worst.blindLight * 100).toFixed(0)}% (@${worst.t}s, 그려 넣은 질감 ${(worst.pictureLight * 100).toFixed(0)}% 별도)`);
    if (worst.blindLight > 0.3 || top.some((x) => x.light > 0.1)) issues.push({ level: 'warn', what: `형태 처리가 닿지 않는 요소가 화면 밝기의 ${(worst.blindLight * 100).toFixed(0)}% — 형태(실사·애니·카툰)를 바꿔도 이 부분은 똑같이 보입니다. 형태별로 따로 만들고 material.userData.styleAware=true 로 표시하거나 실제 형태(지오메트리)로 바꾸세요: ${top.map((x) => `${x.name}(${x.reason} ${(x.light * 100).toFixed(0)}%)`).join(', ')}`, at: `${worst.t}s` });
    { const shot = await page.evaluate((t) => window.__director.styleAudit(t, 960, { image: true }), worst.t);
      const png = path.join(outDir, 'style_blind.png'); await fs.writeFile(png, Buffer.from(shot.image.split(',')[1], 'base64'));
      notes.push(`스타일 사각지대 그림: ${png} (자홍 = 형태 처리가 안 닿는 빛나는/빛 안 받는 요소, 노랑 = 그려 넣은 질감)`);
      if (shot.styleAware.length) notes.push(`형태별로 따로 만들었다고 표시된 재질(styleAware) ${shot.styleAware.length}개: ${shot.styleAware.slice(0, 12).join(', ')}${shot.styleAware.length > 12 ? ' …' : ''} — 실제로 형태마다 다르게 그렸는지 확인`);
      // 같은 내용을 여러 형태로 만들 때(폴더가 semi·anime·toon 처럼 나란히 있으면): 다른 형태의 style_blind.png 와 같은 시각의 styleAware 화소를 비교하라고 알림
      if (shot.styleAware.length) notes.push('여러 형태를 만들면 형태마다 check 를 돌린 뒤 node <스킬>/scripts/style-diff.js <형태A 프로젝트> <형태B 프로젝트> 로 styleAware 그림이 실제로 다른지 확인');
      for (const a of audits) delete a.image; }
    }
    const sheet = await contactSheet(browser, cells, { columns: Number(o.columns) || 4, cellWidth: 560, title: `${meta.title} — Three.js 미리보기 점검`, out: path.join(outDir, 'sheet.png') });
    const info = await page.evaluate(() => window.__director.info());
    notes.push(`오브젝트 ${info.objects}개 · 트랙 ${info.tracks}개 · 삼각형 ${info.triangles.toLocaleString()} · 드로우콜 ${info.calls}`);
    for (const e of [...new Set(errors)]) issues.unshift({ level: 'error', what: `페이지 오류: ${e}` });
    const status = issues.some(i => i.level === 'error') ? '실패' : !review.measured ? '측정 불가' : issues.length ? '경고' : '통과';
    const report = { project: paths.project, meta, notes, issues, sheet, frames: cells.map((c) => c.file), styleAudit: audits,
      review: { ...review, plan, fps, status, visualReview: '직접 확인 필요' } };
    await writeJSON(path.join(outDir, 'report.json'), report);
    for (const n of notes) console.log(`[정보] ${n}`);
    for (const i of issues) console.log(`[${i.level === 'error' ? '오류' : '경고'}] ${i.what}${i.at ? ` @ ${i.at}` : ''}`);
    console.log(`[완료] Contact Sheet: ${sheet}`);
    console.log('[결과] 기술·구도 검사 ' + status + ' · 연출 의도는 시트에서 직접 확인하세요.');
    if (issues.some((i) => i.level === 'error')) process.exitCode = 2;
  } finally { await h.close(); }
});
