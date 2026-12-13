# PEACEKEEPER — the pickup: a double-cab four-by-four of no maker in particular, painted over in green, a gun on a
# pedestal in its bed (DeadlyDog's own model). Built like the Humvee (humvee.py): metres, nose to -Y, the driver's side
# (+X) left, the origin on the ground under the middle; the same nodes for the game — Gun_Mount, Gun_Elev, Muzzle(s),
# Gunner, Seat_*, Wheel_FL/FR/RL/RR — and the fittings the garage sells each under a Kit_ empty: Kit_Pintle (the
# pedestal), Kit_PKM, Kit_M2, Kit_Shield + Kit_Mantlet, Kit_Plates (steel plate welded over the doors), Kit_Bumper (the
# bull bar), Kit_Rack (the roll bar with its lamps, the jerrycans in the bed).
#   blender -b -P tools/blender/pickup.py -- models/vehicles/pickup.glb
import bpy, sys, os, math
from mathutils import Vector
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = args[0] if args else "pickup.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kitlib.py")).read())
PAINT = mat("Paint", (0.11, 0.13, 0.085), 0.7)
RUST = mat("Plate", (0.09, 0.065, 0.05), 0.85, 0.3)

L2, W2, TR2, WB2, RW = 2.65, 0.93, 0.79, 1.55, 0.38
root = empty("Pickup", (0, 0, 0))
# ---- the body: the bonnet, the cab's lower half, the bed — the sills, the belt line, the flares over the wheels
slab("Nose", (-W2, W2, -L2, -1.0, 0.5), (-W2 + 0.03, W2 - 0.03, -L2 + 0.12, -1.0, 1.02), root, PAINT)
slab("CabLow", (-W2, W2, -1.0, 0.62, 0.42), (-W2, W2, -1.0, 0.62, 1.06), root, PAINT)
slab("Glasshouse", (-W2 + 0.04, W2 - 0.04, -1.0, 0.62, 1.06), (-W2 + 0.12, W2 - 0.12, -0.45, 0.56, 1.8), root, PAINT)
for sx in (-1, 1):
    # the windows: the windscreen across the front, two a side, the small one at the back
    box("SideGlass", (0.02, 0.62, 0.5), (sx * (W2 - 0.065), -0.32, 1.43), root, GLASS, rot=(0, sx * -0.12, 0))
    box("SideGlass", (0.02, 0.5, 0.5), (sx * (W2 - 0.065), 0.27, 1.43), root, GLASS, rot=(0, sx * -0.12, 0))
    box("Pillar", (0.03, 0.06, 0.6), (sx * (W2 - 0.06), -0.0, 1.43), root, TRIM, rot=(0, sx * -0.12, 0))
    box("Handle", (0.03, 0.12, 0.03), (sx * (W2 + 0.01), -0.15, 0.98), root, TRIM)
    box("Handle", (0.03, 0.12, 0.03), (sx * (W2 + 0.01), 0.45, 0.98), root, TRIM)
    box("DoorSeam", (0.01, 0.015, 0.62), (sx * (W2 + 0.002), 0.03, 0.74), root, TRIM)
    box("Mirror", (0.04, 0.12, 0.1), (sx * (W2 + 0.12), -0.85, 1.2), root, TRIM)
    for wy in (-WB2, WB2):
        box("Flare", (0.08, 1.0, 0.1), (sx * (W2 + 0.02), wy, 0.86), root, RUBBER)
        box("FlareFront", (0.08, 0.1, 0.3), (sx * (W2 + 0.02), wy - 0.5, 0.72), root, RUBBER)
        box("FlareBack", (0.08, 0.1, 0.3), (sx * (W2 + 0.02), wy + 0.5, 0.72), root, RUBBER)
glass = slab("Windscreen", (-W2 + 0.06, W2 - 0.06, -1.005, -0.98, 1.08), (-W2 + 0.14, W2 - 0.14, -0.475, -0.455, 1.76), root, GLASS)
box("RearGlass", (1.3, 0.02, 0.38), (0, 0.6, 1.5), root, GLASS)
# the bed: its floor, its sides and the tailgate; the wheel tubs inside
box("BedFloor", (2 * W2 - 0.1, 1.98, 0.06), (0, 1.64, 0.74), root, TRIM)
for sx in (-1, 1):
    box("BedSide", (0.05, 2.0, 0.5), (sx * (W2 - 0.025), 1.64, 0.88), root, PAINT)
    box("BedRail", (0.1, 2.0, 0.04), (sx * (W2 - 0.04), 1.64, 1.14), root, PAINT)
    box("Tub", (0.3, 0.9, 0.22), (sx * (W2 - 0.2), WB2, 0.87), root, TRIM)
    box("TailLight", (0.06, 0.03, 0.26), (sx * (W2 - 0.04), L2 + 0.005, 0.95), root, RED)
box("Tailgate", (2 * W2, 0.05, 0.5), (0, L2 - 0.02, 0.88), root, PAINT)
box("BedFront", (2 * W2, 0.05, 0.5), (0, 0.64, 0.88), root, PAINT)
box("RearBumper", (2 * W2 + 0.04, 0.14, 0.14), (0, L2 + 0.06, 0.55), root, TRIM)
# the front: the grille between the headlamps, the bumper, the number-plate blank
box("Grille", (1.0, 0.03, 0.28), (0, -L2 - 0.005, 0.83), root, TRIM)
for i in range(5): box("GrilleBar", (1.0, 0.04, 0.025), (0, -L2 - 0.02, 0.72 + i * 0.055), root, CHROME)
for sx in (-1, 1):
    box("Headlamp", (0.32, 0.03, 0.14), (sx * 0.7, -L2 - 0.0, 0.88), root, LAMP)
    box("Indicator", (0.12, 0.03, 0.06), (sx * 0.78, -L2 - 0.0, 0.76), root, LAMP)
box("Bumper", (2 * W2 + 0.06, 0.16, 0.2), (0, -L2 - 0.06, 0.58), root, TRIM)
# the chassis under it, the exhaust
for sx in (-1, 1): box("Rail", (0.08, 4.6, 0.14), (sx * 0.5, 0, 0.42), root, RUBBER)
tube("Exhaust", 0.03, (0.4, 0.8, 0.35), (0.4, L2 + 0.05, 0.35), root, TRIM, 8)
# ---- the wheels
for n, x, y in (("Wheel_FL", TR2, -WB2), ("Wheel_FR", -TR2, -WB2), ("Wheel_RL", TR2, WB2), ("Wheel_RR", -TR2, WB2)):
    wheel(n, (x, y, RW), RW, 0.26, root, CHROME)
# ---- the seats, the gunner on the bed floor behind his gun
for n, x, y in (("Seat_Driver", 0.42, -0.45), ("Seat_FR", -0.42, -0.45), ("Seat_RL", 0.42, 0.25), ("Seat_RR", -0.42, 0.25)):
    empty(n, (x, y, 0.9), root)
MY, MZ = 1.42, 1.62
empty("Gunner", (0, MY + 0.52, 0.77), root)
# ---- the gun: the pedestal bolted through the bed floor, the gun on its cradle above the cab roof
mount = empty("Gun_Mount", (0, MY, MZ), root)
P = pintle(mount, PY=-0.25, low=MZ - 0.77)
box("PedestalFoot", (0.4, 0.4, 0.03), (0, -0.25, -(MZ - 0.78)), P, STEEL)
for sx in (-1, 1): tube("PedestalStay", 0.02, (sx * 0.18, -0.25, -(MZ - 0.8)), (0, -0.25, -0.2), P, STEEL, 6)
elev = empty("Gun_Elev", (0, -0.25, 0.42), mount)
m2(elev, PAINT); pkm(elev, PAINT)
shield(mount, elev, PAINT, R=0.52, H0=0.05, H1=0.62, sides=2)
# ---- the fittings
PL = empty("Kit_Plates", (0, 0, 0), root); pl = []
for sx in (-1, 1):
    for yc in (-0.3, 0.3):
        pl.append(((0.025, 0.56, 0.5), (sx * (W2 + 0.03), yc, 0.78)))
        pl.append(((0.025, 0.5, 0.3), (sx * (W2 - 0.04), yc, 1.32)))
    pl.append(((0.025, 1.9, 0.4), (sx * (W2 + 0.03), 1.64, 0.9)))
pl.append(((1.6, 0.025, 0.3), (0, -1.0, 1.25)))   # the slab over the bottom of the windscreen
multi("WeldedPlate", pl, PL, RUST)
BG = empty("Kit_Bumper", (0, 0, 0), root); yb = -L2 - 0.26
for sx in (-1, 1):
    tube("BarPost", 0.035, (sx * 0.55, yb, 0.5), (sx * 0.55, yb, 1.08), BG, TRIM, 10)
    tube("BarWing", 0.03, (sx * 0.55, yb, 1.0), (sx * 0.9, yb + 0.15, 0.85), BG, TRIM, 8)
    tube("BarStay", 0.03, (sx * 0.55, yb, 0.58), (sx * 0.55, -L2 - 0.08, 0.58), BG, TRIM, 8)
for z in (0.72, 1.08): tube("BarCross", 0.035, (-0.57, yb, z), (0.57, yb, z), BG, TRIM, 10)
box("Winch", (0.45, 0.16, 0.16), (0, -L2 - 0.18, 0.6), BG, TRIM)
RK = empty("Kit_Rack", (0, 0, 0), root)
for sx in (-1, 1):
    tube("RollPost", 0.04, (sx * 0.8, 0.75, 1.1), (sx * 0.8, 0.75, 1.95), RK, TRIM, 10)
    tube("RollStay", 0.03, (sx * 0.8, 0.75, 1.9), (sx * 0.8, 1.25, 1.14), RK, TRIM, 8)
    box("Lamp", (0.18, 0.1, 0.14), (sx * 0.45, 0.72, 2.03), RK, TRIM); box("LampGlass", (0.15, 0.02, 0.1), (sx * 0.45, 0.67, 2.03), RK, LAMP)
    for k in range(2): box("Jerrycan", (0.17, 0.47, 0.33), (sx * (W2 - 0.2 - k * 0.2), 2.3, 0.94), RK, PAINT)
tube("RollTop", 0.04, (-0.8, 0.75, 1.95), (0.8, 0.75, 1.95), RK, TRIM, 10)
# ---- the cab hollow: in through the glass to the dash, the seats, and whoever's in them
CABT = [o for o in S.objects if o.type == "MESH" and o.name.split(".")[0] in ("Glasshouse", "CabLow") and o.parent == root]
cut = [slab("Void", (-W2 + 0.1, W2 - 0.1, -0.9, 0.56, 0.6), (-W2 + 0.18, W2 - 0.18, -0.4, 0.5, 1.74), None, TRIM),
       slab("CutScreen", (-W2 + 0.14, W2 - 0.14, -1.12, -0.8, 1.12), (-W2 + 0.2, W2 - 0.2, -0.58, -0.3, 1.72), None, TRIM),
       box("CutRear", (1.2, 0.4, 0.32), (0, 0.6, 1.5), None, TRIM)]
for sx in (-1, 1):
    cut.append(box("CutSide", (0.4, 0.56, 0.44), (sx * (W2 - 0.065), -0.32, 1.43), None, TRIM, rot=(0, sx * -0.12, 0)))
    cut.append(box("CutSide", (0.4, 0.44, 0.44), (sx * (W2 - 0.065), 0.27, 1.43), None, TRIM, rot=(0, sx * -0.12, 0)))
carve(CABT, cut)
box("Dash", (2 * W2 - 0.3, 0.32, 0.2), (0, -0.84, 1.1), root, INSIDE)
tube("SteeringColumn", 0.03, (0.42, -0.84, 1.08), (0.42, -0.66, 1.22), root, INSIDE, 8)
tube("SteeringWheel", 0.17, (0.42, -0.67, 1.21), (0.42, -0.64, 1.24), root, INSIDE, 18)
box("Tunnel", (0.3, 1.3, 0.24), (0, -0.1, 0.72), root, INSIDE)
for x, y in ((0.42, -0.45), (-0.42, -0.45)):
    box("SeatPad", (0.46, 0.46, 0.1), (x, y, 0.82), root, INSIDE); box("SeatBack", (0.46, 0.1, 0.6), (x, y + 0.27, 1.14), root, INSIDE, rot=(0.15, 0, 0))
box("RearBench", (2 * W2 - 0.3, 0.42, 0.1), (0, 0.25, 0.82), root, INSIDE); box("RearBack", (2 * W2 - 0.3, 0.1, 0.6), (0, 0.5, 1.14), root, INSIDE, rot=(0.12, 0, 0))
finish(out)
