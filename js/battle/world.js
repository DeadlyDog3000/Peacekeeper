// PEACEKEEPER — the battlefield: a village on the steppe in late autumn, under an overcast sky. Rolling fields, a dirt
// road through the middle, whitewashed and yellow plaster houses with tin and slate roofs, plank fences round the
// gardens, a checkpoint of concrete blocks and sandbags at its southern edge, power poles along the road, orchards
// and shelter belts of trees. Everything solid is also a box in COLLIDE (for walking into) and many in BLOCK (for
// bullets and eyes).
//
// Textures and props: Poly Haven (CC0). Sky: Poly Haven's Kloofendal Overcast (CC0).
import * as THREE from "three";
import { forestInstances, SWAY } from "./trees.js";
import { TH } from "./theatre.js";
import { ME as NAT } from "../nation.js";
import { GLTFLoader } from "../../lib/loaders/GLTFLoader.js";
import { mergeGeometries } from "../../lib/utils/BufferGeometryUtils.js";
import { MeshoptSimplifier } from "../../lib/libs/meshopt_simplifier.module.js";
import { flagCanvas } from "../flags.js";
import { GFX } from "../gfx.js";
import { m2Gun } from "./mg.js";
import * as DO from "./doors.js";

export const SIZE = 1200;
// the ground the fight may cover: past LIMIT the radio calls you back, past EDGE nothing goes on (no man, tank or aircraft)
export const LIMIT = 470, EDGE = 500;
export const COLLIDE = [], BLOCK = [];   // {min: Vector3, max: Vector3, mat: "wall"|"metal"|"wood"|"dirt"}
export const COVER = [];
// the houses as places to go into: the room inside the walls (its floor, its turn), the door from outside and inside
export const INTERIORS = [];                  // places to fight from: {p: Vector3, face: yaw toward the south (the attackers)}
let rng = mulberry(7);
export { TH };
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = (a, b) => a + (b - a) * rng();

// ---------------------------------------------------------------------------------------------------- the land
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v) + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v; }
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3) * 0.17;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const roadX = z => 5 * Math.sin(z * 0.011) + 2 * Math.sin(z * 0.031 + 1);
// the forward operating base: a walled square south of the tree belt, west of the road, its gate toward the village.
// Defending a town (?kind=defend) the town is yours: the base is in it, in the south-west of the streets, its gate
// opening onto them, and the houses that stood there gone to make room
export const DEFENDING = typeof location !== "undefined" && /[?&]kind=defend(&|$)/.test(location.search);
const BASE_Z = DEFENDING ? -45 : -250;
export const BASE = { x: roadX(BASE_Z) - 18, z: BASE_Z, hw: 14, hd: 11 };
// the camp round it: one HESCO perimeter, the walled square its keep; the helipads in the west yard, the motor pool in
// the south yard with a vehicle gate onto the road, a gate north out of the west yard; all of it levelled
export const CAMP = { x0: BASE.x - 62, x1: BASE.x + BASE.hw, z0: BASE.z - 46, z1: BASE.z + BASE.hd };
// the base's motor pool, on every front and with every vehicle: the big pad and the Little Bird's in
// the west yard, the lot (a tank bay, two Humvee bays) in the south yard
export const MOTOR = { tank: true, heli: true,
  pad: { x: BASE.x - 38, z: BASE.z - 6 }, small: { x: BASE.x - 38, z: BASE.z - 30 }, lot: { x: BASE.x, z: BASE.z - 28 } };
export const inCamp = (x, z, m = 0) => x > CAMP.x0 - m && x < CAMP.x1 + m && z > CAMP.z0 - m && z < CAMP.z1 + m;
const FLATS = [{ x: (CAMP.x0 + CAMP.x1) / 2, z: (CAMP.z0 + CAMP.z1) / 2, hw: (CAMP.x1 - CAMP.x0) / 2 + 2, hd: (CAMP.z1 - CAMP.z0) / 2 + 2, at: [BASE.x, BASE.z] },
  // (the ground in front of the north wall cleared to the base's level: the machine guns' field of fire, no bank under
  //  their muzzles)
  { x: BASE.x, z: CAMP.z1 + 9, hw: BASE.hw + 3, hd: 9, at: [BASE.x, BASE.z] }];
const flatK = (F, x, z) => (1 - smooth(F.hw - 1, F.hw + 7, Math.abs(x - F.x))) * (1 - smooth(F.hd - 1, F.hd + 7, Math.abs(z - F.z)));
export function height(x, z, y) {
  // (in the open block of flats' stairwell or on its roof, given how high he is: stairwell())
  if (y !== undefined) for (const s of FLIGHTS) { const v = s.at(x, z, y); if (v !== null) return v; }
  // (inside a house: its floor)
  for (const F of INTERIORS) { const dx = x - F.x, dz = z - F.z; if (dx * dx + dz * dz > F.r2) continue;
    const lx = dx * F.c - dz * F.s, lz = dx * F.s + dz * F.c; if (Math.abs(lx) < F.hw && Math.abs(lz) < F.hd) return F.y; }
  // (at a house's door: the threshold, the step outside it, and the flight down to the ground from one standing high)
  for (const t of STAIRS) { const dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz > t.r2) continue;
    const lx = dx * t.c - dz * t.s, lz = dx * t.s + dz * t.c; if (Math.abs(lx - t.lx) > t.hw || lz < t.z0 || lz > t.z1) continue;
    return lz <= t.zl || t.z1 <= t.zl ? t.top : t.top + (t.foot - t.top) * (lz - t.zl) / (t.z1 - t.zl); }
  // (on a slab laid over the ground — the helipads, the motor pool's lot: its top, with a short step up at the edge)
  for (const s of SLABS) { const d = Math.max(Math.abs(x - s.x) - s.hw, Math.abs(z - s.z) - s.hd); if (d <= 0) return s.top; if (d < 0.2) { const g = ground(x, z); return s.top + (g - s.top) * d / 0.2; } }
  return ground(x, z);
}
export const FLIGHTS = [];   // the open blocks' stairwells: stairwell()
export const roofAt = (x, z) => { for (const s of FLIGHTS) { const v = s.roof(x, z); if (v !== null) return v; } return null; };
export const SLABS = [];   // { x, z, hw, hd, top }: added once the ground itself is built
// the houses' doorsteps: { x, z, c, s (the house's turn), lx, hw (across the door), z0 (the threshold, inside the wall),
// zl (the step's edge), z1 (the stairs' foot), top (the floor), foot (the ground there), r2 }
export const STAIRS = [];
function ground(x, z) {
  let h = rawHeight(x, z);
  for (const F of FLATS) { const f = flatK(F, x, z); if (f > 0) h = h * (1 - f) + F.h * f; }
  return h;
}
// the front's own ground: shell holes in the fields (never on the road, in the base or in a house), the mines' spoil
// heaps, a river across the north (waist-deep: it can be waded), its shore flooded on the Dnipro
const CRATERS = (() => { const r = mulberry(TH.seed * 13 + 1), out = [];
  for (let i = 0; out.length < (TH.craters || 0) && i < 400; i++) { const x = (r() - 0.5) * 300, z = -150 + r() * 270, rad = 1.6 + r() * 2.8;
    if (Math.abs(x - roadX(z)) < 8 || Math.hypot(x - BASE.x, z - BASE.z) < 30 || inCamp(x, z, 12) || (Math.abs(x - roadX(z)) < 30 && z > -60 && z < 62)) continue; out.push([x, z, rad]); }
  return out; })();
// the village's side street: a dirt lane off the main road between the house rows, west out past the gardens (to the
// back houses in a town) and east to the barn's yard; laneD is how far a point is from its middle
export const LANES = !{ farm: 1, fields: 1, hamlet: 1 }[TH.layout] ? [{ z: 3, x0: TH.dense ? -60 : -40, x1: 39, hw: 2.3 }] : [];
const laneZ = (l, x) => l.z + smooth(32, 42, Math.abs(x)) * 1.1 * Math.sin(x * 0.06);
export function laneD(x, z) { let d = 1e9; for (const l of LANES) { const dx = Math.max(l.x0 - x, 0, x - l.x1); d = Math.min(d, Math.hypot(dx, Math.abs(z - laneZ(l, x))) - l.hw); } return d; }
export const WATER = TH.river ? { z: TH.river.z, y: -0.7, w: TH.river.flood ? 26 : 9 } : null;
function features(x, z, h) {
  for (const [cx, cz, r] of CRATERS) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.6) h += d < 1 ? -0.85 * r * 0.45 * (1 - d * d) : 0.22 * r * 0.3 * Math.sin((d - 1) / 0.6 * Math.PI); }
  if (TH.slag) for (const [sx, sz, hh, rr] of TH.slag) { const d = Math.hypot(x - sx, z - sz) / rr; if (d < 1.4) h = Math.max(h, h * 0.3 + hh * Math.pow(Math.max(0, 1 - d * 0.75), 1.6) * (0.92 + fbm(x * 0.08, z * 0.08) * 0.16)); }
  if (WATER) { const d = Math.abs(z - WATER.z), k = 1 - smooth(WATER.w, WATER.w + 10, d); h = h * (1 - k) + Math.min(h, WATER.y - (TH.river.flood ? 0.35 : 1.0) * (1 - smooth(0, WATER.w, d)) - 0.1) * k; }
  return h;
}
function rawHeight(x, z) {
  const big = (fbm(x * 0.009 + 3, z * 0.009) - 0.5) * 16 * TH.hills, small = (fbm(x * 0.06, z * 0.06) - 0.5) * 0.9;
  const out = smooth(55, 120, Math.hypot(x * 0.85, z * 0.6));          // 0 in the village, 1 out in the fields
  let h = big * (0.18 + 0.82 * out) + small;
  // the road's bed, graded: the ground's slow lie kept, its bumps taken out, crowned to shed the rain; the lane's too
  const dr = Math.abs(x - roadX(z)), rk = 1 - smooth(4.0, 8.5, dr), bed = big * (0.18 + 0.82 * out) - 0.16 - 0.07 * Math.min(1, (dr / 3.35) ** 2);
  h = h * (1 - rk) + bed * rk;
  if (LANES.length) { const ld = laneD(x, z), lk = 1 - smooth(0.4, 3.5, ld); if (lk > 0) h = h * (1 - lk) + (big * (0.18 + 0.82 * out) - 0.12 - 0.05 * Math.min(1, Math.max(0, ld + 2.3) / 2.3)) * lk; }
  return features(x, z, h);
}
for (const F of FLATS) F.h = rawHeight(...(F.at || [F.x, F.z])) + 0.05;
const splatAt = (x, z) => {
  const road = Math.max(1 - smooth(3.4, 5.4, Math.abs(x - roadX(z))), LANES.length ? 1 - smooth(-0.2, 1.0, laneD(x, z)) : 0);
  let mud = Math.min(1, smooth(0.58, 0.72, fbm(x * 0.03 + 9, z * 0.03)) * 0.8 * TH.mud);
  for (const [cx, cz, r] of CRATERS) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.9) mud = Math.max(mud, 1 - smooth(1.0, 1.9, d)); }
  if (WATER) mud = Math.max(mud, 1 - smooth(WATER.w, WATER.w + 8, Math.abs(z - WATER.z)));
  const dry = smooth(0.35, 0.75, fbm(x * 0.015 - 4, z * 0.015 + 2));
  let slag = 0; if (TH.slag) for (const [sx, sz, , rr] of TH.slag) slag = Math.max(slag, 1 - smooth(0.9, 1.25, Math.hypot(x - sx, z - sz) / rr));
  return [road, mud, dry, slag];
};
// what's underfoot, as it's drawn: boards in a house, earth in a barn, concrete on the pads and the lot, the river, the
// road's packed dirt, mud and spoil heaps, grass (fx.js stepSound)
export function groundAt(x, z) {
  const F = houseAt({ x, z }); if (F) return F.earth ? "dirt" : "wood";
  if (SLABS.some(s => Math.abs(x - s.x) < s.hw && Math.abs(z - s.z) < s.hd)) return "stone";
  if (WATER && Math.abs(z - WATER.z) < WATER.w + 12 && height(x, z) < WATER.y) return "water";
  { const dr = Math.abs(x - roadX(z)); if (dr < ROAD_HW || (dr < PAVE_HW && inTown(z)) || (LANES.length && laneD(x, z) < -0.1)) return "stone"; }
  const [road, mud, , slag] = splatAt(x, z);
  return slag > 0.5 ? "stone" : road > 0.5 ? "dirt" : mud > 0.45 ? "mud" : "grass";
}

// ---------------------------------------------------------------------------------------------------- textures
const TL = new THREE.TextureLoader();
const texCache = {};
function tex(name, kind, rep = 1) {
  const k = name + kind; if (texCache[k]) return texCache[k];
  const t = TL.load(`models/tex/${name}_${kind}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (kind === "diff") t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[k] = t);
}
const matCache = {};
function pbr(name, opts = {}) {
  const key = name + JSON.stringify(opts); if (matCache[key]) return matCache[key];
  const { metal, ...rest } = opts;
  const m = new THREE.MeshStandardMaterial({ map: tex(name, "diff"), normalMap: tex(name, "nor"), roughnessMap: tex(name, "arm"), aoMap: tex(name, "arm"), roughness: 1, metalness: 0, ...rest });
  // (the ARM map: ambient occlusion in red, roughness in green, metal in blue — three reads the right channels)
  if (metal) { m.metalnessMap = tex(name, "arm"); m.metalness = 1; }
  return (matCache[key] = m);
}
// box UVs in metres (tile: how many metres one copy of the texture covers)
function boxGeo(w, h, d, tile = 2.5) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const [a, b] = nx > 0.5 ? [p.getZ(i), p.getY(i)] : ny > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, a / tile, b / tile); }
  g.setAttribute("uv1", uv.clone());
  return g;
}

// ---------------------------------------------------------------------------------------------------- the sky
// the HDR sky, read here (Radiance RGBE, run-length coded scanlines) — no loader for it ships with this three
async function loadHDR(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let pos = 0; const line = () => { let s = ""; while (pos < buf.length && buf[pos] !== 10) s += String.fromCharCode(buf[pos++]); pos++; return s; };
  let l; while ((l = line()) !== "") {}
  const [, h, , w] = line().split(" ").map((v, i) => i % 2 ? +v : v);
  const W = +w, H = +h, data = new Uint16Array(W * H * 4), scan = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    pos += 4;   // (2, 2, width hi, width lo)
    for (let c = 0; c < 4; c++) { let x = 0; while (x < W) { let n = buf[pos++];
      if (n > 128) { n -= 128; const v = buf[pos++]; while (n--) scan[(x++) * 4 + c] = v; } else while (n--) scan[(x++) * 4 + c] = buf[pos++]; } }
    for (let x = 0; x < W; x++) { const e = scan[x * 4 + 3], f = e ? Math.pow(2, e - 136) : 0, o = ((H - 1 - y) * W + x) * 4;
      data[o] = THREE.DataUtils.toHalfFloat(scan[x * 4] * f); data[o + 1] = THREE.DataUtils.toHalfFloat(scan[x * 4 + 1] * f); data[o + 2] = THREE.DataUtils.toHalfFloat(scan[x * 4 + 2] * f); data[o + 3] = 15360; }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.flipY = false;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// the Middle East's sky: not the Ukrainian overcast, but a clear sky bleached by the dust: pale blue at the top, warm
// white haze at the horizon, a bright smudge where the sun is. Painted to the same brightness as the overcast it stands
// in for (its upper half's average), so the exposure, the fog and the night all work the same
function desertSky(ref) {
  const half = v => THREE.DataUtils.fromHalfFloat(v);
  let sum = 0, n = 0; { const d = ref.image.data, W = ref.image.width, H = ref.image.height;
    for (let y = H >> 1; y < H; y += 4) for (let x = 0; x < W; x += 8) { const o = (y * W + x) * 4; sum += 0.2126 * half(d[o]) + 0.7152 * half(d[o + 1]) + 0.0722 * half(d[o + 2]); n++; } }
  const W = 512, H = 256, data = new Uint16Array(W * H * 4), px = new Float32Array(W * H * 3), sun = new THREE.Vector3(-60, 90, -50).normalize();
  const zen = [0.13, 0.3, 0.7], hz = [0.98, 0.88, 0.72], gnd = [0.52, 0.42, 0.31], dir = new THREE.Vector3();
  let mine = 0, m = 0;
  for (let j = 0; j < H; j++) { const th = (j / (H - 1) - 0.5) * Math.PI, y = Math.sin(th), cy = Math.cos(th);
    for (let i = 0; i < W; i++) { const ph = (i / W - 0.5) * Math.PI * 2; dir.set(Math.cos(ph) * cy, y, Math.sin(ph) * cy);
      const up = Math.max(0, y), k = Math.pow(up, 0.32), cs = Math.max(0, dir.dot(sun)), glow = Math.pow(cs, 8) * 0.9 + Math.pow(cs, 120) * 4 + Math.pow(cs, 900) * 30;
      const o = (j * W + i) * 3;
      for (let c = 0; c < 3; c++) px[o + c] = y >= 0 ? hz[c] + (zen[c] - hz[c]) * k + glow * [1, 0.93, 0.8][c] : gnd[c] + (hz[c] - gnd[c]) * Math.exp(y * 14);
      if (j >= H >> 1 && !(j % 4) && !(i % 8)) { mine += 0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]; m++; } } }
  const s = (sum / n) / (mine / m) * 0.95;
  for (let p = 0; p < W * H; p++) { for (let c = 0; c < 3; c++) data[p * 4 + c] = THREE.DataUtils.toHalfFloat(px[p * 3 + c] * s); data[p * 4 + 3] = 15360; }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.flipY = false;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------------------------------- build
export async function buildWorld(scene, renderer, step = () => {}) {
  rng = mulberry(TH.seed);
  COLLIDE.length = BLOCK.length = COVER.length = 0; PLANT.length = BELTS.length = 0;
  step(0.1, "SURVEYING TERRAIN");
  const sky = ME ? desertSky(await loadHDR("models/tex/sky.hdr")) : await loadHDR("models/tex/sky.hdr");
  scene.background = sky; scene.backgroundIntensity = TH.sky * 0.85; scene.backgroundBlurriness = 0.0;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(sky).texture; scene.environmentIntensity = 0.75; pm.dispose();
  scene.fog = new THREE.FogExp2(TH.fog[0], TH.fog[1]);
  // the haze at the horizon: a shell round the eye in the fog's own colour, solid below the skyline and thinning up
  // into the sky, so the land never ends in a line against it (the sky itself takes no fog); and above, the overcast
  // darkening toward the top of the sky, as cloud does, so the sky is bright only low down and never one white sheet
  { const hz = new THREE.Mesh(new THREE.SphereGeometry(860, 48, 24), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(TH.fog[0]) }, dome: { value: new THREE.Color(ME ? 0x7d9cc2 : 0x3e4a57).lerp(new THREE.Color(TH.fog[0]), 0.25) }, domeK: { value: TH.domeK ?? (ME ? 0.3 : 0.55) } }, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
      vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 c, dome; uniform float domeK; varying vec3 vD; void main() { float e = normalize(vD).y; float h = 1.0 - smoothstep(-0.005, 0.14, e), d = smoothstep(0.06, 0.85, e) * domeK; gl_FragColor = vec4(mix(dome, c, h), max(h, d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    hz.name = "haze"; hz.frustumCulled = false; hz.renderOrder = -1; hz.onBeforeRender = (r, s, cam) => { hz.position.copy(cam.position); hz.updateMatrixWorld(); }; scene.add(hz); }
  // the light: a high, veiled sun from the south-west, the sky's grey from everywhere
  const sun = new THREE.DirectionalLight(TH.sun[0], TH.sun[1]); sun.position.set(-60, 90, -50);
  sun.castShadow = GFX.shadows; sun.shadow.mapSize.set(GFX.shadowMap || 1, GFX.shadowMap || 1); const sc = sun.shadow.camera; sc.left = sc.bottom = -55; sc.right = sc.top = 55; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  // (in the Middle East the sky's light warm and blue, the ground's the sand's, thrown back up)
  scene.add(ME ? new THREE.HemisphereLight(0xc6d2de, 0x8a7050, 0.55) : new THREE.HemisphereLight(0xb9c4cc, 0x4a4434, 0.55));
  terrain(scene); water(scene); roads(scene);
  step(0.25, { farm: "BUILDING THE FARM", fields: "DIGGING THE TRENCHES", hamlet: "BUILDING THE HAMLET" }[TH.layout] || "BUILDING VILLAGE");
  const stat = new THREE.Group(); ({ farm, fields, hamlet }[TH.layout] || village)(stat);
  if (DEFENDING) clearCamp(stat);
  // (some towns have a compound behind them: the town's own, so always the same towns. Not in a town you hold)
  COMPOUND.on = false; if (!DEFENDING && !(WATER && Math.abs(WATER.z - 100) < WATER.w + 30) && (Q_.has("compound") || (!Q_.has("nocompound") && (TH.compound !== undefined ? TH.compound : rng() < 0.35)))) compound(stat);
  roadside(stat);
  fieldworks(stat, scene);
  step(0.4, "PLACING COVER");
  await props(scene, stat);
  await mergeStatic(stat, scene);
  scene.add(POOLS);
  DO.finish(LIVE);
  scene.add(LIVE);
  step(0.5, "PLANTING TREES");
  await trees(scene);
  grass(scene);
  return { sun };
}

function terrain(scene) {
  const N = 480, g = new THREE.PlaneGeometry(SIZE, SIZE, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, sp = new Float32Array(p.count * 4), uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z)); const s = splatAt(x, z); sp.set(s, i * 4); uv.setXY(i, x / 4, z / 4); }
  g.setAttribute("splat", new THREE.BufferAttribute(sp, 4)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: tex("leafy_grass", "diff"), normalMap: tex("leafy_grass", "nor"), roughness: 0.97, metalness: 0, normalScale: new THREE.Vector2(0.8, 0.8) });
  const T2 = { tDry: tex("sparse_grass", "diff"), tRoad: tex("dirt", "diff"), tMud: tex("brown_mud_02", "diff") };
  m.onBeforeCompile = sh => {
    for (const k in T2) sh.uniforms[k] = { value: T2[k] };
    sh.uniforms.uTint = { value: new THREE.Vector3(...TH.tint) }; sh.uniforms.uDry = { value: TH.dry };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vWp;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvSplat = splat; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tDry, tRoad, tMud; uniform vec3 uTint; uniform float uDry; varying vec4 vSplat; varying vec3 vWp;")
      .replace("#include <map_fragment>", `
        vec2 wuv = vWp.xz / 4.0;
        vec3 gA = texture2D(map, wuv).rgb, gB = texture2D(map, wuv * 0.23 + 0.31).rgb;
        vec3 grass = mix(gA, gB, 0.35);
        vec3 dry = texture2D(tDry, wuv * 0.8 + 0.17).rgb * vec3(1.08, 1.0, 0.82);
        float rx = 5.0 * sin(vWp.z * 0.011) + 2.0 * sin(vWp.z * 0.031 + 1.0);
        vec3 road = texture2D(tRoad, vec2((vWp.x - rx) / 6.0 + 0.5, vWp.z / 6.0)).rgb;
        vec3 mud = texture2D(tMud, wuv * 0.7).rgb;
        road = mix(vec3(dot(road, vec3(0.3, 0.59, 0.11))), road, 0.5) * vec3(0.92, 0.9, 0.86);
        vec3 col = mix(grass, dry, vSplat.z * uDry) * uTint;
        col = mix(col, mud, vSplat.y);
        // (the mines' spoil: black-grey shale, with the mud's grain in it)
        col = mix(col, vec3(dot(mud, vec3(0.3, 0.59, 0.11))) * vec3(0.55, 0.53, 0.52), vSplat.w);
        col = mix(col, road, smoothstep(0.0, 1.0, vSplat.x));
        // (big, slow changes of colour across the fields, so no copy of the texture is seen twice)
        float macro = texture2D(map, vWp.xz * 0.0071).g; col *= 0.82 + macro * 0.42;
        diffuseColor.rgb *= col;`);
  };
  const t = new THREE.Mesh(g, m); t.receiveShadow = true; t.name = "terrain"; scene.add(t);
  // (and past the map's edge the land goes on into the haze: the same ground, coarser, out to three times the map;
  // inside the map it sinks out of sight under the real terrain, and on the map's edge the two meet vertex to vertex)
  const SK = SIZE * 2.5, SN = 250, sk = new THREE.PlaneGeometry(SK, SK, SN, SN); sk.rotateX(-Math.PI / 2);
  { const q = sk.attributes.position, ssp = new Float32Array(q.count * 4), H = SIZE / 2 - 0.01;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), inside = Math.abs(x) < H && Math.abs(z) < H; q.setY(i, height(x, z) - (inside ? 4 : 0)); ssp.set(splatAt(x, z), i * 4); }
    sk.setAttribute("splat", new THREE.BufferAttribute(ssp, 4)); sk.computeVertexNormals(); }
  const skirt = new THREE.Mesh(sk, m); skirt.receiveShadow = true; skirt.name = "skirt"; scene.add(skirt);
}

// ---- houses
const WALLS = ["white_rough_plaster", "painted_plaster_wall", "blue_plaster_weathered", "yellow_plaster", "white_rough_plaster"];
const ROOFS = ["rusty_corrugated_iron", "grey_roof_01"];
// (the Middle East's houses: rendered block and concrete, flat-roofed — sand and whitewash in the Levant, the brown of
// mud brick and stone in Yemen; TH.style)
const ME = TH.style === "levant" || TH.style === "yemen";
const ME_WALLS = TH.style === "yemen" ? [["white_rough_plaster", { color: 0xb08a66 }], ["white_rough_plaster", { color: 0xa89078 }], ["yellow_plaster", { color: 0xb89a7e }], ["white_rough_plaster", { color: 0xd9c9a8 }]]
  : [["white_rough_plaster", { color: 0xe3d6bb }], ["yellow_plaster", { color: 0xe6d4ae }], ["white_rough_plaster", { color: 0xcfc7b8 }], ["painted_plaster_wall", { color: 0xe8dcc4 }]];
const glassMat = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.2, transparent: true, opacity: 0.38, depthWrite: false });
const TRIM = { metal: new THREE.MeshStandardMaterial({ color: 0x5c6064, roughness: 0.55, metalness: 0.6 }) };
const frameMats = [0x3d6e9a, 0xe7e4da, 0x4f7a54, 0x8a3a2e].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1 });
const add = (parent, geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
function aabb(list, cx, cz, hw, hd, y0, y1, ry, kind) {
  const sw = Math.abs(Math.cos(ry)) > 0.5; const ex = sw ? hw : hd, ez = sw ? hd : hw;
  list.push({ min: new THREE.Vector3(cx - ex, y0, cz - ez), max: new THREE.Vector3(cx + ex, y1, cz + ez), kind });
}
// a house's things, in its own frame: the cupboard (painted doors, knobs, its plinth and cornice), the bed (its frame,
// a mattress, a blanket over it hanging down its side, a pillow), two chairs at the table and a cloth on it, a rug, a
// lamp hanging from the ceiling, and in the corner an icon with an embroidered towel over it (not in the Middle East's).
// Their colours from where the house stands, so the world's own dice are left as they were
const FURN = {};
function furnMat(k, hex, rough = 0.9) { return FURN[k] || (FURN[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: rough })); }
function rugMat() {
  if (FURN.rug) return FURN.rug;
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 128; const c = cv.getContext("2d");
  c.fillStyle = "#6e2a22"; c.fillRect(0, 0, 64, 128);
  for (const [y0, hh, col] of [[0, 8, "#2a2622"], [14, 4, "#c9b98f"], [24, 10, "#3f5a3a"], [40, 3, "#c9b98f"], [60, 8, "#2a2622"], [80, 3, "#c9b98f"], [90, 10, "#3f5a3a"], [106, 4, "#c9b98f"], [120, 8, "#2a2622"]]) { c.fillStyle = col; c.fillRect(0, y0, 64, hh); }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; c.fillRect(Math.random() * 64, Math.random() * 128, 1, 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return FURN.rug = new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
}
function towelMat() {
  if (FURN.towel) return FURN.towel;
  const cv = document.createElement("canvas"); cv.width = 32; cv.height = 128; const c = cv.getContext("2d");
  c.fillStyle = "#e9e4d8"; c.fillRect(0, 0, 32, 128);
  for (const y0 of [6, 104]) { c.fillStyle = "#a3241c"; for (let i = 0; i < 8; i++) { const x0 = i * 4; c.fillRect(x0, y0 + (i % 2) * 3, 3, 3); c.fillRect(x0, y0 + 8 - (i % 2) * 3, 3, 3); } c.fillRect(0, y0 + 14, 32, 2); c.fillStyle = "#1c1a18"; c.fillRect(0, y0 + 18, 32, 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return FURN.towel = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
}
function furnish(g, w, d, h, T, px, wood, x, z) {
  const hash = k => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  const paint = furnMat("paint" + Math.floor(hash(1) * 3), [0x5d7287, 0x6b7f5c, 0x7a5a3c][Math.floor(hash(1) * 3)], 0.8);
  const blanket = furnMat("blanket" + Math.floor(hash(2) * 4), [0x7a2f2a, 0x3d4f6b, 0x5a6b3d, 0x8a6a3a][Math.floor(hash(2) * 4)], 1);
  const linen = furnMat("linen", 0xd8d2c4, 1), metal = furnMat("lampMetal", 0x2e2c29, 0.6), F0 = 0.06;
  const B = (bw, bh, bd, lx, ly, lz, m = wood) => add(g, boxGeo(bw, bh, bd, 1.2), m, lx, ly, lz);
  // the cupboard against the back wall: its body, two doors and the line between, knobs, a plinth, a cornice
  { const cx = (px - w / 2) / 2, cz = -d / 2 + T + 0.25;
    B(0.95, 1.78, 0.45, cx, F0 + 0.08 + 0.89, cz); B(0.99, 0.08, 0.47, cx, F0 + 0.04, cz + 0.01); B(1.03, 0.07, 0.5, cx, F0 + 1.9, cz + 0.02);
    for (const s of [-1, 1]) { B(0.44, 1.6, 0.02, cx + s * 0.235, F0 + 0.97, cz + 0.235, paint); B(0.03, 0.03, 0.03, cx + s * 0.04, F0 + 1.0, cz + 0.255, metal); } }
  // the bed in the far room's corner, its head to the wall
  { const bx = -w / 2 + T + 0.5, bz = d / 2 - T - 1.1;
    for (const [a, b, hh] of [[-0.44, -0.94, 0.6], [0.44, -0.94, 0.6], [-0.44, 0.94, 0.85], [0.44, 0.94, 0.85]]) B(0.06, hh, 0.06, bx + a, F0 + hh / 2, bz + b);
    B(0.88, 0.5, 0.03, bx, F0 + 0.58, bz + 0.94); B(0.88, 0.3, 0.03, bx, F0 + 0.45, bz - 0.94); for (const s of [-1, 1]) B(0.03, 0.12, 1.82, bx + s * 0.44, F0 + 0.28, bz);
    B(0.86, 0.14, 1.84, bx, F0 + 0.41, bz, linen);
    B(0.96, 0.04, 1.3, bx, F0 + 0.5, bz - 0.25, blanket); for (const s of [-1, 1]) B(0.02, 0.26, 1.3, bx + s * 0.47, F0 + 0.37, bz - 0.25, blanket);
    B(0.6, 0.1, 0.36, bx, F0 + 0.53, bz + 0.68, linen); }
  // two chairs at the table, their backs to the room
  { const tx = w * 0.22, tz = d / 2 - 1.3;
    for (const s of [-1, 1]) { const cx = tx + s * 0.95, cz = tz;
      B(0.42, 0.04, 0.42, cx, F0 + 0.45, cz); for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) B(0.04, 0.45, 0.04, cx + a, F0 + 0.225, cz + b);
      for (const b of [-0.18, 0.18]) B(0.04, 0.48, 0.04, cx + s * 0.18, F0 + 0.69, cz + b); B(0.03, 0.12, 0.4, cx + s * 0.18, F0 + 0.86, cz); }
    // (and a cloth on it, hanging over its edges)
    B(1.5, 0.008, 0.9, tx, 0.834, tz, linen); for (const s of [-1, 1]) B(1.5, 0.16, 0.008, tx, 0.76, tz + s * 0.45, linen); }
  // the rug, the lamp
  { const rg = new THREE.PlaneGeometry(1.5, 2.1); rg.rotateX(-Math.PI / 2); add(g, rg, rugMat(), w * 0.22, F0 + 0.006, d / 2 - 1.3 - 0.1); }
  { const lx = (px + w / 2) / 2; add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4), metal, lx, h - 0.32, 0); add(g, new THREE.CylinderGeometry(0.06, 0.2, 0.14, 12, 1, true), metal, lx, h - 0.68, 0); }
  // the icon in the corner, high up, a towel over it
  if (!ME) { const ix = w / 2 - T - 0.02, iz = -d / 2 + T + 0.6;
    B(0.03, 0.42, 0.32, ix - 0.015, 2.0, iz, furnMat("iconFrame", 0x6a4a22, 0.5)); B(0.01, 0.34, 0.24, ix - 0.035, 2.0, iz, furnMat("icon", 0x9a7a32, 0.4));
    add(g, new THREE.BoxGeometry(0.012, 0.12, 0.7), towelMat(), ix - 0.05, 2.25, iz); for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.012, 0.55, 0.12), towelMat(), ix - 0.05, 2.0, iz + s * 0.33); }
}
function house(parent, x, z, ry, o = {}) {
  const w = o.w || R(8, 11), d = o.d || R(6.5, 8), h = o.h || R(2.9, 3.3);
  // (its floor level with the highest of the ground under it, the plinth taking up the slope)
  const c0 = Math.cos(ry), s0 = Math.sin(ry), W2 = (lx, lz) => [x + lx * c0 + lz * s0, z - lx * s0 + lz * c0];
  const y = Math.max(...[[0, 0], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([a, b]) => height(...W2(a, b)))) - 0.04;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const wall = ME && !o.wall ? pbr(...ME_WALLS[Math.floor(rng() * ME_WALLS.length)]) : pbr(o.wall || WALLS[Math.floor(rng() * WALLS.length)]), roofM = pbr(o.roof || ROOFS[Math.floor(rng() * ROOFS.length)], { side: THREE.DoubleSide });
  const fr = frameMats[Math.floor(rng() * frameMats.length)];
  // the walls on a plinth a metre deep (the ground slopes under some), and the plinth's darker band
  // the walls (20 cm, their outer faces where the old solid block's were), open at the door and the windows; the plinth
  // under them down into the ground; the floor boards, the ceiling
  const T = 0.2, nwin = Math.max(2, Math.floor(w / 3)), WIN = { y0: h * 0.55 - 0.66, y1: h * 0.55 + 0.66, w: 1.16 };
  // (no front window over the door — at local x 0.38 to 1.42 — nor its sill across the doorway, as the compound's had)
  const wins = s => [...Array(nwin)].map((_, i) => -w / 2 + (i + 0.5) * (w / nwin)).filter(wx => !(s === 1 && (Math.abs(wx) < 1 || Math.abs(wx - 0.9) < 1.1)));
  const piece = (x0, x1, y0, y1, z0, z1) => { if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    add(g, boxGeo(x1 - x0, y1 - y0, z1 - z0), wall, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const [cx, cz] = W2((x0 + x1) / 2, (z0 + z1) / 2); for (const L of [COLLIDE, BLOCK]) aabb(L, cx, cz, (x1 - x0) / 2, (z1 - z0) / 2, y + y0, y + y1, ry, "wall"); };
  // (a long wall along x at z0..z1, with its holes: windows, and the door on the front)
  const longWall = (s, holes) => { const z0 = s > 0 ? d / 2 - T : -d / 2, z1 = z0 + T; holes.sort((a, b) => a.x0 - b.x0); let cx = -w / 2;
    for (const H of holes) { piece(cx, H.x0, 0, h, z0, z1); piece(H.x0, H.x1, 0, H.y0, z0, z1); piece(H.x0, H.x1, H.y1, h, z0, z1); cx = H.x1; }
    piece(cx, w / 2, 0, h, z0, z1); };
  for (const s of [-1, 1]) longWall(s, wins(s).map(wx => ({ x0: wx - WIN.w / 2, x1: wx + WIN.w / 2, y0: WIN.y0, y1: WIN.y1 })).concat(s === 1 ? [{ x0: 0.38, x1: 1.42, y0: 0, y1: 2.12 }] : []));
  for (const s of [-1, 1]) piece(s > 0 ? w / 2 - T : -w / 2, s > 0 ? w / 2 : -w / 2 + T, 0, h, -d / 2 + T, d / 2 - T);
  add(g, boxGeo(w + 0.08, 1.1, d + 0.08), ME ? pbr("white_rough_plaster", { color: 0x9a948a }) : pbr("red_brick_03"), 0, -0.55, 0);
  add(g, boxGeo(w - 2 * T, 0.06, d - 2 * T), pbr("weathered_planks"), 0, 0.03, 0);
  add(g, boxGeo(w - 2 * T, 0.05, d - 2 * T), wall, 0, h - 0.02, 0);
  // inside: a wall across with a doorway, a table by the front windows, a bed and a cupboard in the far room
  { const px = -w * 0.12; piece(px - 0.07, px + 0.07, 0, h, -d / 2 + T, -0.5); piece(px - 0.07, px + 0.07, 0, h, 0.5, d / 2 - T); piece(px - 0.07, px + 0.07, 2.1, h, -0.5, 0.5);
    const wood = pbr("weathered_planks"), fur = (fw, fh, fd, lx, lz, solid = true) => { add(g, boxGeo(fw, fh, fd, 1.2), wood, lx, fh / 2 + 0.06, lz); if (solid) { const [cx, cz] = W2(lx, lz); aabb(COLLIDE, cx, cz, fw / 2, fd / 2, y, y + fh + 0.06, ry, "wood"); } };
    // (the table's top on its legs, not on the floor under them as it was)
    add(g, boxGeo(1.4, 0.05, 0.8, 1.2), wood, w * 0.22, 0.805, d / 2 - 1.3); for (const [a, b] of [[-0.62, -0.34], [0.62, -0.34], [-0.62, 0.34], [0.62, 0.34]]) add(g, boxGeo(0.06, 0.72, 0.06), wood, w * 0.22 + a, 0.42, d / 2 - 1.3 + b);
    { const [cx, cz] = W2(w * 0.22, d / 2 - 1.3); aabb(COLLIDE, cx, cz, 0.7, 0.4, y, y + 0.8, ry, "wood"); }
    // (the cupboard and the bed solid as they were: what's drawn of them made of their parts)
    { const cx0 = (px - w / 2) / 2, cz0 = -d / 2 + T + 0.25, [cx, cz] = W2(cx0, cz0); aabb(COLLIDE, cx, cz, 0.475, 0.225, y, y + 1.96, ry, "wood"); }
    { const bx0 = -w / 2 + T + 0.5, bz0 = d / 2 - T - 1.1, [cx, cz] = W2(bx0, bz0); aabb(COLLIDE, cx, cz, 0.475, 0.975, y, y + 0.54, ry, "wood"); }
    furnish(g, w, d, h, T, px, wood, x, z); }
  // (to the game: its room, its door, the floor to stand on)
  const F = { x, z, y: y + 0.06, ry, c: Math.cos(ry), s: Math.sin(ry), hw: w / 2 - T, hd: d / 2 - T, r2: (w * w + d * d) / 4 + 1 };
  { const [ix, iz] = W2(0.9, d / 2 - 0.9), [ox, oz] = W2(0.9, d / 2 + 1.1); F.din = new THREE.Vector3(ix, F.y, iz); F.dout = new THREE.Vector3(ox, height(ox, oz), oz); }
  // (places to fight from inside: the front windows, and the back ones looking the other way)
  for (const wx of wins(1).slice(0, o.posts || 2)) { const [cx, cz] = W2(wx, d / 2 - 0.75); COVER.push({ p: new THREE.Vector3(cx, 0, cz), in: F }); }
  for (const wx of wins(-1).slice(0, o.posts || 2)) { const [cx, cz] = W2(wx, -d / 2 + 0.75); COVER.push({ p: new THREE.Vector3(cx, 0, cz), in: F, face: ry + Math.PI }); }
  // the Middle East's: a flat concrete roof behind a parapet; a black water tank on its stand, the rebar left standing
  // for the next storey, on some a stair hut; shelled, the slab broken and hanging in
  const flatRoof = () => { const con = pbr("white_rough_plaster", { color: 0xa8a296 }), slab = 0.24, P = 0.85;
    if (!o.ruined) add(g, boxGeo(w + 0.2, slab, d + 0.2), con, 0, h + slab / 2, 0);
    else { add(g, boxGeo(w * 0.55, slab, d + 0.2), con, -w * 0.22, h + slab / 2, 0); const hang = add(g, boxGeo(w * 0.42, slab, d * 0.7), con, w * 0.27, h - 0.9, 0.3); hang.rotation.z = 0.5;
      for (let i = 0; i < 16; i++) add(g, boxGeo(R(0.2, 0.8), R(0.1, 0.5), R(0.2, 0.7)), wall, R(-w / 2, w / 2), R(0.05, 0.3), d / 2 + R(0.3, 2.2), R(0, 3)); }
    for (const s of [-1, 1]) { add(g, boxGeo(w + 0.2, P, 0.18), wall, 0, h + slab + P / 2, s * (d / 2 + 0.01)); add(g, boxGeo(0.18, P, d + 0.2), wall, s * (w / 2 + 0.01), h + slab + P / 2, 0); }
    const steel = TRIM.rebar || (TRIM.rebar = new THREE.MeshStandardMaterial({ color: 0x4a3a2e, roughness: 0.8, metalness: 0.5 }));
    for (const [cx, cz] of [[w / 2 - 0.2, d / 2 - 0.2], [-w / 2 + 0.2, d / 2 - 0.2], [w / 2 - 0.2, -d / 2 + 0.2], [-w / 2 + 0.2, -d / 2 + 0.2]]) if (rng() < 0.7)
      for (const [ox, oz] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]]) { const b = add(g, boxGeo(0.025, R(0.9, 1.6), 0.025), steel, cx + ox, h + slab + P + 0.5, cz + oz); b.rotation.z = R(-0.12, 0.12); }
    const tower = YE && !o.ruined && rng() < 0.55;
    if (YE) for (const s of [-1, 1]) { add(g, boxGeo(w + 0.26, 0.1, 0.24), GYPSUM(), 0, h + slab + P + 0.03, s * (d / 2 + 0.01)); add(g, boxGeo(0.24, 0.1, d + 0.26), GYPSUM(), s * (w / 2 + 0.01), h + slab + P + 0.03, 0); }
    if (tower) yTower(g, w, d, h, wall, x, z, y, ry, W2);
    if (!o.ruined && !tower) { const tk = TRIM.tank || (TRIM.tank = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.55 })), tx = w * R(-0.3, 0.1), tz = R(-0.8, 0.8);
      for (const [a, b] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) add(g, boxGeo(0.06, 0.8, 0.06), TRIM.metal, tx + a, h + slab + 0.4, tz + b);
      const t = add(g, new THREE.CylinderGeometry(0.62, 0.62, 1.15, 18), tk, tx, h + slab + 0.8 + 0.58, tz); t.castShadow = true;
      if (rng() < 0.45) { add(g, boxGeo(2.4, 2.3, 2.2), wall, w / 2 - 1.5, h + slab + 1.15, -d / 2 + 1.3); add(g, boxGeo(2.6, 0.16, 2.4), con, w / 2 - 1.5, h + slab + 2.35, -d / 2 + 1.3); } }
    aabb(BLOCK, x, z, w / 2, d / 2, y + h, y + h + slab + P, ry, "wall");
    // (a concrete canopy over the door)
    add(g, boxGeo(2.0, 0.14, 1.2), con, 0.9, 2.5, d / 2 + 0.6); };
  if (ME) flatRoof(); else {
  // the gable roof along its length: two slopes with eaves, the gable ends filled
  const rise = d * 0.42, half = d / 2 + 0.45, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  if (!o.ruined) {
    for (const s of [-1, 1]) { const r = add(g, boxGeo(w + 0.8, 0.05, slope, 2), roofM, 0, h + rise / 2 - 0.05, s * half / 2); r.rotation.x = s * ang; }
  } else {
    // (shelled: half the roof gone, rafters standing)
    const r = add(g, boxGeo(w * 0.55 + 0.4, 0.05, slope, 2), roofM, -w * 0.22, h + rise / 2 - 0.05, -half / 2); r.rotation.x = -ang;
    for (let i = 0; i < 6; i++) { const b = add(g, boxGeo(0.1, 0.12, slope * 0.9), pbr("weathered_planks"), -w / 2 + 0.3 + i * (w / 6), h + rise / 2 - 0.1, half / 2 + 0.05); b.rotation.x = ang; }
    add(g, boxGeo(w + 0.3, 0.16, 0.16), pbr("weathered_planks"), 0, h + rise - 0.12, 0);   // (the ridge beam the rafters hang from)
    for (let i = 0; i < 14; i++) add(g, boxGeo(R(0.2, 0.7), R(0.1, 0.4), R(0.2, 0.6)), wall, R(-w / 2, w / 2), R(0.05, 0.2), d / 2 + R(0.3, 1.6), R(0, 3));
  }
  const gable = new THREE.BufferGeometry(); gable.setAttribute("position", new THREE.Float32BufferAttribute([-0.0, 0, -d / 2, 0, 0, d / 2, 0, rise, 0], 3));
  gable.setAttribute("uv", new THREE.Float32BufferAttribute([-d / 5, 0, d / 5, 0, 0, rise / 2.5], 2)); gable.computeVertexNormals();
  const gw = rng() < 0.45 ? pbr("weathered_planks") : wall, wall2 = gw.userData.two || (gw.userData.two = Object.assign(gw.clone(), { side: THREE.DoubleSide }));
  for (const s of [-1, 1]) add(g, gable, wall2, s * w / 2, h, 0);
  // the chimney, capped
  { const cx = w * R(-0.3, 0.3), cz = R(-0.5, 0.5); add(g, boxGeo(0.5, 1.4, 0.5), pbr("red_brick_03"), cx, h + rise * 0.6, cz); add(g, boxGeo(0.64, 0.08, 0.64), TRIM.metal, cx, h + rise * 0.6 + 0.74, cz); }
  // (the finish a village house has: painted boards under the eaves and up the gables in the window frames' colour, the
  //  ridge capped, a gutter along each eave and a pipe down at the corner, a little roof over the door on two posts)
  if (!o.ruined) add(g, boxGeo(w + 0.9, 0.16, 0.36), TRIM.metal, 0, h + rise + 0.05, 0);
  for (const s of [-1, 1]) {
    add(g, boxGeo(w + 0.8, 0.2, 0.04), fr, 0, h - 0.04, s * (half + 0.02));
    if (!o.ruined || s < 0) { add(g, boxGeo(w + 0.7, 0.1, 0.12), TRIM.metal, 0, h - 0.12, s * (half + 0.08)); add(g, boxGeo(0.09, h - 0.1, 0.09), TRIM.metal, (w / 2 - 0.12) * (s > 0 ? 1 : -1), (h - 0.1) / 2, s * (d / 2 + 0.07)); add(g, boxGeo(0.09, 0.09, half - d / 2 + 0.05), TRIM.metal, (w / 2 - 0.12) * (s > 0 ? 1 : -1), h - 0.14, s * ((half + d / 2) / 2 + 0.06)); }
    for (const e of o.ruined ? [-1] : [-1, 1]) { const b = add(g, boxGeo(0.05, 0.22, slope + 0.1), fr, s * (w / 2 + 0.38), h + rise / 2 - 0.02, e * half / 2); b.rotation.x = e * ang; }
  }
  { const pz = d / 2 + 0.75, ph = 2.45; for (const px of [0.05, 1.75]) add(g, boxGeo(0.1, ph, 0.1), fr, px, ph / 2, pz + 0.45);
    const pr = add(g, boxGeo(2.1, 0.05, 1.5, 2), roofM, 0.9, ph + 0.12, pz); pr.rotation.x = 0.22; }
  }
  // windows on the long sides, the door at the front (standing open, against the wall inside)
  PANE_RUIN = !!o.ruined; for (const s of [-1, 1]) for (const wx of wins(s)) window_(g, wx, h * 0.55, s * (d / 2), s, fr);
  if (!ME && !o.ruined && rng() < 0.5) { const ends = [-1, 1].filter(e => { if (!o.vz) return true; const zs = [w / 2, w / 2 + 2.6].map(a => W2(e * a, 0)[1]); return Math.min(...zs) > o.vz[0] && Math.max(...zs) < o.vz[1]; });
    if (ends.length) veranda(g, ends[Math.floor(rng() * ends.length)], w, d, h, fr, roofM, x, z, y, ry, W2); }
  decor(g, w, d, h, o.ruined, wins);
  // (the door, hung in its frame: shut; some locked, more in the compound; a ruined house's kicked in long ago. Its own
  //  dice — the house's place — so the town's are the same as ever)
  { const k = dhash(x, z), [hx, hz] = W2(0.4, d / 2 - T / 2), [mx, mz] = W2(0.9, d / 2 - T / 2);
    const dr = DO.addDoor({ kind: "door", style: "door", x: hx, y: y + 0.045, z: hz, ry, w: 1.0, h: 2.06, max: 1.5, c: [mx, mz], mat: k < 0.5 ? DOOR_MAT() : fr,
      locked: (k * 7.3) % 1 < (o.lockK ?? 0.35), pins: 3 + Math.floor((k * 13.7) % 1 * 3), collide: COLLIDE, block: true, blockList: BLOCK });
    if (o.ruined && (k * 3.1) % 1 < 0.5) DO.openNow(dr); }
  // the step outside the door, level with the floor; a house standing high on its slope has a flight of steps down from
  // it to the ground (each 0.18 m at most), and the feet follow them (STAIRS) — over the threshold too
  { const stm = ME ? pbr("white_rough_plaster", { color: 0x9a948a }) : pbr("red_brick_03"), LZ = d / 2 + 1.2, TR = 0.28, fy = y + 0.06;
    const dropAt = run => { const [fx, fz] = W2(0.9, LZ + run + 0.15); return Math.max(0, fy - height(fx, fz)); };
    let drop = dropAt(0), n = drop > 0.25 ? Math.ceil(drop / 0.18) : 0;
    if (n) { drop = dropAt((n - 1) * TR); n = drop > 0.25 ? Math.ceil(drop / 0.18) : 0; }
    const L = n ? (n - 1) * TR : 0, base = -drop - 0.45;
    add(g, boxGeo(1.6, 0.06 - base, 1.2), stm, 0.9, (0.06 + base) / 2, d / 2 + 0.6);
    for (let k = 1; k < n; k++) { const top = 0.06 - k * drop / n; add(g, boxGeo(1.4, top - base, TR), stm, 0.9, (top + base) / 2, LZ + (k - 0.5) * TR); }
    const [ox, oz] = W2(0.9, LZ + L + 0.7);
    STAIRS.push({ x, z, c: Math.cos(ry), s: Math.sin(ry), lx: 0.9, hw: n ? 0.72 : 0.8, z0: d / 2 - T - 0.03, zl: LZ, z1: LZ + (n ? L + 0.14 : 0), top: fy, foot: fy - drop, r2: (Math.max(w, d) / 2 + LZ + L) ** 2 });
    F.dout = new THREE.Vector3(ox, height(ox, oz), oz); }
  // the roof: a lid for bullets from above
  if (!ME) aabb(BLOCK, x, z, w / 2, d / 2, y + h, y + h + d * 0.42 * 0.7, ry, "wall");
  INTERIORS.push(F);
  const c = Math.cos(ry), s_ = Math.sin(ry);
  for (const [lx, lz] of [[w / 2 + 0.6, d / 2 + 0.6], [-w / 2 - 0.6, d / 2 + 0.6], [w / 2 + 0.6, -d / 2 - 0.6], [-w / 2 - 0.6, -d / 2 - 0.6]])
    COVER.push({ p: new THREE.Vector3(x + lx * c + lz * s_, 0, z - lx * s_ + lz * c) });
  return g;
}
// a five-storey block of flats of the 1960s, as every town in the east has at its edge: concrete panels with their seams,
// rows of windows (some boarded, some blown out and blackened, a few with a light on at night), balconies on the front, a
// canopy over each stairwell door at the back, a flat roof behind its parapet. Its faces are painted canvases (one each,
// shared by every block in the battle), its balconies merged with the rest of the town: a block costs a few draws.
// Solid to the game: you fight round it, not in it
const BLOCKF = { cols: 12, floors: 5, cw: 3, fh: 2.8 };
function flatsTex(ruin, seed) {
  const C = BLOCKF, W = 2048, H = 1024, cv = document.createElement("canvas"), em = document.createElement("canvas"); cv.width = em.width = W; cv.height = em.height = H;
  const c = cv.getContext("2d"), e = em.getContext("2d"), r = mulberry(seed), cwp = W / C.cols, fhp = H / (C.floors + 0.25);
  e.fillStyle = "#000"; e.fillRect(0, 0, W, H);
  // (the panels: a pale concrete, each a shade of its own, stained down from the roof, the seams dark)
  for (let i = 0; i < C.cols; i++) for (let f = 0; f <= C.floors; f++) { const v = 176 + r() * 22 | 0; c.fillStyle = `rgb(${v},${v - 4},${v - 12})`; c.fillRect(i * cwp, H - (f + 1) * fhp, cwp, fhp); }
  const g = c.createLinearGradient(0, 0, 0, H * 0.4); g.addColorStop(0, "rgba(60,55,48,.35)"); g.addColorStop(1, "rgba(60,55,48,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.4);
  for (let i = 0; i < 60; i++) { const x = r() * W, w = 2 + r() * 6, l = 40 + r() * 260; c.fillStyle = `rgba(70,64,56,${0.06 + r() * 0.12})`; c.fillRect(x, r() * H * 0.5, w, l); }
  c.fillStyle = "rgba(40,38,34,.8)"; for (let i = 0; i <= C.cols; i++) c.fillRect(i * cwp - 1.5, 0, 3, H); for (let f = 0; f <= C.floors + 1; f++) c.fillRect(0, H - f * fhp - 1.5, W, 3);
  c.fillStyle = "#5d5850"; c.fillRect(0, H - fhp * 0.25, W, fhp * 0.25);   // (the plinth band)
  const doors = new Set([2, 6, 10]);
  for (let i = 0; i < C.cols; i++) for (let f = 0; f < C.floors; f++) {
    const x0 = i * cwp, y0 = H - fhp * 0.25 - (f + 1) * fhp;
    if (f === 0 && doors.has(i)) { c.fillStyle = "#3b3a36"; c.fillRect(x0 + cwp * 0.3, y0 + fhp * 0.18, cwp * 0.4, fhp * 0.82); c.fillStyle = "#6e4a2c"; c.fillRect(x0 + cwp * 0.33, y0 + fhp * 0.22, cwp * 0.34, fhp * 0.78); continue; }
    const wx = x0 + cwp * 0.2, wy = y0 + fhp * 0.2, ww = cwp * 0.6, wh = fhp * 0.55, q = r();
    const burnt = q < ruin * 0.25, boarded = !burnt && q < ruin * 0.45, lit = !burnt && !boarded && r() < 0.06;
    c.fillStyle = "#e9e6dc"; c.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);   // (the frame)
    if (burnt) { c.fillStyle = "#0b0a09"; c.fillRect(wx, wy, ww, wh);
      const sg = c.createLinearGradient(0, wy + wh, 0, wy - fhp * 1.3); sg.addColorStop(0, "rgba(15,13,11,.85)"); sg.addColorStop(1, "rgba(15,13,11,0)"); c.fillStyle = sg;
      c.beginPath(); c.moveTo(wx - 8, wy + 4); c.quadraticCurveTo(wx + ww / 2, wy - fhp * 1.6, wx + ww + 8, wy + 4); c.fill(); continue; }
    if (boarded) { c.fillStyle = "#1a1917"; c.fillRect(wx, wy, ww, wh); for (let k = 0; k < 5; k++) { c.save(); c.translate(wx + ww / 2, wy + (k + 0.5) * wh / 5); c.rotate((r() - 0.5) * 0.15); c.fillStyle = `rgb(${120 + r() * 30 | 0},${96 + r() * 20 | 0},${66 + r() * 16 | 0})`; c.fillRect(-ww / 2 - 4, -wh / 12, ww + 8, wh / 6); c.restore(); } continue; }
    const gl = c.createLinearGradient(0, wy, 0, wy + wh); gl.addColorStop(0, "#5c6f80"); gl.addColorStop(0.5, "#1d2530"); gl.addColorStop(1, "#141a20"); c.fillStyle = gl; c.fillRect(wx, wy, ww, wh);
    if (r() < 0.5) { c.fillStyle = ["#7a5a48", "#8d8b70", "#6b7486", "#a89a80"][r() * 4 | 0]; c.globalAlpha = 0.75; c.fillRect(wx + (r() < 0.5 ? 0 : ww * 0.62), wy, ww * 0.38, wh); c.globalAlpha = 1; }
    c.fillStyle = "#e9e6dc"; c.fillRect(wx + ww * 0.62 - 3, wy, 6, wh); c.fillRect(wx, wy + wh * 0.3 - 3, ww * 0.62, 6);
    if (r() < ruin * 0.3) { c.strokeStyle = "rgba(230,235,240,.7)"; c.lineWidth = 1.5; for (let k = 0; k < 6; k++) { c.beginPath(); const sx = wx + r() * ww, sy = wy + r() * wh; c.moveTo(sx, sy); c.lineTo(sx + (r() - 0.5) * 50, sy + (r() - 0.5) * 50); c.stroke(); } }
    if (lit) { e.fillStyle = "#ffcf8a"; e.fillRect(wx, wy, ww, wh); c.fillStyle = "#2a2620"; c.fillRect(wx, wy, ww, wh); }
  }
  // (shell strikes: a ragged black hole, the concrete chipped pale round it, rods of the reinforcing showing)
  for (let k = 0; k < Math.round(ruin * 5); k++) { const hx = 120 + r() * (W - 240), hy = 120 + r() * (H - 340), hr = 40 + r() * 70;
    c.fillStyle = "rgba(225,220,208,.8)"; c.beginPath(); for (let a = 0; a < 6.3; a += 0.3) { const rr = hr * (1.35 + r() * 0.4); c.lineTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.8); } c.fill();
    c.fillStyle = "#090807"; c.beginPath(); for (let a = 0; a < 6.3; a += 0.25) { const rr = hr * (0.7 + r() * 0.4); c.lineTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.8); } c.fill();
    c.strokeStyle = "#5a3a28"; c.lineWidth = 3; for (let j = 0; j < 5; j++) { c.beginPath(); c.moveTo(hx - hr * 0.8, hy - hr * 0.5 + j * hr * 0.25); c.lineTo(hx + hr * 0.8, hy - hr * 0.45 + j * hr * 0.25 + (r() - 0.5) * 20); c.stroke(); } }
  const t = new THREE.CanvasTexture(cv), te = new THREE.CanvasTexture(em); t.colorSpace = te.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: te, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.9 });
}
// (the lights in the windows: only once it's getting dark — night(), from daylight.js, each frame)
const FLAT_MATS = {};
export function flatLights(n) { for (const k of ["w", "r", "lamp"]) if (FLAT_MATS[k]) FLAT_MATS[k].emissiveIntensity = Math.max(0, n - 0.3) * 1.4;
  POOLS.visible = n > 0.3; if (FLAT_MATS.pool) FLAT_MATS.pool.opacity = Math.min(1, (n - 0.3) * 1.6); if (FLAT_MATS.poolB) FLAT_MATS.poolB.opacity = Math.min(1, (n - 0.3) * 1.6); }
// the light a lamp throws on the ground under it at night: a soft disc laid over the ground's own shape, added to what's
// there. Kept out of the merge (that would give it a shadow) in a group of its own; the camp's floodlights whiter and
// wider than the streets' sodium lamps
const POOLS = new THREE.Group(); POOLS.name = "lamplight"; POOLS.visible = false;
let POOL_TEX = null;
function lightPool(x, z, r, key = "pool") {
  if (!POOL_TEX) { const cv = document.createElement("canvas"); cv.width = cv.height = 128; const c = cv.getContext("2d"), gr = c.createRadialGradient(64, 64, 0, 64, 64, 63);
    gr.addColorStop(0, "rgba(255,255,255,.5)"); gr.addColorStop(0.3, "rgba(255,255,255,.34)"); gr.addColorStop(0.65, "rgba(255,255,255,.1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128); POOL_TEX = new THREE.CanvasTexture(cv); POOL_TEX.colorSpace = THREE.SRGBColorSpace; }
  const m = FLAT_MATS[key] || (FLAT_MATS[key] = new THREE.MeshBasicMaterial({ color: key === "poolB" ? 0x6a7178 : 0xb07030, map: POOL_TEX, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
  const g = new THREE.PlaneGeometry(r * 2, r * 2, 12, 12); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const px = x + p.getX(i), pz = z + p.getZ(i); let y = height(px, pz);
    for (const s of SLABS) if (Math.abs(px - s.x) < s.hw && Math.abs(pz - s.z) < s.hd && s.top != null) y = Math.max(y, s.top);
    p.setXYZ(i, px, y + 0.22, pz); }
  g.computeBoundingSphere(); const ms = new THREE.Mesh(g, m); ms.renderOrder = 2; ms.frustumCulled = true; POOLS.add(ms); return ms;
}
// one block in each town is open: a stairwell up its back, the door under the middle canopy, flight on flight to the
// roof (the town's highest ground: where the mortars sit when there are mortars, rooftop.js). Two flights a storey
// side by side with a wall between, landings at each end; height(x, z, y) knows which flight a man is on by how high
// he already is. Its walls, its parapets and the roof's stair heads are boxes to walk and to shoot against
function stairwell(g, x, y, z, ry, L, D, Hh, face, endM, roofM, conc) {
  const c = Math.cos(ry), s = Math.sin(ry), bx = 1.5, top = y + Hh + 0.3, lT = Hh + 0.3;
  const W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], L2 = (wx, wz) => { const dx = wx - x, dz = wz - z; return [dx * c - dz * s, dx * s + dz * c]; };
  // (the door's sill a step above the ground outside it, and a concrete step out to it)
  const F0 = Math.max(...[[bx - 0.6, -D / 2 - 0.6], [bx + 0.6, -D / 2 - 0.6], [bx, -D / 2 - 1.3]].map(([a, b]) => height(...W(a, b)))) + 0.15, lF = F0 - y, r = (top - F0) / 10;
  { const [ax, az] = W(bx - 0.9, -D / 2 - 1.4), [bx2, bz] = W(bx + 0.9, -D / 2 + 0.05); SLABS.push({ x: (ax + bx2) / 2, z: (az + bz) / 2, hw: Math.abs(ax - bx2) / 2, hd: Math.abs(az - bz) / 2, top: F0 }); }
  add(g, boxGeo(1.8, 0.4, 1.4, 2), conc, bx, lF - 0.2, -D / 2 - 0.7);
  const box = (list, lx0, lx1, lz0, lz1, y0, y1, kind = "wall") => { const [ax, az] = W(lx0, lz0), [bx2, bz] = W(lx1, lz1);
    list.push({ min: new THREE.Vector3(Math.min(ax, bx2), y0, Math.min(az, bz)), max: new THREE.Vector3(Math.max(ax, bx2), y1, Math.max(az, bz)), kind }); };
  const both = (...a) => { box(COLLIDE, ...a); box(BLOCK, ...a); };
  // the block round the shaft, solid; the back wall with its door; the balconies
  both(-L / 2, bx - 1.25, -D / 2, D / 2, y - 1, top); both(bx + 1.25, L / 2, -D / 2, D / 2, y - 1, top); both(bx - 1.25, bx + 1.25, -0.35, D / 2, y - 1, top);
  both(bx - 1.25, bx - 0.6, -D / 2, -D / 2 + 0.15, y - 1, top); both(bx + 0.6, bx + 1.25, -D / 2, -D / 2 + 0.15, y - 1, top); both(bx - 0.6, bx + 0.6, -D / 2, -D / 2 + 0.15, F0 + 2.1, top);
  box(COLLIDE, -L / 2, L / 2, D / 2, D / 2 + 1.1, y - 1, top);
  // inside: the wall between the flights, nothing to walk into under the first ones, the rail at the top landing
  both(bx - 0.06, bx + 0.06, -4.2, -1.5, F0 - 0.5, top);
  box(COLLIDE, bx + 0.06, bx + 1.25, -4.2, -1.5, F0 - 0.5, F0 + r); box(COLLIDE, bx - 1.25, bx + 1.25, -1.5, -0.35, F0 - 0.5, F0 + r);
  box(COLLIDE, bx - 1.25, bx - 0.06, -4.3, -4.12, F0 + 9 * r + 0.5, top + 1.1);
  // on the roof: the stair head with its door to the east, the parapets, the other two stair heads
  both(bx - 1.4, bx - 1.25, -D / 2, -0.2, top, top + 2.4); both(bx + 1.25, bx + 1.4, -4.2, -0.2, top, top + 2.4); both(bx + 1.25, bx + 1.4, -D / 2, -5.3, top, top + 2.4);
  both(bx + 1.25, bx + 1.4, -5.3, -4.2, top + 2.1, top + 2.4); both(bx - 1.4, bx + 1.4, -0.35, -0.2, top, top + 2.4);
  for (const sd of [-1, 1]) { both(-L / 2, L / 2, sd > 0 ? D / 2 - 0.25 : -D / 2, sd > 0 ? D / 2 : -D / 2 + 0.25, top, top + 0.72); both(sd > 0 ? L / 2 - 0.25 : -L / 2, sd > 0 ? L / 2 : -L / 2 + 0.25, -D / 2, D / 2, top, top + 0.72); }
  for (const i of [2, 10]) { const hx = -L / 2 + (i + 0.5) * BLOCKF.cw; both(hx - 1.3, hx + 1.3, -2.8, -0.2, top, top + 2.2); }
  // what's seen: the roof round the hole, the back wall with its doorway, the shaft's walls and its stair head
  add(g, boxGeo(bx - 1.4 + L / 2, 0.3, D, 4), roofM, (bx - 1.4 - L / 2) / 2, Hh + 0.15, 0); add(g, boxGeo(L / 2 - bx - 1.4, 0.3, D, 4), roofM, (bx + 1.4 + L / 2) / 2, Hh + 0.15, 0);
  add(g, boxGeo(2.8, 0.3, D / 2 + 0.2, 4), roofM, bx, Hh + 0.15, (D / 2 - 0.2) / 2);
  const seg = (px0, px1, py0, py1) => { const p = new THREE.PlaneGeometry(px1 - px0, py1 - py0), uv = p.attributes.uv, pos = p.attributes.position, cx = (px0 + px1) / 2, cy = (py0 + py1) / 2;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + cx + L / 2) / L, (pos.getY(i) + cy) / Hh);
    p.setAttribute("uv1", uv.clone()); add(g, p, face, -cx, cy, -D / 2, Math.PI); };
  const dT = lF + 2.1; seg(-L / 2, -bx - 0.6, 0, Hh); seg(-bx + 0.6, L / 2, 0, Hh); seg(-bx - 0.6, -bx + 0.6, dT, Hh);
  for (const sx of [-1, 1]) add(g, boxGeo(0.12, 2.2, 0.2, 2), TRIM.metal, bx + sx * 0.66, lF + 1.05, -D / 2 - 0.04); add(g, boxGeo(1.44, 0.12, 0.2, 2), TRIM.metal, bx, dT + 0.06, -D / 2 - 0.04);
  { const [hx, hz] = W(bx + 0.575, -D / 2 + 0.08), [mx, mz] = W(bx, -D / 2 + 0.08);
    DO.addDoor({ kind: "door", style: "door", x: hx, y: F0, z: hz, ry: ry + Math.PI, w: 1.15, h: 2.05, max: 1.5, c: [mx, mz], mat: TRIM.metal,
      locked: true, pins: 5, collide: COLLIDE, block: true, blockList: BLOCK }); }
  const hT = lT + 2.4, h0 = lF - 0.2, wall = (w, d, px, pz, y0, y1, m = endM) => add(g, boxGeo(w, y1 - y0, d, 3), m, px, (y0 + y1) / 2, pz);
  wall(0.15, 5.25, bx - 1.325, -2.85, h0, hT); wall(0.15, 5.25, bx + 1.325, -2.85, h0, lT); wall(0.15, 3.95, bx + 1.325, -2.25, lT, hT); wall(0.15, 0.2, bx + 1.325, -5.38, lT, hT); wall(0.15, 1.1, bx + 1.325, -4.75, lT + 2.1, hT);
  wall(2.5, 0.15, bx, -0.275, h0, hT); wall(0.65, 0.12, bx - 0.925, -5.41, h0, hT); wall(0.65, 0.12, bx + 0.925, -5.41, h0, hT); wall(1.2, 0.12, bx, -5.41, dT, hT);
  add(g, boxGeo(2.95, 0.15, 5.45, 3), endM, bx, hT + 0.07, -2.85); add(g, boxGeo(2.5, 0.2, 5.0, 3), conc, bx, lF - 0.1, -2.85);
  wall(0.12, 2.7, bx, -2.85, lF, lT);
  // the flights, the landings and the rail, a step a box
  // (each step and landing stops a round and blocks the sight through it, as the walls do: the men a floor up don't see
  //  or shoot you through the flights between)
  const put = (w, h, d, px, py, pz) => { box(BLOCK, px - w / 2, px + w / 2, pz - d / 2, pz + d / 2, y + py - h / 2, y + py + h / 2, "wall"); return add(g, boxGeo(w, h, d, 2), conc, px, py, pz); };
  for (let k = 0; k < 10; k++) { const u = k % 2 ? 0.655 : -0.655; for (let j = 0; j < 9; j++) { const t = lF + (k + (j + 1) / 9) * r, lz = k % 2 ? -1.5 - (j + 0.5) * 0.3 : -4.2 + (j + 0.5) * 0.3; put(1.19, 0.3, 0.3, bx + u, t - 0.15, lz); } }
  for (let m = 1; m <= 5; m++) put(2.5, 0.2, 1.15, bx, lF + 2 * m * r - 0.1, -4.775);
  for (let m = 0; m < 5; m++) put(2.5, 0.2, 1.15, bx, lF + (2 * m + 1) * r - 0.1, -0.925);
  put(1.19, 1.0, 0.08, bx - 0.655, lT + 0.5, -4.2);
  // (which level a man at (wx, wz) is on, from how high he is: the highest under his feet, a step up allowed)
  const at = (wx, wz, wy) => { const [lx, lz] = L2(wx, wz), u = lx - bx;
    if (Math.abs(lx) < L / 2 - 0.2 && Math.abs(lz) < D / 2 - 0.2 && !(Math.abs(u) < 1.4 && lz < -0.2)) return wy > top - 1.2 ? top : null;
    if (Math.abs(u) > 1.4 || lz < -D / 2 - 0.08 || lz > -0.2) return null;
    let best = -1e9, low = 1e9; const k = lv => { if (lv <= wy + 0.55 && lv > best) best = lv; if (lv < low) low = lv; };
    k(F0);
    if (lz < -4.2) for (let m = 0; m <= 5; m++) k(F0 + 2 * m * r);
    else if (lz > -1.5) for (let m = 0; m < 5; m++) k(F0 + (2 * m + 1) * r);
    else { const t = (lz + 4.2) / 2.7; for (let m = 0; m < 5; m++) k(F0 + (u < 0 ? 2 * m + t : 2 * m + 2 - t) * r); }
    return best > -1e9 ? best : low; };
  const near = (wx, wz, m = 0) => { const [lx, lz] = L2(wx, wz); return Math.abs(lx) < L / 2 + m && Math.abs(lz) < D / 2 + m; };
  FLIGHTS.push({ at, near, roof: (wx, wz) => near(wx, wz) ? top : null, W, x, z, ry, L, D, bx, top, F0, r });
}
function flats(parent, x, z, ry, ruin = 0, stairs = false) {
  const C = BLOCKF, L = C.cols * C.cw, D = 11, Hh = C.floors * C.fh + C.fh * 0.25, y = Math.min(...[[-L / 2, 0], [L / 2, 0], [0, 0]].map(([a]) => height(x + a * Math.cos(ry), z - a * Math.sin(ry)))) - 0.3;
  const key = ruin > 0.4 ? "r" : "w", face = FLAT_MATS[key] || (FLAT_MATS[key] = flatsTex(ruin > 0.4 ? 0.8 : 0.15, key === "r" ? 71 : 37));
  // (in the Middle East its concrete washed the sand's colour, as the dust leaves everything there)
  if (ME && !face.userData.warm) { face.userData.warm = true; face.color.setHex(0xe8d6b6); }
  const endM = FLAT_MATS.end || (FLAT_MATS.end = new THREE.MeshStandardMaterial({ color: ME ? 0xcdb594 : 0xb9b3a8, roughness: 0.95 })), roofM = FLAT_MATS.roof || (FLAT_MATS.roof = pbr("grey_roof_01", { color: 0x55524c }));
  const conc = pbr("white_rough_plaster", { color: 0xc9c3b6 }), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const plane = (w, h, mat, px, py, pz, rot) => { const p = new THREE.PlaneGeometry(w, h); p.setAttribute("uv1", p.attributes.uv.clone()); const m = add(g, p, mat, px, py, pz, rot); return m; };
  plane(L, Hh, face, 0, Hh / 2, D / 2, 0); if (!stairs) plane(L, Hh, face, 0, Hh / 2, -D / 2, Math.PI);
  add(g, boxGeo(0.3, Hh, D - 0.02, 3), endM, -L / 2 + 0.15, Hh / 2, 0); add(g, boxGeo(0.3, Hh, D - 0.02, 3), endM, L / 2 - 0.15, Hh / 2, 0);
  if (!stairs) add(g, boxGeo(L, 0.3, D, 4), roofM, 0, Hh + 0.15, 0);
  for (const s of [-1, 1]) { add(g, boxGeo(L + 0.3, 0.7, 0.25, 3), endM, 0, Hh + 0.35, s * (D / 2 - 0.1)); add(g, boxGeo(0.25, 0.7, D, 3), endM, s * (L / 2 - 0.1), Hh + 0.35, 0); }
  add(g, boxGeo(L - 1, 1.2, D - 1, 3), endM, 0, -0.6 + 0.01, 0);
  // (the roof's clutter: the stair heads, aerials)
  for (const i of stairs ? [2, 10] : [2, 6, 10]) { const bx = -L / 2 + (i + 0.5) * C.cw; add(g, boxGeo(2.6, 2.2, 2.6, 3), endM, bx, Hh + 1.1, -1.5); add(g, boxGeo(0.06, 2.4, 0.06), TRIM.metal, bx + 1.6, Hh + 1.2, 1.2); }
  // balconies on the front, and the stairwell canopies at the back
  for (let i = 0; i < C.cols; i++) { if (i % 3 !== 1) continue; for (let f = 1; f < C.floors; f++) { const bx = -L / 2 + (i + 0.5) * C.cw, by = f * C.fh + C.fh * 0.25;
    if (ruin > 0.4 && rng() < 0.2) continue;   // (blown off)
    add(g, boxGeo(2.6, 0.14, 1.1, 2), conc, bx, by, D / 2 + 0.55); add(g, boxGeo(2.6, 1.0, 0.07, 2), rng() < 0.4 ? pbr("rusty_corrugated_iron") : conc, bx, by + 0.57, D / 2 + 1.07);
    for (const sx of [-1, 1]) add(g, boxGeo(0.07, 1.0, 1.1, 2), conc, bx + sx * 1.27, by + 0.57, D / 2 + 0.55); } }
  for (const i of [2, 6, 10]) { const bx = -L / 2 + (i + 0.5) * C.cw; for (const s of [-1, 1]) add(g, boxGeo(2.6, 0.14, 1.5, 2), conc, bx, C.fh * 0.25 + 2.35, s * (D / 2 + 0.75)); }
  // (to the game: a solid block, its corners to take cover at)
  if (stairs) stairwell(g, x, y, z, ry, L, D, Hh, face, endM, roofM, conc);
  else { aabb(COLLIDE, x, z, L / 2, D / 2 + 1.1, y - 1, y + Hh + 1, ry, "wall"); aabb(BLOCK, x, z, L / 2, D / 2, y - 1, y + Hh + 1, ry, "wall"); }
  const c = Math.cos(ry), s_ = Math.sin(ry);
  for (const [lx, lz] of [[L / 2 + 0.8, D / 2 + 1.8], [-L / 2 - 0.8, D / 2 + 1.8], [L / 2 + 0.8, -D / 2 - 0.8], [-L / 2 - 0.8, -D / 2 - 0.8]]) COVER.push({ p: new THREE.Vector3(x + lx * c + lz * s_, 0, z - lx * s_ + lz * c) });
}
// (a value 0..1 of a place, the same each time: the doors' and the panes' dice)
const dhash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const DOOR_MAT = () => pbr("weathered_planks");
let PANE_RUIN = false;
const YE = TH.style === "yemen";
// (Yemen's gypsum: the white that edges every window and runs round the roofs; the coloured glass of the half-moon over a window)
const GYPSUM = () => TRIM.gyp || (TRIM.gyp = new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.85 }));
const QAMAR = () => TRIM.qam || (TRIM.qam = new THREE.MeshStandardMaterial({ color: 0xb8c8d0, emissive: 0xffb060, emissiveIntensity: 0.15, roughness: 0.3, side: THREE.DoubleSide }));
// what a lived-in house has on it, and what the war leaves: in the east the old aerial on the roof and a dish on the
// front, in Yemen the dishes up on the roof; on a burnt house the smoke black up the wall over its windows, and on any
// the pocks of rounds and the scar of a shell (decals: painted on canvases, laid just off the wall)
const DECAL = {};
function decalMat(t) { return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); }
function sootTex() {
  const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"); c.filter = "blur(5px)";
  for (let i = 0; i < 46; i++) { const t = i / 46, y = S - 12 - t * (S - 26), r = 10 + t * 30 + rng() * 8, x = S / 2 + (rng() - 0.5) * (14 + t * 30);
    c.fillStyle = `rgba(12,10,9,${0.22 - t * 0.12})`; c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function pockTex() {
  const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  // (the shell's scar: the render blown off, what's under it showing, a ragged edge and a dark heart)
  if (rng() < 2) { c.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, r = 18 + rng() * 12; c.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); } c.closePath();
    c.fillStyle = ME ? "rgba(150,124,96,0.9)" : "rgba(116,100,90,0.9)"; c.fill(); c.filter = "blur(3px)"; c.fillStyle = "rgba(30,24,20,0.6)"; c.beginPath(); c.arc(S / 2, S / 2, 9, 0, Math.PI * 2); c.fill(); c.filter = "none"; }
  // (the pocks round it: a dark hole, a pale ring where the render chipped)
  for (let i = 0; i < 34; i++) { const a = rng() * Math.PI * 2, d = 22 + rng() * 36, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, r = 1.2 + rng() * 2.4;
    c.fillStyle = "rgba(235,228,214,0.55)"; c.beginPath(); c.arc(x, y, r * 2, 0, Math.PI * 2); c.fill(); c.fillStyle = "rgba(28,24,20,0.9)"; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dishAt(g, x, y, z, r) {
  const m = DECAL.dish || (DECAL.dish = new THREE.MeshStandardMaterial({ color: 0xdcdad4, roughness: 0.5, side: THREE.DoubleSide }));
  const d = add(g, new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, 0.75), m, x, y + 0.4 * r, z + 0.9 * r); d.rotation.x = -1.98; d.castShadow = true;
  add(g, boxGeo(0.04, 0.04, 0.4), TRIM.metal, x, y, z - 0.12); const arm = add(g, boxGeo(0.02, 0.02, r * 1.2), TRIM.metal, x, y + 0.12, z + r * 0.9); arm.rotation.x = -0.35;
}
function decor(g, w, d, h, ruined, wins) {
  if (!ME) { const rise = d * 0.42;
    if (!ruined && rng() < 0.5) { const ax = w * R(0.12, 0.35) * (rng() < 0.5 ? -1 : 1), top = h + rise + 1.95;
      add(g, new THREE.CylinderGeometry(0.022, 0.03, 2.3, 5), TRIM.metal, ax, h + rise + 0.9, 0); add(g, boxGeo(0.025, 0.025, 1.4), TRIM.metal, ax, top, 0);
      for (let i = 0; i < 6; i++) add(g, boxGeo(0.72 - i * 0.07, 0.018, 0.018), TRIM.metal, ax, top, -0.6 + i * 0.24); }
    if (!ruined && rng() < 0.38) dishAt(g, w / 2 - 0.75, h - 0.55, d / 2 + 0.02, 0.32);
  } else if (!ruined) { const n = rng() < 0.6 ? 1 + Math.floor(rng() * 2) : 0; for (let i = 0; i < n; i++) dishAt(g, R(-w / 2 + 0.9, -w / 2 + w * 0.4), h + 0.24 + 0.5, -d / 2 + 0.5, 0.4); }
  const soot = DECAL.soot || (DECAL.soot = decalMat(sootTex()));
  if (ruined) for (const s of [-1, 1]) for (const wx of wins(s)) if (rng() < 0.6) { const p = add(g, new THREE.PlaneGeometry(1.7, 1.4), soot, wx + R(-0.08, 0.08), h * 0.55 + 0.6, s * (d / 2 + 0.025)); if (s < 0) p.rotation.y = Math.PI; p.castShadow = p.receiveShadow = false; }
}
function window_(g, x, y, z, s, fr) {
  const W = 1.1, H = 1.25, t = 0.08;
  // (the glass: a pane of its own, to break — most of a ruined house's broken already)
  { const m = new THREE.Matrix4().compose(g.position, new THREE.Quaternion().setFromEuler(g.rotation), new THREE.Vector3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(x, y, z + s * 0.01));
    const wp = new THREE.Vector3().setFromMatrixPosition(m); DO.addPane(m, W - 0.06, H - 0.06, glassMat, PANE_RUIN && dhash(wp.x, wp.z) < 0.7); }
  for (const [dx, dy, ww, hh] of [[0, H / 2, W + 0.1, t], [0, -H / 2, W + 0.2, t * 1.3], [-W / 2, 0, t, H], [W / 2, 0, t, H], [0, 0.18, W, t * 0.6], [0, 0, t * 0.6, H]])
    add(g, boxGeo(ww, hh, 0.07), fr, x + dx, y + dy, z + s * 0.03);
  // (the sill, and the shutters open against the wall)
  add(g, boxGeo(W + 0.3, 0.05, 0.18), fr, x, y - H / 2 - 0.05, z + s * 0.09);
  if (YE) { // (no shutters: a broad band of white gypsum round it, and over it the half-moon of coloured glass in its white arch)
    const gy = GYPSUM(); for (const [dx, dy, ww, hh] of [[-W / 2 - 0.13, 0, 0.18, H + 0.1], [W / 2 + 0.13, 0, 0.18, H + 0.1], [0, -H / 2 - 0.12, W + 0.44, 0.14]]) add(g, boxGeo(ww, hh, 0.04), gy, x + dx, y + dy, z + s * 0.02);
    const fan = add(g, new THREE.CircleGeometry(W / 2, 16, 0, Math.PI), QAMAR(), x, y + H / 2 + 0.06, z + s * 0.025); fan.rotation.y = s > 0 ? 0 : Math.PI;
    const arch = add(g, new THREE.RingGeometry(W / 2, W / 2 + 0.16, 16, 1, 0, Math.PI), gy, x, y + H / 2 + 0.06, z + s * 0.03); arch.rotation.y = s > 0 ? 0 : Math.PI;
    return; }
  for (const sx of [-1, 1]) add(g, boxGeo(0.5, H, 0.03), fr, x + sx * (W / 2 + 0.3), y, z + s * 0.03);
  // (a Ukrainian village window's surround: flat boards, white on a coloured frame or blue on a white one, and over the
  //  top the carved board, a little gable of stepped boards)
  if (!ME) { const sm = SURROUND(fr), C = W / 2 + 0.11;
    for (const [dx, dy, ww, hh] of [[-C, 0, 0.12, H + 0.2], [C, 0, 0.12, H + 0.2], [0, H / 2 + 0.12, W + 0.36, 0.14], [0, H / 2 + 0.25, W + 0.2, 0.1], [0, H / 2 + 0.34, W * 0.6, 0.08], [0, H / 2 + 0.41, W * 0.25, 0.06]])
      add(g, boxGeo(ww, hh, 0.035), sm, x + dx, y + dy, z + s * 0.045); }
}
const SURROUND = fr => fr.color.getHex() === 0xe7e4da ? (TRIM.surB || (TRIM.surB = new THREE.MeshStandardMaterial({ color: 0x3d6e9a, roughness: 0.6 }))) : (TRIM.surW || (TRIM.surW = new THREE.MeshStandardMaterial({ color: 0xeeebe2, roughness: 0.6 })));
// a village house's glazed veranda on its end: a plinth of brick, boarded to the waist, then glazing in many small panes
// in painted frames, under a lean-to roof off the gable wall. The boards stop rounds; the glass doesn't
function veranda(g, e, w, d, h, fr, roofM, x, z, y, ry, W2) {
  const VD = 2.3, vw = Math.min(d - 1.2, 4.4), zc = (d - vw) / 2 - 0.5, x0 = e * w / 2, x1 = e * (w / 2 + VD), xm = (x0 + x1) / 2, ph = 0.5, Wst = 0.95, top = 2.35, DW = 0.95;
  const brick = pbr("red_brick_03"), plank = pbr("weathered_planks", { color: 0xb5a48a });
  add(g, boxGeo(VD, ph + 0.6, vw), brick, xm, 0.04 - (ph + 0.6) / 2, zc);
  add(g, boxGeo(VD - 0.2, 0.05, vw - 0.2), plank, xm, 0.06, zc);
  const gTop = top - 0.05, gh = gTop - (0.08 + Wst), gyc = 0.08 + Wst + gh / 2, ox = x1 - e * 0.05;
  // (a glazed run of wall: boarded to the waist, small panes above in their frames; along x at z = at, or along z at x = at)
  const run = (a, b, at, alongX) => { const len = b - a, mid = (a + b) / 2, n = Math.max(1, Math.round(len / 0.5)), B = (ww, hh, dd, px, py, pz) => alongX ? add(g, boxGeo(ww, hh, dd, 1.5), plank, px, py, pz) : add(g, boxGeo(dd, hh, ww, 1.5), plank, pz, py, px);
    const Fm = (ww, hh, dd, pa, py) => alongX ? add(g, boxGeo(ww, hh, dd), fr, pa, py, at) : add(g, boxGeo(dd, hh, ww), fr, at, py, pa);
    B(len, Wst, 0.08, mid, 0.08 + Wst / 2, at);
    for (let i = 0; i <= n; i++) Fm(0.06, gh, 0.07, a + i * len / n, gyc);
    for (const yy of [0.08 + Wst + 0.02, 0.08 + Wst + gh * 0.62, gTop]) Fm(len, 0.06, 0.07, mid, yy);
    const gl = alongX ? add(g, boxGeo(len - 0.06, gh - 0.04, 0.02), glassMat, mid, gyc, at) : add(g, boxGeo(0.02, gh - 0.04, len - 0.06), glassMat, at, gyc, mid); gl.castShadow = false; };
  for (const sz of [-1, 1]) run(Math.min(x0, x1) + 0.05, Math.max(x0, x1) - 0.05, zc + sz * (vw / 2 - 0.04), true);
  // (the outer end: the door in the middle of it)
  run(zc - vw / 2, zc - DW / 2, ox, false); run(zc + DW / 2, zc + vw / 2, ox, false);
  add(g, boxGeo(0.07, top - 2.1, DW), fr, ox, (2.1 + top) / 2, zc); for (const sz of [-1, 1]) add(g, boxGeo(0.08, 2.1, 0.07), fr, ox, 1.05, zc + sz * DW / 2);
  const drop = (h - 0.2) - (top + 0.12), len = Math.hypot(VD + 0.35, drop), r = add(g, boxGeo(len, 0.05, vw + 0.5, 2), roofM, e * (w / 2 + (VD + 0.35) / 2), top + 0.12 + drop / 2, zc);
  r.rotation.z = -e * Math.atan2(drop, VD + 0.35);
  add(g, boxGeo(0.04, 0.18, vw + 0.5), fr, x1 + e * 0.33, top + 0.06, zc);
  // (to the game: a little room on the house's end, its door in its outer end; its boards stop rounds, its glass doesn't)
  const xa = Math.min(x0, x1), xb = Math.max(x0, x1), col = (lx0, lx1, lz0, lz1) => { const [cx, cz] = W2((lx0 + lx1) / 2, (lz0 + lz1) / 2);
    aabb(COLLIDE, cx, cz, (lx1 - lx0) / 2, (lz1 - lz0) / 2, y - 0.5, y + top + 0.2, ry, "wood"); aabb(BLOCK, cx, cz, (lx1 - lx0) / 2, (lz1 - lz0) / 2, y - 0.5, y + 0.08 + Wst, ry, "wood"); };
  col(xa, xb, zc + vw / 2 - 0.08, zc + vw / 2); col(xa, xb, zc - vw / 2, zc - vw / 2 + 0.08);
  col(e > 0 ? xb - 0.1 : xa, e > 0 ? xb : xa + 0.1, zc - vw / 2, zc - DW / 2); col(e > 0 ? xb - 0.1 : xa, e > 0 ? xb : xa + 0.1, zc + DW / 2, zc + vw / 2);
  const [fx, fz] = W2(xm, zc), F = { x: fx, z: fz, y: y + 0.085, ry, c: Math.cos(ry), s: Math.sin(ry), hw: VD / 2 - 0.12, hd: vw / 2 - 0.12, r2: (VD * VD + vw * vw) / 4 + 1 };
  INTERIORS.push(F);
  lmDoor({ g, W2, ry, y }, F, { f: e > 0 ? "+x" : "-x", a: zc, w: DW, y0: 0, y1: 2.1, door: fr }, xa, xb, zc - vw / 2, zc + vw / 2, 0.1, { step: brick, land: 0.7 });
  const [cx2, cz2] = W2(x1 + e * 0.7, zc + vw / 2 - 0.3); COVER.push({ p: new THREE.Vector3(cx2, 0, cz2), low: true });
}
// a Yemeni highland house's tower: another storey or two on one end of the roof, stone-grey below and rendered above,
// small windows edged in gypsum with their half-moons, a white frieze round each floor and along the top, the parapet's
// corners stepped up. Solid: fought round, not in
function yTower(g, w, d, h, wall, x, z, y, ry, W2) {
  const tw = w * R(0.42, 0.55), td = d - 0.6, tx = w / 2 - tw / 2 - 0.1, fl = rng() < 0.4 ? 2 : 1, FH = 2.9, base = h + 0.24, gy = GYPSUM();
  for (let f = 0; f < fl; f++) {
    const fy = base + f * FH; add(g, boxGeo(tw, FH, td), wall, tx, fy + FH / 2, 0);
    add(g, boxGeo(tw + 0.08, 0.16, td + 0.08), gy, tx, fy + FH - 0.06, 0);
    // (its windows, front and back: dark glass, the gypsum round them, the half-moon over)
    for (const s of [-1, 1]) for (const wx of tw > 4 ? [-tw / 4, tw / 4] : [0]) { const wy = fy + 1.35, zz = s * (td / 2 + 0.01);
      const gl = add(g, boxGeo(0.7, 0.95, 0.02), darkMat, tx + wx, wy, zz);
      for (const [dx, dy, ww, hh] of [[-0.43, 0, 0.16, 1.1], [0.43, 0, 0.16, 1.1], [0, -0.55, 1.0, 0.13]]) add(g, boxGeo(ww, hh, 0.04), gy, tx + wx + dx, wy + dy, zz + s * 0.015);
      const fan = add(g, new THREE.CircleGeometry(0.35, 14, 0, Math.PI), QAMAR(), tx + wx, wy + 0.5, zz + s * 0.02); fan.rotation.y = s > 0 ? 0 : Math.PI;
      const arch = add(g, new THREE.RingGeometry(0.35, 0.49, 14, 1, 0, Math.PI), gy, tx + wx, wy + 0.5, zz + s * 0.03); arch.rotation.y = s > 0 ? 0 : Math.PI; } }
  const top = base + fl * FH;
  add(g, boxGeo(tw + 0.1, 0.2, td + 0.1), pbr("white_rough_plaster", { color: 0xa8a296 }), tx, top + 0.1, 0);
  for (const s of [-1, 1]) { add(g, boxGeo(tw + 0.1, 0.7, 0.16), wall, tx, top + 0.55, s * (td / 2)); add(g, boxGeo(0.16, 0.7, td + 0.1), wall, tx + s * tw / 2, top + 0.55, 0); }
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(g, boxGeo(0.4, 0.5, 0.4), gy, tx + a * (tw / 2 - 0.12), top + 1.05, b * (td / 2 - 0.12));
  add(g, boxGeo(tw + 0.14, 0.1, td + 0.14), gy, tx, top + 0.92, 0);
  const [cx, cz] = W2(tx, 0); for (const L of [COLLIDE, BLOCK]) aabb(L, cx, cz, tw / 2, td / 2, y + base, y + top + 0.9, ry, "wall");
}
function shed(parent, x, z, ry, w = 5, d = 4, h = 2.4) {
  // (a plank shed: its door on its end, a window in its back; inside a bench, the firewood, a barrel. Squared to the
  //  ground's axes, so its walls are where the game has them)
  ry = Math.round(ry / (Math.PI / 2)) * (Math.PI / 2);
  const L = lmAt(parent, x, z, ry, w / 2, d / 2), { g, solid } = L, plank = pbr("weathered_planks");
  add(g, boxGeo(w, 1.0, d), plank, 0, -0.5, 0);
  const F = lmRoom(L, plank, -w / 2, w / 2, -d / 2, d / 2, h, [{ f: "+x", a: 0, w: 1.0, y0: 0, y1: 2.0, door: true }, { f: "-z", a: 1.0, w: 0.8, y0: 1.1, y1: 1.7 }], { T: 0.1, floor: plank, step: plank, land: 0.6 });
  for (const s of [-1, 1]) { const gb = add(g, gableGeo(d + 0.1, 0.5), plank, s * w / 2, h, 0); gb.rotation.y = s * Math.PI / 2; }
  const r = add(g, boxGeo(w + 0.6, 0.05, d + 0.8, 2), pbr("rusty_corrugated_iron", { side: THREE.DoubleSide }), 0, h + 0.25, 0); r.rotation.x = 0.12;
  lmFur(L, pbr("weathered_planks", { color: 0x7a6248 }), 1.8, 0.85, 0.6, -0.8, -d / 2 + 0.45);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) { const lg = add(g, new THREE.CylinderGeometry(0.07, 0.07, 0.5, 6), pbr("weathered_planks", { color: 0x8a6a4a }), -w / 2 + 0.4, 0.15 + i * 0.14, -1.0 + k * 0.15); lg.rotation.x = Math.PI / 2; lg.rotation.z = Math.PI / 2; }
  solid(-w / 2 + 0.4, -0.6, 0.3, 0.5, 0.06, 0.7, "wood");
  add(g, new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12), lmMat("barrel", { color: 0x3f5a48, roughness: 0.6, metalness: 0.4 }), w / 2 - 0.6, 0.49, d / 2 - 0.6); solid(w / 2 - 0.6, d / 2 - 0.6, 0.28, 0.28, 0.06, 0.9, "metal");
  solid(0, 0, w / 2, d / 2, h, h + 0.4, "wood"); lmIn(L, F, 0.6, -d / 2 + 0.6, Math.PI);
}
// a plank fence from a to b (pickets), with gaps for gates; stops the feet, not bullets
function fence(parent, ax, az, bx, bz, gate = -1, into = null) {
  // (a gate in the gap — a little one, 1.3 m: the gap the fence leaves for it the same — swinging in, toward `into`)
  if (gate >= 0 && into) return gatedFence(parent, ax, az, bx, bz, gate, into);
  if (ME) return yardWall(parent, ax, az, bx, bz, gate);
  const len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 0.16), m = pbr("weathered_planks"), ang = Math.atan2(bx - ax, bz - az);
  const geos = [];
  for (let i = 0; i < n; i++) { const t = i / n; if (gate >= 0 && Math.abs(t - gate) < 1.6 / len) continue;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t, hh = R(1.15, 1.3) - (rng() < 0.04 ? 0.5 : 0);
    const b = boxGeo(0.11, hh, 0.025, 1.5); b.rotateY(ang + Math.PI / 2 + R(-0.04, 0.04)); b.rotateZ(R(-0.03, 0.03)); b.translate(x, height(x, z) + hh / 2 - 0.05, z); geos.push(b); }
  for (const y of [0.35, 0.95]) { const rail = boxGeo(0.05, 0.08, len, 2); rail.rotateY(ang); rail.translate((ax + bx) / 2, height((ax + bx) / 2, (az + bz) / 2) + y, (az + bz) / 2); geos.push(rail); }
  if (!geos.length) return;
  const f = new THREE.Mesh(mergeGeometries(geos), m); f.castShadow = f.receiveShadow = true; parent.add(f);
  // (as boxes to walk into, a metre at a time)
  const segs = Math.ceil(len / 1);
  for (let i = 0; i < segs; i++) { const t = (i + 0.5) / segs; if (gate >= 0 && Math.abs(t - gate) < 1.6 / len) continue;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = height(x, z); COLLIDE.push({ min: new THREE.Vector3(x - 0.5, y, z - 0.5).addScaledVector(new THREE.Vector3(Math.abs(Math.cos(ang)), 0, Math.abs(Math.sin(ang))), 0.38), max: new THREE.Vector3(x + 0.5, y + 1.2, z + 0.5).addScaledVector(new THREE.Vector3(Math.abs(Math.cos(ang)), 0, Math.abs(Math.sin(ang))), -0.38), kind: "wood" }); }
}
function gatedFence(parent, ax, az, bx, bz, gate, into) {
  const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, gs = gate * len, GW = 0.68, ang = Math.atan2(bx - ax, bz - az);
  // (the two runs either side of it, each a fence of its own, ending at the gate posts)
  const P = t => [ax + ux * t, az + uz * t];
  fence(parent, ...P(0), ...P(gs - GW)); fence(parent, ...P(gs + GW), ...P(len));
  // its posts, and the gate: its hinge on the post that has it swinging into the garden
  const m = ME ? pbr("white_rough_plaster", { color: 0x9a948a }) : pbr("weathered_planks");
  for (const sg of [-1, 1]) { const [px, pz] = P(gs + sg * GW); add(parent, boxGeo(0.12, 1.45, 0.12), m, px, height(px, pz) + 0.62, pz); }
  const nx = uz, nz = -ux, [mx, mz] = P(gs), inward = (into[0] - mx) * nx + (into[1] - mz) * nz > 0;
  const [hx, hz] = P(inward ? gs - GW + 0.06 : gs + GW - 0.06), gy = Math.max(height(hx, hz), height(mx, mz)) + 0.06;
  DO.addDoor({ kind: "gate", style: ME ? "metal" : "picket", x: hx, y: gy, z: hz, ry: inward ? ang - Math.PI / 2 : ang + Math.PI / 2, w: 2 * GW - 0.12, h: ME ? 1.25 : 1.1, max: 1.7,
    c: [mx, mz], mat: ME ? GATE_MAT() : pbr("weathered_planks"), locked: false, pins: 3, collide: COLLIDE, block: false });
}
// in the Middle East a yard isn't fenced with pickets but walled: cement blocks rendered over and washed in the sand's
// colours, head-high, a coping along the top, stepping down the slope in lengths. It stops rounds, and a man behind it
const YARD_TINTS = [0xd8c4a2, 0xcdb48e, 0xe0d2b8, 0xc9a983];
function yardWall(parent, ax, az, bx, bz, gate = -1) {
  const len = Math.hypot(bx - ax, bz - az); if (len < 0.3) return;
  const ux = (bx - ax) / len, uz = (bz - az) / len, ang = Math.atan2(bx - ax, bz - az), T = 0.22, H = R(1.65, 1.9);
  const m = pbr("white_rough_plaster", { color: YARD_TINTS[Math.floor(rng() * YARD_TINTS.length)] }), cap = pbr("white_rough_plaster", { color: 0xa89c88 });
  const geos = [], caps = [], n = Math.max(1, Math.round(len / 2.4));
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2; if (gate >= 0 && Math.abs(tm - gate) < 1.6 / len) continue;
    const L = (t1 - t0) * len, x = ax + (bx - ax) * tm, z = az + (bz - az) * tm, y = Math.min(height(ax + (bx - ax) * t0, az + (bz - az) * t0), height(ax + (bx - ax) * t1, az + (bz - az) * t1)) - 0.35, h = H + 0.35 + R(-0.03, 0.03);
    const b = boxGeo(T, h, L + 0.01, 2); b.rotateY(ang); b.translate(x, y + h / 2, z); geos.push(b);
    const c = boxGeo(T + 0.07, 0.07, L + 0.04, 2); c.rotateY(ang); c.translate(x, y + h + 0.035, z); caps.push(c);
    // (as boxes to walk into and that stop rounds, a metre at a time)
    for (let k = 0, kn = Math.ceil(L); k < kn; k++) { const a = (k / kn - 0.5) * L, e = ((k + 1) / kn - 0.5) * L, p0 = [x + ux * a, z + uz * a], p1 = [x + ux * e, z + uz * e], ex = Math.abs(uz) * T / 2 + 0.02, ez = Math.abs(ux) * T / 2 + 0.02;
      const box = { min: new THREE.Vector3(Math.min(p0[0], p1[0]) - ex, y, Math.min(p0[1], p1[1]) - ez), max: new THREE.Vector3(Math.max(p0[0], p1[0]) + ex, y + h, Math.max(p0[1], p1[1]) + ez), kind: "wall" };
      COLLIDE.push(box); BLOCK.push({ min: box.min.clone(), max: box.max.clone(), kind: "wall" }); } }
  if (!geos.length) return;
  for (const [gs, mat] of [[geos, m], [caps, cap]]) { const w = new THREE.Mesh(mergeGeometries(gs), mat); w.castShadow = w.receiveShadow = true; parent.add(w); }
}
const GATE_MAT = () => TRIM.gate || (TRIM.gate = new THREE.MeshStandardMaterial({ color: 0x2f5a62, roughness: 0.55, metalness: 0.45 }));
// sandbags: a wall of filled bags, two deep, laid in a running bond like brickwork with a single row along the top.
// Each bag is its own shape (a rounded pillow, slack at its tied end, its sides bulging) in woven burlap, each a
// little different in colour and lie
let SANDBAG = null, BAGS = null;
function burlap() {
  // (the weave: warp and weft threads over and under, uneven, some slub; a seam stitched along the bag's length)
  const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c = cv.getContext("2d");
  c.fillStyle = "#b9a682"; c.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) {
    const over = ((x >> 2) + (y >> 2)) % 2, v = 150 + rng() * 60 | 0;
    c.fillStyle = over ? `rgb(${v + 30},${v + 14},${v - 22})` : `rgb(${v + 8},${v - 6},${v - 38})`;
    if (over) c.fillRect(x, y + 0.5, 4, 3); else c.fillRect(x + 0.5, y, 3, 4);
    c.fillStyle = "rgba(40,30,15,.35)"; c.fillRect(x + (over ? 0 : 3.5), y + (over ? 3.5 : 0), over ? 4 : 0.5, over ? 0.5 : 4);
  }
  for (let n = 0; n < 60; n++) { c.fillStyle = `rgba(${rng() < 0.5 ? "70,55,30" : "220,205,170"},${0.08 + rng() * 0.12})`; c.fillRect(rng() * 256, rng() * 256, 2 + rng() * 40, 1 + rng() * 2); }
  c.strokeStyle = "rgba(60,45,25,.55)"; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(0, 128); c.lineTo(256, 128); c.stroke();
  // (dirt, darker at the bottom where it has sat in the mud)
  const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(60,45,25,0)"); gr.addColorStop(1, "rgba(60,45,25,.18)"); c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function bagShapes(sw = 18, sh = 10) {
  // (a few shapes, each bag one of them, turned and tinted: a rounded box pinched to its tied end, the top settled)
  const out = [];
  for (let k = 0; k < 4; k++) {
    const L = 0.31 + k * 0.012, H = 0.105, W = 0.17, g = new THREE.SphereGeometry(1, sw, sh), P = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      let nx = P.getX(i), ny = P.getY(i), nz = P.getZ(i);
      const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
      // (squarish but soft: a superellipsoid)
      nx = sp(nx, 0.45); ny = sp(ny, 0.6); nz = sp(nz, 0.5);
      const u = nx, tied = Math.max(0, u - 0.72) / 0.28, open = Math.max(0, -u - 0.8) / 0.2;
      // (the tied end gathered in, the folded end flatter; the sides bulging, the top settled in the middle)
      let y = ny * H * (1 - 0.55 * Math.pow(Math.abs(u), 6)) * (1 - 0.6 * tied * tied) * (1 - 0.3 * open);
      let z = nz * W * (1 - 0.35 * Math.pow(Math.abs(u), 6)) * (1 - 0.55 * tied * tied) * (1 + 0.06 * (1 - u * u));
      if (ny > 0) y -= 0.012 * (1 - u * u) * (1 - nz * nz) * (1 + k * 0.3);
      if (ny < 0) y *= 0.82;   // (flat underneath, where it sits)
      P.setXYZ(i, u * L, y, z);
      uv.setXY(i, u * 0.5 + 0.5, (Math.atan2(ny, nz) / Math.PI) * 0.5 + 0.5);
    }
    g.computeVertexNormals(); out.push(g);
  }
  return out;
}
function sandbags(parent, x, z, ry, len = 3.2, rows = 5, solid = true) {
  const m = SANDBAG || (SANDBAG = new THREE.MeshStandardMaterial({ map: burlap(), roughness: 0.97, vertexColors: true, normalMap: tex("brown_mud_02", "nor"), normalScale: new THREE.Vector2(0.35, 0.35) }));
  // (each wall made twice: as it is close by, and plainer, for further off; mergeStatic gathers them by place)
  BAGS = BAGS || [bagShapes(), bagShapes(8, 5)];
  const g = [], gf = [], y0 = height(x, z), c = Math.cos(ry), s = Math.sin(ry), step = 0.6, col = new THREE.Color();
  // (the bags of a row overlap their neighbours a little, as they're pressed in; each row sits in the dips of the one under)
  for (let r = 0; r < rows; r++) {
    const top = r === rows - 1, deep = top ? [0] : [-0.155, 0.155];
    for (const dz of deep) for (let i = 0; ; i++) {
      const lx = -len / 2 + (i + (r % 2) * 0.5) * step * 0.98 + 0.3; if (lx > len / 2 - 0.05) break;
      const kind = (rng() * BAGS[0].length) | 0, M = new THREE.Matrix4(), T = new THREE.Matrix4(), turn = (f, a) => M.premultiply(T[f](a));
      // (headers now and then in the back row: a bag laid across, binding the two rows)
      const header = !top && dz > 0 && rng() < 0.18;
      M.makeScale(1 + R(-0.05, 0.05), 1 + R(-0.08, 0.1), 1 + R(-0.05, 0.05));
      if (rng() < 0.5) turn("makeRotationY", Math.PI);
      turn("makeRotationZ", R(-0.04, 0.04)); turn("makeRotationX", R(-0.05, 0.05)); turn("makeRotationY", (header ? Math.PI / 2 : 0) + R(-0.07, 0.07));
      // (each its own shade: new bags pale, old ones greyed, a few muddy)
      // (tan jute mostly, olive army bags among them, a few old ones bleached grey; some muddy)
      const q = rng(), v = R(0.78, 0.95), mud = rng() < 0.18 ? 0.72 : 1;
      if (q < 0.62) col.setRGB(0.86 * v, 0.76 * v, 0.6 * v); else if (q < 0.88) col.setRGB(0.6 * v, 0.6 * v, 0.44 * v); else col.setRGB(0.84 * v, 0.82 * v, 0.76 * v);
      col.multiplyScalar(mud);
      const lz = dz + R(-0.015, 0.015) + (top ? R(-0.03, 0.03) : 0);
      turn("makeRotationY", ry); M.premultiply(T.makeTranslation(x + lx * c + lz * s, y0 + 0.08 + r * 0.19 + R(-0.01, 0.01), z - lx * s + lz * c));
      BAGS.forEach((shapes, k) => { const b = shapes[kind].clone().applyMatrix4(M), n = b.attributes.position.count, cols = new Float32Array(n * 3); for (let k = 0; k < n; k++) { cols[k * 3] = col.r; cols[k * 3 + 1] = col.g; cols[k * 3 + 2] = col.b; } b.setAttribute("color", new THREE.BufferAttribute(cols, 3)); (k ? gf : g).push(b); });
    }
  }
  const ms = new THREE.Mesh(mergeGeometries(g), m); ms.userData.plain = mergeGeometries(gf); ms.castShadow = ms.receiveShadow = true; parent.add(ms);
  if (!solid) return;
  aabb(COLLIDE, x, z, len / 2, 0.3, y0 - 0.2, y0 + rows * 0.19 + 0.1, ry, "dirt"); aabb(BLOCK, x, z, len / 2, 0.3, y0 - 0.2, y0 + rows * 0.19 + 0.05, ry, "dirt");
  COVER.push({ p: new THREE.Vector3(x + Math.sin(ry) * 0.9, 0, z + Math.cos(ry) * 0.9), low: true });
}

// the village: houses either side of the road, gardens fenced, sheds behind, a big tin barn to the east, a shelled house
export const HOUSES = [];
export const houseAt = p => INTERIORS.find(F => { const dx = p.x - F.x, dz = p.z - F.z; if (dx * dx + dz * dz > F.r2) return false; const lx = dx * F.c - dz * F.s, lz = dx * F.s + dz * F.c; return Math.abs(lx) < F.hw + 0.1 && Math.abs(lz) < F.hd + 0.1; }) || null;
function village(stat) {
  const rows = [-48, -28, -8, 14, 34, 54];
  rows.forEach((z, i) => {
    for (const side of [-1, 1]) {
      if (rng() < 0.12) continue;
      const rx = roadX(z), x = rx + side * R(15, 19), ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const ruined = (i === 2 && side === 1) || (i === 4 && side === -1) || rng() < TH.ruin;
      house(stat, x, z + R(-2, 2), ry, { ruined, vz: [z - 8.1, z + 11.2] }); HOUSES.push(new THREE.Vector3(x, 0, z));
      // the garden: a picket fence along the road with a gate, and the sides back to the shed
      const fx = rx + side * 7.5;
      fence(stat, fx, z - 8.5, fx, z + 8.5, 0.5, [x, z]);
      fence(stat, fx, z - 8.5, fx + side * 22, z - 8.5);
      if (rng() < 0.75) shed(stat, x + side * 9, z + R(-4, 4), ry + R(-0.1, 0.1));
    }
  });
  // second row, set back (a town's edge: a third row behind it)
  const back = [[-48, -20], [-44, 22], [46, -36], [52, 44]].concat(TH.dense ? [[-64, -44], [-66, 2], [-62, 40], [68, -14], [70, 24], [-30, 64], [30, 66]] : []);
  for (const [x, z] of back) { house(stat, x, z, R(0, 2) < 1 ? 0 : Math.PI / 2, { ruined: rng() < TH.ruin }); HOUSES.push(new THREE.Vector3(x, 0, z)); }
  // (a town's edge: the blocks of flats behind the houses; one in a village, three in a town; gutted where it.s been fought over long)
  const FL = TH.dense ? [[-92, -18, Math.PI / 2], [94, 14, -Math.PI / 2], [-90, 46, Math.PI / 2]] : [[-92, 8, Math.PI / 2]];
  FL.forEach(([fx, fz, fr]) => flats(stat, fx, fz, fr, TH.ruin, true));
  barn(stat, 46, 6);
  streets(stat);
  townEdges(stat); garages(stat);
  sandbags(stat, roadX(0) + 5.6, 0, 0.2, 3.2); sandbags(stat, roadX(26) - 5.8, 26, -0.1, 3.6);   // (off the road: the tank comes down it) sandbags(stat, 30, -20, 0.4, 3.2); sandbags(stat, -30, 4, -0.3, 3.2);
  landmarks(stat);
  checkpoint(stat);
}
// ---------------------------------------------------------------------------------------------------- landmarks
// what a town has besides its houses: in the east the village shop on the road in, the chapel past it, the old brick
// water tower; in Yemen the row of little shops under one slab, the mosque and its minaret, a concrete water tank on
// legs. Each a group of its own at x, z turned ry (a quarter turn), solid to the game: fought round, not in
function lmAt(stat, x, z, ry, hw, hd) {
  const c = Math.cos(ry), s = Math.sin(ry), W2 = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const y = Math.max(...[[0, 0], [hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]].map(([a, b]) => height(...W2(a, b)))) - 0.05;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; stat.add(g);
  const solid = (lx, lz, w2, d2, y0, y1, kind = "wall") => { const [cx, cz] = W2(lx, lz); for (const L of [COLLIDE, BLOCK]) aabb(L, cx, cz, w2, d2, y + y0, y + y1, ry, kind); };
  const cover = (lx, lz) => { const [cx, cz] = W2(lx, lz); COVER.push({ p: new THREE.Vector3(cx, 0, cz) }); };
  return { g, y, W2, solid, cover, ry, x, z };
}
// an enterable room of a landmark (L from lmAt): walls T thick, their outer faces at x0..x1, z0..z1 (local), H high,
// open at its holes [{ f: "+z" | "-z" | "+x" | "-x", a (its middle along the wall), w, y0, y1, door }] — a window up off
// the floor, a doorway down to it; `door` hangs one there (true, or the leaf's material), null leaves the doorway open.
// Its floor laid at 0.06; the room to the game (INTERIORS: its floor, and for the soldiers' routes its first doorway);
// at each doorway the step out, and the flight down to the ground where the floor stands high
const SIDE = { "+z": 0, "-z": Math.PI, "+x": Math.PI / 2, "-x": -Math.PI / 2 };
function lmRoom(L, mat, x0, x1, z0, z1, H, holes, o = {}) {
  const T = o.T || 0.22, P = (a0, a1, y0, y1, b0, b1, alongX) => alongX ? lmPiece(L.g, L.solid, mat, a0, a1, y0, y1, b0, b1) : lmPiece(L.g, L.solid, mat, b0, b1, y0, y1, a0, a1);
  const wall = (f, lo, hi, b0, b1, alongX) => { let c = lo;
    for (const h of holes.filter(h => h.f === f).sort((p, q) => p.a - q.a)) { const a0 = h.a - h.w / 2, a1 = h.a + h.w / 2; P(c, a0, 0, H, b0, b1, alongX); P(a0, a1, 0, h.y0, b0, b1, alongX); P(a0, a1, h.y1, H, b0, b1, alongX); c = a1; }
    P(c, hi, 0, H, b0, b1, alongX); };
  wall("+z", x0, x1, z1 - T, z1, true); wall("-z", x0, x1, z0, z0 + T, true); wall("+x", z0 + T, z1 - T, x1 - T, x1, false); wall("-x", z0 + T, z1 - T, x0, x0 + T, false);
  if (!o.noFloor) add(L.g, boxGeo(x1 - x0 - 2 * T, 0.06, z1 - z0 - 2 * T), o.floor || pbr("weathered_planks"), (x0 + x1) / 2, 0.03, (z0 + z1) / 2);
  const [fx, fz] = L.W2((x0 + x1) / 2, (z0 + z1) / 2), hw = (x1 - x0) / 2 - T, hd = (z1 - z0) / 2 - T;
  const F = { x: fx, z: fz, y: L.y + 0.06, ry: L.ry, c: Math.cos(L.ry), s: Math.sin(L.ry), hw, hd, r2: hw * hw + hd * hd + 1, earth: !!o.earth };
  INTERIORS.push(F);
  for (const h of holes) if (h.door !== undefined) lmDoor(L, F, h, x0, x1, z0, z1, T, o);
  return F;
}
function lmDoor(L, F, h, x0, x1, z0, z1, T, o = {}) {
  // (the doorway's middle in the wall, the way out of it, its own turn: +z out)
  const sa = SIDE[h.f], ox = Math.sin(sa), oz = Math.cos(sa), fa = L.ry + sa;
  const face = h.f[1] === "z" ? [h.a, h.f[0] === "+" ? z1 : z0] : [h.f[0] === "+" ? x1 : x0, h.a], mid = [face[0] - ox * T / 2, face[1] - oz * T / 2];
  const at = u => L.W2(mid[0] + ox * u, mid[1] + oz * u);
  let dr = null;
  if (h.door) { const [hx, hz] = L.W2(mid[0] - oz * h.w / 2, mid[1] + ox * h.w / 2);
    dr = DO.addDoor({ kind: "door", style: "door", x: hx, y: F.y - 0.015, z: hz, ry: fa, w: h.w - 0.04, h: Math.min(2.2, h.y1 - 0.05), max: 1.5, c: L.W2(...mid), mat: h.door === true ? DOOR_MAT() : h.door,
      locked: false, pins: 3, collide: COLLIDE, block: true, blockList: BLOCK }); }
  // (the landing outside, level with the floor; a flight down from it where the ground falls away, each step 0.18 at most)
  const LZ = T / 2 + (o.land || 0.9), TR = 0.28, fy = F.y, stm = o.step || pbr("white_rough_plaster", { color: 0x9a948a });
  const dropAt = run => { const [px, pz] = at(LZ + run + 0.15); return Math.max(0, fy - height(px, pz)); };
  let drop = dropAt(0), n = drop > 0.25 ? Math.ceil(drop / 0.18) : 0;
  if (n) { drop = dropAt((n - 1) * TR); n = drop > 0.25 ? Math.ceil(drop / 0.18) : 0; }
  const Ls = n ? (n - 1) * TR : 0, base = -drop - 0.45, sg = new THREE.Group(); sg.position.set(mid[0], 0, mid[1]); sg.rotation.y = sa; L.g.add(sg);
  add(sg, boxGeo(h.w + 0.6, 0.06 - base, LZ - T / 2), stm, 0, (0.06 + base) / 2, (LZ + T / 2) / 2);
  for (let k = 1; k < n; k++) { const top = 0.06 - k * drop / n; add(sg, boxGeo(h.w + 0.4, top - base, TR), stm, 0, (top + base) / 2, LZ + (k - 0.5) * TR); }
  const [sx, sz] = L.W2(...mid);
  STAIRS.push({ x: sx, z: sz, c: Math.cos(fa), s: Math.sin(fa), lx: 0, hw: h.w / 2 + 0.25, z0: -T / 2 - 0.06, zl: LZ, z1: LZ + (n ? Ls + 0.14 : 0), top: fy, foot: fy - drop, r2: (LZ + Ls + 2) ** 2 });
  if (!F.din) { const [ix, iz] = at(-T / 2 - 0.9), [px, pz] = at(LZ + Ls + 0.7); F.din = new THREE.Vector3(ix, fy, iz); F.dout = new THREE.Vector3(px, height(px, pz), pz); }
  return dr;
}
// (a doorway between two rooms: the floor carried through the wall's thickness)
function lmGap(L, lx, lz, hw, hd, y, ry = 0) { const [x, z] = L.W2(lx, lz), a = L.ry + ry; STAIRS.push({ x, z, c: Math.cos(a), s: Math.sin(a), lx: 0, hw, z0: -hd, zl: hd, z1: hd, top: y, foot: y, r2: (hw + hd + 1) ** 2 }); }
const lmIn = (L, F, lx, lz, face) => { const [x, z] = L.W2(lx, lz); COVER.push(face === undefined ? { p: new THREE.Vector3(x, 0, z), in: F } : { p: new THREE.Vector3(x, 0, z), in: F, face: L.ry + face }); };
// (furniture: a box on the floor, solid)
const lmFur = (L, m, fw, fh, fd, lx, lz, ly = 0.06) => { add(L.g, boxGeo(fw, fh, fd, 1), m, lx, ly + fh / 2, lz); L.solid(lx, lz, fw / 2, fd / 2, ly, ly + fh, "wood"); };
// (shelves along a wall with goods on them: lx, lz their middle, len along x (turned: along z), the goods in colours)
function lmShelves(L, lx, lz, len, turned, cols) { const wood = pbr("weathered_planks", { color: 0x8a6a4a });
  lmFur(L, wood, turned ? 0.4 : len, 1.9, turned ? len : 0.4, lx, lz);
  for (const yy of [0.55, 1.15, 1.75]) for (let t = -len / 2 + 0.15; t < len / 2 - 0.1; t += R(0.2, 0.32)) { if (rng() < 0.15) continue; const hh = R(0.14, 0.3), c = cols[Math.floor(rng() * cols.length)];
    add(L.g, boxGeo(turned ? 0.22 : R(0.12, 0.22), hh, turned ? R(0.12, 0.22) : 0.22, 0.5), lmMat("good" + c, { color: c, roughness: 0.6 }), lx + (turned ? (lx > 0 ? -0.22 : 0.22) : t), yy + hh / 2, lz + (turned ? t : (lz > 0 ? -0.22 : 0.22))); } }
const GOODS = [0xc8322a, 0x2a5ab8, 0xe0c040, 0x2a8a4a, 0xe8e2d4, 0xd87a2a, 0x7a3a8a];
// a round tower's room at its foot: the shaft (r0 at y0 to r1 at y1) slit for the doorway, a square room inside it, the
// door hung, the tunnel through the thick wall lined, the rest of the round solid to the game; its ceiling at H
function roundRoom(L, mat, r0, r1, y0, y1, half, T, H, dw, dh, doorM, floorM, segs = 18) {
  const rAt = y => r0 + (r1 - r0) * (y - y0) / (y1 - y0), gap = 2 * Math.asin(Math.min(0.95, (dw / 2 + 0.06) / rAt(dh)));
  add(L.g, new THREE.CylinderGeometry(rAt(dh), r0, dh - y0, segs, 1, false, gap / 2, Math.PI * 2 - gap), mat, 0, (y0 + dh) / 2, 0);
  add(L.g, new THREE.CylinderGeometry(r1, rAt(dh), y1 - dh, segs), mat, 0, (dh + y1) / 2, 0);
  const F = lmRoom(L, mat, -half, half, -half, half, H, [{ f: "+z", a: 0, w: dw, y0: 0, y1: dh, door: doorM }], { floor: floorM, T, land: r0 - half + 0.9 });
  const R0 = rAt(0) + 0.04;
  for (const sx of [-1, 1]) lmPiece(L.g, L.solid, mat, Math.min(sx * dw / 2, sx * half), Math.max(sx * dw / 2, sx * half), 0, dh, half, R0);
  lmPiece(L.g, L.solid, mat, -dw / 2, dw / 2, dh, H, half, R0);
  L.solid(0, 0, half, half, H, y1); for (const sx of [-1, 1]) { L.solid(sx * (half + R0) / 2, 0, (R0 - half) / 2, half, y0, H); } L.solid(0, -(half + R0) / 2, half, (R0 - half) / 2, y0, H);
  add(L.g, boxGeo(2 * half, 0.15, 2 * half), mat, 0, H + 0.075, 0);
  return F;
}
const winLight = () => lmMat("winLight", { color: 0xc4ccd2, emissive: 0x8a96a0, emissiveIntensity: 0.5, roughness: 0.3 });
const LM = {};
const lmMat = (k, o) => LM[k] || (LM[k] = new THREE.MeshStandardMaterial(o));
// (a painted signboard: its lettering as big as the board takes, a thin border, the paint faded and flaking a little)
function signMat(text, bg, fg, w = 640, h = 112) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d");
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.globalAlpha = 0.8; c.lineWidth = h * 0.05; c.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.16 > 0 ? h - h * 0.16 : h);
  c.globalAlpha = 1; c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle"; let fs = h * 0.7;
  const font = () => `700 ${fs}px Oswald, "Arial Narrow", Impact, "Geeza Pro", "Noto Naskh Arabic", sans-serif`; c.font = font();
  while (c.measureText(text).width > w * 0.84 && fs > 8) { fs -= 2; c.font = font(); }
  c.fillText(text, w / 2, h / 2 + h * 0.04);
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(${rng() < 0.5 ? "255,250,235" : "40,30,20"},${0.05 + rng() * 0.12})`; c.fillRect(rng() * w, rng() * h, 2 + rng() * 18, 1 + rng() * 4); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.65 });
}
// (a gable end: a triangle w wide and rise high, its face to +z)
const gableGeo = (w, rise) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, rise); sh.closePath(); const g = new THREE.ShapeGeometry(sh);
  const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.5, p.getY(i) / 2.5); return g; };
// (an onion dome, r across at its widest, standing on its base)
const onionGeo = r => new THREE.LatheGeometry([[0, 0], [0.8, 0], [0.95, 0.3], [1, 0.62], [0.88, 1.0], [0.6, 1.36], [0.3, 1.66], [0.1, 1.95], [0.03, 2.2], [0, 2.25]].map(([a, b]) => new THREE.Vector2(a * r, b * r)), 18);
// (an Orthodox cross: the upright, the bar, the short bar over it, the slanted footrest)
function orthoCross(g, x, y, z, k, m) {
  add(g, boxGeo(0.06 * k, 1.3 * k, 0.06 * k), m, x, y + 0.65 * k, z); add(g, boxGeo(0.62 * k, 0.06 * k, 0.06 * k), m, x, y + 0.88 * k, z); add(g, boxGeo(0.32 * k, 0.05 * k, 0.05 * k), m, x, y + 1.12 * k, z);
  const f = add(g, boxGeo(0.4 * k, 0.05 * k, 0.05 * k), m, x, y + 0.36 * k, z); f.rotation.z = 0.4; }
// (an arched window: the dark of the opening, the arch over it; in Yemen gypsum round it and the coloured half-moon)
function archWin(g, lx, ly, lz, ry, ww, hh, edge, fan, open = false, pane = darkMat) {
  const p = new THREE.Group(); p.position.set(lx, ly, lz); p.rotation.y = ry; g.add(p);
  if (!open) add(p, boxGeo(ww, hh, 0.04), pane, 0, 0, 0); add(p, new THREE.CircleGeometry(ww / 2, 14, 0, Math.PI), fan || pane, 0, hh / 2, 0.021);
  if (edge) { for (const sx of [-1, 1]) add(p, boxGeo(0.14, hh, 0.05), edge, sx * (ww / 2 + 0.07), 0, 0.01); if (!open) add(p, boxGeo(ww + 0.34, 0.12, 0.07), edge, 0, -hh / 2 - 0.05, 0.02);
    add(p, new THREE.RingGeometry(ww / 2, ww / 2 + 0.14, 14, 1, 0, Math.PI), edge, 0, hh / 2, 0.03); }
}
// the village shop: a brick-plinthed box in cream render, its window barred, its sign over the door, crates by the step
function vShop(stat, x, z, ry) {
  const w = 9, d = 6.5, h = 3.3, L = lmAt(stat, x, z, ry, w / 2, d / 2), { g, solid, cover } = L;
  const wall = pbr("white_rough_plaster", { color: 0xdccfb2 }), blue = lmMat("blue", { color: 0x3d6e9a, roughness: 0.6 }), conc = pbr("white_rough_plaster", { color: 0x9a948a }), fz = d / 2;
  add(g, boxGeo(w + 0.12, 1.4, d + 0.12), pbr("red_brick_03"), 0, -0.7, 0);
  const F = lmRoom(L, wall, -w / 2, w / 2, -d / 2, d / 2, h, [{ f: "+z", a: -1.6, w: 4.2, y0: 0.85, y1: 2.65 }, { f: "+z", a: 2.6, w: 1.0, y0: 0, y1: 2.15, door: lmMat("shopDoor", { color: 0x5f7f9a, roughness: 0.6 }) },
    { f: "-z", a: -2.2, w: 1.2, y0: 1.3, y1: 2.3 }], { floor: pbr("white_rough_plaster", { color: 0x8a8478 }) });
  // (the window: glass, blue frames, steel bars across it, the sill)
  { const gl = add(g, boxGeo(4.1, 1.7, 0.02), glassMat, -1.6, 1.75, fz - 0.06); gl.castShadow = false; }
  for (const dx of [-3.68, -2.28, -0.92, 0.48]) add(g, boxGeo(0.09, 1.86, 0.07), blue, dx, 1.75, fz + 0.02);
  for (const dy of [0.85, 2.18, 2.66]) add(g, boxGeo(4.3, 0.08, 0.07), blue, -1.6, dy, fz + 0.02);
  for (let i = 0; i <= 16; i++) add(g, boxGeo(0.025, 1.78, 0.025), TRIM.metal, -3.6 + i * 0.25, 1.75, fz + 0.14);
  for (const dy of [1.2, 2.3]) add(g, boxGeo(4.1, 0.04, 0.04), TRIM.metal, -1.6, dy, fz + 0.14);
  add(g, boxGeo(4.5, 0.07, 0.24), conc, -1.6, 0.8, fz + 0.1);
  // (the back window, the door's frame and the tin hood over it)
  for (const [dx, dy, ww, hh] of [[-0.62, 0, 0.08, 1.08], [0.62, 0, 0.08, 1.08], [0, 0.52, 1.32, 0.08], [0, -0.52, 1.32, 0.08]]) add(g, boxGeo(ww, hh, 0.06), blue, -2.2 + dx, 1.8 + dy, -fz - 0.01);
  { const gl = add(g, boxGeo(1.2, 1.0, 0.02), glassMat, -2.2, 1.8, -fz + 0.1); gl.castShadow = false; }
  for (const sx of [-1, 1]) add(g, boxGeo(0.1, 2.2, 0.06), blue, 2.6 + sx * 0.55, 1.1, fz + 0.02); add(g, boxGeo(1.2, 0.1, 0.06), blue, 2.6, 2.2, fz + 0.02);
  { const hood = add(g, boxGeo(1.9, 0.04, 0.9), pbr("rusty_corrugated_iron", { metal: true }), 2.6, 2.55, fz + 0.45); hood.rotation.x = 0.2; }
  // (the roof: a slab and tin over it running back, the fascia along the front its sign is on)
  add(g, boxGeo(w + 0.3, 0.18, d + 0.3), conc, 0, h + 0.09, 0);
  { const r = add(g, boxGeo(w + 0.5, 0.05, d + 0.7, 2), pbr("rusty_corrugated_iron", { metal: true, side: THREE.DoubleSide }), 0, h + 0.5, -0.1); r.rotation.x = 0.09; }
  add(g, boxGeo(w + 0.4, 0.95, 0.14), wall, 0, h + 0.5, fz + 0.12);
  add(g, new THREE.PlaneGeometry(5.6, 0.78), signMat("ПРОДУКТИ", "#2f5f8c", "#f1ede2", 720, 100), -0.4, h + 0.5, fz + 0.2);
  add(g, boxGeo(0.09, h + 0.4, 0.09), TRIM.metal, w / 2 - 0.15, (h + 0.4) / 2, fz + 0.1);
  for (const [cx, cy, cz, col] of [[4.0, 0.17, fz + 0.5, 0xb8322a], [4.0, 0.5, fz + 0.5, 0xb8322a], [4.0, 0.17, fz + 0.9, 0x2a5ab8], [3.95, 0.83, fz + 0.52, 0x2a8a4a]])
    add(g, boxGeo(0.5, 0.32, 0.36, 0.5), lmMat("crate" + col, { color: col, roughness: 0.55 }), cx, cy - 0.04, cz);
  { const wood = pbr("weathered_planks"); add(g, boxGeo(1.6, 0.06, 0.4), wood, -2.0, 0.45, fz + 0.9); for (const sx of [-0.7, 0.7]) add(g, boxGeo(0.08, 0.45, 0.36), wood, -2.0 + sx, 0.22, fz + 0.9); }
  // inside: the counter across, the shelves along the back and the end, the goods on them, the fridge, the till
  const wood = pbr("weathered_planks", { color: 0x8a6a4a });
  lmFur(L, wood, 3.4, 1.0, 0.6, 0.2, 0.3); add(g, boxGeo(0.35, 0.22, 0.3), lmMat("till", { color: 0x2a2a2a, roughness: 0.5 }), 1.2, 1.17, 0.3);
  lmShelves(L, -1.0, -d / 2 + 0.42, 5.2, false, GOODS); lmShelves(L, -w / 2 + 0.42, -0.6, 2.6, true, GOODS);
  lmFur(L, lmMat("fridge", { color: 0xe6e6e2, roughness: 0.35 }), 0.8, 1.9, 0.7, w / 2 - 0.65, -d / 2 + 0.6);
  add(g, new THREE.PlaneGeometry(0.66, 1.5), lmMat("fridgeGlass", { color: 0x9ab4c4, emissive: 0x506878, emissiveIntensity: 0.4, roughness: 0.2 }), w / 2 - 0.65, 1.1, -d / 2 + 0.96);
  solid(0, 0, w / 2, d / 2, h, h + 1.0); lmIn(L, F, -1.6, fz - 0.9); lmIn(L, F, -2.2, -fz + 0.9, Math.PI);
  cover(w / 2 + 0.8, d / 2 + 0.8); cover(-w / 2 - 0.8, d / 2 + 0.8); cover(w / 2 + 0.8, -d / 2 - 0.8); cover(-w / 2 - 0.8, -d / 2 - 0.8);
}
// the chapel: whitewashed, a tin roof painted green, the blue onion dome on its drum over the nave, the apse round at
// the east end; the belfry over the door, open, its bell hung, its little gilded dome
function chapel(stat, x, z, ry) {
  const w = 6, d = 9, h = 4.4, rise = w * 0.42, TD = 2.8, L = lmAt(stat, x, z, ry, w / 2, d / 2 + TD), { g, solid, cover } = L;
  const wall = pbr("white_rough_plaster", { color: 0xf2eee4 }), band = pbr("white_rough_plaster", { color: 0xcfc8b8 }), roofM = lmMat("chRoof", { color: 0x3e6a58, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide }),
    gold = lmMat("gold", { color: 0xcaa04a, roughness: 0.28, metalness: 0.95 }), dome = lmMat("dome", { color: 0x2f5f9a, roughness: 0.35, metalness: 0.5 }), wood = pbr("weathered_planks", { color: 0x7a5a3a }),
    flr = pbr("white_rough_plaster", { color: 0x9c9284 });
  const ring = (cx, cz, ww, dd, yy, hh, m) => { for (const s of [-1, 1]) { add(g, boxGeo(ww + 0.14, hh, 0.07), m, cx, yy, cz + s * (dd / 2 + 0.035)); add(g, boxGeo(0.07, hh, dd), m, cx + s * (ww / 2 + 0.035), yy, cz); } };
  add(g, boxGeo(w + 0.3, 1.5, d + 0.3), band, 0, -0.75, 0);
  const F = lmRoom(L, wall, -w / 2, w / 2, -d / 2, d / 2, h, [{ f: "+z", a: 0, w: 1.2, y0: 0, y1: 2.3 }], { floor: flr, T: 0.3 });
  ring(0, 0, w, d, h - 0.12, 0.2, band); ring(0, 0, w, d, 0.14, 0.28, band); add(g, boxGeo(w - 0.6, 0.08, d - 0.6), wall, 0, h - 0.04, 0);
  const half = w / 2 + 0.35, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const s of [-1, 1]) { const r = add(g, boxGeo(slope, 0.06, d + 0.5, 2), roofM, s * half / 2, h + rise / 2, 0); r.rotation.z = -s * ang; }
  add(g, boxGeo(0.14, 0.14, d + 0.6), roofM, 0, h + rise + 0.05, 0);
  for (const s of [-1, 1]) { const gb = add(g, gableGeo(w, rise), wall, 0, h, s * d / 2); gb.rotation.y = s > 0 ? 0 : Math.PI; }
  add(g, new THREE.CylinderGeometry(2.2, 2.2, h - 0.4, 18, 1, false, Math.PI / 2, Math.PI), wall, 0, (h - 0.4) / 2, -d / 2);
  add(g, new THREE.ConeGeometry(2.45, 1.4, 18, 1, false, Math.PI / 2, Math.PI), roofM, 0, h - 0.4 + 0.7, -d / 2);
  const dy = h + rise - 0.5; add(g, new THREE.CylinderGeometry(0.95, 0.95, 1.7, 12), wall, 0, dy + 0.85, -0.6);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; archWin(g, Math.sin(a) * 0.96, dy + 0.85, -0.6 + Math.cos(a) * 0.96, a, 0.28, 0.55, null, null); }
  add(g, new THREE.CylinderGeometry(1.05, 1.05, 0.14, 12), roofM, 0, dy + 1.72, -0.6); add(g, onionGeo(1.1), dome, 0, dy + 1.78, -0.6);
  orthoCross(g, 0, dy + 1.78 + 2.4, -0.6, 1.1, gold);
  // (its windows, three down each side: dark outside, the daylight in them inside)
  for (const s of [-1, 1]) for (const wz of [-2.6, 0, 2.6]) { archWin(g, s * (w / 2 + 0.01), 2.1, wz, s * Math.PI / 2, 0.62, 1.4, band, null); archWin(g, s * (w / 2 - 0.31), 2.1, wz, s * Math.PI / 2 + Math.PI, 0.62, 1.4, null, null, false, winLight()); }
  // (the porch under the belfry, the way in; the belfry open above on its four piers, the bell, the gilded onion)
  const tz = d / 2 + TD / 2, TH0 = h + 1.6, BH = 1.7;
  add(g, boxGeo(TD + 0.3, 1.5, TD + 0.3), band, 0, -0.75, tz);
  const F2 = lmRoom(L, wall, -TD / 2, TD / 2, d / 2, d / 2 + TD, TH0, [{ f: "+z", a: 0, w: 1.25, y0: 0, y1: 2.3, door: wood }, { f: "-z", a: 0, w: 1.2, y0: 0, y1: 2.3 }], { floor: flr, T: 0.3 });
  lmGap(L, 0, d / 2, 0.6, 0.36, F.y); F.din = new THREE.Vector3(...[L.W2(0, d / 2 - 1.0)].map(([a, b]) => [a, F.y, b])[0]); F.dout = new THREE.Vector3(...[L.W2(0, d / 2 + 1.0)].map(([a, b]) => [a, F.y, b])[0]);
  add(g, boxGeo(TD + 0.16, 0.2, TD + 0.16), band, 0, TH0 - 0.1, tz);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(g, boxGeo(0.42, BH, 0.42), wall, a * (TD / 2 - 0.21), TH0 + BH / 2, tz + b * (TD / 2 - 0.21));
  add(g, boxGeo(TD + 0.2, 0.22, TD + 0.2), band, 0, TH0 + BH + 0.11, tz);
  { const bell = add(g, new THREE.LatheGeometry([[0, 0.55], [0.12, 0.55], [0.2, 0.45], [0.24, 0.15], [0.34, 0.02], [0.36, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 14), lmMat("bronze", { color: 0x7a5a2a, roughness: 0.4, metalness: 0.85, side: THREE.DoubleSide }), 0, TH0 + BH - 0.75, tz); bell.castShadow = true;
    add(g, boxGeo(TD - 0.4, 0.12, 0.12), wood, 0, TH0 + BH - 0.12, tz); }
  { const p = add(g, new THREE.ConeGeometry(TD * 0.78, 1.5, 4), roofM, 0, TH0 + BH + 0.22 + 0.75, tz); p.rotation.y = Math.PI / 4; }
  add(g, onionGeo(0.42), gold, 0, TH0 + BH + 1.3, tz); orthoCross(g, 0, TH0 + BH + 1.3 + 0.9, tz, 0.75, gold);
  archWin(g, 0, 1.15, d / 2 + TD + 0.01, 0, 1.3, 2.3, band, null, true);
  add(g, boxGeo(0.5, 0.62, 0.05), lmMat("icon", { color: 0x8a6a2a, roughness: 0.4, metalness: 0.6 }), 0, 3.25, d / 2 + TD + 0.03);
  // inside: the icon screen across the east end, its royal doors open in the middle, the icons in their gilt frames;
  // the candle stand, the benches along the walls, a runner down the floor
  { const iz = -d / 2 + 1.25, scr = lmMat("iconWood", { color: 0x6a4424, roughness: 0.5 }), cols = [0x8a1f1a, 0x1f3f7a, 0x6a1a4a, 0x1f5a3a];
    for (const sx of [-1, 1]) { const a = sx * 0.6, b = sx * (w / 2 - 0.3); lmPiece(g, solid, scr, Math.min(a, b), Math.max(a, b), 0.06, 3.3, iz - 0.07, iz + 0.07, "wood");
      for (let i = 0; i < 2; i++) { const ix = sx * (1.05 + i * 0.85); add(g, boxGeo(0.66, 1.0, 0.03), gold, ix, 1.75, iz + 0.085); add(g, boxGeo(0.54, 0.86, 0.03), lmMat("icon" + cols[(i + (sx > 0 ? 2 : 0)) % 4], { color: cols[(i + (sx > 0 ? 2 : 0)) % 4], roughness: 0.5 }), ix, 1.75, iz + 0.1);
        add(g, new THREE.CircleGeometry(0.16, 14), gold, ix, 1.98, iz + 0.12); } }
    add(g, boxGeo(w - 0.6, 0.3, 0.16), gold, 0, 3.45, iz); add(g, new THREE.RingGeometry(0.5, 0.62, 16, 1, 0, Math.PI), gold, 0, 2.5, iz + 0.09);
    add(g, boxGeo(w - 0.6, 2.5, 0.06), lmMat("iconWood", { color: 0x6a4424, roughness: 0.5 }), 0, 4.1, iz);
    add(g, new THREE.CylinderGeometry(0.03, 0.05, 1.0, 8), gold, -1.2, 0.56, 0.6); add(g, new THREE.CylinderGeometry(0.28, 0.24, 0.05, 14), gold, -1.2, 1.08, 0.6); solid(-1.2, 0.6, 0.25, 0.25, 0.06, 1.1, "metal");
    for (let i = 0; i < 9; i++) add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), lmMat("candle", { color: 0xf0e6c8, emissive: 0xffc070, emissiveIntensity: 0.4 }), -1.2 + Math.cos(i) * 0.18, 1.18, 0.6 + Math.sin(i) * 0.18);
    for (const sx of [-1, 1]) lmFur(L, wood, 0.4, 0.45, 2.6, sx * (w / 2 - 0.55), 1.6);
    add(g, boxGeo(1.0, 0.01, d - 2.4), lmMat("runner", { color: 0x7a2420, roughness: 0.95 }), 0, 0.065, 0.6); }
  solid(0, 0, w / 2, d / 2, h, h + rise); solid(0, tz, TD / 2, TD / 2, TH0, TH0 + BH + 1.2); solid(0, -d / 2 - 1.1, 2.2, 1.1, -1.3, h - 0.4);
  lmIn(L, F, w / 2 - 0.8, 0, Math.PI / 2); lmIn(L, F, -w / 2 + 0.8, 2, -Math.PI / 2); lmIn(L, F2, 0, d / 2 + TD - 0.8);
  cover(w / 2 + 0.8, d / 2 - 0.5); cover(-w / 2 - 0.8, d / 2 - 0.5); cover(w / 2 + 0.8, -d / 2 + 0.5); cover(-w / 2 - 0.8, -d / 2 + 0.5);
}
// the water tower the collective farm put up: a brick shaft, a riveted steel tank on it gone to rust, its cap, the
// ladder up the side, a rail round the tank. In the Middle East a concrete tank on four legs braced
function waterTower(stat, x, z) {
  const L = lmAt(stat, x, z, 0, 2, 2), { g, solid } = L;
  if (ME) { const con = pbr("white_rough_plaster", { color: 0xb9b0a0 }), Lh = 12;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(g, boxGeo(0.45, Lh + 1, 0.45), con, a * 2, (Lh - 1) / 2, b * 2);
    for (const yy of [4, 8, 11.6]) for (const s of [-1, 1]) { add(g, boxGeo(4.4, 0.32, 0.3), con, 0, yy, s * 2); add(g, boxGeo(0.3, 0.32, 4.4), con, s * 2, yy, 0); }
    add(g, new THREE.CylinderGeometry(3.3, 2.6, 1.0, 22), con, 0, Lh + 0.5, 0); add(g, new THREE.CylinderGeometry(3.3, 3.3, 3.2, 22), con, 0, Lh + 2.6, 0);
    add(g, new THREE.CylinderGeometry(3.4, 3.4, 0.2, 22), con, 0, Lh + 4.3, 0); add(g, new THREE.ConeGeometry(3.3, 0.8, 22), con, 0, Lh + 4.8, 0);
    for (let i = 0; i < 34; i++) add(g, boxGeo(0.5, 0.03, 0.03), TRIM.metal, 2.0, 0.3 + i * 0.35, 0.25);
    for (const s of [-1, 1]) add(g, boxGeo(0.04, Lh, 0.04), TRIM.metal, 2.0 + s * 0.24, Lh / 2, 0.25);
    // (a pump house of block between its legs, its door open)
    const F = lmRoom(L, con, -1.4, 1.4, -1.4, 1.4, 2.4, [{ f: "+z", a: 0, w: 0.9, y0: 0, y1: 2.0, door: lmMat("pumpDoor", { color: 0x4a6a6a, roughness: 0.6, metalness: 0.4 }) }], { floor: con, T: 0.2 });
    add(g, boxGeo(3.0, 0.15, 3.0), con, 0, 2.47, 0); solid(0, 0, 1.4, 1.4, 2.4, 2.6);
    add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.7, 12), TRIM.metal, -0.6, 0.41, -0.6); add(g, new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), TRIM.metal, -0.6, 1.3, -0.95); solid(-0.6, -0.6, 0.3, 0.3, 0.06, 0.8, "metal");
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(a * 2, b * 2, 0.3, 0.3, -1, Lh);
    solid(0, 0, 3.3, 3.3, Lh, Lh + 4.4); return; }
  const brick = pbr("red_brick_03"), rust = lmMat("tankRust", { color: 0x6e5646, roughness: 0.75, metalness: 0.55 }), SH = 13;
  // (its foot: a little room in the shaft, the door to it, a ladder inside up to the hatch)
  const F = roundRoom(L, brick, 1.9, 1.55, -1, SH, 1.25, 0.3, 2.6, 0.9, 2.0, pbr("weathered_planks", { color: 0x5a6a5a }), pbr("white_rough_plaster", { color: 0x8a8478 }));
  for (const sx of [-1, 1]) add(g, boxGeo(0.05, 2.5, 0.05), TRIM.metal, 0.45 + sx * 0.22, 1.3, -0.9); for (let i = 0; i < 8; i++) add(g, boxGeo(0.44, 0.03, 0.03), TRIM.metal, 0.45, 0.35 + i * 0.3, -0.9);
  add(g, new THREE.CylinderGeometry(2.1, 2.1, 0.4, 18), pbr("white_rough_plaster", { color: 0x9a948a }), 0, -0.3, 0);
  for (const yy of [5, 9]) add(g, boxGeo(0.3, 0.55, 0.2), darkMat, 0, yy, -1.72);
  add(g, new THREE.CylinderGeometry(2.0, 1.55, 0.7, 18), brick, 0, SH + 0.35, 0);
  add(g, new THREE.CylinderGeometry(2.8, 2.8, 3.6, 24), rust, 0, SH + 0.7 + 1.8, 0);
  for (const yy of [0.05, 1.2, 2.4, 3.55]) add(g, new THREE.CylinderGeometry(2.84, 2.84, 0.07, 24), TRIM.metal, 0, SH + 0.7 + yy, 0);
  add(g, new THREE.ConeGeometry(2.95, 1.1, 24), rust, 0, SH + 0.7 + 3.6 + 0.55, 0); add(g, new THREE.CylinderGeometry(0.25, 0.25, 0.5, 8), TRIM.metal, 0, SH + 0.7 + 3.6 + 1.2, 0);
  add(g, new THREE.TorusGeometry(3.25, 0.03, 4, 40), TRIM.metal, 0, SH + 1.5, 0).rotation.x = Math.PI / 2;
  add(g, new THREE.CylinderGeometry(3.3, 3.3, 0.06, 24, 1, true), lmMat("grate", { color: 0x4a4a46, roughness: 0.7, metalness: 0.5, side: THREE.DoubleSide }), 0, SH + 0.68, 0);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; add(g, boxGeo(0.04, 0.85, 0.04), TRIM.metal, Math.sin(a) * 3.25, SH + 1.1, Math.cos(a) * 3.25); }
  for (const s of [-1, 1]) add(g, boxGeo(0.04, SH + 0.7, 0.04), TRIM.metal, 0.22 * s, (SH + 0.7) / 2, -1.95);
  for (let i = 0; i < 44; i++) add(g, boxGeo(0.44, 0.03, 0.03), TRIM.metal, 0, 0.35 + i * 0.3, -1.95);
  solid(0, 0, 2.8, 2.8, SH + 0.7, SH + 4.3, "metal"); lmIn(L, F, 0, -0.4);
}
// a row of little shops in Yemen: four under one slab that runs out over the pavement on steel posts, a roll-up shutter
// each, some up, their signs over them; plastic crates and gas bottles out front, the tank and the dish on the roof
function souk(stat, x, z, ry) {
  const n = 4, sw = 3.6, w = n * sw, d = 5, h = 3.3, L = lmAt(stat, x, z, ry, w / 2, d / 2), { g, solid, cover } = L;
  const wall = pbr("white_rough_plaster", { color: 0xd6c4a2 }), con = pbr("white_rough_plaster", { color: 0xa8a296 }), fz = d / 2;
  add(g, boxGeo(w + 0.12, 1.4, d + 0.12), con, 0, -0.7, 0);
  add(g, boxGeo(w + 0.4, 0.22, d + 1.7), con, 0, h + 0.11, 0.7);
  add(g, boxGeo(w + 0.4, 0.9, 0.16), wall, 0, h + 0.55, -d / 2); for (const s of [-1, 1]) add(g, boxGeo(0.16, 0.9, d), wall, s * (w / 2 + 0.12), h + 0.55, 0);
  for (let i = 0; i <= n; i++) { const px = -w / 2 + i * sw; add(g, boxGeo(0.32, h, 0.22), con, px, h / 2, fz + 0.06); add(g, boxGeo(0.1, h, 0.1), TRIM.metal, px, h / 2, fz + 1.4); }
  const words = [["بقالة", "#1f6a4a"], ["مخبز", "#8a2a22"], ["صيدلية", "#2a4f8a"], ["خياط", "#5a3a6a"]], cols = [0x4f9a82, 0x3f78b0, 0xa4a8ac, 0xc89a3a];
  // (each shop a room of its own behind its shutter: up, it's open and you can go in; down, it's shut)
  for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * sw, cx = x0 + sw / 2, open = i === 0 || rng() < 0.55, ci = (i + Math.floor(rng() * 4)) % 4;
    const sh = lmMat("shut" + ci, { color: cols[ci], roughness: 0.5, metalness: 0.35, normalMap: tex("rusty_corrugated_iron", "nor"), normalScale: new THREE.Vector2(0.8, 0.8) });
    const F = lmRoom(L, wall, x0, x0 + sw, -d / 2, d / 2, h, [open ? { f: "+z", a: cx, w: sw - 0.5, y0: 0, y1: 2.6, door: null } : { f: "+z", a: cx, w: sw - 0.5, y0: 0, y1: 2.6 }], { floor: con, T: 0.2 });
    const up = open ? 2.25 : 0;
    add(g, boxGeo(sw - 0.44, 2.6 - up, 0.05), sh, cx, up + (2.6 - up) / 2, fz + 0.04); add(g, boxGeo(sw - 0.36, 0.34, 0.34), sh, cx, 2.78, fz + 0.15);
    if (!open) solid(cx, fz, (sw - 0.44) / 2, 0.08, 0, 2.6, "metal");
    add(g, new THREE.PlaneGeometry(sw - 0.5, 0.42), signMat(words[i][0], words[i][1], "#f4efe2", 480, 96), cx, 3.08, fz + 0.18);
    if (open) { // (inside: the counter, the shelves and their goods; crates out front)
      lmFur(L, pbr("weathered_planks", { color: 0x8a6a4a }), 1.6, 0.95, 0.55, cx - 0.6, 0.2); lmShelves(L, cx, -d / 2 + 0.42, sw - 0.6, false, GOODS); lmIn(L, F, cx + 0.8, fz - 0.8);
      for (let k = 0; k < 3; k++) add(g, boxGeo(0.5, 0.3, 0.36, 0.5), lmMat("crate" + k, { color: [0x2a5ab8, 0xc8b42a, 0x2a8a4a][k], roughness: 0.55 }), cx + (k - 1) * 0.9, 0.13 + (k === 2 ? 0.3 : 0), fz + 1.0); } }
  for (let k = 0; k < 3; k++) add(g, new THREE.CylinderGeometry(0.15, 0.15, 0.62, 12), lmMat("gas", { color: 0x2d5fa0, roughness: 0.4, metalness: 0.4 }), w / 2 - 0.6 - k * 0.34, 0.27, fz + 0.4);
  { const tk = TRIM.tank || (TRIM.tank = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.55 })); add(g, new THREE.CylinderGeometry(0.6, 0.6, 1.1, 16), tk, -w / 2 + 1.6, h + 0.77, -0.8); add(g, new THREE.CylinderGeometry(0.6, 0.6, 1.1, 16), tk, -w / 2 + 3.0, h + 0.77, -0.8);
    const dish = add(g, new THREE.SphereGeometry(0.42, 14, 6, 0, Math.PI * 2, 0, 0.7), lmMat("dish", { color: 0xd8d6d0, roughness: 0.5, side: THREE.DoubleSide }), w / 2 - 1.2, h + 0.9, -1); dish.rotation.x = -1.0;
    for (const s of [-1, 1]) add(g, boxGeo(0.8, 0.55, 0.3), lmMat("ac", { color: 0xd4d2cc, roughness: 0.6 }), s * (w / 2 + 0.16), 2.4, -0.8, Math.PI / 2); }
  solid(0, 0, w / 2, d / 2, h, h + 1.0); for (let i = 0; i <= n; i += 2) cover(-w / 2 + i * sw, fz + 1.9); cover(w / 2 + 0.8, -d / 2 - 0.8); cover(-w / 2 - 0.8, -d / 2 - 0.8);
}
// the mosque: a prayer hall in pale render, its parapet stepped, its windows in gypsum with their coloured half-moons, a
// white dome on its drum; at its corner the minaret, banded white, its balcony, the loudspeakers, the crescent on top
function mosque(stat, x, z, ry) {
  const w = 12, d = 10, h = 5.2, L = lmAt(stat, x, z, ry, w / 2 + 1.5, d / 2 + 1.5), { g, solid, cover } = L;
  const wall = pbr("white_rough_plaster", { color: 0xeadfc8 }), con = pbr("white_rough_plaster", { color: 0xa8a296 }), gy = GYPSUM(), white = lmMat("domeW", { color: 0xf3efe6, roughness: 0.6 }),
    gold = lmMat("gold", { color: 0xcaa04a, roughness: 0.28, metalness: 0.95 }), wood = pbr("weathered_planks", { color: 0x7a5530 }), carpet = lmMat("carpet", { color: 0x8a2a2a, roughness: 0.95 });
  add(g, boxGeo(w + 0.3, 1.5, d + 0.3), con, 0, -0.75, 0);
  const F = lmRoom(L, wall, -w / 2, w / 2, -d / 2, d / 2, h, [{ f: "+z", a: 0, w: 1.6, y0: 0, y1: 2.85, door: wood }], { floor: carpet, T: 0.3 });
  add(g, boxGeo(w + 0.16, 0.22, d + 0.16), gy, 0, h - 0.35, 0);
  for (const s of [-1, 1]) { add(g, boxGeo(w + 0.1, 0.5, 0.2), wall, 0, h + 0.25, s * (d / 2 - 0.05)); add(g, boxGeo(0.2, 0.5, d), wall, s * (w / 2 - 0.05), h + 0.25, 0); }
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) add(g, boxGeo(0.42, 0.42, 0.22), gy, -w / 2 + 0.3 + i * (w - 0.6) / 12, h + 0.71, s * (d / 2 - 0.05));
  for (let i = 0; i < 11; i++) for (const s of [-1, 1]) add(g, boxGeo(0.22, 0.42, 0.42), gy, s * (w / 2 - 0.05), h + 0.71, -d / 2 + 0.3 + i * (d - 0.6) / 10);
  add(g, new THREE.CylinderGeometry(2.7, 2.7, 1.1, 24), wall, 0, h + 0.55, -0.6); add(g, new THREE.CylinderGeometry(2.8, 2.8, 0.14, 24), gy, 0, h + 1.12, -0.6);
  add(g, new THREE.SphereGeometry(2.65, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), white, 0, h + 1.15, -0.6);
  add(g, new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6), gold, 0, h + 1.15 + 2.65 + 0.5, -0.6); add(g, new THREE.SphereGeometry(0.16, 10, 8), gold, 0, h + 1.15 + 2.65 + 0.4, -0.6);
  { const c = add(g, new THREE.TorusGeometry(0.24, 0.05, 6, 18, Math.PI * 1.35), gold, 0, h + 1.15 + 2.65 + 1.2, -0.6); c.rotation.z = Math.PI * 0.58; }
  // (the windows: gypsum and coloured half-moons outside, the daylight in them inside)
  const win = (lx, lz, ry2) => { archWin(g, lx, 2.3, lz, ry2, 0.9, 1.7, gy, QAMAR()); const ix = lx - Math.sin(ry2) * 0.32, iz = lz - Math.cos(ry2) * 0.32; archWin(g, ix, 2.3, iz, ry2 + Math.PI, 0.9, 1.7, gy, QAMAR(), false, winLight()); };
  for (const s of [-1, 1]) for (const wz of [-2.8, 0, 2.8]) win(s * (w / 2 + 0.01), wz, s * Math.PI / 2);
  for (const wx of [-3.8, 3.8]) win(wx, d / 2 + 0.01, 0);
  for (const wx of [-3.8, 3.8]) win(wx, -d / 2 - 0.01, Math.PI);
  archWin(g, 0, 1.45, d / 2 + 0.01, 0, 1.9, 2.9, gy, null, true);
  add(g, boxGeo(5, 1.4, 1.4), con, 0, -0.7, d / 2 + 0.7);
  // inside: the mihrab in the qibla wall, the minbar's steps beside it, four columns, the prayer rows marked on the
  // carpet, a shelf of books by the door
  archWin(g, 0, 1.5, -d / 2 + 0.31, 0, 1.2, 2.2, gy, null, false, lmMat("mihrab", { color: 0x2f6a5a, roughness: 0.6 }));
  for (let k = 0; k < 3; k++) lmFur(L, wood, 0.9, 0.3 * (k + 1), 0.5, 1.8, -d / 2 + 0.8 + (2 - k) * 0.5);
  add(g, boxGeo(1.0, 0.1, 0.8), wood, 1.8, 2.4, -d / 2 + 0.75); for (const sx of [-1, 1]) add(g, boxGeo(0.07, 1.4, 0.07), wood, 1.8 + sx * 0.42, 1.7, -d / 2 + 1.1);
  for (const [cx, cz] of [[-2.4, -1.2], [2.4, -1.2], [-2.4, 2.0], [2.4, 2.0]]) { lmFur(L, gy, 0.42, h - 0.45, 0.42, cx, cz); }
  for (let k = 0; k < 6; k++) add(g, boxGeo(w - 0.8, 0.004, 0.06), lmMat("carpetLine", { color: 0xd8c08a, roughness: 0.9 }), 0, 0.064, -d / 2 + 1.9 + k * 1.15);
  lmFur(L, wood, 1.6, 1.4, 0.35, -4.4, d / 2 - 0.5); for (let i = 0; i < 10; i++) add(g, boxGeo(0.06, 0.24, 0.2), lmMat("good" + GOODS[i % 7], { color: GOODS[i % 7], roughness: 0.6 }), -5.0 + i * 0.13, 1.6, d / 2 - 0.5);
  // (the minaret, out at the front corner: its foot a little room, its door)
  const mx = w / 2 + 1.3, mz = d / 2 + 1.3, B0 = h + 1.2, S1 = 11, BAL = B0 + S1, S2 = 3.2;
  add(g, boxGeo(2.6, 1.5, 2.6), con, mx, -0.75, mz);
  const FM = lmRoom(L, wall, mx - 1.2, mx + 1.2, mz - 1.2, mz + 1.2, B0, [{ f: "+z", a: mx, w: 0.85, y0: 0, y1: 1.95, door: wood }], { floor: con, T: 0.25 });
  add(g, boxGeo(2.56, 0.24, 2.56), gy, mx, B0 - 0.12, mz); add(g, boxGeo(1.9, 0.1, 1.9), wall, mx, B0 - 0.3, mz);
  archWin(g, mx, 1.15, mz + 1.21, 0, 0.9, 2.0, gy, null, true);
  for (let i = 0; i < 7; i++) { const a = i * 0.9, st = add(g, boxGeo(0.7, 0.08, 0.3), con, mx + Math.cos(a) * 0.42, 0.3 + i * 0.32, mz - 0.2 + Math.sin(a) * 0.42); st.rotation.y = -a; }
  add(g, new THREE.CylinderGeometry(0.1, 0.1, B0 - 0.3, 8), con, mx, (B0 - 0.3) / 2, mz - 0.2);
  add(g, new THREE.CylinderGeometry(1.0, 1.1, S1, 8), wall, mx, B0 + S1 / 2, mz);
  for (const yy of [2.5, 5.5, 8.5]) add(g, new THREE.CylinderGeometry(1.1, 1.1, 0.22, 8), gy, mx, B0 + yy, mz);
  for (const yy of [1.4, 4.2, 7.2]) for (const a of [0, Math.PI]) archWin(g, mx + Math.sin(a) * 1.03, B0 + yy, mz + Math.cos(a) * 1.03, a, 0.22, 0.6, gy, null);
  add(g, new THREE.CylinderGeometry(1.65, 1.2, 0.5, 8), gy, mx, BAL, mz);
  add(g, new THREE.CylinderGeometry(1.6, 1.6, 0.85, 8, 1, true), lmMat("rail", { color: 0xf1ece2, roughness: 0.85, side: THREE.DoubleSide }), mx, BAL + 0.67, mz);
  add(g, new THREE.CylinderGeometry(0.72, 0.8, S2, 8), wall, mx, BAL + 0.25 + S2 / 2, mz);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 8, sp = add(g, new THREE.ConeGeometry(0.17, 0.42, 10, 1, true), lmMat("horn", { color: 0x8a8c88, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }), mx + Math.sin(a) * 0.98, BAL + S2 - 0.5, mz + Math.cos(a) * 0.98);
    sp.rotation.set(Math.PI / 2 * Math.cos(a) * -1, 0, Math.PI / 2 * Math.sin(a)); }
  add(g, new THREE.CylinderGeometry(0.95, 0.95, 0.16, 8), gy, mx, BAL + 0.25 + S2 + 0.08, mz);
  add(g, new THREE.SphereGeometry(0.78, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), white, mx, BAL + 0.25 + S2 + 0.16, mz);
  add(g, new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), gold, mx, BAL + S2 + 1.55, mz); add(g, new THREE.SphereGeometry(0.11, 8, 6), gold, mx, BAL + S2 + 1.4, mz);
  { const c = add(g, new THREE.TorusGeometry(0.17, 0.04, 6, 16, Math.PI * 1.35), gold, mx, BAL + S2 + 2.15, mz); c.rotation.z = Math.PI * 0.58; }
  solid(0, 0, w / 2, d / 2, h - 0.45, h + 1.0); solid(mx, mz, 1.2, 1.2, B0, BAL + S2 + 1);
  lmIn(L, F, -w / 2 + 0.9, 0, -Math.PI / 2); lmIn(L, F, w / 2 - 0.9, -2.8, Math.PI / 2); lmIn(L, F, -3.8, d / 2 - 0.9);
  cover(-w / 2 - 0.8, d / 2 + 0.8); cover(w / 2 + 0.8, -d / 2 - 0.8); cover(-w / 2 - 0.8, -d / 2 - 0.8); cover(mx - 2, mz + 0.9);
}
// the filling station on the road out of town, north, on the side the compound isn't: its forecourt of slabs, the canopy
// on four posts with its lights under (they come on at dusk, as the street's do), two islands of pumps, the kiosk behind
// with its glass front, the price board up on its pole. Where the town's been fought over, shelled: the canopy down at
// one end on its broken posts, the kiosk's glass out, black from the fire
function fuelStation(stat, x, z, ry, ruined) {
  const L = lmAt(stat, x, z, ry, 8, 6.5), { g, solid, cover, W2 } = L;
  const conc = pbr("white_rough_plaster", { color: 0x9a948a }), white = lmMat("stWhite", { color: 0xe8e6e0, roughness: 0.5 }), stripe = lmMat("stStripe", ME ? { color: 0x1f7a4a, roughness: 0.5 } : { color: 0xc0302a, roughness: 0.5 }),
    soot = lmMat("soot", { color: 0x1a1816, roughness: 1 }), steel = TRIM.metal,
    lamp = FLAT_MATS.lamp || (FLAT_MATS.lamp = new THREE.MeshStandardMaterial({ color: 0xd8d2bc, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4 })),
    slab = LM.slab || (LM.slab = (() => { const t = slabTex(); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); })());
  add(g, boxGeo(17, 0.9, 13, 12), slab, 0, -0.41, 0);
  { const [sx, sz] = W2(0, 0), q = Math.abs(Math.sin(ry)) > 0.5; SLABS.push({ x: sx, z: sz, hw: q ? 6.5 : 8.5, hd: q ? 8.5 : 6.5, top: L.y + 0.04 }); }
  // (the canopy, its fascia white with the stripe, the name on each side; its lights under)
  const CH = 4.8, cw = 10, cd = 6.6, cz = 1.6, posts = [[-3.6, -2], [3.6, -2], [-3.6, 2], [3.6, 2]];
  const can = new THREE.Group(); can.position.set(0, CH, cz); g.add(can);
  add(can, boxGeo(cw, 0.7, cd), white, 0, 0.35, 0); add(can, boxGeo(cw + 0.04, 0.16, cd + 0.04), stripe, 0, 0.3, 0);
  for (let i = 0; i < 6; i++) add(can, new THREE.PlaneGeometry(1.1, 0.5), lamp, -3.75 + (i % 3) * 3.75, -0.01, i < 3 ? -1.4 : 1.4).rotation.x = Math.PI / 2;
  if (!ruined) for (const sx of [-3, 3]) { const [px, pz] = W2(sx, cz); lightPool(px, pz, 6.5); }
  const name = ME ? "محطة وقود" : "АЗС";
  for (const s of [-1, 1]) { const sg = add(can, new THREE.PlaneGeometry(ME ? 4.2 : 2.6, 0.5), signMat(name, ME ? "#1f7a4a" : "#c0302a", "#f4f1ea", ME ? 640 : 400, 76), 0, 0.42, s * (cd / 2 + 0.03)); if (s < 0) sg.rotation.y = Math.PI; }
  if (ruined) { can.rotation.z = -0.32; can.position.y = CH - 1.0; can.position.x = -0.4; }
  posts.forEach(([px, pz], i) => { if (ruined && px > 0) { const st = add(g, boxGeo(0.34, 1.6, 0.34), white, px, 0.8, cz + pz); st.rotation.z = 0.1; add(g, boxGeo(0.12, 1.1, 0.12), steel, px + 0.05, 1.9, cz + pz).rotation.z = 0.5; return; }
    add(g, boxGeo(0.34, CH, 0.34), white, px, CH / 2, cz + pz); add(g, boxGeo(0.36, 0.5, 0.36), stripe, px, 0.25, cz + pz); solid(px, cz + pz, 0.2, 0.2, -0.5, CH, "metal"); });
  // (the islands, and on each its two pumps)
  for (const ix of [-2, 2]) { add(g, boxGeo(0.9, 0.2, 3.4), conc, ix, 0.1, cz); add(g, boxGeo(0.95, 0.1, 3.45), stripe, ix, 0.24, cz);
    for (const pz of [-0.8, 0.8]) { const pg = new THREE.Group(); pg.position.set(ix, 0.2, cz + pz); if (ruined && ix > 0) { pg.rotation.z = 1.3; pg.position.y = 0.45; } g.add(pg);
      add(pg, boxGeo(0.62, 1.7, 0.5), white, 0, 0.85, 0); add(pg, boxGeo(0.64, 0.3, 0.52), stripe, 0, 1.55, 0);
      for (const s of [-1, 1]) { add(pg, boxGeo(0.4, 0.26, 0.02), darkMat, 0, 1.15, s * 0.26); add(pg, boxGeo(0.07, 0.3, 0.07), soot, s * 0.36, 0.9, 0); }
      if (!(ruined && ix > 0)) solid(ix, cz + pz, 0.35, 0.3, -0.5, 1.9, "metal"); } }
  cover(-2, cz + 2.6); cover(2, cz - 2.6); cover(-2, cz - 2.6);
  // (the kiosk at the back: its glass front, its door, its sign; the roof's edge)
  const kz = -4.6, kw = 7, kd = 3.6, kh = 3.1, kwall = ME ? pbr("white_rough_plaster", { color: 0xd6c4a2 }) : pbr("white_rough_plaster", { color: 0xd8d4c8 }), kf = kz + kd / 2;
  const KF = lmRoom(L, kwall, -kw / 2, kw / 2, kz - kd / 2, kz + kd / 2, kh, [{ f: "+z", a: -1.0, w: 4.4, y0: 0.4, y1: 2.35 }, { f: "+z", a: 2.35, w: 1.0, y0: 0, y1: 2.15, door: ruined ? null : lmMat("kDoor", { color: 0x6a6e70, roughness: 0.5, metalness: 0.5 }) }],
    { floor: lmMat("tile", { color: 0xb8b4aa, roughness: 0.6 }), step: conc });
  if (!ruined) { const gl = add(g, boxGeo(4.3, 1.9, 0.02), glassMat, -1.0, 1.375, kf - 0.08); gl.castShadow = false; }
  for (let i = 0; i <= 4; i++) add(g, boxGeo(0.07, 2.0, 0.06), steel, -3.2 + i * 1.1, 1.375, kf + 0.02); for (const yy of [0.4, 2.35]) add(g, boxGeo(4.5, 0.07, 0.06), steel, -1.0, yy, kf + 0.02);
  for (const sx of [-1, 1]) add(g, boxGeo(0.08, 2.2, 0.06), steel, 2.35 + sx * 0.52, 1.1, kf + 0.02);
  add(g, boxGeo(kw + 0.3, 0.55, kd + 0.3), white, 0, kh + 0.2, kz); add(g, boxGeo(kw + 0.32, 0.12, kd + 0.32), stripe, 0, kh + 0.06, kz);
  add(g, new THREE.PlaneGeometry(ME ? 3.4 : 2.4, 0.42), signMat(ME ? "سوق" : "МАГАЗИН", ME ? "#1f7a4a" : "#c0302a", "#f4f1ea", ME ? 520 : 480, 84), 0, kh + 0.22, kz + kd / 2 + 0.17);
  if (ruined) for (let i = 0; i < 3; i++) add(g, boxGeo(R(1.5, 3), R(0.8, 1.6), 0.02), soot, R(-2.5, 2.5), R(2, 3), kz + kd / 2 + 0.03);
  // (inside: the counter by the door, shelves along the back, the drinks fridge; burnt black where it burnt)
  lmFur(L, ruined ? soot : pbr("weathered_planks", { color: 0x8a6a4a }), 1.8, 1.0, 0.6, 1.6, kz + 0.3); lmShelves(L, -1.4, kz - kd / 2 + 0.42, 3.8, false, ruined ? [0x2a2622, 0x3a3430] : GOODS);
  lmFur(L, ruined ? soot : lmMat("fridge", { color: 0xe6e6e2, roughness: 0.35 }), 0.8, 1.9, 0.7, -kw / 2 + 0.65, kz + 0.6);
  solid(0, kz, kw / 2, kd / 2, kh, kh + 0.5); lmIn(L, KF, -1.0, kf - 0.8);
  // (the price board on its pole by the road)
  { const px = 7.2, pz = 5.4, PH = 6.4; add(g, boxGeo(0.22, PH, 0.22), steel, px, PH / 2, pz); solid(px, pz, 0.15, 0.15, -0.5, PH, "metal");
    const rows = ME ? ["بنزين", "ديزل"] : ["А-95", "А-92", "ДП"];
    add(g, boxGeo(1.7, rows.length * 0.62 + 0.75, 0.16), white, px, PH + 0.2, pz); add(g, boxGeo(1.72, 0.5, 0.18), stripe, px, PH + 0.2 + (rows.length * 0.62 + 0.75) / 2 - 0.25, pz);
    rows.forEach((t, i) => { for (const s of [-1, 1]) { const b = add(g, new THREE.PlaneGeometry(1.5, 0.5), signMat(t, "#1c1c1c", "#ffb43a", 300, 100), px, PH + 0.2 + (rows.length * 0.62 + 0.75) / 2 - 0.8 - i * 0.62, pz + s * 0.09); if (s < 0) b.rotation.y = Math.PI; } }); }
}
// (ground kept clear for a building the fieldworks come after: the trench, the teeth, the mine signs go round it)
const RESV = [], inResv = (x, z, m = 0) => RESV.some(r => Math.abs(x - r.x) < r.hw + m && Math.abs(z - r.z) < r.hd + m);
function roadside(stat) {
  if (TH.layout === "fields") return;
  const z = 80; if (WATER && Math.abs(z - WATER.z) < WATER.w + 18) return;
  const side = COMPOUND.on ? -Math.sign((COMPOUND.x0 + COMPOUND.x1) / 2 - roadX(z)) : rng() < 0.5 ? -1 : 1;
  fuelStation(stat, roadX(z) + side * 13.5, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, rng() < 0.15 + TH.ruin * 1.5);
  RESV.push({ x: roadX(z) + side * 13.5, z, hw: 7, hd: 9 });
}
// out in the fields on their side, a big ruin to fight through. In the east the collective farm's cowshed: a long
// shed of white brick, windows high in every bay, gone to ruin since the farm closed and then shelled, bays fallen in,
// its roof gone but for a few of the concrete beams and a corner of the asbestos sheets, one beam down across the floor,
// rubble heaped under the breaches; its big doorways open at both ends. In Yemen the highland watchtower of mud brick,
// round, three storeys banded white, its crown of merlons, in its walled yard half fallen
function lmPiece(g, solid, mat, x0, x1, y0, y1, z0, z1, kind = "wall") { if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return;
  add(g, boxGeo(x1 - x0, y1 - y0, z1 - z0), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); solid((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y0, y1, kind); }
function rubble(g, mat, x, z, r, n) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), d = r * Math.sqrt(rng()), b = add(g, boxGeo(R(0.2, 0.7), R(0.12, 0.4), R(0.2, 0.55)), mat, x + Math.cos(a) * d, R(0.02, 0.25) * (1 - d / r) + 0.05, z + Math.sin(a) * d);
  b.rotation.set(R(-0.4, 0.4), R(0, 3), R(-0.4, 0.4)); } }
function cowshed(stat, x, z, ry) {
  const L = 30, D = 10, H = 3.3, T = 0.3, { g, solid, cover } = lmAt(stat, x, z, ry, L / 2, D / 2);
  const brick = pbr("white_rough_plaster", { color: 0xc4beb2 }), conc = pbr("white_rough_plaster", { color: 0x8f8c84 }), sheet = pbr("grey_roof_01", { side: THREE.DoubleSide }), P = (...a) => lmPiece(g, solid, brick, ...a);
  add(g, boxGeo(L + 0.4, 1.2, D + 0.4), conc, 0, -0.62, 0); add(g, boxGeo(L - 2 * T, 0.06, D - 2 * T), conc, 0, 0.0, 0);
  // (the long walls, bay by bay: a window high in each, some bays fallen to a stump; rubble under them)
  for (const s of [-1, 1]) { const z0 = s > 0 ? D / 2 - T : -D / 2, z1 = z0 + T;
    for (let i = 0; i < 10; i++) { const x0 = -L / 2 + i * 3, broke = rng() < 0.22;
      if (broke) { const hb = R(0.5, 1.3); P(x0, x0 + 3, 0, hb, z0, z1); rubble(g, brick, x0 + 1.5, s * (D / 2 + 0.9), 1.6, 9); rubble(g, brick, x0 + 1.5, s * (D / 2 - 1.0), 1.3, 6); cover(x0 + 1.5, s * (D / 2 - 0.9)); continue; }
      const top = rng() < 0.3 ? R(2.0, H - 0.2) : H;
      P(x0, x0 + 0.9, 0, top, z0, z1); P(x0 + 0.9, x0 + 2.1, 0, 1.6, z0, z1); if (top > 2.7) P(x0 + 0.9, x0 + 2.1, 2.6, top, z0, z1); P(x0 + 2.1, x0 + 3, 0, top, z0, z1);
      add(g, boxGeo(1.2, 0.08, T + 0.1), conc, x0 + 1.5, 1.6, (z0 + z1) / 2);
      if (i % 2 === 0) cover(x0 + 1.5, s * (D / 2 - 0.9)); } }
  // (the ends: the great doorway in each, its lintel; the gable over one end standing, the other's fallen)
  for (const e of [-1, 1]) { const x0 = e > 0 ? L / 2 - T : -L / 2, x1 = x0 + T;
    P(x0, x1, 0, H, -D / 2, -1.7); P(x0, x1, 0, H, 1.7, D / 2); if (e < 0) P(x0, x1, 3.05, H, -1.7, 1.7); else rubble(g, brick, e * (L / 2 + 1), 0, 1.8, 10);
    add(g, boxGeo(T + 0.06, 0.2, 3.6), conc, (x0 + x1) / 2, 3.05, 0); }
  { const gb = add(g, gableGeo(D, 1.6), brick, -L / 2 + T / 2, H, 0); gb.rotation.y = -Math.PI / 2; const gb2 = add(g, gableGeo(D, 1.6), brick, -L / 2 + T / 2 - 0.01, H, 0); gb2.rotation.y = Math.PI / 2; }
  // (the roof beams that stayed, one fallen; a corner of the sheets on them)
  for (let i = 1; i < 10; i++) { const bx = -L / 2 + i * 3; if (rng() < 0.45 && i !== 1) continue; add(g, boxGeo(0.28, 0.42, D + 0.3), conc, bx, H + 0.21, 0); }
  { const f = add(g, boxGeo(0.28, 0.42, D * 0.95), conc, L * 0.18, 1.6, 0.4); f.rotation.x = 0.36; solid(L * 0.18, 0.4, 0.2, D * 0.45, 0, 1.0, "wall"); }
  for (const s of [-1, 1]) { const r = add(g, boxGeo(7.6, 0.04, D / 2 + 0.5, 2), sheet, -L / 2 + 4, H + 0.42 + 0.8, s * (D / 4 + 0.1)); r.rotation.x = s * 0.3; }
  for (let i = 0; i < 5; i++) { const sh = add(g, boxGeo(R(1, 1.8), 0.03, R(1.2, 2), 2), sheet, R(-L / 3, L / 3), R(0.05, 0.4), R(-D / 3, D / 3)); sh.rotation.set(R(-0.3, 0.3), R(0, 3), R(-0.3, 0.3)); }
  // (the feeding passage's kerbs down the middle, a rusted water trough)
  for (const s of [-1, 1]) add(g, boxGeo(L - 4, 0.3, 0.2), conc, 0, 0.15, s * 1.2);
  add(g, boxGeo(3, 0.5, 0.6), TRIM.metal, -6, 0.25, -3.2); solid(-6, -3.2, 1.5, 0.3, 0, 0.5, "metal");
  cover(-L / 2 - 1, 2.5); cover(L / 2 + 1, -2.5);
}
function watchtower(stat, x, z, ry) {
  const L = lmAt(stat, x, z, ry, 3.4, 3.4), { g, solid, cover } = L, mud = pbr("white_rough_plaster", { color: 0xb08a66 }), gy = GYPSUM(), Ht = 11;
  add(g, new THREE.CylinderGeometry(3.4, 3.6, 1.4, 20), pbr("white_rough_plaster", { color: 0x9a8a74 }), 0, -0.72, 0);
  // (its ground floor a room you can go into: the door at its foot, a ladder up through the hatch, a mat and a pot)
  const F = roundRoom(L, mud, 3.3, 2.8, 0, Ht, 2.2, 0.4, 2.9, 1.0, 1.9, pbr("weathered_planks", { color: 0x6a4a2a }), pbr("white_rough_plaster", { color: 0x9a8a74 }), 20);
  for (const sx of [-1, 1]) add(g, boxGeo(0.06, 2.85, 0.06), pbr("weathered_planks"), 1.0 + sx * 0.25, 1.48, -1.6); for (let i = 0; i < 9; i++) add(g, boxGeo(0.5, 0.04, 0.05), pbr("weathered_planks"), 1.0, 0.35 + i * 0.3, -1.6);
  add(g, boxGeo(1.8, 0.02, 1.1), lmMat("rug", { color: 0x8a3a2a, roughness: 0.95 }), -0.6, 0.07, 0.4); add(g, new THREE.CylinderGeometry(0.16, 0.12, 0.3, 12), lmMat("pot", { color: 0x7a4a2a, roughness: 0.8 }), -1.4, 0.21, -1.4);
  for (const [yy, r] of [[3.6, 3.16], [7.2, 3.0], [Ht - 0.15, 2.84]]) add(g, new THREE.CylinderGeometry(r, r, 0.24, 20), gy, 0, yy, 0);
  for (const [yy, k] of [[2.0, 3.2], [5.4, 3.05], [8.9, 2.9]]) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (yy > 5 ? Math.PI / 4 : 0); if (yy < 3 && i === 0) continue;
    archWin(g, Math.sin(a) * (k + 0.01), yy, Math.cos(a) * (k + 0.01), a, 0.45, 0.75, gy, yy > 5 ? QAMAR() : null); }
  archWin(g, 0, 0.95, 3.27, 0, 1.0, 1.9, gy, null, true);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; add(g, boxGeo(0.55, 0.75, 0.4), mud, Math.sin(a) * 2.6, Ht + 0.37, Math.cos(a) * 2.6, a); add(g, boxGeo(0.6, 0.1, 0.45), gy, Math.sin(a) * 2.6, Ht + 0.78, Math.cos(a) * 2.6, a); }
  solid(0, 0, 3.1, 3.1, 2.9, Ht + 0.8); lmIn(L, F, -1.2, 1.2); lmIn(L, F, 1.2, -1.2, Math.PI);
  const W = 9, Dd = 8, WH = 2.3, P = (...a) => lmPiece(g, solid, mud, ...a);
  const run = (ax, az, bx, bz) => { const along = Math.abs(bx - ax) > Math.abs(bz - az), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2);
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, x0 = ax + (bx - ax) * t0, x1 = ax + (bx - ax) * t1, z0 = az + (bz - az) * t0, z1 = az + (bz - az) * t1, hh = rng() < 0.2 ? R(0.4, 1.2) : WH + R(-0.15, 0.15);
      if (along) P(Math.min(x0, x1), Math.max(x0, x1), 0, hh, z0 - 0.25, z0 + 0.25); else P(x0 - 0.25, x0 + 0.25, 0, hh, Math.min(z0, z1), Math.max(z0, z1));
      if (hh < 1.3) rubble(g, mud, (x0 + x1) / 2, (z0 + z1) / 2, 1.2, 5); } };
  run(-W, -Dd, W, -Dd); run(-W, -Dd, -W, Dd); run(W, -Dd, W, Dd); run(-W, Dd, -1.8, Dd); run(1.8, Dd, W, Dd);
  cover(-W + 1, -Dd + 1); cover(W - 1, -Dd + 1); cover(-W + 1, Dd - 1); cover(W - 1, Dd - 1); cover(-W - 1, 0); cover(W + 1, 0);
}
const outpost = (stat, x, z, ry = 0) => { if (WATER && Math.abs(z - WATER.z) < WATER.w + 20) return; (ME ? watchtower : cowshed)(stat, x, z, ry); RESV.push({ x, z, hw: ME ? 10 : 16, hd: ME ? 9 : 16 }); };
// (where they stand: the south end of the town, the way the squad comes in, beside the road; never on the river)
// (which: s the shop, c the chapel, w the water tower — a village has all three, a farm its tower, a hamlet its shop and
//  chapel, the open fields the chapel alone out on them)
function landmarks(stat, which = "scw") {
  const wet = z => WATER && Math.abs(z - WATER.z) < WATER.w + 16, E = -Math.PI / 2;
  if (which.includes("s") && !wet(-84)) (ME ? souk : vShop)(stat, roadX(-84) + (ME ? 12.5 : 13), -84, E);
  if (which.includes("c") && !wet(-98)) (ME ? mosque : chapel)(stat, roadX(-98) + (ME ? 33 : 31), -98, E);
  if (which.includes("w") && !wet(-78)) waterTower(stat, roadX(-78) + 52, -78);
}
// what stands along the streets: concrete lamp posts with a curved arm and a lamp that comes on at dusk (flatLights),
// a bus shelter of the old kind, its bench and a bin; the street's name at the corner of the lane; a few benches
function streets(stat) {
  const conc = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 }), steel = new THREE.MeshStandardMaterial({ color: 0x4b4f4e, roughness: 0.55, metalness: 0.6 }),
    lamp = FLAT_MATS.lamp || (FLAT_MATS.lamp = new THREE.MeshStandardMaterial({ color: 0xd8d2bc, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4 })),
    wood = pbr("weathered_planks", { color: 0x9a8a70 }), blue = new THREE.MeshStandardMaterial({ color: 0x3f6f9a, roughness: 0.7 });
  const poleG = new THREE.CylinderGeometry(0.09, 0.16, 7.4, 8), armG = new THREE.TorusGeometry(1.0, 0.05, 6, 12, Math.PI / 2), headG = new THREE.BoxGeometry(0.7, 0.16, 0.3), glowG = new THREE.PlaneGeometry(0.6, 0.22);
  const post = (x, z, face) => { const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = face; stat.add(g);
    add(g, poleG, conc, 0, 3.7, 0); const a = add(g, armG, steel, 1.0, 7.4, 0); a.rotation.z = Math.PI / 2;
    add(g, headG, steel, 1.1 + 0.25, 8.35, 0); const gl = add(g, glowG, lamp, 1.35, 8.26, 0); gl.rotation.x = Math.PI / 2;
    lightPool(x + Math.cos(face) * 1.35, z - Math.sin(face) * 1.35, 8);
    COLLIDE.push({ min: new THREE.Vector3(x - 0.17, y, z - 0.17), max: new THREE.Vector3(x + 0.17, y + 7.4, z + 0.17), kind: "wall" }); };
  // (the posts on the west side of the road, the arm over the road; one at the lane's corner)
  for (const z of [-38, -18, -0.6, 44, 62]) post(roadX(z) - 6.3, z, 0);
  if (LANES.length) post(-30, 5.7, Math.PI / 2);
  // the bus shelter, east of the road, its open side to the road
  { const z = 46, x = roadX(z) + 6.1, y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); stat.add(g);
    add(g, boxGeo(0.12, 2.3, 3.2), conc, 0.65, 1.15, 0); add(g, boxGeo(1.6, 0.12, 3.6), conc, 0.1, 2.36, 0);
    for (const s of [-1, 1]) add(g, boxGeo(1.25, 2.3, 0.1), blue, 0.05, 1.15, s * 1.55);
    add(g, boxGeo(0.4, 0.06, 2.6), wood, 0.35, 0.48, 0); for (const s of [-1, 0, 1]) add(g, boxGeo(0.06, 0.45, 0.06), steel, 0.35, 0.23, s * 1.1);
    add(g, new THREE.CylinderGeometry(0.22, 0.2, 0.7, 10), steel, -0.2, 0.35, 2.25);
    aabb(COLLIDE, x + 0.65, z, 0.1, 1.6, y, y + 2.3, 0, "wall"); aabb(BLOCK, x + 0.65, z, 0.1, 1.6, y, y + 2.3, 0, "wall");
    COVER.push({ p: new THREE.Vector3(x - 0.2, 0, z), low: false }); }
  // the street's name on a post at the lane's mouth (east corner), and benches by the gardens
  if (LANES.length) { const x = roadX(5.8) + 5.4, z = 5.8, y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); stat.add(g);
    add(g, new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), steel, 0, 1.3, 0);
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const c = cv.getContext("2d");
    c.fillStyle = "#1f4e86"; c.fillRect(0, 0, 256, 64); c.strokeStyle = "#e8e8e8"; c.lineWidth = 4; c.strokeRect(5, 5, 246, 54);
    c.fillStyle = "#f2f2f2"; c.font = "bold 30px Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("вул. Садова", 128, 34);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const sm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide });
    add(g, new THREE.PlaneGeometry(0.9, 0.225), sm, 0, 2.45, 0); }
  for (const [x, z, ry] of [[roadX(-22) - 6.6, -22, Math.PI / 2], [roadX(30) + 6.7, 30, -Math.PI / 2]]) {
    const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; stat.add(g);
    for (const k of [0, 1]) add(g, boxGeo(1.7, 0.05, 0.14), wood, 0, 0.46, -0.1 + k * 0.17);
    add(g, boxGeo(1.7, 0.05, 0.12), wood, 0, 0.75, 0.16).rotation.x = -0.25;
    for (const s of [-1, 1]) add(g, boxGeo(0.07, 0.46, 0.4), conc, s * 0.75, 0.23, 0); }
}
// ---------------------------------------------------------------------------------------------------- the roads
// The main road laid in old asphalt the length of the map, and the lane across the town in a worse one: patched,
// cracked and sealed with tar, the wheels' two tracks worn smoother and paler, potholes, the centre line faded to
// stubs, the edges broken off into the dirt shoulder. Drawn here (a picture and its bumps), not a photograph tiled.
const ROAD_HW = 3.35, PAVE_HW = 5.2, TOWN_Z0 = -60, TOWN_Z1 = 62;
const TOWNY = () => !{ farm: 1, fields: 1, hamlet: 1 }[TH.layout];
const inTown = z => TOWNY() && z > TOWN_Z0 && z < TOWN_Z1;
function asphaltTex(o = {}) {
  const W = 256, H = 512, r = mulberry((TH.seed || 1) * 31 + (o.lane ? 7 : 3)), hgt = new Float32Array(W * H), col = new Float32Array(W * H * 3), al = new Uint8ClampedArray(W * H).fill(255);
  const base = o.lane ? 82 : 74;
  // (the aggregate: a fine speckle, and the slow blotches of wear and repair)
  for (let i = 0; i < W * H; i++) { const v = base + (r() - 0.5) * 26; col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 0.97; hgt[i] = r() * 0.35; }
  const blob = (cx, cy, rad, dv, dh = 0) => { for (let y = Math.max(0, cy - rad | 0); y < Math.min(H, cy + rad); y++) for (let x = Math.max(0, cx - rad | 0); x < Math.min(W, cx + rad); x++) {
    const k = 1 - Math.hypot(x - cx, y - cy) / rad; if (k <= 0) continue; const i = y * W + x, e = k * k; for (let c = 0; c < 3; c++) col[i * 3 + c] += dv * e; hgt[i] += dh * e; } };
  for (let n = 0; n < 40; n++) blob(r() * W, r() * H, 20 + r() * 60, (r() - 0.5) * 16);
  // (the two wheel tracks: paler, smoother; on the lane, one track in the middle)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, t = o.lane ? Math.exp(-(((u - 0.5) / 0.16) ** 2)) : Math.exp(-(((u - 0.27) / 0.07) ** 2)) + Math.exp(-(((u - 0.73) / 0.07) ** 2));
    const i = y * W + x; for (let c = 0; c < 3; c++) col[i * 3 + c] += t * 14; hgt[i] *= 1 - t * 0.6; }
  // (patches: squares cut out and filled again, darker and a little proud)
  for (let n = 0; n < (o.lane ? 5 : 3); n++) { const pw = 22 + r() * 45, ph = 30 + r() * 80, px = r() * (W - pw), py = r() * (H - ph), dv = -4 - r() * 6;
    for (let y = py | 0; y < py + ph; y++) for (let x = px | 0; x < px + pw; x++) { const i = y * W + x, e = Math.min(x - px, px + pw - x, y - py, py + ph - y), edge = e < 1.2, k = Math.min(1, e / 6);
      for (let c = 0; c < 3; c++) col[i * 3 + c] = edge ? col[i * 3 + c] * 0.72 : col[i * 3 + c] + dv * k; hgt[i] = edge ? 0.1 : 0.45 + r() * 0.15; } }
  // (cracks: wandering lines; and the tar poured along the old ones, wider and black)
  const walk = (x, y, len, w, v, dh) => { let a = r() * Math.PI * 2; for (let s = 0; s < len; s++) { a += (r() - 0.5) * 0.7; x += Math.cos(a); y += Math.sin(a);
    for (let dy = -w; dy <= w; dy++) for (let dx = -w; dx <= w; dx++) { const X = Math.round(x + dx), Y = ((Math.round(y + dy) % H) + H) % H; if (X < 0 || X >= W) continue; const i = Y * W + X; for (let c = 0; c < 3; c++) col[i * 3 + c] = v; hgt[i] = dh; } } };
  for (let n = 0; n < (o.lane ? 26 : 16); n++) walk(r() * W, r() * H, 40 + r() * 140, 0, 34, -0.4);
  for (let n = 0; n < (o.lane ? 5 : 3); n++) walk(r() * W, r() * H, 60 + r() * 140, o.lane ? 1 : 0.5, o.lane ? 26 : 46, 0.4);
  // (potholes: a dark bowl with a broken rim, rain-dark at the bottom)
  for (let n = 0; n < (o.lane ? 5 : 3); n++) { const cx = (o.lane ? 0.2 + r() * 0.6 : (r() < 0.5 ? 0.12 + r() * 0.2 : 0.68 + r() * 0.2)) * W, cy = r() * H, rad = 7 + r() * 12;
    for (let y = Math.max(0, cy - rad * 1.4 | 0); y < Math.min(H, cy + rad * 1.4); y++) for (let x = Math.max(0, cx - rad * 1.4 | 0); x < Math.min(W, cx + rad * 1.4); x++) {
      const d = Math.hypot((x - cx) * (0.9 + 0.2 * Math.sin(y)), y - cy) / rad + (r() - 0.5) * 0.15, i = y * W + x;
      if (d < 1) { for (let c = 0; c < 3; c++) col[i * 3 + c] = 30 + d * 18; hgt[i] = -1.6 * (1 - d * d); } else if (d < 1.3) { for (let c = 0; c < 3; c++) col[i * 3 + c] -= 10; hgt[i] -= 0.2; } } }
  // (the lines: the centre's dashes, three metres painted and nine bare, and a solid line along each edge, worn where the
  //  wheels run over them)
  if (!o.lane) { const paint = (x, y, k) => { const i = y * W + (x | 0); col[i * 3] = col[i * 3] * (1 - k) + 214 * k; col[i * 3 + 1] = col[i * 3 + 1] * (1 - k) + 210 * k; col[i * 3 + 2] = col[i * 3 + 2] * (1 - k) + 198 * k; hgt[i] += 0.12 * k; };
    for (let y = 0; y < H; y++) { const wear = 0.75 + 0.2 * Math.sin(y * 0.05) * Math.sin(y * 0.013); for (const ex of [W * 0.045, W * 0.955]) for (let x = ex - 2.5; x <= ex + 2.5; x++) if (r() > 0.12) paint(x, y, wear * (0.8 + r() * 0.2)); } }
  if (!o.lane) { const px = W / 2, len = H * 3 / 13.4, per = H * 12 / 13.4;
    for (let y = 0; y < H; y++) { if ((y % per) > len) continue; for (let x = px - 3.5; x <= px + 3.5; x++) { if (r() < 0.1) continue; const i = y * W + (x | 0), k = 0.55 + r() * 0.2; col[i * 3] = col[i * 3] * (1 - k) + 206 * k; col[i * 3 + 1] = col[i * 3 + 1] * (1 - k) + 202 * k; col[i * 3 + 2] = col[i * 3 + 2] * (1 - k) + 186 * k; } } }
  // (the edges: dust blown onto them, and the asphalt broken away into the shoulder in bites)
  for (let y = 0; y < H; y++) { const bite = (s) => 0.035 + 0.05 * Math.max(0, Math.sin(y * 0.031 + s * 4) * 0.7 + Math.sin(y * 0.113 + s) * 0.5) + r() * 0.02;
    const b0 = bite(1), b1 = bite(2);
    for (let x = 0; x < W; x++) { const u = x / W, i = y * W + x, e = Math.min(u, 1 - u);
      const dust = Math.max(0, 1 - e / (o.lane ? 0.14 : 0.03)); col[i * 3] += dust * 26; col[i * 3 + 1] += dust * 18; col[i * 3 + 2] += dust * 6;
      if (o.lane && (u < b0 || 1 - u < b1)) al[i] = 0; } }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx2 = cv.getContext("2d"), im = cx2.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { im.data[i * 4] = col[i * 3]; im.data[i * 4 + 1] = col[i * 3 + 1]; im.data[i * 4 + 2] = col[i * 3 + 2]; im.data[i * 4 + 3] = al[i]; }
  cx2.putImageData(im, 0, 0);
  const nv = document.createElement("canvas"); nv.width = W; nv.height = H; const nx2 = nv.getContext("2d"), nm = nx2.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const h = (X, Y) => hgt[((Y + H) % H) * W + Math.min(W - 1, Math.max(0, X))];
    let ax = (h(x - 1, y) - h(x + 1, y)) * 1.4, ay = (h(x, y - 1) - h(x, y + 1)) * 1.4; const L = Math.hypot(ax, ay, 1), i = (y * W + x) * 4;
    nm.data[i] = (ax / L * 0.5 + 0.5) * 255; nm.data[i + 1] = (ay / L * 0.5 + 0.5) * 255; nm.data[i + 2] = (1 / L * 0.5 + 0.5) * 255; nm.data[i + 3] = 255; }
  nx2.putImageData(nm, 0, 0);
  const t = new THREE.CanvasTexture(cv), n = new THREE.CanvasTexture(nv); t.colorSpace = THREE.SRGBColorSpace;
  for (const k of [t, n]) { k.wrapS = THREE.ClampToEdgeWrapping; k.wrapT = THREE.RepeatWrapping; k.anisotropy = 8; }
  return new THREE.MeshStandardMaterial({ map: t, normalMap: n, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.93, metalness: 0, alphaTest: 0.5,
    color: ME ? 0xd9ccb6 : 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
// a strip laid over the ground along a line: at each step `at(t)` gives the line's point and its way across; across it,
// the profile's points [offset across, height over the ground, u]; v runs along it every `vLen` metres
function strip(steps, at, prof, vLen, lift = 0.03) {
  const P = [], UV = [], I = [], np = prof.length; let along = 0, last = null;
  for (let s = 0; s < steps; s++) { const [x, z, ax, az] = at(s); if (last) along += Math.hypot(x - last[0], z - last[1]); last = [x, z];
    for (const [o, dy, u] of prof) { const px = x + ax * o, pz = z + az * o; P.push(px, height(px, pz) + lift + dy, pz); UV.push(u, along / vLen); } }
  for (let s = 0; s < steps - 1; s++) for (let k = 0; k < np - 1; k++) { const a = s * np + k, b = a + 1, c = a + np, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const roadAt = (z0, dz) => s => { const z = z0 + s * dz, x = roadX(z), dx = (roadX(z + 0.5) - roadX(z - 0.5)), L = Math.hypot(dx, 1); return [x, z, 1 / L, -dx / L]; };
function roads(scene) {
  // the main road, end to end, in pieces (each its own few hundred metres, so the far ones are left out of view)
  const m = asphaltTex(), prof = [[-ROAD_HW - 0.06, -0.07], [-ROAD_HW, 0], [-2.2, 0], [-1, 0], [0, 0], [1, 0], [2.2, 0], [ROAD_HW, 0], [ROAD_HW + 0.06, -0.07]].map(([o, dy]) => [o, dy, Math.min(1, Math.max(0, (o + ROAD_HW) / (2 * ROAD_HW)))]);
  shoulders(scene); crossings(scene);
  for (let z0 = -SIZE / 2; z0 < SIZE / 2; z0 += 100) {
    const steps = 51, mesh = new THREE.Mesh(strip(steps, roadAt(z0, 2), prof, 13.4, 0.035), m);
    // (not under the river: the ford takes the road there)
    if (WATER && Math.abs(z0 + 50 - WATER.z) < 50 + WATER.w) { const keep = []; const g = mesh.geometry, p = g.attributes.position, I = g.index.array;
      for (let i = 0; i < I.length; i += 3) { const zc = (p.getZ(I[i]) + p.getZ(I[i + 1]) + p.getZ(I[i + 2])) / 3; if (Math.abs(zc - WATER.z) > WATER.w + 3) keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep); }
    mesh.receiveShadow = true; mesh.name = "road"; scene.add(mesh); }
  // the lane across the town, either side of the road
  for (const L of LANES) { const lm = asphaltTex({ lane: true }), lp = [-L.hw - 0.2, 0, L.hw + 0.2].map((o, i) => [o, 0, i / 2]), rx = roadX(L.z);
    for (const [a, b] of [[L.x0, rx - ROAD_HW + 0.3], [rx + ROAD_HW - 0.3, L.x1]]) { if (b - a < 2) continue; const n = Math.ceil((b - a) / 2) + 1, dx = (b - a) / (n - 1);
      const mesh = new THREE.Mesh(strip(n, s => { const x = a + s * dx, z = laneZ(L, x), dz = laneZ(L, x + 0.5) - laneZ(L, x - 0.5), Ln = Math.hypot(1, dz); return [x, z, -dz / Ln, 1 / Ln]; }, lp, 2 * (L.hw + 0.2) * 2, 0.03), lm); mesh.receiveShadow = true; mesh.name = "lane"; scene.add(mesh); } }
}
// the shoulders: a metre of packed gravel either side of the asphalt, out of town (where the pavements aren't)
function gravelTex() {
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"), r = mulberry((TH.seed || 1) * 13 + 2);
  c.fillStyle = ME ? "#8a7a64" : "#6e665a"; c.fillRect(0, 0, S, S);
  for (let k = 0; k < 5200; k++) { const v = (ME ? 128 : 100) + (r() - 0.5) * 70, rr = 0.6 + r() * 2.2; c.fillStyle = `rgb(${v + 6},${v},${v - 10})`; c.beginPath(); c.ellipse(r() * S, r() * S, rr, rr * (0.6 + r() * 0.4), r() * 3, 0, 7); c.fill(); }
  // (darker toward the asphalt, the grass's edge ragged on the outside)
  const gr = c.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, "rgba(30,28,24,0.35)"); gr.addColorStop(0.3, "rgba(30,28,24,0)"); gr.addColorStop(0.8, "rgba(0,0,0,0)"); gr.addColorStop(1, ME ? "rgba(150,128,96,0.6)" : "rgba(84,92,56,0.6)"); c.fillStyle = gr; c.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function shoulders(scene) {
  const m = new THREE.MeshStandardMaterial({ map: gravelTex(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (let z0 = -SIZE / 2; z0 < SIZE / 2; z0 += 100) for (const sd of [-1, 1]) {
    const prof = [[ROAD_HW + 0.04, -0.06, 0], [ROAD_HW + 0.6, -0.05, 0.55], [ROAD_HW + 1.25, -0.02, 1]].map(([o, dy, u]) => [sd * o, dy, u]); if (sd > 0) prof.reverse();
    const g = strip(51, roadAt(z0, 2), prof, 3, 0.035), p = g.attributes.position, I = g.index.array, keep = [];
    // (not in the town, where the kerbs are; not under the river)
    for (let i = 0; i < I.length; i += 3) { const zc = (p.getZ(I[i]) + p.getZ(I[i + 1]) + p.getZ(I[i + 2])) / 3; if (inTown(zc) && zc > TOWN_Z0 + 1 && zc < TOWN_Z1 - 1) continue; if (WATER && Math.abs(zc - WATER.z) < WATER.w + 3) continue; keep.push(I[i], I[i + 1], I[i + 2]); }
    if (!keep.length) continue; g.setIndex(keep); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = "shoulder"; scene.add(mesh); }
}
// ---- footpaths: from the step outside every door to the road or the lane, the way a man would walk it — out by the
// garden's gate, round the shed — trodden earth in the east, packed sand and grit in Yemen; laid once the world's built,
// along the routes the men's own pathfinder makes (nav.js, passed in: it reads this module)
let PATH_MAT = null;
function pathMat() {
  if (PATH_MAT) return PATH_MAT;
  const W = 128, H = 256, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), r = mulberry((TH.seed || 1) * 13 + 5), im = c.createImageData(W, H), d = im.data;
  const base = ME ? [176, 152, 118] : [104, 88, 66], pal = ME ? [[150, 128, 100], [196, 176, 146], [128, 112, 92]] : [[82, 70, 54], [128, 112, 90], [96, 92, 84]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / (W - 1), k = (y * W + x) * 4;
    // (worn hardest down the middle; the edge broken up, the grass coming in over it)
    const edge = Math.min(u, 1 - u), n = (Math.sin(y * 0.21 + x * 0.05) + Math.sin(y * 0.047 + 2.1) * 1.6) * 0.035 + (r() - 0.5) * 0.06;
    const a = Math.max(0, Math.min(1, (edge - 0.06 + n) / 0.2));
    let col = base; const q = r(); if (q < 0.05) col = pal[1]; else if (q < 0.1) col = pal[0]; else if (q < 0.13) col = pal[2];
    const v = 0.88 + r() * 0.24 - (1 - Math.min(1, edge * 3)) * 0.1;
    d[k] = col[0] * v; d[k + 1] = col[1] * v; d[k + 2] = col[2] * v; d[k + 3] = a * 255; }
  c.putImageData(im, 0, 0);
  // (a few stones and pebbles trodden in)
  for (let i = 0; i < 90; i++) { const x = W * (0.15 + r() * 0.7), y = r() * H, s = 0.8 + r() * 2.2, g = ME ? 200 - r() * 50 : 140 - r() * 50; c.fillStyle = `rgb(${g},${g - 6},${g - 14})`; c.beginPath(); c.ellipse(x, y, s, s * (0.6 + r() * 0.4), r() * 3, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return PATH_MAT = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.08, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
// (how far a point is from the road's or the lane's hard surface: below 0, on it)
const surfD = (x, z) => Math.min(Math.abs(x - roadX(z)) - (inTown(z) ? PAVE_HW : ROAD_HW), LANES.length ? laneD(x, z) : 1e9);
export const PATHS = [];
export function layPaths(scene, findPath) {
  PATHS.length = 0;
  const doors = [];
  for (const F of [...(HOUSES || []), ...INTERIORS]) { const o = F && F.dout; if (!o || F.earth || doors.some(p => p.distanceTo(o) < 0.6)) continue;
    const g = height(o.x, o.z); if (Math.abs(o.y - g) > 0.8) continue;                 // (a door up a stair: the stair's foot has its own)
    if (INTERIORS.some(H => H !== F && houseAt(o) === H)) continue;                     // (a door into another room)
    if (Math.abs(o.x - BASE.x) < BASE.hw + 2 && Math.abs(o.z - BASE.z) < BASE.hd + 2) continue;
    if (surfD(o.x, o.z) < 1.2) continue; doors.push(o); }
  const pos = [], uv = [], idx = [], HW = 0.7;
  for (const o of doors) {
    // (the nearest bit of road or lane: across to the road's edge at his z, or up or down to the lane at his x)
    const cands = []; for (const sd of [-1, 1]) { const z = o.z, x = roadX(z) + sd * ((inTown(z) ? PAVE_HW : ROAD_HW) - 0.3); cands.push(new THREE.Vector3(x, 0, z)); }
    for (const l of LANES) { const x = Math.max(l.x0, Math.min(l.x1, o.x)), lz = laneZ(l, x); for (const sd of [-1, 1]) cands.push(new THREE.Vector3(x, 0, lz + sd * (l.hw - 0.3))); }
    cands.sort((a, b) => a.distanceTo(o) - b.distanceTo(o));
    const to = cands[0]; if (to.distanceTo(o) > 140) continue; to.y = height(to.x, to.z);
    const route = findPath(o, to, 60000); if (!route || !route.length || route[route.length - 1].distanceTo(to) > 3) continue;
    // (densified, a step at a time, and the corners eased so it bends as a trodden path does)
    let P = [o.clone(), ...route.map(p => p.clone())], Q = [];
    for (let k = 0; k < 2; k++) { Q = [P[0]]; for (let i = 0; i < P.length - 1; i++) { Q.push(P[i].clone().lerp(P[i + 1], 0.25), P[i].clone().lerp(P[i + 1], 0.75)); } Q.push(P[P.length - 1]); P = Q; }
    const D = [P[0]]; for (let i = 1; i < P.length; i++) { const a = D[D.length - 1], b = P[i], n = Math.ceil(a.distanceTo(b) / 0.6); for (let s = 1; s <= n; s++) D.push(a.clone().lerp(b, s / n)); }
    // (it stops at the hard surface's edge, a little onto it)
    let end = D.length; for (let i = 3; i < D.length; i++) if (surfD(D[i].x, D[i].z) < -0.25) { end = i + 1; break; }
    const pts = D.slice(0, end); if (pts.length < 3) continue; PATHS.push(pts);
    let v = 0; const b0 = pos.length / 3;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], m = pts[Math.max(0, i - 1)], dx = q.x - m.x, dz = q.z - m.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      if (i) v += p.distanceTo(pts[i - 1]) / 2.4;
      for (const s of [-1, 1]) { const x = p.x + nx * HW * s, z = p.z + nz * HW * s; pos.push(x, height(x, z) + 0.035, z); uv.push(s < 0 ? 0 : 1, v); } }
    for (let i = 0; i < pts.length - 1; i++) { const a = b0 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  if (!idx.length) return 0;
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // (facing up whichever way the strip was wound: a path seen from above)
  { const nr = g.attributes.normal; let up = 0; for (let i = 0; i < nr.count; i++) up += nr.getY(i); if (up < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); } }
  const m = new THREE.Mesh(g, pathMat()); m.receiveShadow = true; m.name = "footpaths"; m.renderOrder = 1; scene.add(m);
  // (no grass growing on them: the tufts within a step of a path left out)
  const cell = new Map(), key = (x, z) => Math.floor(x / 2) + "," + Math.floor(z / 2);
  for (const pts of PATHS) for (const p of pts) { const k = key(p.x, p.z); (cell.get(k) || cell.set(k, []).get(k)).push(p); }
  const near = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const L = cell.get(key(x + i * 2, z + j * 2)); if (L) for (const p of L) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 0.95 * 0.95) return true; } return false; };
  const gm = scene.userData.grassMat, M4 = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0), v3 = new THREE.Vector3();
  scene.traverse(o => { if (!o.isInstancedMesh || o.material !== gm) return; let n = 0;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M4); v3.setFromMatrixPosition(M4); if (near(v3.x, v3.z)) { o.setMatrixAt(i, Z); n++; } }
    if (n) o.instanceMatrix.needsUpdate = true; });
  return PATHS.length;
}
// the crossing's sign: a blue square, the white triangle in it, a man walking over the stripes
let CROSS_SIGN = null;
function crossSign() {
  if (CROSS_SIGN) return CROSS_SIGN;
  const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  c.fillStyle = "#1f56a8"; c.fillRect(0, 0, S, S); c.strokeStyle = "#e8eef4"; c.lineWidth = 4; c.strokeRect(4, 4, S - 8, S - 8);
  c.fillStyle = "#f2f2ee"; c.beginPath(); c.moveTo(64, 14); c.lineTo(116, 110); c.lineTo(12, 110); c.closePath(); c.fill();
  c.fillStyle = "#111"; for (let k = 0; k < 4; k++) c.fillRect(30 + k * 18, 100, 11, 5);
  c.strokeStyle = "#111"; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.arc(66, 46, 6.5, 0, 7); c.fill();
  c.beginPath(); c.moveTo(64, 55); c.lineTo(60, 76); c.moveTo(60, 76); c.lineTo(50, 94); c.moveTo(60, 76); c.lineTo(70, 94); c.moveTo(63, 60); c.lineTo(52, 70); c.moveTo(63, 60); c.lineTo(74, 70); c.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return CROSS_SIGN = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.2 });
}
// zebra crossings in the town: either side of the lane's mouth, and by the shop; the stripes white, worn in the tracks
function crossings(scene) {
  if (!TOWNY()) return;
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const c = cv.getContext("2d"), r = mulberry((TH.seed || 1) * 5 + 1);
  c.clearRect(0, 0, 256, 64);
  for (let k = 0; k < 8; k++) { const x0 = 6 + k * 31.5; for (let x = x0; x < x0 + 16; x++) for (let y = 0; y < 64; y++) { const u = x / 256, wear = Math.exp(-(((u - 0.27) / 0.07) ** 2)) + Math.exp(-(((u - 0.73) / 0.07) ** 2));
    if (r() < 0.15 + wear * 0.45) continue; const v = 205 + r() * 30; c.fillStyle = `rgba(${v},${v},${v - 8},${0.85 - wear * 0.3})`; c.fillRect(x, y, 1, 1); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const zs = LANES.length ? [LANES[0].z - LANES[0].hw - 2.2, LANES[0].z + LANES[0].hw + 2.2] : [];
  zs.push(-50); if (TH.layout === "village") zs.push(40);
  for (const zc of zs) { const prof = [-ROAD_HW + 0.25, 0, ROAD_HW - 0.25].map((o, i) => [o, 0, i / 2]);
    const mesh = new THREE.Mesh(strip(4, roadAt(zc - 1.5, 1), prof, 3, 0.05), m); mesh.name = "crossing"; mesh.receiveShadow = true; scene.add(mesh);
    // (the poles with their blue signs, either side)
    if (!inTown(zc)) continue; for (const sd of [-1, 1]) { const x = roadX(zc) + sd * (ROAD_HW + 0.45), z = zc + sd * 1.9, y = height(x, z);
      add(scene, new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), TRIM.metal, x, y + 1.3, z);
      add(scene, boxGeo(0.6, 0.6, 0.02), crossSign(), x, y + 2.35, z);
      COLLIDE.push({ min: new THREE.Vector3(x - 0.05, y, z - 0.05), max: new THREE.Vector3(x + 0.05, y + 2.6, z + 0.05), kind: "metal" }); } }
}
// the pavements through the town: concrete slabs half a metre square, some cracked, a few gone to earth, and a kerb of
// precast concrete at the road's edge; broken off where the lane comes in. In ten-metre lengths (the base, defending, clears its own)
function slabTex() {
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"), r = mulberry((TH.seed || 1) * 17 + 5), n = 4, q = S / n;
  c.fillStyle = "#56544f"; c.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const g = 140 + (r() - 0.5) * 30, x = i * q + 2, y = j * q + 2, w = q - 4;
    if (r() < 0.07) { c.fillStyle = "#5b4b39"; c.fillRect(x - 1, y - 1, w + 2, w + 2); continue; }
    c.fillStyle = `rgb(${g},${g - 2},${g - 8})`; c.fillRect(x, y, w, w);
    for (let k = 0; k < 140; k++) { const v = g + (r() - 0.5) * 40; c.fillStyle = `rgba(${v},${v},${v - 6},0.5)`; c.fillRect(x + r() * w, y + r() * w, 1.5, 1.5); }
    if (r() < 0.3) { c.strokeStyle = "rgba(40,40,38,0.8)"; c.lineWidth = 1.2; c.beginPath(); let px = x + r() * w, py = y; c.moveTo(px, py); for (let s = 0; s < 6; s++) { px += (r() - 0.5) * 14; py += w / 6; c.lineTo(px, py); } c.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function townEdges(stat) {
  if (!TOWNY()) return;
  const slab = new THREE.MeshStandardMaterial({ map: slabTex(), roughness: 0.95, color: ME ? 0xe6d9c2 : 0xffffff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    kerbM = pbr("white_rough_plaster", { color: ME ? 0xbfb3a0 : 0x9d9a93 });
  const gap = z => LANES.some(L => Math.abs(z - laneZ(L, roadX(z))) < L.hw + 1.2);
  for (const sd of [-1, 1]) for (let z0 = TOWN_Z0; z0 < TOWN_Z1; z0 += 10) {
    // (each length runs till the lane's mouth breaks it)
    const zs = []; for (let z = z0; z <= Math.min(TOWN_Z1, z0 + 10) + 1e-6; z += 1) if (!gap(z)) zs.push(z);
    if (zs.length < 2) continue;
    const runs = [[zs[0]]]; for (let i = 1; i < zs.length; i++) { if (zs[i] - zs[i - 1] > 1.01) runs.push([]); runs[runs.length - 1].push(zs[i]); }
    for (const run of runs) { if (run.length < 2) continue; const at = s => roadAt(run[0], 1)(s);
      const kerb = [[ROAD_HW - 0.02, 0, 0], [ROAD_HW, 0.15, 0.3], [ROAD_HW + 0.16, 0.15, 0.6], [ROAD_HW + 0.18, 0.13, 1]].map(([o, dy, u]) => [sd * o, dy, u]);
      const pave = [[ROAD_HW + 0.17, 0.13, 0], [PAVE_HW, 0.11, 1], [PAVE_HW + 0.05, -0.12, 1]].map(([o, dy, u]) => [sd * o, dy, (o - ROAD_HW) / 2]);
      if (sd > 0) { kerb.reverse(); pave.reverse(); }
      const g = new THREE.Group(); stat.add(g);
      const km = new THREE.Mesh(strip(run.length, at, kerb, 1.0, 0), kerbM); km.receiveShadow = true; g.add(km);
      const pg = strip(run.length, at, pave, 2, 0); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 1);   // (two metres of slabs a picture)
      const pm = new THREE.Mesh(pg, slab); pm.receiveShadow = true; g.add(pm); } }
  if (!ME) gasPipe(stat);
  if (!ME) yards(stat);
}
// the gas main: the yellow pipe on its posts along the gardens' fronts, two metres up, and over the lane in an arch
// high enough for a lorry, as every village in the country has it
function gasPipe(stat) {
  const yel = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.55, metalness: 0.25 }), post = new THREE.MeshStandardMaterial({ color: 0x6b6a64, roughness: 0.7, metalness: 0.5 });
  const off = -8.15, H0 = 2.05, ARCH = 4.9, L = LANES[0];
  const yAt = z => { if (!L) return H0; const d = Math.abs(z - L.z); return d < L.hw + 2.2 ? ARCH : H0; };
  for (let z0 = TOWN_Z0 + 2; z0 < TOWN_Z1 - 2; z0 += 10) {
    const g = new THREE.Group(); stat.add(g); const pts = [];
    for (let z = z0; z <= Math.min(z0 + 10, TOWN_Z1 - 2); z += 0.5) { const x = roadX(z) + off; pts.push(new THREE.Vector3(x, height(x, z) + yAt(z), z)); }
    // (the risers at the arch: straight up and down, as the welders made them)
    const P = []; for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (i && Math.abs(p.y - pts[i - 1].y) > 1) { const q = pts[i - 1]; P.push(new THREE.Vector3(p.x, q.y, (p.z + q.z) / 2), new THREE.Vector3(p.x, p.y, (p.z + q.z) / 2)); } P.push(p); }
    const geos = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], d = a.distanceTo(b); if (d < 1e-3) continue;
      const cg = new THREE.CylinderGeometry(0.055, 0.055, d, 8); cg.translate(0, d / 2, 0); cg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); cg.translate(a.x, a.y, a.z); geos.push(cg); }
    if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos), yel); m.castShadow = m.receiveShadow = true; g.add(m); }
    // (posts every five metres: a steel tube to the pipe and a saddle under it)
    for (let z = z0 + 2.5; z < z0 + 10; z += 5) { if (L && Math.abs(z - L.z) < L.hw + 0.6) continue; const x = roadX(z) + off, y = height(x, z), h = yAt(z);
      add(g, new THREE.CylinderGeometry(0.04, 0.045, h, 6), post, x, y + h / 2 - 0.06, z); add(g, boxGeo(0.16, 0.05, 0.12), post, x, y + h - 0.08, z);
      COLLIDE.push({ min: new THREE.Vector3(x - 0.06, y, z - 0.06), max: new THREE.Vector3(x + 0.06, y + h, z + 0.06), kind: "metal" }); } }
}
// is there room here: nothing in the way, a box round (x, z) clear of every wall and fence put down already
const roomFor = (x, z, hw, hd) => !COLLIDE.some(b => b.max.x > x - hw && b.min.x < x + hw && b.max.z > z - hd && b.min.z < z + hd && b.max.y > height(x, z) + 0.2 && b.min.y < height(x, z) + 2);
// the gardens: a well in some (a concrete ring under a little gabled roof, the windlass and its bucket), a woodpile in others
function yards(stat) {
  const wood = pbr("weathered_planks", { color: 0x8a7458 }), roofM = pbr("rusty_corrugated_iron", { side: THREE.DoubleSide }), conc = pbr("white_rough_plaster", { color: 0x8f8c86 }),
    logM = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.9, map: tex("weathered_planks", "diff") }), steel = new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: 0.6, metalness: 0.5 });
  const r = mulberry((TH.seed || 1) * 7 + 11);
  for (const H of HOUSES) { const rx = roadX(H.z), sd = Math.sign(H.x - rx); if (Math.abs(H.x - rx) > 22 || Math.abs(H.x - rx) < 12) continue;
    // a well, toward the gate's far side
    if (r() < 0.4) { const x = rx + sd * 9.6, z = H.z + 5.4; if (roomFor(x, z, 0.9, 0.9)) { const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = r() * 0.4; stat.add(g);
      const ring = add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.85, 18, 1, true), conc, 0, 0.42, 0); ring.material = conc;
      add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.06, 18), new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.2 }), 0, 0.5, 0);
      for (const s of [-1, 1]) add(g, boxGeo(0.09, 1.9, 0.09), wood, s * 0.72, 0.95, 0);
      const ax = add(g, new THREE.CylinderGeometry(0.09, 0.09, 1.45, 8), logM, 0, 1.15, 0); ax.rotation.z = Math.PI / 2;
      add(g, boxGeo(0.05, 0.3, 0.05), steel, 0.78, 1.0, 0.12);
      for (const s of [-1, 1]) { const p = add(g, boxGeo(1.7, 0.03, 0.75), roofM, 0, 2.02, s * 0.3); p.rotation.x = s * 0.62; }
      add(g, new THREE.CylinderGeometry(0.13, 0.1, 0.25, 10), steel, 0.35, 0.98, 0.45);
      aabb(COLLIDE, x, z, 0.7, 0.7, y, y + 0.85, 0, "wall"); aabb(BLOCK, x, z, 0.62, 0.62, y, y + 0.85, 0, "wall"); COVER.push({ p: new THREE.Vector3(x - sd * 0.95, 0, z), low: true }); } }
    // a woodpile along the side fence: logs cut to length, their ends out, stacked between posts
    if (r() < 0.55) { const x = rx + sd * 10.2, z = H.z - 7.7; if (roomFor(x, z, 1.4, 0.35)) { const y = height(x, z), geos = [], n = 11, rows = 6;
      for (let k = 0; k < rows; k++) for (let i = 0; i < n - (k % 2); i++) { const lg = new THREE.CylinderGeometry(0.085 + r() * 0.03, 0.09 + r() * 0.03, 0.5, 7); lg.rotateX(Math.PI / 2); lg.rotateZ(r() * 6);
        lg.translate(x - 1.15 + i * 0.22 + (k % 2) * 0.11 + (r() - 0.5) * 0.03, y + 0.1 + k * 0.18, z + (r() - 0.5) * 0.06); geos.push(lg); }
      const m = new THREE.Mesh(mergeGeometries(geos), logM); m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); stat.add(g);
      for (const s of [-1, 1]) add(g, boxGeo(0.08, 1.3, 0.08), wood, x + s * 1.3, y + 0.65, z);
      add(g, boxGeo(2.8, 0.03, 0.8), roofM, x, y + 1.32, z).rotation.x = 0.12;
      aabb(COLLIDE, x, z, 1.3, 0.3, y, y + 1.2, 0, "wood"); aabb(BLOCK, x, z, 1.3, 0.3, y, y + 1.15, 0, "wood"); COVER.push({ p: new THREE.Vector3(x, 0, z + 0.7), low: true }); } }
  }
}
// a row of tin lock-up garages at the town's edge, by the flats: each its own box of rusted iron, a sloping roof, the
// double doors painted once (one or two left open on an empty garage)
function garages(stat) {
  if (!TOWNY()) return;
  const tin = pbr("rusty_corrugated_iron"), paints = [0x3f5f48, 0x3b5a73, 0x6b4a30, 0x5f6164].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.4 })), dark = new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1 });
  const r = mulberry((TH.seed || 1) * 5 + 2), x0 = -77;
  for (let i = 0; i < 6; i++) { const z = 26 + i * 3.25, x = x0, y = height(x, z) - 0.05; if (!roomFor(x, z, 3.2, 1.6)) continue;
    const g = new THREE.Group(); g.position.set(x, y, z); stat.add(g); const open = r() < 0.65;
    for (const s of [-1, 1]) add(g, boxGeo(6, 2.4, 0.06), tin, 0, 1.2, s * 1.55);
    add(g, boxGeo(0.06, 2.5, 3.1), tin, -3, 1.25, 0);
    add(g, boxGeo(6.3, 0.06, 3.3), tin, 0, 2.5, 0).rotation.z = 0.06;
    add(g, boxGeo(0.05, 0.3, 3.1), tin, 3, 2.32, 0);
    if (open) { add(g, boxGeo(5.9, 0.02, 3.05), dark, 0, 0.02, 0); const d1 = add(g, boxGeo(0.05, 2.15, 1.5), paints[i % 4], 3.55, 1.08, 1.5); d1.rotation.y = -1.3; }
    else for (const s of [-1, 1]) add(g, boxGeo(0.05, 2.15, 1.5), paints[(i + (r() * 4 | 0)) % 4], 3.0, 1.08, s * 0.76);
    for (const L of [COLLIDE, BLOCK]) { aabb(L, x, z + 1.55, 3, 0.05, y, y + 2.4, 0, "metal"); aabb(L, x, z - 1.55, 3, 0.05, y, y + 2.4, 0, "metal"); aabb(L, x - 3, z, 0.05, 1.55, y, y + 2.5, 0, "metal"); if (!open) aabb(L, x + 3, z, 0.05, 1.5, y, y + 2.2, 0, "metal"); }
    if (i === 0 || i === 5) COVER.push({ p: new THREE.Vector3(x + 3.4, 0, z + (i ? 1.9 : -1.9)), low: false }); }
}
// a pickup burnt out where it was hit: black and rust, its glass gone, on its rims — cover, and what the road has seen
async function wrecks(stat, place) {
  const char = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.95, metalness: 0.35 }), rust = new THREE.MeshStandardMaterial({ color: 0x4a3a2e, roughness: 1, metalness: 0.2 });
  for (const [z, sd, ry] of [[-104, 1, 0.35], [24, 1, 0.22], [86, -1, Math.PI - 0.5]]) { const x = roadX(z) + sd * 4.7; if (!roomFor(x, z, 1.2, 2.8)) continue;
    const o = await place("../vehicles/pickup", x, z, ry, 1, { dy: -0.22, box: [1.0, 2.7, 1.5], kind: "metal", cover: 0 });
    // (taken off, not hidden: the static merge keeps whatever is still there)
    const off = [];
    o.traverse(m => { if (!m.isMesh) return; let p = m, kit = false; while (p && p !== o) { if (/^Kit_|^Gun|Gunner|Jerrycan|Muzzle/.test(p.name || "")) kit = true; p = p.parent; }
      const mn = (Array.isArray(m.material) ? m.material[0] : m.material)?.name || "";
      if (kit || /Glass|Lamp|Taillight|Chrome/.test(mn) || /Glass(?!house)|Lamp|Flag|Mirror/.test(m.name)) { off.push(m); return; }
      m.material = /Inside|Dark/.test(mn) ? char : /Paint/.test(mn) && rng() < 0.5 ? rust : char; });
    for (const m of off) m.parent.remove(m);
    if (o.children.length) COVER.push({ p: new THREE.Vector3(x - sd * 1.6, 0, z), low: false }); }
}
// the checkpoint at the southern edge, sandbags either side of the road; and on the attackers' side a low wall of
// them by the trees where the squad comes in (every layout has both)
function checkpoint(stat) {
  const cz = -66, cx = roadX(cz);
  sandbags(stat, cx - 6, cz, 0, 4); sandbags(stat, cx + 6, cz, 0, 4); sandbags(stat, cx - 9.5, cz + 2, -0.6, 3);
  sandbags(stat, roadX(-118) + 9, -118, 0, 3.6);
}
// a tin barn on an earth floor, its big doorway in the middle of the long side toward the road (flip: the barn west
// of the road, its doorway east); hw, hd its half width (x) and half length (z)
function barn(stat, x, z, o = {}) {
  const hw = o.hw || 6, hd = o.hd || 12, f = o.flip ? -1 : 1, H = o.h || 6, y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); stat.add(g);
  // (in the Middle East not tin but cement block, rendered and washed in the sand's colour: a warehouse, not a barn)
  const tin = ME ? pbr("white_rough_plaster", { color: 0xcdb48e }) : pbr("rusty_corrugated_iron", { metal: true, side: THREE.DoubleSide }), T = 0.12;
  const wallBox = (x0, x1, z0, z1, y0, y1) => { if (f < 0) [x0, x1] = [-x1, -x0];
    add(g, boxGeo(x1 - x0, y1 - y0, z1 - z0), tin, (x0 + x1) / 2, (y0 + y1) / 2 - 0.5, (z0 + z1) / 2);
    for (const L of [COLLIDE, BLOCK]) L.push({ min: new THREE.Vector3(x + x0, y + y0 - 0.5, z + z0), max: new THREE.Vector3(x + x1, y + y1 - 0.5, z + z1), kind: "metal" }); };
  wallBox(hw - T, hw, -hd, hd, 0, H + 0.5); wallBox(-hw, hw, -hd, -hd + T, 0, H + 0.5); wallBox(-hw, hw, hd - T, hd, 0, H + 0.5);
  wallBox(-hw, -hw + T, -hd, -2.5, 0, H + 0.5); wallBox(-hw, -hw + T, 2.5, hd, 0, H + 0.5); wallBox(-hw, -hw + T, -2.5, 2.5, 4.5, H + 0.5);
  if (ME) { // (a flat slab and its parapet; over the doorway its roll-up shutter, half up, under a concrete awning; a band painted along its foot)
    const con = pbr("white_rough_plaster", { color: 0xa8a296 }), sh = TRIM.shutter || (TRIM.shutter = pbr("rusty_corrugated_iron", { color: 0x5f8a7a, metal: true })), band = TRIM.band || (TRIM.band = new THREE.MeshStandardMaterial({ color: 0x3f7f86, roughness: 0.8 })), dx = -f * (hw + 0.03);
    add(g, boxGeo(hw * 2 + 0.2, 0.22, hd * 2 + 0.2), con, 0, H - 0.4, 0);
    for (const s of [-1, 1]) { add(g, boxGeo(hw * 2 + 0.2, 0.7, 0.16), tin, 0, H - 0.4 + 0.45, s * (hd + 0.02)); add(g, boxGeo(0.16, 0.7, hd * 2 + 0.2), tin, s * (hw + 0.02), H - 0.4 + 0.45, 0); }
    add(g, boxGeo(0.06, 1.4, 5.0), sh, dx - f * 0.02, 3.2, 0); add(g, boxGeo(0.32, 0.36, 5.3), sh, dx - f * 0.12, 4.05, 0);
    add(g, boxGeo(1.3, 0.12, hd * 1.4), con, dx - f * 0.62, 4.15, 0);
    for (const s of [-1, 1]) add(g, boxGeo(0.03, 0.95, hd - 2.6), band, dx - f * 0.01, -0.02, s * (hd / 2 + 1.25));
  } else add(g, boxGeo(hw * 2 + 0.6, 0.06, hd * 2 + 0.6), pbr("grey_roof_01"), 0, H + 0.05, 0); BLOCK.push({ min: new THREE.Vector3(x - hw, y + H - 0.1, z - hd), max: new THREE.Vector3(x + hw, y + H + 0.1, z + hd), kind: "metal" });
  add(g, boxGeo(hw * 2 - 2 * T, 0.08, hd * 2 - 2 * T), pbr("brown_mud_02"), 0, 0.04, 0);
  // (bales stacked inside)
  for (const [bx, bz, bh] of [[hw - 2.5, -hd + 4, 2.2], [hw - 2.5, -hd + 6.6, 1.1], [-hw + 3, hd - 4, 1.1], [hw - 2.2, hd - 5, 2.2]]) { const X = bx * f; add(g, boxGeo(2.2, bh, 1.4, 1.5), pbr("weathered_planks"), X, bh / 2, bz);
    for (const L of [COLLIDE, BLOCK]) L.push({ min: new THREE.Vector3(x + X - 1.1, y, z + bz - 0.7), max: new THREE.Vector3(x + X + 1.1, y + bh, z + bz + 0.7), kind: "wood" }); }
  INTERIORS.push({ earth: true, x, z, y: y + 0.08, ry: 0, c: 1, s: 0, hw: hw - T, hd: hd - T, r2: hw * hw + hd * hd + 1, din: new THREE.Vector3(x - f * (hw - 1.2), y + 0.08, z), dout: new THREE.Vector3(x - f * (hw + 1.6), height(x - f * (hw + 1.6), z), z) });
  COVER.push({ p: new THREE.Vector3(x - f * (hw - 1.4), 0, z - 3.4), in: INTERIORS[INTERIORS.length - 1] }, { p: new THREE.Vector3(x + f * (hw - 2), 0, z + hd * 0.4), in: INTERIORS[INTERIORS.length - 1] });
  COVER.push({ p: new THREE.Vector3(x - hw - 0.8, 0, z - hd - 0.8) }, { p: new THREE.Vector3(x + hw + 0.8, 0, z - hd - 0.8) });
  HOUSES.push(new THREE.Vector3(x, 0, z));
}
// round bales of straw, wrapped and stood in a row or stacked two high: cover from rifle fire, low
let BALE = null;
function bales(stat, x, z, ry, n = 3, two = false) {
  if (!BALE) { const c = document.createElement("canvas"); c.width = c.height = 128; const k = c.getContext("2d"); k.fillStyle = "#a88f55"; k.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { k.strokeStyle = `rgba(${90 + rng() * 90},${70 + rng() * 60},${30 + rng() * 30},0.5)`; k.beginPath(); const a = rng() * 128, b = rng() * 128; k.moveTo(a, b); k.lineTo(a + rng() * 24 - 12, b + rng() * 4 - 2); k.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    BALE = { geo: new THREE.CylinderGeometry(0.8, 0.8, 1.2, 18), mat: new THREE.MeshStandardMaterial({ map: t, roughness: 1, color: 0xd8c8a0 }) }; BALE.geo.rotateZ(Math.PI / 2); }
  const c = Math.cos(ry), sn = Math.sin(ry);
  for (let i = 0; i < n; i++) { const lx = (i - (n - 1) / 2) * 1.25, bx = x + lx * c, bz = z - lx * sn, y = height(bx, bz);
    for (let k = 0; k < (two && i < n - 1 ? 2 : 1); k++) { const m = add(stat, BALE.geo, BALE.mat, bx + (k ? 0.62 * c : 0), y + 0.78 + k * 1.5, bz - (k ? 0.62 * sn : 0), ry); m.rotation.x = R(-0.05, 0.05); }
    for (const L of [COLLIDE, BLOCK]) aabb(L, bx, bz, 0.62, 0.8, y, y + (two && i < n - 1 ? 3 : 1.55), ry, "wood"); }
  COVER.push({ p: new THREE.Vector3(x + sn * 1.4, 0, z + c * 1.4), low: !two }, { p: new THREE.Vector3(x - sn * 1.4, 0, z - c * 1.4), low: !two });
}
// a grain silo: a concrete tower and its cap, with a ladder up the side
function silo(stat, x, z, r = 2.3, h = 12) {
  const y = height(x, z) - 0.3, m = pbr("white_rough_plaster");
  add(stat, new THREE.CylinderGeometry(r, r, h, 24, 1), m, x, y + h / 2, z);
  add(stat, new THREE.ConeGeometry(r * 1.06, 1.4, 24), pbr("grey_roof_01"), x, y + h + 0.7, z);
  for (const L of [COLLIDE, BLOCK]) L.push({ min: new THREE.Vector3(x - r * 0.8, y, z - r * 0.8), max: new THREE.Vector3(x + r * 0.8, y + h, z + r * 0.8), kind: "wall" });
  for (const [dx, dz] of [[r + 0.8, 0], [-r - 0.8, 0], [0, r + 0.8], [0, -r - 0.8]]) COVER.push({ p: new THREE.Vector3(x + dx, 0, z + dz) });
}
// a dugout: a pit's roof of logs on posts at ground level, sandbagged round, its opening at the back
function dugout(stat, x, z, ry) {
  sandbags(stat, x, z, ry, 4.4, 4); const c = Math.cos(ry), sn = Math.sin(ry), y = height(x, z);
  const roof = add(stat, boxGeo(4.4, 0.3, 2.6, 1.5), pbr("weathered_planks"), x - sn * 1.6, y + 1.35, z - c * 1.6, ry);
  for (const sx of [-1.9, 1.9]) add(stat, boxGeo(0.18, 1.3, 0.18), pbr("weathered_planks"), x + sx * c - sn * 2.7, y + 0.65, z - sx * sn - c * 2.7, ry);
  aabb(BLOCK, x - sn * 1.6, z - c * 1.6, 2.2, 1.3, y + 1.2, y + 1.5, ry, "wood");
  COVER.push({ p: new THREE.Vector3(x - sn * 1.5, 0, z - c * 1.5), low: true });
}

// ---- the layouts: a battle is fought for a village on its road, a farm, open fields with tree lines and trenches,
// or a hamlet of a few houses scattered off the road (TH.layout, the town's own)
// ---- a fortified compound north of the town: a concrete wall round a yard and a large building, a gate toward the
// attackers, and at the front corners two machine-gun nests, sandbagged low so their guns fire over at anyone outside.
// Its garrison holds the building's windows and the yard (battle.js); the guns are threats.js's
export const COMPOUND = { on: false, x0: 0, x1: 0, z0: 0, z1: 0, mgs: [], posts: [] };
const Q_ = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
export const inCompound = (x, z, m = 0) => COMPOUND.on && x > COMPOUND.x0 - m && x < COMPOUND.x1 + m && z > COMPOUND.z0 - m && z < COMPOUND.z1 + m;
function compound(stat) {
  const side = rng() < 0.5 ? -1 : 1, cz = 100, cx = roadX(cz) + side * 46, hw = 22, hd = 17;
  Object.assign(COMPOUND, { on: true, x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd, mgs: [], posts: [] });
  const conc = pbr("white_rough_plaster", { color: 0x8a8780 }), H = 2.5, T = 0.3;
  const seg = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az); if (L < 0.2) return; const mx = (ax + bx) / 2, mz = (az + bz) / 2, ry = Math.atan2(bx - ax, bz - az), y = Math.min(height(ax, az), height(bx, bz), height(mx, mz)) - 0.4;
    add(stat, boxGeo(T, H + 0.4, L, 2), conc, mx, y + (H + 0.4) / 2, mz, ry);
    // (a coping along the top, and the wall's panels marked every three metres)
    add(stat, boxGeo(T + 0.12, 0.12, L, 2), conc, mx, y + H + 0.46, mz, ry);
    for (const L2 of [COLLIDE, BLOCK]) aabb(L2, mx, mz, T / 2, L / 2, y, y + H + 0.5, ry, "wall"); };
  const x0 = cx - hw, x1 = cx + hw, z0 = cz - hd, z1 = cz + hd, n = 5;   // (n: the nests' corners cut back this far)
  // the south wall (toward the attackers): from each nest to the gate, the gate 6 m wide on the track in
  const gx = cx - side * 6;
  seg(x0 + n, z0, gx - 3, z0); seg(gx + 3, z0, x1 - n, z0);
  seg(x1, z0 + n, x1, z1); seg(x1, z1, x0, z1); seg(x0, z1, x0, z0 + n);
  // (the gate: two steel leaves stood open, a striped pole across)
  for (const s2 of [-1, 1]) add(stat, boxGeo(0.08, 2.2, 3, 1), pbr("rusty_corrugated_iron", { metal: true }), gx + s2 * 3 + s2 * 0.1, height(gx + s2 * 3, z0) + 1.1, z0 - 1.4, s2 * 0.15);
  // the nests: at each front corner the wall gives way to a low L of sandbags, the gun on its tripod behind them
  for (const [ex, sx] of [[x0, 1], [x1, -1]]) {
    sandbags(stat, ex + sx * n / 2, z0, 0, n + 0.6, 4); sandbags(stat, ex, z0 + n / 2, Math.PI / 2, n + 0.6, 4);
    const gp = new THREE.Vector3(ex + sx * 1.6, 0, z0 + 1.6); gp.y = height(gp.x, gp.z);
    const yaw = Math.atan2(-sx * 0.7, -1);   // (out over the corner, toward the attackers and the flank)
    COMPOUND.mgs.push({ p: gp, yaw, gun: mgModel(stat, gp, yaw), man: new THREE.Vector3(ex + sx * 2.3, 0, z0 + 2.4) });
  }
  // the building: long, two rooms and a hall, windows all round
  const bz = cz + 4, b = house(stat, cx, bz, Math.PI, { w: 24, d: 11, h: 3.6, posts: 6, wall: "white_rough_plaster", lockK: 0.6 });
  HOUSES.push(new THREE.Vector3(cx, 0, bz));
  // the yard: sandbag positions, crates, a parked truck's worth of cover
  for (const [dx, dz, ry] of [[-12, -9, 0], [12, -9, 0], [0, -11, 0.1], [-16, 10, Math.PI / 2], [16, 10, Math.PI / 2]]) { sandbags(stat, cx + dx, cz + dz, ry, 3.2, 4); COMPOUND.posts.push(new THREE.Vector3(cx + dx, 0, cz + dz + (Math.abs(ry) < 1 ? 1.2 : 0))); }
  for (const [dx, dz] of [[-8, -4], [9, -5], [-18, -2]]) { const x = cx + dx, z = cz + dz, y = height(x, z); add(stat, boxGeo(1.4, 1, 1, 1), pbr("weathered_planks"), x, y + 0.5, z, rng()); for (const L of [COLLIDE, BLOCK]) aabb(L, x, z, 0.75, 0.55, y, y + 1, 0, "wood"); COVER.push({ p: new THREE.Vector3(x, 0, z + 1.1), low: true }); }
}
// a PKM on its tripod: the receiver and its long barrel, the box of belted rounds hung on its side, the legs spread
// the machine guns' moving parts are kept out of the merged village (merged, a gun never turned): in LIVE, added to
// the scene whole once the village is built
const LIVE = new THREE.Group(); LIVE.name = "guns";
function mgModel(stat, p, yaw) {
  const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = yaw; LIVE.add(g);
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.55, metalness: 0.7 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.8 });
  const pivot = new THREE.Group(); pivot.position.y = 1.05; pivot.rotation.order = "YXZ"; g.add(pivot);
  add(pivot, boxGeo(0.09, 0.12, 0.42), steel, 0, 0, 0.05);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.62, 10), steel); bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.02, 0.55); pivot.add(bar);
  const hider = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 10), steel); hider.rotation.x = Math.PI / 2; hider.position.set(0, 0.02, 0.88); pivot.add(hider);
  add(pivot, boxGeo(0.05, 0.1, 0.28), wood, 0, -0.03, -0.3); add(pivot, boxGeo(0.12, 0.13, 0.16), steel, 0.11, -0.04, 0.02);
  // (the tripod: its head under the receiver, the pintle up into the gun, three legs out of the head to the ground)
  add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.16, 12), steel, 0, 0.94, 0); add(g, new THREE.CylinderGeometry(0.055, 0.065, 0.07, 14), steel, 0, 0.85, 0);
  for (const a of [0, 2.2, -2.2]) { const A = new THREE.Vector3(Math.sin(a) * 0.045, 0.86, Math.cos(a) * 0.045), F = new THREE.Vector3(Math.sin(a) * 0.5, -0.02, Math.cos(a) * 0.5), leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, A.distanceTo(F), 8), steel);
    leg.position.copy(A).lerp(F, 0.5); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), A.clone().sub(F).normalize()); leg.castShadow = true; g.add(leg); add(g, new THREE.CylinderGeometry(0.035, 0.04, 0.02, 10), steel, F.x, 0.012, F.z); }
  for (const L of [COLLIDE, BLOCK]) aabb(L, p.x, p.z, 0.25, 0.25, p.y, p.y + 1.15, 0, "metal");
  return { g, pivot, muzzle: hider };
}
// the base's guns: an M2HB .50 on its post (mg.js)
function m2(p, yaw) {
  const gun = m2Gun(); gun.g.position.copy(p); gun.g.rotation.y = yaw; LIVE.add(gun.g);
  for (const L of [COLLIDE, BLOCK]) aabb(L, p.x, p.z, 0.25, 0.25, p.y, p.y + 1.15, 0, "metal");
  return gun;
}
export const PLANT = [];                       // trees the layout plants itself: [x, z, kind, height]
export const BELTS = [];                       // tree lines across the fields: z, and the gaps in them (x)
function farm(stat) {
  // the farmhouses west of the road, the yard's buildings east: the old barn, a long cow shed, the silos
  for (const [x, z, ry, ru] of [[-24, -34, Math.PI / 2, false], [-27, -6, Math.PI / 2, rng() < 0.5], [-22, 30, Math.PI / 2, true]]) {
    house(stat, x, z, ry, { ruined: ru || rng() < TH.ruin * 0.6 }); HOUSES.push(new THREE.Vector3(x, 0, z));
    const fx = roadX(z) - 7.5; fence(stat, fx, z - 9, fx, z + 9, 0.5, [fx - 10, z]); fence(stat, fx, z - 9, fx - 24, z - 9); }
  barn(stat, 48, 10); barn(stat, 26, -40, { hw: 5, hd: 16, h: 4.6 });
  for (const [x, z] of [[24, 34], [29.5, 37], [23.5, 41.5]]) silo(stat, x, z);
  // the yard: bales in rows and stacks, a shed or two
  bales(stat, 16, -6, 0, 4, true); bales(stat, 18, 8, 0.1, 3); bales(stat, 38, -14, Math.PI / 2, 3, true); bales(stat, 60, -32, 0.3, 4);
  shed(stat, 36, 26, 0); shed(stat, -44, 8, Math.PI / 2);
  // the paddock east of the yard, and the orchard behind the farmhouses
  fence(stat, 62, -50, 62, -6); fence(stat, 62, -50, 88, -50); fence(stat, 62, -6, 88, -6, 0.3, [75, -28]);
  for (let x = -66; x <= -46; x += 5) for (let z = -40; z <= 40; z += 6) PLANT.push([x + R(-0.6, 0.6), z + R(-0.6, 0.6), rng() < 0.7 ? "oak" : "birch", R(5, 7.5)]);
  sandbags(stat, roadX(-20) + 5, -20, 0.1, 3.2); sandbags(stat, -36, 20, -0.3, 3.2); sandbags(stat, 8, 22, 0.2, 3.6);
  landmarks(stat, "w"); outpost(stat, 40, 66);
  checkpoint(stat);
}
function fields(stat) {
  // open land: two tree lines across it, gaps for the road and the tracks; a trench line dug along the nearer one,
  // dugouts in it; a ruined farmstead at the crossing and a barn out on its own; bales left where they were cut
  BELTS.push({ z: -34, gaps: [roadX(-34), -48, 52] }, { z: 34, gaps: [roadX(34), -30, 40] });
  const tz = -24;
  for (let x = -78; x < 78; x += 6.5) { if (Math.abs(x - roadX(tz)) < 6 || Math.abs(x + 48) < 4 || Math.abs(x - 52) < 4) continue; sandbags(stat, x, tz + Math.sin(x * 0.21) * 1.6, Math.sin(x * 0.3) * 0.15, 4.2); }
  for (const x of [-60, -22, 20, 64]) dugout(stat, x, tz + 3.5, 0);
  for (let x = -40; x < 44; x += 7) { if (Math.abs(x - roadX(24)) < 7) continue; sandbags(stat, x, 24 + Math.sin(x * 0.17) * 2, 0, 4); }
  house(stat, -20, 6, Math.PI / 2, { ruined: true }); HOUSES.push(new THREE.Vector3(-20, 0, 6));
  house(stat, -24, 48, Math.PI / 2, { ruined: rng() < 0.6 }); HOUSES.push(new THREE.Vector3(-24, 0, 48));
  barn(stat, 36, 2, { hw: 5, hd: 9 }); shed(stat, 22, 46, 0.2); shed(stat, -38, -6, 1.4);
  for (let i = 0; i < 14; i++) { const x = R(-80, 80), z = R(-60, 60); if (Math.abs(x - roadX(z)) < 10 || Math.abs(z - tz) < 6 || Math.abs(z - 34) < 5 || Math.abs(z + 34) < 5) continue; bales(stat, x, z, R(0, 3), rng() < 0.5 ? 1 : 2); }
  landmarks(stat, "c"); outpost(stat, roadX(66) + 42, 66);
  checkpoint(stat);
}
function hamlet(stat) {
  // a few houses scattered off the road round a pond, no street to them: some turned to the road, some not
  const spots = [[-30, -30], [26, -36], [-40, 6], [34, 2], [-18, 38], [22, 40], [52, -12], [-56, 34]];
  for (const [x, z] of spots) { if (rng() < 0.12) continue; const ry = Math.floor(R(0, 4)) * Math.PI / 2 + R(-0.25, 0.25);
    const hx = x + R(-4, 4), hz = z + R(-4, 4); house(stat, hx, hz, ry, { ruined: rng() < TH.ruin + 0.15 }); HOUSES.push(new THREE.Vector3(hx, 0, hz));
    // (the shed behind the house, off to one side: the house's back is its -z)
    if (rng() < 0.7) { const lx = R(-3, 3), lz = -10.5; shed(stat, hx + lx * Math.cos(ry) + lz * Math.sin(ry), hz - lx * Math.sin(ry) + lz * Math.cos(ry), ry + R(-0.15, 0.15)); } }
  barn(stat, -58, -24, { flip: true, hw: 5, hd: 10 });
  fence(stat, -12, -50, -12, -16, 0.4, [-4, -33]); fence(stat, 14, 14, 44, 14, 0.5, [29, 4]); fence(stat, -50, 20, -24, 22, 0.6, [-37, 12]);
  bales(stat, 12, -14, 0.4, 3); bales(stat, -10, 18, 1.2, 2);
  for (let i = 0; i < 18; i++) { const x = R(-70, 70), z = R(-50, 60); if (Math.abs(x - roadX(z)) < 8 || HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < 10)) continue; PLANT.push([x, z, rng() < 0.6 ? "oak" : "birch", R(8, 13)]); }
  sandbags(stat, roadX(-10) + 5, -10, 0.1, 3.2); sandbags(stat, -26, 16, 0.3, 3.2); sandbags(stat, 30, 24, -0.2, 3.4);
  landmarks(stat, "sc"); outpost(stat, roadX(66) - 38, 66);
  checkpoint(stat);
}

// ---- what the war has dug and set out across the fields: a trench line of sandbags (a gap for the road), dragon's
// teeth in staggered rows, minefield signs on stakes
let CONC = null;
function fieldworks(stat, scene) {
  if (TH.trench) { const z0 = TH.trench;
    for (let x = -96; x < 96; x += 4.2) { const z = z0 + Math.sin(x * 0.21) * 2.6; if (Math.abs(x - roadX(z)) < 6 || inCompound(x, z, 3) || inResv(x, z, 2)) continue; sandbags(stat, x, z, Math.atan2(Math.cos(x * 0.21) * 2.6 * 0.21, 1) * -1 + 0, 4.2, 4); } }
  if (TH.teeth) { CONC ||= pbr("white_rough_plaster", { color: 0x8f8c84 }); const g = new THREE.ConeGeometry(0.85, 1.25, 4, 1); g.translate(0, 0.55, 0); g.rotateY(Math.PI / 4); const list = [];
    for (let row = 0; row < 3; row++) for (let x = -110; x < 110; x += 3.2) { const xx = x + (row % 2) * 1.6, z = TH.teeth + row * 2.6; if (Math.abs(xx - roadX(z)) < 5 || inCompound(xx, z, 3) || inResv(xx, z, 1.5)) continue;
      const y = height(xx, z); list.push(new THREE.Matrix4().compose(new THREE.Vector3(xx, y - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(-0.2, 0.2)), new THREE.Vector3().setScalar(R(0.9, 1.1))));
      COLLIDE.push({ min: new THREE.Vector3(xx - 0.6, y - 0.2, z - 0.6), max: new THREE.Vector3(xx + 0.6, y + 1.1, z + 0.6), kind: "wall" }); BLOCK.push({ min: new THREE.Vector3(xx - 0.5, y - 0.2, z - 0.5), max: new THREE.Vector3(xx + 0.5, y + 0.9, z + 0.5), kind: "wall" });
      if (row === 0 && Math.abs(xx) < 60 && rng() < 0.25) COVER.push({ p: new THREE.Vector3(xx, 0, z - 1.2), low: true }); }
    const im = new THREE.InstancedMesh(g, CONC, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); }
  if (TH.mines) { const t = signTex("МІНИ", "#b3261e", "#f4efe6", 256, 128), sm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), post = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1 });
    const z0 = (TH.teeth || 86) - 5;
    for (let x = -100; x < 100; x += R(14, 22)) { const z = z0 + R(-1.5, 1.5); if (Math.abs(x - roadX(z)) < 6 || inResv(x, z, 1)) continue; const y = height(x, z);
      add(stat, new THREE.CylinderGeometry(0.035, 0.04, 1.1, 6), post, x, y + 0.5, z);
      const s = add(stat, new THREE.PlaneGeometry(0.42, 0.21), sm, x, y + 0.95, z - 0.045, Math.PI); s.rotation.z = R(-0.12, 0.12); } }
}
function water(scene) {
  if (!WATER) return;
  const g = new THREE.PlaneGeometry(SIZE, WATER.w * 2 + 24, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: TH.river.flood ? 0x4a5650 : 0x34433f, roughness: 0.06, metalness: 0.15, transparent: true, opacity: TH.river.flood ? 0.82 : 0.9, envMapIntensity: 1.1 });
  const w = new THREE.Mesh(g, m); w.position.set(0, WATER.y, WATER.z); w.receiveShadow = true; w.name = "water"; scene.add(w);
}

// ---------------------------------------------------------------------------------------------------- props
const loader = new GLTFLoader();
const propCache = {};
async function prop(id) { return propCache[id] || (propCache[id] = loader.loadAsync(`models/props/${id}.glb`).then(g => g.scene)); }
// defending: the camp's ground cleared of the town that stood there (houses, walls, fences, their cover and rooms)
function clearCamp(stat) {
  const m = 5, inC = (x, z) => inCamp(x, z, m), box = new THREE.Box3(), c = new THREE.Vector3();
  stat.updateMatrixWorld(true);
  for (const o of stat.children.slice()) { box.setFromObject(o); if (box.isEmpty()) continue; box.getCenter(c); if (inC(c.x, c.z)) stat.remove(o); }
  const keep = (A, at) => { for (let i = A.length - 1; i >= 0; i--) { const [x, z] = at(A[i]); if (inC(x, z)) A.splice(i, 1); } };
  keep(COLLIDE, b => [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]); keep(BLOCK, b => [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]);
  keep(COVER, v => [v.p.x, v.p.z]); keep(INTERIORS, v => [v.x, v.z]); keep(HOUSES, v => [v.x, v.z]); keep(PLANT, v => [v[0], v[1]]);
}
async function props(scene, stat) {
  const place0 = async (id, x, z, ry, s = 1, opts = {}) => {
    const src = await prop(id), o = (opts.only ? (() => { const g = new THREE.Group(); src.traverse(m => { if (m.isMesh && opts.only.test(m.name)) { const c = m.clone(); m.updateWorldMatrix(true, false); c.applyMatrix4(m.matrixWorld.clone()); g.add(c); } }); return g; })() : src.clone(true));
    if (opts.shift) o.children.forEach(c => c.position.add(opts.shift));
    const y = height(x, z) + (opts.dy || 0); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); stat.add(o);
    o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
    if (opts.box) { const [hw, hd, hh] = opts.box; aabb(COLLIDE, x, z, hw * s, hd * s, y - 0.2, y + hh * s, ry, opts.kind || "wood"); if (opts.block !== false) aabb(BLOCK, x, z, hw * s, hd * s, y - 0.2, y + hh * s * 0.95, ry, opts.kind || "wood"); }
    if (opts.cover) COVER.push({ p: new THREE.Vector3(x + Math.sin(ry) * opts.cover, 0, z + Math.cos(ry) * opts.cover), low: true });
    return o;
  };
  // (defending, the town's own things aren't put down on the camp's ground: only the camp's)
  let camping = false;
  const place = (id, x, z, ry, s = 1, opts = {}) => DEFENDING && !camping && inCamp(x, z, 4) ? Promise.resolve(new THREE.Group()) : place0(id, x, z, ry, s, opts);
  const cz = -66, cx = roadX(cz);
  // the checkpoint: concrete blocks staggered across the road (a chicane), crates and cans behind the sandbags
  for (const [dx, dz, r] of [[-2.2, 0, 0], [2.4, 4.5, 0.05], [-0.8, 9, -0.05]]) await place(dz === 4.5 ? "concrete_road_barrier_02" : "concrete_road_barrier", cx + dx, cz + dz, r, 1.35, { box: [0.8, 0.3, 0.85], kind: "wall", cover: -0.9 });
  await place("wooden_military_crate", cx - 7, cz + 1.4, 0.3, 1, { box: [0.62, 0.26, 0.46] });
  await place("ammo_box", cx - 6.2, cz + 1.2, 1.2); await place("ammo_box", cx - 6, cz + 1.5, 1.4);
  await place("metal_jerrycan_green", cx + 7.6, cz + 1.2, 0.2); await place("metal_jerrycan_green", cx + 7.1, cz + 1.3, -0.3);
  await place("old_military_crate", cx + 6.5, cz + 1.6, 3.1, 1, { box: [0.9, 0.3, 0.3] });
  // in the village
  await place("covered_car", roadX(-18) + 4.8, -18, 0.12, 1, { box: [0.95, 2.2, 1.4], kind: "metal", cover: 1.4 });
  await place("covered_car", roadX(40) - 5, 40, Math.PI + 0.2, 1, { box: [0.95, 2.2, 1.4], kind: "metal", cover: 1.4 });
  for (const [x, z, r] of [[roadX(-30) + 4.6, -30, 0], [roadX(18) - 4.4, 18, 1], [42, -8, 0.4], [-20, 44, 2]]) await place("wooden_crate_01", x, z, r, 1.2, { box: [0.42, 0.21, 0.36] });
  for (const [x, z] of [[roadX(-31) + 5.2, -31.5], [38, -9], [39, -8.2], [-19, 45]]) await place("barrel_03", x, z, rng() * 6, 1, { box: [0.32, 0.32, 0.93], kind: "metal" });
  for (const [x, z] of [[roadX(-9) + 5, -9], [roadX(-8) + 5.3, -7.6], [-24, 30], [24, -48]]) await place("old_tyre", x, z, rng() * 6, 1.2, { dy: 0.08 }).then(o => { o.rotation.x = Math.PI / 2; });
  for (const [x, z] of [[roadX(2) - 5, 2], [28, 30], [-32, -40]]) await place("plastic_crate_01", x, z, rng() * 6, 1.3);
  await place("utility_box_01", roadX(-4) + 6.4, -4, -Math.PI / 2, 1, { box: [0.27, 0.22, 1.1], kind: "metal" });
  // fallen trunks and rocks out in the fields: the only cover on the way in
  for (const [x, z, r] of [[-14, -96, 0.3], [16, -104, 2.6], [-4, -130, 1.2], [22, -82, 1.9], [-26, -78, 0.8]]) await place("dead_tree_trunk", x, z, r, 1.3, { box: [1.5, 0.22, 0.3], kind: "wood", cover: 0.7 });
  for (const [x, z, r] of [[-38, -110, 0], [34, -128, 2], [-60, -60, 1], [62, -90, 3]]) await place("rock_moss_set_01", x, z, r, 0.55, { box: [2.2, 2.2, 0.6], kind: "wall" });
  // the power line along the east side of the road: creosoted wooden poles, a crossarm with its two braces and three
  // glass-and-porcelain insulators, a can transformer on every third; the wires sag from insulator to insulator
  const tops = [], poleM = new THREE.MeshStandardMaterial({ color: 0x4a3c2e, roughness: 0.95, map: tex("weathered_planks", "diff") }),
    armM = new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 0.9 }), insM = new THREE.MeshStandardMaterial({ color: 0x6f8a86, roughness: 0.25, metalness: 0.1 }),
    canM = new THREE.MeshStandardMaterial({ color: 0x77807a, roughness: 0.6, metalness: 0.5 });
  const poleG = new THREE.CylinderGeometry(0.11, 0.15, 8.2, 10), armG = new THREE.BoxGeometry(1.9, 0.1, 0.1), braceG = new THREE.BoxGeometry(0.05, 0.75, 0.04), insG = new THREE.CylinderGeometry(0.045, 0.06, 0.14, 10);
  let n = 0;
  for (let z = -170; z <= 130; z += 34) { const x = roadX(z) + 10.5; if (WATER && Math.abs(z - WATER.z) < WATER.w + 2) continue;
    const y = height(x, z) - 0.6, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = R(-0.025, 0.025); stat.add(g);
    add(g, poleG, poleM, 0, 4.1, 0); add(g, armG, armM, 0, 7.55, 0);
    for (const s of [-1, 1]) { const b = add(g, braceG, armM, s * 0.32, 7.22, 0.06); b.rotation.z = s * 0.75; }
    const ins = [];
    for (const ox of [-0.85, 0, 0.85]) { add(g, insG, insM, ox, ox === 0 ? 8.27 : 7.67, 0); ins.push(new THREE.Vector3(x + ox, y + (ox === 0 ? 8.32 : 7.72), z)); }
    if (n++ % 3 === 1) { add(g, new THREE.CylinderGeometry(0.28, 0.28, 0.85, 14), canM, 0.36, 6.3, 0); add(g, new THREE.BoxGeometry(0.12, 0.5, 0.12), canM, 0.2, 6.3, 0); }
    COLLIDE.push({ min: new THREE.Vector3(x - 0.15, y, z - 0.15), max: new THREE.Vector3(x + 0.15, y + 8.2, z + 0.15), kind: "wood" });
    tops.push(ins); }
  const wm = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }), wires = [];
  for (let i = 0; i < tops.length - 1; i++) for (let k = 0; k < 3; k++) {
    const a = tops[i][k], b = tops[i + 1][k], pts = [];
    if (a.distanceTo(b) > 60) continue;
    for (let j = 0; j <= 16; j++) { const t = j / 16; pts.push(a.clone().lerp(b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.9, 0))); }
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.009, 4));
  }
  scene.add(new THREE.Mesh(mergeGeometries(wires), wm));
  await wrecks(stat, place);
  camping = true; await base(stat, place); camping = false;
}

// ---------------------------------------------------------------------------------------------------- the base
// HESCO walls (wire baskets lined with geotextile and filled with earth) round a square, a gate north toward the
// village and one east onto the road; an armoury tent, open at the front, with ammunition, a first-aid chest and a
// table of weapons; a quarters tent; a truck, cans, a generator; sandbags either side of the north gate.
export const ARMOURY = { p: new THREE.Vector3(), r: 2.6, rack: null };
function hescoMats() {
  // (the geotextile, sun-bleached, with the galvanised mesh over it: painted once, a metre square, and a bump map made
  //  from the same picture, the cloth pushed out through every square of the wire by the earth inside and the wire
  //  standing proud of it)
  const S = 512, N = 13, P = S / N, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  c.fillStyle = "#b4a78a"; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const l = 120 + Math.random() * 70; c.fillStyle = `rgba(${l},${l * 0.93},${l * 0.78},.16)`; c.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 5, 1); }
  for (let i = 0; i < 40; i++) { const x = Math.random() * S, w = 2 + Math.random() * 6, g = c.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, "rgba(70,60,45,0)"); g.addColorStop(0.5, "rgba(70,60,45,.07)"); g.addColorStop(1, "rgba(70,60,45,0)"); c.fillStyle = g; c.fillRect(x, 0, w, S); }
  const hv = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x % P) / P, fy = (y % P) / P, dx = Math.min(x % P, P - x % P), dy = Math.min(y % P, P - y % P);
    const pillow = Math.pow(Math.sin(Math.PI * fx) * Math.sin(Math.PI * fy), 0.6), wire = Math.max(0, 1 - Math.min(dx, dy) / 2.2);
    hv[y * S + x] = Math.max(pillow * 0.8, wire * 1.25); }
  // (each square's pillow lit from above, a shade under it, and the wire: galvanised, light, a shadow cast below it)
  for (let y = 0; y < S; y += P) for (let x = 0; x < S; x += P) { const g = c.createLinearGradient(0, y, 0, y + P);
    g.addColorStop(0, "rgba(255,250,235,.10)"); g.addColorStop(0.55, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(40,32,22,.16)"); c.fillStyle = g; c.fillRect(x, y, P, P); }
  c.strokeStyle = "rgba(55,47,36,.45)"; c.lineWidth = 2.4;
  for (let i = 0; i <= N; i++) { const q = i * P; c.beginPath(); c.moveTo(q + 1.6, 0); c.lineTo(q + 1.6, S); c.stroke(); c.beginPath(); c.moveTo(0, q + 1.8); c.lineTo(S, q + 1.8); c.stroke(); }
  c.strokeStyle = "#c3c6c2"; c.lineWidth = 2.1;
  for (let i = 0; i <= N; i++) { const q = i * P; c.beginPath(); c.moveTo(q, 0); c.lineTo(q, S); c.stroke(); c.beginPath(); c.moveTo(0, q); c.lineTo(S, q); c.stroke(); }
  c.fillStyle = "#e2e4e0"; for (let i = 0; i <= N; i++) for (let k = 0; k <= N; k++) c.fillRect(i * P - 1.5, k * P - 1.5, 3, 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const nc = document.createElement("canvas"); nc.width = nc.height = S; const nx = nc.getContext("2d"), im = nx.createImageData(S, S), H = (x, y) => hv[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const ax = (H(x + 1, y) - H(x - 1, y)) * 2.2, ay = (H(x, y + 1) - H(x, y - 1)) * 2.2, l = Math.hypot(ax, ay, 1), o = (y * S + x) * 4;
    im.data[o] = (-ax / l * 0.5 + 0.5) * 255; im.data[o + 1] = (ay / l * 0.5 + 0.5) * 255; im.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[o + 3] = 255; }
  nx.putImageData(im, 0, 0); const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.anisotropy = 8;
  return { side: new THREE.MeshStandardMaterial({ map: t, normalMap: nt, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.96, vertexColors: true }),
    top: new THREE.MeshStandardMaterial({ map: tex("brown_mud_02", "diff"), normalMap: tex("brown_mud_02", "nor"), roughness: 1 }),
    wire: new THREE.MeshStandardMaterial({ color: 0xa6aaa6, metalness: 0.55, roughness: 0.5 }) };
}
// one HESCO cell: its four sides of cloth and mesh, bulged out between the corners by the earth (more low down, where
// it presses hardest, the top edge held straight by the rim's wire), coloured with the dirt splashed up off the ground
// on the bottom tier; its earth heaped in the top, a little proud of the rim; the coil pins down its corners, the rim
function hescoCell(x, yb, z, s, H, low, sides, tops, wires) {
  // (its own dice, from where it stands: the world's are left alone, so all that's built after it comes out the same)
  const rnd = mulberry((Math.round(x * 97) * 7919 + Math.round(z * 89) * 31 + Math.round(yb * 10)) | 0);
  const nu = 6, nv = 7, B = 0.035 + rnd() * 0.025, tint = 0.92 + rnd() * 0.12, pos = [], uv = [], col = [], idx = [];
  const prof = v => Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + v * 0.9)), 0.7) * (1.15 - 0.3 * v);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a), base = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, w = (u - 0.5) * s, b = B * Math.pow(Math.sin(Math.PI * u), 0.8) * prof(v), h = s / 2 + b;
      pos.push(x + nx * h + tx * w, yb + v * H, z + nz * h + tz * w); uv.push(k * s + u * s, yb + v * H);
      const d = low ? Math.max(0, 1 - v * H / 0.45) : 0, sh = tint * (1 - 0.32 * d);
      col.push(sh, sh * (1 - 0.06 * d), sh * (1 - 0.14 * d)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a0 = base + j * (nu + 1) + i, a1 = a0 + 1, b0 = a0 + nu + 1, b1 = b0 + 1; idx.push(a0, a1, b1, a0, b1, b0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); sides.push(g);
  const t = new THREE.PlaneGeometry(s * 0.99, s * 0.99, 4, 4); t.rotateX(-Math.PI / 2); const tp = t.attributes.position;
  for (let i = 0; i < tp.count; i++) { const px = tp.getX(i) / (s / 2), pz = tp.getZ(i) / (s / 2); tp.setY(i, 0.05 * (1 - Math.min(1, px * px + pz * pz)) + (Math.abs(px) < 0.99 && Math.abs(pz) < 0.99 ? (rnd() - 0.5) * 0.03 : 0)); }
  t.computeVertexNormals(); t.translate(x, yb + H - 0.035, z); tops.push(t);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = new THREE.CylinderGeometry(0.011, 0.011, H, 4, 1, true); p.translate(x + sx * s / 2, yb + H / 2, z + sz * s / 2); wires.push(p); }
  for (let k = 0; k < 4; k++) { const r = new THREE.CylinderGeometry(0.006, 0.006, s, 4, 1, true); r.rotateZ(Math.PI / 2); r.rotateY(k * Math.PI / 2); const a = k * Math.PI / 2; r.translate(x + Math.sin(a) * s / 2, yb + H, z + Math.cos(a) * s / 2); wires.push(r); }
}
function signTex(text, bg = "#20241c", fg = "#e8e4d6", w = 512, h = 128, cross = false) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d");
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = fg; c.font = `700 ${h * 0.46}px Oswald, Impact, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2 + (cross ? h * 0.35 : 0), h / 2 + 4);
  if (cross) { const x = h * 0.62, y = h / 2, a = h * 0.13, b = h * 0.36; c.fillStyle = "#1f8a3c"; c.fillRect(x - a, y - b, a * 2, b * 2); c.fillRect(x - b, y - a, b * 2, a * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// a tent's canvas: olive duck, its weave, the seams and the straps over each frame arch every 1.5 m across the picture
// (u round the tent in metres, v along it), painted once
let CANVAS = null;
function tentCanvas() {
  if (CANVAS) return CANVAS;
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  c.fillStyle = "#666850"; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 6000; i++) { const l = 70 + Math.random() * 50; c.fillStyle = `rgba(${l},${l * 1.02},${l * 0.78},.18)`; c.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1); }
  for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(40,38,28,${0.03 + Math.random() * 0.05})`; c.beginPath(); c.ellipse(Math.random() * S, Math.random() * S, 6 + Math.random() * 30, 4 + Math.random() * 18, Math.random() * 3, 0, 7); c.fill(); }
  // (the seam and the strap over the arch, at the picture's edge: it repeats every 1.5 m along the tent)
  c.fillStyle = "rgba(38,40,28,.55)"; c.fillRect(0, 0, S, 7); c.fillStyle = "rgba(255,250,220,.08)"; c.fillRect(0, 7, S, 2);
  c.fillStyle = "rgba(30,30,22,.35)"; c.fillRect(0, S / 2 - 1, S, 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return CANVAS = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.97, side: THREE.DoubleSide, normalMap: tex("brown_mud_02", "nor"), normalScale: new THREE.Vector2(0.18, 0.18) });
}
// the walls and the roof in one sheet over the frame: up a wall, up the roof to the ridge, down the other side; drawn in
// between the arches (every 1.5 m along it), most where the roof's flattest, the edges held by the eaves and the ridge;
// its hem darker with mud, the roof faded by the sun
function tentSheet(w, d, eave, ridge) {
  const P = [[-w / 2, 0], [-w / 2, eave], [0, ridge], [w / 2, eave], [w / 2, 0]], segs = [4, 6, 6, 4], nz = Math.max(8, Math.round(d / 0.25)), FR = 1.5;
  const L = d + 0.16, nArch = Math.max(1, Math.round(L / FR)), fr = L / nArch, pos = [], uv = [], col = [], idx = [];
  const row = []; let u = 0;
  for (let k = 0; k < 4; k++) { const [ax, ay] = P[k], [bx, by] = P[k + 1], len = Math.hypot(bx - ax, by - ay), nx = (by - ay) / len, ny = -(bx - ax) / len;
    for (let i = k ? 1 : 0; i <= segs[k]; i++) { const t = i / segs[k]; row.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, u: u + len * t, s: Math.sin(Math.PI * t) * (k === 1 || k === 2 ? 0.075 : 0.035), nx, ny }); }
    u += len; }
  for (let j = 0; j <= nz; j++) { const z = -L / 2 + L * j / nz, a = Math.abs(Math.sin(Math.PI * (z + L / 2) / fr));
    for (const p of row) { const s = p.s * a; pos.push(p.x + p.nx * s, p.y + p.ny * s, z); uv.push(p.u, (z + L / 2) / FR);
      const mud = Math.max(0, 1 - p.y / 0.5), sun = p.y > eave - 0.01 ? 0.08 * (p.y - eave) / (ridge - eave) : 0, k = (1 + sun) * (1 - 0.35 * mud);
      col.push(k, k * (1 - 0.04 * mud), k * (1 - 0.12 * mud)); } }
  const n = row.length;
  for (let j = 0; j < nz; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, e = c + 1; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// an end of it: the wall and the gable over it in one piece of the canvas, the doorway cut out of it when it's open;
// its seams upright, its hem muddy
function tentEnd(w, eave, ridge, open) {
  const ho = w * 0.28, pts = open ? [[-w / 2, 0], [-ho, 0], [-ho, eave - 0.05], [ho, eave - 0.05], [ho, 0], [w / 2, 0], [w / 2, eave], [0, ridge], [-w / 2, eave]]
    : [[-w / 2, 0], [w / 2, 0], [w / 2, eave], [0, ridge], [-w / 2, eave]];
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)))), p = g.attributes.position, uv = g.attributes.uv, col = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), mud = Math.max(0, 1 - y / 0.5), k = 1 - 0.35 * mud; uv.setXY(i, y, x / 1.5 + 0.5); col.push(k, k * (1 - 0.04 * mud), k * (1 - 0.12 * mud)); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
}
// a tent w wide (x) and d deep (z), its door (open) on the +z side when `open`; at x, z, turned ry (a quarter turn at most)
function tent(parent, x, z, ry, w, d, open, cloth) {
  const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const eave = 1.9, ridge = 3.1, T = 0.04;
  add(g, tentSheet(w, d, eave, ridge), tentCanvas(), 0, 0, 0);
  add(g, tentEnd(w, eave, ridge, false), tentCanvas(), 0, 0, -d / 2);
  add(g, tentEnd(w, eave, ridge, open), tentCanvas(), 0, 0, d / 2);
  if (open) {
    // the door's flaps rolled up over it
    const roll = new THREE.CylinderGeometry(0.09, 0.09, w * 0.56, 10); roll.rotateZ(Math.PI / 2); add(g, roll, cloth, 0, eave - 0.05, d / 2 + 0.06); }
  // its guy ropes and pegs
  const rope = new THREE.MeshStandardMaterial({ color: 0x8c8466, roughness: 1 }), rp = [];
  for (const sx of [-1, 1]) for (const k of [-0.35, 0.35]) { const a = new THREE.Vector3(sx * (w / 2 + 0.2), eave - 0.05, k * d), b = new THREE.Vector3(sx * (w / 2 + 1.5), 0.02, k * d * 1.1);
    const geo = new THREE.CylinderGeometry(0.008, 0.008, a.distanceTo(b), 4); geo.translate(0, a.distanceTo(b) / 2, 0); geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); geo.translate(a.x, a.y, a.z); rp.push(geo); }
  g.add(new THREE.Mesh(mergeGeometries(rp), rope));
  // walls to walk into (and to stop bullets, a little: canvas doesn't, but the crates inside do)
  const c = Math.cos(ry), sn = Math.sin(ry), W = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
  const wall = (lx, lz, hw, hd) => { const [wx, wz] = W(lx, lz); aabb(COLLIDE, wx, wz, hw, hd, y - 0.2, y + eave, ry, "wood"); aabb(BLOCK, wx, wz, hw, hd, y - 0.2, y + eave, ry, "wood"); };
  wall(0, -d / 2, w / 2, 0.08); wall(-w / 2, 0, 0.08, d / 2); wall(w / 2, 0, 0.08, d / 2);
  if (open) { wall(-(w / 2 - w * 0.11), d / 2, w * 0.11, 0.08); wall(w / 2 - w * 0.11, d / 2, w * 0.11, 0.08); } else wall(0, d / 2, w / 2, 0.08);
  return { g, W };
}
async function base(stat, place) {
  const B = BASE, M2 = hescoMats(), y0 = height(B.x, B.z);
  // the wall: baskets a metre and a bit square, two gaps
  const sideGeos = [], topGeos = [], wireGeos = [], S = 1.1, H = 1.45;
  // (two tiers, the upper set a little in on the lower as they're stacked: 2.9 m, over a man's head and a tank's gun
  //  out in the fields, so no one is shot over the wall in the base)
  const TIERS = 2;
  const basket = (x, z) => { const y = height(x, z) - 0.05;
    for (let k = 0; k < TIERS; k++) { const s = k ? S * 0.97 : S, yb = y + k * (H - 0.02);
      hescoCell(x, yb, z, s, H, k === 0, sideGeos, topGeos, wireGeos); }
    const top = y + TIERS * (H - 0.02) + 0.02;
    COLLIDE.push({ min: new THREE.Vector3(x - S / 2, y - 0.2, z - S / 2), max: new THREE.Vector3(x + S / 2, top, z + S / 2), kind: "dirt" });
    BLOCK.push({ min: new THREE.Vector3(x - S / 2, y - 0.2, z - S / 2), max: new THREE.Vector3(x + S / 2, top, z + S / 2), kind: "dirt" }); };
  const nx = Math.round(B.hw * 2 / S), nz = Math.round(B.hd * 2 / S);
  for (let i = 0; i <= nx; i++) { const x = B.x - B.hw + i * S;
    if (Math.abs(x - B.x) > 2.3) basket(x, B.z + B.hd);       // the north gate
    if (Math.abs(x - B.x) > 2.3) basket(x, B.z - B.hd); }     // (the south gate, into the motor pool)
  for (let i = 1; i < nz; i++) { const z = B.z - B.hd + i * S;
    if (Math.abs(z - B.z) > 2.3) basket(B.x - B.hw, z);        // (the west gate, into the helipads' yard)
    if (Math.abs(z - (B.z + 3)) > 2.6) basket(B.x + B.hw, z); }  // the east gate, onto the road
  // the perimeter round the yards: the west yard's north side (its gate opposite the big pad), the west side, the south,
  // and the south yard's east side (the vehicle gate onto the road)
  const run = (ax, az, bx, bz, gap) => { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / S);
    for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (gap && gap(x, z)) continue; basket(x, z); } };
  const C = CAMP;
  run(C.x0, C.z1, B.x - B.hw - S, C.z1, x => Math.abs(x - (B.x - 38)) < 5.5);
  run(C.x0, C.z0 + S, C.x0, C.z1 - S);
  run(C.x0, C.z0, C.x1, C.z0);
  run(C.x1, C.z0 + S, C.x1, B.z - B.hd - S, (x, z) => Math.abs(z - MOTOR.lot.z) < 5.5);
  for (const [geos, m] of [[sideGeos, M2.side], [topGeos, M2.top], [wireGeos, M2.wire]]) { const ms = new THREE.Mesh(mergeGeometries(geos), m); ms.castShadow = ms.receiveShadow = true; stat.add(ms); }
  // sandbags either side of the north gate, outside
  sandbags(stat, B.x - 3.6, B.z + B.hd + 1.4, 0, 2.6, 4); sandbags(stat, B.x + 3.6, B.z + B.hd + 1.4, 0, 2.6, 4);
  // the base's machine guns: a nest outside each north corner, an L of sandbags round a gun on its tripod, laid out
  // over the ground toward the village and its side (a man of the base on each; you can take one: drive.js)
  // (not when defending a town of ours: the base is in the town then, and no nests are dug there)
  B.mgs = [];
  for (const sx of DEFENDING ? [] : [-1, 1]) {
    const gx = B.x + sx * (B.hw - 1.6), gz = B.z + B.hd + 2.4;
    sandbags(stat, gx, gz + 1.3, 0, 3.6, 4); sandbags(stat, gx + sx * 1.9, gz + 0.1, Math.PI / 2, 2.8, 4);
    const gp = new THREE.Vector3(gx, 0, gz); gp.y = height(gx, gz);
    const yaw = sx * 0.35;   // (out over the corner: ahead, and the flank its side)
    B.mgs.push({ p: gp, yaw, gun: m2(gp, yaw), man: new THREE.Vector3(gx - Math.sin(yaw) * 0.95, 0, gz - Math.cos(yaw) * 0.95) });
  }
  // the tents (olive canvas, a little sun-faded)
  const cloth = new THREE.MeshStandardMaterial({ color: 0x5d5f47, roughness: 0.96, side: THREE.DoubleSide, normalMap: tex("brown_mud_02", "nor"), normalScale: new THREE.Vector2(0.25, 0.25) });
  const ax = B.x - 6, az = B.z - 4.5;
  const arm = tent(stat, ax, az, 0, 7, 5, true, cloth);
  tent(stat, B.x + 6.5, B.z - 5, 0, 6, 4.4, false, cloth);
  // the armoury's sign over its door, and the first-aid chest's
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: signTex("ARMOURY"), roughness: 0.8 })); sign.position.set(0, 2.35, 2.52); arm.g.add(sign);
  // inside: a table of weapons along the back, ammunition crates stacked either side, the first-aid chest
  const wood = pbr("weathered_planks");
  add(arm.g, new THREE.BoxGeometry(3.2, 0.06, 0.8), wood, 0, 0.82, -1.7); for (const sx of [-1.45, 1.45]) for (const sz of [-2.0, -1.4]) add(arm.g, new THREE.BoxGeometry(0.07, 0.8, 0.07), wood, sx, 0.4, sz);
  const [tx, tz] = arm.W(0, -1.7); ARMOURY.rack = { at: new THREE.Vector3(tx, height(tx, tz) + 0.86, tz), ry: 0 };
  aabb(COLLIDE, tx, tz, 1.6, 0.4, y0 - 0.2, y0 + 0.86, 0, "wood");
  for (const [lx, lz, r] of [[-2.7, -1.2, 0.1], [-2.7, -0.2, -0.05], [2.7, -1.3, 0.05]]) { const [x, z] = arm.W(lx, lz); await place("wooden_military_crate", x, z, Math.PI / 2 + r, 1, { box: [0.62, 0.26, 0.46] }); }
  for (const [lx, lz, r] of [[-2.6, -1.15, 0.3], [-2.75, -0.15, 1.2], [2.6, -0.45, 2]]) { const [x, z] = arm.W(lx, lz); const o = await place("ammo_box", x, z, r, 1, { dy: lx < 0 ? 0.52 : 0 }); void o; }
  { const [x, z] = arm.W(2.65, 0.6); const med = new THREE.Group(); med.position.set(x, height(x, z), z); stat.add(med);
    const white = new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.6 }), lid = new THREE.MeshStandardMaterial({ map: signTex("", "#d9d6cc", "#d9d6cc", 256, 256, true), roughness: 0.6 });
    add(med, new THREE.BoxGeometry(0.8, 0.5, 0.55), white, 0, 0.25, 0); const top = add(med, new THREE.PlaneGeometry(0.55, 0.55), lid, 0, 0.502, 0); top.rotation.x = -Math.PI / 2;
    const front = add(med, new THREE.PlaneGeometry(0.4, 0.4), lid, -0.401, 0.25, 0); front.rotation.y = -Math.PI / 2;
    aabb(COLLIDE, x, z, 0.4, 0.28, y0 - 0.2, y0 + 0.5, 0, "wood"); }
  { const [x, z] = arm.W(0, 0.2); ARMOURY.p.set(x, height(x, z), z); }
  // the yard: the truck, fuel cans, the generator humming by the quarters, a stack of crates
  await place("covered_car", B.x + 8, B.z + 5.5, Math.PI / 2 + 0.05, 1, { box: [0.95, 2.2, 1.4], kind: "metal", cover: 1.4 });
  for (const [dx, dz, r] of [[2.4, -8.6, 0.2], [2.9, -8.5, -0.2], [3.3, -8.7, 0.5]]) await place("metal_jerrycan_green", B.x + dx, B.z + dz, r);
  await place("utility_box_01", B.x + 10.5, B.z - 8.6, 0, 1, { box: [0.27, 0.22, 1.1], kind: "metal" });
  for (const [dx, dz] of [[-11.5, 8.5], [-10.6, 8.6]]) await place("barrel_03", B.x + dx, B.z + dz, rng() * 6, 1, { box: [0.32, 0.32, 0.93], kind: "metal" });
  await place("old_military_crate", B.x - 11, B.z - 8.5, 0.1, 1, { box: [0.9, 0.3, 0.3] });
  B.spawn = new THREE.Vector3(B.x, 0, B.z + 4);
  await camp(stat, place, cloth);
}

// ---- the camp's life: what a forward base has in its yards, built here (no models for it), merged with the rest
async function camp(stat, place, cloth) {
  const B = BASE, C = CAMP, y = (x, z) => height(x, z);
  const M = {
    wood: new THREE.MeshStandardMaterial({ color: 0x6b5a43, roughness: 0.92, map: tex("weathered_planks", "diff") }),
    steel: new THREE.MeshStandardMaterial({ color: 0x6f716c, roughness: 0.55, metalness: 0.6 }),
    olive: new THREE.MeshStandardMaterial({ color: 0x4b5139, roughness: 0.75, metalness: 0.15 }),
    tin: new THREE.MeshStandardMaterial({ color: 0x7b7d76, roughness: 0.6, metalness: 0.5, map: corrugated() }),
    box: new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 0.7, metalness: 0.3, map: corrugated(true) }),
    boxR: new THREE.MeshStandardMaterial({ color: 0x7a4b35, roughness: 0.7, metalness: 0.3, map: corrugated(true) }),
    green: new THREE.MeshStandardMaterial({ color: 0x34452f, roughness: 0.7 }),
    black: new THREE.MeshStandardMaterial({ color: 0x23241f, roughness: 0.8 }),
    lamp: new THREE.MeshStandardMaterial({ name: "camplamp", color: 0xfff4d8, emissive: 0xfff0cc, emissiveIntensity: 0.6, roughness: 0.3 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb6372a, roughness: 0.6 }), white: new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.6 }),
  };
  const solid = (x, z, hw, hd, h, ry = 0, kind = "metal") => { const y0 = y(x, z); aabb(COLLIDE, x, z, hw, hd, y0 - 0.2, y0 + h, ry, kind); aabb(BLOCK, x, z, hw, hd, y0 - 0.2, y0 + h * 0.95, ry, kind); };
  const grp = (x, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y(x, z), z); g.rotation.y = ry; stat.add(g); return g; };

  // guard towers at the perimeter's corners: four timber legs braced, a plank floor at 3.4 m, sandbags round it, a tin roof
  const tower = (x, z, ry) => { const g = grp(x, z, ry), h = 3.4;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(g, new THREE.BoxGeometry(0.2, h + 2.3, 0.2), M.wood, sx * 1.15, (h + 2.3) / 2, sz * 1.15);
    for (const sz of [-1, 1]) { const b = add(g, new THREE.BoxGeometry(0.08, 3.3, 0.12), M.wood, 0, h / 2, sz * 1.15); b.rotation.z = 0.6; }
    for (const sx of [-1, 1]) { const b = add(g, new THREE.BoxGeometry(0.12, 3.3, 0.08), M.wood, sx * 1.15, h / 2, 0); b.rotation.x = 0.6; }
    add(g, new THREE.BoxGeometry(2.7, 0.12, 2.7), M.wood, 0, h, 0);
    const roof = add(g, new THREE.BoxGeometry(3.0, 0.05, 3.0), M.tin, 0, h + 2.3, 0); roof.rotation.x = 0.08;
    // (the ladder up its back)
    for (const sx of [-0.25, 0.25]) add(g, new THREE.BoxGeometry(0.06, h, 0.06), M.wood, sx, h / 2, -1.45);
    for (let r = 0.3; r < h; r += 0.35) add(g, new THREE.BoxGeometry(0.5, 0.04, 0.05), M.wood, 0, r, -1.45);
    const [wx, wz] = [x, z]; sandbagsAt(g, 1.2); solid(wx, wz, 1.3, 1.3, 0.8, ry, "wood");
    // (a floodlight on its rail)
    add(g, new THREE.BoxGeometry(0.34, 0.26, 0.2), M.black, 0.9, h + 1.75, 1.25); add(g, new THREE.PlaneGeometry(0.28, 0.2), M.lamp, 0.9, h + 1.75, 1.36);
  };
  // (the tower's sandbag breastwork: a ring of bags round its floor, a metre high, built as a group of its own)
  function sandbagsAt(g, r) { const sb = new THREE.Group(); sb.position.y = 3.46; g.add(sb);
    for (const [lx, lz, a] of [[0, r, 0], [0, -r, 0], [r, 0, Math.PI / 2], [-r, 0, Math.PI / 2]]) { const s1 = new THREE.Group(); sandbags(s1, 0, 0, 0, 2.4, 3, false); s1.position.set(lx, -y(0, 0), lz); s1.rotation.y = a; sb.add(s1); } }
  tower(C.x0 + 2.4, C.z1 - 2.4, Math.PI * 0.75); tower(C.x0 + 2.4, C.z0 + 2.4, Math.PI * 0.25); tower(C.x1 - 2.4, C.z0 + 2.4, -Math.PI * 0.25);
  tower(C.x1 - 2.4, C.z1 - 2.4, -Math.PI * 0.75);

  // the west yard: tents in a row along the west wall (quarters, the aid station, stores), their doors to the pads
  const tents = [[C.x0 + 7.5, B.z - 2, 6, 4.4, false], [C.x0 + 7.5, B.z - 15, 6, 4.4, false], [C.x0 + 7.5, B.z - 28, 7, 5, true], [C.x0 + 7.5, B.z - 40, 6, 4.4, false]];
  for (const [x, z, w, d, open] of tents) { tent(stat, x, z, Math.PI / 2, w, d, open, cloth); }
  { const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: signTex("AID STATION", "#d9d6cc", "#20241c", 512, 128, true), roughness: 0.8 }));
    sg.position.set(C.x0 + 7.5 + 2.53, y(C.x0 + 10, B.z - 28) + 2.35, B.z - 28); sg.rotation.y = Math.PI / 2; stat.add(sg); }
  // (stretchers and a crate outside the aid station)
  for (const dz of [-1.2, 1.2]) { const g = grp(C.x0 + 12.2, B.z - 28 + dz, Math.PI / 2); add(g, new THREE.BoxGeometry(0.6, 0.05, 2.0), M.olive, 0, 0.32, 0); for (const sx of [-0.27, 0.27]) for (const sz of [-0.85, 0.85]) add(g, new THREE.BoxGeometry(0.04, 0.32, 0.04), M.steel, sx, 0.16, sz); }
  // the generators, the fuel bladder and its berm, the water tank
  // (a tactical generator: its skid, the enclosure and its lid, louvres along the engine end, the panel door, the
  // exhaust stack with its rain cap, the lifting eye, and the cable away over the ground)
  const gen = (x, z, ry) => { const g = grp(x, z, ry);
    add(g, new THREE.BoxGeometry(2.3, 0.12, 1.2), M.black, 0, 0.06, 0); for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(2.4, 0.1, 0.08), M.steel, 0, 0.05, s * 0.56);
    add(g, new THREE.BoxGeometry(2.2, 1.18, 1.1), M.olive, 0, 0.71, 0); add(g, new THREE.BoxGeometry(2.26, 0.06, 1.16), M.olive, 0, 1.33, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const sl = add(g, new THREE.BoxGeometry(0.62, 0.035, 0.03), M.black, 0.55, 0.45 + i * 0.09, s * 0.56); sl.rotation.x = s * 0.5; }
    add(g, new THREE.BoxGeometry(0.62, 0.66, 0.012), M.black, 0.55, 0.72, 0.553); add(g, new THREE.BoxGeometry(0.62, 0.66, 0.012), M.black, 0.55, 0.72, -0.553);
    add(g, new THREE.BoxGeometry(0.7, 0.7, 0.02), M.olive, -0.55, 0.78, 0.56); add(g, new THREE.BoxGeometry(0.36, 0.22, 0.012), M.black, -0.55, 0.9, 0.572);
    for (const dx of [-0.8, -0.3]) add(g, new THREE.BoxGeometry(0.05, 0.12, 0.03), M.steel, -0.55 + (dx + 0.55) * 0.9, 0.78, 0.575);
    add(g, new THREE.CylinderGeometry(0.055, 0.055, 0.55, 10), M.black, 0.85, 1.6, 0.25); add(g, new THREE.CylinderGeometry(0.11, 0.11, 0.015, 10), M.steel, 0.85, 1.9, 0.25).rotation.z = 0.35;
    add(g, new THREE.TorusGeometry(0.08, 0.015, 4, 10), M.steel, 0, 1.43, 0);
    { const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.1, 0.5, 0.3), new THREE.Vector3(-1.35, 0.08, 0.5), new THREE.Vector3(-2.3, 0.03, 0.9), new THREE.Vector3(-3.6, 0.03, 0.7), new THREE.Vector3(-5, 0.03, 1.4)]);
      add(g, new THREE.TubeGeometry(cab, 24, 0.025, 5, false), M.black, 0, 0, 0); }
    solid(x, z, 1.1, 0.55, 1.4, ry); };
  gen(C.x0 + 17, C.z0 + 4, 0); gen(B.x - 10.5, B.z - 15, 0);
  { const x = C.x0 + 25, z = C.z0 + 5, g = grp(x, z); { // (a fuel bladder: a pillow of rubberised fabric, flat-sided and full, its seam round the middle; a fill valve
      // on top and the hose off one end to its pump)
      const bg = new THREE.SphereGeometry(1, 64, 24), bp = bg.attributes.position, sg = v => Math.sign(v) * Math.pow(Math.abs(v), 0.28);
      for (let i = 0; i < bp.count; i++) { const px = bp.getX(i), py = bp.getY(i), pz = bp.getZ(i); const top = py > 0, flat = Math.pow(1 - Math.min(1, Math.abs(py)), 0.5);
        bp.setXYZ(i, sg(px) * 4.0 * (0.94 + 0.06 * flat), top ? Math.pow(py, 0.6) * 0.72 * (1 - 0.08 * Math.cos(px * 6) * Math.cos(pz * 5)) : py * 0.04, sg(pz) * 2.25 * (0.94 + 0.06 * flat)); }
      bg.computeVertexNormals(); const rub = new THREE.MeshStandardMaterial({ color: 0x262823, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.8 });
      add(g, bg, rub, 0, 0.05, 0); add(g, new THREE.BoxGeometry(8.1, 0.03, 4.6), rub, 0, 0.07, 0);
      add(g, new THREE.CylinderGeometry(0.16, 0.2, 0.08, 14), M.steel, -1.2, 0.8, 0.3); add(g, new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), M.steel, -1.2, 0.9, 0.3);
      add(g, new THREE.CylinderGeometry(0.1, 0.1, 0.25, 12), M.steel, 4.05, 0.25, 0.6).rotation.z = Math.PI / 2;
      const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(4.15, 0.25, 0.6), new THREE.Vector3(4.6, 0.08, 0.9), new THREE.Vector3(4.8, 0.08, 2.0), new THREE.Vector3(4.7, 0.9, 2.95), new THREE.Vector3(4.5, 0.1, 4.0), new THREE.Vector3(5.6, 0.07, 4.6)]);
      add(g, new THREE.TubeGeometry(hose, 40, 0.05, 6, false), rub, 0, 0, 0); }
    sandbags(stat, x, z + 3.4, 0, 9.4, 2); sandbags(stat, x, z - 3.4, 0, 9.4, 2); sandbags(stat, x + 5, z, Math.PI / 2, 6.2, 2); sandbags(stat, x - 5, z, Math.PI / 2, 6.2, 2); solid(x, z, 4.4, 2.6, 0.8); }
  { const x = C.x0 + 33, z = C.z0 + 4.5, g = grp(x, z); // (a moulded water tank, ribbed round, its shoulder rounding to the lid, a tap at the foot, on a steel stand)
    { const pts = [[0, 0], [1.25, 0], [1.38, 0.08]]; for (let i = 0; i <= 40; i++) { const t = i / 40, yy = 0.12 + t * 1.75; pts.push([1.4 + 0.035 * Math.pow(Math.sin(t * Math.PI * 6), 2), yy]); }
      for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push([0.42 + 0.98 * Math.cos(a), 1.87 + 0.42 * Math.sin(a)]); }
      pts.push([0.36, 2.29], [0.36, 2.37], [0.4, 2.37], [0.4, 2.42], [0, 2.44]);
      const poly = new THREE.MeshStandardMaterial({ color: 0x2f3f2a, roughness: 0.55, metalness: 0.02, envMapIntensity: 0.9 });
      add(g, new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(r, yy)), 40), poly, 0, 0.5, 0);
      add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), M.steel, 1.47, 0.68, 0).rotation.z = Math.PI / 2; add(g, new THREE.BoxGeometry(0.05, 0.1, 0.03), M.red, 1.56, 0.75, 0); }
    for (let a = 0; a < 4; a++) add(g, new THREE.BoxGeometry(0.1, 0.5, 0.1), M.steel, Math.cos(a * 1.57 + 0.785) * 1.1, 0.25, Math.sin(a * 1.57 + 0.785) * 1.1);
    add(g, new THREE.BoxGeometry(2.3, 0.08, 0.1), M.steel, 0, 0.47, 0.75); add(g, new THREE.BoxGeometry(2.3, 0.08, 0.1), M.steel, 0, 0.47, -0.75); for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.1, 0.08, 1.6), M.steel, s * 0.78, 0.47, 0); solid(x, z, 1.4, 1.4, 2.7); }

  // the south yard: two ISO containers against the south wall, the porta-johns, a camouflage net over the Humvee bays
  // (a twenty-foot container: its ribbed sides, the frame's rails and its corner castings, the doors at one end with their
  // four locking bars, handles and the hinges down the side; the other end plain)
  const container = (x, z, ry, red) => { const g = grp(x, z, ry), body = red ? M.boxR : M.box, fr = TRIM.cframe || (TRIM.cframe = new THREE.MeshStandardMaterial({ color: 0x3b3f36, roughness: 0.6, metalness: 0.4 }));
    add(g, new THREE.BoxGeometry(5.9, 2.44, 2.3), body, 0, 1.3, 0);
    for (const sy of [0.08, 2.52]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(6.06, 0.16, 0.08), fr, 0, sy, sz * 1.18);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { add(g, new THREE.BoxGeometry(0.16, 2.59, 0.16), fr, sx * 2.95, 1.3, sz * 1.14); for (const sy of [0.09, 2.5]) add(g, new THREE.BoxGeometry(0.18, 0.18, 0.18), M.black, sx * 2.95, sy, sz * 1.14); }
    for (const sy of [0.08, 2.52]) for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, 0.16, 2.44), fr, sx * 3.0, sy, 0);
    add(g, new THREE.BoxGeometry(0.03, 2.3, 2.12), body, 3.02, 1.3, 0); add(g, new THREE.BoxGeometry(0.03, 2.3, 2.12), fr, -3.0, 1.3, 0);
    add(g, new THREE.BoxGeometry(0.035, 2.3, 0.02), M.black, 3.04, 1.3, 0);
    for (const bz of [-0.78, -0.3, 0.3, 0.78]) { add(g, new THREE.CylinderGeometry(0.022, 0.022, 2.3, 6), M.steel, 3.07, 1.3, bz); add(g, new THREE.BoxGeometry(0.05, 0.05, 0.22), M.steel, 3.1, 1.15, bz + (bz < 0 ? 0.1 : -0.1)); }
    for (const sz of [-1, 1]) for (const hy of [0.45, 1.3, 2.15]) add(g, new THREE.BoxGeometry(0.06, 0.12, 0.05), fr, 3.05, hy, sz * 1.04);
    solid(x, z, 3.03, 1.22, 2.6, ry); COVER.push({ p: new THREE.Vector3(x, 0, z + 2.0), low: false }); };
  container(B.x - 8, C.z0 + 2.6, 0, false); container(B.x - 1.2, C.z0 + 2.6, 0, true); container(C.x1 - 4, C.z0 + 6.5, Math.PI / 2, false);
  for (let i = 0; i < 3; i++) { const x = B.x - 12.4, z = B.z - 19.5 - i * 1.4, g = grp(x, z, Math.PI / 2); add(g, new THREE.BoxGeometry(1.15, 0.1, 1.15), M.green, 0, 0.05, 0); add(g, new THREE.BoxGeometry(1.1, 2.12, 1.1), M.green, 0, 1.16, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 2.2, 0.06), M.green, sx * 0.56, 1.15, sz * 0.56);
      { const roof = new THREE.SphereGeometry(0.8, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2); roof.scale(1, 0.22, 1); const r = add(g, roof, M.white, 0, 2.22, 0); r.scale.set(0.98, 1, 0.98); r.rotation.y = Math.PI / 4; }
      add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), M.black, -0.38, 2.4, -0.38);
      add(g, new THREE.BoxGeometry(0.72, 1.92, 0.03), M.green, 0, 1.1, 0.565); add(g, new THREE.BoxGeometry(0.76, 0.04, 0.04), M.black, 0, 2.08, 0.57);
      add(g, new THREE.BoxGeometry(0.1, 0.04, 0.02), M.red, 0.22, 1.25, 0.585); add(g, new THREE.BoxGeometry(0.03, 0.16, 0.03), M.steel, -0.28, 1.1, 0.59);
      for (let k = 0; k < 4; k++) add(g, new THREE.BoxGeometry(0.4, 0.02, 0.01), M.black, 0, 1.85 + k * 0.04, 0.582); solid(x, z, 0.58, 0.58, 2.3, 0, "wood"); }
  if (MOTOR.tank) { const x0 = B.x + 0.5, x1 = B.x + 12.5, z0 = MOTOR.lot.z - 7.5, z1 = MOTOR.lot.z + 7.5, hN = 3.7;
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { const g = grp(px, pz); add(g, new THREE.CylinderGeometry(0.05, 0.06, hN, 8), M.steel, 0, hN / 2, 0); }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 1.4, z1 - z0 + 1.4, 12, 12), new THREE.MeshStandardMaterial({ map: camoNet(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }));
    const pa = net.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const u = pa.getX(i) / ((x1 - x0) / 2 + 0.7), v = pa.getY(i) / ((z1 - z0) / 2 + 0.7); pa.setZ(i, -(1 - u * u) * (1 - v * v) * 0.35 + (Math.abs(u) > 0.92 || Math.abs(v) > 0.92 ? -0.5 : 0)); }
    net.geometry.computeVertexNormals(); net.rotation.x = -Math.PI / 2; net.position.set((x0 + x1) / 2, y(B.x + 6, MOTOR.lot.z) + hN, (z0 + z1) / 2); net.castShadow = true; stat.add(net); }

  // the keep: the flag by the north gate, the radio mast and its guys by the quarters
  { const x = B.x - 4.2, z = B.z + 8.4, g = grp(x, z); add(g, new THREE.CylinderGeometry(0.04, 0.06, 8, 8), M.steel, 0, 4, 0);
    const fc = flagCanvas(NAT.flag, "cloth", 256, 170), ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0, 8, 4), new THREE.MeshStandardMaterial({ map: ft, side: THREE.DoubleSide, roughness: 0.9 }));
    const fp = fl.geometry.attributes.position; for (let i = 0; i < fp.count; i++) { const u = fp.getX(i) + 0.75; fp.setZ(i, Math.sin(u * 4.2) * 0.12 * u); fp.setY(i, fp.getY(i) - u * u * 0.12); }
    fl.geometry.computeVertexNormals(); fl.position.set(0.77, 7.4, 0); g.add(fl); solid(x, z, 0.1, 0.1, 8, 0, "metal"); }
  { const x = B.x + 12.3, z = B.z - 2.5, g = grp(x, z), h = 13;
    for (const [sx, sz] of [[-1, -1], [1, -1], [0, 1]]) add(g, new THREE.CylinderGeometry(0.03, 0.03, h, 6), M.steel, sx * 0.22, h / 2, sz * 0.22);
    for (let k = 0.6; k < h; k += 0.9) add(g, new THREE.TorusGeometry(0.25, 0.012, 4, 3), M.steel, 0, k, 0).rotation.x = Math.PI / 2;
    for (const a of [0.4, 2.5]) add(g, new THREE.CylinderGeometry(0.012, 0.012, 3.2, 4), M.black, Math.cos(a) * 0.25, h + 1.5, Math.sin(a) * 0.25);
    add(g, new THREE.BoxGeometry(0.5, 0.12, 0.5), M.steel, 0, h - 0.6, 0);
    // (its guy wires, down to pegs in the yard)
    const gw = []; for (const a of [0.9, 3.0, 5.1]) { const top = new THREE.Vector3(0, h * 0.82, 0), foot = new THREE.Vector3(Math.cos(a) * 1.9, 0.02, Math.sin(a) * 1.9);
      const geo = new THREE.CylinderGeometry(0.006, 0.006, top.distanceTo(foot), 3); geo.translate(0, top.distanceTo(foot) / 2, 0);
      geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize())); geo.translate(foot.x, foot.y, foot.z); gw.push(geo); }
    g.add(new THREE.Mesh(mergeGeometries(gw), M.black)); solid(x, z, 0.3, 0.3, h, 0, "metal"); }

  // the gates: a barrier arm on a post, raised; concrete blocks either side
  const boom = (x, z, ry) => { const g = grp(x, z, ry); add(g, new THREE.BoxGeometry(0.3, 1.1, 0.3), M.steel, 0, 0.55, 0);
    const arm = new THREE.Group(); arm.position.set(0, 1.05, 0); arm.rotation.z = 1.25; g.add(arm);
    for (let i = 0; i < 8; i++) add(arm, new THREE.BoxGeometry(0.6, 0.1, 0.1), i % 2 ? M.white : M.red, 0.3 + i * 0.6, 0, 0); };
  boom(B.x - 38 - 5.8, C.z1, 0); boom(C.x1, MOTOR.lot.z + 5.8, -Math.PI / 2);
  for (const [x, z, r] of [[B.x - 38 - 7.3, C.z1 + 1.6, 0], [B.x - 38 + 7.3, C.z1 + 1.6, 0], [C.x1 + 1.6, MOTOR.lot.z - 7.3, Math.PI / 2], [C.x1 + 1.6, MOTOR.lot.z + 7.3, Math.PI / 2]])
    await place("concrete_road_barrier", x, z, r, 1.35, { box: [0.8, 0.3, 0.85], kind: "wall", cover: -0.9 });

  // floodlight poles over the yards
  for (const [x, z] of [[B.x - 24, B.z - 18], [B.x - 52, B.z + 4], [B.x + 9, MOTOR.lot.z - 12]]) { const g = grp(x, z), h = 7;
    add(g, new THREE.CylinderGeometry(0.07, 0.1, h, 8), M.steel, 0, h / 2, 0);
    for (const a of [0, Math.PI]) { const l = add(g, new THREE.BoxGeometry(0.42, 0.3, 0.2), M.black, Math.sin(a) * 0.3, h - 0.1, Math.cos(a) * 0.3, a); add(g, new THREE.PlaneGeometry(0.34, 0.22), M.lamp, Math.sin(a) * 0.41, h - 0.1, Math.cos(a) * 0.41, a); void l;
      if (!DEFENDING) lightPool(x + Math.sin(a) * 5, z + Math.cos(a) * 5, 11, "poolB"); }
    solid(x, z, 0.12, 0.12, h, 0, "metal"); }
  // (and odds and ends: pallets of water, crates, a wheelbarrow of sand, coils of wire by the walls)
  for (const [x, z, r] of [[C.x0 + 14, B.z - 6, 0.2], [C.x0 + 14, B.z - 34, -0.3], [B.x - 6, C.z0 + 6.2, 0.1], [B.x + 8, B.z - 15, 0.5]]) await place("wooden_military_crate", x, z, r, 1, { box: [0.62, 0.26, 0.46] });
  // (a pallet of bottled water: the pallet's boards and blocks, cases of bottles in their shrink-wrap, three layers, the
  // top one short a few cases where somebody's been at it)
  const wm = waterMats();
  for (const [x, z] of [[C.x0 + 13.5, B.z - 20], [B.x + 3.5, C.z0 + 6]]) { const g = grp(x, z, rng() * 3);
    for (const k of [-0.45, 0, 0.45]) add(g, new THREE.BoxGeometry(1.2, 0.09, 0.1), M.wood, 0, 0.045, k);
    for (let i = 0; i < 7; i++) add(g, new THREE.BoxGeometry(0.12, 0.022, 1.0), M.wood, -0.54 + i * 0.18, 0.1, 0);
    const take = Math.floor(rng() * 4);
    for (let L = 0; L < 3; L++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (L === 2 && i * 3 + j < take) continue;
      add(g, new THREE.BoxGeometry(0.385, 0.25, 0.32), wm.side, -0.39 + i * 0.39, 0.236 + L * 0.252, -0.33 + j * 0.33);
      if (L === 2 || (L === 1 && i * 3 + j < take)) { const tp = new THREE.PlaneGeometry(0.38, 0.315); tp.rotateX(-Math.PI / 2); add(g, tp, wm.top, -0.39 + i * 0.39, 0.363 + L * 0.252, -0.33 + j * 0.33); } }
    solid(x, z, 0.6, 0.5, 0.9, 0, "wood"); }
  // the razor wire along the walls: one coil, stretched out, its loops leaning back and forth over each other the way a
  // concertina opens, on angle-iron pickets, the ground under it followed
  const wire = new THREE.MeshStandardMaterial({ color: 0x8b8e89, roughness: 0.35, metalness: 0.85 });
  const coil = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, r = 0.42, pitch = 0.26, turns = Math.floor(L / pitch);
    const cv = new THREE.Curve(); cv.getPoint = (t, o = new THREE.Vector3()) => { const th = t * turns * Math.PI * 2, k = Math.floor(t * turns), rr = r * (1 + 0.05 * Math.sin(k * 2.3));
      const s = t * L + 0.16 * Math.sin(th), px = ax + ux * s - uz * rr * Math.cos(th), pz = az + uz * s + ux * rr * Math.cos(th); return o.set(px, y(px, pz) + rr + rr * Math.sin(th) + 0.02, pz); };
    const tg = new THREE.TubeGeometry(cv, turns * 16, 0.011, 3, false); tg.userData.whole = true; stat.add(new THREE.Mesh(tg, wire));
    for (let s = 1.6; s < L - 1; s += 3.2) { const px = ax + ux * s, pz = az + uz * s; add(stat, new THREE.BoxGeometry(0.04, 1.05, 0.04), M.steel, px, y(px, pz) + 0.5, pz, Math.atan2(ux, uz) + 0.785); } };
  coil(C.x0 + 1, C.z0 - 1.4, C.x1 - 1, C.z0 - 1.4);
  coil(C.x0 - 1.4, C.z0 + 1, C.x0 - 1.4, C.z1 - 1);
}
// a case of bottled water through its shrink-wrap: the sides show the bottles' blue labels and their shoulders, the top
// their caps in rows, the plastic's shine left to the material
function waterMats() {
  if (TRIM.water) return TRIM.water;
  const side = document.createElement("canvas"); side.width = 128; side.height = 64; let c = side.getContext("2d");
  c.fillStyle = "#c9d4d6"; c.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 4; i++) { const x0 = i * 32 + 2; c.fillStyle = "#e4ecee"; c.fillRect(x0, 4, 28, 60); c.fillStyle = "#2a64a8"; c.fillRect(x0, 26, 28, 16); c.fillStyle = "#f0f4f6"; c.fillRect(x0 + 6, 31, 16, 3);
    c.fillStyle = "rgba(255,255,255,.55)"; c.fillRect(x0 + 4, 6, 3, 56); c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(x0 + 26, 4, 2, 60); }
  const top = document.createElement("canvas"); top.width = 128; top.height = 128; c = top.getContext("2d");
  c.fillStyle = "#c2cdd0"; c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const cx = 16 + i * 32, cy = 22 + j * 42; c.fillStyle = "#dfe8ea"; c.beginPath(); c.arc(cx, cy, 14, 0, 7); c.fill(); c.fillStyle = "#1f4f8a"; c.beginPath(); c.arc(cx, cy, 6, 0, 7); c.fill(); }
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.4 }); };
  const s = mk(side), t = mk(top);
  return TRIM.water = { side: s, top: t };
}
// a sheet of corrugated metal, for roofs and the containers' sides (`ribs` closer and taller for a container)
function corrugated(ribs) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const c = cv.getContext("2d"), n = ribs ? 40 : 24;
  for (let i = 0; i < 256; i++) { const v = 0.5 + 0.5 * Math.sin(i / 256 * n * Math.PI * 2); c.fillStyle = `rgb(${150 + v * 90},${150 + v * 90},${150 + v * 90})`; c.fillRect(i, 0, 1, 64); }
  for (let k = 0; k < 120; k++) { c.fillStyle = `rgba(${90 + Math.random() * 40},${50 + Math.random() * 30},20,${Math.random() * 0.25})`; c.fillRect(Math.random() * 256, Math.random() * 64, 2 + Math.random() * 12, 1 + Math.random() * 6); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(ribs ? 3 : 2, 1); t.anisotropy = 8; return t;
}
// a camouflage net: knotted mesh with burlap strips tied through it in browns and olive, holes between
function camoNet() {
  const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  const cols = ["#4d5236", "#5e5a3c", "#3c4430", "#6b6145", "#453d2c"];
  for (let i = 0; i < 1400; i++) { c.fillStyle = cols[(Math.random() * cols.length) | 0]; c.save(); c.translate(Math.random() * S, Math.random() * S); c.rotate(Math.random() * 6.3);
    c.beginPath(); c.ellipse(0, 0, 6 + Math.random() * 16, 3 + Math.random() * 6, 0, 0, 7); c.fill(); c.restore(); }
  c.strokeStyle = "#2f3326"; c.lineWidth = 2; for (let i = 0; i <= S; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + S * 0.1, S); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(S, i + S * 0.1); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t;
}

// all the static village merged by material (a handful of draws for the whole village; cut into squares as well, so
// the ones off the screen could be left out, it was slower: the village has dozens of materials, each square a draw)
// (its corners shared, not drawn three to a triangle; the scanned props, made for close-ups in films, with a quarter of
// their triangles, none of it more than a centimetre out; the sandbags apart, in squares, plainer ones further off: lodWorld)
const LOD = { bags: [], trees: [], near: [] }, SQ = 36;
const THIN = new Map();
function thinned(g) {
  if (THIN.has(g)) return THIN.get(g); let out = g; const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
  if (THIN.ok && tris > 1500 && g.index && !g.userData.whole) try { const P = g.attributes.position, A = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { A[i * 3] = P.getX(i); A[i * 3 + 1] = P.getY(i); A[i * 3 + 2] = P.getZ(i); }
    if (!g.boundingSphere) g.computeBoundingSphere(); const [I] = MeshoptSimplifier.simplify(Uint32Array.from(g.index.array), A, 3, Math.floor(g.index.count * (GFX.low ? 0.15 : 0.28) / 3) * 3, 0.006);
    out = new THREE.BufferGeometry(); for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); out.setIndex(new THREE.BufferAttribute(I, 1)); } catch (e) { console.warn("a prop that wouldn't thin", e); }
  THIN.set(g, out); return out;
}
// the points a set of triangles uses, and no others
function compact(g) {
  const I = g.index.array, n = g.attributes.position.count, map = new Int32Array(n).fill(-1), J = new Uint32Array(I.length); let c = 0; for (let i = 0; i < I.length; i++) { const v = I[i]; if (map[v] < 0) map[v] = c++; J[i] = map[v]; }
  if (c === n) return g; const out = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, b = new Float32Array(c * s); for (let v = 0; v < n; v++) if (map[v] >= 0) for (let q = 0; q < s; q++) b[map[v] * s + q] = a.getComponent(v, q); out.setAttribute(k, new THREE.BufferAttribute(b, s)); }
  out.setIndex(new THREE.BufferAttribute(J, 1)); return out;
}
async function mergeStatic(stat, scene) {
  try { await MeshoptSimplifier.ready; THIN.ok = true; } catch {}
  stat.updateMatrixWorld(true);
  const by = new Map(), bags = new Map();
  stat.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.plain) { const a = o.geometry.applyMatrix4(o.matrixWorld), b = o.userData.plain.applyMatrix4(o.matrixWorld); a.computeBoundingSphere(); const c = a.boundingSphere.center, k = Math.floor(c.x / SQ) + ":" + Math.floor(c.z / SQ);
      if (!bags.has(k)) bags.set(k, [[], [], o.material]); bags.get(k)[0].push(a); bags.get(k)[1].push(b); return; }
    let g = thinned(o.geometry); g = g.index ? compact(g === o.geometry ? g.clone() : g) : g.clone();
    // (colours kept where the material uses them, as the sandbags' do; every other extra dropped, so all merge)
    const keep = o.material.vertexColors ? ["position", "normal", "uv", "color"] : ["position", "normal", "uv"];
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); else if (!(g.attributes[k].array instanceof Float32Array) || g.attributes[k].isInterleavedBufferAttribute) { const a = g.attributes[k], s = a.itemSize, b = new Float32Array(a.count * s); for (let i = 0; i < a.count; i++) for (let q = 0; q < s; q++) b[i * s + q] = a.getComponent(i, q); g.setAttribute(k, new THREE.BufferAttribute(b, s)); }
    if (!g.index) { const n = g.attributes.position.count, I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); }
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g = g.clone(); g.applyMatrix4(o.matrixWorld); g.morphAttributes = {}; g.clearGroups();
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g);
  });
  const put = (geo, m) => { geo.setAttribute("uv1", geo.attributes.uv); const ms = new THREE.Mesh(geo, m); ms.castShadow = ms.receiveShadow = true; ms.name = "village"; scene.add(ms); return ms; };
  for (const [m, geos] of by) { const merged = mergeGeometries(geos); if (merged) put(merged, m); else console.warn("village: a material that wouldn't merge", m.name); }
  for (const [near, plain, m] of bags.values()) { const a = mergeGeometries(near), b = mergeGeometries(plain); a.setAttribute("uv1", a.attributes.uv); a.computeBoundingSphere(); const ms = put(b, m); LOD.bags.push({ ms, near: a, plain: b, c: a.boundingSphere.center, r: a.boundingSphere.radius, on: false }); }
  THIN.clear();
}
// what's drawn of the world from where the camera is: asked every few frames (battle.js)
export const onlyNear = (o, at, d) => LOD.near.push({ o, at, d });   // (a thing only worth drawing from within d metres)
export function lodWorld(cam) {
  const p = cam.position, z = Math.max(1, 50 / cam.fov), K = GFX.low ? 0.6 : 1;   // (through a scope, as if that much nearer)
  for (const b of LOD.bags) { const d = (Math.hypot(b.c.x - p.x, b.c.z - p.z) - b.r) / z, on = d < (b.on ? 26 : 22) * K; if (on !== b.on) { b.on = on; b.ms.geometry = on ? b.near : b.plain; } }
  for (const t of LOD.trees) { const d = Math.hypot(t.x - p.x, t.z - p.z) / z, on = d < (t.on ? 92 : 84) * K; if (on !== t.on) { t.on = on; for (const m of t.near) m.visible = on; for (const m of t.far) m.visible = !on; } }
  for (const n of LOD.near) n.o.visible = n.at.distanceTo(p) / z < n.d;
}

// ---------------------------------------------------------------------------------------------------- instances
// a set of instances (grass, bushes, trees) put in the scene whole: cut into squares the renderer could leave out
// off-screen, it was slower (each square a draw of its own, and the sun's shadow box takes most of them anyway); on the
// Performance setting a share of the grass and bushes is left out instead (GFX.thin; never the trees, whose crowns
// and trunks are sets of their own)
function addTiled(scene, im, thin = false) {
  const keep = GFX.thin; if (thin && keep < 1 && im.count > 200) im.count = Math.max(1, Math.round(im.count * keep));
  im.frustumCulled = false; scene.add(im);
}

// ---------------------------------------------------------------------------------------------------- trees
// the Poly Haven trees and shrubs, as instances; far off, a belt of plain low trees to close the horizon
async function instanced(scene, id, mats, { shadow = true } = {}) {
  const src = await prop(id); src.updateMatrixWorld(true);
  src.traverse(o => { if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
    if (o.material.map) o.material.map.anisotropy = 4;
    mats.forEach((m, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld)));
    im.castShadow = shadow; im.receiveShadow = true; addTiled(scene, im); });
}
const blocked = (x, z, r) => !!houseAt({ x, z }) || COLLIDE.some(b => x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) || Math.abs(x - roadX(z)) < 5 || laneD(x, z) < 0.6;
// a painted canvas as a texture whose clear pixels carry the paint's colour (mipmaps of straight canvas alpha go black
// at the edges: the grass and leaves had dark fringes, black at a distance)
function bled(cv, fill) {
  const c = cv.getContext("2d"), d = c.getImageData(0, 0, cv.width, cv.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 8) { px[i] = fill[0]; px[i + 1] = fill[1]; px[i + 2] = fill[2]; px[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(px.buffer.slice(0)), cv.width, cv.height, THREE.RGBAFormat);
  t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// (two-sided cards keep the normal they were given on both sides: three turns it round on the back, and the back of
//  every grass card and leaf went dark)
const noFlip = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal = normalize( vNormal );"); };
// ---- trees made here: a bent trunk, branches out of its upper half, and clusters of leaf cards at their ends (lit as a
// round crown, not as flat cards), in late-autumn olive and yellow; three shapes of tree and two of bush, instanced
function leafTexture() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c = cv.getContext("2d");
  const cols = ["#6b7038", "#7d7a3a", "#8f8540", "#5d6532", "#a08a3c", "#74692f", "#55602e"];
  for (let i = 0; i < 260; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 112, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    c.save(); c.translate(x, y); c.rotate(Math.random() * 6.28); c.fillStyle = cols[Math.floor(Math.random() * cols.length)];
    c.beginPath(); c.ellipse(0, 0, 5 + Math.random() * 4, 2.6 + Math.random() * 1.6, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
  return bled(cv, [110, 108, 56]);
}
function treeGeo(seed, bush = false) {
  const r = mulberry(seed), RR = (a, b) => a + (b - a) * r();
  const wood = [], leaves = [];
  const H = bush ? 0.3 : RR(3.2, 5), lean = new THREE.Vector3(RR(-0.3, 0.3), 1, RR(-0.3, 0.3)).normalize();
  const limb = (from, dir, len, r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, len, 6, 3, true); g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); g.translate(from.x, from.y, from.z); wood.push(g.toNonIndexed()); return from.clone().addScaledVector(dir, len); };
  const centre = new THREE.Vector3(0, bush ? 0.6 : H * 0.85, 0), tips = [];
  if (!bush) { const top = limb(new THREE.Vector3(), lean, H, RR(0.13, 0.2), 0.05); tips.push(top);
    const nb = 5 + Math.floor(r() * 4);
    for (let i = 0; i < nb; i++) { const h = RR(0.42, 0.85), a = i / nb * 6.28 + RR(-0.4, 0.4), from = lean.clone().multiplyScalar(H * h);
      const dir = new THREE.Vector3(Math.cos(a), RR(0.5, 1.1), Math.sin(a)).normalize(); tips.push(limb(from, dir, RR(1.1, 2.1) * (1.2 - h * 0.5), 0.06, 0.02)); }
    centre.copy(lean).multiplyScalar(H * 0.8);
  } else for (let i = 0; i < 4; i++) { const a = RR(0, 6.28); tips.push(new THREE.Vector3(Math.cos(a) * RR(0.2, 0.6), RR(0.4, 0.9), Math.sin(a) * RR(0.2, 0.6))); }
  // the crown: cards round each tip and through the middle
  const card = new THREE.PlaneGeometry(1, 1);
  const pts = tips.concat(bush ? [new THREE.Vector3(0, 0.5, 0)] : [centre.clone(), centre.clone().add(new THREE.Vector3(0, 0.6, 0))]);
  for (const t of pts) for (let i = 0; i < (bush ? 9 : 11); i++) {
    const g = card.clone(), s = bush ? RR(0.7, 1.1) : RR(1.1, 1.7); g.scale(s, s, s);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(RR(0, 6.28), RR(0, 6.28), RR(0, 6.28))));
    const p = t.clone().add(new THREE.Vector3(RR(-1, 1), RR(-0.6, 0.8), RR(-1, 1)).multiplyScalar(bush ? 0.35 : 0.75)); g.translate(p.x, p.y, p.z);
    const ng = g.toNonIndexed(), P = ng.attributes.position, N = ng.attributes.normal;
    for (let k = 0; k < P.count; k++) { const n = new THREE.Vector3(P.getX(k), P.getY(k), P.getZ(k)).sub(centre).normalize(); n.y = n.y * 0.6 + 0.4; n.normalize(); N.setXYZ(k, n.x, n.y, n.z); }
    leaves.push(ng); }
  return { wood: wood.length ? mergeGeometries(wood) : null, leaves: mergeGeometries(leaves) };
}
let LEAF = null;
const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a4136, roughness: 1 });
function plant(scene, kinds, list, shadow = true) {
  if (!LEAF) { LEAF = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
    LEAF.onBeforeCompile = sh => { sh.uniforms.uT = { value: 0 }; LEAF.userData.sh = sh; noFlip(sh);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = max(0.0, position.y - 1.0) * 0.03; transformed.x += sin(uT * 1.1 + wp.x * 0.2) * k; transformed.z += cos(uT * 0.9 + wp.z * 0.2) * k * 0.7; }`); }; }
  kinds.forEach((G, ki) => { const mine = list.filter(m => m.k === ki); if (!mine.length) return;
    for (const [g, m] of [[G.wood, barkMat], [G.leaves, LEAF]]) { if (!g) continue; const im = new THREE.InstancedMesh(g, m, mine.length); mine.forEach((x, i) => im.setMatrixAt(i, x.m));
      im.castShadow = shadow; im.receiveShadow = true; addTiled(scene, im, !shadow); } });
}
// the trees: Reckoning's own (trees.js) — oaks and birches in the gardens, birch, oak and Scots pine in the shelter belts,
// and the far woods round the fight drawn with fewer boughs; bushes along the belts and fences
async function trees(scene) {
  const KB = [treeGeo(5, true), treeGeo(9, true)];
  const L = [], S = [];
  const TRUNK = { oak: 0.4, birch: 0.16, pine: 0.28, spruce: 0.3, palm: 0.22, acacia: 0.24, scrub: 0.12, jungle: 0.35 };   // (the Middle East's too)
  const tree = (x, z, kind, h) => { if (blocked(x, z, 1.5)) return; const y = height(x, z), r = TRUNK[kind] * (h / 12); if (WATER && y < WATER.y + 0.25) return;
    L.push({ x, y, z, h, kind, rot: R(0, 6.28) });
    BLOCK.push({ min: new THREE.Vector3(x - r, y, z - r), max: new THREE.Vector3(x + r, y + h * 0.55, z + r), kind: "wood" });
    COLLIDE.push({ min: new THREE.Vector3(x - r, y, z - r), max: new THREE.Vector3(x + r, y + 3, z + r), kind: "wood" }); };
  const pick = (w) => { let t = rng() * w.reduce((n, [, k]) => n + k, 0); for (const [kind, k] of w) if ((t -= k) <= 0) return kind; return w[0][0]; };
  // gardens: an oak or a birch behind each house
  for (const h of HOUSES) for (let i = 0; i < 2; i++) { const side = Math.sign(h.x - roadX(h.z)) || 1; const k = pick([["oak", 2], ["birch", 1]]); tree(h.x + side * R(5, 14), h.z + R(-9, 9), k, k === "oak" ? R(8, 12) : R(11, 15)); }
  // the layout's own: an orchard, trees by the houses of a hamlet, tree lines across the fields with their gaps
  for (const [x, z, k, h] of PLANT) tree(x, z, k, h);
  for (const B of BELTS) for (let x = -90; x < 94; x += R(3.2, 4.6)) { if (B.gaps.some(g => Math.abs(x - g) < 6)) continue; const k = pick(TH.trees.belt); tree(x, B.z + R(-1.5, 1.5), k, k === "oak" ? R(10, 14) : R(13, 18)); }
  // shelter belts: lines of trees along the field edges, west and east, and one across the south where the squad starts
  const TK = TH.trees.k, belt = () => pick(TH.trees.belt), bh = k => k === "oak" ? R(10, 14) : k === "pine" || k === "spruce" ? R(14, 19) : k === "palm" ? R(9, 14) : k === "acacia" ? R(6, 9) : k === "scrub" ? R(2.5, 4) : R(13, 18);
  const wet = z => WATER && Math.abs(z - WATER.z) < WATER.w + 3;
  for (let z = -165; z < 120; z += R(4, 6.5) / TK) { if (wet(z)) continue; let k = belt(); tree(-92 + R(-3, 3), z, k, bh(k)); k = belt(); tree(96 + R(-3, 3), z, k, bh(k)); }
  // (the shelter belt where the squad comes in stays on every front: it hides the base)
  for (let x = -92; x < 92; x += R(3, 4.5)) if (Math.abs(x - roadX(-150)) > 6) { let k = belt(); tree(x, -151 + R(-1.5, 1.5), k, bh(k)); if (rng() < 0.6 * Math.min(1, TK)) { k = belt(); tree(x + R(-1.2, 1.2), -146.5 + R(-1.2, 1.2), k, bh(k) * 0.85); } }
  // woods: stands of trees out in the fields where the land runs to them, never in the village or on the road
  if (TH.trees.woods) for (let i = 0; i < 9000 && L.length < 1100; i++) { const x = R(-180, 180), z = R(-140, 170);
    if (fbm(x * 0.018 + 40, z * 0.018) < 1 - TH.trees.woods * 0.75 || Math.hypot(x * 0.85, z * 0.6) < 68 || Math.abs(x - roadX(z)) < 9 || wet(z) || Math.hypot(x - BASE.x, z - BASE.z) < 32 || inCamp(x, z, 14) || inCompound(x, z, 14)) continue;
    const k = belt(); tree(x, z, k, bh(k)); }
  // (in squares of 60 m, so what's behind you isn't drawn, and each square plainer once it's far off)
  const TS = 60, sq = new Map(); for (const t of L) { const k = Math.floor(t.x / TS) + ":" + Math.floor(t.z / TS); if (!sq.has(k)) sq.set(k, []); sq.get(k).push(t); }
  const group = (list, far) => forestInstances(list.map(t => ({ ...t, slots: undefined })), far).map(m => { m.computeBoundingSphere(); m.boundingSphere.radius += 1.5; m.frustumCulled = true; scene.add(m); return m; });
  for (const list of sq.values()) { const T = { x: 0, z: 0, on: false, near: group(list, false), far: group(list, true) }; for (const t of list) { T.x += t.x / list.length; T.z += t.z / list.length; } for (const m of T.near) m.visible = false; LOD.trees.push(T); }
  // bushes along the belts, the fences and the gardens
  for (let i = 0; i < 2400 && S.length < 420; i++) { const x = R(-110, 110), z = R(-170, 110); if (blocked(x, z, 0.8) || (WATER && height(x, z) < WATER.y + 0.25)) continue;
    const near = Math.abs(Math.abs(x) - 94) < 7 || Math.abs(z + 149) < 6 || HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < 16); if (!near) continue;
    S.push({ k: Math.floor(rng() * KB.length), m: new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 6.28)), new THREE.Vector3(R(0.9, 1.6), R(0.7, 1.3), R(0.9, 1.6))) }); }
  plant(scene, KB, S, false);
  // the far woods: a ring well outside the fight, the same trees with fewer boughs
  const far = [];
  // (out past the boundary too, into the haze, so the skyline is a treeline every way you look)
  for (let i = 0; i < 4600; i++) { const a = R(0, Math.PI * 2), r = R(215, 880), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 20; if (Math.abs(x) > 1400 || Math.abs(z) > 1400) continue;
    if (fbm(x * 0.006 + 11, z * 0.006) < 0.42 || Math.hypot(x - BASE.x, z - BASE.z) < 60 || inCamp(x, z, 30)) continue; if (Math.abs(x - roadX(z)) < 6) continue;
    const kind = pick([["pine", 3], ["birch", 2], ["oak", 2], ["spruce", 1]]); far.push({ x, y: height(x, z), z, h: kind === "oak" ? R(11, 15) : R(14, 21), kind, rot: R(0, 6.28) }); }
  // (on the Performance setting, half of them: they're only the skyline, nothing stands behind them or hides in them)
  const farDrawn = GFX.low ? far.filter((_, i) => i % 2 === 0) : far;
  // (the ring in eighths, as you only ever look at a few of them)
  for (let q = 0; q < 8; q++) { const part = farDrawn.filter(t => Math.floor((Math.atan2(t.z, t.x) + Math.PI) / (Math.PI * 2) * 7.9999) === q); if (!part.length) continue;
    for (const m of forestInstances(part, true)) { m.castShadow = false; m.computeBoundingSphere(); m.boundingSphere.radius += 1.5; m.frustumCulled = true; scene.add(m); } }
  scene.userData.sway = SWAY;
}

// ---------------------------------------------------------------------------------------------------- grass
// tufts of autumn grass, crossed cards with blades painted on a canvas, thick in the gardens and the field edges
function grass(scene) {
  const cv = document.createElement("canvas"); cv.width = 128; cv.height = 128; const c = cv.getContext("2d");
  for (let i = 0; i < 70; i++) { const x = 64 + (Math.random() - 0.5) * 100, lean = (Math.random() - 0.5) * 40, h = 60 + Math.random() * 64, w = 2 + Math.random() * 2.5;
    const g = c.createLinearGradient(0, 128, 0, 128 - h); const tone = Math.random();
    g.addColorStop(0, "#77744a"); g.addColorStop(1, tone < 0.45 ? "#b5a36c" : tone < 0.8 ? "#8c8a52" : "#6f7c44");
    c.fillStyle = g; c.beginPath(); c.moveTo(x - w, 128); c.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); c.quadraticCurveTo(x + lean * 0.3 + w * 0.3, 128 - h * 0.6, x + w, 128); c.fill(); }
  const t = bled(cv, [130, 122, 74]);
  const geo = new THREE.PlaneGeometry(0.75, 0.48); geo.translate(0, 0.23, 0);
  const g2 = geo.clone(); g2.rotateY(Math.PI / 2); const cross = mergeGeometries([geo, g2]);
  // (lit as the ground under them is, not as two flat cards: their normals straight up)
  { const n = cross.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
  const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: 0xb4b09a });
  // (the tops sway in the wind)
  mat.onBeforeCompile = sh => { sh.uniforms.uT = { value: 0 }; mat.userData.sh = sh; noFlip(sh);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = position.y * 0.5; transformed.x += sin(uT * 1.7 + wp.x * 0.3 + wp.z * 0.2) * 0.12 * k; transformed.z += cos(uT * 1.3 + wp.z * 0.3) * 0.08 * k; }`); };
  const M = [];
  for (let i = 0; i < 40000 && M.length < 24000; i++) {
    const x = R(-120, 120), z = R(-175, 115);
    if (blocked(x, z, 0.4) || Math.abs(x - roadX(z)) < 3.6 || laneD(x, z) < 0.2) continue;
    const near = Math.hypot(x * 0.8, z * 0.5) < 80 || Math.abs(z + 150) < 25; if (!near && rng() < 0.6) continue;
    if (fbm(x * 0.05, z * 0.05) < 0.36) continue;
    M.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.03, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 3.14)), new THREE.Vector3().setScalar(R(0.7, 1.5))));
  }
  const im = new THREE.InstancedMesh(cross, mat, M.length); M.forEach((m, i) => im.setMatrixAt(i, m));
  im.receiveShadow = true; addTiled(scene, im, true);
  scene.userData.grassMat = mat; scene.userData.leafMat = LEAF;
}
