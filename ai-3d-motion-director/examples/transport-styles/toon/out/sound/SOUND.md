# 소리 보고서

- 설명 방식: 음악·효과음만 · 길이 10초
- 믹스(mix.wav): -16.2 LUFS, 실제 피크 -4.9 dBFS, 모노 -16.2 LUFS / -4.9 dBFS (목표 -16 LUFS, 피크 -4 dBFS 이하)
- 최종 MP4 측정은 render-preview.js / blender-upgrade.js 가 out/sound/final-*.json 에 남긴다

## 효과음 큐

| # | 시각 | 실제 시작 | 길이 | 종류 | 설명 | 소리 | 음량 |
|---|---|---|---|---|---|---|---|
| 0 | 0.15s | 0.15s | 0.243s | appear | 마을이 통통 세워짐 1 | sfx:pop/fs-447910-plop.ogg | -10dB |
| 1 | 0.5s | 0.5s | 0.116s | appear | 마을이 통통 세워짐 2 | sfx:kit/pop.ogg | -10dB |
| 2 | 0.9s | 0.9s | 0.243s | appear | 마을이 통통 세워짐 3 | sfx:pop/fs-447910-plop.ogg | -10dB |
| 3 | 1.3s | 1.3s | 0.116s | appear | 마을이 통통 세워짐 4 | sfx:kit/pop.ogg | -10dB |
| 4 | 1.8s | 1.8s | 0.211s | appear | 배·소달구지 등장 | sfx:pop/fs-824189-pop-in-sfx.ogg | -9dB |
| 5 | 2.05s | 2.05s | 2.6s | oar | 나룻배 노 젓는 물소리 | ../_shared/sound/oar.wav | -3dB |
| 6 | 2.3s | 2.3s | 2.6s | cart | 소달구지 바퀴 삐걱 | ../_shared/sound/cart.wav | -5dB |
| 7 | 2.35s | 2.35s | 0.262s | appear | 말풍선 "영차" | sfx:pop/fs-258269-mouth-pop.ogg | -9dB |
| 8 | 3.4s | 3.333s | 0.426s | scene_cut | 휙 이동(소달구지로) | sfx:kit/whoosh.ogg | -11dB |
| 9 | 3.65s | 3.65s | 0.262s | appear | 말풍선 "음매" | sfx:pop/fs-258269-mouth-pop.ogg | -9dB |
| 10 | 4.95s | 4.883s | 0.426s | scene_cut | 휙 이동(다리로) | sfx:kit/whoosh.ogg | -11dB |
| 11 | 5.15s | 5.15s | 2.4s | car | 자동차가 다리를 지나감 | ../_shared/sound/car.wav | -3dB |
| 12 | 5.35s | 5.35s | 0.262s | appear | 말풍선 "부릉" | sfx:pop/fs-258269-mouth-pop.ogg | -9dB |
| 13 | 5.45s | 5.45s | 2.5s | train | KTX 도착 | ../_shared/sound/train.wav | -2dB |
| 14 | 6.4s | 6.333s | 0.426s | scene_cut | 휙 이동(KTX로) | sfx:kit/whoosh.ogg | -11dB |
| 15 | 6.55s | 6.55s | 0.262s | appear | 말풍선 "슝" | sfx:pop/fs-258269-mouth-pop.ogg | -9dB |
| 16 | 8.2s | 8.2s | 0.695s | success | 정리 문장 등장 | sfx:ding/fs-571513-soft-notifications-bell-ding-d.ogg | -12dB |

## 사용한 소리·라이선스

| 역할 | 소리 | 출처 | 라이선스 |
|---|---|---|---|
| 음악 | Carefree — Kevin MacLeod | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3 | CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) |
| 환경음 | 강물·새소리 환경음 — Agent Audio(Stable Audio 3 Medium) 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 데모 안에서만 사용, 스킬에 번들하지 않음 |
| 효과음 | fs-447910-plop.ogg — Breviceps via Freesound (CC0; credit optional) | https://freesound.org/people/Breviceps/sounds/447910/ | CC0 1.0 |
| 효과음 | POP SFX Neutral — ethernel0 | https://freesound.org/people/ethernel0/sounds/776016/ | CC0 1.0 |
| 효과음 | fs-824189-pop-in-sfx.ogg — Sadiquecat via Freesound (CC0; credit optional) | https://freesound.org/people/Sadiquecat/sounds/824189/ | CC0 1.0 |
| 효과음 | 노 젓는 소리 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 데모 안에서만 사용 |
| 효과음 | 달구지 바퀴 소리 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 데모 안에서만 사용 |
| 효과음 | fs-258269-mouth-pop.ogg — jcallison via Freesound (CC0; credit optional) | https://freesound.org/people/jcallison/sounds/258269/ | CC0 1.0 |
| 효과음 | Whoosh — qubodup | https://freesound.org/people/qubodup/sounds/60013/ | CC0 1.0 |
| 효과음 | 자동차 지나가는 소리 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 데모 안에서만 사용 |
| 효과음 | 고속열차 소리 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 데모 안에서만 사용 |
| 효과음 | fs-571513-soft-notifications-bell-ding-d.ogg — LegitCheese via Freesound (CC0; credit optional) | https://freesound.org/people/LegitCheese/sounds/571513/ | CC0 1.0 |

## 헤드폰으로 확인할 5개 시각

AI 는 소리를 들을 수 없다. 아래 시각은 숫자로만 확인했으므로 사람이 들어 보고 판단한다.

- 5.45초 — KTX 도착 (train.wav, -2dB, 2.5s)
- 2.05초 — 나룻배 노 젓는 물소리 (oar.wav, -3dB, 2.6s)
- 5.15초 — 자동차가 다리를 지나감 (car.wav, -3dB, 2.4s)
- 2.30초 — 소달구지 바퀴 삐걱 (cart.wav, -5dB, 2.6s)
- 2.35초 — 말풍선 "영차" (fs-258269-mouth-pop.ogg, -9dB, 0.262s)
