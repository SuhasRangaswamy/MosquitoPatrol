// ?debug: draws every collision box as a wireframe and the helicopter's collision sphere.
import * as THREE from 'three';
import { HELI } from './config.js';

export function createDebugView(scene, colliders) {
  const positions = [];
  for (const b of colliders.boxes) {
    const { min: a, max: c } = b;
    const p = [
      [a.x, a.y, a.z], [c.x, a.y, a.z], [c.x, a.y, c.z], [a.x, a.y, c.z],
      [a.x, c.y, a.z], [c.x, c.y, a.z], [c.x, c.y, c.z], [a.x, c.y, c.z],
    ];
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) {
      positions.push(...p[i], ...p[j]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const boxes = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x00e0ff, depthTest: false, transparent: true, opacity: 0.55 }));
  boxes.renderOrder = 10;
  scene.add(boxes);

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(HELI.radius, 16, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe14a, wireframe: true, depthTest: false, transparent: true, opacity: 0.6 }));
  sphere.renderOrder = 11;
  scene.add(sphere);

  return { update(position) { sphere.position.copy(position); } };
}
