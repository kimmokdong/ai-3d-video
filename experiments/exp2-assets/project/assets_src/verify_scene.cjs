// 기존 검증기의 서버·브라우저를 재사용해 실제 장면의 교체 계약과 예산을 확인한다.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { openProject } = require('C:/Users/user/.claude/skills/ai-3d-motion-director/scripts/lib.js');
(async () => {
  const project = path.resolve(__dirname, '..');
  const h = await openProject(project);
  try {
    const result = await h.page.evaluate(async () => {
      const d = window.__director, { THREE, scene, renderer } = d.ctx;
      d.seek(0);
      const checks = [];
      const near = (a, b) => Math.abs(a - b) < 0.00002;
      const bounds = (root, children) => {
        root.updateWorldMatrix(true, true);
        const inverse = root.matrixWorld.clone().invert();
        const box = new THREE.Box3();
        for (const child of children) child.traverse((mesh) => {
          if (!mesh.isMesh) return;
          mesh.geometry.computeBoundingBox();
          box.union(mesh.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)));
        });
        return box;
      };
      const sharedGeometry = new Set(), sharedMaterials = new Set();
      const treePositions = [[-10.8, -6.8], [-3.4, -4.6], [-7, -7.4], [-11.2, 0], [-3.6, 3.2], [-6.9, -0.6], [3.4, 2.4], [5.6, 3.8], [3.6, 5.6], [11.2, -1.8]];
      const trees = treePositions.map(([x, z], i) => {
        const root = d.ctx.get(`tree_${i + 1}`);
        const old = root.children.slice(0, -1), model = root.children.at(-1);
        const a = bounds(root, old), b = bounds(root, [model]);
        checks.push({ label: `tree_${i + 1} 위치·높이·원본 숨김`, pass: near(root.position.x, x) && near(root.position.z, z) && near(a.min.y, b.min.y) && near(a.max.y, b.max.y) && old.every((o) => !o.visible) });
        model.traverse((mesh) => {
          if (!mesh.isMesh) return;
          sharedGeometry.add(mesh.geometry.uuid); sharedMaterials.add(mesh.material.uuid);
          checks.push({ label: `tree_${i + 1} 그림자`, pass: mesh.castShadow && mesh.receiveShadow });
          if (mesh.geometry.attributes.color) checks.push({ label: `tree_${i + 1} 잎 알파 그림자`, pass: mesh.material.alphaTest === 0.5 && mesh.material.side === THREE.DoubleSide && mesh.material.vertexColors && mesh.customDepthMaterial?.map === mesh.material.map && mesh.customDistanceMaterial?.alphaTest === 0.5 });
        });
        return { id: root.name, height: b.max.y * root.scale.y, modelScale: model.scale.toArray(), rotation: model.rotation.y };
      });
      checks.push({ label: '나무 형상과 재질 공유', pass: sharedGeometry.size === 6 && sharedMaterials.size === 6 });
      const trains = [1, 2, 3].map((i) => {
        const root = d.ctx.get(`ktx_${i}`), old = root.children.slice(0, -1), model = root.children.at(-1);
        const a = bounds(root, old), b = bounds(root, [model]);
        checks.push({ label: `ktx_${i} 경계 상자·위치 보존`, pass: [...a.min.toArray(), ...a.max.toArray()].every((v, n) => near(v, [...b.min.toArray(), ...b.max.toArray()][n])) && near(root.position.z, -(i - 1) * 2.62) && old.every((o) => !o.visible) });
        return { id: root.name, bounds: [b.min.toArray(), b.max.toArray()] };
      });
      const man = d.ctx.get('boatman'), manOld = man.children.slice(0, -1);
      const ma = bounds(man, manOld), mb = bounds(man, [man.children.at(-1)]);
      checks.push({ label: '뱃사공 높이·부모·노 id 보존', pass: near(ma.min.y, mb.min.y) && near(ma.max.y, mb.max.y) && man.parent === d.ctx.get('boat') && d.ctx.get('oar').parent === man.parent && near(man.scale.x, 0.85) });
      const via = d.ctx.get('viaduct');
      checks.push({ label: '고가 5구간·교각 5개·원래 위치', pass: via.children.filter((o) => o.visible).length === 10 && near(via.position.x, 8) });
      let visibleTriangles = 0;
      const samples = [];
      const render = renderer.render;
      let mainPasses = [];
      renderer.render = function (renderScene, camera) {
        const result = render.call(this, renderScene, camera);
        if (renderScene === scene) mainPasses.push({ kind: scene.overrideMaterial ? 'depth' : 'beauty', ...renderer.info.render });
        return result;
      };
      for (let frame = 0; frame <= 40; frame++) {
        const time = frame / 4;
        mainPasses = [];
        d.seek(time);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        let triangles = 0;
        scene.traverseVisible((o) => {
          if (!o.isMesh) return;
          triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
        });
        visibleTriangles = Math.max(visibleTriangles, triangles);
        const passes = mainPasses.map((p) => ({ ...p }));
        const mainStats = passes.find((p) => p.kind === 'beauty');
        renderer.info.autoReset = false;
        renderer.info.reset();
        d.seek(time);
        const fullStats = { ...renderer.info.render };
        renderer.info.autoReset = true;
        samples.push({ time, ...d.info(), triangles: mainStats.triangles, calls: mainStats.calls,
          passes, fullFrameTriangles: fullStats.triangles, fullFrameCalls: fullStats.calls, visibleTriangles: triangles });
      }
      renderer.render = render;
      return { checks, trees, trains, sharedTreeGeometries: sharedGeometry.size, sharedTreeMaterials: sharedMaterials.size,
        maxVisibleSceneTriangles: visibleTriangles, maxRenderedTriangles: Math.max(...samples.map((s) => s.triangles)),
        maxDrawCalls: Math.max(...samples.map((s) => s.calls)),
        maxFullFrameDrawCalls: Math.max(...samples.map((s) => s.fullFrameCalls)), samples };
    });
    result.pageErrors = [...new Set(h.errors)];
    await fs.writeFile(path.join(project, 'out', 'scene_validation.json'), JSON.stringify(result, null, 2));
    assert.deepEqual(result.pageErrors, [], '페이지 오류');
    assert.deepEqual(result.checks.filter((c) => !c.pass), [], '장면 교체 계약');
    assert.ok(result.maxVisibleSceneTriangles <= 1000000, '장면 삼각형 예산');
    assert.ok(result.maxDrawCalls <= 600, '드로우콜 예산');
    console.log(JSON.stringify({ checks: result.checks.length, sceneTriangles: result.maxVisibleSceneTriangles,
      renderTriangles: result.maxRenderedTriangles, drawCalls: result.maxDrawCalls,
      fullFrameDrawCalls: result.maxFullFrameDrawCalls, pageErrors: result.pageErrors }, null, 2));
    if (result.maxFullFrameDrawCalls > 600) console.log('한계: 그림자·피사계 심도까지 합산한 드로우콜은 600을 초과합니다.');
  } finally {
    await h.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
