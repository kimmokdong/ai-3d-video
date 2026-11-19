# 스타일 5종 — 고르는 법 · 연출 규칙 · 구현 · Blender

스타일은 **같은 내용을 어떤 눈으로 보여 줄지**다. 내용 뼈대(장면 순서·메시지·시간·글자·소리 신호)는 그대로 두고, 스타일 연출 층(카메라·움직임·전환·강조)만 바뀐다(`directing-system.md` §0 2층 설계).
`scene.js` 의 `meta.style` 한 값으로 미리보기 모양과 Blender 업그레이드가 함께 바뀐다.

| id | 이름(사용자에게) | 한 줄 설명 | 미리보기(Three.js) | Blender 업그레이드 |
|---|---|---|---|---|
| `semi` | 세미리얼 **(기본)** | 실제에 가까운 재질과 빛, 다큐멘터리처럼 낮고 느린 카메라 | PBR 재질, 하늘·반사 환경, 선택적 피사계 심도(`meta.dof`) | 재질 프리셋·소프트 그림자·레이트레이싱(기존 업그레이드), DOF |
| `toon` | 3D 카툰 | 선명한 색과 외곽선, 통통 튀는 등장과 말풍선 | 재질 → MeshToonMaterial 3단 음영 + 뒤집은 껍질 외곽선(자동) | Shader to RGB 계단 음영(EEVEE) + Solidify 외곽선(뒷면 투명) |
| `anime` | 일본 애니메이션풍 | 사실적인 형태를 그림처럼 칠한 배경화 — 2단 칠, 하늘빛 그림자, 뭉게구름, 대기 원근 | 재질 → 2단 칠(`kit/anime.js animeMaterial`, 자동), 하늘·구름·풀밭·물·나무 도구, 빛 번짐·확산·채도·비네트 마감 실사 업그레이드(형태·재질·사실감 보강 그대로) **+ 애니 마감** `blender/ai3d_shinkai.py`: 진한 하늘 그라데이션·따뜻한 해, 촘촘한 실제 풀밭·억새·들꽃(바람은 뿌리 기준), 덩어리 나무 → 보관함 활엽수, 잎 빛 투과, 물 청록+평면 반사, 합성(안개·빛 번짐·색 나눔·채도·붓 질감·비네트) |
| `miniature` | 미니어처 모형 | 책상 위 모형처럼 내려다보는 시점, 앞뒤가 흐린 틸트시프트 | 얕은 피사계 심도(`meta.dof.fstop` 0.1~0.3), 계단식 움직임 | 같은 조리개·초점 거리의 카메라 DOF |
| `iso` | 아이소메트릭 | 원근 없는 고정 각도의 도식, 구역 강조와 이름표 | 직교 카메라(`meta.camera:'ortho'`, `orthoHeight`·`height` 트랙) | ORTHO 카메라, `ortho_scale` = 보이는 세로 높이(세로 맞춤) |

### 영상의 3가지 큰 갈래 (사용자 결정 2026-11-19)
| 갈래 | 1단계 Three.js(미리보기·초안) | 2단계 Blender(완성) |
|---|---|---|
| **실사형** `semi` | 실제 비례의 형태 + PBR 재질 | 실사 업그레이드: 형태 다듬기(`ai3d_form`) + 사실감 보강(`ai3d_realism` — 풍화·부피 구름·능선 산·먼 거리·뿌리 바람·검사) |
| **일본 애니메이션풍** `anime` | 실사형과 **같은 형태**(사실 비례·부품) + 미리보기용 2단 칠 | **실사형과 같은 업그레이드를 다 하고** 그 위에 애니 마감(`ai3d_shinkai`) — "형태·질감·식생은 실제처럼, 색과 공기만 그림처럼" |
| **3D 카툰** `toon` | **형태부터 다르다**(통통한 비례·둥근 모서리·과장) + 3단 음영·외곽선 | 계단 음영 + 외곽선(`ai3d_presets.apply_style`) |
`miniature`·`iso` 는 실사형 형태에 카메라(틸트시프트·직교)만 바꾼 변형이다.
애니풍은 Three.js 2단 칠만으로 끝내면 사용자 판정 "3D 카툰 같다"(2026-11-19) → **애니풍 완성본은 반드시 Blender 단계까지** 간다. 2단 칠 미리보기는 연출·구도 확인용.

데모: `examples/transport-styles/<id>/` (같은 내용 뼈대, 스타일 층만 다름) · 갤러리: `gallery/styles.html`, `gallery/styles.png`.

## 1. 언제 묻고, 언제 AI 가 정하나
- **주제가 스타일을 정하면 묻지 않는다.** 예: "스마트폰 분해 광고" → 세미리얼, "아이들용 동물 이야기" → 3D 카툰, "도시 구조·공정 흐름·시설 배치" → 아이소메트릭, "마을·공원·놀이공원 전경" → 미니어처가 어울릴 수 있지만 강하게 정해지지 않으면 묻는다.
- 정하지 못하면 **갤러리를 보여 주고** 한 번 묻는다(`director-dialogue.md` §4 의 질문 묶음에 넣어 최대 2개 질문). 선택지: 세미리얼 / 3D 카툰 / 일본 애니메이션풍 / 미니어처 모형 / 아이소메트릭 / **AI 추천**(첫 번째에 추천 이유 한 줄).
  갤러리 보여 주기: `gallery/styles.png` 를 사용자에게 보내거나(SendUserFile 등) `gallery/styles.html` 을 연다. 영상 비교가 필요하면 각 데모의 `out/threejs-preview.mp4`.
- "알아서" → AI 추천 스타일로 진행, 한 줄로 알린다.

| 주제 단서 | AI 추천 |
|---|---|
| 제품·기계·과학 실물·자연 현상의 사실감, 성인 대상 | 세미리얼 |
| 초등 저학년, 이야기·의인화, 동물·식물이 주인공, 재미·흥미 유발 | 3D 카툰 |
| 서정적인 풍경·계절·하늘·여름날·노을·기차·시골길, "애니메이션 장면처럼", 감성 영상 | 일본 애니메이션풍 |
| 마을·도시·지형 전체를 "작은 세상"처럼 한눈에, 장소 소개, 정겨운 분위기 | 미니어처 모형 |
| 구조·배치·흐름·비교(구역별), 설명 도식, 단계별 조립 | 아이소메트릭 |

## 2. 스타일별 연출 규칙 — (나) 스타일 연출 층을 채울 때
### 세미리얼 `semi`
- 카메라: **낮은 다큐멘터리 시점**(사람 눈높이 이하, 수면·지면 근처), **느린 따라가기**(대상 속도보다 느리게, 장면 경계에서 멈추지 않는 경로 — `kit/camera.js timedPath()`).
- 피사계 심도: 얕게(`meta.dof: { fstop: 1.2~2.8 }`), 초점 = 카메라가 보는 대상(target 거리, 또는 `tl.camera({ focus })`). 넓은 전경에서는 거의 안 흐려진다 — 근접에서만 효과.
- 움직임: **무게감** — 느린 출발·부드러운 정지(`inOutSine`·`outCubic`), 정지 순간의 감쇠 흔들림, 물 위 출렁임, 바퀴는 이동 거리만큼 회전.
- 강조: **재질이 보이는 근접**(나무결·짚·도장), 빛 변화. 글자는 아래쪽 반투명 캡션.
- 전환: 카메라 이동으로 잇는다(컷·페이드 없음).
- 형태 다듬기: **물리적 그럴듯함** — 작은 베벨, 결·균열·긁힘·틈의 때, 지형 변위, 장소에 맞는 흩뿌림(`form-refinement.md`).
### 3D 카툰 `toon`
- 카메라: **역동적 구도** — 빠르게 밀고 당긴 뒤 멈춤(`outBack`·`outCubic` + hold), 약한 화면 기울임(카메라 up 기울이기 ±0.06~0.1rad), 낮은 영웅 각도.
- 움직임: **찌그러짐·늘어남**(`kit/style.js squashMove`), **통통 튀는 등장**(`bounceIn`), 과장된 보조 동작(노 젓기·깡충 걸음).
- 강조: **말풍선**(`ctx.overlay(..., { className: 'ov-bubble', anchor })`) — 소리·대사를 글자로, 밝은 강조색 자막(`cap-toon`, `cap-toon-title`).
- 외곽선 굵기 `meta.toon.outline`(m, 기본 0.025), 색 `outlineColor`. 바닥·물·반투명 물체는 자동 제외(`upgrade:{ outline:false }` 로 끌 수 있음).
- 형태 다듬기: **깔끔한 실루엣** — 곡면 분할 많이(`F.seg`), 통통한 비례(`F.chunk`), 큰 둥근 모서리. 미세 디테일은 일부러 지운다(사실적인 때·결은 실패).
- 휙 이동(0.3~0.4초 카메라 이동)은 check.js 가 "순간이동 의심"으로 경고한다 — 의도한 것인지 시트로 확인하고 넘어간다.
### 일본 애니메이션풍 `anime`
원칙: **형태는 사실적으로, 칠은 그림처럼.** (`toon` 의 통통한 카툰과 다르다. 실험 4·5 근거는 개발 저장소의 `experiments/` — 스킬 설치본에는 없다)
- 인상을 가장 크게 바꾸는 것은 **색 설계**다: 밝은 면/그림자 면 2단(경계 또렷), 그림자는 회색이 아니라 하늘빛(팔레트 `shade`)으로 물듦, 하늘 3색 그라데이션, 멀수록 하늘색에 섞이는 대기 원근. 선·붓 필터·강한 후처리는 효과가 작았다 — 기본으로 넣지 않는다.
- 장면은 `kit/anime.js` 도구로 짠다. 재질은 아무 프리셋이나 써도 자동으로 2단 칠이 되지만, **하늘·구름·풀밭·물은 도구를 써야** 애니메이션 배경처럼 보인다(일반 구체 구름은 칠만 바뀌고 "공 덩어리"로 남는다 — 실험 5).
  ```js
  import { animeSky, animeCloud, animeGrass, animeWater, animeTree, lumpGeometry } from './runtime/kit/anime.js';
  meta: { style: 'anime', anime: { time: 'day' } }          // 팔레트 day | sunset | night (palette 로 색 덮어쓰기)
  animeSky(ctx, { elevation: 40, azimuth: 55, haze: [70, 1100], follow: null }) // 하늘 돔·해·주광(그림자)·대기 원근
  animeCloud(ctx, 'cloud_1', { position: [x, 80, -1100], size: [450, 280, 200], seed })  // 300~1500m 거리
  animeGrass(ctx, 'grass', { area: [x0, z0, x1, z1], count: 50000, blades: 3, density(x, z), heightAt(x, z) })
  animeWater(ctx, 'river', { size: [w, l], position, tint, reflect: 0.45 })   // 실제 반사 + 칠 + 반짝임
  animeTree(ctx, 'tree_1', { position, height: 10, leaf: '#4f8f3a' })      // 먼 숲 띠는 lumpGeometry 하나로
  mat.userData.anime = { shade, lit, hi, paint, haze, rim, reflect, fog }  // 재질별 손으로 고른 색(선택)
  ```
- 해 방향: 카메라 쪽 면이 밝게 보이도록 **해를 카메라 옆~뒤**(카메라가 −z 를 보면 azimuth 30~70)에 둔다. 해가 카메라 맞은편이면 보이는 면이 모두 그림자색이 된다(실험 5에서 전철이 파랗게 나옴). 노을 역광은 의도할 때만.
- 카메라: 실사 영화처럼 **낮고 느린 따라가기**, 넓은 하늘(화면 위 35~50%), 전깃줄·전봇대·철교 같은 선 요소를 하늘 앞에 둔다. 작은 주인공(종이비행기 등)은 1~3m 거리로 계속 화면 안에.
- 형태 다듬기: 실제 비례·부품을 살린다(`F.box` r 그대로). 사진 텍스처·노멀맵·흩뿌림(`F.scatter`) 없음 — 풀은 `animeGrass`.
- 사람·동물: 이 방식으로는 그리지 않는다. 풍경·탈것·사물 중심으로 연출한다.
- 먼 가는 선(전차선 등 150m 밖 지름 10cm 이하)은 면이 아니라 `LineSegments` 로(면은 화소보다 가늘어 점선처럼 끊긴다).
- 미리보기 예산: 풀 다발 5만×3장 + 반사 1장이면 프레임 전체 삼각형 약 55만(그림자·반사 포함), 1080p 출력은 렌더 시간이 늘어난다.
- **완성은 Blender**(`blender-upgrade.js <프로젝트> --quality semi`). 내보내기는 2단 칠이 아니라 **원래 재질**(런타임 1.3+, `manifest.anime`)이고, Blender 가 실사 업그레이드 → `ai3d_shinkai.apply` 를 한다. 그래서 역할 힌트가 중요하다:
  | 역할(`upgrade.role`) | Blender 애니 마감에서 |
  |---|---|
  | `sky` (animeSky 돔) | 숨김 → 팔레트(`anime.time` day·sunset·night) 하늘 그라데이션 + 해 |
  | `ground`·`terrain`·`field`·`grass`·`embankment` | 풀밭 바닥 — 카메라 경로 45m 안 촘촘·170m 안 성기게 실제 풀 다발(LOD 3단), 레이캐스트로 높이. 이름에 path·road·river·ballast·rail 이 들어가면 풀을 막는 물체 |
  | `water`·`river` | 짙은 청록 + 잔물결 + 평면 반사 프로브 |
  | `tree` (animeTree) | 보관함 활엽수 GLB(`tree_broadleaf_*`)로 바꿈(높이 맞춤) |
  | `cloud` (animeCloud) | 부피 구름(`ai3d_realism.volume_cloud`) |
  | `mountain` | 능선 지형 2겹 + 10~25km 로 밀기(`ai3d_realism.mountain_range`·`push_far`) — 산 카드에 꼭 붙인다 |
  밤(`anime.time:'night'`) 팔레트는 '어두운 청보라 그늘 + 따뜻한 불빛'이다(전부 파랑이 아니다). 예전 값은 화면을 남색 한 가지로 덮고 간판을 덩어리로 번지게 해 2026-11-20 에 낮췄다(안개 거의 무채색·채도 1.06·빛 번짐 0.28). `meta.anime.glow` 를 0.4 이상 주지 않는다 — 간판이 덩어리가 된다. Blender 요약에 `애니풍 색이 한쪽으로 쏠림` 경고가 나오면 고친다.
  `animeGrass` 는 내보내지 않는다(미리보기 전용). 끄려면 `meta.anime.blenderGrass: false`, 붓 질감 세기 `meta.anime.brush`(기본 0.7, 0 이면 끔).
- 근거·고친 순서: 개발 저장소의 `anime-shinkai/RESULT.md`(사용자 판정 5회 — 스킬 설치본에는 없다. 규칙은 이 문서와 `references/realism.md` 에 다 옮겨 두었다).

### 미니어처 모형 `miniature`
- 카메라: **위에서 내려다보기**(40~60°), 망원(fov 22~28), 모형 받침(나무 판·탁자 — `buildWorld` 의 `base:'board'` 같은)이 화면 가장자리에 보이게. 카메라 자체 움직임은 부드럽게(진짜 카메라가 모형을 찍는 느낌).
- 피사계 심도: **아주 얕게**(`fstop` 0.1~0.3 — 장면이 m 단위라 현실보다 훨씬 작은 수치가 필요). 화면 위·아래가 흐린 틸트시프트.
- 움직임: **장난감처럼 살짝 끊기는** 계단식(`steppedKeys(keys, 8~12)`, 보조 동작은 `stepped(t)`).
- 형태 다듬기: **손으로 만든 모형 단서** — 받침(`F.plinth`), 두툼한 둥근 모서리, 붓 도색·플록 풀·폼 나무·레진 물, 성긴 플록 흩뿌림. 실제 크기의 미세 디테일은 넣지 않는다.
- 강조: **초점 이동(rack focus)** 으로 주인공을 바꾼다 — `tl.camera({ focus })` 를 카메라 위치와 대상 사이 거리로 0.1초 간격 샘플링(데모 `miniature/scene.js`). 자막은 종이 카드(`cap-mini`).
### 아이소메트릭 `iso`
- 카메라: **고정 각도**(방위 45°, 고도 35.264°), **원근 없음**(직교), **평행 이동(pan)만** — 회전 금지. 축척(`height` 트랙)은 구역을 확대할 때만 천천히.
- 움직임: **칸 단위로 끊어 이동**(`gridPath`), 블록이 아래에서 **솟아 조립**(`riseIn`), 흔들림 최소.
- 강조: **구역 강조**(반투명 색판 `opacity` 트랙), **도식 이름표**(`ov-diagram` — 지시선 끝 점이 앵커에 오게 `dy: -101`), 구역 이름(`ov-zone`). 자막은 흰 카드(`cap-iso`).
- 단면이 보이는 흙 블록(`base:'slab'`)이 도식 느낌을 만든다.
- 형태 다듬기: **또렷하고 균일한 형상** — 모든 모서리 같은 폭, 깨끗한 평면, 정돈된 반복 무늬(`F.repeat`). 요철·얼룩·흩뿌림 없음.

## 3. 공통 검증 항목(verification.md 에도 있음)
- [ ] **스타일 연출이 내용 읽기를 압도하지 않는가** — 자막·핵심 대상이 0.5초 안에 보이는가. 말풍선·이름표·흐림·기울임이 자막이나 주인공을 가리지 않는가. 흐림이 주인공에 걸리지 않는가(초점 확인). 계단식·칸 이동 때문에 이동 방향을 놓치지 않는가.
- [ ] 같은 내용 뼈대의 다른 스타일 결과와 장면 순서·시간·자막이 같은가(스타일만 바뀌었는가).
- [ ] 썸네일 크기에서도 스타일이 바로 구별되는가 — 형태 다듬기 후가 전보다 더 구별되는가(`form-compare.js --thumbs`).
- [ ] `check.js` 스타일 사각지대 경고가 없는가 — 간판·화면·실내 그림이 형태마다 다르게 보이는가(§3-1).

### 3-1. 스스로 빛나는 것은 형태마다 따로 (스타일 사각지대 규칙, `verification.md` §스타일 사각지대)
형태 처리는 빛을 받는 표면에만 먹는다. 간판·화면·진열창·창 안쪽처럼 **스스로 빛나는 것은 형태마다 따로 설계**하지 않으면 세 형태에서 똑같이 보이고, 밤 장면에서는 그것이 화면의 가장 밝은 곳이라 인상을 지배한다.
| 요소 | `semi` 실사형 | `anime` 일본 애니메이션풍 | `toon` 3D 카툰 |
|---|---|---|---|
| 간판 글자 | 아크릴 빛 상자: 형광등 줄로 고르지 않은 밝기, 가장자리 어둠, 먼지·벌레 자국, 글자 번짐 없음, 밝기 낮게(1.3) | 깨끗한 판, 글자에 부드러운 번짐, 채도 조금 ↑, 밝기 2 | 둥근 판, 진한 외곽 + 흰 띠의 굵은 글자, 번짐 없음, 채도 ↑ |
| 가까운 진열창·실내 | **실제 실내**(선반·물건·탁자·조명 + 유리) — 반사·풍화가 먹는다 | 같은 실제 실내 — 2단 칠·색 마감이 먹는다 | 같은 실제 실내(통통한 형태 가능), 유리 없이 열린 진열창 — 계단 음영·외곽선이 먹는다 |
| 멀리 작은 창(화면 높이 5% 미만) | 그라데이션 + 가구 그림자, 위쪽 어둠 | 같음, 조금 밝게 | 단색 2톤(평평한 색면) |
| 화면·광고판 내용 | 영상·사진 느낌, 주사선·반사 | 정리된 그림, 번짐 | 단순한 색면·굵은 글자 |
도구: `runtime/kit/lit.js` `litKit(ctx, meta.style)` → `sign / signTex / windowMat / windowTex / room / storefront / place` (`scene-contract.md` §5). 표에 없는 요소도 같은 원칙: **형태마다 그리는 법을 바꾸거나, 실제 형태로 만든다.**

## 4. 스타일을 바꾸는 수정 요청
"애니메이션처럼 바꿔 줘" → (가) 내용 뼈대(`content.js`·설계서 §2)는 그대로, (나) 스타일 층(`scene.js` 의 meta.style·카메라·움직임·강조, 설계서 §3, sound.json 의 `layer:"style"` 소리)만 새로 만든다. `revision-guide.md` §스타일 변경.

## 5. 구현 메모(런타임 1.1)
| 기능 | 위치 | 주의 |
|---|---|---|
| toon 변환·외곽선 | `runtime/director.js applyToon()` (build 직후, timeline 전) | 외곽선 메시는 `userData.export=false` — GLB 에 안 들어가고 두께는 `manifest.toonOutline`(build 시점 크기 기준 로컬 두께)로 넘어간다. 등장 애니메이션(scale 0→1)에도 두께가 맞다 |
| 피사계 심도 | `director.js renderDOF()` (BokehPass) | beauty 레이어에만. 흐림량은 Blender 와 같은 렌즈 식(세로 센서 24mm, f-stop). 원근 카메라 전용. 미리보기 흐림은 근사(샘플 수 적음) |
| 직교 카메라 | `director.js` (`meta.camera:'ortho'`, `orthoHeight`, `tl.camera({ height })`) | `style:'iso'` 면 기본 직교. `fov` 트랙은 무시 |
| 형태 다듬기 | `runtime/kit/form.js`(모양 수준, 미리보기 표면·흩뿌림) · `blender/ai3d_form.py`(완전한 표면·흩뿌림) | `form-refinement.md`. 끄기 `--no-form`, 전후 비교 `scripts/form-compare.js` |
| 일본 애니메이션풍 | `runtime/kit/anime.js` + `director.js applyAnime()`(build 직후 재질 변환, 합성: 확산·빛 번짐·색 보정·비네트, 톤매핑 Neutral) | 미리보기·초안. 완성은 Blender(실사 업그레이드 + `blender/ai3d_shinkai.py`). 내보내기 때 2단 칠 → 원래 재질로 되돌림(`director.js animeOriginals`). 풀은 레이어 1(물 반사에서 빠짐) |
| 스타일 헬퍼 | `runtime/kit/style.js` | `STYLES`, `stepped`, `steppedKeys`, `gridPath`, `bounceIn`, `squashMove`, `riseIn` |
| 자막·말풍선 CSS | `runtime/player.css` | `ov-bubble`, `ov-diagram`, `ov-zone`, `cap-toon(-title)`, `cap-mini(-title)`, `cap-iso(-title)` |
| Blender | `ai3d_build.py setup_camera`(ORTHO·DOF), `ai3d_presets.py apply_style`(toon), `ai3d_shinkai.apply`(anime, 렌더 설정 뒤 — 시점·안개·합성을 덮어쓰지 않게) | 외곽선은 복원 모드에도 넣는다(연출의 일부). toon 계단 음영은 EEVEE 전용. 업그레이드 모션 블러 셔터는 스타일별(toon 0.08 · iso 0.15 · miniature 0.25 · semi 0.35) — 3D 카툰 외곽선·도식 선이 빠른 장면에서 뭉개지지 않게 |
