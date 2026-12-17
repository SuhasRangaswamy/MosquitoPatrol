// Entities hold state only; they never draw (see render2d.js). Ports of
// player.gd, bullet.gd and mosquito.gd, plus the web-only Missile and mosquito flight paths.
import { SCREEN, PLAYER, BULLET, MOSQUITO, MISSILE, STREAK, PATH_PARAMS as PP } from './config.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

export class Player {
  constructor() { this.reset(PLAYER.start.x, PLAYER.start.y); }

  reset(x, y) {
    this.x = x; this.y = y;
    this.targetX = x; this.targetY = y;
    this.fireTimer = 0;
    this.missileTimer = 0;
    this.missilesFired = 0;   // launches so far; the 3D plane alternates wings with it
    this.sinceLaunch = 99;    // seconds since the last missile left the plane
  }

  setTarget(px, py) {
    this.targetX = px + PLAYER.fingerOffset.x;
    this.targetY = py + PLAYER.fingerOffset.y;
  }

  // Moves the plane and returns what it fires this frame: { gun, missile }.
  // `weapon` is 'gun' or 'missile': only the selected weapon fires.
  update(dt, weapon = 'gun') {
    const b = PLAYER.bounds;
    const gx = Math.min(Math.max(this.targetX, b.x0), b.x1);
    const gy = Math.min(Math.max(this.targetY, b.y0), b.y1);
    const dx = gx - this.x, dy = gy - this.y;
    const dist = Math.hypot(dx, dy);
    const step = PLAYER.speed * dt;
    if (dist <= step || dist === 0) { this.x = gx; this.y = gy; }
    else { this.x += (dx / dist) * step; this.y += (dy / dist) * step; }

    const out = { gun: false, missile: false };
    this.sinceLaunch += dt;
    if (weapon === 'gun') {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) { this.fireTimer = PLAYER.fireInterval; out.gun = true; }
    } else {
      this.missileTimer -= dt;
      if (this.missileTimer <= 0) {
        this.missileTimer = STREAK.missileInterval; out.missile = true;
        this.missilesFired++; this.sinceLaunch = 0;
      }
    }
    return out;
  }
}

export class Bullet {
  constructor(x, y) { this.x = x; this.y = y; this.dead = false; }
  update(dt) {
    this.x += BULLET.speed * dt;
    if (this.x > SCREEN.w + BULLET.despawnMargin) this.dead = true;
  }
}

// Homing missile (web only). `a` is its heading in radians, 0 = right, positive = down.
export class Missile {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.a = MISSILE.launchAngle;
    this.speed = MISSILE.speedStart;
    this.age = 0;
    this.target = null;      // set by Game; steering only, no collision logic here
    this.dead = false;
  }

  get ignited() { return this.age > MISSILE.dropTime; }

  update(dt) {
    this.age += dt;
    if (this.ignited) {
      this.speed = Math.min(MISSILE.speedMax, this.speed + MISSILE.accel * dt);
      const turn = MISSILE.turnRate * dt;
      const desired = this.target && !this.target.dead
        ? Math.atan2(this.target.y - this.y, this.target.x - this.x)
        : 0;                                              // no target: level off to the right
      this.a += clamp(wrapAngle(desired - this.a), -turn, turn);
    }
    this.x += Math.cos(this.a) * this.speed * dt;
    this.y += Math.sin(this.a) * this.speed * dt;
    if (this.age > MISSILE.life || this.x > SCREEN.w + MISSILE.despawnMargin
      || this.y < MISSILE.despawnY.min || this.y > MISSILE.despawnY.max) this.dead = true;
  }
}

// A mosquito flies left at `speed` and follows one of several paths (see PATHS in config.js).
// `t` always advances at the wing-beat rate so renderers can animate the wings from it.
export class Mosquito {
  constructor(x, y, speed, rand, kind = 'wobble') {
    this.x = x; this.y = y; this.baseY = y;
    this.speed = speed;
    this.kind = kind;
    this.t = rand() * TAU;
    this.vy = 0;               // vertical velocity in px/s, for renderers (body tilt)
    this.dead = false;

    if (kind === 'zigzag') {
      this.amp = PP.zigzag.ampMin + rand() * PP.zigzag.ampSpan;
    } else if (kind === 'loop') {
      const p = PP.loop;
      this.radius = p.radiusMin + rand() * p.radiusSpan;
      this.omega = (rand() < 0.5 ? -1 : 1) * (p.omegaMin + rand() * p.omegaSpan);
      this.phi = rand() * TAU;
      this.baseY = clamp(y, p.yMin, p.yMax);
      this.cx = x + this.radius;             // keeps the loop from appearing inside the screen
    } else if (kind === 'dart') {
      this.targetY = y; this.dartTimer = 0; this.xMul = 1;
      this.rand = rand;
    }
  }

  update(dt, player) {
    const prevY = this.y;
    this.t += dt * MOSQUITO.wobbleRate;

    switch (this.kind) {
      case 'zigzag': {
        const tri = (2 / Math.PI) * Math.asin(Math.sin(this.t * (PP.zigzag.rate / MOSQUITO.wobbleRate)));
        this.x -= this.speed * dt;
        this.y = this.baseY + tri * this.amp;
        break;
      }
      case 'loop': {
        this.phi += this.omega * dt;
        this.cx -= this.speed * PP.loop.driftFactor * dt;
        this.x = this.cx + Math.cos(this.phi) * this.radius;
        this.y = this.baseY + Math.sin(this.phi) * this.radius;
        break;
      }
      case 'dart': {
        const p = PP.dart;
        this.dartTimer -= dt;
        if (this.dartTimer <= 0) {
          this.targetY = PP.yMin + this.rand() * (PP.yMax - PP.yMin);
          this.dartTimer = p.intervalMin + this.rand() * p.intervalSpan;
          this.xMul = p.xMulMin + this.rand() * p.xMulSpan;
        }
        this.y += (this.targetY - this.y) * Math.min(1, dt * p.ease);
        this.x -= this.speed * this.xMul * dt;
        break;
      }
      case 'seeker': {
        const p = PP.seeker;
        this.x -= this.speed * dt;
        if (player && this.x > player.x + p.giveUpDistance) {
          const want = player.y + Math.sin(this.t * 0.15) * p.wobble;
          const step = p.steer * dt;
          this.y += clamp(want - this.y, -step, step);
        } else {
          this.y += Math.cos(this.t) * p.afterWobble * dt;   // too close: stop tracking
        }
        break;
      }
      default: // 'wobble': the original path
        this.x -= this.speed * dt;
        this.y = this.baseY + Math.sin(this.t) * MOSQUITO.wobbleAmp;
    }

    this.y = clamp(this.y, PP.yMin, PP.yMax);
    this.vy = dt > 0 ? (this.y - prevY) / dt : 0;
    if (this.x < MOSQUITO.despawnX && !(this.kind === 'loop' && this.cx > MOSQUITO.despawnX)) this.dead = true; // escaped, no penalty
  }
}
