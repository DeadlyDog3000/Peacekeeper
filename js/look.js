// PEACEKEEPER — a soldier's own look: his face, his skin, his facial hair.
//
// The faces are MakeHuman heads (models/heads, tools/blender/mpfb_head.py), each with its own skin painted in. A skin tone
// chosen here repaints the face's skin in that tone, keeping its own light and shade (pores, the darker lids, the redder
// lips), and the body's skin round the neck is coloured to match it — the body under the head was always the pale
// default, and showed under a dark face's chin as a white band. Facial hair is painted onto the skin where it grows,
// found from the face's own shape, and stood off it a little for a full beard.
import * as THREE from "three";

export const FACES = ["soldier", "soldier2", "soldier3", "soldier4", "soldier5", "soldier6", "soldier7", "soldier8", "soldier9"];
// (the skin tones offered, light to dark, as they show in daylight)
export const TONES = ["#e0ae8b", "#d09b77", "#bd8562", "#aa7453", "#8c5a3d", "#6c432c", "#4e3224", "#33231a"];
export const BEARDS = [["none", "CLEAN-SHAVEN"], ["stubble", "STUBBLE"], ["tash", "MOUSTACHE"], ["goatee", "GOATEE"], ["chin", "CHINSTRAP"], ["full", "FULL BEARD"]];
export const BEARD_COLS = ["#17110d", "#35241a", "#5a3d26", "#8a6236", "#8e4524", "#8d8a85"];
export const BEARD_COL_NAMES = ["BLACK", "DARK BROWN", "BROWN", "DARK BLOND", "AUBURN", "GREY"];
// (each face's own skin, the average of its painted skin: what "its own tone" is)
const FACE_AVG = { soldier: [187, 157, 135], soldier2: [223, 168, 136], soldier3: [95, 59, 41], soldier4: [199, 155, 129], soldier5: [223, 165, 136],
  soldier6: [205, 159, 131], soldier7: [86, 56, 40], soldier8: [205, 159, 131], soldier9: [207, 151, 117] };
// (Peacekeeper's soldier: the face's colour multiplied by this, in face.js's CAST)
const CAST_SKIN = [0.88, 0.82, 0.78];

// ---- the player's own, kept in this browser
const KEY = "peacekeeper.look";
export const DEFAULT = { face: "soldier", tone: -1, beard: "none", hair: 1 };
export function clean(L) {
  const o = { ...DEFAULT };
  if (L && FACES.includes(L.face)) o.face = L.face;
  if (L && Number.isInteger(L.tone) && L.tone >= -1 && L.tone < TONES.length) o.tone = L.tone;
  if (L && BEARDS.some(b => b[0] === L.beard)) o.beard = L.beard;
  if (L && Number.isInteger(L.hair) && L.hair >= 0 && L.hair < BEARD_COLS.length) o.hair = L.hair;
  return o;
}
export function myLook() { try { return clean(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return { ...DEFAULT }; } }
export function saveLook(L) { try { localStorage.setItem(KEY, JSON.stringify(clean(L))); } catch {} }
// (sent to the others in co-op as four small numbers)
export const pack = L => { L = clean(L); return [FACES.indexOf(L.face), L.tone, BEARDS.findIndex(b => b[0] === L.beard), L.hair]; };
export function unpack(p) {
  if (!Array.isArray(p) || p.length < 1) return null;
  const f = FACES[p[0] | 0]; if (!f) return null;
  return clean({ face: f, tone: p[1] | 0, beard: (BEARDS[p[2] | 0] || BEARDS[0])[0], hair: p[3] | 0 });
}
export const lookKey = L => L ? pack(L).join(".") : "";
// (a face as it comes, with nothing changed)
export const natural = face => clean({ face });

// ---- colour
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const hexLin = h => { const n = parseInt(h.slice(1), 16); return [lin(n >> 16 & 255), lin(n >> 8 & 255), lin(n & 255)]; };
const toByte = v => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
// (the face's skin as it shows, in linear colour: chosen tone, or its own times the cast's)
function shown(L) {
  if (L.tone >= 0) return hexLin(TONES[L.tone]);
  const a = FACE_AVG[L.face] || FACE_AVG.soldier; return a.map((c, i) => lin(c) * CAST_SKIN[i]);
}

// ---- where facial hair grows, by the face's own shape (its bind pose: chin ~1.51 m, lips 1.53-1.56, nose tip ~1.585)
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function front(P) {
  // (the face's front at each height, near the middle: hair grows on the face, not inside the mouth or behind)
  const F = new Map();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i); if (Math.abs(x) > 0.01) continue; const k = Math.round(P.getY(i) * 200); F.set(k, Math.max(F.get(k) ?? -9, P.getZ(i))); }
  return y => { const k = Math.round(y * 200); return F.get(k) ?? F.get(k - 1) ?? F.get(k + 1) ?? 0.1; };
}
export function growth(kind, x, y, z, fz) {
  const ax = Math.abs(x), lips = ax < 0.026 && y > 1.528 && y < 1.556 && z > fz(y) - 0.02;
  if (kind === "tash") return lips || ax > 0.034 ? 0 : ss(1.552, 1.557, y) * (1 - ss(1.568, 1.574, y)) * (1 - ss(0.026, 0.034, ax)) * ss(fz(1.56) - 0.03, fz(1.56) - 0.015, z);
  if (kind === "goatee") { if (lips) return 0; const chin = ss(1.49, 1.5, y) * (1 - ss(1.527, 1.533, y)) * (1 - ss(0.018, 0.026, ax)) * ss(-0.01, 0.02, z);
    return Math.max(chin, growth("tash", x, y, z, fz)); }
  if (kind === "chin") { if (lips) return 0;
    // (a strap along the jaw's edge: ear to ear under the chin, a finger wide)
    const r = Math.hypot(x, (z + 0.01) * 0.9), jawY = 1.505 + Math.max(0, 0.07 - r) * 0.2, d = Math.abs(y - jawY);
    return (1 - ss(0.008, 0.016, d)) * ss(1.47, 1.49, y) * ss(-0.05, -0.03, z) * (1 - ss(1.6, 1.62, y)); }
  // full beard and stubble: the jaw, chin, cheeks below the cheekbone, the lip and under the chin, and the sideburns
  if (lips) return 0;
  const cheekTop = 1.572 - ax * 0.12, top = ax > 0.06 ? 1.62 : cheekTop;
  const up = 1 - ss(top - 0.008, top, y), down = ss(1.465, 1.485, y), back = ss(-0.045, -0.025, z);
  // (not on the nose's sides or the eye's hollow: the cheek's upper middle left bare)
  const cheekBare = ax > 0.028 && ax < 0.06 && y > 1.556 ? ss(1.556, 1.566, y) : 0;
  return Math.max(0, up * down * back * (1 - cheekBare));
}

// ---- the face's texture, repainted
function paint(img, P, U, ix, L, fz) {
  const W = 1024, cv = document.createElement("canvas"); cv.width = cv.height = W; const x = cv.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, W, W);
  const D = x.getImageData(0, 0, W, W), d = D.data;
  if (L.tone >= 0) {
    // (the skin in the chosen tone, its own light and shade kept: each point's brightness against the face's own, mostly,
    //  and a little of its own colour — the lips redder, the stubble shadow darker — so it isn't a flat dye)
    const a = (FACE_AVG[L.face] || FACE_AVG.soldier).map(lin), aL = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2], T = hexLin(TONES[L.tone]);
    const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lin(i);
    for (let i = 0; i < d.length; i += 4) {
      const r = LUT[d[i]], g = LUT[d[i + 1]], b = LUT[d[i + 2]], l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / aL;
      const cr = Math.max(0.6, Math.min(1.6, (r / a[0]) / Math.max(1e-3, l))), cg = Math.max(0.6, Math.min(1.6, (g / a[1]) / Math.max(1e-3, l))), cb = Math.max(0.6, Math.min(1.6, (b / a[2]) / Math.max(1e-3, l)));
      const k = Math.min(l, 2.2) / CAST_SKIN[1];
      d[i] = toByte(T[0] * k * (0.75 + 0.25 * cr) / CAST_SKIN[0] * CAST_SKIN[1]); d[i + 1] = toByte(T[1] * k * (0.75 + 0.25 * cg)); d[i + 2] = toByte(T[2] * k * (0.75 + 0.25 * cb) / CAST_SKIN[2] * CAST_SKIN[1]);
    }
    x.putImageData(D, 0, 0);
  }
  if (L.beard !== "none") {
    // where it grows: each triangle of the face filled in the texture with how much grows there
    const M = document.createElement("canvas"); M.width = M.height = W; const m = M.getContext("2d");
    const w = new Float32Array(P.count); for (let i = 0; i < P.count; i++) w[i] = growth(L.beard === "stubble" ? "full" : L.beard, P.getX(i), P.getY(i), P.getZ(i), fz);
    for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2], k = (w[a] + w[b] + w[c]) / 3; if (k < 0.02) continue;
      m.fillStyle = `rgba(255,255,255,${Math.min(1, k * 1.6).toFixed(3)})`; m.beginPath(); m.moveTo(U.getX(a) * W, U.getY(a) * W); m.lineTo(U.getX(b) * W, U.getY(b) * W); m.lineTo(U.getX(c) * W, U.getY(c) * W); m.closePath(); m.fill(); }
    // the hair itself: its colour (as it will show under the face's material), short strokes of light and dark through it
    const H = document.createElement("canvas"); H.width = H.height = W; const h = H.getContext("2d");
    const C = hexLin(BEARD_COLS[L.hair]), cast = L.tone >= 0 ? [1, 1, 1] : CAST_SKIN, col = (f) => `rgb(${toByte(C[0] * f / cast[0])},${toByte(C[1] * f / cast[1])},${toByte(C[2] * f / cast[2])})`;
    const stub = L.beard === "stubble";
    h.fillStyle = col(1); h.fillRect(0, 0, W, W);
    let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    h.lineCap = "round";
    for (let i = 0; i < (stub ? 26000 : 18000); i++) { const px = rnd() * W, py = rnd() * W, an = rnd() * 6.28, len = stub ? 1 + rnd() * 1.5 : 3 + rnd() * 6;
      h.strokeStyle = col(rnd() < 0.5 ? 0.45 + rnd() * 0.3 : 1.2 + rnd() * 0.6); h.lineWidth = stub ? 0.8 : 1 + rnd();
      h.beginPath(); h.moveTo(px, py); h.lineTo(px + Math.cos(an) * len, py + Math.sin(an) * len); h.stroke(); }
    // (stubble: dots of it in the skin's shadow, not a solid patch)
    if (stub) { h.globalCompositeOperation = "destination-in"; h.fillStyle = "rgba(0,0,0,0.7)"; h.fillRect(0, 0, W, W); h.globalCompositeOperation = "source-over"; }
    h.globalCompositeOperation = "destination-in"; h.filter = "blur(1.5px)"; h.drawImage(M, 0, 0); h.filter = "none"; h.globalCompositeOperation = "source-over";
    x.globalAlpha = stub ? 0.85 : 0.97; x.drawImage(H, 0, 0); x.globalAlpha = 1;
    return { cv, w };
  }
  return { cv, w: null };
}

// ---- a soldier dressed in a look: after face.js has fitted the face to him
export function applyLook(model, L) {
  L = clean(L);
  let skin = null; model.traverse(o => { if (o.isMesh && /_head_skin$/.test(o.name)) skin = o; });
  if (skin && !(L.tone < 0 && L.beard === "none")) paintSkin(skin, L);
  neckToMatch(model, skin, L);
}
// the body's skin round the neck, in the colour the face shows where they meet (its own material, so no other man's
// changes): the face's picture read along the bottom of its neck, and the body's own colour taken from its points just
// below there, not the whole body's (they were a shade paler and pinker, and the join showed as a line)
function neckToMatch(model, skin, L) {
  // (the band where they overlap: the body's neck runs up inside the face's, to a top found from its points near the
  //  neck's middle; the join shows a little below that top, where the body's is the wider)
  const v = new THREE.Vector3(), world = (o, i) => { v.fromBufferAttribute(o.geometry.attributes.position, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); return v.applyMatrix4(o.matrixWorld); };
  const bodies = []; model.traverse(o => { if (o.isMesh && o.visible && !/_head_/.test(o.name) && [].concat(o.material).some(m => m && /(^|_)skin$/.test(m.name || "") && !m.userData.lookDone)) bodies.push(o); });
  let band = null;
  if (skin) { let cx = 0, cz = 0, n = 0, lo = Infinity; const hp = skin.geometry.attributes.position;
    for (let i = 0; i < hp.count; i++) lo = Math.min(lo, world(skin, i).y);
    for (let i = 0; i < hp.count; i++) { world(skin, i); if (v.y < lo + 0.08) { cx += v.x; cz += v.z; n++; } }
    if (n) { cx /= n; cz /= n; let top = -Infinity;
      for (const o of bodies) { const C = o.geometry.attributes.color; if (!C) continue; for (let i = 0; i < C.count; i++) { world(o, i); if (Math.hypot(v.x - cx, v.z - cz) < 0.1 && v.y > lo) top = Math.max(top, v.y); } }
      if (top > lo) band = { lo: top - 0.07, hi: top - 0.015, x: cx, z: cz }; } }
  // (and darkened as much as the face's own skin shader darkens it: measured side by side under the same light, the
  //  body's plain material showed the same colour about 1.4 times as bright on screen, twice and more in linear light)
  const edge = band ? edgeTone(skin, band, world) : null, want = edge ? edge.map((c, i) => c * [0.46, 0.43, 0.39][i]) : shown(L);
  for (const o of bodies) {
    const C = o.geometry.attributes.color; let avg = [0.6, 0.45, 0.36];
    if (C) { let r = 0, g = 0, b = 0, n = 0, rn = 0, gn = 0, bn = 0, nn = 0; const step = band ? 1 : Math.max(1, Math.floor(C.count / 4000));
      for (let i = 0; i < C.count; i += step) { r += C.getX(i); g += C.getY(i); b += C.getZ(i); n++;
        if (!band) continue; world(o, i); if (v.y < band.lo || v.y > band.hi || Math.hypot(v.x - band.x, v.z - band.z) > 0.1) continue;
        rn += C.getX(i); gn += C.getY(i); bn += C.getZ(i); nn++; }
      avg = nn > 8 ? [rn / nn, gn / nn, bn / nn] : n ? [r / n, g / n, b / n] : avg; }
    const mats = [].concat(o.material);
    const now = mats.map(m => { if (!m || !/(^|_)skin$/.test(m.name || "") || m.userData.lookDone) return m;
      const c = m.clone(); c.userData = { ...m.userData, lookDone: true };
      c.color.setRGB(want[0] / Math.max(0.02, avg[0]), want[1] / Math.max(0.02, avg[1]), want[2] / Math.max(0.02, avg[2]), THREE.LinearSRGBColorSpace);
      return c; });
    o.material = Array.isArray(o.material) ? now : now[0];
  }
}
// the colour the face's skin shows in that band (linear, its material's colour on it): its picture read at its points
// there; null if the picture can't be read
function edgeTone(skin, band, world) {
  const g = skin.geometry, P = g.attributes.position, U = g.attributes.uv, mat = skin.material, img = mat.map && mat.map.image;
  if (!U || !img || !img.width) return null;
  const N = 128, cv = document.createElement("canvas"); cv.width = cv.height = N; const x = cv.getContext("2d", { willReadFrequently: true });
  try { x.drawImage(img, 0, 0, N, N); } catch (e) { return null; }
  const d = x.getImageData(0, 0, N, N).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < P.count; i++) { const w = world(skin, i); if (w.y < band.lo || w.y > band.hi) continue;
    const u = U.getX(i) - Math.floor(U.getX(i)), t = U.getY(i) - Math.floor(U.getY(i)), vv = mat.map.flipY ? 1 - t : t;
    const k = (Math.min(N - 1, Math.floor(vv * N)) * N + Math.min(N - 1, Math.floor(u * N))) * 4;
    r += lin(d[k]); gg += lin(d[k + 1]); b += lin(d[k + 2]); n++; }
  if (n < 10) return null; const C = mat.color;
  return [r / n * C.r, gg / n * C.g, b / n * C.b];
}
function paintSkin(skin, L) {
  const g = skin.geometry, P = g.attributes.position, U = g.attributes.uv, mat = skin.material;
  if (!U || !g.index || !mat.map || !mat.map.image) return;
  const fz = front(P);
  const { cv, w } = paint(mat.map.image, P, U, g.index.array, L, fz);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = mat.map.flipY; t.anisotropy = 8; t.wrapS = mat.map.wrapS; t.wrapT = mat.map.wrapT;
  const m2 = mat.clone(); m2.map = t; if (L.tone >= 0) m2.color.setRGB(CAST_SKIN[1], CAST_SKIN[1], CAST_SKIN[1]);
  m2.onBeforeCompile = mat.onBeforeCompile; m2.customProgramCacheKey = mat.customProgramCacheKey; skin.material = m2;
  // (a full beard, a goatee or a moustache with some body to it: the skin under it stood out a few millimetres)
  const out = { full: 0.006, goatee: 0.004, tash: 0.003, chin: 0.003 }[L.beard];
  if (out && w) { const g2 = g.clone(), P2 = g2.attributes.position, N = g2.attributes.normal;
    if (N) for (let i = 0; i < P2.count; i++) if (w[i] > 0.05) { const k = out * Math.min(1, w[i] * 1.4); P2.setXYZ(i, P2.getX(i) + N.getX(i) * k, P2.getY(i) + N.getY(i) * k, P2.getZ(i) + N.getZ(i) * k); }
    g2.computeBoundingSphere(); skin.geometry = g2; }
}
