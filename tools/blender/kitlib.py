# PEACEKEEPER — what the vehicle scripts share (pickup.py, m113.py): materials, boxes, tubes, slabs and many-box
# meshes, a wheel on its own node, and the guns the garage fits — the M2 .50, the PKM, the Mk 19 — each under its own
# Kit_ empty, and the gunner's shield. exec()'d by each script, so it sees their globals (S, PAINT...) and they its.
import bpy, bmesh, math
from mathutils import Vector, Matrix

S = bpy.context.scene
def mat(name, rgb, rough=0.6, metal=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if alpha < 1: b.inputs["Alpha"].default_value = alpha; m.blend_method = "BLEND"
    return m
TRIM = mat("Trim", (0.045, 0.05, 0.032), 0.8)
GLASS = mat("Glass", (0.025, 0.035, 0.035), 0.06, 0.3, 0.7)
STEEL = mat("Steel", (0.03, 0.03, 0.032), 0.45, 0.7)
RUBBER = mat("Dark", (0.014, 0.014, 0.013), 0.9)
LAMP = mat("Lamp", (0.5, 0.48, 0.4), 0.2, 0.0)
RED = mat("Taillight", (0.25, 0.02, 0.015), 0.3)
CHROME = mat("Chrome", (0.35, 0.35, 0.34), 0.25, 0.9)
INSIDE = mat("Inside", (0.03, 0.031, 0.027), 0.85)     # the cab inside: dash, seats, floor
# cut the cutters out of the targets (booleans, applied), then throw the cutters away
def carve(targets, cutters):
    for t in targets:
        for c in cutters:
            md = t.modifiers.new("cut", "BOOLEAN"); md.operation = "DIFFERENCE"; md.object = c; md.solver = "EXACT"
        bpy.context.view_layer.objects.active = t
        for md in list(t.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    for c in cutters: bpy.data.objects.remove(c, do_unlink=True)

def obj(name, me, parent=None, m=None):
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
def box(name, size, loc, parent, m, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, parent, m); o.scale = size; o.location = loc; o.rotation_euler = rot; return o
def tube(name, r, a, b, parent, m, seg=12, sm=True):
    a, b = Vector(a), Vector(b); d = b - a
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, parent, m); o.location = (a + b) / 2; o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    if sm: smooth(me)
    return o
def slab(name, bot, top, parent, m):
    # a block from a bottom rectangle to a top one: (x0, x1, y0, y1, z) each
    bm = bmesh.new(); v = []
    for (x0, x1, y0, y1, z) in (bot, top):
        v += [bm.verts.new((x0, y0, z)), bm.verts.new((x1, y0, z)), bm.verts.new((x1, y1, z)), bm.verts.new((x0, y1, z))]
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([v[i] for i in f])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, parent, m)
def multi(name, boxes, parent, m):
    # many boxes as one mesh: [(size, loc), ...]
    bm = bmesh.new()
    for size, loc in boxes:
        r_ = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=size, verts=r_["verts"]); bmesh.ops.translate(bm, vec=loc, verts=r_["verts"])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, parent, m)
def wheel(name, c, r, w, parent, rim, hub=True, tread=True):
    # a wheel on a node of its own at its centre (the game spins it about X): the tyre with a tread, the rim, the hub
    n = empty(name, c, parent); s = 1
    tube(name + "_Tyre", r, (-w / 2, 0, 0), (w / 2, 0, 0), n, RUBBER, 24)
    for i in range(16 if tread else 0):
        a = i / 16 * 2 * math.pi
        box(name + "_Tread", (w * 0.96, 0.05, 0.03), (0, math.cos(a) * r, math.sin(a) * r), n, RUBBER, rot=(a + math.pi / 2, 0, 0))
    side = 1 if c[0] > 0 else -1
    tube(name + "_Rim", r * 0.6, (side * w * 0.3, 0, 0), (side * w * 0.52, 0, 0), n, rim, 20)
    if hub: tube(name + "_Hub", r * 0.22, (side * w * 0.5, 0, 0), (side * w * 0.6, 0, 0), n, TRIM, 10)
    return n

# ---- the guns: each built in its Gun_Elev's frame (barrel to -Y), under a Kit_ empty
def m2(elev, paint):
    E = empty("Kit_M2", (0, 0, 0), elev)
    box("Receiver", (0.14, 0.58, 0.19), (0, 0.15, 0.04), E, STEEL)
    box("FeedCover", (0.13, 0.3, 0.04), (0, 0.2, 0.15), E, STEEL)
    box("Backplate", (0.16, 0.03, 0.17), (0, 0.45, 0.04), E, STEEL)
    for sx in (-1, 1):
        tube("Grip", 0.017, (sx * 0.065, 0.5, -0.04), (sx * 0.065, 0.52, 0.1), E, STEEL, 8)
        box("GripArm", (0.02, 0.07, 0.02), (sx * 0.065, 0.48, 0.04), E, STEEL)
    tube("Jacket", 0.04, (0, -0.14, 0.03), (0, -0.44, 0.03), E, STEEL, 12)
    for i in range(4): tube("JacketHole", 0.042, (0, -0.18 - i * 0.07, 0.03), (0, -0.205 - i * 0.07, 0.03), E, RUBBER, 12)
    tube("Barrel", 0.022, (0, -0.44, 0.03), (0, -1.28, 0.03), E, STEEL, 10)
    tube("FlashHider", 0.03, (0, -1.28, 0.03), (0, -1.36, 0.03), E, STEEL, 10)
    box("FrontSight", (0.02, 0.03, 0.06), (0, -0.4, 0.09), E, STEEL)
    box("AmmoCan", (0.11, 0.3, 0.19), (0.17, 0.08, -0.02), E, paint)
    box("Tray", (0.14, 0.32, 0.02), (0.17, 0.08, -0.12), E, STEEL)
    empty("Muzzle", (0, -1.36, 0.03), E)
def pkm(elev, paint):
    E = empty("Kit_PKM", (0, 0, 0), elev)
    box("PkReceiver", (0.07, 0.42, 0.1), (0, 0.1, 0.03), E, STEEL)
    box("PkCover", (0.065, 0.24, 0.03), (0, 0.12, 0.09), E, STEEL)
    box("PkStock", (0.05, 0.3, 0.08), (0, 0.45, 0.0), E, TRIM, rot=(0.1, 0, 0))
    box("PkGrip", (0.035, 0.04, 0.1), (0, 0.25, -0.06), E, TRIM, rot=(0.25, 0, 0))
    tube("PkBarrel", 0.014, (0, -0.1, 0.04), (0, -0.62, 0.04), E, STEEL, 10)
    tube("PkGas", 0.01, (0, -0.1, 0.0), (0, -0.4, 0.0), E, STEEL, 8)
    tube("PkFlash", 0.02, (0, -0.62, 0.04), (0, -0.7, 0.04), E, STEEL, 10)
    box("PkBox", (0.09, 0.14, 0.13), (0.08, 0.05, -0.05), E, paint)
    empty("Muzzle_PKM", (0, -0.7, 0.04), E)
def mk19(elev, paint):
    MK = empty("Kit_Mk19", (0, 0, 0), elev)
    box("MkReceiver", (0.22, 0.5, 0.21), (0, 0.12, 0.04), MK, STEEL)
    box("MkFeed", (0.2, 0.22, 0.05), (0, 0.1, 0.17), MK, STEEL)
    tube("MkJacket", 0.055, (0, -0.13, 0.03), (0, -0.42, 0.03), MK, STEEL, 14)
    for i in range(5): tube("MkRib", 0.062, (0, -0.16 - i * 0.055, 0.03), (0, -0.18 - i * 0.055, 0.03), MK, RUBBER, 14)
    tube("MkBarrel", 0.04, (0, -0.42, 0.03), (0, -0.62, 0.03), MK, STEEL, 12)
    for sx in (-1, 1): tube("MkGrip", 0.018, (sx * 0.07, 0.42, -0.04), (sx * 0.07, 0.45, 0.1), MK, STEEL, 8)
    box("MkCan", (0.24, 0.34, 0.24), (0.27, 0.06, -0.03), MK, paint)
    empty("Muzzle_Mk19", (0, -0.64, 0.03), MK)
def pintle(mount, PY=-0.32, low=0.0):
    # the post the gun sits on: up from the ring's front (low: how far below the mount its foot is), the cradle at its top
    P = empty("Kit_Pintle", (0, 0, 0), mount)
    tube("PintlePost", 0.04, (0, PY, -low), (0, PY, 0.36), P, STEEL, 10)
    box("Yoke", (0.2, 0.08, 0.04), (0, PY, 0.36), P, STEEL)
    for sx in (-1, 1): box("YokeArm", (0.02, 0.08, 0.12), (sx * 0.095, PY, 0.42), P, STEEL)
    return P
def shield(mount, elev, paint, R=0.64, H0=0.02, H1=0.76, sides=3):
    # the gunner's shield: flat plates round the front and the sides (a slot for the gun), small armoured windows
    SH = empty("Kit_Shield", (0, 0, 0), mount); T = 0.035
    def facet(name, ang, width, z0, z1, m=paint, dx=0.0, t=T, lean=0.0):
        d = Vector((math.sin(ang), -math.cos(ang), 0)); side = Vector((math.cos(ang), math.sin(ang), 0))
        c = d * (R + math.sin(lean) * (z1 - z0) / 2) + side * dx + Vector((0, 0, (z0 + z1) / 2))
        o = box(name, (width, t, z1 - z0), c, SH, m); o.rotation_euler = (Matrix.Rotation(ang, 4, "Z") @ Matrix.Rotation(-lean, 4, "X")).to_euler(); return o
    step = math.radians(40); fw = 2 * R * math.tan(step / 2) + 0.02; sw = 0.18
    for sx in (-1, 1): facet("ShieldFront", 0, (fw - sw) / 2, H0, H1, dx=sx * (sw / 2 + (fw - sw) / 4))
    facet("ShieldFront", 0, sw, H0, 0.3); facet("ShieldFront", 0, sw, 0.64, H1)
    for k in range(1, sides + 1):
        for sg in (-1, 1):
            facet("Shield", sg * k * step, fw if k < 3 else fw * 0.85, H0, H1 if k < 3 else H1 - 0.08)
            if k < 3: facet("ShieldWindow", sg * k * step, 0.2, 0.5, 0.66, m=GLASS, t=0.05)
    for k in (0, 1):
        for sg in ((1,) if k == 0 else (-1, 1)): facet("ShieldWing", sg * k * step, fw, H1 - 0.01, H1 + 0.15, lean=math.radians(30))
    box("MantletPlate", (0.3, 0.025, 0.2), (0, -0.18, 0.06), empty("Kit_Mantlet", (0, 0, 0), elev), paint)

def finish(out):
    for o in list(S.objects):
        if o.type == "MESH":
            bpy.context.view_layer.objects.active = o
            for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
    print("wrote", out)
