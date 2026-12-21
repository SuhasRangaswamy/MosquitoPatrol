# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Mosquito Patrol: a 2D side-view mobile game (toy airplane shoots mosquitoes inside a cutaway room). Godot 4.7, GDScript, GL Compatibility renderer, landscape 1280×720 logical resolution with `canvas_items` stretch. All coordinates in code are in that 1280×720 space.

## Running

There is no build system, linter, or automated test suite. Run the game from the Godot 4.7 editor (main scene is `res://scenes/main.tscn`), or from the CLI if a Godot binary is on PATH:

```
godot --path . 
godot --headless --path . --quit   # quick parse/load check of all scripts
```

Testing is manual: see the checklist in `docs/08-tuning-and-extending.md` §8.4. The high score is persisted to `user://save.cfg`.

## Architecture

- **Everything is built in code.** `scenes/main.tscn` contains a single `Main` Node2D with `scripts/game.gd` attached. The player, bullets, mosquitoes, HUD (CanvasLayer + Labels), and every collision shape are created at runtime. Entities are instantiated via `preload("res://scripts/x.gd")` + `.new()`, not `.tscn` files, so the project stays editable without the Godot editor.
- **No assets.** All visuals are drawn in `_draw()` functions (room background in `game.gd`, sprites in each entity script). There are no images, fonts, or audio files.
- **`game.gd` is the sole coordinator.** It owns game state (`playing`, `score`, `lives`, `high_score`, `elapsed`, `spawn_timer`), the spawner and difficulty ramp, HUD, game-over/restart, and save file. Entities never reference each other or the manager; they emit signals that `game.gd` connects at creation time:
  - `player.gd` → `fire(pos)` → `game.gd` spawns a bullet
  - `mosquito.gd` → `killed` (score +10) and `hit_player` (lose a life)
- **Collision is resolved in `mosquito.gd`** (`_on_area_entered`), which checks the other Area2D's group (`"bullet"` / `"player"`) and frees the bullet itself. Groups `"player"`, `"bullet"`, `"mosquito"` are also used by `game.gd` to clear entities on restart.
- All entities are `Area2D` with circle `CollisionShape2D`s (overlap detection only, no physics bodies).

## Browser version

`web/` holds the browser port (Edge/Chrome target). Its plan is `web/PROPOSAL.md`, a living document: update its status table, decision log and environment snapshot as the work progresses.

`web3d/` holds the true-3D version in progress (a toy helicopter gunship with gun and rockets hunting mosquitoes in a house, chase camera; the airplane was removed on 2026-12-21 and is not to be changed or brought back; Three.js, plain JS, no build step, units in metres). Its plan is `web3d/PROPOSAL.md`, kept the same way. It is self-contained (own Three.js copy) and shares no live code with `web/`. Run it with `python web3d/serve.py` (port 8001); `web3d/tools/flight-check.js` runs scripted flight checks in the page.

## Docs

`docs/` holds detailed developer documentation (architecture, state machines, game logic numbers, entities, input/collision, rendering, decision trees, tuning). Start at `docs/README.md`. The docs cite `file:line` references; if you change a script, update the affected line references in `docs/` so they don't drift.

`docs/08-tuning-and-extending.md` lists tunable constants and **known issues** (e.g. score can still rise after game over; `project.godot` lost landscape orientation and `stretch/aspect="keep"` when re-saved by Godot 4.7 — restore before Android export). Check it before fixing bugs or adding features.
