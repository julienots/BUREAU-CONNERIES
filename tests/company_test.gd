extends Node
## The big company (south wing, 55 coworkers, departments, cantine) and the silly dances
## (player action, coworkers' whims, contagion, flash mob, the boss's reaction). Run:
## godot --headless --path . res://tests/company_test.tscn   (exit code = failures)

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
	Game.start_args = {"mode": "solo", "seed": 21}
	game = load("res://src/gameplay/game_scene.tscn").instantiate()
	add_child(game)
	s = game.session
	p = s.player
	s.events.enabled = false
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


func _run() -> void:
	await wait(2.0)
	var w: OfficeWorld = s.world
	# --- the building
	check("south wing rooms", w.rooms.has("plateau_sud") and w.rooms.has("cantine"))
	var desks := w.desks.filter(func(d): return int(d.index) != 99)
	check("72 desks (24 open space + 48 south wing)", desks.size() == 72, str(desks.size()))
	var staff := Data.coworkers.filter(func(c): return c.has("dept"))
	check("everybody spawned (55 coworkers)", s.brains.size() == Data.coworkers.size(), str(s.brains.size()))
	var bad_desk := []
	var unreachable := []
	var map := w.get_world_3d().navigation_map
	var break_p := w.nav_closest(w.zone_center("break"))
	for c in staff:
		var d := w.desk_of(c.id)
		if d.is_empty() or w.zone_at(d.pos) != "plateau_sud" or (s.characters[c.id] as Character).dept != c.dept:
			bad_desk.append(c.id)
			continue
		var from := w.nav_closest(d.seat + d.facing * -0.6)
		var path := NavigationServer3D.map_get_path(map, from, break_p, true)
		if path.is_empty() or path[path.size() - 1].distance_to(break_p) > 0.8:
			unreachable.append(c.id)
	check("staff sit in the south wing, in their department", bad_desk.is_empty(), str(bad_desk))
	check("break room reachable from every south desk", unreachable.is_empty(), str(unreachable))
	var cant := w.nav_closest(w.zone_center("cantine"))
	check("cantine on the nav mesh", cant.distance_to(w.zone_center("cantine")) < 1.0, str(cant))
	check("cantine: coffee + lunch spots", w.poi.get("lunch_spot", []).size() >= 20 and w.poi.coffee.any(func(q): return q.zone == "cantine"))
	check("boss patrols the south wing", w.poi.patrol.any(func(q): return q.zone == "plateau_sud"))
	# --- departments: Synergie meeting = team only, staff eat at the cantine
	var sid: String = staff[0].id
	var sb: CoworkerBrain = s.brains[sid]
	sb.on_meeting_started()
	check("staff skip the team meeting", sb.state != "meeting", sb.state)
	sb._switch("lunch")
	sb._run_state(0.25)
	var spot: Array = w.poi.lunch_spot.filter(func(q): return q.taken_by == sid)
	check("staff lunch at the cantine", spot.size() == 1, "%s %s" % [sb.state, sb.data])
	sb._switch("idle")
	# --- every silly dance animates without breaking the rig
	var h := Humanoid.new()
	add_child(h)
	h.build(Data.player_default.look)
	var broken := []
	for e in Humanoid.SILLY:
		h.emote = e
		h.emote_t = 0.0
		for i in 40:
			h.emote_t += 0.05
			h._process(0.05)
		for n in Humanoid.JOINTS:
			var r: Vector3 = (h.j[n] as Node3D).rotation
			if not (is_finite(r.x) and is_finite(r.y) and is_finite(r.z)):
				broken.append(e)
				break
		if not is_finite(h.position.y) or h.position.y > 0.5:
			broken.append(e + " (root)")
	check("14 silly dances animate cleanly", broken.is_empty() and Humanoid.SILLY.size() >= 14, str(broken))
	h.emote = "helicopter"
	h.emote_t = 1.0
	for i in 10:
		h._process(0.05)
	check("helicopter spins the whole body", absf(h._heli) > 0.2, str(h._heli))
	h.emote = ""
	for i in 40:
		h._process(0.05)
	check("spin settles back when the dance ends", absf(h._heli) < 0.01 and h.rotation.y == 0.0, str(h._heli))
	h.queue_free()
	# --- the player's action: offered, cycles, makes people laugh, pays when the boss doesn't see
	s.boss_brain.set_physics_process(false)
	for c in s.characters.values():
		if (c as Character).seated_on:
			(c as Character).stand_up()
		(c as Character).stop()
	s.director.global_position = Vector3(18, 0, -10)   # break room, far away
	for b in s.brains.values():
		(b as CoworkerBrain).set_physics_process(false)
	var spot_p := Vector3(-11.5, 0, 18.8)
	p.global_position = spot_p
	var around := s.brains.keys().slice(0, 6)
	for i in around.size():
		var o: Character = s.characters[around[i]]
		var a := TAU * i / around.size()
		o.global_position = spot_p + Vector3(cos(a), 0, sin(a)) * 2.2
		o.face_dir = (spot_p - o.global_position).normalized()
		o.look_at_point(p.eye_position())
	await wait(1.0)
	var act := s.self_actions(p).filter(func(x): return x.id == "silly")
	check("silly action offered", act.size() == 1, str(act))
	var label0: String = act[0].label if act.size() > 0 else ""
	var r := s.request_action(p, p.id, "silly", {})
	check("silly action ok", r.get("ok", false), str(r))
	check("player dances", Humanoid.SILLY.has(p.humanoid.emote), p.humanoid.emote)
	var label1: String = s.self_actions(p).filter(func(x): return x.id == "silly")[0].label
	check("next dance is a different one", label1 != label0, label1)
	check("silly event recorded", int(events.get("silly", 0)) >= 1)
	var reacting := around.filter(func(id): return s.brains[id].state in ["react", "silly"])
	check("coworkers around react (laugh, cringe or join)", reacting.size() >= 3, str(reacting.size()))
	# --- boss watching: trust drops
	await wait(5.0)
	s.director.global_position = spot_p + Vector3(0, 0, -3.0)
	s.director.look_at_point(p.eye_position())
	s.director.face_dir = Vector3(0, 0, 1)
	for i in 30:
		await get_tree().physics_frame
	var tr0: float = s.trust.get("player", 50.0)
	p.set_meta("silly_i", 0)
	s.silly_dance(p, "chicken")
	check("boss sees the clown", s.director_sees(p))
	check("trust drops when the boss sees it", float(s.trust.get("player", 50.0)) < tr0, "%.1f -> %.1f" % [tr0, float(s.trust.get("player", 50.0))])
	# --- flash mob: five dancers close together
	s.director.global_position = Vector3(18, 0, -10)
	s._last_flash_mob = -1000.0
	await wait(4.5)
	var fm0 := int(events.get("flash_mob", 0))
	for id in around.slice(0, 5):
		s.silly_dance(s.characters[id], "disco", true)
	check("flash mob", int(events.get("flash_mob", 0)) == fm0 + 1, str(events.get("flash_mob", 0)))
	# --- a short day with everybody: whims happen and nobody leaves the building
	for b in s.brains.values():
		(b as CoworkerBrain).set_physics_process(true)
		(b as CoworkerBrain)._switch("idle")
	s.boss_brain.set_physics_process(true)
	Engine.time_scale = 4.0
	await wait(60.0)
	Engine.time_scale = 1.0
	var lost := []
	for c in s.characters.values():
		var ch := c as Character
		if ch.global_position.y < -0.5 or absf(ch.global_position.x) > 23.0 or ch.global_position.z < -15.0 or ch.global_position.z > 31.0:
			lost.append(ch.id)
	check("nobody fell out of the building", lost.is_empty(), str(lost))
	check("coworkers do silly things on their own", int(events.get("silly", 0)) >= 4, str(events.get("silly", 0)))
	var in_south := s.characters.values().filter(func(c): return s.world.zone_at(c.global_position) in ["plateau_sud", "cantine"])
	check("the south wing is busy", in_south.size() >= 15, str(in_south.size()))
	print("COMPANY RESULT passes=%d fails=%d" % [passes, fails])
	get_tree().quit(fails)
