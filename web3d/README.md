# Mosquito Patrol 3D (in progress)

The true-3D version of Mosquito Patrol: fly the toy plane through a house with the camera following behind it. The plan and its progress are in [PROPOSAL.md](PROPOSAL.md).

**Current state: milestone P1, flight test.** Fly through a two-storey house without crashing. There are no mosquitoes yet; they come in P2.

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

Take-off: the plane starts at rest. Add throttle (W, the slider, or the right trigger), and once it is rolling faster than 1.6 m/s pull up.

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

Hitting furniture slowly bounces the plane off; hitting anything at 2.2 m/s or more is a crash, and the plane starts again after a moment.

**Landing:** come down gently, wings roughly level and nose not diving, onto any flat top: the floor, the dining table, the sofa seat. The plane rolls on its wheels; throttle (W / S) sets its speed and the mouse or A / D steer. To take off, get to 1.6 m/s (W) and aim up, or hold ↓. Rolling off the edge of a table drops it back into flight.

## Code map

| File | What it does |
|---|---|
| `src/main.js` | Boot, 120 Hz fixed-step loop with interpolation, start / pause, crash and respawn |
| `src/config.js` | Every tuning number (flight, mouse-aim, camera, impacts, landing, house size) |
| `src/flight/arcade.js` | Stage 1 arcade flight model |
| `src/controls.js` | Keyboard / joystick / motion → pitch, roll, yaw, throttle (mouse-aim and stick autopilots) |
| `src/menu.js`, `src/settings.js` | Start / pause menu with Settings and Controls pages; saved settings |
| `src/motion.js`, `src/gamepad.js`, `src/touch.js` | Phone tilt sensor, gamepad, on-screen stick and slider |
| `src/camera.js` | Chase camera that never goes through walls (the first-person view is in `main.js`) |
| `src/collision.js` | Collision boxes with sphere and ray queries |
| `src/house.js` | The code-built two-storey house: rooms, stairs, furniture, lights and their `COL_` boxes |
| `src/render/merge.js` | Merges the house's static meshes per material (fewer draw calls) |
| `src/render/plane.js` | The toy biplane model |
| `src/hud.js`, `src/debug.js` | HUD and the `?debug` view |
| `tools/flight-check.js` | Scripted flight checks: paste into the DevTools console |
