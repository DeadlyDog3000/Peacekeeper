# PEACEKEEPER — the UH-60 Black Hawk, built to its real dimensions (DeadlyDog's own model, no outside source):
# the long low flat-sided cabin leaning in toward its roof, the stepped nose with its big windscreen panes, the
# overhead windows and the chin windows, the two engine nacelles either side of the transmission's doghouse with
# their exhausts turned out, both sliding cabin doors run back OPEN (a dark cabin with its floor and a back-to-back
# bench the troops ride on), the aft fuselage sweeping up into the boom, the tail pylon with its canted four-bladed
# tail rotor on the right, the big stabilator low on the tail, fixed main gear under the forward sponsons and the
# tail wheel under the boom. Painted black, the way the night-flying special operations Black Hawks are.
#   blender -b -P tools/blender/uh60.py -- models/vehicles/uh60.glb
# Metres; nose to -Y (the glTF export turns that to +Z); the origin on the ground under the mast. Nodes the game looks
# for: Rotor_Hub (spins about up), Tail_Rotor (spins about its own X: the shaft, canted 20 degrees from the boom's
# side axis), Seat_L1..4 / Seat_R1..4 (where the troops sit, at the hip), Door_L / Door_R (the floor's edge, mid door).
# Sides follow mh6.py and the game: L is -X, R is +X (the game seats L riders facing -X). The pilot's own right is
# -X, so the tail rotor (on the real aircraft's right) is on the -X side of the fin.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "uh60.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def mat(name, rgb, rough=0.6, metal=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if alpha < 1: b.inputs["Alpha"].default_value = alpha; m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    return m
PAINT = mat("Paint", (0.014, 0.015, 0.016), 0.6, 0.08)
GLASS = mat("Glass", (0.02, 0.03, 0.035), 0.06, 0.3, 0.65)
METAL = mat("Metal", (0.06, 0.062, 0.06), 0.45, 0.7)
RUBBER = mat("Dark", (0.014, 0.014, 0.015), 0.85)
ROTOR = mat("Rotor", (0.025, 0.026, 0.027), 0.6, 0.2)
INSIDE = mat("Interior", (0.018, 0.019, 0.018), 0.9)
FLOOR = mat("Floor", (0.03, 0.031, 0.028), 0.85, 0.2)

def obj(name, me, parent=None, m=PAINT):
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if m and not me.materials: me.materials.append(m)
    if parent: o.parent = parent
    return o
def empty(name, loc, parent=None, rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, None); S.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if parent: o.parent = parent
    return o
root = empty("UH60", (0, 0, 0))

def box(name, size, loc, parent=root, m=PAINT, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, parent, m); o.scale = size; o.location = loc; o.rotation_euler = rot; return o
def tube(name, r, a, b, parent=root, m=METAL, seg=12):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length)
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    o.location = (a + b) / 2; o.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); o.parent = parent; return o

# a mesh lofted through rings of equal length (each a list of points), capped at both ends
def loft(name, rings, parent=root, m=PAINT, cap=True):
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in ring] for ring in rings]; n = len(rings[0])
    for a, b in zip(R, R[1:]):
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, parent, m)
# a section of the fuselage: a superellipse (flat sides, rounded chines), the sides leaning in toward the roof
def fsec(y, w, zb, zt, nb, nt, tumble, N=40, x0=0.0):
    pts = []
    for k in range(N):
        t = 2 * math.pi * k / N - math.pi / 2; c, s = math.cos(t), math.sin(t)
        n = nb if s < 0 else nt
        xs = math.copysign(abs(c) ** (2 / n), c); zs = math.copysign(abs(s) ** (2 / n), s)
        f = (zs + 1) / 2
        pts.append((x0 + w / 2 * xs * (1 - tumble * f), y, zb + f * (zt - zb)))
    return pts
def lerp_keys(keys, y):
    for a, b in zip(keys, keys[1:]):
        if a[0] <= y <= b[0]:
            u = (y - a[0]) / (b[0] - a[0]) if b[0] > a[0] else 0
            return [p + (q - p) * u for p, q in zip(a[1:], b[1:])]
    return list(keys[-1][1:]) if y > keys[-1][0] else list(keys[0][1:])
def stations(keys, extra, step):
    ys = sorted(set([k[0] for k in keys] + extra)); outy = []
    for a, b in zip(ys, ys[1:]):
        st = step(a); n = max(1, math.ceil((b - a) / st - 1e-6))
        outy += [a + (b - a) * i / n for i in range(n)]
    return outy + [ys[-1]]
# an airfoil (teardrop) section: (along chord from the leading edge, half thickness) pairs
def airfoil(chord, ht, M=12):
    pts = []
    for k in range(M):
        t = 2 * math.pi * k / M; u = (1 - math.cos(t)) / 2
        pts.append((u * chord, math.copysign(ht * 4 * (math.sqrt(u) - u), math.sin(t)) if 0 < u < 1 else 0.0))
    return pts

# ---- the fuselage: (y, width, belly z, roof z, bottom/top superellipse powers, lean-in)
FUS = [
    (-5.12, 0.30, 1.08, 1.34, 2.2, 2.2, 0.00),
    (-5.04, 0.84, 0.93, 1.50, 2.3, 2.3, 0.04),
    (-4.86, 1.30, 0.79, 1.61, 2.5, 2.4, 0.07),
    (-4.62, 1.64, 0.69, 1.69, 2.8, 2.6, 0.10),
    (-4.40, 1.88, 0.63, 1.75, 3.0, 2.8, 0.12),   # the step: the windscreen rises from here
    (-4.05, 2.12, 0.58, 2.06, 3.4, 3.0, 0.14),
    (-3.72, 2.27, 0.55, 2.31, 3.6, 3.2, 0.15),
    (-3.30, 2.34, 0.55, 2.37, 3.8, 3.4, 0.14),
    (-2.60, 2.36, 0.55, 2.38, 4.0, 3.6, 0.13),
    (1.30, 2.36, 0.55, 2.38, 4.0, 3.6, 0.13),
    (2.20, 2.18, 0.80, 2.38, 3.6, 3.4, 0.12),    # the aft fuselage sweeps up into the boom
    (3.00, 1.76, 1.10, 2.38, 3.0, 3.0, 0.10),
    (3.80, 1.26, 1.37, 2.37, 2.6, 2.6, 0.08),
    (4.60, 0.92, 1.55, 2.34, 2.3, 2.3, 0.05),
    (6.00, 0.74, 1.66, 2.30, 2.1, 2.1, 0.03),
    (8.00, 0.62, 1.77, 2.30, 2.0, 2.0, 0.02),
    (9.00, 0.56, 1.84, 2.33, 2.0, 2.0, 0.0),
    (9.75, 0.42, 1.96, 2.38, 2.0, 2.0, 0.0),
]
DOOR_Y = (-1.85, -0.05); DOOR_Z = (0.78, 2.12)
EXTRA = [-4.55, -4.36, -3.76, -3.66, -3.1, -2.75, -2.5, -1.95, DOOR_Y[0], DOOR_Y[1]]
ys = stations(FUS, EXTRA, lambda y: 0.09 if y < -4.4 else (0.16 if y < -2.5 else (0.3 if y < 1.4 else 0.4)))
fus = loft("Fuselage", [fsec(y, *lerp_keys(FUS, y)) for y in ys])
me = fus.data; me.materials.append(GLASS); me.materials.append(INSIDE); me.materials.append(GLASS)
bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); kill = []
for f in bm.faces:
    c, n = f.calc_center_median(), f.normal; ax = abs(c.x); side = abs(n.x) > 0.6
    glass = False
    # the windscreen: the two big front panes, their wrap-round corner panes, a post down the middle
    if -4.38 < c.y < -3.76 and n.z > 0.12 and n.y < -0.15 and ax > 0.06 and c.z > 1.72: glass = True
    if -4.38 < c.y < -3.76 and 0.5 < abs(n.x) < 0.9 and c.z > 1.62 and n.z > -0.1: glass = True
    # the overhead windows in the cockpit roof
    if -3.66 < c.y < -3.1 and n.z > 0.8 and 0.14 < ax < 0.72: glass = True
    # the cockpit doors' windows, the crew chief's / gunner's window behind them
    if side and -3.66 < c.y < -2.75 and 1.38 < c.z < 2.16: glass = True
    if side and -2.5 < c.y < -1.95 and 1.45 < c.z < 2.05: glass = True
    # the chin windows low in the nose, under the instrument panel
    if -4.55 < c.y < -3.76 and 0.82 < c.z < 1.3 and abs(n.x) > 0.45 and n.z < 0.3: glass = True
    f.material_index = 1 if glass else 0
    # the cabin doors: slid back, open
    if side and DOOR_Y[0] < c.y < DOOR_Y[1] and DOOR_Z[0] < c.z < DOOR_Z[1]: kill.append(f)
bmesh.ops.delete(bm, geom=kill, context="FACES"); bm.to_mesh(me); bm.free()
sol = fus.modifiers.new("thick", "SOLIDIFY"); sol.thickness = 0.04; sol.offset = -1
sol.material_offset = 2; sol.material_offset_rim = 2      # the inner skin dark, the glass glass

# ---- the doors run back on their rails: a panel outside the aft cabin each side, its window
lean = math.atan2(0.13 * 1.18, DOOR_Z[1] - 0.55)
for sx in (-1, 1):
    zc = (DOOR_Z[0] + DOOR_Z[1]) / 2; dy = DOOR_Y[1] - DOOR_Y[0]
    xc = sx * (1.18 * (1 - 0.13 * (zc - 0.55) / 1.83) + 0.05)
    box("CabinDoor", (0.045, dy + 0.06, DOOR_Z[1] - DOOR_Z[0] + 0.06), (xc, DOOR_Y[1] + dy / 2 + 0.08, zc), rot=(0, -sx * lean, 0))
    box("DoorWindow", (0.05, 0.75, 0.48), (xc + sx * 0.008, DOOR_Y[1] + dy / 2 + 0.08, 1.72), m=GLASS, rot=(0, -sx * lean, 0))
    tube("DoorRail", 0.03, (sx * 1.07, DOOR_Y[0], 2.2), (sx * 1.07, DOOR_Y[1] + dy + 0.2, 2.2), m=METAL, seg=8)

# ---- inside: the cabin floor, a bench down the middle (back to back, the troops facing out of the doors),
# the cockpit's two seats and its instrument panel under the glareshield
box("CabinFloor", (2.18, 3.9, 0.06), (0, -0.65, DOOR_Z[0] - 0.03), m=FLOOR)
box("CockpitFloor", (2.0, 1.9, 0.06), (0, -3.5, 0.72), m=FLOOR)
BY = (-2.35, 0.65)
for sx in (-1, 1):
    box("BenchSeat", (0.46, BY[1] - BY[0], 0.07), (sx * 0.3, sum(BY) / 2, 1.17), m=INSIDE)
    for y in (BY[0] + 0.1, sum(BY) / 2, BY[1] - 0.1): tube("BenchLeg", 0.025, (sx * 0.4, y, 0.8), (sx * 0.4, y, 1.15), m=METAL, seg=8)
box("BenchBack", (0.08, BY[1] - BY[0], 0.62), (0, sum(BY) / 2, 1.5), m=INSIDE)
for sx in (-1, 1):
    box("PilotSeat", (0.5, 0.5, 0.1), (sx * 0.52, -3.05, 1.12), m=INSIDE)
    box("PilotBack", (0.5, 0.1, 0.75), (sx * 0.52, -2.78, 1.52), m=INSIDE, rot=(math.radians(-10), 0, 0))
box("Panel", (1.9, 0.35, 0.42), (0, -3.95, 1.45), m=INSIDE, rot=(math.radians(15), 0, 0))
box("Console", (0.35, 0.9, 0.4), (0, -3.5, 0.95), m=INSIDE)

# ---- the doghouse over the transmission, running back as a spine into the boom
DOG = [(-1.75, 0.70, 2.25, 2.37), (-1.45, 1.02, 2.25, 2.72), (-1.0, 1.18, 2.25, 2.9), (1.0, 1.2, 2.25, 2.92),
       (1.9, 1.08, 2.25, 2.84), (3.0, 0.8, 2.25, 2.6), (4.4, 0.45, 2.22, 2.42)]
loft("Doghouse", [fsec(y, w, zb, zt, 3.0, 3.2, 0.12, N=24) for (y, w, zb, zt) in DOG])
# the engine nacelles either side: intakes forward beside the mast, the exhausts turned outboard at the back
for sx in (-1, 1):
    NAC = [(-0.55, 0.27), (-0.46, 0.34), (-0.3, 0.37), (1.5, 0.37), (1.85, 0.33), (2.05, 0.27)]
    rings = []
    for y, r in NAC:
        rings.append([(sx * 0.76 + r * 1.0 * math.cos(a), y, 2.62 + r * 0.92 * math.sin(a)) for a in (2 * math.pi * k / 20 for k in range(20))])
    loft("Nacelle", rings)
    tube("Intake", 0.22, (sx * 0.76, -0.58, 2.62), (sx * 0.76, -0.5, 2.62), m=RUBBER, seg=16)
    tube("Exhaust", 0.2, (sx * 0.82, 1.85, 2.64), (sx * 1.1, 2.42, 2.72), m=METAL, seg=14)
    tube("ExhaustSoot", 0.16, (sx * 1.08, 2.38, 2.715), (sx * 1.115, 2.45, 2.725), m=RUBBER, seg=14)
tube("APU", 0.17, (0, 2.3, 2.7), (0, 3.0, 2.62), m=PAINT, seg=14)

# ---- the main rotor: four wide blades (chord 0.53 m), 16.36 m across, drooping a little; the mast and the hub
R_MAIN = 8.18; HUB_Z = 3.58
tube("Mast", 0.16, (0, 0, 2.8), (0, 0, HUB_Z), m=METAL, seg=16)
hub = empty("Rotor_Hub", (0, 0, HUB_Z), root)
tube("HubCap", 0.36, (0, 0, -0.1), (0, 0, 0.18), hub, METAL, seg=20)
tube("HubTop", 0.2, (0, 0, 0.1), (0, 0, 0.26), hub, METAL, seg=16)    # top of the hub at 3.76 m (the real 12 ft 4 in)
af = airfoil(0.53, 0.035)
for i in range(4):
    a = i * math.pi / 2; rings = []
    for r in (0.5, 0.9, 1.6, 3.0, 4.5, 6.0, 7.2, 7.75, R_MAIN):
        u = (r - 0.5) / (R_MAIN - 0.5); dz = -0.24 * u ** 1.8
        ch = 1.0 if r < 7.75 else 0.62                   # the swept tip
        sw = 0.0 if r < 7.75 else 0.12
        if r < 0.9: ch = 0.45
        rings.append([((c * ch + sw) - 0.16, r, dz + t * (0.9 if r > 1 else 1.4)) for c, t in af])
    bl = loft("Blade", rings, hub, ROTOR); bl.rotation_euler = (0, 0, a)
    box("Grip", (0.2, 0.55, 0.14), (math.sin(-a) * 0.45, math.cos(a) * 0.45, 0.0), hub, METAL, rot=(0, 0, a))

# ---- the tail pylon (swept back, slim: no wider than the boom's end at its foot), the gearbox at its top, and the stabilator low across the tail
def foil_z(z, le, chord, ht):     # a horizontal airfoil section of the fin at height z, thickness across x
    return [(t, le + c, z) for c, t in airfoil(chord, ht, 14)]
loft("Pylon", [foil_z(1.62, 9.15, 1.15, 0.16), foil_z(2.45, 9.45, 0.95, 0.15), foil_z(3.2, 9.75, 0.72, 0.13), foil_z(3.75, 9.93, 0.58, 0.11)])
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1.0)
gb = bpy.context.object; gb.name = "TailGearbox"; gb.data.materials.append(PAINT); gb.parent = root
gb.scale = (0.2, 0.42, 0.22); gb.location = (-0.08, 9.95, 3.6)
rings = []
for x, le, ch in ((-2.19, 9.22, 0.78), (-0.2, 9.05, 0.98), (0.2, 9.05, 0.98), (2.19, 9.22, 0.78)):
    rings.append([(x, le + c, 1.7 + t) for c, t in airfoil(ch, 0.045, 12)])
loft("Stabilator", rings)

# ---- the tail rotor: four blades on the right (-X) of the fin, its shaft canted 20 degrees up (the disc's top leans
# in over the fin), 2.4 m across: the real one is 3.35, but at that size on her it read as a great black paddle (the
# player's word: massive), so it's drawn smaller and slimmer. Tail_Rotor's own X is the shaft: spin it about that.
TR_POS = (-0.4, 9.95, 3.55); CANT = math.radians(20)
mount = empty("Tail_Mount", TR_POS, root, rot=(0, CANT, 0))
tr = empty("Tail_Rotor", (0, 0, 0), mount)
tube("TailHub", 0.085, (-0.08, 0, 0), (0.2, 0, 0), tr, METAL, seg=12)
tf = airfoil(0.17, 0.015, 10)
for i in range(4):
    rings = [[(t, c - 0.07, r) for c, t in tf] for r in (0.09, 0.36, 0.85, 1.2)]
    b = loft("TBlade", rings, tr, ROTOR); b.rotation_euler = (i * math.pi / 2, 0, 0)

# ---- the landing gear: main wheels on their struts under the forward sponsons, the tail wheel under the boom
for sx in (-1, 1):
    box("Sponson", (0.34, 0.9, 0.26), (sx * 1.18, -2.4, 0.92), rot=(0, sx * math.radians(12), 0))
    tube("Oleo", 0.075, (sx * 1.3, -2.36, 0.36), (sx * 1.22, -2.3, 0.95), m=METAL)
    tube("DragBeam", 0.07, (sx * 0.55, -3.1, 0.6), (sx * 1.3, -2.4, 0.38), m=METAL)
    tube("Tyre", 0.34, (sx * 1.3, -2.4, 0.34), (sx * 1.54, -2.4, 0.34), m=RUBBER, seg=20)
    tube("WheelHub", 0.17, (sx * 1.535, -2.4, 0.34), (sx * 1.55, -2.4, 0.34), m=METAL, seg=12)
    tube("Axle", 0.05, (sx * 1.18, -2.4, 0.34), (sx * 1.32, -2.4, 0.34), m=METAL, seg=8)
tube("TailStrut", 0.07, (0, 6.55, 0.3), (0, 6.0, 1.7), m=METAL)
tube("TailBrace", 0.05, (0, 6.5, 0.3), (0, 5.2, 1.6), m=METAL)
for sx in (-1, 1): tube("TailFork", 0.03, (sx * 0.1, 6.55, 0.2), (sx * 0.1, 6.5, 0.42), m=METAL, seg=8)
tube("TailWheel", 0.2, (-0.07, 6.55, 0.2), (0.07, 6.55, 0.2), m=RUBBER, seg=16)

# ---- small things: the wire cutters over and under the nose, the pitot tubes on the cockpit roof, the antennas
box("CutterTop", (0.04, 0.1, 0.38), (0, -3.68, 2.44), m=METAL, rot=(math.radians(25), 0, 0))
box("CutterLow", (0.04, 0.1, 0.3), (0, -4.55, 0.6), m=METAL, rot=(math.radians(-25), 0, 0))
for sx in (-1, 1): tube("Pitot", 0.02, (sx * 0.45, -3.55, 2.36), (sx * 0.45, -4.0, 2.38), m=METAL, seg=6)
box("Antenna", (0.03, 0.35, 0.25), (0, 5.2, 2.42), m=METAL, rot=(math.radians(-30), 0, 0))
box("Antenna", (0.03, 0.3, 0.2), (0, -1.0, 0.47), m=METAL, rot=(math.radians(25), 0, 0))

# ---- where the troops sit (on the bench, at the hip, facing out) and where they step out (the floor's edge, mid door)
for sx, side in ((-1, "L"), (1, "R")):
    for i, y in enumerate((-2.0, -1.3, -0.6, 0.1)): empty("Seat_" + side + str(i + 1), (sx * 0.38, y, 1.22), root)
    empty("Door_" + side, (sx * 1.18, sum(DOOR_Y) / 2, DOOR_Z[0]), root)

# apply the modifiers, so the export has plain meshes; then smooth shading with edges over 42 degrees kept sharp
for o in list(S.objects):
    if o.type == "MESH":
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
for me in bpy.data.meshes:
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(42))
    bm.to_mesh(me); bm.free()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
print("wrote", out)
