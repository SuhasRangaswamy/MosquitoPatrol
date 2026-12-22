// Boot and main loop for the 3D game: a toy helicopter gunship hunting mosquitoes in a two-storey house.
//   ?debug    collision boxes, helicopter sphere, FPS, draw calls, flight numbers
//
// The game starts at a menu (Play, Settings, Controls) with the helicopter parked on the living-room floor.
// Physics runs at a fixed PHYSICS.hz with an accumulator; rendering interpolates between the last two
// physics states, so flight is the same on 60 Hz and 144 Hz screens.
import * as THREE from 'three';
import { PHYSICS, HELI, HELIS, CAMERA, MOSQUITO, ROCKET } from './config.js';
import { settings, set, onSettingsChange } from './settings.js';
import { HeliFlight } from './flight/heli.js';
import { Controls } from './controls.js';
import { ChaseCamera } from './camera.js';
import { createHouse } from './house.js';
import { createHeli } from './render/heli.js';
import { createMosquitoes } from './render/mosquito.js';
import { createBullets, createRockets, createParticles } from './render/shots.js';
import { Swarm } from './mosquitoes.js';
import { Gun } from './gun.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Motion } from './motion.js';
import { Pad } from './gamepad.js';
import { TouchUI } from './touch.js';
import { createDebugView } from './debug.js';
import { initFullscreen } from './fullscreen.js';
import { Sound } from './audio.js';
import { Furniture, FURNITURE, loadHeliModel } from './furniture.js';
import { Quality } from './quality.js';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const STEP = 1 / PHYSICS.hz;

// ---- loading screen: each stage is drawn before the next (blocking) one starts ----
const loadBar = document.getElementById('loading-bar'), loadLabel = document.getElementById('loading-label');
const stage = (label, pct) => {
  loadLabel.textContent = label; loadBar.style.width = pct + '%';
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
};

// ---- renderer, scene, camera ----
await stage('Starting the engine…', 8);
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(0x1a1a1a);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, CAMERA.near, CAMERA.far);

await stage('Loading furniture…', 15);
const furniture = new Furniture();
await furniture.load(FURNITURE, (done, total) => { loadBar.style.width = (15 + 15 * done / total) + '%'; });
await stage('Building the house…', 32);
const house = createHouse(furniture);
scene.add(house.group);
await stage('Assembling the helicopter…', 70);
// Every helicopter is built up front so the menu can switch at once; only the chosen one is shown.
const helis = {};
await Promise.all(Object.entries(HELIS).map(async ([key, h]) => {
  helis[key] = createHeli(await loadHeliModel(h.file));
  helis[key].visible = false;
  scene.add(helis[key]);
}));
let heli = helis[settings.heli];
heli.visible = true;
const swarm = new Swarm(house.colliders, house.lamps);
const gun = new Gun(house.colliders, swarm);
const mosquitoView = createMosquitoes(), bulletView = createBullets(), rocketView = createRockets(), particleView = createParticles();
scene.add(mosquitoView, bulletView, rocketView, particleView);

await stage('Releasing the mosquitoes…', 88);
const flight = new HeliFlight();
const controls = new Controls(window);
const chase = new ChaseCamera(camera);
const hud = new Hud();
const motion = new Motion();
const pad = new Pad();
const sound = new Sound();
const sun = house.group.children.find((c) => c.isDirectionalLight);
let qualityReady = false;
const quality = new Quality((lvl, n, ratio) => {
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = lvl.shadows;
  if (sun) sun.castShadow = lvl.shadows;
  if (qualityReady) resize();
});
qualityReady = true;
const debugView = debug ? createDebugView(scene, house.colliders) : null;
initFullscreen(document.getElementById('fullscreen'));

// ---- game state ----
const HS_KEY = 'mosquitoPatrol3d.highScore';
const loadBest = () => { try { return +localStorage.getItem(HS_KEY) || 0; } catch { return 0; } };
const S = {
  mode: 'menu',            // menu | flying | paused
  score: 0,
  kills: 0,
  best: loadBest(),
  bumps: 0,
};
const prevPos = new THREE.Vector3();
const prevQ = new THREE.Quaternion();
const renderPos = new THREE.Vector3();
const renderQ = new THREE.Quaternion();

// Park the helicopter on the floor at the start point (the normal start and every reset), or, for the
// scripted checks, hover it 1.4 m up (air = true).
function spawn(air = false) {
  const { position, heading } = house.spawn;
  const p = position.clone();
  p.y = air ? 1.4 : HELI.radius;
  flight.reset(p, heading);
  flight.onGround = !air;
  controls.recenterAim();
  controls.updateAimDir(flight.heading);
  prevPos.copy(flight.position);
  prevQ.copy(flight.orientation);
  chase.snap(flight.position, flight.forward, house.colliders);
}
spawn();

// A fresh game: helicopter on the floor, new mosquitoes, score back to zero.
function newGame() {
  spawn();
  swarm.clear(); gun.clear();
  S.score = 0; S.kills = 0;
  swarm.update(0, flight.position);
}
gun.onSound = (type, pos) => sound.play(type, pos);
gun.onKill = () => {
  S.kills++;
  S.score += MOSQUITO.points;
  if (S.score > S.best) {
    S.best = S.score;
    try { localStorage.setItem(HS_KEY, String(S.best)); } catch { /* not saved */ }
  }
};
newGame();

// ---- collisions with the house ----
const DOWN = new THREE.Vector3(0, -1, 0);

// Push the helicopter out of whatever it touches and stop it moving into the surface. Nothing ends the
// game: every touch is just a bump. Resting on a flat top (floor, table, sofa) sets onGround.
function collide() {
  const hit = house.colliders.sphere(flight.position, HELI.radius);
  if (hit) {
    const n = hit.normal;
    flight.position.addScaledVector(n, hit.depth);
    const into = -flight.velocity.dot(n);
    if (into > 0) {
      flight.velocity.addScaledVector(n, into * (1 + HELI.bounce));
      if (into > HELI.bumpMin) { S.bumps++; sound.play('bump', null, into / 1.5); }
    }
  }
  const d = house.colliders.ray(flight.position, DOWN, HELI.radius + 0.02);
  flight.onGround = d <= HELI.radius + HELI.floorTolerance && flight.velocity.y <= 0.05;
}

let rocketHeld = false;

function physicsStep() {
  prevPos.copy(flight.position);
  prevQ.copy(flight.orientation);
  flight.step(STEP, controls.update(STEP, flight));
  collide();
  // Weapons: the gun fires only while its button is held and a rocket only when its button is pressed (nothing is automatic). Beginner mode helps the aim.
  const aim = controls.updateAimDir(flight.heading);
  const assist = settings.flightMode === 'beginner';
  gun.trigger(STEP, controls.firing, flight, aim, assist);
  const rocketNow = controls.rocketing;
  if (rocketNow && !rocketHeld) gun.launch(flight, aim);   // one rocket per press
  rocketHeld = rocketNow;
  gun.step(STEP);
  swarm.update(STEP, flight.position);
}

// ---- cameras ----
const fpvEye = new THREE.Vector3();
const eyeTurn = new THREE.Quaternion();
const lookAt = new THREE.Vector3();
const renderFwd = new THREE.Vector3();
let spool = 0;                       // rotor speed, 0 (idle on the floor) to 1

// Switch between the chase view and the cockpit view: near plane and field of view differ.
function applyView() {
  const fpv = settings.view === 'fpv';
  camera.near = fpv ? CAMERA.fpvNear : CAMERA.near;
  camera.fov = fpv ? CAMERA.fpvFov : CAMERA.fov;
  camera.updateProjectionMatrix();
  heli.visible = !fpv;
  if (!fpv) chase.snap(renderPos, flight.forward, house.colliders);
  else firstPerson();
}
// Put the chosen helicopter in the scene: model, weapon positions and cockpit eye. It takes over where the
// last one was, so it can be changed in the pause menu too.
function applyHeli() {
  const next = helis[settings.heli];
  next.position.copy(heli.position);
  next.quaternion.copy(heli.quaternion);
  heli.visible = false;
  heli = next;
  heli.visible = !(settings.view === 'fpv' && S.mode !== 'menu');
  gun.mounts = HELIS[settings.heli];
  fpvEye.fromArray(HELIS[settings.heli].fpvEye);
}
const toggleView = () => set('view', settings.view === 'chase' ? 'fpv' : 'chase');

// From the canopy, looking along the gun's aim.
function firstPerson() {
  eyeTurn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), flight.heading);
  camera.position.copy(fpvEye).applyQuaternion(eyeTurn).add(renderPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(lookAt.copy(camera.position).add(flight.forward));
}

// Title screen: the camera circles the parked helicopter.
function orbit(now) {
  const a = (now / 1000) * 0.3;
  chase.pos.set(renderPos.x + Math.cos(a) * 0.7, renderPos.y + 0.26, renderPos.z + Math.sin(a) * 0.7);
  chase.clamp(renderPos, house.colliders);
  camera.position.copy(chase.pos);
  camera.up.set(0, 1, 0);
  // look a little to the left of the helicopter, so it shows right of centre (the menu panel is on the left)
  const dx = renderPos.x - camera.position.x, dz = renderPos.z - camera.position.z, len = Math.hypot(dx, dz) || 1;
  const off = Math.min(0.2, window.innerWidth / Math.max(window.innerHeight, 1) * 0.1);
  camera.lookAt(renderPos.x + (dz / len) * off, renderPos.y + 0.02, renderPos.z - (dx / len) * off);
}

// ---- menu, pause, pointer lock ----
const menu = new Menu({ play: start, restart: () => { newGame(); start(); }, motion, pad });
const touch = new TouchUI({
  onView: toggleView,
  onCalibrate: () => motion.calibrate(),
  onReset: () => { if (S.mode === 'flying') spawn(); },
  onPause: () => pause(),
});
controls.inputs = { motion, pad, touch };

const HELP = {
  beginner: {
    keyboard: '<b>W/S</b> fly &nbsp; <b>A/D</b> strafe &nbsp; <b>Q/E</b> turn &nbsp; <b>Space</b> up <b>C</b> down &nbsp; <b>Click</b> gun &nbsp; <b>Right-click</b> rocket &nbsp; <b>V</b> view &nbsp; <b>Esc</b> pause',
    joystick: '<b>Left stick</b> fly and turn &nbsp; <b>Right stick</b> turn &nbsp; <b>RT/LT</b> up/down &nbsp; <b>A</b> gun &nbsp; <b>B</b> rocket &nbsp; <b>Y</b> view &nbsp; <b>Start</b> pause',
    motion: '<b>Tilt</b> to fly and turn &nbsp; <b>Lever</b> up/down &nbsp; <b>FIRE</b> gun &nbsp; <b>ROCKET</b> rockets &nbsp; <b>Calibrate</b> neutral pose',
  },
  advanced: {
    keyboard: '<b>W/S</b> tilt fwd/back &nbsp; <b>A/D</b> tilt left/right &nbsp; <b>Q/E</b> yaw &nbsp; <b>Space</b> climb <b>C</b> descend &nbsp; <b>Click</b> gun &nbsp; <b>Right-click</b> rocket &nbsp; <b>Esc</b> pause',
    joystick: '<b>Left stick</b> tilt &nbsp; <b>Right stick</b> yaw &nbsp; <b>RT/LT</b> climb/descend &nbsp; <b>A</b> gun &nbsp; <b>B</b> rocket &nbsp; <b>Start</b> pause',
    motion: '<b>Tilt</b> to tilt the helicopter &nbsp; <b>Rudder</b> yaw &nbsp; <b>Lever</b> climb &nbsp; <b>FIRE</b> gun &nbsp; <b>ROCKET</b> rockets',
  },
};

function setMode(mode) {
  S.mode = mode;
  sound.active = mode === 'flying';
  controls.enabled = mode === 'flying';
  applyScheme();
}

// Scheme-dependent bits: on-screen controls and the help line.
function applyScheme() {
  touch.show(S.mode !== 'flying' ? 'keyboard' : settings.scheme, settings.flightMode);
  document.getElementById('hud').classList.toggle('hidden', S.mode !== 'flying');
  hud.setHelp(HELP[settings.flightMode][settings.scheme], settings.showHelp && S.mode === 'flying');
}

async function start() {
  if (settings.scheme === 'motion') await motion.enable();   // inside the click: iOS asks permission here
  motion.calibrate();
  sound.unlock();
  menu.hide();
  setMode('flying');
  applyView();
  last = performance.now();
  if (settings.scheme === 'keyboard') {
    try { await canvas.requestPointerLock(); } catch { /* not allowed here: plain mouse movement still steers */ }
  }
}

function pause() {
  if (S.mode !== 'flying') return;
  document.exitPointerLock?.();
  setMode('paused');
  menu.show(true);
}

onSettingsChange((key) => {
  if (key === 'heli') applyHeli();
  if (key === 'view') applyView();
  if (key === 'quality') quality.sync();
  if (key === 'scheme') controls.mouseAimed = false;
  applyScheme();
});

document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && S.mode === 'flying') pause();
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape') pause();
  if (e.code === 'Enter' && menu.visible && menu.current === 'main') start();
  if (e.code === 'KeyV' && S.mode !== 'menu') toggleView();
  if (e.code === 'KeyR' && S.mode === 'flying') spawn();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

applyHeli();
menu.show(false);
applyScheme();
if (settings.scheme === 'motion') motion.enable();   // Android needs no permission; iOS asks again on Play

// ---- resize ----
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(quality.ratio);
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---- gamepad buttons: Start pauses / starts, A starts from the menu, Y changes the view, Back resets ----
function padButtons() {
  pad.poll();
  if (!pad.connected) return;
  if (pad.pressed(9)) { if (S.mode === 'flying') pause(); else start(); }
  if (pad.pressed(0) && menu.visible && menu.current === 'main') start();
  if (pad.pressed(3) && S.mode !== 'menu') toggleView();
  if (pad.pressed(8) && S.mode === 'flying') spawn();
}

// ---- main loop ----
let last = performance.now();
let acc = 0;
let fps = 60;
const aimPoint = new THREE.Vector3();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  if (dt > 0) fps += (1 / dt - fps) * 0.05;
  padButtons();

  if (S.mode === 'flying') {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < PHYSICS.maxSteps) { physicsStep(); acc -= STEP; steps++; }
    if (steps === PHYSICS.maxSteps) acc = 0;
  }

  // Interpolate between the last two physics states for smooth motion at any refresh rate.
  const alpha = S.mode === 'flying' ? acc / STEP : 1;
  renderPos.lerpVectors(prevPos, flight.position, alpha);
  renderQ.slerpQuaternions(prevQ, flight.orientation, alpha);
  heli.position.copy(renderPos);
  heli.quaternion.copy(renderQ);
  // Rotors idle on the floor and spin up as soon as the helicopter is told to lift off or move.
  const busy = !flight.onGround || controls.out.lift > 0 || controls.out.move !== 0;
  sound.listener = renderPos;
  if (S.mode === 'flying') quality.frame(dt);
  spool += ((S.mode === 'flying' && busy ? 1 : 0) - spool) * Math.min(1, 3 * dt);
  heli.userData.update(dt, spool);
  sound.update(spool, S.mode === 'flying' ? (swarm.nearest(renderPos)?.pos.distanceTo(renderPos) ?? Infinity) : Infinity);

  if (S.mode === 'menu') orbit(now);
  else if (S.mode === 'flying') {
    if (settings.view === 'fpv') firstPerson();
    else chase.update(dt, renderPos, flight.forward, house.colliders);
  }
  gun.updateParticles(dt);
  mosquitoView.userData.update(swarm.list);
  bulletView.userData.update(gun.bullets);
  rocketView.userData.update(gun.rockets);
  particleView.userData.update(gun.particles);
  renderer.render(scene, camera);

  aimPoint.copy(renderPos).addScaledVector(controls.aimDir, 8);
  hud.update({
    speed: flight.speed, altitude: flight.position.y - HELI.radius, rockets: gun.ammo, maxRockets: ROCKET.maxAmmo,
    onGround: flight.onGround, score: S.score, best: S.best, target: swarm.nearest(renderPos)?.pos ?? null,
    camera, aimPoint, showMarkers: S.mode === 'flying',
  });
  if (debugView) {
    debugView.update(renderPos);
    const info = renderer.info.render;
    const p = flight.position;
    hud.debug(`${flight.onGround ? 'ON GROUND' : 'flying'}  ${settings.flightMode}/${settings.scheme}/${settings.view}\n${fps.toFixed(0)} fps  ${info.calls} calls  ${info.triangles} tris\n` +
      `pos ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}  speed ${flight.speed.toFixed(2)}  aim ${(controls.aimYaw * 180 / Math.PI).toFixed(0)}° ${(controls.aimPitch * 180 / Math.PI).toFixed(0)}°\n` +
      `quality ${quality.level}  bumps ${S.bumps}  mosquitoes ${swarm.list.length}  kills ${S.kills}  camera arm cut ${(chase.blocked * 100).toFixed(0)}%`);
  }
}

await stage('Ready', 100);
document.getElementById('loading').remove();
renderer.render(scene, camera);
requestAnimationFrame(frame);

// Handles for DevTools and automated checks. spawn() parks the helicopter on the floor; spawnAir() hovers it.
window.__sim = {
  THREE, flight, controls, chase, house, state: S, spawn, newGame, swarm, gun, spawnAir: () => spawn(true), physicsStep, setMode, camera, renderer,
  settings, set, motion, pad, touch, menu, start, pause, applyView, toggleView, sound, quality, furniture,
};
