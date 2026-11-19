// 프로젝트에 복사된 정적 GLB와 표면 텍스처. 로드는 build(ctx) 안에서 마친다.
const caches = new WeakMap();

function safeName(name) {
  if (typeof name !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error(`에셋 이름이 올바르지 않습니다: ${name}`);
}

/**
 * 프로젝트의 ./assets/<id>/model.glb를 읽는다. 같은 ctx/id는 형상·재질을 공유한다.
 * 반환한 물체는 ctx.add(id, obj, { upgrade: { detail: 'none' } })로 등록한다.
 * 완성 에셋에 Blender 형태 다듬기가 덧입혀지는 것을 막는다.
 * fit: { height } | { length, axis: 'x'|'y'|'z' } | { box: THREE.Box3 }.
 * rotateY는 라디안. 회전 후 경계로 균일 축척하고 바닥 중심을 정렬한다.
 * box는 상자 안에 맞춰 그 바닥 중심에 놓고, 나머지는 원점 바닥에 놓는다.
 * 복제본의 재질을 직접 바꾸면 공유 중인 다른 복제본도 바뀐다.
 */
export async function loadAsset(ctx, id, { fit, rotateY = 0 } = {}) {
  safeName(id);
  if (!Number.isFinite(rotateY)) throw new Error('rotateY는 유한한 라디안 값이어야 합니다.');
  const { THREE } = ctx;
  let cache = caches.get(ctx);
  if (!cache) caches.set(ctx, cache = new Map());
  if (!cache.has(id)) {
    const pending = ctx.loadGLB(`./assets/${id}/model.glb`).then((source) => {
      source.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.castShadow = mesh.receiveShadow = true;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (material.alphaTest > 0) {
            material.transparent = false;
            material.side = material.shadowSide = THREE.DoubleSide;
          }
        }
      });
      return source;
    }).catch((error) => { cache.delete(id); throw new Error(`에셋 ${id}를 불러오지 못했습니다: ${error.message}`); });
    cache.set(id, pending);
  }
  const object = new THREE.Group();
  object.add((await cache.get(id)).clone(true));
  object.rotation.y = rotateY;
  const bounds = new THREE.Box3().setFromObject(object, true);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.toArray().some((n) => !Number.isFinite(n) || n <= 0)) throw new Error(`에셋 ${id}의 크기가 올바르지 않습니다.`);
  const target = new THREE.Vector3();
  let scale = 1;
  if (fit) {
    if (Object.keys(fit).filter((key) => ['height', 'length', 'box'].includes(key)).length !== 1) throw new Error('fit에는 height, length, box 중 하나만 지정하세요.');
    if ('height' in fit) scale = fit.height / size.y;
    else if ('length' in fit) {
      if (!['x', 'y', 'z'].includes(fit.axis)) throw new Error('fit.axis는 x, y, z 중 하나여야 합니다.');
      scale = fit.length / size[fit.axis];
    } else {
      if (!fit.box?.isBox3 || fit.box.isEmpty()) throw new Error('fit.box에는 비어 있지 않은 THREE.Box3가 필요합니다.');
      const boxSize = fit.box.getSize(new THREE.Vector3());
      scale = Math.min(boxSize.x / size.x, boxSize.y / size.y, boxSize.z / size.z);
      fit.box.getCenter(target);
      target.y = fit.box.min.y;
    }
  }
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('맞출 크기는 0보다 큰 유한한 값이어야 합니다.');
  object.scale.setScalar(scale);
  bounds.setFromObject(object, true);
  const center = bounds.getCenter(new THREE.Vector3());
  object.position.set(target.x - center.x, target.y - bounds.min.y, target.z - center.z);
  object.userData.assetId = id;
  return object;
}

/** ./assets/textures/<이름>/의 Color/NormalGL/Roughness JPG로 표면 재질을 만든다. */
export async function loadSurface(ctx, name, { repeat = [1, 1] } = {}) {
  safeName(name);
  if (!Array.isArray(repeat) || repeat.length !== 2 || repeat.some((n) => !Number.isFinite(n) || n <= 0)) throw new Error('repeat에는 0보다 큰 반복 수 두 개가 필요합니다.');
  const { THREE } = ctx;
  const textures = await Promise.all(['Color', 'NormalGL', 'Roughness'].map(async (suffix) => {
    const texture = await ctx.textureLoader.loadAsync(`./assets/textures/${name}/${name}_${suffix}.jpg`);
    texture.colorSpace = suffix === 'Color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.fromArray(repeat);
    texture.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy();
    return texture;
  }));
  return new THREE.MeshStandardMaterial({ name, map: textures[0], normalMap: textures[1], roughnessMap: textures[2], roughness: 1 });
}
