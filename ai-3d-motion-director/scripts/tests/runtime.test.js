'use strict';
// 실제 프로젝트를 임시 폴더에서 열어 브라우저 모듈, ID 마스크, 구도 추적을 함께 검사한다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { openProject } = require('../lib');

test('실제 WebGL 장면의 형상, 움직임과 가림', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai3d-scene-'));
  t.after(() => {
    if (path.dirname(temp) === path.resolve(os.tmpdir()) && path.basename(temp).startsWith('ai3d-scene-'))
      fs.rmSync(temp, { recursive:true, force:true });
  });
  execFileSync(process.execPath, [path.resolve(__dirname,'../new-project.js'),temp,'--duration','2']);
  fs.copyFileSync(path.join(__dirname,'scene.mjs'),path.join(temp,'scene.js'));
  const h = await openProject(temp,{quiet:true});
  try {
    const {page} = h;
    const result = await page.evaluate(async () => {
      const {loft,sweep} = await import('./runtime/kit/shape.js');
      const {pathMotion,flight,response} = await import('./runtime/kit/kinematics.js');
      const d = window.__director;
      const cylinder = loft([{y:0,rx:1},{y:1,rx:1}], {segments:12});
      const normals = cylinder.attributes.normal;
      const tube = sweep([[0,0,0],[0,0,1],[1,0,1]], [[0,0],[0,1],[1,1],[1,0]], {
        holes:[[[0.2,0.2],[0.8,0.2],[0.8,0.8],[0.2,0.8]]]
      });
      const path = pathMotion([[0,0,0],[0,1,0],[0,2,0]], {t1:2});
      const a = path(1);
      path(2);
      const b = path(1);
      const fly = flight([0,0,0],[2,0,0],{t1:2,gravity:[0,-2,0]});
      const frames = d.bake();
      const review = d.bake(d.fps,{reviewOnly:true});
      const cursor = d.scene.getObjectByName('cursor'), original = cursor.material;
      const before = d.visibilityAt(0.6,'cursor');
      const hidden = d.visibilityAt(1,'cursor');
      const after = d.visibilityAt(1.4,'cursor');
      const again = d.visibilityAt(0.6,'cursor');
      return {
        normals:[normals.getX(0),normals.getY(26),normals.getY(39)],
        tube: tube.attributes.position.count > 0 && tube.attributes.position.array.every(Number.isFinite),
        position:b.position.toArray(), orientation:a.orientation.toArray(), repeat:a.orientation.equals(b.orientation),
        distance:b.distance, arc:[fly(-1), fly(1), fly(3)],
        wave:[response(0.3,{distance:1}),response(1.1,{distance:1})],
        ids:Object.keys(frames.projections).sort(), important:d.importantIds,
        sameProjections: JSON.stringify(review.projections) === JSON.stringify(frames.projections),
        compact: [review.nodes,review.lights,review.materials].every(group => !Object.keys(group).length),
        restored:cursor.material===original, before, hidden, after, again,
      };
    });
    assert.deepEqual(result.ids,['cursor','gate','orb']);
    assert.deepEqual(result.important,[]);
    assert.ok(result.sameProjections && result.compact);
    assert.ok(result.normals[0] > 0.98);
    assert.deepEqual(result.normals.slice(1),[-1,1]);
    assert.ok(result.tube && result.repeat && result.orientation.every(Number.isFinite));
    assert.deepEqual(result.position,[0,1,0]);
    assert.equal(result.distance,1);
    assert.deepEqual(result.arc,[[0,0,0],[1,1,0],[2,0,0]]);
    assert.ok(result.wave[0]===0 && result.wave[1]>0);
    assert.ok(result.before.ratio>0.7 && result.after.ratio>0.3);
    assert.equal(result.hidden.ratio,0);
    assert.deepEqual(result.before,result.again);
    assert.ok(result.restored);
    assert.deepEqual(h.errors,[]);
  } finally { await h.close(); }
});
