// 오브젝트 동작 헬퍼 — 분해/조립, 등장/소멸, 순차(stagger) 키프레임 생성.
/** 분해: 각 부품을 offsets 만큼 이동(조립 상태 → 분해 상태). parts: [{ id, offset:[x,y,z] }] */
export function explode(tl, ctx, parts, { t0 = 1, dur = 1.2, stagger = 0.08, ease = 'inOutCubic', hold = null, back = null } = {}) {
  parts.forEach((p, i) => {
    const o = ctx.get(p.id);
    const a = o.position.toArray();
    const b = a.map((x, k) => x + p.offset[k]);
    const s = t0 + i * stagger;
    const keys = [[s, a], [s + dur, b, ease]];
    if (back) keys.push([back + i * stagger * 0.5, b], [back + i * stagger * 0.5 + dur, a, ease]);
    tl.key(p.id, 'position', keys);
    if (p.rotate) {
      const r0 = o.rotation.toArray().slice(0, 3);
      tl.key(p.id, 'rotation', [[s, r0], [s + dur, r0.map((x, k) => x + p.rotate[k]), ease]]);
    }
  });
}

/** 튀어나오듯 등장(scale 0→1, outBack) + 가시성. */
export function popIn(tl, id, { t = 0, dur = 0.5, from = 0.001, to = 1, ease = 'outBack' } = {}) {
  tl.key(id, 'visible', [[0, false], [t, true]]);
  tl.key(id, 'scale', [[t, from], [t + dur, to, ease]]);
}

/** 사라지기(scale→0). */
export function popOut(tl, id, { t = 0, dur = 0.4, from = 1 } = {}) {
  tl.key(id, 'scale', [[t, from], [t + dur, 0.001, 'inBack']]);
  tl.key(id, 'visible', [[0, true], [t + dur, false]]);
}

/** 오버레이 글자 페이드 인/아웃. */
export function fadeOverlay(tl, id, { t0, t1, dur = 0.35, rise = 18 }) {
  tl.key(id, 'opacity', [[t0, 0], [t0 + dur, 1, 'outCubic'], [t1 - dur, 1], [t1, 0, 'inCubic']]);
  tl.key(id, 'dy', [[t0, rise], [t0 + dur, 0, 'outCubic']]);
}
