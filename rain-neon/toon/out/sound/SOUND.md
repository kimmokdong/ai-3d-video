# 소리 보고서

- 설명 방식: 음악·효과음만 · 길이 12초
- 믹스(mix.wav): -16.2 LUFS, 실제 피크 -4.9 dBFS, 모노 -16.2 LUFS / -4.9 dBFS (목표 -16 LUFS, 피크 -4 dBFS 이하)
- 최종 MP4 측정은 render-preview.js / blender-upgrade.js 가 out/sound/final-*.json 에 남긴다

## 효과음 큐

| # | 시각 | 실제 시작 | 길이 | 종류 | 설명 | 소리 | 음량 |
|---|---|---|---|---|---|---|---|
| 0 | 2s | 2s | 1.2s | neon | 골목 '호프' 간판이 지직거림 | sound/neon_buzz.wav | -16dB |
| 1 | 5.95s | 5.95s | 0.8s | neon | 간판 두 번째 지직거림 | sound/neon_buzz.wav | -18dB |
| 2 | 8.3s | 8.3s | 3.6s | vehicle | 택시가 젖은 길을 지나감 | sound/car_wet_pass.wav | -7dB |

## 사용한 소리·라이선스

| 역할 | 소리 | 출처 | 라이선스 |
|---|---|---|---|
| 음악 | 밤 신스 패드(생성) — Agent Audio · Stable Audio 3 Medium | local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 환경음 | rain_alley.wav | Agent Audio · Stable Audio 3 Medium, local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 환경음 | street_rain_wide.wav | Agent Audio · Stable Audio 3 Medium, local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 효과음 | neon_buzz.wav | Agent Audio · Stable Audio 3 Medium, local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |
| 효과음 | car_wet_pass.wav | Agent Audio · Stable Audio 3 Medium, local generation 2026-11-19 | AI 생성(이 PC). 공개 전 Stable Audio 3 이용 약관 확인 필요 |

## 헤드폰으로 확인할 5개 시각

AI 는 소리를 들을 수 없다. 아래 시각은 숫자로만 확인했으므로 사람이 들어 보고 판단한다.

- 8.30초 — 택시가 젖은 길을 지나감 (car_wet_pass.wav, -7dB, 3.6s)
- 2.00초 — 골목 '호프' 간판이 지직거림 (neon_buzz.wav, -16dB, 1.2s)
- 5.95초 — 간판 두 번째 지직거림 (neon_buzz.wav, -18dB, 0.8s)
