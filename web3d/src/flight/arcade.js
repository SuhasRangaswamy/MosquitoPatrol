// Stage 1 flight model: arcade flight (proposal 5.2). The plane flies where its nose points.
//
// Interface shared with the later full model (proposal 5.1):
//   reset(position, orientation)   step(dt, controls)   state fields read by everyone else.
// controls = { pitch, roll, yaw } in -1..1 (pitch +1 nose up, roll +1 right wing down,
// yaw +1 nose right) and throttle in 0..1. On the ground also steer (-1..1, +1 right) and liftOff.
// assist = true (beginner mode): the speed stays at the throttle's setting (no loss in climbs) and the
// plane never stalls.
//
// Two modes: flying (step) and on the ground (stepGround). The game decides when the plane lands
// (land) because only it knows the house; stepGround decides when it takes off.
import * as THREE from 'three';
import { FLIGHT, GROUND } from '../config.js';

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();

// Bank angle of an orientation: 0 wings level, +PI/2 right wing straight down, +-PI upside down.
export function bankOf(q) {
  const right = tmpV.copy(Z).applyQuaternion(q);
  const upY = Y.clone().applyQuaternion(q).y;
  return Math.atan2(-right.y, upY);
}

export class ArcadeFlight {
  constructor() {
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.orientation = new THREE.Quaternion();
    this.forward = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.speed = 0;            // airspeed along the nose (ground speed while on the ground)
    this.stalled = false;
    this.onGround = false;
    this.groundY = 0;          // height of the surface the wheels are on
    this.heading = 0;          // on the ground: direction of travel (radians, 0 = +x, + = toward -z)
    this.airTime = 0;          // seconds since leaving the ground (a fresh take-off can't land again at once)
  }

  reset(position, orientation, speed = (FLIGHT.minSpeed + FLIGHT.maxSpeed) / 2) {
    this.position.copy(position);
    this.orientation.copy(orientation).normalize();
    this.speed = speed;
    this.updateAxes();
    this.velocity.copy(this.forward).multiplyScalar(speed);
    this.stalled = false;
    this.onGround = false;
    this.airTime = 10;
  }

  // Touch down on a flat surface at height surfaceY.
  land(surfaceY) {
    this.onGround = true;
    this.groundY = surfaceY;
    this.heading = Math.atan2(-this.forward.z, this.forward.x);
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.velocity.y = 0;
    this.position.y = surfaceY + FLIGHT.radius;
    this.stalled = false;
  }

  // Rolled off an edge (or the surface went away): fly on with the speed it had.
  leaveGround() {
    this.onGround = false;
    this.airTime = 0;
  }

  stepGround(dt, c) {
    const G = GROUND;
    // Steering works better with some speed, but a parked plane can still turn on the spot.
    const steerRate = G.steerRate * Math.min(1, 0.35 + this.speed / G.takeoffSpeed);
    this.heading -= c.steer * steerRate * dt;
    // Throttle sets a target ground speed; idle rolls to a stop.
    const target = c.throttle * FLIGHT.maxSpeed;
    const dv = target - this.speed;
    this.speed += Math.max(-G.brake * dt, Math.min(G.accel * dt, dv));
    this.speed = Math.max(0, this.speed);

    // Sit tail-down when slow, level out as take-off speed comes near.
    const att = G.restPitch * (1 - Math.min(1, this.speed / G.takeoffSpeed));
    tmpQ.setFromAxisAngle(Y, this.heading).multiply(tmpQ2.setFromAxisAngle(Z, att));
    this.orientation.slerp(tmpQ, 1 - Math.exp(-G.settle * dt)).normalize();
    this.updateAxes();

    this.velocity.set(Math.cos(this.heading), 0, -Math.sin(this.heading)).multiplyScalar(this.speed);
    this.position.addScaledVector(this.velocity, dt);
    this.position.y = this.groundY + FLIGHT.radius;

    // Take off: fast enough and the pilot asks for nose up.
    if (c.liftOff && this.speed >= G.takeoffSpeed) {
      this.leaveGround();
      this.orientation.multiply(tmpQ.setFromAxisAngle(Z, G.rotate)).normalize();
      this.updateAxes();
      this.velocity.y = this.speed * Math.sin(G.rotate);
    }
  }

  updateAxes() {
    this.forward.copy(X).applyQuaternion(this.orientation);
    this.up.copy(Y).applyQuaternion(this.orientation);
  }

  get bank() { return bankOf(this.orientation); }

  step(dt, c) {
    if (this.onGround) { this.stepGround(dt, c); return; }
    this.airTime += dt;
    const F = FLIGHT;
    const q = this.orientation;

    // Rotation in the plane's own frame: pitch about +z, roll about +x, yaw about -y.
    let pitch = c.pitch * F.pitchRate;
    let roll = c.roll * F.rollRate;
    const yaw = c.yaw * F.yawRate;
    const bank = this.bank;
    if (c.autoLevel) roll += -Math.sign(bank) * Math.min(Math.abs(bank) * 3, 1) * F.autoLevel;

    // Stall: below stall speed the nose drops toward the ground (in world terms).
    this.stalled = !c.assist && this.speed < F.stallSpeed;
    if (this.stalled) {
      const drop = (F.stallSpeed - this.speed) * F.stallDrop * dt;
      // rotate the nose toward straight down about the world axis perpendicular to forward and down
      const axis = tmpV.set(0, -1, 0).cross(this.forward);
      if (axis.lengthSq() > 1e-6) q.premultiply(tmpQ.setFromAxisAngle(axis.normalize(), -drop));
    }

    q.multiply(tmpQ.setFromAxisAngle(Z, pitch * dt));
    q.multiply(tmpQ.setFromAxisAngle(X, roll * dt));
    q.multiply(tmpQ.setFromAxisAngle(Y, -yaw * dt));
    // A banked plane turns: right bank turns right (negative rotation about world up).
    // Fades out when the nose points straight up or down, where "turning" has no meaning.
    const level = Math.sqrt(Math.max(0, 1 - this.forward.y * this.forward.y));
    q.premultiply(tmpQ.setFromAxisAngle(Y, -Math.sin(bank) * F.bankTurn * level * dt));
    q.normalize();
    this.updateAxes();

    // Speed: ease toward the throttle's target; climbing costs speed, diving gives it back.
    const target = F.minSpeed + (F.maxSpeed - F.minSpeed) * c.throttle;
    this.speed += (target - this.speed) * Math.min(1, F.speedEase * dt);
    if (!c.assist) this.speed -= F.gravity * F.climbCost * this.forward.y * dt;
    this.speed = Math.max(0.2, Math.min(F.maxSpeed * 1.6, this.speed));

    // Velocity follows the nose with a little lag (drift in sharp turns); a stall also sinks.
    const desired = tmpV.copy(this.forward).multiplyScalar(this.speed);
    if (this.stalled) desired.y -= (F.stallSpeed - this.speed) * 2.5;
    this.velocity.lerp(desired, Math.min(1, F.velocityFollow * dt));
    this.position.addScaledVector(this.velocity, dt);
  }
}
