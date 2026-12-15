---
name: ai-3d-motion-director
description: 사용자가 말한 장면을 설계하고 실제 3D 공간과 움직임으로 구현하는 AI 3D 영상감독. 별칭 "3D영상". 입체 애니메이션, 공간 탐험, 구조·과정 시각화, 감상·홍보 영상, 기존 3D 영상 수정, 실사(포토리얼)부터 애니메이션까지 실시간 3D 단일 HTML 제작에 쓴다. 요청 시 빠른 MP4 또는 Blender EEVEE 고품질 MP4를 출력한다. "영상 만들어 줘"처럼 모호할 때는 공간·구조·카메라 이동이 중요하면 이 스킬을 고르고 선택을 알린다. 사용자가 "모션그래픽" 별칭이나 평면 HTML 영상을 지정하면 bangmotion-visual-director를 우선한다. 게임·웹페이지·슬라이드 제작은 제외한다.
---

# AI 3D 영상감독

사용자가 보여 주고 싶은 **순간과 경험**을 기준으로 기획하고 제작한다. 평소 말로 진행 상황을 전하고 전문 용어나 기술 선택을 요구하지 않는다. 이 문서에서 `<스킬>`은 이 파일의 폴더다. 예제는 기술 참고용이다. 소재가 달라지면 공간·형태·동작·시점을 새로 설계한다.

## 1. 요청에 맞춰 시작점 선택

- 신규 제작은 [대화 규칙](references/director-dialogue.md)에 따라 소재, 목적, 관객, 핵심 메시지, 길이, 구성, 시각 방향, 설명 방식을 판단한다. 답이 결과를 크게 바꾸는 경우에만 일상어로 0~2개를 한 번에 묻는다. 맡기겠다고 하면 가정을 한 줄로 밝히고 진행한다.
- 기존 영상 수정은 먼저 `director.md`와 [수정 지침](references/revision-guide.md)을 읽고 요청이 가리키는 대상·시각·변경 범위를 찾는다. 확정한 나머지 요소를 보존한다. 소리만 바꾸면 소리만 다시 만든다.
- 출력·화질만 요청하면 기존 장면과 연출을 유지하고 필요한 검증·출력 단계로 바로 간다. 기획·분석만 요청하면 그 범위에서 마친다.
- **스타일과 출력은 따로 정한다.** “실사처럼”, “촬영한 느낌”, “포토리얼”은 `photoreal`이다. 출력 지정이 없으면 **더블클릭으로 보는 단일 HTML**이 기본이다. 사실감·고화질·영상이라는 단어만으로 MP4나 Blender를 실행하지 않는다. 명시된 형식과 기존 프로젝트의 확정 사항을 우선한다.
- 준비물은 [설정](references/setup.md) 참고. Node 20+, Chrome 또는 Edge가 필요하다. 소리 믹스와 MP4에는 ffmpeg, Blender 출력에는 Blender 4.2+도 필요하다. scripts 폴더에 playwright-core나 es-module-lexer가 없으면 그 폴더에서 `npm ci`. 사용 불가능한 단계와 가능한 결과물을 알린다.

## 2. 원하는 장면을 눈으로 판정할 수 있게 설계

[장면 설계와 제작](references/scene-design.md)에 따라 요청에서 **반드시 보일 것, 변하는 것, 유지할 것**을 분리한다. 가장 중요한 변화의 전후가 관객에게 어떻게 다르게 보여야 하는지 먼저 정한다. 정적인 풍경·추상 장면에는 억지로 주인공이나 사건을 넣지 않는다.

1. [연출 설계](references/directing-system.md)를 참고해 `director.md`에 내용과 연출을 나눠 적는다. 내용에는 요청 근거·장면·시간·핵심 동작·글자·내용 소리를, 연출에는 공간·카메라·스타일·강조·전환을 담는다. 사용자에게는 흐름과 길이만 짧게 요약한다.
2. [스타일](references/styles.md)에서 실사 · 세미리얼 · 일본 애니메이션풍 · 3D 카툰 · 미니어처 · 아이소메트릭 중 고른다. 실사는 장면별 실제 크기와 렌즈, 재질·반사, 광원과 노출, 관성·접촉, 거리 표현을 설계한다. 소재가 무엇이든 같은 기준을 쓴다. 선택을 도울 때 `gallery/styles.png`와 추천 이유를 보여 준다. 스타일만 바꿀 때 장면의 내용과 출력은 유지한다.
3. [에셋](references/assets.md)과 [형태 다듬기](references/form-refinement.md)를 참고한다. 보관함과 직접 제작이 기본이다. 외부 모델 검색이나 사용자 제공 모델 사용은 따로 요청했을 때만 한다. 사실풍에서 사람·동물은 사용자가 리깅된 에셋을 준비한 경우에만 넣는다. 그 제약이 요청의 핵심과 충돌하면 제작 전에 알린다.
4. 공간을 이해해야 하면 연속 이동, 시간·시점·규모를 뛰어넘어야 하면 매치 컷이나 동작 연결을 고려한다. 원테이크 등 명시한 조건을 우선한다. 관객이 놓치면 안 되는 시각과 확인할 내용을 `meta.beats`에 옮긴다.

## 3. 실제 3D 장면 제작

```bash
node <스킬>/scripts/new-project.js <프로젝트> --title "제목" --duration 20 --style <스타일ID>
node <스킬>/scripts/assets.js list
```

[장면 코드 계약](references/scene-contract.md)에 따라 `scene.js`를 작성한다. 오브젝트·조명·효과·글자에 고유 id를 부여한다. 내용과 스타일이 독립적으로 수정되게 공통 시점·위치·소리는 같은 상수에서 가져온다. 모든 시각은 초 단위이고, `renderAt(t)`는 순서와 무관하게 같은 화면을 내야 한다. 무작위는 생성 시 `ctx.rng`로 정하고 프레임마다 누적하지 않는다.

- 먼저 가장 위험한 구간의 실루엣·구도·전후 동작을 실제 3D로 시험한다. 필요하면 `check.js <프로젝트> --times 0,1.2,1.5` 형태로 해당 구간부터 본다. 주요 대상이 읽히면 표면·조명·환경 반응을 보강한다.
- [형상과 동작 도구](references/scene-design.md)에서 단면 연결, 경로 압출, 진행 방향 정렬, 비행, 감쇠와 파동 등 필요한 원리를 조합한다. 도구로 표현되지 않는 대상은 구조를 분석해 직접 구현한다. [화질 기준](references/quality-3d.md)과 [사실감](references/realism.md)은 장면에 맞는 항목만 적용한다.
- [소리](references/sound-guide.md)는 기본으로 음악·효과음을 넣는다. 무음 요청을 존중한다. `sound.json`의 내용·스타일 큐와 출처·라이선스를 남기고 `node <스킬>/scripts/sound.js <프로젝트>`로 믹스한다. 내레이션은 대본과 실제 음성 파일 준비 상태를 구분한다.
- 검증된 [연출 카드](references/library-guide.md)와 [참고 기법](references/bangmotion-directing-library.md)은 선택적으로 활용한다. 사용자가 승인한 재사용 가능한 기법만 공용 라이브러리에 등록한다. 다른 스킬을 변경하지 않는다.

## 4. 검사하고 수정

```bash
node <스킬>/scripts/check.js <프로젝트>
node <스킬>/scripts/serve.js <프로젝트> --open
```

`out/check/report.json`과 `sheet.png`를 열고 [검증 절차](references/verification.md)를 따른다. 요청의 각 핵심 순간을 실제 화면과 대조한다. 움직임은 전후 프레임으로, 화면 전체 연출은 전체 구도로 확인한다. 대상 중심의 측정과 실제 가림·의미 전달을 구분한다. 미측정 항목을 통과로 세지 않는다. 스타일 사각지대 경고는 `style_blind.png`를 보고 원인을 고친다. 여러 스타일을 만들면 `scripts/style-diff.js`로 쌍을 검사하고 같은 시각의 그림을 직접 비교한다.

기술 오류와 핵심 누락을 먼저 해결한다. 시각 수정은 최대 3회, 같은 방식이 두 번 실패하면 접근을 바꾼다. 검증한 장면과 남은 한계를 기록한다. 미리보기 주소와 장면 번호·시간, Space 재생, 1~9 이동, M 음소거를 안내한다. 수정할 때 해당 부분과 앞뒤 장면을 재검사하고 변경 이력을 남긴다.

## 5. 출력과 인계

| 선택 | 검사 후 실행 | 전달 |
|---|---|---|
| HTML 기본, 웹 재생, HTML만 | `node <스킬>/scripts/export-html.js <프로젝트>` | `out/scene.html` 한 파일 |
| 빠른 MP4, 편집·업로드용 동영상 | `node <스킬>/scripts/render-preview.js <프로젝트>` | `out/threejs-preview.mp4` |
| Blender 고품질 MP4 | [Blender 이전](references/blender-transfer.md)에 따라 아래 순서로 진행 | `out/blender-upgrade_semi.mp4`와 비교 결과 |

[HTML 제작 지침](references/html-output.md)에 따라 로컬 리소스, 소리, 출처를 포함하고 실제 파일로 검증한다. HTML과 빠른 MP4는 Three.js 장면을 그대로 쓴다. 일본 애니메이션풍도 선택한 형식에서 마친다. `pipeline.js <프로젝트>`는 검사와 HTML을 한 번에 실행한다. 별도 출력은 `--output mp4` 또는 `--output blender`로 선택한다.

### Blender 출력을 선택한 경우만

EEVEE가 장면을 옮겨 받아 각 프레임을 계산한다. 맞춤 셰이더·입자·글자·유리 등의 이전 경고를 보고 대체 재질이나 레이어 합성을 정한다. 승인한 카메라, 동작, 구도와 길이를 보존한다. 고품질 전체 렌더 전에 기준 프레임을 직접 확인한다. `--quality semi`는 EEVEE 품질 옵션이며 스타일 ID와 독립적이다.

```bash
node <스킬>/scripts/blender-upgrade.js <프로젝트> --quality draft --frames ref --re-export
node <스킬>/scripts/compare.js <프로젝트> --tags upgrade_draft
node <스킬>/scripts/blender-upgrade.js <프로젝트> --quality semi
node <스킬>/scripts/compare.js <프로젝트> --tags upgrade_semi
```

저비용 조정은 최대 2회, 전체 렌더는 1회가 기본이다. 비교 차이는 `out/transfer-notes.md`에 남긴다. 모든 출력에서 실제 전달 파일만 링크하고 핵심 순간, 조작, 소리, 근사 표현과 검증하지 못한 부분을 간결하게 알린다.
