extends Node
## Screenshots of the big company: south wing overview, the cantine, a lineup of silly
## dances and the phone HUD with the "Faire le con" button. Run with a display (xvfb):
## godot --path . --resolution 1560x720 res://tests/company_shots.tscn -- --out=DIR [--quality=high]

var out := "/tmp/shots"
var quality := "medium"
var game: Node
var s: Session
var p: Character
var cam: Camera3D


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out = a.substr(6)
		elif a.begins_with("--quality="):
			quality = a.substr(10)
	DirAccess.make_dir_recursive_absolute(out)
	SaveGame.use_test_file()
	Settings.values.tutorial_done = true
	Settings.values.touch_controls = "on"
	Settings.values.quality = quality
	Settings.values.npc_count = 99
	Game.start_args = {"mode": "solo", "seed": 31}
	game = load("res://src/gameplay/game_scene.tscn").instantiate()
	add_child(game)
	s = game.session
	p = s.player
	s.events.enabled = false
	s.pdg_at_min = -1.0
	_run()


func wait(t: float) -> void:
	await get_tree().create_timer(t).timeout


func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/%s.png" % [out, name])
	print("shot ", name)


func free_cam(from: Vector3, at: Vector3, fov := 70.0) -> void:
	if cam == null:
		cam = Camera3D.new()
		add_child(cam)
	cam.fov = fov
	cam.global_position = from
	cam.look_at(at)
	cam.make_current()
	game.hud.visible = false


func _run() -> void:
	await wait(4.0)
	if not "--skip-overview" in OS.get_cmdline_user_args():
		Engine.time_scale = 3.0
		await wait(25.0)   # let people go about their day
		Engine.time_scale = 1.0
	else:
		await wait(2.0)
		_run_people()
		return
	free_cam(Vector3(12.5, 2.75, 29.0), Vector3(-8, 0.6, 16), 78.0)
	await wait(0.4)
	await shot("company_south_wing")
	free_cam(Vector3(-21.0, 2.7, 12.6), Vector3(0, 0.4, 24), 80.0)
	await wait(0.4)
	await shot("company_south_wing_2")
	_run_people()


func _run_people() -> void:
	# cantine at lunch
	for id in s.brains:
		if s.characters[id].dept != "" and randf() < 0.5:
			s.brains[id]._switch("lunch")
			s.characters[id].global_position = s.world.nav_closest(Vector3(17, 0, 21) + Vector3(randf_range(-2, 2), 0, randf_range(-6, 6)))
	await wait(6.0)
	free_cam(Vector3(14.6, 2.6, 13.0), Vector3(18.5, 0.8, 23), 75.0)
	await wait(0.4)
	await shot("company_cantine")
	# silly dances lineup
	for b in s.brains.values():
		(b as CoworkerBrain).set_physics_process(false)
	s.boss_brain.set_physics_process(false)
	s.director.global_position = Vector3(18, 0, -10)
	var ids := s.brains.keys().slice(14, 28)
	var names := Humanoid.SILLY.keys()
	for i in ids.size():
		var c: Character = s.characters[ids[i]]
		if c.seated_on:
			c.stand_up()
		c.stop()
		c.global_position = Vector3(-19.5 + (i % 7) * 1.25, 0, 18.4 + (i / 7) * 1.6)
		c.face_dir = Vector3(0, 0, 1)
		c.rotation.y = 0.0
		c.do_emote(names[i % names.size()], 60.0)
	await wait(1.6)
	free_cam(Vector3(-15.75, 1.7, 25.0), Vector3(-15.75, 0.9, 19.0), 55.0)
	await wait(0.3)
	await shot("company_silly_lineup")
	await wait(0.45)
	await shot("company_silly_lineup_b")
	# phone HUD: the player in the south wing, nothing aimed -> "Faire le con"
	cam.current = false
	game.hud.visible = true
	game.rig.cam.make_current()
	p.global_position = Vector3(-12.0, 0, 18.8)
	p.rotation.y = PI * 0.5
	game.rig.yaw = p.rotation.y
	await wait(1.5)
	await shot("company_phone_hud")
	s.request_action(p, p.id, "silly", {})
	await wait(1.2)
	await shot("company_phone_dance")
	get_tree().quit()
