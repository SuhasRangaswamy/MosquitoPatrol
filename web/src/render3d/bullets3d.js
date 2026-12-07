import * as THREE from 'three';
import { BULLET } from '../config.js';

const CAPACITY = 64;

export function createBullets() {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(BULLET.radius, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb800', emissiveIntensity: 0.9, roughness: 0.4 }),
    CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const m4 = new THREE.Matrix4();
  const stretch = new THREE.Vector3(1.5, 1, 1);
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  mesh.userData.update = (bullets) => {
    const n = Math.min(bullets.length, CAPACITY);
    for (let i = 0; i < n; i++) {
      pos.set(bullets[i].x, -bullets[i].y, 0);
      m4.compose(pos, quat, stretch);
      mesh.setMatrixAt(i, m4);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}
