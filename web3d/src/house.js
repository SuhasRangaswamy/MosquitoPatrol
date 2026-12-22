// The house, built in code (stage 1 of the asset route; a Blender house.glb replaces it at P4).
//
// Two floors, 14 x 10 m, centred on x = 0, z = 0; north is -z. Ground floor at y = 0 with a 2.7 m
// ceiling; a 0.3 m slab; the upper floor at y = 3.0 with a 2.6 m ceiling.
//
//   Ground floor                         Upper floor
//   +-------------+---------------+       +----------------------------+
//   | HALL stairs |   KITCHEN     |       | LANDING  [stairwell]       |   z = -5 (north)
//   |    =====>   |   island      |       |          railing           |
//   +---arch------+------arch-----+ z = 0 +----door------------door----+
//   |  LIVING        |   DINING   |       |  BEDROOM     |door| PLAYROOM|
//   +----------------+------------+       +--------------+----+--------+   z = +5 (south)
//   x = -7                       x = 7
//
// Furniture is built around its own origin and placed with a position and a quarter-turn. Every
// solid piece is registered by name, and once everything is placed its collision box (COL_<name>)
// is taken from the mesh's world bounds, so nothing is typed in twice. Only quarter-turns are used,
// so those bounds are exact.
//
// Returns { group, colliders, lights, lamps, spawn, landmarks }. `lamps` are the glowing light spots (Vector3) the mosquitoes gather round.
import * as THREE from 'three';
import { HOUSE } from './config.js';
import { Colliders } from './collision.js';
import { toyMat } from './render/style.js';
import { mergeStatic } from './render/merge.js';
import {
  plankTexture, wallpaperTexture, glowTexture, viewTexture, rugTexture, paintingTexture, screenTexture,
} from './render/textures.js';

const W = HOUSE.width, D = HOUSE.depth;
const H1 = HOUSE.groundHeight;              // ground-floor ceiling
const U = H1 + HOUSE.slab;                  // upper floor level
const H2 = U + HOUSE.upperHeight;           // upper ceiling
const T = 0.12;                             // interior wall thickness
const std = (color, extra = {}) => toyMat(color, { roughness: 0.85, ...extra });
const hidden = new THREE.MeshBasicMaterial({ visible: false });

// Stairs: 15 steps rising toward +x along the north wall of the hall, and the slab opening above them.
const STAIRS = { x0: -6.3, steps: 15, tread: 0.28, z0: -D / 2, z1: -D / 2 + 1.1 };
STAIRS.x1 = STAIRS.x0 + STAIRS.steps * STAIRS.tread;            // -2.1: the top step meets the landing
const OPENING = { x0: -6.5, x1: STAIRS.x1, z0: -D / 2, z1: -3.0 };

// Quarter-turns to apply to a Kenney model so its front faces +z (see furniture.js).
const MODEL_TURN = {};

// Put a Kenney model into g (origin = middle of its base) scaled to fit {w, h, d}. Returns false if the
// model is not loaded, so the caller can build its code-made piece instead.
function put(ctx, g, name, fit, x = 0, y = 0, z = 0, extraTurn = 0) {
  if (!ctx.furn || !ctx.furn.has(name)) return false;
  const m = ctx.furn.make(name, fit, ((MODEL_TURN[name] ?? 0) + extraTurn + 4) % 4);
  m.position.set(x, y, z);
  g.add(m);
  return m;       // userData.size = the size it ended up with
}

// Collision for a table of size s (centred, base on the floor): the top and four legs, so you can fly under it.
function tableBoxes({ block }, g, s, name, topT = 0.05, legW = 0.06) {
  block(g, s.x, topT, s.z, hidden, 0, s.y - topT / 2, 0, name, { cast: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    block(g, legW, s.y - topT, legW, hidden, sx * (s.x / 2 - legW / 2 - 0.04), (s.y - topT) / 2, sz * (s.z / 2 - legW / 2 - 0.04), `${name}_leg`, { cast: false });
  }
}

// `furn`: a loaded Furniture (furniture.js) or null for the all-code house.
export function createHouse(furn = null) {
  const group = new THREE.Group();
  const colliders = new Colliders();
  const solids = [];                        // [mesh, name]: collision boxes come from world bounds
  const lights = [];
  const lamps = [];

  // Box of size (w, h, d) centred at (x, y, z) in `parent`; solid if named.
  function block(parent, w, h, d, mat, x, y, z, name = null, { cast = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m);
    if (name) solids.push([m, name]);
    return m;
  }
  // Box from corner (x0, y0, z0) to corner (x1, y1, z1).
  const span = (parent, x0, y0, z0, x1, y1, z1, mat, name, opts) =>
    block(parent, x1 - x0, y1 - y0, z1 - z0, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, name, opts);
  // A group placed at (x, y, z) and turned by `turns` quarter-turns (counter-clockwise from above).
  function place(x, y, z, turns = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = (turns * Math.PI) / 2;
    group.add(g);
    return g;
  }
  const ctx = { group, block, span, place, lights, lamps, solids, furn };

  buildShell(ctx);
  buildPartitions(ctx);
  buildStairs(ctx);
  buildGroundFloor(ctx);
  buildUpperFloor(ctx);
  buildLights(ctx);

  // Collision boxes from the final world bounds of every solid piece.
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const [mesh, name] of solids) {
    box.setFromObject(mesh);
    colliders.add(box.min, box.max, `COL_${name}`);
  }
  // The invisible helper boxes were only needed for their bounds. Then merge everything static.
  for (const [mesh] of solids) if (mesh.material === hidden) mesh.parent.remove(mesh);
  const merged = mergeStatic(group);

  return {
    group, colliders, lights, lamps, merged,
    spawn: { position: new THREE.Vector3(-5.6, 1.5, 1.0), heading: 0 },   // living room, facing east
    landmarks: {
      diningTable: { x: DINING.x, z: DINING.z, top: 0.775, legX: DINING.x - 0.78, legZ: DINING.z - 0.4 },
      pendant: { x: DINING.x, z: DINING.z },
      stairs: { ...STAIRS }, opening: { ...OPENING }, upperFloor: U,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Shell: floors, ceilings, exterior walls, the slab between the floors (with the stair opening)

function buildShell({ group, block, span, furn }) {
  // ground floor and top ceiling as planes
  const floorTex = plankTexture();
  floorTex.repeat.set(W / 1.6, D / 1.6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), furn?.surface('floor', W, D, 1.2) ?? std('#ffffff', { map: floorTex, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std('#f3ead4'));
  roof.rotation.x = Math.PI / 2;
  roof.position.y = H2;
  group.add(roof);

  // The slab: three boxes around the stairwell opening. Floor texture on top, ceiling paint below.
  const slabPieces = [
    [-W / 2, OPENING.z1, W / 2, D / 2],                            // south of the opening (full width)
    [-W / 2, -D / 2, OPENING.x0, OPENING.z1],                      // thin strip west of it
    [OPENING.x1, -D / 2, W / 2, OPENING.z1],                       // east of it (landing floor)
  ];
  const edge = std('#d8c8a8'), ceil = std('#f3ead4');
  for (const [x0, z0, x1, z1] of slabPieces) {
    const tex = plankTexture();
    tex.repeat.set((x1 - x0) / 1.6, (z1 - z0) / 1.6);
    const top = furn?.surface('floor', x1 - x0, z1 - z0, 1.2) ?? std('#e6d2b0', { map: tex, roughness: 0.6 });
    const m = span(group, x0, H1, z0, x1, U, z1, [edge, edge, top, ceil, edge, edge], 'slab', { cast: false });
    m.receiveShadow = true;
  }

  // Exterior walls: inward-facing wallpaper planes per floor (no shadows, so the sun reaches in).
  const walls = [
    { len: W, x: 0, z: -D / 2, ry: 0 }, { len: W, x: 0, z: D / 2, ry: Math.PI },
    { len: D, x: -W / 2, z: 0, ry: Math.PI / 2 }, { len: D, x: W / 2, z: 0, ry: -Math.PI / 2 },
  ];
  const floors = [
    { y0: 0, y1: U, colors: ['#e8d9b5', '#dccda9'], tint: '#ffffff' },                // runs up into the slab: no gap in the stairwell
    { y0: U, y1: H2, colors: ['#dde6cf', '#d2dcc3'], tint: '#dfe8d2' },
  ];
  for (const f of floors) {
    walls.forEach((w, i) => {
      const tex = wallpaperTexture(f.colors[i < 2 ? 0 : 1]);
      tex.repeat.set(w.len / 0.64, 1);
      const photo = furn?.surface('wall', w.len, f.y1 - f.y0, 1.0, { color: f.tint });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w.len, f.y1 - f.y0), photo ?? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
      m.position.set(w.x, (f.y0 + f.y1) / 2, w.z);
      m.rotation.y = w.ry;
      m.receiveShadow = true;
      group.add(m);
      const sk = new THREE.Mesh(new THREE.BoxGeometry(w.len, 0.1, 0.02), std('#5c3a1a'));
      sk.position.set(w.x, f.y0 + 0.05, w.z);
      sk.rotation.y = w.ry;
      sk.translateZ(0.01);
      group.add(sk);
    });
  }

  // Collision shell: thick boxes just outside the visible surfaces.
  const t = HOUSE.wall;
  span(group, -W / 2 - t, -t, -D / 2 - t, W / 2 + t, 0, D / 2 + t, hidden, 'floor', { cast: false });
  span(group, -W / 2 - t, H2, -D / 2 - t, W / 2 + t, H2 + t, D / 2 + t, hidden, 'roof', { cast: false });
  span(group, -W / 2 - t, 0, -D / 2 - t, W / 2 + t, H2, -D / 2, hidden, 'wall_north', { cast: false });
  span(group, -W / 2 - t, 0, D / 2, W / 2 + t, H2, D / 2 + t, hidden, 'wall_south', { cast: false });
  span(group, -W / 2 - t, 0, -D / 2, -W / 2, H2, D / 2, hidden, 'wall_west', { cast: false });
  span(group, W / 2, 0, -D / 2, W / 2 + t, H2, D / 2, hidden, 'wall_east', { cast: false });
}

// ---------------------------------------------------------------------------------------------
// Interior walls with doorways and archways

// A wall from `from` to `to` along `axis` ('x' or 'z') at `at` on the other axis, from height y0 to
// y1, with openings [{ at, w, h }] (centre along the wall, width, height above y0). Frames trim each.
function partition({ group, span }, axis, at, from, to, y0, y1, openings, name) {
  const paint = std('#efe4c8'), trim = std('#f7f0de');
  const seg = (a, b, ya, yb, mat, n, cast = true) => (axis === 'x'
    ? span(group, a, ya, at - T / 2, b, yb, at + T / 2, mat, n, { cast })
    : span(group, at - T / 2, ya, a, at + T / 2, yb, b, mat, n, { cast }));
  let cur = from;
  for (const o of [...openings].sort((p, q) => p.at - q.at)) {
    const a = o.at - o.w / 2, b = o.at + o.w / 2;
    if (a > cur) seg(cur, a, y0, y1, paint, name);
    seg(a, b, y0 + o.h, y1, paint, `${name}_lintel`);
    // frame: two posts and a head, a little proud of the wall, not solid (inside the wall's bounds mostly)
    const fw = 0.07, out = T + 0.04;
    const frame = (p, q, ya, yb) => (axis === 'x'
      ? span(group, p, ya, at - out / 2, q, yb, at + out / 2, trim, null, { cast: false })
      : span(group, at - out / 2, ya, p, at + out / 2, yb, q, trim, null, { cast: false }));
    frame(a - fw, a, y0, y0 + o.h + fw);
    frame(b, b + fw, y0, y0 + o.h + fw);
    frame(a, b, y0 + o.h, y0 + o.h + fw);
    cur = b;
  }
  if (cur < to) seg(cur, to, y0, y1, paint, name);
}

function buildPartitions(ctx) {
  // Ground floor: wall along x at z = 0 with two wide archways; hall | kitchen wall at x = 1.5 with a door.
  partition(ctx, 'x', 0, -W / 2, W / 2, 0, H1, [{ at: -3.0, w: 2.2, h: 2.2 }, { at: 4.2, w: 2.2, h: 2.2 }], 'wall_ground');
  partition(ctx, 'z', 1.5, -D / 2, -T / 2, 0, H1, [{ at: -2.0, w: 1.4, h: 2.2 }], 'wall_hall_kitchen');
  // Upper floor: landing | rooms wall at z = 0 with two doors; bedroom | playroom wall at x = 1 with a door.
  partition(ctx, 'x', 0, -W / 2, W / 2, U, H2, [{ at: -3.5, w: 1.2, h: 2.1 }, { at: 4.0, w: 1.2, h: 2.1 }], 'wall_upper');
  partition(ctx, 'z', 1.0, T / 2, D / 2, U, H2, [{ at: 2.5, w: 1.0, h: 2.1 }], 'wall_bed_play');
}

// ---------------------------------------------------------------------------------------------
// Stairs and the railing round the stairwell

function buildStairs({ group, block, span }) {
  const tread = std('#9a6a3a'), riser = std('#f2e6c8');
  const rise = U / STAIRS.steps;
  for (let i = 0; i < STAIRS.steps; i++) {
    const x0 = STAIRS.x0 + i * STAIRS.tread, x1 = x0 + STAIRS.tread, top = (i + 1) * rise;
    // a solid block from the floor up to the step (a closed staircase); the tread board on top gives the colour
    span(group, x0, 0, STAIRS.z0, x1, top - 0.03, STAIRS.z1, riser, 'stairs');
    span(group, x0 - 0.02, top - 0.03, STAIRS.z0, x1, top + 0.01, STAIRS.z1 + 0.03, tread, 'stairs_tread', { cast: false });
  }
  // side panel (stringer) along the open side, following the steps
  const stringer = std('#7a4f2a');
  for (let i = 0; i < STAIRS.steps; i++) {
    const x0 = STAIRS.x0 + i * STAIRS.tread;
    span(group, x0, 0, STAIRS.z1, x0 + STAIRS.tread, (i + 1) * rise - 0.04, STAIRS.z1 + 0.03, stringer, null, { cast: false });
  }

  // Railing round the opening on the upper floor: along its south edge and its west edge.
  const wood = std('#6b4a2b'), post = std('#f2e6c8');
  const railH = 0.9;
  span(group, OPENING.x0, U + railH, OPENING.z1 - 0.03, OPENING.x1, U + railH + 0.05, OPENING.z1 + 0.03, wood, 'railing');
  span(group, OPENING.x0 - 0.03, U + railH, OPENING.z0, OPENING.x0 + 0.03, U + railH + 0.05, OPENING.z1, wood, 'railing');
  for (let x = OPENING.x0; x <= OPENING.x1 + 1e-6; x += (OPENING.x1 - OPENING.x0) / 8) {
    span(group, x - 0.025, U, OPENING.z1 - 0.025, x + 0.025, U + railH, OPENING.z1 + 0.025, post, 'railing_post');
  }
  for (let z = OPENING.z0 + 0.4; z < OPENING.z1; z += 0.4) {
    span(group, OPENING.x0 - 0.025, U, z - 0.025, OPENING.x0 + 0.025, U + railH, z + 0.025, post, 'railing_post');
  }
  // banister along the stairs' open side (visual only: it slopes, collision boxes can't)
  const len = Math.hypot(STAIRS.x1 - STAIRS.x0, U);
  const banister = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), wood);
  banister.position.set((STAIRS.x0 + STAIRS.x1) / 2, U / 2 + railH, STAIRS.z1 + 0.02);
  banister.rotation.z = Math.atan2(U, STAIRS.x1 - STAIRS.x0);
  banister.castShadow = true;
  group.add(banister);
  for (let i = 1; i < STAIRS.steps; i += 3) {
    const x = STAIRS.x0 + (i + 0.5) * STAIRS.tread, top = (i + 1) * rise;
    span(group, x - 0.02, top, STAIRS.z1 - 0.01, x + 0.02, top + railH, STAIRS.z1 + 0.04, post, 'banister_post');
  }
}

// ---------------------------------------------------------------------------------------------
// Furniture (each built around its own origin; front faces +z unless noted)

const DINING = { x: 4.2, z: 3.0 };

function windowOn(ctx, side, along, y, w = 1.6, h = 1.25, curtains = true) {
  // side: which exterior wall. The window is built on a wall facing +z, then turned into place.
  const spots = {
    north: [along, -D / 2, 0], south: [along, D / 2, 2], west: [-W / 2, along, 1], east: [W / 2, along, 3],
  };
  const [x, z, turns] = spots[side];
  const g = ctx.place(x, 0, z, turns);
  const frame = std('#6b4a2b'), b = ctx.block;
  const view = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: viewTexture() }));
  view.position.set(0, y, 0.005);
  g.add(view);
  b(g, w + 0.12, 0.06, 0.06, frame, 0, y + h / 2, 0.03);
  b(g, w + 0.12, 0.06, 0.06, frame, 0, y - h / 2, 0.03);
  b(g, 0.06, h, 0.06, frame, -w / 2, y, 0.03);
  b(g, 0.06, h, 0.06, frame, w / 2, y, 0.03);
  b(g, 0.04, h, 0.04, frame, 0, y, 0.03);
  b(g, w, 0.04, 0.04, frame, 0, y, 0.03);
  b(g, w + 0.3, 0.05, 0.2, frame, 0, y - h / 2 - 0.03, 0.1, 'window_sill');
  if (!curtains) return;
  const cloth = [std('#a8423f'), std('#933634')];
  const floorY = y > U ? U : 0;
  const top = y + h / 2 + 0.2, bottom = floorY + 0.05;
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 + 0.2);
    for (let i = 0; i < 5; i++) b(g, 0.07, top - bottom, i % 2 ? 0.08 : 0.12, cloth[i % 2], cx - 0.14 + i * 0.07, (top + bottom) / 2, 0.1);
    b(g, 0.36, top - bottom, 0.14, hidden, cx, (top + bottom) / 2, 0.1, 'curtain', { cast: false });
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, w + 1.0, 10).rotateZ(Math.PI / 2), std('#4a3220'));
  rod.position.set(0, top + 0.03, 0.14);
  g.add(rod);
}

// Sofa: back along -z, seat facing +z.
function sofa(ctx, g, len = 2.3) {
  const { block } = ctx;
  const rs = put(ctx, g, 'Sofa_01', { w: len });
  if (rs) { const z = rs.userData.size; block(g, z.x, z.y, z.z, hidden, 0, z.y / 2, 0, 'sofa', { cast: false }); return; }
  if (put(ctx, g, 'loungeSofa', { w: len, h: 0.95, d: 0.95 })) { block(g, len, 0.95, 0.95, hidden, 0, 0.475, 0, 'sofa', { cast: false }); return; }
  const seat = std('#4a6fa5'), back = std('#3b5987'), light = std('#5a82bb');
  block(g, len, 0.42, 0.9, seat, 0, 0.21, 0, 'sofa');
  block(g, len, 0.88, 0.22, back, 0, 0.44, -0.34, 'sofa_back');
  block(g, 0.22, 0.62, 0.9, back, -len / 2 + 0.11, 0.31, 0, 'sofa_arm');
  block(g, 0.22, 0.62, 0.9, back, len / 2 - 0.11, 0.31, 0, 'sofa_arm');
  block(g, len / 2 - 0.25, 0.1, 0.62, light, -len / 4 + 0.02, 0.47, 0.05);
  block(g, len / 2 - 0.25, 0.1, 0.62, light, len / 4 - 0.02, 0.47, 0.05);
  const c1 = block(g, 0.4, 0.38, 0.12, std('#e0a458'), -len / 2 + 0.4, 0.7, -0.15);
  c1.rotation.set(0.2, 0.15, 0.15);
  const c2 = block(g, 0.38, 0.36, 0.12, std('#e8e0cc'), len / 2 - 0.4, 0.7, -0.15);
  c2.rotation.set(0.2, -0.1, -0.12);
}

function coffeeTable(ctx, g) {
  const { block } = ctx;
  const rc = put(ctx, g, 'CoffeeTable_01', { w: 1.2 });
  if (rc) { tableBoxes(ctx, g, rc.userData.size, 'coffee_table', 0.04, 0.05); return; }
  if (put(ctx, g, 'tableCoffee', { w: 1.2, h: 0.45, d: 0.62 })) {
    block(g, 1.2, 0.05, 0.62, hidden, 0, 0.42, 0, 'coffee_table', { cast: false });
    for (const [dx, dz] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]]) block(g, 0.05, 0.4, 0.05, hidden, dx, 0.2, dz, 'coffee_table_leg', { cast: false });
    return;
  }
  const wood = std('#8a5a32');
  block(g, 1.2, 0.05, 0.62, wood, 0, 0.42, 0, 'coffee_table');
  for (const [dx, dz] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]]) block(g, 0.05, 0.4, 0.05, wood, dx, 0.2, dz, 'coffee_table_leg');
  block(g, 0.22, 0.03, 0.3, std('#3b6ea5'), -0.2, 0.46, 0);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 14), std('#f2e6c8'));
  mug.position.set(0.3, 0.49, -0.05); mug.castShadow = true;
  g.add(mug);
}

// TV on a low cabinet; back against -z.
function tvUnit(ctx, g) {
  const { block } = ctx;
  if (put(ctx, g, 'cabinetTelevision', { w: 1.8, h: 0.5, d: 0.45 }) && put(ctx, g, 'televisionModern', { w: 1.3 }, 0, 0.5, -0.06)) {
    block(g, 1.8, 0.5, 0.45, hidden, 0, 0.25, 0, 'tv_cabinet', { cast: false });
    block(g, 1.3, 0.85, 0.24, hidden, 0, 0.92, -0.06, 'tv', { cast: false });
    return;
  }
  block(g, 1.8, 0.5, 0.45, std('#6b4a2b'), 0, 0.25, 0, 'tv_cabinet');
  block(g, 1.76, 0.02, 0.4, std('#4a3220'), 0, 0.51, 0);
  block(g, 1.3, 0.76, 0.06, std('#1c1c1f', { roughness: 0.4 }), 0, 0.92, -0.08, 'tv');
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.68), new THREE.MeshBasicMaterial({ map: screenTexture() }));
  screen.position.set(0, 0.92, -0.049);
  g.add(screen);
  block(g, 0.3, 0.03, 0.2, std('#1c1c1f'), 0, 0.535, -0.08);
}

function painting({ block }, g, y) {
  block(g, 1.0, 0.75, 0.04, std('#7a3030'), 0, y, 0.02);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.63), std('#ffffff', { map: paintingTexture() }));
  art.position.set(0, y, 0.041);
  g.add(art);
}

function rug(g, rx, rz) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 1 }));
  m.scale.set(rx, 1, rz);
  m.position.y = 0.004;
  m.receiveShadow = true;
  g.add(m);
}

function chair(ctx, g, wood, dark) {
  const { block } = ctx;
  const rch = put(ctx, g, 'dining_chair_02', { h: 0.95 });
  if (rch) { const z = rch.userData.size; block(g, z.x, 0.5, z.z, hidden, 0, 0.25, 0, 'chair_legs', { cast: false }); block(g, z.x, z.y - 0.5, 0.08, hidden, 0, 0.5 + (z.y - 0.5) / 2, z.z / 2 - 0.04, 'chair_back', { cast: false }); return; }
  if (put(ctx, g, 'chair', { w: 0.44, h: 1.0, d: 0.44 }, 0, 0, 0, 2)) { block(g, 0.44, 0.44, 0.42, hidden, 0, 0.22, 0, 'chair_legs', { cast: false }); block(g, 0.44, 0.5, 0.05, hidden, 0, 0.73, 0.2, 'chair_back', { cast: false }); return; }
  // seat at origin, back along +z
  block(g, 0.44, 0.05, 0.42, wood, 0, 0.46, 0, 'chair_seat');
  block(g, 0.44, 0.5, 0.05, dark, 0, 0.73, 0.2, 'chair_back');
  for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) block(g, 0.04, 0.44, 0.04, dark, lx, 0.22, lz);
  block(g, 0.44, 0.44, 0.42, hidden, 0, 0.22, 0, 'chair_legs', { cast: false });
}

function diningSet(ctx, g) {
  const { block } = ctx;
  const wood = std('#a0703f'), dark = std('#6b4a2b');
  const rt = put(ctx, g, 'dining_table', { w: 1.9 });
  const top = rt ? rt.userData.size.y : 0.75;
  if (rt) tableBoxes(ctx, g, rt.userData.size, 'dining_table');
  else if (put(ctx, g, 'table', { w: 1.7, h: 0.8, d: 0.95 })) {
    block(g, 1.7, 0.05, 0.95, hidden, 0, 0.75, 0, 'dining_table', { cast: false });
    for (const [dx, dz] of [[-0.78, -0.4], [0.78, -0.4], [-0.78, 0.4], [0.78, 0.4]]) block(g, 0.06, 0.73, 0.06, hidden, dx, 0.365, dz, 'dining_table_leg', { cast: false });
  } else {
    block(g, 1.7, 0.05, 0.95, wood, 0, 0.75, 0, 'dining_table');
    for (const [dx, dz] of [[-0.78, -0.4], [0.78, -0.4], [-0.78, 0.4], [0.78, 0.4]]) block(g, 0.06, 0.73, 0.06, dark, dx, 0.365, dz, 'dining_table_leg');
  }
  const zc = rt ? rt.userData.size.z / 2 + 0.02 : 0.68;        // chairs: just outside the table edge
  for (const [dx, side] of [[-0.42, -1], [0.42, -1], [-0.42, 1], [0.42, 1]]) {
    const c = new THREE.Group();
    c.position.set(dx, 0, side * zc);
    c.rotation.y = side < 0 ? Math.PI : 0;
    g.add(c);
    chair(ctx, c, wood, dark);
  }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std('#e8e0cc', { side: THREE.DoubleSide }));
  bowl.position.set(0, top + 0.19, 0); bowl.castShadow = true;
  g.add(bowl);
  for (const [dx, dz, col] of [[-0.05, 0, '#d94b4b'], [0.06, 0.04, '#f2c14e'], [0.01, -0.06, '#6aa05a']]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), std(col, { roughness: 0.5 }));
    f.position.set(dx, top + 0.11, dz); f.castShadow = true;
    g.add(f);
  }
}

// Bookshelf: back against -z, books facing +z.
function bookshelf(ctx, g, w = 1.0, h = 1.9) {
  const { block } = ctx;
  const rb = put(ctx, g, 'wooden_bookshelf_worn', { h }, 0, 0, (0.58 * h / 2.06) / 2 - 0.18);    // back against the wall
  if (rb) { const z = rb.userData.size; block(g, z.x, z.y, z.z, hidden, 0, z.y / 2, z.z / 2 - 0.18, 'bookshelf', { cast: false }); return; }
  if (put(ctx, g, 'bookcaseOpen', { w, h, d: 0.36 })) { block(g, w, h, 0.36, hidden, 0, h / 2, 0, 'bookshelf', { cast: false }); return; }
  block(g, w, h, 0.36, std('#6b4a2b'), 0, h / 2, 0, 'bookshelf');
  const colors = ['#3b6ea5', '#c0873f', '#6aa05a', '#a8423f', '#e0d8c0', '#7b4aa0'];
  const shelves = Math.floor(h / 0.46);
  for (let s = 0; s < shelves; s++) {
    const y = 0.12 + s * 0.46;
    let bx = -w / 2 + 0.06, i = s;
    while (bx < w / 2 - 0.1) {
      const t = 0.04 + ((i * 7) % 4) * 0.012, bh = 0.26 + ((i * 5) % 3) * 0.04;
      block(g, t, bh, 0.24, std(colors[i % colors.length]), bx + t / 2, y + bh / 2, 0.07, null, { cast: false });
      bx += t + 0.006; i++;
    }
  }
}

function plant(ctx, g, scale = 1) {
  const { block } = ctx;
  if (put(ctx, g, 'pottedPlant', { h: 1.0 * scale })) { block(g, 0.8 * scale, 1.05 * scale, 0.8 * scale, hidden, 0, 0.525 * scale, 0, 'plant', { cast: false }); return; }
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.15 * scale, 0.36 * scale, 22), std('#b9623b'));
  pot.position.y = 0.18 * scale; pot.castShadow = pot.receiveShadow = true;
  g.add(pot);
  const leaf = new THREE.SphereGeometry(1, 10, 8).scale(0.07, 0.36, 0.02).translate(0, 0.36, 0);
  const greens = ['#4d9a4a', '#3f8641', '#5aad57'];
  for (let i = 0; i < 13; i++) {
    const p = new THREE.Group();
    p.position.y = 0.34 * scale;
    p.rotation.y = i * 0.97;
    const m = new THREE.Mesh(leaf, std(greens[i % 3], { side: THREE.DoubleSide }));
    m.rotation.z = 0.25 + (i % 4) * 0.2;
    m.scale.setScalar((0.85 + (i % 3) * 0.2) * scale);
    m.castShadow = true;
    p.add(m);
    g.add(p);
  }
  block(g, 0.8 * scale, 1.05 * scale, 0.8 * scale, hidden, 0, 0.525 * scale, 0, 'plant', { cast: false });
}

// Kitchen counter run: back against -z.
function counters(ctx, g, len) {
  const { block } = ctx;
  if (ctx.furn?.has('kitchenCabinet')) {
    const n = Math.round(len / 0.57), w = len / n;
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + w * (i + 0.5);
      const name = i === 1 ? 'kitchenSink' : i === n - 2 ? 'kitchenStove' : 'kitchenCabinet';
      put(ctx, g, name, { w, h: 0.9, d: 0.6 }, x, 0, 0);
      put(ctx, g, 'kitchenCabinetUpper', { w, h: 0.7, d: 0.36 }, x, 1.5, -0.12);
    }
    block(g, len, 0.9, 0.6, hidden, 0, 0.45, 0, 'counter', { cast: false });
    block(g, len, 0.7, 0.36, hidden, 0, 1.85, -0.12, 'wall_cabinets', { cast: false });
    return;
  }
  const cab = std('#7fa7a0'), top = std('#e8e0cc', { roughness: 0.4 }), dark = std('#2b2b2b');
  block(g, len, 0.86, 0.6, cab, 0, 0.43, 0, 'counter');
  block(g, len + 0.04, 0.04, 0.64, top, 0, 0.88, 0.02, 'worktop');
  for (let x = -len / 2 + 0.3; x < len / 2; x += 0.6) block(g, 0.02, 0.7, 0.01, std('#6a908a'), x + 0.29, 0.43, 0.305, null, { cast: false });
  block(g, 0.6, 0.02, 0.45, std('#9aa0a8', { metalness: 0.6, roughness: 0.3 }), -len / 4, 0.905, 0.02);     // sink
  block(g, 0.6, 0.02, 0.5, dark, len / 4, 0.905, 0.02);                                                  // hob
  block(g, len, 0.7, 0.35, cab, 0, 1.85, -0.125, 'wall_cabinets');                                      // wall cabinets
}

function fridge(ctx, g) {
  const { block } = ctx;
  if (put(ctx, g, 'kitchenFridge', { w: 0.7, h: 1.9, d: 0.65 })) { block(g, 0.7, 1.9, 0.65, hidden, 0, 0.95, 0, 'fridge', { cast: false }); return; }
  block(g, 0.7, 1.9, 0.65, std('#e9edf0', { roughness: 0.35 }), 0, 0.95, 0, 'fridge');
  block(g, 0.03, 0.5, 0.03, std('#9aa0a8'), 0.28, 1.2, 0.34);
}

function island(ctx, g) {
  const { block } = ctx;
  if (ctx.furn?.has('kitchenCabinet') && ctx.furn.has('stoolBar')) {
    for (let i = 0; i < 3; i++) put(ctx, g, 'kitchenCabinet', { w: 0.6, h: 0.9, d: 0.9 }, -0.6 + i * 0.6, 0, 0, 2);
    block(g, 1.8, 0.9, 0.9, hidden, 0, 0.45, 0, 'island', { cast: false });
    for (const x of [-0.5, 0.5]) {
      put(ctx, g, 'stoolBar', { w: 0.34, h: 0.68, d: 0.34 }, x, 0, 0.75);
      block(g, 0.34, 0.68, 0.34, hidden, x, 0.34, 0.75, 'stool', { cast: false });
    }
    return;
  }
  block(g, 1.8, 0.88, 0.9, std('#7fa7a0'), 0, 0.44, 0, 'island');
  block(g, 1.9, 0.04, 1.0, std('#e8e0cc', { roughness: 0.4 }), 0, 0.9, 0, 'island_top');
  for (const x of [-0.5, 0.5]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18), std('#c9553f'));
    st.position.set(x, 0.66, 0.75); st.castShadow = true;
    g.add(st);
    block(g, 0.04, 0.64, 0.04, std('#2f2f35'), x, 0.32, 0.75);
    block(g, 0.34, 0.68, 0.34, hidden, x, 0.34, 0.75, 'stool', { cast: false });
  }
}

function bed(ctx, g) {
  const { block } = ctx;
  const rbed = put(ctx, g, 'old_bed_frame', { d: 2.0 });
  if (rbed) {
    const z = rbed.userData.size;
    // the frame has no bedding: add a mattress, a duvet and a pillow
    block(g, z.x - 0.1, 0.2, z.z - 0.16, std('#f2efe6'), 0, 0.4, 0.04, null, { cast: true });
    block(g, z.x - 0.06, 0.07, z.z * 0.6, std('#4f7fb3'), 0, 0.53, 0.3);
    block(g, z.x - 0.3, 0.1, 0.36, std('#ffffff'), 0, 0.55, -z.z / 2 + 0.4);
    block(g, z.x, 0.6, z.z, hidden, 0, 0.3, 0, 'bed', { cast: false }); block(g, z.x, z.y - 0.6, 0.1, hidden, 0, 0.6 + (z.y - 0.6) / 2, -z.z / 2 + 0.05, 'headboard', { cast: false }); return;
  }
  if (put(ctx, g, 'bedDouble', { w: 1.7, h: 0.95, d: 2.0 })) { block(g, 1.7, 0.6, 2.0, hidden, 0, 0.3, 0, 'bed', { cast: false }); return; }
  // head along -z, foot toward +z; 1.6 wide, 2.0 long
  block(g, 1.6, 0.3, 2.0, std('#8a5a32'), 0, 0.15, 0, 'bed');
  block(g, 1.54, 0.22, 1.94, std('#f2efe6'), 0, 0.41, 0, 'mattress');
  block(g, 1.62, 0.08, 1.4, std('#4f7fb3'), 0, 0.55, 0.28);                                  // duvet
  block(g, 0.6, 0.12, 0.38, std('#ffffff'), -0.38, 0.58, -0.72);
  block(g, 0.6, 0.12, 0.38, std('#ffffff'), 0.38, 0.58, -0.72);
  block(g, 1.7, 1.05, 0.08, std('#6b4a2b'), 0, 0.525, -1.04, 'headboard');
}

function nightstand(ctx, g) {
  const { block } = ctx;
  const rn = put(ctx, g, 'ClassicNightstand_01', { h: 0.55 });
  if (rn) {
    const z = rn.userData.size;
    put(ctx, g, 'lampRoundTable', { h: 0.4 }, 0, z.y, 0);
    block(g, z.x, z.y, z.z, hidden, 0, z.y / 2, 0, 'nightstand', { cast: false });
    block(g, 0.26, 0.45, 0.26, hidden, 0, z.y + 0.225, 0, 'bedside_lamp', { cast: false });
    return;
  }
  if (put(ctx, g, 'cabinetBedDrawer', { w: 0.45, h: 0.5, d: 0.4 }) && put(ctx, g, 'lampRoundTable', { h: 0.4 }, 0, 0.5, 0)) {
    block(g, 0.45, 0.5, 0.4, hidden, 0, 0.25, 0, 'nightstand', { cast: false });
    block(g, 0.26, 0.45, 0.26, hidden, 0, 0.72, 0, 'bedside_lamp', { cast: false });
    return;
  }
  block(g, 0.45, 0.5, 0.4, std('#8a5a32'), 0, 0.25, 0, 'nightstand');
  block(g, 0.12, 0.03, 0.12, std('#2f2f35'), 0, 0.515, 0);
  block(g, 0.02, 0.3, 0.02, std('#2f2f35'), 0, 0.68, 0);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.16, 18, 1, true),
    new THREE.MeshStandardMaterial({ color: '#f2e6c8', emissive: '#ffcf85', emissiveIntensity: 0.8, side: THREE.DoubleSide }));
  shade.position.set(0, 0.86, 0);
  g.add(shade);
  block(g, 0.26, 0.45, 0.26, hidden, 0, 0.72, 0, 'bedside_lamp', { cast: false });
}

function wardrobe(ctx, g) {
  const { block } = ctx;
  const rw = put(ctx, g, 'vintage_cabinet_01', { h: 2.0 });
  if (rw) { const z = rw.userData.size; block(g, z.x, z.y, z.z, hidden, 0, z.y / 2, 0, 'wardrobe', { cast: false }); return; }
  if (put(ctx, g, 'bookcaseClosedDoors', { w: 1.2, h: 2.0, d: 0.6 })) { block(g, 1.2, 2.0, 0.6, hidden, 0, 1.0, 0, 'wardrobe', { cast: false }); return; }
  block(g, 1.2, 2.0, 0.6, std('#c9b08a'), 0, 1.0, 0, 'wardrobe');
  block(g, 0.01, 1.9, 0.01, std('#8a6a48'), 0, 1.0, 0.305);
  for (const x of [-0.06, 0.06]) block(g, 0.03, 0.2, 0.03, std('#4a3220'), x, 1.1, 0.32);
}

function desk(ctx, g) {
  const { block } = ctx;
  const wood = std('#d0b48a'), leg = std('#7a5a3a');
  const rd = put(ctx, g, 'metal_office_desk', { h: 0.76 });
  if (rd) {
    const z = rd.userData.size;
    tableBoxes(ctx, g, z, 'desk', 0.04, 0.05);
    put(ctx, g, 'computerScreen', { w: 0.5 }, 0.1, z.y, -0.2);
    put(ctx, g, 'computerKeyboard', { w: 0.4 }, 0.1, z.y, 0.08);
    const c = new THREE.Group();
    c.position.set(-0.1, 0, z.z / 2 + 0.2);
    g.add(c);
    chair(ctx, c, wood, leg);
    return;
  }
  if (put(ctx, g, 'desk', { w: 1.4, h: 0.78, d: 0.7 })) {
    block(g, 1.4, 0.04, 0.7, hidden, 0, 0.74, 0, 'desk', { cast: false });
    for (const [dx, dz] of [[-0.66, -0.31], [0.66, -0.31], [-0.66, 0.31], [0.66, 0.31]]) block(g, 0.05, 0.72, 0.05, hidden, dx, 0.36, dz, 'desk_leg', { cast: false });
    put(ctx, g, 'computerScreen', { w: 0.5 }, 0.1, 0.78, -0.2);
    put(ctx, g, 'computerKeyboard', { w: 0.4 }, 0.1, 0.78, 0.08);
    const c = new THREE.Group();
    c.position.set(-0.1, 0, 0.6);
    g.add(c);
    chair(ctx, c, wood, leg);
    return;
  }
  block(g, 1.4, 0.04, 0.7, wood, 0, 0.74, 0, 'desk');
  for (const [dx, dz] of [[-0.66, -0.31], [0.66, -0.31], [-0.66, 0.31], [0.66, 0.31]]) block(g, 0.05, 0.72, 0.05, leg, dx, 0.36, dz, 'desk_leg');
  block(g, 0.5, 0.32, 0.03, std('#1c1c1f'), 0.1, 0.92, -0.22);                                   // monitor
  block(g, 0.4, 0.02, 0.14, std('#e0d8c0'), 0.1, 0.77, 0.08);                                    // keyboard
  const c = new THREE.Group();
  c.position.set(-0.1, 0, 0.6);
  g.add(c);
  chair(ctx, c, std('#3b6ea5'), std('#2f4f7a'));
}

// Open cube shelf (back along -z): panels, two rows of toys on the shelves; one collision box.
function toyShelf({ block }, g) {
  const wood = std('#f2e6c8');
  block(g, 1.2, 1.0, 0.03, wood, 0, 0.5, -0.185);                                        // back
  for (const x of [-0.585, -0.2, 0.2, 0.585]) block(g, 0.03, 1.0, 0.4, wood, x, 0.5, 0);  // sides and dividers
  for (const y of [0.015, 0.5, 0.985]) block(g, 1.2, 0.03, 0.4, wood, 0, y, 0);          // bottom, middle, top
  const toys = ['#d94b4b', '#f2c14e', '#3b6ea5', '#6aa05a', '#7b4aa0', '#e0a458'];
  toys.forEach((c, i) => block(g, 0.16, 0.16, 0.16, std(c), -0.39 + (i % 3) * 0.39, 0.11 + Math.floor(i / 3) * 0.485, 0.04, null, { cast: false }));
  block(g, 1.2, 1.0, 0.4, hidden, 0, 0.5, 0, 'toy_shelf', { cast: false });
}

function toyBlocks({ block }, g) {
  const cols = ['#d94b4b', '#f2c14e', '#3b6ea5', '#6aa05a'];
  const stack = [[0, 0, 0], [0.13, 0, 0.02], [0.06, 0.12, 0.01], [0.3, 0, -0.2], [-0.25, 0, 0.18]];
  stack.forEach(([x, y, z], i) => {
    const m = block(g, 0.12, 0.12, 0.12, std(cols[i % 4]), x, y + 0.06, z, 'toy_block');
    m.rotation.y = i * 0.3;
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), std('#d94b4b', { roughness: 0.4 }));
  ball.position.set(-0.5, 0.15, -0.3); ball.castShadow = true;
  g.add(ball);
  block(g, 0.3, 0.3, 0.3, hidden, -0.5, 0.15, -0.3, 'ball', { cast: false });
}

function armchair(ctx, g) {
  const { block } = ctx;
  const ra = put(ctx, g, 'ArmChair_01', { w: 0.85 });
  if (ra) { const z = ra.userData.size; block(g, z.x, z.y, z.z, hidden, 0, z.y / 2, 0, 'armchair', { cast: false }); return; }
  if (put(ctx, g, 'loungeChair', { w: 0.85, h: 0.85, d: 0.8 })) { block(g, 0.85, 0.85, 0.8, hidden, 0, 0.425, 0, 'armchair', { cast: false }); return; }
  const fab = std('#a8423f'), dark = std('#8a3432');
  block(g, 0.85, 0.42, 0.8, fab, 0, 0.21, 0, 'armchair');
  block(g, 0.85, 0.85, 0.2, dark, 0, 0.42, -0.3, 'armchair_back');
  block(g, 0.18, 0.6, 0.8, dark, -0.335, 0.3, 0, 'armchair_arm');
  block(g, 0.18, 0.6, 0.8, dark, 0.335, 0.3, 0, 'armchair_arm');
}

function sideboard(ctx, g) {
  const { block } = ctx;
  let sbTop = 0.8;
  const rsb = put(ctx, g, 'modern_wooden_cabinet', { w: 1.6 });
  if (rsb) { const z = rsb.userData.size; block(g, z.x, z.y, z.z, hidden, 0, z.y / 2, 0, 'sideboard', { cast: false }); sbTop = z.y; }
  else if (put(ctx, g, 'cabinetTelevisionDoors', { w: 1.6, h: 0.8, d: 0.45 })) block(g, 1.6, 0.8, 0.45, hidden, 0, 0.4, 0, 'sideboard', { cast: false });
  else {
    block(g, 1.6, 0.8, 0.45, std('#6b4a2b'), 0, 0.4, 0, 'sideboard');
    for (const x of [-0.4, 0.4]) block(g, 0.7, 0.6, 0.01, std('#7a5a3a'), x, 0.42, 0.226, null, { cast: false });
  }
  const vase = new THREE.Mesh(new THREE.LatheGeometry([[0.07, 0], [0.12, 0.08], [0.12, 0.16], [0.06, 0.28], [0.05, 0.34], [0.08, 0.38]].map(([r, y]) => new THREE.Vector2(r, y)), 18), std('#2f6f73', { roughness: 0.35 }));
  vase.position.set(0.45, sbTop, 0); vase.castShadow = true;
  g.add(vase);
}

// ---------------------------------------------------------------------------------------------
// Rooms

function buildGroundFloor(ctx) {
  const { place } = ctx;
  // Living room (south-west): TV on the west wall, sofa facing it, coffee table between, rug.
  tvUnit(ctx, place(-W / 2 + 0.23, 0, 2.6, 1));
  painting(ctx, place(-W / 2, 0, 2.6, 1), 1.85);
  sofa(ctx, place(-3.4, 0, 2.6, 3));
  coffeeTable(ctx, place(-5.0, 0, 2.6, 1));
  rug(place(-5.0, 0, 2.6), 1.3, 1.6);
  bookshelf(ctx, place(-1.2, 0, D / 2 - 0.18, 2));
  windowOn(ctx, 'south', -4.6, 1.55);

  // Dining room (south-east): table with chairs under a pendant, sideboard, plant, window.
  diningSet(ctx, place(DINING.x, 0, DINING.z));
  sideboard(ctx, place(W / 2 - 0.23, 0, 2.6, 3));
  plant(ctx, place(W / 2 - 0.45, 0, D / 2 - 0.45));
  plant(ctx, place(1.2, 0, D / 2 - 0.45), 0.8);
  windowOn(ctx, 'south', DINING.x, 1.55);

  // Hall (north-west): the stairs (built separately), a door to the outside, a plant.
  frontDoor(ctx);
  plant(ctx, place(0.9, 0, -0.5), 0.9);

  // Kitchen (north-east): counters and fridge on the north wall, island, window on the east wall.
  counters(ctx, place(3.9, 0, -D / 2 + 0.3), 3.4);
  fridge(ctx, place(6.3, 0, -D / 2 + 0.36));
  island(ctx, place(4.2, 0, -2.4));
  windowOn(ctx, 'east', -2.5, 1.55, 1.2, 1.1);
}

function frontDoor({ place, block }) {
  const g = place(-W / 2, 0, -2.0, 1);       // west wall, facing into the hall (+x)
  block(g, 0.95, 2.05, 0.05, std('#9a6a3a'), 0, 1.025, 0.03);
  const trim = std('#f2e6c8');
  block(g, 1.09, 0.07, 0.06, trim, 0, 2.085, 0.03);
  block(g, 0.07, 2.12, 0.06, trim, -0.51, 1.06, 0.03);
  block(g, 0.07, 2.12, 0.06, trim, 0.51, 1.06, 0.03);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), std('#c8a64a', { metalness: 0.6, roughness: 0.3 }));
  knob.position.set(0.35, 1.0, 0.09);
  g.add(knob);
}

function buildUpperFloor(ctx) {
  const { place } = ctx;
  // Landing (north): armchair and side table, bookshelf, plant, windows.
  armchair(ctx, place(4.6, U, -3.9));
  const side = place(5.4, U, -3.9);
  const rst = put(ctx, side, 'side_table_01', { h: 0.5 });
  if (rst) ctx.block(side, rst.userData.size.x, 0.5, rst.userData.size.z, hidden, 0, 0.25, 0, 'side_table', { cast: false });
  else if (put(ctx, side, 'sideTable', { w: 0.45, h: 0.5, d: 0.4 })) ctx.block(side, 0.4, 0.5, 0.4, hidden, 0, 0.25, 0, 'side_table', { cast: false });
  else ctx.block(side, 0.4, 0.5, 0.4, std('#8a5a32'), 0, 0.25, 0, 'side_table');
  bookshelf(ctx, place(0.2, U, -D / 2 + 0.18), 1.4, 1.9);
  plant(ctx, place(W / 2 - 0.45, U, -D / 2 + 0.45));
  windowOn(ctx, 'north', 3.0, U + 1.5, 1.4, 1.1);
  windowOn(ctx, 'east', -2.0, U + 1.5, 1.2, 1.1);

  // Bedroom (south-west): bed against the west wall, nightstands, wardrobe, rug, window.
  bed(ctx, place(-W / 2 + 1.08, U, 2.6, 1));       // headboard against the west wall
  const gap = ctx.furn?.has('old_bed_frame') ? 0.85 : 1.25;     // bed centre to nightstand
  nightstand(ctx, place(-W / 2 + 0.3, U, 2.6 - gap, 3));
  nightstand(ctx, place(-W / 2 + 0.3, U, 2.6 + gap, 3));
  wardrobe(ctx, place(1.0 - T / 2 - 0.3, U, 4.1, 3)); // back against the bedroom | playroom wall
  rug(place(-3.6, U, 2.6), 1.2, 0.9);
  windowOn(ctx, 'south', -3.0, U + 1.5);
  painting(ctx, place(-2.0, U, 0.06, 0), 1.6);

  // Playroom (south-east): desk under the window, toy shelf, toy blocks and ball on the floor.
  desk(ctx, place(4.5, U, D / 2 - 0.55, 2));
  toyShelf(ctx, place(W / 2 - 0.2, U, 2.0, 3));
  toyBlocks(ctx, place(3.2, U, 2.2));
  rug(place(4.2, U, 2.4), 1.1, 1.1);
  windowOn(ctx, 'south', 4.5, U + 1.7, 1.4, 1.0);
}

// ---------------------------------------------------------------------------------------------
// Lighting

function buildLights({ group, block, span, place, lights, lamps }) {
  group.add(new THREE.HemisphereLight(0xfff4e0, 0xc9b28e, 1.25));   // light ground colour, so ceilings aren't brown

  const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sun.position.set(4, 12, 9);                // high in the south-east
  sun.target.position.set(-1, 0, -1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const c = sun.shadow.camera;
  c.left = -10; c.right = 10; c.top = 10; c.bottom = -10; c.near = 1; c.far = 30;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  group.add(sun, sun.target);

  const point = (x, y, z, intensity = 1.5, range = 5) => {
    const l = new THREE.PointLight(0xffc77a, intensity, range, 2);
    l.position.set(x, y, z);
    group.add(l);
    lights.push(l);
    return l;
  };
  const glow = (x, y, z, size) => {
    lamps.push(new THREE.Vector3(x, y, z));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.set(size, size, 1);
    s.position.set(x, y, z);
    group.add(s);
  };
  const ceilingLight = (x, ceilingY, z, name) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: '#f7f0de', emissive: '#ffe0a8', emissiveIntensity: 0.9 }));
    m.position.set(x, ceilingY - 0.04, z);
    group.add(m);
    span(group, x - 0.26, ceilingY - 0.08, z - 0.26, x + 0.26, ceilingY, z + 0.26, hidden, name, { cast: false });
    point(x, ceilingY - 0.3, z, 1.3, 6);
    glow(x, ceilingY - 0.1, z, 0.8);
  };

  // floor lamp in the living room, by the sofa
  const lx = -3.0, lz = D / 2 - 0.5;
  const g = place(lx, 0, lz);
  const metal = std('#2f2f35', { metalness: 0.5, roughness: 0.4 });
  block(g, 0.36, 0.04, 0.36, metal, 0, 0.02, 0);
  block(g, 0.03, 1.5, 0.03, metal, 0, 0.77, 0);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: '#f2e6c8', emissive: '#ffcf85', emissiveIntensity: 0.8, side: THREE.DoubleSide, roughness: 0.9 }));
  shade.position.y = 1.6;
  g.add(shade);
  block(g, 0.48, 1.76, 0.48, hidden, 0, 0.88, 0, 'LAMP_floor', { cast: false });
  point(lx, 1.55, lz, 1.6, 4.5);
  glow(lx, 1.6, lz, 0.9);

  // pendant over the dining table
  const py = 1.95;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, H1 - py, 6), std('#222'));
  cord.position.set(DINING.x, (H1 + py) / 2, DINING.z);
  group.add(cord);
  const pendant = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: '#2f6f73', emissive: '#ffcf85', emissiveIntensity: 0.25, side: THREE.DoubleSide, roughness: 0.6 }));
  pendant.position.set(DINING.x, py, DINING.z);
  group.add(pendant);
  span(group, DINING.x - 0.22, py - 0.1, DINING.z - 0.22, DINING.x + 0.22, py + 0.1, DINING.z + 0.22, hidden, 'LAMP_pendant', { cast: false });
  span(group, DINING.x - 0.02, py + 0.1, DINING.z - 0.02, DINING.x + 0.02, H1, DINING.z + 0.02, hidden, 'pendant_cord', { cast: false });
  point(DINING.x, py - 0.15, DINING.z, 1.4, 4.5);
  glow(DINING.x, py - 0.08, DINING.z, 0.7);

  ceilingLight(4.2, H1, -2.4, 'LAMP_kitchen');
  ceilingLight(0.2, H2, -2.4, 'LAMP_landing');
  ceilingLight(4.0, H2, 2.5, 'LAMP_playroom');
  // bedside lamp (the nightstand at z 3.85 carries it)
  point(-W / 2 + 0.3, U + 0.85, 3.85, 1.0, 3.5);
  glow(-W / 2 + 0.3, U + 0.86, 3.85, 0.5);
}
