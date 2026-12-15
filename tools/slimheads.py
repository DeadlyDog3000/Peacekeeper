# PEACEKEEPER — the faces made lighter to download: in each head's .glb, the pictures you hardly see shrunk (the eyes and
# the hair under the helmet to 512 px, the teeth and the tongue to small JPEGs); the skin, the brows and the lashes, and
# every mesh and expression, left as they are. Run once over models/heads/*.glb and models/soldier_head.glb:
#   python3 tools/slimheads.py models/heads/*.glb models/soldier_head.glb
import sys, json, struct, io
from PIL import Image

RULES = {  # (by the image's name) largest side in px, format, JPEG quality
  "_eye": (512, "PNG", None), "_hair": (512, "PNG", None), "_teeth": (512, "JPEG", 80), "_tongue": (256, "JPEG", 80) }

def rule(name):
    for k, r in RULES.items():
        if name.endswith(k) or k + "_" in name or name.endswith(k.strip("_")): return r
    return None

def slim(path):
    b = open(path, "rb").read()
    assert b[:4] == b"glTF"
    jl = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + jl]); bl = struct.unpack("<I", b[20 + jl:24 + jl])[0]
    BIN = b[28 + jl:28 + jl + bl]
    views = j["bufferViews"]; new = {}
    for im in j.get("images", []):
        r = rule(im.get("name", ""));
        if not r: continue
        v = views[im["bufferView"]]; data = BIN[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        I = Image.open(io.BytesIO(data)); I.load(); side, fmt, q = r
        if max(I.size) > side: I = I.resize((side, side * I.size[1] // I.size[0]), Image.LANCZOS)
        out = io.BytesIO()
        if fmt == "JPEG": I.convert("RGB").save(out, "JPEG", quality=q, optimize=True); im["mimeType"] = "image/jpeg"
        else: I.save(out, "PNG", optimize=True); im["mimeType"] = "image/png"
        if out.tell() < len(data): new[im["bufferView"]] = out.getvalue()
    if not new: return 0
    # the binary made again: every view in order, the shrunk pictures in place of the old, each on a 4-byte boundary
    parts, at = [], 0
    for i, v in enumerate(views):
        data = new.get(i) or BIN[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        pad = (-at) % 4; parts.append(b"\0" * pad); at += pad
        v["byteOffset"] = at; v["byteLength"] = len(data); parts.append(data); at += len(data)
    nb = b"".join(parts); nb += b"\0" * ((-len(nb)) % 4)
    j["buffers"][0]["byteLength"] = len(nb)
    js = json.dumps(j, separators=(",", ":")).encode(); js += b" " * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(nb)
    outb = b"glTF" + struct.pack("<II", 2, total) + struct.pack("<I", len(js)) + b"JSON" + js + struct.pack("<I", len(nb)) + b"BIN\0" + nb
    open(path, "wb").write(outb); return len(b) - len(outb)

for p in sys.argv[1:]:
    before = len(open(p, "rb").read()); saved = slim(p)
    print(f"{p}: {before // 1024} KB -> {(before - saved) // 1024} KB")
