extends Area2D
## Toy airplane. Follows the finger/mouse while pressed; auto-fires to the right.

signal fire(pos: Vector2)

const SPEED := 900.0
const FIRE_INTERVAL := 0.3
const FINGER_OFFSET := Vector2(0, -90)  # keep the plane visible above the finger
const BOUNDS := Rect2(60, 60, 500, 520)  # plane stays in the left part of the room

var target := Vector2(200, 360)
var _fire_timer := 0.0


func _ready() -> void:
	add_to_group("player")
	var shape := CollisionShape2D.new()
	var circle := CircleShape2D.new()
	circle.radius = 28.0
	shape.shape = circle
	add_child(shape)


func reset(pos: Vector2) -> void:
	position = pos
	target = pos
	_fire_timer = 0.0


func _input(event: InputEvent) -> void:
	# Touches are converted to mouse events by the engine (default setting).
	if event is InputEventMouseMotion:
		var motion: InputEventMouseMotion = event
		if (motion.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
			target = motion.position + FINGER_OFFSET
	elif event is InputEventMouseButton:
		var button: InputEventMouseButton = event
		if button.pressed:
			target = button.position + FINGER_OFFSET


func _process(delta: float) -> void:
	var goal := Vector2(
		clampf(target.x, BOUNDS.position.x, BOUNDS.end.x),
		clampf(target.y, BOUNDS.position.y, BOUNDS.end.y))
	position = position.move_toward(goal, SPEED * delta)

	_fire_timer -= delta
	if _fire_timer <= 0.0:
		_fire_timer = FIRE_INTERVAL
		fire.emit(position + Vector2(50, 0))
	queue_redraw()


func _draw() -> void:
	draw_colored_polygon(PackedVector2Array([
		Vector2(50, 0), Vector2(10, -14), Vector2(-40, -14),
		Vector2(-50, -4), Vector2(-40, 14), Vector2(10, 14)]), Color("d94b4b"))  # body
	draw_colored_polygon(PackedVector2Array([
		Vector2(0, 0), Vector2(-25, -40), Vector2(-10, -40), Vector2(20, 0)]), Color("b53a3a"))  # wing
	draw_colored_polygon(PackedVector2Array([
		Vector2(-40, -14), Vector2(-52, -34), Vector2(-42, -34), Vector2(-28, -14)]), Color("b53a3a"))  # tail
	draw_circle(Vector2(25, -6), 6, Color("bfe6ff"))  # cockpit
	draw_line(Vector2(54, -14), Vector2(54, 14), Color("333333"), 4)  # propeller
