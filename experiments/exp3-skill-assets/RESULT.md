# 에셋 보관함 정식 기능 검증

스킬 원본 `ai-3d-motion-director/`에 보관함·Blender 제작·런타임 로드·관리 명령을 추가했다.
검증 프로젝트는 `에셋 시험/`이다. 기존 프로젝트·데모 코드는 수정하지 않았다.

## 만든 파일
- `ai-3d-motion-director/assets/README.md`
- `assets/_src/`: `common.py`, `make_tree.py`, `make_ktx.py`, `make_viaduct.py`, `make_person.py`, `build.ps1`, `build.sh`
- `assets/_tex/`: Bark016·LeafSet010·Concrete049 제작 입력. 실험 원본을 읽어 1K로 정리한 사본이며 알파용 잎 Color·Opacity만 PNG, 나머지는 JPEG 품질 85이다.
- `assets/textures/`: Facade018A·Road012A·Grass005·Concrete049의 Color/NormalGL/Roughness JPG 1K, 총 12장.
- 아래 8개 id 폴더의 `asset.json`, `model.glb`, `preview.png`(각 480×360, 200KB 이하).
- `runtime/kit/assets.js`, `scripts/assets.js`, `references/assets.md`(97줄).
- 이 실험의 `에셋 시험/`: 새 프로젝트·에셋 사본·검사 결과. `assets/ASSETS.md`에 버전·해시·라이선스 기록.
- `test-assets.cjs`, `check-output.cjs`, `hashes-before.json`, `previews-1.png`, `previews-2.png`, `toon-check/`, 이 보고서.
- `복사 검사/`는 한글 경로·필터·모델/표면 복사·덮어쓰기 방지 테스트의 사본이다.

## 고친 파일
- `scripts/lib.js`: 재귀 `copyDir` 추가. 브라우저 의존성은 브라우저 실행 시에만 읽어 복사·목록·제작 명령과 설치 진입점을 독립 실행한다.
- `scripts/new-project.js`, `scripts/install.js`: `fs.cpSync`를 `copyDir`로 교체. `install.js`는 실행하지 않았다.
- `scripts/blender-upgrade.js`: 최상위 JS·sound.json·하위 에셋의 수정 시각까지 내보내기 캐시에 반영.
- `SKILL.md`: 프런트매터를 유지하고 에셋 준비 단계·사용 지침·파일 안내 추가.
- `references/scene-contract.md`, `references/quality-3d.md`, `references/architecture.md`, `README.md`, `templates/project/director.md`.
- `runtime/director.js`는 기존 로더를 그대로 사용한다.

## 실측 용량·삼각형
MB는 1,000,000 bytes 기준이다. size는 GLB의 실제 정점과 노드 변환으로 계산했다.

| id | model.glb bytes | MB | 삼각형 |
|---|---:|---:|---:|
| tree_broadleaf_a | 3,337,492 | 3.337 | 28,732 |
| tree_broadleaf_b | 3,337,492 | 3.337 | 28,732 |
| tree_broadleaf_c | 3,337,488 | 3.337 | 28,732 |
| train_highspeed_head | 586,928 | 0.587 | 19,304 |
| train_highspeed_mid | 565,016 | 0.565 | 18,448 |
| viaduct_span | 2,316,296 | 2.316 | 25,144 |
| viaduct_pier | 1,000,900 | 1.001 | 908 |
| person_boatman | 1,228,224 | 1.228 | 63,032 |

`assets/` 전체 **23.682MB**, 각 모델 4MB 이하. 내장 이미지를 직접 읽어 전부 1K 이하·비알파 JPEG·잎 RGBA PNG임을 확인했다.
8개 미리보기를 모은 두 시트와 새 장면·toon 검사 시트를 직접 열었다. 나무는 성긴 수관, 인물은 얼굴 없는 마네킹, 콘크리트 무늬가 굵은 한계가 남아 있다.

## 요청한 검증 1~6
1. `assets.js verify`, `list`, `list --json`: 통과. 8개 GLB 해시·필수 파일·용량 및 표면 묶음 확인.
2. 요청한 한글 경로·제목·5초 옵션으로 `new-project.js` 실행: 종료 0. `runtime/kit/assets.js`와 `vendor/three/build/three.module.min.js` 존재 확인.
3. `assets.js add`로 나무 A·선두차·고가 구간·교각·뱃사공·Grass005 복사. `scene.js`에서 `loadAsset`·`loadSurface`·semi·`sky()`·느린 카메라 궤도 사용.
4. 새 프로젝트 `check.js`: 페이지 오류 0, 결정성 차이 0.00000, 경고 0. 삼각형 138,042·드로우콜 23. `에셋 시험/out/check/` 참조.
5. 기존 toon `check.js`: 페이지 오류 0, 결정성 차이 0.00000, 종료 0. 화면 이탈·카메라 튐 경고 20건. `check-output.cjs`를 미리 읽혀 결과 저장 위치만 `toon-check/`로 바꿔 원래 데모의 out/export/blender를 보존했다.
6. 수정·추가한 모든 JS/CJS에 `node --check`: 통과. 제작 Python 5개 문법 검사·스킬 `quick_validate.py`도 통과.

추가 검사: `test-assets.cjs`에서 동시 로드 캐시·형상/재질 공유·그림자·잎 MASK·height/length/box·회전·입력 거부·표면 색 공간/반복·실패 후 재시도, 한글/필터 복사·사본 보호·Blender 미설치 종료 2를 확인했다.
내보내기 캐시는 함수를 읽어 가상 파일 시스템과 내보내기 대역으로 테스트했다. 장면·내용·소리·추가 JS·하위 모델/메타데이터/텍스처·강제·manifest 누락을 확인했으며 실제 내보내기/영상 렌더는 실행하지 않았다.
Blender **5.2.2 LTS**에서 전체를 두 번 제작해 8개 GLB의 SHA-256이 모두 일치했다(`hashes-before.json`).

## 실행 환경·미검증
스킬의 `playwright-core`가 없어 기존 `C:/Users/user/.codex/skills/bangmotion-visual-director/scripts/node_modules`를 NODE_PATH로 지정해 브라우저 검사를 실행했다. 패키지 설치·다운로드는 하지 않았다.
최초 PNG 미리보기가 200KB를 넘어 480×360 RGB로 조정했고, 검사기 기본 cp949 읽기는 `python -X utf8 -B`로 해결했다. 최종 검사 실패는 없다.
Blender EEVEE 업그레이드의 잎 알파·정점 색 이전, 다른 OS의 셸 래퍼, 영상 재생·렌더는 확인하지 않았다. 인물의 얼굴·관절 애니메이션·손목 IK는 지원하지 않는다.
