# 형태 다듬기 — 그 스타일답게 더 완성된 모양

업그레이드가 재질·빛·그림자만 좋게 하면 결과는 "잘 렌더된 장난감"이 된다. 형태 다듬기는 모양과 표면을 **그 스타일의 방식으로** 완성한다.
목표는 "더 사실적으로"가 아니다. 디테일을 하나 넣을 때마다 **"이게 <스타일>로 더 또렷하게 읽히나?"** 를 묻는다. 스타일을 흐리는 디테일(예: 3D 카툰 물체에 사실적인 때)은 실패다.

| 스타일 | 디테일의 목적 | 넣는 것 | 넣지 않는 것 |
|---|---|---|---|
| 실사 `photoreal` | 실제 물체의 크기를 느낄 수 있는 표면 | 작은 모서리·미세한 거칠기·접촉 그림자, 실제 단위로 맞춘 텍스처와 곡면 분할 | 과도한 베벨, 모든 표면에 같은 흠집 |
| 세미리얼 `semi` | 물리적으로 그럴듯함 | 결·균열·긁힘·틈의 때·작은 베벨, 지형 변위, 풀·자갈 흩뿌림(장소에 맞게) | 크기에 안 맞는 과장된 디테일 |
| 미니어처 `miniature` | 손으로 만든 모형이라는 단서 | 두툼하고 둥근 모서리, 붓 도색·플라스틱·종이 마감, 정전기 풀(플록)·폼 나무, 레진 물, 받침 | 실제 크기의 미세 디테일(긁힘·풀잎 한 장) |
| 3D 카툰 `toon` | 깔끔하고 귀여운 실루엣 | 매끈한 곡면(분할 많이), 통통한 비례, 둥근 모서리 | 미세 디테일 전부(일부러 지운다) |
| 일본 애니메이션풍 `anime` | 사실적인 형태를 그림처럼 | **실제 비례와 부품**(트러스 부재·창·문·팬터그래프·접힌 면), 작은 베벨, 덩어리 많은 구름·수관(`lumpGeometry`), 다발 풀밭(`animeGrass`) | 미리보기: 사진 텍스처·때·노멀맵(칠은 `kit/anime.js`), 통통한 과장. **Blender 에서는 실사형과 같은 표면·풍화를 다 한다**(그 위에 `ai3d_shinkai` 색·공기 마감) |
| 아이소메트릭 `iso` | 또렷하고 균일한 형상, 격자 질서 | 같은 폭의 모서리, 깨끗한 평면, 정돈된 반복 무늬(창문 줄·지붕) | 요철·얼룩·흩뿌림 |

검증 기준: 같은 장면 4가지 스타일을 **썸네일 크기**로 놓아도 바로 구별돼야 하고, 형태 다듬기 후가 전보다 그 차이를 키워야 한다(§6).

## 1. 미리보기와 Blender 의 분담
최종 = 같은 장면, 더 고운 마감. 미리보기가 최종 모습에 가까워야 수정 요청이 정확해진다.

| 층 | 무엇 | 어디서 | 이전 |
|---|---|---|---|
| 모양·실루엣 | 둥근 정도·곡면 분할·비례 과장·받침·소품·반복 무늬 — 구도와 화면 인상을 바꾸는 모든 것 | **Three.js** `runtime/kit/form.js` 로 scene.js 에서 만든다(미리보기에서 보이고 고칠 수 있다) | 일반 형상으로 GLB → Blender 그대로 |
| 표면·미세 | 결·균열·긁힘·때·직물 짜임·도색 붓자국 | 미리보기: **가볍게**(`F.surface` 노멀맵, 세기 0.35~0.5) · Blender: **완전하게**(`blender/ai3d_form.py` 레시피 노드, 지형은 실제 변위) | 미리보기 노멀맵은 GLB 로 **내보내지 않는다**. 재질의 `upgrade.recipe` 이름만 넘어가고 Blender 가 스타일 규칙대로 다시 만든다 |
| 흩뿌림 | 풀·자갈·조개·잔해·플록 | 미리보기: **성긴** InstancedMesh(수백 개, 성능 예산 안) · Blender: 같은 힌트로 **촘촘하게**(보이는 땅에만, 수천~수만 개) | 인스턴스는 넘기지 않고(`userData.export=false`) **힌트**(`upgrade.scatter`)만 넘긴다 |
| 스타일 효과 | toon 계단 음영·외곽선, 미니어처 틸트시프트 흐림 | 양쪽 모두(`styles.md` §5) | 같은 값으로 |

인스턴스를 넘기지 않는 이유: three.js GLTFExporter 와 Blender 가져오기 모두 `EXT_mesh_gpu_instancing` 을 지원하지만, Blender 가져오기는 인스턴스 하나하나를 **별도 오브젝트**로 만든다(`io_scene_gltf2/blender/imp/vnode.py manage_gpu_instancing`). 수만 개면 장면이 무거워지고, 미리보기의 성긴 배치를 최종 밀도로 쓸 수도 없다 → Blender 가 힌트로 Geometry Nodes 인스턴스를 새로 만든다.

## 2. 미리보기 쪽 — `runtime/kit/form.js`
```js
import { formKit } from './runtime/kit/form.js';
const F = formKit(ctx, meta.style);
F.box(w, h, d, material, { r })        // 스타일 규칙 둥근 상자(semi=r 그대로, toon·miniature=규칙값 이상, iso=모든 모서리 같은 폭)
F.boxGeometry(w, h, d, { r })          // 합칠 때(mergeGeometries)
F.seg(32)                              // 곡면 분할: toon ×1.25(매끈), miniature ×0.75, iso ×0.5(정돈된 면)
F.ico(2)                               // 다면체 분할: toon +1, miniature −1(폼 뭉치), iso −2
F.chunk(v)                             // 비례 과장(toon 1.12, miniature 1.05) — 나무 덩어리·지붕·바퀴 같은 "통통한" 부분에만. 위치·간격에는 쓰지 않는다
F.plinth({ w, d, h })                  // 미니어처 받침(둥근 판 + 띠). 다른 스타일은 null
F.repeat((i, j) => geo, { cols, rows, dx, dy, axis }) // 창문 줄·지붕 기와·난간 같은 반복 무늬를 하나로 합침(아이소의 질서)
F.surface(material, 'wood', { repeat: [2, 2], strength: 1 }) // 표면 레시피 기록 + 미리보기 노멀맵(semi=레시피 모양, miniature=붓 도색/플록, toon·iso=없음)
F.scatter('scatter_id', { on: '바닥id', area: [x0, z0, x1, z1], kinds: ['grass', 'pebble'], size: 0.1, count: 300, avoid: ['id', ...], color, density })
```
- 성능 예산(미리보기): 삼각형 ≤ 300k, 드로우콜 ≤ 300. `F.scatter` 의 `count` 는 수백 개로. 스타일이 흩뿌림을 쓰지 않으면(toon·iso) `null` 을 돌려주고 아무것도 만들지 않는다.
- 흩뿌림 `size` = 풀 한 포기 높이(m). 장면 축척을 아는 쪽(scene.js)이 정한다. 사람 키의 1/6~1/10 정도.

## 3. 레시피 표 — 역할·재질 → 디테일
가족(family) 고르는 순서: 재질 `upgrade.recipe`(`F.surface` 나 `mat(..., { upgrade: { recipe } })`) → 그 재질을 쓰는 오브젝트의 `upgrade.role` → 재질 프리셋(`materials.js`) 기본값.

| 가족(역할 예) | 세미리얼(Blender) | 미니어처 | 3D 카툰·아이소 |
|---|---|---|---|
| wood (wood) | 물결 나뭇결(Wave) 색·요철 | 붓 도색 | 지움 |
| plank (wood-plank, deck) | 나뭇결 + 판자 틈(Brick) | 붓 도색 | 지움 |
| metal (metal) | 틈의 때(AO)·거칠기, 가는 긁힘 | 도색한 금속(금속성 0.55) | 지움 |
| metal-panel (machine) | + 판 이음선 | 도색한 금속 | 지움 |
| paint (vehicle, car-body) | 오렌지 필 요철, 틈의 때 | 붓 도색 | 지움 |
| plastic / rubber / ceramic | 미세 긁힘(거칠기) | 붓 도색 | 지움 |
| stone (rock, brick, cliff) | 균열(Voronoi 경계) + 깨진 자국 | 붓 도색 | 지움 |
| concrete / plaster (building, wall) / asphalt (road) | 미세 구멍·얼룩 | 붓 도색 | 지움 |
| terrain / soil / sand (terrain, grass, field, seabed — `ground` 는 스튜디오 바닥이라 제외) | 큰 얼룩 + 미세 요철, **실제 변위**(아래로만), 흩뿌림 표면 | 플록(정전기 풀) 알갱이 | 지움 |
| fabric (cloth) / straw (thatch, rope) | 직물 짜임 / 짚 섬유 | 붓 도색 | 지움 |
| glass | 얼룩(거칠기) | 투명 플라스틱 | 그대로 |
| water (river) | 잔물결 요철 | 레진 물(유광) | 그대로(아이소 거칠기만 고정 안 함) |
| foliage (leaf) | 잎 뭉치 요철·색 | 폼 나무(플록) | 지움 |
| organic (tissue, skin) | 핏줄·모공, 피하 산란 | 붓 도색 | 지움 |
| none (screen, emissive, pcb) | 손대지 않음 | 손대지 않음 | 손대지 않음 |

형상(모디파이어): 세미리얼 = 중요 오브젝트에 작은 베벨(1.5~6mm), 큰 지형에 실제 변위 · 미니어처 = 모든 소품에 두툼한 베벨(짧은 변의 8%, 4~40mm, 3단) · 아이소 = 모든 소품에 같은 폭 베벨(12mm, 1단) · 3D 카툰 = Blender 형상 처리 없음 — 매끈한 곡면·통통한 비례는 미리보기(`F.seg` ×1.25, `F.ico` +1, `F.chunk`)에서 만들어 그대로 넘긴다. (시험: GLB 메시를 정점 붙이기+세분화하니 열린 반구의 외곽선 껍질이 앞면으로 보이고, 합친 창문이 동그랗게 뭉개지고, 렌더가 ×8 느려졌다 → 뺐다.)

## 4. 장소 — `meta.look.setting`
조명 환경(`look.environment`: studio-dark/light·outdoor·space·underwater·night)과 별개로, 디테일 맥락을 정한다. 없으면 environment 로 추정(studio-* → studio).

| setting | 흩뿌림 기본(`kinds` 를 안 줬을 때) | 세미리얼 환경 마감 |
|---|---|---|
| outdoor | 풀 + 자갈 | — |
| urban | 없음 | 건물·차·금속 아래쪽 때 |
| industrial | 잔해 | 아래쪽 때 |
| ruins | 잔해 + 자갈 | 아래쪽 때 |
| underwater | 조개 + 자갈 | — |
| space | 없음 | 돌·금속에 미세 운석 자국 |
| studio · interior · lab · organic | 없음(주인공 마감만) | — |

## 5. AI 가 고르는 법(어떤 주제든)
1. 스타일 → §0 표의 "목적"을 정한다. 이후 모든 선택은 이 목적에 비춰 넣거나 뺀다.
2. 장소(setting) → 흩뿌림과 환경 마감. 제품·실험실·몸속처럼 땅이 없는 장면은 흩뿌림 없이 주인공 표면만.
3. 오브젝트마다 역할(`upgrade.role`) 또는 재질 레시피(`F.surface`) — 재질 프리셋만으로 충분하면 생략(프리셋 기본 가족).
4. 디테일 수준: `meta.form.detail`(none/low/high, 기본 semi=high · miniature=low · toon·iso=none). 특정 물체만 끄려면 `upgrade: { detail: 'none' }`(예: 글자판, 데이터 도식).
5. 모양 수준(비례·받침·반복 무늬)은 `F.*` 로 scene.js 에 직접 — 미리보기에서 사용자가 보고 고칠 수 있어야 한다.
6. 선택: 실물 에셋 교체 `upgrade: { asset: 'assets/xxx.glb' }`(CC0 — 예: Poly Haven. 출처·라이선스를 director.md 에 기록). Blender 가 원래 물체의 경계 상자에 맞춰 넣고(가장 긴 변 기준 균일 축척, 바닥 중심), 원래 물체의 자식으로 붙여 움직임을 따라가게 하고, 원래 메시는 렌더에서 숨긴다. compare.js 로 위치를 확인한다(실험적 — 데모에서는 쓰지 않음).

## 6. 검증
```
node <스킬>/scripts/form-compare.js <프로젝트>             # out/form/sheet.png (같은 기준 프레임: 왼쪽 전, 오른쪽 후) + report.json(프레임당 시간)
node <스킬>/scripts/form-compare.js --thumbs <데모폴더>    # 여러 스타일 썸네일 판(위 전, 아래 후)
```
- [ ] **연출 보존**: 같은 위치·구도·움직임. 흩뿌림·베벨·변위가 주인공·자막·핵심 물체를 가리지 않는가. `compare.js` 오차 기준 안(형태 다듬기는 물체 중심을 움직이지 않는다)
- [ ] **스타일이 더 또렷해졌는가**: 전/후를 나란히 보고 "더 <스타일>답다"고 말할 수 있는가. 아니면 그 레시피를 끈다(`upgrade.detail:'none'` 또는 `--no-form`)
- [ ] **썸네일 구별**: 4가지 스타일을 썸네일로 놓았을 때 바로 구별되는가, 후가 전보다 차이가 큰가
- [ ] **디테일이 소음이 되지 않는가**: 넓은 화면에서 흩뿌림이 어두운 점·반짝임으로 보이지 않는가(땅색에 가깝게, 멀리 갈수록 성기게)
- [ ] 렌더 시간: `out/form/report.json` 의 프레임당 시간 배수를 보고에 적는다

## 7. 렌더 시간(실측, RX 6750 XT · 1080p 50% · 24샘플 · 기준 프레임 3개, `form-compare.js`)
| 장면 | 끔 → 켬(초/프레임) | 배수 | 주로 늘어난 것 |
|---|---|---|---|
| 세미리얼 교통 데모 | 1.62 → 1.72 (6프레임 재측정 1.10 → 1.35) | ×1.06~1.2 | 레시피 노드, 흩뿌림 3천여 개, 지형 변위 |
| 미니어처 교통 데모 | 1.18 → 1.54 | ×1.3 | 베벨 219개, 플록 2천여 개 |
| 아이소 교통 데모 | 1.19 → 1.39 | ×1.17 | 베벨 219개 |
| 3D 카툰 교통 데모 | 1.63 → 1.46 | ×0.9(차이 없음) | 미세 디테일 제거만 |
| 스마트폰 분해(스튜디오 제품) | 1.37 → 1.40 | ×1.02 | 금속·플라스틱·유리 마감, 베벨 20개 |
측정은 다른 Blender 렌더와 GPU 를 나눠 쓴 상태라 ±20% 흔들린다(처음 3프레임 측정에서 ×7.8 이 나왔다가 6프레임 재측정에서 ×1.2). 준비(레시피·흩뿌림 생성)는 0.4초 이하.
실패해서 뺀 것: 3D 카툰 Blender 세분화(정점 붙이기 + 세분화) — 열린 반구 외곽선이 앞면으로 보이고 합친 창문이 뭉개지며 ×8 느려짐 → 매끈함은 미리보기 쪽에서.

## 8. 구현 위치
| 기능 | 파일 |
|---|---|
| 미리보기 도구 | `runtime/kit/form.js` (`FORM` 규칙표, `PRESET_RECIPE`) |
| 미리보기 노멀맵 내보내기 제외, manifest `form`, `materials[].previewDetail` | `runtime/director.js` |
| Blender 레시피·형상·흩뿌림·에셋 교체 | `blender/ai3d_form.py` (`apply_form`, 스타일 처리 전에 실행) |
| 끄기 | `blender-upgrade.js --no-form` (→ `ai3d_build.py --no-form`). 진단: 환경변수 `AI3D_FORM_SKIP=ao,disp,scatter,recipes` |
| 전후 비교 | `scripts/form-compare.js` |
