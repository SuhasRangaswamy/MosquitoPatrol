# 1. Architecture

## Godot concepts you need

| Concept | Meaning | Where used |
|---|---|---|
| **Node** | Basic building block. Has a position, children, and lifecycle callbacks. | everything |
| **Scene tree** | Nodes form a tree. A node's `_process(delta)` runs every frame while it's in the tree. | everything |
| **Script** | A `.gd` file attached to a node; `extends X` says which node type it is. | `scripts/*.gd` |
| **Node2D** | A node with 2D position/rotation/scale. | `game.gd` |
| **Area2D** | A node that detects overlaps with other Area2Ds (no physics response). | player, bullet, mosquito |
| **CollisionShape2D** | Gives an Area2D its hit area (circle here). | created in each `_ready` |
| **Signal** | Event emitter (observer pattern): `emit()` to fire, `connect()` to listen. | `fire`, `killed`, `hit_player` |
| **Group** | A tag on nodes. Lets code ask "is this thing a bullet?" or "give me all mosquitoes". | `"player"`, `"bullet"`, `"mosquito"` |
| **`queue_free()`** | Delete a node safely at the end of the current frame. | bullets, mosquitoes |
| **delta** | Seconds since the last frame; multiply movement by it so speed is frame-rate independent. | all `_process` |

## Node tree at runtime

```mermaid
graph TD
    Main["Main (Node2D) – game.gd<br/>draws the room background"]
    Player["Player (Area2D) – player.gd"]
    PCol["CollisionShape2D (circle r=28)"]
    Layer["CanvasLayer (HUD)"]
    L1["Label: score"]
    L2["Label: lives"]
    L3["Label: message (game over)"]
    B["Bullet (Area2D) × N – bullet.gd"]
    BCol["CollisionShape2D (circle r=7)"]
    M["Mosquito (Area2D) × N – mosquito.gd"]
    MCol["CollisionShape2D (circle r=20)"]

    Main --> Player --> PCol
    Main --> Layer
    Layer --> L1
    Layer --> L2
    Layer --> L3
    Main -.spawns at runtime.-> B --> BCol
    Main -.spawns at runtime.-> M --> MCol
```

Only `Main` exists in the `.tscn` file ([scenes/main.tscn:6](../scenes/main.tscn)). Everything else is created by code:

| Node | Created at |
|---|---|
| HUD (CanvasLayer + 3 Labels) | `game.gd:106-117` (`_build_hud`) |
| Player | `game.gd:28-30` (`_ready`) |
| Bullet | `game.gd:68-71` (`_on_player_fire`) |
| Mosquito | `game.gd:59-65` (`_spawn_mosquito`) |
| Collision shapes | each entity's `_ready` (`player.gd:15`, `bullet.gd:7`, `mosquito.gd:13`) |

## Who talks to whom

`game.gd` is the **only coordinator**. Entities never reference each other or the manager directly; they emit signals and `game.gd` reacts. (The one exception: `mosquito.gd` inspects the *groups* of whatever it touches.)

```mermaid
graph LR
    P[player.gd] -- "signal fire(pos)" --> G[game.gd]
    M[mosquito.gd] -- "signal killed" --> G
    M -- "signal hit_player" --> G
    G -- "calls player.reset(pos)" --> P
    G -- "creates + sets position/speed" --> M
    G -- "creates + sets position" --> B[bullet.gd]
    M -. "area_entered(area): reads group of other node,<br/>calls area.queue_free() on bullets" .-> B
```

### Signal wiring (all in `game.gd`)

| Signal | Declared | Connected | Handler |
|---|---|---|---|
| `Player.fire(pos)` | `player.gd:4` | `game.gd:29` | `_on_player_fire` (line 68) |
| `Mosquito.killed` | `mosquito.gd:4` | `game.gd:63` | `_on_mosquito_killed` (line 74) |
| `Mosquito.hit_player` | `mosquito.gd:5` | `game.gd:64` | `_on_player_hit` (line 79) |
| `Area2D.area_entered` (built in) | engine | `mosquito.gd:21` | `_on_area_entered` (line 33) |

```gdscript
# game.gd:28-30  — wire the player's "fire" signal to our handler
player = PlayerScript.new()
player.fire.connect(_on_player_fire)
add_child(player)
```

```gdscript
# game.gd:59-65  — each mosquito gets two signal connections at spawn time
var m := MosquitoScript.new()
m.position = Vector2(SCREEN.x + 40, randf_range(80, FLOOR_Y - 40))
m.speed = minf(400.0, 160.0 + elapsed * 2.0)
m.killed.connect(_on_mosquito_killed)
m.hit_player.connect(_on_player_hit)
add_child(m)
```

## Script-by-script responsibilities

| File | Extends | Owns |
|---|---|---|
| [game.gd](../scripts/game.gd) | Node2D | game state (`playing`, `score`, `lives`, `high_score`, `elapsed`, `spawn_timer`), spawning, HUD, game over/restart, save file, room background |
| [player.gd](../scripts/player.gd) | Area2D | pointer-following movement, auto-fire timer, plane drawing |
| [bullet.gd](../scripts/bullet.gd) | Area2D | straight-line flight, off-screen cleanup |
| [mosquito.gd](../scripts/mosquito.gd) | Area2D | wobbly flight, collision resolution, mosquito drawing |

## Why `preload` + `.new()` instead of scene files?

The scripts are loaded as constants (`game.gd:4-6`):

```gdscript
const PlayerScript := preload("res://scripts/player.gd")
const BulletScript := preload("res://scripts/bullet.gd")
const MosquitoScript := preload("res://scripts/mosquito.gd")
```

`PlayerScript.new()` creates an `Area2D` with that script attached. Its `_ready()` then adds the collision shape. This keeps the project editable without the Godot editor. The usual Godot approach is a `.tscn` per entity (drag nodes in the editor, instance with `scene.instantiate()`); migrating is a good next step once you add real sprites (see [doc 6](06-assets-and-rendering.md#replacing-placeholder-art-with-real-assets)).

## Project settings

[project.godot](../project.godot):

| Setting | Value | Effect |
|---|---|---|
| `run/main_scene` | `res://scenes/main.tscn` | what loads on start |
| `window/size/viewport_width/height` | 1280 × 720 | logical game resolution |
| `window/stretch/mode` | `canvas_items` | scale the 1280×720 world to any screen size |
| `rendering_method` | `gl_compatibility` | widest device support, good for low-end phones |

All positions in the code are in this 1280×720 logical space, regardless of the real phone resolution.
