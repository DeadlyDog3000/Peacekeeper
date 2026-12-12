# PEACEKEEPER — the troop helicopter: "Russian Transport Heli" (a Mil Mi-8T) by Mateusz Woliński (jeandiz), CC BY 4.0,
# made ready for the game: its silver airline paint taken to black (the wear and grime kept: the new
# colour is the old one's lightness times the drab), its textures down to 2K, its names kept (Rotor_Hub is the main
# rotor, rotor_q the tail rotor).
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/mi8.py -- <in.glb> <out.glb>
import bpy, sys
import numpy as np
a = sys.argv[sys.argv.index("--") + 1:]
src, out = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# the base-colour images of the paint (texture1 is the fuselage, texture2 the small parts)
paint = set()
for m in bpy.data.materials:
    if not m.use_nodes or m.name not in ("texture1", "texture2"): continue
    for n in m.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            for l in n.inputs["Base Color"].links:
                if l.from_node.type == "TEX_IMAGE" and l.from_node.image: paint.add(l.from_node.image.name)
DRAB = np.array([0.055, 0.058, 0.062])       # gloss-worn black
for im in bpy.data.images:
    if im.size[0] == 0: continue
    if im.size[0] > 2048: im.scale(2048, int(2048 * im.size[1] / im.size[0]))
    if im.name in paint:
        px = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32); im.pixels.foreach_get(px); px = px.reshape(-1, 4)
        L = px[:, :3] @ np.array([0.299, 0.587, 0.114])
        # (lightness spread round the drab: the bright silver panels mid olive, the grime and soot darker still)
        k = np.clip(0.55 + L * 1.6, 0.3, 2.6)
        px[:, :3] = np.clip(DRAB[None, :] * k[:, None] * 1.6, 0, 1)
        im.pixels.foreach_set(px.ravel()); im.update()
        print("repainted", im.name, im.size[:])
    im.pack()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=86, export_apply=True)
print("MI8 done")
