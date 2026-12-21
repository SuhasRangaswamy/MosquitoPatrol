// Helicopter flight model: a hovering gunship. It has no stall, no minimum speed and no gravity to
// fight: with the sticks released it hovers where it is.
//
// controls = { move, strafe, lift, yaw, yawDelta, assist } with move +1 forward, strafe +1 right,
// lift +1 up, yaw +1 turn right (all -1..1), yawDelta = extra turn in radians this step (the mouse), and
// assist = true for beginner mode.
//   beginner (assist): the sticks command a velocity; the helicopter follows it and stops by itself.
//   advanced: the cyclic tilts the body and the tilt accelerates it, so it drifts and must be braked.
// The game decides about contacts (main.js): it pushes the helicopter out of the house and sets onGround.
import * as THREE from 'three';
import { HELI } from '../config.js';

const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();

const approach = (v, target, maxStep) => v + Math.max(-maxStep, Math.min(maxStep, target - v));

export class HeliFlight {
  constructor() {
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.orientation = new THREE.Quaternion();   // heading + body tilt, for drawing
    this.heading = 0;           // radians, 0 = +x, positive = toward -z
    this.pitch = 0;             // body tilt, + is nose up (so moving forward is negative)
    this.roll = 0;              // body tilt, + is the right side down
    this.yawRate = 0;           // rad/s, + is a turn to the right
    this.onGround = false;      // resting on a surface (set by the game)
    this.forward = new THREE.Vector3(1, 0, 0);   // level facing direction
    this.right = new THREE.Vector3(0, 0, 1);
  }

  get speed() { return Math.hypot(this.velocity.x, this.velocity.z); }

  reset(position, heading = 0) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.heading = heading;
    this.pitch = this.roll = this.yawRate = 0;
    this.onGround = true;
    this.updateAxes();
  }

  updateAxes() {
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    this.forward.set(c, 0, -s);
    this.right.set(s, 0, c);
    qa.setFromAxisAngle(Y, this.heading);
    qb.setFromAxisAngle(Z, this.pitch);
    qc.setFromAxisAngle(X, this.roll);
    this.orientation.copy(qa).multiply(qb).multiply(qc);
  }

  step(dt, c) {
    const H = HELI;
    // Yaw: direct in beginner mode, with a little inertia in advanced mode. The mouse adds to it directly.
    if (c.assist) this.yawRate = c.yaw * H.turnRate;
    else this.yawRate += (c.yaw * H.turnRate - this.yawRate) * Math.min(1, H.yawEase * dt);
    this.heading -= this.yawRate * dt + (c.yawDelta || 0);

    this.updateAxes();
    const v = this.velocity;
    const f = this.forward, r = this.right;
    let vf = v.x * f.x + v.z * f.z, vr = v.x * r.x + v.z * r.z;

    if (c.assist) {
      // Velocity command.
      const tf = c.move >= 0 ? c.move * H.forwardSpeed : c.move * H.backSpeed;
      const tr = c.strafe * H.strafeSpeed;
      let df = tf - vf, dr = tr - vr;
      const len = Math.hypot(df, dr), max = H.accel * dt;
      if (len > max) { df *= max / len; dr *= max / len; }
      vf += df; vr += dr;
      v.y = approach(v.y, c.lift >= 0 ? c.lift * H.climbSpeed : c.lift * H.descendSpeed, H.accel * dt);
      // Body lean follows the velocity (and a little bank into turns).
      const wantPitch = -(vf / H.forwardSpeed) * H.visTilt;
      const wantRoll = (vr / H.strafeSpeed) * H.visTilt + (this.yawRate / H.turnRate) * H.visTilt * 0.5;
      const k = Math.min(1, 8 * dt);
      this.pitch += (wantPitch - this.pitch) * k;
      this.roll += (wantRoll - this.roll) * k;
    } else {
      // Cyclic: tilt the body, the tilt accelerates it.
      const k = Math.min(1, H.tiltEase * dt);
      this.pitch += (-c.move * H.maxTilt - this.pitch) * k;
      this.roll += (c.strafe * H.maxTilt - this.roll) * k;
      vf += -Math.sin(this.pitch) * H.thrust * dt;
      vr += Math.sin(this.roll) * H.thrust * dt;
      const drag = Math.exp(-H.drag * dt);
      vf *= drag; vr *= drag;
      v.y += (c.lift * H.liftAccel - v.y * H.liftDrag) * dt;
    }
    v.x = f.x * vf + r.x * vr;
    v.z = f.z * vf + r.z * vr;
    this.position.addScaledVector(v, dt);
    this.updateAxes();
  }
}
