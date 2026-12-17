// Tuning constants. Mirrors scripts/game.gd, player.gd, bullet.gd and mosquito.gd
// in the Godot project (decision D5), EXCEPT for the browser-only additions marked
// "web only" below: missiles and the extra mosquito flight paths.

// The view is always 720 tall; its width follows the window (see main.js), within these limits.
// The room art is designed for 1280 wide and is centred in the view.
export const SCREEN = { w: 1280, h: 720 };
export const DESIGN_W = 1280;
export const VIEW_W = { min: 1100, max: 1680 };
export const FLOOR_Y = 620;

export const PLAYER = {
  speed: 900,
  fireInterval: 0.3,
  fingerOffset: { x: 0, y: -90 },
  bounds: { x0: 60, y0: 60, x1: 560, y1: 580 },
  radius: 28,
  start: { x: 200, y: 360 },
  muzzle: { x: 50, y: 0 },
  missileOffset: { x: 14, y: 16 },   // web only: where a missile leaves the plane
};

// web only: the gun is the normal weapon. Kill `kills` mosquitoes in a row (a mosquito that hits
// the plane or flies off the left edge breaks the run) and the plane switches to missiles for
// `missileTime` seconds, launching one every `missileInterval`, then goes back to the gun.
export const STREAK = { kills: 5, missileTime: 8, missileInterval: 0.6 };

export const BULLET = { speed: 900, radius: 7, despawnMargin: 60 };   // removed this far past the right edge

// web only: homing missile with an area blast
export const MISSILE = {
  radius: 10,
  speedStart: 240,
  speedMax: 640,
  accel: 1100,
  turnRate: 3.0,        // rad/s
  dropTime: 0.2,        // seconds it falls from the wing before the motor lights
  launchAngle: 0.35,    // rad below horizontal at launch
  life: 3.2,
  blastRadius: 70,
  lockRange: 420,      // only mosquitoes closer than this can be locked on
  despawnMargin: 60,
  despawnY: { min: -80, max: 800 },
};

export const MOSQUITO = {
  radius: 12,               // web: was 20 in Godot; shrunk with the mosquito's drawn size (halved) on 2026-12-17
  spawnMargin: 40,          // spawn this far past the right edge
  spawnYMin: 80,
  spawnYMax: FLOOR_Y - 40,
  wobbleAmp: 40,
  wobbleRate: 6,
  despawnX: -60,
};

// web only: flight paths. A path appears once `from` seconds have been played, and its
// chance of being picked grows over `rampSeconds` after that. 'wobble' is the original path.
export const PATHS = [
  { kind: 'wobble', from: 0, weight: 1 },
  { kind: 'zigzag', from: 15, weight: 0.9 },   // sharp up/down switchbacks
  { kind: 'loop', from: 30, weight: 0.9 },     // loop-the-loop while drifting left
  { kind: 'dart', from: 45, weight: 0.9 },     // stop-and-go, random turns
  { kind: 'seeker', from: 60, weight: 0.8 },   // steers toward the plane until it is close
];
export const PATH_RAMP_SECONDS = 30;
export const PATH_PARAMS = {
  zigzag: { ampMin: 70, ampSpan: 45, rate: 3.4 },
  loop: { radiusMin: 55, radiusSpan: 35, omegaMin: 3.2, omegaSpan: 1.6, driftFactor: 0.75, yMin: 150, yMax: 470 },
  dart: { intervalMin: 0.35, intervalSpan: 0.6, xMulMin: 0.3, xMulSpan: 1.6, ease: 5 },
  seeker: { steer: 140, wobble: 40, giveUpDistance: 220, afterWobble: 100 },
  yMin: 50,
  yMax: FLOOR_Y - 30,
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
