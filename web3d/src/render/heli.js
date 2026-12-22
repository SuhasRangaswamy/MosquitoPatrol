// Toy helicopter gunship built from primitives. +x is forward, +y up, +z to the right; the origin is
// the centre of the collision sphere (radius HELI.radius). Skids at y = -0.072, rotor at y = +0.056.
// Parts: olive fuselage with a glass canopy, tail boom with fin and spinning tail rotor, a four-blade main
// rotor (with a faint disc when it spins fast), skids, stub wings with two rocket pods, a chin gun.
// userData.update(dt, spin) turns the rotors; spin 0..1 is the rotor speed (idle on the floor to full).
import * as THREE from 'three';
import { toyMat } from './style.js';
import { HELI } from '../config.js';

const OLIVE = '#5f7040', DARK = '#3a4527', YELLOW = '#e0b84a', METAL = '#44484c', CREAM = '#ece4cc', RED = '#d94b4b';

function add(parent, geo, mat, x = 0, y = 0, z = 0, rot) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  parent.add(m);
  return m;
}

const sphere = new THREE.SphereGeometry(1, 20, 14);
const cyl = (r, len, seg = 10) => new THREE.CylinderGeometry(r, r, len, seg);

// A cylinder between two points.
function rod(parent, a, b, r, mat) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va), len = dir.length();
  const m = add(parent, cyl(r, len, 8), mat, ...va.clone().addScaledVector(dir, 0.5).toArray());
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// The Blender-made model (assets/models/viper.glb from assets/src/viper/, huey.glb from
// assets/src/build_huey.py): same frame and
// size as the code-built one. Nodes "main_rotor" and "tail_rotor" are spun; everything else is the body.
function fromModel(scene) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(scene);
  scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  const main = scene.getObjectByName('main_rotor'), tail = scene.getObjectByName('tail_rotor');
  const discMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.12, 48), discMat);
  disc.rotation.x = -Math.PI / 2;
  main.add(disc);
  let angle = 0;
  root.userData.update = (dt, spin = 1) => {
    angle += (HELI.idleRotor + (HELI.rotorSpeed - HELI.idleRotor) * spin) * dt;
    main.rotation.y = angle;
    tail.rotation.z = angle * 1.6;
    discMat.opacity = 0.05 + 0.1 * spin;
  };
  root.userData.body = body;
  return root;
}

// model: the loaded glTF scene (or null for the all-code helicopter).
export function createHeli(model = null) {
  if (model && model.getObjectByName('main_rotor') && model.getObjectByName('tail_rotor')) return fromModel(model);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const olive = toyMat(OLIVE), dark = toyMat(DARK), yellow = toyMat(YELLOW), metal = toyMat(METAL, { roughness: 0.4, metalness: 0.4 });
  const glass = toyMat('#9fd8ff', { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.72 });

  // Fuselage: a long egg, a darker belly, a nose cone.
  add(body, sphere, olive, 0.004, -0.008, 0).scale.set(0.066, 0.034, 0.034);
  add(body, sphere, dark, 0.004, -0.026, 0).scale.set(0.058, 0.014, 0.026);
  // Canopy
  add(body, sphere, glass, 0.04, 0.008, 0).scale.set(0.03, 0.026, 0.027);
  // Engine hump behind the canopy and the intake
  add(body, sphere, dark, -0.018, 0.028, 0).scale.set(0.028, 0.016, 0.022);
  // Tail boom, fin, stabiliser
  rod(body, [-0.05, 0.002, 0], [-0.165, 0.012, 0], 0.0095, olive);
  add(body, new THREE.BoxGeometry(0.03, 0.044, 0.005), olive, -0.162, 0.03, 0).rotation.z = 0.35;
  add(body, new THREE.BoxGeometry(0.02, 0.003, 0.05), dark, -0.14, 0.012, 0);
  // Mast
  add(body, cyl(0.005, 0.03, 8), metal, 0, 0.044, 0);

  // Skids with two struts each
  for (const z of [-0.032, 0.032]) {
    rod(body, [-0.06, -0.072, z], [0.06, -0.072, z], 0.0034, metal);
    rod(body, [0.045, -0.072, z], [0.035, -0.03, z * 0.7], 0.0028, metal);
    rod(body, [-0.04, -0.072, z], [-0.03, -0.03, z * 0.7], 0.0028, metal);
  }

  // Stub wings with a rocket pod on each end (rockets show their white noses)
  add(body, new THREE.BoxGeometry(0.03, 0.005, 0.13), dark, -0.004, -0.014, 0);
  for (const z of [-0.052, 0.052]) {
    add(body, cyl(0.009, 0.04, 12), olive, 0.006, -0.026, z, [0, 0, Math.PI / 2]);
    for (const [dy, dz] of [[0.003, 0.003], [0.003, -0.003], [-0.003, 0.003], [-0.003, -0.003]]) {
      add(body, cyl(0.0022, 0.012, 8), toyMat(CREAM), 0.028, -0.026 + dy, z + dz, [0, 0, Math.PI / 2]);
      add(body, new THREE.ConeGeometry(0.0022, 0.005, 8), toyMat(RED), 0.0365, -0.026 + dy, z + dz, [0, 0, -Math.PI / 2]);
    }
  }

  // Chin gun: a turret ball and a barrel
  add(body, sphere, metal, 0.05, -0.027, 0).scale.set(0.011, 0.009, 0.009);
  add(body, cyl(0.0028, 0.04, 8), metal, 0.074, -0.028, 0, [0, 0, Math.PI / 2]);

  // Main rotor: hub, four blades, faint disc
  const main = new THREE.Group();
  main.position.set(0, 0.06, 0);
  body.add(main);
  add(main, cyl(0.007, 0.01, 10), yellow, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const blade = add(main, new THREE.BoxGeometry(0.078, 0.0016, 0.011), toyMat('#2b2b2b'), 0.043, 0, 0);
    const pivot = new THREE.Group();
    main.add(pivot);
    main.remove(blade);
    pivot.add(blade);
    pivot.rotation.y = (i * Math.PI) / 2;
    blade.castShadow = false;
  }
  const discMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.082, 40), discMat);
  disc.rotation.x = -Math.PI / 2;
  main.add(disc);

  // Tail rotor
  const tail = new THREE.Group();
  tail.position.set(-0.168, 0.02, 0.012);
  body.add(tail);
  add(tail, cyl(0.003, 0.008, 8), yellow, 0, 0, 0, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.034, 0.0016), toyMat('#2b2b2b'));
    blade.rotation.z = i * Math.PI / 2;
    tail.add(blade);
  }

  // Everything sits on the skids: the collision sphere touches the floor where the skids do.
  let angle = 0;
  root.userData.update = (dt, spin = 1) => {
    const speed = HELI.idleRotor + (HELI.rotorSpeed - HELI.idleRotor) * spin;
    angle += speed * dt;
    main.rotation.y = angle;
    tail.rotation.z = angle * 1.6;
    discMat.opacity = 0.05 + 0.1 * spin;
  };
  root.userData.body = body;
  return root;
}
