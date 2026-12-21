// Instanced renderers for bullets (a glowing streak along the flight direction) and particles
// (sparks and pops: tiny additive spheres that fade by darkening).
import * as THREE from 'three';
import { BULLET } from '../config.js';

export function createBullets() {
  const CAP = 96;
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd84a' }), CAP);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.count = 0;
  group.add(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  group.userData.update = (list) => {
    const n = Math.min(list.length, CAP);
    for (let i = 0; i < n; i++) {
      const b = list[i];
      q.setFromUnitVectors(X, b.dir);
      s.set(BULLET.length, BULLET.radius, BULLET.radius);      // long along the flight direction
      m4.compose(b.pos, q, s);
      mesh.setMatrixAt(i, m4);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  };
  return group;
}

// Rockets: a small white body with a red nose cone, drawn as two instanced meshes.
export function createRockets() {
  const CAP = 16;
  const group = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.032, 8).rotateZ(-Math.PI / 2);
  const noseGeo = new THREE.ConeGeometry(0.0035, 0.01, 8).rotateZ(-Math.PI / 2).translate(0.021, 0, 0);
  const body = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ color: '#ece4cc', roughness: 0.5 }), CAP);
  const nose = new THREE.InstancedMesh(noseGeo, new THREE.MeshStandardMaterial({ color: '#d94b4b', roughness: 0.5 }), CAP);
  for (const m of [body, nose]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; group.add(m); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0);
  group.userData.update = (list) => {
    const n = Math.min(list.length, CAP);
    for (let i = 0; i < n; i++) {
      q.setFromUnitVectors(X, list[i].dir);
      m4.compose(list[i].pos, q, one);
      body.setMatrixAt(i, m4); nose.setMatrixAt(i, m4);
    }
    for (const m of [body, nose]) { m.count = n; m.instanceMatrix.needsUpdate = true; }
  };
  return group;
}

// Particles: { pos, vel, life, max, r, color:[r,g,b] }, owned by gun.js and drawn here.
export function createParticles() {
  const CAP = 300;
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4),
    new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), CAP);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  mesh.frustumCulled = false; mesh.count = 0;
  group.add(mesh);
  const m4 = new THREE.Matrix4(), s = new THREE.Vector3(), c = new THREE.Color(), id = new THREE.Quaternion();
  group.userData.update = (list) => {
    const n = Math.min(list.length, CAP);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      const k = p.life / p.max;                       // 1 -> 0
      s.setScalar(p.r * (0.4 + 0.6 * k));
      m4.compose(p.pos, id, s);
      mesh.setMatrixAt(i, m4);
      c.setRGB(p.color[0] * k, p.color[1] * k, p.color[2] * k);
      mesh.setColorAt(i, c);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  };
  return group;
}
