// Phone motion control: pitch and roll from the device orientation sensor.
//
// Hold the phone upright in landscape like a steering wheel. Tilt it left/right to turn (or tilt the
// helicopter sideways), tilt the top edge away from you to fly forward and toward you to go back. Tap Calibrate
// (or Play/Resume) to make the current pose neutral.
//
// The device angles are turned into the screen's own orientation with the same formula as three.js's
// DeviceOrientationControls, so portrait and both landscape directions work. From that we read two
// directions in the world: where the screen's right edge points (roll) and where the back of the
// phone points (pitch).
import * as THREE from 'three';

const DEG = Math.PI / 180;
const Z = new THREE.Vector3(0, 0, 1);
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion();
const qFix = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));   // -90 degrees about x
const right = new THREE.Vector3();
const look = new THREE.Vector3();

const RANGE = { pitch: 30 * DEG, roll: 35 * DEG };   // tilt for full deflection at sensitivity 1
const DEADZONE = 0.06;

export class Motion {
  constructor() {
    this.state = 'idle';       // idle | waiting (listening, no data yet) | ready | denied | unsupported
    this.q = new THREE.Quaternion();
    this.raw = { pitch: 0, roll: 0 };   // radians, before calibration
    this.neutral = { pitch: 0, roll: 0 };
    this.listening = false;
    this.hasData = false;
    this.onChange = null;
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) this.state = 'unsupported';
    this._handler = (e) => this.onEvent(e);
  }

  get ready() { return this.hasData; }

  // Start listening. Must be called from a click or tap: iOS asks for permission there.
  async enable() {
    if (this.state === 'unsupported') return this.state;
    try {
      const req = window.DeviceOrientationEvent.requestPermission;
      if (typeof req === 'function') {
        const answer = await req.call(window.DeviceOrientationEvent);
        if (answer !== 'granted') return this.setState('denied');
      }
    } catch { return this.setState('denied'); }
    if (!this.listening) {
      window.addEventListener('deviceorientation', this._handler);
      this.listening = true;
    }
    return this.setState(this.hasData ? 'ready' : 'waiting');
  }

  disable() {
    if (this.listening) window.removeEventListener('deviceorientation', this._handler);
    this.listening = false;
  }

  setState(s) {
    if (this.state !== s) { this.state = s; if (this.onChange) this.onChange(s); }
    return s;
  }

  onEvent(e) {
    // Desktop Chrome fires one event with null angles: that is not a sensor.
    if (e.beta === null || e.gamma === null || e.beta === undefined) return;
    const orient = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * DEG;
    euler.set(e.beta * DEG, (e.alpha || 0) * DEG, -e.gamma * DEG, 'YXZ');
    this.q.setFromEuler(euler).multiply(qFix).multiply(q0.setFromAxisAngle(Z, -orient));
    right.set(1, 0, 0).applyQuaternion(this.q);
    look.set(0, 0, -1).applyQuaternion(this.q);
    this.raw.roll = -Math.asin(Math.max(-1, Math.min(1, right.y)));    // right edge down = +
    this.raw.pitch = Math.asin(Math.max(-1, Math.min(1, look.y)));     // back faces up = pull back = +
    if (!this.hasData) { this.hasData = true; this.calibrate(); this.setState('ready'); }
  }

  calibrate() {
    this.neutral.pitch = this.raw.pitch;
    this.neutral.roll = this.raw.roll;
  }

  // Stick values -1..1: pitch + is nose up, roll + is right wing down.
  read(sensitivity = 1) {
    if (!this.hasData) return { pitch: 0, roll: 0 };
    const f = (v, range) => {
      const x = Math.max(-1, Math.min(1, (v * sensitivity) / range));
      return Math.abs(x) < DEADZONE ? 0 : x;
    };
    return {
      pitch: f(this.raw.pitch - this.neutral.pitch, RANGE.pitch),
      roll: f(this.raw.roll - this.neutral.roll, RANGE.roll),
    };
  }

  label() {
    return {
      idle: 'Not started', waiting: 'Waiting for the motion sensor (move the phone)…', ready: 'Motion sensor working',
      denied: 'Motion access was denied (allow it in the browser settings)',
      unsupported: 'No motion sensor on this device',
    }[this.state];
  }
}
