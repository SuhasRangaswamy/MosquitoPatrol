# 5. Input and collision

## 5.1 Input pipeline

```mermaid
flowchart LR
    T["Finger on phone / mouse on desktop"] --> E["Godot converts touch → mouse events<br/>(default 'emulate mouse from touch')"]
    E --> I1["player.gd _input (:30)<br/>set target position"]
    E --> I2["game.gd _input (:97)<br/>restart if GameOver"]
    I1 --> M["player.gd _process (:42)<br/>move_toward target"]
```

One physical touch produces events consumed by **two** independent `_input` handlers; neither calls `set_input_as_handled()`, so both always run:

| Handler | Acts when | Does |
|---|---|---|
| `player.gd:30-39` | any press, or motion with left button held | `target = pointer + (0, -90)` |
| `game.gd:97-101` | press while `playing == false` | `_start_game()` |

Consequence: the tap that restarts the game also sets the plane's target. `reset()` (called by `_start_game`) sets `target = pos`, but depending on handler order the target may immediately be overwritten with the tap position. The plane then glides to that spot. This is harmless.

### Event types used

| Event | Fields read | Meaning |
|---|---|---|
| `InputEventMouseMotion` | `position`, `button_mask` | pointer moved; `button_mask & LEFT` ≠ 0 means held down (finger dragging) |
| `InputEventMouseButton` | `position`, `pressed` | press/release; only `pressed == true` is used |

There is no keyboard support, and no multi-touch. Extra fingers are ignored by this scheme (emulated mouse follows the first finger).

### Why explicit casts?

```gdscript
var motion: InputEventMouseMotion = event
```

`event` is typed `InputEvent`, which has no `button_mask`. Godot's parser rejects accessing child-class properties on the base type, so after the `is` check the code casts to a typed local variable. This was the cause of the earlier "Parse error".

## 5.2 Collision model

All three entities are `Area2D` nodes: they detect overlaps but never push each other. Shapes are circles:

| Entity | Radius | Defined at | Group |
|---|---:|---|---|
| Player | 28 | `player.gd:19` | `player` |
| Bullet | 7 | `bullet.gd:11` | `bullet` |
| Mosquito | 20 | `mosquito.gd:18` | `mosquito` |

### Who listens

Only the mosquito connects `area_entered` (`mosquito.gd:21`). It's the single place where collisions are interpreted.

```mermaid
flowchart TD
    A[Physics step finds two overlapping Areas] --> B{Is one a Mosquito<br/>with area_entered connected?}
    B -- no --> Z[Nothing happens:<br/>bullet–player, bullet–bullet]
    B -- yes --> C["mosquito._on_area_entered(other)"]
    C --> D{other's group?}
    D -- bullet --> E[kill mosquito, free bullet, +score]
    D -- player --> F[kill mosquito, -1 life]
    D -- mosquito or other --> G[ignore]
```

### Collision layers and masks

The code doesn't set `collision_layer` / `collision_mask`, so everything uses Godot's defaults (layer 1, mask 1). That means *every Area can detect every other Area*. That's why `_on_area_entered` filters by group. The bullet spawns 50 px ahead of the plane center, and since 28 + 7 = 35 < 50, the bullet never overlaps the plane that fired it. The player has no `area_entered` handler either way.

If the game grows (enemy bullets, pickups), assign separate layers (player, bullets, enemies) and masks in the Inspector/code. That removes the need for most group checks and avoids useless overlap checks.

### Hit geometry

```
Bullet vs mosquito:  overlap when distance(centers) < 7 + 20  = 27 px
Plane  vs mosquito:  overlap when distance(centers) < 28 + 20 = 48 px
```

Drawn sizes for reference: plane ≈ 100 × 80 px (nose +50 … tail −52, wing up to −40), mosquito ≈ 40 px body to wings. The plane's hit circle is much smaller than its sprite, which is generous to the player.

## 5.3 Deletion timing

`queue_free()` doesn't delete immediately; the node is removed at the end of the frame. So after the mosquito calls `area.queue_free()` on a bullet (`mosquito.gd:38`), that bullet could still report an overlap with a second mosquito in the same physics step. Then **both** mosquitoes die to one bullet. This is rare but possible, and it's why `_dead` guards each mosquito individually while the bullet has no equivalent flag.
