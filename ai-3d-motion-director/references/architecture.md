# 구조와 기존 스킬과의 관계

## 1. 기존 bangmotion-visual-director 분석 요약
| 구성 | 내용 | 신규 스킬에서 |
|---|---|---|
| 8종 스타일 도감·갤러리·선택 서버 | HTML/CSS/SVG/Three.js 5초 데모, `selection.json` | 3D 스타일 6종(`styles.md`)과 자체 갤러리(`gallery/`) |
| `shared/runtime.js` 재생 계약 `render(t)` 순수 함수, `?t=`, `__demo.seek` | 결정적 재생 | **원리 재사용** → 3D 용 `runtime/director.js`(id 레지스트리·키프레임·베이킹 추가). `window.__demo` 호환 유지 |
| `references/bangmotion-directing-library.md` | bang-motion 원문 기반 연출기법 카드 | **복사 재사용**(수정 없음). 3D 대응표는 `directing-system.md §4` |
| `references/graphic-quality-director.md` | 6분야 품질 시트 + 시각 QA | **체계 재사용** → 세미리얼 3D 전용 `quality-3d.md`, `verification.md` |
| `scripts/lib.js` launchBrowser·startServer·캡처 | playwright-core, Chrome/Edge WebGL | **코드 재사용**(축약 이식) → `scripts/lib.js` |
| `validate-demo.js`·`create-contact-sheet.js`·`render-demo.js` | 검증·시트·MP4 | **확장 신규** → `check.js`(3D 화면 검사 추가)·`render-preview.js` |
| `vendor/three` r170 | 로컬 three.js | **복사** + GLTFExporter·GLTFLoader·RoomEnvironment 추가(npm three@0.170.0) |
| 02 스타일라이즈드 3D notes | 재질 거칠기 차이, 조명 색온도 대비, 그림자 범위 | 품질 기준에 반영 |
기존 스킬 파일은 읽기만 했다. 신규 스킬은 독립 폴더이며 기존 스킬 없이도 실행된다(필요한 것은 복사해 들고 있다).

## 2. 신규 개발
- 대화형 감독: `director-dialogue.md`(판단 8항목, 질문 0~2개 규칙)
- 장면 설계와 동작 도구: `scene-design.md`, `runtime/kit/shape.js`, `runtime/kit/kinematics.js`
- 검사 시점과 투영·가림: `scripts/review.js`, `runtime/kit/visibility.js`
- 연출 설계 시스템: `directing-system.md`(8단계, 3D 구성요소, 신규 연출 원칙)
- 3D 런타임: id 레지스트리, 키프레임 DSL, 절차적 update, 레이어(base/fx/overlay), 미리보기 플레이어, GLB·채널·환경 HDR 내보내기
- kit: 재질 프리셋(Blender 와 이름 공유), 환경, 카메라 경로, 분해·등장, 결정적 입자
- Blender 모듈(`blender/`): 복원·업그레이드·렌더, 노출 자동 보정, 레이어 합성, 비교 보고서
- 연출 라이브러리(`library/`)와 등록 규칙

## 3. 폴더
```
ai-3d-motion-director/
├── SKILL.md
├── references/          대화·연출·계약·품질·검증·수정·이전·라이브러리·설치 문서 + BangMotion 기법(복사)
├── assets/              GLB 보관함·asset.json·preview.png·_src/ 제작기·_tex/ 제작 입력·textures/ 표면 묶음
├── runtime/             director.js · player.js/.css · kit/(ease, materials, env, camera, motion, fx, style, form)
├── sound/               번들 CC0 효과음(sfx/ + manifest) · LICENSES · TOP-PICKS · MUSIC(Mixkit 링크만) — sound-effects 스킬에서 복사
├── gallery/             styles.html · styles.png · 스타일별 미리보기 그림(scripts/style-gallery.js 로 생성)
├── blender/             ai3d_build.py(복원·업그레이드·렌더 진입점) · ai3d_presets.py(재질·월드·소프트박스·장치) · ai3d_form.py(스타일별 형태 다듬기)
├── scripts/             new-project · serve · check · render-preview · export-scene · blender-upgrade · compare · pipeline · install · lib · sound · style-gallery · form-compare
├── templates/project/   index.html · scene.js · director.md(2층) · sound.json
├── library/             README · techniques/ · candidates/
├── examples/phone-teardown/   5초 검증 데모(결과 포함)
├── examples/transport-styles/ 10초 스타일 데모 4편(_shared/content.js 내용 뼈대 공유 + semi/toon/miniature/iso)
└── vendor/three/        three.js r170 (+exporters/loaders/environments)
```
Blender 모듈은 독립 실행된다: `blender -b -P blender/ai3d_build.py -- --project <내보낸 프로젝트>` — 다른 스킬·도구가 `export/` 형식만 맞추면 그대로 쓸 수 있다.

## 4. 프로젝트(영상 1편)
```
<프로젝트>/
├── index.html  scene.js  director.md  sound.json  (+ content.js, runtime/, vendor/)
├── out/        scene.html(기본), check/, threejs-preview.mp4, blender-*.mp4, compare/, transfer-report.md, sound/(mix.wav, SOUND.md, CREDITS.txt, waveform.png, final-*.json)
├── export/     scene.glb, channels.json, manifest.json, environment.hdr, reference/, layers/
└── blender/    scene_<모드>_<품질>.blend, <모드>_<품질>/(frames, summary.json, calib)
```
