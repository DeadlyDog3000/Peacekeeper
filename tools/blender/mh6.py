# PEACEKEEPER — the MH-6 Little Bird, built to its real dimensions (DeadlyDog's own model, no outside source):
# the egg-shaped cabin with its glazed nose and no doors, the slim boom with the T-tail (endplates on the stabiliser,
# a ventral fin), the tail rotor on the left, the six-bladed main rotor, skids on two cross tubes, and the outboard
# benches either side the assault troops ride out on, three a side. Matte black, as the 160th fly them.
#   blender -b -P tools/blender/mh6.py -- models/vehicles/mh6.glb
# Metres; nose to -Y (the glTF export turns that to +Z). Nodes the game looks for: Rotor_Hub (spins about up),
# Tail_Rotor (spins about the boom's side axis), Seat_L1..3 / Seat_R1..3 (where the riders sit), Rope_L / Rope_R.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "mh6.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def mat(name, rgb, rough=0.6, metal=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if alpha < 1: b.inputs["Alpha"].default_value = alpha; m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    return m
PAINT = mat("Paint", (0.035, 0.037, 0.04), 0.62, 0.15)
GLASS = mat("Glass", (0.03, 0.045, 0.05), 0.06, 0.3, 0.7)
METAL = mat("Metal", (0.09, 0.09, 0.095), 0.4, 0.8)
RUBBER = mat("Dark", (0.015, 0.015, 0.015), 0.85)
WOOD = mat("Bench", (0.06, 0.062, 0.058), 0.8, 0.1)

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

# ---- the cabin: an egg, fuller at the back and taller than wide, glazed over the front and the roof's forward half
def egg():
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=28, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co
        # length 2.6, width 1.42, height 1.75 (y forward is -); the nose rounder, the tail drawn out into the boom
        k = 1.0 + (0.32 * max(0, y)) ** 1.4
        v.co = Vector((x * 0.71 * (1 - 0.18 * max(0, y)), y * 1.3 * k, z * 0.88 * (1 - 0.1 * max(0, y)) + 0.05 * max(0, y)))
        if z < -0.55: v.co.z = -0.55 * 0.88 + (z + 0.55) * 0.35   # flat-ish belly
    me = bpy.data.meshes.new("Cabin"); bm.to_mesh(me); bm.free()
    me.materials.append(PAINT); me.materials.append(GLASS)
    for p in me.polygons:
        c = p.center
        # the glazing: the forward half of the egg above the floor, and the roof's front; a frame down the middle
        glazed = (c.y < -0.25 and c.z > -0.2 and abs(c.x) > 0.04) or (c.y < 0.25 and c.z > 0.62 and abs(c.x) > 0.05)
        door = (-0.1 < c.y < 0.75 and abs(c.x) > 0.55 and -0.3 < c.z < 0.55)
        p.material_index = 1 if glazed else 0
        p.select = door
    # (no doors: the cabin's sides are open from the front frame back to the engine bay)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.select], context="FACES")
    bm.to_mesh(me); bm.free()
    smooth(me)
    o = obj("Cabin", me); o.location = (0, 0, 1.45)
    sol = o.modifiers.new("thick", "SOLIDIFY"); sol.thickness = 0.025
    return o
root = empty("MH6", (0, 0, 0))
cab = egg(); cab.parent = root

# floor, two crew seats and the frame that stands where a door would be
def box(name, size, loc, parent=root, m=PAINT, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, parent, m); o.scale = size; o.location = loc; o.rotation_euler = rot; return o
def tube(name, r, a, b, parent=root, m=METAL, seg=12):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length)
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    o.location = (a + b) / 2; o.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); o.parent = parent; smooth(o.data); return o
box("Floor", (1.3, 2.2, 0.06), (0, 0.05, 0.98))
for sx in (-0.33, 0.33):
    box("Seat", (0.48, 0.5, 0.1), (sx, -0.35, 1.25), m=RUBBER); box("SeatBack", (0.48, 0.08, 0.6), (sx, -0.1, 1.55), m=RUBBER)
box("Panel", (1.0, 0.25, 0.35), (0, -0.95, 1.5), m=RUBBER)
tube("FrameL", 0.035, (0.62, -0.12, 1.0), (0.42, -0.2, 2.2), m=PAINT); tube("FrameR", 0.035, (-0.62, -0.12, 1.0), (-0.42, -0.2, 2.2), m=PAINT)
tube("FrameC", 0.03, (0, -1.25, 1.75), (0, -0.4, 2.3), m=PAINT)

# ---- the engine bay over the back of the cabin, the mast, and the boom
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1.0)
eng = bpy.context.object; eng.name = "Engine"; eng.data.materials.append(PAINT); smooth(eng.data); eng.parent = root
eng.scale = (0.4, 0.85, 0.3); eng.location = (0, 0.95, 2.22)
tube("Exhaust", 0.11, (0, 1.4, 2.25), (0, 1.75, 2.15), m=RUBBER)
tube("Mast", 0.07, (0, 0.35, 2.3), (0, 0.35, 2.85))
bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.24, radius2=0.075, depth=4.6)
boom = bpy.context.object; boom.name = "Boom"; boom.data.materials.append(PAINT); smooth(boom.data)
boom.rotation_euler = (math.radians(-90 + 3.2), 0, 0); boom.location = (0, 3.75, 2.0); boom.parent = root
# the T-tail: the stabiliser across the top of the fin, its endplates; the ventral fin with its skid
box("FinUp", (0.04, 0.4, 0.7), (0, 6.02, 2.6), rot=(math.radians(-16), 0, 0))
box("Stab", (1.9, 0.3, 0.035), (0, 6.12, 2.95))
for sx in (-0.95, 0.95): box("Endplate", (0.03, 0.26, 0.3), (sx, 6.14, 2.9))
box("FinDown", (0.04, 0.36, 0.6), (0, 6.0, 1.65), rot=(math.radians(20), 0, 0))
tube("TailSkid", 0.02, (0, 6.05, 1.18), (0, 6.35, 1.22))

# ---- the rotors: six blades (MH-6M), 8.3 m across; the tail rotor's two blades on the left of the boom's end
hub = empty("Rotor_Hub", (0, 0.35, 2.9), root)
tube("HubCap", 0.16, (0, 0, -0.06), (0, 0, 0.08), hub, METAL)
for i in range(6):
    a = i * math.pi / 3
    b = box("Blade", (0.19, 4.0, 0.035), (math.sin(a) * 2.15, math.cos(a) * 2.15, 0), hub, PAINT, rot=(0, math.radians(4), -a))
tr = empty("Tail_Rotor", (-0.22, 6.0, 2.12), root)
for i in range(2): box("TBlade", (0.03, 0.12, 1.5), (0, 0, 0), tr, PAINT, rot=(i * math.pi, 0, 0))
tube("TailGear", 0.06, (-0.2, 6.0, 2.12), (0, 6.0, 2.12), m=METAL)

# ---- the skids on two cross tubes, and the benches outboard of the cabin with their footrests
for sx in (-1, 1):
    tube("Skid", 0.04, (sx * 1.0, -1.15, 0.05), (sx * 1.0, 1.35, 0.05), m=METAL)
    tube("SkidTip", 0.04, (sx * 1.0, -1.15, 0.05), (sx * 1.0, -1.45, 0.25), m=METAL)
    for y in (-0.55, 0.75): tube("Cross", 0.045, (sx * 1.0, y, 0.05), (sx * 0.45, y, 1.0), m=METAL)
    box("Bench", (0.42, 2.0, 0.07), (sx * 0.95, 0.1, 0.98), m=WOOD)
    for y in (-0.8, 0.1, 1.0): tube("Strut", 0.025, (sx * 1.14, y, 0.96), (sx * 0.62, y, 0.65), m=METAL)
    tube("Footrest", 0.022, (sx * 1.25, -0.85, 0.62), (sx * 1.25, 1.05, 0.62), m=METAL)
    for i, y in enumerate((-0.65, 0.1, 0.85)):
        e = empty(("Seat_R" if sx > 0 else "Seat_L") + str(i + 1), (sx * 1.0, y, 1.02), root)
    empty("Rope_R" if sx > 0 else "Rope_L", (sx * 1.2, 0.1, 2.25), root)
    tube("RopeArm", 0.03, (sx * 0.5, 0.1, 2.3), (sx * 1.2, 0.1, 2.25), m=METAL)

# apply the modifiers, so the export has plain meshes
for o in list(S.objects):
    if o.type == "MESH":
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
print("wrote", out)
