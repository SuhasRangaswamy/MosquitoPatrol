extends Node2D
## Main game: draws the house, spawns mosquitoes, tracks score/lives, HUD, game over.

const PlayerScript := preload("res://scripts/player.gd")
const BulletScript := preload("res://scripts/bullet.gd")
const MosquitoScript := preload("res://scripts/mosquito.gd")

const SCREEN := Vector2(1280, 720)
const FLOOR_Y := 620.0
const SAVE_PATH := "user://save.cfg"

var score := 0
var lives := 3
var high_score := 0
var elapsed := 0.0
var spawn_timer := 0.0
var playing := false

var player  # instance of player.gd (untyped: it has custom signal/method)
var score_label: Label
var lives_label: Label
var message_label: Label


func _ready() -> void:
	_load_high_score()
	_build_hud()
	player = PlayerScript.new()
	player.fire.connect(_on_player_fire)
	add_child(player)
	_start_game()


func _start_game() -> void:
	for group in ["mosquito", "bullet"]:
		for n in get_tree().get_nodes_in_group(group):
			n.queue_free()
	score = 0
	lives = 3
	elapsed = 0.0
	spawn_timer = 1.0
	playing = true
	player.reset(Vector2(200, 360))
	message_label.visible = false
	_update_hud()


func _process(delta: float) -> void:
	if not playing:
		return
	elapsed += delta
	spawn_timer -= delta
	if spawn_timer <= 0.0:
		_spawn_mosquito()
		# Difficulty ramp: spawn faster over time, never faster than 0.35s.
		spawn_timer = maxf(0.35, 1.2 - elapsed * 0.01)


func _spawn_mosquito() -> void:
	var m := MosquitoScript.new()
	m.position = Vector2(SCREEN.x + 40, randf_range(80, FLOOR_Y - 40))
	m.speed = minf(400.0, 160.0 + elapsed * 2.0)
	m.killed.connect(_on_mosquito_killed)
	m.hit_player.connect(_on_player_hit)
	add_child(m)


func _on_player_fire(pos: Vector2) -> void:
	var b := BulletScript.new()
	b.position = pos
	add_child(b)


func _on_mosquito_killed() -> void:
	score += 10
	_update_hud()


func _on_player_hit() -> void:
	if not playing:
		return
	lives -= 1
	_update_hud()
	if lives <= 0:
		_game_over()


func _game_over() -> void:
	playing = false
	if score > high_score:
		high_score = score
		_save_high_score()
	message_label.text = "GAME OVER\nScore: %d   Best: %d\n\nTap to play again" % [score, high_score]
	message_label.visible = true


func _input(event: InputEvent) -> void:
	if not playing and event is InputEventMouseButton:
		var button: InputEventMouseButton = event
		if button.pressed:
			_start_game()


# ---------- HUD ----------

func _build_hud() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	score_label = _make_label(Vector2(24, 12), HORIZONTAL_ALIGNMENT_LEFT)
	lives_label = _make_label(Vector2(SCREEN.x - 24 - 400, 12), HORIZONTAL_ALIGNMENT_RIGHT)
	message_label = _make_label(Vector2.ZERO, HORIZONTAL_ALIGNMENT_CENTER)
	message_label.size = SCREEN
	message_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	message_label.add_theme_font_size_override("font_size", 56)
	message_label.visible = false
	for l in [score_label, lives_label, message_label]:
		layer.add_child(l)


func _make_label(pos: Vector2, align: HorizontalAlignment) -> Label:
	var l := Label.new()
	l.position = pos
	l.size = Vector2(400, 50)
	l.horizontal_alignment = align
	l.add_theme_font_size_override("font_size", 36)
	l.add_theme_color_override("font_color", Color.WHITE)
	l.add_theme_color_override("font_outline_color", Color.BLACK)
	l.add_theme_constant_override("outline_size", 8)
	return l


func _update_hud() -> void:
	score_label.text = "Score: %d" % score
	lives_label.text = "Lives: %s" % "♥".repeat(maxi(lives, 0))


# ---------- Persistence ----------

func _load_high_score() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SAVE_PATH) == OK:
		high_score = cfg.get_value("game", "high_score", 0)


func _save_high_score() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("game", "high_score", high_score)
	cfg.save(SAVE_PATH)


# ---------- Background: a cutaway room of the house ----------

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, SCREEN), Color("e8d9b5"))                      # wall
	draw_rect(Rect2(0, FLOOR_Y, SCREEN.x, SCREEN.y - FLOOR_Y), Color("8b5a2b"))  # floor
	draw_rect(Rect2(0, FLOOR_Y - 8, SCREEN.x, 8), Color("5c3a1a"))               # skirting
	draw_rect(Rect2(820, 110, 260, 220), Color("6b4a2b"))                        # window frame
	draw_rect(Rect2(832, 122, 236, 196), Color("9fd3f0"))                        # window glass
	draw_line(Vector2(950, 122), Vector2(950, 318), Color("6b4a2b"), 8)
	draw_line(Vector2(832, 220), Vector2(1068, 220), Color("6b4a2b"), 8)
	draw_rect(Rect2(360, 120, 180, 120), Color("b04a4a"))                        # picture
	draw_rect(Rect2(370, 130, 160, 100), Color("e6c35c"))
	draw_rect(Rect2(60, 520, 300, 100), Color("4a6fa5"))                         # sofa
	draw_rect(Rect2(60, 470, 300, 60), Color("3b5987"))
