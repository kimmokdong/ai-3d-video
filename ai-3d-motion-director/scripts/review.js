'use strict';
// 연출 의도 → 정수 프레임. 검사와 내보내기가 같은 규칙을 쓴다.
// 투영 경계는 화면에 들어올 가능성만 나타낸다. 가림과 의미 전달은 별도로 확인한다.
function reviewPlan(meta, scenes, channels, override) {
  const { frames, fps, projections } = channels;
  if (!Number.isInteger(frames) || frames < 1 || !Number.isFinite(fps) || fps <= 0) throw Error('유효한 길이와 fps가 필요합니다.');
  const clamp = (n) => Math.min(frames - 1, Math.max(0, n));
  const frame = (t, cut = false) => {
    if (!Number.isFinite(t) || t < 0 || t > meta.duration) throw Error('검사 시각이 영상 범위를 벗어났습니다: ' + t);
    // 장면이 두 프레임 사이에서 바뀌면 새 장면이 실제로 보이는 첫 프레임을 쓴다.
    return clamp(cut ? Math.ceil(t * fps - 1e-7) : Math.round(t * fps));
  };
  const all = new Set([0, frames - 1]);
  for (const s of scenes) {
    all.add(frame(s.start, true));
    all.add(frame((s.start + s.end) / 2));
  }
  const beats = (meta.beats ?? []).map(({ t, label, subjects = [], span = 0, cut = false }) => {
    const f = frame(t, cut);
    if (typeof label !== 'string' || !label.trim() || !Array.isArray(subjects) ||
        !Number.isFinite(span) || span < 0 || typeof cut !== 'boolean') throw Error('잘못된 meta.beats 항목: ' + t);
    for (const id of subjects) {
      if (typeof id !== 'string' || !Object.hasOwn(projections, id)) throw Error('장면 검사 대상이 등록되지 않았습니다: ' + id);
    }
    all.add(f);
    if (cut) all.add(clamp(f - 1));
    if (span) {
      const step = Math.max(1, Math.round(span * fps));
      all.add(clamp(f - step));
      all.add(clamp(f + step));
    }
    return { t, frame: f, label, subjects: [...new Set(subjects)], cut };
  });
  // 짧은 등장도 놓치지 않도록 기준점 사이에서만 보이는 대상의 대표 시각을 추가한다.
  const automatic = [];
  for (const [id, list] of Object.entries(projections)) {
    if ([...all].some(f => onScreen(list[f], meta))) continue;
    let best = -1, score = -1;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!onScreen(p, meta)) continue;
      const distance = Math.hypot(p.cx / meta.width - 0.5, p.cy / meta.height - 0.5);
      const size = Math.max(0, Math.min(meta.width, p.x1) - Math.max(0, p.x0)) *
                   Math.max(0, Math.min(meta.height, p.y1) - Math.max(0, p.y0));
      const value = size / (1 + distance);
      if (value > score) { best = i; score = value; }
    }
    if (best >= 0) { all.add(best); automatic.push({ id, frame: best }); }
  }
  if (override) {
    all.clear();
    for (const t of override) all.add(frame(t));
    if (!all.size) throw Error('시각을 한 개 이상 지정하세요.');
  }
  return { frames: [...all].sort((a, b) => a - b), beats, automatic: override ? [] : automatic };
}

function onScreen(p, meta) {
  return !!p && !p.behind && p.cx >= 0 && p.cx <= meta.width && p.cy >= 0 && p.cy <= meta.height;
}

function inspectBeats(plan, meta, projections, masks = {}) {
  const issues = [];
  const ids = Object.keys(projections);
  const unmeasured = ids.filter(id => !plan.frames.some(f => onScreen(projections[id][f], meta)));
  if (unmeasured.length) issues.push({level: 'warn', what: '화면 안에서 위치를 잴 수 없는 대상: ' + unmeasured.join(', ')});
  if (!ids.length && !plan.beats.length) issues.push({level: 'warn', what: '구도 측정 불가. 주인공에는 important 또는 track, 장면 전체에는 meta.beats에 확인할 순간을 적으세요.'});
  const events = plan.beats.map(b => {
    const at = b.t + 's';
    const sampled = plan.frames.includes(b.frame);
    if (!sampled) issues.push({level:'warn', what: '지정 시각에서 빠진 핵심 순간: ' + b.label, at});
    const subjects = b.subjects.map(id => {
      const p = projections[id][b.frame];
      const visible = onScreen(p, meta);
      const mask = masks[b.frame]?.[id];
      if (sampled && !visible) issues.push({level: 'warn', what: b.label + ' — ' + id + ' 중심이 화면 밖이거나 숨겨짐', at});
      if (sampled && visible && mask?.ratio == null)
        issues.push({level:'warn', what: b.label + ' — ' + id + ' 가림 비율 측정 불가. 실제 프레임 확인 필요', at});
      else if (sampled && visible && mask.ratio < 0.15)
        issues.push({level:'warn', what: b.label + ' — ' + id + ' 가림 의심. 단독 실루엣 대비 ' + Math.round(mask.ratio * 100) + '% 보임', at});
      return { id, centerInFrame: visible, mask: mask ?? null };
    });
    return { ...b, sampled, subjects };
  });
  return { issues, events, tracked: ids, unmeasured, measured: ids.length - unmeasured.length };
}

// 프레임마다 카메라 축과 화면 위의 이동을 함께 본다. 명시한 컷만 경계에서 제외한다.
function motionWarnings(ch, meta, plan) {
  const cuts = new Set(plan.beats.filter(b => b.cut).map(b => b.frame));
  const issues = [], m = ch.camera.matrixWorld, moves = [];
  const alert = (what, f) => issues.push({level:'warn', what, at: (f / ch.fps).toFixed(3) + 's'});
  const angle = (i, j) => Math.acos(Math.max(-1, Math.min(1, m[i]*m[j]+m[i+1]*m[j+1]+m[i+2]*m[j+2])));
  let turn = null;
  for (let f = 1; f < ch.frames; f++) {
    if (cuts.has(f)) continue;
    const i = f * 16;
    moves.push({ f, step: Math.hypot(m[i+12]-m[i-4], m[i+13]-m[i-3], m[i+14]-m[i-2]) });
    if (!turn && Math.max(angle(i+8, i-8), angle(i+4, i-12)) > Math.PI / 9) turn = f;
  }
  if (turn) alert('카메라가 한 프레임에 20° 넘게 회전. 의도한 전환인지 확인', turn);
  const positive = moves.map(x => x.step).filter(x => x > 1e-7).sort((a,b) => a-b);
  const jump = moves.find(x => x.step > Math.max(1e-6, (positive[Math.floor(positive.length/2)] || 0) * 6));
  if (jump) alert('카메라 이동량이 평소보다 큼', jump.f);
  for (const [id, list] of Object.entries(ch.projections)) {
    const f = list.findIndex((p,i) => i > 0 && !cuts.has(i) && onScreen(p, meta) && onScreen(list[i-1], meta) &&
      Math.hypot((p.cx-list[i-1].cx)/meta.width, (p.cy-list[i-1].cy)/meta.height) > 0.25);
    if (f > 0) alert('한 프레임에서 대상 위치 급변: ' + id, f);
  }
  return issues;
}

// 웹 검사용 추가 표본이다. Blender 이전에 쓰는 공통 reviewPlan은 그대로 둔다.
function visualSamples(meta, scenes, bake, plan, manual = false) {
  const { frames, fps, projections } = bake;
  const reasons = new Map(plan.frames.map(f => [f, new Set([manual ? '지정 시각' : '기본 검사'])]));
  function add(f, why) {
    if (f < 0 || f >= frames || (manual && !reasons.has(f))) return;
    if (!reasons.has(f)) reasons.set(f, new Set());
    reasons.get(f).add(why);
  }
  // 정수 프레임 사이의 전환은 실제 경계를 지난 첫 프레임을 기준으로 한다.
  const cuts = new Set([0, frames]);
  for (const s of scenes) cuts.add(Math.ceil(s.start * fps - 1e-7));
  for (const b of plan.beats) {
    add(b.frame, b.label);
    if (b.cut) cuts.add(Math.ceil(b.t * fps - 1e-7));
  }
  const edges = [...cuts].filter(f => f >= 0 && f <= frames).sort((a,b) => a-b);
  for (let i = 0; i < edges.length-1; i++) {
    const first = edges[i], end = edges[i+1];
    add(first, first ? '전환 첫 프레임' : '시작');
    if (first && first + 1 < end) add(first+1, '전환 직후');
    add(end-1, end === frames ? '마지막' : '전환 직전');
    // 긴 원테이크에서도 약 2초마다 검토한다. 한 프레임짜리 컷은 중복을 없앤다.
    const count = Math.max(4, Math.ceil((end-first)/(2*fps)));
    for (let k=1; k<count; k++) add(first + Math.floor((end-first)*k/count), '구간 대표');
    for (const [id, list] of Object.entries(projections)) {
      let best = -1, area = 0;
      for (let f=first; f<end; f++) {
        const p = list[f];
        if (!p || p.behind) continue;
        const a = Math.max(0, Math.min(meta.width,p.x1)-Math.max(0,p.x0)) *
                  Math.max(0, Math.min(meta.height,p.y1)-Math.max(0,p.y0));
        if (a > area) { best = f; area = a; }
      }
      if (best >= 0) add(best, id + ' 화면 면적 최대');
    }
  }
  const samples = [...reasons.keys()].sort((a,b) => a-b).map(frame => ({
    frame, t:frame/fps, reasons:[...reasons.get(frame)]
  }));
  return {
    visualReview:'pending', scope:manual || fps !== meta.fps ? 'partial' : 'full',
    shots: edges.slice(0,-1).map((first,i) => ({
      first, last:edges[i+1]-1,
      label: scenes.find(s => first/fps >= s.start-1e-7 && first/fps < s.end)?.label || '구간 '+(i+1)
    })),
    samples
  };
}

function photorealReview(meta, scenes, bake, plan, manual = false, shared) {
  if (meta.style !== 'photoreal') return null;
  return {
    ...(shared ?? visualSamples(meta, scenes, bake, plan, manual)),
    criteria:['촬영 사진과 대조한 소재별 입자 크기·마모·광택과 빛의 변화', '실물 비례·이음새·열린 틈',
      '접촉·하중·가림', '광원·노출·색 번짐과 그늘', '반사·투과 속 후경의 거리·시차·선명도',
      '원근·배경 밀도·대기', '운동·관성·컷 연속성', '초점 이동 전·중·후 100%에서 뭉개짐·경계 번짐·저해상도 확인']
  };
}

function photorealChecklist(photo) {
  const escape = value => value.replace(/[\r\n|]/g, ' ');
  const refs = photo.references;
  return [
    '# 실사 검수 대기',
    '',
    photo.scope === 'partial' ? '**부분 시험** — 최종 확인 전에 시각·fps 옵션을 빼고 다시 검사한다.' : '전체 구간에서 대표 프레임을 뽑았다.',
    '원본을 100%로 열고 실제 속도로도 재생한다. 미세한 모형 느낌, 단색 임시 도형, 접촉 오류가 남으면 수정한다.',
    '이 표는 검사 때마다 다시 만든다. 판정과 근거 시각, 수정 전후는 프로젝트 director.md에 기록한다.',
    '',
    '## [사진 대조 기록](../../photo-references.json)',
    refs ? '대상 '+refs.targets+'개 · 관찰 기록 '+refs.observed+'개 · 재비교 기록 '+refs.compared+'개' : '기록 미확인',
    '기록의 누락만 점검했다. 촬영 사진을 직접 열어 같은 구도의 원본·재생과 대조해야 한다.',
    ...(refs?.warnings ?? []).map(w=>'- '+escape(w)),
    '',
    '## 원본과 재생',
    ...photo.criteria.map(c => '- [ ] '+c),
    '',
    '| 원본 PNG | 초 | 해상도 | 확인할 순간 |',
    '|---|---:|---|---|',
    ...photo.samples.map(s => '| ['+s.frame+'](./'+s.file+') | '+s.t.toFixed(4)+' | '+s.width+'×'+s.height+
      ' | '+escape(s.reasons.join(' · '))+' |'),
    ''
  ].join('\n');
}

module.exports = { reviewPlan, inspectBeats, motionWarnings, onScreen, visualSamples, photorealReview, photorealChecklist };
