extends Control
## Start-up: SuperEssence Studio intro (≈2.4 s, official logo never redrawn: the word and the dot are
## crops of the official image), then the Office Mayhem loading screen with a real progress bar
## (threaded load of the menu and the game scene), a rotating line of lore and "Toucher pour jouer".
## A tap skips the intro only once it has been seen in full at least once.

const SEEN_FILE := "user://intro_seen.cfg"
const WORD_PX := Vector2(1428, 262)     # crop sizes in the 2340 px official image
const DOT_PX := Vector2(76, 100)
const DOT_AT := Vector2(1436, 108)      # dot crop position relative to the word crop
const LOGO_PX_W := 1512.0
const STUDIO_YELLOW := Color("#FCCC24")
# Office Mayhem palette (its own, not the studio's): ink blue, post-it, red pen, cork, paper
const INK := Color("#1d2457")
const INK_DEEP := Color("#121638")
const POSTIT := Color("#ffe45c")
const RED_PEN := Color("#d8343a")
const PAPER := Color("#f4efe2")
const PRELOAD := ["res://src/ui/main_menu.tscn", "res://src/gameplay/game_scene.tscn"]
const LORE := [
	"Au 7e étage de SuperEssence Corp, la machine à café a vu des choses qu'aucun stagiaire ne devrait voir.",
	"Règle n°1 de l'open space : quand le chef se retourne, tu travailles.",
	"On raconte que le tout premier post-it fut collé dans le dos d'un directeur. Il ne l'a jamais su.",
	"Les chaises à roulettes rêvent toutes de liberté. Certaines l'atteignent.",
	"Chaque bêtise réussie laisse un post-it jaune quelque part dans le bureau.",
	"Le photocopieur n'est jamais en panne. Il boude.",
]

var _done := false          # read by tests/menu_shots.gd
var _intro_over := false
var _can_skip := false
var _intro: Control
var _loading: Control
var _bar: ProgressBar
var _pct: Label
var _lore: Label
var _play: Button
var _lore_i := 0
var _lore_t := 0.0
var _ready_to_play := false
var _shine_mat: ShaderMaterial


func _ready() -> void:
	theme = UiKit.theme()
	if OS.get_cmdline_user_args().has("--server") or OS.get_cmdline_user_args().has("--master") or DisplayServer.get_name() == "headless":
		_go.call_deferred()
		return
	var bg := ColorRect.new()
	bg.color = Color.BLACK
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var cf := ConfigFile.new()
	_can_skip = cf.load(SEEN_FILE) == OK and bool(cf.get_value("intro", "seen", false))
	for p in PRELOAD:
		ResourceLoader.load_threaded_request(p)
	_build_intro()


# ------------------------------------------------------------------ studio intro
func _build_intro() -> void:
	var vp := get_viewport_rect().size
	_intro = Control.new()
	_intro.set_anchors_preset(Control.PRESET_FULL_RECT)
	_intro.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_intro)
	var k := minf(vp.x * 0.62, 1000.0) / LOGO_PX_W
	var origin := Vector2((vp.x - LOGO_PX_W * k) * 0.5, vp.y * 0.5 - WORD_PX.y * k * 0.62)
	var word := TextureRect.new()
	word.texture = load("res://assets/branding/superessence_word.png")
	word.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	word.stretch_mode = TextureRect.STRETCH_SCALE
	word.size = WORD_PX * k
	word.position = origin
	word.pivot_offset = word.size * 0.5
	# reflection sweep, masked by the letters (bright pixels) so it never shows on the background
	_shine_mat = ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """shader_type canvas_item;
uniform float sweep = -0.4;
void fragment() {
	vec4 c = texture(TEXTURE, UV);
	float letters = smoothstep(0.35, 0.6, max(c.r, max(c.g, c.b)));
	float band = 1.0 - smoothstep(0.0, 0.07, abs(UV.x - sweep - (1.0 - UV.y) * 0.18));
	COLOR = vec4(mix(c.rgb, vec3(1.0), band * letters * 0.75), c.a);
}"""
	_shine_mat.shader = sh
	word.material = _shine_mat
	_intro.add_child(word)
	var dot := TextureRect.new()
	dot.texture = load("res://assets/branding/superessence_dot.png")
	dot.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	dot.stretch_mode = TextureRect.STRETCH_SCALE
	dot.size = DOT_PX * k
	var dot_home := origin + DOT_AT * k
	dot.position = dot_home
	_intro.add_child(dot)
	var ring := _Ring.new()
	ring.color = STUDIO_YELLOW
	ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ring.position = dot_home + Vector2(DOT_PX.x * 0.5, DOT_PX.y * 0.62) * k
	_intro.add_child(ring)
	var studio := UiKit.label("S T U D I O", int(clampf(vp.y * 0.04, 20, 34)), Color(1, 1, 1, 0.72), true)
	studio.add_theme_constant_override("outline_size", 0)
	studio.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	studio.position = Vector2(0, origin.y + WORD_PX.y * k + vp.y * 0.03)
	studio.size = Vector2(vp.x, 50)
	_intro.add_child(studio)
	for n in [word, dot, studio]:
		(n as CanvasItem).modulate.a = 0.0
	SoundFx.music("studio_jingle", 0.05)
	var reduced := bool(Settings.get_v("reduce_effects"))
	var tw := create_tween()
	if reduced:
		# reduced motion: a plain fade, no bounce, no shine
		tw.tween_interval(0.15)
		for n in [word, dot, studio]:
			tw.parallel().tween_property(n, "modulate:a", 1.0, 0.6)
		tw.tween_interval(1.6)
	else:
		word.scale = Vector2(0.62, 0.62)
		tw.tween_interval(0.15)
		tw.tween_property(word, "modulate:a", 1.0, 0.18)
		tw.parallel().tween_property(word, "scale", Vector2.ONE, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		# 0.72 s: the dot (the drop of Essence) falls and bounces, a ring spreads out
		tw.parallel().tween_callback(func(): dot.modulate.a = 1.0; dot.position = dot_home - Vector2(0, vp.y * 0.45)).set_delay(0.57)
		tw.parallel().tween_property(dot, "position", dot_home, 0.42).set_delay(0.57).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
		tw.parallel().tween_property(ring, "t", 1.0, 0.6).set_delay(0.84).from(0.0)
		# 1.05 s: shine across the word, 1.1 s: STUDIO
		tw.parallel().tween_method(func(v: float): _shine_mat.set_shader_parameter("sweep", v), -0.4, 1.3, 0.55).set_delay(0.9)
		tw.parallel().tween_property(studio, "modulate:a", 1.0, 0.4).set_delay(0.95)
		tw.tween_interval(2.35 - 1.5)
	# 2.35 s: fade to black, then the game's own loading screen
	tw.tween_property(_intro, "modulate:a", 0.0, 0.35)
	tw.tween_callback(_end_intro)


func _end_intro() -> void:
	if _intro_over:
		return
	_intro_over = true
	var cf := ConfigFile.new()
	cf.set_value("intro", "seen", true)
	cf.save(SEEN_FILE)
	if is_instance_valid(_intro):
		_intro.queue_free()
	_build_loading()


class _Ring extends Control:
	var color := Color.YELLOW
	var t := 0.0:
		set(v):
			t = v
			queue_redraw()

	func _draw() -> void:
		if t <= 0.0 or t >= 1.0:
			return
		var e := 1.0 - pow(1.0 - t, 3.0)
		draw_arc(Vector2.ZERO, 8.0 + e * 70.0, 0.0, TAU, 48, Color(color, 1.0 - t), 2.0 + 5.0 * (1.0 - t), true)


# ------------------------------------------------------------------ Office Mayhem loading screen
func _build_loading() -> void:
	_loading = Control.new()
	_loading.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_loading)
	_loading.modulate.a = 0.0
	var bg := ColorRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	var sh := Shader.new()
	sh.code = """shader_type canvas_item;
uniform vec4 a : source_color;
uniform vec4 b : source_color;
void fragment() {
	// ink-blue office carpet: soft vignette + fine grid like squared paper
	float v = smoothstep(1.1, 0.2, length(UV - vec2(0.5, 0.45)));
	vec2 g = abs(fract(UV * vec2(48.0, 27.0)) - 0.5);
	float grid = 1.0 - smoothstep(0.46, 0.5, max(g.x, g.y));
	COLOR = vec4(mix(b.rgb, a.rgb, v) + (1.0 - grid) * 0.025, 1.0);
}"""
	var bm := ShaderMaterial.new()
	bm.shader = sh
	bm.set_shader_parameter("a", INK)
	bm.set_shader_parameter("b", INK_DEEP)
	bg.material = bm
	_loading.add_child(bg)
	var safe := Control.new()
	safe.set_anchors_preset(Control.PRESET_FULL_RECT)
	safe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_loading.add_child(safe)
	UiKit.fit_safe(safe, 16.0)
	var col := VBoxContainer.new()
	col.set_anchors_preset(Control.PRESET_FULL_RECT)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_theme_constant_override("separation", 18)
	safe.add_child(col)
	# emblem: the game's title written on a crooked post-it with a red pen underline
	var note := PanelContainer.new()
	var nst := UiKit.postit_box(POSTIT)
	nst.content_margin_left = 40
	nst.content_margin_right = 40
	nst.content_margin_top = 18
	nst.content_margin_bottom = 18
	note.add_theme_stylebox_override("panel", nst)
	note.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(note)
	var nv := VBoxContainer.new()
	nv.add_theme_constant_override("separation", 0)
	note.add_child(nv)
	var t1 := UiKit.hand("OFFICE", 64, INK, true)
	t1.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	nv.add_child(t1)
	var t2 := UiKit.hand("MAYHEM", 64, RED_PEN, true)
	t2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	nv.add_child(t2)
	var sub := UiKit.hand("fais des bêtises, pas d'heures sup'", 24, INK)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	nv.add_child(sub)
	note.resized.connect(func(): note.pivot_offset = note.size * 0.5)
	note.rotation_degrees = -3.0
	var gap := Control.new()
	gap.custom_minimum_size = Vector2(0, 6)
	col.add_child(gap)
	_bar = ProgressBar.new()
	_bar.show_percentage = false
	_bar.custom_minimum_size = Vector2(minf(get_viewport_rect().size.x * 0.5, 620), 18)
	_bar.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_bar.add_theme_stylebox_override("background", UiKit.box(Color(PAPER, 0.14), 9, 2, Color(PAPER, 0.35)))
	_bar.add_theme_stylebox_override("fill", UiKit.box(POSTIT, 9))
	col.add_child(_bar)
	_pct = UiKit.label("Ouverture des tiroirs… 0 %", 18, Color(PAPER, 0.8))
	_pct.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_pct)
	_lore = UiKit.hand(LORE[0], 24, PAPER)
	_lore.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_lore.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_lore.custom_minimum_size = Vector2(minf(get_viewport_rect().size.x * 0.7, 900), 70)
	_lore.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(_lore)
	_lore_i = randi() % LORE.size()
	_lore.text = LORE[_lore_i]
	_play = Button.new()
	_play.text = "TOUCHER POUR JOUER" if Settings.use_touch() else "CLIQUER POUR JOUER"
	_play.custom_minimum_size = Vector2(360, 72)
	_play.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_play.focus_mode = Control.FOCUS_ALL
	_play.add_theme_font_override("font", UiKit.title_font)
	_play.add_theme_font_size_override("font_size", 28)
	for kk in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		_play.add_theme_color_override(kk, INK)
	var up := UiKit.box(POSTIT, 18, 0)
	up.shadow_color = Color(0, 0, 0, 0.45)
	up.shadow_offset = Vector2(0, 6)
	up.shadow_size = 1
	var down := UiKit.box(POSTIT.darkened(0.15), 18, 0)
	down.content_margin_top = 6
	_play.add_theme_stylebox_override("normal", up)
	_play.add_theme_stylebox_override("hover", up)
	_play.add_theme_stylebox_override("focus", up)
	_play.add_theme_stylebox_override("pressed", down)
	_play.pressed.connect(func():
		SoundFx.ui("ui_click")
		_go())
	_play.modulate.a = 0.0
	_play.disabled = true
	col.add_child(_play)
	create_tween().tween_property(_loading, "modulate:a", 1.0, 0.3)


func _process(delta: float) -> void:
	if _bar == null or _done:
		return
	var total := 0.0
	var all_ok := true
	for p in PRELOAD:
		var prog := []
		var st := ResourceLoader.load_threaded_get_status(p, prog)
		match st:
			ResourceLoader.THREAD_LOAD_LOADED, ResourceLoader.THREAD_LOAD_FAILED, ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
				total += 1.0
			_:
				all_ok = false
				total += float(prog[0]) if prog.size() > 0 else 0.0
	var pct := total / PRELOAD.size() * 100.0
	_bar.value = lerpf(_bar.value, pct, clampf(delta * 8.0, 0.0, 1.0)) if not all_ok else 100.0
	_pct.text = ("Ouverture des tiroirs… %d %%" % int(_bar.value)) if not all_ok else "Tout le monde est à son poste."
	_lore_t += delta
	if _lore_t > 3.6:
		_lore_t = 0.0
		_lore_i = (_lore_i + 1) % LORE.size()
		var tw := create_tween()
		tw.tween_property(_lore, "modulate:a", 0.0, 0.25)
		tw.tween_callback(func(): _lore.text = LORE[_lore_i])
		tw.tween_property(_lore, "modulate:a", 1.0, 0.25)
	if all_ok and not _ready_to_play:
		_ready_to_play = true
		_play.disabled = false
		_play.grab_focus()
		_play.scale = Vector2(0.85, 0.85)
		_play.pivot_offset = _play.size * 0.5
		var tw2 := create_tween()
		tw2.tween_property(_play, "modulate:a", 1.0, 0.2)
		tw2.parallel().tween_property(_play, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw2.tween_callback(_pulse)


func _pulse() -> void:
	if not is_instance_valid(_play) or _done:
		return
	var tw := create_tween().set_loops()
	tw.tween_property(_play, "scale", Vector2(1.04, 1.04), 0.6).set_trans(Tween.TRANS_SINE)
	tw.tween_property(_play, "scale", Vector2.ONE, 0.6).set_trans(Tween.TRANS_SINE)


func _go() -> void:
	if _done:
		return
	_done = true
	if OS.get_cmdline_user_args().has("--server") or OS.get_cmdline_user_args().has("--master") or DisplayServer.get_name() == "headless":
		get_tree().change_scene_to_file("res://src/net/server_main.tscn")
		return
	var menu: Resource = ResourceLoader.load_threaded_get("res://src/ui/main_menu.tscn")
	if menu is PackedScene:
		get_tree().change_scene_to_packed(menu)
	else:
		get_tree().change_scene_to_file("res://src/ui/main_menu.tscn")


func _input(event: InputEvent) -> void:
	if not ((event is InputEventKey or event is InputEventMouseButton or event is InputEventScreenTouch) and event.is_pressed()):
		return
	if not _intro_over:
		# skipping is allowed only after one full viewing
		if _can_skip:
			get_viewport().set_input_as_handled()
			_end_intro()
		return
	if _ready_to_play:
		# the whole screen is the "touch to play" area
		_go()
