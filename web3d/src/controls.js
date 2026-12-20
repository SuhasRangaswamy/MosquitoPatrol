// Input -> flight controls { pitch, roll, yaw, steer, liftOff, throttle, autoLevel }.
//
// Two flight modes (settings.flightMode), each usable with every scheme below:
//  - beginner: assisted. Roll is limited to 90 degrees and wings level themselves, pitch is free, the
//    rudder is automatic (the autopilot coordinates turns). On the ground you steer.
//  - advanced: no assistance. Roll, pitch and yaw are three separate controls, no limits, no
//    self-levelling: loops, rolls and inverted flight are all possible.
//
// Three control schemes (settings.scheme), all of which also accept the keys:
//  - keyboard: mouse-aim. Mouse movement turns an aim direction in the world; an autopilot banks and
//    pulls the plane toward it. Arrow keys / A, D fly directly (and hand the aim back to the mouse
//    when the mouse moves again).
//  - joystick: a gamepad or the on-screen stick. The stick commands an attitude: left/right sets the
//    bank angle (so the plane turns), pull back / push forward sets the climb angle. Let go and the
//    plane flies level.
//  - motion: the phone's tilt takes the place of the stick (see motion.js).
//
// Keys always work and win while held: W / S throttle, A / D or Left / Right roll, Up / Down pitch,
// Q / E rudder.
import * as THREE from 'three';
import { FLIGHT, AIM, GROUND, BEGINNER } from './config.js';
import { settings } from './settings.js';
import { bankOf } from './flight/arcade.js';

const KEYS = {
  throttleUp: ['KeyW'], throttleDown: ['KeyS'],
  rollLeft: ['KeyA', 'ArrowLeft'], rollRight: ['KeyD', 'ArrowRight'],
  pitchUp: ['ArrowUp'], pitchDown: ['ArrowDown'],
  yawLeft: ['KeyQ'], yawRight: ['KeyE'],
};

const DEG = Math.PI / 180;
const STICK_CLIMB = AIM.maxPitch;  // beginner stick: climb / dive angle at full deflection
const UP = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const local = new THREE.Vector3();
const omega = new THREE.Vector3();
const side = new THREE.Vector3();

export class Controls {
  constructor(target) {
    this.down = new Set();
    this.throttle = 0;
    this.aimYaw = 0;          // heading of the aim direction (radians, 0 = +x, positive = toward -z)
    this.aimPitch = 0;
    this.aimDir = new THREE.Vector3(1, 0, 0);
    this.mouseActive = true;  // false while keys or a stick steer, until the mouse moves again
    this.enabled = false;
    this.inputs = { motion: null, pad: null, touch: null };   // set by main.js
    this.analogIn = { pitch: 0, roll: 0, yaw: 0, throttleRate: 0 };
    this.rawFlight = false;             // test hook: beginner autopilot without the constant-speed assist
    this.taking = false;                // beginner: take-off button pressed, rolling and climbing
    this.boost = 0;                     // seconds left of the climb-out after a take-off
    this.mouseButton = false;           // left mouse button held (keyboard scheme)
    this.mouseStick = { x: 0, y: 0 };   // advanced mode: the mouse is a spring-loaded stick
    this.out = { pitch: 0, roll: 0, yaw: 0, steer: 0, liftOff: false, throttle: this.throttle, autoLevel: false };

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      if (e.code.startsWith('Arrow') || (e.code === 'Space' && this.enabled)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.mouseButton = false; });
    target.addEventListener('mousedown', (e) => { if (e.button === 0 && this.enabled && settings.scheme === 'keyboard') this.mouseButton = true; });
    target.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseButton = false; });
    target.addEventListener('mousemove', (e) => {
      if (!this.enabled || settings.scheme !== 'keyboard') return;
      if (settings.flightMode === 'advanced') {
        const k = 0.0035 * settings.mouseSens;     // full stick after about 280 px of movement
        const m = this.mouseStick;
        m.x = clamp(m.x + e.movementX * k);
        m.y = clamp(m.y + e.movementY * k * (settings.pullBack ? 1 : -1));   // mouse down = pull back = nose up
        return;
      }
      const k = AIM.sensitivity * settings.mouseSens;
      this.aimYaw -= e.movementX * k;
      this.aimPitch = Math.max(-AIM.maxPitch, Math.min(AIM.maxPitch, this.aimPitch - e.movementY * k));
      this.mouseActive = true;
    });
  }

  // Trigger: Space or left mouse button (keyboard scheme), A / X on a gamepad, the on-screen FIRE button.
  get firing() {
    if (!this.enabled) return false;
    const { pad, touch } = this.inputs;
    return this.down.has('Space') || this.mouseButton || !!(pad && pad.connected && (pad.held(0) || pad.held(2))) || !!(touch && touch.firing);
  }

  // The one-button take-off (beginner mode): throttle up, roll, lift off at take-off speed, climb out.
  takeOff(flight) {
    if (settings.flightMode === 'advanced' || !flight.onGround) return false;
    this.taking = true;
    return true;
  }

  held(name) { return KEYS[name].some((k) => this.down.has(k)); }
  axis(neg, pos) { return (this.held(pos) ? 1 : 0) - (this.held(neg) ? 1 : 0); }

  // Point the aim straight along the plane's nose (on reset, and while keys steer).
  aimAlong(forward) {
    this.aimYaw = Math.atan2(-forward.z, forward.x);
    this.aimPitch = Math.max(-AIM.maxPitch, Math.min(AIM.maxPitch, Math.asin(Math.max(-1, Math.min(1, forward.y)))));
  }

  updateAimDir() {
    const cp = Math.cos(this.aimPitch);
    this.aimDir.set(Math.cos(this.aimYaw) * cp, Math.sin(this.aimPitch), -Math.sin(this.aimYaw) * cp);
  }

  // After touch-down the aim goes back to level, so take-off needs a deliberate "aim up".
  onLand() {
    this.aimPitch = 0;
    this.updateAimDir();
  }

  // The stick for the current scheme, or null for the keyboard scheme. pitch + is nose up and
  // roll + is right wing down, both -1..1.
  readAnalog() {
    const s = settings.scheme;
    if (s === 'keyboard') return null;
    const a = this.analogIn;
    a.pitch = a.roll = a.yaw = a.throttleRate = 0;
    const { motion, pad, touch } = this.inputs;
    if (touch) a.yaw = touch.yaw;                          // rudder slider (advanced mode only shows it)
    if (pad) a.yaw += pad.yaw;
    if (s === 'joystick') {
      const pick = (u, v) => (Math.abs(u) >= Math.abs(v) ? u : v);
      const sign = settings.pullBack ? 1 : -1;               // stick down = nose up when pulling back
      a.roll = pick(touch ? touch.x : 0, pad ? pad.x : 0);
      a.pitch = sign * pick(touch ? touch.y : 0, pad ? pad.y : 0);
      if (pad) a.throttleRate = pad.throttleRate;
    } else if (s === 'motion' && motion) {
      const m = motion.read(settings.tiltSens);
      a.pitch = (settings.pullBack ? 1 : -1) * m.pitch;
      a.roll = m.roll;
    }
    return a;
  }

  // On the ground: steer with the mouse (toward the aim's heading), keys or the stick;
  // take off by aiming up (mouse), holding nose-up (keys) or pulling back (stick) once fast enough.
  updateGround(flight, kPitch, kRoll, kYaw, a) {
    const o = this.out;
    o.pitch = o.roll = o.yaw = 0;
    o.autoLevel = false;
    if (kRoll || kYaw || kPitch) this.mouseActive = false;   // keys take over from the mouse
    if (this.mouseActive) {
      const headingErr = wrap(this.aimYaw - flight.heading);
      o.steer = clamp(-headingErr * 3);
      o.liftOff = this.taking || this.aimPitch > GROUND.liftAim;
    } else {
      this.aimYaw = flight.heading;
      this.aimPitch = 0;
      o.steer = clamp(kRoll + kYaw + (a ? Math.abs(a.roll) > Math.abs(a.yaw) ? a.roll : a.yaw : 0));
      o.liftOff = this.taking || kPitch > 0 || (!!a && a.pitch > 0.35);
    }
    this.updateAimDir();
    return o;
  }

  // Called every physics step with the flight model's state.
  update(dt, flight) {
    const o = this.out;
    const a = this.readAnalog();
    const advanced = settings.flightMode === 'advanced';
    if (a || advanced) this.mouseActive = false;             // the mouse only aims in beginner mode, keyboard scheme
    const decay = Math.exp(-3 * dt);                          // the mouse stick springs back to centre
    this.mouseStick.x *= decay; this.mouseStick.y *= decay;
    const assisted = !advanced && !this.rawFlight;
    o.assist = assisted;
    if (!assisted) {
      const rate = this.axis('throttleDown', 'throttleUp') + (a ? a.throttleRate : 0);
      this.throttle = Math.max(0, Math.min(1, this.throttle + clamp(rate) * FLIGHT.throttleRate * dt));
    } else {
      // Beginner: constant speed. Parked until take-off is pressed; then cruise speed all the way.
      const cruise = (BEGINNER.speed - FLIGHT.minSpeed) / (FLIGHT.maxSpeed - FLIGHT.minSpeed);   // throttle that gives BEGINNER.speed
      this.throttle = flight.onGround ? (this.taking ? BEGINNER.takeoffThrottle : 0) : cruise;
      if (!flight.onGround && this.taking) { this.taking = false; this.boost = BEGINNER.climbTime; }
      if (flight.onGround) this.boost = 0;
      else this.boost = Math.max(0, this.boost - dt);
    }
    o.throttle = this.throttle;

    const kPitch = this.axis('pitchDown', 'pitchUp') * (settings.pullBack ? -1 : 1);
    const kRoll = this.axis('rollLeft', 'rollRight');
    const kYaw = this.axis('yawLeft', 'yawRight');
    if (advanced) return this.updateAdvanced(flight, kPitch, kRoll, kYaw, a);
    if (flight.onGround) return this.updateGround(flight, kPitch, kRoll, kYaw, a);
    o.steer = 0; o.liftOff = false;
    const keysSteer = kPitch !== 0 || kRoll !== 0;
    if (keysSteer) this.mouseActive = false;

    if (keysSteer || (!a && !this.mouseActive)) {
      // Direct keyboard flight: the keys are the stick, wings level themselves when roll is released.
      this.aimAlong(flight.forward);
      this.updateAimDir();
      let roll = clamp(kRoll + (a ? a.roll : 0));
      const bank = flight.bank;                              // beginner: never roll past 90 degrees
      if ((bank >= AIM.maxBank && roll > 0) || (bank <= -AIM.maxBank && roll < 0)) roll = 0;
      o.pitch = clamp(kPitch + (a ? a.pitch : 0)); o.roll = roll;
      if (this.boost > 0 && flight.forward.y < Math.sin(BEGINNER.climbAngle)) o.pitch = Math.max(o.pitch, 0.6);   // climb out after take-off
      o.yaw = 0;                                             // rudder is automatic
      o.autoLevel = roll === 0 && !(a && Math.abs(a.roll) > 0.04);
      return o;
    }

    if (a) {
      // Stick attitude command: left/right holds a bank angle (the bank turns the plane), forward/back
      // holds a climb angle. Aim follows the nose so a switch back to the mouse is smooth.
      this.autopilot(flight, { headingErr: null, bank: a.roll * AIM.maxBank, climb: a.pitch * STICK_CLIMB });
      this.aimAlong(flight.forward);
      this.updateAimDir();
      return o;
    }

    // Mouse-aim autopilot: fly toward the aim direction.
    this.updateAimDir();
    const f = flight.forward;
    const headingErr = wrap(this.aimYaw - Math.atan2(-f.z, f.x));    // + means the aim is to the left
    this.autopilot(flight, {
      headingErr,
      bank: Math.max(-AIM.maxBank, Math.min(AIM.maxBank, -headingErr * AIM.bankGain)),
      climb: this.aimPitch,
    });
    return o;
  }

  // Advanced mode: the controls are the control surfaces. Roll, pitch and yaw rates come straight from the
  // keys, stick, tilt and mouse (a spring-loaded stick); nothing levels the wings or limits the angles.
  // On the ground the same inputs steer (roll or yaw) and pulling back lifts the nose to take off.
  updateAdvanced(flight, kPitch, kRoll, kYaw, a) {
    const o = this.out;
    const m = this.mouseStick;
    const roll = clamp(kRoll + (a ? a.roll : 0) + m.x);
    const pitch = clamp(kPitch + (a ? a.pitch : 0) + m.y);
    const yaw = clamp(kYaw + (a ? a.yaw : 0));
    o.autoLevel = false;
    if (flight.onGround) {
      o.pitch = o.roll = o.yaw = 0;
      o.steer = clamp(roll + yaw);
      o.liftOff = pitch > 0.35;
    } else {
      o.steer = 0; o.liftOff = false;
      o.pitch = pitch; o.roll = roll; o.yaw = yaw;
    }
    this.aimAlong(flight.forward);                            // so switching to beginner mode is smooth
    this.updateAimDir();
    return o;
  }

  // Work out the turn in world terms (heading and climb angle), express that rotation in the plane's
  // own frame and send it as pitch and yaw stick, plus the roll that holds the wanted bank. When the
  // plane is banked, a level turn becomes mostly "pull back", like a real coordinated turn.
  //   headingErr  radians the nose must turn left (+) or right (-), or null to let the bank do the turning
  //   bank        wanted bank angle (+ = right wing down)       climb   wanted climb angle
  autopilot(flight, { headingErr, bank, climb }) {
    const o = this.out;
    const f = flight.forward;
    if (this.boost > 0) climb = Math.max(climb, BEGINNER.climbAngle * Math.min(1, this.boost / BEGINNER.climbTime * 2));   // climb out after take-off
    const climbErr = climb - Math.asin(Math.max(-1, Math.min(1, f.y)));
    const curBank = bankOf(flight.orientation);
    omega.set(0, 0, 0);
    if (headingErr !== null) {
      // Wanted turn about world up (+ = left), minus the turn the bank already gives (flight model).
      const bankTurn = -Math.sin(curBank) * FLIGHT.bankTurn * Math.sqrt(Math.max(0, 1 - f.y * f.y));
      omega.y = Math.max(-AIM.maxTurn, Math.min(AIM.maxTurn, headingErr * AIM.turnGain)) - bankTurn;
    }
    side.crossVectors(f, UP);                                // horizontal right of the nose
    if (side.lengthSq() > 1e-6) omega.addScaledVector(side.normalize(), climbErr * AIM.climbGain);
    local.copy(omega).applyQuaternion(tmpQ.copy(flight.orientation).invert());
    // Scale pitch and yaw down together if either is over full stick, so the mix (turn vs climb) stays right.
    let pitch = local.z / FLIGHT.pitchRate, yaw = -local.y / FLIGHT.yawRate;
    const over = Math.max(1, Math.abs(pitch), Math.abs(yaw));
    pitch /= over; yaw /= over;
    o.roll = clamp(wrap(bank - curBank) * AIM.rollGain);
    o.pitch = pitch;
    o.yaw = yaw;
    o.autoLevel = false;
  }
}

const clamp = (v) => Math.max(-1, Math.min(1, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // angle to -PI..PI
