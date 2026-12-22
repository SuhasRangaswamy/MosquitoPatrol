// The helicopter's weapons: the chin gun (bullets) and the rocket pods, plus the sparks, pops and
// explosions they make. Everything moves in the fixed physics step and each step is tested as a short
// ray against the house and the mosquitoes, so nothing tunnels.
import * as THREE from 'three';
import { BULLET, ROCKET } from './config.js';

const rand = (a, b) => a + Math.random() * (b - a);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Gun {
  constructor(colliders, swarm) {
    this.colliders = colliders;
    this.swarm = swarm;
    this.bullets = [];
    this.rockets = [];
    this.particles = [];
    this.cooldown = 0;
    this.rocketCooldown = 0;
    this.ammo = ROCKET.maxAmmo;
    this.reload = 0;              // seconds toward the next rocket
    this.side = 1;                // which pod fires next
    this.shots = 0;
    this.launched = 0;
    this.onKill = null;           // (mosquito) => void
    this.onSound = null;          // (type, pos) => void: shot | rocket | boom | pop
  }

  clear() {
    this.bullets.length = 0; this.rockets.length = 0; this.particles.length = 0;
    this.cooldown = this.rocketCooldown = this.reload = 0;
    this.ammo = ROCKET.maxAmmo;
  }

  // ---- gun ----

  // Call every physics step. While `firing`, shoots at BULLET.rate. Returns true if a shot went out.
  trigger(dt, firing, flight, aim, assist) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!firing || this.cooldown > 0) return false;
    this.cooldown += 1 / BULLET.rate;
    if (this.cooldown > 0.2) this.cooldown = 1 / BULLET.rate;
    this.fire(flight, aim, assist);
    return true;
  }

  fire(flight, aim, assist) {
    const pos = flight.position.clone().addScaledVector(aim, BULLET.muzzle).addScaledVector(UP, -this.mounts.muzzleDrop);
    const dir = aim.clone();
    if (assist) this.assistAim(pos, dir, BULLET.assistCone, BULLET.assistRange, BULLET.speed);
    this.bullets.push({ pos, dir, life: BULLET.life });
    this.shots++;
    this.onSound?.('shot', pos);
    this.burst(tmpA.copy(pos).addScaledVector(UP, -this.mounts.flashDrop), [1, 0.8, 0.3], 3, 0.25, 0.004, 0.08);   // muzzle flash
  }

  // Beginner mode: bend the shot toward a mosquito close to the aim line (with a little lead). Returns it.
  assistAim(pos, dir, cone, range, speed) {
    let best = null, bestAngle = cone;
    for (const m of this.swarm.list) {
      const to = tmpB.subVectors(m.pos, pos);
      const d = to.length();
      if (d > range || d < 0.05) continue;
      const angle = Math.acos(Math.min(1, to.dot(dir) / d));
      if (angle < bestAngle) { bestAngle = angle; best = m; }
    }
    if (!best) return null;
    const d = best.pos.distanceTo(pos);
    const lead = tmpC.copy(best.pos).addScaledVector(best.vel, d / speed);
    dir.subVectors(lead, pos).normalize();
    return best;
  }

  // ---- rockets ----

  // Launch one rocket (needs ammo and the cooldown). The pods are on the wings, so shots alternate sides.
  launch(flight, aim) {
    if (this.rocketCooldown > 0 || this.ammo <= 0) return false;
    this.rocketCooldown = ROCKET.cooldown;
    this.ammo--;
    this.side = -this.side;
    const right = tmpA.crossVectors(aim, UP).normalize();      // the helicopter's right, level
    const pos = flight.position.clone().addScaledVector(right, this.side * this.mounts.rocketSide).addScaledVector(UP, -this.mounts.rocketDrop).addScaledVector(aim, 0.03);
    const dir = aim.clone();
    this.rockets.push({ pos, dir, speed: ROCKET.speed0, life: ROCKET.life, smoke: 0 });
    this.launched++;
    this.onSound?.('rocket', pos);
    this.burst(pos, [1, 0.9, 0.6], 8, 0.5, 0.006, 0.25);
    return true;
  }

  // ---- stepping ----

  step(dt) {
    this.rocketCooldown = Math.max(0, this.rocketCooldown - dt);
    if (this.ammo < ROCKET.maxAmmo) {
      this.reload += dt;
      if (this.reload >= ROCKET.reload) { this.reload = 0; this.ammo++; }
    } else this.reload = 0;
    this.stepBullets(dt);
    this.stepRockets(dt);
  }

  stepBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const from = tmpA.copy(b.pos);
      const step = BULLET.speed * dt;
      b.pos.addScaledVector(b.dir, step);
      b.life -= dt;
      let gone = b.life <= 0;
      // The nearest of wall and mosquito wins.
      const wall = this.colliders.ray(from, b.dir, step);
      const hit = this.swarm.hit(from, b.pos);
      if (hit && (wall >= step || hit.t * step <= wall)) {
        this.kill(hit.mosquito);
        gone = true;
      } else if (wall < step) {
        b.pos.copy(from).addScaledVector(b.dir, wall);
        this.burst(b.pos, [1, 0.7, 0.25], 5, 0.5, 0.004, 0.2);
        gone = true;
      }
      if (gone) this.bullets.splice(i, 1);
    }
  }

  stepRockets(dt) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.speed = Math.min(ROCKET.speed1, r.speed + ROCKET.accel * dt);
      r.life -= dt;
      const from = tmpA.copy(r.pos);
      const step = r.speed * dt;
      r.pos.addScaledVector(r.dir, step);
      // Exhaust: a puff every few steps
      r.smoke -= dt;
      if (r.smoke <= 0) { r.smoke = 0.025; this.burst(from, [0.55, 0.5, 0.45], 1, 0.08, 0.007, 0.5); this.burst(from, [1, 0.6, 0.2], 1, 0.1, 0.005, 0.15); }

      const wall = this.colliders.ray(from, r.dir, step);
      const hit = this.swarm.hit(from, r.pos, ROCKET.fuse);
      let boom = null;
      if (hit && (wall >= step || hit.t * step <= wall)) boom = from.clone().addScaledVector(r.dir, hit.t * step);
      else if (wall < step) boom = from.clone().addScaledVector(r.dir, Math.max(0, wall - 0.01));
      else if (r.life <= 0) boom = r.pos.clone();
      if (boom) { this.explode(boom); this.rockets.splice(i, 1); }
    }
  }

  // A rocket goes off: every mosquito inside the blast dies.
  explode(pos) {
    this.onSound?.('boom', pos);
    this.burst(pos, [1, 0.55, 0.15], 34, 1.6, 0.012, 0.6);
    this.burst(pos, [1, 0.95, 0.7], 10, 0.5, 0.02, 0.3);
    this.burst(pos, [0.45, 0.42, 0.4], 16, 0.7, 0.014, 0.9);
    for (const m of this.swarm.list.slice()) {
      if (m.pos.distanceTo(pos) <= ROCKET.blast + 0.02) this.kill(m);
    }
  }

  kill(m) {
    this.burst(m.pos, [1, 0.35, 0.2], 18, 1.1, 0.007, 0.5);
    this.burst(m.pos, [0.9, 0.9, 0.8], 6, 0.5, 0.005, 0.6);
    this.swarm.kill(m);
    this.onSound?.('pop', m.pos);
    if (this.onKill) this.onKill(m);
  }

  burst(pos, color, n, speed, r, life) {
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= 280) return;
      const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1));
      this.particles.push({ pos: pos.clone(), vel: v, life: life * rand(0.6, 1), max: life, r, color });
    }
  }

  // Per rendered frame: move the particles.
  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.exp(-2.5 * dt));
    }
  }
}
