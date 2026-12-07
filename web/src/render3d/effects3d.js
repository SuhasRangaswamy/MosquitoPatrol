// Hit effects: particle bursts (kill / hurt) and camera shake. Driven by game.events.
import * as THREE from 'three';

const CAPACITY = 192;
const GRAVITY = 900;

const KINDS = {
  kill: { count: 16, speed: [120, 420], life: [0.35, 0.7], size: [2.5, 5.5], colors: ['#ffd84a', '#2b2b2b', '#ffffff', '#ff9a3a'] },
  hit: { count: 26, speed: [160, 520], life: [0.45, 0.9], size: [3, 7], colors: ['#ff6a3a', '#ffd84a', '#d94b4b', '#ffffff'] },
};

export function createEffects(camera) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  for (let i = 0; i < CAPACITY; i++) mesh.setColorAt(i, new THREE.Color(1, 1, 1));

  const parts = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  const base = camera.position.clone();
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const target = base.clone().addScaledVector(dir, base.z);   // look-at point on the z = 0 plane
  let shakeTime = 0, shakeMax = 0, shakeAmp = 0;

  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), sc = new THREE.Vector3();
  const color = new THREE.Color();

  return {
    object: mesh,

    // (x, y) in logical coordinates
    burst(kind, x, y) {
      const k = KINDS[kind];
      for (let i = 0; i < k.count && parts.length < CAPACITY; i++) {
        const a = Math.random() * Math.PI * 2, sp = rand(...k.speed);
        const life = rand(...k.life);
        parts.push({ x, y: -y, z: rand(-6, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 80, vz: rand(-60, 60),
          life, max: life, size: rand(...k.size), color: k.colors[(Math.random() * k.colors.length) | 0] });
      }
    },

    shake(amplitude, seconds) {
      shakeAmp = amplitude; shakeTime = shakeMax = seconds;
    },

    update(dt) {
      let n = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vy -= GRAVITY * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        parts[n++] = p;
        pos.set(p.x, p.y, p.z);
        sc.setScalar(p.size * (p.life / p.max));
        mesh.setMatrixAt(n - 1, m4.compose(pos, quat, sc));
        mesh.setColorAt(n - 1, color.set(p.color));
      }
      parts.length = n;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

      // Camera shake: translate position and target together so the view direction is unchanged.
      let dx = 0, dy = 0;
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const f = (shakeTime / shakeMax) ** 2;
        dx = (Math.random() * 2 - 1) * shakeAmp * f;
        dy = (Math.random() * 2 - 1) * shakeAmp * f;
      }
      camera.position.set(base.x + dx, base.y + dy, base.z);
      camera.lookAt(target.x + dx, target.y + dy, target.z);
    },
  };
}
