# Blender 이전·그래픽 업그레이드

출력이 Blender 고품질 MP4일 때 적용한다. 실사 `photoreal`은 AgX와 실사 재질·형태 보강을 쓴다. 세로 센서 높이와 화각을 넘겨 초점거리를 복원한다. `--quality semi`는 EEVEE 품질 단계다. HTML 전용 효과는 GLB로 옮길 수 있는지 확인하고 불일치는 비교 시트에 남긴다.

위치: Three.js 미리보기는 **초안**(`render-preview.js` 로 그대로 영상으로 쓸 수 있다), Blender EEVEE 렌더는 **고품질 완성본**이다. 사용자가 더 높은 품질을 원할 때만 이 단계를 한다. Cycles 렌더는 이 스킬에서 쓰지 않는다.
원칙: **연출은 유지하고 그래픽만 올린다.** 길이·장면 순서·카메라 경로·구도·움직임·타이밍·전환·보이는 내용은 그대로, 재질·조명·그림자·반사·굴절·대기·렌더 품질만 바꾼다.
모든 요소가 자동으로 완벽히 옮겨진다고 가정하지 않는다. 옮긴 뒤 반드시 `compare.js` 로 확인한다.

## 1. 흐름 (`scripts/blender-upgrade.js`)
```
scene.js ─export-scene.js─▶ export/
   scene.glb        형상·재질·계층 (t=0, 조명·카메라·합성 효과 제외)
   channels.json    프레임별: 노드 TRS·가시성, 재질 값, 카메라 월드행렬·FOV·초점, 조명 위치·방향·색·세기, 중요 오브젝트 투영
   manifest.json    오브젝트 id·역할·upgrade 힌트·효과 이전 방식·경고·기준 프레임
   environment.hdr  반사 환경(RoomEnvironment 등)을 Blender 좌표 등장방형 HDR 로 구운 것
   reference/       비교 기준 프레임(base = 효과·글자 제외, beauty = 전부)
   layers/          fx-add(검은 배경, 가산) · fx-alpha(투명) · overlay(글자, 투명) PNG 시퀀스
        │
        ▼  blender -b -P blender/ai3d_build.py
   GLB 가져오기 → 채널을 키프레임으로 → 재질 값 노드 → (업그레이드) 프리셋·형상 힌트 → 새 카메라 → 조명 재생성 → HDR 월드 → 렌더 설정
        │  노출 자동 보정: 25% 해상도 3프레임을 렌더해 Three.js 기준 프레임 평균 밝기와 맞춤(±2EV)
        ▼
   blender/<모드>_<품질>/frames/*.png  +  blender/scene_<모드>_<품질>.blend(텍스처 포함)
        │  ffmpeg: Blender 프레임 + fx-add(가산) + fx-alpha + overlay
        ▼
   out/blender-<모드>_<품질>.mp4      ─compare.js─▶ out/transfer-report.md, out/compare/*.png
```
모드: `restore`(Three.js 모습 그대로 — 이전 정확도 검증용) / `upgrade`(기본).

## 2. 변환 규칙
| 항목 | 규칙 |
|---|---|
| 좌표계 | Three.js Y-up → Blender Z-up. 위치 (x,y,z)→(x,−z,y), 쿼터니언 (w,x,y,z)→(w,x,−z,y), 스케일 (x,y,z)→(x,z,y). glTF 가져오기와 같은 규칙이라 계층(부모 기준 로컬 TRS)을 그대로 쓴다 |
| 시간축 | 프레임 i = 시각 i/fps. Blender `frame_start=0`, `frame_end=frames−1`, 같은 fps. 매 프레임 키(선형 보간) — 이징·절차적 움직임이 모두 그대로 |
| 오브젝트 대응 | id = GLB 노드 이름 = Blender 오브젝트 이름(그래서 id 규칙이 엄격하다) |
| 가시성 | 조상까지 반영한 실효 가시성 → `hide_render` 계단 키 |
| 회전 연속성 | 쿼터니언 부호를 프레임 간 내적으로 맞춘다(뒤집힘 방지) |
| 카메라 | 새 카메라. 월드행렬 M_b = R_x(90°)·M_three (카메라는 두 프로그램 모두 −Z 를 본다). 세로 센서 24mm 기준 렌즈 = 12/tan(fov/2). 초점거리 = focus 트랙 또는 카메라–target 거리. 카메라 기울임(up 벡터)도 행렬에 들어 있어 그대로 넘어간다 |
| 직교 카메라 | `channels.camera.type='ortho'` → Blender `ORTHO`, `ortho_scale` = Three 의 보이는 세로 높이(`orthoHeight`, 애니메이션 키). sensor_fit VERTICAL 이라 세로 기준이 같다. 검증: 아이소 데모 투영 오차 평균 0.72px·최대 5.48px |
| 피사계 심도 | `meta.dof.fstop` → `dof.use_dof`, `aperture_fstop` 같은 값, 초점 거리 = focus 채널. 복원·업그레이드 모두(연출의 일부). 미리보기 흐림은 같은 렌즈 식의 근사 |
| 스타일 toon | 외곽선: Three 의 껍질 두께(`manifest.toonOutline`, build 시점 로컬 단위) → Solidify(뒤집은 법선, 바깥으로) + 잉크 재질(뒷면 투명). 계단 음영: 흰 Diffuse → Shader to RGB → 밝기/(해 세기/π) → 상수 램프(0.43/0.725/1.0) × 기본색 → Emission |
| 재질 | glTF → Principled BSDF. 바뀌는 값(색·발광색·발광세기·불투명도·거칠기·금속성·투과)은 값 노드 `ai3d_<속성>` 을 BSDF 에 연결해 키프레임 |
| 투명 | opacity<1 → EEVEE `BLENDED`(애니메이션) / `DITHERED`. 투과(transmission) → 레이트레이스 굴절 + SLAB 두께 |
| 반사 환경 | `environment.hdr` 을 월드 조명으로(카메라에는 배경색). 세기 = `scene.environmentIntensity` |
| 야외 하늘(`kit/env.js` `sky()`) | 같은 하늘을 `environment.hdr` 로 굽고 카메라도 그 HDR 을 본다(`look.skyCamera`, 세기 1, 배경 역톤매핑 안 함). `gain`·`saturation` 은 보이는 하늘·반사·HDR 에 똑같이 들어간다 |
| 정점 애니메이션(바다 물결 등 `update` 에서 형상 변경) | 채널로 넘어가지 않는다(형상은 t=0 고정). `upgrade.role:'water'` + `waves` 힌트로 Blender 에서 재현해야 한다 |
| 배경색 | Three.js 는 배경을 톤매핑 없이 칠한다 → Blender 카메라 배경에 역톤매핑 값을 넣어 같은 sRGB 가 나오게. 밝은 원색(한 채널 > 0.92)은 비율을 유지한 채 낮춰 색상이 틀어지지 않게 한다(조금 어두워짐) |
| 톤매핑·노출 | ACES 1.3 + log2(1/0.6) EV(Three.js ACESFilmic 의 노출 배율) + 자동 보정값 |

### 조명 환산 (데모로 보정, `ai3d_build.py` 상단 상수)
| Three.js | Blender | 환산 |
|---|---|---|
| DirectionalLight (intensity) | Sun (strength W/m²) | ×1.0 (둘 다 조도 단위) |
| PointLight / SpotLight (cd) | Point / Spot (W) | ×4π. Spot 크기 = 2×angle, blend = (cos(a(1−p))−cos a)/(1−cos a) |
| RectAreaLight | Area | 크기 그대로, 세기 ×1 (검증 안 됨 — 쓰면 compare 로 확인) |
| Ambient/HemisphereLight | 월드 조명 세기에 합산 | 근사 |
| castShadow | 복원 모드는 그대로, 업그레이드는 기본 켜짐. 개별 조명의 등록 옵션 `upgrade:{shadow:false}`로 끌 수 있다. |
복원 모드 검증 결과(스마트폰 데모): 투영 위치 오차 최대 0.06px, 자동 노출 보정 +0.4EV 이내.

## 3. GLB 로 넘어가지 않는 것과 처리
| 요소 | 처리 |
|---|---|
| 입자·스프라이트·셰이더 효과 (`ctx.fx` 기본) | **합성**: Three.js 로 그 효과만 렌더(다른 물체는 깊이만 쓰는 가림막) → Blender 프레임 위에 가산/알파 합성. 같은 카메라라 위치가 맞는다 |
| HTML 글자(`ctx.overlay`) | 투명 PNG 레이어 합성 |
| onBeforeCompile / ShaderMaterial | 자동 이전 안 됨(manifest 경고). 프리셋 재질로 대체하거나 그 오브젝트를 `ctx.fx` 합성으로 |
| clippingPlanes 단면 | 이전 안 됨 → 단면을 형상으로 미리 자를 것 |
| scene.fog | 아직 자동 반영 안 됨(Blender 월드 볼륨 수동). 야외 수평선 안개는 하늘 지평선 색에 맞춰 둔다 |
| 레이어 합성의 가림 | Three.js 형상 기준이라 Blender 에서 베벨·세분화로 커진 가장자리와 몇 px 어긋날 수 있다 |

## 4. 업그레이드 내용(`blender/ai3d_presets.py`)
- 재질 프리셋(이름 = `kit/materials.js`): 금속 이방성·미세 범프·거칠기 편차, 유리 굴절, 무광 유리 뒷판(`glass-back`) 코팅, 기판(`pcb`) 배선 패턴, 화면(`screen`) 유리 코팅 + 발광 그라데이션, 암석·흙 색 편차와 범프, 피부·조직 표면하 산란 등. 프리셋이 없는 재질도 거칠기 편차(플라스틱 장난감 느낌 제거).
- 형상 힌트: `bevel`(각진 모서리 베벨), `subdivide`(세분화), `role: 'ground'`(스튜디오 바닥 질감, `shadowOnly` 면 그림자 받이).
- **일본 애니메이션풍**(`style:'anime'`): 형태 다듬기·사실감 보강은 실사형(semi)과 똑같이 하고, 렌더 설정 뒤에 `blender/ai3d_shinkai.py apply()` 가 하늘·해·풀밭·억새·들꽃·나무 교체·잎 빛 투과·물·합성(안개 → 빛 번짐 → 색 나눔 → 채도 → 붓 질감 → 비네트, 보기 변환 Standard)을 한다(`styles.md` §일본 애니메이션풍 역할 표). 복원 모드는 안 된다.
- **형태 다듬기**(`blender/ai3d_form.py`, `references/form-refinement.md`): 업그레이드 모드에서 스타일 처리 직전에 실행. 스타일다운 표면·미세 디테일(세미리얼 = 결·균열·긁힘·틈의 때, 미니어처 = 붓 도색·플록·레진, 애니메이션풍·아이소 = 미세 디테일 제거), 형상(베벨·지형 실제 변위 — 아래로만, 애니메이션풍 곡면은 미리보기에서 이미 매끈하게 만들어 Blender 세분화 없음), 흩뿌림(Three 의 `upgrade.scatter` 힌트로 Geometry Nodes 인스턴스를 보이는 땅에만 촘촘히, 변위된 표면에 레이캐스트로 붙임). 미리보기 노멀맵은 내보내지 않고 레시피 이름만 넘어온다. 끄기 `--no-form`, 전후 비교 `scripts/form-compare.js`. 렌더 시간 ×0.9~1.3(데모 4편·스마트폰 데모 실측, `form-refinement.md` §7).
- 공간: 스튜디오 환경이면 보조 소프트박스 2개(확산 위주 — 정반사를 0.15 로 줄여 화면·유리를 덮지 않게), 부드러운 그림자, EEVEE 레이트레이싱·Fast GI, 모션블러 0.35, 약한 블룸.
- **실패 사례(검증에서 발견)**: 소프트박스가 강하면 그 반사가 발광 화면을 하얗게 덮어 "화면이 켜진다"는 내용이 사라졌다 → 보조광은 약하게, 정반사 제한. 업그레이드 후 핵심 내용이 보이는지 반드시 시트로 확인.

## 5. 품질 선택(AI 가 제안)
| 선택 | 엔진 | 언제 | 참고 속도(1080p, RX 6750 XT·Ryzen 5 5600, 스마트폰 데모) |
|---|---|---|---|
| 고품질 완성본 `--quality semi` | EEVEE | 기본. 초안보다 높은 품질이 필요할 때 | 약 3.5초/프레임 → 5초 영상 약 9분 |
| 빠른 확인 `--quality draft --frames ref` | EEVEE 저샘플 | 이전 확인, 조정 반복 | 0.6초/프레임 |

- 렌더 시간 실측(개발 PC, RX 6750 XT): 스마트폰 데모 약 3.5초/프레임, 무인도 데모(1080p, 오브젝트 약 3만 개) 평균 약 7초/프레임(장면마다 5.6~8초) → 40초 영상 약 2시간 20분. 장면이 크고 복잡할수록 길어진다.
- 비 오는 밤 도시(rain-alley-v2, 2026-11-20, 조명 24개·비·젖은 길, 12초 360프레임): 기본 샘플 32 에서 실사형 9.9초·애니풍 10.0초·3D 카툰 13.2초/프레임 → 각 60~80분. 예전 기본값 96 샘플은 30초/프레임이 넘어 32 로 내렸다(품질 차이는 눈에 띄지 않음). 더 매끈하게 하려면 `--samples 64`.
- 세 형태를 모두 만들 때는 Blender 본 렌더를 하나씩 차례로 돌린다(그래픽 카드 하나를 같이 쓰므로. 검증 때도 차례로 돌려 약 3시간 20분). 예상 시간은 세 편을 더해서 알린다.
- 제안 방법: 길이(초)×fps×초/프레임으로 예상 시간을 계산해 함께 알린다. 시간이 부담되면 초안 영상(`out/threejs-preview.mp4`)을 그대로 쓰는 방법도 같이 제안한다.
- 사진 같은 실물감은 렌더 엔진이 아니라 에셋(실제 모델·텍스처)에서 나온다. 더 사실적으로 보이게 하려면 에셋을 바꾼다.
- 옵션: `--samples N`, `--scale 50`(해상도 %), `--frames ref`(기준 프레임만), `--exposure 0.3`(수동 노출), `--view AgX`(색 변환 변경 — 원본 인상이 달라지므로 요청 시만).

## 6. 한계(보고서에 적는다)
- Three.js 실시간 PBR 과 Blender 는 그림자·반사·굴절 계산이 달라 같은 장면도 색감·대비가 다르다(업그레이드는 그 차이가 목적).
- 노출 보정은 평균 밝기만 맞춘다. 톤 곡선 차이는 남는다.
- Spot/Point 세기 환산은 물리 단위 근사다. 조명이 중요한 장면은 restore 모드로 먼저 비교한다.
- 합성 효과는 Blender 의 빛을 받지 않는다(효과가 주변을 비추는 것은 Three.js 에서도 실제 조명을 함께 둬야 한다).
