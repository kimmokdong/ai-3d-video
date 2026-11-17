# 층별 분해 (Exploded View)
- 상태: 등록(2026-11-17, 스킬 초기 검증 데모로 검증 — 공용 등록은 사용자 승인 대상)
- 목적: 겉으로는 하나인 물체가 여러 층·부품으로 이루어져 있음을 한눈에 보여 준다.
- 적합한 소재·상황: 전자기기·기계 분해, 지층·지구 내부, 세포막·피부 층, 건물 층 구조, 샌드위치형 구조 설명. 부적합: 부품이 서로 얽혀 직선 분리가 어색한 구조(엔진 크랭크 등 — 회전 분리 `rotate` 와 경로 분리 필요).
- 구현:
  1. 조립 상태로 모델링하고 층마다 id 를 준다(부모 그룹 하나 아래).
  2. `explode(tl, ctx, [{ id, offset:[0,dy,0] }, ...], { t0, dur: 1.2~1.6, stagger: 0.06~0.12, ease: 'inOutCubic' })` — 위층부터 출발, 위층은 올라가고 아래층은 내려간다. 간격은 층 두께의 3~6배.
  3. 카메라: 분해와 **동시에** 위에서 옆으로 내려오는 궤도(30°→60°대, 높이 낮춤) — 층 간격이 보이는 각도로. target 도 분해 중심으로 올린다.
  4. 분해가 끝난 뒤 0.2초 후 부품 라벨(`overlay` + `anchor`)을 순서대로 0.15초 간격으로.
  5. 특별한 순간: 핵심 부품(기판 등)이 드러날 때 입자·림라이트 한 번.
- 필요한 에셋: 층마다 둥근 모서리 판(RoundedBox), 테두리(ExtrudeGeometry + 구멍), 부품 디테일(칩·렌즈)
- 재사용 코드: `runtime/kit/motion.js explode()`, `runtime/kit/camera.js orbit()`, 예: `examples/phone-teardown/scene.js`
- Blender 이전: GLB — 위치 오차 최대 0.06px(복원·EEVEE 업그레이드 모두), 가시성·재질 애니메이션(화면 켜짐) 이전 확인. 합성 효과(입자)는 레이어 합성.
- 실제 렌더링 예시: `examples/phone-teardown/out/compare/sheet_final.png`, `out/blender-upgrade_semi.mp4`
- 사용 기록: phone-teardown (2026-11-17)
