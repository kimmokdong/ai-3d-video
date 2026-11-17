# Blender 이전 보고서 — 무인도 주변 환경

- 길이 40초 · 30fps · 1200프레임 · 1920×1080
- 비교 프레임: 0.00s, 2.50s, 5.00s, 8.00s, 11.00s, 14.00s, 17.00s, 20.77s, 24.50s, 27.27s, 30.00s, 32.00s, 34.00s, 37.00s, 39.97s

## 결과 요약

| 결과물 | 엔진 | 위치 오차 평균/최대 | 판정 | 영상 타이밍 | 프레임당 렌더 |
|---|---|---|---|---|---|
| Blender 복원(빠른) | EEVEE (GPU) | 0 / 0 px | 확인 필요 | 영상 없음 | 2.589s |
| Blender EEVEE 업그레이드 | EEVEE (GPU) | 0 / 0.01 px | 일치 | 일치 (1200프레임, 40.00s) | 6.982s |

위치 오차 = 중요 오브젝트의 3D 경계상자 중심을 화면에 투영한 위치 차이(1920 기준 px). 6px 이하면 같은 구도로 본다.

## 요소별 이전 결과

| 요소 | 방식 | 결과 |
|---|---|---|
| 형상·계층 (344노드) | GLB | 전부 이전 |
| 오브젝트 움직임 | 프레임별 TRS 베이킹(channels.json) → 키프레임 | 투영 위치로 검증(위 표) |
| 가시성(등장·소멸) | 프레임별 가시성 → hide_render 키 | 불일치 26건 |
| 카메라 위치·방향·화각 | 월드 행렬·FOV 베이킹 → 새 카메라(세로 센서 기준 렌즈) | 투영 위치로 검증 |
| 재질 (21개) | GLB(Principled BSDF) + 값 노드(ai3d_*) 키프레임 | 전부 이전 |
| 조명 | 재생성(태양·스폿·점광, 세기 환산) | sun: DirectionalLight→SUN (애니메이션: pos) |
| 경고 | - | ocean: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | river: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | cave_tunnel: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | ferns_0: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | ferns_1: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | ferns_2: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | ferns_3: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_0: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_1: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_2: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_3: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_4: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_5: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_6: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_7: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |
| 경고 | - | field_grass_8: 커스텀 셰이더(onBeforeCompile/ShaderMaterial)는 GLB 로 이전되지 않습니다. upgrade.material 프리셋 또는 합성으로 처리하세요. |

## 업그레이드 내용

### Blender EEVEE 업그레이드
- 노출 자동 보정 +0.129 EV (Three.js 밝기 인상 유지) · 최종 노출 -0.13
- 형상: island: material, role / ocean: 물결 재현(지오메트리 노드, 같은 식) / ocean: material, role, waves / river: 흐름 재현(텍스처 1개) / river: material, role, flow / cave_tunnel: material, role / cave_cliff: material, role / palms_0_0: material / palms_0_1: material / palms_0_2: material / palms_0_3: material / palms_0_4: material / palms_0_5: material / palms_0_6: material / palms_0_7: material / palms_0_8: material / palms_0_9: material / palms_0_10: material / palms_0_11: material / palms_0_12: material / palms_1_0: material / palms_1_1: material / palms_1_2: material / palms_1_3: material / palms_1_4: material / palms_1_5: material / palms_1_6: material / palms_1_7: material / palms_1_8: material / palms_1_9: material / palms_2_0: material / palms_2_1: material / palms_2_2: material / palms_2_3: material / palms_2_4: material / palms_2_5: material / palms_2_6: material / palms_2_7: material / palms_2_8: material / palms_2_9: material / palms_2_10: material / jungle_trees_0_0: material / jungle_trees_0_1: material / jungle_trees_0_2: material / jungle_trees_0_3: material / jungle_trees_0_4: material / jungle_trees_0_5: material / jungle_trees_0_6: material / jungle_trees_0_7: material / jungle_trees_0_8: material / jungle_trees_0_9: material / jungle_trees_0_10: material / jungle_trees_0_11: material / jungle_trees_1_0: material / jungle_trees_1_1: material / jungle_trees_1_2: material / jungle_trees_1_3: material / jungle_trees_1_4: material / jungle_trees_1_5: material / jungle_trees_1_6: material / jungle_trees_1_7: material / jungle_trees_1_8: material / jungle_trees_1_9: material / jungle_trees_1_10: material / jungle_trees_2_0: material / jungle_trees_2_1: material / jungle_trees_2_2: material / jungle_trees_2_3: material / jungle_trees_2_4: material / jungle_trees_2_5: material / jungle_trees_2_6: material / jungle_trees_2_7: material / jungle_trees_2_8: material / jungle_trees_2_9: material / jungle_trees_2_10: material / jungle_trees_3_0: material / jungle_trees_3_1: material / jungle_trees_3_2: material / jungle_trees_3_3: material / jungle_trees_3_4: material / jungle_trees_3_5: material / jungle_trees_3_6: material / jungle_trees_3_7: material / jungle_trees_3_8: material / jungle_trees_3_9: material / jungle_trees_4_0: material / jungle_trees_4_1: material / jungle_trees_4_2: material / jungle_trees_4_3: material / jungle_trees_4_4: material / jungle_trees_4_5: material / jungle_trees_4_6: material / jungle_trees_4_7: material / jungle_trees_4_8: material / jungle_trees_4_9: material / jungle_trees_4_10: material / understory_0_0: material / understory_0_1: material / understory_0_2: material / understory_0_3: material / understory_0_4: material / understory_0_5: material / understory_0_6: material / understory_0_7: material / understory_0_8: material / understory_0_9: material / understory_0_10: material / understory_1_0: material / understory_1_1: material / understory_1_2: material / understory_1_3: material / understory_1_4: material / understory_1_5: material / understory_1_6: material / understory_1_7: material / understory_1_8: material / understory_1_9: material / understory_1_10: material / understory_2_0: material / understory_2_1: material / understory_2_2: material / understory_2_3: material / understory_2_4: material / understory_2_5: material / understory_2_6: material / understory_2_7: material / understory_2_8: material / understory_2_9: material / understory_2_10: material / understory_2_11: material / ferns_0: material / ferns_1: material / ferns_2: material / ferns_3: material / field_grass_0: material / field_grass_1: material / field_grass_2: material / field_grass_3: material / field_grass_4: material / field_grass_5: material / field_grass_6: material / field_grass_7: material / field_grass_8: material / field_trees_0: material / field_trees_1: material / shrubs_0_0: material / shrubs_0_1: material / shrubs_0_2: material / shrubs_0_3: material / shrubs_1_0: material / shrubs_1_1: material / shrubs_1_2: material / shrubs_1_3: material / shrubs_1_4: material / rocks_0_0: material / rocks_0_1: material / rocks_0_2: material / rocks_0_3: material / rocks_0_4: material / rocks_0_5: material / rocks_0_6: material / rocks_0_7: material / rocks_0_8: material / rocks_0_9: material / rocks_1_0: material / rocks_1_1: material / rocks_1_2: material / rocks_1_3: material / rocks_1_4: material / rocks_1_5: material / rocks_1_6: material / rocks_1_7: material / rocks_1_8: material / rocks_1_9: material / rocks_2_0: material / rocks_2_1: material / rocks_2_2: material / rocks_2_3: material / rocks_2_4: material / rocks_2_5: material / rocks_2_6: material / rocks_2_7: material / rocks_2_8: material / rocks_3_0: material / rocks_3_1: material / rocks_3_2: material / rocks_3_3: material / rocks_3_4: material / rocks_3_5: material / rocks_3_6: material / rocks_3_7: material / cave_rock_0: material / cave_rock_1: material / cave_rock_2: material / palm_hero_00_trunk: material / palm_hero_00_crown: material / palm_hero_01_trunk: material / palm_hero_01_crown: material / palm_hero_02_trunk: material / palm_hero_02_crown: material / palm_hero_03_trunk: material / palm_hero_03_crown: material / palm_hero_04_trunk: material / palm_hero_04_crown: material / palm_hero_05_trunk: material / palm_hero_05_crown: material / palm_hero_06_trunk: material / palm_hero_06_crown: material / palm_hero_07_trunk: material / palm_hero_07_crown: material / palm_hero_08_trunk: material / palm_hero_08_crown: material / palm_hero_09_trunk: material / palm_hero_09_crown: material / palm_hero_10_trunk: material / palm_hero_10_crown: material / palm_hero_11_trunk: material / palm_hero_11_crown: material / palm_hero_12_trunk: material / palm_hero_12_crown: material / palm_hero_13_trunk: material / palm_hero_13_crown: material / palm_hero_14_trunk: material / palm_hero_14_crown: material / palm_hero_15_trunk: material / palm_hero_15_crown: material / driftwood: material / crate: material, bevel
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸

## 프레임별 위치 오차(px)

| 오브젝트 | Blender 복원(빠른) | Blender EEVEE 업그레이드 |
|---|---|---|
| island | 평균 0.0 · 최대 0.0 · IoU 1.00↑ | 평균 0.0 · 최대 0.0 · IoU 1.00↑ |
| cave_cliff | 평균 0.0 · 최대 0.0 · IoU 1.00↑ | 평균 0.0 · 최대 0.0 · IoU 1.00↑ |

## 비교 이미지

- Blender 복원(빠른): compare/sheet_restore_draft.png
- Blender EEVEE 업그레이드: compare/sheet_upgrade_semi.png

## 완벽히 같을 수 없는 부분(자동 판정 아님 — 이미지로 확인)

- 재질·조명 표현: Three.js 실시간 PBR 과 Blender(EEVEE)는 그림자 부드러움·반사·굴절 계산이 달라 색감과 대비가 다르다. 업그레이드는 이 차이를 의도적으로 키운다.
- 노출: 기준 프레임 평균 밝기를 맞췄을 뿐, 톤 곡선(Three.js ACES 근사 ↔ Blender ACES 1.3)은 미세하게 다르다.
- 합성 효과의 가림: 효과 레이어는 Three.js 형상으로 가려지므로 Blender 에서 베벨·세분화로 커진 가장자리와 몇 px 어긋날 수 있다.
- 셰이더 기반 효과(onBeforeCompile/ShaderMaterial)는 자동 이전되지 않는다(manifest 경고 참고).

비교 시트(sheet_upgrade_semi.png, 15프레임)와 최종 MP4 프레임(1·15·26.7·38.3초)을 직접 열어 확인한 내용.

**연출 보존 — 확인됨**
- 15개 비교 시점 모두 구도·카메라 위치·장면 순서가 Three.js 원본과 같다(투영 오차 최대 0.01px, 가시성 불일치 0).
- 최종 MP4: 1920×1080, 30fps, 1200프레임, 40.00초. 원본과 타이밍 일치.

**업그레이드로 좋아진 점(의도한 차이)**
- 바다: 섬·야자수가 수면에 비친다(0~5초). 얕은 물은 맑고 깊은 곳은 짙다.
- 강: 바닥이 비치는 투명한 물과 물결 반사(17~30초). 흐름 방향은 원본과 같다(하류 쪽).
- 동굴: 원본은 입구가 거의 검은 구멍인데, 업그레이드는 실제 간접광으로 안쪽 벽의 굴곡이 보이고 수면에 빛이 비친다(24.5~30초).
- 들판·해변: 카메라 이동에 따른 모션 블러로 움직임이 부드럽다.

**완벽히 옮겨지지 않은 것**
- 풀·고사리 바람 흔들림: Three.js 정점 셰이더라 Blender 로 넘어가지 않아 정지 상태다. 들판 장면(11~17초)에서 원본은 풀이 살짝 흔들리지만 업그레이드는 멈춰 있다. 모션 블러 때문에 눈에 띄지는 않는다.
- 동굴 안쪽 어둡게 하기(envFade 셰이더): 옮기지 않았다. 대신 Blender 의 실제 간접광 계산이 동굴 안을 자연스럽게 어둡게 한다(원본보다 약간 밝다).
- 안개: 추가하지 않았다. 확인한 프레임에서 원본과 차이가 거의 없다.
- 들판 풀 색: 업그레이드 쪽이 약간 더 짙은 초록이다(조명 계산 차이). 내용 전달에는 영향 없음.

**참고**
- "Blender 복원(빠른)" 의 가시성 불일치 26건은 예전에 7프레임만 뽑은 빠른 확인본을 지금의 15프레임 기준과 비교해서 생긴 것(없는 프레임을 '안 보임'으로 셈)이다. 그 7프레임의 위치 오차는 0px 이고, 최종 결과물과는 관계없다.
- 렌더 시간: 프레임당 평균 6.98초, 전체 2시간 21분(이 PC, EEVEE GPU).
