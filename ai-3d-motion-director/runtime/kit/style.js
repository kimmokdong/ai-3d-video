// 스타일별 연출 헬퍼 — references/styles.md 의 (나) 스타일 연출 층에서 쓴다.
// 모든 함수는 키프레임 배열을 만들거나 t 의 순수 함수다(결정성 유지 → Blender 로 그대로 베이크된다).
import { EASE } from './ease.js';

/** 스타일 목록. id 는 scene.js meta.style 값, name 은 사용자에게 보이는 이름. */
export const STYLES = {
  photoreal: { name: '실사 (포토리얼)', desc: '실측 비례와 렌즈, 소재마다 다른 반사와 빛을 살린 촬영 느낌' },
  semi:      { name: '세미리얼', desc: '실제에 가까운 재질과 빛, 다큐멘터리처럼 낮고 느린 카메라' },
  toon:      { name: '3D 카툰', desc: '선명한 색과 외곽선, 통통 튀는 등장과 말풍선' },
  anime:     { name: '일본 애니메이션풍', desc: '사실적인 형태를 그림처럼 칠한 배경화 — 2단 칠, 하늘빛 그림자, 뭉게구름, 대기 원근' },
  miniature: { name: '미니어처 모형', desc: '책상 위 모형처럼 내려다보는 시점, 앞뒤가 흐린 틸트시프트' },
  iso:       { name: '아이소메트릭', desc: '원근 없는 고정 각도의 도식, 구역 강조와 이름표' },
};

/** 스톱모션처럼 계단식 시간(미니어처 "장난감처럼 끊기는" 움직임). fps 8~12 권장. update(t) 안에서 t 대신 쓴다. */
export function stepped(t, fps = 10) { return Math.floor(t * fps + 1e-6) / fps; }

/** 키 배열을 계단식으로: 각 구간을 fps 간격 'step' 키로 다시 샘플링한다. keys = [[t, value], ...] (숫자·배열 값) */
export function steppedKeys(keys, fps = 10) {
  const t0 = keys[0][0], t1 = keys[keys.length - 1][0];
  const at = (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i];
        const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
        const e = (EASE[b[2]] || EASE.inOutCubic)(u);
        return Array.isArray(a[1]) ? a[1].map((x, k) => x + (b[1][k] - x) * e) : a[1] + (b[1] - a[1]) * e;
      }
    }
    return keys[keys.length - 1][1];
  };
  const out = [];
  for (let t = t0; t <= t1 + 1e-6; t += 1 / fps) out.push([+t.toFixed(4), at(t), 'step']);
  if (out[out.length - 1][0] < t1) out.push([t1, at(t1), 'step']);
  return out;
}

/** 격자에 맞춰 칸 단위로 이동(아이소메트릭). cells=[[x,z],...] 칸 좌표, 칸마다 move 초 이동 + hold 초 정지. */
export function gridPath(cells, { t0 = 0, move = 0.28, hold = 0.12, y = 0, grid = 1, ease = 'inOutQuad' } = {}) {
  const keys = [];
  let t = t0;
  const p = (c) => [c[0] * grid, y, c[1] * grid];
  keys.push([t, p(cells[0])]);
  for (let i = 1; i < cells.length; i++) {
    t += move; keys.push([t, p(cells[i]), ease]);
    t += hold; if (i < cells.length - 1) keys.push([t, p(cells[i])]);
  }
  return keys;
}

/** 통통 튀는 등장(3D 카툰): 눌렸다(squash) 늘어났다(stretch) 정착. base = 최종 scale [x,y,z]. visible 키도 넣는다. */
export function bounceIn(tl, id, { t = 0, dur = 0.55, base = [1, 1, 1], amount = 0.28 } = {}) {
  const [x, y, z] = base, a = amount;
  tl.key(id, 'visible', [[0, false], [t, true]]);
  tl.key(id, 'scale', [
    [t, [x * 0.01, y * 0.01, z * 0.01]],
    [t + dur * 0.38, [x * (1 - a * 0.6), y * (1 + a), z * (1 - a * 0.6)], 'outQuad'],   // 늘어나며 솟음
    [t + dur * 0.62, [x * (1 + a * 0.5), y * (1 - a * 0.7), z * (1 + a * 0.5)], 'inOutQuad'], // 착지하며 눌림
    [t + dur, [x, y, z], 'outBack'],
  ]);
}

/** 이동 중 찌그러짐(3D 카툰): 출발·도착 순간 진행 방향으로 늘었다 줄었다. axis 0=x,2=z */
export function squashMove(tl, id, { t0, t1, base = [1, 1, 1], axis = 0, amount = 0.18 } = {}) {
  const s = (k) => base.map((v, i) => (i === axis ? v * (1 + k) : i === 1 ? v * (1 - k * 0.6) : v));
  tl.key(id, 'scale', [[t0 - 0.12, base], [t0, s(-amount), 'outQuad'], [t0 + 0.18, s(amount), 'outQuad'], [t0 + 0.45, base, 'outBack'],
    [t1 - 0.1, base], [t1, s(-amount * 0.8), 'inQuad'], [t1 + 0.3, base, 'outBack']]);
}

/** 블록이 아래에서 솟아 조립(아이소메트릭). 오브젝트의 최종 위치에서 depth 만큼 아래 → 제자리. */
export function riseIn(tl, ctx, id, { t = 0, dur = 0.5, depth = 2, ease = 'outBack' } = {}) {
  const p = ctx.get(id).position.toArray();
  tl.key(id, 'visible', [[0, false], [t, true]]);
  tl.key(id, 'position', [[t, [p[0], p[1] - depth, p[2]]], [t + dur, p, ease]]);
}
