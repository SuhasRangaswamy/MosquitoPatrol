// Toy biplane built from primitives. Ported from web/src/render3d/plane3d.js (2D game, milestone M9):
// the missiles, the fixed side-view angle and the 2D-driven bank are gone; the flight model now
// sets the orientation. Built in "model units" (about 1 unit = 2.7 mm) and scaled to FLIGHT.wingspan.
// +x is forward, +y up, +z the right wing; origin = centre of the collision sphere.
import * as THREE from 'three';
import { PALETTE as C, toyMat } from './style.js';
import { FLIGHT } from '../config.js';

const MODEL_SPAN = 130;   // wingspan in model units (wing planform reaches z = +-65)
const WHEEL_BOTTOM = 32.8; // model units from the origin down to the bottom of the tyres (y -24 - 6 - 2.8)

// ---- helpers ----

function add(parent, geo, mat, x = 0, y = 0, z = 0, rot) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Flat wing-like plate from a planform given as [x, z] points; thickness along y.
function planform(points, thickness) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => (i ? shape.lineTo(x, z) : shape.moveTo(x, z)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);          // shape y -> -z, extrusion -> +y
  geo.translate(0, -thickness / 2, 0);
  return geo;
}

// Cylinder between two points.
function strut(parent, a, b, radius, mat) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 8), mat);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  parent.add(m);
}

// Fuselage profile: [position along x, radius], tail to nose.
const PROFILE = [[-54, 2], [-48, 3.6], [-36, 6.5], [-22, 10.5], [-8, 13.5], [6, 14.5],
  [20, 14.5], [32, 14], [40, 13.5], [46, 11], [50, 6], [52, 0.1]];

function radiusAt(x) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [x1, r1] = PROFILE[i], [x0, r0] = PROFILE[i - 1];
    if (x <= x1) return r0 + ((x - x0) / (x1 - x0)) * (r1 - r0);
  }
  return 0;
}

function band(parent, x, width, color, grow = 0.5) {
  const geo = new THREE.CylinderGeometry(
    radiusAt(x + width / 2) + grow, radiusAt(x - width / 2) + grow, width, 28, 1, true);
  geo.rotateZ(-Math.PI / 2);
  add(parent, geo, toyMat(color), x, 0, 0).castShadow = false;
}

// ---- model ----

export function createPlane() {
  const root = new THREE.Group();   // position + orientation from the flight model
  const model = new THREE.Group();  // model units -> metres
  root.add(model);
  model.scale.setScalar(FLIGHT.wingspan / MODEL_SPAN);
  // On the ground the collision sphere's centre rides FLIGHT.radius above the surface; shift the model
  // so the bottom of the tyres (WHEEL_BOTTOM below the origin) touches it.
  model.position.y = (WHEEL_BOTTOM * FLIGHT.wingspan) / MODEL_SPAN - FLIGHT.radius;

  const red = toyMat(C.planeRed), dark = toyMat(C.planeDarkRed), cream = toyMat(C.cream);
  const black = toyMat(C.charcoal), metal = toyMat(C.metal, { metalness: 0.7, roughness: 0.35 });

  // Fuselage: lathe profile, with cream stripes and a metal engine cowl
  const body = new THREE.LatheGeometry(PROFILE.map(([x, r]) => new THREE.Vector2(r, x)), 32);
  body.rotateZ(-Math.PI / 2);
  add(model, body, red);
  band(model, -18, 6, C.cream);
  band(model, -9, 2.5, C.cream);
  const cowl = new THREE.CylinderGeometry(14.7, 14.7, 9, 28).rotateZ(-Math.PI / 2);
  add(model, cowl, metal, 38, 0, 0);
  for (const dy of [-4, 4]) {                                            // exhaust stubs
    const e = new THREE.CylinderGeometry(1.6, 1.6, 8, 8).rotateX(Math.PI / 2);
    add(model, e, black, 34, dy, 14.5);
  }

  // Wings: lower and upper, struts between them, roundels on top of the upper wing
  const wingPlan = [[16, 6], [13, 58], [8, 65], [-4, 65], [-9, 58], [-16, 6],
    [-16, -6], [-9, -58], [-4, -65], [8, -65], [13, -58], [16, -6]];
  add(model, planform(wingPlan, 4), red, 8, -6, 0);
  const upperWing = add(model, planform(wingPlan, 4), red, 14, 22, 0);
  upperWing.scale.set(0.95, 1, 0.95);
  for (const z of [-38, 38]) {
    const r1 = new THREE.Mesh(new THREE.CircleGeometry(8, 24).rotateX(-Math.PI / 2), cream);
    r1.position.set(12, 25.2, z);
    const r2 = new THREE.Mesh(new THREE.CircleGeometry(4.2, 20).rotateX(-Math.PI / 2), dark);
    r2.position.set(12, 25.3, z);
    model.add(r1, r2);
    strut(model, [10, -4, z * 0.95], [16, 21, z * 0.95], 1.1, black);    // interplane struts
    strut(model, [4, -4, z * 0.95], [10, 21, z * 0.95], 1.1, black);
  }
  for (const z of [-6, 6]) strut(model, [6, 12, z * 0.8], [13, 21, z], 1.3, black); // cabane

  // Tail: stabilizer, fin and rudder stripe
  add(model, planform([[8, 5], [6, 24], [0, 26], [-8, 24], [-9, 5], [-9, -5], [-8, -24],
    [0, -26], [6, -24], [8, -5]], 3), red, -46, 3, 0);
  const finShape = new THREE.Shape();
  [[10, 0], [6, 28], [-2, 32], [-10, 28], [-12, 0]].forEach(([x, y], i) => (i ? finShape.lineTo(x, y) : finShape.moveTo(x, y)));
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 3, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 2 });
  finGeo.translate(0, 0, -1.5);
  add(model, finGeo, red, -44, 5, 0);
  add(model, new THREE.BoxGeometry(5, 18, 4.6), cream, -52.5, 20, 0, [0, 0, 0.15]);
  strut(model, [-50, -2, 0], [-54, -9, 0], 1.2, black);                  // tail skid

  // Open cockpit: rim, dark interior, windscreen, pilot with helmet, goggles and scarf
  const rim = add(model, new THREE.TorusGeometry(7, 1.6, 8, 24).rotateX(Math.PI / 2), dark, 4, 13.5, 0);
  rim.scale.set(1.6, 1, 1);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(7, 24).rotateX(-Math.PI / 2), toyMat('#3a2a22'));
  hole.position.set(4, 13.4, 0); hole.scale.set(1.6, 1, 1);
  model.add(hole);
  add(model, new THREE.BoxGeometry(0.8, 7, 11), toyMat(C.glass, { transparent: true, opacity: 0.55, roughness: 0.1 }), 14, 17, 0, [0, 0, -0.6]).castShadow = false;
  const pilot = new THREE.Group();
  pilot.position.set(3, 14, 0);
  model.add(pilot);
  add(pilot, new THREE.SphereGeometry(5, 18, 14), toyMat(C.skin), 0, 7, 0);
  add(pilot, new THREE.SphereGeometry(5.5, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), toyMat(C.leather), -0.4, 7.4, 0);
  for (const z of [-2.4, 2.4]) {
    add(pilot, new THREE.CylinderGeometry(1.7, 1.7, 1.6, 12).rotateZ(Math.PI / 2), black, 4.6, 7.8, z);
    add(pilot, new THREE.CylinderGeometry(1.2, 1.2, 1.7, 12).rotateZ(Math.PI / 2), toyMat(C.glass, { roughness: 0.1 }), 4.8, 7.8, z);
  }
  add(pilot, new THREE.BoxGeometry(9, 2.2, 2.2), red, -6, 3.5, 0);       // scarf (fluttered in update)
  const scarf = pilot.children[pilot.children.length - 1];
  scarf.geometry.translate(-4.5, 0, 0);
  scarf.position.set(-4, 3.5, 0);

  // Landing gear: V struts, tyres, hubs
  for (const z of [-15, 15]) {
    strut(model, [8, -10, z * 0.35], [12, -23, z], 1.1, black);
    strut(model, [16, -10, z * 0.35], [12, -23, z], 1.1, black);
    add(model, new THREE.TorusGeometry(6, 2.8, 10, 20), black, 12, -24, z);
    add(model, new THREE.CylinderGeometry(3.6, 3.6, 3.2, 14).rotateX(Math.PI / 2), cream, 12, -24, z);
  }

  // Propeller: spinner, two twisted blades with cream tips, blur disc
  const prop = new THREE.Group();
  prop.position.set(46, 0, 0);
  model.add(prop);
  add(prop, new THREE.ConeGeometry(6.5, 13, 18).rotateZ(-Math.PI / 2), metal, 7, 0, 0);
  const blades = new THREE.Group();
  blades.position.x = 3;
  prop.add(blades);
  for (const s of [-1, 1]) {
    const blade = add(blades, new THREE.BoxGeometry(1.6, 24, 6.5), black, 0, s * 15, 0, [0, 0.35, 0]);
    add(blades, new THREE.BoxGeometry(1.7, 5, 6.7), cream, 0, s * 25.5, 0, [0, 0.35, 0]);
    blade.castShadow = true;
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(30, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  disc.rotation.y = Math.PI / 2;
  disc.position.x = 3;
  prop.add(disc);

  // ---- animation ----
  let time = 0;
  root.userData.update = (dt, throttle, running) => {
    time += dt;
    scarf.rotation.z = 0.25 + Math.sin(time * 14) * 0.18;
    scarf.rotation.y = Math.sin(time * 11) * 0.2;
    if (running) blades.rotation.x += dt * (30 + throttle * 40);
    disc.material.opacity = running ? 0.06 + throttle * 0.08 : 0;
  };
  return root;
}
