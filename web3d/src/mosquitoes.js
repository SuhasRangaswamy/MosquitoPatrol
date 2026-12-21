// The mosquitoes: spawning, wandering through the house, startling when the helicopter comes near, and the
// bullet hit test. No renderer code here (render/mosquito.js draws whatever is in `list`).
//
// Each mosquito: pos, vel, dir (unit, where it faces), t (seconds alive, drives the wing beat),
// phase, wp (the waypoint it is flying to), timid (some scatter when the helicopter gets close).
import * as THREE from 'three';
import { MOSQUITO, HOUSE } from './config.js';

const rand = (a, b) => a + Math.random() * (b - a);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

// Free flying volume (inside the walls). Ground floor and upper floor, joined through the stairwell.
const X = HOUSE.width / 2 - 0.5, Z = HOUSE.depth / 2 - 0.5;
const Y0 = 0.25, Y1 = HOUSE.groundHeight + HOUSE.slab + HOUSE.upperHeight - 0.3;

export class Swarm {
  constructor(colliders, lamps = []) {
    this.colliders = colliders;
    this.lamps = lamps;
    this.list = [];
    this.respawn = [];      // countdowns for replacements
    this.elapsed = 0;
  }

  clear() { this.list.length = 0; this.respawn.length = 0; this.elapsed = 0; }

  // How many should be alive now: starts small, grows with time.
  target() {
    return Math.min(MOSQUITO.maxCount, MOSQUITO.startCount + Math.floor(this.elapsed / MOSQUITO.rampEvery));
  }

  free(p, r = 0.12) { return !this.colliders.sphere(p, r); }

  // A free spot at least minDistance from `avoid`, not too close to a wall.
  freeSpot(avoid, minDistance) {
    for (let i = 0; i < 60; i++) {
      const p = new THREE.Vector3(rand(-X, X), rand(Y0, Y1), rand(-Z, Z));
      if (avoid && p.distanceTo(avoid) < minDistance) continue;
      if (this.free(p, 0.25)) return p;
    }
    return null;
  }

  spawn(avoid) {
    const pos = this.freeSpot(avoid, MOSQUITO.minSpawnDistance);
    if (!pos) return;
    const dir = new THREE.Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize();
    this.list.push({
      pos, vel: dir.clone().multiplyScalar(MOSQUITO.speed), dir, t: rand(0, 5), phase: rand(0, 6.28),
      wp: null, wpT: 0, timid: Math.random() < MOSQUITO.timid, startled: 0,
      fond: this.lamps.length > 0 && Math.random() < MOSQUITO.lampLovers, lamp: null, lampT: 0,
    });
  }

  // Pick the next place to fly to: nearby, with a clear straight line.
  pickWaypoint(m) {
    // Lamp lovers fly to a lamp, circle it for a while, then move on (sometimes to wander instead).
    if (m.fond && m.lampT <= 0) {
      // one of the three nearest lamps on this floor (the slab blocks the way to the other floor)
      const here = this.lamps.filter((l) => Math.abs(l.y - m.pos.y) < 1.8).sort((a, b) => a.distanceToSquared(m.pos) - b.distanceToSquared(m.pos)).slice(0, 3);
      m.lamp = here.length && Math.random() < 0.85 ? here[Math.floor(Math.random() * here.length)] : null;
      m.lampT = rand(...MOSQUITO.lampStay);
    }
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Vector3(m.pos.x + rand(-2.4, 2.4), m.pos.y + rand(-0.7, 0.7), m.pos.z + rand(-2.4, 2.4));
      if (m.lamp) {
        const far = m.pos.distanceTo(m.lamp);
        if (far > 1.6) {                 // head for the lamp in hops of up to 2.4 m
          c.copy(m.pos).lerp(m.lamp, Math.min(1, 2.4 / far));
          const j = 0.3 + i * 0.3;          // wider jitter each retry, to find a way round walls
          c.x += rand(-j, j); c.y += rand(-j, j); c.z += rand(-j, j);
        } else {                         // close: circle it
          const a = rand(0, 6.283), r = rand(...MOSQUITO.lampRadius);
          c.set(m.lamp.x + Math.cos(a) * r, m.lamp.y + rand(-0.3, 0.25), m.lamp.z + Math.sin(a) * r);
        }
      }
      c.x = Math.max(-X, Math.min(X, c.x)); c.z = Math.max(-Z, Math.min(Z, c.z)); c.y = Math.max(Y0, Math.min(Y1, c.y));
      const d = tmp.subVectors(c, m.pos), len = d.length();
      if (len < 0.5) continue;
      d.divideScalar(len);
      if (this.colliders.ray(m.pos, d, len + 0.15) < len + 0.1) continue;
      if (!this.free(c, 0.15)) continue;
      m.wp = c; m.wpT = rand(2, 5);
      return;
    }
    m.wp = null; m.wpT = 0.3;      // boxed in: try again shortly
    if (m.lamp) m.lampT = Math.min(m.lampT, 0.5);      // and consider another lamp
  }

  update(dt, planePos) {
    this.elapsed += dt;
    // Replace the dead, and grow the population over time.
    for (let i = this.respawn.length - 1; i >= 0; i--) {
      this.respawn[i] -= dt;
      if (this.respawn[i] <= 0) { this.respawn.splice(i, 1); this.spawn(planePos); }
    }
    while (this.list.length + this.respawn.length < this.target()) this.spawn(planePos);

    const list = this.list;
    for (const m of list) {
      m.t += dt;
      m.wpT -= dt;
      m.lampT -= dt;
      if (!m.wp || m.wpT <= 0 || m.pos.distanceTo(m.wp) < 0.15) this.pickWaypoint(m);

      let speed = MOSQUITO.speed;
      const want = tmp2.set(0, 0, 0);
      if (m.wp) want.subVectors(m.wp, m.pos).normalize();
      // Startled: dash away from the helicopter for a moment.
      const dPlane = m.pos.distanceTo(planePos);
      if (m.timid && dPlane < MOSQUITO.fleeRange) m.startled = 0.8;
      if (m.startled > 0) {
        m.startled -= dt;
        want.subVectors(m.pos, planePos).normalize();
        want.y += 0.2;
        speed = MOSQUITO.fleeSpeed;
      }
      // Keep a little apart from each other.
      for (const o of list) {
        if (o === m) continue;
        const d = m.pos.distanceTo(o.pos);
        if (d < 0.35 && d > 1e-4) want.addScaledVector(tmp.subVectors(m.pos, o.pos), 0.6 / d);
      }
      // Buzzing wobble.
      want.x += Math.sin(m.t * 5.1 + m.phase) * 0.35;
      want.y += Math.sin(m.t * 6.7 + m.phase * 2) * 0.3;
      want.z += Math.cos(m.t * 4.3 + m.phase) * 0.35;
      want.normalize().multiplyScalar(speed);
      m.vel.lerp(want, 1 - Math.exp(-3.5 * dt));
      m.pos.addScaledVector(m.vel, dt);

      // The house: slide off walls and pick a new waypoint.
      const hit = this.colliders.sphere(m.pos, MOSQUITO.radius * 0.8);
      if (hit) {
        m.pos.addScaledVector(hit.normal, hit.depth);
        m.vel.addScaledVector(hit.normal, -m.vel.dot(hit.normal) * 1.2);
        m.wp = null;
      }
      const sp = m.vel.length();
      if (sp > 0.05) m.dir.lerp(tmp.copy(m.vel).divideScalar(sp), 1 - Math.exp(-8 * dt)).normalize();
    }
  }

  // The nearest mosquito whose hit sphere the segment a -> b crosses. Returns { mosquito, t } or null (t in 0..1).
  hit(a, b, extra = 0) {
    let best = null;
    const d = tmp2.subVectors(b, a);
    const len2 = d.lengthSq();
    for (const m of this.list) {
      const r = MOSQUITO.radius + extra;
      const f = tmp.subVectors(a, m.pos);
      const A = len2, B = 2 * f.dot(d), C = f.lengthSq() - r * r;
      if (C <= 0) return { mosquito: m, t: 0 };                       // already inside
      const disc = B * B - 4 * A * C;
      if (disc < 0 || A < 1e-12) continue;
      const t = (-B - Math.sqrt(disc)) / (2 * A);
      if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { mosquito: m, t };
    }
    return best;
  }

  kill(m) {
    const i = this.list.indexOf(m);
    if (i >= 0) { this.list.splice(i, 1); this.respawn.push(MOSQUITO.respawnDelay); }
  }

  // The mosquito nearest to a point (for aim assist and the target arrow).
  nearest(p) {
    let best = null, bd = Infinity;
    for (const m of this.list) { const d = m.pos.distanceToSquared(p); if (d < bd) { bd = d; best = m; } }
    return best;
  }
}
