// Chase camera (proposal section 4): behind and above the plane, smoothed, looks a little ahead,
// copies part of the bank, widens its field of view with speed, and never goes through a wall.
import * as THREE from 'three';
import { CAMERA, FLIGHT } from './config.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
const dir = new THREE.Vector3();
const arm = new THREE.Vector3();

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.follow = new THREE.Vector3(1, 0, 0);  // smoothed direction the camera looks along
    this.pos = new THREE.Vector3();
    this.blocked = 0;                            // how much a wall shortened the camera arm (debug)
  }

  // Jump straight behind the plane (start and respawn).
  snap(position, forward, colliders) {
    this.follow.copy(forward);
    this.desired(position, this.pos);
    this.clamp(position, colliders);
    this.apply(position, forward, WORLD_UP, FLIGHT.minSpeed);
  }

  // Behind and above. The arm's slope is limited: in a dive the camera rises behind the plane, but in a
  // climb it never drops far below it (that would put it under the floor right after take-off, or
  // after a stall that ends on the ground while the smoothed direction still points down).
  desired(position, out) {
    arm.copy(this.follow);
    arm.y = Math.max(CAMERA.armMinY, Math.min(CAMERA.armMaxY, arm.y));
    arm.normalize();
    return out.copy(position).addScaledVector(arm, -CAMERA.distance).addScaledVector(WORLD_UP, CAMERA.height);
  }

  // Pull the camera in front of anything between it and the plane.
  clamp(position, colliders) {
    dir.copy(this.pos).sub(position);
    const len = dir.length();
    if (len < 1e-6) return;
    dir.divideScalar(len);
    const hit = colliders.ray(position, dir, len + CAMERA.wallGap);
    if (hit < len + CAMERA.wallGap) {
      let d = Math.max(CAMERA.minDistance, hit - CAMERA.wallGap);
      this.pos.copy(position).addScaledVector(dir, d);
      if (d > hit - CAMERA.wallGap && colliders.contains(this.pos)) {
        // The minimum distance would put the camera inside something: stay in front of it instead.
        d = Math.max(0.01, hit - CAMERA.wallGap);
        this.pos.copy(position).addScaledVector(dir, d);
      }
      this.blocked = 1 - d / len;
    } else this.blocked = 0;
  }

  update(dt, position, forward, up, speed, colliders) {
    this.follow.lerp(forward, 1 - Math.exp(-CAMERA.turnFollow * dt)).normalize();
    this.pos.lerp(this.desired(position, tmp), 1 - Math.exp(-CAMERA.follow * dt));
    this.clamp(position, colliders);
    this.apply(position, forward, up, speed);
  }

  // During a crash the camera stays where it is and watches the wreck fall.
  watch(position) {
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(position);
  }

  apply(position, forward, up, speed) {
    const cam = this.camera;
    cam.position.copy(this.pos);
    cam.up.copy(WORLD_UP).lerp(up, CAMERA.rollShare).normalize();
    cam.lookAt(tmp.copy(position).addScaledVector(forward, CAMERA.lookAhead));
    const k = Math.max(0, Math.min(1, (speed - FLIGHT.minSpeed) / (FLIGHT.maxSpeed - FLIGHT.minSpeed)));
    const fov = CAMERA.fov + (CAMERA.fovFast - CAMERA.fov) * k * k;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
