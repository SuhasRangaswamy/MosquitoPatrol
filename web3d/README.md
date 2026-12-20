# Mosquito Patrol 3D (in progress)

The true-3D version of Mosquito Patrol: fly the toy plane through a house with the camera following behind it. The plan and its progress are in [PROPOSAL.md](PROPOSAL.md).

**Current state: milestones P1 (flight) and the first part of P2 (shooting).** Fly through a two-storey house and shoot the mosquitoes. There are no lives and no game over yet: touching the house only bumps the plane, and the score just counts up (best score is saved).

The house is 14 × 10 m. Downstairs: living room, dining room, kitchen and the hall with the stairs. Upstairs: a landing round the stairwell, a bedroom and a playroom. Fly up through the opening above the stairs to reach the upper floor.

## Run it

Nothing to install beyond Python and Edge or Chrome:

```powershell
python web3d/serve.py
```

Then open http://localhost:8001/ (add `?debug` to see the collision boxes, the plane's collision sphere, FPS and draw calls).

## Start menu

The game opens on a title screen with the plane parked on the living-room floor:

- **Play** starts the game (Enter or a gamepad's A / Start also work). **Resume** and **Restart on the floor** appear when you pause with Esc.
- **Settings:** camera (behind the plane or first person), pitch direction (pull back = nose up), mouse and phone-tilt sensitivity, and the help line. Saved in the browser (`localStorage`).
- **Controls:** pick how you fly. The choice is saved; a touch-only device defaults to Joystick.

Take-off: the plane starts at rest. In Beginner mode press TAKE OFF. In Advanced mode add throttle (W, the slider, or the right trigger), and once it is rolling faster than 1.6 m/s pull up.

On a phone, hold it in landscape: the screen shows only a one-line speed readout, the score, a slim button row and the controls in the corners; the key-hint line is hidden.

## Flight modes

Pick one on the Controls page (it works with every control type below; you can switch while paused).

- **Beginner** (default): assisted. **One button takes off** (TAKE OFF on screen, **T** on the keyboard, **B** on a gamepad): the plane rolls, lifts off and climbs out by itself. It flies at **one constant speed**, 2 m/s (there is no throttle; `BEGINNER.speed` in `src/config.js`) and **never stalls**; after landing it stops and waits for the next take-off. Roll is limited to 90° (wings straight up and down, never inverted) and the wings level themselves when you let go. Pitch is free up to almost vertical. The rudder is automatic: banking turns the plane and the autopilot coordinates it, so there is no yaw control. On the ground (or after landing) you steer with the mouse, A / D or the stick.
- **Advanced**: full manual control of roll, pitch and yaw as three separate controls. No limits, no self-levelling, no assistance: you can loop, barrel-roll and fly inverted, and the plane keeps whatever attitude you leave it in. Yaw is Q / E, LB / RB or the on-screen rudder slider. The mouse becomes a spring-loaded stick (left / right roll, down pulls the nose up). On the ground, roll and yaw steer, and pulling back takes off.

## Controls

**V** (or the View button, or Y on a gamepad) switches between the chase camera and the first-person cockpit view. R (or Reset, or Back) parks the plane on the floor again. F is fullscreen.

### Keyboard & mouse

| Input | Action |
|---|---|
| Mouse | Steer: the plane flies toward the white circle. The yellow cross is where the nose points |
| W / S | Throttle up / down |
| A / D or ← / → | Roll (switches to direct keyboard flying until the mouse moves again) |
| ↓ / ↑ | Pull back (↓) = nose up, like a flight stick; untick "Pull back = nose up" in Settings to flip it |
| Q / E | Rudder |
| H | Hide or show the help line |
| Esc | Pause |

Play locks the mouse pointer to the game (Esc releases it). Where the browser doesn't allow that, plain mouse movement still steers.

### Joystick

A gamepad (standard mapping) or the on-screen stick (left) and throttle slider (right), usable with fingers or the mouse. The stick sets a bank angle and a climb angle; let go and the plane flies level. Gamepad: left stick flies, RT / LT or D-pad up / down is throttle, LB / RB rudder, Y view, Back reset, Start pause.

### Phone motion

Hold the phone in landscape like a steering wheel: tilt left / right to bank, tilt the top edge toward you to climb. The throttle is the slider. **Calibrate** makes your current pose neutral (Play does this too). iPhones ask for motion access when you tap Play or "Enable motion sensor"; the page must be served over HTTPS (or localhost) for browsers to give out sensor data. Phone-tilt sensitivity is in Settings.

The keyboard keys work in every scheme and win while held.

Hitting furniture or a wall just bumps the plane: it bounces off and loses some speed. Nothing ends the game, so you can always carry on.

## Shooting

Hold **Space** or the **left mouse button** (gamepad **A** / **X**, or the on-screen **FIRE** button) to fire; the gun shoots about 9 rounds a second along the plane's nose (the yellow cross). Bullets stop at walls and furniture. Settings has an **Auto-fire** switch (on by default on touch-only devices).

Mosquitoes wander through both floors, up and down the stairwell; some dart away when the plane gets within a metre. Each one you hit is **+10**. Killed mosquitoes are replaced after a moment, and the number grows from 6 to 14 over the first three or four minutes. A red ring marks the nearest mosquito (with its distance); when it is off screen an arrow at the screen edge points toward it.

Beginner mode bends your bullets slightly toward a mosquito that is close to the nose line; Advanced mode has no aim assist.

**Landing:** come down gently, wings roughly level and nose not diving, onto any flat top: the floor, the dining table, the sofa seat. The plane rolls on its wheels; throttle (W / S) sets its speed and the mouse or A / D steer. To take off, get to 1.6 m/s (W) and aim up, or hold ↓. Rolling off the edge of a table drops it back into flight.

## Code map

| File | What it does |
|---|---|
| `src/main.js` | Boot, 120 Hz fixed-step loop with interpolation, start / pause, crash and respawn |
| `src/config.js` | Every tuning number (flight, mouse-aim, camera, impacts, landing, house size) |
| `src/flight/arcade.js` | Stage 1 arcade flight model |
| `src/controls.js` | Keyboard / joystick / motion, in beginner (autopilot, limits) or advanced (direct) mode → pitch, roll, yaw, throttle |
| `src/menu.js`, `src/settings.js` | Start / pause menu with Settings and Controls pages; saved settings |
| `src/motion.js`, `src/gamepad.js`, `src/touch.js` | Phone tilt sensor, gamepad, on-screen stick and slider |
| `src/camera.js` | Chase camera that never goes through walls (the first-person view is in `main.js`) |
| `src/collision.js` | Collision boxes with sphere and ray queries |
| `src/house.js` | The code-built two-storey house: rooms, stairs, furniture, lights and their `COL_` boxes |
| `src/render/merge.js` | Merges the house's static meshes per material (fewer draw calls) |
| `src/render/plane.js` | The toy biplane model |
| `src/mosquitoes.js`, `src/gun.js` | Mosquito wandering / fleeing and the hit test; bullets, sparks, kills |
| `src/render/mosquito.js`, `src/render/shots.js` | Instanced mosquito model, bullets and particles |
| `src/hud.js`, `src/debug.js` | HUD (score, target marker) and the `?debug` view |
| `tools/flight-check.js` | Scripted flight checks: paste into the DevTools console |
