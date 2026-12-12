"""More guns for Peacekeeper, from public-domain / CC0 models (see models/CREDITS.md), as the game wants them: one
mesh (the pistol's magazine apart), muzzle along +Y, top +Z, real size in metres, exported as glb.

  "Various Small Arms" (OpenGameArt, public domain): untextured — each flat colour becomes a material by what it is
  (blued or parkerised steel, wood, polymer), with smooth shading by angle.
    blender -b --disable-autoexec <g3a3.blend> -P tools/blender/arms.py -- small g3 1.025 models/g3a3.glb
  The pistol ("Pistol", Loafbrr, OpenGameArt, CC0): its glTF and 1K PBR maps.
    blender -b --disable-autoexec -P tools/blender/arms.py -- pistol <pistol dir> 0 models/pistol.glb
"""
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix

A = sys.argv[sys.argv.index("--") + 1:]
KIND, KEY, LEN, OUT = A[0], A[1], float(A[2]), A[3]

def principled(name, color, metal, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    return m

def classify(c):
    r, g, b = c; lum = 0.3 * r + 0.59 * g + 0.11 * b
    if r > g * 1.3 and r > b * 1.6: return "wood"            # brown/orange: wood furniture
    if g > r * 1.08 and g > b * 1.05: return "polymer"       # olive/green: furniture or paint
    if lum > 0.7: return "steel_bright"                       # white: sights, bolt
    return "steel"

MATS = {}
def mat(kind):
    if kind not in MATS:
        MATS[kind] = {
            "steel": lambda: principled("steel", (0.045, 0.047, 0.05), 0.85, 0.42),
            "steel_bright": lambda: principled("steel_bright", (0.09, 0.09, 0.095), 0.9, 0.35),
            "wood": lambda: principled("wood", (0.2, 0.085, 0.035), 0.0, 0.55),
            "polymer": lambda: principled("polymer", (0.075, 0.08, 0.07), 0.0, 0.62),
        }[kind]()
    return MATS[kind]

def apply_all(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ---- the finish, baked: the flat materials become one textured one. Each kind of surface gets its colour from
# Cycles — blued steel and black-oxide parts with their edges rubbed to bright metal (the edges found with a Bevel
# node: where the rounded normal parts from the true one), fine grit, the walnut's grain running down the gun, polymer
# stippled — all darkened in the corners (ambient occlusion); then colour, roughness and metalness are baked to a
# 1024 atlas through emission, and packed as glTF wants them (roughness in green, metalness in blue).
FIN = {  # colour, worn colour, roughness, worn roughness, metalness
    "steel": ((0.032, 0.034, 0.037), (0.2, 0.2, 0.2), 0.48, 0.3, 0.85),
    "steel_bright": ((0.05, 0.05, 0.053), (0.24, 0.24, 0.24), 0.4, 0.28, 0.9),
    "wood": ((0.12, 0.05, 0.022), (0.2, 0.1, 0.05), 0.5, 0.38, 0.0),
    "polymer": ((0.045, 0.047, 0.043), (0.09, 0.09, 0.085), 0.66, 0.5, 0.0),
}
def bake(o, size=1024):
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.device = "CPU"
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.006); bpy.ops.object.mode_set(mode="OBJECT")
    imgs = {k: bpy.data.images.new(KEY + "_" + k, size, size, alpha=False) for k in ("col", "rough", "metal")}
    for k in ("rough", "metal"): imgs[k].colorspace_settings.name = "Non-Color"
    # (each material: an emission graph whose output we can switch between colour, roughness and metalness)
    graphs = []
    for m in list(dict.fromkeys(o.data.materials)):
        kind = m.name.split(".")[0]; c0, c1, r0, r1, mt = FIN.get(kind, FIN["steel"])
        nt = m.node_tree; N = nt.nodes; Lk = nt.links
        for n in list(N): N.remove(n)
        out = N.new("ShaderNodeOutputMaterial"); em = N.new("ShaderNodeEmission"); Lk.new(em.outputs[0], out.inputs["Surface"])
        tc = N.new("ShaderNodeTexCoord")
        geo = N.new("ShaderNodeNewGeometry"); bev = N.new("ShaderNodeBevel"); bev.samples = 8; bev.inputs["Radius"].default_value = 0.0025
        dp = N.new("ShaderNodeVectorMath"); dp.operation = "DOT_PRODUCT"; Lk.new(bev.outputs[0], dp.inputs[0]); Lk.new(geo.outputs["Normal"], dp.inputs[1])
        edge = N.new("ShaderNodeMapRange"); edge.inputs[1].default_value = 0.995; edge.inputs[2].default_value = 0.93; Lk.new(dp.outputs["Value"], edge.inputs[0])
        # (wear only in patches: the edges where hands and kit rub)
        nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 18; nz.inputs["Detail"].default_value = 6; Lk.new(tc.outputs["Object"], nz.inputs["Vector"])
        nzr = N.new("ShaderNodeMapRange"); nzr.inputs[1].default_value = 0.42; nzr.inputs[2].default_value = 0.62; Lk.new(nz.outputs["Fac"], nzr.inputs[0])
        wear = N.new("ShaderNodeMath"); wear.operation = "MULTIPLY"; wear.use_clamp = True; Lk.new(edge.outputs[0], wear.inputs[0]); Lk.new(nzr.outputs[0], wear.inputs[1])
        # the surface's own pattern
        if kind == "wood":
            wv = N.new("ShaderNodeTexWave"); wv.wave_type = "RINGS"; wv.rings_direction = "Y"; wv.inputs["Scale"].default_value = 3.0; wv.inputs["Distortion"].default_value = 9; wv.inputs["Detail"].default_value = 3
            mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (6, 0.35, 6); Lk.new(tc.outputs["Object"], mp.inputs["Vector"]); Lk.new(mp.outputs[0], wv.inputs["Vector"])
            pat = N.new("ShaderNodeMapRange"); pat.inputs[1].default_value = 0; pat.inputs[2].default_value = 1; pat.inputs[3].default_value = 0.62; pat.inputs[4].default_value = 1.25; Lk.new(wv.outputs["Fac"], pat.inputs[0])
        else:
            gz = N.new("ShaderNodeTexNoise"); gz.inputs["Scale"].default_value = 900 if kind == "polymer" else 420; gz.inputs["Detail"].default_value = 2; Lk.new(tc.outputs["Object"], gz.inputs["Vector"])
            bz = N.new("ShaderNodeTexNoise"); bz.inputs["Scale"].default_value = 9; Lk.new(tc.outputs["Object"], bz.inputs["Vector"])
            a1 = N.new("ShaderNodeMapRange"); a1.inputs[3].default_value = 0.9; a1.inputs[4].default_value = 1.1; Lk.new(gz.outputs["Fac"], a1.inputs[0])
            a2 = N.new("ShaderNodeMapRange"); a2.inputs[3].default_value = 0.88; a2.inputs[4].default_value = 1.12; Lk.new(bz.outputs["Fac"], a2.inputs[0])
            pat = N.new("ShaderNodeMath"); pat.operation = "MULTIPLY"; Lk.new(a1.outputs[0], pat.inputs[0]); Lk.new(a2.outputs[0], pat.inputs[1])
        ao = N.new("ShaderNodeAmbientOcclusion"); ao.samples = 16; ao.inputs["Distance"].default_value = 0.03
        aor = N.new("ShaderNodeMapRange"); aor.inputs[3].default_value = 0.45; aor.inputs[4].default_value = 1.0; Lk.new(ao.outputs["AO"], aor.inputs[0])
        mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.inputs["A"].default_value = (*c0, 1); mix.inputs["B"].default_value = (*c1, 1); Lk.new(wear.outputs[0], mix.inputs["Factor"])
        m1 = N.new("ShaderNodeMix"); m1.data_type = "RGBA"; m1.blend_type = "MULTIPLY"; m1.inputs["Factor"].default_value = 1; Lk.new(mix.outputs["Result"], m1.inputs["A"]); Lk.new(pat.outputs[0] if kind != "wood" else pat.outputs[0], m1.inputs["B"])
        m2 = N.new("ShaderNodeMix"); m2.data_type = "RGBA"; m2.blend_type = "MULTIPLY"; m2.inputs["Factor"].default_value = 1; Lk.new(m1.outputs["Result"], m2.inputs["A"]); Lk.new(aor.outputs[0], m2.inputs["B"])
        rr = N.new("ShaderNodeMapRange"); rr.inputs[3].default_value = r0; rr.inputs[4].default_value = r1; Lk.new(wear.outputs[0], rr.inputs[0])
        rmix = N.new("ShaderNodeMath"); rmix.operation = "MULTIPLY"; Lk.new(rr.outputs[0], rmix.inputs[0]); Lk.new(pat.outputs[0], rmix.inputs[1])
        mtv = N.new("ShaderNodeValue"); mtv.outputs[0].default_value = mt
        img = N.new("ShaderNodeTexImage"); N.active = img
        graphs.append((nt, em, img, {"col": m2.outputs["Result"], "rough": rmix.outputs[0], "metal": mtv.outputs[0]}))
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
    sc.render.bake.margin = 6
    for k, im in imgs.items():
        for nt, em, img, outs in graphs:
            img.image = im; nt.nodes.active = img
            for l in list(em.inputs["Color"].links): nt.links.remove(l)
            nt.links.new(outs[k], em.inputs["Color"])
        bpy.ops.object.bake(type="EMIT")
        print("baked", k)
    # one material, the three maps (roughness and metalness packed: G and B)
    import numpy as np
    r = np.array(imgs["rough"].pixels[:]).reshape(-1, 4); mtl = np.array(imgs["metal"].pixels[:]).reshape(-1, 4)
    orm = bpy.data.images.new(KEY + "_orm", size, size, alpha=False); orm.colorspace_settings.name = "Non-Color"
    px = np.ones((size * size, 4)); px[:, 1] = r[:, 0]; px[:, 2] = mtl[:, 0]; orm.pixels[:] = px.ravel()
    for im in list(imgs.values()) + [orm]: im.pack()
    m = bpy.data.materials.new(KEY); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    tcol = nt.nodes.new("ShaderNodeTexImage"); tcol.image = imgs["col"]; nt.links.new(tcol.outputs["Color"], b.inputs["Base Color"])
    torm = nt.nodes.new("ShaderNodeTexImage"); torm.image = orm; sep = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(torm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], b.inputs["Roughness"]); nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])
    o.data.materials.clear(); o.data.materials.append(m)

if KIND == "east":
    # "CC0 Flat Guns East" (Pichuliru, OpenGameArt, CC0): its glb, rigged, flat colours named by what they are
    SRC = os.environ.get("GUN_SRC") or A[4]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=SRC)
    for o in list(bpy.data.objects):
        if o.type != "MESH" or o.name.startswith("Icosphere"): bpy.data.objects.remove(o)
    for o in bpy.data.objects:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    def classify_name(n):
        n = n.lower()
        if "brown" in n or "red" in n: return "wood"
        if "black" in n or "blue" in n: return "polymer"
        if "light" in n or "white" in n: return "steel_bright"
        return "steel"
    for o in bpy.data.objects:
        for i, m in enumerate(o.data.materials):
            if m: o.data.materials[i] = mat(classify_name(m.name))
    KIND = "small"
if KIND == "rpg":
    # "low poly rpg7" (Lucian Pavel, OpenGameArt, CC0): its fbx and its one texture. It lies tilted: the tube's axis
    # found from its points and turned onto +Y, the warhead forward, the grips down; the grenade kept apart as <key>_mag
    SRC = A[4]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.fbx(filepath=SRC)
    for o in list(bpy.data.objects):
        if o.type != "MESH": bpy.data.objects.remove(o)
    objs = [o for o in bpy.data.objects]
    for o in objs:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    apply_all(objs)
    import numpy as np
    P = np.array([list(v.co) for o in objs for v in o.data.vertices]); c = P.mean(0)
    u, sv, vt = np.linalg.svd(P - c, full_matrices=False); ax = Vector(vt[0]).normalized()
    rocket = [o for o in objs if "rocket" in o.name.lower()][0]; body = [o for o in objs if o is not rocket][0]
    rc = Vector(np.array([list(v.co) for v in rocket.data.vertices]).mean(0))
    if (rc - Vector(c)).dot(ax) < 0: ax = -ax
    R = ax.rotation_difference(Vector((0, 1, 0))).to_matrix().to_4x4()
    for o in objs: o.data.transform(Matrix.Translation(-Vector(c))); o.data.transform(R)
    # (roll: the grips hang down, -Z)
    gp = [v.co for v in body.data.vertices]; ys = [v.y for v in gp]; y0, y1 = min(ys), max(ys)
    mid = [v for v in gp if abs(v.y - (y0 * 0.6 + y1 * 0.4)) < (y1 - y0) * 0.12]
    far = max(mid, key=lambda v: v.x * v.x + v.z * v.z); ang = math.atan2(far.x, -far.z)
    for o in objs: o.data.transform(Matrix.Rotation(ang, 4, "Y"))
    if sum(v.co.z for v in body.data.vertices) / len(body.data.vertices) > 0: [o.data.transform(Matrix.Rotation(math.pi, 4, "Y")) for o in objs]   # (the grips below the tube)
    vs = [v.co for o in objs for v in o.data.vertices]; L = max(v.y for v in vs) - min(v.y for v in vs)
    for o in objs: o.data.transform(Matrix.Scale(LEN / L, 4))
    vs = [v.co for o in objs for v in o.data.vertices]
    cc = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, (min(v.z for v in vs) + max(v.z for v in vs)) / 2))
    for o in objs: o.data.transform(Matrix.Translation(-cc)); o.data.update()
    body.name = KEY; rocket.name = KEY + "_mag"
    for o in objs:
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == "TEX_IMAGE" and n.image and n.image.size[0] > 1024: n.image.scale(1024, 1024)
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
if KIND == "small":
    for o in list(bpy.data.objects):
        if o.type != "MESH": bpy.data.objects.remove(o)
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in objs:
        for mod in list(o.modifiers):
            if mod.type == "ARMATURE": o.modifiers.remove(mod)
        o.parent = None
    apply_all(objs)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    # the long axis to Y
    d = o.dimensions
    if d.x > d.y: o.data.transform(Matrix.Rotation(math.radians(90), 4, "Z"))
    o.data.update()
    # which end is the muzzle: the end whose last tenth stands lowest (a barrel, not a stock)
    vs = [v.co.copy() for v in o.data.vertices]
    y0, y1 = min(v.y for v in vs), max(v.y for v in vs); L = y1 - y0
    def h(lo, hi):
        sel = [v.z for v in vs if lo <= v.y <= hi]; return (max(sel) - min(sel)) if sel else 0
    if h(y0, y0 + L * 0.1) < h(y1 - L * 0.1, y1): o.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
    # real length, centred on its middle, the bore near z = 0
    s = LEN / L; o.data.transform(Matrix.Scale(s, 4))
    vs = [v.co for v in o.data.vertices]
    c = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, (min(v.z for v in vs) + max(v.z for v in vs)) / 2))
    o.data.transform(Matrix.Translation(-c))
    # flat colours to materials
    for i, m in enumerate(o.data.materials):
        if m.name in MATS: continue           # (already one of ours: the east pack's, by name)
        col = m.diffuse_color[:3]
        if m.use_nodes and m.node_tree.nodes.get("Principled BSDF"): col = m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value[:3]
        o.data.materials[i] = mat(classify(col))
    o.name = KEY
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    bake(o)
elif KIND == "pistol":
    SRC = KEY; KEY = "pistol"
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, "GLTF", "Pistol.gltf"))
    # the loose spare magazine left out; the one in the grip kept, apart (it comes out in a reload)
    for o in list(bpy.data.objects):
        if o.name == "Pistol_Magazine" or o.type != "MESH" and o.type != "EMPTY": bpy.data.objects.remove(o)
    m = bpy.data.materials.new("pistol"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    T = os.path.join(SRC, "Textures", "Pistol_1", "Pistol_1_")
    # (its colour, roughness and metalness repainted as a blued 1911 with walnut grips: tools/pistolpaint.py, beside it)
    REAL = os.path.join(SRC, "..", "pistol_real")
    def tex(n, data=False):
        rp = os.path.join(REAL, n + ".png")
        im = bpy.data.images.load(rp if os.path.exists(rp) and n in ("Albedo", "Roughness", "Metalness") else T + n + ".png")
        if im.size[0] > 1024: im.scale(1024, 1024)
        if data: im.colorspace_settings.name = "Non-Color"
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = im; return t
    nt.links.new(tex("Albedo").outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tex("Roughness", True).outputs["Color"], b.inputs["Roughness"])
    nt.links.new(tex("Metalness", True).outputs["Color"], b.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(tex("Normal", True).outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        o.data.materials.clear(); o.data.materials.append(m)
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    apply_all(meshes)
    mag = [o for o in meshes if o.name.startswith("Pistol_Magazine")]; rest = [o for o in meshes if o not in mag]
    bpy.ops.object.select_all(action="DESELECT")
    for o in rest: o.select_set(True)
    bpy.context.view_layer.objects.active = rest[0]; bpy.ops.object.join(); body = bpy.context.view_layer.objects.active; body.name = "pistol"
    for o in mag: o.name = "pistol_mag"
    # (its muzzle is along +X: turned to +Y)
    for o in [body] + mag: o.data.transform(Matrix.Rotation(math.radians(90), 4, "Z"))
    for o in list(bpy.data.objects):
        if o.type == "EMPTY": bpy.data.objects.remove(o)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="WEBP", export_image_quality=82, export_yup=True, export_apply=True)
print("ARMS", KEY, OUT, os.path.getsize(OUT) // 1024, "KB")
