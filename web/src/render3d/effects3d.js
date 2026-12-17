// Hit effects: particle bursts (kill, hurt, missile launch and blast), missile smoke trails,
// shockwave rings and camera shake. Driven by game.events and game.missiles.
import * as THREE from 'three';

const CAPACITY = 420;
const GRAVITY = 900;
const RING_POOL = 4;

// g = gravity multiplier (negative: rises, like smoke)
const KINDS = {
  kill: { count: 16, speed: [120, 420], life: [0.35, 0.7], size: [2.5, 5.5], g: 1, colors: ['#ffd84a', '#2b2b2b', '#ffffff', '#ff9a3a'] },
  hit: { count: 26, speed: [160, 520], life: [0.45, 0.9], size: [3, 7], g: 1, colors: ['#ff6a3a', '#ffd84a', '#d94b4b', '#ffffff'] },
  blast: { count: 70, speed: [150, 760], life: [0.4, 1.0], size: [4, 12], g: 0.35, colors: ['#ffb030', '#ffd84a', '#ff6a3a', '#6a6a6a', '#ffffff'] },
  launch: { count: 8, speed: [40, 170], life: [0.2, 0.45], size: [2, 4.5], g: 0, colors: ['#ffd84a', '#cfcfcf', '#ffffff'] },
};
const SMOKE_COLORS = ['#d8d8d8', '#b8b8b8', '#9a9a9a'];

export function createEffects(camera) {
  const group = new THREE.Group();

  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  for (let i = 0; i < CAPACITY; i++) mesh.setColorAt(i, new THREE.Color(1, 1, 1));
  group.add(mesh);

  // Shockwave rings (flat rings facing the camera that expand and fade)
  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
  for (let i = 0; i < RING_POOL; i++) {
    const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: '#ffcf6a', transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    r.visible = false;
    r.userData = { life: 0, max: 0.4, radius: 80 };
    group.add(r);
    rings.push(r);
  }

  const parts = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  let shakeTime = 0, shakeMax = 0, shakeAmp = 0;

  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), sc = new THREE.Vector3();
  const color = new THREE.Color();

  return {
    object: group,

    // (x, y) in logical coordinates. Unknown kinds are ignored.
    burst(kind, x, y) {
      const k = KINDS[kind];
      if (!k) return;
      for (let i = 0; i < k.count && parts.length < CAPACITY; i++) {
        const a = Math.random() * Math.PI * 2, sp = rand(...k.speed);
        const life = rand(...k.life);
        parts.push({ x, y: -y, z: rand(-6, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 80, vz: rand(-60, 60),
          life, max: life, size: rand(...k.size), g: k.g, color: k.colors[(Math.random() * k.colors.length) | 0] });
      }
    },

    // One puff of missile exhaust smoke at a logical position.
    smoke(x, y) {
      if (parts.length >= CAPACITY) return;
      const life = rand(0.45, 0.8);
      parts.push({ x, y: -y, z: rand(-3, 3), vx: rand(-25, 25), vy: rand(-10, 30), vz: 0,
        life, max: life, size: rand(3.5, 6), g: -0.15, color: SMOKE_COLORS[(Math.random() * 3) | 0] });
    },

    shockwave(x, y, radius) {
      const r = rings.find((q) => !q.visible) || rings[0];
      r.position.set(x, -y, 4);
      r.userData.life = r.userData.max;
      r.userData.radius = radius;
      r.visible = true;
    },

    shake(amplitude, seconds) {
      if (amplitude * amplitude * seconds < shakeAmp * shakeAmp * shakeTime) return; // keep the bigger shake going
      shakeAmp = amplitude; shakeTime = shakeMax = seconds;
    },

    update(dt) {
      let n = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vy -= GRAVITY * p.g * dt;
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

      for (const r of rings) {
        if (!r.visible) continue;
        const u = r.userData;
        u.life -= dt;
        if (u.life <= 0) { r.visible = false; continue; }
        const k = 1 - u.life / u.max;
        r.scale.setScalar(u.radius * (0.25 + 0.85 * k));
        r.material.opacity = 0.85 * (1 - k);
      }

      // Camera shake: translate position and target together so the view direction is unchanged.
      let dx = 0, dy = 0;
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const f = (shakeTime / shakeMax) ** 2;
        dx = (Math.random() * 2 - 1) * shakeAmp * f;
        dy = (Math.random() * 2 - 1) * shakeAmp * f;
      }
      const base = camera.userData.base, look = camera.userData.look;   // set by scene.js; they follow the view width
      camera.position.set(base.x + dx, base.y + dy, base.z);
      camera.lookAt(look.x + dx, look.y + dy, look.z);
    },
  };
}
