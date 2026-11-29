class_name MeshKit
## Procedural modelling toolkit. Builds bevelled / rounded meshes so furniture and
## characters do not look like raw cubes. Meshes are cached by parameters and shared.

static var _cache: Dictionary = {}
## Geometric detail (segments, subdivisions): 1 on PC, lower on phones ("low" quality).
static var detail := 1.0


static func _d(n: int, minimum: int) -> int:
	return maxi(minimum, roundi(n * detail)) if detail < 1.0 else n


## Box with rounded edges and corners (radius r). Smooth normals, box-projected UVs (1 unit = uv_scale).
static func rounded_box(size: Vector3, r: float = 0.02, arc_steps: int = 3, uv_scale: float = 1.0) -> ArrayMesh:
	r = minf(r, minf(size.x, minf(size.y, size.z)) * 0.5 - 0.0005)
	r = maxf(r, 0.0)
	arc_steps = _d(arc_steps, 1)
	var key := "rbox_%s_%.4f_%d_%.3f" % [size, r, arc_steps, uv_scale]
	if _cache.has(key):
		return _cache[key]
	var h := size * 0.5
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var inner := h - Vector3(r, r, r)
	# Each face: grid in (u,v) over its two tangent axes, coordinates concentrated at edges.
	var faces := [
		[Vector3.RIGHT, Vector3.BACK, Vector3.UP], [Vector3.LEFT, Vector3.FORWARD, Vector3.UP],
		[Vector3.UP, Vector3.RIGHT, Vector3.BACK], [Vector3.DOWN, Vector3.RIGHT, Vector3.FORWARD],
		[Vector3.BACK, Vector3.RIGHT, Vector3.UP], [Vector3.FORWARD, Vector3.LEFT, Vector3.UP],
	]
	for f in faces:
		var n: Vector3 = f[0]
		var tu: Vector3 = f[1]
		var tv: Vector3 = f[2]
		var hu := absf(h.dot(tu))
		var hv := absf(h.dot(tv))
		var cu := _coords(hu, r, arc_steps)
		var cv := _coords(hv, r, arc_steps)
		var hn := absf(h.dot(n))
		var grid: Array = []
		for j in cv.size():
			var row: Array = []
			for i in cu.size():
				var p: Vector3 = n * hn + tu * cu[i] + tv * cv[j]
				var q := Vector3(clampf(p.x, -inner.x, inner.x), clampf(p.y, -inner.y, inner.y), clampf(p.z, -inner.z, inner.z))
				var d := p - q
				var nn := d.normalized() if d.length() > 0.00001 else n
				var v := q + nn * r
				row.append([v, nn])
			grid.append(row)
		for j in cv.size() - 1:
			for i in cu.size() - 1:
				var a: Array = grid[j][i]
				var b: Array = grid[j][i + 1]
				var c: Array = grid[j + 1][i + 1]
				var d2: Array = grid[j + 1][i]
				for tri in [[a, b, c], [a, c, d2]]:
					# Godot treats clockwise triangles as front faces: enforce it from the normal.
					var fn: Vector3 = (tri[1][0] - tri[0][0]).cross(tri[2][0] - tri[0][0])
					if fn.length_squared() < 1e-14:
						continue
					if fn.dot(tri[0][1] + tri[1][1] + tri[2][1]) > 0.0:
						tri = [tri[0], tri[2], tri[1]]
					for vtx in tri:
						st.set_normal(vtx[1])
						st.set_uv(_box_uv(vtx[0], vtx[1]) * uv_scale)
						st.add_vertex(vtx[0])
	st.generate_tangents()
	var m := st.commit()
	_cache[key] = m
	return m


static func _coords(half: float, r: float, steps: int) -> PackedFloat32Array:
	var c := PackedFloat32Array()
	if r <= 0.0001:
		c.append(-half)
		c.append(half)
		return c
	for i in steps + 1:
		var a := float(i) / steps * PI * 0.5
		c.append(-half + r - r * cos(a))
	for i in steps + 1:
		var a := float(i) / steps * PI * 0.5
		var v := half - r + r * sin(a)
		if v > c[c.size() - 1] + 0.00001:
			c.append(v)
	return c


static func _box_uv(p: Vector3, n: Vector3) -> Vector2:
	var an := n.abs()
	if an.x >= an.y and an.x >= an.z:
		return Vector2(p.z * signf(n.x), -p.y)
	if an.y >= an.z:
		return Vector2(p.x, p.z * signf(n.y))
	return Vector2(-p.x * signf(n.z), -p.y)


static func cylinder(radius: float, height: float, segments: int = 16, top_r: float = -1.0) -> CylinderMesh:
	segments = _d(segments, 6)
	var key := "cyl_%.3f_%.3f_%d_%.3f" % [radius, height, segments, top_r]
	if _cache.has(key):
		return _cache[key]
	var m := CylinderMesh.new()
	m.bottom_radius = radius
	m.top_radius = radius if top_r < 0.0 else top_r
	m.height = height
	m.radial_segments = segments
	m.rings = 1
	_cache[key] = m
	return m


static func sphere(radius: float, segs: int = 16, height_scale: float = 1.0) -> SphereMesh:
	segs = _d(segs, 6)
	var key := "sph_%.3f_%d_%.3f" % [radius, segs, height_scale]
	if _cache.has(key):
		return _cache[key]
	var m := SphereMesh.new()
	m.radius = radius
	m.height = radius * 2.0 * height_scale
	m.radial_segments = segs
	m.rings = maxi(segs / 2, 4)
	_cache[key] = m
	return m


static func capsule(radius: float, height: float, segs: int = 12) -> CapsuleMesh:
	segs = _d(segs, 6)
	var key := "cap_%.3f_%.3f_%d" % [radius, height, segs]
	if _cache.has(key):
		return _cache[key]
	var m := CapsuleMesh.new()
	m.radius = radius
	m.height = maxf(height, radius * 2.0)
	m.radial_segments = segs
	m.rings = 4
	_cache[key] = m
	return m


static func torus(inner: float, outer: float, segs: int = 16) -> TorusMesh:
	segs = _d(segs, 6)
	var key := "tor_%.3f_%.3f_%d" % [inner, outer, segs]
	if _cache.has(key):
		return _cache[key]
	var m := TorusMesh.new()
	m.inner_radius = inner
	m.outer_radius = outer
	m.rings = segs
	m.ring_segments = 8
	_cache[key] = m
	return m


static func quad(size: Vector2) -> QuadMesh:
	var key := "quad_%s" % size
	if _cache.has(key):
		return _cache[key]
	var m := QuadMesh.new()
	m.size = size
	_cache[key] = m
	return m


static func plane(size: Vector2, subdiv: int = 0) -> PlaneMesh:
	var key := "plane_%s_%d" % [size, subdiv]
	if _cache.has(key):
		return _cache[key]
	var m := PlaneMesh.new()
	m.size = size
	m.subdivide_width = subdiv
	m.subdivide_depth = subdiv
	_cache[key] = m
	return m


## Smooth organic solid swept along +Y through elliptic cross-sections.
## rings: Array of [y, rx, rz, cz(, cx)] (cz/cx = centre offset). Rings are Catmull-Rom interpolated
## (sub steps per span) and both ends get rounded caps of length cap0 / cap1 (0 = flat).
## swap_yz turns the sweep axis into +Z (feet, shoes). Vertices are shared all round, so shading is seamless.
static func loft(rings: Array, segs: int = 16, sub: int = 3, cap0: float = -1.0, cap1: float = -1.0, swap_yz := false) -> ArrayMesh:
	segs = _d(segs, 6)
	sub = _d(sub, 1)
	var key := "loft_%s_%d_%d_%.3f_%.3f_%s" % [str(rings).hash(), segs, sub, cap0, cap1, swap_yz]
	if _cache.has(key):
		return _cache[key]
	var rr: Array = []
	for r in rings:
		var v: Array = r.duplicate()
		while v.size() < 5:
			v.append(0.0)
		rr.append(v)
	# Catmull-Rom interpolation of every ring parameter
	var dense: Array = []
	for i in rr.size() - 1:
		var p0: Array = rr[maxi(i - 1, 0)]
		var p1: Array = rr[i]
		var p2: Array = rr[i + 1]
		var p3: Array = rr[mini(i + 2, rr.size() - 1)]
		for s in sub:
			var t := float(s) / sub
			var o: Array = []
			for c in 5:
				o.append(_cr(p0[c], p1[c], p2[c], p3[c], t))
			o[1] = maxf(o[1], 0.0005)
			o[2] = maxf(o[2], 0.0005)
			dense.append(o)
	dense.append(rr[rr.size() - 1])
	var dir := signf(rr[rr.size() - 1][0] - rr[0][0])
	if dir == 0.0:
		dir = 1.0
	# rounded caps
	var c0: float = cap0 if cap0 >= 0.0 else minf(rr[0][1], rr[0][2])
	var c1: float = cap1 if cap1 >= 0.0 else minf(rr[rr.size() - 1][1], rr[rr.size() - 1][2])
	var steps := 4
	var head: Array = []
	var a: Array = dense[0]
	for k in range(steps, 0, -1):
		var th := float(k) / (steps + 1) * PI * 0.5
		head.append([a[0] - dir * c0 * sin(th), a[1] * cos(th), a[2] * cos(th), a[3], a[4]])
	var tail: Array = []
	var z: Array = dense[dense.size() - 1]
	for k in range(1, steps + 1):
		var th2 := float(k) / (steps + 1) * PI * 0.5
		tail.append([z[0] + dir * c1 * sin(th2), z[1] * cos(th2), z[2] * cos(th2), z[3], z[4]])
	var all: Array = head + dense + tail
	var pole0 := Vector3(a[4], a[0] - dir * c0, a[3])
	var pole1 := Vector3(z[4], z[0] + dir * c1, z[3])
	var verts := PackedVector3Array()
	var centers := PackedVector3Array()
	verts.append(pole0)
	centers.append(pole0 + Vector3(0, dir * 0.01, 0))
	for r in all:
		var cen := Vector3(r[4], r[0], r[3])
		for i in segs:
			var ang := float(i) / segs * TAU
			verts.append(cen + Vector3(sin(ang) * r[1], 0, -cos(ang) * r[2]))
			centers.append(cen)
	verts.append(pole1)
	centers.append(pole1 - Vector3(0, dir * 0.01, 0))
	if swap_yz:
		for i in verts.size():
			verts[i] = Vector3(verts[i].x, verts[i].z, verts[i].y)
			centers[i] = Vector3(centers[i].x, centers[i].z, centers[i].y)
	var idx := PackedInt32Array()
	var nr := all.size()
	var last := verts.size() - 1
	for i in segs:
		var i2 := (i + 1) % segs
		_tri(idx, verts, centers, 0, 1 + i, 1 + i2)
		_tri(idx, verts, centers, last, 1 + (nr - 1) * segs + i, 1 + (nr - 1) * segs + i2)
	for r in nr - 1:
		for i in segs:
			var i2 := (i + 1) % segs
			var a0 := 1 + r * segs + i
			var a1 := 1 + r * segs + i2
			var b0 := a0 + segs
			var b1 := a1 + segs
			_tri(idx, verts, centers, a0, a1, b1)
			_tri(idx, verts, centers, a0, b1, b0)
	var m := _indexed_mesh(verts, idx)
	_cache[key] = m
	return m


static func _cr(p0: float, p1: float, p2: float, p3: float, t: float) -> float:
	var t2 := t * t
	var t3 := t2 * t
	return 0.5 * ((2.0 * p1) + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3)


## Adds a triangle wound clockwise as seen from outside (Godot front face), using a per-vertex inside reference.
static func _tri(idx: PackedInt32Array, v: PackedVector3Array, inside: PackedVector3Array, a: int, b: int, c: int) -> void:
	var fn := (v[b] - v[a]).cross(v[c] - v[a])
	var out := (v[a] + v[b] + v[c]) / 3.0 - (inside[a] + inside[b] + inside[c]) / 3.0
	if fn.dot(out) > 0.0:
		idx.append_array([a, c, b])
	else:
		idx.append_array([a, b, c])


static func _indexed_mesh(verts: PackedVector3Array, idx: PackedInt32Array) -> ArrayMesh:
	# smooth normals = area-weighted average of the faces sharing each vertex (outward = -cross for CW faces)
	var norms := PackedVector3Array()
	norms.resize(verts.size())
	for t in range(0, idx.size(), 3):
		var fn := (verts[idx[t + 2]] - verts[idx[t]]).cross(verts[idx[t + 1]] - verts[idx[t]])
		for k in 3:
			norms[idx[t + k]] += fn
	var uvs := PackedVector2Array()
	uvs.resize(verts.size())
	for i in verts.size():
		norms[i] = norms[i].normalized() if norms[i].length_squared() > 1e-20 else Vector3.UP
		uvs[i] = Vector2(atan2(verts[i].x, -verts[i].z) / TAU + 0.5, verts[i].y)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_TEX_UV] = uvs
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


## Hair "helmet": a sphere shell (centre at origin) cut along a hairline that depends on the direction:
## front_lat at the forehead, side_lat above the ears, back_lat at the nape (degrees of latitude),
## plus an optional wavy fringe. The lower edge rolls inwards so the cut never shows a hard rim.
static func hair_shell(radius: float, front_lat: float, side_lat: float, back_lat: float, wave_amp := 0.0, wave_n := 6, segs := 28, part := 0.0) -> ArrayMesh:
	var key := "hair_%.3f_%.1f_%.1f_%.1f_%.1f_%d_%d_%.2f" % [radius, front_lat, side_lat, back_lat, wave_amp, wave_n, segs, part]
	if _cache.has(key):
		return _cache[key]
	var rows := 9
	var verts := PackedVector3Array()
	var inside := PackedVector3Array()
	verts.append(Vector3(0, radius, 0))
	inside.append(Vector3.ZERO)
	for i in segs:
		var az := float(i) / segs * TAU
		var t := (1.0 - cos(az)) * 0.5
		var s2 := sin(az) * sin(az)
		var lm := lerpf(front_lat, back_lat, t) + (side_lat - (front_lat + back_lat) * 0.5) * s2
		lm += wave_amp * sin(az * wave_n) * pow(1.0 - t, 2.0)
		var lmr := deg_to_rad(lm)
		for k in rows + 2:
			var lat: float
			var rad := radius
			if k < rows:
				lat = lerpf(PI * 0.5, lmr, float(k + 1) / rows)
				# a little volume on top, slight side-parting bulge
				rad *= 1.0 + 0.04 * sin(lerpf(0.0, PI, float(k + 1) / rows)) + part * 0.03 * sin(az) * (1.0 - float(k) / rows)
			elif k == rows:
				lat = lmr - 0.04
				rad *= 0.975
			else:
				lat = lmr - 0.02
				rad *= 0.9
			verts.append(Vector3(sin(az) * cos(lat), sin(lat), -cos(az) * cos(lat)) * rad)
			inside.append(Vector3.ZERO)
	var idx := PackedInt32Array()
	var per := rows + 2
	for i in segs:
		var i2 := (i + 1) % segs
		_tri(idx, verts, inside, 0, 1 + i * per, 1 + i2 * per)
		for k in per - 1:
			var a0 := 1 + i * per + k
			var a1 := 1 + i2 * per + k
			_tri(idx, verts, inside, a0, a1, a1 + 1)
			_tri(idx, verts, inside, a0, a1 + 1, a0 + 1)
	var m := _indexed_mesh(verts, idx)
	_cache[key] = m
	return m


## Arched leaf blade (grows along +Y, curls towards +Z), thin but solid so it reads from both sides.
static func leaf(length: float, width: float, bend: float, thick := 0.006) -> ArrayMesh:
	var rings: Array = []
	for i in 7:
		var t := float(i) / 6.0
		var w := width * pow(sin(PI * minf(t * 0.92 + 0.04, 1.0)), 0.75) * (1.0 - 0.25 * t)
		rings.append([t * length, maxf(w, 0.004), thick * (1.0 - 0.5 * t), bend * t * t])
	return loft(rings, 8, 2, 0.004, 0.01)


## Adds a MeshInstance3D child; returns it for further tweaking.
static func add(parent: Node3D, mesh: Mesh, mat: Material, pos := Vector3.ZERO, rot_deg := Vector3.ZERO, shadows := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


static func add_box(parent: Node3D, size: Vector3, mat: Material, pos := Vector3.ZERO, r := 0.015, rot_deg := Vector3.ZERO, uv := 1.0) -> MeshInstance3D:
	return add(parent, rounded_box(size, r, 2 if r < 0.03 else 3, uv), mat, pos, rot_deg)


static func clear_cache() -> void:
	_cache.clear()


## Merges static MeshInstance3D nodes under `root` into one mesh per material (and per
## `cell`-sized square of the floor when cell > 0, so culling still works). Cuts draw calls and
## per-node transform updates. Never merges: nodes in `skip` (and their subtrees: screens,
## switched lights, moving parts) and anything with a script (devices, props, doors…) or under
## one. Plain Node3D pivots are walked through. Returns meshes removed.
## multi = true: everything under `root` becomes ONE MeshInstance3D with one surface per
## material (fewest nodes; used for character joints).
static func batch(root: Node3D, skip: Dictionary, cell := 0.0, multi := false) -> int:
	var groups := {}
	var stack: Array = [[root, Transform3D.IDENTITY]]
	while not stack.is_empty():
		var e: Array = stack.pop_back()
		var n: Node3D = e[0]
		var xf: Transform3D = e[1]
		for ch in n.get_children():
			if skip.has(ch) or not ch is Node3D or ch.get_script() != null:
				continue
			var cx: Transform3D = xf * (ch as Node3D).transform
			if ch is MeshInstance3D:
				var mi := ch as MeshInstance3D
				if mi.get_child_count() > 0 or mi.mesh == null or mi.material_override == null or not mi.visible:
					continue
				var c := ""
				if cell > 0.0:
					var center: Vector3 = cx * mi.mesh.get_aabb().get_center()
					c = "%d_%d" % [floori(center.x / cell), floori(center.z / cell)]
				var key := "%d|%d|%d|%s" % [mi.material_override.get_instance_id(), mi.cast_shadow, mi.layers, c]
				if not groups.has(key):
					groups[key] = []
				groups[key].append([mi, cx])
			elif ch.get_class() == "Node3D":
				stack.append([ch, cx])
	var removed := 0
	if multi:
		var total := 0
		for key in groups:
			total += (groups[key] as Array).size()
		if total < 2:
			return 0
		var am := ArrayMesh.new()
		var cast := GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for key in groups:
			var st2 := SurfaceTool.new()
			for it in groups[key]:
				var m2: Mesh = (it[0] as MeshInstance3D).mesh
				for si in m2.get_surface_count():
					st2.append_from(m2, si, it[1])
			st2.commit(am)
			am.surface_set_material(am.get_surface_count() - 1, (groups[key][0][0] as MeshInstance3D).material_override)
			if (groups[key][0][0] as MeshInstance3D).cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF:
				cast = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		var one := MeshInstance3D.new()
		one.name = "Batch"
		one.mesh = am
		one.cast_shadow = cast
		root.add_child(one)
		for key in groups:
			for it in groups[key]:
				var mi0: MeshInstance3D = it[0]
				mi0.get_parent().remove_child(mi0)
				mi0.free()
				removed += 1
		return removed
	for key in groups:
		var items: Array = groups[key]
		if items.size() < 2:
			continue
		var st := SurfaceTool.new()
		for it in items:
			var m: Mesh = (it[0] as MeshInstance3D).mesh
			for si in m.get_surface_count():
				st.append_from(m, si, it[1])
		var first: MeshInstance3D = items[0][0]
		var merged := MeshInstance3D.new()
		merged.name = "Batch"
		merged.mesh = with_lods(st.commit()) if cell > 0.0 else st.commit()
		merged.material_override = first.material_override
		merged.cast_shadow = first.cast_shadow
		merged.layers = first.layers
		root.add_child(merged)
		for it in items:
			var mi: MeshInstance3D = it[0]
			mi.get_parent().remove_child(mi)
			mi.free()
			removed += 1
	return removed


## Same mesh with automatic levels of detail (simplified versions the renderer picks for
## far away objects; meshoptimizer, native). Keeps materials and skinning.
static func with_lods(am: ArrayMesh) -> Mesh:
	var im := ImporterMesh.new()
	for i in am.get_surface_count():
		im.add_surface(Mesh.PRIMITIVE_TRIANGLES, am.surface_get_arrays(i), [], {}, am.surface_get_material(i))
	im.generate_lods(25.0, 60.0, [])
	return im.get_mesh()
