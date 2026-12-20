// Scripted flight checks for milestone P1 (two-storey house). Positions come from house.spawn and
// house.landmarks where possible, so the checks follow the layout. Paste into the DevTools console on the game page
// (http://localhost:8001/), or run it with the browser pane's JavaScript tool. It pauses the game and
// steps the physics directly (120 steps = 1 s), so it runs much faster than real time.
// Prints one line per scenario: bumps (nothing ends the game now), height range, whether the camera ever ended up inside
// a collision box, and scenario-specific numbers.
(() => {
  const s = window.__sim;
  s.setMode('paused');
  s.set('scheme', 'keyboard'); s.set('pullBack', true); s.set('view', 'chase');
  const STEP = 1 / 120;
  const c = s.controls;
  c.rawFlight = true;   // scenarios 1-13 set the throttle themselves; beginner assists are tested in 14-15
  const aimAt = (x, y, z) => {
    const p = s.flight.position, d = [x - p.x, y - p.y, z - p.z], L = Math.hypot(...d);
    c.mouseActive = true;
    c.aimYaw = Math.atan2(-d[2], d[0]);
    c.aimPitch = Math.asin(d[1] / L);
    return L;
  };
  const keys = (codes) => { c.down.clear(); codes.forEach((k) => c.down.add(k)); };

  function run(seconds, each) {
    const r = { bumps: s.state.bumps, minY: 9, maxY: -9, camInside: 0, camMin: 9 };
    for (let i = 0; i < seconds * 120; i++) {
      if (each) each(i * STEP);
      s.physicsStep();
      const f = s.flight;
      s.chase.update(STEP, f.position, f.forward, f.up, f.speed, s.house.colliders);
      r.minY = Math.min(r.minY, f.position.y); r.maxY = Math.max(r.maxY, f.position.y);
      if (s.house.colliders.contains(s.camera.position)) r.camInside++;
      r.camMin = Math.min(r.camMin, s.camera.position.distanceTo(f.position));
    }
    r.bumps = s.state.bumps - r.bumps;
    r.heightRange = `${r.minY.toFixed(2)}..${r.maxY.toFixed(2)}`; delete r.minY; delete r.maxY;
    r.camMin = +r.camMin.toFixed(2);
    keys([]);
    return r;
  }
  const T = s.THREE;
  const L = s.house.landmarks, SP = s.house.spawn.position;
  const heading = () => Math.round(Math.atan2(-s.flight.forward.z, s.flight.forward.x) * 180 / Math.PI);
  const out = {};

  // 1. Straight ahead with no input: must crash into the far side and respawn.
  s.spawnAir(); out.straight = run(5);

  // 2. Mouse-aim U-turn in the open living/dining space: the aim swings 180 degrees.
  s.spawnAir(); s.flight.position.set(0, 1.5, 2.6); c.aimYaw += Math.PI;
  let minX = 9;
  let turned = null;
  out.uturn = run(3, (t) => { minX = Math.min(minX, -s.flight.position.x); if (turned === null && Math.abs(heading()) > 170) turned = t; });
  out.uturn.secondsToTurn = turned && +turned.toFixed(2);
  out.uturn.metresPastStart = +(-minX).toFixed(2);

  // 3. Ground-floor circuit for 60 s: living -> dining -> arch -> kitchen -> door -> hall -> arch -> living.
  const tour = (seconds, wps, reach = 0.7) => {
    let wi = 0, laps = 0;
    const r = run(seconds, () => { if (aimAt(...wps[wi]) < reach) { wi = (wi + 1) % wps.length; if (wi === 0) laps++; } });
    r.waypoints = laps * wps.length + wi;
    r.laps = laps;
    return r;
  };
  s.spawnAir();
  out.circuit = tour(60, [[-1.0, 1.5, 1.2], [3.0, 1.5, 1.0], [4.2, 1.3, 0.0], [5.6, 1.4, -1.0], [4.2, 1.4, -1.2],
    [1.5, 1.2, -2.0], [-1.2, 1.3, -1.8], [-3.0, 1.3, 0.0], [-4.6, 1.4, 1.4]]);

  // 3b. Whole-house tour for 90 s: up the stairwell, round the landing, into the playroom, back out,
  //     down the stairwell and through the hall to the living room.
  s.spawnAir();
  const op = L.opening, up = L.upperFloor;
  out.houseTour = tour(90, [[-3.0, 1.3, 0.0], [-0.6, 1.3, -1.8], [-1.6, 1.4, -3.5], [-4.2, 2.6, -3.5],
    [-6.0, up + 1.1, -3.6], [-4.0, up + 1.3, -2.0], [-0.5, up + 1.2, -1.8], [4.0, up + 1.0, 0.0], [4.6, up + 1.2, 2.2],
    [2.4, up + 1.2, 1.2], [4.0, up + 1.0, 0.0], [2.0, up + 1.3, -2.2], [-2.6, up + 0.9, -4.0], [-4.8, 2.2, -4.2],
    [-5.6, 1.6, -3.4], [-3.6, 1.3, -1.6], [-3.0, 1.3, 0.0], [-4.6, 1.4, 1.4]], 0.6);
  out.houseTour.reachedUpstairs = out.houseTour.waypoints >= 5;

  // 4. Keyboard only: hold nose up (Down arrow, inverted pitch) for a loop, then let go; wings level by themselves.
  s.spawnAir(); c.throttle = 1; keys(['ArrowDown']);
  out.loop = run(1.4);
  keys(['KeyD']); run(0.3); keys([]);
  out.loop.after = run(1.5);
  out.loop.bankAfterRelease = Math.round(s.flight.bank * 180 / Math.PI);

  // 5. Glancing approach to the east wall at 20 degrees, above the sideboard: a bump, not a crash.
  s.spawnAir();
  s.flight.reset(new T.Vector3(6.4, 1.6, 0.6), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -70 * Math.PI / 180));
  c.aimAlong(s.flight.forward); c.throttle = 0.4;
  out.glancing = run(0.8);

  // 6. Throttle to zero and climb steeply: the plane must stall and recover.
  s.spawnAir(); c.throttle = 0; c.aimPitch = 1.2;
  let stalled = 0;
  out.stall = run(3, () => { if (s.flight.stalled) stalled++; });
  out.stall.stalledSeconds = +(stalled / 120).toFixed(2);

  // 7. Tunnelling: full speed straight at a 6 cm dining-table leg and at the 4 cm pendant cord.
  //    Both must stop the plane (crash), never let it pass through.
  const thin = (from, what) => {
    s.spawnAir();
    s.flight.reset(new T.Vector3(...from), new T.Quaternion(), 4.6 * 1.5);
    c.aimAlong(s.flight.forward); c.throttle = 1;
    const r = run(1.2);
    r.target = what;
    r.passedThrough = s.flight.position.x > (what.includes('cord') ? L.pendant.x : L.diningTable.legX) + 0.1;   // got to the far side?
    return r;
  };
  const dt_ = L.diningTable;
  out.tableLeg = thin([dt_.legX - 2.5, 0.4, dt_.legZ], `dining table leg at x ${dt_.legX.toFixed(2)}`);
  out.pendantCord = thin([L.pendant.x - 2.5, 2.3, L.pendant.z], `pendant cord at x ${L.pendant.x}`);

  // 8-11. Landing, taxiing and take-off.
  const descend = (from, pitchDeg, throttle) => {
    s.spawnAir();
    s.flight.reset(new T.Vector3(...from), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), pitchDeg * Math.PI / 180));
    c.aimAlong(s.flight.forward); c.throttle = throttle;
  };
  const landed = () => s.flight.onGround;

  // 8. The reported bug: land at idle, roll to a stop, then throttle up and aim up -> must fly again.
  descend([SP.x, 0.35, SP.z], -8, 0);
  const landings0 = s.state.landings;
  let landedAt = null;
  out.landStopTakeoff = run(4, (t) => { if (landedAt === null && landed()) landedAt = t; });
  out.landStopTakeoff.landedAfter = landedAt && +landedAt.toFixed(2);
  out.landStopTakeoff.speedWhenStopped = +s.flight.speed.toFixed(2);
  out.landStopTakeoff.landings = s.state.landings - landings0;
  c.throttle = 0.8; c.aimPitch = 0.25;
  const r8 = run(2.5);
  out.landStopTakeoff.afterTakeoff = { flying: !landed(), height: +s.flight.position.y.toFixed(2) };

  // 9. Touch-and-go: land at cruise throttle, taxi 0.6 s, aim up straight away.
  descend([SP.x, 0.3, SP.z], -6, 0.45);
  out.touchAndGo = run(1.5);
  out.touchAndGo.onGround = landed();
  c.aimPitch = 0.3;
  out.touchAndGo.after = run(1.2);
  out.touchAndGo.flying = !landed();

  // 10. Land on the dining table top (0.775 m) and roll off its far edge: falls off, then flies on.
  descend([dt_.x - 1.4, 0.95, dt_.z], -10, 0.2);
  let onTable = false, offTable = false;
  out.tableLanding = run(2.2, () => {
    const p = s.flight.position;
    if (landed() && Math.abs(p.y - (dt_.top + 0.0425)) < 0.01) onTable = true;
    if (onTable && !landed() && p.x > dt_.x + 0.85) offTable = true;
  });
  out.tableLanding.landedOnTable = onTable;
  out.tableLanding.rolledOffEdge = offTable;

  // 11. Touch the floor banked 70 degrees: not a landing (a bump or a scrape).
  descend([SP.x, 0.2, SP.z], -5, 0.4);
  s.flight.orientation.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 1.2)); s.flight.updateAxes();
  c.mouseActive = false; keys(['ArrowRight']);
  out.bankedTouch = run(0.4);
  out.bankedTouch.landed = landed();

  // 12. Land on the upper floor (landing area) and take off again.
  descend([-0.5, up + 0.35, -1.6], -8, 0.1);
  let upLanded = false;
  out.upperLanding = run(3, () => { if (landed() && Math.abs(s.flight.position.y - (up + 0.0425)) < 0.01) upLanded = true; });
  out.upperLanding.landedUpstairs = upLanded;
  c.throttle = 0.7; c.aimPitch = 0.2;
  const r12 = run(1.5);
  out.upperLanding.after = { flying: !landed() };

  // 12b. Start on the floor and take off with each control scheme (the game's normal start).
  const pitchDeg = () => Math.round(Math.asin(s.flight.forward.y) * 180 / Math.PI);
  const takeoff = (scheme, drive) => {
    s.set('scheme', scheme); s.spawn(); s.setMode('paused'); c.enabled = true;
    const r0 = { onGround: s.flight.onGround, speed: s.flight.speed };
    const r = run(3, drive);
    r.start = r0; r.flying = !s.flight.onGround; r.climbDeg = pitchDeg();
    c.enabled = false; c.touch = null;
    return r;
  };
  out.floorTakeoffKeyboard = takeoff('keyboard', (t) => { keys(t < 1.1 ? ['KeyW'] : ['KeyW', 'ArrowDown']); });
  s.touch.x = 0; s.touch.y = 0;
  out.floorTakeoffJoystick = takeoff('joystick', (t) => { c.throttle = Math.max(c.throttle, 1); s.touch.y = t < 1.1 ? 0 : 0.6; });
  s.touch.y = 0;
  out.floorTakeoffMotion = takeoff('motion', (t) => {
    s.motion.hasData = true; c.throttle = Math.max(c.throttle, 1); s.motion.neutral = { pitch: 0, roll: 0 };
    s.motion.raw = { pitch: t < 1.1 ? 0 : 0.3, roll: 0 };
  });
  s.motion.hasData = false;
  s.set('scheme', 'keyboard'); keys([]);

  // 13. Sanity: the spawn point is free, no collision box is inside out, every box is finite.
  const boxes = s.house.colliders.boxes;
  out.sanity = {
    boxes: boxes.length,
    spawnFree: !s.house.colliders.sphere(SP, 0.1),
    badBoxes: boxes.filter((b) => !(b.max.x > b.min.x && b.max.y > b.min.y && b.max.z > b.min.z) || [b.min.x, b.max.y].some((v) => !Number.isFinite(v))).length,
  };

  // 14. Beginner mode: parked until TAKE OFF is pressed, then rolls, lifts off and climbs by itself.
  c.rawFlight = false; s.set('flightMode', 'beginner'); s.set('scheme', 'keyboard');
  s.spawn(); c.enabled = true; keys([]);
  out.beginnerTakeoff = run(0.5);
  out.beginnerTakeoff.parkedBefore = s.flight.onGround && s.flight.speed === 0;
  c.takeOff(s.flight);
  let lift = null, minAir = 9, maxAir = 0;
  const r14 = run(6, (t) => {
    if (lift === null && !s.flight.onGround) lift = t;
    if (!s.flight.onGround && t > (lift ?? 99) + 0.2) { minAir = Math.min(minAir, s.flight.speed); maxAir = Math.max(maxAir, s.flight.speed); }
  });
  out.beginnerTakeoff.liftOffAfter = lift && +lift.toFixed(2);
  out.beginnerTakeoff.height = r14.heightRange;
  out.beginnerTakeoff.airSpeed = `${minAir.toFixed(2)}..${maxAir.toFixed(2)}`;
  out.beginnerTakeoff.flying = !s.flight.onGround;

  // 15. Beginner mode never stalls: a steep climb keeps the speed constant.
  s.spawnAir(); c.enabled = true; c.aimPitch = 1.3; c.mouseActive = true;
  let stalls = 0, lo = 9, hi = 0;
  out.noStall = run(4, () => { if (s.flight.stalled) stalls++; lo = Math.min(lo, s.flight.speed); hi = Math.max(hi, s.flight.speed); });
  out.noStall.stalledSteps = stalls;
  out.noStall.speed = `${lo.toFixed(2)}..${hi.toFixed(2)}`;
  out.noStall.pitchDeg = pitchDeg();

  s.spawnAir(); c.throttle = 0.4;
  console.table(out);
  return JSON.stringify(out);
})();
