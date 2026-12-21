// Input -> helicopter controls { move, strafe, lift, yaw, yawDelta, assist }, plus the gun's aim and the
// trigger states.
//
// Two flight modes (settings.flightMode):
//  - beginner: sticks command a velocity, the helicopter hovers when you let go, bullets and rockets
//    get aim assist. On a stick or tilt the left / right axis TURNS the helicopter.
//  - advanced: the cyclic tilts the body so the helicopter drifts and must be braked; no aim assist.
//    On a stick or tilt the left / right axis STRAFES, and yaw has its own control (rudder slider, right
//    stick, Q / E).
//
// Three control schemes (settings.scheme); the keyboard works in all of them:
//   keyboard   W / S forward and back, A / D strafe, Q / E (or ← / →) turn, Space climb, C / Shift descend,
//              mouse aims inside an 80 degree cone in front of the helicopter, left button = gun, right = rocket
//   joystick   gamepad or the on-screen stick + lift lever; right stick turns and aims
//   motion     phone tilt replaces the stick (forward / back and left / right)
import * as THREE from 'three';
import { AIM } from './config.js';
import { settings } from './settings.js';

const KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'],
  strafeLeft: ['KeyA'], strafeRight: ['KeyD'],
  turnLeft: ['KeyQ', 'ArrowLeft'], turnRight: ['KeyE', 'ArrowRight'],
  up: ['Space'], down: ['KeyC', 'ShiftLeft', 'ShiftRight'],
  gun: ['KeyF'], rocket: ['KeyG'],
};

const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));

export class Controls {
  constructor(target) {
    this.down = new Set();
    this.enabled = false;
    this.aimPitch = 0;                  // aim up / down from the nose line, radians (+ up)
    this.aimYaw = 0;                    // aim left / right from the nose line, radians (+ left)
    this.aimDir = new THREE.Vector3(1, 0, 0);
    this.inputs = { motion: null, pad: null, touch: null };   // set by main.js
    this.mouseButtons = { left: false, right: false };
    this.yawDelta = 0;                  // unused: the mouse aims, it does not turn the helicopter
    this.mouseAimed = false;            // the mouse has moved the gun: stop levelling it
    this.out = { move: 0, strafe: 0, lift: 0, yaw: 0, yawDelta: 0, assist: true };

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      if (this.enabled && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.mouseButtons.left = this.mouseButtons.right = false; });
    target.addEventListener('mousedown', (e) => {
      if (!this.enabled || settings.scheme !== 'keyboard') return;
      if (e.button === 0) this.mouseButtons.left = true;
      if (e.button === 2) { this.mouseButtons.right = true; e.preventDefault(); }
    });
    target.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseButtons.left = false;
      if (e.button === 2) this.mouseButtons.right = false;
    });
    target.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    target.addEventListener('mousemove', (e) => {
      if (!this.enabled || settings.scheme !== 'keyboard') return;
      const k = AIM.sensitivity * settings.mouseSens;
      this.moveAim(-e.movementX * k, -e.movementY * k * (settings.invertLook ? -1 : 1));
      this.mouseAimed = true;
    });
  }

  // Move the aim, keeping it inside the cone in front of the helicopter.
  moveAim(dyaw, dpitch) {
    this.aimYaw += dyaw; this.aimPitch += dpitch;
    const max = AIM.cone / 2, len = Math.hypot(this.aimYaw, this.aimPitch);
    if (len > max) { this.aimYaw *= max / len; this.aimPitch *= max / len; }
  }

  recenterAim() { this.aimYaw = this.aimPitch = 0; this.mouseAimed = false; }

  held(name) { return KEYS[name].some((k) => this.down.has(k)); }
  axis(neg, pos) { return (this.held(pos) ? 1 : 0) - (this.held(neg) ? 1 : 0); }

  // Triggers: left mouse / F / gamepad A or X / the FIRE button (gun); right mouse / G / gamepad B / the ROCKET button.
  get firing() {
    if (!this.enabled) return false;
    const { pad, touch } = this.inputs;
    return this.held('gun') || this.mouseButtons.left || !!(pad && pad.connected && (pad.held(0) || pad.held(2))) || !!(touch && touch.firing);
  }

  get rocketing() {
    if (!this.enabled) return false;
    const { pad, touch } = this.inputs;
    return this.held('rocket') || this.mouseButtons.right || !!(pad && pad.connected && pad.held(1)) || !!(touch && touch.rocket);
  }

  // The stick for the current scheme, or null for the keyboard scheme.
  //   x + is right, y + is down / back, yaw + is a turn right (rudder, right stick), strafe from the bumpers,
  //   lift + is up, aim is the right stick's vertical axis.
  readAnalog() {
    const s = settings.scheme;
    if (s === 'keyboard') return null;
    const a = this.analog || (this.analog = { x: 0, y: 0, yaw: 0, strafe: 0, lift: 0, aim: 0, aimX: 0 });
    a.x = a.y = a.yaw = a.strafe = a.lift = a.aim = a.aimX = 0;
    const { motion, pad, touch } = this.inputs;
    if (touch) { a.yaw = touch.yaw; a.lift = touch.lift; }
    if (pad && pad.connected) {
      a.aimX = pad.rx; a.aim = pad.ry; a.lift += pad.lift;
      if (settings.flightMode === 'advanced') a.yaw += pad.bumpers; else a.strafe = pad.bumpers;
    }
    const pick = (u, v) => (Math.abs(u) >= Math.abs(v) ? u : v);
    if (s === 'joystick') {
      a.x = pick(touch ? touch.x : 0, pad && pad.connected ? pad.x : 0);
      a.y = pick(touch ? touch.y : 0, pad && pad.connected ? pad.y : 0);
    } else if (s === 'motion' && motion) {
      const m = motion.read(settings.tiltSens);
      a.x = m.roll; a.y = m.pitch;           // pitch + = top edge toward you = back
    }
    return a;
  }

  // Aim direction from the helicopter's heading and the aim offsets.
  updateAimDir(heading) {
    const cp = Math.cos(this.aimPitch);
    const h = heading + this.aimYaw;
    this.aimDir.set(Math.cos(h) * cp, Math.sin(this.aimPitch), -Math.sin(h) * cp);
    return this.aimDir;
  }

  // Called every physics step.
  update(dt, flight) {
    const o = this.out;
    const advanced = settings.flightMode === 'advanced';
    const a = this.readAnalog();
    o.assist = !advanced;

    o.move = clamp(this.axis('back', 'forward') - (a ? a.y : 0));
    o.lift = clamp(this.axis('down', 'up') + (a ? a.lift : 0));
    // Keys always strafe and turn; on a stick the left / right axis turns (beginner) or strafes (advanced).
    const keyStrafe = this.axis('strafeLeft', 'strafeRight');
    const keyTurn = this.axis('turnLeft', 'turnRight');
    o.strafe = clamp(keyStrafe + (a ? (advanced ? a.x : 0) + a.strafe : 0));
    o.yaw = clamp(keyTurn + (a ? (advanced ? a.yaw : a.x + a.yaw) : 0));
    // The mouse's turn is a direct angle (heading decreases to turn right).
    o.yawDelta = this.yawDelta;
    this.yawDelta = 0;

    // Aim: mouse (kept), right stick (rate); on touch and tilt it comes back to the nose line.
    if (a && (a.aim || a.aimX)) this.moveAim(-a.aimX * AIM.padRate * dt, -a.aim * AIM.padRate * dt * (settings.invertLook ? -1 : 1));
    else if (a && !this.mouseAimed) { const k = 1 - Math.min(1, AIM.levelRate * dt); this.aimYaw *= k; this.aimPitch *= k; }
    this.updateAimDir(flight.heading);
    return o;
  }
}
