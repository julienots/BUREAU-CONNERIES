class_name Humanoid
extends Node3D
## Stylised articulated character (17 joints) with fully procedural animation:
## walk/run cycle locked to travelled distance (no foot sliding), sitting, typing,
## carrying, crouching, looking at things, emotions, stumbling, falling and getting up.
## Origin = between the feet. Faces -Z.

const JOINTS := ["pelvis", "spine", "chest", "neck", "head", "shoulder_l", "elbow_l", "hand_l", "shoulder_r", "elbow_r", "hand_r",
	"hip_l", "knee_l", "foot_l", "hip_r", "knee_r", "foot_r"]

## Silly full-body dances ("faire le con"): id -> [French label, duration s, shout].
## Shared by the coworkers' whims, the player's action and flash mobs.
const SILLY := {
	"chicken": ["la danse du poulet", 4.0, "Cot cot cot… CODEEEC !"],
	"robot": ["la danse du robot", 4.0, "BIP. BOUP. JE. SUIS. UN. TABLEUR."],
	"air_guitar": ["un solo de guitare imaginaire", 4.0, "Wiiiii-diii-diiiing !"],
	"disco": ["le disco du vendredi", 4.0, "Le disco, c'est la vie ! Et le vendredi aussi !"],
	"headbang": ["du headbang", 3.5, "MÉTAL ! COMPTABLE !"],
	"helicopter": ["l'hélicoptère", 3.5, "Vrrrr-vrrrr-vrrrr !"],
	"sneeze": ["l'éternuement de l'apocalypse", 3.0, "Ah… ah… AAAATCHOUUUM !"],
	"flamingo": ["le flamant rose", 4.0, "Je suis un flamant. Respectez-moi."],
	"victory": ["la danse de la victoire", 3.5, "J'ai fini un tableur ! OUAIS !"],
	"tantrum": ["un gros caprice", 3.5, "NAN NAN NAN ET NAN !"],
	"jazz_hands": ["les jazz hands", 3.0, "Tadaaaa !"],
	"noodle": ["la danse de la nouille", 4.0, "Je suis une nouiiiille…"],
	"gorilla": ["le gorille", 3.5, "OUH OUH AH AH !"],
	"yawn_xxl": ["le bâillement XXL", 3.0, "Hoaaaaaaaaaargh…"],
}
## Silly dances that only move the upper body (can be done sitting at the desk).
const SILLY_SEATED := ["air_guitar", "headbang", "jazz_hands", "robot", "yawn_xxl", "sneeze"]

## Walking styles (personality). stride: step length factor, bounce: vertical bob, arm: arm swing,
## sway: side-to-side hip roll, twist: hip/shoulder counter-rotation, lean: + chest out / - hunched,
## knee: knee lift, elbow: extra elbow bend, splay: toes out.
const GAITS := {
	"normal": {"stride": 1.0, "bounce": 1.0, "arm": 1.0, "sway": 1.0, "twist": 1.0, "lean": 0.0, "knee": 1.0, "elbow": 0.15, "splay": 0.05},
	"bouncy": {"stride": 1.05, "bounce": 3.0, "arm": 1.5, "sway": 0.6, "twist": 0.8, "lean": 0.04, "knee": 1.6, "elbow": 0.5, "splay": 0.0},
	"swagger": {"stride": 1.1, "bounce": 1.3, "arm": 1.7, "sway": 1.6, "twist": 2.4, "lean": 0.1, "knee": 1.0, "elbow": 0.1, "splay": 0.12},
	"waddle": {"stride": 0.62, "bounce": 0.5, "arm": 0.45, "sway": 4.5, "twist": 0.3, "lean": 0.06, "knee": 0.45, "elbow": 0.0, "splay": 0.4},
	"stiff": {"stride": 0.92, "bounce": 0.3, "arm": 0.3, "sway": 0.25, "twist": 0.15, "lean": 0.03, "knee": 0.6, "elbow": 0.0, "splay": 0.0},
	"sneaky": {"stride": 0.75, "bounce": 0.5, "arm": 0.25, "sway": 0.8, "twist": 0.5, "lean": -0.28, "knee": 1.5, "elbow": 1.7, "splay": 0.0},
}
## Small idle habits, played now and then when standing (or sitting) still. id -> [min s, max s, seated ok]
const FIDGETS := {
	"scratch_head": [1.8, 3.0, true], "check_watch": [1.5, 2.2, true], "look_around": [2.5, 4.0, true],
	"tap_foot": [2.0, 3.5, false], "pick_nose": [2.0, 3.0, true], "scratch_butt": [1.8, 2.8, false],
	"crack_back": [1.6, 2.4, false], "pull_belt": [1.2, 1.8, false], "sniff_armpit": [2.0, 2.8, true],
	"arms_crossed": [3.0, 6.0, false], "hands_head": [3.0, 6.0, true], "yawn": [2.0, 2.8, true],
}
## Spring per joint group: [angular frequency, damping ratio]. Under-damped arms and head give
## follow-through and a little cartoon wobble; legs stay stiff so the feet do not slide.
const SPRINGS := {"leg": [26.0, 1.0], "core": [16.0, 0.8], "head": [12.0, 0.55], "arm": [13.0, 0.6], "fore": [11.0, 0.45]}

var j: Dictionary = {}          # joint name -> Node3D
var gait := "normal"
var turn_rate := 0.0            # rad/s, + = turning left (set by Character)
var accel := 0.0                # m/s², forward speed change (set by Character)
var _vel: Dictionary = {}       # joint -> angular velocity of the spring
var _spring: Dictionary = {}    # joint -> [omega, zeta]
var _py_vel := 0.0
var _bank := 0.0
var _fidget := ""
var _fidget_t := 0.0
var _fidget_len := 0.0
var _fidget_wait := 4.0
var _seed := 0.0
var _rng := RandomNumberGenerator.new()
var _lod_acc := 0.0
var _face_on := true            # faces are only animated close to the camera
var _heli := 0.0                # helicopter dance spin (around the pelvis)
var look: Dictionary = {}
var face: Dictionary = {}
var accessories: Dictionary = {}

# --- animation inputs (written by Character every frame)
var phase := 0.0                # walk cycle phase (radians), advanced by distance
var speed := 0.0                # horizontal speed m/s
var sit := 0.0                  # 0..1 blend
var seat_low := false
var typing := false
var carrying := false
var crouch := 0.0
var busy := false               # manipulating something with the hands
var look_target := Vector3.INF  # world position to look at
var emote := ""
var emote_t := 0.0
var posture := 0.0              # -1 slouched/nervous .. +1 very straight (director)
var fall := 0.0                 # 0 upright .. 1 lying
var fall_dir := 1.0             # -1 forward (face down), +1 backward
var getting_up := 0.0
var spin := 0.0                 # cartoon somersault while falling (radians)
var stumble := 0.0
var roll := 0.0                 # 0..1 progress of a forward roll (one full turn, tucked)
var talking := 0.0
var _t := 0.0
var _blink := 2.0
var _cur: Dictionary = {}
var _pelvis_base := 0.95


static var _mats: Dictionary = {}


## Character material: soft rim light for a polished stylised look (cached & shared).
static func cmat(c: Color, rough := 0.75, rim := 0.35, metal := 0.0) -> StandardMaterial3D:
	var key := "%s_%.2f_%.2f_%.2f_%s" % [c.to_html(), rough, rim, metal, Mats.quality]
	if _mats.has(key):
		return _mats[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = metal
	if rim > 0.0:
		m.rim_enabled = true
		m.rim = rim
		m.rim_tint = 0.55
	if rough >= 0.8 and RenderFx.at_least(Mats.quality, "medium"):
		# cloth: woven micro-normal (object-space triplanar so it sticks to the limb) and
		# a sheen-like rim instead of the cartoon outline glow
		var weave := Mats.tex("fabric_normal")
		if weave:
			m.normal_enabled = true
			m.normal_texture = weave
			m.normal_scale = 0.6
			m.uv1_triplanar = true
			m.uv1_scale = Vector3(9, 9, 9)
		m.rim = 0.25
		m.rim_tint = 0.85
	_mats[key] = m
	return m


## Skin: subsurface scattering (light bleeding red through ears / fingers), soft sheen,
## faint micro-roughness. Falls back to the stylised rim material on low quality.
static func skin_mat(c: Color) -> StandardMaterial3D:
	if not RenderFx.at_least(Mats.quality, "medium"):
		return cmat(c, 0.55, 0.3)
	var key := "skin_%s_%s" % [c.to_html(), Mats.quality]
	if _mats.has(key):
		return _mats[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = 0.5
	m.metallic_specular = 0.45
	m.subsurf_scatter_enabled = true
	m.subsurf_scatter_strength = 0.4
	m.subsurf_scatter_skin_mode = true
	m.subsurf_scatter_transmittance_enabled = RenderFx.at_least(Mats.quality, "high")
	m.subsurf_scatter_transmittance_color = Color(0.9, 0.3, 0.2)
	m.subsurf_scatter_transmittance_depth = 0.08
	m.subsurf_scatter_transmittance_boost = 0.15
	m.rim_enabled = true
	m.rim = 0.18
	m.rim_tint = 0.7
	_mats[key] = m
	return m


func build(appearance: Dictionary) -> void:
	look = appearance
	for c in get_children():
		c.queue_free()
	j.clear()
	var skin_c := Color(appearance.get("skin", "#e9bb98"))
	var shirt_c := Color(appearance.get("shirt", "#3fa7d6"))
	var pants_c := Color(appearance.get("pants", "#2b2f3a"))
	var skin := skin_mat(skin_c)
	var shirt := cmat(shirt_c, 0.85)
	var shirt_dark := cmat(shirt_c.darkened(0.18), 0.85)
	var shirt_light := cmat(shirt_c.lightened(0.18), 0.85)
	var pants := cmat(pants_c, 0.85)
	var hair_c := cmat(Color(appearance.get("hair_color", "#3b2a1e")), 0.6, 0.45)
	var b: float = appearance.get("build", 1.0)
	var jacket: bool = appearance.get("jacket", false)
	var sneakers := shirt_c.v > 0.6 and shirt_c.s > 0.5 and not jacket
	var shoe_up := cmat(Color(0.95, 0.95, 0.95) if sneakers else Color(0.2, 0.13, 0.09), 0.45, 0.2)
	var sole := cmat(Color(0.12, 0.12, 0.12) if not sneakers else Color(0.85, 0.3, 0.25), 0.7, 0.0)
	scale = Vector3.ONE * float(appearance.get("height", 1.0))

	# --- hips & belt
	var pelvis := _joint("pelvis", self, Vector3(0, _pelvis_base, 0))
	var d := maxf(b, 0.9)
	var belly := maxf(0.0, b - 1.05) * 0.4
	MeshKit.add(pelvis, MeshKit.loft([[-0.13, 0.13 * b, 0.085 * d, 0.01], [-0.08, 0.165 * b, 0.105 * d, 0.012],
		[-0.02, 0.178 * b, 0.112 * d, 0.006], [0.03, 0.17 * b, 0.108 * d + belly * 0.5, -belly * 0.4]],
		18, 3, 0.05, 0.01), pants, Vector3.ZERO)
	# belt: a thin ring hugging the waist, with a gold buckle
	MeshKit.add(pelvis, MeshKit.loft([[-0.022, 0.186 * b, 0.121 * d + belly * 0.6, -belly * 0.4], [0.022, 0.185 * b, 0.12 * d + belly * 0.6, -belly * 0.45]], 22, 1, 0.006, 0.006),
		cmat(Color(0.12, 0.09, 0.07), 0.5), Vector3(0, 0.03, 0))
	MeshKit.add(pelvis, MeshKit.rounded_box(Vector3(0.05, 0.034, 0.016), 0.007, 2), cmat(Color(0.95, 0.75, 0.3), 0.25, 0.1, 0.9), Vector3(0, 0.03, -0.122 * d - belly * 1.05))
	if appearance.get("skirt", false):
		var sk := MeshKit.add(pelvis, MeshKit.cylinder(0.205 * b, 0.42, 20, 0.175 * b), pants, Vector3(0, -0.2, 0))
		sk.scale = Vector3(1, 1, 0.78)
	# --- torso
	var spine := _joint("spine", pelvis, Vector3(0, 0.08, 0))
	# one smooth trunk from the waist up to the shoulders and the base of the neck (overlaps the hips and the shoulders so bending never opens a gap)
	MeshKit.add(spine, MeshKit.loft([[-0.07, 0.164 * b, 0.104 * d + belly * 0.5, -belly * 0.4], [0.0, 0.172 * b, 0.108 * d + belly, -belly],
		[0.09, 0.176 * b, 0.11 * d + belly * 1.2, -belly * 1.2], [0.18, 0.186 * b, 0.115 * d + belly * 0.6, -belly * 0.5],
		[0.27, 0.196 * b, 0.117 * d, 0.0], [0.33, 0.206 * b, 0.117 * d, 0.004], [0.36, 0.212 * b, 0.11 * d, 0.01],
		[0.39, 0.185 * b, 0.092 * d, 0.012], [0.425, 0.11, 0.07, 0.01], [0.445, 0.065, 0.055, 0.008]], 22, 3, 0.02, 0.012), shirt, Vector3.ZERO)
	var front_z := -0.112 * d - belly * 1.15
	if not jacket:
		MeshKit.add(spine, MeshKit.rounded_box(Vector3(0.035, 0.34, 0.01), 0.004, 1), shirt_dark, Vector3(0, 0.17, front_z - 0.002))
		for k in 3:
			MeshKit.add(spine, MeshKit.sphere(0.009, 6), cmat(Color(0.95, 0.95, 0.92), 0.4, 0.0), Vector3(0, 0.07 + k * 0.1, front_z - 0.008))
		MeshKit.add(spine, MeshKit.rounded_box(Vector3(0.075, 0.07, 0.01), 0.008, 1), shirt_dark, Vector3(-0.08 * b, 0.27, front_z + 0.004))
	var chest := _joint("chest", spine, Vector3(0, 0.3, 0))
	var collar_m := cmat(Color(0.97, 0.97, 0.95), 0.7) if (jacket or appearance.get("tie", "") != "") else shirt_light
	for sx in [-1, 1]:
		var col := MeshKit.add(chest, MeshKit.rounded_box(Vector3(0.07, 0.05, 0.02), 0.01, 1), collar_m, Vector3(sx * 0.045, 0.1, -0.1))
		col.rotation = Vector3(-0.4, 0, sx * -0.5)
	if jacket:
		MeshKit.add(spine, MeshKit.rounded_box(Vector3(0.12, 0.42, 0.01), 0.004, 1), cmat(Color(0.96, 0.96, 0.96), 0.6), Vector3(0, 0.2, front_z - 0.008))
		for sx in [-1, 1]:
			var lap := MeshKit.add(chest, MeshKit.rounded_box(Vector3(0.075, 0.22, 0.02), 0.008, 1), shirt_light, Vector3(sx * 0.075, -0.02, -0.12))
			lap.rotation.z = sx * 0.35
		MeshKit.add(spine, MeshKit.sphere(0.012, 6), cmat(Color(0.1, 0.1, 0.1), 0.3), Vector3(0.0, 0.02, front_z - 0.012))
		MeshKit.add(chest, MeshKit.rounded_box(Vector3(0.05, 0.03, 0.01), 0.004, 1), cmat(Color(0.95, 0.95, 0.95), 0.5), Vector3(-0.12, 0.0, -0.118))
	if appearance.get("tie", "") != "":
		var tm := cmat(Color(appearance.tie), 0.45, 0.25)
		MeshKit.add(chest, MeshKit.rounded_box(Vector3(0.05, 0.05, 0.03), 0.012, 1), tm, Vector3(0, 0.07, -0.118))
		var tie := MeshKit.add(spine, MeshKit.rounded_box(Vector3(0.065, 0.32, 0.015), 0.006, 1), tm, Vector3(0, 0.21, front_z - 0.012))
		accessories["tie"] = tie
	var neck := _joint("neck", chest, Vector3(0, 0.12, 0))
	MeshKit.add(neck, MeshKit.cylinder(0.055, 0.11, 12), skin, Vector3(0, 0.02, 0))
	var head := _joint("head", neck, Vector3(0, 0.07, 0))
	_build_head(head, skin, hair_c, appearance)
	# --- arms
	var sleeves: bool = appearance.get("long_sleeves", true)
	for side in ["l", "r"]:
		var sx := -1.0 if side == "l" else 1.0
		var sh := _joint("shoulder_" + side, chest, Vector3(sx * (0.19 * b + 0.04), 0.04, 0))
		var ab := minf(b, 1.15)
		# upper arm: deltoid bulge tapering to the elbow
		MeshKit.add(sh, MeshKit.loft([[0.03, 0.06 * ab, 0.062 * ab, 0.0, -sx * 0.004], [-0.04, 0.066 * ab, 0.064 * ab], [-0.16, 0.058 * ab, 0.058 * ab],
			[-0.28, 0.051 * ab, 0.052 * ab]], 14, 3, 0.045, 0.05), shirt, Vector3.ZERO)
		var el := _joint("elbow_" + side, sh, Vector3(0, -0.28, 0))
		var fore: Material = shirt if sleeves else skin
		MeshKit.add(el, MeshKit.loft([[0.0, 0.05 * ab, 0.05 * ab], [-0.08, 0.05 * ab, 0.048 * ab], [-0.2, 0.04, 0.036], [-0.245, 0.036, 0.032]],
			14, 3, 0.048, 0.02), fore, Vector3.ZERO)
		if sleeves:
			MeshKit.add(el, MeshKit.loft([[-0.215, 0.047, 0.043], [-0.245, 0.046, 0.042]], 14, 1, 0.006, 0.008), shirt_dark, Vector3.ZERO)
		else:
			MeshKit.add(sh, MeshKit.loft([[-0.12, 0.064 * ab, 0.064 * ab], [-0.15, 0.063 * ab, 0.063 * ab]], 14, 1, 0.006, 0.008), shirt_dark, Vector3.ZERO)
		var hand := _joint("hand_" + side, el, Vector3(0, -0.26, 0))
		# mitten hand: wrist, palm, rounded fingers, separate thumb
		MeshKit.add(hand, MeshKit.loft([[0.03, 0.026, 0.022], [-0.01, 0.034, 0.022], [-0.05, 0.04, 0.021, 0.002], [-0.09, 0.038, 0.019, 0.004],
			[-0.115, 0.032, 0.016, 0.006]], 12, 3, 0.02, 0.022), skin, Vector3.ZERO)
		var th := MeshKit.add(hand, MeshKit.loft([[0.0, 0.014, 0.014], [-0.045, 0.012, 0.012]], 8, 2, 0.012, 0.012), skin, Vector3(sx * -0.0, -0.035, -0.022))
		th.rotation = Vector3(0.75, 0, sx * 0.25)
		# --- legs
		var hip := _joint("hip_" + side, pelvis, Vector3(sx * 0.095 * b, -0.07, 0))
		var lb := minf(b, 1.15)
		MeshKit.add(hip, MeshKit.loft([[0.06, 0.08 * lb, 0.082 * lb], [-0.04, 0.088 * lb, 0.088 * lb, 0.004, sx * 0.004], [-0.2, 0.078 * lb, 0.08 * lb],
			[-0.36, 0.066, 0.068], [-0.41, 0.064, 0.066]], 14, 3, 0.05, 0.06), pants, Vector3.ZERO)
		var knee := _joint("knee_" + side, hip, Vector3(0, -0.41, 0))
		var leg_m: Material = pants if not appearance.get("skirt", false) else skin
		# calf with a slight muscle bulge at the back
		MeshKit.add(knee, MeshKit.loft([[0.0, 0.064, 0.066], [-0.1, 0.064, 0.07, 0.008], [-0.22, 0.056, 0.058, 0.004], [-0.36, 0.045, 0.045], [-0.4, 0.044, 0.044]],
			14, 3, 0.062, 0.03), leg_m, Vector3.ZERO)
		var foot := _joint("foot_" + side, knee, Vector3(0, -0.4, 0))
		# sculpted shoe swept heel -> toe, sole slightly wider
		MeshKit.add(foot, MeshKit.loft([[0.07, 0.044, 0.012, -0.066], [0.0, 0.058, 0.013, -0.066], [-0.1, 0.06, 0.013, -0.066], [-0.17, 0.05, 0.012, -0.066]],
			16, 3, 0.012, 0.03, true), sole, Vector3.ZERO)
		MeshKit.add(foot, MeshKit.loft([[0.06, 0.044, 0.04, -0.028], [0.0, 0.053, 0.044, -0.027], [-0.06, 0.055, 0.036, -0.036],
			[-0.13, 0.052, 0.028, -0.044], [-0.165, 0.044, 0.022, -0.047]], 16, 3, 0.02, 0.03, true), shoe_up, Vector3.ZERO)
		MeshKit.add(foot, MeshKit.loft([[0.03, 0.05, 0.043, -0.006], [-0.02, 0.049, 0.04, -0.008]], 16, 1, 0.012, 0.005), shoe_up, Vector3.ZERO)
	for n in JOINTS:
		_cur[n] = Vector3.ZERO
	_batch_meshes()


## ~70 small meshes per character -> ONE skinned mesh (one surface per material) driven by a
## Skeleton3D whose bones mirror the joints. Moving a character then updates a single visual
## instance instead of dozens. The joint Node3Ds stay (hands, head, accessories, face parts).
static var _weights_pattern := PackedFloat32Array([1.0, 0.0, 0.0, 0.0])

var skel: Skeleton3D
var _bone: Dictionary = {}       # joint name -> bone index


func _batch_meshes() -> void:
	var skip := {}
	for n in j.values():
		skip[n] = true
	for v in accessories.values():
		skip[v] = true
	for k in face:
		var arr: Array = face[k] if face[k] is Array else [face[k]]
		for x in arr:
			skip[x] = true
	skel = Skeleton3D.new()
	skel.name = "Skel"
	add_child(skel)
	_bone.clear()
	var rest_global := {}
	for n in JOINTS:
		var node: Node3D = j[n]
		var idx := skel.add_bone(n)
		_bone[n] = idx
		var parent: Node = node.get_parent()
		var pname: String = parent.name if parent != self else ""
		if pname != "" and _bone.has(_joint_name(parent)):
			skel.set_bone_parent(idx, _bone[_joint_name(parent)])
			rest_global[n] = rest_global[_joint_name(parent)] * node.transform
		else:
			rest_global[n] = node.transform
		skel.set_bone_rest(idx, node.transform)
	skel.reset_bone_poses()
	var groups := {}     # material id -> [material, cast, SurfaceTool]
	var doomed: Array = []
	for n in JOINTS:
		var stack: Array = [[j[n], rest_global[n]]]
		while not stack.is_empty():
			var e: Array = stack.pop_back()
			var nd: Node3D = e[0]
			for ch in nd.get_children():
				if skip.has(ch) or not ch is Node3D or ch.get_script() != null:
					continue
				var cx: Transform3D = e[1] * (ch as Node3D).transform
				if ch is MeshInstance3D:
					var mi := ch as MeshInstance3D
					if mi.mesh == null or mi.material_override == null or not mi.visible or mi.get_child_count() > 0:
						continue
					var key := mi.material_override.get_instance_id()
					if not groups.has(key):
						var st := SurfaceTool.new()
						groups[key] = [mi.material_override, mi.cast_shadow, st]
					for si in mi.mesh.get_surface_count():
						(groups[key][2] as SurfaceTool).append_from(_with_bone(mi.mesh, si, _bone[n]), 0, cx)
					doomed.append(mi)
				elif ch.get_class() == "Node3D":
					stack.append([ch, cx])
	for k in face:   # each eye / brow / mouth: its little parts in one mesh
		var arr2: Array = face[k] if face[k] is Array else [face[k]]
		for x in arr2:
			if x is Node3D and not x is MeshInstance3D:
				MeshKit.batch(x, {}, 0.0, true)
	if doomed.is_empty():
		return
	var am := ArrayMesh.new()
	var cast := GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for key in groups:
		(groups[key][2] as SurfaceTool).commit(am)
		am.surface_set_material(am.get_surface_count() - 1, groups[key][0])
		if groups[key][1] != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF:
			cast = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	var body := MeshInstance3D.new()
	body.name = "Body"
	body.mesh = MeshKit.with_lods(am)
	body.cast_shadow = cast
	skel.add_child(body)
	body.skeleton = NodePath("..")
	for mi in doomed:
		mi.get_parent().remove_child(mi)
		mi.free()


func _joint_name(node: Node) -> String:
	for k in j:
		if j[k] == node:
			return k
	return ""


## A copy of one mesh surface where every vertex follows bone `b` (weight 1).
func _with_bone(m: Mesh, si: int, b: int) -> ArrayMesh:
	var arrays := m.surface_get_arrays(si)
	var nv: int = (arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	var bones := PackedInt32Array()
	bones.resize(nv * 4)
	bones.fill(b)
	while _weights_pattern.size() < nv * 4:
		_weights_pattern.append_array(_weights_pattern)
	arrays[Mesh.ARRAY_BONES] = bones
	arrays[Mesh.ARRAY_WEIGHTS] = _weights_pattern.slice(0, nv * 4)
	var tmp := ArrayMesh.new()
	tmp.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return tmp

func _spring_for(n: String) -> Array:
	if n.begins_with("hip") or n.begins_with("knee") or n.begins_with("foot"):
		return SPRINGS.leg
	if n in ["neck", "head"]:
		return SPRINGS.head
	if n.begins_with("shoulder"):
		return SPRINGS.arm
	if n.begins_with("elbow") or n.begins_with("hand"):
		return SPRINGS.fore
	return SPRINGS.core


func _joint(n: String, parent: Node3D, pos: Vector3) -> Node3D:
	_spring[n] = _spring_for(n)
	_vel[n] = Vector3.ZERO
	if _seed == 0.0:
		_rng.seed = hash(str(appearance_key()))
		_seed = _rng.randf() * 100.0
		_fidget_wait = _rng.randf_range(2.0, 9.0)
	var node := Node3D.new()
	node.name = n
	node.position = pos
	parent.add_child(node)
	j[n] = node
	return node


func _pivot(parent: Node3D, pos: Vector3) -> Node3D:
	var n := Node3D.new()
	n.position = pos
	parent.add_child(n)
	return n


func _build_head(head: Node3D, skin: Material, hair_c: Material, a: Dictionary) -> void:
	var r := 0.155
	var skin_c := Color(a.get("skin", "#e9bb98"))
	MeshKit.add(head, MeshKit.sphere(r, 24), skin, Vector3(0, 0.13, 0)).scale = Vector3(0.96, 1.04, 0.98)
	MeshKit.add(head, MeshKit.sphere(r * 0.82, 20), skin, Vector3(0, 0.075, -0.025)).scale = Vector3(0.95, 0.85, 0.95)   # jaw / chin
	for sx in [-1, 1]:
		MeshKit.add(head, MeshKit.sphere(0.036, 10), skin, Vector3(sx * 0.148, 0.12, 0.012)).scale = Vector3(0.55, 1, 0.85)
		MeshKit.add(head, MeshKit.sphere(0.022, 8), Humanoid.cmat(skin_c.lerp(Color(1.0, 0.45, 0.45), 0.4), 0.7, 0.0), Vector3(sx * 0.088, 0.095, -0.118)).scale = Vector3(1.2, 0.8, 0.5)
	MeshKit.add(head, MeshKit.sphere(0.03, 12), Humanoid.cmat(skin_c.darkened(0.06), 0.55, 0.2), Vector3(0, 0.115, -0.158)).scale = Vector3(0.95, 1.15, 1.25)
	# eyes: sclera + iris + pupil + highlight, on pivots the face animation can scale (blink)
	var hseed := int(Color(a.get("hair_color", "#333333")).h * 100.0 + Color(a.get("skin", "#888888")).v * 50.0)
	var iris_c: Color = [Color(0.36, 0.22, 0.12), Color(0.2, 0.45, 0.75), Color(0.25, 0.5, 0.3), Color(0.45, 0.32, 0.18)][hseed % 4]
	var eyes: Array = []
	var brows: Array = []
	for sx in [-1, 1]:
		var ep := _pivot(head, Vector3(sx * 0.056, 0.152, -0.132))
		ep.scale = Vector3(1, 1.15, 1)
		MeshKit.add(ep, MeshKit.sphere(0.031, 12), Humanoid.cmat(Color(0.99, 0.99, 0.99), 0.25, 0.0), Vector3.ZERO).scale = Vector3(1, 1, 0.6)
		MeshKit.add(ep, MeshKit.sphere(0.019, 10), Humanoid.cmat(iris_c, 0.3, 0.0), Vector3(0, -0.002, -0.015)).scale = Vector3(1, 1, 0.5)
		MeshKit.add(ep, MeshKit.sphere(0.0105, 8), Humanoid.cmat(Color(0.03, 0.03, 0.04), 0.15, 0.0), Vector3(0, -0.002, -0.0235)).scale = Vector3(1, 1, 0.5)
		MeshKit.add(ep, MeshKit.sphere(0.0045, 6), Mats.unshaded(Color(1, 1, 1)), Vector3(0.006, 0.006, -0.027))
		eyes.append(ep)
		var bp := _pivot(head, Vector3(sx * 0.058, 0.195, -0.142))
		MeshKit.add(bp, MeshKit.capsule(0.012, 0.064), hair_c, Vector3.ZERO, Vector3(0, 0, 90))
		brows.append(bp)
	var mouth := _pivot(head, Vector3(0, 0.062, -0.146))
	MeshKit.add(mouth, MeshKit.capsule(0.011, 0.062), Humanoid.cmat(Color(0.22, 0.05, 0.07), 0.5, 0.0), Vector3.ZERO, Vector3(0, 0, 90))
	face = {"eyes": eyes, "brows": brows, "mouth": mouth}
	_build_hair(head, hair_c, r, String(a.get("hair", "short")))
	match a.get("beard", ""):
		"mustache":
			for sx in [-1, 1]:
				var m := MeshKit.add(head, MeshKit.capsule(0.017, 0.07), hair_c, Vector3(sx * 0.028, 0.085, -0.155))
				m.rotation = Vector3(0, 0, sx * 1.25)
		"beard":
			MeshKit.add(head, MeshKit.sphere(0.13, 16, 0.75), hair_c, Vector3(0, 0.045, -0.055)).scale = Vector3(1.05, 0.95, 1.0)
			for sx in [-1, 1]:
				MeshKit.add(head, MeshKit.capsule(0.015, 0.06), hair_c, Vector3(sx * 0.028, 0.088, -0.158), Vector3(0, 0, sx * 70))
	if a.get("glasses", false):
		var fm := Humanoid.cmat(Color(0.08, 0.08, 0.1), 0.3, 0.0, 0.4)
		var lens := StandardMaterial3D.new()
		lens.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		lens.albedo_color = Color(0.75, 0.88, 1.0, 0.18)
		lens.roughness = 0.05
		for sx in [-1, 1]:
			MeshKit.add(head, MeshKit.torus(0.028, 0.037, 16), fm, Vector3(sx * 0.056, 0.152, -0.158), Vector3(90, 0, 0))
			MeshKit.add(head, MeshKit.cylinder(0.03, 0.002, 16), lens, Vector3(sx * 0.056, 0.152, -0.158), Vector3(90, 0, 0), false)
			MeshKit.add(head, MeshKit.rounded_box(Vector3(0.006, 0.006, 0.14), 0.002, 1), fm, Vector3(sx * 0.093, 0.155, -0.09))
		MeshKit.add(head, MeshKit.rounded_box(Vector3(0.036, 0.007, 0.007), 0.003, 1), fm, Vector3(0, 0.158, -0.162))
	# disguise moustache (hidden until worn) + cosmetic slots
	var dm := Node3D.new()
	head.add_child(dm)
	for sx in [-1, 1]:
		var piece := MeshKit.add(dm, MeshKit.capsule(0.03, 0.12), Humanoid.cmat(Color(0.15, 0.08, 0.05), 0.8, 0.0), Vector3(sx * 0.04, 0.085, -0.165))
		piece.rotation = Vector3(0, 0, sx * 1.2)
	dm.visible = false
	accessories["disguise"] = dm
	var hat := Node3D.new()
	head.add_child(hat)
	MeshKit.add(hat, MeshKit.cylinder(0.24, 0.02, 24), Humanoid.cmat(Color(0.1, 0.1, 0.1), 0.6), Vector3(0, 0.27, 0))
	MeshKit.add(hat, MeshKit.cylinder(0.14, 0.17, 24, 0.13), Humanoid.cmat(Color(0.1, 0.1, 0.1), 0.6), Vector3(0, 0.36, 0))
	MeshKit.add(hat, MeshKit.cylinder(0.142, 0.035, 24), Humanoid.cmat(Color(0.7, 0.1, 0.1), 0.6), Vector3(0, 0.3, 0))
	hat.visible = false
	accessories["chapeau"] = hat
	var sun := Node3D.new()
	head.add_child(sun)
	for sx in [-1, 1]:
		MeshKit.add(sun, MeshKit.sphere(0.036, 12, 0.7), Humanoid.cmat(Color(0.02, 0.02, 0.02), 0.05, 0.5, 0.6), Vector3(sx * 0.056, 0.152, -0.162))
	MeshKit.add(sun, MeshKit.rounded_box(Vector3(0.04, 0.008, 0.008), 0.003, 1), Humanoid.cmat(Color(0.02, 0.02, 0.02), 0.2), Vector3(0, 0.16, -0.165))
	sun.visible = false
	accessories["lunettes"] = sun


## Hair with volume: a skull cap plus clumps, fringe and style-specific shapes.
func _build_hair(head: Node3D, hair_c: Material, r: float, style: String) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(style) + int(r * 1000)
	var hc := Vector3(0, 0.138, 0.006)
	var shell := func(front: float, side: float, back: float, wave := 0.0, wn := 6, rad := 1.09, part := 0.0) -> MeshInstance3D:
		var mi := MeshKit.add(head, MeshKit.hair_shell(r * rad, front, side, back, wave, wn, 30, part), hair_c, hc)
		mi.scale = Vector3(0.97, 1.06, 1.0)
		return mi
	match style:
		"short":
			shell.call(30.0, 12.0, -38.0, 7.0, 7)
			# soft quiff swept to one side
			var q := MeshKit.add(head, MeshKit.loft([[-0.09, 0.03, 0.05], [0.0, 0.045, 0.06, 0.0], [0.08, 0.03, 0.05]], 12, 3, 0.03, 0.03), hair_c, Vector3(0.01, 0.268, -0.06))
			q.rotation = Vector3(0.35, 0.0, PI * 0.5 - 0.15)
		"slick":
			shell.call(38.0, 14.0, -36.0, 0.0, 6, 1.075, 1.0)
		"messy":
			shell.call(28.0, 10.0, -38.0, 10.0, 9)
			for i in 9:
				var a := rng.randf() * TAU
				var spike := MeshKit.add(head, MeshKit.loft([[0.0, 0.026, 0.026], [0.06, 0.012, 0.012]], 8, 2, 0.01, 0.012), hair_c,
					Vector3(cos(a) * 0.07, 0.25 + rng.randf() * 0.03, sin(a) * 0.07 + 0.02))
				spike.rotation = Vector3(-sin(a) * 0.9, 0, -cos(a) * 0.9)
		"bun", "ponytail", "long":
			shell.call(34.0, -2.0 if style != "long" else -25.0, -42.0, 5.0, 3, 1.09, 0.6)
			if style != "long":
				for sx in [-1, 1]:
					MeshKit.add(head, MeshKit.loft([[0.0, 0.018, 0.026], [-0.07, 0.02, 0.028], [-0.12, 0.01, 0.016]], 10, 3, 0.02, 0.012), hair_c,
						Vector3(sx * 0.15, 0.19, -0.06), Vector3(0, 0, sx * -4))
			if style == "bun":
				MeshKit.add(head, MeshKit.sphere(0.075, 18), hair_c, Vector3(0, 0.31, 0.09))
				MeshKit.add(head, MeshKit.torus(0.06, 0.075, 18), Humanoid.cmat(Color(0.85, 0.2, 0.3), 0.5), Vector3(0, 0.29, 0.07), Vector3(40, 0, 0))
			elif style == "ponytail":
				MeshKit.add(head, MeshKit.torus(0.025, 0.04, 12), Humanoid.cmat(Color(0.2, 0.4, 0.9), 0.5), Vector3(0, 0.2, 0.16), Vector3(70, 0, 0))
				var pt := MeshKit.add(head, MeshKit.loft([[0.0, 0.04, 0.035], [-0.1, 0.052, 0.045, 0.02], [-0.24, 0.04, 0.034, 0.03], [-0.32, 0.014, 0.014, 0.02]],
					12, 3, 0.03, 0.01), hair_c, Vector3(0, 0.2, 0.17), Vector3(20, 0, 0))
				accessories["ponytail"] = pt
			else:
				# long hair falling down the back, wider at the shoulders, rounded ends
				MeshKit.add(head, MeshKit.loft([[0.16, 0.13, 0.06, 0.06], [0.02, 0.16, 0.07, 0.085], [-0.14, 0.16, 0.055, 0.1], [-0.2, 0.14, 0.03, 0.1]],
					20, 3, 0.04, 0.03), hair_c, Vector3(0, 0.12, 0.0))
		"curly":
			shell.call(36.0, 12.0, -30.0, 0.0, 6, 1.06)
			for i in 30:
				var ang := rng.randf() * TAU
				var el := rng.randf_range(-0.2, 1.3)
				var p := Vector3(cos(ang) * cos(el), sin(el), sin(ang) * cos(el)) * (r * 1.08)
				if p.z < -0.05 and p.y < 0.08:
					continue
				MeshKit.add(head, MeshKit.sphere(0.058 + rng.randf() * 0.015, 14), hair_c, Vector3(p.x, 0.15 + p.y, p.z + 0.02))
		"bald":
			MeshKit.add(head, MeshKit.sphere(r * 1.0, 24), Humanoid.cmat(Color(look.get("skin", "#e9bb98")).lightened(0.05), 0.35, 0.4), Vector3(0, 0.15, 0.005))
			# horseshoe fringe around the back of the head (overlapping soft tufts read as one band)
			for i in 15:
				var ang2 := PI * 0.12 + i * PI * 0.76 / 14.0
				MeshKit.add(head, MeshKit.sphere(0.042, 14), hair_c, Vector3(cos(ang2) * 0.148, 0.125, sin(ang2) * 0.13 + 0.015)).scale = Vector3(1.1, 0.75, 1.1)
		_:
			shell.call(32.0, 10.0, -38.0)


func appearance_key() -> String:
	return "%s|%s|%s|%s" % [look.get("skin", ""), look.get("shirt", ""), look.get("hair", ""), get_instance_id()]


func set_accessory(id: String, on: bool) -> void:
	if accessories.has(id):
		accessories[id].visible = on
	if id == "cravate_or" and accessories.has("tie"):
		accessories.tie.material_override = Mats.color(Color(1.0, 0.78, 0.15), 0.25, 0.8) if on else Mats.hex(look.get("tie", "#b81f2c"), 0.5)


# ------------------------------------------------------------------ animation
func _process(delta: float) -> void:
	# far away characters animate at a lower rate (55 people on screen)
	# animation level of detail: full rate up close, less often far away, rarely off screen
	_lod_acc += delta
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam:
		var gp := global_position
		var d2 := cam.global_position.distance_squared_to(gp)
		var period := 0.0
		if d2 > 4.0 and not cam.is_position_in_frustum(gp + Vector3(0, 1.0, 0)):
			period = 0.25
		elif d2 > 1600.0:
			period = 0.1
		elif d2 > 625.0:
			period = 0.066
		elif d2 > 196.0:
			period = 0.033
		if _lod_acc < period:
			return
		_face_on = d2 < 400.0
	delta = minf(_lod_acc, 0.25)
	_lod_acc = 0.0
	_t += delta
	_update_fidget(delta)
	var pose := _compute_pose()
	var steps := clampi(int(ceil(delta / 0.025)), 1, 10)
	var h := delta / steps
	for n in pose:
		if n.begins_with("_"):
			continue
		var target: Vector3 = pose[n]
		var sp: Array = _spring.get(n, SPRINGS.core)
		var w: float = sp[0]
		var z: float = sp[1]
		var x: Vector3 = _cur[n]
		var v: Vector3 = _vel.get(n, Vector3.ZERO)
		for i in steps:
			v += ((target - x) * (w * w) - v * (2.0 * z * w)) * h
			x += v * h
		_vel[n] = v
		if not x.is_equal_approx(_cur[n]):   # untouched joints cost nothing to the engine
			(j[n] as Node3D).rotation = x
			if skel and n != "pelvis":
				skel.set_bone_pose_rotation(_bone[n], Quaternion.from_euler(x))
		_cur[n] = x
	var pel := j.pelvis as Node3D
	var py: float = pose.get("_pelvis_y", _pelvis_base)
	for i in steps:
		_py_vel += ((py - pel.position.y) * 400.0 - _py_vel * (2.0 * (0.45 if gait == "bouncy" else 0.75) * 20.0)) * h
		pel.position.y += _py_vel * h
	pel.position.z = lerpf(pel.position.z, float(pose.get("_pelvis_z", 0.0)), clampf(delta * 14.0, 0.0, 1.0))
	# lean into turns (whole body, pivoting on the feet)
	var bank_t := clampf(turn_rate * 0.045 * clampf(speed / 1.8, 0.0, 1.0), -0.22, 0.22) if fall < 0.05 and sit < 0.3 else 0.0
	_bank = lerpf(_bank, bank_t, clampf(delta * 6.0, 0.0, 1.0))
	rotation.z = _bank
	# falling: whole body pivots around the feet
	rotation.x = fall * PI * 0.5 * fall_dir + spin
	position.y = fall * 0.12 + absf(sin(spin * 0.5)) * 0.6
	position.z = 0.0
	# whole-body silliness: helicopter spin, victory jumps
	if emote == "helicopter" and fall < 0.1:
		_heli = wrapf(_heli + delta * minf(emote_t * 6.0, 14.0), -PI, PI)
	elif _heli != 0.0:
		_heli = 0.0 if absf(_heli) < 0.15 else _heli * maxf(0.0, 1.0 - delta * 12.0)
	if _heli != 0.0:
		(j.pelvis as Node3D).rotation.y += _heli
	if skel:
		var pn := j.pelvis as Node3D
		skel.set_bone_pose_rotation(0, Quaternion.from_euler(pn.rotation))
		skel.set_bone_pose_position(0, pn.position)
	if fall < 0.1 and sit < 0.3:
		match emote:
			"victory":
				position.y += absf(sin(emote_t * 7.0)) * 0.22
			"tantrum", "chicken":
				position.y += absf(sin(emote_t * 8.0)) * 0.04
			"sneeze":
				if emote_t > 1.2 and emote_t < 1.6:
					position.y += sin((emote_t - 1.2) / 0.4 * PI) * 0.25
			"double_take":
				if emote_t > 0.55 and emote_t < 0.85:
					position.y += sin((emote_t - 0.55) / 0.3 * PI) * 0.08
	# jump scare: straight up in the air (even out of a chair), then a wobbly landing
	if emote == "startle" and fall < 0.1 and emote_t < 0.6:
		position.y += sin(emote_t / 0.6 * PI) * (0.5 if sit < 0.3 else 0.3)
	if roll > 0.0:
		# forward roll: one turn around the tucked body's centre (~0.45 m up)
		var a := -TAU * roll
		var piv := Vector3(0, 0.42, 0)
		var off := piv - Basis(Vector3.RIGHT, a) * piv
		rotation.x = a
		position.y = off.y
		position.z = off.z
	if _face_on:
		_face(delta)


func _compute_pose() -> Dictionary:
	var p := {}
	for n in JOINTS:
		p[n] = Vector3.ZERO
	if roll > 0.0:
		crouch = maxf(crouch, minf(sin(roll * PI) * 1.4, 1.0))
	var run := clampf((speed - 2.0) / 1.5, 0.0, 1.0)
	var walk := clampf(speed / 1.4, 0.0, 1.0) * (1.0 - sit)
	var amp := lerpf(0.42, 0.78, run) * walk
	var s := sin(phase)
	var c := cos(phase)
	var g: Dictionary = GAITS.get(gait, GAITS.normal)
	var gw := walk * (1.0 - run * 0.6)        # personality fades a bit when running
	# --- locomotion
	var knee_lift := lerpf(0.7 * float(g.knee), 1.3, run)
	var splay := float(g.splay) * (1.0 - sit)
	p.hip_l = Vector3(amp * s, splay, 0)
	p.hip_r = Vector3(-amp * s, -splay, 0)
	p.knee_l = Vector3(-(0.08 + knee_lift * maxf(0.0, c)) * walk, 0, 0)
	p.knee_r = Vector3(-(0.08 + knee_lift * maxf(0.0, -c)) * walk, 0, 0)
	# feet: keep the sole flat, then push off with the toes when the leg is behind
	p.foot_l = Vector3(-(p.hip_l.x + p.knee_l.x) * 0.5 + 0.35 * walk * maxf(0.0, -s) * maxf(0.0, -c), 0, 0)
	p.foot_r = Vector3(-(p.hip_r.x + p.knee_r.x) * 0.5 + 0.35 * walk * maxf(0.0, s) * maxf(0.0, c), 0, 0)
	var arm := amp * 0.8 * lerpf(float(g.arm), 1.4, run)
	p.shoulder_l = Vector3(-arm * s, 0, -0.08)
	p.shoulder_r = Vector3(arm * s, 0, 0.08)
	# elbows bend more on the forward swing (follow-through)
	var eb := 0.15 + run * 1.1 + gw * float(g.elbow) + walk * 0.12
	p.elbow_l = Vector3(eb + 0.3 * walk * maxf(0.0, -s), 0, 0)
	p.elbow_r = Vector3(eb + 0.3 * walk * maxf(0.0, s), 0, 0)
	# hips twist with the leading leg, shoulders counter-rotate, the hips rock side to side
	var tw := float(g.twist) * gw
	p.pelvis = Vector3(0, -0.1 * tw * amp * s, 0.035 * float(g.sway) * gw * s)
	p.spine = Vector3(-0.05 * walk - 0.22 * run + float(g.lean) * gw, 0.12 * amp * s * (0.6 + tw * 0.4), -p.pelvis.z * 0.45)
	p.chest = Vector3(0, -0.1 * amp * s * (0.6 + tw * 0.6), 0)
	if gait == "swagger":
		p.shoulder_l.z -= 0.12 * gw * (1.0 + s)
		p.shoulder_r.z += 0.12 * gw * (1.0 - s)
	elif gait == "sneaky":
		p.shoulder_l = Vector3(0.55 - arm * s * 0.3, 0, -0.15)
		p.shoulder_r = Vector3(0.55 + arm * s * 0.3, 0, 0.15)
	# leaning into acceleration / braking
	p.spine.x -= clampf(accel * 0.06, -0.2, 0.25)
	# vertical bob: lowest with the legs apart, highest when they pass each other
	p._pelvis_y = _pelvis_base - 0.035 * float(g.bounce) * absf(s) * walk - 0.04 * run
	if gait == "bouncy" and walk > 0.1:
		p._pelvis_y += 0.05 * gw * (1.0 - absf(s))
	# cartoon running styles
	if run > 0.3:
		var r := (run - 0.3) / 0.7
		match gait:
			"sneaky":   # panic run: arms flailing over the head
				p.shoulder_l = p.shoulder_l.lerp(Vector3(2.7 + sin(_t * 17.0) * 0.5, 0, -0.5), r)
				p.shoulder_r = p.shoulder_r.lerp(Vector3(2.7 + cos(_t * 17.0) * 0.5, 0, 0.5), r)
				p.elbow_l = p.elbow_l.lerp(Vector3(0.3, 0, 0), r)
				p.elbow_r = p.elbow_r.lerp(Vector3(0.3, 0, 0), r)
			"waddle":   # penguin: arms out, flapping
				p.shoulder_l = p.shoulder_l.lerp(Vector3(0.2, 0, -0.9 - absf(s) * 0.4), r)
				p.shoulder_r = p.shoulder_r.lerp(Vector3(0.2, 0, 0.9 + absf(s) * 0.4), r)
				p.elbow_l = p.elbow_l.lerp(Vector3(0.1, 0, 0), r)
				p.elbow_r = p.elbow_r.lerp(Vector3(0.1, 0, 0), r)
			"bouncy":   # high knees
				p.hip_l.x += 0.35 * r * maxf(0.0, s)
				p.hip_r.x += 0.35 * r * maxf(0.0, -s)
	# head stays level and looks ahead while the body twists and rocks
	p.neck = Vector3(0, -(p.spine.y + p.chest.y + p.pelvis.y) * 0.75, -(p.pelvis.z + p.spine.z) * 0.6)
	# idle breathing + posture
	var breathe := sin(_t * 1.8 + _seed) * 0.02
	p.chest.x += breathe - posture * 0.04
	p.neck.x += posture * -0.05
	# standing still: slow weight shift from one leg to the other
	var still := (1.0 - clampf(speed / 0.4, 0.0, 1.0)) * (1.0 - sit) * (1.0 - crouch)
	if still > 0.0 and gait != "stiff":
		var ws := sin(_t * 0.42 + _seed)
		p.pelvis.z += ws * 0.035 * still
		p.spine.z -= ws * 0.03 * still
		p.hip_l.z -= ws * 0.03 * still
		p.hip_r.z -= ws * 0.03 * still
		p.knee_l.x -= maxf(0.0, ws) * 0.18 * still
		p.knee_r.x -= maxf(0.0, -ws) * 0.18 * still
		p.hip_l.x += maxf(0.0, ws) * 0.09 * still
		p.hip_r.x += maxf(0.0, -ws) * 0.09 * still
		if gait == "bouncy":
			p._pelvis_y = float(p._pelvis_y) + absf(sin(_t * 2.6)) * 0.015 * still
	if posture > 0.5 and walk > 0.1 and not carrying:
		# director: hands behind the back while walking
		p.shoulder_l = Vector3(-0.35, 0, -0.25)
		p.shoulder_r = Vector3(-0.35, 0, 0.25)
		p.elbow_l = Vector3(0.9, 0, 0.6)
		p.elbow_r = Vector3(0.9, 0, -0.6)
	elif posture < -0.3 and walk < 0.1:
		p.spine.x += 0.08
		p.neck.y = sin(_t * 0.9) * 0.6  # nervous glances
	# --- crouch
	if crouch > 0.0:
		p._pelvis_y = lerpf(p._pelvis_y, 0.55, crouch)
		p.hip_l.x += 1.25 * crouch
		p.hip_r.x += 1.25 * crouch
		p.knee_l.x -= 1.9 * crouch
		p.knee_r.x -= 1.9 * crouch
		p.foot_l.x += 0.6 * crouch
		p.foot_r.x += 0.6 * crouch
		p.spine.x -= 0.45 * crouch
		p.neck.x += 0.35 * crouch
	# --- sitting
	if sit > 0.0:
		var low := 1.0 if seat_low else 0.0
		p._pelvis_y = lerpf(p._pelvis_y, 0.58 - 0.18 * low, sit)
		p._pelvis_z = 0.06 * sit
		for side in ["l", "r"]:
			var spread := 0.08 if side == "l" else -0.08
			p["hip_" + side] = (p["hip_" + side] as Vector3).lerp(Vector3(1.5 + 0.35 * low, 0, spread), sit)
			p["knee_" + side] = (p["knee_" + side] as Vector3).lerp(Vector3(-1.45 - 0.25 * low, 0, 0), sit)
			p["foot_" + side] = (p["foot_" + side] as Vector3).lerp(Vector3(0.0, 0, 0), sit)
		p.spine = p.spine.lerp(Vector3(0.12, 0, 0), sit)
		if not typing:
			p.shoulder_l = p.shoulder_l.lerp(Vector3(0.35, 0, -0.1), sit)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(0.35, 0, 0.1), sit)
			p.elbow_l = p.elbow_l.lerp(Vector3(0.7, 0, 0), sit)
			p.elbow_r = p.elbow_r.lerp(Vector3(0.7, 0, 0), sit)
	# --- hands busy
	if typing:
		var jit := sin(_t * 23.0) * 0.06
		p.shoulder_l = Vector3(0.75 + jit, 0, -0.12)
		p.shoulder_r = Vector3(0.75 - jit, 0, 0.12)
		p.elbow_l = Vector3(0.95, 0, 0.25)
		p.elbow_r = Vector3(0.95, 0, -0.25)
		p.neck.x += 0.15
		p.spine.x -= 0.08
	elif carrying:
		p.shoulder_l = Vector3(1.15, 0, -0.25)
		p.shoulder_r = Vector3(1.15, 0, 0.25)
		p.elbow_l = Vector3(0.45, 0, 0.35)
		p.elbow_r = Vector3(0.45, 0, -0.35)
		p.spine.x += 0.06
	elif busy:
		var w := sin(_t * 9.0) * 0.15
		p.shoulder_l = Vector3(1.0 + w, 0, -0.15)
		p.shoulder_r = Vector3(1.0 - w, 0, 0.15)
		p.elbow_l = Vector3(0.8, 0, 0.2)
		p.elbow_r = Vector3(0.8, 0, -0.2)
		p.spine.x -= 0.25
		p.neck.x += 0.3
	if talking > 0.0 and emote == "" and not typing and not carrying and sit < 0.5:
		# talking with the hands (both, out of sync) and nodding
		p.shoulder_r.x += 0.4 + sin(_t * 5.0 + _seed) * 0.25
		p.elbow_r.x += 0.6 + sin(_t * 4.0) * 0.3
		p.shoulder_r.z += 0.2
		p.shoulder_l.x += 0.25 + sin(_t * 3.3 + 1.0) * 0.2
		p.elbow_l.x += 0.5 + sin(_t * 2.7) * 0.25
		p.shoulder_l.z -= 0.15
		p.neck.x += sin(_t * 3.1) * 0.06
		p.neck.z += sin(_t * 1.7) * 0.05
	# --- idle habits
	if _fidget != "" and emote == "":
		_apply_fidget(p)
	# --- look at
	if look_target != Vector3.INF and fall < 0.1:
		var to := global_transform.affine_inverse() * look_target
		var head_h := lerpf(1.55, 1.15, sit)
		var yaw := atan2(-to.x, -to.z)
		var dist := Vector2(to.x, to.z).length()
		var pitch := atan2(to.y - head_h, maxf(dist, 0.2))
		yaw = clampf(yaw, -1.3, 1.3)
		p.neck.y += yaw * 0.6
		p.head = Vector3(clampf(pitch, -0.7, 0.6), yaw * 0.4, 0)
		p.chest.y += yaw * 0.2
	# --- emotes
	_apply_emote(p)
	# --- stumble: windmill
	if stumble > 0.0:
		var wm := sin(_t * 18.0)
		p.spine.x -= 0.5 * stumble
		p.shoulder_l = p.shoulder_l.lerp(Vector3(1.8 + wm, 0, -1.2), stumble)
		p.shoulder_r = p.shoulder_r.lerp(Vector3(1.8 - wm, 0, 1.2), stumble)
	# --- lying on the floor
	if fall > 0.5:
		var f := (fall - 0.5) * 2.0
		p.shoulder_l = p.shoulder_l.lerp(Vector3(0.3, 0, -1.3), f)
		p.shoulder_r = p.shoulder_r.lerp(Vector3(0.3, 0, 1.3), f)
		p.hip_l = p.hip_l.lerp(Vector3(0.2, 0, -0.25), f)
		p.hip_r = p.hip_r.lerp(Vector3(0.1, 0, 0.25), f)
		p.knee_l = p.knee_l.lerp(Vector3(-0.3, 0, 0), f)
		p.neck = p.neck.lerp(Vector3(0.3 * -fall_dir, sin(_t * 2) * 0.3, 0), f)
	if getting_up > 0.0:
		# kneel-and-push transition
		var gu := sin(getting_up * PI)
		p.hip_l.x += 1.4 * gu
		p.knee_l.x -= 1.8 * gu
		p.hip_r.x += 0.4 * gu
		p.knee_r.x -= 1.2 * gu
		p.spine.x -= 0.6 * gu
		p.shoulder_l.x += 0.8 * gu
		p.shoulder_r.x += 0.8 * gu
	return p


func _can_fidget() -> bool:
	return emote == "" and speed < 0.2 and not typing and not carrying and not busy and crouch < 0.05 and fall < 0.05 \
		and talking <= 0.0 and roll <= 0.0 and stumble <= 0.0 and getting_up <= 0.0 and (sit < 0.05 or sit > 0.95)


func _update_fidget(delta: float) -> void:
	if _fidget != "":
		_fidget_t += delta
		if _fidget_t > _fidget_len or not _can_fidget():
			_fidget = ""
			_fidget_wait = _rng.randf_range(4.0, 12.0)
		return
	if not _can_fidget():
		_fidget_wait = maxf(_fidget_wait, 1.5)
		return
	_fidget_wait -= delta
	if _fidget_wait > 0.0:
		return
	var options: Array = []
	for k in FIDGETS:
		if sit < 0.5 or FIDGETS[k][2]:
			options.append(k)
	if posture > 0.5:   # the boss is too proud for most of these
		options = options.filter(func(k): return k in ["check_watch", "look_around", "arms_crossed", "pull_belt", "scratch_head"])
	_fidget = options[_rng.randi() % options.size()]
	_fidget_t = 0.0
	_fidget_len = _rng.randf_range(float(FIDGETS[_fidget][0]), float(FIDGETS[_fidget][1]))


## Idle habits. The envelope k eases in and out so they blend with the rest of the pose.
func _apply_fidget(p: Dictionary) -> void:
	var t := _fidget_t
	var k := clampf(minf(t / 0.35, (_fidget_len - t) / 0.35), 0.0, 1.0)
	var standing := sit < 0.5
	match _fidget:
		"scratch_head":
			p.shoulder_r = p.shoulder_r.lerp(Vector3(2.2, 0, 0.7), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(2.2 + sin(_t * 18.0) * 0.15, 0, -0.6), k)
			p.neck.z += 0.15 * k
			p.neck.x -= 0.15 * k
		"check_watch":
			p.shoulder_l = p.shoulder_l.lerp(Vector3(1.0, 0, -0.1), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(1.6, 0, 0.9), k)
			p.neck.x -= 0.5 * k
			p.neck.y += 0.25 * k
		"look_around":
			p.neck.y += sin(t * 1.6) * 0.9 * k
			p.head.x += sin(t * 2.3) * 0.12 * k
			p.chest.y += sin(t * 1.6) * 0.15 * k
		"tap_foot":
			p.foot_r.x += (-0.35 + absf(sin(_t * 9.0)) * 0.35) * k
			p.hip_r.x += 0.12 * k
			p.shoulder_l = p.shoulder_l.lerp(Vector3(0.9, 0, -0.1), k)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(0.9, 0, 0.1), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(2.0, 0, 0.9), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(2.0, 0, -0.9), k)
		"pick_nose":
			p.shoulder_r = p.shoulder_r.lerp(Vector3(1.95, 0, -0.05), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(2.7 + sin(_t * 14.0) * 0.06, 0, -0.35), k)
			p.neck.x -= 0.15 * k
			p.neck.y += sin(_t * 0.9) * 0.3 * k   # making sure nobody is looking
		"scratch_butt":
			p.shoulder_r = p.shoulder_r.lerp(Vector3(-0.55, 0, 0.35), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(0.6 + sin(_t * 16.0) * 0.25, 0, -0.2), k)
			p.spine.y -= 0.2 * k
			p.pelvis.z += sin(_t * 8.0) * 0.03 * k
		"crack_back":
			p.shoulder_l = p.shoulder_l.lerp(Vector3(-0.4, 0, -0.55), k)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(-0.4, 0, 0.55), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(1.3, 0, 0), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(1.3, 0, 0), k)
			p.spine.x += 0.35 * k
			p.neck.x += 0.45 * k
		"pull_belt":
			p.shoulder_l = p.shoulder_l.lerp(Vector3(0.3, 0, -0.25), k)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(0.3, 0, 0.25), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(1.1, 0, 0.6), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(1.1, 0, -0.6), k)
			if standing:
				p._pelvis_y = float(p._pelvis_y) + maxf(0.0, sin(t * 7.0)) * 0.05 * k
		"sniff_armpit":
			p.shoulder_l = p.shoulder_l.lerp(Vector3(0.6, 0, -1.9), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(1.6, 0, 0.0), k)
			p.chest.z -= 0.12 * k
			p.neck.y += 0.95 * k
			p.neck.z += 0.2 * k
			p.neck.x -= 0.6 * k
		"arms_crossed":
			p.shoulder_l = p.shoulder_l.lerp(Vector3(0.85, 0, -0.1), k)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(0.95, 0, 0.1), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(2.0, 0, 0.95), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(2.0, 0, -0.95), k)
			p.spine.x += 0.06 * k
		"hands_head":
			p.shoulder_l = p.shoulder_l.lerp(Vector3(2.6, 0, -0.75), k)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(2.6, 0, 0.75), k)
			p.elbow_l = p.elbow_l.lerp(Vector3(2.4, 0, 0.0), k)
			p.elbow_r = p.elbow_r.lerp(Vector3(2.4, 0, 0.0), k)
			p.spine.x += 0.2 * k
			p.neck.x += 0.15 * k
		"yawn":
			var y := sin(clampf(t / _fidget_len, 0.0, 1.0) * PI)
			p.shoulder_r = p.shoulder_r.lerp(Vector3(1.5, 0, 0.3), y * k)
			p.elbow_r = p.elbow_r.lerp(Vector3(2.2, 0, -0.5), y * k)
			p.neck.x += 0.4 * y * k
			p.spine.x += 0.12 * y * k


func _apply_emote(p: Dictionary) -> void:
	if emote == "":
		return
	var t := _t
	match emote:
		"panic":
			p.shoulder_l = Vector3(2.6 + sin(t * 16) * 0.4, 0, -0.6)
			p.shoulder_r = Vector3(2.6 + cos(t * 16) * 0.4, 0, 0.6)
			p.elbow_l = Vector3(0.3, 0, 0)
			p.elbow_r = Vector3(0.3, 0, 0)
			p.neck.y = sin(t * 9) * 0.5
		"angry":
			p.shoulder_l = Vector3(0.9, 0, -0.5)
			p.shoulder_r = Vector3(0.9 + absf(sin(t * 10)) * 0.5, 0, 0.5)
			p.elbow_l = Vector3(1.6, 0, 0.3)
			p.elbow_r = Vector3(1.8, 0, -0.3)
			p.spine.x -= 0.15
			p.neck.x += 0.1 + sin(t * 10) * 0.05
		"laugh":
			p.spine.x += 0.25 + absf(sin(t * 12)) * 0.12
			p.neck.x -= 0.35
			p.shoulder_l = Vector3(0.6, 0, -0.2)
			p.elbow_l = Vector3(1.4, 0, 0.8)
			p.shoulder_r = Vector3(0.5, 0, 0.3)
			p.elbow_r = Vector3(1.0, 0, -0.5)
		"surprised":
			p.shoulder_l = Vector3(0.4, 0, -1.2)
			p.shoulder_r = Vector3(0.4, 0, 1.2)
			p.elbow_l = Vector3(0.6, 0, 0)
			p.elbow_r = Vector3(0.6, 0, 0)
			p.spine.x += 0.15
			p.neck.x -= 0.2
			p._pelvis_y = float(p._pelvis_y) + maxf(0.0, sin(minf(emote_t * 6.0, PI))) * 0.08
		"suspicious":
			p.shoulder_r = Vector3(1.0, 0, 0.35)
			p.elbow_r = Vector3(2.0, 0, -0.4)
			p.shoulder_l = Vector3(0.3, 0, -0.1)
			p.elbow_l = Vector3(1.3, 0, 0.7)
			p.spine.x -= 0.12
			p.neck.z = 0.2
		"embarrassed":
			p.shoulder_r = Vector3(2.4, 0, 0.6)
			p.elbow_r = Vector3(1.8, 0, -0.4)
			p.neck.x += 0.4
			p.spine.x -= 0.05
		"point":
			p.shoulder_r = Vector3(1.55, 0, 0.1)
			p.elbow_r = Vector3(0.05, 0, 0)
			p.spine.y = -0.2
		"shrug":
			p.shoulder_l = Vector3(0.3, 0, -0.8)
			p.shoulder_r = Vector3(0.3, 0, 0.8)
			p.elbow_l = Vector3(1.4, 0, 0.6)
			p.elbow_r = Vector3(1.4, 0, -0.6)
			p.neck.z = 0.15
		"phone":
			p.shoulder_r = Vector3(1.2, 0, 0.6)
			p.elbow_r = Vector3(2.3, 0, -0.3)
			p.shoulder_l = Vector3(0.2 + sin(t * 2) * 0.3, 0, -0.2)
			p.elbow_l = Vector3(0.6, 0, 0)
		"drink":
			p.shoulder_r = Vector3(1.0 + sin(t * 1.5) * 0.4, 0, 0.3)
			p.elbow_r = Vector3(2.0, 0, -0.3)
		"dance":
			p.spine.y = sin(t * 6) * 0.4
			p.shoulder_l = Vector3(2.0 + sin(t * 6) * 0.6, 0, -0.5)
			p.shoulder_r = Vector3(2.0 - sin(t * 6) * 0.6, 0, 0.5)
			p._pelvis_y = float(p._pelvis_y) - absf(sin(t * 6)) * 0.06
		"sleep":
			p.neck.x += 0.9
			p.spine.x -= 0.4
		"wave":
			p.shoulder_r = Vector3(2.6, 0, 0.4)
			p.elbow_r = Vector3(0.4 + sin(t * 10) * 0.4, 0, 0)
		"search":
			p.spine.x -= 0.5
			p.neck.y = sin(t * 2.5) * 0.7
			p.shoulder_l = Vector3(0.6, 0, -0.2)
			p.shoulder_r = Vector3(0.6 + sin(t * 4) * 0.3, 0, 0.2)
		"disgust":
			p.shoulder_r = Vector3(1.4, 0, 0.2)
			p.elbow_r = Vector3(2.2, 0, -0.5)
			p.spine.x += 0.15
			p.neck.y = 0.6
		"itch":
			var f := sin(t * 22.0)
			p.shoulder_l = Vector3(0.6 + f * 0.4, 0, -0.3)
			p.elbow_l = Vector3(1.9, 0, 0.6 + f * 0.3)
			p.shoulder_r = Vector3(-0.3 - f * 0.3, 0, 0.4)
			p.elbow_r = Vector3(1.6, 0, -0.6)
			p.spine.y = sin(t * 9.0) * 0.35
			p.spine.z = sin(t * 7.0) * 0.12
			p._pelvis_y = float(p._pelvis_y) + absf(sin(t * 11.0)) * 0.04
		"stretch":
			p.shoulder_l = Vector3(2.9, 0, -0.2)
			p.shoulder_r = Vector3(2.9, 0, 0.2)
			p.spine.x += 0.15
		"startle":
			var air := clampf(1.0 - emote_t / 0.6, 0.0, 1.0)
			var shake := sin(t * 40.0) * 0.12 * clampf(1.4 - emote_t, 0.0, 1.0)
			p.shoulder_l = Vector3(2.8 + shake, 0, -0.9)
			p.shoulder_r = Vector3(2.8 - shake, 0, 0.9)
			p.elbow_l = Vector3(0.4, 0, 0)
			p.elbow_r = Vector3(0.4, 0, 0)
			p.neck.x = 0.25
			p.spine.x += 0.2
			if sit < 0.3:
				p.hip_l = Vector3(1.1 * air, 0, -0.25)
				p.hip_r = Vector3(0.7 * air, 0, 0.25)
				p.knee_l = Vector3(-1.9 * air, 0, 0)
				p.knee_r = Vector3(-1.4 * air, 0, 0)
		"double_take":
			# glance… look away… WHAT?! (snap back, lean in)
			var yaw := 0.0
			if emote_t < 0.3:
				yaw = 0.6
			elif emote_t < 0.55:
				yaw = -0.3
			else:
				yaw = 0.0
				p.spine.x -= 0.2
				p.neck.x -= 0.15
				p.shoulder_l = Vector3(0.5, 0, -0.6)
				p.shoulder_r = Vector3(0.5, 0, 0.6)
				p.elbow_l = Vector3(0.5, 0, 0)
				p.elbow_r = Vector3(0.5, 0, 0)
			p.neck.y += yaw
		"facepalm":
			p.shoulder_r = Vector3(1.9, 0, -0.1)
			p.elbow_r = Vector3(2.55, 0, -0.3)
			p.neck.x -= 0.45
			p.spine.x -= 0.15
			p.neck.y += sin(t * 2.5) * 0.15   # slow head shake behind the hand
		"high_five":
			var up := clampf(emote_t / 0.35, 0.0, 1.0)
			var hit := clampf((emote_t - 0.35) / 0.15, 0.0, 1.0)
			p.shoulder_r = Vector3(lerpf(0.5, 2.75, up) - 0.25 * hit, 0, 0.35 - 0.3 * hit)
			p.elbow_r = Vector3(lerpf(1.2, 0.15, up), 0, 0)
			p.spine.x += 0.1 * up
			p.neck.x = 0.25 * up
		"fist_shake":
			p.shoulder_r = Vector3(2.2, 0, 0.3)
			p.elbow_r = Vector3(1.3 + sin(t * 18.0) * 0.35, 0, -0.2)
			p.shoulder_l = Vector3(0.4, 0, -0.3)
			p.elbow_l = Vector3(1.5, 0, 0.4)
			p.spine.x -= 0.12
			p.neck.x -= 0.1
		"sleep_desk":
			# head on the keyboard, arms folded as a pillow, breathing slowly
			var br := sin(t * 1.3) * 0.03
			p.spine.x = -0.75 + br
			p.chest.x = -0.15
			p.neck.x = -0.35
			p.neck.y = 0.35
			p.shoulder_l = Vector3(1.4, 0, 0.15)
			p.shoulder_r = Vector3(1.4, 0, -0.15)
			p.elbow_l = Vector3(1.9, 0, 0.9)
			p.elbow_r = Vector3(1.9, 0, -0.9)
		"sidestep":
			# the awkward corridor dance: both step the same way, twice
			var side := 1.0 if fmod(emote_t, 0.8) < 0.4 else -1.0
			p.pelvis.z += 0.06 * side
			p.hip_l.z -= 0.18 * side
			p.hip_r.z -= 0.18 * side
			p.spine.z -= 0.08 * side
			p.shoulder_l = Vector3(0.3, 0, -0.3)
			p.shoulder_r = Vector3(0.3, 0, 0.3)
			p.elbow_l = Vector3(1.2, 0, 0.3)
			p.elbow_r = Vector3(1.2, 0, -0.3)
		"nod":
			p.neck.x += -0.25 * absf(sin(emote_t * 6.0)) * clampf(1.0 - emote_t, 0.0, 1.0)
			p.shoulder_r = Vector3(0.9, 0, 0.3) if emote_t < 0.8 else p.shoulder_r
		_:
			if SILLY.has(emote):
				_apply_silly(p, t, emote_t)


## The silly dances. `t` = free-running clock, `et` = time since the dance started.
func _apply_silly(p: Dictionary, t: float, et: float) -> void:
	var standing := sit < 0.3
	match emote:
		"chicken":
			var flap := sin(t * 14.0)
			p.shoulder_l = Vector3(0.25, 0, -0.55 - flap * 0.6)
			p.shoulder_r = Vector3(0.25, 0, 0.55 + flap * 0.6)
			p.elbow_l = Vector3(2.5, 0, 0.4)
			p.elbow_r = Vector3(2.5, 0, -0.4)
			p.neck.x = -0.25 + sin(t * 8.0) * 0.35       # pecking
			p.head.x = sin(t * 8.0 + 0.6) * 0.25
			p.chest.x += 0.1
			if standing:
				var st := sin(t * 4.0)
				p.hip_l = Vector3(0.25 + maxf(0.0, st) * 0.7, 0, -0.15)
				p.hip_r = Vector3(0.25 + maxf(0.0, -st) * 0.7, 0, 0.15)
				p.knee_l = Vector3(-0.5 - maxf(0.0, st) * 0.9, 0, 0)
				p.knee_r = Vector3(-0.5 - maxf(0.0, -st) * 0.9, 0, 0)
				p.spine.x -= 0.3
				p._pelvis_y = float(p._pelvis_y) - 0.1
		"robot":
			var q := int(floor(et * 3.0)) % 4
			var arms := [[Vector3(1.57, 0, -0.2), Vector3(0.0, 0, 0.1)], [Vector3(0.0, 0, -0.1), Vector3(1.57, 0, 0.2)],
				[Vector3(1.57, 0, -1.4), Vector3(1.57, 0, 1.4)], [Vector3(2.8, 0, -0.2), Vector3(0.3, 0, 0.1)]]
			p.shoulder_l = arms[q][0]
			p.shoulder_r = arms[q][1]
			p.elbow_l = Vector3(1.57 if q != 2 else 0.0, 0, 0)
			p.elbow_r = Vector3(1.57 if q != 2 else 0.0, 0, 0)
			p.spine.y = [0.35, -0.35, 0.0, 0.2][q]
			p.neck.y = [-0.5, 0.5, 0.0, -0.3][q]
			p.head.z = [0.15, -0.15, 0.0, 0.0][q]
		"air_guitar":
			p.shoulder_l = Vector3(1.25, 0, -0.45)
			p.elbow_l = Vector3(0.35 + sin(t * 3.0) * 0.1, 0, 0.2)
			p.shoulder_r = Vector3(0.55 + sin(t * 18.0) * 0.28, 0, 0.35)
			p.elbow_r = Vector3(1.5, 0, -0.5)
			p.neck.x = 0.15 + sin(t * 9.0) * 0.4
			p.spine.x += 0.22
			p.spine.z = sin(t * 2.0) * 0.1
			if standing:
				p.hip_l = Vector3(0.1, 0, -0.3)
				p.hip_r = Vector3(0.1, 0, 0.3)
				p.knee_l = Vector3(-0.5, 0, 0)
				p.knee_r = Vector3(-0.5, 0, 0)
				p._pelvis_y = float(p._pelvis_y) - 0.08
		"disco":
			var up := sin(t * 4.5) > 0.0
			p.shoulder_r = Vector3(2.7, 0, 0.55) if up else Vector3(0.4, 0, -0.45)
			p.elbow_r = Vector3(0.05, 0, 0)
			p.shoulder_l = Vector3(0.2, 0, -0.25)
			p.elbow_l = Vector3(1.5, 0, 0.5)
			p.spine.z = (0.18 if up else -0.12)
			p.spine.y = sin(t * 4.5) * 0.25
			p.neck.z = -0.2 if up else 0.15
			if standing:
				p.hip_l = Vector3(0.0, 0, -0.15 + sin(t * 4.5) * 0.12)
				p.hip_r = Vector3(0.0, 0, 0.15 + sin(t * 4.5) * 0.12)
				p.knee_r = Vector3(-0.35 * (1.0 if up else 0.0), 0, 0)
		"headbang":
			p.neck.x = 0.45 + sin(t * 15.0) * 0.7
			p.head.x = sin(t * 15.0 + 0.5) * 0.3
			p.spine.x += sin(t * 15.0) * -0.18
			p.shoulder_l = Vector3(2.5 + sin(t * 15.0) * 0.2, 0, -0.35)
			p.shoulder_r = Vector3(2.5 + sin(t * 15.0) * 0.2, 0, 0.35)
			p.elbow_l = Vector3(0.6, 0, 0)
			p.elbow_r = Vector3(0.6, 0, 0)
		"helicopter":
			p.shoulder_l = Vector3(0.1, 0, -1.55 + sin(t * 20.0) * 0.08)
			p.shoulder_r = Vector3(0.1, 0, 1.55 - sin(t * 20.0) * 0.08)
			p.elbow_l = Vector3.ZERO
			p.elbow_r = Vector3.ZERO
			p.neck.x = -0.3
			p.spine.x += 0.1
		"sneeze":
			if et < 1.2:
				var w := et / 1.2                     # wind-up: head tips back, breath in
				p.spine.x += 0.45 * w
				p.neck.x = 0.6 * w + sin(t * 30.0) * 0.03 * w
				p.shoulder_r = Vector3(1.6 * w, 0, 0.2)
				p.elbow_r = Vector3(2.0 * w, 0, -0.4)
				p.shoulder_l = Vector3(0.3, 0, -0.5 * w)
			else:
				var k := clampf((et - 1.2) / 0.15, 0.0, 1.0)   # ATCHOUM: whiplash forward
				var rec := clampf((et - 1.8) / 1.0, 0.0, 1.0)
				p.spine.x += lerpf(0.45, -0.75, k) * (1.0 - rec)
				p.neck.x = lerpf(0.6, -0.7, k) * (1.0 - rec)
				p.shoulder_l = Vector3(0.8, 0, -1.3 * (1.0 - rec))
				p.shoulder_r = Vector3(0.8, 0, 1.3 * (1.0 - rec))
				p.elbow_l = Vector3(0.2, 0, 0)
				p.elbow_r = Vector3(0.2, 0, 0)
		"flamingo":
			var wob := sin(t * 3.2)
			p.spine.z = wob * 0.18
			p.chest.z = -wob * 0.1
			p.shoulder_l = Vector3(0.3, 0, -1.3 - wob * 0.4)
			p.shoulder_r = Vector3(0.3, 0, 1.3 - wob * 0.4)
			p.elbow_l = Vector3(0.4, 0, 0)
			p.elbow_r = Vector3(0.4, 0, 0)
			p.neck.x = -0.2
			if standing:
				p.hip_l = Vector3(1.1, 0, -0.3)
				p.knee_l = Vector3(-2.3, 0, 0)
				p.foot_l = Vector3(0.9, 0, 0)
				p.hip_r = Vector3(0, 0, wob * 0.08)
		"victory":
			var pump := sin(t * 7.0)
			p.shoulder_l = Vector3(2.8 if pump > 0.0 else 1.2, 0, -0.3)
			p.shoulder_r = Vector3(1.2 if pump > 0.0 else 2.8, 0, 0.3)
			p.elbow_l = Vector3(0.2 if pump > 0.0 else 2.0, 0, 0)
			p.elbow_r = Vector3(2.0 if pump > 0.0 else 0.2, 0, 0)
			p.neck.x = 0.35
			if standing:
				var air := absf(sin(t * 7.0))
				p.hip_l = Vector3(0.6 * air, 0, -0.1)
				p.hip_r = Vector3(0.6 * air, 0, 0.1)
				p.knee_l = Vector3(-1.2 * air, 0, 0)
				p.knee_r = Vector3(-1.2 * air, 0, 0)
		"tantrum":
			var st := sin(t * 8.0)
			p.shoulder_l = Vector3(0.3 + absf(sin(t * 8.0)) * 0.9, 0, -0.35)
			p.shoulder_r = Vector3(0.3 + absf(cos(t * 8.0)) * 0.9, 0, 0.35)
			p.elbow_l = Vector3(1.7, 0, 0.3)
			p.elbow_r = Vector3(1.7, 0, -0.3)
			p.spine.x -= 0.25
			p.neck.y = sin(t * 16.0) * 0.6
			if standing:
				p.hip_l = Vector3(maxf(0.0, st) * 0.9, 0, 0)
				p.hip_r = Vector3(maxf(0.0, -st) * 0.9, 0, 0)
				p.knee_l = Vector3(-maxf(0.0, st) * 1.3, 0, 0)
				p.knee_r = Vector3(-maxf(0.0, -st) * 1.3, 0, 0)
		"jazz_hands":
			var wig := sin(t * 26.0) * 0.12
			p.shoulder_l = Vector3(1.45 + wig, 0, -0.75)
			p.shoulder_r = Vector3(1.45 - wig, 0, 0.75)
			p.elbow_l = Vector3(0.25, 0, 0)
			p.elbow_r = Vector3(0.25, 0, 0)
			p.spine.z = sin(t * 3.0) * 0.12
			p.neck.z = -sin(t * 3.0) * 0.18
			if standing:
				p.knee_l = Vector3(-0.4, 0, 0)
				p.knee_r = Vector3(-0.4, 0, 0)
				p.hip_l = Vector3(0.2, 0, -0.1)
				p.hip_r = Vector3(0.2, 0, 0.1)
				p._pelvis_y = float(p._pelvis_y) - 0.06
		"noodle":
			for k in [["spine", 0.0, 0.25], ["chest", 0.9, 0.25], ["neck", 1.8, 0.35], ["head", 2.7, 0.25]]:
				var v: Vector3 = p[k[0]]
				v.z += sin(t * 3.5 - float(k[1])) * float(k[2])
				v.y += cos(t * 2.0 - float(k[1])) * 0.12
				p[k[0]] = v
			p.shoulder_l = Vector3(0.6 + sin(t * 3.5) * 0.5, 0, -0.6 + sin(t * 3.5 - 1.0) * 0.5)
			p.shoulder_r = Vector3(0.6 - sin(t * 3.5) * 0.5, 0, 0.6 + sin(t * 3.5 - 1.0) * 0.5)
			p.elbow_l = Vector3(0.9 + sin(t * 3.5 - 1.5) * 0.7, 0, 0.3)
			p.elbow_r = Vector3(0.9 - sin(t * 3.5 - 1.5) * 0.7, 0, -0.3)
			if standing:
				p.knee_l = Vector3(-0.35 - maxf(0.0, sin(t * 3.5)) * 0.4, 0, 0)
				p.knee_r = Vector3(-0.35 - maxf(0.0, -sin(t * 3.5)) * 0.4, 0, 0)
				p._pelvis_y = float(p._pelvis_y) - 0.05
		"gorilla":
			var beat := sin(t * 12.0)
			p.shoulder_l = Vector3(1.0 + maxf(0.0, beat) * 0.3, 0, -0.35)
			p.shoulder_r = Vector3(1.0 + maxf(0.0, -beat) * 0.3, 0, 0.35)
			p.elbow_l = Vector3(2.3 - maxf(0.0, beat) * 0.6, 0, 0.9)
			p.elbow_r = Vector3(2.3 - maxf(0.0, -beat) * 0.6, 0, -0.9)
			p.spine.x += 0.2
			p.neck.x = 0.4
			if standing:
				p.hip_l = Vector3(0.4, 0, -0.45)
				p.hip_r = Vector3(0.4, 0, 0.45)
				p.knee_l = Vector3(-0.9, 0, 0)
				p.knee_r = Vector3(-0.9, 0, 0)
				p._pelvis_y = float(p._pelvis_y) - 0.16
		"yawn_xxl":
			var k := sin(minf(et / 2.2, 1.0) * PI)
			p.shoulder_l = Vector3(2.9 * k, 0, -0.5 * k)
			p.shoulder_r = Vector3(2.9 * k, 0, 0.5 * k)
			p.elbow_l = Vector3(0.6 * k, 0, 0)
			p.elbow_r = Vector3(0.6 * k, 0, 0)
			p.spine.x += 0.3 * k
			p.neck.x = 0.55 * k


func _face(delta: float) -> void:
	if face.is_empty():
		return
	_blink -= delta
	var blink := _blink < 0.12
	if _blink < 0.0:
		_blink = randf_range(2.0, 5.0)
	var brow_rot := 0.0
	var brow_y := 0.0
	var mouth_scale := Vector3.ONE
	match emote:
		"angry":
			brow_rot = 0.45
			brow_y = -0.008
			mouth_scale = Vector3(1.1, 1.0, 1.0)
		"suspicious":
			brow_rot = 0.25
		"surprised", "panic":
			brow_y = 0.02
			mouth_scale = Vector3(0.6, 2.4, 1.0)
		"laugh", "dance":
			mouth_scale = Vector3(1.2, 2.0, 1.0)
		"embarrassed", "disgust":
			brow_rot = -0.35
			mouth_scale = Vector3(0.8, 0.8, 1.0)
		"startle", "double_take":
			brow_y = 0.025
			mouth_scale = Vector3(0.7, 2.8, 1.0) if emote == "startle" or emote_t > 0.55 else Vector3.ONE
		"facepalm":
			brow_rot = -0.4
			mouth_scale = Vector3(1.1, 0.5, 1.0)
		"fist_shake":
			brow_rot = 0.5
			brow_y = -0.01
			mouth_scale = Vector3(1.2, 1.6 + absf(sin(_t * 12.0)) * 0.6, 1.0)
		"high_five":
			mouth_scale = Vector3(1.3, 2.0, 1.0)
		"sidestep":
			brow_rot = -0.25
			mouth_scale = Vector3(1.2, 0.7, 1.0)
		"chicken", "gorilla", "victory", "tantrum", "headbang", "air_guitar":
			brow_rot = 0.3 if emote == "tantrum" else -0.2
			brow_y = 0.012
			mouth_scale = Vector3(1.3, 2.4 + absf(sin(_t * 9.0)) * 0.8, 1.0)
		"yawn_xxl":
			mouth_scale = Vector3(1.1, 1.0 + sin(minf(emote_t / 2.2, 1.0) * PI) * 3.2, 1.0)
			brow_y = 0.015
		"sneeze":
			mouth_scale = Vector3(0.7, 2.6, 1.0) if emote_t < 1.2 else Vector3(1.4, 0.6, 1.0)
			brow_y = 0.02 if emote_t < 1.2 else -0.01
		"robot", "helicopter", "disco", "jazz_hands", "noodle", "flamingo":
			mouth_scale = Vector3(1.3, 1.6, 1.0)
			brow_y = 0.01
	if emote == "":
		match _fidget:
			"sniff_armpit":
				brow_rot = -0.35
				mouth_scale = Vector3(0.7, 0.6, 1.0)
			"yawn":
				mouth_scale = Vector3(1.0, 1.0 + sin(clampf(_fidget_t / maxf(_fidget_len, 0.1), 0.0, 1.0) * PI) * 2.6, 1.0)
			"pick_nose", "scratch_butt":
				brow_y = 0.012
				mouth_scale = Vector3(0.6, 1.3, 1.0)
	if talking > 0.0 and emote == "":
		mouth_scale.y = 1.0 + absf(sin(_t * 14.0)) * 1.4
	for i in 2:
		var br: Node3D = face.brows[i]
		var sx := -1.0 if i == 0 else 1.0
		var rz := lerpf(br.rotation.z, -brow_rot * sx, 0.3)
		if absf(rz - br.rotation.z) > 0.0005:
			br.rotation.z = rz
		var by := lerpf(br.position.y, 0.195 + brow_y, 0.3)
		if absf(by - br.position.y) > 0.0001:
			br.position.y = by
		var ey := 0.1 if blink or emote == "sleep_desk" or (fall > 0.9 and getting_up == 0.0 and emote == "sleep") else (1.5 if emote == "startle" else 1.15)
		if (face.eyes[i] as Node3D).scale.y != ey:
			(face.eyes[i] as Node3D).scale.y = ey
	var ms: Vector3 = (face.mouth as Node3D).scale.lerp(mouth_scale, 0.3)
	if not ms.is_equal_approx((face.mouth as Node3D).scale):
		(face.mouth as Node3D).scale = ms


func head_position() -> Vector3:
	return (j.head as Node3D).global_position + Vector3(0, 0.15 * scale.y, 0)


func hand_position(side := "r") -> Vector3:
	return (j["hand_" + side] as Node3D).global_position
