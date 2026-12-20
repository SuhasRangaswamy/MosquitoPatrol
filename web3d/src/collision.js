// Collision against the house: a list of axis-aligned boxes (proposal 6.3).
// Every box is { min: Vector3, max: Vector3, name }. A uniform grid (1 m cells) keeps queries cheap
// once the house has many boxes; for one room a full scan would do, but the grid costs nothing.
import * as THREE from 'three';

const CELL = 1.0;

export class Colliders {
  constructor() {
    this.boxes = [];
    this.grid = new Map();
  }

  add(min, max, name = '') {
    const box = { min: min.clone(), max: max.clone(), name };
    this.boxes.push(box);
    for (let x = Math.floor(min.x / CELL); x <= Math.floor(max.x / CELL); x++)
      for (let y = Math.floor(min.y / CELL); y <= Math.floor(max.y / CELL); y++)
        for (let z = Math.floor(min.z / CELL); z <= Math.floor(max.z / CELL); z++) {
          const k = `${x},${y},${z}`;
          if (!this.grid.has(k)) this.grid.set(k, []);
          this.grid.get(k).push(box);
        }
    return box;
  }

  // Boxes whose grid cells touch the region [lo, hi].
  near(lo, hi) {
    const out = new Set();
    for (let x = Math.floor(lo.x / CELL); x <= Math.floor(hi.x / CELL); x++)
      for (let y = Math.floor(lo.y / CELL); y <= Math.floor(hi.y / CELL); y++)
        for (let z = Math.floor(lo.z / CELL); z <= Math.floor(hi.z / CELL); z++) {
          const list = this.grid.get(`${x},${y},${z}`);
          if (list) for (const b of list) out.add(b);
        }
    return out;
  }

  // Sphere vs boxes. Returns the deepest contact { normal, depth, box } or null.
  sphere(center, radius) {
    const r = new THREE.Vector3(radius, radius, radius);
    let best = null;
    for (const b of this.near(center.clone().sub(r), center.clone().add(r))) {
      const c = closestPoint(b, center);
      const d = center.clone().sub(c);
      const dist = d.length();
      let depth, normal;
      if (dist > 1e-6) {
        if (dist >= radius) continue;
        depth = radius - dist;
        normal = d.divideScalar(dist);
      } else {
        // Centre inside the box: push out through the nearest face.
        ({ normal, depth } = insideExit(b, center));
        depth += radius;
      }
      if (!best || depth > best.depth) best = { normal, depth, box: b };
    }
    return best;
  }

  // Segment from `from` along unit `dir` up to `maxDist`. Returns the nearest hit distance or maxDist.
  ray(from, dir, maxDist) {
    const to = from.clone().addScaledVector(dir, maxDist);
    const lo = from.clone().min(to), hi = from.clone().max(to);
    let t = maxDist;
    for (const b of this.near(lo, hi)) {
      const hit = rayBox(from, dir, b);
      if (hit !== null && hit < t) t = hit;
    }
    return t;
  }

  // True if the point is inside any box (used to check spawn points and the camera).
  contains(p) {
    for (const b of this.near(p, p)) {
      if (p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y && p.z > b.min.z && p.z < b.max.z) return true;
    }
    return false;
  }
}

function closestPoint(b, p) {
  return new THREE.Vector3(
    Math.max(b.min.x, Math.min(p.x, b.max.x)),
    Math.max(b.min.y, Math.min(p.y, b.max.y)),
    Math.max(b.min.z, Math.min(p.z, b.max.z)));
}

function insideExit(b, p) {
  const faces = [
    [p.x - b.min.x, new THREE.Vector3(-1, 0, 0)], [b.max.x - p.x, new THREE.Vector3(1, 0, 0)],
    [p.y - b.min.y, new THREE.Vector3(0, -1, 0)], [b.max.y - p.y, new THREE.Vector3(0, 1, 0)],
    [p.z - b.min.z, new THREE.Vector3(0, 0, -1)], [b.max.z - p.z, new THREE.Vector3(0, 0, 1)],
  ];
  faces.sort((a, c) => a[0] - c[0]);
  return { depth: faces[0][0], normal: faces[0][1] };
}

// Slab test. Returns the entry distance (>= 0) or null. A ray starting inside returns 0.
function rayBox(o, d, b) {
  let tmin = 0, tmax = Infinity;
  for (const a of ['x', 'y', 'z']) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < b.min[a] || o[a] > b.max[a]) return null;
    } else {
      let t1 = (b.min[a] - o[a]) / d[a], t2 = (b.max[a] - o[a]) / d[a];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}
