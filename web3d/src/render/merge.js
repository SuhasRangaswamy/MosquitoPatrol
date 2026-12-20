// Merge the static meshes of a scene part into one mesh per material, so a furnished house costs a
// few dozen draw calls instead of a thousand. Only for things that never move. Meshes with several
// materials (the slab and stair boxes) are left as they are.
import * as THREE from 'three';

export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.userData.dynamic) return;
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });

  let before = 0, after = 0;
  const m = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    before += meshes.length;
    if (meshes.length < 2) { after += meshes.length; continue; }
    const parts = meshes.map((mesh) => {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      g.applyMatrix4(m.multiplyMatrices(toRoot, mesh.matrixWorld));
      return g;
    });
    const merged = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
      const out = new Float32Array(total * size);
      let offset = 0;
      for (const g of parts) {
        const a = g.attributes[name];
        if (a) out.set(a.array.subarray(0, g.attributes.position.count * size), offset);   // missing uv stays 0
        offset += g.attributes.position.count * size;
      }
      merged.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, meshes[0].material);
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    for (const old of meshes) {
      old.parent.remove(old);
      old.geometry.dispose();
    }
    parts.forEach((g) => g.dispose());
    root.add(mesh);
    after++;
  }
  // Empty groups left behind are harmless; drop them to keep the scene graph small.
  const empty = [];
  root.traverse((o) => { if (o !== root && o.isGroup && o.children.length === 0) empty.push(o); });
  empty.forEach((o) => o.parent.remove(o));
  return { before, after };
}
