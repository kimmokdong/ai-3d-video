# 에셋 보관함
1. 단위 m, +Y 위, 바닥 중심 원점이며 앞 방향은 각 `asset.json`을 따른다. 모델은 `model.glb`, 중립 미리보기는 `preview.png`이다.
2. `node scripts/assets.js list` → `add <프로젝트> <id...>`로 사본을 만든다. 기존 프로젝트 사본은 덮어쓰지 않는다.
3. 제작 입력 `_tex/`는 실험의 ambientCG 텍스처를 1K로 정리한 사본이다. 알파용 잎 Color·Opacity만 PNG, 나머지는 JPEG 품질 85이다.
4. `textures/`는 Color·NormalGL·Roughness JPG 1K 묶음이다. `add <프로젝트> textures/Grass005`처럼 복사한다.
5. `_src/build.ps1` 또는 `sh _src/build.sh`로 재생성한다(Blender 필요). 같은 Blender·스크립트·시드·텍스처에서 같은 GLB를 만든다.
6. 모델당 4MB·보관함 전체 40MB·미리보기 640×480/200KB 이하. 등록 전 미리보기를 직접 열고 `verify`로 확인한다. 상세 규칙은 `../references/assets.md`.
| 대상 | 출처 | 라이선스 |
|---|---|---|
| 모델 8종·제작 스크립트 | 이 스킬의 Blender Python 제작물 | CC0 1.0 |
| Bark016·LeafSet010·Concrete049·Facade018A·Road012A·Grass005 | ambientCG, 각 `https://ambientcg.com/a/<이름>`; 모델별 링크는 `asset.json` | CC0 1.0 |
