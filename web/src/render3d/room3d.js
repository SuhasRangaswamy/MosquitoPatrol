// The cutaway room as a real 3D box, open at the front. Detailed code-built version
// (stage 1 of the asset route, milestone M10): painted textures, window view, curtains,
// shelf with books, floor lamp, plant, rug and sofa cushions. No external assets.
import * as THREE from 'three';
import { SCREEN, FLOOR_Y } from '../config.js';
import { CAMERA_DISTANCE, ROOM_DEPTH } from './scene.js';
import { toyMat } from './style.js';

const W = SCREEN.w;
const TOP = 40;                              // logical y of the ceiling (above the screen top)
const K = (CAMERA_DISTANCE + ROOM_DEPTH) / CAMERA_DISTANCE; // back-wall scale so decor lines up with 2D
const FLOOR = -FLOOR_Y;                      // world y of the floor surface

const std = (color, extra = {}) => toyMat(color, { roughness: 0.85, ...extra });

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Back-wall point in logical coordinates -> world x / y that appears at the same screen spot.
const wallX = (lx) => SCREEN.w / 2 + (lx - SCREEN.w / 2) * K;
const wallY = (ly) => -(SCREEN.h / 2 + (ly - SCREEN.h / 2) * K);

// Box on the back wall at logical rect (x, y, w, h).
function onWall(lx, ly, lw, lh, depth, mat, parent, zOff = 0) {
  return box(lw * K, lh * K, depth, mat, wallX(lx + lw / 2), wallY(ly + lh / 2),
    -ROOM_DEPTH + depth / 2 + zOff, parent);
}

function canvasTex(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 4;
  return t;
}

// ---- textures ----

const plankTexture = () => canvasTex(512, 512, (g) => {
  const shades = ['#8b5a2b', '#85552a', '#936133', '#8e5d2e'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = shades[i % shades.length];
    g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let k = 0; k < 6; k++) g.fillRect(0, i * 64 + 8 + k * 9, 512, 1); // wood grain
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, i * 64, 512, 2);
    const off = (i % 2) * 128 + 40;
    g.fillRect(off, i * 64, 2, 64);
    g.fillRect(off + 256, i * 64, 2, 64);
  }
});

const wallTexture = () => canvasTex(256, 8, (g) => {
  g.fillStyle = '#e8d9b5'; g.fillRect(0, 0, 256, 8);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 8);
}, { repeat: [10, 1] });

// Soft darkening toward the corners and floor: a cheap stand-in for baked lighting.
const shadeTexture = () => canvasTex(512, 288, (g, w, h) => {
  const edge = (x0, y0, x1, y1, a, rect) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, `rgba(40,20,0,${a})`); gr.addColorStop(1, 'rgba(40,20,0,0)');
    g.fillStyle = gr; g.fillRect(...rect);
  };
  edge(0, 0, 90, 0, 0.35, [0, 0, 90, h]);
  edge(w, 0, w - 90, 0, 0.35, [w - 90, 0, 90, h]);
  edge(0, h, 0, h - 60, 0.4, [0, h - 60, w, 60]);
  edge(0, 0, 0, 40, 0.25, [0, 0, w, 40]);
});

const glowTexture = () => canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,140,0.3)'); gr.addColorStop(1, 'rgba(255,214,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

// What you see through the window: sky, sun, clouds, hills and a tree.
const viewTexture = () => canvasTex(256, 216, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#6fb6e8'); sky.addColorStop(1, '#d6eefc');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const sun = g.createRadialGradient(190, 46, 4, 190, 46, 40);
  sun.addColorStop(0, '#fffbe0'); sun.addColorStop(0.35, 'rgba(255,244,190,0.9)'); sun.addColorStop(1, 'rgba(255,244,190,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [x, y, r] of [[60, 50, 16], [78, 46, 20], [98, 52, 14], [150, 90, 12], [166, 88, 16]]) {
    g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.8, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#86b98a';                      // far hills
  g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(70, 110, 140, 150); g.quadraticCurveTo(200, 120, 256, 146); g.lineTo(256, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#5da15f';                      // near hill
  g.beginPath(); g.moveTo(0, 176); g.quadraticCurveTo(110, 140, 256, 180); g.lineTo(256, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#6b4a2b'; g.fillRect(52, 120, 8, 52);   // tree
  g.fillStyle = '#3f8a43'; g.beginPath(); g.arc(56, 108, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4fa354'; g.beginPath(); g.arc(46, 114, 14, 0, Math.PI * 2); g.fill();
});

const rugTexture = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#2f6f73'; g.fillRect(0, 0, 256, 256);
  const rings = [[124, '#c9553f'], [112, '#f2e6c8'], [96, '#2f6f73'], [64, '#f2e6c8'], [54, '#c9553f'], [30, '#2f6f73']];
  for (const [r, col] of rings) { g.fillStyle = col; g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.fill(); }
});

// ---- props ----

function addWindow(room) {
  const frame = std('#6b4a2b');
  onWall(820, 110, 260, 220, 14, frame, room);                       // frame
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(236 * K, 196 * K),
    new THREE.MeshBasicMaterial({ map: viewTexture() }));
  glass.position.set(wallX(950), wallY(220), -ROOM_DEPTH + 14.5);
  room.add(glass);
  onWall(946, 122, 8, 196, 18, frame, room);                         // mullions
  onWall(832, 216, 236, 8, 18, frame, room);
  onWall(806, 326, 288, 12, 30, frame, room);                        // sill

  // Curtains: folded slats on both sides and a rod with finials
  const cloth = [std('#a8423f'), std('#933634')];
  for (const x0 of [786, 1066]) {
    for (let i = 0; i < 6; i++) {
      onWall(x0 + i * 8, 100, 8, 232, i % 2 ? 24 : 34, cloth[i % 2], room);
    }
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 360 * K, 10).rotateZ(Math.PI / 2), std('#4a3220'));
  rod.position.set(wallX(950), wallY(96), -ROOM_DEPTH + 42);
  rod.castShadow = true;
  room.add(rod);
  for (const x of [770, 1130]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 10), std('#4a3220'));
    f.position.set(wallX(x), wallY(96), -ROOM_DEPTH + 42);
    room.add(f);
  }
}

function addPictureAndShelf(room) {
  onWall(354, 114, 192, 132, 8, std('#7a3030'), room);               // picture frame (outer)
  onWall(360, 120, 180, 120, 10, std('#b04a4a'), room);
  onWall(370, 130, 160, 100, 12, std('#e6c35c'), room);              // art
  onWall(378, 170, 144, 52, 13, std('#8fb878'), room);               // painted hill
  const sun = new THREE.Mesh(new THREE.CircleGeometry(12 * K, 20), new THREE.MeshBasicMaterial({ color: '#d9604a' }));
  sun.position.set(wallX(490), wallY(152), -ROOM_DEPTH + 13.5);
  room.add(sun);

  // Wall shelf with books and a vase (logical y 270)
  onWall(590, 268, 190, 8, 40, std('#6b4a2b'), room);
  const books = [['#3b6ea5', 34, 10], ['#c0873f', 42, 12], ['#6aa05a', 30, 9], ['#a8423f', 38, 11], ['#e0d8c0', 32, 9]];
  let bx = 600;
  for (const [col, h, w] of books) {
    onWall(bx, 268 - h, w, h, 28, std(col), room, 4);
    bx += w + 1;
  }
  const lean = onWall(bx + 8, 268 - 36, 10, 36, 28, std('#7b4aa0'), room, 4);
  lean.rotation.z = -0.28;
  const vase = new THREE.Mesh(new THREE.LatheGeometry(
    [[7, 0], [12, 8], [12, 16], [6, 28], [5, 34], [8, 38]].map(([r, y]) => new THREE.Vector2(r * K, y * K)), 18), std('#e8e0cc', { roughness: 0.35 }));
  vase.position.set(wallX(745), wallY(268), -ROOM_DEPTH + 22);
  vase.castShadow = true;
  room.add(vase);
}

function addSofaSet(room) {
  const seat = std('#4a6fa5'), backMat = std('#3b5987'), light = std('#5a82bb');
  box(300, 100, 110, seat, 210, FLOOR + 50, -105, room);                    // base
  box(300, 150, 30, backMat, 210, FLOOR + 75, -145, room);                  // back
  box(30, 120, 110, backMat, 75, FLOOR + 60, -105, room);                   // arms
  box(30, 120, 110, backMat, 345, FLOOR + 60, -105, room);
  box(124, 16, 84, light, 150, FLOOR + 108, -100, room);                    // seat cushions
  box(124, 16, 84, light, 270, FLOOR + 108, -100, room);
  const c1 = box(64, 62, 22, std('#e0a458'), 118, FLOOR + 146, -112, room); // throw cushions
  c1.rotation.z = 0.2;
  const c2 = box(58, 58, 20, std('#e8e0cc'), 300, FLOOR + 144, -114, room);
  c2.rotation.z = -0.16;
  for (const x of [105, 315]) box(14, 8, 14, std('#3a2a1a'), x, FLOOR + 4, -60, room); // feet
}

function addLamp(room) {
  const x = 455, z = -105, poleH = 250;
  const metal = std('#2f2f35', { metalness: 0.5, roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 5, 24), metal);
  base.position.set(x, FLOOR + 2.5, z); base.castShadow = true; room.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, poleH, 10), metal);
  pole.position.set(x, FLOOR + poleH / 2, z); pole.castShadow = true; room.add(pole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(15, 26, 34, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: '#f2e6c8', emissive: '#ffcf85', emissiveIntensity: 0.7, side: THREE.DoubleSide, roughness: 0.9 }));
  shade.position.set(x, FLOOR + poleH + 12, z);
  room.add(shade);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(220, 220),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.set(x, FLOOR + poleH + 12, z - 60);
  room.add(glow);
}

function addPlant(room) {
  const x = 1170, z = -90;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(24, 17, 38, 22), std('#b9623b'));
  pot.position.set(x, FLOOR + 19, z); pot.castShadow = pot.receiveShadow = true; room.add(pot);
  const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 6, 22), std('#a5532f'));
  rimMesh.position.set(x, FLOOR + 40, z); rimMesh.castShadow = true; room.add(rimMesh);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(22, 20).rotateX(-Math.PI / 2), std('#3a2a1a'));
  soil.position.set(x, FLOOR + 43.2, z); room.add(soil);

  const leaf = new THREE.SphereGeometry(1, 10, 8).scale(8, 34, 2.5).translate(0, 34, 0);
  const greens = ['#4d9a4a', '#3f8641', '#5aad57'];
  for (let i = 0; i < 11; i++) {
    const g = new THREE.Group();
    g.position.set(x, FLOOR + 43, z);
    g.rotation.y = i * 0.97;
    const m = new THREE.Mesh(leaf, std(greens[i % 3], { side: THREE.DoubleSide }));
    m.rotation.z = 0.25 + (i % 4) * 0.2;
    m.scale.setScalar(0.8 + (i % 3) * 0.18);
    m.castShadow = true;
    g.add(m);
    room.add(g);
  }
}

function addRug(room) {
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 1 }));
  rug.scale.set(320, 1, 125);
  rug.position.set(330, FLOOR + 0.6, -70);
  rug.receiveShadow = true;
  room.add(rug);
}

// ---- room ----

export function createRoom() {
  const room = new THREE.Group();
  const wallH = FLOOR_Y + TOP;                 // from the floor up to the ceiling
  const cy = (TOP - FLOOR_Y) / 2;              // world y of the wall centre

  const wallTex = wallTexture();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH),
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 }));
  back.position.set(W / 2, cy, -ROOM_DEPTH);
  back.receiveShadow = true;
  room.add(back);

  const sideMat = std('#dccda9');
  const sides = [];                            // [mesh, which edge: -1 left, +1 right]
  for (const [x, ry] of [[0, Math.PI / 2], [W, -Math.PI / 2]]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_DEPTH, wallH), sideMat);
    side.rotation.y = ry;
    side.position.set(x, cy, -ROOM_DEPTH / 2);
    side.receiveShadow = true;
    room.add(side);
    sides.push([side, x === 0 ? -1 : 1, 0]);
  }

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, ROOM_DEPTH), std('#f3ead4'));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(W / 2, TOP, -ROOM_DEPTH / 2);
  room.add(ceiling);

  const floorTex = plankTexture();
  floorTex.repeat.set(W / 512, 1200 / 512);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, 1200),
    std('#ffffff', { map: floorTex, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, FLOOR, -ROOM_DEPTH + 600);
  floor.receiveShadow = true;
  room.add(floor);

  // Skirting along the three inside walls
  const skirt = std('#5c3a1a');
  const skirtBack = box(W, 8, 6, skirt, W / 2, FLOOR + 4, -ROOM_DEPTH + 3, room);
  sides.push([box(6, 8, ROOM_DEPTH, skirt, 3, FLOOR + 4, -ROOM_DEPTH / 2, room), -1, -3]);
  sides.push([box(6, 8, ROOM_DEPTH, skirt, W - 3, FLOOR + 4, -ROOM_DEPTH / 2, room), 1, -3]);

  addRug(room);
  addWindow(room);
  addPictureAndShelf(room);
  addSofaSet(room);
  addLamp(room);
  addPlant(room);

  // Corner and floor darkening just in front of the bare wall (decor stands in front of it)
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH),
    new THREE.MeshBasicMaterial({ map: shadeTexture(), transparent: true, depthWrite: false }));
  shade.position.set(W / 2, cy, -ROOM_DEPTH + 0.4);
  room.add(shade);

  // Fit the room to a view `w` logical pixels wide (the decor stays at its design position).
  // The box stretches sideways to the view edges; the room group is shifted to stay centred.
  const stretch = [back, ceiling, floor, shade, skirtBack];
  room.userData.setViewWidth = (w) => {
    const k = w / W;
    room.position.x = (w - W) / 2;
    for (const m of stretch) m.scale.x = k;
    wallTex.repeat.x = 10 * k;
    floorTex.repeat.x = (W / 512) * k;
    for (const [m, edge, inset] of sides) m.position.x = W / 2 + edge * (w / 2 + inset);
  };

  return room;
}
