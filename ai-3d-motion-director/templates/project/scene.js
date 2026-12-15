// 장면 정의 — 계약: <스킬>/references/scene-contract.md
// build(ctx): 한 번 실행. 오브젝트·조명·효과·글자를 id 로 등록한다(무작위는 ctx.rng 만).
// timeline(tl, ctx): 키프레임. [시간(초), 값, 이징]
// update(t, ctx): (선택) t 의 순수 함수로 절차적 움직임.
// 2층 설계: 내용 뼈대(장면·자막·이동 시점·내용 소리)는 상수로 분리해 두면 스타일을 바꿀 때 (나) 층만 고치면 된다(examples/transport-styles).
import { formKit } from './runtime/kit/form.js';
import { mat } from './runtime/kit/materials.js';
import { studio, ground, threePoint } from './runtime/kit/env.js';
import { orbit } from './runtime/kit/camera.js';
import { fadeOverlay } from './runtime/kit/motion.js';

export default {
  meta: {
    title: '__TITLE__', duration: __DURATION__, fps: 30, aspect: '16:9', background: '#0f1216',
    // 요청에서 확인해야 할 동작·변화를 적는다. 화면 전체를 보면 subjects 생략. span은 전후 비교 간격(초).
    beats: [{ t: __DURATION__ * 0.6, label: '주인공의 형태가 빛을 받아 드러난다', subjects: ['hero'] }],
    style: '__STYLE__', // photoreal 실사 | semi 세미리얼 | anime 일본 애니메이션풍 | toon 3D 카툰 | miniature 미니어처 모형 | iso 아이소메트릭 (references/styles.md)
    // 실사에서만 적용. fov를 명시하면 해당 화각을 우선한다.
    photo: { focalMm: 40, sensorHeightMm: 24, ev: 0 },
    // 형태 다듬기(references/form-refinement.md): 모양은 runtime/kit/form.js 의 formKit(ctx, style) 로, 표면·흩뿌림 수준은 form.detail, 장소는 look.setting
    // form: { detail: 'high' }, look: { setting: 'outdoor' },
    // dof: { fstop: 2 },   // 피사계 심도(세미리얼 근접·미니어처 0.1~0.3). iso 는 직교 카메라: camera: 'ortho', orthoHeight: 12
    // styleGoals에는 사용자가 강조한 표현을 하나씩 적는다. 각 조건은 원본과 재생에서 따로 확인한다.
    look: { environment: 'studio-dark', mood: '어두운 스튜디오, 따뜻한 키 라이트', styleGoals: [] },
  },
  scenes: [
    { id: 's1', label: '등장', start: 0, end: __DURATION__ },
  ],
  build(ctx) {
    const { THREE } = ctx;
    studio(ctx, { intensity: 0.5 });
    ground(ctx, { color: '#16191e' });
    threePoint(ctx, { target: [0, 0.8, 0] });
    const photo = ctx.meta.style === 'photoreal';
    const surface = mat(ctx, 'ceramic', { color: '#e9e4da', name: 'hero_mat' });
    if (photo) formKit(ctx).surface(surface, 'ceramic', { repeat: [5, 3], strength: 0.22 });
    const hero = new THREE.Mesh(new THREE.SphereGeometry(0.8, photo ? 144 : 96, photo ? 96 : 64), surface);
    hero.position.set(0, 0.8, 0);
    hero.castShadow = true;
    ctx.add('hero', hero, { important: true, label: '주인공', upgrade: { subdivide: 0 } });
    ctx.overlay('title', { html: '__TITLE__', className: 'ov-title', x: 960, y: 900 });
  },
  timeline(tl, ctx) {
    const D = ctx.meta.duration;
    tl.camera({
      position: orbit({ center: [0, 0.8, 0], radius: 6, radiusTo: 4.5, height: 1.4, heightTo: 0.9, from: 25, to: 45, t0: 0, t1: D }),
      target: [[0, [0, 0.8, 0]]],
    });
    fadeOverlay(tl, 'title', { t0: 0.3, t1: D - 0.2 });
  },
};
