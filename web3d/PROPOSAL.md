# Proposal: Mosquito Patrol 3D (free flight through a home)

> **Living document.** Update the status table, the decision log and the environment snapshot as work goes on, the same way `web/PROPOSAL.md` is kept.

> **2026-12-21: the airplane has been removed completely and replaced by a helicopter gunship (gun and rockets). No further work on the airplane.** Sections and change-log entries below that talk about the plane, the biplane, take-off, landing, stall or throttle are history; the current behaviour is in `README.md` and the 2026-12-21 change-log entry.

| | |
|---|---|
| Status | Proposal accepted. **Aircraft: helicopter gunship with machine gun and rockets (the airplane was removed 2026-12-21).** Done: P1 (fly), P2 (shoot; **no attacking mosquitoes, by decision 2026-12-21**), the code-built two-storey house with lamps, stairs and mosquitoes that gather at lamps, loading screen, sound, adaptive quality, touch / gamepad / phone-tilt controls, hosted at `/3d/`. **Stylised assets added 2026-12-22: Kenney CC0 furniture models in the house and a Blender-built helicopter.** Left: a JSON layout file, a Blender house (only if the code-built shell looks poor), then P6 / P7 (later) |
| Created | 2026-12-17 |
| Follows | `web/PROPOSAL.md` (phase 1: 2D browser port; phase 2: 3D *looks* with 2D gameplay). This is **phase 3: 3D gameplay** |
| Target browsers | Microsoft Edge and Google Chrome, desktop first; touch phones and tablets second |
| Location | `web3d/` in this repo (see D-R1 in section 9). The current game in `web/` stays live and unchanged |

---

## 1. Goal

Turn Mosquito Patrol into a true 3D game:

1. **Third-person chase camera.** The camera follows the toy airplane as it flies freely through a home: forward, up, down, around furniture, through doorways.
2. **The home is a 3D model.** Several connected rooms (to start: living room, hallway, kitchen) with furniture the plane must avoid, windows mosquitoes come in through, lamps they gather around.
3. **Flight dynamics in two steps.** Start with *basic* (arcade) flight dynamics that are fun and forgiving. Design the code so a *full* flight model (forces, angle of attack, stalls, inertia) can replace it later without touching the rest of the game.
4. **Runs in the browser**, no install, hosted on GitHub Pages next to the current game.
5. **Same game at heart, adapted (2026-12-21):** score and high score; a machine gun and unguided rockets fired by buttons (nothing automatic); no lives, no game over and no attacking mosquitoes, by the developer's decisions.

**Out of scope for the first release:** the full flight model, multiplayer, sound design beyond placeholders, a level editor, the Godot version (it stays 2D, see D-G1).

---

## 2. What changes from the current game

| | Current (`web/`) | Phase 3 (`web3d/`) |
|---|---|---|
| Gameplay space | One flat 1280×720 plane; 3D is decoration | Full 3D world measured in **metres** |
| Camera | Fixed, side view | Chase camera behind and above the plane, smooth, never clips through walls |
| Plane movement | Follows the finger at 900 px/s | Flown: throttle, pitch, roll, yaw; it has speed and momentum and can stall or crash into furniture |
| Mosquitoes | Fly right to left on scripted paths | Fly in 3D: wander, swarm around lamps, chase the plane, flee from bullets |
| Collision | Circle vs circle | Sphere vs sphere (entities), sphere vs box (plane and mosquitoes vs the house) |
| Level | One room drawn in code | A multi-room house loaded from a `.glb` file, with simple collision boxes |
| Losing a life | A mosquito touches the plane | A mosquito touches the plane, **or** the plane crashes hard into the house |

---

## 3. Technology

**Recommendation: keep Three.js (0.187.0, already vendored in `web/vendor/three/`), plain JavaScript ES modules, no build step.** Same choice as phase 2 (D6, D7), for the same reasons: tiny download, readable in DevTools, nothing to install. The team already knows it, and code from phase 2 can be reused.

| Need | Choice | Why |
|---|---|---|
| Rendering | Three.js `WebGLRenderer` | Already in use; WebGL2 works in all current Edge and Chrome |
| Loading models | Three.js `GLTFLoader` (+ `DRACOLoader` or meshopt decoder if we compress) | glTF binary (`.glb`) is the web standard format |
| Flight physics | **Our own code** (section 5) | A toy plane's arcade model is ~150 lines. Physics engines (Rapier, cannon-es) don't model wings; they would only help with collisions |
| Collision with the house | **Our own code against boxes** (section 6.3). Upgrade path: `three-mesh-bvh` (MIT, pure JS) for exact mesh collision | Boxes are fast, simple and enough for furniture. A BVH only if boxes feel unfair |
| Input | Keyboard, mouse, Pointer Events (touch), Gamepad API | All built into the browser |
| Audio (later) | Web Audio API | Built in |

Alternatives looked at and not recommended: **Babylon.js** (good, has physics built in, but ~1 MB and we'd throw away phase 2 code), **Godot 4 3D exported to Web** (fine engine, but tens of MB of WASM and the browser version became the main version in phase 1), **Unity / Unreal web export** (heavy, slow to load, poor fit for GitHub Pages).

---

## 4. Camera

| Topic | Plan |
|---|---|
| Type | Perspective, FOV 70° at cruise speed, widening to ~80° at top speed (sense of speed) |
| Position | Behind and slightly above the plane: offset (0, 0.25 m, −0.9 m) in plane space, scaled with the plane size |
| Smoothing | Position follows with a critically damped spring (no overshoot); the look-at point is slightly **ahead** of the plane along its velocity, so you see where you are going |
| Roll | The camera rolls with the plane only partly (~30 %), so the horizon stays readable and players don't feel sick |
| Walls | Every frame, cast a ray from the plane to the desired camera position; if it hits the house, pull the camera in to just in front of the hit point. Indoors this is essential, otherwise the camera sits inside a wall |
| Fading | Furniture between the camera and the plane fades to 30 % opacity instead of blocking the view |
| Other views *(later)* | Cockpit view (`V` key), free orbit camera for debugging (`?debug`) |

---

## 5. Flight dynamics

> **2026-12-21: history.** Everything in this section describes the airplane, which has been removed. The helicopter's flight model is `src/flight/heli.js` (beginner: velocity command; advanced: tilt and drift; numbers in `HELI`, `src/config.js`) and is described in the 2026-12-21 change-log entry and `README.md`. The one-interface idea (5.1) still holds: a later full model (P6) would be a rigid-body helicopter behind `HeliFlight`'s interface.

### 5.1 Design: one interface, two models

```
FlightModel
  reset(position, orientation)
  step(dt, controls)       // fixed timestep: 120 steps per second
  state → { position, velocity, orientation (quaternion), angularVelocity, speed, stalled }
```

`controls` = `{ pitch, roll, yaw }` in −1…1 and `throttle` in 0…1, whatever the input device. The game, camera and renderer only read `state`. So `ArcadeFlight` (stage 1) can later be swapped for `RigidBodyFlight` (stage 2) by changing one line, and `?flight=arcade|full` can choose at load time.

Physics runs on a **fixed 120 Hz step** with an accumulator (not on the variable frame delta). This keeps flight identical on 60 Hz and 144 Hz screens and makes `?seed=` replays repeatable.

### 5.2 Stage 1: basic (arcade) flight, for the first release

The plane flies where its nose points. Simple, readable, forgiving. *The table below holds the first guesses; the values in use are in `web3d/src/config.js` (`FLIGHT`, `AIM`), tuned in P1 to a smaller speed range (1.3–4.6 m/s) for an 8 × 6 m room.*

| Rule | Starting value (tune by playing) |
|---|---|
| Throttle sets a target speed; speed eases toward it | min 1.5 m/s, cruise 3.5 m/s, max 6 m/s; ease 1.5 /s |
| Pitch, roll and yaw rotate the plane at a fixed rate times the input | pitch 120°/s, roll 200°/s, yaw 45°/s |
| Banking turns the plane (like a real one): yaw rate += k · sin(roll) | k ≈ 60°/s |
| Velocity follows the nose, but not instantly, so the plane "drifts" a little in sharp turns | blend 6 /s |
| Gravity costs speed when climbing and gives it back when diving | 9.81 m/s² × sin(pitch) × 0.3 |
| Below min speed the nose drops (a simple stall) until speed recovers | — |
| **Landing** (added 2026-12-20): touching any flat top (floor, table, sofa seat, shelf) upright (bank < 50°), not diving (< 25° nose down) and coming down slower than the crash speed lands the plane. On the ground it taxis: throttle sets ground speed (idle rolls to a stop), mouse or A/D, Q/E steer, it sits tail-down when slow, and rolling off an edge drops it back into flight | `GROUND` in `config.js` |
| **Take-off:** at ≥ 1.6 m/s, aim above level (mouse) or hold nose-up (↓) | — |
| Auto-level: with no input, roll slowly returns to wings level | 60°/s |
| Assist mode (default on touch): the plane flies toward where the player points (mouse-aim) instead of direct stick control | — |

### 5.3 Stage 2: full flight model, later

A rigid body with mass and inertia, forces summed per step:

- **Lift** per wing surface: `L = ½ ρ v² S C_L(α)`, with a lift curve `C_L(α)` that rises linearly and drops after the stall angle (~15°).
- **Drag:** parasitic `½ ρ v² S C_D0` plus induced drag `C_L² / (π e AR)`.
- **Thrust** from the propeller, falling off with airspeed.
- **Control surfaces** (elevator, ailerons, rudder) change local α on their surface, creating **moments**, not direct rotation.
- **Moments of inertia** (a tensor), angular damping, integrated with semi-implicit Euler (RK4 if needed).
- Ground effect, propeller torque, P-factor and wind from fans and open windows as later extras.

Rule: stage 2 must still be fun with assist mode on. A "realistic" setting can turn the assists off.

---

## 6. Gameplay in 3D

> **2026-12-21: partly history.** Controls (6.1) are now W/S, A/D, Q/E, Space/C, mouse aim in an 80° cone, separate gun and rocket buttons (see `README.md`). Mosquitoes (6.2) wander, gather at lamps and flee; they **do not attack** (decided 2026-12-21). Lives, crashes and kill-streak missiles (6.3 rows, 6.5) were dropped: every contact with the house is a bump, rockets are a normal weapon with limited ammo.

### 6.1 Controls

| Device | Controls |
|---|---|
| Keyboard + mouse *(default on desktop)* | **Mouse-aim:** move the mouse to point, the plane steers there. `W`/`S` throttle, `A`/`D` roll, `Q`/`E` yaw, hold `Space` or left button to fire (auto-fire stays as an option). `F` fullscreen, `C` camera, `Esc` pause. The canvas locks the pointer (Pointer Lock API) once the player clicks |
| Keyboard only | Arrow keys pitch and roll, `W`/`S` throttle |
| Gamepad | Left stick pitch/roll, triggers throttle, right stick camera, `A` fire |
| Touch | Left thumb: virtual stick (pitch and roll). Right side: throttle slider and a fire button. Assist mode on |

### 6.2 Mosquitoes

- **Spawn** at open windows, a vent and the kitchen bin, out of the camera's view.
- **Behaviour** (small steering rules, like boids): wander, gather around lit lamps, keep a little apart from each other, and once the plane comes within ~2 m, some **attack** (fly at it) and some **flee**. Later paths unlock over time, like the current 15/30/45/60 s path unlocks.
- **Size:** a real mosquito is ~5 mm, invisible at this scale. Draw them about **6× real size** (~3 cm) with a soft glow rim so they read against busy rooms. Hit sphere radius ~4 cm.
- A target marker on the HUD points to the nearest mosquito when none is on screen.

### 6.3 Collision

| Pair | Test | Result |
|---|---|---|
| Plane vs a flat top (landing) | Sphere contact with an upward normal, plus a ray straight down to make sure the surface is under the centre (not just an edge) | Lands (see 5.2); a ray down each step keeps it supported or lets it roll off the edge |
| Bullet vs mosquito | **Ray** from the bullet's old position to its new one, against the mosquito sphere (bullets move ~0.15 m per step, so a plain sphere test would let them pass through) | Mosquito dies, +10, bullet removed |
| Missile blast vs mosquitoes | Sphere (radius ~0.6 m) | All inside die |
| Mosquito vs plane | Sphere vs sphere | Lose a life |
| Plane vs house | Plane sphere (~0.15 m) vs boxes | Slow bump: bounce and lose speed. Hard hit (above ~3 m/s into the surface): lose a life, respawn at the last safe point |
| Bullet vs house | Ray vs boxes | Bullet removed, small puff |

House collision uses **simple boxes**, authored as hidden objects named `COL_*` in the house file (or listed in a JSON file for the code-built first room). A broad-phase uniform grid (cells of 1 m) keeps tests cheap.

### 6.4 World scale

1 unit = **1 metre**. Rooms are real size: the house is 14 × 10 m, ground floor 2.7 m high, a 0.3 m slab, upper floor 2.6 m high (`HOUSE` in `config.js`). The toy plane has a 0.1225 m wingspan (it started at 0.35 m and was cut to 70%, then 50%, on 2026-12-20; collision sphere 4.25 cm). Speeds in section 5.2 assume this scale.

### 6.5 Rules kept from the current game

3 lives, 10 points per kill, kill streak of 5 → 8 s of missiles, high score in `localStorage` (a new key, `mosquitoPatrol3d.highScore`, so the 2D score is not mixed in), difficulty that grows over time.

---

## 7. 3D models: where they come from

### 7.1 Recommendation

**A hybrid, in three stages, like phase 2 (D10), with Blender as the one authoring tool once the house grows past one room:**

| Model | Stage 1 (first playable) | Stage 2 | Stage 3 |
|---|---|---|---|
| **Toy airplane** | **Reuse** the code-built biplane from `web/src/render3d/plane3d.js` (it is already detailed) | A CC0 `.glb` biplane if it looks better (7.2) | Custom Blender model with real control surfaces that move |
| **Mosquito** | **Reuse** `mosquito3d.js` (already instanced, wing flap). No good free mosquito model exists (7.2) | — | Custom Blender model if needed |
| **House** | One code-built room (reuse `room3d.js` ideas) + **downloaded CC0 furniture** (Kenney Furniture Kit) placed by a JSON layout file | Multi-room house **built in Blender** from the same CC0 furniture, exported as one `house.glb` with `COL_*` collision boxes | Baked lighting (lightmaps) in Blender |

**Why this mix?**
- **Code-generated** works well for single objects (plane, mosquito, effects) and needs no tools. We already have good ones.
- **A house is a layout problem.** Placing 50 pieces of furniture in several rooms by typing coordinates is slow and painful. Blender (free) is the right tool to lay out rooms, add collision boxes, and later bake lighting. It exports `.glb` directly.
- **Downloaded CC0 assets** save days of modeling for furniture, which is the bulk of the house.

### 7.2 Starter downloads (all free; check each page's license before downloading)

| Asset | Source | License | Format | Use |
|---|---|---|---|---|
| **Furniture Kit** (~140 pieces: sofas, tables, chairs, kitchen, lamps, plants, bathroom) | [kenney.nl/assets/furniture-kit](https://kenney.nl/assets/furniture-kit) | CC0 | OBJ/FBX, glTF in recent Kenney packs (check the zip; convert in Blender if needed) | **House furniture, stage 1 and 2. Top pick** |
| Building Kit (walls, doors, windows, floors) | [kenney-assets.itch.io/building-kit](https://kenney-assets.itch.io/building-kit) | CC0 | OBJ, FBX, glTF | House walls and doorways in the same style as the furniture |
| Ultimate Interior Props Pack (100+ props) | [poly.pizza/bundle/Ultimate-Interior-Props-Pack-9KfkK2H0ve](https://poly.pizza/bundle/Ultimate-Interior-Props-Pack-9KfkK2H0ve) | Check the bundle page (Poly Pizza lists CC0 and CC-BY) | FBX, glTF | Extra props: books, cups, clutter |
| House Interior Asset Pack (styloo) | [styloo.itch.io/houseinteriorassetpack](https://styloo.itch.io/houseinteriorassetpack) | CC0 (changed to CC0 by the author) | check page | Alternative interior style |
| Low poly biplane (668 triangles) | [opengameart.org/content/low-poly-biplane](https://opengameart.org/content/low-poly-biplane) | CC0 | OBJ | Plane alternative (convert to `.glb`) |
| Toy airplane lowpoly | [opengameart.org/content/toy-airplane-lowpoly](https://opengameart.org/content/toy-airplane-lowpoly) | CC0 | .blend, .dae, .fbx | Plane alternative, toy style |
| Toy plane | [opengameart.org/content/toy-plane](https://opengameart.org/content/toy-plane) | CC0 | .blend | Plane alternative, cartoon style |
| Mosquito | No CC0 low-poly mosquito found; CGTrader has paid ones and one free sample ("Whisper Wing") under its own license | — | — | **Keep the code-built mosquito** |
| HDRI sky for windows | [polyhaven.com/hdris](https://polyhaven.com/hdris) | CC0 | .hdr / .exr | View outside the windows, reflections |
| Textures (wood floor, wallpaper, tiles) | [polyhaven.com/textures](https://polyhaven.com/textures), [ambientcg.com](https://ambientcg.com) | CC0 | JPG/PNG | Floors and walls (resize to ≤ 1024² for the web) |

Rules (carried over from phase 2): state file, source, size and license and get the developer's OK before each download; record every asset in `web3d/assets/CREDITS.md`; one art style (the "stylised toy" look, D9) across all packs. Kenney's style matches the current game best.

### 7.3 Asset pipeline

```
Downloaded pack (OBJ/FBX/glTF)  ─┐
                                 ├─► Blender: lay out rooms, add COL_* boxes,
Our own Blender models          ─┘   name spawn points SPAWN_*, bake light (later)
                                          │  File > Export > glTF 2.0 (.glb)
                                          ▼
                          (optional) gltf-transform: meshopt + WebP/KTX2
                                          ▼
                              web3d/assets/models/house.glb
```

Naming contract in `house.glb`: `COL_*` = invisible collision box, `SPAWN_MOSQ_*` = mosquito spawn point, `SPAWN_PLANE` = plane start, `LAMP_*` = mosquito attractor. The game reads these by name, so the house can change without code changes.

### 7.4 Budgets

| Asset | Triangles | Download |
|---|---|---|
| House (3 rooms, furnished) | ≤ 150k | ≤ 6 MB |
| Plane | ≤ 15k | ≤ 400 KB |
| Mosquito (instanced, up to 40) | ≤ 3k | in code |
| **Whole game** | | **≤ 8 MB**, first frame in < 4 s on a normal connection |

---

## 8. Proposed folder layout

```
web3d/
├── PROPOSAL.md          this document
├── README.md            how to run and play
├── index.html           canvas + HUD overlay; import map with cache busting
├── vendor/three/        own copy of Three.js 0.187.0 (D-R2)
├── style.css
├── src/
│   ├── main.js          boot, fixed-step loop (120 Hz physics, render every frame)
│   ├── config.js        all tuning numbers (flight, mosquitoes, scoring)
│   ├── game.js          state, rules, spawning, difficulty, lives, score
│   ├── flight/
│   │   ├── arcade.js    stage 1 flight model
│   │   └── rigidbody.js stage 2 flight model (later)
│   ├── controls.js      keyboard / mouse-aim / touch / gamepad → {pitch, roll, yaw, throttle, fire}
│   ├── camera.js        chase camera, wall avoidance, fading
│   ├── collision.js     spheres, rays, boxes, broad-phase grid
│   ├── mosquitoAI.js    steering behaviours
│   ├── house.js         load house.glb, read COL_/SPAWN_/LAMP_ nodes
│   ├── hud.js           score, lives, streak, missile bar, off-screen target arrow (P1: speed, throttle, stall, crashes, aim circle)
│   ├── house.js         the code-built two-storey house: rooms, stairs, furniture, lights; COL_ boxes from world bounds
│   │                    (a Blender house.glb can replace it at P4 behind the same return value)
│   ├── debug.js         ?debug: collision boxes and the plane's sphere
│   └── render/          plane, mosquito, bullets, missiles, effects (ported from web/src/render3d); textures.js paints canvas textures
│   (render/merge.js merges static meshes per material: 596 pieces -> 100 meshes, ~200 draw calls)
├── tools/
│   └── flight-check.js  scripted flight checks (section 11)
├── serve.py             local server, port 8001, caching off
└── assets/
    ├── models/          house.glb, (plane.glb later)
    ├── src/             .blend sources (not served)
    └── CREDITS.md
```

---

## 9. Separate repository or not?

**Recommendation: same repository, new folder `web3d/`. Not a separate repo, for now.**

| | Same repo, `web3d/` folder (**recommended**) | New repo (e.g. `MosquitoPatrol3D`) |
|---|---|---|
| Reuse of `web/` code (Three.js copy, plane, mosquito, effects, storage, fullscreen) | Direct: import or copy within one repo, one history | Copy over and lose the history; two places to fix bugs |
| Hosting | One Pages site: current game at `/MosquitoPatrol/`, 3D game at `/MosquitoPatrol/3d/` (small change to `pages.yml`) | Its own Pages URL; separate workflow |
| Issues, docs, proposals | One place; the story from 2D to 3D stays together | Split |
| Repo size | Grows with `.glb`/`.blend` files. Git LFS 2.12.1 is installed, so large sources can go to LFS (D11) | Big binaries kept away from the 2D game |
| Release independence | Both deploy together (can be split per folder in the workflow) | Fully independent |
| Cost of changing our mind later | **Low**: `git filter-repo --subdirectory-filter web3d` makes a new repo with full history in minutes | Merging repos back is harder |

**When to split:** if the 3D game becomes the main product and `web/` is frozen, or if the asset sources go past ~1 GB, or if other people join only for the 3D game.

**Shared code:** at first, **copy** the render files from `web/src/render3d/` into `web3d/src/render/` and change them freely (the 3D game needs different camera handling and scale). Don't try to share live code between the two games until both are stable; that coupling would slow down the new game and risk breaking the live one.

---

## 10. Milestones

| # | Milestone | Done when | Status |
|---|---|---|---|
| P0 | Approval | This proposal approved; D-R1, D-R2, D-A1 decided | ☑ 2026-12-20 (D-A1 stays open until P3) |
| P1 | Fly in a box | `web3d/` serves; arcade flight in one code-built room with walls as `COL_` boxes; chase camera with wall avoidance; keyboard + mouse-aim; `?debug` shows collision boxes, plane sphere, FPS | ☑ 2026-12-20. Scripted checks pass (section 11); hand-flying with a real mouse and pointer lock still to try in Edge and Chrome |
| P2 | Shoot mosquitoes | Gun (ray-tested bullets), rockets, mosquitoes that wander and flee, score, restart, high score | ☑ 2026-12-21. Dropped by decision: lives, game over, attacking mosquitoes |
| P3 | Furnished room | Kenney furniture placed from a JSON layout; bumps; mosquitoes gather at lamps; detailed helicopter and mosquito models | ☑ 2026-12-22 (JSON layout not done: the layout stays in `house.js`). Kenney furniture, bumps, mosquitoes gathering at lamps; helicopter built in Blender |
| P4 | The home | Blender-built 3-room `house.glb` (living room, hallway, kitchen) with `COL_`, `SPAWN_`, `LAMP_` nodes; loading screen; off-screen mosquito marker | ◐ the layout exists in code (2026-12-20): two floors, 7 rooms and spaces, stairs. Loading screen with progress bar done 2026-12-21; mosquito marker (ring and edge arrow) done. Still open: Blender version (only if the code-built look falls short) |
| P5 | Rockets and polish | Rockets; touch and gamepad controls; adaptive quality (from phase 2 M12); hosted at `/3d/` | ☑ 2026-12-21 (rockets replaced streak missiles; adaptive quality in `src/quality.js`; hosted since 2026-12-20) |
| P6 | Full helicopter model *(later)* | A rigid-body helicopter behind `HeliFlight`'s interface (rotor thrust, tilt, ground effect), `?flight=full`, assist on by default | ☐ |
| P7 | Lighting and looks *(later)* | Baked lightmaps, HDRI window views, fading furniture, sound | ◐ sound done 2026-12-21 (synthesised, no files); the rest ☐ (HDRI and lightmaps need downloads or Blender) |

P1 is the most important: **if flying around a room isn't fun, nothing else matters.** Spend time tuning it before adding mosquitoes.

---

## 11. Testing

- Run locally: `python web3d/serve.py` (port 8001, caching off), then open `http://localhost:8001/`. Add `?debug` for collision boxes, the plane's sphere, FPS and draw calls.
- **Scripted flight checks:** `web3d/tools/flight-check.js` pauses the game and steps the physics directly through six scenarios (straight into a wall, mouse-aim U-turn, 40 s waypoint circuit, keyboard loop, glancing a wall, stall). Paste it into the DevTools console. Twelve scenarios since the landing work (2026-12-20), including landing, stopping and taking off again, a touch-and-go, landing on the dining table and rolling off it, and a banked touch that must not count as a landing. First results on 2026-12-20: straight flight crashes and respawns; U-turn in 1.23 s using 1.6 m, height held within 1 cm; circuit 30 waypoints, no crashes, height 1.10–1.55 m; the loop hits the 2.7 m ceiling (a loop does not fit indoors); glancing the wall is one soft bump; the stall lasts 2.3 s and recovers; the camera never ends up inside a collision box.
- Manual checklist per milestone (to be filled in at P1): flight feels responsive at 60 and 144 Hz; camera never shows the inside of a wall; no tunnelling through thin walls at top speed; bullets hit fast-moving mosquitoes; pointer lock enters and exits cleanly; touch stick works on a phone in landscape.
- `?seed=` and a recorded-input replay (possible because physics is fixed-step) for repeatable bug reports.
- Re-use the aiming-bot approach from the 2D balance work to tune mosquito counts and missile strength.

---

## 12. Decisions

### Open

Decided 2026-12-22: D-A1 (stylised: Kenney CC0 furniture plus a Blender helicopter) and D-A2 (Blender installed). The rows below are the original recommendations; those already decided are listed under *Made*.

| ID | Question | Options | Recommendation |
|---|---|---|---|
| D-R1 | Separate repo? | Same repo `web3d/` · new repo | **Same repo** (section 9) |
| D-R2 | Share Three.js with `web/` or own copy? | Import from `../web/vendor/three/` · own copy in `web3d/vendor/` | **Own copy** (300 KB). Keeps `web3d/` self-contained so a later split is just a folder move |
| D-E1 | Engine | Three.js · Babylon.js · Godot web export | **Three.js** (section 3) |
| D-A1 | Model source | Code-built · CC0 downloads · Blender · paid | **Hybrid** (section 7.1): reuse code-built plane and mosquito; Kenney CC0 furniture; Blender for the house layout from P4 |
| D-A2 | Install Blender now? | Now · at P4 · never | **Done 2026-12-22** (Blender 5.3.1, winget) |
| D-F1 | Default control scheme on desktop | Mouse-aim · direct stick on keyboard | **Mouse-aim**: easiest for new players; direct control as an option |
| D-F2 | Crashing into furniture | Bounce only · costs a life when hard | **Costs a life above ~3 m/s**, bounce below |
| D-G1 | Godot version | Also make 3D · stays 2D | **Stays 2D**; the browser is the main version |

### Made

| Date | Decision | Why |
|---|---|---|
| 2026-12-20 | D-R1 = same repo, `web3d/` folder; D-R2 = own Three.js copy (0.187.0, same as `web/`); D-E1 = Three.js; D-F1 = mouse-aim default | Developer approved the proposal and asked to start P1 |
| 2026-12-22 | **The start menu chooses the helicopter: UH-1 Huey or AH-1Z Viper** (Viper by default). Supersedes "the Viper replaces the Huey" below | Developer's request |
| 2026-12-22 | **The helicopter is now a Bell AH-1Z Viper** and replaces the Huey (developer's request, from four photos) | Developer's choice. Same 1:60 scale, origin and node names (`main_rotor`, `tail_rotor`), so flight, landing and the collision sphere are unchanged |
| 2026-12-22 | **Fixed forward weapons** (developer: "change the gun and rocket aiming to straight and not mouse based, like in real life"). Supersedes the 80° mouse aim cone: the gun and rockets now always fire straight along the nose (level, along the heading). The mouse only fires (left = gun, right = rocket). Aim by turning (Q / E, left stick, rudder; the right stick now turns) and by climbing or descending. Removed the invert-look and mouse-sensitivity settings and `AIM` from `config.js`; beginner aim assist (9° bend toward a mosquito) is unchanged. Flight check 9b now checks the aim cannot move |
| 2026-12-22 | **Huey rebuilt to match a real Bell UH-1H** (developer: "does not look like a UH-1 Huey"; I looked at the Wikipedia photo of a UH-1H and the published dimensions: fuselage 12.8 m, rotor 14.6 m, height about 4.4 m, skid gauge about 2.9 m). The first version had the rotor far too small (real rotor is longer than the fuselage), a short stubby cabin and a cone nose. `assets/src/build_huey.py` is now laid out in real metres and scaled by 0.0165 (about 1:60; skids stay at z -0.072 so landing is unchanged): tall rounded cabin and deep belly, bulbous nose with a big curved windshield with pillars and a glazed chin, cockpit doors, sliding cabin doors with two windows each and rails, transmission fairing with intake grill, engine deck, upturned exhaust, antenna and beacon, long tapered tail boom, tall swept fin, stabiliser with red tips, tail skid, tall mast with swashplate and control rods, **two-blade 14.6 m main rotor with the Bell stabiliser bar and white paddles**, two-blade tail rotor on the left of the fin, wide arched skids with cross tubes, 7-tube rocket pods on pylons, twin nose guns. Config follows the new geometry: `ROCKET.muzzleSide` 0.052 to 0.033 and `muzzleDrop` 0.022 to 0.048 (pods are lower and nearer the body), `BULLET.muzzleDrop` 0.025 to 0.04, `CAMERA.fpvEye` to [0.026, -0.03, 0], rotor blur disc 0.082 to 0.12. Compared side by side with the photo in the game; 17 flight checks pass. **Not done:** door gunners, Army markings, exact paint scheme; the model is toy-accurate in outline, not a scale replica |
| 2026-12-22 | **Realistic furniture and surfaces** (developer's request, after approving the download list: 12 Poly Haven models, 20.6 MB, plus laminate floor and beige wall textures, 1.7 MB; all CC0). Replaced with photo-scanned, PBR-textured models: sofa, coffee table, armchair, bookshelves, dining table and chairs, sideboard, single bed frame (with a code-made mattress, duvet and pillow, because the model is a bare frame; nightstands moved closer), nightstands, wardrobe, desk, side table; floors, slab tops and walls now use photo textures with normal and roughness maps (a little emissive self-light, because the house has no bounced light). Kept in Kenney's stylised look because Poly Haven has no equivalent: TV and cabinet, kitchen units, fridge, island and stools, plants. **Size work:** the scans were 201,000 triangles in total (the bed 50,000, the wardrobe 61,000, one chair 22,000): the first run drew 650,000 triangles a frame. `assets/src/decimate_realistic.py` (Blender, Decimate modifier) cuts each to 1,000 to 8,000 and packs it as one `.glb`: now about 113,000 triangles per pass, 133 draw calls, models and textures 11 MB (was 1 MB; the 8 MB budget in section 7.4 is exceeded, GitHub Pages compresses text but not images). Textures re-saved as JPEG q80 (15 MB to 5.7 MB). `Furniture` loads both sets plus the floor and wall textures (`loadSurfaces`, `surface()`); `put()` returns the placed model with `userData.size` so the collision boxes (tables keep top plus four legs) follow the real size. Looks checked in the living room, dining room, bedroom and playroom; 17 flight checks pass. **Not tried:** a real phone (225k triangles with shadows, 65 textures), the style mix (antique sofa, dark chairs next to the toy-like kitchen and mosquito), kitchen and TV in realistic style (no free matching models on Poly Haven) |
| 2026-12-22 | **Helicopter is now a UH-1 "Huey"** (developer's request), still our own Blender model: `assets/src/build_huey.py` replaces `build_heli.py` (run it the same way). Boxy rounded cabin with bulbous nose and windshield, side windows and sliding doors, roof transmission with round intake, engine cowl and exhaust, tapered tail boom with swept fin, stabiliser and tail skid, tall skids with cross tubes, 7-tube rocket pods on outriggers, twin-barrel chin gun, two-blade main rotor with the Bell stabiliser bar and paddles, two-blade tail rotor on the left. Same size, origin and node names as before (`main_rotor`, `tail_rotor`), so the game code did not change; `heli.glb` is 360 KB. Checked from three angles in the game; 17 flight checks pass |
| 2026-12-22 | **Stylised assets** (developer's choice, over realistic): Kenney Furniture Kit for the house, our own Blender model for the helicopter. Install of Blender and the Kenney download approved | Realistic assets would not fit the 8 MB budget; Kenney matches the toy look |
| 2026-12-21 | **Mosquitoes do not attack.** The helicopter cannot be hurt by them (this also settles D-F2: there are no crashes and no lives) | Developer's decision when asked what to do next for P2 |
| 2026-12-21 | Aircraft = helicopter gunship only; no future work on the airplane. Weapons are buttons: no auto-fire, rockets do not home | Developer's requests |
| 2026-12-20 | Physics owns the orientation; the camera's smoothing is time-based (`1 - exp(-k dt)`), the physics is fixed-step | Same feel at any frame rate |
| 2026-12-20 | The mouse-aim autopilot commands turns in **world** terms (heading and climb angle) and converts them into the plane's own pitch and yaw. It subtracts the turn the bank already gives, and scales pitch and yaw down together when either is past full stick | The first version (errors measured in the plane's own frame) climbed in every banked turn and orbited its targets |

---

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Flying indoors is hard and frustrating | Players crash constantly | Slow speeds, generous auto-level, mouse-aim assist, soft bumps, large rooms first; tune P1 before anything else |
| Camera clips into walls or loses the plane behind furniture | Can't see, motion sickness | Ray-cast camera pull-in, furniture fading, partial camera roll, FOV ≤ 80° |
| Mosquitoes too small to find in a 3D house | Boring searching | Draw 6× real size, glow rim, off-screen marker, spawn them near the player's room |
| Bullets pass through mosquitoes or walls at speed | Unfair misses or cheating through walls | Ray tests per step, fixed 120 Hz step |
| House download too large | Slow start | Budgets (7.4); meshopt + WebP; load the first room first |
| Asset licences | Legal trouble when hosting | CC0 only by default; every asset in `CREDITS.md` |
| Blender learning curve | P4 slips | P1–P3 need no Blender; Kenney pieces snap together on a grid |
| Full flight model is too realistic to be fun | Wasted work | Same interface, assist on by default, arcade stays as an option |

---

## 14. Environment snapshot (checked 2026-12-17)

| Tool | Status | Needed for |
|---|---|---|
| Edge 158, Chrome 159 | installed | Testing |
| Python 3.8.5 | installed | Local server |
| Three.js 0.187.0 | vendored in `web/vendor/three/` | Rendering |
| Git LFS 2.12.1 | installed | `.blend` and large texture sources (only if they grow) |
| Blender | **5.3.1 installed 2026-12-22** | Helicopter model; a house layout if needed |
| Node.js | **not installed** | Optional: `gltf-transform` compression, Playwright tests |

---

## 15. Change log

| Date | Change |
|---|---|
| 2026-12-22 | **Helicopter choice on the start and pause menus.** `HELIS` in `config.js` holds each one's model file, weapon offsets and cockpit eye (moved out of `BULLET`, `ROCKET`, `CAMERA`); setting `heli` is saved; `main.js` loads both models and `applyHeli()` shows the chosen one. Models are now `assets/models/huey.glb` and `viper.glb` (the Huey is back as it was; 2.4 MB for both). 17 flight checks pass with each; checked at 1280x800 and 812x375. **Not checked:** a real phone |
| 2026-12-22 | **AH-1Z Viper replaces the Huey.** Full model in `assets/src/viper/` (real metres, 235,000 triangles, checked against the photos by solving each photo's camera and overlaying the outline); `export_game.py` reduces it to 27,000 triangles, 5 draw calls and three materials (painted skin with one 2048 px texture, vertex-coloured parts, glass): `heli.glb` is 1.8 MB (the Huey was 0.6 MB). Config: `ROCKET.muzzleSide` 0.033 to 0.034 and `muzzleDrop` 0.048 to 0.053 (the Viper's pods), `CAMERA.fpvEye` to [0.048, -0.033, 0] (front seat), new `BULLET.flashDrop`: bullets still leave 0.04 below the centre, because from the real barrel (0.059) they would pass under a mosquito dead ahead, and only the muzzle flash is drawn at the barrel. 17 flight checks pass; 60 fps on High on the development PC (about 300,000 triangles and 169 draw calls a frame, shadows included). **Not checked:** phones |
| 2026-12-22 | **Stylised assets.** (1) *Furniture:* Kenney Furniture Kit 2.0 (CC0, 5.1 MB zip downloaded from kenney.nl, 25 glTF models = 416 KB copied to `assets/models/furniture/`). `src/furniture.js` loads them with three.js `GLTFLoader` (MIT, vendored at version 0.187.0 in `vendor/three/examples/jsm/`), re-centres each (origin = middle of its base), scales it to a wanted size and shares one material per colour (the kit paints with plain colours, no textures) so `mergeStatic` still merges them. `house.js` `put()` places a model; each piece keeps its collision boxes as hidden `block()`s (tables stay fly-under-able), and falls back to the code-built piece if a model is missing. Replaced: sofa, coffee table, TV and cabinet, bookshelves, plants, dining table and chairs, sideboard, kitchen units, sink, stove, wall cabinets, fridge, island and stools, bed, nightstands and lamps, wardrobe, desk, chair, monitor, keyboard, armchair, side table. Kept in code: walls, floors, stairs, windows, curtains, rugs, paintings, lamps, toy shelf and blocks. The loading screen has a "Loading furniture" stage. (2) *Helicopter:* Blender 5.3.1 installed with winget; `assets/src/build_huey.py` (run headless: `blender --background --python web3d/assets/src/build_huey.py -- web3d/assets/models/heli.glb`) builds a smoother gunship (egg fuselage, glass canopy, engine hump and intakes, tapered tail boom, fin, stabiliser, nav lights, skids, wings, pods with 8 rockets, three-barrel chin gun, mast) and exports `heli.glb` (268 KB). `render/heli.js` `fromModel()` spins the nodes `main_rotor` and `tail_rotor`; the code-built helicopter remains the fallback. `assets/CREDITS.md` lists every asset. (3) 17 flight checks pass (158 collision boxes), screenshots of every room and the helicopter checked, no console errors. **Not tried:** a real phone (draw calls and speed with the models), meshopt compression |
| 2026-12-21 | **Proposal brought up to date; lamps, sound, loading screen, adaptive quality.** (1) *Lamps:* `house.lamps` lists the six glowing lamps; about 55 % of mosquitoes (`MOSQUITO.lampLovers`) fly to one of the three nearest lamps on their floor in hops of up to 2.4 m (wider jitter on each retry to get round walls), circle it at 0.35 to 0.9 m for 8 to 16 s, then pick another lamp or wander. Measured over 45 s with 14 mosquitoes: lamp lovers are within 1.3 m of a lamp 40 % of the time, the others 11 %. (2) *Sound* (`src/audio.js`, Web Audio, no files, starts on Play, setting `sound`): rotor beat with spool, mosquito buzz that grows with closeness, gun, rocket, explosion, kill pop, bump thud, quieter with distance. (3) *Loading screen*: title, progress bar and stage names while the engine, house, helicopter and mosquitoes are built (`await stage(...)` in `main.js`). (4) *Adaptive quality* (`src/quality.js`, setting `quality` Auto / High / Low): Auto steps down after two 2 s windows under 42 fps: render size 2 → 1.25 → 1 with shadows off → 0.75; never goes back up. (5) `tools/flight-check.js` has 17 scenarios (new: lamps; sound events and quality levels), all pass, no console errors. **Not done, needs the developer's OK:** Kenney CC0 furniture models and a JSON layout (download), a Blender house. **Not tried:** sound on a real device (the browser pane has no audio check), quality stepping on a slow machine |
| 2026-12-21 | **Airplane replaced by a helicopter gunship** (developer's request: the plane was too fast to shoot mosquitoes; add rockets and a gun like a gunship; change the flight dynamics; remove the airplane entirely; no future changes to the airplane). **Removed:** `flight/arcade.js`, `render/plane.js`, take-off, landing, taxiing, stall, throttle, bank, the TAKE OFF button and the `FLIGHT` / `GROUND` / `BEGINNER` constants. **Added:** `flight/heli.js` (hover flight model: *beginner* = the sticks command a velocity, 1.5 m/s forward, 0.9 back and strafe, 0.8 climb, and the helicopter stops and hovers when released, turn 110 °/s; *advanced* = the cyclic tilts the body up to 17° and the tilt accelerates it, drag 1.2 /s so top speed is about 1.6 m/s and it drifts, separate collective for climb, yaw with inertia), `render/heli.js` (olive gunship with canopy, tail boom and spinning tail rotor, four-blade main rotor, skids, stub wings with two rocket pods, chin gun; collision sphere 7.5 cm), `HELI`, `ROCKET` and a new `AIM` config. **Weapons:** `gun.js` now holds the machine gun (fired along the gun's aim from a chin muzzle) and **rockets** (8 in the pods, one back every 3 s, 0.45 s between launches, accelerate from 1.5 to 7 m/s, explode on walls or near a mosquito, kill every mosquito within 0.55 m; beginner mode locks on to a mosquito within 16° of the aim and homes in); `render/shots.js` draws rockets. **Aiming:** the mouse turns the helicopter and raises or lowers the gun (-60° to +55°; right stick the same), the chase and first-person cameras look along the gun and a yellow cross marks where it points; the old aim circle is gone. **Controls:** W / S, A / D, Q / E, Space / C, left click or F = gun, right click or G = rocket; gamepad right stick, RT / LT lift, LB / RB strafe, B rocket; touch gets a spring-loaded lift lever, GUN and ROCKET buttons (and the rudder slider in advanced mode); pitch setting replaced by invert look. HUD shows speed, altitude and rockets left. Chase camera moved in (0.62 m behind, 0.2 m above). Checked in the browser pane with the new `tools/flight-check.js` (floor start, climb and hover, beginner stop, advanced drift and brake, turn rate, wall bump, camera, gun, aim assist, rocket blast, ammo limit, free spawn: all pass), no console errors, phone-size layout at 812×375. **Not tried:** a real phone, touch screen, physical gamepad, iOS |
| 2026-12-20 | Beginner flying speed lowered from 3.1 to **2.0 m/s** (`BEGINNER.speed`; the old `cruise` throttle is derived from it). The take-off roll uses its own throttle (`BEGINNER.takeoffThrottle` 0.5, about 2.3 m/s) because 2 m/s of cruise throttle would be too slow on the ground to reach the 1.6 m/s lift-off speed once ground speed is throttle × 4.6. Checked: lift-off after 0.81 s, then 2.0 m/s steady |
| 2026-12-20 | **Beginner mode: one-button take-off, constant speed, no stall; compact phone layout** (developer's request, with a phone screenshot of the hosted game showing the HUD and buttons covering a third of the screen). **Beginner:** `Controls.takeOff()` (TAKE OFF button, T, gamepad B) sets `taking`; on the ground the throttle is 0 until then, afterwards `BEGINNER.cruise` (0.55, 3.1 m/s) all the way; W/S and the throttle slider are gone, the flight model gets `assist` (no climb speed cost, `stalled` never set); take-off leaves the ground at 1.6 m/s after about 0.8 s and a climb-out boost (24°, fading over 2.2 s) holds the plane up so it does not fall straight back to the floor (autopilot and direct-key paths). After landing the throttle drops to 0 and the plane stops until the next take-off. Advanced mode is unchanged (manual throttle, stalls). `Controls.rawFlight` is a test hook that turns the assists off so the old flight checks stay meaningful. **Phone layout** (`@media (pointer: coarse), (max-height: 560px)`): HUD is one 15 px line (speed) plus score and best top right, the throttle bar only in Advanced, the status message a small pill under the button row, the button row slim, stick 112 px, FIRE 76 px, TAKE OFF 16 px in the bottom centre, fullscreen button moved under the score so it no longer covers FIRE, key-hint line hidden, menu pages compact and scrollable, safe-area insets respected, HUD and touch controls hidden while a menu is open, edge-arrow limit kept inside the screen. Checked in the browser pane at 812 × 375: take-off in 0.81 s, height 2 m, speed 2.0 to 3.1 m/s (eases to cruise), 0 stalled steps in a 4 s steep climb; screenshots of beginner and advanced layouts. **Not tried:** a real phone (the emulated size has no touch or safe areas) |
| 2026-12-20 | **No crashes; shooting and mosquitoes** (developer's request: touching the house must not end the game, no lives, add shooting). **Crashes removed:** every contact with the house is now a bump (bounce, `bumpSlow` speed loss); the crash fall, respawn, crash counter and red flash are gone (`IMPACT.crashSpeed/crashTime` deleted). A head-on hit at full speed bounces the plane back and it flies on; the "table leg" and "pendant cord" checks now assert the plane does not get through. There were never any lives in the 3D game, so there is nothing to remove there; the proposal's "lose a life" rules (6.3, 6.5, the P2 row) no longer apply. **Gun** (`src/gun.js`, `BULLET` in config): 9 shots/s, 9 m/s, 1.2 s range, each bullet step tested as a ray against the house boxes and the mosquito spheres (nearest wins, so no tunnelling); sparks on walls, an orange pop and muzzle flash. Fire with Space or left click, gamepad A / X, or an on-screen FIRE button; Auto-fire setting. Beginner mode bends the shot up to 7° toward a mosquito within 6 m of the nose line, with lead; Advanced has no assist. **Mosquitoes** (`src/mosquitoes.js`, `MOSQUITO` in config): the 3D model ported from `web/` (5 draw calls for all), hit sphere 5 cm, wander between clear waypoints on both floors (random free points, straight line must be clear of boxes), buzz wobble, keep apart, half of them dash away when the plane is within 1 m. 6 alive at the start, +1 every 25 s up to 14; a kill is replaced after 1.5 s at a free spot at least 2.5 m from the plane. **Score**: +10 per kill, best score in `localStorage` (`mosquitoPatrol3d.highScore`). HUD: score and best replace the crash count; a red ring with distance on the nearest mosquito, or an edge arrow when it is off screen. Menu: Restart starts a fresh game. Checked in the browser pane: full-speed wall hit = 1 bump, plane ends outside all boxes; dive into the floor survives; a held trigger kills a mosquito dead ahead in 1 s; bullets stop at walls; screenshot of the HUD; all earlier flight checks unchanged. **Still to do for P2:** mosquitoes attacking the plane, lives and game over, streak missiles (P5), sound. Not tried on a real phone or gamepad |
| 2026-12-20 | **Two flight modes** (developer's request), chosen on the Controls page and saved as `flightMode`; independent of the control scheme. **Beginner** (default, the earlier assisted behaviour with new limits): roll capped at 90° (`AIM.maxBank` 70 → 90°; direct keys stop rolling at 90° and wings self-level; the stick commands up to 90° of bank), pitch almost unlimited (`AIM.maxPitch` 75 → 85°, stick climb 50 → 85°), rudder automatic (yaw keys ignored in the air), steering on the ground and after landing. **Advanced**: roll, pitch and yaw are direct rate controls with no limit and no self-levelling (`Controls.updateAdvanced`); the mouse is a spring-loaded stick (`mouseStick`, recentres at 3/s); yaw from Q / E, LB / RB or a new on-screen rudder slider (`touch.yaw`, advanced only). Banked turns still turn the plane in both modes (lift is not modelled separately). Checked in the browser pane: beginner roll stops at 92° and levels itself, stick roll 90°, yaw keys change heading by 0°; advanced roll reaches 180° and stays inverted-ish after release, Q / E turns 40° with wings level, held pull-back loops over the top, mouse stick returns to centre; ground steering and take-off work in both modes with keyboard and joystick; earlier flight-check scenarios unchanged. Not tried on a real phone or gamepad |
| 2026-12-20 | **Start menu, three control schemes, first-person view, floor start** (developer's request). The game now opens on a title screen (Play / Settings / Controls; Pause shows Resume and Restart). The plane starts parked on the living-room floor with the throttle at zero and the player rolls and takes off (`spawn()` parks it; `spawnAir()` is the old mid-air start, used by the scripted checks; crashes also respawn on the floor). Control schemes (saved in `localStorage`, `src/settings.js`): **keyboard and mouse** (as before), **joystick** (gamepad through the Gamepad API, or an on-screen stick and throttle slider; the stick commands bank and climb angle, so letting go levels the plane) and **phone motion** (`DeviceOrientationEvent` with the iOS permission request, calibration, screen-rotation aware; pitch and roll from the tilt). Keys work in every scheme. Settings: camera, pull-back pitch direction (replaces `KEYS_CFG.invertPitch`), mouse and tilt sensitivity, help line. **First-person view** (key V, button, or gamepad Y): eye 4.5 cm behind and 5.8 cm above the plane's centre, so the top wing, cowl and propeller show; near plane 5 mm, fov 80°. New files: `settings.js`, `menu.js`, `motion.js`, `gamepad.js`, `touch.js`. Bug found while testing: with the mouse active, nose-up keys did nothing on the ground; fixed. Checked in the browser pane: take-off from the floor with each scheme (new scenarios in `flight-check.js`), all older scenarios unchanged, no console errors. **Not tried:** a real phone (the motion sensor and the on-screen stick on a touch screen were driven by faked values and mouse clicks), a physical gamepad, iOS |
| 2026-12-20 | **Bigger house with an upper floor and stairs** (developer's request). `src/room.js` replaced by `src/house.js`; `ROOM` config replaced by `HOUSE`. 14 × 10 m. Ground floor (2.7 m): living room and dining room (open to each other), hall with the stairs and front door, kitchen with counters, fridge and island; an interior wall with two 2.2 m archways, and a doorway between hall and kitchen. Stairs: 15 steps of 0.2 × 0.28 m along the hall's north wall, under a 4.4 × 2.0 m opening in the slab (so the plane can climb through), banister, railing round the opening upstairs. Upper floor (2.6 m): landing with armchair, bookshelf and plant; bedroom (bed, nightstands with lamp, wardrobe, rug); playroom (desk with chair, open toy shelf, toy blocks, ball); doorways between all three. Windows on every outside wall; six lamps. Furniture is built around its own origin and placed with quarter-turns; collision boxes come from each solid piece's world bounds (173 boxes), then static meshes are merged per material (`src/render/merge.js`): 1,024 → 200 draw calls, 35k triangles. Ambient ground colour lightened so ceilings are no longer brown. Flight check updated to use `house.landmarks`: new whole-house tour (90 s through both floors, up and down the stairwell: 3 laps, no crashes), ground-floor circuit (5 laps, no crashes), landing on the upper floor and taking off, and a sanity check of the boxes and the spawn point; all earlier scenarios give the same results |
| 2026-12-20 | **Landing and take-off.** Bug found first (reported by the developer: after landing the plane could not take off): each physics step in contact with the floor counted as a new bump and cut speed by 25%, so a plane rolling below stall speed with its nose pushed down ground to 0.15 m/s in a quarter of a second (19 bumps) and full throttle could not recover it. Fixes: (1) a ground mode in `flight/arcade.js` (`land`, `stepGround`, `leaveGround`; tuning in `GROUND`); `main.js` decides touch-down (`canLand`, `touchDown`) and keeps the plane supported with a ray down each step (`keepSupported`); (2) only a real knock (into-surface speed > `IMPACT.bumpMin` 0.25 m/s) costs speed, a scrape doesn't; (3) mouse aim returns to level on touch-down, so take-off is a deliberate "aim up"; HUD line shows "LANDED · W for more speed" or "LANDED · aim up (or ↓) to take off"; (4) the model sits lower so the tyres touch the surface; (5) camera arm slope limited (`CAMERA.armMinY/armMaxY`) and level heading used on the ground, because after a stall that ended on the floor the camera tried to sit under the floor and was squeezed to 4 cm from the plane. Flight check now has 12 scenarios (new: land at idle, stop and take off again; touch-and-go; land on the dining table and roll off its edge; banked touch is not a landing); all pass, camera at least 0.8 m from the plane in every one. Live check in the browser pane: landed, stopped, W then mouse up, airborne with no crash |
| 2026-12-20 | Plane made smaller twice at the developer's request: wingspan 0.35 → 0.245 → 0.1225 m, collision sphere 0.12 → 0.085 → 0.0425 m; camera distance unchanged, so the plane looks smaller on screen. Keyboard pitch inverted, flight-stick style (Down arrow = nose up; `KEYS_CFG.invertPitch`). New flight check: full speed at a 6 cm table leg and the 4 cm pendant cord; both stop the plane, so the smaller sphere does not tunnel through thin furniture. The developer has flight-dynamics bugs to report; they come next |
| 2026-12-20 | **P1 implemented** in `web3d/`: `index.html` (import map with cache busting, same scheme as `web/`), `src/main.js` (120 Hz fixed step with interpolation, start/pause overlay, pointer lock, crash and respawn, `R` reset), `src/flight/arcade.js`, `src/controls.js` (mouse-aim autopilot + direct keys), `src/camera.js` (chase camera, ray-clamped against the collision boxes, watches the wreck during a crash), `src/collision.js` (boxes in a 1 m grid; sphere and ray queries), `src/room.js` (8 × 6 × 2.7 m living room: TV wall, window with curtains, sofa, coffee table you can fly under, dining table with four chairs, pendant and floor lamps, bookshelf, plant, door; 40-odd `COL_` boxes), `src/render/plane.js` (biplane ported from `web/`, scaled to 0.35 m), `src/hud.js`, `src/debug.js`, `serve.py`, `tools/flight-check.js`. Tuning after the checks: pitch rate 115 → 140°/s, autopilot turn limit 3.4 rad/s, spawn moved to (−2.6, 1.45, 0). Measured in the browser pane: 267 draw calls, 14k triangles, no console errors. Not yet tried: a real mouse with pointer lock, Chrome, touch |
| 2026-12-17 | First draft: goals, camera, flight dynamics (arcade now, rigid body later), 3D gameplay, model sources with starter downloads, repo recommendation, milestones P0–P7 |
