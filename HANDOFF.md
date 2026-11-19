# 이어서 할 일 (2026-11-19 학교 PC에서 정리)

다른 PC에서 이 저장소를 받은 뒤 "HANDOFF.md 읽고 이어서 해 줘"라고 하면 된다.
근거와 자세한 분석은 [REVIEW-2026-11-19.md](REVIEW-2026-11-19.md), 실험별 결과는 `experiments/*/RESULT.md` 에 있다.

## 0. 받은 직후 할 일
```bash
cd ai-3d-motion-director
node scripts/install.js          # 수정된 스킬을 ~/.claude/skills 에 반영
cd scripts && npm install        # node_modules 가 없을 때만
node assets.js verify            # 에셋 보관함 검사(모델 8개·표면 4종, 23.7MB)
```
Blender(4.2+, 5.x 권장), ffmpeg, Chrome 또는 Edge 가 있어야 한다.

## 0.3 최신 (2026-11-20 새벽, 집 PC) — 스타일 사각지대 검사 + 새 에이전트 재검증 + 찾은 문제 반영
- 사용자 지적(rain-neon): 애니풍과 카툰의 가게 안·간판이 똑같다 → 근본 원인 = 형태 처리는 빛을 받는 표면에만 작용, 스스로 빛나는 그림·빛 안 받는 재질·그려 넣은 질감은 그대로 통과.
  스킬: `check.js` 스타일 사각지대 검사(`style_blind.png`), `runtime/kit/lit.js`(실제 실내 `room()`·진열창·형태별 간판·창), 문서 규칙.
- 검증 방법(사용자 지시): 결과물을 손보지 않고 **이전 결과를 모르는 새 에이전트가 스킬만으로 처음부터** → `rain-alley-v2/`(semi·anime·toon 12초, 밤새 렌더: 실사 60분·애니 60분·카툰 80분, 32샘플).
  결과: 실내는 실제 형태, 간판은 형태별. 새로 드러난 문제 4개를 **스킬에 반영(새 에이전트 재검증은 아직 안 함)**:
  1. 그림자 메모리 부족(조명 24개, 512MB) → `ai3d_build.py` 가 그림자 조명 수로 512/1024/2048 자동.
  2. 애니풍 밤이 남색 한 가지 → `ai3d_shinkai.py` 밤 팔레트·빛 번짐 낮춤 + 색 쏠림 자동 경고(`grade_audit`).
  3. 카툰은 Blender 에서 젖은 길이 사라짐 → `ai3d_realism.toon_wet_surfaces()`.
  4. 검사가 약함 → `scripts/style-diff.js`(형태끼리 같은 그림 찾기), anime 하늘 돔 제외, 0% 일 때 그림 시각, `lit.js` 애니풍 창 그림 따로.
  그 밖: 기본 샘플 96 → 32, compare.js 'nullpx' 문구, 스킬 밖 폴더 참조 정리.
- `rain-neon/` 은 사용자 지적 직후 결과물에 직접 손댄 판(`_shared/content.js`)이라 검증 근거로 쓰지 않는다(렌더 안 함).
- **다음**: 같은 주제나 새 주제로 새 에이전트에게 스킬만 주고 처음부터 다시 돌려 위 4개가 실제로 고쳐졌는지 확인.

## 0.4 (2026-11-19 17시) — 사용자 판정: Three.js 2단 칠 anime 는 "3D 카툰 같다" → 신카이식 Blender 경로로 전환
- 레퍼런스: 신카이 계열(사실 묘사 + 애니 색감). 사람 제외 풍경도 "엄청 사실적"이어야 함.
- 시험: `anime-shinkai/`(semi 로 내보냄) + `anime-shinkai/shinkai_look.py`(복원 .blend 위에 촘촘한 실제 풀 12.5만 포기·사진 질감·반사 강·진한 하늘·안개·색감 합성). 1080p 1.6s/프레임.
  실행: `blender -b blender/scene_upgrade_draft.blend -P shinkai_look.py -- --frames 0,240`
- 1차 결과: 풀·하늘·물은 레퍼런스 방향, 아직 CG 같음.
- 2~4차(같은 날 밤): 보관함 나무, 갈대·억새·들꽃, 풀 바람, 먼 숲 = 나무 1,600그루 인스턴스, 구름 녹이기, 강 평면 반사, 농로 끝 수정. 추가 코드 `anime-shinkai/shinkai_extra.py`. 전체 12초 렌더 `anime-shinkai/out/shinkai-full.mp4`. 자세한 내용·남은 차이: [anime-shinkai/RESULT.md](anime-shinkai/RESULT.md). **사용자 판정 대기**.
- 5차(사용자 지적 "나무·풀이 계속 점프", "다리·기차·구름·먼 산이 리얼감 떨어짐"): 원인 = 바람 회전 기준점이 월드 원점(프레임당 나무 최대 4.1m 이동) + 한 화면 안 묘사 밀도 차이.
  **스킬 자체를 보강**: `ai-3d-motion-director/blender/ai3d_realism.py`(뿌리 기준 바람, 인공물 풍화·베벨·닳은 모서리, 창유리, 부피 구름, 능선 산, 튐·단색 재질 검사) + `references/realism.md`, `ai3d_build.py` 업그레이드(semi)에서 자동 적용, `verification.md`·`scene-contract.md`·`SKILL.md` 규칙 추가, `lib.js` 검사 무한 대기 수정.
  장면: 철교를 리벳 트러스(이중 판 부재·거싯·가로보·가새·통로)로, 둑 끝 경사면 + 교대. 카메라 고정 시험 변화량 8.8 → 1.4.
- 6차(사용자 "뒤 산이 솟아오른다"): 원인 = 먼 산을 1~2km 에 둠 → 카메라 옆 이동 90m 동안 앞산·뒷산 시차로 뒷산이 드러남 + 안개 깊이 문턱값의 능선 검은 테두리.
  스킬: `push_far`(실제 거리로, 화면 크기 유지)·`audit_backdrop_parallax`(≤12px)·산줄기 끝 테이퍼, realism.md 규칙. 장면: 산 15/22km, 시차 28→7px, 안개 = 투명 배경 + 환경 패스.
- **2026-11-19 밤 해결(스킬 3갈래 완성 작업)**: `blender/ai3d_shinkai.py`(공용 애니 마감: 하늘·해·풀밭/억새/들꽃·나무 교체·잎 투과·물·합성), `ai3d_build.py` 가 style anime 이면 semi 형태·사실감 보강 뒤 렌더 설정 다음에 apply. `blender-upgrade.js` anime 허용(노출 보정 생략), 런타임 1.3 = anime 내보내기는 원래 재질. 비 오는 장면: `kit/fx.js rain()`, `kit/env.js wetReflector()`, `ai3d_realism.wet_surfaces()`(look.weather 'rain'). 발광 질감 버그 2건(Blender 흰 간판, toon 흰 간판) 수정.
  검증(사용자 지시: 새 주제로): `rain-neon/`(비 오는 골목 → 네온 번화가, `_shared/content.js` + `semi`·`anime`·`toon`, `node rain-neon/_shared/sync.js`).
- (이전 기록) **아직 스킬에 없는 것(다음 작업)**: 신카이식 Blender 마감(`anime-shinkai/shinkai_look.py`·`shinkai_extra.py` — 촘촘한 풀·식생·하늘·색감 합성·붓 질감)은 이 장면 전용 스크립트다. 스킬의 `style: 'anime'` 은 아직 사용자가 거부한 Three.js 2단 칠이고 `blender-upgrade.js` 가 anime 을 막는다.
  → 스킬의 "일본 애니메이션풍" = semi 업그레이드 + 신카이 마감 모듈(`ai3d_shinkai.py` 같은 공용 모듈, 장면 전용 값은 역할 힌트·레이캐스트로)로 바꿔야 완성.
- 정리할 것: Three.js `anime` 2단 칠 스타일 이름/위치(레퍼런스와 다름) — 최종 "일본 애니메이션풍"은 이 Blender 경로로.

## 0.5 (2026-11-19 저녁, 집 PC) — 일본 애니메이션풍을 스킬 스타일로 넣음
- 스킬 방향(사용자): **사실풍 / 3D 카툰 / 일본 애니메이션풍** 3갈래. `toon` 의 사용자 이름은 "3D 카툰"으로 바꿨다(id 그대로).
- 새 스타일 `style: 'anime'` = 형태는 사실 비례, 칠은 그림처럼. `runtime/kit/anime.js`(하늘·구름·풀밭·물·나무·2단 칠), Three.js 완성 전용. 근거·한계: [experiments/exp5-anime-style/RESULT.md](experiments/exp5-anime-style/RESULT.md), 규칙: `references/styles.md` §일본 애니메이션풍.
- 시험 장면: `anime-paper-plane/`(12초, 종이비행기·철교·전철, 소리 포함) — **사용자 확인 대기**.
- 다음 후보: 사용자 피드백 반영 → 풀밭·구름 아랫면·둑 끝 다듬기 → 밤 팔레트·실내 장면 시험 → semi/miniature/iso 회귀 확인.

## 1. 실험 4: 일본 애니메이션풍 — **완료(2026-11-19 집 PC), 사용자 판정 대기**
- 결과: [experiments/exp4-anime/RESULT.md](experiments/exp4-anime/RESULT.md) (Claude 검증), Codex 보고 `NOTES.md`.
- 요약: 지금 toon 과는 썸네일로 확실히 구별되지만 "일본 애니 배경"이 아니라 "파스텔 플랫 일러스트"로 읽힌다. 인상을 바꾼 것은 색 설계(2단 명암·재질별 그림자색·하늘/물 그라데이션)이고, 선·Blender 후처리·Kuwahara 는 영향이 작았다. 색 설계는 Three.js 에서도 가능한 종류라 §C-4(Three.js 쪽) 길이 다시 유력하다(추정, 미시험).
- 사용자가 정할 것: 스타일 후보로 남길지/접을지, 남기면 Three.js toon 에 색 설계를 넣는 쪽으로 갈지.
- 집 PC(RX 6750 XT) 실측: 1080p EEVEE 48샘플 1.29초/프레임(26k 삼각형 장면), Codex 전체 작업 24분.

### (참고) 실험 4 시작 전 기록
- **질문**: 외부 에셋 없이 단순한 코드 도형 + Blender 효과만으로 일본 애니메이션 배경 장면 같은 화면이 나오는가.
- **방법**: 같은 5초 장면(해 질 녘 교외, 둑 위 철길로 전철이 지나감, 사람·동물 없음)을 두 방식으로 만들어 나란히 비교한다.
  - A = 지금의 Three.js 초안(`toon`)
  - B = Blender(EEVEE)로 옮긴 뒤 셀 음영(색이 도는 그림자)·선·배경 처리(하늘 그라데이션·구름 빛 테·대기 원근·붓터치 필터)·후처리(빛 번짐·확산·빛줄기·색 보정·비네트·그레인)를 새로 넣은 것
  - 효과를 하나씩 더한 분해 그림으로 어느 효과가 인상을 가장 크게 바꾸는지 본다.
- **상태**: Codex 에 맡긴 지 몇 분 만에 사용자가 중단했다. `experiments/exp4-anime/` 에는 Blender 기능 조회 파일만 있고 장면·결과물은 없다. 처음부터 다시 시작하면 된다.
- **지시문**: [experiments/exp4-anime/CODEX-PROMPT.md](experiments/exp4-anime/CODEX-PROMPT.md)
  - 학교 PC 기준 경로가 들어 있다(스킬 설치본 `C:\Users\user\.claude\skills\ai-3d-motion-director`, Blender `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`). 다른 PC 에서는 실제 경로로 고친다.
  - "시간 제한" 절은 내장 그래픽(Intel UHD 770)에 맞춘 것이다. 전용 그래픽카드 PC 에서는 영상을 1920×1080 으로 올려도 된다.
- **실행** (실험 폴더에서, 백그라운드로):
  ```bash
  cd experiments/exp4-anime
  codex exec -s workspace-write --skip-git-repo-check - < CODEX-PROMPT.md > codex-out.txt 2>&1
  ```
- **끝나면 Claude 가 할 일**: 기준 프레임 4장·분해 그림·비교 그림을 직접 열어 보고 `experiments/exp4-anime/RESULT.md` 를 쓴다. Codex 의 `NOTES.md` 는 보고일 뿐이므로 수치와 화면을 직접 확인한다.
- **판정 기준**: 썸네일만 봐도 지금 `toon` 과 구별되고 "그림 같다"는 인상이 나오면 스타일로 추가를 검토한다. 아니면 접는다.
- **미리 알려진 걸림돌**
  - 캐릭터는 못 만든다. 인물 없는 풍경·탈것·사물 영상이 된다. "사실풍 콘티에 사람·동물 제외" 규칙을 애니메이션풍에도 적용할지는 사용자가 아직 정하지 않았다.
  - 초안(브라우저)과 완성본(Blender)의 차이가 커진다. "미리보기에서 확정한 그대로 완성된다"는 원칙이 약해진다.
  - 스킬의 Blender 쪽에는 3단 음영과 기본 외곽선만 있다. 후처리·배경 처리는 새로 만들어야 한다.
  - 재검토 보고서 §C-4 는 "전용 셰이더·후처리가 Blender 로 안 넘어가므로 Three.js 최종 전용으로 시작"을 권했다. 이번 실험은 반대로 Blender 쪽에 새 스크립트를 얹는 길을 먼저 본다(사용자 의견). 결과가 나쁘면 Three.js 쪽 길이 남아 있다.

## 2. 오늘 사용자가 정한 방향 (스킬 문서에 반영함)
1. 개선 방향은 **에셋 품질을 올려 더 사실적인 영상**을 만드는 것이다.
2. 사실풍 요청은 **직접 제작이 기본**이다: 코드·Blender 스크립트로 만들고 그 품질을 사실적 에셋 수준으로 올리는 데 집중한다.
3. 외부 모델을 찾거나 사용자가 준 에셋을 쓰는 것은 **사용자가 따로 요청할 때만** 한다. 먼저 제안하지도 않는다.
4. **사실풍 콘티에는 사람·동물을 넣지 않는다.** 사용자가 리깅된 에셋을 준 경우만 예외다.
5. Blender 고품질 단계는 사실풍에서 의미가 있다고 본다. 사실풍 Blender 완성본 테스트는 사용자가 나중에 직접 해 보기로 했다.
6. 변하지 않는 조건: 결정적 t 기반 렌더, 자연어 UX, 승인한 연출 보존, **Cycles 제외**, 기존 프로젝트 호환.

반영 위치: `ai-3d-motion-director/SKILL.md` "2.5 에셋 준비", `ai-3d-motion-director/references/assets.md` §3.

## 3. 업데이트 계획과 진행 상황
재검토 보고서 §F 로드맵 기준. 실험 결과로 순서 판단을 고쳤다: **에셋 제작이 Three.js 화질 개선보다 먼저다.**

| 단계 | 내용 | 상태 |
|---|---|---|
| 0 안전망 | 한글 경로 복사 오류 | 완료(`scripts/lib.js copyDir`) |
| 0 | 에셋·`content.js` 만 바꿔도 다시 내보내기 | 완료(`blender-upgrade.js ensureExport`, 수정 시각 비교) |
| 0 | 못 옮기는 움직임을 보고서 맨 위에 표시, 연속 프레임 비교 | 안 함 |
| 1 Three.js 고화질 출력 | 실험 1 완료. ffmpeg 평균 방식은 채택 안 함(표본 부족·느림) | 브라우저 안 누적 모션블러는 미구현 |
| 2 움직임 | 길 따라 가기 도구, 속도 검사 | 안 함 |
| 3 에셋 | 실험 2·2-2 완료 → 스킬에 통합(보관함 8종, `loadAsset`/`loadSurface`, `scripts/assets.js`) | 완료. `loadGLB` 의 애니메이션 보존은 안 함 |
| 4 형태 다듬기 통합 | 완성 에셋은 다듬기 건너뛰기(`upgrade: { detail: 'none' }`) | 일부 완료. 흩뿌림의 미리보기=최종 일치는 안 함 |
| 5 스타일 체계 개편 | 사실풍 + 3D 카툰 2개 + 옵션(아이소메트릭=시점, 미니어처=느낌) | 안 함 |
| 6 애니메이션풍 실험 | 실험 4 → 실험 5 에서 `anime` 스타일로 스킬에 추가 | 시험 장면 사용자 확인 대기(§0.5) |
| 7 이전 범위·EEVEE 선택 기준 | | 안 함 |
| 8 확대 검증 | 자연·제품·실내·교통·과학 각 1편 | 안 함 |

### 다음 순서 (권장)
1. ~~실험 4 를 끝내고 판정한다(§1).~~ 실험 완료. 사용자 판정만 남음.
2. 보관함 에셋의 Blender 이전을 확인한다: `experiments/exp3-skill-assets/에셋 시험` 을 `blender-upgrade.js --quality draft --frames ref` 로 돌려 잎의 투명 처리와 정점 색(수관 안쪽 어둡게)이 그대로 옮겨지는지 본다. 아직 한 번도 확인하지 않았다.
3. 직접 제작 에셋을 늘린다. 실험 2-2 에서 안 바꿔 다시 눈에 띈 것: 언덕, 역, 가로등, 초가집, 소달구지, 나룻배, 강물. 해 본 적 없는 종류: 자동차, 건물, 가구. 가까이 잡는 장면에서 스크립트 제작물이 버티는지도 미확인.
4. 사실풍 한 편을 처음부터 끝까지(사람·동물 없는 콘티 → 에셋 → 초안 → Blender 완성본) 만들어 본다.
5. 그 뒤에 Three.js 누적 모션블러, 흩뿌림 일치, 스타일 문서 개편, 0단계 남은 항목.

## 4. 오늘 한 일
- 스킬 전체 설계 재검토 → `REVIEW-2026-11-19.md`
- 실험 1(Three.js 모션블러), 실험 2(내려받은 모델·텍스처로 부분 교체), 실험 2-2(Blender 스크립트 제작 에셋으로 수준 통일), 실험 3(스킬 통합 검증)
- 스킬 통합: `assets/`(보관함), `runtime/kit/assets.js`, `scripts/assets.js`, `references/assets.md`, `SKILL.md` 2.5절, 버그 수정 2개
- 연수 도입 영상 초안: `vibe-coding-intro/`(30초, 애니메이션풍, 소리 포함). `out/threejs-preview.mp4`. **사용자 확정 대기 중.** "강사: 현승쌤"을 첫 화면 제목 아래에 둔 것은 AI 가 정한 위치다.

## 5. 확인하지 못한 것 (보고할 때 그대로 유지)
- 모든 영상의 재생 인상과 소리(AI 는 재생·청취 불가, 정지 화면과 수치만 확인).
- 보관함 에셋의 잎 투명 처리·정점 색이 Blender EEVEE 로 그대로 넘어가는지.
- 같은 시드로 에셋을 다시 만들면 같은 파일이 나오는지, 기존 `toon` 데모가 무사한지(Codex 보고만 있음: 오류 0, 연출 경고 20건).
- "화면 높이 15% 이상이면 등급 2"는 실험 한 번에서 나온 어림값이다.
- 뱃사공(`person_boatman`)은 얼굴 없는 마네킹이다. 기존 프로젝트 호환용으로만 남겼다.

## 6. 작업 방식 메모 (학교 PC 의 Claude 메모리는 다른 PC 에 없다)
- 역할: 코딩은 Codex, 계획·지시문·검증은 Claude. Codex 결과는 그대로 믿지 않고 화면과 수치를 직접 확인한다. Codex 가 사용량 한도에 걸리면 Claude 가 직접 하고 한 줄로 알린다.
- Codex CLI 0.160.1: `--full-auto` 옵션이 없다. 기본이 읽기 전용이라 `-s workspace-write --skip-git-repo-check` 가 필요하다. 시작 직후 출력 첫 줄(`model:`, `sandbox:`)을 확인한다. 중단할 때는 `node ...codex.js exec` 와 `codex.exe exec` 프로세스를 직접 끝낸다(WindowsApps 의 Codex 데스크톱 앱은 건드리지 않는다).
- 질문 창에서 답이 비어 "[No preference]"로 오면 "선호 없음"이 아니다. 다시 묻거나 "가정"이라고 밝힌다.
- 이 폴더에서 영상 요청을 받으면 `ai-3d-motion-director` 스킬을 쓴다(bangmotion 아님).
- 저장소 사본에서 `check.js` 를 돌릴 때 `scripts/node_modules` 가 없으면 설치본의 것을 쓴다(`NODE_PATH`).
- 학교 네트워크는 polyhaven.com·raw.githubusercontent.com 이 막혀 있다. 우회하지 않는다. ambientcg.com, github.com 은 된다.
- 실험의 스포츠카(`CarConcept.glb`, Khronos, CC BY 4.0, 로고 포함)는 스킬에도 이 저장소에도 넣지 않았다.

## 7. 저장소에 올리지 않은 것
용량 때문에 실험 폴더는 결과 문서·비교 그림·비교 영상과 코드만 올렸다(`.gitignore` 참고).
빠진 것: 실험 프로젝트의 `runtime/`·`vendor/`·`out/`·`assets/`, 비교용이 아닌 개별 영상. 필요하면 각 `RESULT.md` 의 절차로 다시 만들 수 있다.
