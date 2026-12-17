// Mosquito, drawn instanced (stage 1 of the asset route, milestone M11, reworked to look like a
// real mosquito rather than a fly): slim humped thorax, small head with large eyes, long straight
// proboscis, feathery antennae, a long segmented abdomen with pale bands, very long three-part
// legs, and narrow veined wings held back along the body that beat fast.
// Static parts are merged into three geometries and only the wings animate, so every mosquito on
// screen costs five draw calls in total.
// Model faces -x (it flies left). Origin = hit-circle centre.
import * as THREE from 'three';
import { toyMat } from './style.js';

const CAPACITY = 64;
const MODEL_SCALE = 0.6;   // drawn size; the hit circle (MOSQUITO.radius) is a little smaller than the body

const bodyMat = toyMat('#2e2925', { roughness: 0.55 });
const paleMat = toyMat('#d7d1c4', { roughness: 0.6 });
const eyeMat = toyMat('#241616', { roughness: 0.12, metalness: 0.3 });

const sphere = new THREE.SphereGeometry(1, 14, 10);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 6);
const Y = new THREE.Vector3(0, 1, 0);

// ---- part builders (each returns a geometry already placed in model space) ----

function ellipsoid(x, y, z, sx, sy, sz, rotZ = 0) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotZ), new THREE.Vector3(sx, sy, sz));
  return sphere.clone().applyMatrix4(m);
}

function segment(a, b, radius) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const m = new THREE.Matrix4().compose(va.clone().addScaledVector(dir, 0.5),
    new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize()), new THREE.Vector3(radius, len, radius));
  return cyl.clone().applyMatrix4(m);
}

function merge(geos) {
  const parts = geos.map((g) => g.toNonIndexed());
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// Legs as [hip, knee, ankle, foot] in the side view (x, y); `splay` pushes each joint out in z.
const LEGS = [
  [[-5, -4], [-15, -1], [-21, -14], [-24, -27]],   // front pair reaches forward
  [[0, -5], [3, -1], [5, -17], [6, -31]],          // middle pair hangs down
  [[6, -4], [15, -2], [24, -15], [34, -27]],       // hind pair trails behind
];
const SPLAY = [2.2, 6.5, 8, 9];

function buildGeometries() {
  const body = [
    ellipsoid(0, 1, 0, 8.5, 6.5, 6),                  // thorax with a raised back
    ellipsoid(-11, 0, 0, 4.3, 4.3, 4.3),              // head
    segment([-14, -0.5, 0], [-38, -3.6, 0], 0.55),    // proboscis: long, thin and straight
    segment([-14, -1, 1.6], [-24, -2.6, 1.3], 0.45),  // palps
    segment([-14, -1, -1.6], [-24, -2.6, -1.3], 0.45),
  ];
  const stripes = [];

  // Antennae with feathery plumes
  for (const z of [-1, 1]) {
    body.push(segment([-13, 3, z * 1.5], [-25, 9, z * 3.2], 0.35));
    body.push(ellipsoid(-19.5, 6.2, z * 2.4, 5, 1.5, 1.1, 0.5));
  }

  // Abdomen: seven tapering segments curving gently down, separated by pale bands
  for (let i = 0; i < 7; i++) {
    const x = 9 + i * 5.2, y = -0.5 * i - 0.1 * i * i + 0.5, r = 4.3 - i * 0.28;
    body.push(ellipsoid(x, y, 0, 3.5, r, r, -0.06 * i));
    if (i > 0) stripes.push(ellipsoid(x - 2.6, y + 0.3, 0, 0.8, r + 0.45, r + 0.45, -0.06 * i));
  }

  // Legs: femur, tibia, tarsus, with pale knees and ankles
  for (const leg of LEGS) {
    for (const z of [-1, 1]) {
      const p = leg.map(([x, y], i) => [x, y, z * SPLAY[i]]);
      body.push(segment(p[0], p[1], 0.6));
      body.push(segment(p[1], p[2], 0.45));
      body.push(segment(p[2], p[3], 0.32));
      stripes.push(ellipsoid(p[1][0], p[1][1], p[1][2], 1.1, 1.1, 1.1));
      stripes.push(ellipsoid(p[2][0], p[2][1], p[2][2], 0.9, 0.9, 0.9));
    }
  }

  const eyes = [ellipsoid(-12.6, 1.2, 3.3, 3.3, 3.6, 2.6), ellipsoid(-12.6, 1.2, -3.3, 3.3, 3.6, 2.6)];
  return { body: merge(body), stripes: merge(stripes), eyes: merge(eyes) };
}

// Wing membrane with veins and a fringe, painted once.
function wingTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(214,228,240,0.38)';
  g.beginPath(); g.ellipse(64, 16, 62, 14, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(70,80,95,0.8)';
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(2, 16); g.lineTo(118, 14); g.stroke();                        // main vein
  g.lineWidth = 0.9;
  for (const [x0, y0, x1, y1] of [[30, 16, 100, 5], [30, 16, 104, 9], [40, 16, 108, 22], [40, 16, 100, 27], [70, 15, 112, 16]]) {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();                      // branches
  }
  g.strokeStyle = 'rgba(70,80,95,0.5)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(64, 16, 62, 14, 0, 0, Math.PI * 2); g.stroke();              // rim
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- instanced renderer ----

export function createMosquitoes() {
  const group = new THREE.Group();
  const geos = buildGeometries();
  const wingGeo = new THREE.CircleGeometry(1, 24).scale(17, 3.8, 1).translate(16, 0, 0); // hinged at its left end
  const wingMat = new THREE.MeshStandardMaterial({
    map: wingTexture(), transparent: true, side: THREE.DoubleSide, roughness: 0.2, depthWrite: false });

  const make = (geo, mat, shadow = true) => {
    const mesh = new THREE.InstancedMesh(geo, mat, CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const statics = [make(geos.body, bodyMat), make(geos.stripes, paleMat), make(geos.eyes, eyeMat)];
  const wingA = make(wingGeo, wingMat, false), wingB = make(wingGeo, wingMat, false);

  const world = new THREE.Matrix4(), local = new THREE.Matrix4(), out = new THREE.Matrix4();
  const pos = new THREE.Vector3(), scale = new THREE.Vector3(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE);
  const one = new THREE.Vector3(1, 1, 1), hinge = new THREE.Vector3();
  const quat = new THREE.Quaternion(), qa = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
  const euler = new THREE.Euler(0, 0, 0, 'ZYX');
  const lean = new WeakMap();   // smoothed body tilt per mosquito, so the nose follows its path

  group.userData.update = (mosquitoes, dt = 0.016) => {
    const n = Math.min(mosquitoes.length, CAPACITY);
    for (let i = 0; i < n; i++) {
      const m = mosquitoes[i];
      // Point the nose along the direction of travel (it flies left, so down-left tilts the nose down).
      const want = Math.max(-0.8, Math.min(0.8, Math.asin(Math.max(-1, Math.min(1, m.vy / Math.hypot(m.speed, m.vy))))));
      const cur = lean.get(m) ?? want;
      const tilt = cur + (want - cur) * Math.min(1, dt * 8);
      lean.set(m, tilt);

      pos.set(m.x, -m.y, 0);
      quat.setFromAxisAngle(zAxis, tilt);
      world.compose(pos, quat, scale);
      for (const mesh of statics) mesh.setMatrixAt(i, world);

      // Fast, shallow wing beat with the wings splayed a little to each side
      const beat = Math.sin(m.t * 16);
      hinge.set(1, 6.5, 2.6);
      euler.set(0, -0.3, 0.3 + beat * 0.22);
      local.compose(hinge, qa.setFromEuler(euler), one);
      wingA.setMatrixAt(i, out.multiplyMatrices(world, local));
      hinge.set(1, 6.5, -2.6);
      euler.set(0, 0.3, 0.2 + Math.sin(m.t * 16 + 0.9) * 0.2);
      local.compose(hinge, qa.setFromEuler(euler), one);
      wingB.setMatrixAt(i, out.multiplyMatrices(world, local));
    }
    for (const mesh of [...statics, wingA, wingB]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  return group;
}
