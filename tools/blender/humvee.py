# PEACEKEEPER — the M1151 Humvee (HMMWV), built to its real dimensions (DeadlyDog's own model, no outside source):
# the broad flat bonnet over the slotted grille with the headlights in its corners, the squared wheel arches, the
# flat-sided armoured four-door cab with its small thick windows and the two-pane windscreen, the boxy armoured
# cargo deck and tail, the run-flats on their geared hubs, and the roof ring with an M2 .50 on its pintle.
# Faded olive drab. Two variants: "open" (the gun on its ring) and "armoured" (an O-GPK style gunner's shield).
#   blender -b -P tools/blender/humvee.py -- models/vehicles/humvee.glb open
#   blender -b -P tools/blender/humvee.py -- models/vehicles/humvee_armoured.glb armoured
# Metres; nose to -Y (the glTF export turns that to +Z); the driver's side (left) is +X. Origin on the ground under
# the middle. Nodes the game looks for: Gun_Mount (turns about up; the gun and shield under it), Gun_Elev (the
# trunnion, elevates about X), Muzzle, Gunner (where he stands), Seat_Driver / Seat_FR / Seat_RL / Seat_RR (hips),
# Wheel_FL / Wheel_FR / Wheel_RL / Wheel_RR (origins at the wheel centres: spin about X, the front two steer about up).
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = args[0] if args else "humvee.glb"
VARIANT = args[1] if len(args) > 1 else "open"
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def mat(name, rgb, rough=0.6, metal=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if alpha < 1: b.inputs["Alpha"].default_value = alpha; m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    return m
PAINT = mat("Paint", (0.09, 0.1, 0.06), 0.75)
TRIM = mat("Trim", (0.045, 0.05, 0.032), 0.8)            # the grille's slots, seams, the chassis in shadow
GLASS = mat("Glass", (0.025, 0.035, 0.035), 0.06, 0.3, 0.7)
STEEL = mat("Steel", (0.03, 0.03, 0.032), 0.45, 0.7)       # the gun
RUBBER = mat("Dark", (0.014, 0.014, 0.013), 0.9)
LAMP = mat("Lamp", (0.5, 0.48, 0.4), 0.2, 0.0)
RED = mat("Taillight", (0.25, 0.02, 0.015), 0.3)

def obj(name, me, parent=None, m=PAINT):
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if m and not me.materials: me.materials.append(m)
    if parent: o.parent = parent
    return o
def empty(name, loc, parent=None):
    o = bpy.data.objects.new(name, None); S.collection.objects.link(o); o.location = loc
    if parent: o.parent = parent
    return o
def smooth(me):
    for p in me.polygons: p.use_smooth = True

root = empty("Humvee", (0, 0, 0))
def box(name, size, loc, parent=root, m=PAINT, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, parent, m); o.scale = size; o.location = loc; o.rotation_euler = rot; return o
def tube(name, r, a, b, parent=root, m=STEEL, seg=12, sm=True):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length)
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    o.location = (a + b) / 2; o.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); o.parent = parent
    if sm: smooth(o.data)
    return o
def prism(name, prof, x0, x1, parent=root, m=PAINT):
    # a side profile [(y, z), ...] (anticlockwise seen from +X) pushed out across x0..x1
    bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for y, z in prof]; b = [bm.verts.new((x1, y, z)) for y, z in prof]
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, parent, m)
def hexa(name, bot, top, parent=root, m=PAINT):
    # a box from its bottom and top rectangles, each (x0, x1, y0, y1, z): tapered sides, raked ends
    bm = bmesh.new(); v = []
    for (x0, x1, y0, y1, z) in (bot, top):
        v += [bm.verts.new(c) for c in ((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z))]
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, parent, m)

# ---- dimensions: 4.57 long, 2.16 wide, 3.30 wheelbase, 1.80 track, 0.93 tyres; the roof at 1.83
L2, W2 = 2.285, 1.08
WB2, TR2, RW = 1.65, 0.90, 0.465
BELT, ROOF = 1.22, 1.83

# ---- the lower body: the outer strips (fenders, door bottoms, the tail's sides) with squared arches cut over the
# wheels, and the middle (engine bay, cab floor, cargo bed) between the wheels, all to the bonnet/belt line
def arch(c, h=0.58, top=1.03, low=0.6):
    return [(c + h, low), (c + h - 0.05, 0.86), (c + h - 0.17, top), (c - h + 0.17, top), (c - h + 0.05, 0.86), (c - h, low)]
top_line = [(-L2 + 0.03, 1.07), (-L2 + 0.11, 1.13), (-0.98, 1.19), (-0.95, BELT), (L2 - 0.02, BELT), (L2, BELT - 0.03)]
# (along the bottom from the tail to the nose over the two arches, then up the nose and back along the top)
fender = [(L2, 0.62)] + arch(WB2) + arch(-WB2) + [(-L2, 0.62)] + top_line
for sx in (-1, 1):
    prism("Fender", fender, sx * 0.66, sx * W2)
mid = [(L2 - 0.02, 0.55), (-L2 + 0.02, 0.55)] + top_line
prism("Hull", mid, -0.66, 0.66)

# the bonnet: a shallow raised panel, its seams down the fender lines, the fender tops a touch lower at the edges
hexa("Bonnet", (-0.62, 0.62, -L2 + 0.16, -1.0, 1.15), (-0.56, 0.56, -L2 + 0.22, -1.03, 1.215))
for sx in (-1, 1):
    box("Seam", (0.025, 1.2, 0.012), (sx * 0.655, -1.63, 1.19), m=TRIM)
    box("Latch", (0.06, 0.05, 0.05), (sx * 0.85, -L2 + 0.08, 1.1), m=TRIM)
    box("FenderVent", (0.22, 0.32, 0.012), (sx * 0.87, -1.35, 1.205), m=TRIM)
# the air intake on the cowl ahead of the windscreen
box("Cowl", (1.7, 0.1, 0.05), (0, -1.0, 1.225), m=TRIM)

# the grille: a dark panel with the slotted bars across it, the headlights square-bezelled in the fender corners
box("GrilleBack", (1.16, 0.02, 0.38), (0, -L2 - 0.005, 0.86), m=TRIM)
for i in range(13):
    x = -0.54 + i * 0.09
    box("GrilleBar", (0.035, 0.04, 0.4), (x, -L2 - 0.02, 0.86))
box("GrilleTop", (1.22, 0.05, 0.05), (0, -L2 - 0.02, 1.07))
box("GrilleBottom", (1.22, 0.05, 0.05), (0, -L2 - 0.02, 0.65))
for sx in (-1, 1):
    box("LampBezel", (0.26, 0.04, 0.24), (sx * 0.86, -L2 - 0.015, 0.9), m=TRIM)
    tube("Headlight", 0.085, (sx * 0.86, -L2 - 0.02, 0.9), (sx * 0.86, -L2 - 0.045, 0.9), m=LAMP, seg=16)
    box("Blackout", (0.1, 0.03, 0.05), (sx * 0.86, -L2 - 0.02, 0.72), m=LAMP)
    box("Marker", (0.06, 0.03, 0.06), (sx * 0.99, -L2 - 0.02, 0.72), m=RED)
# the bumper: a heavy steel beam with lifting shackles and the winch between
box("Bumper", (2.1, 0.16, 0.16), (0, -L2 - 0.06, 0.56))
box("Winch", (0.5, 0.18, 0.14), (0, -L2 - 0.02, 0.44), m=TRIM)
for sx in (-1, 1):
    tube("Shackle", 0.025, (sx * 0.62, -L2 - 0.15, 0.53), (sx * 0.62, -L2 - 0.15, 0.62), m=TRIM, seg=8)
    box("BumperEnd", (0.12, 0.3, 0.14), (sx * 0.99, -L2 + 0.04, 0.56))

# ---- the cab: flat armoured sides drawn in a little at the roof, the windscreen frame raked a touch
CF, CB = -0.98, 0.98
hexa("Cab", (-W2 + 0.03, W2 - 0.03, CF, CB, BELT - 0.01), (-W2 + 0.11, W2 - 0.11, CF + 0.17, CB - 0.02, ROOF))
hexa("RoofPlate", (-W2 + 0.09, W2 - 0.09, CF + 0.15, CB - 0.03, ROOF - 0.01), (-W2 + 0.12, W2 - 0.12, CF + 0.18, CB - 0.06, ROOF + 0.03))
# the windscreen: two flat thick panes either side of a centre pillar, in their armoured frames
def lerp(a, b, t): return a + (b - a) * t
for sx in (-1, 1):
    z0, z1 = BELT + 0.1, ROOF - 0.09
    y0 = lerp(CF, CF + 0.17, (z0 - BELT) / (ROOF - BELT)); y1 = lerp(CF, CF + 0.17, (z1 - BELT) / (ROOF - BELT))
    ang = math.atan2(0.17, ROOF - BELT)
    zc, yc = (z0 + z1) / 2, (y0 + y1) / 2
    box("Windscreen", (0.82, 0.04, (z1 - z0) / math.cos(ang)), (sx * 0.5, yc - 0.03, zc), m=GLASS, rot=(-ang, 0, 0))
    box("ScreenFrame", (0.9, 0.03, 0.06), (sx * 0.5, y1 - 0.035, z1 + 0.035), m=TRIM, rot=(-ang, 0, 0))
    box("ScreenFrame", (0.9, 0.03, 0.06), (sx * 0.5, y0 - 0.025, z0 - 0.035), m=TRIM, rot=(-ang, 0, 0))
    box("Wiper", (0.4, 0.015, 0.015), (sx * 0.45, y0 - 0.05, z0 + 0.02), m=TRIM, rot=(0, 0.5 * sx, 0))
box("Pillar", (0.12, 0.06, 0.55), ((0, lerp(CF, CF + 0.17, 0.5) - 0.04, (BELT + ROOF) / 2)), m=PAINT, rot=(-math.atan2(0.17, ROOF - BELT), 0, 0))
# the four doors: each a thick plate proud of the side, its small square window, hinges forward, a handle aft
for sx in (-1, 1):
    tilt = -math.atan2(0.08, ROOF - BELT) * sx
    for (y0, y1) in ((-0.9, -0.03), (0.03, 0.9)):
        yc = (y0 + y1) / 2
        box("Door", (0.05, y1 - y0, 0.95), (sx * (W2 - 0.005), yc, 0.98))
        box("DoorTop", (0.05, y1 - y0 - 0.06, 0.52), (sx * (W2 - 0.065), yc, 1.55), rot=(0, tilt, 0))
        box("Window", (0.035, 0.46, 0.3), (sx * (W2 - 0.04), yc - 0.03, 1.56), m=GLASS, rot=(0, tilt, 0))
        box("WindowFrame", (0.03, 0.54, 0.04), (sx * (W2 - 0.03), yc - 0.03, 1.73), m=TRIM, rot=(0, tilt, 0))
        box("WindowFrame", (0.03, 0.54, 0.04), (sx * (W2 - 0.05), yc - 0.03, 1.39), m=TRIM, rot=(0, tilt, 0))
        box("Handle", (0.05, 0.12, 0.04), (sx * (W2 + 0.03), y1 - 0.12, 1.16), m=TRIM)
        for z in (0.75, 1.15): box("Hinge", (0.05, 0.06, 0.1), (sx * (W2 + 0.025), y0 + 0.02, z), m=TRIM)
    box("Sill", (0.08, 2.0, 0.08), (sx * (W2 - 0.02), 0, 0.56), m=TRIM)
    box("Step", (0.2, 0.36, 0.04), (sx * 0.98, 0.0, 0.47), m=TRIM)

# ---- the tail: the armoured cargo shell (a raised trunk) behind the cab, the tail lights and the rear bumper
hexa("Trunk", (-W2 + 0.04, W2 - 0.04, CB - 0.02, L2 - 0.02, BELT - 0.01), (-W2 + 0.08, W2 - 0.08, CB - 0.02, L2 - 0.05, 1.5))
box("TrunkLid", (1.8, 1.0, 0.025), (0, 1.66, 1.505))
box("LidSeam", (1.84, 0.025, 0.01), (0, 1.15, 1.505), m=TRIM)
box("TailPanel", (2.0, 0.03, 0.18), (0, L2 + 0.005, 1.0), m=TRIM)
for sx in (-1, 1):
    box("TailLight", (0.16, 0.03, 0.14), (sx * 0.88, L2 + 0.015, 0.98), m=RED)
    box("TailBlack", (0.08, 0.03, 0.06), (sx * 0.88, L2 + 0.015, 0.86), m=LAMP)
    box("RearBumper", (0.5, 0.18, 0.14), (sx * 0.75, L2 + 0.02, 0.6))
    box("Tiedown", (0.06, 0.06, 0.06), (sx * 0.98, L2 - 0.1, 1.52), m=TRIM)
tube("Pintle", 0.035, (0, L2 + 0.1, 0.56), (0, L2 + 0.1, 0.66), m=TRIM, seg=8)
box("PintleBase", (0.2, 0.16, 0.12), (0, L2 + 0.03, 0.6), m=TRIM)
tube("Antenna", 0.012, (-0.95, 1.9, 1.5), (-0.95, 1.9, 2.4), m=RUBBER, seg=6)
box("AntennaBase", (0.08, 0.08, 0.08), (-0.95, 1.9, 1.52), m=TRIM)

# ---- the chassis under the body: the frame rails, the axles to the high geared hubs, the diffs, the exhaust
for sx in (-1, 1):
    box("Rail", (0.1, 4.3, 0.16), (sx * 0.4, 0, 0.55), m=TRIM)
    for sy in (-1, 1):
        tube("HalfShaft", 0.035, (sx * 0.15, sy * WB2, 0.5), (sx * 0.72, sy * WB2, RW), m=TRIM, seg=8)
        tube("ArmLower", 0.03, (sx * 0.2, sy * WB2 - 0.15, 0.4), (sx * 0.68, sy * WB2, 0.36), m=TRIM, seg=8)
        tube("Shock", 0.04, (sx * 0.55, sy * (WB2 - 0.2), 0.4), (sx * 0.5, sy * (WB2 - 0.25), 0.78), m=TRIM, seg=8)
for sy in (-1, 1):
    box("Diff", (0.34, 0.3, 0.26), (0, sy * WB2, 0.52), m=TRIM)
box("Tank", (0.5, 0.7, 0.18), (-0.25, 0.9, 0.48), m=TRIM)
tube("Exhaust", 0.04, (0.5, -0.5, 0.45), (0.55, 2.25, 0.45), m=TRIM, seg=8)

# ---- the wheels: run-flats with a blocky tread, a deep olive rim and the big geared hub; each its own object with
# its origin at the centre so the game can spin it about X (and steer the front ones about up)
def wheel(name, c, side):
    bm = bmesh.new()
    me = bpy.data.meshes.new(name); me.materials.append(RUBBER); me.materials.append(PAINT); me.materials.append(TRIM)
    # the cross-section from the axis on the inside round to the axis on the outside: (radius, x outward, material)
    prof = [(0.0, -0.08, 2), (0.14, -0.08, 2), (0.24, -0.11, 1), (0.285, -0.14, 1), (0.30, -0.165, 0), (0.40, -0.17, 0),
            (0.44, -0.155, 0), (0.452, -0.125, 0), (0.452, 0.125, 0), (0.44, 0.155, 0), (0.40, 0.17, 0), (0.30, 0.165, 0),
            (0.285, 0.14, 1), (0.25, 0.11, 1), (0.16, 0.10, 1), (0.13, 0.13, 2), (0.09, 0.17, 2), (0.0, 0.17, 2)]
    seg = 28
    rings = []
    for r, x, mi in prof:
        if r == 0: rings.append([bm.verts.new((x * side, 0, 0))]); continue
        rings.append([bm.verts.new((x * side, r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg))) for k in range(seg)])
    for i in range(len(prof) - 1):
        a, b, mi = rings[i], rings[i + 1], prof[i][2]
        for k in range(seg):
            k2 = (k + 1) % seg
            if len(a) == 1: f = bm.faces.new((a[0], b[k], b[k2]))
            elif len(b) == 1: f = bm.faces.new((a[k], b[0], a[k2]))
            else: f = bm.faces.new((a[k], b[k], b[k2], a[k2]))
            f.material_index = prof[i][2] if i < len(prof) // 2 else prof[i + 1][2]
            f.smooth = f.material_index == 0
    # the tread: blocks across the crown, staggered left and right, standing to the full 0.465
    nl = 30
    for k in range(nl):
        a = 2 * math.pi * (k + 0.5) / nl
        for half in (-1, 1):
            x = half * (0.065 if k % 2 == 0 else 0.085)
            # (a block 0.105 across, 0.016 proud, 0.055 round the crown, set on the 0.452 carcass)
            m = Matrix.Translation((x * side, math.cos(a) * 0.458, math.sin(a) * 0.458)) @ Matrix.Rotation(a, 4, "X") @ Matrix.Diagonal((0.105, 0.016, 0.055, 1))
            r = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
            for v in r["verts"]:
                for f in v.link_faces: f.material_index = 0
    # the hub's bolts and the geared hub's cap
    for k in range(8):
        a = 2 * math.pi * k / 8
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0.115 * side, math.cos(a) * 0.2, math.sin(a) * 0.2)) @ Matrix.Diagonal((0.03, 0.03, 0.03, 1)))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = obj(name, me, root); o.location = c
    return o
wheel("Wheel_FL", (TR2, -WB2, RW), 1); wheel("Wheel_FR", (-TR2, -WB2, RW), -1)
wheel("Wheel_RL", (TR2, WB2, RW), 1); wheel("Wheel_RR", (-TR2, WB2, RW), -1)

# ---- the seats and the gunner
for n, x, y in (("Seat_Driver", 0.5, -0.42), ("Seat_FR", -0.5, -0.42), ("Seat_RL", 0.5, 0.5), ("Seat_RR", -0.5, 0.5)):
    empty(n, (x, y, 0.95), root)
RY = 0.18                     # the ring's centre on the roof, a little aft of the middle
RZ = ROOF + 0.05
empty("Gunner", (0, RY + 0.32, 0.55), root)   # on the standing platform between the rear seats, chest at the ring

# ---- the roof ring: the hatch ring on its base, a traverse handle; the gun on its pintle turns with Gun_Mount
bpy.ops.mesh.primitive_torus_add(major_radius=0.53, minor_radius=0.045, major_segments=32, minor_segments=8, location=(0, RY, RZ))
ring = bpy.context.object; ring.name = "Ring"; ring.data.materials.append(PAINT); ring.parent = root; smooth(ring.data)
tube("RingBase", 0.6, (0, RY, ROOF), (0, RY, ROOF + 0.04), m=PAINT, seg=32, sm=False)
tube("Hatch", 0.5, (0, RY, ROOF + 0.04), (0, RY, ROOF + 0.045), m=TRIM, seg=32, sm=False)

mount = empty("Gun_Mount", (0, RY, RZ), root)
# the pintle post up from the ring's front, the cradle yoke at its top
PY = -0.32
tube("PintleArm", 0.035, (0, -0.5, 0.02), (0, PY, 0.2), mount, STEEL, 8)
tube("PintlePost", 0.04, (0, PY, 0.0), (0, PY, 0.36), mount, STEEL, 10)
box("Yoke", (0.2, 0.08, 0.04), (0, PY, 0.36), mount, STEEL)
for sx in (-1, 1): box("YokeArm", (0.02, 0.08, 0.12), (sx * 0.095, PY, 0.42), mount, STEEL)
box("TraverseLock", (0.06, 0.06, 0.06), (0.06, PY, 0.25), mount, STEEL)

elev = empty("Gun_Elev", (0, PY, 0.42), mount)
# the M2: the long receiver, its feed cover, the perforated barrel jacket, the barrel, the spade grips
box("Receiver", (0.14, 0.58, 0.19), (0, 0.15, 0.04), elev, STEEL)
box("FeedCover", (0.13, 0.3, 0.04), (0, 0.2, 0.15), elev, STEEL)
box("Backplate", (0.16, 0.03, 0.17), (0, 0.45, 0.04), elev, STEEL)
box("RearSight", (0.03, 0.04, 0.07), (0, 0.38, 0.19), elev, STEEL)
for sx in (-1, 1):
    tube("Grip", 0.017, (sx * 0.065, 0.5, -0.04), (sx * 0.065, 0.52, 0.1), elev, STEEL, 8)
    box("GripArm", (0.02, 0.07, 0.02), (sx * 0.065, 0.48, 0.04), elev, STEEL)
box("Trigger", (0.09, 0.012, 0.04), (0, 0.475, 0.06), elev, STEEL)
tube("Jacket", 0.04, (0, -0.14, 0.03), (0, -0.44, 0.03), elev, STEEL, 12)
for i in range(4):   # the jacket's cooling holes, read as dark rings
    y = -0.18 - i * 0.07
    tube("JacketHole", 0.042, (0, y, 0.03), (0, y - 0.025, 0.03), elev, RUBBER, 12)
tube("Barrel", 0.022, (0, -0.44, 0.03), (0, -1.28, 0.03), elev, STEEL, 10)
tube("FlashHider", 0.03, (0, -1.28, 0.03), (0, -1.36, 0.03), elev, STEEL, 10)
box("FrontSight", (0.02, 0.03, 0.06), (0, -0.4, 0.09), elev, STEEL)
box("Carrier", (0.06, 0.25, 0.05), (0, 0.12, -0.08), elev, STEEL)
# the ammunition can on its tray to the left, the belt up into the feedway
box("AmmoCan", (0.11, 0.3, 0.19), (0.17, 0.08, -0.02), elev, PAINT)
box("CanLid", (0.115, 0.3, 0.02), (0.17, 0.08, 0.08), elev, TRIM)
box("Belt", (0.08, 0.08, 0.02), (0.1, 0.12, 0.1), elev, STEEL, rot=(0, -0.6, 0))
box("Tray", (0.14, 0.32, 0.02), (0.17, 0.08, -0.12), elev, STEEL)
empty("Muzzle", (0, -1.36, 0.03), elev)

# ---- the armoured variant: the O-GPK style gunner's shield, faceted round the front and both sides, a slot for the
# gun in the front plate, small armoured windows either side, the top wings canted out, all turning with the gun
if VARIANT == "armoured":
    R, H0, H1, T = 0.64, 0.02, 0.76, 0.035
    def facet(name, ang, width, z0, z1, r=R, lean=0.0, m=PAINT, dx=0.0, t=T):
        # a flat plate facing out along ang (0 = forward, -Y), centred dx along it, leaning out at the top by lean rad
        d = Vector((math.sin(ang), -math.cos(ang), 0)); side = Vector((math.cos(ang), math.sin(ang), 0))
        zc = (z0 + z1) / 2; h = z1 - z0
        c = d * (r + math.sin(lean) * h / 2) + side * dx + Vector((0, 0, zc))
        o = box(name, (width, t, h), c, mount, m)
        o.rotation_euler = (Matrix.Rotation(ang, 4, "Z") @ Matrix.Rotation(-lean, 4, "X")).to_euler()
        return o
    step = math.radians(40)
    fw = 2 * R * math.tan(step / 2) + 0.02
    # the front plate in pieces round the gun's slot (the slot 0.18 wide, from 0.3 to 0.62 high)
    sw = 0.18
    for sx in (-1, 1): facet("ShieldFront", 0, (fw - sw) / 2, H0, H1, dx=sx * (sw / 2 + (fw - sw) / 4))
    facet("ShieldFront", 0, sw, H0, 0.3); facet("ShieldFront", 0, sw, 0.64, H1)
    # the angled cheeks and sides, back past the gunner's shoulders
    for k in (1, 2, 3):
        for sg in (-1, 1):
            a = sg * k * step
            hi = H1 if k < 3 else H1 - 0.08
            facet("Shield", a, fw if k < 3 else fw * 0.85, H0, hi)
            if k < 3:
                # the armoured windows: a thick block of glass with its frame, at eye height
                facet("ShieldWindow", a, 0.2, 0.5, 0.66, r=R, m=GLASS, t=0.05)
                facet("WindowFrame", a, 0.24, 0.47, 0.5, r=R, m=TRIM, t=0.06)
                facet("WindowFrame", a, 0.24, 0.66, 0.69, r=R, m=TRIM, t=0.06)
    for sx in (-1, 1):
        facet("ShieldWindow", 0, 0.14, 0.5, 0.64, r=R, m=GLASS, t=0.05, dx=sx * 0.2)
    # the top wings, canted outward above the main plates
    for k in (0, 1, 2):
        for sg in ((1,) if k == 0 else (-1, 1)):
            facet("ShieldWing", sg * k * step, fw, H1 - 0.01, H1 + 0.17, lean=math.radians(30))
    # the bracing struts down to the ring, and the gun's own shield round the barrel
    for k in (-2, -1, 1, 2):
        a = k * step; d = Vector((math.sin(a), -math.cos(a), 0))
        tube("Brace", 0.02, tuple(d * (R - 0.05) + Vector((0, 0, 0.35))), tuple(d * 0.4 + Vector((0, 0, 0.0))), mount, TRIM, 6)
    box("MantletPlate", (0.3, 0.025, 0.2), (0, -0.18, 0.06), elev, PAINT)

# apply the modifiers, so the export has plain meshes
for o in list(S.objects):
    if o.type == "MESH":
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
print("wrote", out, VARIANT)
