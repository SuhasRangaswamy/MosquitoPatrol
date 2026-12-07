// Port of game.gd: state, spawner, difficulty ramp, scoring, lives, restart.
// Pure logic: no drawing, no DOM.
import { SCREEN, MOSQUITO, PLAYER, BULLET, GAME } from './config.js';
import { Player, Bullet, Mosquito } from './entities.js';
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
    this.events = [];   // {type:'kill'|'hit', x, y}; renderers read them, main.js clears them each frame
    this.highScore = loadHighScore();
    this.start();
  }

  start() {
    this.bullets = [];
    this.mosquitoes = [];
    this.score = 0;
    this.lives = GAME.lives;
    this.elapsed = 0;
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

    if (this.player.update(dt)) {
      this.bullets.push(new Bullet(this.player.x + PLAYER.muzzle.x, this.player.y + PLAYER.muzzle.y));
    }
    for (const b of this.bullets) b.update(dt);
    for (const m of this.mosquitoes) m.update(dt);

    this._collide();

    this.bullets = this.bullets.filter((b) => !b.dead);
    this.mosquitoes = this.mosquitoes.filter((m) => !m.dead);
  }

  _spawn() {
    const y = MOSQUITO.spawnYMin + this.rand() * (MOSQUITO.spawnYMax - MOSQUITO.spawnYMin);
    const speed = Math.min(GAME.speedMax, GAME.speedStart + this.elapsed * GAME.speedRamp);
    this.mosquitoes.push(new Mosquito(MOSQUITO.spawnX, y, speed, this.rand));
  }

  _collide() {
    const rb = BULLET.radius + MOSQUITO.radius;
    const rp = PLAYER.radius + MOSQUITO.radius;
    for (const m of this.mosquitoes) {
      if (m.dead) continue;
      // A bullet is used up by the first mosquito it kills (known issue 4).
      const bullet = this.bullets.find((b) => !b.dead && Math.hypot(b.x - m.x, b.y - m.y) < rb);
      if (bullet) {
        bullet.dead = true;
        m.dead = true;
        this.score += GAME.pointsPerKill;
        this.events.push({ type: 'kill', x: m.x, y: m.y });
      } else if (Math.hypot(this.player.x - m.x, this.player.y - m.y) < rp) {
        m.dead = true;
        this.lives -= 1;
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
