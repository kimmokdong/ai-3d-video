// 이징 함수 모음. 키프레임의 세 번째 값으로 이름을 쓴다: [t, value, 'inOutCubic']
// 모든 함수는 0..1 → 0..1 (back/elastic 은 범위를 살짝 넘는다).
const c1 = 1.70158, c3 = c1 + 1;
export const EASE = {
  linear: (x) => x,
  step: (x) => (x < 1 ? 0 : 1),
  inSine: (x) => 1 - Math.cos((x * Math.PI) / 2),
  outSine: (x) => Math.sin((x * Math.PI) / 2),
  inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  inQuad: (x) => x * x,
  outQuad: (x) => 1 - (1 - x) * (1 - x),
  inOutQuad: (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  inCubic: (x) => x * x * x,
  outCubic: (x) => 1 - (1 - x) ** 3,
  inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  inQuart: (x) => x ** 4,
  outQuart: (x) => 1 - (1 - x) ** 4,
  inOutQuart: (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
  inExpo: (x) => (x === 0 ? 0 : 2 ** (10 * x - 10)),
  outExpo: (x) => (x === 1 ? 1 : 1 - 2 ** (-10 * x)),
  inOutExpo: (x) => (x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  outBack: (x) => 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2,
  inBack: (x) => c3 * x * x * x - c1 * x * x,
  inOutBack: (x) => {
    const c2 = c1 * 1.525;
    return x < 0.5 ? ((2 * x) ** 2 * ((c2 + 1) * 2 * x - c2)) / 2 : ((2 * x - 2) ** 2 * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2;
  },
  // 감쇠 정착(overshoot → settle). 기계·제품 연출에 쓴다.
  outSettle: (x) => 1 - Math.exp(-6 * x) * Math.cos(10 * x) * (1 - x) - 0 * x,
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
// t 가 [a,b] 구간에서 0→1 로 변하는 정규화 값(구간 밖은 0 또는 1). 절차적 update(t) 에서 쓴다.
export const phase = (t, a, b, ease = 'linear') => EASE[ease](clamp((t - a) / (b - a)));
export const smoothstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
