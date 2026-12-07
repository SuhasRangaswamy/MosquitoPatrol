// The cutaway room as a real 3D box, open at the front. Placeholder geometry built from
// primitives (milestone M7); replaced by a modeled room in M10.
import * as THREE from 'three';
import { SCREEN, FLOOR_Y } from '../config.js';
import { CAMERA_DISTANCE, ROOM_DEPTH } from './scene.js';

const W = SCREEN.w;
const TOP = 40;                              // logical y of the ceiling (above the screen top)
const K = (CAMERA_DISTANCE + ROOM_DEPTH) / CAMERA_DISTANCE; // back-wall scale so decor lines up with 2D

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Box on the back wall at logical rect (x, y, w, h) that appears at that same place on screen.
function onWall(lx, ly, lw, lh, depth, mat, parent, zOff = 0) {
  const cx = lx + lw / 2, cy = ly + lh / 2;
  const wx = SCREEN.w / 2 + (cx - SCREEN.w / 2) * K;
  const wy = -(SCREEN.h / 2 + (cy - SCREEN.h / 2) * K);
  return box(lw * K, lh * K, depth, mat, wx, wy, -ROOM_DEPTH + depth / 2 + zOff, parent);
}

function plankTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const shades = ['#8b5a2b', '#85552a', '#936133', '#8e5d2e'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = shades[i % shades.length];
    g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, i * 64, 512, 2);
    const off = (i % 2) * 128 + 40;
    g.fillRect(off, i * 64, 2, 64);
    g.fillRect(off + 256, i * 64, 2, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function wallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#e8d9b5'; g.fillRect(0, 0, 256, 8);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 1);
  return t;
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#6fb6e8'); grad.addColorStop(1, '#cdeafc');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRoom() {
  const room = new THREE.Group();
  const wallH = FLOOR_Y + TOP;                 // from the floor up to the ceiling
  const cy = (TOP - FLOOR_Y) / 2;              // world y of the wall centre

  const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH), wallMat);
  back.position.set(W / 2, cy, -ROOM_DEPTH);
  back.receiveShadow = true;
  room.add(back);

  const sideMat = std('#dccda9');
  const left = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_DEPTH, wallH), sideMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(0, cy, -ROOM_DEPTH / 2);
  left.receiveShadow = true;
  const right = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_DEPTH, wallH), sideMat);
  right.rotation.y = -Math.PI / 2;
  right.position.set(W, cy, -ROOM_DEPTH / 2);
  right.receiveShadow = true;
  room.add(left, right);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, ROOM_DEPTH), std('#f3ead4'));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(W / 2, TOP, -ROOM_DEPTH / 2);
  room.add(ceiling);

  const floorTex = plankTexture();
  floorTex.repeat.set(W / 512, 1200 / 512);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, 1200), std('#ffffff', { map: floorTex, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, -FLOOR_Y, -ROOM_DEPTH + 600);
  floor.receiveShadow = true;
  room.add(floor);

  // Skirting along the three inside walls
  const skirt = std('#5c3a1a');
  box(W, 8, 6, skirt, W / 2, -(FLOOR_Y - 4), -ROOM_DEPTH + 3, room);
  box(6, 8, ROOM_DEPTH, skirt, 3, -(FLOOR_Y - 4), -ROOM_DEPTH / 2, room);
  box(6, 8, ROOM_DEPTH, skirt, W - 3, -(FLOOR_Y - 4), -ROOM_DEPTH / 2, room);

  // Window (logical rect 820,110 260x220), with glass, bars and a sill
  const frame = std('#6b4a2b');
  onWall(820, 110, 260, 220, 14, frame, room);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(236 * K, 196 * K),
    new THREE.MeshBasicMaterial({ map: skyTexture() }));
  glass.position.set(SCREEN.w / 2 + (950 - SCREEN.w / 2) * K, -(SCREEN.h / 2 + (220 - SCREEN.h / 2) * K), -ROOM_DEPTH + 14.5);
  room.add(glass);
  onWall(946, 122, 8, 196, 18, frame, room);
  onWall(832, 216, 236, 8, 18, frame, room);
  onWall(806, 326, 288, 12, 30, frame, room);   // sill

  // Picture (logical rect 360,120 180x120)
  onWall(360, 120, 180, 120, 8, std('#b04a4a'), room);
  onWall(370, 130, 160, 100, 10, std('#e6c35c'), room);

  // Sofa (logical rect 60,470 300x150)
  const seat = std('#4a6fa5'), backMat = std('#3b5987');
  box(300, 100, 110, seat, 210, -(FLOOR_Y - 50), -105, room);
  box(300, 150, 30, backMat, 210, -(FLOOR_Y - 75), -145, room);
  box(30, 120, 110, backMat, 75, -(FLOOR_Y - 60), -105, room);
  box(30, 120, 110, backMat, 345, -(FLOOR_Y - 60), -105, room);

  return room;
}
