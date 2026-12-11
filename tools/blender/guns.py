"""The guns, from CC0 models (see models/CREDITS.md), cut down for the game and exported as glb.

    blender -b --disable-autoexec -P tools/blender/guns.py -- m4 <M4A1.fbx dir> models/m4a1.glb
    blender -b --disable-autoexec <akm54.blend> -P tools/blender/guns.py -- akm - models/akm.glb

Every part but the magazine joined into one mesh (the magazine kept apart, to come out in a reload), one PBR material,
its maps brought down to 1024 and stored as WebP. Blender's frame is kept: the gun along +Y, its top +Z.
"""
import bpy, os, sys

A = sys.argv[sys.argv.index("--") + 1:]
KIND, SRC, OUT = A[0], A[1], A[2]
RES = 1024

def shrink(img):
    if img.size[0] > RES: img.scale(RES, RES)
    return img

if KIND == "m4":
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, "M4A1.fbx"))
    m = bpy.data.materials.new("m4a1"); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes["Principled BSDF"]
    def tex(name, sock, data=False):
        im = shrink(bpy.data.images.load(os.path.join(SRC, f"M4A1_{name}.png")))
        if data: im.colorspace_settings.name = "Non-Color"
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = im; return n
    nt.links.new(tex("Base_Color", None).outputs["Color"], bs.inputs["Base Color"])
    nt.links.new(tex("Roughness", None, True).outputs["Color"], bs.inputs["Roughness"])
    nt.links.new(tex("Metallic", None, True).outputs["Color"], bs.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(tex("Normal", None, True).outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bs.inputs["Normal"])
    for o in bpy.data.objects:
        if o.type == "MESH": o.data.materials.clear(); o.data.materials.append(m)
else:
    for im in bpy.data.images:
        if im.size[0] > RES: shrink(im)

# the transforms applied, the parts joined (all but the magazine)
bpy.ops.object.select_all(action="DESELECT")
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.data.objects):
    if o.type != "MESH": bpy.data.objects.remove(o)
body = [o for o in bpy.data.objects if o.type == "MESH" and "magazine" not in o.name.lower()]
bpy.ops.object.select_all(action="DESELECT")
for o in body: o.select_set(True)
bpy.context.view_layer.objects.active = body[0]
if len(body) > 1: bpy.ops.object.join()
body[0].name = KIND
for o in bpy.data.objects:
    if "magazine" in o.name.lower(): o.name = KIND + "_mag"
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="WEBP", export_apply=True, export_animations=False, export_yup=True)
print("[guns]", OUT, round(os.path.getsize(OUT) / 1e6, 2), "MB", [o.name for o in bpy.data.objects])
