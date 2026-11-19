# Blender 이전 보고서 — 비 오는 골목 끝, 네온 거리

- 길이 12초 · 30fps · 360프레임 · 1920×1080
- 비교 프레임: 0.00s, 1.50s, 3.00s, 4.77s, 6.50s, 8.00s, 9.50s, 10.77s, 11.97s

## 결과 요약

| 결과물 | 엔진 | 위치 오차 평균/최대 | 판정 | 영상 타이밍 | 프레임당 렌더 |
|---|---|---|---|---|---|
| Blender 빠른 확인 | EEVEE (GPU) | - / - px | 측정 불가 | 영상 없음 | 5.162s |
| Blender EEVEE 업그레이드 | EEVEE (GPU) | - / - px | 측정 불가 | 일치 (360프레임, 12.00s) | 9.997s |

위치 오차 = 중요 오브젝트의 3D 경계상자 중심을 화면에 투영한 위치 차이(1920 기준 px). 6px 이하면 같은 구도로 본다.

## 요소별 이전 결과

| 요소 | 방식 | 결과 |
|---|---|---|
| 형상·계층 (247노드) | GLB | 전부 이전 |
| 오브젝트 움직임 | 프레임별 TRS 베이킹(channels.json) → 키프레임 | 투영 위치로 검증(위 표) |
| 가시성(등장·소멸) | 프레임별 가시성 → hide_render 키 | 불일치 0건 |
| 카메라 위치·방향·화각 | 월드 행렬·FOV 베이킹 → 새 카메라(세로 센서 기준 렌즈) | 투영 위치로 검증 |
| 재질 (170개) | GLB(Principled BSDF) + 값 노드(ai3d_*) 키프레임 | 누락 anime_sky |
| 조명 | 재생성(태양·스폿·점광, 세기 환산) | near_shop_light: PointLight→POINT; near_sign_light_0: PointLight→POINT; near_sign_light_1: PointLight→POINT; near_sign_light_2: PointLight→POINT; kitchen_room_light: PointLight→POINT; door_lamp_light: PointLight→POINT; alley_bar_light: PointLight→POINT (애니메이션: intensity); bld_2_shop_light: PointLight→POINT; bld_3_shop_light: PointLight→POINT; billboard_light: PointLight→POINT; bld_4_shop_light: PointLight→POINT; bld_5_shop_light: PointLight→POINT; bld_7_shop_light: PointLight→POINT; sign_glow_0: PointLight→POINT; sign_glow_1: PointLight→POINT; sign_glow_2: PointLight→POINT; sign_glow_3: PointLight→POINT; sign_glow_4: PointLight→POINT; pocha_light: PointLight→POINT; neon_left_light: PointLight→POINT; street_lamp_a_light: PointLight→POINT; street_lamp_b_light: PointLight→POINT; taxi_headlight_light: PointLight→POINT (애니메이션: pos); anime_sun: DirectionalLight→SUN (애니메이션: pos); anime_skylight: 월드 환경광으로 흡수 |
| 효과 rain | Three.js 레이어 합성(add) | Blender 형상으로 가려지는 부분은 Three.js 형상 기준(미세 차이 가능) |
| 화면 글자 2개 | HTML 레이어 합성 | 위치는 Three.js 카메라 기준 — Blender 카메라와 같으므로 일치 |

## 업그레이드 내용

### Blender 빠른 확인
- 노출 자동 보정 +0 EV (Three.js 밝기 인상 유지) · 최종 노출 0.35
- 형상: alley_floor: role, outline / street_road: role, outline / sidewalk_near: role, outline / sidewalk_far: role, outline / curbs: role, outline / road_marks: outline, role / alley_wall_left: role / alley_wall_right: role / alley_end_wall: role / near_left_block: role / near_right_block: role / closed_shutter: role / near_shop: role / near_storefront: role / near_shop_sign: outline / near_sign_0: role / near_sign_1: role / near_sign_2: role / drain_pipes: role / ac_units: role / ac_grills: role / dumpster: role / trash_bags: role / crates: role / umbrella: role / back_door: role / door_step: role / kitchen_room: role / door_lamp: role / alley_bar_sign: role / overhead_cables: role, outline / bld_1: role / bld_1_shutter: role / bld_1_sign_0: role / bld_1_roof: role / bld_2: role / bld_2_shop: role / bld_2_storefront: role / bld_2_shop_sign: outline / bld_2_sign_0: role / bld_2_roof: role / bld_3: role / bld_3_shop: role / bld_3_storefront: role / bld_3_shop_sign: outline / bld_3_sign_0: role / led_billboard: role / bld_3_roof: role / bld_4: role / bld_4_shop: role / bld_4_storefront: role / bld_4_shop_sign: outline / bld_4_sign_0: role / bld_4_sign_1: role / bld_4_roof: role / bld_5: role / bld_5_shop: role / bld_5_storefront: role / bld_5_shop_sign: outline / bld_5_sign_0: role / bld_5_roof: role / bld_6: role / bld_6_shutter: role / bld_6_sign_0: role / bld_6_roof: role / bld_7: role / bld_7_shop: role / bld_7_storefront: role / bld_7_shop_sign: outline / bld_7_sign_0: role / bld_7_roof: role / bld_8: role / bld_8_shutter: role / bld_8_sign_0: role / bld_8_roof: role / far_windows_dark: role, outline / far_windows_warm: outline / far_windows_cool: outline / far_windows_blinds: outline / far_windows_tv: outline / far_window_frames: role / sign_pocha: role / neon_tube_left: outline / street_lamp_a: role / street_lamp_b: role / skyline_towers: role / skyline_windows_warm: outline / skyline_windows_cool: outline / far_row_sign_1: outline / far_row_sign_2: outline / far_row_sign_6: outline / far_row_sign_7: outline / far_row_sign_11: outline / far_row_sign_12: outline / far_row_sign_13: outline / far_row_sign_17: outline / far_row_blocks: role / far_row_windows_warm: outline / far_row_windows_cool: outline / taxi: role / anime_sky: outline, role
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸

### Blender EEVEE 업그레이드
- 노출 자동 보정 +0 EV (Three.js 밝기 인상 유지) · 최종 노출 0.35
- 형상: alley_floor: role, outline / street_road: role, outline / sidewalk_near: role, outline / sidewalk_far: role, outline / curbs: role, outline / road_marks: outline, role / alley_wall_left: role / alley_wall_right: role / alley_end_wall: role / near_left_block: role / near_right_block: role / closed_shutter: role / near_shop: role / near_storefront: role / near_shop_sign: outline / near_sign_0: role / near_sign_1: role / near_sign_2: role / drain_pipes: role / ac_units: role / ac_grills: role / dumpster: role / trash_bags: role / crates: role / umbrella: role / back_door: role / door_step: role / kitchen_room: role / door_lamp: role / alley_bar_sign: role / overhead_cables: role, outline / bld_1: role / bld_1_shutter: role / bld_1_sign_0: role / bld_1_roof: role / bld_2: role / bld_2_shop: role / bld_2_storefront: role / bld_2_shop_sign: outline / bld_2_sign_0: role / bld_2_roof: role / bld_3: role / bld_3_shop: role / bld_3_storefront: role / bld_3_shop_sign: outline / bld_3_sign_0: role / led_billboard: role / bld_3_roof: role / bld_4: role / bld_4_shop: role / bld_4_storefront: role / bld_4_shop_sign: outline / bld_4_sign_0: role / bld_4_sign_1: role / bld_4_roof: role / bld_5: role / bld_5_shop: role / bld_5_storefront: role / bld_5_shop_sign: outline / bld_5_sign_0: role / bld_5_roof: role / bld_6: role / bld_6_shutter: role / bld_6_sign_0: role / bld_6_roof: role / bld_7: role / bld_7_shop: role / bld_7_storefront: role / bld_7_shop_sign: outline / bld_7_sign_0: role / bld_7_roof: role / bld_8: role / bld_8_shutter: role / bld_8_sign_0: role / bld_8_roof: role / far_windows_dark: role, outline / far_windows_warm: outline / far_windows_cool: outline / far_windows_blinds: outline / far_windows_tv: outline / far_window_frames: role / sign_pocha: role / neon_tube_left: outline / street_lamp_a: role / street_lamp_b: role / skyline_towers: role / skyline_windows_warm: outline / skyline_windows_cool: outline / far_row_sign_1: outline / far_row_sign_2: outline / far_row_sign_6: outline / far_row_sign_7: outline / far_row_sign_11: outline / far_row_sign_12: outline / far_row_sign_13: outline / far_row_sign_17: outline / far_row_blocks: role / far_row_windows_warm: outline / far_row_windows_cool: outline / taxi: role / anime_sky: outline, role
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸

## 프레임별 위치 오차(px)

| 오브젝트 | Blender 빠른 확인 | Blender EEVEE 업그레이드 |
|---|---|---|

## 비교 이미지

- Blender 빠른 확인: compare/sheet_upgrade_draft.png
- Blender EEVEE 업그레이드: compare/sheet_upgrade_semi.png

## 완벽히 같을 수 없는 부분(자동 판정 아님 — 이미지로 확인)

- 재질·조명 표현: Three.js 실시간 PBR 과 Blender(EEVEE)는 그림자 부드러움·반사·굴절 계산이 달라 색감과 대비가 다르다. 업그레이드는 이 차이를 의도적으로 키운다.
- 노출: 기준 프레임 평균 밝기를 맞췄을 뿐, 톤 곡선(Three.js ACES 근사 ↔ Blender ACES 1.3)은 미세하게 다르다.
- 합성 효과의 가림: 효과 레이어는 Three.js 형상으로 가려지므로 Blender 에서 베벨·세분화로 커진 가장자리와 몇 px 어긋날 수 있다.
- 셰이더 기반 효과(onBeforeCompile/ShaderMaterial)는 자동 이전되지 않는다(manifest 경고 참고).

## 직접 확인한 차이

(비교 시트를 열어 보고 out/transfer-notes.md 에 적은 뒤 compare.js 를 다시 실행)
