# 7. Decision trees

Every branching decision in the game, as flowcharts. Line numbers are in the corresponding scripts.

## 7.1 Each frame in `game.gd` (`game.gd:48-56`)

```mermaid
flowchart TD
    A["_process(delta)"] --> B{playing?}
    B -- no --> R([return, do nothing])
    B -- yes --> C["elapsed += delta<br/>spawn_timer -= delta"]
    C --> D{spawn_timer <= 0?}
    D -- no --> R2([end of frame])
    D -- yes --> E["_spawn_mosquito()"]
    E --> F["spawn_timer = max(0.35, 1.2 − 0.01·elapsed)"]
    F --> R2
```

## 7.2 Mosquito collision handler

(`mosquito.gd:33-44`)

```mermaid
flowchart TD
    A["area_entered(area)"] --> B{_dead?}
    B -- yes --> X([ignore])
    B -- no --> C{"area in group 'bullet'?"}
    C -- yes --> D["_dead = true<br/>free the bullet<br/>emit killed → +10 score<br/>free self"]
    C -- no --> E{"area in group 'player'?"}
    E -- yes --> F["_dead = true<br/>emit hit_player → −1 life<br/>free self"]
    E -- no --> X
```

## 7.3 Player damage and game over

(`game.gd:79-94`)

```mermaid
flowchart TD
    A["hit_player received"] --> B{playing?}
    B -- no --> X([ignore: round already over])
    B -- yes --> C["lives -= 1<br/>update HUD"]
    C --> D{lives <= 0?}
    D -- no --> Y([keep playing])
    D -- yes --> E["playing = false"]
    E --> F{score > high_score?}
    F -- yes --> G["high_score = score<br/>save to user://save.cfg"]
    F -- no --> H
    G --> H["show GAME OVER message<br/>with score and best"]
```

## 7.4 Player input

(`player.gd:30-39`)

```mermaid
flowchart TD
    A["_input(event)"] --> B{event type?}
    B -- MouseMotion --> C{"left button held?<br/>(button_mask & LEFT)"}
    C -- yes --> T["target = event.position + (0, −90)"]
    C -- no --> X([ignore: hovering, not dragging])
    B -- MouseButton --> D{pressed?}
    D -- yes --> T
    D -- no --> X2([ignore: release])
    B -- other --> X3([ignore])
```

## 7.5 Player movement each frame

(`player.gd:42-46`)

```mermaid
flowchart TD
    A["_process"] --> B["goal = clamp(target) into BOUNDS<br/>x: 60..560, y: 60..580"]
    B --> C{"distance to goal <= 900·delta?"}
    C -- yes --> D["position = goal (arrive)"]
    C -- no --> E["position += 900·delta toward goal"]
    D --> F
    E --> F["fire timer logic (7.6)"]
```

## 7.6 Auto-fire

(`player.gd:48-51`)

```mermaid
flowchart TD
    A["_fire_timer -= delta"] --> B{timer <= 0?}
    B -- no --> X([no shot])
    B -- yes --> C["timer = 0.3"]
    C --> D["emit fire(position + (50, 0))"]
    D --> E["game.gd spawns Bullet at that point"]
```

## 7.7 Bullet and mosquito lifetime checks

```mermaid
flowchart LR
    subgraph BUL["Bullet each frame, bullet.gd:16-19"]
    B1["x += 900·dt"] --> B2{x > 1340?}
    B2 -- yes --> B3[queue_free]
    B2 -- no --> B4[continue]
    end
    subgraph MOS["Mosquito each frame, mosquito.gd:24-30"]
    M1["x −= speed·dt<br/>y = base + 40·sin(t)"] --> M2{x < −60?}
    M2 -- yes --> M3["queue_free (escaped)"]
    M2 -- no --> M4[continue]
    end
```

## 7.8 Restart input

(`game.gd:97-101`)

```mermaid
flowchart TD
    A["_input(event)"] --> B{playing?}
    B -- yes --> X([ignore: handled by player.gd])
    B -- no --> C{"is a mouse/touch button event?"}
    C -- no --> X2([ignore])
    C -- yes --> D{pressed?}
    D -- no --> X3([ignore release])
    D -- yes --> E["_start_game(): clear entities,<br/>reset score/lives/time, hide message"]
```

## 7.9 High score load at startup

(`game.gd:139-142`)

```mermaid
flowchart TD
    A["_ready → _load_high_score()"] --> B{"save.cfg loads OK?"}
    B -- yes --> C["high_score = value in [game] high_score (default 0)"]
    B -- no --> D["high_score stays 0<br/>(first launch)"]
```

## 7.10 Overall game decision map (combined)

```mermaid
flowchart TD
    S([App start]) --> L[Load high score]
    L --> ST["_start_game: lives 3, score 0"]
    ST --> LOOP{{"Each frame while playing"}}
    LOOP --> SP{Spawn timer elapsed?}
    SP -- yes --> NM[New mosquito<br/>speed and rate from elapsed time]
    SP -- no --> MV
    NM --> MV[Move plane toward finger, fire every 0.3s,<br/>move bullets and mosquitoes]
    MV --> COL{Overlap?}
    COL -- "bullet + mosquito" --> SC[+10 score]
    COL -- "plane + mosquito" --> LF[−1 life]
    COL -- none --> LOOP
    SC --> LOOP
    LF --> DEAD{lives = 0?}
    DEAD -- no --> LOOP
    DEAD -- yes --> GO["Game over:<br/>save best score if higher"]
    GO --> TAP{Tap?}
    TAP -- yes --> ST
    TAP -- no --> GO
```
