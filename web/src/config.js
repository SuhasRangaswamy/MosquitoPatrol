// Tuning constants. Mirrors scripts/game.gd, player.gd, bullet.gd and mosquito.gd
// in the Godot project. If you change a value there, change it here too (decision D5).

export const SCREEN = { w: 1280, h: 720 };
export const FLOOR_Y = 620;

export const PLAYER = {
  speed: 900,
  fireInterval: 0.3,
  fingerOffset: { x: 0, y: -90 },
  bounds: { x0: 60, y0: 60, x1: 560, y1: 580 },
  radius: 28,
  start: { x: 200, y: 360 },
  muzzle: { x: 50, y: 0 },
};

export const BULLET = { speed: 900, radius: 7, despawnX: 1340 };

export const MOSQUITO = {
  radius: 20,
  spawnX: SCREEN.w + 40,
  spawnYMin: 80,
  spawnYMax: FLOOR_Y - 40,
  wobbleAmp: 40,
  wobbleRate: 6,
  despawnX: -60,
};

export const GAME = {
  lives: 3,
  pointsPerKill: 10,
  firstSpawn: 1.0,
  spawnIntervalStart: 1.2,
  spawnIntervalMin: 0.35,
  spawnIntervalRamp: 0.01,   // seconds shaved off per second played
  speedStart: 160,
  speedMax: 400,
  speedRamp: 2,              // px/s added per second played
  maxDelta: 0.05,
};

export const STORAGE_KEY = 'mosquitoPatrol.highScore';
