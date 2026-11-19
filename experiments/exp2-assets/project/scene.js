// (나) 스타일 연출 층 — 세미리얼(semi). 내용 뼈대는 content.js(네 스타일 공통), 연출 설계서는 director.md.
// 세미리얼 규칙(references/styles.md): 낮은 다큐멘터리 카메라, 느린 따라가기, 얕은 피사계 심도, 무게감 있는 움직임(가감속·출렁임), 재질이 보이는 근접.
import { CONTENT, buildWorld, ktxVisibility, contentKeys } from './content.js';
import { sky } from './runtime/kit/env.js';
import { timedPath } from './runtime/kit/camera.js';
import { fadeOverlay } from './runtime/kit/motion.js';

const MV = CONTENT.moves;

export default {
  meta: {
    title: CONTENT.title, duration: CONTENT.duration, fps: 30, aspect: '16:9', style: 'semi', fov: 30, exposure: 1.0,
    dof: { fstop: 1.4, maxblur: 0.012 },
    look: { environment: 'outdoor', mood: '맑은 늦은 오후, 강 위 낮은 시점의 다큐멘터리' },
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    const { THREE } = ctx;
    const { sun } = await sky(ctx, { elevation: 30, azimuth: 205, turbidity: 5, rayleigh: 1.4, intensity: 0.65, gain: 0.55, saturation: 1.35 });
    const key = new THREE.DirectionalLight('#fff0dc', 2.8);
    key.position.copy(sun).multiplyScalar(40); key.castShadow = true;
    key.shadow.mapSize.set(4096, 4096);
    Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 120 });
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.03;
    ctx.light('sun', key); key.target.position.set(0, 0, -2);
    ctx.light('sky_fill', new THREE.HemisphereLight('#cfe2ff', '#6a5a3e', 0.55));
    await buildWorld(ctx, 'semi', { base: 'open' });
    for (const c of CONTENT.captions) {
      ctx.overlay(c.id, c.role === 'title'
        ? { html: c.text, className: 'ov-title', x: 960, y: 170 }
        : { html: c.text, className: 'ov-caption', x: 960, y: 965 });
    }
  },

  timeline(tl, ctx) {
    const { THREE } = ctx;
    // 카메라: 강물 높이에서 출발 → 나룻배 → 소달구지(느리게 따라감) → 오른쪽으로 돌며 다리·KTX → 크레인 업 전경
    tl.camera({
      position: timedPath(THREE, [
        [0, [0.3, 0.55, 10.0]], [2.0, [0.0, 0.7, 7.4]], [3.4, [-2.0, 0.75, 4.9]], [5.0, [-4.9, 0.95, 5.0]],
        [6.3, [1.2, 1.35, 5.4]], [8.0, [4.0, 1.65, 6.9]], [10, [1.2, 7.8, 16.0]],
      ]),
      target: timedPath(THREE, [
        [0, [-0.3, 0.55, -3.0]], [2.0, [-0.6, 0.45, -1.0]], [3.4, [-0.6, 0.25, 0.8]], [5.0, [-5.9, 0.75, 1.25]],
        [6.3, [3.6, 0.45, -3.5]], [8.0, [7.8, 1.6, 2.2]], [10, [0.6, 0.2, -3.0]],
      ]),
    });
    // 탈것: 무게감 — 느린 출발, 부드러운 정지. KTX 는 강하게 감속하며 역에 선다
    tl.key('boat', 'position', [[MV.boat.t0, MV.boat.from], [MV.boat.t1, MV.boat.to, 'inOutSine']]);
    tl.key('oxcart', 'position', [[MV.oxcart.t0, MV.oxcart.from], [MV.oxcart.t1, MV.oxcart.to, 'inOutSine']]);
    tl.key('car', 'position', [[MV.car.t0, MV.car.from], [MV.car.t1, MV.car.to, 'inOutQuad']]);
    tl.key('ktx', 'position', [[MV.ktx.t0, [8, 1.2, MV.ktx.from[2]]], [MV.ktx.t1, [8, 1.2, MV.ktx.to[2]], 'outCubic']]);
    contentKeys(tl);
    for (const c of CONTENT.captions) fadeOverlay(tl, c.id, { t0: c.t0, t1: c.t1, dur: 0.4, rise: 14 });
  },

  update(t, ctx) {
    // 물 위의 배: 출렁임(느린 롤·피치), 노 젓기
    const boat = ctx.get('boat');
    boat.position.y += Math.sin(t * 1.9) * 0.018;
    boat.rotation.set(Math.sin(t * 1.3) * 0.025, 0, Math.sin(t * 1.9 + 0.6) * 0.035);
    const row = t > MV.boat.t0 - 0.2 && t < MV.boat.t1 + 0.2 ? 1 : 0.15;
    ctx.get('oar').rotation.set(0, Math.cos(t * 3.6) * 0.45 * row, 0.5 + Math.sin(t * 3.6) * 0.25 * row);
    ctx.get('boatman').rotation.z = Math.sin(t * 3.6) * 0.08 * row;
    // 소 걸음: 다리 교차, 몸 오르내림. 수레바퀴는 이동 거리만큼 굴러간다
    const oc = ctx.get('oxcart');
    const walk = oc.position.x - MV.oxcart.from[0];
    const ph = walk * 4.2;
    for (let i = 0; i < 4; i++) ctx.get(`ox_leg_${i + 1}`).rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.32 * Math.min(1, walk * 3);
    ctx.get('ox').position.y = Math.abs(Math.sin(ph)) * 0.025;
    for (const s of ['l', 'r']) ctx.get(`cart_wheel_${s}`).rotation.z = -walk / 0.4;
    ctx.get('cart').rotation.x = Math.sin(ph * 0.5) * 0.012;
    // 자동차 바퀴, 정지 직전 앞으로 살짝 숙임
    const car = ctx.get('car');
    const cd = car.position.x - MV.car.from[0];
    for (let i = 1; i <= 4; i++) ctx.get(`car_wheel_${i}`).rotation.z = -cd / 0.13;
    if (car.userData.assetScale) for (let i = 1; i <= 4; i++) {
      const wheel = ctx.get(`car_asset_wheel_${i}`);
      wheel.quaternion.fromArray(wheel.userData.roll.quaternion);
      wheel.rotateX(cd / wheel.userData.roll.radius);
    }
    const brake = Math.max(0, 1 - Math.abs(t - (MV.car.t1 - 0.25)) / 0.35);
    car.rotation.z = -0.025 * brake;
    // KTX: 정차 순간의 감쇠 흔들림(무게감)
    const ktx = ctx.get('ktx');
    const after = t - MV.ktx.t1;
    ktx.rotation.x = after > 0 ? -0.012 * Math.exp(-after * 4) * Math.cos(after * 14) : 0;
    ktxVisibility(ctx);
  },
};
