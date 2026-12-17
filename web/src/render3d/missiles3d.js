// Missiles (web only): a small pool of modeled missiles that follow game.missiles, plus the
// model builder that the plane reuses for the missiles hanging under its wings.
// Model points along +x; origin = centre of the body.
import * as THREE from 'three';
import { toyMat } from './style.js';

const POOL = 8;

const white = toyMat('#eeeeee', { roughness: 0.35 });
const red = toyMat('#d94b4b', { roughness: 0.4 });
const dark = toyMat('#2b2b2b', { metalness: 0.5, roughness: 0.4 });

const bodyGeo = new THREE.CylinderGeometry(3.4, 3.4, 30, 14).rotateZ(-Math.PI / 2);
const noseGeo = new THREE.ConeGeometry(3.4, 10, 14).rotateZ(-Math.PI / 2);
const bandGeo = new THREE.CylinderGeometry(3.55, 3.55, 3, 14).rotateZ(-Math.PI / 2);
const nozzleGeo = new THREE.CylinderGeometry(2.4, 3, 3, 12).rotateZ(-Math.PI / 2);
const finA = new THREE.BoxGeometry(8, 13, 0.9);
const finB = new THREE.BoxGeometry(8, 0.9, 13);

export function createMissileModel() {
  const root = new THREE.Group();
  const spin = new THREE.Group();            // fins roll slowly in flight
  root.add(spin);
  const add = (geo, mat, x = 0, parent = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.x = x;
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  add(bodyGeo, white);
  add(noseGeo, red, 20);
  add(bandGeo, red, 4);
  add(nozzleGeo, dark, -16.5);
  add(finA, red, -12, spin);
  add(finB, red, -12, spin);
  root.userData.spin = spin;
  return root;
}

export function createMissiles() {
  const group = new THREE.Group();
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffb030', transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const flameGeo = new THREE.ConeGeometry(3, 20, 12).rotateZ(Math.PI / 2).translate(-27, 0, 0);
  const coreGeo = new THREE.ConeGeometry(1.5, 11, 10).rotateZ(Math.PI / 2).translate(-22, 0, 0);

  const slots = [];
  for (let i = 0; i < POOL; i++) {
    const model = createMissileModel();
    const flame = new THREE.Mesh(flameGeo, flameMat);
    const core = new THREE.Mesh(coreGeo, coreMat);
    model.add(flame, core);
    model.visible = false;
    group.add(model);
    slots.push({ model, flame, core });
  }

  group.userData.update = (missiles, dt) => {
    for (let i = 0; i < POOL; i++) {
      const s = slots[i], ms = missiles[i];
      s.model.visible = !!ms;
      if (!ms) continue;
      s.model.position.set(ms.x, -ms.y, 0);
      s.model.rotation.z = -ms.a;                          // game angle is clockwise; the world's is not
      s.model.userData.spin.rotation.x += dt * 8;
      const flicker = ms.ignited ? 0.8 + Math.random() * 0.45 : 0;
      s.flame.visible = s.core.visible = ms.ignited;
      s.flame.scale.set(flicker, 1 + (flicker - 1) * 0.5, 1 + (flicker - 1) * 0.5);
      s.core.scale.set(flicker, 1, 1);
    }
  };
  return group;
}
