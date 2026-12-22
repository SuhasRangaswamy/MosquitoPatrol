// Scripted checks for the helicopter gunship. Paste into the DevTools console on the game page
// (http://localhost:8001/), or run it with the browser pane's JavaScript tool. It pauses the game and steps
// the physics directly (120 steps = 1 s), so it runs much faster than real time.
// Prints one line per scenario: PASS or FAIL plus the numbers behind it.
(() => {
  const s = window.__sim;
  const { THREE } = s;
  s.setMode('paused');
  s.set('scheme', 'keyboard'); s.set('view', 'chase');
  const f = s.flight, c = s.controls, STEP = 1 / 120;
  c.enabled = true;   // setMode('paused') switched the controls off; the scripted keys need them on
  const clear = (p) => { const h = s.house.colliders.sphere(p, 0.075); return !h || h.depth < 0.002; };
  const keys = (codes) => { c.down.clear(); codes.forEach((k) => c.down.add(k)); };
  const run = (seconds, each) => {
    const r = { bumps: s.state.bumps, minY: 9, maxY: -9, camInside: 0 };
    for (let i = 0; i < seconds * 120; i++) {
      if (each) each(i * STEP);
      s.physicsStep();
      s.chase.update(STEP, f.position, c.aimDir, s.house.colliders);
      r.minY = Math.min(r.minY, f.position.y); r.maxY = Math.max(r.maxY, f.position.y);
      if (s.house.colliders.contains(s.chase.pos)) r.camInside++;
    }
    r.bumps = s.state.bumps - r.bumps;
    return r;
  };
  const results = [];
  const check = (name, ok, info) => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`); };
  const one = (m) => { s.swarm.list.length = 0; s.swarm.respawn.length = 0; s.swarm.list.push(m); };
  const mosq = (p) => ({ pos: p.clone(), vel: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), t: 0, phase: 0, timid: false, startled: 0, wp: null });
  const reset = (mode, air) => { keys([]); c.recenterAim(); s.set('flightMode', mode); s.newGame(); if (air) s.spawnAir(); s.gun.clear(); };

  // 1 Floor start: sits still on the floor, climbs on Space, hovers when released, descends and rests again.
  reset('beginner', false);
  let r = run(1);
  check('sits on the floor', f.onGround && r.maxY - r.minY < 0.01, `y ${f.position.y.toFixed(3)}`);
  keys(['Space']); r = run(1.5); const climbed = f.position.y;
  keys([]); run(1); const settled = f.position.y; run(1);
  check('climbs and hovers (beginner)', climbed > 0.9 && Math.abs(f.position.y - settled) < 0.01 && !f.onGround, `climbed to ${climbed.toFixed(2)} m, hover drift ${(f.position.y - settled).toFixed(3)}`);
  keys(['KeyC']); run(4); keys([]);
  check('descends to the floor', f.onGround && f.position.y < 0.09, `y ${f.position.y.toFixed(3)}`);

  // 2 Beginner speed: 1.5 m/s forward, stops by itself.
  reset('beginner', true);
  keys(['KeyW']); run(1); const top = f.speed; keys([]); run(1.2);
  check('beginner speed and stop', Math.abs(top - 1.5) < 0.05 && f.speed < 0.02, `top ${top.toFixed(2)} m/s, after release ${f.speed.toFixed(3)}`);

  // 3 Advanced drifts: tilt forward, release, still moving; brake by tilting back.
  reset('advanced', true);
  keys(['KeyW']); run(1.5); const vmax = f.speed; keys([]); run(0.5); const drift = f.speed;
  keys(['KeyS']); run(1.5); keys([]); run(1);
  check('advanced drift and brake', vmax > 0.8 && vmax < 2.2 && drift > 0.4 * vmax, `speed ${vmax.toFixed(2)}, 0.5 s after release ${drift.toFixed(2)}, after braking ${f.speed.toFixed(2)}`);

  // 4 Turning: Q turns left (heading grows) at about the turn rate.
  reset('beginner', true);
  const h0 = f.heading; keys(['KeyQ']); run(1); keys([]);
  const turned = (f.heading - h0) * 180 / Math.PI;
  check('turn rate', turned > 90 && turned < 130, `${turned.toFixed(0)} deg in 1 s`);

  // 5 Wall: fly into a wall at full speed; a bump, no crash, stays out of the wall.
  reset('beginner', true);
  keys(['KeyW']); r = run(14); keys([]);
  check('wall is a bump', r.bumps >= 1 && clear(f.position), `bumps ${r.bumps}, x ${f.position.x.toFixed(2)}`);

  // 6 Camera never ends up inside a collision box while flying a tour.
  reset('beginner', true);
  let cam = 0;
  for (let leg = 0; leg < 12; leg++) { keys(['KeyW', leg % 2 ? 'KeyQ' : 'KeyE']); cam += run(1.5).camInside; }
  keys([]);
  check('camera stays out of walls', cam === 0, `${cam} steps inside`);

  // 7 Gun kills a mosquito dead ahead (advanced: no assist).
  reset('advanced', true);
  one(mosq(f.position.clone().add(new THREE.Vector3(2.5, 0, 0)))); let k0 = s.state.kills;
  keys(['KeyF']); run(1.5, () => { if (s.swarm.list[0]) s.swarm.list[0].pos.copy(f.position).add(new THREE.Vector3(2.5, 0, 0)); }); keys([]);
  check('gun kills (advanced)', s.state.kills - k0 >= 1, `kills ${s.state.kills - k0}`);

  // 8 Beginner aim assist: a mosquito 5 degrees off the aim line is still hit.
  reset('beginner', true);
  const off = new THREE.Vector3(3, 3 * Math.tan(5 * Math.PI / 180), 0);
  one(mosq(f.position.clone().add(off))); k0 = s.state.kills;
  keys(['KeyF']); run(1.5, () => { if (s.swarm.list[0]) s.swarm.list[0].pos.copy(f.position).add(off); }); keys([]);
  check('aim assist (beginner)', s.state.kills - k0 >= 1, `kills ${s.state.kills - k0}`);

  // 9 Rocket: straight shot, blast radius (a second mosquito 0.3 m from the first dies too); ammo drops.
  reset('beginner', true);
  const target = f.position.clone().add(new THREE.Vector3(3, 0, 0));
  one(mosq(target)); s.swarm.list.push(mosq(target.clone().add(new THREE.Vector3(0, 0.3, 0)))); k0 = s.state.kills;
  keys(['KeyG']); run(0.05); keys([]);
  const ammoAfter = s.gun.ammo;
  run(3, () => { s.swarm.list.forEach((m, i) => m.pos.copy(target).add(new THREE.Vector3(0, 0.3 * i, 0))); });
  check('rocket blast', s.state.kills - k0 >= 2 && ammoAfter === 7, `kills ${s.state.kills - k0}, ammo after launch ${ammoAfter}`);

  // 9b Fixed weapons: the mouse cannot move the aim, it always points along the nose, and rockets miss a mosquito off the aim line.
  reset('beginner', true);
  for (let i = 0; i < 400; i++) c.moveAim(-0.05, 0.03);
  window.dispatchEvent(new MouseEvent('mousemove', { movementX: 300, movementY: -200 }));
  f.heading = 0.7;
  const off2 = Math.acos(Math.max(-1, Math.min(1, c.updateAimDir(f.heading).dot(new THREE.Vector3(Math.cos(0.7), 0, -Math.sin(0.7)))))) * 180 / Math.PI;
  check('guns fixed straight ahead', off2 < 0.01 && Math.abs(c.aimDir.y) < 1e-9, `aim ${off2.toFixed(2)} deg off the nose`);
  f.heading = 0; c.recenterAim(); c.updateAimDir(f.heading);
  one(mosq(f.position.clone().add(new THREE.Vector3(3, 0.5, 0)))); k0 = s.state.kills;
  keys(['KeyG']); run(0.05); keys([]); run(2, () => { s.swarm.list[0].pos.copy(f.position).add(new THREE.Vector3(3, 0.5, 0)); });
  check('rockets do not home', s.state.kills === k0, `kills ${s.state.kills - k0}`);

  // 10 Rockets into a wall explode; the ammo is limited.
  reset('advanced', true); s.swarm.list.length = 0;
  const l0 = s.gun.launched;
  keys(['KeyG']); run(6); const heldOnly = s.gun.launched - l0; keys([]);
  for (let i = 0; i < 12; i++) { keys(['KeyG']); run(0.1); keys([]); run(0.4); }
  run(3);
  check('one rocket per press, explode on walls, limited ammo', heldOnly === 1 && s.gun.rockets.length === 0 && s.gun.launched - l0 >= 8 && s.gun.ammo < 8, `launched ${s.gun.launched}, ammo ${s.gun.ammo}`);

  // 11 Sanity: the spawn is free and the house has its collision boxes.
  s.newGame();
  check('spawn is free', clear(f.position) && s.house.colliders.boxes.length > 100, `${s.house.colliders.boxes.length} boxes`);
  // 12 Lamps: over 45 s, lamp-loving mosquitoes spend much more time within 1.3 m of a lamp than the others.
  reset('beginner', true); s.swarm.clear();
  s.swarm.elapsed = 400;                       // full population
  s.swarm.update(0, f.position);
  for (const m of s.swarm.list) m.timid = false;
  const lamps = s.house.lamps;
  let nf = 0, tf = 0, nw = 0, tw = 0;
  run(15);
  for (let sec = 0; sec < 45; sec++) {
    run(1);
    for (const m of s.swarm.list) {
      const n = lamps.some((l) => l.distanceTo(m.pos) < 1.3);
      if (m.fond) { tf++; if (n) nf++; } else { tw++; if (n) nw++; }
    }
  }
  check('mosquitoes gather at lamps', lamps.length >= 6 && tf > 0 && nf / tf > 0.2 && nf / tf > 3 * (nw / Math.max(tw, 1)), `${lamps.length} lamps; lamp-lovers near a lamp ${(100 * nf / tf).toFixed(0)}% of the time, others ${(100 * nw / Math.max(tw, 1)).toFixed(0)}%`);

  // 13 Sound and quality: events reach the sound module (muted without a click), quality levels apply.
  let heard = 0; const old = s.gun.onSound; s.gun.onSound = (t) => { heard++; old?.(t); };
  reset('beginner', true); s.swarm.list.length = 0;
  keys(['KeyF']); run(0.5); keys([]); keys(['KeyG']); run(0.05); keys([]); run(3);
  s.gun.onSound = old;
  s.set('quality', 'low'); const lowRatio = s.renderer.getPixelRatio(); const lowShadow = s.renderer.shadowMap.enabled;
  s.set('quality', 'high'); const hiShadow = s.renderer.shadowMap.enabled;
  s.set('quality', 'auto');
  check('sound events and quality levels', heard >= 4 && lowShadow === false && hiShadow === true && lowRatio <= 1, `${heard} sound events, low: ratio ${lowRatio}, shadows ${lowShadow}; high: shadows ${hiShadow}`);

  keys([]); s.newGame();
  console.log(results.join('\n'));
  return results;
})();
