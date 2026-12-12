// PEACEKEEPER — the trees of Forester: Reckoning, brought over whole: a spruce in tiers of drooping boughs, the Scots
// pine's flat broken crown on its limbs, the birch's loose oval of clumps on its white trunk, the oak's broad head — each
// built of cards of photographed needles and leaves (ambientCG, CC0) round a dark heart, on trunks in real pine bark,
// lit through by the sun, swaying each to its own beat. Drawn instanced: forestInstances(list) → meshes to add.
// (From reckoning/js/models.js, as it is there; only the material detail pass left out.)
import * as THREE from "three";
import { mergeVertices } from "../../lib/utils/BufferGeometryUtils.js";
import { translucent } from "../rk/aaa.js";
import { addHook } from "../rk/core.js";
const TAU = Math.PI * 2;
const addDetail = m => m;

function rng(seed) {
  let s = seed >>> 0;
  const r = () => {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + r() * (b - a);
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  return r;
}
function spruceTierGeo(N = 16, underY = 0.3) {
  const r = rng(11);
  const pos = [], col = [], idx = [];
  const v = (x, y, z, c) => { pos.push(x, y, z); col.push(c, c, c); return pos.length / 3 - 1; };
  const apex = v(0, 1, 0, 1.15);
  const mid = [], rim = [];
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, tip = i % 2 === 0;
    const rm = 0.5 + r() * 0.06;
    mid.push(v(Math.cos(a) * rm, 0.5 + r() * 0.05, Math.sin(a) * rm, 0.95));
    const rr = tip ? 1.0 + r() * 0.08 : 0.74 + r() * 0.06;
    rim.push(v(Math.cos(a) * rr, tip ? -0.04 - r() * 0.05 : 0.1, Math.sin(a) * rr, tip ? 1.05 : 0.6));
  }
  const under = v(0, underY, 0, 0.35);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    idx.push(apex, mid[j], mid[i]);
    idx.push(mid[i], mid[j], rim[j], mid[i], rim[j], rim[i]);
    idx.push(under, rim[i], rim[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// a clump of leaves: a lumpy ball, dark underneath
function leafClumpGeo(detail = 2, lump = 0.22) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 5.1 + v.y * 2.3) * 0.5 + Math.sin(v.z * 4.7 - v.x * 3.1) * 0.35 + Math.sin(v.y * 7.9 + v.z * 1.7) * 0.25;
    v.multiplyScalar(1 + n * lump);
    p.setXYZ(i, v.x, v.y, v.z);
    const k = 0.5 + (v.y * 0.5 + 0.5) * 0.6 + n * 0.12;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
// ---- foliage as foliage: leaves and needles drawn on cards, cut out round their edges, in place of solid lumps ----
// (painted in greys, so each kind keeps its own green from its material and each tree its own tint; the corner square
//  is solid, for the dense heart of a crown, which has no edges)
const FOL_CORE = [0.03, 0.03];
function foliageTex(kind) {
  if (typeof document === "undefined") return null;
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const c = cv.getContext("2d"), r = rng(kind === "needle" ? 7 : 13);
  c.fillStyle = "rgb(150,150,150)"; c.fillRect(0, S - 16, 16, 16);              // (the solid corner)
  const g = v => `rgb(${v},${v},${v})`;
  if (kind === "needle") {
    // a spruce spray: the twig along the middle from the trunk (left) to the tip (right), side twigs, needles all along
    const twig = (x0, y0, x1, y1, n, len) => {
      c.strokeStyle = g(70); c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      for (let i = 0; i < n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, a = Math.atan2(y1 - y0, x1 - x0);
        for (const sd of [-1, 1]) { const b = a + sd * (0.9 + r() * 0.5) - 0.3, l = len * (0.7 + r() * 0.5) * (1 - t * 0.35);
          c.strokeStyle = g(110 + Math.floor(r() * 100)); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); }
      }
    };
    twig(4, S / 2, S - 6, S / 2 + 6, 70, 22);
    for (let k = 0; k < 7; k++) { const x = 30 + k * 30, sd = k % 2 ? 1 : -1; twig(x, S / 2, x + 40 + r() * 20, S / 2 + sd * (50 + r() * 30), 22, 15); }
  } else {
    // a spray of leaves: small pointed ovals every way, lighter and darker, on thin stalks
    for (let i = 0; i < 95; i++) {
      const x = 20 + r() * (S - 40), y = 20 + r() * (S - 52), a = r() * TAU, L = 14 + r() * 12, W = L * (0.42 + r() * 0.15);
      c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = g(105 + Math.floor(r() * 110));
      c.beginPath(); c.moveTo(-L / 2, 0); c.quadraticCurveTo(0, -W, L / 2, 0); c.quadraticCurveTo(0, W, -L / 2, 0); c.fill();
      c.strokeStyle = g(80); c.lineWidth = 1; c.beginPath(); c.moveTo(-L / 2, 0); c.lineTo(L / 2, 0); c.stroke();
      c.restore();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// (photographed: art/tex/needle.png and leaf.png, from ambientCG's CC0 leaf atlases — see tools/make_foliage.py; the
//  drawn ones above are kept for anything that can't load them)
const FOL_LOADER = typeof document !== "undefined" ? new THREE.TextureLoader() : null;
const folPhoto = kind => {
  if (!FOL_LOADER) return foliageTex(kind);
  const t = FOL_LOADER.load(`art/tex/${kind}.png`, undefined, undefined, () => { const c = foliageTex(kind); if (c) { t.image = c.image; t.needsUpdate = true; } });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
export const FOL = { needle: folPhoto("needle"), leaf: folPhoto("leaf") };
// (cards and the solid heart in one geometry: positions, greys, uvs, and normals bent outward from the crown's middle so
//  the cards are lit as a rounded crown, not as so many flat boards)
function cardsGeo(core, cards) {
  const pos = [], col = [], uv = [], nrm = [], idx = [];
  if (core) {
    const p = core.attributes.position, cc = core.attributes.color, ix = core.index;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); const k = cc ? cc.getX(i) * 0.7 : 0.6; col.push(k, k, k); uv.push(FOL_CORE[0], FOL_CORE[1]); const n = new THREE.Vector3(p.getX(i), p.getY(i) - 0.4, p.getZ(i)).normalize(); nrm.push(n.x, n.y, n.z); }
    for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i));
  }
  for (const q of cards) {
    const b = pos.length / 3;
    for (const [P, U, K] of q) { pos.push(P.x, P.y, P.z); uv.push(U[0], U[1]); col.push(K, K, K); const n = new THREE.Vector3(P.x, P.y - 0.35, P.z).normalize(); nrm.push(n.x * 0.6, n.y * 0.6 + 0.55, n.z * 0.6); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  g.normalizeNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
// a spruce's tier: a dark heart, and boughs drooping out all round it, each a spray of needles
function spruceTierCards(N = 16) {
  // (the solid heart of the tier narrower, and hollowed up underneath almost to its top: from below, standing under a
  //  spruce, you see its boughs against the sky and not the flat dark lid of a cone)
  const core = spruceTierGeo(Math.max(6, N / 2), 0.6); core.scale(0.3, 0.95, 0.3);
  const r = rng(23), cards = [], V = THREE.Vector3;
  for (let k = 0; k < N; k++) {
    const a = k / N * TAU + r() * 0.35, ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca;
    // (each bough out from the trunk at its own height, longer or shorter, so a tier's edge is ragged and the tiers run
    //  into one another — not a shelf with a lit rim, one over another)
    const y0 = 0.48 + r() * 0.32, r1 = 0.82 + r() * 0.28, y1 = -0.06 - r() * 0.22, w = 0.22 + r() * 0.08;
    // (drooping as a spruce's do: down from the trunk, sagging through the middle, the tip turned up a little)
    const tilt = (r() - 0.5) * 0.3, sag = 0.08 + r() * 0.1;
    const p0 = new V(ca * 0.05, y0, sa * 0.05), pm = new V(ca * r1 * 0.58, y0 + (y1 - y0) * 0.78 - sag, sa * r1 * 0.58), p1 = new V(ca * r1, y1 + 0.05, sa * r1);
    const side = new V(tx * w, tilt * w, tz * w), sideM = side.clone().multiplyScalar(1.08), sideT = side.clone().multiplyScalar(0.8);
    // (shaded darker toward the trunk, the tips only a little lighter, each bough its own — no bright rim all round)
    const kk = 0.9 + r() * 0.2, k0 = 0.68 * kk, km = 0.84 * kk, k1 = 0.94 * kk;
    cards.push([[p0.clone().sub(side), [0, 0], k0], [pm.clone().sub(sideM), [0.58, 0], km], [pm.clone().add(sideM), [0.58, 1], km], [p0.clone().add(side), [0, 1], k0]]);
    cards.push([[pm.clone().sub(sideM), [0.58, 0], km], [p1.clone().sub(sideT), [1, 0], k1], [p1.clone().add(sideT), [1, 1], k1], [pm.clone().add(sideM), [0.58, 1], km]]);
  }
  return cardsGeo(core, cards);
}
// a clump of leaves: a small dark heart and sprays of leaves set every way round it
function leafClumpCards(n = 22, detail = 1) {
  const core = leafClumpGeo(detail, 0.22); core.scale(0.62, 0.62, 0.62);
  const r = rng(31), cards = [], V = THREE.Vector3;
  for (let k = 0; k < n; k++) {
    const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), c0 = new V(s * Math.cos(a), u * 0.85, s * Math.sin(a)).multiplyScalar(0.62 + r() * 0.25);
    const out = c0.clone().normalize(), t1 = new V(0, 1, 0).cross(out); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize();
    const t2 = out.clone().cross(t1).normalize(), rot = r() * TAU, hs = 0.38 + r() * 0.14;
    const e1 = t1.clone().multiplyScalar(Math.cos(rot)).addScaledVector(t2, Math.sin(rot)).multiplyScalar(hs), e2 = t1.clone().multiplyScalar(-Math.sin(rot)).addScaledVector(t2, Math.cos(rot)).multiplyScalar(hs);
    const k0 = 0.75 + (out.y * 0.5 + 0.5) * 0.4;
    cards.push([[c0.clone().sub(e1).sub(e2), [0, 0], k0], [c0.clone().add(e1).sub(e2), [1, 0], k0], [c0.clone().add(e1).add(e2), [1, 1], k0], [c0.clone().sub(e1).add(e2), [0, 1], k0]]);
  }
  return cardsGeo(core, cards);
}
// a trunk, darker and damper at its foot
function trunkGeo() {
  const g = new THREE.CylinderGeometry(0.16, 0.3, 1, 9, 4).translate(0, 0.5, 0);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.62 + p.getY(i) * 0.45; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

// ---- the wind in the trees: every tree bends from its foot, the crown most, each to its own slow beat, and the gusts
// roll across the forest in waves. aSway, per tree: [its foot's height, its height, its phase]
export const SWAY = { t: { value: 0 }, k: { value: 0.2 }, dir: { value: new THREE.Vector2(0.92, 0.38) } };
export function addSway(material) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uSwayT = SWAY.t; sh.uniforms.uSwayK = SWAY.k; sh.uniforms.uSwayDir = SWAY.dir;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aSway; uniform float uSwayT, uSwayK; uniform vec2 uSwayDir;")
      .replace("#include <project_vertex>", `
        vec4 swW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          swW = instanceMatrix * swW;
        #endif
        swW = modelMatrix * swW;
        if (aSway.y > 0.5) {
          float hk = clamp((swW.y - aSway.x) / aSway.y, 0.0, 1.2); hk *= hk;
          float T = uSwayT, gust = 0.55 + 0.45 * sin(T * 0.55 - dot(swW.xz, uSwayDir) * 0.07);
          float A = (aSway.y + 2.0) * (0.006 + 0.028 * uSwayK) * gust;
          float w = sin(T * (2.6 - aSway.y * 0.06) + aSway.z) + 0.35 * sin(T * 3.7 + aSway.z * 1.7);
          vec2 off = uSwayDir * (A * w + aSway.y * 0.012 * uSwayK * gust) + vec2(-uSwayDir.y, uSwayDir.x) * A * 0.35 * sin(T * 1.3 + aSway.z * 2.3);
          swW.xz += off * hk;
        }
        vec4 mvPosition = viewMatrix * swW;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => (key ? key.call(material) : "") + "sway";
  material.needsUpdate = true;
  return material;
}
export function swayGeo(geo, n) {
  const g = new THREE.BufferGeometry();
  g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox;
  g.setAttribute("aSway", new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3));
  g.userData.base = geo;
  return g;
}
function paint(size, fn) { const c = document.createElement("canvas"); c.width = c.height = size; fn(c.getContext("2d"), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export const TREE = {
  trunk: trunkGeo(),
  limb: (() => { const g = new THREE.CylinderGeometry(0.55, 1, 1, 6, 3).translate(0, 0.5, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 4) * 0.6); }
    g.computeVertexNormals(); const c = new Float32Array(p.count * 3).fill(0.9); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; })(),
  cone: spruceTierCards(16), blob: leafClumpCards(22, 1), coneFar: spruceTierCards(9), blobFar: leafClumpCards(10, 0),
  trunkMat: new THREE.MeshStandardMaterial({ color: 0x6a4e3a, roughness: 0.96, vertexColors: true }),
  birchMat: new THREE.MeshStandardMaterial({ color: 0xe4e0d4, roughness: 0.86, vertexColors: true }),
  spruceMat: new THREE.MeshStandardMaterial({ map: FOL.needle, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x2d5436, roughness: 0.86, vertexColors: true }),
  pineMat: new THREE.MeshStandardMaterial({ map: FOL.needle, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x3b6230, roughness: 0.88, vertexColors: true }),
  leafMat: new THREE.MeshStandardMaterial({ map: FOL.leaf, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x66883c, roughness: 0.84, vertexColors: true }),
  oakMat: new THREE.MeshStandardMaterial({ map: FOL.leaf, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x3a5d26, roughness: 0.86, vertexColors: true }),
};
TREE.acaciaMat = TREE.jungleMat = TREE.scrubMat = TREE.palmMat = TREE.oakMat; TREE.palmTrunkMat = TREE.trunkMat; TREE.frond = TREE.limb;
for (const k of ["spruceMat", "pineMat", "leafMat", "oakMat"]) translucent(TREE[k], k === "spruceMat" || k === "pineMat" ? 0.7 : 1.0);
let _barkTex = null;
// (a birch's: no photograph of one to be had free, so painted — white, its lenticels the short dark dashes running across
//  the trunk, here and there the black diamond scar of a branch long gone, and the bark's papery sheen uneven)
let _birchTex = null;
function birchBarkTex() {
  if (_birchTex) return _birchTex;
  const r = rng(131), t = paint(512, (g, S) => {
    g.fillStyle = "#f1eee6"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "200,195,182" : "255,255,252"},${0.2 + r() * 0.3})`; g.fillRect(r() * S, r() * S, 20 + r() * 80, 2 + r() * 6); }
    for (let i = 0; i < 480; i++) { const x = r() * S, y = r() * S, w = 8 + r() * (r() < 0.18 ? 70 : 26), h = 1.6 + r() * 3.4; g.fillStyle = `rgba(30,27,24,${0.55 + r() * 0.4})`; g.fillRect(x, y, w, h); if (x + w > S) g.fillRect(x - S, y, w, h); }
    for (let i = 0; i < 9; i++) { const x = r() * S, y = r() * S, w = 10 + r() * 18; g.fillStyle = "rgba(26,23,21,0.9)"; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - w * 0.45); g.lineTo(x + w, y); g.lineTo(x, y + w * 0.45); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.shared = true;
  return (_birchTex = t);
}
export function addBark(material, birch = false) {
  if (typeof document === "undefined") return material;
  _barkTex ??= ["log_bark", "log_bark_n"].map((n, i) => { const t = new THREE.TextureLoader().load("art/tex/" + n + ".jpg"); if (!i) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.shared = true; return t; });
  addHook(material, sh => {
    sh.uniforms.uBark = { value: birch ? birchBarkTex() : _barkTex[0] }; sh.uniforms.uBarkN = { value: _barkTex[1] };
    if (birch) sh.defines = { ...(sh.defines || {}), BARK_BIRCH: "" };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBLocal; varying vec2 vBS;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vBLocal = position; vBS = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        #ifdef USE_INSTANCING
          vBS *= vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBLocal; varying vec2 vBS; uniform sampler2D uBark, uBarkN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        // (round it: as many times as its girth at the foot holds a hand-span of bark plates, at least twice)
        float bN = max(2.0, floor(6.2832 * 0.3 * vBS.x / 0.55 + 0.5));
        float bA = atan(vBLocal.z, vBLocal.x), bA2 = atan(-vBLocal.z, -vBLocal.x);
        vec2 bUv = vec2(bA / 6.2832 * bN, vBLocal.y * vBS.y / 0.75);
        // (the slope of the angle across the pixel, from whichever of two angles has no seam here: where the wrap meets
        //  itself, one jumps a whole turn and would blur the bark to a grey line)
        vec2 bD1 = vec2(dFdx(bA), dFdy(bA)), bD2 = vec2(dFdx(bA2), dFdy(bA2));
        vec2 bDa = (abs(bD1.x) + abs(bD1.y) < abs(bD2.x) + abs(bD2.y) ? bD1 : bD2) * bN / 6.2832;
        vec2 bGx = vec2(bDa.x, dFdx(bUv.y)), bGy = vec2(bDa.y, dFdy(bUv.y));
        vec3 bC = textureGrad(uBark, bUv, bGx, bGy).rgb;
        #ifdef BARK_BIRCH
          diffuseColor.rgb *= bC * 1.06;
          // (and at its foot the white gives way to the old tree's dark, cracked bark, ragged at its upper edge)
          float bH = vBLocal.y * vBS.y;
          diffuseColor.rgb *= mix(vec3(0.3, 0.27, 0.24), vec3(1.0), smoothstep(0.2, 0.9 + 0.35 * sin(bA * 3.0 + 1.0) + 0.2 * sin(bA * 7.0), bH));
        #else
          // (as a change about the bark's own mean — its linear mean, as the sample is: divided by the mean as stored, in
          //  sRGB, every trunk came out a third as bright as it should, and blue: navy-black pines and spruces)
          diffuseColor.rgb *= mix(vec3(1.0), bC / vec3(0.121, 0.088, 0.063), 0.9);
        #endif`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec3 bq0 = dFdx(-vViewPosition), bq1 = dFdy(-vViewPosition); vec2 bs0 = bGx, bs1 = bGy;
          vec3 bq1p = cross(bq1, normal), bq0p = cross(normal, bq0);
          vec3 bT = bq1p * bs0.x + bq0p * bs1.x, bB = bq1p * bs0.y + bq0p * bs1.y;
          float bDet = max(dot(bT, bT), dot(bB, bB)), bSc = bDet == 0.0 ? 0.0 : inversesqrt(bDet);
          vec3 bMap = textureGrad(uBarkN, bUv, bGx, bGy).xyz * 2.0 - 1.0; bMap.xy *= 1.3 * faceDirection;
          #ifdef BARK_BIRCH
            bMap.xy *= 0.25;   // (a birch's bark is smooth: only a little of the pine's relief, for its papery unevenness)
          #endif
          normal = normalize(mat3(bT * bSc, bB * bSc, normal) * bMap);
        }`);
  }, birch ? "birch" : "bark");
  material.needsUpdate = true;
  return material;
}
addBark(TREE.trunkMat); addBark(TREE.birchMat, true);
for (const k of ["trunkMat", "birchMat", "spruceMat", "pineMat", "leafMat", "oakMat"]) addSway(TREE[k]);
const SPRUCE_TIERS = [[0.14, 1.0, 0.3], [0.26, 0.86, 0.28], [0.38, 0.72, 0.26], [0.5, 0.58, 0.24], [0.62, 0.44, 0.22], [0.73, 0.3, 0.2], [0.83, 0.17, 0.17]];

// Instanced forest: returns meshes to add; `list` is [{x,y,z,h,kind,rot}]
export function forestInstances(list, far = false) {
  const CONE = far ? TREE.coneFar : TREE.cone, BLOB = far ? TREE.blobFar : TREE.blob;
  // (far off, a spruce is four tiers rather than seven, each a little deeper)
  const TIERS = far ? [0, 2, 4, 6].map(i => { const [y, w, th] = SPRUCE_TIERS[i]; return [y, w, th * 1.55]; }) : SPRUCE_TIERS;
  const dummy = new THREE.Object3D();
  const kinds = { spruce: [], pine: [], birch: [], oak: [], acacia: [], jungle: [], palm: [], scrub: [] };
  for (const t of list) (kinds[t.kind] || kinds.spruce).push(t);
  const out = [];
  const col = new THREE.Color();
  // no two trees quite the same green
  const tint = (m, i, hex, seed, dl = 0.07, dh = 0.02) => {
    const a = Math.sin(seed * 12.9898) * 43758.5453, f = a - Math.floor(a);
    const b = Math.sin(seed * 78.233) * 12543.123, g = b - Math.floor(b);
    col.set(0xffffff).offsetHSL((g - 0.5) * dh, 0, (f - 0.5) * dl * 2);
    m.setColorAt(i, col);
  };
  const nTr = kinds.spruce.length + kinds.pine.length + kinds.oak.length + kinds.acacia.length + kinds.jungle.length;
  const trunks = new THREE.InstancedMesh(swayGeo(TREE.trunk, nTr), TREE.trunkMat, nTr);
  const birchTr = new THREE.InstancedMesh(swayGeo(TREE.trunk, kinds.birch.length), TREE.birchMat, kinds.birch.length);
  // (each piece of a tree gets the tree's own sway: its foot, its height, its beat)
  const sway = (m, i, t) => { const a = m.geometry.attributes.aSway.array; a[i * 3] = t.y - 0.2; a[i * 3 + 1] = t.h; a[i * 3 + 2] = (t.x * 0.37 + t.z * 0.61) % 6.283; };
  let ti = 0;
  const NT = TIERS.length;
  const spruceC = new THREE.InstancedMesh(swayGeo(CONE, kinds.spruce.length * NT), TREE.spruceMat, kinds.spruce.length * NT);
  let si = 0;
  for (const t of kinds.spruce) {
    const lean = Math.sin(t.rot * 3.7) * 0.03;
    dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(lean, t.rot, 0); dummy.scale.set(1.1, t.h * 0.55, 1.1); dummy.updateMatrix();
    sway(trunks, ti, t); trunks.setMatrixAt(ti++, dummy.matrix); (t.slots ??= []).push([trunks, ti - 1]);
    const seed = t.x * 0.37 + t.z * 1.13;
    for (let i = 0; i < NT; i++) {
      const [y, wf, th] = TIERS[i];
      const w = wf * t.h * 0.26 * (1 + Math.sin(seed + i * 2.1) * 0.07);
      dummy.position.set(t.x + Math.sin(t.rot) * lean * t.h * y, t.y + t.h * y, t.z + Math.cos(t.rot) * lean * t.h * y);
      dummy.scale.set(w, t.h * th, w); dummy.rotation.set(0, t.rot + i * 1.7, 0); dummy.updateMatrix();
      sway(spruceC, si, t); spruceC.setMatrixAt(si, dummy.matrix); t.slots.push([spruceC, si]);
      tint(spruceC, si++, 0, seed);
    }
  }
  // Scots pine: a tall bare trunk and a flat, broken crown
  // (the crown the top third of it: a flat-topped head, and boughs standing out from the trunk under it, each its own
  //  cloud of needles, flattish but with body to it (pressed thinner, they read from below as so many saucers) — not
  //  one blob on a stick)
  const PN = 7, pineB = new THREE.InstancedMesh(swayGeo(BLOB, kinds.pine.length * PN), TREE.pineMat, Math.max(1, kinds.pine.length * PN));
  // (and each of those clouds borne on its own limb out of the trunk, in the trunk's bark: they hung in the air beside it)
  const pineL = new THREE.InstancedMesh(swayGeo(TREE.limb, kinds.pine.length * (PN - 1)), TREE.trunkMat, Math.max(1, kinds.pine.length * (PN - 1)));
  const _ld = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  let pi = 0, pl = 0;
  for (const t of kinds.pine) {
    dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(Math.sin(t.rot * 4.1) * 0.04, t.rot, 0); dummy.scale.set(1.0, t.h * 0.9, 1.0); dummy.updateMatrix();
    sway(trunks, ti, t); trunks.setMatrixAt(ti++, dummy.matrix); (t.slots ??= []).push([trunks, ti - 1]);
    const seed = t.x * 0.53 + t.z * 0.91;
    for (let i = 0; i < PN; i++) {
      const a = t.rot + i * 2.2 + Math.sin(seed + i) * 0.4, rad = i === 0 ? 0 : t.h * (0.09 + (i % 3) * 0.035);
      const w = t.h * (i === 0 ? 0.2 : 0.12 + (i % 2) * 0.03);
      const hy = i === 0 ? 0.9 : 0.66 + ((i * 0.37 + Math.sin(seed * 3 + i) * 0.1) % 0.24);
      dummy.position.set(t.x + Math.cos(a) * rad, t.y + t.h * hy, t.z + Math.sin(a) * rad);
      dummy.scale.set(w, w * (i === 0 ? 0.66 : 0.58 + (i % 3) * 0.05), w * 0.85); dummy.rotation.set(Math.sin(seed + i * 1.3) * 0.12, a, 0); dummy.updateMatrix();
      sway(pineB, pi, t); pineB.setMatrixAt(pi, dummy.matrix); t.slots.push([pineB, pi]);
      tint(pineB, pi++, 0, seed);
      if (i > 0) {
        // (from the trunk a little below the cloud, rising out to its middle; thinner the higher up the tree)
        const y0 = t.y + t.h * hy - w * 0.35, ex = Math.cos(a) * rad * 0.92, ez = Math.sin(a) * rad * 0.92, ey = w * 0.3;
        _ld.set(ex, ey, ez); const L = _ld.length(); _ld.normalize();
        dummy.position.set(t.x, y0, t.z); dummy.quaternion.setFromUnitVectors(_up, _ld);
        const th = 0.09 + t.h * 0.006 * (1.1 - hy); dummy.scale.set(th, L, th); dummy.updateMatrix();
        sway(pineL, pl, t); pineL.setMatrixAt(pl, dummy.matrix); t.slots.push([pineL, pl++]);
      }
    }
  }
  // birch: a pale trunk and a loose, many-clumped crown
  // (nine smaller clumps up a tall oval, widest a little below the middle: six big balls round a trunk stood like a
  //  lollipop, or two of them like a pair of ears)
  const BN = 9, leaves = new THREE.InstancedMesh(swayGeo(BLOB, kinds.birch.length * BN), TREE.leafMat, Math.max(1, kinds.birch.length * BN));
  let li = 0, bi = 0;
  for (const t of kinds.birch) {
    dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.set(0.5, t.h * 0.78, 0.5); dummy.updateMatrix();
    sway(birchTr, bi, t); birchTr.setMatrixAt(bi++, dummy.matrix); (t.slots ??= []).push([birchTr, bi - 1]);
    const seed = t.x * 0.71 + t.z * 0.29;
    for (let i = 0; i < BN; i++) {
      const f = i / (BN - 1), bulge = Math.sin(Math.PI * (0.2 + 0.72 * f)), jit = (Math.sin(seed * 3.1 + i * 7.7) * 0.5 + 0.5);
      const a = t.rot + i * 2.4 + Math.sin(seed + i) * 0.5, rad = i === BN - 1 ? 0 : t.h * (0.025 + 0.065 * bulge) * (0.7 + 0.6 * jit);
      dummy.position.set(t.x + Math.cos(a) * rad, t.y + t.h * (0.5 + f * 0.46), t.z + Math.sin(a) * rad);
      const w = t.h * (0.065 + 0.05 * bulge) * (0.85 + 0.3 * jit); dummy.scale.set(w, w * 1.05, w); dummy.rotation.set(0, a, 0); dummy.updateMatrix();
      sway(leaves, li, t); leaves.setMatrixAt(li, dummy.matrix); t.slots.push([leaves, li]);
      tint(leaves, li++, 0, seed, 0.09, 0.03);
    }
  }
  // a crown of leaf clumps, of one kind, for each tree of it: each clump [height fraction, out from the trunk (fraction
  // of the height), width (fraction), flattening]
  const crown = (list, mat, clumps, trunk) => {
    const m = new THREE.InstancedMesh(swayGeo(BLOB, list.length * clumps(0).length), mat, Math.max(1, list.length * clumps(0).length)); let n = 0;
    for (const t of list) {
      if (trunk) { const [sx, sy] = trunk; dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(Math.sin(t.rot * 5) * 0.04, t.rot, 0); dummy.scale.set(sx, t.h * sy, sx); dummy.updateMatrix(); sway(trunks, ti, t); trunks.setMatrixAt(ti++, dummy.matrix); (t.slots ??= []).push([trunks, ti - 1]); }
      const seed = t.x * 0.47 + t.z * 0.83;
      clumps(t).forEach(([hy, out, wf, flat], i) => {
        const a = t.rot + i * 2.39, w = t.h * wf * (1 + Math.sin(seed + i * 1.3) * 0.1);
        dummy.position.set(t.x + Math.cos(a) * out * t.h, t.y + t.h * hy, t.z + Math.sin(a) * out * t.h);
        dummy.scale.set(w, w * flat, w); dummy.rotation.set(0, a, 0); dummy.updateMatrix();
        sway(m, n, t); m.setMatrixAt(n, dummy.matrix); (t.slots ??= []).push([m, n]); tint(m, n++, 0, seed, 0.08, 0.03);
      });
    }
    m.count = n; return m;
  };
  // the oak: a stout trunk and a broad, rounded crown
  // (as broad as it's high, the crown coming down low on a short thick bole)
  const OAK = () => [[0.74, 0, 0.3, 0.75], [0.58, 0.23, 0.24, 0.7], [0.63, 0.25, 0.22, 0.7], [0.55, 0.24, 0.23, 0.68], [0.68, 0.21, 0.22, 0.75], [0.86, 0.1, 0.22, 0.7], [0.5, 0.27, 0.18, 0.62], [0.76, 0.2, 0.2, 0.72]];
  const oakC = crown(kinds.oak, TREE.oakMat, OAK, [1.45, 0.46]);
  // the acacia: a thin trunk, and its crown flat as a table, wide over the grass
  const ACA = () => [[0.66, 0, 0.42, 0.2], [0.62, 0.26, 0.3, 0.2], [0.64, 0.28, 0.28, 0.18], [0.6, 0.24, 0.26, 0.22], [0.68, 0.14, 0.26, 0.18]];
  const acaC = crown(kinds.acacia, TREE.acaciaMat, ACA, [0.65, 0.62]);
  // the rain forest's giant: a tall straight bole, the crown spread high up, a lower storey of leaves under it
  const JUN = () => [[0.95, 0, 0.2, 0.55], [0.9, 0.13, 0.17, 0.5], [0.92, 0.14, 0.16, 0.5], [0.88, 0.12, 0.16, 0.55], [0.55, 0.12, 0.11, 0.7], [0.45, 0.1, 0.1, 0.7]];
  const junC = crown(kinds.jungle, TREE.jungleMat, JUN, [1.35, 0.88]);
  // desert scrub: no trunk to speak of, a low tangle of grey-green
  const SCR = () => [[0.35, 0, 0.6, 0.7], [0.3, 0.3, 0.45, 0.65], [0.25, 0.32, 0.4, 0.6]];
  const scrC = crown(kinds.scrub, TREE.scrubMat, SCR, null);
  // the palm: a slender, leaning, ringed trunk, and a head of fronds arching out from the top
  const palmTr = new THREE.InstancedMesh(swayGeo(TREE.trunk, kinds.palm.length), TREE.palmTrunkMat, Math.max(1, kinds.palm.length));
  const fronds = new THREE.InstancedMesh(swayGeo(TREE.frond, kinds.palm.length * 9), TREE.palmMat, Math.max(1, kinds.palm.length * 9));
  let pti = 0, fi = 0;
  for (const t of kinds.palm) {
    const lean = 0.12 + Math.sin(t.rot * 3.1) * 0.08;
    dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(lean, t.rot, 0); dummy.scale.set(0.62, t.h, 0.62); dummy.updateMatrix();
    sway(palmTr, pti, t); palmTr.setMatrixAt(pti++, dummy.matrix); (t.slots ??= []).push([palmTr, pti - 1]);
    // (the top of the leaning trunk)
    const tx = t.x + Math.sin(t.rot) * Math.sin(lean) * t.h, tz = t.z + Math.cos(t.rot) * Math.sin(lean) * t.h, ty = t.y - 0.2 + Math.cos(lean) * t.h;
    const seed = t.x * 0.61 + t.z * 0.37;
    for (let i = 0; i < 9; i++) {
      const a = t.rot + i * (Math.PI * 2 / 9) + Math.sin(seed + i) * 0.2, L = t.h * (0.42 + Math.sin(seed * 2 + i) * 0.06);
      dummy.position.set(tx, ty, tz); dummy.rotation.set(0, a, (Math.sin(seed + i * 1.7) - 0.3) * 0.25); dummy.scale.set(L, L, L); dummy.updateMatrix();
      sway(fronds, fi, t); fronds.setMatrixAt(fi, dummy.matrix); t.slots.push([fronds, fi]); tint(fronds, fi++, 0, seed, 0.08, 0.03);
    }
  }
  palmTr.count = pti; fronds.count = fi; pineB.count = pi; pineL.count = pl; leaves.count = li;
  // (a kind with no trees of it in the patch left out: drawn empty, it was a draw of nothing, and a battle's patches of
  //  wood had a dozen kinds each)
  for (const m of [trunks, birchTr, spruceC, pineB, pineL, leaves, oakC, acaC, junC, scrC, palmTr, fronds]) { if (m.count === 0) { m.dispose(); continue; } m.userData.far = far; m.castShadow = !far && m !== trunks && m !== birchTr && m !== palmTr && m !== pineL; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); out.push(m); }
  return out;
}
