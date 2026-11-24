# Mosquito Patrol – Developer Documentation

A 2D side-view mobile game: a toy airplane flies inside a cutaway room of a house and shoots mosquitoes. Built with **Godot 4.x** (GDScript), landscape 1280×720, GL Compatibility renderer.

> Line numbers in these docs refer to the code as it exists now. If you edit a script, line numbers will drift; function names stay valid.

## Reading order

| # | Document | What you learn |
|---|----------|----------------|
| 1 | [Architecture](01-architecture.md) | Files, node tree, how objects talk to each other (signals), Godot concepts used |
| 2 | [Game flow and state machines](02-game-flow-and-states.md) | Game loop, game state machine, per-entity lifecycles, sequence diagrams |
| 3 | [Game logic in detail](03-game-logic.md) | Spawning, difficulty ramp, scoring, lives, high score, with the exact numbers |
| 4 | [Entities](04-entities.md) | Walkthrough of `player.gd`, `bullet.gd`, `mosquito.gd` |
| 5 | [Input and collision](05-input-and-collision.md) | Touch/mouse handling, collision shapes, who detects whom |
| 6 | [Assets and rendering](06-assets-and-rendering.md) | Every visual is drawn in code: shapes, colors, coordinates, draw order, how to replace with real art |
| 7 | [Decision trees](07-decision-trees.md) | Every branching decision in the game as a flowchart |
| 8 | [Tuning, known issues, extending](08-tuning-and-extending.md) | Constants to tweak, known bugs, next features |

## Project layout

```
first_app/
├── project.godot          engine config (resolution, renderer, main scene)
├── scenes/
│   └── main.tscn          one node ("Main") that has game.gd attached
├── scripts/
│   ├── game.gd            game manager: state, spawner, HUD, background, save file
│   ├── player.gd          the airplane
│   ├── bullet.gd          projectile
│   └── mosquito.gd        enemy
├── docs/                  this documentation
└── .gitignore
```

There are **no image or audio assets** yet. Everything on screen is drawn by `_draw()` functions (see [doc 6](06-assets-and-rendering.md)). Almost all nodes are created at runtime in code, so the `.tscn` file contains just one node.

## 60-second summary

1. Godot loads `scenes/main.tscn` (`project.godot:18`), which runs [game.gd](../scripts/game.gd).
2. `game.gd` builds the HUD, creates the player, and starts a round (`_ready`, line 25).
3. Every frame, `game.gd` counts down a spawn timer and creates mosquitoes at the right edge (`_process`, line 48).
4. The player auto-fires bullets every 0.3 s while you drag to move (`player.gd:42`).
5. A mosquito detects overlaps. Bullet: it dies and you get 10 points. Plane: it dies and you lose a life (`mosquito.gd:33`).
6. At 0 lives the game freezes spawning, saves the high score and waits for a tap to restart (`game.gd:88`).
