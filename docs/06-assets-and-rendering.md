# 6. Assets and rendering

## 6.1 Current state: zero external assets

There are no images, sounds, or fonts in the project. Every visual is a procedural drawing in a `_draw()` function using Godot's canvas API:

| Call | Draws |
|---|---|
| `draw_rect(Rect2, Color)` | filled rectangle |
| `draw_circle(center, radius, Color)` | filled circle |
| `draw_line(from, to, Color, width)` | line segment |
| `draw_colored_polygon(points, Color)` | filled polygon |

`_draw()` is called by the engine when a node first appears and again whenever `queue_redraw()` is called. Coordinates are **local to the node** (the origin is the node's `position`), with +x right and +y **down**.

## 6.2 Draw order (z-order)

Godot draws a parent first, then its children in tree order; later siblings are on top.

```
1. Main._draw()          room background (everything below paints over it)
2. Player                (child #1, added in _ready)
3. CanvasLayer (HUD)     separate layer, always above the world
4. Bullets / Mosquitoes  added later → drawn over the player
```

A mosquito overlapping the plane draws in front of it. The HUD layer (`game.gd:107`) draws above all.

## 6.3 Color palette

| Name | Hex | Used for | Line |
|---|---|---|---|
| Wall | `#e8d9b5` | background | `game.gd:154` |
| Floor | `#8b5a2b` | floor | `game.gd:155` |
| Skirting | `#5c3a1a` | floor edge | `game.gd:156` |
| Window frame / bars | `#6b4a2b` | window | `game.gd:157,159,160` |
| Window glass | `#9fd3f0` | window | `game.gd:158` |
| Picture frame / art | `#b04a4a`, `#e6c35c` | wall picture | `game.gd:161-162` |
| Sofa | `#4a6fa5`, `#3b5987` | sofa | `game.gd:163-164` |
| Plane body | `#d94b4b` | plane | `player.gd:58` |
| Plane wing/tail | `#b53a3a` | plane | `player.gd:60,62` |
| Cockpit | `#bfe6ff` | plane | `player.gd:63` |
| Propeller | `#333333` | plane | `player.gd:64` |
| Bullet | `#ffd84a` | bullet | `bullet.gd:23` |
| Mosquito body/legs | `#2b2b2b` | mosquito | `mosquito.gd:49-51,53-54` |
| Mosquito wing | `#ffffff` | mosquito | `mosquito.gd:52` |

## 6.4 The room (`game.gd:153-164`)

Drawn once (the game node never calls `queue_redraw`), so it costs nothing per frame.

```gdscript
func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, SCREEN), Color("e8d9b5"))                      # wall
	draw_rect(Rect2(0, FLOOR_Y, SCREEN.x, SCREEN.y - FLOOR_Y), Color("8b5a2b"))  # floor
	draw_rect(Rect2(0, FLOOR_Y - 8, SCREEN.x, 8), Color("5c3a1a"))               # skirting
	draw_rect(Rect2(820, 110, 260, 220), Color("6b4a2b"))                        # window frame
	draw_rect(Rect2(832, 122, 236, 196), Color("9fd3f0"))                        # window glass
	...
```

Layout (x → right, y ↓, 1280 × 720):

```
y=0    ┌──────────────────────────────────────────────────────────┐
       │  wall                                                    │
 110   │            ┌───picture───┐      ┌──── window ────┐       │
       │            │ 360,120     │      │ 820,110 260×220│       │
 330   │            └─180×120─────┘      └────────────────┘       │
 470   │ ┌──sofa back 60,470 300×60                               │
 520   │ └──sofa seat 60,520 300×100                              │
 612   │══════════════ skirting (8 px) ═══════════════════════════│
 620   │  floor                                                   │
 720   └──────────────────────────────────────────────────────────┘
        x=0                                                x=1280
```

The decorations are purely visual, with no collision and no effect on gameplay. Mosquito spawn y is limited to 80…580 (`game.gd:61`) so they don't spawn inside the floor.

## 6.5 The plane (`player.gd:55-64`)

Origin = plane center; the nose points to +x.

| Part | Shape | Points / center | Color |
|---|---|---|---|
| Body | polygon | (50,0) (10,−14) (−40,−14) (−50,−4) (−40,14) (10,14) | `#d94b4b` |
| Wing | polygon | (0,0) (−25,−40) (−10,−40) (20,0) | `#b53a3a` |
| Tail | polygon | (−40,−14) (−52,−34) (−42,−34) (−28,−14) | `#b53a3a` |
| Cockpit | circle r=6 | (25,−6) | `#bfe6ff` |
| Propeller | line, width 4 | (54,−14) → (54,14) | `#333333` |

The plane's `queue_redraw()` runs every frame (`player.gd:52`) even though its drawing never changes. This is unnecessary (a wasted redraw) but harmless; remove it for a small saving.

## 6.6 Bullets and mosquitoes

- Bullet: one yellow circle, r=7 (`bullet.gd:22-23`). The bullet never calls `queue_redraw`, so it draws once and the engine moves the cached drawing.
- Mosquito: animated; see the table in [doc 4](04-entities.md#drawing-mosquitogd47-54).

## 6.7 HUD fonts

No custom font. Labels use Godot's default theme font, with sizes overridden in code (`game.gd:114,125`): 36 px for score/lives, 56 px for the game-over message. The text outline (`game.gd:127-128`) is a black 8 px stroke.

The heart `♥` in the lives label (`game.gd:134`) depends on the default font containing that glyph. If it renders as a box on some Android devices, replace it with a drawn heart icon or a bundled font.

## 6.8 Replacing placeholder art with real assets

Recommended order, easiest first:

1. **Background**: add `assets/sprites/room.png` (1280×720). Replace the `_draw` body of `game.gd` with a `Sprite2D`, or draw it with `draw_texture`.
2. **Entities**: for each entity, convert to a scene (`player.tscn`, etc.) with this structure:
   ```
   Player (Area2D, script player.gd)
   ├── Sprite2D (texture = plane.png)
   └── CollisionShape2D (CircleShape2D r=28)
   ```
   Then remove the `_draw` function and the collision setup code in `_ready`, and in `game.gd` replace `PlayerScript.new()` with `preload("res://scenes/player.tscn").instantiate()`.
3. **Animation**: for mosquito wings use `AnimatedSprite2D` with 2-3 frames instead of the `flap` math.
4. **Audio** (`AudioStreamPlayer` nodes): shoot sound (on `fire`), splat (in `_on_mosquito_killed`), hit (in `_on_player_hit`), looping music in `Main`.
5. **Sprite sources**: kenney.nl, opengameart.org, itch.io (check licenses). Put files under `assets/sprites/`, `assets/audio/`, and `assets/fonts/`.

Suggested sprite sizes, which match the current hit boxes: plane ≈ 100×60, mosquito ≈ 48×48, bullet ≈ 16×16, room 1280×720.
