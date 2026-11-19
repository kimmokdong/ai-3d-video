// GLB의 실제 버퍼·재질·정점 색을 검사한다. Blender 통계와 독립적인 확인이다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const names = ['tree_a', 'tree_b', 'tree_c', 'ktx_head', 'ktx_mid', 'viaduct_span', 'viaduct_pier', 'boatman'];
const rows = [];
for (const name of names) {
  const file = path.join(root, 'assets', 'gen', `${name}.glb`);
  const buffer = fs.readFileSync(file);
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  assert.equal(buffer.readUInt32LE(4), 2);
  assert.equal(buffer.readUInt32LE(8), buffer.length);
  const jsonLength = buffer.readUInt32LE(12);
  const doc = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength));
  const binaryOffset = 20 + jsonLength + 8;
  const triangles = doc.meshes.reduce((s, m) => s + m.primitives.reduce((n, p) => n + doc.accessors[p.indices].count / 3, 0), 0);
  const stats = JSON.parse(fs.readFileSync(file.replace('.glb', '.stats.json'), 'utf8'));
  assert.equal(triangles, stats.triangles);
  assert.equal(buffer.length, stats.bytes);
  for (const img of doc.images || []) assert.ok(img.bufferView !== undefined && !img.uri, `${name}: 텍스처 내장`);
  const preview = fs.readFileSync(path.join(root, 'assets', 'gen', `preview_${name}.png`));
  assert.equal(preview.readUInt32BE(16), 960);
  assert.equal(preview.readUInt32BE(20), 720);
  if (name.startsWith('tree')) {
    assert.ok(triangles <= 40000);
    assert.equal(stats.atlas_rectangles.length, 4);
    assert.ok(stats.leaf_cards > 3000);
    assert.ok(stats.bounds_blender[1][2] >= 7 && stats.bounds_blender[1][2] <= 9);
    const index = doc.materials.findIndex((m) => m.name.includes('단풍잎'));
    const mat = doc.materials[index];
    assert.equal(mat.alphaMode, 'MASK');
    assert.equal(mat.alphaCutoff ?? 0.5, 0.5);
    assert.equal(mat.doubleSided, true);
    const texture = doc.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
    const image = doc.images[texture.source];
    const imageView = doc.bufferViews[image.bufferView];
    const png = buffer.subarray(binaryOffset + (imageView.byteOffset || 0));
    assert.equal(png[25], 6, '잎의 기본 색 텍스처는 RGBA여야 합니다.');
    const leaf = doc.meshes.flatMap((m) => m.primitives).find((p) => p.material === index);
    const color = doc.accessors[leaf.attributes.COLOR_0];
    assert.ok(color, '수관 정점 색 COLOR_0가 필요합니다.');
    const view = doc.bufferViews[color.bufferView];
    assert.equal(color.componentType, 5126);
    let min = 1, max = 0;
    const components = color.type === 'VEC4' ? 4 : 3;
    for (let i = 0; i < color.count; i++) {
      const value = buffer.readFloatLE(binaryOffset + (view.byteOffset || 0) + (color.byteOffset || 0) + i * (view.byteStride || components * 4) + 4);
      min = Math.min(min, value); max = Math.max(max, value);
    }
    assert.ok(min < 0.65 && max > 0.8 && max <= 1, `수관 음영 범위 ${min}~${max}`);
  }
  rows.push({ file: `${name}.glb`, triangles, materials: doc.materials.length, bytes: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex') });
}
assert.equal(fs.readdirSync(path.join(root, 'assets', 'gen')).filter((n) => n.endsWith('.glb')).length, 8);
fs.writeFileSync(path.join(root, 'out', 'asset_validation.json'), JSON.stringify(rows, null, 2));
console.log('에셋 8개: 크기·내장 텍스처·MASK·RGBA·정점 음영·삼각형 예산 통과');
console.table(rows.map(({ file, triangles, materials, bytes }) => ({ file, triangles, materials, bytes })));
