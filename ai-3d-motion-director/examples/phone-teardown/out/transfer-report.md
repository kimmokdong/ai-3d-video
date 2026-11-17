# Blender 이전 보고서 — 스마트폰 분해

- 길이 5초 · 30fps · 150프레임 · 1920×1080
- 비교 프레임: 0.00s, 0.60s, 1.20s, 2.30s, 3.40s, 4.20s, 4.97s

## 결과 요약

| 결과물 | 엔진 | 위치 오차 평균/최대 | 판정 | 영상 타이밍 | 프레임당 렌더 |
|---|---|---|---|---|---|
| Blender 복원(빠른) | EEVEE (GPU) | 0 / 0.06 px | 일치 | 영상 없음 | 0.676s |
| Blender Cycles 업그레이드 | Cycles (HIP) | 0 / 0.06 px | 일치 | 일치 (150프레임, 5.00s) | 14.417s |
| Blender EEVEE 업그레이드 | EEVEE (GPU) | 0 / 0.06 px | 일치 | 일치 (150프레임, 5.00s) | 3.531s |

위치 오차 = 중요 오브젝트의 3D 경계상자 중심을 화면에 투영한 위치 차이(1920 기준 px). 6px 이하면 같은 구도로 본다.

## 요소별 이전 결과

| 요소 | 방식 | 결과 |
|---|---|---|
| 형상·계층 (28노드) | GLB | 전부 이전 |
| 오브젝트 움직임 | 프레임별 TRS 베이킹(channels.json) → 키프레임 | 투영 위치로 검증(위 표) |
| 가시성(등장·소멸) | 프레임별 가시성 → hide_render 키 | 불일치 0건 |
| 카메라 위치·방향·화각 | 월드 행렬·FOV 베이킹 → 새 카메라(세로 센서 기준 렌즈) | 투영 위치로 검증 |
| 재질 (13개) | GLB(Principled BSDF) + 값 노드(ai3d_*) 키프레임 | 전부 이전 |
| 조명 | 재생성(태양·스폿·점광, 세기 환산) | key_light: DirectionalLight→SUN (애니메이션: intensity); fill_light: DirectionalLight→SUN; rim_light: SpotLight→SPOT (애니메이션: color, intensity) |
| 효과 board_sparks | Three.js 레이어 합성(add) | Blender 형상으로 가려지는 부분은 Three.js 형상 기준(미세 차이 가능) |
| 화면 글자 5개 | HTML 레이어 합성 | 위치는 Three.js 카메라 기준 — Blender 카메라와 같으므로 일치 |

## 업그레이드 내용

### Blender Cycles 업그레이드
- 노출 자동 보정 -0.028 EV (Three.js 밝기 인상 유지) · 최종 노출 0.71
- 형상: ground: 바닥 / back_glass: material, bevel / battery: bevel / frame: material / display: material / cover_glass: material
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 경로 추적 GI·굴절·OIDN 노이즈 제거, 모션 블러, 블룸

### Blender EEVEE 업그레이드
- 노출 자동 보정 +0.403 EV (Three.js 밝기 인상 유지) · 최종 노출 1.14
- 형상: ground: 바닥 / back_glass: material, bevel / battery: bevel / frame: material / display: material / cover_glass: material
- 재질: 프리셋 기반 미세 거칠기·범프·코팅, 화면 발광 그라데이션, 기판 배선 패턴 등(blender/ai3d_presets.py)
- 조명·공간: 스튜디오 소프트박스 2개, 그라데이션 환경광, 레이트레이싱 반사·Fast GI, 모션 블러, 블룸

## 프레임별 위치 오차(px)

| 오브젝트 | Blender 복원(빠른) | Blender Cycles 업그레이드 | Blender EEVEE 업그레이드 |
|---|---|---|---|
| battery | 평균 0.0 · 최대 0.0 · IoU 0.98↑ | 평균 0.0 · 최대 0.0 · IoU 0.98↑ | 평균 0.0 · 최대 0.0 · IoU 0.98↑ |
| board | 평균 0.0 · 최대 0.1 · IoU 0.99↑ | 평균 0.0 · 최대 0.1 · IoU 0.99↑ | 평균 0.0 · 최대 0.1 · IoU 0.99↑ |
| camera_module | 평균 0.0 · 최대 0.0 · IoU 0.96↑ | 평균 0.0 · 최대 0.0 · IoU 0.96↑ | 평균 0.0 · 최대 0.0 · IoU 0.96↑ |
| display | 평균 0.0 · 최대 0.0 · IoU 0.99↑ | 평균 0.0 · 최대 0.0 · IoU 0.99↑ | 평균 0.0 · 최대 0.0 · IoU 0.99↑ |

## 비교 이미지

- Blender 복원(빠른): compare/sheet_restore_draft.png
- Blender Cycles 업그레이드: compare/sheet_upgrade_real.png
- Blender EEVEE 업그레이드: compare/sheet_upgrade_semi.png
- 최종 영상 비교: compare/sheet_final.png

## 완벽히 같을 수 없는 부분(자동 판정 아님 — 이미지로 확인)

- 재질·조명 표현: Three.js 실시간 PBR 과 Blender(EEVEE/Cycles)는 그림자 부드러움·반사·굴절 계산이 달라 색감과 대비가 다르다. 업그레이드는 이 차이를 의도적으로 키운다.
- 노출: 기준 프레임 평균 밝기를 맞췄을 뿐, 톤 곡선(Three.js ACES 근사 ↔ Blender ACES 1.3)은 미세하게 다르다.
- 합성 효과의 가림: 효과 레이어는 Three.js 형상으로 가려지므로 Blender 에서 베벨·세분화로 커진 가장자리와 몇 px 어긋날 수 있다.
- 셰이더 기반 효과(onBeforeCompile/ShaderMaterial)는 자동 이전되지 않는다(manifest 경고 참고).

## 직접 확인한 차이 (비교 시트를 눈으로 보고 작성)

| 시각 | 요소 | Three.js | Blender | 판단 |
|---|---|---|---|---|
| 0.6–1.2s | 화면 위 하이라이트 | 작은 점광 반사 | Cycles: 환경 패널의 길쭉한 반사 / EEVEE: 둥근 반사 | 업그레이드로 인한 정상 차이. 화면 파랑(내용) 유지 |
| 2.3s | 분리된 덮개 유리 | 거의 투명 | Cycles: 환경 조명 반사로 한쪽이 하얗게 빛남 | 실제 유리의 프레넬 반사. 아래 디스플레이는 계속 보임 — 허용 |
| 2.3s | 바닥의 림 조명 | 부드러운 빛 웅덩이 | 휴대폰 층들의 그림자가 쐐기 모양으로 생김 | 업그레이드 모드가 모든 조명에 그림자를 켜서. 복원 모드에서는 없음 |
| 전체 | 재질 | 균일한 PBR | 프레임 브러시드 금속 반사, 기판 배선 패턴, 뒷판 코팅, 바닥 반사 | 의도한 개선 |
| 전체 | 위치·구도·타이밍·라벨·입자 | — | 동일(투영 오차 ≤0.06px, 150프레임 30fps) | 일치 |

검증 중 발견해 고친 문제: ① 카메라 행렬 1프레임 지연(베이크) ② 환경 조명 누락(+1.7EV) → HDR 이전 ③ 배경 톤매핑 차이 → 역톤매핑 ④ EEVEE 유리 불투명 → 레이트레이스 굴절 ⑤ 업그레이드 소프트박스 반사가 화면을 하얗게 덮음 → 보조광 약화·정반사 제한 ⑥ 프리셋 재적용 때 발광 채널 연결이 끊겨 화면이 하얘짐 → 값 노드 재연결.
