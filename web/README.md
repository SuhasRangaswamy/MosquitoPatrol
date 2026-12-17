# Mosquito Patrol (browser)

Browser port of the Godot game, in plain JavaScript. 3D view with Three.js (vendored copy in `vendor/three/`, no install) and a Canvas 2D fallback. No build step. Plan: [PROPOSAL.md](PROPOSAL.md).

## Run

ES modules need `http://`, not `file://`:

```powershell
python web/serve.py
```

Module files are loaded with a version stamp (see `index.html`), so a browser cannot mix old and new scripts. `serve.py` is a small server that switches caching off, so edits show up on a normal reload. `python -m http.server 8000 --directory web` also works, but the browser may keep old copies of the scripts (use Ctrl+F5).

Open `http://localhost:8000` in Edge or Chrome. Drag (mouse or touch) to move the plane; it fires on its own.

URL options: `?renderer=2d` flat version, `?quality=0|1|2` lock the 3D quality (default is automatic: it drops a step if the frame rate stays under 45 fps), `?seed=123` repeatable spawns, `?debug` hit circles, FPS and draw calls. The 3D view is the default; if WebGL2 is unavailable the game falls back to 2D by itself.

## Layout

| File | Role |
|---|---|
| `src/config.js` | All tuning constants (mirror the Godot scripts) |
| `src/game.js` | State, spawner, difficulty ramp, collisions, scoring, high score |
| `src/entities.js` | Player, Bullet, Mosquito: state only, no drawing |
| `src/render2d.js` | Canvas 2D drawing: the full flat scene, and the HUD/debug overlay used on top of 3D |
| `src/render3d/` | Three.js scene: `scene.js` camera and lights, `style.js` palette and materials, `room3d.js` (detailed room), `plane3d.js` (detailed biplane), `mosquito3d.js` (instanced), `bullets3d.js` (with tracers), `effects3d.js` (bursts, camera shake). All built from primitives |
| `src/input.js` | Pointer Events mapped to 1280×720 logical coordinates |
| `src/storage.js` | High score in `localStorage` |
| `src/render3d/missiles3d.js` | Missile model and pool, also used for the missiles hanging under the plane's wings |
| `src/fullscreen.js` | Fullscreen button (bottom-right corner) and the `F` key |
| `src/main.js` | Loading screen, canvas scaling, game loop, pause on hidden tab |

Differences from Godot: entities freeze after game over (the score no longer rises); one bullet can kill only one mosquito; and web-only gameplay additions: homing **missiles** with a blast radius that replace the gun for a few seconds after a kill streak (`MISSILE` and `STREAK` in `config.js`) and extra mosquito **flight paths** that unlock over time (`PATHS` and `PATH_PARAMS`: zigzag, loop, dart, seeker).
