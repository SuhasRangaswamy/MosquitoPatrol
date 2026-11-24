extends Area2D
## Mosquito: flies left with a wobble. Dies to bullets, costs a life on touching the plane.

signal killed
signal hit_player

var speed := 160.0
var _t := randf() * TAU
var _base_y := 0.0
var _dead := false


func _ready() -> void:
	add_to_group("mosquito")
	_base_y = position.y
	var shape := CollisionShape2D.new()
	var circle := CircleShape2D.new()
	circle.radius = 20.0
	shape.shape = circle
	add_child(shape)
	area_entered.connect(_on_area_entered)


func _process(delta: float) -> void:
	_t += delta * 6.0
	position.x -= speed * delta
	position.y = _base_y + sin(_t) * 40.0
	if position.x < -60:
		queue_free()  # escaped; no penalty in the MVP
	queue_redraw()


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


func _draw() -> void:
	var flap := 14.0 if int(_t * 2.0) % 2 == 0 else 8.0
	draw_circle(Vector2.ZERO, 12, Color("2b2b2b"))                      # body
	draw_circle(Vector2(-14, 0), 7, Color("2b2b2b"))                    # head
	draw_line(Vector2(-20, 3), Vector2(-32, 8), Color("2b2b2b"), 2)     # proboscis
	draw_line(Vector2(0, -8), Vector2(6, -8 - flap), Color("ffffff"), 5)  # wing
	draw_line(Vector2(-4, 12), Vector2(-8, 24), Color("2b2b2b"), 2)     # legs
	draw_line(Vector2(4, 12), Vector2(8, 24), Color("2b2b2b"), 2)
