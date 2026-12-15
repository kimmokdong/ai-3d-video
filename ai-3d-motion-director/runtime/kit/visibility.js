// 지정한 대상의 단독 실루엣과 주변 물체를 그린 뒤 남은 픽셀 수를 비교한다.
// 불투명 메시의 근사 검사다. 유리, 셰이더, 합성 효과, HTML 글자는 눈으로 확인한다.
export function visibilityMask(THREE, renderer, scene, camera, subject, aspect) {
  const width = 256, height = Math.round(width / aspect);
  const target = new THREE.WebGLRenderTarget(width, height);
  const pixels = new Uint8Array(width * height * 4);
  const saved = [], occluders = [], materials = new Map();
  const members = new Set();
  subject.traverse(o => members.add(o));
  const old = { target: renderer.getRenderTarget(), background: scene.background, fog: scene.fog,
    shadow: renderer.shadowMap.autoUpdate };
  const replace = (m, hero) => {
    const skip = !m.visible || m.opacity < 0.5 || m.transmission > 0.5 || m.isShaderMaterial && !m.userData?.animeConverted;
    const key = [hero, m.side, skip].join('/');
    if (!materials.has(key)) materials.set(key, new THREE.MeshBasicMaterial({
      color: hero ? 0xffffff : 0, toneMapped: false, side: m.side, visible: !skip
    }));
    return materials.get(key);
  };
  function count() {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    let n = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 127) n++;
    return n;
  }
  try {
    renderer.shadowMap.autoUpdate = false;
    scene.background = new THREE.Color(0);
    scene.fog = null;
    scene.traverseVisible(o => {
      if (!o.material) return;
      const hero = members.has(o);
      saved.push([o, o.material]);
      const swap = m => {
        const mask = replace(m, hero);
        if (!hero) occluders.push(mask);
        return mask;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    const visible = count();
    for (const m of occluders) m.visible = false;
    const alone = count();
    return { visible, alone, ratio: alone >= 8 ? Math.min(1, +(visible / alone).toFixed(3)) : null };
  } finally {
    renderer.setRenderTarget(old.target);
    renderer.shadowMap.autoUpdate = old.shadow;
    scene.background = old.background;
    scene.fog = old.fog;
    for (const [o, material] of saved) o.material = material;
    for (const m of materials.values()) m.dispose();
    target.dispose();
  }
}
