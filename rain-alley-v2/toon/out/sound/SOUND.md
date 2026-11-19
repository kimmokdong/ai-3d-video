# 소리 보고서

- 설명 방식: 음악·효과음만 · 길이 12초
- 믹스(mix.wav): -16.2 LUFS, 실제 피크 -4.9 dBFS, 모노 -16.2 LUFS / -4.9 dBFS (목표 -16 LUFS, 피크 -4 dBFS 이하)
- 최종 MP4 측정은 render-preview.js / blender-upgrade.js 가 out/sound/final-*.json 에 남긴다

## 효과음 큐

| # | 시각 | 실제 시작 | 길이 | 종류 | 설명 | 소리 | 음량 |
|---|---|---|---|---|---|---|---|
| 0 | 1.15s | 1.15s | 1.4s | neon | 골목 BAR 간판 지직 | ../_shared/sound/neon_buzz.wav | -9dB |
| 1 | 1.2s | 1.2s | 0.262s | appear | 말풍선 "지직…" | sfx:pop/fs-258269-mouth-pop.ogg | -12dB |
| 2 | 5s | 5s | 3.6s | car | 빈 택시가 젖은 길을 지나감 | ../_shared/sound/car_wet_pass.wav | -3dB |
| 3 | 5.3s | 5.3s | 0.262s | appear | 말풍선 "촤악~" | sfx:pop/fs-258269-mouth-pop.ogg | -12dB |
| 4 | 6.6s | 6.533s | 0.426s | scene_cut | 골목 밖으로 휙 | sfx:kit/whoosh.ogg | -14dB |
| 5 | 7.4s | 7.4s | 0.116s | reveal | 번화가 짠 | sfx:kit/pop.ogg | -12dB |

## 사용한 소리·라이선스

| 역할 | 소리 | 출처 | 라이선스 |
|---|---|---|---|
| 음악 | 비 오는 밤 신스 패드 — Agent Audio(Stable Audio 3 Medium) 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 프로젝트 안에서만 |
| 환경음 | 골목의 비·물받이 소리 — Agent Audio(Stable Audio 3 Medium) 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 프로젝트 안에서만 |
| 환경음 | 빗속 번화가 먼 소음 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 프로젝트 안에서만 |
| 효과음 | 네온 지직 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 프로젝트 안에서만 |
| 효과음 | fs-258269-mouth-pop.ogg — jcallison via Freesound (CC0; credit optional) | https://freesound.org/people/jcallison/sounds/258269/ | CC0 1.0 |
| 효과음 | 젖은 길 차 지나감 — Agent Audio 생성 | AI 생성(이 프로젝트용) | AI 생성 — 이 프로젝트 안에서만 |
| 효과음 | Whoosh — qubodup | https://freesound.org/people/qubodup/sounds/60013/ | CC0 1.0 |
| 효과음 | POP SFX Neutral — ethernel0 | https://freesound.org/people/ethernel0/sounds/776016/ | CC0 1.0 |

## 헤드폰으로 확인할 5개 시각

AI 는 소리를 들을 수 없다. 아래 시각은 숫자로만 확인했으므로 사람이 들어 보고 판단한다.

- 5.00초 — 빈 택시가 젖은 길을 지나감 (car_wet_pass.wav, -3dB, 3.6s)
- 1.15초 — 골목 BAR 간판 지직 (neon_buzz.wav, -9dB, 1.4s)
- 1.20초 — 말풍선 "지직…" (fs-258269-mouth-pop.ogg, -12dB, 0.262s)
- 5.30초 — 말풍선 "촤악~" (fs-258269-mouth-pop.ogg, -12dB, 0.262s)
- 7.40초 — 번화가 짠 (pop.ogg, -12dB, 0.116s)
