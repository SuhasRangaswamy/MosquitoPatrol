// Boot and main loop for the 3D game (milestone P1: flight test in the two-storey house).
//   ?debug    collision boxes, plane sphere, FPS, draw calls, flight numbers
//
// The game starts at a menu (Play, Settings, Controls) with the plane parked on the living-room floor.
// Physics runs at a fixed PHYSICS.hz with an accumulator; rendering interpolates between the last two
// physics states, so flight is the same on 60 Hz and 144 Hz screens.
import * as THREE from 'three';
import { PHYSICS, FLIGHT, IMPACT, CAMERA, GROUND, MOSQUITO } from './config.js';
import { settings, set, onSettingsChange } from './settings.js';
import { ArcadeFlight } from './flight/arcade.js';
import { Controls } from './controls.js';
import { ChaseCamera } from './camera.js';
import { createHouse } from './house.js';
import { createPlane } from './render/plane.js';
import { createMosquitoes } from './render/mosquito.js';
import { createBullets, createParticles } from './render/shots.js';
import { Swarm } from './mosquitoes.js';
import { Gun } from './gun.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Motion } from './motion.js';
import { Pad } from './gamepad.js';
import { TouchUI } from './touch.js';
import { createDebugView } from './debug.js';
import { initFullscreen } from './fullscreen.js';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const STEP = 1 / PHYSICS.hz;

// ---- renderer, scene, camera ----
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x1a1a1a);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, CAMERA.near, CAMERA.far);

const house = createHouse();
scene.add(house.group);
const plane = createPlane();
scene.add(plane);
plane.traverse((o) => { if (o.isMesh) o.castShadow = true; });
const swarm = new Swarm(house.colliders);
const gun = new Gun(house.colliders, swarm);
const mosquitoView = createMosquitoes(), bulletView = createBullets(), particleView = createParticles();
scene.add(mosquitoView, bulletView, particleView);

const flight = new ArcadeFlight();
const controls = new Controls(window);
const chase = new ChaseCamera(camera);
const hud = new Hud();
const motion = new Motion();
const pad = new Pad();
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
  landings: 0,
  spin: new THREE.Vector3(),
};
const prevPos = new THREE.Vector3();
const prevQ = new THREE.Quaternion();
const renderPos = new THREE.Vector3();
const renderQ = new THREE.Quaternion();

// Park the plane on the floor at the start point (the normal start and every respawn), or, for the
// scripted checks, put it in the air at cruise speed (air = true).
function spawn(air = false) {
  const { position, heading } = house.spawn;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
  if (air) {
    flight.reset(position, q);
    controls.throttle = FLIGHT.startThrottle;
  } else {
    flight.reset(position, q, 0);
    flight.land(0);
    controls.throttle = 0;
    controls.onLand();
  }
  controls.aimAlong(flight.forward);
  controls.mouseActive = true;
  prevPos.copy(flight.position);
  prevQ.copy(flight.orientation);
  chase.snap(flight.position, levelForward(), house.colliders);
}
spawn();

// A fresh game: plane on the floor, new mosquitoes, score back to zero.
function newGame() {
  spawn();
  swarm.clear(); gun.clear();
  S.score = 0; S.kills = 0;
  swarm.update(0, flight.position);
}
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
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

const DOWN = new THREE.Vector3(0, -1, 0);

function collide() {
  const hit = house.colliders.sphere(flight.position, FLIGHT.radius);
  if (hit) {
    const n = hit.normal;
    flight.position.addScaledVector(n, hit.depth);
    const into = -flight.velocity.dot(n);
    if (!(n.y > 0.7 && !flight.onGround && canLand() && touchDown())) {
      if (into > 0) bump(n, into);
    }
  }
  if (flight.onGround) keepSupported();
}

// Upright, not diving, coming down (or level), and not just after a take-off.
function canLand() {
  return flight.airTime > GROUND.landGrace && Math.abs(flight.bank) < GROUND.maxBank &&
    flight.forward.y > -Math.sin(GROUND.maxDive) && flight.velocity.y <= 0.05;
}

// Land if there really is a surface right under the plane's centre (not just an edge).
function touchDown() {
  const d = house.colliders.ray(flight.position, DOWN, FLIGHT.radius + 0.03);
  if (d > FLIGHT.radius + 0.02) return false;
  flight.land(flight.position.y - d);
  controls.onLand();
  S.landings++;
  return true;
}

// While on the ground: follow the surface, or start falling when the wheels roll off its edge.
function keepSupported() {
  const d = house.colliders.ray(flight.position, DOWN, FLIGHT.radius + 0.03);
  if (d > FLIGHT.radius + 0.015) flight.leaveGround();
  else flight.groundY = flight.position.y - d;
}

// Soft bump: bounce off and turn the nose along the surface. Only a real knock costs speed; a
// scrape (every step the plane stays in contact) must not, or the plane grinds to a halt.
function bump(n, into) {
  flight.velocity.addScaledVector(n, into * (1 + IMPACT.bounce));
  if (into > IMPACT.bumpMin) { flight.speed *= IMPACT.bumpSlow; S.bumps++; }
  const fn = flight.forward.dot(n);
  if (fn >= 0) return;
  // Remove the into-surface part of the nose direction and tip it slightly away from the surface.
  const along = tmpV.copy(flight.forward).addScaledVector(n, -fn + 0.15);
  if (flight.onGround) {
    along.y = 0;
    if (along.lengthSq() > 1e-6) flight.heading = Math.atan2(-along.z, along.x);
    return;
  }
  along.normalize();
  flight.orientation.premultiply(tmpQ.setFromUnitVectors(flight.forward, along)).normalize();
  flight.updateAxes();
  if (controls.aimDir.dot(n) < -0.2) controls.aimAlong(flight.forward);
}

function physicsStep() {
  prevPos.copy(flight.position);
  prevQ.copy(flight.orientation);
  flight.step(STEP, controls.update(STEP, flight));
  collide();
  // Shooting: hold fire (or auto-fire); the beginner gun bends a little toward mosquitoes near the nose line.
  gun.trigger(STEP, controls.firing || settings.autoFire, flight, settings.flightMode === 'beginner');
  gun.step(STEP);
  swarm.update(STEP, flight.position);
}

// ---- cameras ----
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const fpvEye = new THREE.Vector3(...CAMERA.fpvEye);
const fpvTurn = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, -Math.PI / 2);   // camera looks along -z, the plane along +x
const renderFwd = new THREE.Vector3();
const renderUp = new THREE.Vector3();

// The nose direction for the chase camera: on the ground the plane sits tail-down, so use the level heading.
function levelForward() {
  return flight.onGround ? new THREE.Vector3(Math.cos(flight.heading), 0, -Math.sin(flight.heading)) : flight.forward.clone();
}

// Switch between the chase view and the cockpit view: near plane and field of view differ.
function applyView() {
  const fpv = settings.view === 'fpv';
  camera.near = fpv ? CAMERA.fpvNear : CAMERA.near;
  camera.fov = fpv ? CAMERA.fpvFov : CAMERA.fov;
  camera.updateProjectionMatrix();
  if (!fpv) chase.snap(renderPos, levelForward(), house.colliders);
  else firstPerson();
}
const toggleView = () => set('view', settings.view === 'chase' ? 'fpv' : 'chase');

function firstPerson() {
  camera.position.copy(fpvEye).applyQuaternion(renderQ).add(renderPos);
  camera.quaternion.copy(renderQ).multiply(fpvTurn);
}

// Title screen: the camera circles the parked plane.
function orbit(now) {
  const a = (now / 1000) * 0.3;
  chase.pos.set(renderPos.x + Math.cos(a) * 0.7, renderPos.y + 0.26, renderPos.z + Math.sin(a) * 0.7);
  chase.clamp(renderPos, house.colliders);
  camera.position.copy(chase.pos);
  camera.up.set(0, 1, 0);
  // look a little to the left of the plane, so it shows right of centre (the menu panel is on the left)
  const dx = renderPos.x - camera.position.x, dz = renderPos.z - camera.position.z, len = Math.hypot(dx, dz) || 1;
  const off = Math.min(0.2, window.innerWidth / Math.max(window.innerHeight, 1) * 0.1);
  camera.lookAt(renderPos.x + (dz / len) * off, renderPos.y + 0.02, renderPos.z - (dx / len) * off);
}

// ---- menu, pause, pointer lock ----
const menu = new Menu({ play: start, restart: () => { newGame(); start(); }, motion, pad });
const touch = new TouchUI({
  onThrottle: (v) => { controls.throttle = v; },
  onTakeoff: () => { if (S.mode === 'flying') controls.takeOff(flight); },
  onView: toggleView,
  onCalibrate: () => motion.calibrate(),
  onReset: () => { if (S.mode === 'flying') spawn(); },
  onPause: () => pause(),
});
controls.inputs = { motion, pad, touch };

const HELP = {
  beginner: {
    keyboard: '<b>Mouse</b> steer &nbsp; <b>T</b> take off &nbsp; <b>Space</b> / click fire &nbsp; <b>A / D</b> roll &nbsp; <b>\u2193 / \u2191</b> nose up / down &nbsp; <b>V</b> view &nbsp; <b>R</b> floor &nbsp; <b>H</b> hide &nbsp; <b>Esc</b> pause',
    joystick: '<b>Left stick</b> bank and climb &nbsp; <b>B</b> / TAKE OFF &nbsp; <b>A</b> / FIRE: shoot &nbsp; <b>Y</b> view &nbsp; <b>Start</b> pause',
    motion: '<b>Tilt the phone</b> to steer &nbsp; <b>TAKE OFF</b> and <b>FIRE</b> buttons &nbsp; <b>Calibrate</b> sets the neutral pose &nbsp; <b>View</b> button: change view',
  },
  advanced: {
    keyboard: '<b>Space</b> / click fire &nbsp; <b>A / D</b> roll &nbsp; <b>\u2193 / \u2191</b> pitch &nbsp; <b>Q / E</b> yaw &nbsp; <b>W / S</b> throttle &nbsp; <b>Mouse</b> roll + pitch &nbsp; <b>V</b> view &nbsp; <b>R</b> floor &nbsp; <b>Esc</b> pause',
    joystick: '<b>Left stick</b> roll + pitch &nbsp; <b>A</b> / FIRE: shoot &nbsp; <b>LB / RB</b> or rudder slider: yaw &nbsp; <b>RT / LT</b> or slider: throttle &nbsp; <b>Y</b> view &nbsp; <b>Start</b> pause',
    motion: '<b>Tilt the phone</b> roll + pitch &nbsp; <b>FIRE</b> button: shoot &nbsp; <b>Rudder slider</b> yaw &nbsp; <b>Slider</b> throttle &nbsp; <b>Calibrate</b> neutral pose',
  },
};

function setMode(mode) {
  S.mode = mode;
  controls.enabled = mode === 'flying';
  applyScheme();
}

// Scheme-dependent bits: on-screen controls and the help line.
function applyScheme() {
  touch.show(S.mode !== 'flying' ? 'keyboard' : settings.scheme, settings.flightMode);
  document.getElementById('hud').classList.toggle('hidden', S.mode !== 'flying');
  hud.setHelp(HELP[settings.flightMode][settings.scheme], settings.showHelp && S.mode === 'flying');
  document.getElementById('hud-throttle-row').classList.toggle('hidden', settings.flightMode !== 'advanced');
  document.body.classList.toggle('assist', settings.flightMode !== 'advanced');
}

async function start() {
  if (settings.scheme === 'motion') await motion.enable();   // inside the click: iOS asks permission here
  motion.calibrate();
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
  if (key === 'view') applyView();
  if (key === 'flightMode') { controls.mouseStick.x = controls.mouseStick.y = 0; controls.aimAlong(flight.forward); }
  if (key === 'scheme') { controls.mouseActive = settings.scheme === 'keyboard'; if (settings.scheme === 'keyboard') controls.aimAlong(flight.forward); }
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
  if (e.code === 'KeyT' && S.mode === 'flying') controls.takeOff(flight);
  if (e.code === 'KeyR' && S.mode === 'flying') spawn();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

menu.show(false);
applyScheme();
if (settings.scheme === 'motion') motion.enable();   // Android needs no permission; iOS asks again on Play

// ---- resize ----
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
  if (pad.pressed(1) && S.mode === 'flying') controls.takeOff(flight);
  if (pad.pressed(8) && S.mode === 'flying') spawn();
}

// ---- main loop ----
let last = performance.now();
let acc = 0;
let fps = 60;
const aimPoint = new THREE.Vector3();
const nosePoint = new THREE.Vector3();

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
  plane.position.copy(renderPos);
  plane.quaternion.copy(renderQ);
  plane.userData.update(S.mode === 'flying' ? dt : 0, controls.throttle, true);
  renderFwd.set(1, 0, 0).applyQuaternion(renderQ);
  renderUp.set(0, 1, 0).applyQuaternion(renderQ);

  if (S.mode === 'menu') orbit(now);
  else if (S.mode === 'flying') {
    if (settings.view === 'fpv') firstPerson();
    else {
      // On the ground the plane sits tail-down; the camera follows the level heading instead.
      if (flight.onGround) renderFwd.set(Math.cos(flight.heading), 0, -Math.sin(flight.heading));
      chase.update(dt, renderPos, renderFwd, renderUp, flight.speed, house.colliders);
    }
  }
  gun.updateParticles(dt);
  mosquitoView.userData.update(swarm.list);
  bulletView.userData.update(gun.bullets);
  particleView.userData.update(gun.particles);
  renderer.render(scene, camera);

  renderFwd.set(1, 0, 0).applyQuaternion(renderQ);
  aimPoint.copy(renderPos).addScaledVector(controls.aimDir, 8);
  nosePoint.copy(renderPos).addScaledVector(renderFwd, 8);
  touch.setThrottle(controls.throttle);
  touch.setTakeoff(S.mode === 'flying' && flight.onGround && !controls.taking);
  hud.update({
    speed: flight.speed, throttle: controls.throttle, stalled: flight.stalled, taking: controls.taking, assist: settings.flightMode !== 'advanced', score: S.score, best: S.best, target: swarm.nearest(renderPos)?.pos ?? null,
    ground: !flight.onGround ? null : flight.speed < GROUND.takeoffSpeed ? 'slow' : 'ready',
    camera, aimPoint, nosePoint, showMarkers: S.mode === 'flying', mouseAim: controls.mouseActive && settings.scheme === 'keyboard',
  });
  if (debugView) {
    debugView.update(renderPos);
    const info = renderer.info.render;
    const p = flight.position;
    hud.debug(`${flight.onGround ? 'ON GROUND' : 'flying'}  landings ${S.landings}  ${settings.flightMode}/${settings.scheme}/${settings.view}\n${fps.toFixed(0)} fps  ${info.calls} calls  ${info.triangles} tris\n` +
      `pos ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}  speed ${flight.speed.toFixed(2)}\n` +
      `bank ${(flight.bank * 180 / Math.PI).toFixed(0)}°  bumps ${S.bumps}  mosquitoes ${swarm.list.length}  kills ${S.kills}  camera arm cut ${(chase.blocked * 100).toFixed(0)}%`);
  }
}

document.getElementById('loading').remove();
renderer.render(scene, camera);
requestAnimationFrame(frame);

// Handles for DevTools and automated checks. spawn() parks the plane on the floor; spawnAir() starts it flying.
window.__sim = {
  THREE, flight, controls, chase, house, state: S, spawn, newGame, swarm, gun, spawnAir: () => spawn(true), physicsStep, setMode, camera, renderer,
  settings, set, motion, pad, touch, menu, start, pause, applyView, toggleView,
};
