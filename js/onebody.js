// PEACEKEEPER — a man drawn in a few pieces instead of seventy.
//
// A soldier is built (operator.js) from a skinned body and head and some fifty pieces of kit hung on his bones, each in
// its own material: beautiful to make, and slow to draw, because every piece is a call of its own, once for the eye and
// once again for the sun's shadow. Here, once for each look there is (a template), all of it is sewn together:
//   full   everything that shares its textures in one skinned mesh, each piece's own colour, roughness and shine kept on
//          its points: the same picture, in about ten calls
//   mid,   the same man for further off: his camouflage, his face and the rest, with a fifth, then a twentieth of the
//   low    triangles
//   shade  one plain shape of him for the sun's shadow, near or far
// and the same for a gun or a glove far off: one piece, and one for its shadow.
import * as THREE from "three";
import { addHook } from "./rk/core.js";

const M4 = () => new THREE.Matrix4();
// ---- materials: shared by every man whose pieces have the same textures
const MATS = new Map();
// (each point's roughness, metalness and glow, in place of the material's)
const rough = m => addHook(m, sh => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 rme; varying vec3 vRme;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRme = rme;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRme;")
    .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vRme.x;").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = vRme.y;")
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vRme.z;");
}, "rme");
const keyOf = m => [m.map && m.map.uuid, m.normalMap && m.normalMap.uuid, m.normalMap && m.normalScale.x, m.side, m.alphaTest, m.transparent, m.polygonOffset, m.depthWrite].join("|");
function matFor(m) {
  const k = keyOf(m); if (MATS.has(k)) return MATS.get(k);
  const n = new THREE.MeshStandardMaterial({ name: "man", vertexColors: true, map: m.map || null, normalMap: m.normalMap || null, side: m.side, alphaTest: m.alphaTest, transparent: m.transparent, depthWrite: m.depthWrite,
    polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
  if (m.normalMap) n.normalScale.copy(m.normalScale);
  MATS.set(k, rough(n)); return n;
}
let FLAT = null; const flat = () => FLAT || (FLAT = rough(new THREE.MeshStandardMaterial({ name: "manfar", vertexColors: true })));
const MAPPED = new Map(); const mapped = t => { if (!MAPPED.has(t)) MAPPED.set(t, rough(new THREE.MeshStandardMaterial({ name: "manfar", vertexColors: true, map: t }))); return MAPPED.get(t); };
const SHADE = new THREE.MeshBasicMaterial({ name: "manshade", colorWrite: false, depthWrite: false });
// a texture's colour, all of it averaged (for the pieces too small or far to show a picture)
const AVG = new Map();
function average(t) {
  if (AVG.has(t)) return AVG.get(t); const c = new THREE.Color(1, 1, 1);
  try { const cv = document.createElement("canvas"); cv.width = cv.height = 16; const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    if (n) { c.setRGB(r / n / 255, g / n / 255, b / n / 255, t.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace); } } catch { c.setRGB(0.5, 0.5, 0.5); }
  AVG.set(t, c); return c;
}

// ---- points: gathered, then joined where they meet
const ATTR = { position: 3, normal: 3, uv: 2, color: 3, rme: 3, skinIndex: 4, skinWeight: 4 };
class Sack {
  constructor(skin) { this.skin = skin; this.n = 0; this.a = {}; for (const k in ATTR) if (skin || !k.startsWith("skin")) this.a[k] = []; this.I = []; this.part = []; this.parts = 0; }
  // one material's share of a mesh: `to` where its points go, `bone(i, k)` the bone its k-th weight names
  add(g, start, count, m, to, bone, avg) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = m.vertexColors && g.attributes.color, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, ix = g.index, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(to);
    const col = m.color.clone(); if (avg && m.map) col.multiply(average(m.map));
    const glow = m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() ? m.emissiveIntensity : 0; if (glow) col.copy(m.emissive);
    const A = this.a, seen = new Map(), id = ++this.parts, tf = m.map && !avg ? (m.map.matrixAutoUpdate && m.map.updateMatrix(), m.map.matrix) : null;
    for (let i = start; i < start + count; i++) { const s = ix ? ix.getX(i) : i; let d = seen.get(s);
      if (d === undefined) { seen.set(s, d = this.n++); this.part.push(id);
        v.fromBufferAttribute(P, s).applyMatrix4(to); A.position.push(v.x, v.y, v.z);
        if (N) v.fromBufferAttribute(N, s).applyMatrix3(nm).normalize(); else v.set(0, 1, 0); A.normal.push(v.x, v.y, v.z);
        A.uv.push(U ? U.getX(s) : 0, U ? U.getY(s) : 0);
        A.color.push(col.r * (C ? C.getX(s) : 1), col.g * (C ? C.getY(s) : 1), col.b * (C ? C.getZ(s) : 1)); A.rme.push(m.roughness ?? 0.8, m.metalness ?? 0, glow);
        if (this.skin) for (let k = 0; k < 4; k++) { const w = SW ? SW.getComponent(s, k) : k === 0 ? 1 : 0; A.skinWeight.push(w); A.skinIndex.push(w > 0 ? bone(SW ? SI.getComponent(s, k) : 0) : 0); } }
      this.I.push(d); }
  }
  // the same points found again and shared; smooth: by place alone (and picture), their lie worked out anew
  weld(smooth) {
    const { a, n } = this, A = a.position, N = a.normal, U = a.uv, size = 1 << Math.ceil(Math.log2(n * 2 + 2)), T = new Int32Array(size).fill(-1), map = new Int32Array(n), keep = [];
    const q = new Int32Array(n * 9); for (let i = 0; i < n; i++) { const o = i * 9; q[o] = Math.round(A[i * 3] * 2e4); q[o + 1] = Math.round(A[i * 3 + 1] * 2e4); q[o + 2] = Math.round(A[i * 3 + 2] * 2e4); q[o + 3] = Math.round(U[i * 2] * 2048); q[o + 4] = Math.round(U[i * 2 + 1] * 2048); q[o + 5] = this.part[i];
      if (!smooth) { q[o + 6] = Math.round(N[i * 3] * 100); q[o + 7] = Math.round(N[i * 3 + 1] * 100); q[o + 8] = Math.round(N[i * 3 + 2] * 100); } else if (!this.pic) q[o + 3] = q[o + 4] = 0; }
    for (let i = 0; i < n; i++) { const o = i * 9; let h = 17; for (let k = 0; k < 9; k++) h = Math.imul(h ^ q[o + k], 0x9E3779B1) ^ (h >>> 13); h = (h ^ (h >>> 16)) & (size - 1);
      for (;;) { const j = T[h]; if (j < 0) { T[h] = keep.length; map[i] = keep.length; keep.push(i); break; } const p = keep[j] * 9; let same = true; for (let k = 0; k < 9; k++) if (q[p + k] !== q[o + k]) { same = false; break; } if (same) { map[i] = j; break; } h = (h + 1) & (size - 1); } }
    const g = new THREE.BufferGeometry();
    for (const k in a) { const s = ATTR[k], out = k === "skinIndex" ? new Uint16Array(keep.length * s) : new Float32Array(keep.length * s), src = a[k]; for (let i = 0; i < keep.length; i++) for (let c = 0; c < s; c++) out[i * s + c] = src[keep[i] * s + c]; g.setAttribute(k, new THREE.BufferAttribute(out, s)); }
    const I = [], runs = []; let pid = -1; for (let i = 0; i < this.I.length; i += 3) { const id = this.part[this.I[i]]; if (id !== pid) { pid = id; runs.push(I.length); } const x = map[this.I[i]], y = map[this.I[i + 1]], z = map[this.I[i + 2]]; if (x !== y && y !== z && z !== x) I.push(x, y, z); }
    g.setIndex(new THREE.BufferAttribute(keep.length > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); g.userData.runs = runs; if (smooth) g.computeVertexNormals(); return g;
  }
}
// the same points with fewer triangles between them: each piece by itself, and one that's plain already (the cloth of his
// legs: a few hundred triangles) hardly at all, or he'd lose it; far off (tiny), no piece under 4 cm across
function thin(g, ratio, err, S, tiny = 0) {
  const out = new THREE.BufferGeometry(); for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); out.setIndex(g.index);
  if (!S) return out;
  try { const I = Uint32Array.from(g.index.array), P = g.attributes.position.array, runs = g.userData.runs, parts = []; let n = 0;
    for (let k = 0; k < runs.length; k++) { let part = I.slice(runs[k], k + 1 < runs.length ? runs[k + 1] : I.length); if (!part.length) continue;
      if (tiny) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const i of part) for (let c = 0; c < 3; c++) { const v = P[i * 3 + c]; if (v < a[c]) a[c] = v; if (v > b[c]) b[c] = v; } if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < tiny) continue; }
      const t = part.length / 3, plain = t < 700, want = plain ? (tiny ? 0.6 : 1) : ratio;
      if (want < 1) [part] = S.simplify(part, P, 3, Math.max(36, Math.floor(part.length * want / 3) * 3), plain ? 0.01 : err);
      parts.push(part); n += part.length; }
    const A = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n); let o = 0; for (const p of parts) { A.set(p, o); o += p.length; } out.setIndex(new THREE.BufferAttribute(A, 1)); } catch (e) { console.warn("thin", e); }
  return out;
}
const drawn = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
function shares(o, f) { const ms = Array.isArray(o.material) ? o.material : [o.material], g = o.geometry, all = g.index ? g.index.count : g.attributes.position.count;
  if (!Array.isArray(o.material) || !g.groups.length) return f(ms[0], 0, all); for (const gr of g.groups) f(ms[gr.materialIndex || 0], gr.start, Math.min(gr.count, all - gr.start)); }

// ---- the sewing, once for each template. Its bones are kept by their place in the model's own order, the same in every copy
export function sew(model, S) {
  model.updateMatrixWorld(true);
  const order = []; model.traverse(o => order.push(o)); const at = new Map(order.map((o, i) => [o, i]));
  const B = { bones: [], inv: [], full: [], far: [], shade: null }, known = new Map();
  const boneFor = (b, inv) => { const k = at.get(b) + ":" + (inv ? inv.elements.map(e => e.toFixed(4)).join() : ""); if (!known.has(k)) { known.set(k, B.bones.length); B.bones.push(at.get(b)); B.inv.push(inv || M4()); } return known.get(k); };
  const F = new Map(), L = new Map();
  for (const o of order) {
    if (!o.isMesh || !drawn(o) || /_head_(teeth|tongue)/.test(o.name)) continue;
    let to, bone;
    if (o.isSkinnedMesh) { const K = o.skeleton, memo = new Map(); to = M4(); bone = i => { if (!memo.has(i)) memo.set(i, boneFor(K.bones[i], M4().multiplyMatrices(K.boneInverses[i], o.bindMatrix))); return memo.get(i); }; }
    else { let b = o.parent; while (b && !b.isBone) b = b.parent; if (!b) continue; to = M4().copy(b.matrixWorld).invert().multiply(o.matrixWorld); const i = boneFor(b); bone = () => i; }
    const near = /_head_lashes/.test(o.name) ? 1 : /_head_brows/.test(o.name) ? 2 : 3;   // (the furthest band it's drawn in)
    shares(o, (m, s, c) => { if (!m || m.visible === false) return;
      const k = keyOf(m) + "|" + near; if (!F.has(k)) F.set(k, { m: matFor(m), near, s: new Sack(true) }); F.get(k).s.add(o.geometry, s, c, m, to, bone, false);
      if (near < 3) return;
      // (far off: the camouflage and the face keep their pictures; anything else, its average colour)
      const pic = m.map && !m.alphaTest && !m.transparent && (c > 1500 || /camo|cloth/i.test(m.name) || /_head_skin/.test(o.name)) ? m.map : null;
      if (!L.has(pic)) { L.set(pic, { pic, s: new Sack(true) }); L.get(pic).s.pic = !!pic; } L.get(pic).s.add(o.geometry, s, c, m, to, bone, !pic); });
  }
  for (const { m, near, s } of F.values()) B.full.push({ geo: s.weld(false), mat: m, near });
  const sh = { position: [], skinIndex: [], skinWeight: [] }, SI = []; let n = 0;
  for (const { pic, s } of L.values()) { const g = s.weld(true), mid = thin(g, 0.16, 0.03, S), low = thin(g, 0.05, 0.07, S, 0.08); B.far.push({ mid, low, mat: pic ? mapped(pic) : flat() });
    for (const k in sh) sh[k].push(g.attributes[k]); for (const i of mid.index.array) SI.push(i + n); n += g.attributes.position.count; }
  const G = new THREE.BufferGeometry(); for (const k in sh) { const s = ATTR[k], a = k === "skinIndex" ? new Uint16Array(n * s) : new Float32Array(n * s); let o = 0; for (const p of sh[k]) { a.set(p.array, o); o += p.array.length; } G.setAttribute(k, new THREE.BufferAttribute(a, s)); }
  G.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(SI) : new Uint16Array(SI), 1)); B.shade = G;
  return B;
}
// drawn only into the sun's shadow: its triangles put away again before the eye's picture is drawn
function shadeOnly(m) { m.castShadow = true; m.receiveShadow = false; m.name = "manshade"; const g = m.geometry; g.setDrawRange(0, 0); m.onBeforeShadow = () => g.setDrawRange(0, Infinity); m.onAfterShadow = () => g.setDrawRange(0, 0); return m; }
// a man's copy dressed in it: the pieces it was sewn from taken off his model
const ROUND = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7), ONE = M4();
export function dress(model, B) {
  const order = []; model.traverse(o => order.push(o)); const K = new THREE.Skeleton(B.bones.map(i => order[i]), B.inv);
  for (const o of order) if (o.isMesh && o.parent) o.parent.remove(o);
  const mk = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(K, ONE); m.boundingSphere = ROUND; m.frustumCulled = true; m.castShadow = false; m.receiveShadow = true; m.name = "man"; model.add(m); return m; };
  const full = B.full.map(f => Object.assign(mk(f.geo, f.mat), { near: f.near })), far = B.far.map(f => { const m = mk(f.mid, f.mat); m.visible = false; m.mid = f.mid; m.low = f.low; return m; });
  const shade = shadeOnly(mk(B.shade, SHADE));
  return { full, far, shade };
}
// ---- a gun or a glove: one piece of it for far off, one for its shadow, kept for every copy of it (key)
const SINGLE = new Map();
export function single(obj, key, S) {
  let G = SINGLE.get(key);
  if (!G) { const s = new Sack(false), inv = M4(); obj.updateMatrixWorld(true); inv.copy(obj.matrixWorld).invert();
    obj.traverse(o => { if (!o.isMesh || o.name === "beam" || o.name === "far" || o.name === "manshade") return; for (let p = o; p && p !== obj; p = p.parent) if (!p.visible) return;
      shares(o, (m, a, c) => { if (!m || m.visible === false || m.transparent || !m.color) return; s.add(o.geometry, a, c, m, M4().multiplyMatrices(inv, o.matrixWorld), null, true); }); });
    if (!s.n) return null;
    const g = s.weld(true), geo = thin(g, 0.25, 0.02, S); geo.computeBoundingSphere(); const sh = new THREE.BufferGeometry(); sh.setAttribute("position", g.attributes.position); sh.setIndex(geo.index); sh.boundingSphere = geo.boundingSphere;
    SINGLE.set(key, G = { geo, sh }); }
  const far = new THREE.Mesh(G.geo, flat()); far.name = "far"; far.visible = false; far.receiveShadow = true;
  const shade = shadeOnly(new THREE.Mesh(G.sh, SHADE)); const parts = []; obj.traverse(o => { if (o.isMesh && o.name !== "beam") { parts.push(o); o.castShadow = false; } });
  obj.add(far, shade); return (obj.userData.one = { far, shade, parts });
}
export function singleLod(obj, isFar, shadow) { const O = obj && obj.userData.one; if (!O) return; O.far.visible = isFar; O.shade.visible = shadow; for (const p of O.parts) p.layers.set(isFar ? 31 : 0); }
