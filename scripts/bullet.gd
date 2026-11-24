extends Area2D
## Bullet fired by the plane. Mosquitoes handle the collision; this just flies right.

const SPEED := 900.0


func _ready() -> void:
	add_to_group("bullet")
	var shape := CollisionShape2D.new()
	var circle := CircleShape2D.new()
	circle.radius = 7.0
	shape.shape = circle
	add_child(shape)


func _process(delta: float) -> void:
	position.x += SPEED * delta
	if position.x > 1340:
		queue_free()


func _draw() -> void:
	draw_circle(Vector2.ZERO, 7, Color("ffd84a"))
