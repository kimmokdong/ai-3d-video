# 스타일 데모 4편 — 옛날과 오늘날의 교통수단 (10초)

같은 **(가) 내용 뼈대**(`_shared/content.js`: 장면 4개·시간·자막·탈것 이동·내용 소리)를 네 가지 **(나) 스타일 연출**로 만든 데모. 스타일 갤러리(`gallery/`)의 원본이다.

| 폴더 | 스타일 | 스타일 층의 핵심 |
|---|---|---|
| `semi/` | 세미리얼 | 강물 높이 낮은 카메라, 느린 따라가기(timedPath), DOF f/1.4, 무게감(감속·정차 흔들림), 재질 근접 |
| `toon/` | 애니메이션풍 | 통통 솟는 마을, 휙 이동·기울임, 찌그러짐, 말풍선, 외곽선·3단 음영 |
| `miniature/` | 미니어처 모형 | 나무 판 위 모형을 내려다보기, DOF f/0.12 틸트시프트, 계단식(8fps) 움직임, 초점 이동 |
| `iso/` | 아이소메트릭 | 직교 카메라 고정 각도, 평행 이동, 칸 단위 이동, 블록 조립, 구역 강조, 도식 이름표 |

형태 다듬기(`references/form-refinement.md`): `content.js` 가 `formKit(ctx, style)` 로 모서리·곡면 분할·비례·받침·재질 레시피·흩뿌림 힌트를 스타일 규칙대로 만든다.
Blender 쪽 결과 — 세미리얼: 풀·자갈 흩뿌림, 나뭇결·판자 틈·짚·균열, 지형 변위 · 미니어처: 플록 덩어리, 두툼한 베벨, 붓 도색 · 애니메이션풍: 미세 디테일 제거(매끈함은 미리보기에서) · 아이소: 같은 폭 베벨.
전후 비교: 각 폴더 `out/form/sheet.png`, 썸네일 판 `out-form-thumbs.png`.

각 폴더: `scene.js`(스타일 층) · `content.js`(공통 복사본) · `director.md`(2층 설계서) · `sound.json` · `out/threejs-preview.mp4` · `out/blender-upgrade_semi.mp4` · `out/sound/`(SOUND.md, CREDITS.txt) · `out/transfer-report.md`.

## 다시 만들기
```
node _shared/sync.js                                   # content.js 복사 + sound.json 생성(내용 소리 + 스타일 소리)
node ../../scripts/new-project.js <스타일> --update-runtime
node ../../scripts/check.js <스타일>
node ../../scripts/render-preview.js <스타일>            # 소리 포함
node ../../scripts/blender-upgrade.js <스타일> --quality semi --samples 64
node ../../scripts/compare.js <스타일>
node ../../scripts/form-compare.js <스타일>               # 형태 다듬기 전후(out/form/)
node ../../scripts/form-compare.js --thumbs .           # 4편 썸네일 판
node ../../scripts/style-gallery.js                    # gallery/ 다시 만들기
```

## 소리 출처
- 음악: Kevin MacLeod "Carefree"·"Wallpaper"(incompetech.com, CC BY 4.0 — 크레딧 필요). `_shared/sound/music_*_excerpt.mp3` = 앞 45초 발췌 + 음량 맞춤(−18 LUFS).
- 탈것·강 소리(`_shared/sound/oar|cart|car|train|river_ambience.wav`): Agent Audio(로컬 Stable Audio 3 Medium)로 이 데모용으로 생성, 음량 맞춤. 번들 효과음에 자연·탈것 소리가 없어서 생성했다. 스킬 `sound/` 에는 넣지 않는다.
- 나머지 효과음: 스킬 번들 CC0(`sound/sfx`).
