// Bullets with a glowing tracer behind each one. Both are instanced.
import * as THREE from 'three';
import { BULLET } from '../config.js';

const CAPACITY = 64;
const TRAIL = { length: 46, height: 9 };

function tracerTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 16;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(255,184,0,0)'); gr.addColorStop(1, 'rgba(255,216,74,0.85)');
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(32, 8, 32, 7, 0, 0, Math.PI * 2); g.fill();
  return new THREE.CanvasTexture(c);
}

export function createBullets() {
  const group = new THREE.Group();

  const core = new THREE.InstancedMesh(
    new THREE.SphereGeometry(BULLET.radius, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb800', emissiveIntensity: 0.9, roughness: 0.4 }),
    CAPACITY);
  const trail = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tracerTexture(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    CAPACITY);
  for (const m of [core, trail]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; }
  core.castShadow = true;
  group.add(core, trail);

  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion();
  const stretch = new THREE.Vector3(1.5, 1, 1);
  const trailScale = new THREE.Vector3(TRAIL.length, TRAIL.height, 1);
  group.userData.update = (bullets) => {
    const n = Math.min(bullets.length, CAPACITY);
    for (let i = 0; i < n; i++) {
      pos.set(bullets[i].x, -bullets[i].y, 0);
      core.setMatrixAt(i, m4.compose(pos, quat, stretch));
      pos.x -= TRAIL.length / 2 + 4;
      pos.z = 3;
      trail.setMatrixAt(i, m4.compose(pos, quat, trailScale));
    }
    for (const m of [core, trail]) { m.count = n; m.instanceMatrix.needsUpdate = true; }
  };
  return group;
}
