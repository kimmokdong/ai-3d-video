# 소리 보고서

- 설명 방식: 음악·효과음만 · 길이 12초
- 믹스(mix.wav): -16 LUFS, 실제 피크 -4.9 dBFS, 모노 -16 LUFS / -4.9 dBFS (목표 -16 LUFS, 피크 -4 dBFS 이하)
- 최종 MP4 측정은 render-preview.js / blender-upgrade.js 가 out/sound/final-*.json 에 남긴다

## 효과음 큐

| # | 시각 | 실제 시작 | 길이 | 종류 | 설명 | 소리 | 음량 |
|---|---|---|---|---|---|---|---|
| 0 | 0.3s | 0.233s | 0.282s | movement | 종이비행기가 바람을 가르며 지나감 | sfx:whoosh/fs-683101-quick-woosh.ogg | -24dB |
| 1 | 4.2s | 4.2s | 7.8s | train | 멀리 전철 소리(둑 → 철교에서 커짐) | sound/train_bridge.wav | -9dB |
| 2 | 7.6s | 7.533s | 1s | movement | 비행기가 강 위로 떠오름 | sfx:whoosh/fs-169867-swoosh.ogg | -26dB |

## 사용한 소리·라이선스

| 역할 | 소리 | 출처 | 라이선스 |
|---|---|---|---|
| 음악 | 잔잔한 피아노(생성) — Agent Audio · Stable Audio 3 Medium | local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 환경음 | field_wind.wav | Agent Audio · Stable Audio 3 Medium, local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 효과음 | fs-683101-quick-woosh.ogg — florianreichelt via Freesound (CC0; credit optional) | https://freesound.org/people/florianreichelt/sounds/683101/ | CC0 1.0 |
| 효과음 | train_bridge.wav | Agent Audio · Stable Audio 3 Medium, local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 효과음 | fs-169867-swoosh.ogg — Halgrimm via Freesound (CC0; credit optional) | https://freesound.org/people/Halgrimm/sounds/169867/ | CC0 1.0 |

## 헤드폰으로 확인할 5개 시각

AI 는 소리를 들을 수 없다. 아래 시각은 숫자로만 확인했으므로 사람이 들어 보고 판단한다.

- 4.20초 — 멀리 전철 소리(둑 → 철교에서 커짐) (train_bridge.wav, -9dB, 7.8s)
- 0.30초 — 종이비행기가 바람을 가르며 지나감 (fs-683101-quick-woosh.ogg, -24dB, 0.282s)
- 7.60초 — 비행기가 강 위로 떠오름 (fs-169867-swoosh.ogg, -26dB, 1s)
