extends Node
## Frame cost probe: runs the real game scene and reports average CPU time of _process and
## _physics_process, plus draw calls / objects when rendering. Run:
## godot --headless --fixed-fps 60 --path . res://tests/perf_probe.tscn -- --npc=55 --quality=low [--frames=600]
## (--fixed-fps: no frame cap, so frame_ms is the real CPU cost of a frame without rendering)

var npc := 55
var quality := "low"
var nframes := 300
var game: Node
var s: Session
var acc := {}
var n := 0
var warm := 0.0
var _t0 := 0


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--npc="):
			npc = int(a.substr(6))
		elif a.begins_with("--quality="):
			quality = a.substr(10)
		elif a.begins_with("--frames="):
			nframes = int(a.substr(9))
	Engine.max_fps = 0
	OS.low_processor_usage_mode = false
	SaveGame.use_test_file()
	Settings.values.tutorial_done = true
	Settings.values.quality = quality
	Settings.values.npc_count = npc
	Settings.values.touch_controls = "on"
	Game.start_args = {"mode": "solo", "seed": 5}
	game = load("res://src/gameplay/game_scene.tscn").instantiate()
	add_child(game)
	s = game.session
	s.events.enabled = false


func _process(delta: float) -> void:
	warm += delta
	if warm < 6.0:
		if warm > 5.0 and not has_meta("toggled"):
			set_meta("toggled", true)
			var args := OS.get_cmdline_user_args()
			for c in s.characters.values():
				if "--noavoid" in args and c.nav:
					c.nav.avoidance_enabled = false
				if "--nohum" in args:
					c.humanoid.set_process(false)
				if "--nochar" in args:
					c.set_physics_process(false)
			if "--nobrain" in args:
				for b in s.brains.values():
					b.set_physics_process(false)
			var hm := 0
			var st: Array = [s.characters.values()[3]]
			while not st.is_empty():
				var nd: Node = st.pop_back()
				if nd is MeshInstance3D:
					hm += 1
				st.append_array(nd.get_children())
			print("  meshes per character: ", hm)
			var st2: Array = [s.characters.values()[3].humanoid]
			var names := {}
			while not st2.is_empty():
				var nd: Node = st2.pop_back()
				if nd is MeshInstance3D:
					var key := "%s/%s vis=%s ov=%s ch=%d" % [nd.get_parent().name, nd.name, nd.visible, nd.material_override != null, nd.get_child_count()]
					names[key] = int(names.get(key, 0)) + 1
				st2.append_array(nd.get_children())
			for k in names:
				print("    ", k, " x", names[k])
			if "--humfreeze" in args:
				pass
		return
	var keys := {"process_ms": Performance.TIME_PROCESS, "physics_ms": Performance.TIME_PHYSICS_PROCESS,
		"nav_ms": Performance.TIME_NAVIGATION_PROCESS, "draw_calls": Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME,
		"objects": Performance.RENDER_TOTAL_OBJECTS_IN_FRAME, "primitives": Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME,
		"nodes": Performance.OBJECT_NODE_COUNT}
	if n == 0:
		_t0 = Time.get_ticks_usec()
	for k in keys:
		var v: float = Performance.get_monitor(keys[k])
		if k.ends_with("_ms"):
			v *= 1000.0
		acc[k] = float(acc.get(k, 0.0)) + v
	n += 1
	if n >= nframes:
		var line := "PERF npc=%d quality=%s frame_ms=%.2f" % [s.brains.size(), quality, (Time.get_ticks_usec() - _t0) / 1000.0 / n]
		for k in acc:
			line += " %s=%.2f" % [k, float(acc[k]) / n]
		print(line)
		print("  physics active=%d pairs=%d islands=%d" % [Performance.get_monitor(Performance.PHYSICS_3D_ACTIVE_OBJECTS), Performance.get_monitor(Performance.PHYSICS_3D_COLLISION_PAIRS), Performance.get_monitor(Performance.PHYSICS_3D_ISLAND_COUNT)])
		var counts := {}
		var stack: Array = [get_tree().root]
		while not stack.is_empty():
			var nd: Node = stack.pop_back()
			counts[nd.get_class()] = int(counts.get(nd.get_class(), 0)) + 1
			stack.append_array(nd.get_children())
		var ck := counts.keys()
		ck.sort_custom(func(a, b): return counts[a] > counts[b])
		for k in ck.slice(0, 14):
			print("  node %-28s %d" % [k, counts[k]])
		if "--tris" in OS.get_cmdline_user_args():
			var tri := {}
			var st4: Array = [get_tree().root]
			while not st4.is_empty():
				var nd: Node = st4.pop_back()
				st4.append_array(nd.get_children())
				if nd is MeshInstance3D and (nd as MeshInstance3D).mesh:
					var m: Mesh = (nd as MeshInstance3D).mesh
					var t := 0
					for si in m.get_surface_count():
						var arr := m.surface_get_arrays(si)
						t += (arr[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3 if arr[Mesh.ARRAY_INDEX] != null else (arr[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() / 3
					var a2: Node = nd.get_parent()
					var tag := "static"
					while a2:
						if a2 is Prop:
							tag = "prop"
							break
						if a2 is Character or a2 is Humanoid:
							tag = "character"
							break
						a2 = a2.get_parent()
					tri[tag] = int(tri.get(tag, 0)) + t
			print("  triangles (LOD0, all objects): ", tri)
		var awake := 0
		for pr in s.world.props:
			if not (pr as RigidBody3D).sleeping and not (pr as RigidBody3D).freeze:
				awake += 1
		print("  props=%d awake=%d" % [s.world.props.size(), awake])

		get_tree().quit()
