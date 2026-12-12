# PEACEKEEPER — the FPV drone cut down for the game: models/vehicles/fpv_src.glb (Combat FPV drone by
# Amaranthus_retroflexus, CC-BY 4.0) -> models/vehicles/fpv.glb. Each part decimated to about a quarter (small parts
# left alone), textures down to 512 px; names kept (vint_fl, vint_fr, vint_bl, vint_br are the four props).
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/fpv.py -- <in.glb> <out.glb>
import bpy, sys
a = sys.argv[sys.argv.index("--") + 1:]
src, out = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
before = after = 0
for o in bpy.context.scene.objects:
    if o.type != "MESH": continue
    n = tris(o); before += n
    if n > 400:
        m = o.modifiers.new("dec", "DECIMATE"); m.ratio = max(0.18, 600 / n) if n > 3000 else 0.4
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)
    after += tris(o)
for im in bpy.data.images:
    if im.size[0] > 512: im.scale(512, int(512 * im.size[1] / im.size[0]))
    im.pack()
print("FPV tris", before, "->", after)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=85, export_apply=True)
