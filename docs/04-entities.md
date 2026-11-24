# 4. Entities

## 4.1 Player – [scripts/player.gd](../scripts/player.gd)

An `Area2D` representing the plane.

### Constants and state (`player.gd:4-12`)

```gdscript
signal fire(pos: Vector2)

const SPEED := 900.0                       # max movement speed, px/s
const FIRE_INTERVAL := 0.3                 # seconds between shots
const FINGER_OFFSET := Vector2(0, -90)     # plane hovers above the finger
const BOUNDS := Rect2(60, 60, 500, 520)    # allowed area: x 60…560, y 60…580

var target := Vector2(200, 360)            # where the plane is heading
var _fire_timer := 0.0
```

`BOUNDS` confines the plane to the left part of the room (x from 60 to 560, y from 60 to 580) so that mosquitoes always have room to approach and the plane stays above the floor (floor starts at y=620).

### Setup (`player.gd:15-21`)

```gdscript
func _ready() -> void:
	add_to_group("player")
	var shape := CollisionShape2D.new()
	var circle := CircleShape2D.new()
	circle.radius = 28.0
	shape.shape = circle
	add_child(shape)
```

- `add_to_group("player")` is how mosquitoes recognize the plane (`mosquito.gd:41`).
- Hit area is a circle of radius 28 centered on the node's origin, smaller than the drawn plane (about 100 px long), so hits feel forgiving.

### Reset (`player.gd:24-27`)

Called by `game.gd:43` at each round start. Sets position and target to the same point so the plane doesn't slide, and clears the fire timer so the first shot is immediate.

### Input (`player.gd:30-39`)

```gdscript
func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var motion: InputEventMouseMotion = event
		if (motion.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
			target = motion.position + FINGER_OFFSET
	elif event is InputEventMouseButton:
		var button: InputEventMouseButton = event
		if button.pressed:
			target = button.position + FINGER_OFFSET
```

- The plane only reacts while the button/finger is **held** (`button_mask & LEFT`) or on the **initial press**. Releasing leaves the plane hovering at the last target.
- `event.position` is already in the 1280×720 logical space thanks to `stretch/mode = canvas_items`.
- The `-90` y-offset keeps the plane visible above your thumb.

### Movement (`player.gd:42-46`)

```gdscript
var goal := Vector2(
	clampf(target.x, BOUNDS.position.x, BOUNDS.end.x),
	clampf(target.y, BOUNDS.position.y, BOUNDS.end.y))
position = position.move_toward(goal, SPEED * delta)
```

1. Clamp the raw target into `BOUNDS`.
2. Move toward it by at most `900 · delta` pixels (15 px at 60 fps). `move_toward` never overshoots.

The effect is smooth, speed-limited following rather than teleporting to the finger.

### Auto-fire (`player.gd:48-51`)

```gdscript
_fire_timer -= delta
if _fire_timer <= 0.0:
	_fire_timer = FIRE_INTERVAL
	fire.emit(position + Vector2(50, 0))
```

Fires from the plane's nose (50 px right of center) → 3.33 shots/s. The player doesn't create the bullet itself; it emits `fire` and `game.gd:68-71` instantiates it. This keeps projectile ownership in the world, not in the plane.

The plane fires continuously, even when not touching the screen, and even during GameOver (see [known issues](08-tuning-and-extending.md#known-issues)).

---

## 4.2 Bullet – [scripts/bullet.gd](../scripts/bullet.gd)

```gdscript
extends Area2D

const SPEED := 900.0

func _ready() -> void:
	add_to_group("bullet")
	# collision circle radius 7 ...

func _process(delta: float) -> void:
	position.x += SPEED * delta
	if position.x > 1340:
		queue_free()

func _draw() -> void:
	draw_circle(Vector2.ZERO, 7, Color("ffd84a"))
```

| Aspect | Value | Line |
|---|---|---|
| Direction | +x only (rightward, no aiming) | `bullet.gd:17` |
| Speed | 900 px/s (15 px/frame at 60 fps) | `bullet.gd:4` |
| Hit radius | 7 px | `bullet.gd:11` |
| Despawn | when x > 1340 (60 px past the right edge) | `bullet.gd:18-19` |
| Look | yellow disc, r=7 | `bullet.gd:23` |

Max lifetime: spawns at x ≤ 610, so it lives at most (1340−610)/900 ≈ 0.8 s. Shot spacing is 900 × 0.3 = 270 px.

**Tunneling check:** the bullet moves 15 px/frame; the combined hit distance with a mosquito is 7 + 20 = 27 px. A bullet can't skip over a mosquito unless the game drops below ~33 fps *and* the mosquito moves slowly, which is unlikely at the current speeds.

The bullet has no collision handler. The mosquito detects the overlap and frees the bullet (`mosquito.gd:38`).

---

## 4.3 Mosquito – [scripts/mosquito.gd](../scripts/mosquito.gd)

### State (`mosquito.gd:4-10`)

```gdscript
signal killed
signal hit_player

var speed := 160.0                  # set by game.gd at spawn
var _t := randf() * TAU             # wobble phase, random per mosquito
var _base_y := 0.0                  # y at spawn, center line of the wobble
var _dead := false                  # re-entrancy guard
```

`_t` starts at a random angle so mosquitoes don't wobble in sync.

### Setup (`mosquito.gd:13-21`)

Adds itself to the `"mosquito"` group (used by `_start_game` to clean up), remembers `_base_y = position.y` (set by the spawner *before* `add_child`, so it's valid here), creates a radius-20 collision circle, and connects its own `area_entered` signal.

### Movement (`mosquito.gd:24-30`)

```gdscript
func _process(delta: float) -> void:
	_t += delta * 6.0
	position.x -= speed * delta
	position.y = _base_y + sin(_t) * 40.0
	if position.x < -60:
		queue_free()
	queue_redraw()
```

| Motion | Math | Result |
|---|---|---|
| Horizontal | `x -= speed·dt` | straight leftward |
| Vertical | `base_y + 40·sin(6·t)` | ±40 px wave, period 2π/6 ≈ 1.05 s |
| Escape | `x < -60` | removed, no penalty |

Vertical range overall: base 80…580 ± 40 → about 40…620 (can brush the floor line at 620).

Mosquitoes do **not** chase the plane; they follow fixed wavy lanes. The only skill is positioning the plane.

### Collision resolution (`mosquito.gd:33-44`)

```gdscript
func _on_area_entered(area: Area2D) -> void:
	if _dead:
		return
	if area.is_in_group("bullet"):
		_dead = true
		area.queue_free()
		killed.emit()
		queue_free()
	elif area.is_in_group("player"):
		_dead = true
		hit_player.emit()
		queue_free()
```

See the decision tree in [doc 7](07-decision-trees.md#72-mosquito-collision-handler). Overlaps with other mosquitoes match neither group and are ignored.

### Drawing (`mosquito.gd:47-54`)

```gdscript
var flap := 14.0 if int(_t * 2.0) % 2 == 0 else 8.0
draw_circle(Vector2.ZERO, 12, Color("2b2b2b"))                     # body
draw_circle(Vector2(-14, 0), 7, Color("2b2b2b"))                   # head
draw_line(Vector2(-20, 3), Vector2(-32, 8), Color("2b2b2b"), 2)    # proboscis
draw_line(Vector2(0, -8), Vector2(6, -8 - flap), Color("ffffff"), 5) # wing
draw_line(Vector2(-4, 12), Vector2(-8, 24), Color("2b2b2b"), 2)    # legs
draw_line(Vector2(4, 12), Vector2(8, 24), Color("2b2b2b"), 2)
```

The wing length alternates between 14 and 8 about every 0.083 s (when `int(_t·2)` changes parity), creating a flapping animation without sprite frames. The head and proboscis are on the left because mosquitoes fly left. `queue_redraw()` at line 30 forces `_draw` to rerun each frame.
