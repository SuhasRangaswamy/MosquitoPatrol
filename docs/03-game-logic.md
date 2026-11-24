# 3. Game logic in detail

All rules live in [game.gd](../scripts/game.gd), driven by the numbers below.

## 3.1 Core state variables (`game.gd:12-17`)

| Variable | Type | Initial | Meaning |
|---|---|---|---|
| `score` | int | 0 | points this round |
| `lives` | int | 3 | remaining lives |
| `high_score` | int | loaded from disk | best score ever |
| `elapsed` | float | 0 | seconds since round start; **drives difficulty** |
| `spawn_timer` | float | 0 | seconds until next mosquito |
| `playing` | bool | false | `true` during a round |

## 3.2 Constants (`game.gd:8-10`)

```gdscript
const SCREEN := Vector2(1280, 720)   # logical resolution
const FLOOR_Y := 620.0               # y where the floor starts (mosquitoes avoid it)
const SAVE_PATH := "user://save.cfg" # per-app save file
```

`user://` is a Godot-managed writable folder (on Linux: `~/.local/share/godot/app_userdata/Mosquito Patrol/`; on Android: app-private storage).

## 3.3 Spawning (`game.gd:48-65`)

```gdscript
func _process(delta: float) -> void:
	if not playing:
		return
	elapsed += delta
	spawn_timer -= delta
	if spawn_timer <= 0.0:
		_spawn_mosquito()
		spawn_timer = maxf(0.35, 1.2 - elapsed * 0.01)
```

This is a countdown timer: when it reaches zero, spawn one mosquito and reset it to the *current* interval.

Each spawned mosquito (`game.gd:59-65`):

| Property | Formula | Result |
|---|---|---|
| x | `SCREEN.x + 40` | 1320 → just off the right edge |
| y (base) | `randf_range(80, FLOOR_Y - 40)` | uniform in 80…580 |
| speed | `minf(400, 160 + elapsed * 2)` | px/s, rises with time |

## 3.4 Difficulty ramp

Two linear ramps, both depend only on `elapsed`:

| Time (s) | Spawn interval = max(0.35, 1.2 − 0.01·t) | Mosquito speed = min(400, 160 + 2·t) | Time to cross screen (≈1380 px) |
|---:|---:|---:|---:|
| 0 | 1.20 s | 160 px/s | 8.6 s |
| 30 | 0.90 s | 220 px/s | 6.3 s |
| 60 | 0.60 s | 280 px/s | 4.9 s |
| 85 | **0.35 s (cap)** | 330 px/s | 4.2 s |
| 120 | 0.35 s | **400 px/s (cap)** | 3.5 s |
| 120+ | 0.35 s | 400 px/s | 3.5 s (plateau) |

After ~2 minutes the difficulty is constant: about 2.9 mosquitoes/s moving at 400 px/s. This plateau is the first thing to extend (see [doc 8](08-tuning-and-extending.md)).

```mermaid
xychart-beta
    title "Spawn rate and speed vs. time"
    x-axis "Seconds elapsed" [0, 20, 40, 60, 80, 100, 120, 140]
    y-axis "mosquitoes per second" 0 --> 3
    line [0.83, 1.0, 1.25, 1.67, 2.5, 2.86, 2.86, 2.86]
```

(Spawn rate = 1 / interval.)

## 3.5 Scoring (`game.gd:74-76`)

```gdscript
func _on_mosquito_killed() -> void:
	score += 10
	_update_hud()
```

Flat 10 points per kill, triggered by the `killed` signal from the mosquito. Escaped mosquitoes give nothing and cost nothing.

## 3.6 Lives and damage (`game.gd:79-85`)

```gdscript
func _on_player_hit() -> void:
	if not playing:
		return
	lives -= 1
	_update_hud()
	if lives <= 0:
		_game_over()
```

- A mosquito that touches the plane is destroyed and costs 1 life.
- There is no invulnerability window after being hit.
- The `if not playing` guard prevents lives going negative or `_game_over()` running twice if multiple mosquitoes collide in the same frame.

## 3.7 High score persistence (`game.gd:139-148`)

```gdscript
func _load_high_score() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SAVE_PATH) == OK:
		high_score = cfg.get_value("game", "high_score", 0)

func _save_high_score() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("game", "high_score", high_score)
	cfg.save(SAVE_PATH)
```

- Loaded once at startup (`game.gd:26`). If the file doesn't exist, `load` returns an error and `high_score` stays 0.
- Saved only when a game ends with a new best (`game.gd:90-92`). Quitting mid-round does not save the in-progress score.
- File format is INI-like:
  ```ini
  [game]
  high_score=240
  ```

## 3.8 HUD (`game.gd:104-134`)

| Label | Position | Alignment | Updated by |
|---|---|---|---|
| `score_label` | (24, 12) | left | `_update_hud` |
| `lives_label` | (856, 12): right-aligned to the screen edge | right | `_update_hud` |
| `message_label` | full screen, centered both ways, 56 px | center | `_game_over` / `_start_game` |

```gdscript
# game.gd:132-134
func _update_hud() -> void:
	score_label.text = "Score: %d" % score
	lives_label.text = "Lives: %s" % "♥".repeat(maxi(lives, 0))
```

Labels are children of a `CanvasLayer` (`game.gd:107`), so they stay fixed on screen and render above the game world. `_make_label` (`game.gd:120-129`) gives all labels white text with a black outline for readability on any background.

## 3.9 Round restart (`game.gd:97-101`)

```gdscript
func _input(event: InputEvent) -> void:
	if not playing and event is InputEventMouseButton:
		var button: InputEventMouseButton = event
		if button.pressed:
			_start_game()
```

Only while in GameOver, a press starts a new round. Touch input arrives here as a mouse button event because Godot's default "emulate mouse from touch" is on.

## 3.10 Difficulty milestones

- **0 s**: 1.2 s between mosquitoes, 160 px/s.
- **85 s**: spawn interval reaches its 0.35 s cap, and speed is still rising (330 px/s).
- **120 s**: speed reaches its 400 px/s cap. Nothing changes after this point.
