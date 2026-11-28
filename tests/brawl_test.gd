extends Node
## Physical actions on people and things: shove, hard shove, slap, trip, forward roll (bowling),
## belly dive (tackle), aimed throw, sweeping a desk, kicking an object.
## Run: godot --headless --path . res://tests/brawl_test.tscn

var game: Node
var s: Session
var p: Character
var fails := 0
var passes := 0
var events: Array = []


func _ready() -> void:
	SaveGame.use_test_file()
	Settings.values.tutorial_done = true
	SaveGame.data = SaveGame.default_data()
	Game.start_args = {"mode": "solo", "seed": 77}
	game = load("res://src/gameplay/game_scene.tscn").instantiate()
	add_child(game)
	s = game.session
	p = s.player
	s.events.enabled = false
	s.pdg_at_min = -1.0
	game.pc.set_physics_process(false)
	s.game_event_emitted.connect(func(t, d): events.append([t, d]))
	_run()


func check(name: String, ok: bool, extra := "") -> void:
	if ok:
		passes += 1
		print("PASS ", name, " ", extra)
	else:
		fails += 1
		print("FAIL ", name, " ", extra)


func wait(t: float) -> void:
	await get_tree().create_timer(t).timeout


func park(c: Character, pos: Vector3) -> void:
	if c.seated_on:
		c.stand_up()
	if s.brains.has(c.id):
		s.brains[c.id].set_physics_process(false)
	c.stop()
	c.global_position = s.world.nav_closest(pos)
	c.velocity = Vector3.ZERO


func face(a: Character, b: Node3D) -> void:
	var d := b.global_position - a.global_position
	a.rotation.y = atan2(-d.x, -d.z)


func had(t: String) -> bool:
	for e in events:
		if e[0] == t:
			return true
	return false


## Waits until c is back on its feet.
func recover(c: Character) -> void:
	for k in 100:
		if c.kd == Character.KD.OK:
			return
		await wait(0.1)


func _run() -> void:
	await wait(4.5)   # hits are ignored for the first 4 s (props settling)
	s.director.global_position = s.world.nav_closest(Vector3(20, 0, 9))
	s.boss_brain.set_physics_process(false)
	var a: Character = s.characters[s.npc_ids()[0]]
	var spot := Vector3(5, 0, 4.9)
	var acts0 := s.acts.size()
	# --- the new actions are offered on a coworker
	park(p, spot)
	park(a, spot + Vector3(1.0, 0, 0))
	await wait(0.4)
	var ids := s.social_actions(p, a).map(func(x): return x.id)
	check("physical actions offered", "shove" in ids and "shove_hard" in ids and "slap" in ids and "trip_up" in ids, str(ids))
	# --- shove: stumbles
	face(p, a)
	s.request_action(p, a.id, "shove")
	await wait(0.1)
	check("shove makes them stumble", a.kd == Character.KD.STUMBLE or a.is_down(), "kd=%d" % a.kd)
	await recover(a)
	# --- hard shove: flies and falls
	park(a, spot + Vector3(1.0, 0, 0))
	await wait(0.3)
	var a0 := a.global_position
	s.request_action(p, a.id, "shove_hard")
	var down := false
	for k in 30:
		await wait(0.05)
		down = down or a.is_down()
	check("hard shove knocks them down", down)
	check("hard shove sends them away", a.global_position.distance_to(a0) > 0.8, "%.2f m" % a.global_position.distance_to(a0))
	await recover(a)
	# --- slap
	park(a, spot + Vector3(1.0, 0, 0))
	await wait(0.3)
	var g0: float = s.brains[a.id].mem.grievances.get(p.id, 0.0) if "grievances" in s.brains[a.id].mem else 0.0
	s.request_action(p, a.id, "slap")
	await wait(0.2)
	check("slap is recorded", s.acts.size() > acts0 and s.acts[-1].kind == "assault", str(s.acts[-1].get("kind", "")))
	await recover(a)
	# --- trip
	park(a, spot + Vector3(1.0, 0, 0))
	await wait(0.3)
	s.request_action(p, a.id, "trip_up")
	down = false
	for k in 30:
		await wait(0.05)
		down = down or a.is_down()
	check("croche-pied makes them fall", down)
	await recover(a)
	# --- forward roll into someone = strike
	park(p, spot)
	park(a, spot + Vector3(1.6, 0, 0))
	await wait(0.4)
	face(p, a)
	var p0 := p.global_position
	s.request_action(p, p.id, "roll")
	var rolled := false
	down = false
	for k in 30:
		await wait(0.04)
		rolled = rolled or p.humanoid.roll > 0.3
		down = down or a.is_down()
	check("roll animates the body", rolled)
	check("roll moves forward", p.global_position.distance_to(p0) > 1.0, "%.2f m" % p.global_position.distance_to(p0))
	check("roll bowls the coworker over", down and had("tackle"))
	await recover(a)
	await recover(p)
	# --- belly dive (tackle)
	events.clear()
	park(p, spot)
	park(a, spot + Vector3(1.4, 0, 0))
	await wait(0.4)
	face(p, a)
	s.request_action(p, p.id, "dive")
	var p_down := false
	down = false
	for k in 40:
		await wait(0.05)
		p_down = p_down or p.is_down()
		down = down or a.is_down()
	check("dive throws the player on the floor", p_down)
	check("dive tackles whoever is in the way", down and had("tackle"))
	await recover(p)
	check("player gets up quickly after a dive", p.kd == Character.KD.OK)
	await recover(a)
	# --- aimed throw
	events.clear()
	park(p, spot)
	park(a, spot + Vector3(4.0, 0, 0))
	await wait(0.5)
	face(p, a)
	var box := s.spawn_prop("duck", p.global_position + Vector3(0, 1.2, 0), "")
	await wait(0.1)
	p.pick_up(box)
	await wait(0.2)
	check("throw target found", s.throw_target(p) == a)
	s.request_action(p, p.id, "throw_held")
	for k in 40:
		await wait(0.05)
		if had("throw_hit"):
			break
	check("thrown object hits the coworker", had("throw_hit"))
	await recover(a)
	# --- sweep a desk
	var desk_prop: Prop = null
	for e in s.world.interactables:
		var pr := e as Prop
		if pr and pr.is_available() and pr.carry != "heavy" and pr.seat_height <= 0.0 and pr.global_position.y > 0.6 and pr.global_position.y < 1.3:
			var acts: Array = pr.get_actions(p).map(func(x): return x.id)
			if "sweep" in acts:
				desk_prop = pr
				break
	check("desk objects offer 'tout balancer'", desk_prop != null)
	if desk_prop:
		park(p, desk_prop.global_position)
		await wait(0.4)
		var before := {}
		for e in s.world.interactables:
			if e is Prop and (e as Prop).global_position.distance_to(desk_prop.global_position) < 1.2:
				before[e] = (e as Prop).global_position
		var r := s.request_action(p, desk_prop.ent_id(), "sweep")
		await wait(1.2)
		var moved := 0
		for e in before:
			if is_instance_valid(e) and (e as Prop).global_position.distance_to(before[e]) > 0.3:
				moved += 1
		check("sweep sends things flying", r.get("ok", false) and moved >= 1, "moved %d / %d" % [moved, before.size()])
	print("\nBRAWL TEST: %d passed, %d failed" % [passes, fails])
	get_tree().quit(fails)
