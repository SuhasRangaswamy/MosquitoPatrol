# Mosquito Patrol

A small arcade game. You fly a toy airplane around a cosy living room and shoot the mosquitoes that buzz in from the right. Survive as long as you can and beat your best score.

**[Play it in your browser](https://suhasrangaswamy.github.io/MosquitoPatrol/)** (Edge or Chrome, no install).

**[Try the 3D version](https://suhasrangaswamy.github.io/MosquitoPatrol/3d/)**: fly a toy biplane through a two-storey house, with keyboard, gamepad or phone-tilt controls (work in progress; see `web3d/`).

![Gameplay: a red toy biplane shooting mosquitoes in a 3D living room](docs/images/gameplay.png)

## How to play

- **Move** the plane by dragging with the mouse, or with your finger on a touch screen. The plane flies 90 pixels above the pointer, so your finger never hides it.
- **Shoot** automatically. The plane's gun fires a bullet every 0.3 seconds. Kill **5 mosquitoes in a row** (a mosquito that hits you or flies off the left edge breaks the run) and the plane switches to **homing missiles** for 8 seconds. Each missile locks onto the nearest mosquito ahead and explodes on contact, taking out every mosquito in the blast. A timer bar under the score counts down, then the gun comes back and you build the run again. The yellow blocks under the score show your run. So you only have to aim by moving.
- **Score:** each mosquito you hit, with a bullet or a missile blast, is worth 10 points.
- **Lives:** you have 3 lives (the hearts at the top right). A mosquito that touches the plane costs one life. Mosquitoes that fly past you are not penalised.
- **Game over:** when the last life is gone you see your score and your best score. Click or tap to play again. The best score is saved on your device.
- **Fullscreen:** click the button in the bottom-right corner, or press `F`.
- **It gets harder:** mosquitoes appear faster and fly faster the longer you survive, and they stop flying in a simple wave. New flight paths appear as the game goes on: sharp zigzags, loop-the-loops, stop-and-go darting, and mosquitoes that steer toward your plane.

![Game over screen with the final score and best score](docs/images/game-over.png)

## Two versions

| Version | Folder | What it is |
|---|---|---|
| **Browser (3D)** | [`web/`](web/) | Plain JavaScript, no build step. A 3D view built with Three.js (a copy is included in `web/vendor/`), with a flat 2D fallback. Runs in current Microsoft Edge and Google Chrome with mouse or touch. |
| **Godot prototype** | `scripts/`, `scenes/`, `project.godot` | The original 2D version made with Godot 4.7 and GDScript. Every visual is drawn in code. |

## Run the browser version

You need Python (any recent version) to serve the files, because the game uses ES modules that browsers will not load from `file://`.

```powershell
python web/serve.py
```

Then open <http://localhost:8000> in Edge or Chrome. The game fills the window: it keeps a fixed height and widens or narrows the room to match, so only very tall or very wide windows get bars. (`web/serve.py` is a tiny server that turns caching off, so edits show up on a normal reload. `python -m http.server 8000 --directory web` also works.)

Optional URL settings:

| Setting | Effect |
|---|---|
| `?renderer=2d` | Use the flat 2D version instead of 3D. |
| `?quality=0`, `1` or `2` | Lock the 3D quality (0 full, 1 no shadows, 2 also lower resolution). By default it lowers itself if the game runs slowly. |
| `?seed=123` | Make the mosquito spawns repeatable. |
| `?debug` | Show hit circles, frame rate and draw calls. |

## Run the Godot version

Open the folder in the Godot 4.7 editor and run it (main scene `res://scenes/main.tscn`).

## More details

- [`web/README.md`](web/README.md): how the browser version is organised.
- [`web/PROPOSAL.md`](web/PROPOSAL.md): the plan and status for the browser version and its 3D visuals, including decisions and open items.
- [`docs/`](docs/README.md): developer documentation for the Godot version (architecture, game logic, tuning).
