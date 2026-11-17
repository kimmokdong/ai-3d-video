// 5초 파이프라인 검증 데모 — "스마트폰이 분해되면서 내부 부품이 나타나는 광고 영상"
// 연출 설계서: director.md
// 장면: 1) 등장·화면 켜짐  2) 층별 분해(exploded view) + 카메라 궤도  3) 부품 라벨·정착
import { mat } from './runtime/kit/materials.js';
import { studio, ground } from './runtime/kit/env.js';
import { orbit } from './runtime/kit/camera.js';
import { explode, fadeOverlay } from './runtime/kit/motion.js';
import { particles } from './runtime/kit/fx.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// 휴대폰 크기(미터 단위가 아니라 장면 단위: 폭 1.5, 길이 3.1, 두께 0.18)
const W = 1.5, L = 3.1, R = 0.2;
const BASE_Y = 1.25; // 조립 상태에서 휴대폰 중심 높이

export default {
  meta: {
    title: '스마트폰 분해', duration: 5, fps: 30, aspect: '16:9', background: '#0d1015', fov: 32, exposure: 1.0,
    look: { environment: 'studio-dark', mood: '어두운 제품 스튜디오, 따뜻한 키 + 차가운 림', quality: 'semi' },
  },
  scenes: [
    { id: 's1', label: '등장·화면 켜짐', start: 0, end: 1.2 },
    { id: 's2', label: '층별 분해', start: 1.2, end: 3.4 },
    { id: 's3', label: '부품 소개·정착', start: 3.4, end: 5 },
  ],

  build(ctx) {
    const { THREE } = ctx;
    studio(ctx, { intensity: 0.45 });
    ground(ctx, { color: '#14171c', roughness: 0.55 });

    // 조명: 따뜻한 키(그림자) + 차가운 필 + 림(애니메이션)
    const key = new THREE.DirectionalLight('#fff0dc', 2.6);
    key.position.set(4, 9, 6); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
    ctx.light('key_light', key);
    key.target.position.set(0, 1, 0);
    const fill = new THREE.DirectionalLight('#9fc2ff', 0.7);
    fill.position.set(-7, 4, 3); ctx.light('fill_light', fill); fill.target.position.set(0, 1, 0);
    const rim = new THREE.SpotLight('#7fd0ff', 40, 30, Math.PI / 7, 0.5, 2);
    rim.position.set(-3, 5, -6); ctx.light('rim_light', rim); rim.target.position.set(0, 1.4, 0);

    const phone = new THREE.Group();
    phone.position.set(0, BASE_Y, 0);
    ctx.add('phone', phone, { label: '휴대폰 전체' });

    const rbox = (w, h, d, r, m) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, r), m);
    const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

    // 1) 뒷면 유리(가장 아래층)
    const back = cast(rbox(W, 0.03, L, 0.015, mat(ctx, 'plastic-gloss', { color: '#1d2b44', name: 'back_glass', roughness: 0.22 })));
    back.position.y = -0.075;
    ctx.add('back_glass', back, { parent: 'phone', upgrade: { material: 'glass-back', bevel: 0.006 } });

    // 2) 배터리
    const battery = cast(rbox(W * 0.78, 0.05, L * 0.5, 0.02, mat(ctx, 'plastic-matte', { color: '#2a2e35', name: 'battery_wrap' })));
    battery.position.set(0, -0.03, 0.42);
    ctx.add('battery', battery, { parent: 'phone', important: true, label: '배터리', upgrade: { bevel: 0.006 } });
    const batLabel = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.5, L * 0.2), mat(ctx, 'plastic-matte', { color: '#c9a43b', name: 'battery_label', roughness: 0.5 }));
    batLabel.rotation.x = -Math.PI / 2; batLabel.position.set(0, 0.026, 0);
    batLabel.receiveShadow = true;
    battery.add(batLabel);

    // 3) 메인보드(기판 + 칩)
    const board = new THREE.Group();
    board.position.set(0, 0.0, -0.78);
    ctx.add('board', board, { parent: 'phone', important: true, label: '메인보드' });
    const pcb = cast(rbox(W * 0.86, 0.025, L * 0.4, 0.01, mat(ctx, 'pcb', { name: 'pcb' })));
    board.add(pcb);
    const chipMat = mat(ctx, 'plastic-matte', { color: '#14161a', name: 'chip', roughness: 0.4 });
    const goldMat = mat(ctx, 'gold', { name: 'gold_contact' });
    const chips = [[0, 0, 0.36, 0.3], [-0.38, 0.22, 0.22, 0.2], [0.36, -0.25, 0.26, 0.2], [0.38, 0.28, 0.16, 0.16], [-0.35, -0.3, 0.2, 0.16]];
    chips.forEach(([x, z, w, d], i) => {
      const c = cast(rbox(w, 0.04, d, 0.006, chipMat));
      c.position.set(x, 0.03, z);
      c.name = `chip_${i}`;
      board.add(c);
      const g = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.004, 0.02), goldMat);
      g.position.set(x, 0.014, z + d / 2 + 0.02);
      board.add(g);
    });

    // 4) 카메라 모듈(보드 위, 렌즈 3개)
    const camMod = new THREE.Group();
    camMod.position.set(-0.36, 0.0, -1.18); // 렌즈 윗면이 디스플레이(0.045) 아래에 오도록
    ctx.add('camera_module', camMod, { parent: 'phone', important: true, label: '카메라' });
    const camBody = cast(rbox(0.56, 0.04, 0.56, 0.08, mat(ctx, 'aluminum', { color: '#8d939b', name: 'camera_body' })));
    camMod.add(camBody);
    const lensGlass = mat(ctx, 'glass-tinted', { color: '#3b4a66', name: 'lens_glass', transmission: 0.2, roughness: 0.02 });
    const ringMat = mat(ctx, 'chrome', { name: 'lens_ring' });
    [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12]].forEach(([x, z], i) => {
      const ring = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 48), ringMat));
      ring.position.set(x, 0.026, z); ring.name = `lens_ring_${i}`;
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.032, 48), lensGlass);
      glass.position.set(x, 0.027, z); glass.name = `lens_${i}`;
      camMod.add(ring, glass);
    });

    // 5) 알루미늄 프레임(테두리)
    const shape = roundedRect(THREE, W, L, R);
    const hole = roundedRect(THREE, W - 0.09, L - 0.09, R - 0.04);
    shape.holes.push(hole);
    const frameGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 24 });
    frameGeo.rotateX(-Math.PI / 2); frameGeo.translate(0, -0.065, 0);
    const frame = cast(new THREE.Mesh(frameGeo, mat(ctx, 'aluminum', { color: '#b9bec6', name: 'frame_alu' })));
    ctx.add('frame', frame, { parent: 'phone', label: '프레임', upgrade: { material: 'aluminum' } });

    // 6) 디스플레이 패널(발광) + 7) 앞면 유리
    const display = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, 0.02, L - 0.1, 4, 0.01), mat(ctx, 'screen', { name: 'display_panel' }));
    display.position.y = 0.055; display.receiveShadow = true;
    ctx.add('display', display, { parent: 'phone', important: true, label: '디스플레이', upgrade: { material: 'screen' } });
    const cover = cast(rbox(W, 0.025, L, 0.012, mat(ctx, 'glass', { name: 'cover_glass', thickness: 0.05 })));
    cover.position.y = 0.08;
    ctx.add('cover_glass', cover, { parent: 'phone', upgrade: { material: 'glass' } });

    // 효과: 보드가 드러날 때 떠오르는 빛 입자(합성 레이어)
    particles(ctx, 'board_sparks', { count: 260, seed: 5, emitter: [0, BASE_Y - 0.05, -0.75], radius: 0.5, dir: [0, 1, 0], spread: 0.55, speed: 0.9,
      gravity: -0.15, drag: 0.8, life: 1.6, t0: 2.0, t1: 3.4, color: '#9fe4ff', size: 0.085, blend: 'add' });

    // 화면 글자(한국어, 장면당 2단계 이내)
    ctx.overlay('title', { html: '얇은 몸체 속,<br>정교하게 쌓인 층', className: 'ov-title', x: 520, y: 880, style: { whiteSpace: 'normal', width: '820px', lineHeight: '1.1' } });
    ctx.overlay('lbl_display', { html: '디스플레이', anchor: 'display', offset: [W / 2 + 0.05, 0, 0.6] });
    ctx.overlay('lbl_board', { html: '메인보드', anchor: 'board', offset: [W / 2 + 0.05, 0, 0] });
    ctx.overlay('lbl_battery', { html: '배터리', anchor: 'battery', offset: [W / 2 - 0.05, 0, 0] });
    ctx.overlay('lbl_camera', { html: '카메라', anchor: 'camera_module', offset: [-0.45, 0.05, 0] });
  },

  timeline(tl, ctx) {
    // 카메라: 등장 push-in → 분해와 함께 궤도 이동(위→옆) → 정착. 하나의 연속 경로.
    tl.camera({
      position: [
        ...orbit({ center: [0, BASE_Y, 0], radius: 7.4, radiusTo: 6.2, height: 4.2, heightTo: 3.4, from: 18, to: 28, t0: 0, t1: 1.2, ease: 'outSine' }),
        ...orbit({ center: [0, BASE_Y, 0], radius: 6.2, radiusTo: 6.9, height: 3.4, heightTo: 1.9, from: 28, to: 62, t0: 1.25, t1: 3.6, ease: 'inOutSine' }).slice(0),
        ...orbit({ center: [0, BASE_Y, 0], radius: 6.9, radiusTo: 7.1, height: 1.9, heightTo: 2.0, from: 62, to: 66, t0: 3.65, t1: 5, ease: 'outSine' }),
      ],
      target: [[0, [0, BASE_Y, 0]], [1.2, [0, BASE_Y + 0.1, 0]], [3.4, [0, BASE_Y + 0.42, 0], 'inOutSine'], [5, [0, BASE_Y + 0.42, 0]]],
      fov: [[0, 30], [1.2, 32, 'outSine'], [5, 33]],
    });
    // 휴대폰 전체: 살짝 기울어진 자세에서 수평으로
    tl.key('phone', 'rotation', [[0, [0.12, -0.35, 0]], [1.4, [0, -0.15, 0], 'outCubic'], [5, [0, -0.08, 0], 'inOutSine']]);
    // 화면 켜짐: 발광색 검정 → 청록 그라데이션 느낌의 단색
    tl.key('display', 'material.emissive', [[0.35, '#000000'], [0.9, '#3d7dff', 'outCubic'], [3.4, '#3d7dff'], [4.4, '#6fd3ff']]);
    tl.key('display', 'material.emissiveIntensity', [[0.35, 0], [0.9, 1.6, 'outCubic'], [5, 1.4]]);
    // 층별 분해(아래층은 내려가고 위층은 올라간다). 위층부터 순서대로 출발.
    explode(tl, ctx, [
      { id: 'cover_glass', offset: [0, 1.2, 0] },
      { id: 'display', offset: [0, 0.9, 0] },
      { id: 'frame', offset: [0, 0.5, 0] },
      { id: 'camera_module', offset: [0, 0.3, 0] },
      { id: 'board', offset: [0, 0.1, 0] },
      { id: 'battery', offset: [0, -0.3, 0] },
      { id: 'back_glass', offset: [0, -0.65, 0] },
    ], { t0: 1.3, dur: 1.5, stagger: 0.09, ease: 'inOutCubic' });
    // 림 조명: 분해가 시작되면 밝아지고 색이 따뜻하게 바뀜
    tl.key('rim_light', 'intensity', [[0, 10], [1.3, 10], [2.6, 70, 'inOutSine'], [5, 55]]);
    tl.key('rim_light', 'color', [[2.4, '#7fd0ff'], [4.2, '#ffc48a', 'inOutSine']]);
    tl.key('key_light', 'intensity', [[0, 2.0], [1.0, 2.6, 'outSine']]);
    // 글자
    fadeOverlay(tl, 'title', { t0: 0.25, t1: 1.5 });
    fadeOverlay(tl, 'lbl_display', { t0: 3.2, t1: 5.2 });
    fadeOverlay(tl, 'lbl_board', { t0: 3.35, t1: 5.2 });
    fadeOverlay(tl, 'lbl_battery', { t0: 3.5, t1: 5.2 });
    fadeOverlay(tl, 'lbl_camera', { t0: 3.65, t1: 5.2 });
  },
};

function roundedRect(THREE, w, l, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -l / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + l - r); s.quadraticCurveTo(x + w, y + l, x + w - r, y + l);
  s.lineTo(x + r, y + l); s.quadraticCurveTo(x, y + l, x, y + l - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
