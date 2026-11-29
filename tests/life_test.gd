extends Node
## Living office: reactions (jump scare, double take, high five…), greetings by affinity,
## the corridor dance, "le chef !" scatter, phone pacing, falling asleep after lunch, and the
## player's "Faire sursauter" / "Tope là". Run:
## godot --headless --path . res://tests/life_test.tscn   (exit code = failures)

var game: Node
var s: Session
var p: Character
var fails := 0
var passes := 0
var events: Dictionary = {}


func _ready() -> void:
	SaveGame.use_test_file()
	Settings.values.tutorial_done = true
	Settings.values.npc_count = 99
	SaveGame.data = SaveGame.default_data()
	Game.start_args = {"mode": "solo", "seed": 41}
	game = load("res://src/gameplay/game_scene.tscn").instantiate()
	add_child(game)
	s = game.session
	p = s.player
	s.events.enabled = false
	s.pdg_at_min = -1.0
	game.pc.set_physics_process(false)
	s.game_event_emitted.connect(func(type, d): events[type] = int(events.get(type, 0)) + 1)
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


func frames(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


## Puts a coworker somewhere, standing, facing a direction, brain idle and frozen.
func place(id: String, pos: Vector3, facing: Vector3) -> Character:
	var ch: Character = s.characters[id]
	if ch.seated_on:
		ch.stand_up()
	ch.stop()
	ch.global_position = pos
	ch.rotation.y = atan2(-facing.x, -facing.z)
	ch.face_dir = Vector3.ZERO
	ch.clear_look()
	ch.do_emote("", 0.0)
	ch.emote_until = 0.0
	var b: CoworkerBrain = s.brains.get(id)
	if b:
		b._switch("idle")
		b._greeted.clear()
		b._rush_cd = -100.0
		b._dance_cd = -100.0
	return ch


func _run() -> void:
	await wait(2.0)
	# --- every new reaction animates cleanly
	var h := Humanoid.new()
	add_child(h)
	h.build(Data.player_default.look)
	var broken := []
	var lift := 0.0
	for e in ["startle", "double_take", "facepalm", "high_five", "fist_shake", "sleep_desk", "sidestep", "nod"]:
		h.emote = e
		h.emote_t = 0.0
		for i in 30:
			h.emote_t += 0.05
			h._process(0.05)
			if e == "startle":
				lift = maxf(lift, h.position.y)
		for n in Humanoid.JOINTS:
			var r: Vector3 = (h.j[n] as Node3D).rotation
			if not (is_finite(r.x) and is_finite(r.y) and is_finite(r.z)):
				broken.append(e)
				break
	check("new reactions animate cleanly", broken.is_empty(), str(broken))
	check("jump scare leaves the ground", lift > 0.3, str(lift))
	h.queue_free()
	# freeze the AI for the scripted checks
	for b in s.brains.values():
		(b as CoworkerBrain).set_physics_process(false)
	s.boss_brain.set_physics_process(false)
	s.director.global_position = Vector3(18, 0, -11)
	if s.director.seated_on:
		s.director.stand_up()
	var ids: Array = s.brains.keys()
	var spot := Vector3(-11.5, 0, 18.8)   # aisle of the south wing
	# --- player sneaks up behind a coworker
	var v := place(ids[20], spot, Vector3(1, 0, 0))
	p.global_position = spot + Vector3(-1.0, 0, 0)
	await frames(10)
	var acts := v.get_actions(p).map(func(a): return a.id)
	check("'Faire sursauter' offered from behind", "startle" in acts, str(acts))
	var m0: int = s.economy.money("player")
	var r: Dictionary = s.request_action(p, v.ent_id(), "startle", {})
	check("startle ok", r.get("ok", false), str(r))
	check("victim jumps", v.humanoid.emote == "startle", v.humanoid.emote)
	check("jump scare pays", s.economy.money("player") > m0, "%d -> %d" % [m0, s.economy.money("player")])
	check("startle event", int(events.get("startle", 0)) == 1)
	# from the front: not possible
	var v2 := place(ids[21], spot + Vector3(0, 0, 3), Vector3(-1, 0, 0))
	p.global_position = v2.global_position + Vector3(-1.0, 0, 0)
	await frames(10)
	check("not from the front", not ("startle" in v2.get_actions(p).map(func(a): return a.id)))
	# asleep on the keyboard: from anywhere
	v2.do_emote("sleep_desk", 30.0)
	var lab: Array = v2.get_actions(p).filter(func(a): return a.id == "startle").map(func(a): return a.label)
	check("sleeper can be startled (label says so)", lab.size() == 1 and "dort" in String(lab[0]), str(lab))
	# --- high five with a friend / left hanging by an enemy
	s.relations.set_pair(v2.id, "player", 0.9)
	await wait(1.0)
	var hf0 := int(events.get("high_five", 0))
	s.request_action(p, v2.ent_id(), "high_five", {})
	check("player high five with a friend", int(events.get("high_five", 0)) == hf0 + 1 and p.humanoid.emote == "high_five")
	s.relations.set_pair(v.id, "player", -0.9)
	p.global_position = v.global_position + Vector3(-1.0, 0, 0)
	await wait(1.2)
	s.request_action(p, v.ent_id(), "high_five", {})
	check("enemy leaves you hanging", int(events.get("left_hanging", 0)) == 1)
	# --- two NPC friends meet: high five
	p.global_position = Vector3(-20, 0, 28)
	var a := place(ids[22], spot + Vector3(4, 0, 0), Vector3(1, 0, 0))
	var b2 := place(ids[23], spot + Vector3(6.2, 0, 0), Vector3(-1, 0, 0))
	s.relations.set_pair(a.id, b2.id, 0.9)
	await frames(5)
	hf0 = int(events.get("high_five", 0))
	s.brains[a.id].rng.seed = 1
	for i in 5:
		s.brains[a.id]._greeted.clear()
		s.brains[b2.id]._greeted.clear()
		for oid in s.characters:   # only these two meet (not the neighbours at their desks)
			if oid != b2.id:
				s.brains[a.id]._greeted[oid] = s.now()
		a.emote_until = 0.0
		b2.emote_until = 0.0
		s.brains[a.id]._life()
		if int(events.get("high_five", 0)) > hf0:
			break
	check("friends high five when they meet", int(events.get("high_five", 0)) > hf0)
	# enemies: dirty look
	await wait(1.5)
	a = place(ids[22], spot + Vector3(4, 0, 0), Vector3(1, 0, 0))
	b2 = place(ids[23], spot + Vector3(6.2, 0, 0), Vector3(-1, 0, 0))
	s.relations.set_pair(a.id, b2.id, -0.9)
	await frames(5)
	s.brains[a.id]._life()
	check("enemies glare at each other", a.humanoid.emote in ["fist_shake", "suspicious"], a.humanoid.emote)
	# --- corridor dance: face to face, both walking
	var c1 := place(ids[24], Vector3(-3.5, 0, 17.6), Vector3(0, 0, 1))
	var c2 := place(ids[25], Vector3(-3.5, 0, 18.5), Vector3(0, 0, -1))
	s.relations.set_pair(c1.id, c2.id, 0.0)
	c1.go_to(Vector3(-3.5, 0, 22.0))
	c2.go_to(Vector3(-3.5, 0, 14.0))
	c1.rotation.y = atan2(0.0, -1.0)
	c2.rotation.y = atan2(0.0, 1.0)
	c1.velocity = Vector3(0, 0, 1.2)
	c2.velocity = Vector3(0, 0, -1.2)
	for oid in s.characters:
		s.brains[c1.id]._greeted[oid] = s.now()
	s.brains[c1.id]._life()
	check("corridor dance", int(events.get("corridor_dance", 0)) == 1 and c1.humanoid.emote == "sidestep", str(events.get("corridor_dance", 0)))
	await wait(2.0)
	check("they walk on afterwards", c1.walk_speed > 1.0 and c2.walk_speed > 1.0, "%.2f %.2f" % [c1.walk_speed, c2.walk_speed])
	# --- "le chef !": slackers chatting scatter back to their desks
	var g1 := place(ids[26], Vector3(-12.5, 0, 24.0), Vector3(1, 0, 0))
	var g2 := place(ids[27], Vector3(-11.5, 0, 24.0), Vector3(-1, 0, 0))
	s.brains[g1.id]._switch("chat", {"friend": g2.id})
	s.brains[g2.id]._switch("chat", {"friend": g1.id})
	s.director.global_position = Vector3(-12.0, 0, 18.9)
	s.director.rotation.y = 0.0
	g1.rotation.y = atan2(0.0, 1.0)   # g1 faces -Z… towards the boss
	g1.face_dir = Vector3(0, 0, -1)
	await frames(15)
	s.brains[g1.id]._life()
	check("boss spotted", int(events.get("boss_alert", 0)) == 1)
	await wait(2.5)
	check("both rush back to work", s.brains[g1.id].state == "work" and s.brains[g2.id].state == "work",
		"%s %s" % [s.brains[g1.id].state, s.brains[g2.id].state])
	s.director.global_position = Vector3(18, 0, -11)
	# --- phone pacing
	var ph := place(ids[28], s.world.desk_of(ids[28]).seat + Vector3(0, 0, 0.2), Vector3(0, 0, -1))
	var pb: CoworkerBrain = s.brains[ph.id]
	pb._switch("phone_walk", {"until": s.now() + 2.0})
	pb._run_state(0.25)
	check("pacing on the phone", ph.humanoid.emote == "phone" and pb.state == "phone_walk")
	await wait(2.5)
	pb._run_state(0.25)
	check("back to work after the call", pb.state == "work", pb.state)
	# --- woken up by the boss
	pb.wake_up_startled()
	check("wakes up with a start", ph.humanoid.emote == "startle")
	# --- everybody free for a while: the office lives
	for bb in s.brains.values():
		(bb as CoworkerBrain).set_physics_process(true)
		(bb as CoworkerBrain)._switch("idle")
	s.boss_brain.set_physics_process(true)
	var ev0 := events.duplicate()
	Engine.time_scale = 4.0
	await wait(70.0)
	Engine.time_scale = 1.0
	var lost := []
	for c in s.characters.values():
		var ch := c as Character
		if ch.global_position.y < -0.5 or absf(ch.global_position.x) > 23.0 or ch.global_position.z < -15.0 or ch.global_position.z > 31.0:
			lost.append(ch.id)
	check("nobody fell out of the building", lost.is_empty(), str(lost))
	var social := 0
	for k in ["high_five", "corridor_dance", "boss_alert", "silly"]:
		social += int(events.get(k, 0)) - int(ev0.get(k, 0))
	check("social life happens on its own", social >= 3, str(events))
	print("LIFE RESULT passes=%d fails=%d" % [passes, fails])
	get_tree().quit(fails)
