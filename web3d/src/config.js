// Every tuning number for the 3D game. Units: metres, seconds, radians unless the name says degrees.
// Axes: world y is up. In the plane's own frame +x is forward, +y is up and +z is the right wing.

const DEG = Math.PI / 180;

export const PHYSICS = {
  hz: 120,                  // fixed physics steps per second (proposal 5.1)
  maxSteps: 12,             // at most this many steps per frame (prevents a spiral after a stall)
};

// Stage 1 arcade flight (proposal 5.2). Start values, tuned by playing.
export const FLIGHT = {
  minSpeed: 1.3,            // target speed at throttle 0
  maxSpeed: 4.6,            // target speed at throttle 1
  startThrottle: 0.4,
  speedEase: 1.4,           // how fast speed moves toward the throttle target (1/s)
  throttleRate: 0.7,        // W / S change the throttle this much per second
  pitchRate: 140 * DEG,     // full stick
  rollRate: 210 * DEG,
  yawRate: 50 * DEG,
  bankTurn: 75 * DEG,       // extra turn rate at 90 degrees of bank (a banked plane turns)
  velocityFollow: 7,        // how fast the velocity swings to the nose (lower = more drift)
  gravity: 9.81,
  climbCost: 0.35,          // share of gravity that slows a climb and speeds a dive
  stallSpeed: 1.0,          // below this the nose drops and the plane sinks
  stallDrop: 140 * DEG,     // nose-down rate per m/s below stall speed
  autoLevel: 70 * DEG,      // roll back toward wings level with no roll input (keyboard mode)
  radius: 0.0425,           // collision sphere around the plane (scaled with the model)
  wingspan: 0.1225,         // the model is scaled to this (0.35 at first; 70% then 50% on 2026-12-20)
};

// Landing, taxiing and take-off. The plane lands on any flat top (floor, table, sofa seat, shelf).
// Beginner mode: the plane flies at one constant speed and never stalls; a single button takes off.
export const BEGINNER = {
  speed: 2.0,               // constant flying speed, m/s
  takeoffThrottle: 0.5,     // ground throttle for the take-off roll (about 2.3 m/s, above the 1.6 m/s lift-off speed)
  climbAngle: 24 * DEG,     // after take-off the plane climbs at this angle ...
  climbTime: 2.2,           // ... fading out over this many seconds, then flies level
};

export const GROUND = {
  maxBank: 50 * DEG,        // touching down banked more than this is a bump, not a landing
  maxDive: 25 * DEG,        // nose-down more than this is a bump, not a landing
  takeoffSpeed: 1.6,        // m/s needed before the nose can lift
  liftAim: 6 * DEG,         // mouse-aim: aim this far above level to take off
  rotate: 12 * DEG,         // nose-up kick at lift-off
  accel: 2.0,               // m/s per second with throttle
  brake: 1.6,               // m/s per second rolling to a stop at idle
  steerRate: 110 * DEG,     // turn rate while taxiing at take-off speed
  restPitch: 17 * DEG,      // tail-down angle when parked (the biplane has a tail skid)
  settle: 8,                // how fast the plane settles onto its wheels (1/s)
  landGrace: 0.4,           // seconds after take-off before it can land again
};

// What happens when the plane touches the house. Nothing ends the game: every touch is a bump.
export const IMPACT = {
  bounce: 0.35,             // share of the into-surface speed bounced back
  bumpSlow: 0.75,           // speed kept after a knock
  bumpMin: 0.25,            // into-surface speed below which a touch is a scrape: no speed lost
};

// The gun (shooting, milestone P2). Bullets are tested as short rays each physics step.
export const BULLET = {
  speed: 9.0,               // m/s relative to the world (the plane flies at 1.3 to 4.6)
  life: 1.2,                // seconds in the air (about 11 m: most of the house)
  rate: 9,                  // shots per second while the trigger is held
  radius: 0.0045,           // drawn thickness
  length: 0.05,             // drawn streak length
  muzzle: 0.1,              // metres ahead of the plane's centre (just past the propeller)
  assistCone: 7 * DEG,      // beginner mode: bullets bend toward a mosquito this close to the nose line
  assistRange: 6,           // ... and at most this far away
};

// Mosquitoes: targets that wander through the house and scatter when the plane comes near.
export const MOSQUITO = {
  radius: 0.05,             // hit sphere (the drawn body is a little smaller)
  scale: 0.0009,            // model units (about 80) to metres: a mosquito is about 7 cm nose to legs
  speed: 0.7,               // cruising speed, m/s
  fleeSpeed: 1.5,           // speed when startled
  fleeRange: 1.0,           // plane closer than this startles a timid mosquito
  timid: 0.5,               // share of mosquitoes that flee
  startCount: 6,            // alive at the start ...
  maxCount: 14,             // ... growing by one every rampEvery seconds up to this
  rampEvery: 25,
  respawnDelay: 1.5,        // seconds before a killed mosquito is replaced
  minSpawnDistance: 2.5,    // never appears closer to the plane than this
  points: 10,
};

// Mouse-aim autopilot: the plane flies toward where the player points.
export const AIM = {
  sensitivity: 0.0022,      // radians of aim per pixel of mouse movement
  // Beginner mode limits: roll is capped at 90 degrees (wings straight up and down, never inverted),
  // pitch goes almost straight up or down. Advanced mode has no limits at all.
  maxPitch: 85 * DEG,
  maxBank: 90 * DEG,        // the assisted controls never bank more than this
  bankGain: 1.6,            // desired bank per radian of heading error
  rollGain: 3.0,            // roll stick per radian of bank error
  turnGain: 4.0,            // wanted turn rate (rad/s) per radian of heading error
  maxTurn: 3.4,             // but never more than this (rad/s), so holding height always has a say
  climbGain: 4.0,           // wanted pitch rate (rad/s) per radian of climb-angle error
};

// Chase camera (proposal section 4).
export const CAMERA = {
  distance: 0.95,           // behind the plane
  height: 0.28,             // above the plane
  lookAhead: 0.7,           // looks at a point this far in front of the plane
  armMinY: -0.7,            // slope limits of the camera arm (y of its unit direction): a dive lifts
  armMaxY: 0.2,             // the camera high behind, a climb lowers it only a little
  follow: 7,                // position smoothing (1/s, higher = stiffer)
  turnFollow: 5,            // how fast the camera swings round behind a turning plane
  rollShare: 0.3,           // how much of the plane's bank the camera copies
  fov: 70,                  // degrees at cruise
  fovFast: 80,              // degrees at top speed
  wallGap: 0.07,            // stays this far in front of a wall it would otherwise go through
  minDistance: 0.18,        // never closer to the plane than this
  near: 0.02,
  // First-person view: the eye sits behind and above the top wing (metres from the plane's centre,
  // +x forward, +y up), so the wings, struts and propeller show ahead. The near plane is pulled in,
  // since the plane is only 12 cm across.
  fpvEye: [-0.045, 0.058, 0],
  fpvFov: 80,
  fpvNear: 0.005,
  far: 60,
};

// The house (code-built until a Blender house.glb replaces it at P4). Floor at y = 0, centred on
// x = 0, z = 0; north is -z. Two floors joined by stairs in the hall.
export const HOUSE = {
  width: 14.0,              // along x
  depth: 10.0,              // along z
  groundHeight: 2.7,        // ground-floor ceiling
  slab: 0.3,                // floor between the two storeys
  upperHeight: 2.6,         // upper floor to its ceiling
  wall: 0.3,                // thickness of the collision boxes around the house
};
