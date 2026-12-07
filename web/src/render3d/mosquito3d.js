// Mosquito from primitives; faces -x (it flies left). Origin = hit-circle centre.
// One Group per mosquito for now; becomes instanced when M11 swaps in the final model.
import * as THREE from 'three';

const bodyMat = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6 });
const wingMat = new THREE.MeshStandardMaterial({
  color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide, roughness: 0.3, depthWrite: false });
const sphere = new THREE.SphereGeometry(1, 14, 10);
const leg = new THREE.CylinderGeometry(0.9, 0.6, 1, 6);
const wingGeo = new THREE.PlaneGeometry(26, 9).translate(13, 0, 0); // hinge on the left edge

function part(parent, geo, mat, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function createMosquito() {
  const g = new THREE.Group();
  part(g, sphere, bodyMat, 2, 0, 0, 14, 9, 9);      // thorax
  part(g, sphere, bodyMat, 18, -2, 0, 11, 6, 6);    // abdomen
  part(g, sphere, bodyMat, -14, 0, 0, 7, 7, 7);     // head
  const prob = part(g, leg, bodyMat, -28, -3, 0, 1, 20, 1);
  prob.rotation.z = Math.PI / 2 + 0.25;
  const legs = [[-6, -0.3], [4, 0], [12, 0.3]];
  for (const [x, a] of legs) {
    const l = part(g, leg, bodyMat, x, -15, 0, 1, 16, 1);
    l.rotation.z = a;
  }
  const wings = [0, 1].map((i) => {
    const w = new THREE.Mesh(wingGeo, wingMat);
    w.position.set(-2, 8, i ? -3 : 3);
    g.add(w);
    return w;
  });
  g.userData.update = (m) => {
    g.position.set(m.x, -m.y, 0);
    const flap = Math.sin(m.t * 9);
    wings[0].rotation.z = 0.7 + flap * 0.45;
    wings[1].rotation.z = 0.5 - flap * 0.35;
    g.rotation.z = Math.cos(m.t) * 0.15;            // follows the wobble slightly
  };
  return g;
}
