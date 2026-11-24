# 8. Tuning, known issues, extending

## 8.1 Tuning cheat sheet

Change the number, re-run, feel the difference.

| I want… | Change | File:line | Current |
|---|---|---|---|
| more lives | `lives = 3` (in `_start_game`) | `game.gd:39` | 3 |
| faster/slower shooting | `FIRE_INTERVAL` | `player.gd:7` | 0.3 s |
| plane more/less responsive | `SPEED` | `player.gd:6` | 900 px/s |
| plane confined elsewhere | `BOUNDS` | `player.gd:9` | x 60–560, y 60–580 |
| bigger/smaller plane hit box | `circle.radius` | `player.gd:19` | 28 |
| faster bullets | `SPEED` | `bullet.gd:4` | 900 px/s |
| first mosquito sooner | `spawn_timer = 1.0` | `game.gd:41` | 1.0 s |
| difficulty starts harder | `1.2` in spawn formula | `game.gd:56` | 1.2 s |
| difficulty rises faster | `0.01` (interval) and `2.0` (speed) | `game.gd:56`, `:62` | 0.01 / 2.0 |
| hardest spawn rate | `0.35` | `game.gd:56` | 0.35 s |
| max mosquito speed | `400.0` | `game.gd:62` | 400 px/s |
| wobble size / frequency | `40.0` / `6.0` | `mosquito.gd:27` / `:25` | ±40 px / 6 rad/s |
| points per kill | `score += 10` | `game.gd:75` | 10 |
| mosquito hit box | `circle.radius` | `mosquito.gd:18` | 20 |

## 8.2 Known issues

Verified by reading the code. None crash the game, but they are worth fixing.

| # | Issue | Cause | Suggested fix |
|---|---|---|---|
| 1 | **Score can rise after game over.** Mosquitoes already on screen keep flying, and bullets still kill them. | `_on_mosquito_killed` (`game.gd:74-76`) has no `playing` check, unlike `_on_player_hit` (`:80`). The high score was already saved, and the message shows the older score. | Add `if not playing: return` at the top of `_on_mosquito_killed`, or freeze entities in `_game_over`. |
| 2 | Plane keeps shooting, and mosquitoes keep flying, behind the GAME OVER text. | Entities don't know the game state. | Stop firing/moving when `playing` is false (e.g. set `process_mode = PROCESS_MODE_DISABLED` on entities, or pause the tree). |
| 3 | A restart tap can instantly move the plane to the tap point. | Both `_input` handlers run for the same event (see [doc 5](05-input-and-collision.md#51-input-pipeline)). | Harmless; or call `get_viewport().set_input_as_handled()` in `game.gd:_input`. |
| 4 | One bullet can kill two overlapping mosquitoes in the same physics step. | `queue_free` is deferred (see [doc 5.3](05-input-and-collision.md#53-deletion-timing)). | Add a `_used` flag to bullets, checked in the mosquito before scoring. |
| 5 | Wasted redraws. | `player.gd:52` redraws a static shape every frame. | Delete that line (`queue_redraw()`), keep it on the mosquito where it animates. |
| 6 | The `♥` glyph might render as a box on some devices. | Depends on the default font. | Draw hearts as shapes or bundle a font. |
| 7 | Difficulty plateaus after ~2 min. | Both ramps are capped (`game.gd:56,62`). | Add waves, new enemy types, or raise the caps over time. |
| 8 | `project.godot` lost `stretch/aspect="keep"` and the landscape `orientation` when Godot 4.7 re-saved it. | Editor rewrite. | Re-add before exporting to Android (Project Settings → Display → Window → Handheld → Orientation = Landscape; Stretch → Aspect = keep). |
| 9 | Frame-rate-dependent first frame: the `_fire_timer` of a newly reset player is 0, so the plane fires on frame one of every round. | by design | None needed. |

## 8.3 Extension ideas, in suggested order

### A. Fix the game-over leak (issues 1-2)
Smallest change that fixes both:

```gdscript
# game.gd, in _game_over() after playing = false
for group in ["mosquito", "bullet"]:
	for n in get_tree().get_nodes_in_group(group):
		n.queue_free()
```

Plus guard `_on_mosquito_killed` with `if not playing: return`. The plane can keep firing; bullets despawn at the edge.

### B. Pause and app-background handling
Godot sends `NOTIFICATION_APPLICATION_PAUSED` when Android backgrounds the app. Set `get_tree().paused = true` there, and resume on tap.

### C. Sound
Add `AudioStreamPlayer` children to `Main`. Play from `_on_player_fire`, `_on_mosquito_killed`, `_on_player_hit`.

### D. Hit feedback
Brief plane flash and invulnerability after a hit (a 1 s timer in `player.gd`; check it in `game.gd:_on_player_hit` or make the mosquito ignore the plane while invulnerable). Particles (`CPUParticles2D`) on mosquito death.

### E. Mosquito variants
Introduce a `max_hp` and a `points` variable in `mosquito.gd` (default 1 and 10). `game.gd` spawns "tiger" mosquitoes with `max_hp = 3`, `points = 30` after N seconds. `_on_area_entered` decrements HP instead of dying immediately, and `killed` would pass `points`.

### F. Power-ups
New `pickup.gd` Area2D in group `"pickup"`. The player gains a branch in an `area_entered` handler (it has none now): spread shot (emit 3 `fire` signals with angles; bullets need a direction vector), shield, extra life.

### G. Scenes instead of code-built nodes
Convert each entity to a `.tscn` (see [doc 6.8](06-assets-and-rendering.md#68-replacing-placeholder-art-with-real-assets)). This lets you set collision shapes and sprites visually.

### H. Multiple rooms
Replace `_draw` in `game.gd` with a `Background` node that takes a theme (living room, kitchen, bedroom). Switch it every N points or on difficulty steps.

### I. Android export
Install JDK 17 + Android SDK, set the paths in Godot Editor Settings, create an Android export preset, enable USB debugging on the phone, then use the one-click deploy. Before that, restore the landscape orientation setting (issue 8).

## 8.4 Test checklist

Manual tests to run after changes:

- [ ] Dragging moves the plane smoothly and it stays inside its bounds
- [ ] Releasing leaves the plane in place; it keeps firing
- [ ] A bullet kills a mosquito: +10 score, both disappear
- [ ] A mosquito touching the plane: −1 life, mosquito disappears
- [ ] The third hit shows GAME OVER with the correct score and best
- [ ] Tapping restarts with lives 3, score 0, no leftover mosquitoes or bullets
- [ ] The high score survives closing and reopening the game
- [ ] Spawn rate and speed visibly increase over the first minute
- [ ] After game over the score does not change (once issue 1 is fixed)
