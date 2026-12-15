// 공용 형상 제작. build(ctx)에서 한 번 만들고 이동·회전은 상위 그룹에 준다.
import * as THREE from 'three';

/** 높이 y가 증가하는 타원 단면을 잇는다. rx, rz는 반지름, x/z는 중심, twist는 라디안.
 * UV의 U는 둘레, V는 높이. 옆면 봉합선은 법선을 공유하고 뚜껑은 모서리를 보존한다. */
export function loft(sections, { segments = 48, caps = true } = {}) {
  if (!Array.isArray(sections) || sections.length < 2 || !Number.isInteger(segments) || segments < 3)
    throw Error('loft에는 단면 2개 이상, 둘레 분할 3개 이상이 필요합니다.');
  const positions = [], uv = [], indices = [], stride = segments + 1;
  const y0 = sections[0].y, h = sections[sections.length - 1].y - y0;
  sections.forEach(({ y, rx, rz = rx, x = 0, z = 0, twist = 0 }, i) => {
    if (![x, y, z, rx, rz, twist].every(Number.isFinite) || rx <= 0 || rz <= 0 || i && y <= sections[i - 1].y)
      throw Error('loft 단면은 높이가 증가하고 두 반지름이 양수여야 합니다. 단면 ' + i);
    const c = Math.cos(twist), s = Math.sin(twist);
    for (let j = 0; j <= segments; j++) {
      const u = j / segments, a = 2 * Math.PI * u;
      const dx = rx * Math.cos(a), dz = rz * Math.sin(a);
      positions.push(x + dx*c + dz*s, y, z - dx*s + dz*c);
      uv.push(u, (y-y0) / h);
      if (i && j < segments) {
        const a0 = (i-1)*stride+j, b = a0+stride;
        indices.push(a0,b,a0+1, a0+1,b,b+1);
      }
    }
  });
  if (caps) for (const i of [0, sections.length - 1]) {
    const center = positions.length / 3;
    positions.push(sections[i].x ?? 0, sections[i].y, sections[i].z ?? 0);
    uv.push(0.5,0.5);
    for (let j = 0; j < segments; j++) {
      const p = (i * stride + j) * 3, theta = j / segments * Math.PI * 2;
      positions.push(positions[p], positions[p+1], positions[p+2]);
      uv.push(0.5 + 0.5*Math.cos(theta), 0.5 + 0.5*Math.sin(theta));
      const a = center + j + 1, b = center + (j+1)%segments + 1;
      if (i === 0) indices.push(center,a,b);
      else indices.push(center,b,a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < sections.length; i++) {
    const a = i*stride, b = a+segments;
    const avg = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n,b)).normalize();
    for (const j of [a,b]) n.setXYZ(j,avg.x,avg.y,avg.z);
  }
  return g;
}

/** 평면 다각형 단면을 3차원 경로에 따라 밀어낸다. 구멍은 내부 윤곽 배열로 지정한다. */
export function sweep(points, section, { holes = [], steps = 64 } = {}) {
  function vectors(arr, dim, min) {
    if (!Array.isArray(arr) || arr.length < min || !arr.every(p => Array.isArray(p) && p.length === dim && p.every(Number.isFinite)))
      throw Error('sweep의 경로·단면 좌표를 확인하세요.');
    return arr.map(p => dim === 2 ? new THREE.Vector2(...p) : new THREE.Vector3(...p));
  }
  const curve = new THREE.CatmullRomCurve3(vectors(points, 3, 2));
  if (!curve.getLength() || !Number.isInteger(steps) || steps < 1) throw Error('sweep 경로의 길이와 분할 수가 양수여야 합니다.');
  const shape = new THREE.Shape(vectors(section, 2, 3));
  shape.holes = holes.map(h => new THREE.Path(vectors(h, 2, 3)));
  return new THREE.ExtrudeGeometry(shape, { extrudePath: curve, steps, bevelEnabled: false });
}
