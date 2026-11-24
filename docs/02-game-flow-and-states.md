# 2. Game flow and state machines

## 2.1 Startup sequence

```mermaid
sequenceDiagram
    participant E as Godot engine
    participant G as game.gd (Main)
    participant P as player.gd
    E->>G: load scenes/main.tscn, attach script
    E->>G: _ready() (game.gd:25)
    G->>G: _load_high_score() (:26)
    G->>G: _build_hud() (:27)
    G->>P: PlayerScript.new() (:28)
    G->>P: connect fire → _on_player_fire (:29)
    G->>G: add_child(player) (:30)
    P->>P: _ready(): join "player" group, add collision circle
    G->>G: _start_game() (:31)
    G->>P: player.reset(Vector2(200, 360)) (:43)
    Note over G: playing = true → round begins
```

## 2.2 The per-frame loop

Godot calls every node's `_process(delta)` ~60 times/s, in tree order (Main, Player, then entities in spawn order). Collision callbacks happen during the physics step (60 Hz fixed rate), separate from `_process`.

```mermaid
flowchart TD
    F([Frame start]) --> I["Input events delivered<br/>(_input in player.gd and game.gd)"]
    I --> GP["game.gd _process (:48)<br/>spawn timer"]
    GP --> PP["player.gd _process (:42)<br/>move + fire timer"]
    PP --> EP["bullets / mosquitoes _process<br/>move, redraw"]
    EP --> PH["Physics step<br/>Area2D overlap detection →<br/>mosquito._on_area_entered (:33)"]
    PH --> D["Draw pass: _draw() of changed nodes<br/>(queue_redraw was called)"]
    D --> F
```

## 2.3 Game state machine

The game has exactly two states, held in one boolean, `playing` (`game.gd:17`).

```mermaid
stateDiagram-v2
    [*] --> Playing: _ready calls _start_game, game.gd 31
    Playing --> Playing: mosquito killed, score plus 10
    Playing --> Playing: plane hit with lives left, lives minus 1
    Playing --> GameOver: plane hit at 0 lives, _game_over, game.gd 84-85
    GameOver --> Playing: any mouse or touch press, game.gd 97-101
```

| State | `playing` | Spawning | HUD message | Reacts to |
|---|---|---|---|---|
| **Playing** | `true` | on (`game.gd:48-56`) | hidden | drag (move), collisions |
| **GameOver** | `false` | **off** (`game.gd:49-50` early return) | "GAME OVER … Tap to play again" | tap → restart |

### What each transition does

**→ Playing** (`_start_game`, `game.gd:34-45`)

```gdscript
func _start_game() -> void:
	for group in ["mosquito", "bullet"]:
		for n in get_tree().get_nodes_in_group(group):
			n.queue_free()              # wipe leftovers from the last round
	score = 0
	lives = 3
	elapsed = 0.0                       # difficulty resets
	spawn_timer = 1.0                   # first mosquito after 1 s
	playing = true
	player.reset(Vector2(200, 360))     # plane back to start position
	message_label.visible = false
	_update_hud()
```

**Playing → GameOver** (`_game_over`, `game.gd:88-94`)

```gdscript
func _game_over() -> void:
	playing = false
	if score > high_score:
		high_score = score
		_save_high_score()              # persist to user://save.cfg
	message_label.text = "GAME OVER\nScore: %d   Best: %d\n\nTap to play again" % [score, high_score]
	message_label.visible = true
```

## 2.4 Entity lifecycles

### Mosquito

```mermaid
stateDiagram-v2
    [*] --> Flying: spawned at x=1320 by game.gd 59-65
    Flying --> Flying: every frame move left and wobble, mosquito.gd 24-30
    Flying --> Dead: hit by bullet, emit killed and free bullet, lines 36-40
    Flying --> Dead: touches player, emit hit_player, lines 41-44
    Flying --> Escaped: x below -60, lines 28-29
    Dead --> [*]: queue_free()
    Escaped --> [*]: queue_free(), no penalty
```

The `_dead` flag (`mosquito.gd:10`, checked at `:34`) stops a mosquito from being processed twice if two overlaps are reported in the same physics step (for example two bullets hitting it simultaneously would otherwise score twice).

### Bullet

```mermaid
stateDiagram-v2
    [*] --> Flying: spawned at plane nose, player.gd 51 then game.gd 68-71
    Flying --> Flying: x increases by 900 per second, bullet.gd 17
    Flying --> Consumed: a mosquito frees it on hit, mosquito.gd 38
    Flying --> OffScreen: x above 1340, bullet.gd 18-19
    Consumed --> [*]
    OffScreen --> [*]: queue_free()
```

A bullet is destroyed by the *mosquito*, not by itself. The bullet script has no collision callback.

### Player (airplane)

```mermaid
stateDiagram-v2
    [*] --> Idle: reset, player.gd 24-27
    Idle --> Moving: press or drag sets target above pointer, lines 30-39
    Moving --> Moving: move_toward clamped target at 900 px per s, lines 43-46
    Moving --> Idle: position reaches target
    note right of Idle
        Firing is independent of movement:
        a 0.3 s timer emits "fire" the whole time (:48-51)
    end note
```

The plane never dies as an object. Getting hit only decrements `lives` in `game.gd`.

## 2.5 Sequence: one shot that kills a mosquito

```mermaid
sequenceDiagram
    participant P as Player
    participant G as Game (Main)
    participant B as Bullet
    participant M as Mosquito
    P->>G: fire(pos) (player.gd:51)
    G->>B: BulletScript.new(), add_child (game.gd:69-71)
    loop each frame
        B->>B: x += 900·delta (bullet.gd:17)
        M->>M: x -= speed·delta, y = wobble (mosquito.gd:26-27)
    end
    Note over B,M: Circles overlap (r=7 + r=20)
    M->>M: _on_area_entered(B) (mosquito.gd:33)
    M->>B: queue_free() (:38)
    M->>G: killed (:39)
    G->>G: score += 10, update HUD (game.gd:74-76)
    M->>M: queue_free() (:40)
```

## 2.6 Sequence: plane gets hit, last life

```mermaid
sequenceDiagram
    participant M as Mosquito
    participant G as Game
    participant HUD as Labels
    M->>M: area_entered(player) → _dead = true (mosquito.gd:41-42)
    M->>G: hit_player (:43)
    G->>G: _on_player_hit: lives -= 1 (game.gd:82)
    G->>HUD: _update_hud() (:83)
    alt lives <= 0
        G->>G: _game_over(): playing=false, save high score
        G->>HUD: show "GAME OVER" text
    end
    M->>M: queue_free() (:44)
```
