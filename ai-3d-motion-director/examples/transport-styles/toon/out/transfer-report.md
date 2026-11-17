# Blender 이전 보고서 — 옛날과 오늘날의 교통수단

- 길이 10초 · 30fps · 300프레임 · 1920×1080
- 비교 프레임: 0.00s, 1.00s, 2.00s, 3.50s, 5.00s, 6.50s, 8.00s, 9.00s, 9.97s

## 결과 요약

| 결과물 | 엔진 | 위치 오차 평균/최대 | 판정 | 영상 타이밍 | 프레임당 렌더 |
|---|---|---|---|---|---|
| Blender 빠른 확인 | EEVEE (GPU) | 2.43 / 18.53 px | 대체로 일치 | 영상 없음 | 0.762s |
| Blender EEVEE 업그레이드 | EEVEE (GPU) | 2.57 / 20.11 px | 차이 큼 | 일치 (300프레임, 10.00s) | 2.749s |

위치 오차 = 중요 오브젝트의 3D 경계상자 중심을 화면에 투영한 위치 차이(1920 기준 px). 6px 이하면 같은 구도로 본다.

## 요소별 이전 결과

| 요소 | 방식 | 결과 |
|---|---|---|
| 형상·계층 (266노드) | GLB | 전부 이전 |
| 오브젝트 움직임 | 프레임별 TRS 베이킹(channels.json) → 키프레임 | 투영 위치로 검증(위 표) |
| 가시성(등장·소멸) | 프레임별 가시성 → hide_render 키 | 불일치 0건 |
| 카메라 위치·방향·화각 | 월드 행렬·FOV 베이킹 → 새 카메라(세로 센서 기준 렌즈) | 투영 위치로 검증 |
| 재질 (85개) | GLB(Principled BSDF) + 값 노드(ai3d_*) 키프레임 | 전부 이전 |
| 조명 | 재생성(태양·스폿·점광, 세기 환산) | sun: DirectionalLight→SUN; sky_fill: 월드 환경광으로 흡수 |
| 화면 글자 8개 | HTML 레이어 합성 | 위치는 Three.js 카메라 기준 — Blender 카메라와 같으므로 일치 |

## 업그레이드 내용

### Blender 빠른 확인
- 노출 자동 보정 -0.111 EV (Three.js 밝기 인상 유지) · 최종 노출 0.63
- 형상: bank_left: outline / bank_right: outline / riverbed: outline / river_water: outline / mountain_far_0: outline / mountain_far_1: outline / mountain_far_2: outline / mountain_far_3: outline / mountain_far_4: outline / road_dirt: outline / paddy: outline / paddy_rice: outline / road_modern: outline / road_bridge_left: outline / lamp_1: outline / lamp_2: outline / lamp_3: outline / lamp_4: outline
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸

### Blender EEVEE 업그레이드
- 노출 자동 보정 -0.094 EV (Three.js 밝기 인상 유지) · 최종 노출 0.64
- 형상: bank_left: outline, role / bank_right: outline, role / riverbed: outline, role / river_water: outline / mountain_far_0: outline / mountain_far_1: outline / mountain_far_2: outline / mountain_far_3: outline / mountain_far_4: outline / road_dirt: outline / paddy: outline / paddy_rice: outline / road_modern: outline / road_bridge_left: outline / lamp_1: outline / lamp_2: outline / lamp_3: outline / lamp_4: outline
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸

## 프레임별 위치 오차(px)

| 오브젝트 | Blender 빠른 확인 | Blender EEVEE 업그레이드 |
|---|---|---|
| bridge | 평균 0.0 · 최대 0.0 · IoU 1.00↑ | 평균 0.0 · 최대 0.0 · IoU 1.00↑ |
| boat | 평균 2.2 · 최대 5.5 · IoU 0.97↑ | 평균 2.2 · 최대 5.5 · IoU 0.97↑ |
| oxcart | 평균 8.5 · 최대 18.5 · IoU 0.91↑ | 평균 9.2 · 최대 20.1 · IoU 0.91↑ |
| car | 평균 4.3 · 최대 10.1 · IoU 0.89↑ | 평균 4.5 · 최대 11.3 · IoU 0.91↑ |
| ktx_1 | 평균 0.0 · 최대 0.0 · IoU 0.98↑ | 평균 0.0 · 최대 0.0 · IoU 0.98↑ |

## 비교 이미지

- Blender 빠른 확인: compare/sheet_upgrade_draft.png
- Blender EEVEE 업그레이드: compare/sheet_upgrade_semi.png
- 최종 영상 비교: compare/sheet_final.png

## 완벽히 같을 수 없는 부분(자동 판정 아님 — 이미지로 확인)

- 재질·조명 표현: Three.js 실시간 PBR 과 Blender(EEVEE)는 그림자 부드러움·반사·굴절 계산이 달라 색감과 대비가 다르다. 업그레이드는 이 차이를 의도적으로 키운다.
- 노출: 기준 프레임 평균 밝기를 맞췄을 뿐, 톤 곡선(Three.js ACES 근사 ↔ Blender ACES 1.3)은 미세하게 다르다.
- 합성 효과의 가림: 효과 레이어는 Three.js 형상으로 가려지므로 Blender 에서 베벨·세분화로 커진 가장자리와 몇 px 어긋날 수 있다.
- 셰이더 기반 효과(onBeforeCompile/ShaderMaterial)는 자동 이전되지 않는다(manifest 경고 참고).

## 직접 확인한 차이

(비교 시트를 열어 보고 out/transfer-notes.md 에 적은 뒤 compare.js 를 다시 실행)
