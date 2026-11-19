// content.js 를 세 형태 폴더에 복사하고 scene.js(스타일 층)를 만든다. 실행: node rain-neon/_shared/sync.js
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const content = fs.readFileSync(path.join(__dirname, 'content.js'), 'utf8');

// (나) 스타일 층: 형태마다 카메라 느낌·화면 설정만 다르다(내용 뼈대·배치·타이밍은 같다)
const STYLES = {
  semi: {
    name: '실사형', fov: 42, exposure: 1.15, sway: 0.012, bob: 0.006, bobHz: 1.7,
    extra: "fog: null,",
    fog: "ctx.scene.fog = new ctx.THREE.Fog('#151b29', 16, 120);",
    note: '실사형: 손에 든 카메라처럼 아주 작게 흔들리며 천천히 걷는다(다큐멘터리 걸음). 렌즈 42°.',
  },
  anime: {
    name: '일본 애니메이션풍', fov: 38, exposure: 1.0, sway: 0.0, bob: 0.0, bobHz: 1.0,
    extra: "anime: { time: 'night', mist: [25, 260], glow: 0.5, brush: 0.45, bloom: 0.5, diffusion: 0.16, saturation: 1.12, vignette: 0.25 },",
    fog: '',
    note: '애니풍: 흔들림 없는 매끈한 이동(배경화를 훑는 카메라), 좁은 렌즈 38°로 간판 층을 겹쳐 보이게.',
  },
  toon: {
    name: '3D 카툰', fov: 48, exposure: 1.2, sway: 0.0, bob: 0.045, bobHz: 2.0,
    extra: "toon: { outline: 0.03, outlineColor: '#1a1426' },",
    fog: "ctx.scene.fog = new ctx.THREE.Fog('#1e1838', 22, 130);",
    note: '3D 카툰: 통통 튀는 걸음(위아래 흔들림 2Hz), 넓은 렌즈 48°, 통통한 형태·외곽선·계단 음영.',
  },
};

for (const [id, S] of Object.entries(STYLES)) {
  const dir = path.join(root, id);
  fs.writeFileSync(path.join(dir, 'content.js'), content);
  fs.mkdirSync(path.join(dir, 'sound'), { recursive: true });
  for (const f of fs.readdirSync(path.join(__dirname, 'sound'))) fs.copyFileSync(path.join(__dirname, 'sound', f), path.join(dir, 'sound', f));
  fs.copyFileSync(path.join(__dirname, 'sound.json'), path.join(dir, 'sound.json'));
  const scene = `// 비 오는 골목, 네온 거리 — ${S.name}(meta.style '${id}'). 내용·배치는 content.js(공통), 여기는 스타일 층만.
// ${S.note}
import { CONTENT, buildWorld, contentKeys, lerpKeys } from './content.js';

const STYLE = '${id}';
const SWAY = ${S.sway}, BOB = ${S.bob}, BOB_HZ = ${S.bobHz};

export default {
  meta: {
    title: '비 오는 골목, 네온 거리', duration: CONTENT.duration, fps: 30, aspect: '16:9', fov: ${S.fov}, background: '#0a0e18', exposure: ${S.exposure},
    style: STYLE,
    look: { environment: 'night', setting: 'urban', weather: 'rain', puddle: 0.42, mood: '비 내리는 늦은 밤, 젖은 골목 끝에서 쏟아지는 네온' },
    ${S.extra}
  },
  scenes: CONTENT.scenes,

  async build(ctx) {
    await buildWorld(ctx, STYLE);
    ${S.fog}
  },

  timeline(tl) {
    // 카메라: 내용 뼈대의 걸음 경로 + 스타일별 흔들림(t 의 순수 함수)
    const pos = [], tgt = [];
    for (let i = 0; i <= CONTENT.duration * 15; i++) {
      const t = i / 15;
      const p = lerpKeys(CONTENT.camera.position, t), q = lerpKeys(CONTENT.camera.target, t);
      const walk = Math.min(1, t / 0.6) * Math.min(1, (CONTENT.duration - t) / 0.8 + 0.25);
      const bob = BOB * Math.abs(Math.sin(t * Math.PI * BOB_HZ)) * walk;
      const sx = SWAY * (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 2.9 + 1.1)), sy = SWAY * 0.6 * Math.sin(t * 1.7 + 0.4);
      pos.push([t, [p[0] + sx, p[1] + bob + sy, p[2]], 'linear']);
      tgt.push([t, [q[0] + sx * 2, q[1] + sy * 2 + bob * 0.5, q[2]], 'linear']);
    }
    tl.camera({ position: pos, target: tgt });
    contentKeys(tl);
  },
};
`;
  fs.writeFileSync(path.join(dir, 'scene.js'), scene);
  console.log(`[동기화] ${id}: content.js, scene.js`);
}
