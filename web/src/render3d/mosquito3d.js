// Detailed mosquito, drawn instanced (stage 1 of the asset route, milestone M11).
// The static parts are baked into a few merged geometries; only the wings animate. All
// mosquitoes cost five draw calls in total, however many are on screen.
// Model faces -x (it flies left). Origin = hit-circle centre.
import * as THREE from 'three';
import { toyMat } from './style.js';

const CAPACITY = 64;

const dark = toyMat('#2b2b2b', { roughness: 0.5 });
const pale = toyMat('#d9d3c0', { roughness: 0.6 });
const eyeMat = toyMat('#7a1f1f', { roughness: 0.15, metalness: 0.2 });
const wingMat = new THREE.MeshStandardMaterial({
  color: '#ffffff', transparent: true, opacity: 0.6, side: THREE.DoubleSide,
  roughness: 0.2, depthWrite: false });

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

function buildGeometries() {
  const body = [
    ellipsoid(0, 0, 0, 13, 10, 10),                    // thorax
    ellipsoid(21, -3, 0, 15, 6.5, 6.5, -0.15),         // abdomen
    ellipsoid(-15, 0, 0, 7, 7, 7),                     // head
    segment([-21, -1, 0], [-37, -6, 0], 0.9),          // proboscis
  ];
  for (const z of [-2.5, 2.5]) body.push(segment([-19, 5, z], [-28, 14, z * 1.6], 0.6));   // antennae
  // Three pairs of two-segment legs: [hip x, knee dx, foot dx]
  for (const [x, kx, fx] of [[-6, -6, -9], [2, 1, 3], [10, 7, 12]]) {
    for (const z of [-3, 3]) {
      body.push(segment([x, -7, z], [x + kx, -14, z * 1.8], 0.8));
      body.push(segment([x + kx, -14, z * 1.8], [x + fx, -26, z * 2.4], 0.55));
    }
  }
  const stripes = [ellipsoid(17, -3.5, 0, 1.6, 6.9, 6.9, -0.15), ellipsoid(24, -4.3, 0, 1.6, 6.9, 6.9, -0.15)];
  const eyes = [ellipsoid(-17.5, 2.5, 4.6, 3.4, 3.4, 3.4), ellipsoid(-17.5, 2.5, -4.6, 3.4, 3.4, 3.4)];
  return { body: merge(body), stripes: merge(stripes), eyes: merge(eyes) };
}

// ---- instanced renderer ----

export function createMosquitoes() {
  const group = new THREE.Group();
  const geos = buildGeometries();
  const wingGeo = new THREE.PlaneGeometry(28, 10).translate(14, 0, 0); // hinged on its left edge

  const make = (geo, mat, shadow = true) => {
    const mesh = new THREE.InstancedMesh(geo, mat, CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const statics = [make(geos.body, dark), make(geos.stripes, pale), make(geos.eyes, eyeMat)];
  const wingA = make(wingGeo, wingMat, false), wingB = make(wingGeo, wingMat, false);

  const world = new THREE.Matrix4(), local = new THREE.Matrix4(), out = new THREE.Matrix4();
  const pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const quat = new THREE.Quaternion(), qa = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);

  group.userData.update = (mosquitoes) => {
    const n = Math.min(mosquitoes.length, CAPACITY);
    for (let i = 0; i < n; i++) {
      const m = mosquitoes[i];
      pos.set(m.x, -m.y, 0);
      quat.setFromAxisAngle(zAxis, Math.cos(m.t) * 0.15);   // leans with the wobble
      world.compose(pos, quat, one);
      for (const mesh of statics) mesh.setMatrixAt(i, world);

      const flap = Math.sin(m.t * 9);
      local.compose(new THREE.Vector3(-1, 8, 3), qa.setFromAxisAngle(zAxis, 0.7 + flap * 0.45), one);
      wingA.setMatrixAt(i, out.multiplyMatrices(world, local));
      local.compose(new THREE.Vector3(-1, 8, -3), qa.setFromAxisAngle(zAxis, 0.5 - flap * 0.35), one);
      wingB.setMatrixAt(i, out.multiplyMatrices(world, local));
    }
    for (const mesh of [...statics, wingA, wingB]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  return group;
}
