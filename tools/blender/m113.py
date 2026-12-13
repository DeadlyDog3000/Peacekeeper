# PEACEKEEPER — the M113: the boxy aluminium carrier on its tracks (DeadlyDog's own model, to its real size: 4.86 long,
# 2.69 wide, the hull roof at 1.83): the steep glacis with its trim vane, the driver's hatch front left, the commander's
# cupola behind it on the right with the gun, the big cargo hatch over the troop space, the ramp at the back; five road
# wheels a side, the sprocket at the front, the idler at the back, the track round them. Built like humvee.py — metres,
# nose to -Y, the driver's side (+X) left, origin on the ground under the middle — with the same nodes: Gun_Mount,
# Gun_Elev, Muzzle(s), Gunner, Seat_Driver; its wheels Wheel_* (the game spins them all; none steer: it turns on its
# tracks). The fittings each under a Kit_ empty: Kit_Pintle, Kit_M2, Kit_Mk19, Kit_Shield + Kit_Mantlet (the ACAV
# shield), Kit_Plates (appliqué armour), Kit_Slat (the cage), Kit_Smoke, Kit_Rack.
#   blender -b -P tools/blender/m113.py -- models/vehicles/m113.glb
import bpy, sys, os, math
from mathutils import Vector, Matrix
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = args[0] if args else "m113.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kitlib.py")).read())
PAINT = mat("Paint", (0.1, 0.11, 0.07), 0.75)

def prism(name, prof, x0, x1, parent, m):
    # a side profile [(y, z), ...] pushed across x0..x1
    bm = bmesh.new(); a = [bm.verts.new((x0, y, z)) for y, z in prof]; b = [bm.verts.new((x1, y, z)) for y, z in prof]; n = len(prof)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): j = (i + 1) % n; bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, parent, m)
def links(name, path, x, w, parent, m, pitch=0.15):
    # the track: a link every `pitch` along the closed path [(y, z), ...], each a flat plate with its grouser
    bm = bmesh.new()
    for i in range(len(path)):
        (y0, z0), (y1, z1) = path[i], path[(i + 1) % len(path)]; L = math.hypot(y1 - y0, z1 - z0); a = math.atan2(z1 - z0, y1 - y0); k = max(1, round(L / pitch))
        for j in range(k):
            t = (j + 0.5) / k; r_ = bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=(w, pitch * 0.92, 0.05), verts=r_["verts"])
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, "X"), verts=r_["verts"])
            bmesh.ops.translate(bm, vec=(x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t), verts=r_["verts"])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, parent, m)

L2, HW, ROOF = 2.43, 1.0, 1.83
root = empty("M113", (0, 0, 0))
# ---- the hull: the profile down its side — the vertical back, the roof, the steep glacis, the lower nose plate
prism("Hull", [(L2, 0.42), (L2, ROOF), (-1.62, ROOF), (-L2, 1.12), (-2.3, 0.42)], -HW, HW, root, PAINT)
# the sponsons over the tracks: the hull's upper sides carried out over them, a fender along the top of each track
for sx in (-1, 1):
    prism("Sponson", [(L2, 0.98), (L2, ROOF), (-1.62, ROOF), (-L2, 1.12), (-L2, 0.98)], sx * HW, sx * 1.34, root, PAINT)
    box("Fender", (0.36, 0.25, 0.03), (sx * 1.17, -L2 - 0.1, 1.0), root, PAINT)
    box("Headlamp", (0.14, 0.12, 0.12), (sx * 1.1, -L2 + 0.06, 1.22), root, LAMP)
    box("LampGuard", (0.2, 0.18, 0.03), (sx * 1.1, -L2 + 0.04, 1.32), root, TRIM)
    box("TailLight", (0.1, 0.03, 0.1), (sx * 1.15, L2 + 0.01, 1.6), root, RED)
    for y in (-1.8, -0.6, 0.6, 1.8): box("Tiedown", (0.04, 0.08, 0.05), (sx * 1.33, y, 1.72), root, TRIM)
# the trim vane on the glacis (folded flat), the exhaust grille on its right, the towing eyes
box("TrimVane", (2.0, 0.6, 0.04), (0, -2.05, 1.5), root, PAINT, rot=(-0.79, 0, 0))
box("VaneEdge", (2.0, 0.05, 0.06), (0, -2.26, 1.29), root, TRIM, rot=(-0.79, 0, 0))
box("Grille", (0.42, 0.36, 0.02), (-0.75, -1.84, 1.62), root, TRIM, rot=(-0.79, 0, 0))
for sx in (-1, 1): box("TowEye", (0.08, 0.1, 0.12), (sx * 0.7, -2.36, 0.62), root, TRIM)
# the driver's hatch (front left) with its periscopes; the big cargo hatch over the back; the ramp
tube("DriverHatch", 0.33, (0.62, -1.3, ROOF), (0.62, -1.3, ROOF + 0.07), root, PAINT, 20, False)
for i in range(4): box("Periscope", (0.1, 0.06, 0.08), (0.62 + (i - 1.5) * 0.12, -1.6, ROOF + 0.04), root, GLASS)
box("CargoHatch", (1.4, 1.35, 0.05), (0, 1.35, ROOF + 0.025), root, PAINT)
box("HatchHinge", (1.45, 0.06, 0.05), (0, 0.66, ROOF + 0.05), root, TRIM)
box("Ramp", (1.7, 0.06, 1.25), (0, L2 + 0.03, 1.05), root, PAINT)
box("RampDoor", (0.55, 0.03, 1.0), (-0.45, L2 + 0.065, 1.05), root, TRIM)
for sx in (-1, 1): box("RampHinge", (0.2, 0.08, 0.06), (sx * 0.6, L2 + 0.05, 0.45), root, TRIM)
tube("Antenna", 0.012, (-0.95, 2.1, ROOF), (-0.95, 2.1, ROOF + 1.6), root, RUBBER, 6)
# ---- the running gear: five road wheels, the sprocket, the idler, the track round them
for sx in (-1, 1):
    x = sx * 1.17; s = "L" if sx > 0 else "R"
    for i in range(5): wheel(f"Wheel_{i + 1}{s}", (x, -1.6 + i * 0.8, 0.33), 0.3, 0.3, root, PAINT, hub=False, tread=False)
    wheel(f"Wheel_S{s}", (x, -2.1, 0.6), 0.25, 0.3, root, TRIM, hub=False, tread=False)
    wheel(f"Wheel_I{s}", (x, 2.15, 0.48), 0.25, 0.3, root, PAINT, hub=False, tread=False)
    links("Track" + s, [(-1.65, 0.02), (1.75, 0.02), (2.42, 0.42), (2.2, 0.76), (-2.1, 0.88), (-2.4, 0.6)], x, 0.38, root, RUBBER)
# ---- the crew: the driver under his hatch, the gunner up in the cupola
empty("Seat_Driver", (0.62, -1.3, 0.9), root)
MX, MYc, MZ = -0.35, -0.55, ROOF + 0.12
empty("Gunner", (MX, MYc + 0.32, 1.05), root)
# the cupola's ring, the gun on its post
tube("CupolaBase", 0.5, (MX, MYc, ROOF), (MX, MYc, MZ - 0.02), root, PAINT, 24, False)
bpy.ops.mesh.primitive_torus_add(major_radius=0.46, minor_radius=0.04, major_segments=28, minor_segments=8, location=(MX, MYc, MZ))
ring = bpy.context.object; ring.name = "Ring"; ring.data.materials.append(PAINT); ring.parent = root
mount = empty("Gun_Mount", (MX, MYc, MZ), root)
pintle(mount, PY=-0.3, low=0.0)
elev = empty("Gun_Elev", (0, -0.3, 0.42), mount)
m2(elev, PAINT); mk19(elev, PAINT)
shield(mount, elev, PAINT, R=0.6, H0=0.02, H1=0.7, sides=2)
# ---- the fittings
PL = empty("Kit_Plates", (0, 0, 0), root); pl = []
for sx in (-1, 1):
    for i in range(6):
        for j in range(2): pl.append(((0.05, 0.7, 0.36), (sx * 1.37, -1.95 + i * 0.78, 1.2 + j * 0.4)))
for i in range(3): pl.append(((0.6, 0.05, 0.5), (-0.68 + i * 0.68, -2.15, 1.42)))
multi("Applique", pl, PL, PAINT)
# (the glacis tiles laid along its slope)
gl = empty("Kit_PlatesGlacis", (0, -2.0, 1.5), PL); gl.rotation_euler = (-0.79, 0, 0)
multi("GlacisTiles", [((0.6, 0.7, 0.05), (-0.68 + i * 0.68, 0, 0.06)) for i in range(3)], gl, PAINT)
SL = empty("Kit_Slat", (0, 0, 0), root); sl = []; X = 1.62
for sx in (-1, 1):
    y = -1.9
    while y <= L2 + 0.25: sl.append(((0.012, 0.05, 0.72), (sx * X, y, 1.4))); y += 0.11
    for z in (1.04, 1.76): sl.append(((0.04, L2 + 2.15, 0.04), (sx * X, (L2 + 0.3 - 1.95) / 2, z)))
    for y in (-1.6, -0.2, 1.2, 2.3): sl.append(((0.3, 0.04, 0.04), (sx * 1.48, y, 1.4)))
x = -X
while x <= X:
    if abs(x) > 0.9: sl.append(((0.05, 0.012, 0.72), (x, L2 + 0.3, 1.4)))
    x += 0.11
for sx in (-1, 1):
    for z in (1.04, 1.76): sl.append(((0.72, 0.04, 0.04), (sx * 1.27, L2 + 0.3, z)))
multi("SlatCage", sl, SL, TRIM)
SM = empty("Kit_Smoke", (0, 0, 0), root)
for sx in (-1, 1):
    box("SmokeBase", (0.3, 0.18, 0.1), (sx * 1.1, -1.75, ROOF + 0.02), SM, TRIM)
    for i in range(4):
        a = Vector((sx * (0.3 + i * 0.12), -0.6, 0.75)).normalized(); b0 = Vector((sx * (0.98 + i * 0.07), -1.75, ROOF + 0.07))
        tube("SmokeTube", 0.035, tuple(b0), tuple(b0 + a * 0.22), SM, PAINT, 10)
RK = empty("Kit_Rack", (0, 0, 0), root)
for sx in (-1, 1):
    for k in range(2): box("Jerrycan", (0.17, 0.33, 0.45), (sx * (1.15 - k * 0.2), L2 + 0.19, 1.25), RK, PAINT)
box("RoofBox", (0.9, 0.5, 0.35), (0.45, 0.25, ROOF + 0.18), RK, TRIM)
box("RoofBag", (0.8, 0.45, 0.3), (-0.6, 2.0, ROOF + 0.16), RK, RUBBER)
for sx in (-1, 1): tube("RackRail", 0.02, (sx * 1.3, -1.2, ROOF + 0.15), (sx * 1.3, 2.3, ROOF + 0.15), RK, TRIM, 6)
finish(out)
