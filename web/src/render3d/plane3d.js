// Toy airplane from primitives; +x is forward. Origin = hit-circle centre.
import * as THREE from 'three';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, ...extra });

function add(parent, geo, mat, x, y, z, rot) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function createPlane() {
  const root = new THREE.Group();   // placed at the game position
  const bank = new THREE.Group();   // bank / pitch from velocity
  const model = new THREE.Group();  // fixed viewing angle so the wings show from the side camera
  root.add(bank); bank.add(model);
  model.rotation.set(0.5, -0.3, 0);

  const body = std('#d94b4b'), dark = std('#b53a3a');
  const fus = add(model, new THREE.CapsuleGeometry(14, 72, 6, 20), body, 0, 0, 0, [0, 0, Math.PI / 2]);
  fus.scale.set(1, 1, 0.9);
  add(model, new THREE.BoxGeometry(34, 4, 130), dark, 6, -2, 0);                       // wings
  add(model, new THREE.BoxGeometry(14, 3, 50), dark, -46, 4, 0);                       // tailplane
  add(model, new THREE.BoxGeometry(18, 30, 3), dark, -46, 18, 0, [0, 0, 0.3]);         // fin
  const cockpit = add(model, new THREE.SphereGeometry(9, 20, 14),
    std('#bfe6ff', { transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.2 }), 18, 11, 0);
  cockpit.scale.set(1.5, 0.8, 0.95);
  for (const z of [-16, 16]) {                                                          // wheels
    add(model, new THREE.CylinderGeometry(1.5, 1.5, 12, 8), dark, 8, -18, z, [0, 0, 0.1]);
    add(model, new THREE.CylinderGeometry(7, 7, 5, 16), std('#2b2b2b'), 8, -25, z, [Math.PI / 2, 0, 0]);
  }

  const prop = new THREE.Group();
  prop.position.set(55, 0, 0);
  model.add(prop);
  add(prop, new THREE.SphereGeometry(6, 12, 10), std('#333333'), 0, 0, 0);
  add(prop, new THREE.BoxGeometry(2, 56, 8), std('#333333'), 0, 0, 0);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(28, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
  disc.rotation.y = Math.PI / 2;
  prop.add(disc);

  let px = null, py = null, pitch = 0, roll = 0;
  root.userData.update = (player, dt, playing) => {
    root.position.set(player.x, -player.y, 0);
    if (px !== null && dt > 0) {
      const vy = -(player.y - py) / dt;   // world-up velocity
      const vx = (player.x - px) / dt;
      const k = Math.min(1, dt * 10);
      pitch += (Math.max(-1, Math.min(1, vy / 900)) * 0.45 - pitch) * k;
      roll += (Math.max(-1, Math.min(1, vx / 900)) * 0.3 - roll) * k;
    }
    px = player.x; py = player.y;
    bank.rotation.z = pitch;
    bank.rotation.x = roll;
    if (playing) prop.rotation.x += dt * 50;
  };
  return root;
}
