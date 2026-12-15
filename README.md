# 3D 영상 작업 폴더

| 폴더 | 내용 |
|---|---|
| `ai-3d-motion-director/` | **AI 3D 영상감독 스킬** 본체. [장면 설계와 제작](ai-3d-motion-director/references/scene-design.md) · [스타일 6종](ai-3d-motion-director/gallery/styles.html) · 핵심 순간·가림 검사. 데모 `examples/phone-teardown`, `examples/transport-styles/<semi·toon·miniature·iso>` 결과 포함 |
| `deserted-island/` | 무인도 주변 환경 40초 영상 프로젝트. Three.js 장면(`scene.js`), 연출 설계서(`director.md`), Blender EEVEE 완성본(`out/blender-upgrade_semi.mp4`), 비교 보고서(`out/transfer-report.md`) |

## AI 3D 영상감독 1.8

[스타일별 제작 안내](ai-3d-motion-director/references/styles.md)와 [완성도 검수 방법](ai-3d-motion-director/references/quality-review.md)을 참고하세요. 여섯 스타일별 질문으로 원본과 움직임을 확인하고 수정 전후를 같은 시각에 비교합니다. HTML은 오프라인에서 한 바퀴 재생한 뒤 최종 검수합니다. 점수는 제작자의 관찰 근거가 있어야 집계됩니다.

## 다른 PC 에서 이어서 작업하기

```bash
git clone https://github.com/kimmokdong/ai-3d-video.git "3d video"
cd "3d video/ai-3d-motion-director/scripts"
npm install
cd ..
node scripts/install.js           # Claude Code에 설치
# Codex에 설치하려면 node scripts/install.js --codex
```

단일 HTML 제작은 Node 20+와 Chrome 또는 Edge가 필요합니다. 소리 믹스와 MP4는 ffmpeg, 고품질 MP4는 Blender 4.2+도 사용합니다. 자세한 것은 `ai-3d-motion-director/references/setup.md`.

미리보기: `node ai-3d-motion-director/scripts/serve.js deserted-island --open`

## 저장소에 없는 것(다시 만들 수 있음)
- `node_modules/` — `npm install` 로 설치
- Blender 렌더 중간 프레임(`blender/*/frames/`), 기준 프레임 개별 이미지(`out/check/t*.png`) — 렌더하면 다시 생긴다. 완성 영상·비교 시트는 들어 있다.
- 참고용 BangMotion 스킬 원본 — https://github.com/kimmokdong/bangmotion-visual-director

## 다음 할 일(2026-11-18 기준)
- 형태 다듬기(디테일)가 Three.js 미리보기에도 자동으로 들어가게 할지 결정: 지금은 scene.js 에서 `runtime/kit/form.js` 를 직접 불러야 적용되고, Blender 변환에서는 자동으로 켜진다. 무인도 `scene.js` 는 아직 이 도구를 쓰지 않는다.
- 소리가 들어간 스타일 데모 MP4 를 실제로 들어 보고 확인.
