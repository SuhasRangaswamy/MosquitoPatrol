// Port of game.gd: state, spawner, difficulty ramp, scoring, lives, restart.
// Pure logic: no drawing, no DOM.
import { SCREEN, MOSQUITO, PLAYER, BULLET, MISSILE, STREAK, GAME, PATHS, PATH_RAMP_SECONDS } from './config.js';
import { Player, Bullet, Missile, Mosquito } from './entities.js';
import { loadHighScore, saveHighScore } from './storage.js';

export function makeRng(seed) {
  if (seed == null) return Math.random;
  let a = seed >>> 0; // mulberry32
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game {
  constructor(rand = Math.random) {
    this.rand = rand;
    this.player = new Player();
    this.events = [];   // {type:'kill'|'hit'|'blast', x, y[, r]}; renderers read them, main.js clears them each frame
    this.highScore = loadHighScore();
    this.start();
  }

  start() {
    this.bullets = [];
    this.missiles = [];
    this.mosquitoes = [];
    this.score = 0;
    this.lives = GAME.lives;
    this.elapsed = 0;
    this.weapon = 'gun';       // 'gun' or 'missile' (web only, see STREAK in config.js)
    this.streak = 0;           // kills in a row while on the gun
    this.weaponTime = 0;       // seconds of missile time left
    this.spawnTimer = GAME.firstSpawn;
    this.playing = true;
    this.player.reset(PLAYER.start.x, PLAYER.start.y);
  }

  update(dt) {
    if (!this.playing) return; // frozen after game over (fixes known issue: score rising after game over)
    dt = Math.max(0, Math.min(dt, GAME.maxDelta));

    this.elapsed += dt;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawn();
      this.spawnTimer = Math.max(GAME.spawnIntervalMin,
        GAME.spawnIntervalStart - this.elapsed * GAME.spawnIntervalRamp);
    }

    if (this.weapon === 'missile') {
      this.weaponTime -= dt;
      if (this.weaponTime <= 0) this._setWeapon('gun');
    }
    const fired = this.player.update(dt, this.weapon);
    if (fired.gun) {
      this.bullets.push(new Bullet(this.player.x + PLAYER.muzzle.x, this.player.y + PLAYER.muzzle.y));
    }
    if (fired.missile) {
      this.missiles.push(new Missile(this.player.x + PLAYER.missileOffset.x, this.player.y + PLAYER.missileOffset.y));
      this.events.push({ type: 'launch', x: this.player.x + PLAYER.missileOffset.x, y: this.player.y + PLAYER.missileOffset.y });
    }
    for (const b of this.bullets) b.update(dt);
    for (const ms of this.missiles) { this._aim(ms); ms.update(dt); }
    for (const m of this.mosquitoes) {
      m.update(dt, this.player);
      if (m.dead) this.streak = 0;       // it got away: the run is broken
    }

    this._collide();

    this.bullets = this.bullets.filter((b) => !b.dead);
    this.missiles = this.missiles.filter((ms) => !ms.dead);
    this.mosquitoes = this.mosquitoes.filter((m) => !m.dead);
  }

  _setWeapon(weapon) {
    this.weapon = weapon;
    this.streak = 0;
    this.weaponTime = weapon === 'missile' ? STREAK.missileTime : 0;
    this.player.missileTimer = 0;                      // first missile leaves at once
    this.events.push({ type: 'weapon', weapon, x: this.player.x, y: this.player.y });
  }

  // A kill counts toward the run only while the gun is in use.
  _addKill() {
    this.score += GAME.pointsPerKill;
    if (this.weapon === 'gun' && ++this.streak >= STREAK.kills) this._setWeapon('missile');
  }

  // Point a missile at the nearest mosquito that is still ahead of it.
  _aim(ms) {
    if (ms.target && !ms.target.dead && ms.target.x > ms.x - 60) return;
    let best = null, bestD = Infinity;
    for (const m of this.mosquitoes) {
      if (m.dead || m.x < ms.x - 30 || m.x > SCREEN.w + 20) continue;
      const d = Math.hypot(m.x - ms.x, m.y - ms.y);
      if (d < bestD && d <= MISSILE.lockRange) { best = m; bestD = d; }
    }
    ms.target = best;
  }

  // Pick a flight path: each path unlocks after `from` seconds and its chance grows over PATH_RAMP_SECONDS.
  _pickKind() {
    const weights = PATHS.map((p) => (this.elapsed < p.from ? 0
      : p.weight * Math.min(1, 0.4 + (this.elapsed - p.from) / PATH_RAMP_SECONDS)));
    let r = this.rand() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < PATHS.length; i++) {
      if ((r -= weights[i]) < 0) return PATHS[i].kind;
    }
    return 'wobble';
  }

  _spawn() {
    const y = MOSQUITO.spawnYMin + this.rand() * (MOSQUITO.spawnYMax - MOSQUITO.spawnYMin);
    const speed = Math.min(GAME.speedMax, GAME.speedStart + this.elapsed * GAME.speedRamp);
    this.mosquitoes.push(new Mosquito(SCREEN.w + MOSQUITO.spawnMargin, y, speed, this.rand, this._pickKind()));
  }

  _collide() {
    const rb = BULLET.radius + MOSQUITO.radius;
    const rp = PLAYER.radius + MOSQUITO.radius;
    // Missiles: explode on the first mosquito touched and kill everything inside the blast.
    for (const ms of this.missiles) {
      if (ms.dead) continue;
      const rm = MISSILE.radius + MOSQUITO.radius;
      if (!this.mosquitoes.some((m) => !m.dead && Math.hypot(m.x - ms.x, m.y - ms.y) < rm)) continue;
      ms.dead = true;
      this.events.push({ type: 'blast', x: ms.x, y: ms.y, r: MISSILE.blastRadius });
      for (const m of this.mosquitoes) {
        if (m.dead || Math.hypot(m.x - ms.x, m.y - ms.y) >= MISSILE.blastRadius + MOSQUITO.radius * 0.5) continue;
        m.dead = true;
        this._addKill();
        this.events.push({ type: 'kill', x: m.x, y: m.y });
      }
    }

    for (const m of this.mosquitoes) {
      if (m.dead) continue;
      // A bullet is used up by the first mosquito it kills (known issue 4).
      const bullet = this.bullets.find((b) => !b.dead && Math.hypot(b.x - m.x, b.y - m.y) < rb);
      if (bullet) {
        bullet.dead = true;
        m.dead = true;
        this._addKill();
        this.events.push({ type: 'kill', x: m.x, y: m.y });
      } else if (Math.hypot(this.player.x - m.x, this.player.y - m.y) < rp) {
        m.dead = true;
        this.lives -= 1;
        this.streak = 0;
        this.events.push({ type: 'hit', x: m.x, y: m.y });
        if (this.lives <= 0) { this._gameOver(); return; }
      }
    }
  }

  _gameOver() {
    this.playing = false;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      saveHighScore(this.highScore);
    }
  }
}

export { SCREEN };
