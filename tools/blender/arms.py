"""More guns for Peacekeeper, from public-domain / CC0 models (see models/CREDITS.md), as the game wants them: one
mesh (the pistol's magazine apart), muzzle along +Y, top +Z, real size in metres, exported as glb.

  "Various Small Arms" (OpenGameArt, public domain): untextured — each flat colour becomes a material by what it is
  (blued or parkerised steel, wood, polymer), with smooth shading by angle.
    blender -b --disable-autoexec <g3a3.blend> -P tools/blender/arms.py -- small g3 1.025 models/g3a3.glb
  The pistol ("Pistol", Loafbrr, OpenGameArt, CC0): its glTF and 1K PBR maps.
    blender -b --disable-autoexec -P tools/blender/arms.py -- pistol <pistol dir> 0 models/pistol.glb
  The Makarov and the Grach: "CC0 Flat Guns East"'s two pistols (as its rifles: -- east makarov 0.161 out.glb in.glb),
  their magazines split off. The Glock and the Desert Eagle: the studio's own, built here to their real dimensions:
    blender -b --disable-autoexec -P tools/blender/arms.py -- own glock 0 models/glock.glb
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
if KIND == "own" and KEY == "deagle": FIN["steel_bright"] = ((0.36, 0.36, 0.365), (0.62, 0.62, 0.62), 0.36, 0.24, 0.95)   # (stainless)
if KIND == "own": FIN["polymer"] = ((0.017, 0.0175, 0.018), (0.045, 0.045, 0.046), 0.6, 0.48, 0.0)   # (black)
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
    if KEY in ("makarov", "grach"):
        # (the magazine, as far as it shows: the pieces that hang wholly below the grip, split off as <key>_mag)
        z0 = min(v.co.z for v in o.data.vertices); bm = bmesh.new(); bm.from_mesh(o.data); seen = set(); pick = []
        for f0 in bm.faces:
            if f0 in seen: continue
            st = [f0]; seen.add(f0); isl = []
            while st:
                f1 = st.pop(); isl.append(f1)
                for v in f1.verts:
                    for f2 in v.link_faces:
                        if f2 not in seen: seen.add(f2); st.append(f2)
            if max(v.co.z for f1 in isl for v in f1.verts) < z0 + 0.016 and sum(f1.calc_area() for f1 in isl) > 2e-4: pick += isl
        bm2 = bm.copy(); idx = {f1.index for f1 in pick}; bm2.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=pick, context="FACES"); bmesh.ops.delete(bm2, geom=[f1 for f1 in bm2.faces if f1.index not in idx], context="FACES")
        md = o.data.copy(); bm.to_mesh(o.data); bm2.to_mesh(md); mg = bpy.data.objects.new(KEY + "_mag", md); bpy.context.scene.collection.objects.link(mg); print("MAG", len(md.polygons))
elif KIND == "own":
    # modelled here: side profiles (y forward, z up, millimetres, the trigger's top at 0, 0) as plates with rounded edges
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    def plate(pts, w, kind, bev=1.2, x=0):
        bm = bmesh.new(); L = [bm.verts.new((x - w / 2, p[0], p[1])) for p in pts]; R = [bm.verts.new((x + w / 2, p[0], p[1])) for p in pts]
        n = len(pts); bm.faces.new(L); bm.faces.new(list(reversed(R)))
        for i in range(n): bm.faces.new((L[i], R[i], R[(i + 1) % n], L[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new("p"); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new("p", me); bpy.context.scene.collection.objects.link(o)
        me.materials.append(mat(kind))
        if bev: m = o.modifiers.new("b", "BEVEL"); m.width = bev; m.segments = 2; m.limit_method = "ANGLE"; m.angle_limit = math.radians(38)
        return o
    def box(y0, y1, z0, z1, w, kind, bev=0.6, x=0): return plate([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], w, kind, bev, x)
    def cylinder(y0, y1, z, r, kind, x, n):
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=y1 - y0, vertices=n, location=(x, (y0 + y1) / 2, z), rotation=(math.radians(90), 0, 0)); o = bpy.context.view_layer.objects.active; o.data.materials.append(mat(kind)); return o
    def pin(y, z, r, w, kind="steel"):
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=w, vertices=16, location=(0, y, z), rotation=(0, math.radians(90), 0)); o = bpy.context.view_layer.objects.active; o.data.materials.append(mat(kind)); return o
    def loop(outer, inner, w, kind):
        # (a ring: the trigger guard — the outer line and the inner, the same count of points)
        bm = bmesh.new(); V = [[bm.verts.new((x, p[0], p[1])) for p in q] for x in (-w / 2, w / 2) for q in (outer, inner)]; n = len(outer)
        for i in range(n - 1):
            for q in ((V[0][i], V[0][i + 1], V[1][i + 1], V[1][i]), (V[2][i], V[3][i], V[3][i + 1], V[2][i + 1]), (V[0][i], V[2][i], V[2][i + 1], V[0][i + 1]), (V[1][i], V[1][i + 1], V[3][i + 1], V[3][i])): bm.faces.new(q)
        for i in (0, n - 1): bm.faces.new((V[0][i], V[1][i], V[3][i], V[2][i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new("g"); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new("g", me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat(kind))
        m = o.modifiers.new("b", "BEVEL"); m.width = 0.7; m.segments = 1; m.limit_method = "ANGLE"; m.angle_limit = math.radians(38); return o
    if KEY == "glock":
        # (the 17: 186 long, 25.5 wide at the slide, 139 high)
        plate([(-58, 12), (114, 12), (114, 33), (112, 35), (30, 35), (28, 35), (-8, 35), (-58, 35)], 25.5, "steel", 2.6)
        box(-12, 24, 25, 35.4, 14, "steel_bright", 0.5, 4)                                       # the chamber in the port
        for i in range(6): box(-54 + i * 5, -51.6 + i * 5, 15, 33, 26.3, "steel", 0.3)         # the serrations
        cylinder(112, 115.5, 26, 7.4, "steel_bright", 0, 24); cylinder(112, 116, 26, 4.6, "polymer", 0, 18); cylinder(108, 114.6, 17, 3.4, "steel", 0, 16)
        plate([(-60, 13), (-60, 7), (-50, 2), (14, 2), (30, 0), (108, 0), (108, 12.5), (-58, 12.5)], 24, "polymer", 1.6)   # the frame
        box(64, 68, -1, 3, 23, "polymer", 0.4)
        plate([(-60, 9), (-63, 5), (-50, 0), (-47, -10), (-52, -40), (-64, -84), (-65, -92), (-16, -92), (-14, -86), (-4, -44), (-2, -30), (-6, -22), (2, -8), (6, 3)], 29, "polymer", 4.5)   # the grip
        for i in range(8):
            z = -78 + i * 7; y = -59 + (i * 7) * 0.26; box(y, y + 32, z - 1.6, z + 1.6, 30.2, "polymer", 0.5)
        loop([(2, 2), (0, -8), (-5, -25), (8, -33), (34, -34), (44, -30), (48, -14), (50, 2)], [(6, 2), (4.5, -8), (0, -21), (10, -28.5), (32, -29.5), (39.5, -26), (43, -13), (45, 2)], 10, "polymer")
        plate([(18, 3), (24, 3), (25, -8), (22, -18), (17, -25), (15, -24), (18.5, -15), (19, -7)], 6.5, "polymer", 0.8)  # the trigger
        box(-50, 4, 5, 8.6, 26, "steel", 0.5); pin(10, 5, 1.8, 26); pin(-40, 4, 1.5, 25)
        box(-57, -49, 34.8, 36.4, 21, "steel", 0.3); [plate([(-57, 36), (-49, 36), (-49.5, 40), (-56, 40)], 8.6, "steel", 0.3, x) for x in (-6.2, 6.2)]; box(104, 109, 34.8, 40, 3.6, "steel_bright", 0.3)   # the sights
        mg = box(-65, -12, -97, -91.5, 27, "polymer", 1.2); m2 = plate([(-61, -92), (-17, -92), (-7, -50), (-48, -50)], 21, "steel", 0.5); mags = [mg, m2]
    else:
        # the Desert Eagle (the Mark XIX: 273 long with its 6-inch barrel, 32 wide, 159 high), stainless
        S1 = "steel_bright"
        plate([(-72, 8), (46, 8), (46, 22), (62, 22), (62, 34), (52, 43), (-30, 43), (-72, 40)], 31.8, S1, 2.0)                # the slide
        plate([(46, 8), (176, 8), (178, 11), (178, 40), (175, 43), (52, 43), (62, 34), (62, 22), (46, 22)], 25, S1, 3.2)        # the fixed barrel
        plate([(54, 42), (176, 42), (174, 49), (54, 49)], 13, S1, 0.7)                                                          # the rail
        for i in range(8): box(60 + i * 14, 66 + i * 14, 48.6, 50.6, 13.4, S1, 0.3)
        cylinder(174, 180.5, 27, 9.4, S1, 0, 26); cylinder(174, 181, 27, 6.6, "polymer", 0, 20)
        for i in range(8): box(-68 + i * 4.6, -65.8 + i * 4.6, 12, 37, 32.8, S1, 0.3)
        box(-4, 38, 30, 43.5, 16, "steel", 0.5, 6)
        plate([(-74, 9), (-74, 2), (-62, -4), (10, -6), (52, -6), (70, -2), (120, -2), (124, 8.5), (-72, 8.5)], 28, S1, 1.6)     # the frame
        plate([(-74, 6), (-86, 3), (-82, -4), (-66, -8), (-60, -20), (-66, -52), (-74, -96), (-76, -103), (-20, -103), (-14, -92), (-8, -50), (-4, -26), (2, -6)], 27, S1, 2)   # the grip frame
        plate([(-72, -2), (-60, -10), (-56, -20), (-62, -52), (-71, -98), (-26, -98), (-20, -88), (-14, -50), (-10, -24), (-14, -8)], 35, "polymer", 5)
        for i in range(10):
            z = -90 + i * 7; y = -64 + (i * 7) * 0.17; box(y, y + 34, z - 1.1, z + 1.1, 36, "polymer", 0.4)
        loop([(2, -4), (-2, -14), (-6, -30), (8, -40), (34, -42), (48, -37), (54, -20), (56, -4)], [(7, -4), (3, -14), (0, -26), (11, -34.5), (33, -36.5), (43, -32), (48, -18), (50, -4)], 11, S1)
        plate([(20, -4), (28, -4), (29, -14), (26, -24), (19, -32), (17, -30.5), (21, -22), (22, -13)], 8, "steel", 0.9)
        plate([(-72, 34), (-84, 44), (-90, 42), (-84, 28), (-76, 14), (-70, 14)], 9, "steel", 1)                                 # the hammer
        box(-66, -48, 10, 18, 35, "steel", 1); box(6, 44, 0, 5, 30, "steel", 0.6); pin(38, 2, 3, 30, "steel"); pin(-30, -2, 2, 29.5, "steel")
        plate([(-70, 39.5), (-58, 42), (-58.2, 50), (-69.5, 50)], 22, "steel", 0.4); [plate([(-69.5, 49.5), (-58.2, 49.5), (-58.5, 53.6), (-69, 53.6)], 8.8, "steel", 0.3, x) for x in (-6.6, 6.6)]; plate([(160, 48), (174, 48), (172, 54), (166, 54)], 3.8, "steel", 0.3)
        mags = [box(-77, -20, -110, -102, 27, S1, 1.2), plate([(-72, -103), (-26, -103), (-16, -50), (-60, -50)], 21, "steel", 0.5)]
    obs = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in obs:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    apply_all(obs)
    for o in obs: o.data.transform(Matrix.Scale(0.001, 4))
    for o in mags:                                                                                  # (marked, to part again once the one picture is baked)
        g = o.vertex_groups.new(name="mag"); g.add(range(len(o.data.vertices)), 1, "REPLACE")
    bpy.ops.object.select_all(action="SELECT"); bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = KEY
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32)); bake(o)
    gi = o.vertex_groups["mag"].index; mv = {v.index for v in o.data.vertices if any(g.group == gi for g in v.groups)}
    bm = bmesh.new(); bm.from_mesh(o.data); bm2 = bm.copy(); isM = lambda f1: f1.verts[0].index in mv
    bmesh.ops.delete(bm, geom=[f1 for f1 in bm.faces if isM(f1)], context="FACES"); bmesh.ops.delete(bm2, geom=[f1 for f1 in bm2.faces if not isM(f1)], context="FACES")
    md = o.data.copy(); bm.to_mesh(o.data); bm2.to_mesh(md); mg = bpy.data.objects.new(KEY + "_mag", md); bpy.context.scene.collection.objects.link(mg)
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
