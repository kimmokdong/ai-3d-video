# 출처와 라이선스

- `gallery/photoreal.jpg`는 독자적으로 제작한 해안 장면의 WebGL 캡처다. Poly Haven [CC0](https://polyhaven.com/license) 자료인 [하늘](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), [암반](https://polyhaven.com/a/rock_boulder_cracked), [바닥](https://polyhaven.com/a/coast_sand_rocks_02), [섬 표면](https://polyhaven.com/a/aerial_rocks_04)을 활용했다.
- HTML 포장에 사용하는 es-module-lexer는 MIT 라이선스다. 포장기는 배포용 HTML에 포함되지 않는다.

- 이 스킬: MIT License (`LICENSE`)
- `references/bangmotion-directing-library.md`: [bangmotion-visual-director](https://github.com/kimmokdong/bangmotion-visual-director)(MIT)의 문서를 그대로 복사했다. 그 문서는 [bang-motion](https://github.com/bangtutorial/bang-motion)(© Bang Tutorial, MIT)의 원문을 정리한 것이다. 라이선스 사본: `vendor/BANGMOTION-VISUAL-DIRECTOR-LICENSE`
- `scripts/lib.js` 의 브라우저 실행·정적 서버 코드: bangmotion-visual-director `scripts/lib.js`(MIT)를 축약해 옮겼다.
- `references/quality-3d.md`, `references/verification.md`: bangmotion-visual-director `graphic-quality-director.md` 의 체계(품질 시트, 시각 QA)를 바탕으로 세미리얼 3D 용으로 새로 썼다.
- `vendor/three/`: [three.js](https://threejs.org) r170 (© three.js authors, MIT). `exporters/GLTFExporter.js`, `loaders/GLTFLoader.js`, `loaders/RGBELoader.js`, `environments/RoomEnvironment.js`, `controls/OrbitControls.js` 는 npm `three@0.170.0` 에서 추가했다.
- Blender 모듈은 Blender Python API 를 사용한다(Blender 는 GPL, 이 스크립트는 독립 실행 스크립트).
