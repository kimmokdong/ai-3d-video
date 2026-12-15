# scene.js 계약 (런타임 v1)

프로젝트 = `index.html` + `scene.js` + `director.md` + `runtime/`(스킬에서 복사) + `vendor/three/`(r170). `new-project.js` 가 만든다.
기존 프로젝트는 이전 런타임으로 계속 사용할 수 있다. 새 기능이 필요하면 프로젝트별 변경을 보존한 뒤 `node <스킬>/scripts/new-project.js <프로젝트> --update-runtime`을 실행한다. 이 명령은 기존 runtime/을 교체한다.
핵심 순간과 형상·동작 도구의 예제는 [장면 설계와 제작](scene-design.md) 참고.

`meta.look.styleGoals`는 프로젝트에서 꼭 보여야 할 표현을 담는 선택 문자열 배열이다. 예를 들어 `style: 'iso'`에 `look: { styleGoals: ['종이 접힌 두께가 드러난다', '진행 중에도 전체 경로가 보인다'] }`를 주면 [검수표](quality-review.md)에서 두 조건에 각각 근거를 요구한다. 이 값은 연출 지시를 기록하며 기하 구조나 효과는 직접 구현한다.

## 1. 모양
```js
import { mat } from './runtime/kit/materials.js';
import { studio, ground, threePoint, fog, wetReflector } from './runtime/kit/env.js';  // wetReflector: 젖은 바닥 반사(미리보기 전용, 세로로 번지는 반사)
import { orbit, spline, breathe } from './runtime/kit/camera.js';
import { explode, popIn, popOut, fadeOverlay } from './runtime/kit/motion.js';
import { loft, sweep } from './runtime/kit/shape.js';
import { pathMotion, flight, response } from './runtime/kit/kinematics.js';
import { particles, glow, ring, rain } from './runtime/kit/fx.js';      // rain(ctx, id, { box, count, speed, wind, splashes, groundY }) — 빗줄기 + 바닥 파문(효과 레이어)
import { phase, smoothstep, lerp } from './runtime/kit/ease.js';
import { litKit } from './runtime/kit/lit.js';             // 간판·화면·진열창·실내를 형태별로(스타일 사각지대 방지)

export default {
  meta: { title, duration, fps: 30, aspect: '16:9', background: '#0d1015', fov: 35, exposure: 1,
          beats: [{t:1.2, label:'두 물체가 나란히 보인다', subjects:['first','second'], span:0.1}],
          style: 'photoreal' | 'semi' | 'toon' | 'anime' | 'miniature' | 'iso', // references/styles.md (기본 semi)
          photo: { focalMm: 40, sensorHeightMm: 24, ev: 0 }, // 실사 전용, fov 미지정 시 렌즈로 화각 계산
          anime: { time: 'day' },                                  // (anime) 팔레트 day|sunset|night, threshold·soft·paint·outline·bloom·diffusion·saturation·vignette (kit/anime.js) · Blender 마감: brush(붓 질감 0~1, 기본 0.7)·blenderGrass(false 면 풀밭 안 깜)
          dof: { fstop: 2, maxblur: 0.02 },                        // (선택) 피사계 심도. 원근 카메라 전용
          camera: 'perspective' | 'ortho', orthoHeight: 12,         // 직교(iso 기본). 보이는 세로 높이(m)
          toon: { outline: 0.025, outlineColor: '#1f1a24' },       // (toon) 외곽선 두께(m)·색
          look: { environment: 'studio-dark' | 'studio-light' | 'outdoor' | 'space' | 'underwater' | 'night', setting: 'urban' | 'outdoor' | …, weather: 'rain'(Blender 젖은 바닥), puddle: 0.45, mood: '한 문장' } },
  scenes: [ { id: 's1', label: '등장', start: 0, end: 2 }, ... ],   // 플레이어 장면 칩·검증·수정 대화의 기준. 빈틈·겹침 없이
  async build(ctx) { ... },          // 한 번 실행. 오브젝트 등록
  timeline(tl, ctx) { ... },         // 키프레임
  update(t, ctx) { ... },            // (선택) 절차적 움직임 — t 의 순수 함수
};
```

## 2. ctx (build 에서)
| API | 설명 |
|---|---|
| `ctx.add(id, object3D, { parent, important, track, label, upgrade })` | 메시·그룹 등록. `parent`는 부모 id. `important:true`는 영상 전체에 걸쳐 화면 이탈과 위치 검사. `track:true`는 위치만 추적. `meta.beats[].subjects`에 적은 id도 자동 추적한다. |
| `ctx.light(id, light, opts)` | 조명. Directional/Spot 의 `target` 은 자동 등록 — `light.target.position` 으로 방향 지정 |
| `ctx.fx(id, object3D, { mode, blend, recipe, params })` | 효과. `mode: 'composite'`(기본, Three.js 로 레이어 렌더 후 합성) / `'transfer'`(일반 메시처럼 GLB 이전) / `'recreate'`(Blender 레시피) · `blend: 'add'`(빛·불꽃) / `'normal'`(연기) |
| `ctx.overlay(id, { html, className, x, y, anchor, offset, style })` | 화면 글자(HTML). 1920×1080 논리 좌표. `anchor: '오브젝트 id'` 면 그 3D 위치를 따라다니는 라벨. 클래스: `ov-title`(84px) / `ov-caption`(44px) / `ov-label`(34px) / `ov-bubble`(말풍선, anchor 와 함께) / `ov-diagram`(지시선 이름표, `dy:-101` 이면 점이 앵커에) / `ov-zone`(구역 이름) / 스타일 자막 `cap-toon` `cap-mini` `cap-iso`(+`-title`) |
| `ctx.procedural(fn)` | `fn(t, ctx)` 를 매 프레임 호출(kit 효과가 쓴다) |
| `ctx.get(id)` | 등록된 오브젝트 |
| `ctx.rng()` | 고정 시드 난수(build 에서만) |
| `ctx.target` | 카메라가 바라보는 점(Vector3). update 에서 바꿀 수 있다 |
| `ctx.assetURL(url)` | 직접 로드하는 리소스의 오프라인 주소 해석. [HTML](html-output.md) 참고 |
| `ctx.loadGLB(url)` | 외부 GLB 에셋(프로젝트 폴더 안 상대 경로). 불러온 장면을 `ctx.add` 로 등록 |
| `ctx.THREE, ctx.scene, ctx.camera, ctx.renderer, ctx.meta` | 원본 객체 |

id 규칙: 영문 소문자로 시작, `a-z0-9_`, 48자 이내, 고유. id 는 GLB 노드 이름 = Blender 오브젝트 이름 = 수정 대화의 이름표다. 의미 있게 짓는다(`magma_chamber`, `lbl_crater`).
id 를 주지 않은 하위 메시는 `<부모id>__<이름>_<n>` 으로 자동 명명된다.

## 3. tl (timeline 에서)
```js
tl.key(id, path, [[t, value, ease?], ...])   // ease 는 "직전 키 → 이 키" 구간 이징, 기본 inOutCubic
tl.camera({ position: keys, target: keys, fov: keys, focus: keys, height: keys })   // height = 직교 카메라 보이는 세로 높이
```
| path | 값 | 대상 |
|---|---|---|
| `position` / `rotation`(라디안 오일러) / `scale`(숫자 또는 [x,y,z]) | 배열·숫자 | 오브젝트·조명 |
| `visible` | true/false (계단) | 오브젝트·글자 |
| `opacity` | 0~1 | 오브젝트(하위 메시 재질 전체, 자동 복제되어 다른 오브젝트에 영향 없음) · 글자 |
| `material.<속성>` | `material.emissive`('#hex'), `material.emissiveIntensity`, `material.color`, `material.roughness` … | 오브젝트 |
| `intensity` / `color` / `target` | 숫자 / '#hex' / [x,y,z] | 조명 |
| `x` `y` `dx` `dy` `scale` | 숫자(px) | 글자 |
이징: `linear step inSine outSine inOutSine inQuad outQuad inOutQuad inCubic outCubic inOutCubic inQuart outQuart inOutQuart inExpo outExpo inOutExpo inBack outBack inOutBack outSettle`.

kit 헬퍼: `orbit({center, radius, radiusTo, height, heightTo, from, to, t0, t1, ease})`, `spline(THREE, points, {t0, t1})`, `timedPath(THREE, [[t,[x,y,z]],...])` → 카메라 position/target 키 배열.
스타일 헬퍼(`kit/style.js`): `stepped(t, fps)`, `steppedKeys(keys, fps)`(계단식), `gridPath(cells, {t0, move, hold})`(칸 이동), `bounceIn(tl, id, {t, base})`, `squashMove(tl, id, {t0, t1})`, `riseIn(tl, ctx, id, {t, depth})`.
카메라 기울임(화면 롤): `update` 에서 `ctx.camera.up.set(sin(r), cos(r), 0)` (매 프레임 t 로 계산). `explode(tl, ctx, [{id, offset, rotate}], {t0, dur, stagger, back})`, `popIn/popOut`, `fadeOverlay(tl, id, {t0, t1})`.

## 4. update(t, ctx) 규칙
- **t 의 순수 함수.** 같은 t 면 같은 화면. 금지: `Date.now()`, `performance.now()`, 렌더 경로의 `Math.random()`, `x += v*dt` 누적, `setInterval`, CSS animation, GSAP 자체 시계.
- 누적이 필요한 물리는 닫힌 식(포물선·감쇠)으로 쓰거나 build 에서 미리 계산한 표를 t 로 조회한다.
- 키프레임 트랙이 먼저 적용되고 update 가 그 뒤에 실행된다(트랙 값을 덮어쓸 수 있다).

## 5. 재질·환경 kit
- `runtime/kit/assets.js`: `await loadAsset(ctx, id, { fit, rotateY })`, `await loadSurface(ctx, name, { repeat })`. 프로젝트의 에셋 사본 사용, 완성 모델은 `ctx.add(id, obj, { upgrade: { detail: 'none' } })`로 등록(`assets.md`).
- `mat(ctx, preset, overrides)` 프리셋: aluminum steel chrome gold copper plastic-gloss plastic-matte rubber glass glass-tinted ceramic paint rock sand soil wood fabric skin tissue foliage water ice lava emissive screen pcb matte. `name` 을 주면 재질 이름(Blender 재질 이름). 재질에 `userData.upgrade.material` 이 붙어 Blender 업그레이드 프리셋으로 이어진다.
- Blender 전용 프리셋 이름(예: `glass-back`)은 `ctx.add(..., { upgrade: { material: 'glass-back' } })` 처럼 오브젝트 힌트로 준다.
- `upgrade` 힌트: `{ material, bevel: 폭(m), subdivide: 단계, role, detail, scatter, asset }`. `role` = 'ground'(스튜디오 바닥) 또는 형태 다듬기 역할(terrain·soil·sand·stone·concrete·plaster·asphalt·wood·plank·straw·metal·metal-panel·paint·plastic·fabric·glass·water·foliage·organic…, `form-refinement.md` §3), `detail: 'none'|'low'|'high'`(이 물체만 형태 다듬기 수준). **사실감 역할**(`realism.md`): `cloud`(부피 구름으로), `mountain`(능선 지형으로, 실제 거리 10~25km 로 밀어냄 — 장면에서 가깝게 만들어도 화면 크기는 유지), `vehicle`·`train`·`bridge`·`truss`·`steel`·`pole`·`roof`·`building`(바깥 장면에서 풍화 마감) — 먼 산·구름·인공물에는 꼭 붙인다. 재질 이름도 알아보게 짓는다(`truss_red`, `train_body`: 역할이 없을 때 이름으로 가족을 추정), `scatter` 는 `F.scatter` 가 넣는다, `asset` = CC0 에셋 교체(실험적).
- **형태 다듬기 kit** `runtime/kit/form.js`: `const F = formKit(ctx, meta.style)` → `F.box / F.boxGeometry / F.seg / F.ico / F.chunk / F.plinth / F.repeat / F.surface(mat, recipe) / F.scatter(id, {...})`. 모양 수준(둥근 정도·비례·받침·반복 무늬)은 여기서 만들고, 표면·흩뿌림은 미리보기에 가볍게 → Blender 가 완전하게(`form-refinement.md`). `meta.form.detail`(none/low/high, 스타일별 기본), `meta.look.setting`(outdoor·urban·industrial·ruins·underwater·space·studio·interior·lab·organic — 없으면 environment 로 추정).
- `studio(ctx, { intensity })` 반사 환경(→ Blender 에 HDR 로 이전), `ground(ctx, { color, shadowOnly })`, `threePoint(ctx)`, `fog(ctx)`, `await sky(ctx, { elevation, azimuth, turbidity, rayleigh, intensity, gain, saturation })` 야외 물리 하늘(보이는 하늘 + 반사 환경, 해 방향 반환 — build 를 async 로). 해는 카메라 뒤·옆에 두면 하늘이 파랗고 대상이 밝다(해 쪽을 보면 하얗게 바랜다).
- **스스로 빛나는 것 kit** `runtime/kit/lit.js`: `const L = litKit(ctx, meta.style)` → `L.sign(name, text, { fg, bg, w, h, vertical, border, sub, intensity })`(형태별로 다르게 그린 간판 재질), `L.windowMat(name, kind, seed)`(멀리 작은 창 안쪽: warm·cool·blinds·tv), `L.room({ width, depth, height, kind, light, seed, prefix })`(실제 실내: store·pharmacy·cafe·restaurant·office·home, 원점 = 바닥 앞 가운데, 안쪽 −z, 조명 포함), `L.storefront({ width, height, name })`(진열창 유리·문틀, toon 은 유리 없음), `L.place(id, group, { position, rotationY })`(묶음 + 안의 조명 등록). 실내를 넣을 건물 벽에는 **실제로 구멍을 낸다**(벽 상자를 통째로 두면 실내가 가려진다).
- **스타일 사각지대 규칙**: 스스로 빛나는 그림(`emissiveMap`)·빛을 안 받는 재질(Basic·Shader·점·선)은 형태 처리를 통과하지 못한다. 형태마다 따로 만든 것만 `material.userData.styleAware = true` 로 표시하고(lit.js 는 자동), 나머지는 실제 형태로 만든다. `check.js` 가 화면 밝기 몫을 재서 경고한다(`verification.md` §스타일 사각지대).
- 형상: `three/addons/geometries/RoundedBoxGeometry.js`, `ExtrudeGeometry`(베벨), `LatheGeometry`(회전체), `TubeGeometry`(관·혈관). 단순 박스·구만으로 끝내지 않는다.

## 6. 플레이어·URL
- 하단 바: 재생/정지, 프레임 이동, 시간 막대(장면 구간 표시), 장면 칩(클릭=그 장면만 재생), 속도, 반복. 키: Space, ←/→(1프레임), Shift+←/→(0.5초), Home, 1~9(장면).
- `?t=2.5` 고정, `?paused=1`, `?clean=1`(UI 없음·캡처용), `?layer=beauty|base|fx-add|fx-alpha|overlay`.
- `window.__director`: `seek(t) play() pause() renderAt(t) playScene(id) bake(fps) exportGLB() exportEnvironment() manifest() info()`. `window.__demo` 는 bangmotion 스크립트 호환용.

## 6-1. 소리
프로젝트의 `sound.json` → `scripts/sound.js` → `out/sound/mix.wav`. 플레이어는 이 파일을 화면 시간 t 에 맞춰 재생한다(🔊 단추·M 키). 형식: `references/sound-guide.md` §3.

## 7. 성능 목표(실시간 미리보기)
삼각형 30만·드로우콜 300은 권장값이며, 에셋을 쓰는 사실풍 장면은 100만·600까지 허용한다(`assets.md`). 그림자 맵 2048, 조명 그림자 1~2개. `check.js` 가 수치를 보여 준다. 무거우면 InstancedMesh·LOD·텍스처 크기부터 줄인다.
