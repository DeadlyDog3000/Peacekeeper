import sys, numpy as np
from PIL import Image
D = sys.argv[1]; OUT = sys.argv[2]
def load(p, mode="RGB"): return np.asarray(Image.open(p).convert(mode)).astype(np.float32) / 255
A1 = load(D + "/Pistol_1/Pistol_1_Albedo.png"); A2 = load(D + "/Pistol_2/Pistol_2_Albedo.png")
AO = load(D + "/Pistol_1/Pistol_1_AO.png", "L")
lum = lambda a: a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
L1, L2 = lum(A1), lum(A2)
edge = np.clip((L1 - 0.8) / 0.1, 0, 1)                       # the light rims the texture draws along every edge
grip = (L1 < 0.3).astype(np.float32)
from PIL import ImageFilter
gb = np.asarray(Image.fromarray((grip * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(25)).filter(ImageFilter.MaxFilter(27)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255
grip = grip * gb                                               # (only the big panels: the small dark parts stay steel)
gr = L2 - L1; gr = (gr - gr.mean()) / (gr.std() + 1e-6)       # the second set's grime, as a variation
rng = np.random.default_rng(3); fine = rng.normal(0, 1, L1.shape).astype(np.float32)
def gaussian_filter(a, sig):
    from PIL import ImageFilter
    lo, hi = a.min(), a.max(); im = Image.fromarray(((a - lo) / (hi - lo + 1e-9) * 65535).astype(np.uint16).astype(np.int32), "I")
    im = Image.fromarray(((a - lo) / (hi - lo + 1e-9) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sig))
    b = np.asarray(im).astype(np.float32) / 255; return b - b.mean()
fine = gaussian_filter(fine, 0.7); fine /= fine.std()
blotch = gaussian_filter(rng.normal(0, 1, L1.shape).astype(np.float32), 18); blotch /= blotch.std()
wear = np.clip(edge * np.clip(blotch * 7 + 0.05 + fine * 0.25, 0, 1), 0, 1)
steel = np.array([0.205, 0.212, 0.228])[None, None] * (1 + 0.1 * gr[..., None] + 0.04 * fine[..., None] + 0.05 * blotch[..., None])
bright = np.array([0.3, 0.3, 0.295])[None, None] * (1 + 0.05 * fine[..., None])
col = steel * (1 - wear[..., None]) + bright * wear[..., None]
# walnut grips: grain along the panel, checkered (a fine diamond pattern)
h, w = L1.shape; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
grain = np.sin(yy * 0.12 + gaussian_filter(rng.normal(0, 1, L1.shape).astype(np.float32), 8) * 60) * 0.5 + 0.5
check = ((np.sin((xx + yy) * 0.9) > 0) ^ (np.sin((xx - yy) * 0.9) > 0)).astype(np.float32)
wal = np.array([0.27, 0.14, 0.075])[None, None] * (0.7 + 0.45 * grain[..., None]) * (0.88 + 0.12 * check[..., None])
col = col * (1 - grip[..., None]) + wal * grip[..., None]
col *= (0.55 + 0.45 * AO[..., None])
Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(OUT + "/Albedo.png")
rough = (0.42 - 0.14 * wear + 0.05 * fine * 0.5 + 0.06 * np.clip(gr, -1, 2)) * (1 - grip) + (0.55 + 0.08 * check) * grip
metal = (0.9 * (1 - grip))
Image.fromarray((np.clip(rough, 0, 1) * 255).astype(np.uint8)).save(OUT + "/Roughness.png")
Image.fromarray((np.clip(metal, 0, 1) * 255).astype(np.uint8)).save(OUT + "/Metalness.png")
print("ok", A1.shape, grip.mean(), edge.mean())
