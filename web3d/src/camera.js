// Chase camera: behind and above the helicopter, smoothed, looking along the gun's aim so the crosshair
// is the middle of the screen, and never going through a wall.
import * as THREE from 'three';
import { CAMERA } from './config.js';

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

  // Jump straight behind the helicopter (start, respawn, switching views).
  snap(position, aim, colliders) {
    this.follow.copy(aim);
    this.desired(position, this.pos);
    this.clamp(position, colliders);
    this.apply(position, aim);
  }

  // Behind and above. The arm's slope is limited so the camera never ends up under the floor when the gun
  // points steeply up, nor straight overhead when it points down.
  desired(position, out) {
    arm.copy(this.follow);
    arm.y = Math.max(CAMERA.armMinY, Math.min(CAMERA.armMaxY, arm.y));
    arm.normalize();
    return out.copy(position).addScaledVector(arm, -CAMERA.distance).addScaledVector(WORLD_UP, CAMERA.height);
  }

  // Pull the camera in front of anything between it and the helicopter.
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

  update(dt, position, aim, colliders) {
    this.follow.lerp(aim, 1 - Math.exp(-CAMERA.turnFollow * dt)).normalize();
    this.pos.lerp(this.desired(position, tmp), 1 - Math.exp(-CAMERA.follow * dt));
    this.clamp(position, colliders);
    this.apply(position, aim);
  }

  apply(position, aim) {
    const cam = this.camera;
    cam.position.copy(this.pos);
    cam.up.copy(WORLD_UP);
    cam.lookAt(tmp.copy(position).addScaledVector(aim, CAMERA.lookAhead));
    if (Math.abs(cam.fov - CAMERA.fov) > 0.05) { cam.fov = CAMERA.fov; cam.updateProjectionMatrix(); }
  }
}
