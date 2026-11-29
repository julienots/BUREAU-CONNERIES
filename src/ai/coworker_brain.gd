class_name CoworkerBrain
extends Node
## Autonomous coworker. Utility-based activity selection (work, coffee, toilets, chat,
## printer, meetings, lunch) driven by needs, schedule and personality; interrupted by
## perception (noises, witnessed pranks, being pranked). Decides to gossip, report to
## the director, protect friends, lie, help the player as an accomplice, or slack off.

var c: Character
var s: Node                          # Session
var mem: Memory
var t: Dictionary                    # traits
var rng := RandomNumberGenerator.new()

var state := "idle"
var step := 0
var timer := 0.0
var data: Dictionary = {}
var needs := {"coffee": 0.0, "bladder": 0.0, "social": 0.0}
var _tick := 0.0
var _resume := ""
var pending: Array[Dictionary] = []          # witnessed acts awaiting a decision
var accomplice_for := ""
var believes_meeting_moved := false
var slacking := false
var bribed_by := ""
var _last_bark := -100.0
var _work_until := 0.0
var _last_noise_react := -100.0
var _notice_t := 0.0
var _last_comment := -100.0
var _mine_t := -100.0


func setup(ch: Character, session: Node, seed: int) -> void:
	c = ch
	s = session
	t = ch.traits
	rng.seed = seed
	mem = Memory.new(10 + int(float(t.get("observation", 0.5)) * 8))
	needs.coffee = rng.randf_range(0.0, 0.6)
	needs.bladder = rng.randf_range(0.0, 0.4)
	needs.social = rng.randf_range(0.0, 0.5)
	_tick = rng.randf() * 0.25


func _physics_process(delta: float) -> void:
	if c == null or not is_instance_valid(c) or s == null or not s.running:
		return
	timer -= delta
	_tick -= delta
	if _tick > 0.0:
		return
	_tick = 0.25
	_think(0.25)


# ------------------------------------------------------------------ core loop
func _think(dt: float) -> void:
	var game_dt: float = dt * s.day.time_scale()
	needs.coffee += game_dt / 3600.0 * (0.8 + rng.randf() * 0.4)
	needs.bladder += game_dt / 3600.0 * 0.5
	needs.social += game_dt / 3600.0 * (0.4 + float(t.get("gossip", 0.5)) * 0.6)
	_process_pending()
	if c.is_down():
		if state != "down":
			_switch("down")
		return
	if state == "down":
		_say_cat("react_fall_self", "embarrassed")
		_switch("idle")
	if s.director_interrogating(c.id):
		c.stop()
		return
	_notice_t -= dt
	if _notice_t <= 0.0:
		_notice_t = 1.0
		_notice_humans()
		_life()
	_run_state(dt)


## Coworkers react to what the players do around them, not only to pranks.
func _notice_humans() -> void:
	if state in ["report", "diversion", "meeting"]:
		return
	var now: float = s.now()
	for hid in s.human_ids:
		var h: Character = s.characters.get(hid)
		if h == null or h.is_director() or h.is_down():
			continue
		var d := c.global_position.distance_to(h.global_position)
		if d > 9.0:
			continue
		# someone carries MY stuff
		if h.held and h.held.owner_id == c.id and now - _mine_t > 25.0 and Perception.visibility(s.world, c, h, 150.0, 9.0) > 0.15:
			_mine_t = now
			c.flash_alert("!", Color(1, 0.3, 0.2), 2.0)
			react_to("angry", "mine", "angry", 2.0, h.eye_position())
			mem.add_grievance(hid, 0.25)
			s.relations.change(c.id, hid, -0.04)
			s.npc_reaction(c, "saw_my_object", {"by": hid, "owner": c.id})
			return
		# running in the corridors
		if d < 3.5 and h.want_run and Vector2(h.velocity.x, h.velocity.z).length() > 3.0 and now - _last_comment > 20.0 and rng.randf() < 0.45:
			_last_comment = now
			c.look_at_point(h.eye_position())
			_say_cat("running", "neutral")
			return


var debug := false


func _switch(st: String, d := {}) -> void:
	if debug:
		print("    [%s] %s -> %s (step %d) %s" % [c.id, state, st, step, get_stack()[1].function if get_stack().size() > 1 else ""])
	if state == "work" and st != "work" and c.seated_on:
		c.stand_up()
	if state in ["meeting", "lunch", "slack_sofa", "work"] and c.seated_on and st != state:
		c.stand_up()
	s.world.release_poi(c.id)
	state = st
	step = 0
	data = d
	timer = 0.0
	c.humanoid.typing = false
	slacking = false
	c.set_meta("slacking", false)
	c.face_dir = Vector3.ZERO
	c.clear_look()


func _choose_activity() -> void:
	var day = s.day
	if day.meeting_active and c.dept == "" and not believes_meeting_moved and not data.get("skip_meeting", false):
		_switch("meeting")
		return
	if day.lunch_active:
		_switch("lunch")
		return
	if s.pdg_active() and rng.randf() < 0.85:
		_switch("work")   # the CEO is in the building: everybody looks busy
		return
	if s.events.active("croissants") and rng.randf() < 0.7:
		_switch("go_zone", {"zone": "break", "dur": 25.0, "emote": "drink", "cat": "croissants"})
		return
	if s.events.active("lost_item") and s.events.data("lost_item").get("who", "") == c.id:
		_switch("search")
		return
	# whims: every now and then somebody does something stupid (lazy ones more often)
	if rng.randf() < 0.02 + float(t.get("laziness", 0.3)) * 0.05 and not s.director_sees(c):
		_switch("silly", {"emote": SILLY_WHIMS[rng.randi() % SILLY_WHIMS.size()]})
		return
	var scores := {
		"work": 1.0 + float(t.get("work", 0.5)) * 1.2 + float(s.rumor_effect(c.id, "work_harder")) * 0.8,
		"coffee": needs.coffee * 2.2,
		"toilet": needs.bladder * 2.0,
		"chat": needs.social * 1.6 * (1.0 - float(t.get("work", 0.5)) * 0.4) + float(s.rumor_effect(c.id, "relax")) * 0.6,
		"printer": 0.12 + rng.randf() * 0.1,
		"wander": 0.08 + float(t.get("laziness", 0.3)) * 0.2,
	}
	if s.find_device("radio") and s.find_device("radio").state.get("loud", false) and float(t.get("laziness", 0.3)) > 0.5:
		scores["party"] = 1.2
	var best := "work"
	var bv := -1.0
	for k in scores:
		var v: float = scores[k] + rng.randf() * 0.35
		if v > bv:
			bv = v
			best = k
	_switch(best)


func _run_state(dt: float) -> void:
	match state:
		"idle":
			_choose_activity()
		"work":
			_st_work()
		"fetch_chair":
			_st_fetch_chair()
		"coffee":
			_st_poi("coffee", 4.0, "coffee")
		"toilet":
			_st_poi("toilet", 6.0, "toilet")
		"printer":
			_st_poi("printer", 4.0, "printer")
		"chat":
			_st_chat()
		"wander":
			_st_wander()
		"meeting":
			_st_meeting()
		"lunch":
			_st_go_zone_generic("cantine" if c.dept != "" else "break", 40.0, "drink")
		"silly":
			_st_silly()
		"phone_walk":
			_st_phone_walk()
		"go_zone":
			_st_go_zone_generic(data.zone, float(data.get("dur", 20.0)), String(data.get("emote", "")))
		"investigate":
			_st_investigate()
		"react":
			if timer <= 0.0:
				c.clear_look()
				_switch(_resume if _resume != "" else "idle")
				_resume = ""
		"report":
			_st_report()
		"diversion":
			_st_diversion()
		"party":
			_st_party()
		"search":
			_st_search()
		"wrong_meeting":
			_st_wrong_meeting()
		"follow":
			_st_follow()


# ------------------------------------------------------------------ states
func _desk() -> Dictionary:
	return s.world.desk_of(c.id)


func _st_work() -> void:
	var d := _desk()
	if d.is_empty():
		_switch("wander")
		return
	match step:
		0:
			c.go_to(d.seat + d.facing * -0.35, data.get("rush", false))
			step = 1
		1:
			if c.arrived(0.7):
				if data.get("rush", false):
					data.rush = false
					_say_cat("fake_busy", "embarrassed")
				var chair: Prop = s.world.ent(d.chair_id)
				if chair == null or not chair.is_available() or chair.global_position.distance_to(d.seat) > 1.6 or chair.held_by:
					_say_cat("victim_chair", "angry")
					s.npc_reaction(c, "chair_missing", {"owner": c.id})
					_switch("fetch_chair")
					return
				if chair.occupant != "":
					if chair.occupant in s.human_ids:
						var squatter: Character = s.characters.get(chair.occupant)
						if squatter:
							c.look_at_point(squatter.eye_position())
						c.do_emote("angry", 2.5)
						_say_cat("my_chair_taken", "angry")
						mem.add_grievance(chair.occupant, 0.3)
						s.relations.change(c.id, chair.occupant, -0.04)
						s.npc_reaction(c, "chair_taken", {"by": chair.occupant, "owner": c.id})
						step = 4
						timer = 7.0
						return
					_switch("wander")
					return
				c.sit_on(chair)
				_work_until = s.now() + rng.randf_range(35.0, 110.0) * (0.6 + float(t.get("work", 0.5)))
				step = 2
				timer = 1.2
		2:
			if c.seated_on == null:
				_switch("idle")
				return
			if timer > 0.0:
				return
			step = 3
			_check_desk_pranks()
		3:
			if c.seated_on == null:
				_switch("idle")
				return
			var pc: Device = s.world.ent(d.pc_id)
			var it_down: bool = pc != null and pc.state.get("it_down", false)
			# slacking (minor infraction the director can catch and others can denounce)
			if not slacking and rng.randf() < float(t.get("laziness", 0.3)) * 0.01 and not s.boss_near(c.global_position, 9.0):
				slacking = true
				c.set_meta("slacking", true)
				# after lunch the lazy ones fall asleep on their keyboard
				var coma: bool = s.day.minutes > 13 * 60 + 20 and s.day.minutes < 15 * 60 + 30 and rng.randf() < 0.4 + float(t.get("laziness", 0.3)) * 0.6
				c.do_emote("sleep_desk" if coma else ("sleep" if rng.randf() < 0.5 else "phone"), 30.0)
				c.humanoid.typing = false
				s.npc_minor_infraction(c, "slacking")
			elif slacking and (s.boss_near(c.global_position, 6.0) and rng.randf() < 0.5 or rng.randf() < 0.02):
				slacking = false
				c.set_meta("slacking", false)
				if c.humanoid.emote == "sleep_desk" and s.boss_near(c.global_position, 6.0):
					wake_up_startled()
				else:
					c.do_emote("", 0.0)
			elif slacking and c.humanoid.emote == "sleep_desk" and rng.randf() < 0.06:
				c.flash_alert("Zzz", Color(0.7, 0.85, 1.0), 2.0)
				SoundFx.play_at("snore", c.eye_position(), 30.0, rng.randf_range(0.85, 1.15))
			if not slacking:
				c.humanoid.typing = not it_down
				c.productivity = minf(100.0, c.productivity + 0.02)
			if not slacking and not it_down:
				_desk_life(d)
			if s.now() > _work_until:
				_switch("idle")
		4:
			# waiting for the player to get off my chair
			var chair2: Prop = s.world.ent(d.chair_id)
			if chair2 and chair2.occupant == "":
				step = 1
			elif timer <= 0.0:
				_say_cat("my_chair_taken", "angry")
				_switch("wander")


## Ambient desk life: soft keyboard clicks near the player, the desk phone rings now and then.
func _desk_life(d: Dictionary) -> void:
	var lp: Character = s.player
	if lp and lp.global_position.distance_to(c.global_position) < 9.0 and rng.randf() < 0.35:
		SoundFx.play_at("key_%d" % rng.randi_range(0, 2), c.global_position + Vector3(0, 0.8, 0) + d.facing * 0.4, 10.0, rng.randf_range(0.9, 1.15))
	if rng.randf() < 0.00015 + float(t.get("laziness", 0.3)) * 0.0004 and Game.time() > c.emote_until and not s.director_sees(c):
		# a little silliness without leaving the chair
		s.silly_dance(c, Humanoid.SILLY_SEATED[rng.randi() % Humanoid.SILLY_SEATED.size()])
		return
	if rng.randf() < 0.0012:
		var ph: Device = s.phone_of(c.id)
		if ph and float(ph.state.get("ringing", 0.0)) <= 0.0:
			ph.state.ringing = 5.0
			ph.state.by = ""
			s.set_device_state(ph)
			s.get_tree().create_timer(rng.randf_range(2.5, 4.5)).timeout.connect(func():
				if is_instance_valid(c) and c.seated_on and state == "work":
					ph.state.ringing = 0.0
					s.set_device_state(ph)
					s.emit_sound(ph.interact_point(), 22.0, "phone_pickup", "", ph.ent_id())
					c.do_emote("phone", 7.0)
					_say_cat("phone_call", "neutral")
					if rng.randf() < 0.4 and state == "work":
						_switch("phone_walk", {"until": s.now() + rng.randf_range(14.0, 26.0)}))


func _check_desk_pranks() -> void:
	var d := _desk()
	var pc: Device = s.world.ent(d.pc_id)
	if pc == null:
		return
	if pc.state.get("wallpaper", "") != "" and not pc.state.get("seen", false):
		pc.state.seen = true
		c.do_emote("angry", 2.5)
		_say_cat("victim_wallpaper", "angry")
		s.npc_reaction(c, "wallpaper_seen", {"owner": c.id, "by": pc.state.get("by_actor", "")})
		pc.state.wallpaper = ""
		pc.apply_state()
		s.set_device_state(pc)
	elif pc.state.get("postits", false) and not pc.state.get("seen_p", false):
		pc.state.seen_p = true
		c.do_emote("angry", 2.5)
		_say_cat("victim_postits", "angry")
		s.npc_reaction(c, "postits_seen", {"owner": c.id})
		pc.state.postits = false
		pc.apply_state()
		s.set_device_state(pc)


func _st_fetch_chair() -> void:
	var d := _desk()
	var chair: Prop = s.world.ent(d.get("chair_id", ""))
	if chair == null or not chair.is_available():
		_switch("wander")
		return
	match step:
		0:
			c.go_to(chair.global_position + (d.seat - chair.global_position).normalized() * 0.7)
			c.do_emote("search", 2.0)
			step = 1
			timer = 25.0
		1:
			if chair.held_by and chair.held_by != c:
				_switch("idle")
				return
			if c.arrived(0.9) or c.global_position.distance_to(chair.global_position) < 1.1:
				if c.pick_up(chair):
					c.go_to(d.seat + d.facing * -0.9)
					step = 2
					timer = 25.0
			elif timer <= 0.0:
				_switch("idle")
		2:
			if c.held == null:
				_switch("idle")
				return
			if c.arrived(0.6) or timer <= 0.0:
				c.drop_held(Vector3.ZERO)
				chair.global_position = Vector3(d.seat.x, chair.global_position.y, d.seat.z)
				chair.linear_velocity = Vector3.ZERO
				_switch("work")


func _st_poi(kind: String, dur: float, what: String) -> void:
	match step:
		0:
			var p: Dictionary = s.world.claim_poi(kind, c.id, c.global_position)
			if p.is_empty():
				# occupied: come back later, meanwhile do something useful
				needs[what if needs.has(what) else "social"] = maxf(0.0, float(needs.get(what, 0.0)) - 0.25)
				_switch("work")
				return
			data.poi = p
			c.go_to(p.pos)
			step = 1
			timer = 40.0
		1:
			if c.arrived(0.6) or (timer <= 0.0 and c.global_position.distance_to(data.poi.pos) < 3.0):
				c.face_dir = data.poi.facing
				timer = dur
				step = 2
				c.humanoid.busy = true
				if what == "coffee":
					var cm: Device = s.find_device("coffee")
					if cm:
						s.emit_sound(cm.interact_point(), 40.0, "coffee_machine", "", cm.ent_id(), "coffee")
			elif timer <= 0.0:
				# could not get there: give up for a while
				if needs.has(what):
					needs[what] = maxf(0.0, float(needs[what]) - 0.5)
				_switch("idle")
		2:
			if timer <= 0.0:
				c.humanoid.busy = false
				match what:
					"coffee":
						needs.coffee = 0.0
						s.npc_drinks_coffee(c)
						c.do_emote("drink", 3.0)
						if needs.social > 0.4:
							_switch("chat")
							return
					"toilet":
						needs.bladder = 0.0
					"printer":
						pass
				_switch("idle")


func _st_chat() -> void:
	match step:
		0:
			# talk to people around (not across the whole building): join a conversation going on
			# nearby, else the best friend within reach, sometimes anyone close
			var others: Array = []
			var group := ""
			for id in s.characters:
				var o: Character = s.characters[id]
				if id == c.id or o.is_director() or o.role == "visitor" or o.is_down():
					continue
				var dd := o.global_position.distance_to(c.global_position)
				if dd < 15.0:
					others.append(id)
					var ob: CoworkerBrain = s.brains.get(id)
					if group == "" and dd < 9.0 and ob and ob.state == "chat" and ob.step == 2 and s.relations.get_aff(c.id, id) > -0.2:
						group = id
			if others.is_empty():
				_switch("wander")
				return
			var friend: String = group if group != "" and rng.randf() < 0.7 else s.relations.best_friend(c.id, others)
			if rng.randf() < 0.25:
				friend = others[rng.randi() % others.size()]
			var fc: Character = s.characters.get(friend)
			if fc == null or fc.is_down():
				_switch("wander")
				return
			data.friend = friend
			c.go_to(fc.global_position)
			step = 1
			timer = 30.0
		1:
			var fc: Character = s.characters.get(data.friend)
			if fc == null:
				_switch("idle")
				return
			if c.global_position.distance_to(fc.global_position) < 1.6:
				c.stop()
				c.face_dir = (fc.global_position - c.global_position).normalized()
				c.look_at_point(fc.eye_position())
				step = 2
				timer = rng.randf_range(6.0, 11.0)
				data.lines = 0
			elif timer <= 0.0:
				_switch("idle")
			elif rng.randf() < 0.15:
				c.go_to(fc.global_position)
		2:
			var fc: Character = s.characters.get(data.friend)
			if fc == null:
				_switch("idle")
				return
			c.look_at_point(fc.eye_position())
			if int(data.lines) < 3 and rng.randf() < 0.18:
				data.lines = int(data.lines) + 1
				if not _share_gossip(data.friend):
					_say_cat("chat", "neutral" if rng.randf() < 0.7 else "laugh", {"name": fc.nick})
				var fb: CoworkerBrain = s.brains.get(data.friend)
				if fb and fb.state in ["work", "idle", "chat", "coffee"] and rng.randf() < 0.6:
					fb.reply_chat(c)
			elif rng.randf() < 0.08 and Game.time() > c.emote_until:
				# listening: nodding, laughing at the joke, or facepalming
				c.do_emote(["nod", "nod", "laugh", "shrug", "facepalm"][rng.randi() % 5], 1.2)
			if timer <= 0.0:
				needs.social = 0.0
				s.relations.change(c.id, data.friend, 0.03)
				s.game_event("action", {"action": "npc_chat", "actor": c.id, "target": data.friend})
				_switch("idle")


func reply_chat(other: Character) -> void:
	if c.seated_on == null:
		c.face_dir = (other.global_position - c.global_position).normalized()
	c.look_at_point(other.eye_position())
	_say_cat("chat" if rng.randf() < 0.7 else "react_noise", "laugh" if rng.randf() < 0.4 else "neutral", {"name": other.nick})


## Share a rumour or a witnessed act with a friend. Returns true if something was said.
func _share_gossip(friend: String) -> bool:
	if rng.randf() > float(t.get("gossip", 0.4)):
		return false
	# rumours first
	for key in mem.rumors:
		var r: Dictionary = mem.rumors[key]
		if float(r.belief) > 0.3 and not friend in r.get("told", []):
			r["told"] = r.get("told", []) + [friend]
			s.npc_say(c, s.barks.pick("rumor_tell", {"rumor": s.rumor_text(key)}), "neutral")
			s.spread_rumor(c.id, friend, key)
			return true
	for w in mem.witnessed:
		if not w.shared and w.actor != "" and w.actor != friend:
			w.shared = true
			var an: String = s.char_name(w.actor)
			s.npc_say(c, s.barks.pick("gossip", {"name": an}), "laugh")
			s.share_witness(c.id, friend, w)
			return true
	return false


func _st_wander() -> void:
	match step:
		0:
			var zones := ["open_space", "hall", "corridor", "break", "plateau_sud", "plateau_sud", "cantine"]
			c.go_to(s.world.random_point_in_zone(zones[rng.randi() % zones.size()]))
			step = 1
			timer = 25.0
		1:
			if c.arrived(0.8) or timer <= 0.0:
				c.do_emote("stretch" if rng.randf() < 0.3 else "", 2.0)
				timer = rng.randf_range(2.0, 5.0)
				step = 2
		2:
			if timer <= 0.0:
				_switch("idle")


func _st_meeting() -> void:
	if not s.day.meeting_active:
		_switch("idle")
		return
	match step:
		0:
			# credulous coworkers trust a fake planning board
			var pl: Device = s.find_device("planning")
			if pl and pl.state.get("fake", false) and float(t.get("credulity", 0.5)) > 0.45 and not data.get("checked", false):
				data.checked = true
				believes_meeting_moved = true
				s.npc_reaction(c, "wrong_meeting", {"by": pl.state.get("by", "")})
				_say_cat("lie_believed", "happy")
				_switch("work")
				return
			var p: Dictionary = s.world.claim_poi("meeting_seat", c.id, Vector3(6, 0, -11))
			if p.is_empty():
				_switch("go_zone", {"zone": "meeting", "dur": 30.0})
				return
			data.poi = p
			c.go_to(p.pos - p.facing * 0.2, s.day.meeting_late(c.id))
			step = 1
			timer = 50.0
		1:
			if c.arrived(0.8) or timer <= 0.0:
				var chair: Prop = s.world.ent(data.poi.get("chair_id", ""))
				if chair and chair.occupant == "" and chair.global_position.distance_to(c.global_position) < 1.5:
					c.sit_on(chair)
				else:
					c.face_dir = data.poi.facing
				s.day.mark_present(c.id)
				step = 2
		2:
			var boss: Character = s.director
			if boss:
				c.look_at_point(boss.eye_position())
			if rng.randf() < 0.01:
				_say_cat("meeting", "neutral")


func _st_go_zone_generic(zone: String, dur: float, emote: String) -> void:
	match step:
		0:
			var spot_kind: String = {"break": "break_spot", "cantine": "lunch_spot"}.get(zone, "")
			var spot: Dictionary = s.world.claim_poi(spot_kind, c.id, c.global_position) if spot_kind != "" else {}
			var p: Vector3 = spot.get("pos", s.world.random_point_in_zone(zone))
			data.facing = spot.get("facing", Vector3.ZERO)
			c.go_to(p)
			step = 1
			timer = 40.0
			if data.has("cat"):
				_say_cat(data.cat, "happy")
		1:
			if c.arrived(0.8) or timer <= 0.0:
				if data.facing != Vector3.ZERO:
					c.face_dir = data.facing
				if emote != "":
					c.do_emote(emote, dur)
				timer = dur
				step = 2
		2:
			if rng.randf() < 0.02:
				_say_cat("chat", "laugh")
			if timer <= 0.0 or (state == "lunch" and not s.day.lunch_active):
				_switch("idle")


# ------------------------------------------------------------------ social life (every second)
const SLACK_STATES := ["chat", "wander", "silly", "party", "phone_walk"]
var _greeted: Dictionary = {}      # other id -> last greeting time
var _glance_until := 0.0
var _rush_cd := -100.0
var _dance_cd := -100.0


func _life() -> void:
	if c.is_down() or state in ["report", "diversion", "meeting", "react", "investigate", "down", "wrong_meeting"]:
		return
	var now: float = s.now()
	if _glance_until > 0.0 and now > _glance_until:
		_glance_until = 0.0
		if state != "chat":
			c.clear_look()
	if _boss_lookout(now):
		return
	var walking := c.nav_target != Vector3.INF and Vector2(c.velocity.x, c.velocity.z).length() > 0.5
	# clumsy people trip over nothing
	if walking and rng.randf() < float(t.get("clumsiness", 0.2)) * 0.006:
		c.stumble("clumsy", "")
		return
	var me := c.global_position
	var fwd := c.forward()
	var best_glance: Character = null
	var best_g := 0.0
	for id in s.characters:
		var o: Character = s.characters[id]
		if o == c:
			continue
		var d2 := me.distance_squared_to(o.global_position)
		if d2 > 49.0:
			continue
		var d := sqrt(d2)
		# corridor dance: face to face, both walking, nobody gives way
		if walking and d < 1.1 and now - _dance_cd > 30.0 and o.nav_target != Vector3.INF and fwd.dot(o.forward()) < -0.6 \
				and fwd.dot((o.global_position - me).normalized()) > 0.7 and s.brains.has(id):
			_corridor_dance(s.brains[id])
			return
		if d < 3.2 and now - float(_greeted.get(id, -999.0)) > 90.0 and _can_greet():
			if _greet(o, d, now):
				return
		# what catches the eye: someone on the floor, running, dancing
		var g := 0.0
		if o.is_down():
			g = 3.0
		elif s.dancing(o):
			g = 2.0
		elif Vector2(o.velocity.x, o.velocity.z).length() > 2.6:
			g = 1.5
		if g > best_g:
			best_g = g
			best_glance = o
	if best_glance and _glance_until == 0.0 and state in ["work", "idle", "chat", "coffee", "wander", "lunch", "go_zone"] and rng.randf() < 0.5:
		c.look_at_point(best_glance.eye_position())
		_glance_until = now + rng.randf_range(1.2, 2.5)
		if best_glance.is_down() and Game.time() > c.emote_until and rng.randf() < 0.5:
			c.do_emote("laugh" if s.relations.get_aff(c.id, best_glance.id) < 0.3 else "surprised", 1.5)


func _can_greet() -> bool:
	return c.seated_on == null and Game.time() > c.emote_until and state in ["wander", "go_zone", "coffee", "toilet", "printer", "idle", "lunch", "work"] \
		and not (state == "work" and step >= 2)


## Hello / high five with friends, a nod to the boss, a dirty look at enemies.
func _greet(o: Character, d: float, now: float) -> bool:
	if o.is_down() or o.role == "visitor":
		return false
	_greeted[o.id] = now
	var aff: float = s.relations.get_aff(c.id, o.id)
	if o.is_director():
		if float(t.get("loyalty", 0.5)) > 0.55 or archetype_is(["snitch", "loyal", "intern"]):
			c.look_at_point(o.eye_position())
			c.do_emote("nod", 1.0)
			_say_cat("greet_boss", "happy")
			_glance_until = now + 1.5
			return true
		return false
	var ob: CoworkerBrain = s.brains.get(o.id)
	if aff >= 0.4 and ob and ob._can_greet() and not o.is_player and rng.randf() < 0.7:
		ob._greeted[c.id] = now
		s.high_five(c, o)
		return true
	if aff > 0.05:
		c.look_at_point(o.eye_position())
		c.do_emote("wave" if d > 1.5 else "nod", 1.2)
		if rng.randf() < 0.35:
			_say_cat("greet", "happy", {"name": o.nick})
		_glance_until = now + 1.5
		return true
	if aff < -0.3:
		c.look_at_point(o.eye_position())
		c.do_emote("fist_shake" if float(t.get("grudge", 0.3)) > 0.55 else "suspicious", 1.4)
		if rng.randf() < 0.5:
			_say_cat("glare", "angry", {"name": o.nick})
		if rng.randf() < 0.3:
			c.flash_alert("#@!%", Color(1, 0.35, 0.2), 1.5)
		_glance_until = now + 2.0
		return true
	return false


func archetype_is(list: Array) -> bool:
	return c.archetype in list


## Both step aside… the same way. Twice. Then they laugh it off.
func _corridor_dance(ob: CoworkerBrain) -> void:
	var now: float = s.now()
	_dance_cd = now
	ob._dance_cd = now
	for b in [self, ob]:
		var bc: Character = b.c
		var other: Character = ob.c if b == self else c
		bc.face_dir = (other.global_position - bc.global_position).normalized()
		bc.do_emote("sidestep", 1.6)
		var ws := bc.walk_speed
		bc.walk_speed = 0.05
		s.get_tree().create_timer(1.6).timeout.connect(func():
			if is_instance_valid(bc):
				bc.walk_speed = ws
				bc.face_dir = Vector3.ZERO)
	_say_cat("corridor_dance", "embarrassed")
	s.get_tree().create_timer(0.8).timeout.connect(func():
		if is_instance_valid(ob) and ob.c:
			ob._say_cat("corridor_dance", "laugh"))
	s.game_event("corridor_dance", {"a": c.id, "b": ob.c.id})


## Slacking when the boss shows up: "le chef !" — everybody around scatters back to their desk.
func _boss_lookout(now: float) -> bool:
	if not state in SLACK_STATES or now - _rush_cd < 40.0 or s.day.lunch_active or s.director == null or c.dept == "" and s.day.meeting_active:
		return false
	var boss: Character = s.director
	if boss.is_down() or me_dist(boss) > 11.0 or Perception.visibility(s.world, c, boss, 170.0, 11.0) < 0.1:
		return false
	_say_cat("boss_alert", "panic")
	s.game_event("boss_alert", {"by": c.id})
	for id in s.brains:
		var b: CoworkerBrain = s.brains[id]
		if b != self and b.state in SLACK_STATES and b.c.global_position.distance_to(c.global_position) < 7.0 and now - b._rush_cd > 40.0:
			b.rush_to_desk(rng.randf_range(0.2, 0.9))
	rush_to_desk(0.0)
	return true


func me_dist(o: Character) -> float:
	return c.global_position.distance_to(o.global_position)


func rush_to_desk(delay: float) -> void:
	_rush_cd = s.now()
	c.do_emote("double_take", 0.9)
	c.look_at_point(s.director.eye_position() if s.director else c.eye_position())
	var go := func():
		if is_instance_valid(c) and not c.is_down() and state != "report":
			c.do_emote("", 0.0)
			_switch("work", {"rush": true})
	if delay <= 0.0:
		s.get_tree().create_timer(0.9).timeout.connect(go)
	else:
		s.get_tree().create_timer(0.9 + delay).timeout.connect(go)


func wake_up_startled() -> void:
	c.do_emote("startle", 1.4)
	_say_cat("woke_up", "panic")
	SoundFx.play_at("boing", c.eye_position(), 45.0, 1.3)


## On the phone, pacing around the desk and gesturing.
func _st_phone_walk() -> void:
	var d := _desk()
	if d.is_empty() or s.now() > float(data.get("until", 0.0)) or s.day.meeting_active and c.dept == "":
		c.do_emote("", 0.0)
		_switch("work")
		return
	match step:
		0:
			c.do_emote("phone", 40.0)
			var off := Vector3(rng.randf_range(-2.5, 2.5), 0, rng.randf_range(-2.0, 2.0))
			c.go_to(s.world.nav_closest(d.seat + d.facing * -1.2 + off))
			timer = 8.0
			step = 1
		1:
			if c.arrived(0.6) or timer <= 0.0:
				timer = rng.randf_range(1.5, 3.5)
				step = 2
				if rng.randf() < 0.4:
					_say_cat("phone_call", "neutral" if rng.randf() < 0.6 else "angry")
		2:
			if timer <= 0.0:
				step = 0


const SILLY_WHIMS := ["chicken", "robot", "air_guitar", "disco", "headbang", "helicopter", "sneeze", "flamingo", "victory",
	"tantrum", "jazz_hands", "noodle", "gorilla", "yawn_xxl"]


## A silly dance on a whim (data.emote) or because somebody else started (data.join).
func _st_silly() -> void:
	match step:
		0:
			if timer > 0.0:
				return   # joining: short reaction delay
			c.set_meta("silly_pending", false)
			if c.seated_on and not String(data.get("emote", "")) in Humanoid.SILLY_SEATED:
				c.stand_up()
			# chickens out if the boss is watching (unless already carried away by the crowd)
			if s.director_sees(c) and not data.get("join", false):
				_say_cat("silly_desk", "embarrassed")
				_switch("work")
				return
			c.stop()
			var r: Dictionary = s.silly_dance(c, String(data.get("emote", "chicken")), data.get("join", false))
			if not r.get("ok", false):
				_switch("idle")
				return
			timer = float(Humanoid.SILLY[String(data.get("emote", "chicken"))][1])
			step = 1
		1:
			if timer <= 0.0 or c.is_down():
				_switch("idle")


func can_join_silly() -> bool:
	return state in ["work", "idle", "wander", "chat", "lunch", "go_zone", "coffee", "printer"] and not c.is_down() \
		and c.held == null and not s.in_meeting(c)


func join_silly(e: String, delay: float) -> void:
	if c.seated_on and not e in Humanoid.SILLY_SEATED:
		c.stand_up()
	_switch("silly", {"emote": e, "join": true})
	c.set_meta("silly_pending", true)
	timer = delay
	if rng.randf() < 0.4:
		_say_cat("silly_join", "laugh")


func _st_investigate() -> void:
	match step:
		0:
			c.go_to(s.world.nav_closest(data.pos), false)
			step = 1
			timer = 20.0
		1:
			if c.global_position.distance_to(data.pos) < 2.5 or c.arrived(1.0) or timer <= 0.0:
				c.stop()
				c.do_emote("search", 3.0)
				c.look_at_point(data.pos)
				timer = 3.0
				step = 2
		2:
			if timer <= 0.0:
				_switch("idle")


func _st_report() -> void:
	var boss: Character = s.director
	if boss == null:
		_switch("idle")
		return
	match step:
		0:
			_say_cat("report_go", "angry")
			step = 1
			timer = 60.0
			data.repath = 0.0
		1:
			data.repath = float(data.repath) - 0.25
			if float(data.repath) <= 0.0:
				data.repath = 1.0
				c.go_to(boss.global_position)
			if c.global_position.distance_to(boss.global_position) < 2.0 and not boss.is_down():
				c.stop()
				c.face_dir = (boss.global_position - c.global_position).normalized()
				c.look_at_point(boss.eye_position())
				c.do_emote("point", 2.5)
				s.npc_report(self, data.w)
				step = 2
				timer = 3.5
			elif timer <= 0.0:
				_switch("idle")
		2:
			if timer <= 0.0:
				_switch("idle")


## Accomplice diversion: go talk loudly to the director to keep him busy.
func _st_diversion() -> void:
	var boss: Character = s.director
	if boss == null:
		_switch("idle")
		return
	match step:
		0:
			c.go_to(boss.global_position, true)
			step = 1
			timer = 45.0
		1:
			if c.global_position.distance_to(boss.global_position) < 2.2:
				c.stop()
				c.face_dir = (boss.global_position - c.global_position).normalized()
				c.look_at_point(boss.eye_position())
				_say_cat("diversion", "panic")
				c.do_emote("panic", 3.0)
				s.start_diversion(c, accomplice_for)
				step = 2
				timer = 22.0
			elif timer <= 0.0:
				_switch("idle")
			elif rng.randf() < 0.2:
				c.go_to(boss.global_position, true)
		2:
			if boss:
				c.look_at_point(boss.eye_position())
			if rng.randf() < 0.06:
				_say_cat("diversion", "panic")
			if timer <= 0.0:
				s.end_diversion(c)
				_switch("idle")


func _st_party() -> void:
	var r: Device = s.find_device("radio")
	if r == null or not r.state.get("on", false):
		_switch("idle")
		return
	match step:
		0:
			c.go_to(s.world.nav_closest(r.interact_point() + Vector3(rng.randf_range(-1.5, 1.5), 0, 2.0)))
			step = 1
			timer = 30.0
			_say_cat("radio", "happy")
		1:
			if c.arrived(1.0) or timer <= 0.0:
				c.do_emote("dance", 12.0)
				timer = 12.0
				step = 2
		2:
			if timer <= 0.0:
				_switch("idle")


func _st_search() -> void:
	match step:
		0:
			var targets: Array = s.containers_near(c.global_position, 25.0)
			if targets.is_empty():
				_switch("idle")
				return
			data.target = targets[rng.randi() % targets.size()]
			c.go_to(s.world.nav_closest(data.target.interact_point()))
			step = 1
			timer = 20.0
			c.do_emote("search", 2.0)
		1:
			if c.arrived(1.0) or timer <= 0.0:
				c.humanoid.busy = true
				timer = 2.5
				step = 2
		2:
			if timer <= 0.0:
				c.humanoid.busy = false
				s.npc_searches_container(c, data.target)
				if not s.events.active("lost_item"):
					_switch("idle")
				else:
					step = 0


func _st_wrong_meeting() -> void:
	match step:
		0:
			c.go_to(s.world.random_point_in_zone("meeting"))
			step = 1
			timer = 40.0
		1:
			if c.arrived(1.0) or timer <= 0.0:
				c.do_emote("shrug", 3.0)
				s.npc_say(c, "Euh… il n'y a personne ?", "surprised")
				s.npc_reaction(c, "wrong_meeting", {})
				timer = 4.0
				step = 2
		2:
			if timer <= 0.0:
				believes_meeting_moved = false
				_switch("idle")


func _st_follow() -> void:
	var who: Character = s.characters.get(data.get("who", ""))
	if who == null or timer <= 0.0:
		_switch("idle")
		return
	if c.global_position.distance_to(who.global_position) > 2.0:
		c.go_to(who.global_position)
	else:
		c.stop()
		c.look_at_point(who.eye_position())


# ------------------------------------------------------------------ perception hooks
func on_hear(ev: Dictionary, perceived: float) -> void:
	if c.is_down() or state in ["report", "diversion", "react"]:
		return
	var kind: String = ev.kind
	if kind == "footstep":
		return
	mem.hear(kind, ev.pos, ev.zone, perceived, s.now())
	var now: float = s.now()
	if perceived > 30.0:
		c.look_at_point(ev.pos + Vector3(0, 0.8, 0))
	if perceived > 42.0:
		c.flash_alert("?", Color(1, 0.85, 0.2), 1.8)
	if perceived > 42.0 and now - _last_noise_react > 6.0:
		_last_noise_react = now
		match kind:
			"fart":
				c.do_emote("laugh", 3.0)
				_say_cat("witness_fart", "laugh")
			"radio":
				if float(t.get("work", 0.5)) > 0.7:
					_say_cat("radio", "angry")
			"printer":
				_say_cat("printer_spam", "surprised")
			_:
				if rng.randf() < 0.5:
					_say_cat("react_noise", "surprised")
		if state in ["work", "idle", "wander"] and float(t.get("observation", 0.5)) > 0.55 and perceived > 50.0 and rng.randf() < 0.5:
			_resume = ""
			_switch("investigate", {"pos": ev.pos})


func on_witness(act: Dictionary, info: Dictionary) -> void:
	mem.remember_act(act, info.id, info.desc, info.conf, s.now())
	if c.is_down() or state in ["report", "diversion"]:
		return
	var actor_c: Character = s.characters.get(act.actor)
	if actor_c:
		c.look_at_point(actor_c.eye_position())
	c.flash_alert("!", Color(1, 0.3, 0.2), 2.5)
	if act.get("victim", "") == c.id:
		c.do_emote("angry", 2.5)
		_say_cat("victim_" + _victim_cat(act.kind), "angry")
		mem.add_grievance(info.id, 1.0)
	elif int(act.sev) <= 2 and rng.randf() < 0.6:
		c.do_emote("laugh" if rng.randf() < 0.6 else "suspicious", 2.0)
		_say_cat("witness_prank", "laugh")
	else:
		c.do_emote("suspicious", 2.0)
	if bribed_by != "" and bribed_by == info.id:
		return
	pending.append({"act": act, "decide_at": s.now() + rng.randf_range(4.0, 14.0), "who": info.id})


func _victim_cat(kind: String) -> String:
	match kind:
		"wallpaper":
			return "wallpaper"
		"postits":
			return "postits"
		"lower_seat":
			return "lowseat"
		"salt_coffee":
			return "salt"
	return "chair"


func _process_pending() -> void:
	if pending.is_empty() or state in ["report", "meeting", "diversion"] or c.is_down():
		return
	var p: Dictionary = pending[0]
	if s.now() < float(p.decide_at):
		return
	pending.pop_front()
	var act: Dictionary = p.act
	var w := mem.knows_act(int(act.id))
	if w.is_empty() or w.reported:
		return
	var chance := Testimony.report_chance(c.id, t, s.relations, mem, String(w.actor), int(act.sev), String(act.get("victim", "")))
	if rng.randf() < chance and s.director:
		w.reported = true
		_resume = ""
		_switch("report", {"w": w})
	elif rng.randf() < float(t.get("gossip", 0.4)) * 0.6:
		needs.social += 0.5


# ------------------------------------------------------------------ social hooks (from player)
func talked_to(by: Character) -> void:
	if state in ["work", "idle", "wander", "coffee", "chat", "lunch", "go_zone"] or c.seated_on:
		c.face_dir = (by.global_position - c.global_position).normalized() if c.seated_on == null else Vector3.ZERO
		c.look_at_point(by.eye_position())
		if c.seated_on == null and state != "react":
			c.stop()
			_resume = state if state != "react" else ""
			state = "react"
			timer = 3.0


func ask_diversion(for_id: String) -> void:
	accomplice_for = for_id
	_switch("diversion")


func believe_meeting_moved() -> void:
	believes_meeting_moved = true


func on_meeting_started() -> void:
	if c.dept != "":
		return   # the Synergie meeting is for the open-space team only
	if believes_meeting_moved:
		s.npc_reaction(c, "wrong_meeting", {"by": c.get_meta("lied_by", s.find_device("planning").state.get("by", "") if s.find_device("planning") else "")})
		if rng.randf() < 0.5:
			_switch("wrong_meeting")
		return
	if state in ["report", "diversion"] or c.is_down():
		return
	_switch("meeting")


## Lunch starts/ends: drop the current routine activity.
func on_schedule_changed() -> void:
	if state in ["work", "wander", "chat", "printer", "idle", "lunch"] and not c.is_down():
		_switch("idle")


func react_to(what: String, cat: String, emotion: String, dur := 2.5, look_pos := Vector3.INF) -> void:
	if c.is_down():
		return
	if state != "react":
		_resume = state if state in ["work", "meeting", "lunch", "chat", "coffee"] else ""
	if c.seated_on == null:
		c.stop()
	state = "react"
	timer = dur
	if look_pos != Vector3.INF:
		c.look_at_point(look_pos)
	c.do_emote(what, dur)
	if cat != "":
		_say_cat(cat, emotion)


func _say_cat(cat: String, emotion := "neutral", slots := {}) -> void:
	var now: float = s.now()
	if now - _last_bark < 2.5:
		return
	_last_bark = now
	s.npc_say(c, s.barks.pick(cat, slots), emotion)
