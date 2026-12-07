// Entities hold state only; they never draw (see render2d.js). Ports of
// player.gd, bullet.gd and mosquito.gd.
import { PLAYER, BULLET, MOSQUITO } from './config.js';

export class Player {
  constructor() { this.reset(PLAYER.start.x, PLAYER.start.y); }

  reset(x, y) {
    this.x = x; this.y = y;
    this.targetX = x; this.targetY = y;
    this.fireTimer = 0;
  }

  setTarget(px, py) {
    this.targetX = px + PLAYER.fingerOffset.x;
    this.targetY = py + PLAYER.fingerOffset.y;
  }

  // Returns true when it fires this frame.
  update(dt) {
    const b = PLAYER.bounds;
    const gx = Math.min(Math.max(this.targetX, b.x0), b.x1);
    const gy = Math.min(Math.max(this.targetY, b.y0), b.y1);
    const dx = gx - this.x, dy = gy - this.y;
    const dist = Math.hypot(dx, dy);
    const step = PLAYER.speed * dt;
    if (dist <= step || dist === 0) { this.x = gx; this.y = gy; }
    else { this.x += (dx / dist) * step; this.y += (dy / dist) * step; }

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) { this.fireTimer = PLAYER.fireInterval; return true; }
    return false;
  }
}

export class Bullet {
  constructor(x, y) { this.x = x; this.y = y; this.dead = false; }
  update(dt) {
    this.x += BULLET.speed * dt;
    if (this.x > BULLET.despawnX) this.dead = true;
  }
}

export class Mosquito {
  constructor(x, y, speed, rand) {
    this.x = x; this.y = y; this.baseY = y;
    this.speed = speed;
    this.t = rand() * Math.PI * 2;
    this.dead = false;
  }
  update(dt) {
    this.t += dt * MOSQUITO.wobbleRate;
    this.x -= this.speed * dt;
    this.y = this.baseY + Math.sin(this.t) * MOSQUITO.wobbleAmp;
    if (this.x < MOSQUITO.despawnX) this.dead = true; // escaped, no penalty
  }
}
