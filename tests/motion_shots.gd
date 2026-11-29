extends Node3D
## Visual check of the procedural motion: one walker per gait (side view, several moments of
## the stride) and a row of idle fidgets. Run with a display (xvfb):
## godot --path . --resolution 1400x600 res://tests/motion_shots.tscn -- --out=DIR

var out := "/tmp/motion"
var walkers: Array[Humanoid] = []
var fidgeters: Array[Humanoid] = []
var gaits := ["normal", "bouncy", "swagger", "waddle", "stiff", "sneaky"]


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out = a.substr(6)
	DirAccess.make_dir_recursive_absolute(out)
	# plain studio: floor, sun, sky
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0.78, 0.84, 0.9)
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color(0.75, 0.78, 0.85)
	we.environment.ambient_light_energy = 0.7
	add_child(we)
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.look_at_from_position(Vector3(4, 8, 10), Vector3.ZERO, Vector3.UP)
	sun.shadow_enabled = true
	var fl := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(60, 60)
	fl.mesh = pm
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color(0.45, 0.5, 0.6)
	fl.material_override = fm
	add_child(fl)
	var cast: Array = Data.coworkers.slice(0, 12)
	for i in gaits.size():
		var h := Humanoid.new()
		add_child(h)
		h.build(cast[i].look)
		h.gait = gaits[i]
		h.position = Vector3(-4.0 + i * 1.6, 0, 1.0)
		h.rotation_degrees.y = -90   # walking towards +X, seen from the side
		_label(h, gaits[i])
		walkers.append(h)
	var fid := ["pick_nose", "scratch_butt", "sniff_armpit", "check_watch", "crack_back", "scratch_head"]
	for i in fid.size():
		var h := Humanoid.new()
		add_child(h)
		h.build(cast[6 + i].look)
		h.position = Vector3(-4.0 + i * 1.6, 0, 1.0)
		h.rotation_degrees.y = 180 + 20
		h._fidget = fid[i]
		h._fidget_len = 999.0
		h._fidget_t = 1.0
		_label(h, fid[i])
		fidgeters.append(h)
	var cam := Camera3D.new()
	add_child(cam)
	cam.fov = 50
	cam.position = Vector3(0, 2.3, 8.0)
	cam.look_at(Vector3(0, 0.8, 0.3))
	if "--gif" in OS.get_cmdline_user_args():
		# run with --fixed-fps 25: every frame is saved, then assembled into a GIF
		for k in 110:
			for h in walkers:
				h.visible = k < 55
			for h in fidgeters:
				h.visible = k >= 55
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png("%s/f_%03d.png" % [out, k])
		get_tree().quit()
		return
	for k in 4:
		for h in walkers:
			h.visible = k < 2
		for h in fidgeters:
			h.visible = k >= 2
		await get_tree().create_timer(0.23).timeout
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/motion_%d.png" % [out, k])
		print("shot ", k)
	get_tree().quit()


func _label(h: Humanoid, t: String) -> void:
	var l := Label3D.new()
	l.text = t
	l.position = Vector3(0, 2.05, 0)
	l.font_size = 36
	l.outline_size = 10
	l.pixel_size = 0.003
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	h.add_child(l)


func _process(delta: float) -> void:
	for h in walkers:
		h.speed = 1.3
		var stride := 0.68 * float(Humanoid.GAITS[h.gait].stride)
		h.phase += 1.3 * delta / stride * PI
