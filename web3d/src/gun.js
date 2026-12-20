// The plane's gun: bullets, sparks and pops. Bullets move in the fixed physics step and each step
// is tested as a short ray against the house and against the mosquitoes, so nothing tunnels.
import * as THREE from 'three';
import { BULLET, MOSQUITO } from './config.js';

const rand = (a, b) => a + Math.random() * (b - a);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

export class Gun {
  constructor(colliders, swarm) {
    this.colliders = colliders;
    this.swarm = swarm;
    this.bullets = [];
    this.particles = [];
    this.cooldown = 0;
    this.shots = 0;
    this.onKill = null;           // (mosquito) => void
  }

  clear() { this.bullets.length = 0; this.particles.length = 0; this.cooldown = 0; }

  // Call every physics step. While `firing`, shoots at BULLET.rate. Returns true if a shot went out.
  trigger(dt, firing, flight, assist) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!firing || this.cooldown > 0) return false;
    this.cooldown += 1 / BULLET.rate;
    if (this.cooldown > 0.2) this.cooldown = 1 / BULLET.rate;
    this.fire(flight, assist);
    return true;
  }

  fire(flight, assist) {
    const pos = tmpA.copy(flight.position).addScaledVector(flight.forward, BULLET.muzzle).clone();
    const dir = flight.forward.clone();
    if (assist) this.assistAim(pos, dir);
    this.bullets.push({ pos, dir, life: BULLET.life });
    this.shots++;
    this.burst(pos, [1, 0.8, 0.3], 3, 0.25, 0.004, 0.08);                  // muzzle flash
  }

  // Beginner mode: bend the shot toward a mosquito close to the nose line (with a little lead).
  assistAim(pos, dir) {
    let best = null, bestAngle = BULLET.assistCone;
    for (const m of this.swarm.list) {
      const to = tmpB.subVectors(m.pos, pos);
      const d = to.length();
      if (d > BULLET.assistRange || d < 0.05) continue;
      const angle = Math.acos(Math.min(1, to.dot(dir) / d));
      if (angle < bestAngle) { bestAngle = angle; best = m; }
    }
    if (!best) return;
    const d = best.pos.distanceTo(pos);
    const lead = tmpC.copy(best.pos).addScaledVector(best.vel, d / BULLET.speed);
    dir.subVectors(lead, pos).normalize();
  }

  // One physics step for every bullet.
  step(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const from = tmpA.copy(b.pos);
      const step = BULLET.speed * dt;
      b.pos.addScaledVector(b.dir, step);
      b.life -= dt;
      let gone = b.life <= 0;
      // Walls first: the nearest of wall and mosquito wins.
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

  kill(m) {
    this.burst(m.pos, [1, 0.35, 0.2], 18, 1.1, 0.007, 0.5);
    this.burst(m.pos, [0.9, 0.9, 0.8], 6, 0.5, 0.005, 0.6);
    this.swarm.kill(m);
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
