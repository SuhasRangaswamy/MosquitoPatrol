// Every tuning number for the 3D game. Units: metres, seconds, radians unless the name says degrees.
// Axes: world y is up. In the helicopter's own frame +x is forward, +y is up and +z is to the right.
// Heading 0 faces +x; a positive heading turns toward -z (to the left).

const DEG = Math.PI / 180;

export const PHYSICS = {
  hz: 120,                  // fixed physics steps per second
  maxSteps: 12,             // at most this many steps per frame (prevents a spiral after a stall)
};

// The helicopter gunship (the only aircraft). A toy Bell UH-1H Huey at 1:60: about 21 cm long with the tail, rotor 24 cm across (visual only; only the 7.5 cm sphere collides).
export const HELI = {
  radius: 0.075,            // collision sphere around the body

  // Beginner mode: the sticks command a velocity. Let go and the helicopter stops and hovers by itself.
  forwardSpeed: 1.5,        // m/s at full stick
  backSpeed: 0.9,
  strafeSpeed: 0.9,
  climbSpeed: 0.8,
  descendSpeed: 0.7,
  accel: 3.5,               // how fast the velocity follows the command (m/s per second)
  turnRate: 110 * DEG,      // yaw rate at full stick (rad/s)

  // Advanced mode: the cyclic tilts the body and the tilt pushes the helicopter, so it drifts and has to
  // be braked by tilting the other way. Climb is a collective lever; yaw has some inertia.
  maxTilt: 17 * DEG,        // body tilt at full cyclic
  tiltEase: 5,              // how fast the body follows the cyclic (1/s)
  thrust: 7,                // horizontal acceleration per unit of sin(tilt), m/s^2
  drag: 1.2,                // horizontal air drag (1/s): top speed is about 1.6 m/s
  liftAccel: 4,             // vertical acceleration at full collective (m/s^2)
  liftDrag: 2.2,            // vertical damping (1/s): climbs at up to 1.8 m/s, and stops when you let go
  yawEase: 6,               // how fast the yaw rate follows the pedals (1/s)

  // Looks
  visTilt: 12 * DEG,        // body lean in beginner mode (nose down when moving forward, roll into strafes)
  rotorSpeed: 40,           // rad/s when flying
  idleRotor: 10,            // rad/s while sitting on the floor
  bounce: 0.2,              // share of the speed into a surface that bounces back
  bumpMin: 0.3,             // a knock harder than this (m/s into the surface) counts as a bump
  floorTolerance: 0.006,    // resting on a surface when it is this close under the skids
};

// Where the guns point. The mouse (or the right stick) moves the aim inside a cone in front of the helicopter;
// turning the helicopter is a separate control (Q / E, the left stick, the rudder).
export const AIM = {
  sensitivity: 0.0022,      // radians per pixel of mouse movement
  cone: 80 * DEG,           // full opening angle of the aim cone, so the aim is at most 40 degrees off the nose
  padRate: 1.6,             // rad/s at full right-stick deflection
  levelRate: 2.5,           // touch and motion: the aim comes back to the nose line at this rate (1/s)
};

// The chin gun. Bullets are tested as short rays each physics step.
export const BULLET = {
  speed: 9.0,               // m/s (the helicopter flies at 1.5 or less)
  life: 1.2,                // seconds in the air (about 11 m: most of the house)
  rate: 9,                  // shots per second while the trigger is held
  radius: 0.0045,           // drawn thickness
  length: 0.05,             // drawn streak length
  muzzle: 0.1,              // metres ahead of the helicopter's centre (the gun barrel tip)
  muzzleDrop: 0.04,         // and this far below it (the nose guns)
  assistCone: 9 * DEG,      // beginner mode: bullets bend toward a mosquito this close to the aim line
  assistRange: 6,           // ... and at most this far away
};

// Rockets (no aiming help, they fly straight along the aim): slower than bullets but they explode, killing every mosquito in the blast.
export const ROCKET = {
  maxAmmo: 8,               // rockets in the pods
  reload: 3,                // seconds to get one rocket back
  cooldown: 0.45,           // seconds between launches
  speed0: 1.5,              // launch speed, m/s
  speed1: 7,                // top speed, m/s
  accel: 8,                 // m/s^2
  life: 2.6,                // seconds before it burns out (and explodes)
  blast: 0.55,              // blast radius, metres
  fuse: 0.12,               // explodes when this close to a mosquito
  muzzleSide: 0.033,        // rockets leave from the two side pods, alternating sides
  muzzleDrop: 0.048,
};

// Mosquitoes: targets that wander through the house and scatter when the helicopter comes near.
export const MOSQUITO = {
  radius: 0.05,             // hit sphere (the drawn body is a little smaller)
  scale: 0.0009,            // model units (about 80) to metres: a mosquito is about 7 cm nose to legs
  speed: 0.7,               // cruising speed, m/s
  fleeSpeed: 1.5,           // speed when startled
  fleeRange: 1.0,           // helicopter closer than this startles a timid mosquito
  timid: 0.5,               // share of mosquitoes that flee
  startCount: 6,            // alive at the start ...
  maxCount: 14,             // ... growing by one every rampEvery seconds up to this
  rampEvery: 25,
  respawnDelay: 1.5,        // seconds before a killed mosquito is replaced
  minSpawnDistance: 2.5,    // never appears closer to the helicopter than this
  points: 10,
  lampLovers: 0.55,         // share that hang around the lamps
  lampRadius: [0.35, 0.9],  // how far from a lamp they circle
  lampStay: [8, 16],        // seconds before moving on to another lamp or wandering
};

// Chase camera: behind and above the helicopter, looking along the gun's aim so the crosshair is the
// middle of the screen.
export const CAMERA = {
  distance: 0.62,           // behind the helicopter
  height: 0.2,              // above it
  lookAhead: 0.8,           // looks at a point this far along the aim
  armMinY: -0.7,            // slope limits of the camera arm (y of its unit direction)
  armMaxY: 0.35,
  follow: 9,                // position smoothing (1/s, higher = stiffer)
  turnFollow: 16,           // how fast the camera swings to the aim direction
  fov: 72,                  // degrees
  wallGap: 0.07,            // stays this far in front of a wall it would otherwise go through
  minDistance: 0.16,        // never closer to the helicopter than this
  near: 0.02,
  // First-person view: the eye sits in the canopy (metres from the centre, +x forward, +y up) and looks
  // along the gun's aim.
  fpvEye: [0.026, -0.03, 0],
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
