# Mosquito Patrol 3D

The true-3D version of Mosquito Patrol: fly a toy **helicopter gunship** through a two-storey house with the camera following behind it, and shoot the mosquitoes with a machine gun and rockets. (An earlier version flew a toy plane; it was too fast to shoot anything with and has been removed completely. The helicopter is the only aircraft.) The plan and its progress are in [PROPOSAL.md](PROPOSAL.md).

**Current state:** fly, shoot, score. There are no lives and no game over: touching the house only bumps the helicopter, and the score just counts up (best score is saved).

## Run it

Nothing to install beyond Python and Edge or Chrome:

```powershell
python web3d/serve.py
```

Then open http://localhost:8001/ (add `?debug` to see the collision boxes, the helicopter's collision sphere, FPS and draw calls).

## Start menu

The game opens on a title screen with the helicopter parked on the living-room floor:

- **UH-1 Huey / AH-1Z Viper** picks the helicopter (also in the pause menu). Both fly the same; the choice is saved.
- **Play** starts (or Resume after Esc). Restart (in the pause menu) parks the helicopter on the floor again with a fresh score.
- **Settings:** camera (behind the helicopter or first person), invert look, mouse and phone-tilt sensitivity, sound on/off, graphics (Auto, High, Low) and the help line. Saved in the browser (`localStorage`).
- **Controls:** pick the **flight mode** (Beginner / Advanced) and the **control scheme** (keyboard + mouse / joystick / phone motion). The page lists the keys for the choice.

The helicopter starts at rest on the floor. Climb (Space, the lift lever, or the right trigger) and it lifts off; let go and it hovers.

## Flight modes

- **Beginner** (default): the sticks command a speed. Forward is 1.5 m/s, back 0.9, strafe 0.9, climb 0.8. **Let go and the helicopter stops and hovers by itself.** Steering turns the helicopter (about 110 °/s). The machine gun bends a little toward a mosquito near the crosshair; rockets never aim for you.
- **Advanced**: real helicopter handling. The cyclic tilts the body and the tilt pushes the helicopter, so it **drifts** (top speed about 1.6 m/s) and you brake by tilting the other way; climb is a separate lift control; yaw has its own control and some inertia. No aim assist.

## Weapons

- **Machine gun** under the nose: about 9 rounds a second, bullets stop at walls and furniture. Hold the left mouse button, F, gamepad A / X or the on-screen GUN button. Nothing fires by itself: the gun shoots only while its button is held, and each rocket needs its own press (holding the button fires one).
- **Rockets** from the two wing pods: 8 rockets, one comes back every 3 seconds, at most one launch every 0.45 s. Rockets fly straight along the aim with no help. A rocket explodes on a wall or near a mosquito and **kills every mosquito within 0.55 m**. Right mouse button, G, gamepad B / ○ or the on-screen ROCKET button. The HUD shows the rockets left.
- **Aiming:** the gun and rockets are **fixed to the nose and fire straight ahead**, like a real gunship. Aim by turning the helicopter (Q / E, the left stick or the rudder) and by climbing or descending. The mouse does not aim. Bullets and rockets fly along the nose; the yellow cross shows where, and the camera looks along it.

## Control schemes

The keyboard works in every scheme.

| Key | Action |
|---|---|
| W / S (or ↑ / ↓) | Forward / back (advanced: tilt forward / back) |
| A / D | Strafe left / right (advanced: tilt sideways) |
| Q / E (or ← / →) | Turn left / right (yaw) |
| Space / C | Climb / descend |
| Mouse | Left button = gun, right button = rocket (the mouse does not aim) |
| Left click / F | Machine gun |
| Right click / G | Rocket |
| V | Change view (behind / first person) |
| R | Back to the floor |
| H | Hide the help line |
| Esc | Pause |

**Joystick:** a gamepad (standard mapping) or the on-screen stick (left), lift lever and GUN / ROCKET buttons (right), usable with fingers or the mouse. Gamepad: left stick flies (and turns in beginner mode), right stick aims, RT / LT or D-pad up / down climbs and descends, LB / RB strafe (yaw in advanced mode), A / X gun, B rocket, Y view, Back reset, Start pause. Advanced mode adds a rudder slider on screen.

**Phone motion:** hold the phone in landscape like a steering wheel: top edge away from you flies forward, toward you goes back, tilt left / right turns (advanced: tilts sideways). The spring-loaded lever climbs and descends. **Calibrate** makes your current pose neutral (Play does this too). iPhones ask for motion access when you tap Play or "Enable motion sensor"; the page must be served over HTTPS (or localhost) for browsers to give out sensor data. Phone-tilt sensitivity is in Settings.

## Bumps

Hitting furniture or a wall just bumps the helicopter: it bounces off a little. Nothing ends the game, so you can always carry on. It can rest on any flat top (floor, dining table, sofa seat).

## Sound and graphics

Sound is made in the browser (Web Audio, no files) and starts when you press Play: rotor beat, a mosquito buzz that grows as one gets close, gun, rocket, explosion, kill pop and a thud on bumps. Turn it off in Settings. **Graphics: Auto** watches the frame rate while you fly; if it stays under 42 fps for 4 seconds it lowers the render size, then turns shadows off, then lowers the size again, and never goes back up during the session. High and Low pick a level and keep it. `?debug` shows the level.

## Mosquitoes and score

Mosquitoes wander through both floors, up and down the stairwell; some dart away when the helicopter gets within a metre, and about half like to hang around the glowing lamps (they circle a lamp for 8 to 16 seconds, then move on), so check the lamps first. Each one you kill is **+10**. Killed mosquitoes are replaced after a moment, and the number grows from 6 to 14 over the first three or four minutes. A red ring marks the nearest mosquito (with its distance); when it is off screen an arrow at the screen edge points toward it.

## Code map

| File | What it does |
|---|---|
| `src/main.js` | Boot, 120 Hz fixed-step loop with interpolation, start / pause, collisions, views |
| `src/config.js` | Every tuning number (helicopter, aim, gun, rockets, mosquitoes, camera, house size) |
| `src/flight/heli.js` | The helicopter flight model (beginner velocity commands, advanced tilt and drift) |
| `src/controls.js` | Keyboard / joystick / motion → move, strafe, lift, yaw, gun aim, triggers |
| `src/menu.js`, `src/settings.js` | Start / pause menu with Settings and Controls pages; saved settings |
| `src/motion.js`, `src/gamepad.js`, `src/touch.js` | Phone tilt sensor, gamepad, on-screen stick, lift lever and buttons |
| `src/camera.js` | Chase camera that never goes through walls (the first-person view is in `main.js`) |
| `src/collision.js` | Collision boxes with sphere and ray queries |
| `src/house.js` | The code-built two-storey house: rooms, stairs, furniture, lights and their `COL_` boxes |
| `src/render/merge.js` | Merges the house's static meshes per material (fewer draw calls) |
| `src/render/heli.js` | The toy gunship model (spinning rotors, rocket pods, chin gun) |
| `src/furniture.js`, `assets/` | Loads the realistic Poly Haven furniture, the Kenney models (kitchen, TV, plants), the floor and wall photo textures and the two Blender helicopters (`assets/models/*.glb`, sources in `assets/src/`, credits in `assets/CREDITS.md`) |
| `src/audio.js`, `src/quality.js` | Synthesised sound (rotor, buzz, gun, rocket, explosion; no sound files) and the Auto graphics level (lowers the render size, then turns shadows off, if the frame rate stays under 42 fps) |
| `src/mosquitoes.js`, `src/gun.js` | Mosquito wandering / fleeing and the hit test; gun, rockets, explosions, particles |
| `src/render/mosquito.js`, `src/render/shots.js` | Instanced mosquito model, bullets, rockets and particles |
| `src/hud.js`, `src/debug.js` | HUD (speed, altitude, rockets, score, target marker) and the `?debug` view |
| `tools/flight-check.js` | Scripted checks (flight, weapons, collisions): paste into the DevTools console |
