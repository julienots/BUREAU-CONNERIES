extends Node
## Captures the studio intro and the loading screen at key moments.
## Run: xvfb-run godot --path . --resolution 1600x720 res://tests/boot_shots.tscn -- --out=DIR
var out := "/tmp/boot"
var _t := 0.0
var _times := [0.5, 0.95, 1.3, 2.0, 3.2, 6.5]
var _i := 0

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out = a.substr(6)
	DirAccess.make_dir_recursive_absolute(out)
	DirAccess.remove_absolute(ProjectSettings.globalize_path("user://intro_seen.cfg"))
	if "--touch" in OS.get_cmdline_user_args():
		Settings.values.touch_controls = "on"
	var b: Node = load("res://src/ui/boot.tscn").instantiate()
	add_child(b)

func _process(delta: float) -> void:
	_t += delta
	if _i < _times.size() and _t >= _times[_i]:
		get_viewport().get_texture().get_image().save_png("%s/boot_%d.png" % [out, _i])
		_i += 1
		if _i == _times.size():
			get_tree().quit()
