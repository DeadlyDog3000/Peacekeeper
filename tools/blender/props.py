# PEACEKEEPER — Poly Haven props (CC0) made light for the battlefield: each 1k glTF imported, cut down where it's heavy
# (decimated to MAXTRI triangles), its textures shrunk to TEX px, and written as one GLB with WebP textures.
#   blender -b --disable-autoexec -P tools/blender/props.py -- <ph folder> <out folder> [id ...]
import bpy, sys, os, glob
argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, IDS = argv[0], argv[1], argv[2:]
MAXTRI, TEX = 12000, 512
BIG = {"tree_small_02": (30000, 1024), "covered_car": (20000, 1024), "modular_electricity_poles": (16000, 1024), "concrete_road_barrier": (8000, 1024), "concrete_road_barrier_02": (8000, 1024)}
os.makedirs(OUT, exist_ok=True)
for pid in IDS or sorted(os.listdir(SRC)):
    files = glob.glob(os.path.join(SRC, pid, "*.gltf"))
    if not files: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=files[0])
    mt, tex = BIG.get(pid, (MAXTRI, TEX))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
    if tris > mt:
        for o in meshes:
            if o.data.users > 1: o.data = o.data.copy()
            m = o.modifiers.new("dec", "DECIMATE"); m.ratio = mt / tris
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="dec")
    for img in bpy.data.images:
        if img.size[0] > tex: img.scale(tex, tex * img.size[1] // max(1, img.size[0]))
    out = os.path.join(OUT, pid + ".glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="WEBP", export_image_quality=80, export_apply=True)
    after = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    print("PROP", pid, tris, "->", after, "tris", os.path.getsize(out) // 1024, "KB")
