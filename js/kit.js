// PEACEKEEPER — the soldier's kit, built in code to fit the Reckoning rig: a high-cut helmet with an electronic headset
// on its rails, a plate carrier (shaped plates, a cummerbund wrapped round the ribs, MOLLE webbing, open-top magazine
// pouches with the magazines in them, an admin pouch, a tourniquet, a radio with a short antenna and a push-to-talk on
// the strap), an assault pack, a belt, knee pads; and the guns, loaded from CC0 models (models/CREDITS.md).
// Shared by the menu's soldier and the battlefield's, so they wear the same.
import * as THREE from "three";

// ---------------------------------------------------------------------------------------------------- materials
export const M = {};
let nylonN = null;
// the weave of nylon (Cordura) as a normal map: fine over-under threads and a little slub, tiled by the metre
function nylonNormal() {
  if (nylonN) return nylonN;
  const S = 128, h = new Float32Array(S * S), cv = document.createElement("canvas"); cv.width = cv.height = S;
  let s = 99; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const over = ((x >> 1) + (y >> 1)) % 2 === 0;
    h[y * S + x] = (over ? Math.sin((x % 2 + 0.5) / 2 * Math.PI) : Math.sin((y % 2 + 0.5) / 2 * Math.PI)) * 0.8 + R() * 0.35;
  }
  const c = cv.getContext("2d"), img = c.createImageData(S, S), d = img.data, H = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 1.4, dy = (H(x, y + 1) - H(x, y - 1)) * 1.4, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(70, 70); t.anisotropy = 8;
  return (nylonN = t);
}
export function initMats() {
  if (M.poly) return M;
  M.poly = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.6, metalness: 0.05 });
  M.metal = new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 0.38, metalness: 0.75 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.6 });
  M.nylon = new THREE.MeshStandardMaterial({ color: 0x4d5040, roughness: 0.92, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.5, 0.5) });
  M.strap = new THREE.MeshStandardMaterial({ color: 0x2f3127, roughness: 0.9, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.6, 0.6) });
  M.rubber = new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.78 });
  M.coyote = new THREE.MeshStandardMaterial({ color: 0x7a6a4e, roughness: 0.92, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.5, 0.5) });
  M.foam = new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.95 });
  M.buckle = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.45, metalness: 0.05 });
  M.cateye = new THREE.MeshStandardMaterial({ color: 0x8f9a7c, roughness: 0.25, metalness: 0.35, envMapIntensity: 1.6 });
  M.liner = new THREE.MeshStandardMaterial({ color: 0x15140f, roughness: 0.95, side: THREE.BackSide });
  M.tq = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.85, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.6, 0.6) });
  M.red = new THREE.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.7 });
  return M;
}
// the camouflage cloth of the kit: the pattern's map and the nylon's weave
export function camoGear(map) {
  initMats();
  return new THREE.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 0.9, map, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.55, 0.55) });
}

// ---------------------------------------------------------------------------------------------------- shapes
export const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (parent) parent.add(m); return m; };
export const cyl = (r, l, seg = 16, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, l, seg); g.rotateX(Math.PI / 2); return g; };   // along z

// a rounded box made from a subdivided box, so it can be bent and bulged; UVs in metres off its faces (the cloth's
// pattern and weave the same size on every pouch)
export function sbox(w, h, d, r = 0.01, seg = 6) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const nx = Math.max(2, Math.round(w / 0.02)) + seg, ny = Math.max(2, Math.round(h / 0.02)) + seg, nz = Math.max(2, Math.round(d / 0.02)) + seg;
  const g = new THREE.BoxGeometry(w, h, d, nx, ny, nz), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, v = new THREE.Vector3(), c = new THREE.Vector3();
  // (each face's picture laid from its own side, and over the rounded edges unrolled by the arc: chosen point by point
  //  by the nearest side, a triangle on an edge could take two, and the camouflage ran in streaks along every edge)
  const U = (cc, d) => cc + r * Math.asin(Math.max(-1, Math.min(1, d)));
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    v.fromBufferAttribute(p, i); c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const dv = v.clone().sub(c); if (dv.lengthSq() > 1e-12) { dv.normalize(); v.copy(c).addScaledVector(dv, r); n.setXYZ(i, dv.x, dv.y, dv.z); } else dv.set(0, 0, 0);
    p.setXYZ(i, v.x, v.y, v.z);
    if (ax >= ay && ax >= az) uv.setXY(i, U(c.z, dv.z), U(c.y, dv.y)); else if (ay >= az) uv.setXY(i, U(c.x, dv.x), U(c.z, dv.z)); else uv.setXY(i, U(c.x, dv.x), U(c.y, dv.y));
  }
  g.computeVertexNormals(); return g;
}
// bend a geometry round the body: its sides drawn back (k > 0) as a plate curves round the chest
export function bend(g, k, ky = 0) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) ** 2 - ky * p.getY(i) ** 2);
  g.computeVertexNormals(); return g;
}
// swell one face out (a full pack's back, a stuffed pouch)
function bulge(g, amt, w, h, side = -1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (Math.sign(z) !== side) continue;
    const f = Math.max(0, 1 - (2 * p.getX(i) / w) ** 2) * Math.max(0, 1 - (2 * p.getY(i) / h) ** 2); p.setZ(i, z + side * amt * f * Math.min(1, Math.abs(z) / 0.02)); }
  g.computeVertexNormals(); return g;
}
// a flat strap swept along a curve: `face(p)` says which way its flat side looks; UVs in metres along and across
export function band(points, width, thick, face, segs = 40) {
  const curve = new THREE.CatmullRomCurve3(points), pos = [], nor = [], uvs = [], idx = [];
  const T = new THREE.Vector3(), F = new THREE.Vector3(), W = new THREE.Vector3(), P = new THREE.Vector3();
  let along = 0, prev = null;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; curve.getPointAt(t, P); curve.getTangentAt(t, T);
    F.copy(face(P)).normalize(); W.crossVectors(T, F).normalize(); F.crossVectors(W, T).normalize();
    if (prev) along += P.distanceTo(prev); prev = P.clone();
    for (let k = 0; k < 4; k++) {
      const [a, b] = corners[k]; const q = P.clone().addScaledVector(W, a * width / 2).addScaledVector(F, b * thick / 2);
      for (const nrm of [k % 2 === 0 ? F.clone().multiplyScalar(b) : W.clone().multiplyScalar(a), k % 2 === 0 ? W.clone().multiplyScalar(a) : F.clone().multiplyScalar(b)]) {
        pos.push(q.x, q.y, q.z); nor.push(nrm.x, nrm.y, nrm.z); uvs.push(along, a * width / 2 + b * thick / 2);
      }
    }
  }
  // each corner carries two normals (one per face it borders), so the strap's edges stay crisp
  // (the picture runs across its edges too, by their thickness: with one place on it at both corners of an edge, a
  //  padded strap's thick edge was a smear of camouflage streaks)
  const V = 8;
  for (let i = 0; i < segs; i++) for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) % 4, a = i * V + k * 2 + 1, b = i * V + k2 * 2, c = (i + 1) * V + k2 * 2, d = (i + 1) * V + k * 2 + 1;
    idx.push(a, c, b, a, d, c);
  }
  // (wound so their faces look outward: the other way round every strap showed its far side from inside, a strap's
  //  thickness deeper than it is, and the battle belt, the thickest, sank into the trousers but for its lit edges)
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const shadow = g => { g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return g; };

// MOLLE: rows of webbing an inch wide, an inch and a half apart, tacked down every inch and a half (the tacks the
// small gaps where a strap can go under)
function molle(parent, mat, x0, x1, ys, z, k = 0, nz = 1) {
  for (const y of ys) {
    const n = Math.max(1, Math.round((x1 - x0) / 0.038));
    for (let i = 0; i < n; i++) {
      const xa = x0 + (i + 0.08) * (x1 - x0) / n, xb = x0 + (i + 0.92) * (x1 - x0) / n, xm = (xa + xb) / 2;
      const s = mesh(sbox(xb - xa, 0.024, 0.004, 0.0015, 1), mat, xm, y, z - k * xm * xm + nz * 0.002, parent);
      s.rotation.y = Math.atan(2 * k * xm) * nz;
    }
  }
}

// ---------------------------------------------------------------------------------------------------- helmet & headset
// a high-cut shell in a cloth cover, its rim edged, rails at its sides, the shroud for night eyes at the brow, and an
// electronic headset (domed cups on arms from the rails, foam cushions, a boom mic). `cover` is the cover's material.
// kind: "ach" (the issue helmet: a full cut, down over the ears' tops, plain), "fast" (high cut, rails, the NVG mount),
// "exfil" (a bigger high-cut shell, heavy rails with lights on them, a counterweight pouch at the back)
export function helmet(cover, kind = "fast", face = null) {
  initMats();
  // ("6b47": the Russian helmet, deep and round, under a cloth cover in digital flora with its spare cloth bunched over
  //  the crown and brow, an elastic band round it, no rails and no headset. HC: the high-cut ones, fast and exfil)
  const ACH = kind === "ach", EX = kind === "exfil", RU = kind === "6b47", HC = !ACH && !RU;
  // (the shell deep and roomy, as a real one sits — 1.5-2 cm of pads between it and the head all round, down over the
  //  back of the head — not a cap perched on the crown; DY sets it down to match)
  const g = new THREE.Group(), R0 = 0.128, SC = EX ? [1.11, 1.27, 1.23] : RU ? [1.1, 1.22, 1.19] : [1.08, 1.24, 1.2], DY = RU ? -0.022 : -0.024;
  // the cut: the height of the shell's edge (in the shell's own units, before SC) by the angle round from the brow (0) to
  // the back (π). The issue helmet's runs nearly level, just over the ears' tops, and comes down over the nape; a high
  // cut's sweeps up from the brow to leave the ears clear under a straight-topped cutout, and down again behind them;
  // the Russian one's comes down lower than either, over the top of the ears and well down the back of the head
  const ss = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const CUT = ACH ? { f: 0.012, e: 0.017, b: -0.03, w0: 0.5, w1: 1.1, w2: 1.85, w3: 2.6 } : RU ? { f: 0.01, e: 0.0, b: -0.042, w0: 0.6, w1: 1.25, w2: 2.0, w3: 2.7 }
    : { f: 0.013, e: EX ? 0.07 : 0.064, b: EX ? -0.01 : -0.016, w0: 0.62, w1: 1.12, w2: 1.98, w3: 2.48 };
  const cut = th => { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))); return CUT.f + (CUT.e - CUT.f) * ss(CUT.w0, CUT.w1, a) - (CUT.e - CUT.b) * ss(CUT.w2, CUT.w3, a); };
  // (the edge turned out a little, a lip all round: the issue helmet's more, as its brow and nape flare)
  const FL = ACH ? 0.05 : RU ? 0.035 : 0.026, flare = (y, l) => 1 + FL * Math.max(0, 1 - (y - l) / 0.016);
  const shell = new THREE.SphereGeometry(R0, 72, 36, 0, Math.PI * 2, 0, Math.PI * 0.62), p = shell.attributes.position;
  // (the edge brought up to the cut line and drawn in onto the dome there, then the lip turned out)
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const th = Math.atan2(x, z), l = cut(th);
    if (y < l) { const r = Math.hypot(x, z), rr = Math.sqrt(Math.max(0, R0 * R0 - l * l)); if (r > 1e-6) { x = x / r * rr; z = z / r * rr; } y = l; }
    const f = flare(y, l); p.setXYZ(i, x * f, y, z * f); }
  shell.computeVertexNormals();
  // a point on the shell's outside at angle th and height y (its own units), pushed `out` along its normal there
  const surf = (th, y, out = 0) => { const r = Math.sqrt(Math.max(0, R0 * R0 - y * y)) * flare(y, cut(th));
    const n = new THREE.Vector3(Math.sin(th) * r / SC[0], y / SC[1], Math.cos(th) * r / SC[2]).normalize();
    return { p: new THREE.Vector3(Math.sin(th) * r * SC[0], DY + y * SC[1], Math.cos(th) * r * SC[2]).addScaledVector(n, out), n }; };
  const normalAt = P => new THREE.Vector3(P.x / (SC[0] * SC[0]), (P.y - DY) / (SC[1] * SC[1]), P.z / (SC[2] * SC[2])).normalize();
  // the cover: its weave, and its seams from the edge to the crown (four panels, sewn where they meet)
  if (!cover.normalMap) { cover.normalMap = nylonNormal(); cover.normalScale = new THREE.Vector2(0.5, 0.5); cover.needsUpdate = true; }
  // (the cloth's pattern laid on square: round the dome is three and a half times the way up it, so the picture's
  //  repeated that much more round, or a digital pattern comes out as long stripes)
  if (cover.map && !cover.userData.squared) { cover.map = cover.map.clone(); cover.map.repeat.set(cover.map.repeat.x * 3.4, cover.map.repeat.y); cover.map.needsUpdate = true; cover.userData.squared = true; }
  const sh = mesh(shell, cover, 0, DY, 0, g); sh.scale.set(...SC);
  const liner = mesh(shell, M.liner, 0, DY, 0, g); liner.scale.set(SC[0] * 0.935, SC[1] * 0.935, SC[2] * 0.935);
  // (a point on the shell, for the parts on it: where the old, smaller shell had it, moved out with the new one)
  const on = (x, y, z) => [x * SC[0], DY + y * SC[1] / 0.95, z * SC[2] / 1.16];
  // the rubber edge trim: a tube along the cut itself (so it lies on the edge and can't stand off it), as thick as the
  //  shell and its liner together and set in between them, so the edge shows the shell a centimetre thick, not a lip
  { const edge = []; for (let j = 0; j < 180; j++) { const th = j / 180 * Math.PI * 2 - Math.PI; edge.push(surf(th, cut(th), -0.0042).p.add(new THREE.Vector3(0, -0.0016, 0))); }
    const trim = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 360, 0.0062, 8, true), M.rubber, 0, 0, 0, g); trim.name = "helmet_trim"; }
  for (let k = 0; k < 4; k++) { const th = Math.PI / 4 + k * Math.PI / 2, pts = [];
    for (let i = 0; i <= 10; i++) { const y = cut(th) + 0.006 + (R0 * 0.93 - cut(th) - 0.006) * i / 10; pts.push(surf(th, y, 0.0006).p); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0017, 5), cover, 0, 0, 0, g); }
  // (the issue helmet's band: elastic webbing round the cover, and the two cat's-eye strips on its back that glow in a
  //  torch's light; the Russian one's band lower and wider)
  if (ACH || RU) { const pts = []; for (let j = 0; j < 120; j++) { const th = j / 120 * Math.PI * 2 - Math.PI; pts.push(surf(th, cut(th) + (RU ? 0.024 : 0.032), RU ? 0.0035 : 0.0018).p); }
    mesh(band([...pts, pts[0]], RU ? 0.026 : 0.021, 0.0028, normalAt, 240), M.strap, 0, 0, 0, g);
    if (ACH) for (const s of [-1, 1]) { const q = surf(Math.PI - s * 0.32, cut(Math.PI - s * 0.32) + 0.032, 0.0036), e = mesh(new THREE.BoxGeometry(0.026, 0.009, 0.0012), M.cateye, q.p.x, q.p.y, q.p.z, g); e.lookAt(q.p.clone().add(q.n)); } }
  // ARC rails, following the shell's side (none on the issue helmet; long and heavy on the Exfil, a light on each)
  // (curved, along the shell just over the cutout's top, from in front of the ear to behind it; slots across them)
  const RY = CUT.e + 0.013, RA = [Math.PI / 2 - 0.46, Math.PI / 2 + 0.52];
  if (HC) for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) pts.push(surf(s * (RA[0] + (RA[1] - RA[0]) * i / 8), RY, EX ? 0.0065 : 0.0055).p);
    mesh(band(pts, EX ? 0.026 : 0.022, EX ? 0.013 : 0.011, normalAt, 24), M.poly, 0, 0, 0, g);
    for (let i = 0; i < (EX ? 8 : 6); i++) { const q = surf(s * (RA[0] + 0.07 + (RA[1] - RA[0] - 0.14) * i / ((EX ? 8 : 6) - 1)), RY, EX ? 0.0128 : 0.0112), n = mesh(new THREE.BoxGeometry(0.005, EX ? 0.02 : 0.017, 0.0016), M.rubber, q.p.x, q.p.y, q.p.z, g); n.lookAt(q.p.clone().add(q.n)); }
    if (EX) { const q = surf(s * (RA[0] + 0.12), RY, 0.024), l = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 14), M.poly, q.p.x, q.p.y, q.p.z, g); l.rotation.x = Math.PI / 2;
      mesh(new THREE.CircleGeometry(0.009, 14), M.glass, q.p.x, q.p.y, q.p.z + 0.0352, g); } }
  // (the Exfil's counterweight: a pouch of lead shot on the back, for the NVGs' weight in front)
  if (EX) mesh(sbox(0.075, 0.05, 0.03, 0.01, 2), M.coyote, ...on(0, 0.045, -0.135), g).rotation.x = 0.5;
  // the NVG shroud and its bungees to the back (none on the Russian one)
  // (sat on the shell's front: the shell's surface found at that height, and the shroud tipped back to lie along it)
  const front = yy => { const u = (yy - DY) / SC[1]; return Math.sqrt(Math.max(0, R0 * R0 - u * u)) * SC[2]; };
  const fy = on(0, 0.07, 0)[1], fz = front(fy), slope = Math.atan2(front(fy - 0.01) - front(fy + 0.01), 0.02);
  if (!RU) { const shroud = mesh(sbox(0.055, 0.038, 0.016, 0.006, 2), M.poly, 0, fy, fz + 0.006, g); shroud.rotation.x = -slope;
    mesh(sbox(0.022, 0.012, 0.006, 0.003, 1), M.metal, 0, fy - 0.002, fz + 0.016, g).rotation.x = -slope;
  }
  // loop velcro on the crown and back, and a strobe (not on the issue helmet)
  if (HC) { const vel = mesh(sbox(0.075, 0.004, 0.06, 0.0018, 1), M.coyote, ...on(0, 0.12, -0.01), g); vel.rotation.x = 0.08;
    // (the battery box and its light on the back: set on the shell, facing out, not standing off it)
    if (!EX) { const q = surf(Math.PI, 0.079, 0.0085), bx = mesh(sbox(0.03, 0.022, 0.018, 0.006, 1), M.poly, q.p.x, q.p.y, q.p.z, g); bx.lookAt(q.p.clone().add(q.n));
      const e = surf(Math.PI, 0.084, 0.0175).p; mesh(new THREE.SphereGeometry(0.006, 8, 6), M.glass, e.x, e.y, e.z, g); } }
  // ---- the headset (its own group, set down to the ears of the new face; the Russian helmet has none, only its straps)
  const hs = new THREE.Group(); hs.position.y = 0.05; g.add(hs);
  if (!RU) {
  // a military electronic headset, worn under the helmet: two big olive cups (a dome turned on a lathe, oval, its face
  // flat with a raised plate, a rubber gasket and a foam cushion at its rim, the volume knobs on top and a hearing mic on
  // the front), and a padded band from cup to cup over the top of his head, under the shell. Each cup around the ear,
  // not on it: centred on the ear (measured on the head: 7.7 cm tall), its cushion against the side of the head
  const EAR = { x: 0.094, y: -0.077, z: -0.022 }, SY = 1.6, SZ = 1.2;
  const hsM = new THREE.MeshStandardMaterial({ color: 0x4a4f3c, roughness: 0.55, metalness: 0 });
  const dome = new THREE.LatheGeometry([[0.04, -0.004], [0.043, 0.004], [0.043, 0.024], [0.04, 0.034], [0.03, 0.04], [0.0001, 0.041]].map(([r, y]) => new THREE.Vector2(r, y)), 32);
  const cushion = new THREE.TorusGeometry(0.036, 0.0075, 10, 32);
  for (const s of [-1, 1]) {
    const cup = new THREE.Group(); cup.position.set(s * EAR.x, EAR.y, EAR.z); cup.rotation.z = -s * Math.PI / 2; cup.scale.set(SY, 1, SZ); hs.add(cup);
    // (the lathe's axis is its y: turned to point out from the ear)
    mesh(dome, hsM, 0, 0.004, 0, cup);
    mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.006, 32), M.rubber, 0, 0.004, 0, cup);
    mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.005, 24), hsM, 0, 0.045, 0, cup);
    const cu = mesh(cushion, M.foam, 0, 0.0, 0, cup); cu.rotation.x = Math.PI / 2;
    // (and the cavity dark, so the ear inside it is never seen)
    const cav = mesh(new THREE.CircleGeometry(0.031, 24), M.foam, 0, 0.002, 0, cup); cav.rotation.x = -Math.PI / 2;
    for (const k of [-1, 1]) mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 12), M.rubber, k * 0.012, 0.032, 0.03, cup).rotation.x = 0.6;
    mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10), M.metal, 0, 0.036, 0.034, cup).rotation.x = Math.PI / 2;
  }
  // the band: padded, from the top of one cup up the side of his head, over the crown and down to the other, under the
  //  helmet (only the bit between the cups and the shell's edge ever shows)
  { const P = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * Math.PI, c = Math.cos(t), sn = Math.sin(t);
      P.push(new THREE.Vector3(c * (0.097 - 0.012 * sn), -0.018 + sn * 0.09, -0.024)); }
    mesh(band(P, 0.026, 0.006, Q => new THREE.Vector3(Q.x, Q.y + 0.03, 0), 40), M.rubber, 0, 0, 0, hs);
    for (const s of [-1, 1]) mesh(sbox(0.012, 0.016, 0.03, 0.003, 1), hsM, s * 0.099, -0.012, -0.024, hs); }
  // the boom mic from his right cup round to the corner of his mouth, its windscreen on the end
  // (it comes out of a swivel on the cup's lower front edge, so it's fixed to the headset and doesn't hang in the air)
  const boom = [new THREE.Vector3(-0.124, -0.123, 0.012), new THREE.Vector3(-0.13, -0.15, 0.06), new THREE.Vector3(-0.085, -0.172, 0.117), new THREE.Vector3(-0.042, -0.176, 0.134)];
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(boom), 20, 0.0032, 6), M.poly, 0, 0, 0, hs);
  mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 14), M.rubber, -0.119, -0.123, 0.012, hs).rotation.z = Math.PI / 2;
  const ws = mesh(new THREE.CapsuleGeometry(0.0085, 0.016, 4, 10), M.foam, -0.04, -0.176, 0.135, hs); ws.rotation.z = Math.PI / 2 - 0.3;
  // a down cable from the left cup, to the radio's lead at the collar
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.13, -0.13, -0.03), new THREE.Vector3(0.115, -0.19, -0.045), new THREE.Vector3(0.09, -0.24, -0.055)]), 10, 0.003, 5), M.rubber, 0, 0, 0, hs);
  }
  chinStrap(hs, face);
  return shadow(g);
}

// the chin strap: flat webbing from inside the helmet's rim, down in front of the cup, along the jaw to a buckle under
// the chin. Given his face (faceUnder) each point is set just off his own skin, so it lies on him: never hanging in the
// air or through his cheek, whichever face he has. Without one, on a face of the usual size
// (x, y, z in the headset's frame, for his left side; then which way is out from the skin there)
const CHIN = [[0.09, -0.03, 0.045, 1], [0.09, -0.075, 0.046, 1], [0.088, -0.115, 0.048, 1], [0.076, -0.15, 0.052, 1], [0.064, -0.178, 0.056, 1],
  [0.05, -0.197, 0.06, 2], [0.028, -0.211, 0.067, 3], [0, -0.217, 0.071, 3]];
const CHIN_OUT = [null, [1, 0, 0.15], [0.6, -0.8, 0.1], [0.12, -1, 0.12]];
function chinStrap(hs, face) {
  const ends = [];
  for (const s of [-1, 1]) {
    const pts = CHIN.map(([x, y, z, k]) => {
      const P = new THREE.Vector3(s * x, y, z), o = CHIN_OUT[k], n = new THREE.Vector3(s * o[0], o[1], o[2]).normalize();
      if (!face) return P;
      // (the skin nearest this point's line out: the furthest out of it along the line, and the strap just past that)
      let far = -1, q = new THREE.Vector3();
      for (const f of face) { q.subVectors(f, P); const t = q.dot(n); if (t < -0.04 || t > 0.04) continue; if (q.addScaledVector(n, -t).lengthSq() < 0.0001) far = Math.max(far, t); }
      return far > -1 ? P.addScaledVector(n, far + 0.0045) : P;
    });
    // (its top: straight up from the first point into the helmet, past the rim to the liner)
    pts.unshift(pts[0].clone().add(new THREE.Vector3(s * 0.004, 0.045, 0)));
    mesh(band(pts, 0.014, 0.003, P => new THREE.Vector3(P.x, Math.min(0, P.y + 0.15), 0), 24), M.strap, 0, 0, 0, hs);
    ends.push(pts[pts.length - 1]);
  }
  const c = ends[0].clone().add(ends[1]).multiplyScalar(0.5);
  mesh(sbox(0.02, 0.007, 0.014, 0.003, 1), M.buckle, c.x, c.y - 0.003, c.z, hs);
}
// his face, for the chin strap: the skin of the head on `model`, as it is under a helmet worn on `bone` at `at`, turned
// `rot`, scaled `s` (wear()'s numbers), in the helmet's headset frame; only round the jaw. null if there's no head
export function faceUnder(model, bone, at, rot, s) {
  if (!bone) return null; bone.updateWorldMatrix(true, false);
  const m = new THREE.Matrix4().compose(bone.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...at)), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(s, s, s)).invert();
  const pts = [], v = new THREE.Vector3();
  // (a balaclava under the helmet counted as his face, so the strap goes over the knit, not under it)
  model.traverse(o => { if (!o.isSkinnedMesh || !/_head_skin$|^wrap_cloth$/.test(o.name)) return; const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(m); v.y -= 0.05;
      if (v.y < 0.0 && v.y > -0.26 && v.z > 0.01 && Math.abs(v.x) < 0.12) pts.push(v.clone()); } });
  return pts.length > 50 ? pts : null;
}

// ---------------------------------------------------------------------------------------------------- plate carrier
// In the carrier's own frame, as worn: its front plate at z 0, its back plate at z -0.27, the chest's middle between.
// `cam` is the camouflage gear material; `mag` an optional magazine mesh (from the M4's model) to fill the pouches.
const ZC = -0.135;
function sapi(w, h, cx = 0.055, cy = 0.065) {
  const s = new THREE.Shape(), r = 0.012;
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - cy); s.quadraticCurveTo(w / 2, h / 2 - cy + 0.01, w / 2 - 0.008, h / 2 - cy + 0.016);
  s.lineTo(w / 2 - cx + 0.004, h / 2 - 0.006); s.quadraticCurveTo(w / 2 - cx, h / 2, w / 2 - cx - 0.012, h / 2);
  s.lineTo(-w / 2 + cx + 0.012, h / 2); s.quadraticCurveTo(-w / 2 + cx, h / 2, -w / 2 + cx - 0.004, h / 2 - 0.006);
  s.lineTo(-w / 2 + 0.008, h / 2 - cy + 0.016); s.quadraticCurveTo(-w / 2, h / 2 - cy + 0.01, -w / 2, h / 2 - cy);
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}
function plateBag(w, h, d) {
  const bev = 0.012, g = new THREE.ExtrudeGeometry(sapi(w, h), { depth: d - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: 0.01, bevelSegments: 4, curveSegments: 8, steps: 1 });
  g.translate(0, 0, -(d - 2 * bev) / 2);
  // (the faces subdivided so they bend: a plate isn't flat, it curves round the chest)
  const t = g.toNonIndexed ? g : g; return t;
}
function curved(g, k) { // ExtrudeGeometry's faces are big: tessellate by re-sampling into a subdivided copy, then bend
  const tess = subdivide(g, 0.02); return bend(tess, k);
}
// split long triangles until no edge is longer than `max` (so a bend follows through flat faces)
function subdivide(geo, max) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), P = g.attributes.position, U = g.attributes.uv;
  let tris = [];
  for (let i = 0; i < P.count; i += 3) tris.push([0, 1, 2].map(k => ({ p: new THREE.Vector3().fromBufferAttribute(P, i + k), u: U ? new THREE.Vector2().fromBufferAttribute(U, i + k) : new THREE.Vector2() })));
  const mid = (a, b) => ({ p: a.p.clone().lerp(b.p, 0.5), u: a.u.clone().lerp(b.u, 0.5) });
  for (let pass = 0; pass < 8; pass++) {
    const out = []; let split = false;
    for (const t of tris) {
      const e = [t[0].p.distanceTo(t[1].p), t[1].p.distanceTo(t[2].p), t[2].p.distanceTo(t[0].p)], m = Math.max(...e);
      if (m <= max) { out.push(t); continue; }
      split = true; const k = e.indexOf(m), a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], ab = mid(a, b);
      out.push([a, ab, c], [ab, b, c]);
    }
    tris = out; if (!split) break;
  }
  const pos = [], uv = []; for (const t of tris) for (const v of t) { pos.push(v.p.x, v.p.y, v.p.z); uv.push(v.u.x, v.u.y); }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  o.computeVertexNormals(); return o;
}

// kind: "rig" (a chest rig: the pouches on a panel and straps, no plates), "plate3" (the plate carrier), "plate4" (heavier
// plates, with side plates on the cummerbund, a flap down over the belly and pads over the shoulders)
// a head wrap, in place of a helmet: a hood over the crown and down the back of the neck, the cloth drawn across the face
// below the eyes (an eye slit between), gathered at the neck. look: a colour (a scarf or a balaclava), or "shemagh_bw" /
// "shemagh_rw", the woven chequered scarf, its tail hung down the back. Worn as the helmet is (wear(..., "head"))
const WRAPS = {};
function shemaghMap(col) {
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  c.fillStyle = "#d6cfbd"; c.fillRect(0, 0, S, S); c.fillStyle = col; c.globalAlpha = 0.85;
  // (the woven lattice: fine lines both ways, each crossing a little woven diamond, the squares between them with a
  //  dot; then the cotton's grain and a little dirt over it)
  // (on the diagonal, as it's woven: lines both ways at 45 degrees, tiling seamlessly as the tile is whole squares)
  const P = 16; c.strokeStyle = col; c.lineWidth = 1.6;
  for (let k = -S; k <= 2 * S; k += P) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + S, S); c.stroke(); c.beginPath(); c.moveTo(k, 0); c.lineTo(k - S, S); c.stroke(); }
  // (a small woven knot at each crossing, a dot in each diamond)
  for (let y = 0; y < S; y += P / 2) for (let x = ((y / (P / 2)) % 2) * (P / 2); x < S; x += P) { c.fillRect(x - 1.5, y - 1.5, 3, 3); }
  for (let y = P / 2; y < S; y += P) for (let x = 0; x < S; x += P) c.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
  c.globalAlpha = 1;
  const img = c.getImageData(0, 0, S, S), d = img.data; let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < d.length; k += 4) { const n = (R() - 0.5) * 18 + ((k >> 2) % S % 2 ? -4 : 0); d[k] += n; d[k + 1] += n; d[k + 2] += n - 2; }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function wrapMat(look) {
  const SH = typeof look === "string" && look.startsWith("shemagh");
  return WRAPS[look] || (WRAPS[look] = new THREE.MeshStandardMaterial({ name: "wrap", color: SH ? 0xffffff : look, map: SH ? shemaghMap(look === "shemagh_rw" ? "#8e2a24" : "#1c1c1e") : null,
    roughness: 0.96, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.4, 0.4) }));
}
// the wrap itself, cut from the man's own head: its skin from the neck up, stood off a few millimetres along the
// surface (a shemagh's thicker, in heavier folds) and the eye band left open, skinned to the same bones, so it fits his
// face and moves with it. src: the head's "_head_skin" mesh
export function wrapSkin(src, look) {
  const SH = typeof look === "string" && look.startsWith("shemagh");
  const g = src.geometry.clone(); g.morphAttributes = {}; g.morphTargetsRelative = false;
  const p = g.attributes.position, n = g.attributes.normal, T = SH ? 0.0085 : 0.005, NECK = 1.345;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < NECK - 0.03) continue;
    const a = Math.atan2(x, z), fold = (Math.sin(a * 9 + y * 40) * 0.5 + Math.sin(a * 23 - y * 70) * 0.25 + 0.4) * (SH ? 0.0045 : 0.0012) * (z < 0 ? 1.5 : 1);
    const k = T + fold; let nx = x + n.getX(i) * k, nz = z + n.getZ(i) * k;
    // (a shemagh hangs from the bridge of the nose to the chin, not into the face: below the nose the front drawn out to
    //  that line, less so toward the cheeks)
    if (SH && y < 1.6 && z > 0) { const w = Math.max(0, 1 - Math.pow(Math.abs(x) / 0.075, 2)), line = 0.128 - (1.6 - y) * 0.18; if (nz < line) nz += (line - nz) * w; }
    p.setXYZ(i, nx, y + n.getY(i) * k, nz); }
  // (the triangles kept: the neck up, less the slit the eyes look out of)
  const src_i = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i), keep = [];
  // (the slit a rounded oblong across both eyes: a superellipse, so its corners round off)
  const E = SH ? { y: 1.63, h: 0.03, x: 0.08 } : { y: 1.629, h: 0.0215, x: 0.071 };
  for (let t = 0; t < src_i.length; t += 3) { const a = src_i[t], b = src_i[t + 1], c = src_i[t + 2];
    if (p.getY(a) < NECK || p.getY(b) < NECK || p.getY(c) < NECK) continue;
    const cy = (p.getY(a) + p.getY(b) + p.getY(c)) / 3, cz = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, cx = (p.getX(a) + p.getX(b) + p.getX(c)) / 3;
    if (cz > 0.035 && Math.pow(Math.abs(cx) / E.x, 4) + Math.pow(Math.abs(cy - E.y) / E.h, 4) < 1) continue;
    keep.push(a, b, c); }
  // (its own UVs, wound round the head and up it, so the weave keeps one size all over: about 2 cm a square)
  const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (Math.atan2(p.getX(i), p.getZ(i)) / (Math.PI * 2) + 0.5) * 2; uv[i * 2 + 1] = p.getY(i) * 3.6; }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(keep); g.computeVertexNormals();
  const m = new THREE.SkinnedMesh(g, wrapMat(look)); m.name = "wrap_cloth";
  m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale);
  m.bind(src.skeleton, src.bindMatrix); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  return m;
}
// what hangs off it, worn on the head bone as a helmet is: a shemagh's knot at the back and its tail down between the
// shoulders (a balaclava has nothing)
export function headWrap(look = 0x2a2b2c) {
  initMats();
  const SH = typeof look === "string" && look.startsWith("shemagh"), g = new THREE.Group(); if (!SH) return g;
  const mat = wrapMat(look), R0 = 0.121 * 1.15, DY = -0.03;
  const tail = new THREE.PlaneGeometry(0.15, 0.24, 6, 12), q = tail.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), v = (0.12 - y) / 0.24; q.setZ(i, -v * v * 0.06 + Math.sin(x * 40 + y * 18) * 0.005); q.setX(i, x * (1 - v * 0.35)); }
  tail.computeVertexNormals();
  const tm = mat.userData.two || (mat.userData.two = Object.assign(mat.clone(), { side: THREE.DoubleSide }));
  mesh(tail, tm, 0, DY - 0.2, -R0 - 0.012, g);
  mesh(new THREE.SphereGeometry(0.028, 12, 8), mat, 0, DY - 0.05, -R0 - 0.004, g).scale.set(1.3, 0.8, 0.7);
  return g;
}
export function carrier(cam, mag, kind = "plate3") {
  initMats();
  const g = new THREE.Group(), K = 1.3, RIG = kind === "rig", P4 = kind === "plate4";
  if (RIG) {
    // the panel behind the pouches, its straps over the shoulders and crossed on the back, a strap round the ribs
    mesh(bend(sbox(0.3, 0.17, 0.016, 0.008, 2), K), cam, 0, -0.07, 0.022, g);
    for (const s of [-1, 1]) {
      mesh(band([new THREE.Vector3(s * 0.12, 0.01, 0.02), new THREE.Vector3(s * 0.1, 0.17, 0.006), new THREE.Vector3(s * 0.102, 0.232, -0.12), new THREE.Vector3(s * 0.04, 0.12, -0.27), new THREE.Vector3(-s * 0.1, -0.12, -0.255)], 0.035, 0.006, P => new THREE.Vector3(0, P.y - 0.05, P.z - ZC), 40), M.strap, 0, 0, 0, g);
      const pts = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; pts.push(new THREE.Vector3(s * Math.cos(a) * 0.162, -0.13, ZC - Math.sin(a) * 0.137)); }
      mesh(band(pts.reverse(), 0.03, 0.005, P => new THREE.Vector3(P.x, 0, (P.z - ZC) * 1.1), 24), M.strap, 0, 0, 0, g);
    }
  } else {
  // front and back plate bags, shaped as the plates are (shoulders cut away), curved round the chest
  mesh(curved(plateBag(0.29, 0.33, P4 ? 0.058 : 0.048), K), cam, 0, 0, 0, g);
  const back = mesh(curved(plateBag(0.3, 0.355, P4 ? 0.054 : 0.044), -K), cam, 0, 0.005, -0.27, g); back.rotation.y = Math.PI;
  // (the bag's sewn edge: a darker binding round its border)
  // the cummerbund: wrapped round the ribs from the front plate's sides to the back's, in camouflage, with webbing
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; pts.push(new THREE.Vector3(s * Math.cos(a) * 0.168, -0.075, ZC - Math.sin(a) * 0.142)); }
    const cb = mesh(band(pts.reverse(), 0.16, 0.014, P => new THREE.Vector3(P.x, 0, (P.z - ZC) * 1.1), 32), cam, 0, 0, 0, g);
    void cb;
    // webbing rows on it
    for (const y of [-0.035, -0.073, -0.111]) {
      const w = []; for (let i = 1; i <= 7; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; w.push(new THREE.Vector3(s * Math.cos(a) * 0.1765, y, ZC - Math.sin(a) * 0.1505)); }
      mesh(band(w, 0.024, 0.004, P => new THREE.Vector3(P.x, 0, (P.z - ZC) * 1.1), 24), cam, 0, 0, 0, g);
    }
  }
  // shoulder straps: flat, padded, over the top from plate to plate, their quick-release buckles at the front
  for (const s of [-1, 1]) {
    const pts = [new THREE.Vector3(s * 0.098, 0.15, 0.012), new THREE.Vector3(s * 0.1, 0.205, -0.03), new THREE.Vector3(s * 0.102, 0.232, -0.12), new THREE.Vector3(s * 0.1, 0.212, -0.22), new THREE.Vector3(s * 0.098, 0.16, -0.278)];
    mesh(band(pts, 0.058, 0.014, P => new THREE.Vector3(0, P.y - 0.05, P.z - ZC), 30), cam, 0, 0, 0, g);
    mesh(sbox(0.034, 0.026, 0.01, 0.004, 1), M.buckle, s * 0.098, 0.168, 0.012, g).rotation.x = -0.6;
  }
  // (heavier: a side plate in its pouch on each side of the cummerbund, a groin-and-belly flap, shoulder pads)
  if (P4) for (const s of [-1, 1]) {
    const sp = mesh(sbox(0.03, 0.15, 0.15, 0.01, 2), cam, s * 0.178, -0.075, ZC - 0.01, g); void sp;
    const pad = mesh(bend(sbox(0.1, 0.012, 0.13, 0.006, 2), 6), cam, s * 0.13, 0.19, -0.11, g); pad.rotation.z = -s * 0.55;
  }
  if (P4) { const fl = mesh(bend(sbox(0.2, 0.12, 0.022, 0.01, 2), K), cam, 0, -0.21, 0.032, g); fl.rotation.x = -0.12; }
  // a drag handle at the top of the back
  mesh(band([new THREE.Vector3(-0.04, 0.17, -0.292), new THREE.Vector3(-0.03, 0.2, -0.302), new THREE.Vector3(0.03, 0.2, -0.302), new THREE.Vector3(0.04, 0.17, -0.292)], 0.03, 0.008, () => new THREE.Vector3(0, 0, -1), 12), M.strap, 0, 0, 0, g);
  // MOLLE on the front below the pouches (where it shows at the sides) and on the back
  molle(g, cam, -0.13, 0.13, [-0.145], 0.026, K);
  molle(g, cam, -0.13, 0.13, [-0.12, -0.08, -0.04, 0.0, 0.04], -0.294, -K, -1);
  }
  // three open-top rifle magazine pouches, the magazines standing in them with their pull tabs
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.083, z = 0.048 - K * x * x, pg = new THREE.Group(); pg.position.set(x, -0.08, z); pg.rotation.y = Math.atan(-2 * K * x) * -1; g.add(pg);
    mesh(bulge(sbox(0.078, 0.112, 0.044, 0.011, 2), 0.004, 0.078, 0.112, 1), cam, 0, 0, 0, pg);
    // the bungee across the top, and its tab
    mesh(sbox(0.08, 0.006, 0.046, 0.003, 1), M.rubber, 0, 0.05, 0, pg);
    mesh(sbox(0.014, 0.022, 0.004, 0.002, 1), M.strap, 0, 0.058, 0.024, pg);
    // the magazine's top above the pouch, its base plate with a loop
    if (mag) { const m = mag.clone(); m.position.set(0, 0.03, 0); pg.add(m); }
    else { mesh(sbox(0.026, 0.05, 0.064, 0.004, 1), M.poly, 0, 0.062, 0, pg).rotation.y = Math.PI / 2;   // (base plate up, as carried)
      mesh(band([new THREE.Vector3(-0.018, 0.085, 0), new THREE.Vector3(-0.012, 0.1, 0), new THREE.Vector3(0.012, 0.1, 0), new THREE.Vector3(0.018, 0.085, 0)], 0.012, 0.003, () => new THREE.Vector3(0, 1, 0), 8), M.poly, 0, 0, 0, pg); }
  }
  // the admin pouch above them, with a name tape and a patch
  mesh(bend(sbox(0.22, 0.072, 0.026, 0.01, 2), K * 1.1), cam, 0, 0.055, 0.035, g);
  mesh(bend(sbox(0.19, 0.0035, 0.004, 0.0015, 1), K * 1.1), M.rubber, 0, 0.078, 0.049, g);   // (its zip)
  mesh(sbox(0.075, 0.042, 0.004, 0.002, 1), M.coyote, 0.05, 0.05, 0.05, g);
  mesh(sbox(0.06, 0.018, 0.004, 0.002, 1), M.strap, -0.065, 0.06, 0.049, g);
  // a tourniquet on the right shoulder strap, its red tab, and the radio's push-to-talk on the left
  const tq = new THREE.Group(); tq.position.set(-0.1, 0.19, -0.012); tq.rotation.x = -0.55; g.add(tq);
  mesh(sbox(0.04, 0.085, 0.032, 0.012, 2), M.tq, 0, 0, 0, tq); mesh(sbox(0.042, 0.012, 0.034, 0.004, 1), M.red, 0, 0.03, 0, tq);
  const ptt = new THREE.Group(); ptt.position.set(0.1, 0.19, -0.012); ptt.rotation.x = -0.55; g.add(ptt);
  mesh(sbox(0.034, 0.05, 0.022, 0.008, 2), M.poly, 0, 0, 0, ptt); mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 14), M.rubber, 0, 0, 0.013, ptt).rotation.x = Math.PI / 2;
  // ---- the radio: in its pouch on the left of the back, upright, a short stubby antenna (not a whip)
  const rad = radio(cam); rad.position.set(0.168, -0.035, -0.232); rad.rotation.y = 0.55; g.add(rad);
  // its lead from the radio up over the shoulder to the push-to-talk
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.18, 0.06, -0.235), new THREE.Vector3(0.15, 0.17, -0.25), new THREE.Vector3(0.13, 0.24, -0.16), new THREE.Vector3(0.115, 0.235, -0.06), new THREE.Vector3(0.1, 0.205, -0.012)]), 30, 0.0035, 6), M.rubber, 0, 0, 0, g);
  return shadow(g);
}

// a handheld tactical radio: a black body with its keypad face, two knobs and a short antenna on top, in a pouch
export function radio(cam) {
  initMats();
  const g = new THREE.Group();
  // (in the pouch: x is out from the body, z across)
  mesh(sbox(0.042, 0.12, 0.07, 0.01, 2), cam, 0, 0, 0, g);
  mesh(sbox(0.044, 0.008, 0.072, 0.003, 1), M.rubber, 0, 0.058, 0, g);
  const body = mesh(sbox(0.036, 0.07, 0.06, 0.006, 2), M.poly, 0, 0.085, 0, g); void body;
  // its face: a small dark screen and the keys, toward the outside
  mesh(new THREE.BoxGeometry(0.002, 0.018, 0.03), M.glass, 0.019, 0.105, 0, g);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) mesh(new THREE.BoxGeometry(0.003, 0.006, 0.01), M.rubber, 0.0195, 0.083 - r * 0.01, -0.013 + c * 0.013, g);
  // two knobs and the antenna's base on the top
  mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.014, 14), M.rubber, 0.0, 0.127, 0.018, g);
  mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 12), M.rubber, 0.0, 0.126, -0.002, g);
  mesh(new THREE.CylinderGeometry(0.0075, 0.009, 0.016, 12), M.metal, 0.0, 0.128, -0.02, g);
  // (a stubby antenna: 12 cm, tapering, a little bent back)
  const ant = new THREE.Group(); ant.position.set(0, 0.136, -0.02); ant.rotation.x = -0.12; g.add(ant);
  mesh(new THREE.CylinderGeometry(0.0032, 0.0055, 0.12, 10), M.rubber, 0, 0.06, 0, ant);
  mesh(new THREE.SphereGeometry(0.0036, 8, 6), M.rubber, 0, 0.12, 0, ant);
  return shadow(g);
}

// ---------------------------------------------------------------------------------------------------- assault pack
// on the back plate: a rounded pack, its back swelling where it's full, two compression straps, a zipped lid, a side
// pocket, a grab handle, webbing; and its shoulder straps over the carrier's, down to the cummerbund
// a radio on the pack's shoulder: the set in its pouch, its whip antenna up and back (the SATCOM's folded panel too)
export function radioSet(kind) {
  initMats();
  const g = new THREE.Group(); if (!kind || kind === "hand") return g;
  const big = kind !== "prc152";
  mesh(sbox(0.075, big ? 0.2 : 0.16, 0.05, 0.008, 2), M.poly, 0.085, 0.12, -0.33, g);
  mesh(sbox(0.05, 0.02, 0.035, 0.004, 1), M.rubber, 0.085, big ? 0.23 : 0.21, -0.33, g);
  const top = new THREE.Vector3(0.1, big ? 0.24 : 0.22, -0.335), L = kind === "prc117" ? 0.75 : 0.55;
  const ant = [top, top.clone().add(new THREE.Vector3(0.01, L * 0.5, -0.03)), top.clone().add(new THREE.Vector3(0.02, L, -0.1))];
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ant), 16, 0.0028, 5), M.rubber, 0, 0, 0, g);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 10), M.rubber, top.x, top.y + 0.01, top.z, g);
  if (kind === "satcom") { const d = mesh(sbox(0.16, 0.12, 0.012, 0.004, 1), M.poly, -0.05, 0.27, -0.36, g); d.rotation.x = 0.5; }
  return shadow(g);
}
// k: the pack's size (1 an assault pack; bigger, a rucksack) — its body only, the straps still fitted to the man
export function backpack(cam, k = 1) {
  initMats();
  const g = new THREE.Group(), W = 0.27 * k, H = 0.4 * k, D = 0.14 * k, z0 = -0.3 - D / 2;
  const body = bulge(sbox(W, H, D, 0.035, 4), 0.025, W, H, -1);
  mesh(body, cam, 0, 0.005, z0, g);
  // the lid's zip, round the top third
  const zy = 0.005 + H / 2 - 0.1, zr = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
    const sx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.35), sz = Math.sign(cz) * Math.pow(Math.abs(cz), 0.35); zr.push(new THREE.Vector3(sx * (W / 2 + 0.001), zy, z0 + sz * (D / 2 + 0.001) - (sz < 0 ? 0.012 : 0))); }
  zr.pop(); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zr, true), 80, 0.0028, 4, true), M.rubber, 0, 0, 0, g);
  mesh(sbox(0.012, 0.024, 0.004, 0.002, 1), M.buckle, 0.07, zy - 0.01, z0 - D / 2 - 0.02, g);
  // compression straps down the back, over the swell, with their buckles
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 10; i++) { const y = -H / 2 + 0.03 + i / 10 * (H - 0.06), f = Math.max(0, 1 - (2 * (s * 0.075) / W) ** 2) * Math.max(0, 1 - (2 * y / H) ** 2); pts.push(new THREE.Vector3(s * 0.075, 0.005 + y, z0 - D / 2 - 0.025 * f - 0.003)); }
    mesh(band(pts, 0.025, 0.003, () => new THREE.Vector3(0, 0, -1), 20), M.strap, 0, 0, 0, g);
    mesh(sbox(0.03, 0.022, 0.008, 0.003, 1), M.buckle, s * 0.075, 0.005 - 0.02, z0 - D / 2 - 0.028, g);
  }
  // webbing rows on the lower back of it
  molle(g, cam, -0.11, 0.11, [-0.13, -0.092], z0 - D / 2 - 0.006, 0, -1);
  // a side pocket on each side
  for (const s of [-1, 1]) { mesh(bulge(sbox(0.035, 0.15, 0.1, 0.012, 2), 0, 0.035, 0.15, -1), cam, s * (W / 2 + 0.016), -0.09, z0, g);
    mesh(sbox(0.037, 0.006, 0.102, 0.002, 1), M.rubber, s * (W / 2 + 0.016), -0.016, z0, g); }
  // the grab handle on top
  mesh(band([new THREE.Vector3(0, H / 2 - 0.005, z0 + 0.04), new THREE.Vector3(0, H / 2 + 0.03, z0 + 0.015), new THREE.Vector3(0, H / 2 + 0.03, z0 - 0.025), new THREE.Vector3(0, H / 2 - 0.005, z0 - 0.045)], 0.03, 0.008, () => new THREE.Vector3(0, 1, 0), 12), M.strap, 0, 0, 0, g);
  // its shoulder straps: padded, from the top of the pack over the shoulders, down the front over the carrier's
  // straps, to the cummerbund under the arms; a sternum strap across
  for (const s of [-1, 1]) {
    // (below the collarbone each one lies on the carrier, measured round it — angle from the front, height, how far
    //  out from its middle — then runs under the arm and back along its side to the pack's bottom corner, as a real
    //  pack's straps do: hung straight from the chest to the side, they stood off it with a gap under them)
    const onC = (deg, y, r) => { const a = deg * Math.PI / 180; return new THREE.Vector3(s * r * Math.sin(a), y, ZC + r * Math.cos(a)); };
    const pts = [new THREE.Vector3(s * 0.07, 0.17, -0.31), new THREE.Vector3(s * 0.08, 0.215, -0.25), new THREE.Vector3(s * 0.088, 0.224, -0.13), new THREE.Vector3(s * 0.095, 0.2, -0.035), new THREE.Vector3(s * 0.11, 0.145, 0.018),
      onC(38, 0.09, 0.204), onC(55, 0.025, 0.198), onC(80, -0.04, 0.182), onC(108, -0.1, 0.186), new THREE.Vector3(s * 0.115, -0.17, -0.296)];
    mesh(band(pts, 0.04, 0.009, P => new THREE.Vector3(P.x * 0.4, P.y < 0.1 ? 0 : P.y - 0.04, P.z - ZC), 60), M.strap, 0, 0, 0, g);
  }
  mesh(band([new THREE.Vector3(-0.112, 0.152, 0.034), new THREE.Vector3(0, 0.152, 0.05), new THREE.Vector3(0.112, 0.152, 0.034)], 0.018, 0.003, () => new THREE.Vector3(0, 0, 1), 12), M.strap, 0, 0, 0, g);
  mesh(sbox(0.03, 0.022, 0.01, 0.004, 1), M.buckle, 0, 0.152, 0.053, g);
  return shadow(g);
}

// ---------------------------------------------------------------------------------------------------- belt & pads
export function belt(cam) {
  initMats();
  const g = new THREE.Group();
  // a padded battle belt, wrapped round the hips: their shape measured off the body every 15 deg from the front round to
  // the back (wide at the hip bones, flatter front and back), the belt snug on it all the way round — an oval
  // of its own sank into the trousers at the sides
  const HIP = [0.089, 0.092, 0.113, 0.134, 0.147, 0.167, 0.168, 0.167, 0.147, 0.134, 0.113, 0.092, 0.089];
  const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = HIP[i <= 12 ? i : 24 - i] + 0.013; pts.push(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r)); }
  { const c = new THREE.CatmullRomCurve3(pts, true, "centripetal"); const pp = c.getSpacedPoints(72); pp.push(pp[0].clone());
    mesh(band(pp, 0.068, 0.022, P => new THREE.Vector3(P.x, 0, P.z), 72), M.nylon, 0, 0, 0, g);
    // (the inner rigger's belt showing above and below the pad)
    const pq = new THREE.CatmullRomCurve3(pts.map(p => p.clone().multiplyScalar(1 - 0.006 / p.length())), true, "centripetal").getSpacedPoints(72); pq.push(pq[0].clone());
    mesh(band(pq, 0.078, 0.008, P => new THREE.Vector3(P.x, 0, P.z), 72), M.strap, 0, 0, 0, g); }
  mesh(sbox(0.06, 0.042, 0.014, 0.005, 1), M.buckle, 0, 0, 0.115, g);
  // the holster on the right thigh, hung from the belt, and pouches round the back
  const h = mesh(sbox(0.05, 0.19, 0.11, 0.016, 2), M.poly, -0.19, -0.11, 0.0, g); h.rotation.z = 0.08;
  mesh(band([new THREE.Vector3(-0.17, -0.02, 0.06), new THREE.Vector3(-0.185, -0.05, 0.06), new THREE.Vector3(-0.19, -0.1, 0.06)], 0.03, 0.004, () => new THREE.Vector3(-1, 0, 0), 6), M.strap, 0, 0, 0, g);
  { const p = mesh(sbox(0.06, 0.08, 0.05, 0.013, 2), cam, 0.2, -0.025, -0.045, g); p.rotation.y = Math.PI / 2 + 0.25; }
  mesh(sbox(0.07, 0.09, 0.05, 0.013, 2), cam, 0.08, -0.035, -0.125, g);
  mesh(sbox(0.11, 0.07, 0.05, 0.013, 2), cam, -0.06, -0.03, -0.125, g);
  return shadow(g);
}
export function kneepad() {
  initMats();
  const g = new THREE.Group();
  mesh(bend(sbox(0.09, 0.11, 0.03, 0.014, 2), 4), M.poly, 0, 0, 0, g);
  mesh(bend(sbox(0.1, 0.024, 0.012, 0.004, 1), 4), M.strap, 0, 0.035, -0.02, g);
  mesh(bend(sbox(0.1, 0.024, 0.012, 0.004, 1), 4), M.strap, 0, -0.035, -0.02, g);
  return shadow(g);
}

// ---------------------------------------------------------------------------------------------------- guns
// The models (tools/blender/guns.py) are as Blender has them: along -Z once loaded, top +Y. Here each is turned muzzle
// to +Z and set in a group whose origin is where the right hand closes on the pistol grip. GRIP is that point in the
// model's own frame (measured off its parts).
// (grip: the gun's pivot, in the model's own coordinates; the new guns' is the middle of the pistol grip)
const GUNS = {
  m4: { file: "models/m4a1.glb", grip: [0, -0.055, 0.075], len: 0.86 },
  akm: { file: "models/akm.glb", grip: null, len: 0.88 },
  g3: { file: "models/g3.glb", grip: [0, -0.053, 0.19], len: 1.025 },
  l85: { file: "models/l85.glb", grip: [0, -0.052, 0.039], len: 0.785 },
  svd: { file: "models/svd.glb", grip: [0, -0.059, 0.345], len: 1.225 },
  pistol: { file: "models/pistol.glb", grip: [0, 0.066, 0.044], len: 0.24 },
  makarov: { file: "models/makarov.glb", grip: [0, -0.017, 0.049], len: 0.161 },
  grach: { file: "models/grach.glb", grip: [0, -0.006, 0.0603], len: 0.198 },
  glock: { file: "models/glock.glb", grip: [0, -0.042, 0.03], len: 0.186 },
  deagle: { file: "models/deagle.glb", grip: [0, -0.045, 0.038], len: 0.273 },
  ak12: { file: "models/ak12.glb", grip: [0, -0.01, 0.14], len: 0.94 },
  vityaz: { file: "models/vityaz.glb", grip: [0, 0, 0.105], len: 0.7 },
  mp133: { file: "models/mp133.glb", grip: [0, 0, 0.3], len: 1.1 },
  saiga: { file: "models/saiga.glb", grip: [0, -0.01, 0.175], len: 1.0 },
  mosin: { file: "models/mosin.glb", grip: [0, 0.01, 0.33], len: 1.232 },
  rpg7: { file: "models/rpg7.glb", grip: [0, -0.04, -0.06], len: 1.3 },
};
export async function loadGuns(loader, keys = ["m4", "akm"]) {
  initMats();
  const out = {};
  for (const [k, G] of Object.entries(GUNS)) {
    if (!keys.includes(k)) continue;
    try {
      const gl = await loader.loadAsync(G.file), src = gl.scene;
      src.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 8; o.material.envMapIntensity = 0.8; if (G.tint) o.material.color.setHex(G.tint); } });
      src.rotation.y = Math.PI; src.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(src);
      // (the grip: given, or found — a third of the way from the stock to the muzzle, just under the receiver)
      const grip = G.grip ? new THREE.Vector3(...G.grip).applyEuler(src.rotation)
        : new THREE.Vector3(0, box.max.y - (box.max.y - box.min.y) * 0.42, box.min.z + (box.max.z - box.min.z) * 0.3);
      const pivot = new THREE.Group(); src.position.sub(grip); pivot.add(src);
      out[k] = { pivot, scene: src, mag: src.getObjectByName(k + "_mag"), box };
    } catch (e) { console.warn("gun", k, e); }
  }
  return out;
}
// a gun to hold: a copy of the loaded one
export function gunCopy(guns, k) { const g = guns[k]; return g ? g.pivot.clone(true) : null; }

// ---------------------------------------------------------------------------------------------------- boots
// Modern combat boots, made to sit over the rig's foot: a lasted foot (cross-sections along its length, flat underneath,
// round over the toes), a shaft up the ankle that leans with the shin, a lugged rubber sole, leather toe cap and heel
// counter over coyote nylon, laces crossing between eyelets and speed hooks. The frame is the ground under the foot:
// x across (s = +1 for the left foot, its outside toward +x), y up, z forward. Trousers are bloused over the top.
const BOOT = {
  heel: -0.07, toe: 0.152, sole: 0.03,
  // half-width and height of the lasted foot along its length (z, w, h)
  w: [[-0.07, 0.037], [-0.02, 0.041], [0.04, 0.046], [0.09, 0.05], [0.152, 0.044]],
  h: [[-0.07, 0.105], [0.0, 0.1], [0.04, 0.085], [0.09, 0.058], [0.152, 0.048]],
  // the shaft's rings: y, centre z, half-width, half-depth
  shaft: [[0.06, -0.018, 0.043, 0.05], [0.12, -0.016, 0.047, 0.047], [0.18, -0.012, 0.051, 0.05], [0.25, -0.007, 0.056, 0.053]],
};
const lerpTab = (t, z) => {
  if (z <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (z <= t[i][0]) { const k = (z - t[i - 1][0]) / (t[i][0] - t[i - 1][0]), s = k * k * (3 - 2 * k); return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * s; }
  return t[t.length - 1][1];
};
const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
// the lasted foot as a grid (nl along it, na round it), with `keep(x, y, z)` choosing which faces to make — so the toe
// cap and heel counter are the same surface grown a little and cut out of it
function lastGeo(grow = 0, keep = null, nl = 64, na = 56) {
  const pos = [], uv = [], idx = [], zMid = (BOOT.heel + BOOT.toe) / 2, Lh = (BOOT.toe - BOOT.heel) / 2;
  for (let i = 0; i <= nl; i++) {
    const ph = i / nl * Math.PI, e = Math.pow(Math.sin(ph), 0.62), z = zMid - Lh * spow(Math.cos(ph), 0.62) * 1.0;
    const w = lerpTab(BOOT.w, z) * e + grow, hh = (lerpTab(BOOT.h, z) * Math.pow(e, 0.45)) / 2 + grow * 0.6;
    const cy = BOOT.sole - 0.004 + hh;
    for (let j = 0; j < na; j++) {
      const a = j / na * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // (round on top, near flat underneath)
      const x = w * spow(ca, sa < 0 ? 0.35 : 0.72), y = cy + hh * spow(sa, sa < 0 ? 0.3 : 0.85);
      pos.push(x, y, z); uv.push(a * 0.05 / 0.1, z / 0.1);
    }
  }
  for (let i = 0; i < nl; i++) for (let j = 0; j < na; j++) {
    const a = i * na + j, b = i * na + (j + 1) % na, c = a + na, d = b + na;
    if (keep) { const k = (a) * 3; const mx = (pos[a * 3] + pos[d * 3]) / 2, my = (pos[a * 3 + 1] + pos[d * 3 + 1]) / 2, mz = (pos[a * 3 + 2] + pos[d * 3 + 2]) / 2; if (!keep(mx, my, mz)) continue; }
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function shaftRing(y) {
  const t = BOOT.shaft; let i = 1; while (i < t.length - 1 && y > t[i][0]) i++;
  const k = Math.min(1, Math.max(0, (y - t[i - 1][0]) / (t[i][0] - t[i - 1][0])));
  return [1, 2, 3].map(c => t[i - 1][c] + (t[i][c] - t[i - 1][c]) * k);
}
// a point on the shaft: a round it (0 at the front), grown outward by `out`
function shaftPt(a, y, out = 0) {
  const [cz, rx, rz] = shaftRing(y);
  return new THREE.Vector3((rx + out) * Math.sin(a), y, cz + (rz + out) * Math.cos(a));
}
function shaftGeo(y0, y1, out = 0, a0 = 0, a1 = Math.PI * 2, ny = 14, na = 32) {
  const pos = [], uv = [], idx = [], full = a1 - a0 >= Math.PI * 2 - 1e-6, cols = full ? na : na + 1;
  for (let i = 0; i <= ny; i++) {
    const y = y0 + (y1 - y0) * i / ny;
    for (let j = 0; j < cols; j++) { const a = a0 + (a1 - a0) * j / na, p = shaftPt(a, y, out); pos.push(p.x, p.y, p.z); uv.push(a * 0.05 / 0.1, y / 0.1); }
  }
  for (let i = 0; i < ny; i++) for (let j = 0; j < (full ? na : na); j++) {
    const a = i * cols + j, b = i * cols + (j + 1) % cols, c = a + cols, d = b + cols;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// the sole's outline, a hair proud of the foot
function soleShape(grow) {
  const sh = new THREE.Shape(), n = 48, zMid = (BOOT.heel + BOOT.toe) / 2, Lh = (BOOT.toe - BOOT.heel) / 2 + grow;
  for (let i = 0; i <= n; i++) {
    const ph = i / n * Math.PI * 2, c = Math.cos(ph), s = Math.sin(ph);
    const z = zMid - Lh * spow(c, 0.62), w = (lerpTab(BOOT.w, z) + grow) * Math.pow(Math.abs(s), 0.5) * Math.sign(s);
    // (shape y is -z: laid flat it turns to +z)
    if (i === 0) sh.moveTo(w, -z); else sh.lineTo(w, -z);
  }
  return sh;
}
function soleGeo(grow, y0, depth, bevel = 0.003) {
  const g = new THREE.ExtrudeGeometry(soleShape(grow), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + bevel, 0); g.computeVertexNormals(); return g;
}
function tube(a, b, r, mat, parent, seg = 6) {
  const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg, 1), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true; parent.add(m); return m;
}
export function boot(s = 1) {
  initMats();
  if (!M.bootNylon) {
    M.bootNylon = new THREE.MeshStandardMaterial({ color: 0x5c4e3b, roughness: 0.94, normalMap: nylonNormal(), normalScale: new THREE.Vector2(0.8, 0.8) });
    M.bootLeather = new THREE.MeshStandardMaterial({ color: 0x47392a, roughness: 0.66 });
    M.sole = new THREE.MeshStandardMaterial({ color: 0x191817, roughness: 0.88 });
    M.midsole = new THREE.MeshStandardMaterial({ color: 0x2b2722, roughness: 0.8 });
    M.lace = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.9 });
  }
  const g = new THREE.Group();
  // the foot and the shaft, in nylon
  mesh(lastGeo(), M.bootNylon, 0, 0, 0, g);
  mesh(shaftGeo(0.06, 0.25), M.bootNylon, 0, 0, 0, g);
  // the leather: a toe cap over the front of the foot, and a heel counter cupping the heel up to the ankle
  mesh(lastGeo(0.0025, (x, y, z) => z > 0.075 - Math.abs(x) * 0.4 && y < 0.075), M.bootLeather, 0, 0, 0, g);
  mesh(lastGeo(0.0025, (x, y, z) => z < -0.025 + (y - 0.03) * -0.25 && y < 0.115), M.bootLeather, 0, 0, 0, g);
  // (a leather band round the foot above the sole: the rand)
  mesh(lastGeo(0.0035, (x, y, z) => y < 0.047), M.bootLeather, 0, 0, 0, g);
  // the sole: a midsole, then the black outsole with a deeper heel, its lugs and its toe kick
  mesh(soleGeo(0.006, 0.014, 0.012, 0.002), M.midsole, 0, 0, 0, g);
  mesh(soleGeo(0.007, 0.0, 0.01, 0.003), M.sole, 0, 0, 0, g);
  const lugs = new THREE.Group(); g.add(lugs);
  for (let z = BOOT.heel + 0.012; z < BOOT.toe - 0.012; z += 0.019) {
    const w = lerpTab(BOOT.w, z) * 0.82, heelGap = z > -0.005 && z < 0.02;
    if (heelGap) continue;
    for (const sx of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(w * 0.9, 0.006, 0.009), M.sole, sx * w * 0.5, -0.001, z, lugs); l.rotation.y = sx * 0.5; }
  }
  // the tongue, up the front under the laces, standing a little proud at the top
  const tongue = new THREE.Group(); g.add(tongue);
  mesh(shaftGeo(0.075, 0.262, 0.002, -0.36, 0.36, 10, 10), M.bootNylon, 0, 0, 0, tongue);
  // the laces: eyelets up the instep and the shaft, speed hooks at the top, the lace crossing between them
  const rows = [], gap = 0.017;
  for (const z of [0.07, 0.05, 0.03]) { const y = BOOT.sole - 0.004 + lerpTab(BOOT.h, z) + 0.002; rows.push([new THREE.Vector3(-gap, y - 0.004, z), new THREE.Vector3(gap, y - 0.004, z)]); }
  for (let y = 0.105; y <= 0.25; y += 0.024) {
    const [cz, rx] = shaftRing(y), a = Math.asin(Math.min(0.9, gap / rx));
    rows.push([shaftPt(-a, y, 0.003), shaftPt(a, y, 0.003)]);
  }
  rows.forEach((r, i) => r.forEach((p, k) => {
    const hook = i >= rows.length - 3;
    const e = new THREE.Mesh(hook ? new THREE.BoxGeometry(0.006, 0.004, 0.006) : new THREE.TorusGeometry(0.0032, 0.0011, 5, 10), M.metal);
    e.position.copy(p).add(new THREE.Vector3((k ? 1 : -1) * 0.004, 0, 0));
    e.lookAt(p.x * 2, p.y, p.z + 1); e.castShadow = true; g.add(e);
  }));
  for (let i = 0; i < rows.length - 1; i++) {
    const lift = new THREE.Vector3(0, 0, 0.002);
    tube(rows[i][0].clone().add(lift), rows[i + 1][1].clone().add(lift), 0.0014, M.lace, g);
    tube(rows[i][1].clone().add(lift), rows[i + 1][0].clone().add(lift).add(new THREE.Vector3(0, 0, 0.0012)), 0.0014, M.lace, g);
  }
  // (the bow, tucked: two loops and the ends)
  const top = rows[rows.length - 1], kc = top[0].clone().lerp(top[1], 0.5).add(new THREE.Vector3(0, 0.002, 0.004));
  for (const sx of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(0.009, 0.0015, 5, 14, Math.PI * 1.5), M.lace, kc.x + sx * 0.008, kc.y - 0.004, kc.z, g);
    loop.rotation.set(0.2, 0, sx > 0 ? -0.6 : Math.PI + 0.6);
  }
  // a pull loop at the back of the collar and a padded collar
  const pull = mesh(new THREE.TorusGeometry(0.011, 0.003, 4, 10, Math.PI), M.strap, 0, 0.247, shaftRing(0.25)[0] - shaftRing(0.25)[2] - 0.002, g);
  pull.rotation.set(0, 0, 0); pull.scale.set(0.8, 1, 0.5);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1, 0.006, 6, 32), M.bootLeather);
  const [ccz, crx, crz] = shaftRing(0.25); collar.position.set(0, 0.25, ccz); collar.rotation.x = Math.PI / 2; collar.scale.set(crx, crz, (crx + crz) / 2);
  // (the torus's tube scales with it: kept round by its own radius over the ring's)
  collar.geometry = new THREE.TorusGeometry(1, 0.006 / ((crx + crz) / 2), 6, 32); g.add(collar);
  // (the outside of the foot is +x for the left boot: the inside, under the arch, a little narrower)
  g.scale.x = 1; if (s < 0) g.scale.x = -1;
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return g;
}
// the trouser leg bloused over the top of the boot: a short roll of cloth, puffed out over the collar
export function blouse(mat) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, y = 0.225 + t * 0.075, r = 1 + 0.16 * Math.sin(t * Math.PI) * (1 - t * 0.35); pts.push(new THREE.Vector2(r, y)); }
  const geo = new THREE.LatheGeometry(pts, 32), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), [cz, rx, rz] = shaftRing(0.25), k = 1.06, wob = 1 + 0.03 * Math.sin(Math.atan2(x, z) * 5 + y * 60);
    p.setXYZ(i, x * (rx + 0.004) * k * wob, y, cz + z * (rz + 0.004) * k * wob);
    uv.setXY(i, uv.getX(i) * 0.33 / 0.42, y / 0.42);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m;
}
