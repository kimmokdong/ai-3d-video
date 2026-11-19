// 기존 데모의 out/을 보존하고 검사 결과만 이 실험 폴더로 돌린다.
const path = require('node:path');
const lib = require('../../ai-3d-motion-director/scripts/lib');
const original = lib.openProject;
lib.openProject = async (...args) => {
  const handle = await original(...args);
  handle.paths.outDir = path.join(__dirname, 'toon-check');
  return handle;
};
