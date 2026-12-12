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
import { GLTFLoader } from "../../lib/loaders/GLTFLoader.js";
import { mergeGeometries } from "../../lib/utils/BufferGeometryUtils.js";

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
// the forward operating base: a walled square south of the tree belt, west of the road, its gate toward the village
export const BASE = { x: roadX(-250) - 18, z: -250, hw: 14, hd: 11 };
// the base's motor pool, on the fronts that have one (TH.motor, or ?motor to test): a helipad west of the wall, a
// vehicle lot behind it to the south, each levelled
export const MOTOR = { tank: !!(TH.motor && TH.motor.tank) || /[?&]motor/.test(typeof location !== "undefined" ? location.search : ""),
  heli: !!(TH.motor && TH.motor.heli) || /[?&]motor/.test(typeof location !== "undefined" ? location.search : ""),
  pad: { x: BASE.x - 42, z: BASE.z + 2 }, lot: { x: BASE.x + 3, z: BASE.z - 27 } };
const FLATS = [{ x: BASE.x, z: BASE.z, hw: BASE.hw, hd: BASE.hd }];
if (MOTOR.heli) FLATS.push({ x: MOTOR.pad.x, z: MOTOR.pad.z, hw: 11, hd: 11 });
if (MOTOR.tank) FLATS.push({ x: MOTOR.lot.x, z: MOTOR.lot.z, hw: 10, hd: 8 });
const flatK = (F, x, z) => (1 - smooth(F.hw - 1, F.hw + 7, Math.abs(x - F.x))) * (1 - smooth(F.hd - 1, F.hd + 7, Math.abs(z - F.z)));
export function height(x, z) {
  // (inside a house: its floor)
  for (const F of INTERIORS) { const dx = x - F.x, dz = z - F.z; if (dx * dx + dz * dz > F.r2) continue;
    const lx = dx * F.c - dz * F.s, lz = dx * F.s + dz * F.c; if (Math.abs(lx) < F.hw && Math.abs(lz) < F.hd) return F.y; }
  let h = rawHeight(x, z);
  for (const F of FLATS) { const f = flatK(F, x, z); if (f > 0) h = h * (1 - f) + F.h * f; }
  return h;
}
// the front's own ground: shell holes in the fields (never on the road, in the base or in a house), the mines' spoil
// heaps, a river across the north (waist-deep: it can be waded), its shore flooded on the Dnipro
const CRATERS = (() => { const r = mulberry(TH.seed * 13 + 1), out = [];
  for (let i = 0; out.length < (TH.craters || 0) && i < 400; i++) { const x = (r() - 0.5) * 300, z = -150 + r() * 270, rad = 1.6 + r() * 2.8;
    if (Math.abs(x - roadX(z)) < 8 || Math.hypot(x - BASE.x, z - BASE.z) < 30 || (Math.abs(x - roadX(z)) < 30 && z > -60 && z < 62)) continue; out.push([x, z, rad]); }
  return out; })();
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
  const dr = Math.abs(x - roadX(z)), rk = 1 - smooth(3, 7.5, dr);       // the road: smoothed and worn down a little
  h = h * (1 - rk * 0.7) - rk * 0.18;
  return features(x, z, h);
}
for (const F of FLATS) F.h = rawHeight(F.x, F.z) + 0.05;
const splatAt = (x, z) => {
  const road = 1 - smooth(1.5, 3.0, Math.abs(x - roadX(z)));
  let mud = Math.min(1, smooth(0.58, 0.72, fbm(x * 0.03 + 9, z * 0.03)) * 0.8 * TH.mud);
  for (const [cx, cz, r] of CRATERS) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.9) mud = Math.max(mud, 1 - smooth(1.0, 1.9, d)); }
  if (WATER) mud = Math.max(mud, 1 - smooth(WATER.w, WATER.w + 8, Math.abs(z - WATER.z)));
  const dry = smooth(0.35, 0.75, fbm(x * 0.015 - 4, z * 0.015 + 2));
  let slag = 0; if (TH.slag) for (const [sx, sz, , rr] of TH.slag) slag = Math.max(slag, 1 - smooth(0.9, 1.25, Math.hypot(x - sx, z - sz) / rr));
  return [road, mud, dry, slag];
};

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

// ---------------------------------------------------------------------------------------------------- build
export async function buildWorld(scene, renderer, step = () => {}) {
  rng = mulberry(TH.seed);
  COLLIDE.length = BLOCK.length = COVER.length = 0;
  step(0.1, "SURVEYING TERRAIN");
  const sky = await loadHDR("models/tex/sky.hdr");
  scene.background = sky; scene.backgroundIntensity = TH.sky; scene.backgroundBlurriness = 0.0;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(sky).texture; scene.environmentIntensity = 0.75; pm.dispose();
  scene.fog = new THREE.FogExp2(TH.fog[0], TH.fog[1]);
  // the haze at the horizon: a shell round the eye in the fog's own colour, solid below the skyline and thinning up
  // into the sky, so the land never ends in a line against it (the sky itself takes no fog)
  { const hz = new THREE.Mesh(new THREE.SphereGeometry(860, 48, 24), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(TH.fog[0]) } }, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
      vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 c; varying vec3 vD; void main() { float e = normalize(vD).y; gl_FragColor = vec4(c, 1.0 - smoothstep(-0.005, 0.14, e));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    hz.name = "haze"; hz.frustumCulled = false; hz.renderOrder = -1; hz.onBeforeRender = (r, s, cam) => { hz.position.copy(cam.position); hz.updateMatrixWorld(); }; scene.add(hz); }
  // the light: a high, veiled sun from the south-west, the sky's grey from everywhere
  const sun = new THREE.DirectionalLight(TH.sun[0], TH.sun[1]); sun.position.set(-60, 90, -50);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); const sc = sun.shadow.camera; sc.left = sc.bottom = -55; sc.right = sc.top = 55; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xb9c4cc, 0x4a4434, 0.55));
  terrain(scene); water(scene);
  step(0.25, "BUILDING VILLAGE");
  const stat = new THREE.Group(); village(stat); fieldworks(stat, scene);
  step(0.4, "PLACING COVER");
  await props(scene, stat);
  mergeStatic(stat, scene);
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
const glassMat = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.2, transparent: true, opacity: 0.38, depthWrite: false });
const frameMats = [0x3d6e9a, 0xe7e4da, 0x4f7a54].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1 });
const add = (parent, geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
function aabb(list, cx, cz, hw, hd, y0, y1, ry, kind) {
  const sw = Math.abs(Math.cos(ry)) > 0.5; const ex = sw ? hw : hd, ez = sw ? hd : hw;
  list.push({ min: new THREE.Vector3(cx - ex, y0, cz - ez), max: new THREE.Vector3(cx + ex, y1, cz + ez), kind });
}
function house(parent, x, z, ry, o = {}) {
  const w = o.w || R(8, 11), d = o.d || R(6.5, 8), h = o.h || R(2.9, 3.3);
  // (its floor level with the highest of the ground under it, the plinth taking up the slope)
  const c0 = Math.cos(ry), s0 = Math.sin(ry), W2 = (lx, lz) => [x + lx * c0 + lz * s0, z - lx * s0 + lz * c0];
  const y = Math.max(...[[0, 0], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([a, b]) => height(...W2(a, b)))) - 0.04;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const wall = pbr(o.wall || WALLS[Math.floor(rng() * WALLS.length)]), roofM = pbr(o.roof || ROOFS[Math.floor(rng() * ROOFS.length)], { side: THREE.DoubleSide });
  const fr = frameMats[Math.floor(rng() * frameMats.length)];
  // the walls on a plinth a metre deep (the ground slopes under some), and the plinth's darker band
  // the walls (20 cm, their outer faces where the old solid block's were), open at the door and the windows; the plinth
  // under them down into the ground; the floor boards, the ceiling
  const T = 0.2, nwin = Math.max(2, Math.floor(w / 3)), WIN = { y0: h * 0.55 - 0.66, y1: h * 0.55 + 0.66, w: 1.16 };
  const wins = s => [...Array(nwin)].map((_, i) => -w / 2 + (i + 0.5) * (w / nwin)).filter(wx => !(s === 1 && Math.abs(wx) < 1));
  const piece = (x0, x1, y0, y1, z0, z1) => { if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    add(g, boxGeo(x1 - x0, y1 - y0, z1 - z0), wall, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const [cx, cz] = W2((x0 + x1) / 2, (z0 + z1) / 2); for (const L of [COLLIDE, BLOCK]) aabb(L, cx, cz, (x1 - x0) / 2, (z1 - z0) / 2, y + y0, y + y1, ry, "wall"); };
  // (a long wall along x at z0..z1, with its holes: windows, and the door on the front)
  const longWall = (s, holes) => { const z0 = s > 0 ? d / 2 - T : -d / 2, z1 = z0 + T; holes.sort((a, b) => a.x0 - b.x0); let cx = -w / 2;
    for (const H of holes) { piece(cx, H.x0, 0, h, z0, z1); piece(H.x0, H.x1, 0, H.y0, z0, z1); piece(H.x0, H.x1, H.y1, h, z0, z1); cx = H.x1; }
    piece(cx, w / 2, 0, h, z0, z1); };
  for (const s of [-1, 1]) longWall(s, wins(s).map(wx => ({ x0: wx - WIN.w / 2, x1: wx + WIN.w / 2, y0: WIN.y0, y1: WIN.y1 })).concat(s === 1 ? [{ x0: 0.38, x1: 1.42, y0: 0, y1: 2.12 }] : []));
  for (const s of [-1, 1]) piece(s > 0 ? w / 2 - T : -w / 2, s > 0 ? w / 2 : -w / 2 + T, 0, h, -d / 2 + T, d / 2 - T);
  add(g, boxGeo(w + 0.08, 1.1, d + 0.08), pbr("red_brick_03"), 0, -0.55, 0);
  add(g, boxGeo(w - 2 * T, 0.06, d - 2 * T), pbr("weathered_planks"), 0, 0.03, 0);
  add(g, boxGeo(w - 2 * T, 0.05, d - 2 * T), wall, 0, h - 0.02, 0);
  // inside: a wall across with a doorway, a table by the front windows, a bed and a cupboard in the far room
  { const px = -w * 0.12; piece(px - 0.07, px + 0.07, 0, h, -d / 2 + T, -0.5); piece(px - 0.07, px + 0.07, 0, h, 0.5, d / 2 - T); piece(px - 0.07, px + 0.07, 2.1, h, -0.5, 0.5);
    const wood = pbr("weathered_planks"), fur = (fw, fh, fd, lx, lz, solid = true) => { add(g, boxGeo(fw, fh, fd, 1.2), wood, lx, fh / 2 + 0.06, lz); if (solid) { const [cx, cz] = W2(lx, lz); aabb(COLLIDE, cx, cz, fw / 2, fd / 2, y, y + fh + 0.06, ry, "wood"); } };
    fur(1.4, 0.06, 0.8, w * 0.22, d / 2 - 1.3, false); for (const [a, b] of [[-0.62, -0.34], [0.62, -0.34], [-0.62, 0.34], [0.62, 0.34]]) add(g, boxGeo(0.06, 0.72, 0.06), wood, w * 0.22 + a, 0.42, d / 2 - 1.3 + b);
    { const [cx, cz] = W2(w * 0.22, d / 2 - 1.3); aabb(COLLIDE, cx, cz, 0.7, 0.4, y, y + 0.8, ry, "wood"); }
    fur(0.95, 1.9, 0.45, (px - w / 2) / 2, -d / 2 + T + 0.25);
    fur(0.95, 0.48, 1.95, -w / 2 + T + 0.5, d / 2 - T - 1.1); }
  // (to the game: its room, its door, the floor to stand on)
  const F = { x, z, y: y + 0.06, ry, c: Math.cos(ry), s: Math.sin(ry), hw: w / 2 - T, hd: d / 2 - T, r2: (w * w + d * d) / 4 + 1 };
  { const [ix, iz] = W2(0.9, d / 2 - 0.9), [ox, oz] = W2(0.9, d / 2 + 1.1); F.din = new THREE.Vector3(ix, F.y, iz); F.dout = new THREE.Vector3(ox, height(ox, oz), oz); }
  // (two places to fight from inside, at the front windows)
  for (const wx of wins(1).slice(0, 2)) { const [cx, cz] = W2(wx, d / 2 - 0.75); COVER.push({ p: new THREE.Vector3(cx, 0, cz), in: F }); }
  // the gable roof along its length: two slopes with eaves, the gable ends filled
  const rise = d * 0.42, half = d / 2 + 0.45, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  if (!o.ruined) {
    for (const s of [-1, 1]) { const r = add(g, boxGeo(w + 0.8, 0.05, slope, 2), roofM, 0, h + rise / 2 - 0.05, s * half / 2); r.rotation.x = s * ang; }
  } else {
    // (shelled: half the roof gone, rafters standing)
    const r = add(g, boxGeo(w * 0.55 + 0.4, 0.05, slope, 2), roofM, -w * 0.22, h + rise / 2 - 0.05, -half / 2); r.rotation.x = -ang;
    for (let i = 0; i < 6; i++) { const b = add(g, boxGeo(0.1, 0.12, slope), pbr("weathered_planks"), -w / 2 + 0.3 + i * (w / 6), h + rise / 2, half / 2); b.rotation.x = ang; }
    for (let i = 0; i < 14; i++) add(g, boxGeo(R(0.2, 0.7), R(0.1, 0.4), R(0.2, 0.6)), wall, R(-w / 2, w / 2), R(0.05, 0.2), d / 2 + R(0.3, 1.6), R(0, 3));
  }
  const gable = new THREE.BufferGeometry(); gable.setAttribute("position", new THREE.Float32BufferAttribute([-0.0, 0, -d / 2, 0, 0, d / 2, 0, rise, 0], 3));
  gable.setAttribute("uv", new THREE.Float32BufferAttribute([-d / 5, 0, d / 5, 0, 0, rise / 2.5], 2)); gable.computeVertexNormals();
  const wall2 = wall.userData.two || (wall.userData.two = Object.assign(wall.clone(), { side: THREE.DoubleSide }));
  for (const s of [-1, 1]) add(g, gable, wall2, s * w / 2, h, 0);
  // the chimney
  add(g, boxGeo(0.5, 1.4, 0.5), pbr("red_brick_03"), w * R(-0.3, 0.3), h + rise * 0.6, R(-0.5, 0.5));
  // windows on the long sides, the door at the front (standing open, against the wall inside)
  for (const s of [-1, 1]) for (const wx of wins(s)) window_(g, wx, h * 0.55, s * (d / 2), s, fr);
  const door = add(g, boxGeo(1.0, 2.1, 0.06), pbr("weathered_planks"), 0.42, 1.08, d / 2 - T - 0.5); door.rotation.y = Math.PI / 2 - 0.15;
  add(g, boxGeo(1.6, 0.12, 1.2), pbr("red_brick_03"), 0.9, 0.06, d / 2 + 0.6);
  // the roof: a lid for bullets from above
  aabb(BLOCK, x, z, w / 2, d / 2, y + h, y + h + rise * 0.7, ry, "wall");
  INTERIORS.push(F);
  const c = Math.cos(ry), s_ = Math.sin(ry);
  for (const [lx, lz] of [[w / 2 + 0.6, d / 2 + 0.6], [-w / 2 - 0.6, d / 2 + 0.6], [w / 2 + 0.6, -d / 2 - 0.6], [-w / 2 - 0.6, -d / 2 - 0.6]])
    COVER.push({ p: new THREE.Vector3(x + lx * c + lz * s_, 0, z - lx * s_ + lz * c) });
  return g;
}
function window_(g, x, y, z, s, fr) {
  const W = 1.1, H = 1.25, t = 0.08;
  add(g, boxGeo(W - 0.06, H - 0.06, 0.02), glassMat, x, y, z + s * 0.01);
  for (const [dx, dy, ww, hh] of [[0, H / 2, W + 0.1, t], [0, -H / 2, W + 0.2, t * 1.3], [-W / 2, 0, t, H], [W / 2, 0, t, H], [0, 0.18, W, t * 0.6], [0, 0, t * 0.6, H]])
    add(g, boxGeo(ww, hh, 0.07), fr, x + dx, y + dy, z + s * 0.03);
  // (the sill, and the shutters open against the wall)
  add(g, boxGeo(W + 0.3, 0.05, 0.18), fr, x, y - H / 2 - 0.05, z + s * 0.09);
  for (const sx of [-1, 1]) add(g, boxGeo(0.5, H, 0.03), fr, x + sx * (W / 2 + 0.3), y, z + s * 0.03);
}
function shed(parent, x, z, ry, w = 5, d = 4, h = 2.4) {
  const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  add(g, boxGeo(w, h + 0.6, d), pbr("weathered_planks"), 0, (h + 0.6) / 2 - 0.6, 0);
  const r = add(g, boxGeo(w + 0.6, 0.05, d + 0.8, 2), pbr("rusty_corrugated_iron", { side: THREE.DoubleSide }), 0, h + 0.25, 0); r.rotation.x = 0.12;
  aabb(COLLIDE, x, z, w / 2, d / 2, y - 1, y + h + 0.3, ry, "wood"); aabb(BLOCK, x, z, w / 2, d / 2, y - 1, y + h, ry, "wood");
}
// a plank fence from a to b (pickets), with gaps for gates; stops the feet, not bullets
function fence(parent, ax, az, bx, bz, gate = -1) {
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
function bagShapes() {
  // (a few shapes, each bag one of them, turned and tinted: a rounded box pinched to its tied end, the top settled)
  const out = [];
  for (let k = 0; k < 4; k++) {
    const L = 0.31 + k * 0.012, H = 0.105, W = 0.17, g = new THREE.SphereGeometry(1, 22, 12), P = g.attributes.position, uv = g.attributes.uv;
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
function sandbags(parent, x, z, ry, len = 3.2, rows = 5) {
  const m = SANDBAG || (SANDBAG = new THREE.MeshStandardMaterial({ map: burlap(), roughness: 0.97, vertexColors: true, normalMap: tex("brown_mud_02", "nor"), normalScale: new THREE.Vector2(0.35, 0.35) }));
  BAGS = BAGS || bagShapes();
  const g = [], y0 = height(x, z), c = Math.cos(ry), s = Math.sin(ry), step = 0.6, col = new THREE.Color();
  // (the bags of a row overlap their neighbours a little, as they're pressed in; each row sits in the dips of the one under)
  for (let r = 0; r < rows; r++) {
    const top = r === rows - 1, deep = top ? [0] : [-0.155, 0.155];
    for (const dz of deep) for (let i = 0; ; i++) {
      const lx = -len / 2 + (i + (r % 2) * 0.5) * step * 0.98 + 0.3; if (lx > len / 2 - 0.05) break;
      const b = BAGS[(rng() * BAGS.length) | 0].clone();
      // (headers now and then in the back row: a bag laid across, binding the two rows)
      const header = !top && dz > 0 && rng() < 0.18;
      b.scale(1 + R(-0.05, 0.05), 1 + R(-0.08, 0.1), 1 + R(-0.05, 0.05));
      if (rng() < 0.5) b.rotateY(Math.PI);
      b.rotateZ(R(-0.04, 0.04)); b.rotateX(R(-0.05, 0.05)); b.rotateY((header ? Math.PI / 2 : 0) + R(-0.07, 0.07));
      // (each its own shade: new bags pale, old ones greyed, a few muddy)
      // (tan jute mostly, olive army bags among them, a few old ones bleached grey; some muddy)
      const q = rng(), v = R(0.78, 0.95), mud = rng() < 0.18 ? 0.72 : 1;
      if (q < 0.62) col.setRGB(0.86 * v, 0.76 * v, 0.6 * v); else if (q < 0.88) col.setRGB(0.6 * v, 0.6 * v, 0.44 * v); else col.setRGB(0.84 * v, 0.82 * v, 0.76 * v);
      col.multiplyScalar(mud);
      const n = b.attributes.position.count, cols = new Float32Array(n * 3); for (let k = 0; k < n; k++) { cols[k * 3] = col.r; cols[k * 3 + 1] = col.g; cols[k * 3 + 2] = col.b; } b.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      const lz = dz + R(-0.015, 0.015) + (top ? R(-0.03, 0.03) : 0);
      b.rotateY(ry); b.translate(x + lx * c + lz * s, y0 + 0.08 + r * 0.19 + R(-0.01, 0.01), z - lx * s + lz * c); g.push(b);
    }
  }
  const ms = new THREE.Mesh(mergeGeometries(g), m); ms.castShadow = ms.receiveShadow = true; parent.add(ms);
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
      house(stat, x, z + R(-2, 2), ry, { ruined }); HOUSES.push(new THREE.Vector3(x, 0, z));
      // the garden: a picket fence along the road with a gate, and the sides back to the shed
      const fx = rx + side * 7.5;
      fence(stat, fx, z - 8.5, fx, z + 8.5, 0.5);
      fence(stat, fx, z - 8.5, fx + side * 22, z - 8.5);
      if (rng() < 0.75) shed(stat, x + side * 9, z + R(-4, 4), ry + R(-0.1, 0.1));
    }
  });
  // second row, set back (a town's edge: a third row behind it)
  const back = [[-48, -20], [-44, 22], [46, -36], [52, 44]].concat(TH.dense ? [[-64, -44], [-66, 2], [-62, 40], [68, -14], [70, 24], [-30, 64], [30, 66]] : []);
  for (const [x, z] of back) { house(stat, x, z, R(0, 2) < 1 ? 0 : Math.PI / 2, { ruined: rng() < TH.ruin }); HOUSES.push(new THREE.Vector3(x, 0, z)); }
  // the barn
  { const x = 46, z = 6, y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); stat.add(g);
    // (its tin walls round an earth floor, the big doorway on the west side open)
    const tin = pbr("rusty_corrugated_iron", { metal: true, side: THREE.DoubleSide }), T = 0.12, H = 6;
    const wallBox = (x0, x1, z0, z1, y0, y1) => { add(g, boxGeo(x1 - x0, y1 - y0, z1 - z0), tin, (x0 + x1) / 2, (y0 + y1) / 2 - 0.5, (z0 + z1) / 2);
      for (const L of [COLLIDE, BLOCK]) L.push({ min: new THREE.Vector3(x + x0, y + y0 - 0.5, z + z0), max: new THREE.Vector3(x + x1, y + y1 - 0.5, z + z1), kind: "metal" }); };
    wallBox(6 - T, 6, -12, 12, 0, H + 0.5); wallBox(-6, 6, -12, -12 + T, 0, H + 0.5); wallBox(-6, 6, 12 - T, 12, 0, H + 0.5);
    wallBox(-6, -6 + T, -12, -2.5, 0, H + 0.5); wallBox(-6, -6 + T, 2.5, 12, 0, H + 0.5); wallBox(-6, -6 + T, -2.5, 2.5, 4.5, H + 0.5);
    add(g, boxGeo(12.6, 0.06, 24.6), pbr("grey_roof_01"), 0, 6.05, 0); BLOCK.push({ min: new THREE.Vector3(x - 6, y + 5.9, z - 12), max: new THREE.Vector3(x + 6, y + 6.1, z + 12), kind: "metal" });
    add(g, boxGeo(12 - 2 * T, 0.08, 24 - 2 * T), pbr("brown_mud_02"), 0, 0.04, 0);
    // (bales stacked inside, and an old tractor's worth of crates)
    for (const [bx, bz, bh] of [[3.5, -8, 2.2], [3.5, -5.4, 1.1], [-3, 8, 1.1], [3.8, 7, 2.2]]) { add(g, boxGeo(2.2, bh, 1.4, 1.5), pbr("weathered_planks"), bx, bh / 2, bz);
      for (const L of [COLLIDE, BLOCK]) L.push({ min: new THREE.Vector3(x + bx - 1.1, y, z + bz - 0.7), max: new THREE.Vector3(x + bx + 1.1, y + bh, z + bz + 0.7), kind: "wood" }); }
    INTERIORS.push({ x, z, y: y + 0.08, ry: 0, c: 1, s: 0, hw: 6 - T, hd: 12 - T, r2: 36 + 144 + 1, din: new THREE.Vector3(x - 4.8, y + 0.08, z), dout: new THREE.Vector3(x - 7.6, height(x - 7.6, z), z) });
    COVER.push({ p: new THREE.Vector3(x - 4.6, 0, z - 3.4), in: INTERIORS[INTERIORS.length - 1] });
    COVER.push({ p: new THREE.Vector3(x - 6.8, 0, z - 12.8) }, { p: new THREE.Vector3(x + 6.8, 0, z - 12.8) }); }
  // the checkpoint at the southern edge: sandbags either side of the road, more in the village
  const cz = -66, cx = roadX(cz);
  sandbags(stat, cx - 6, cz, 0, 4); sandbags(stat, cx + 6, cz, 0, 4); sandbags(stat, cx - 9.5, cz + 2, -0.6, 3);
  sandbags(stat, cx + 3, 0, 0.2, 3.2); sandbags(stat, cx - 4, 26, -0.1, 3.6); sandbags(stat, 30, -20, 0.4, 3.2); sandbags(stat, -30, 4, -0.3, 3.2);
  // the attackers' side too: a low wall of them by the trees where the squad comes in
  sandbags(stat, roadX(-118) + 9, -118, 0, 3.6);
}

// ---- what the war has dug and set out across the fields: a trench line of sandbags (a gap for the road), dragon's
// teeth in staggered rows, minefield signs on stakes
let CONC = null;
function fieldworks(stat, scene) {
  if (TH.trench) { const z0 = TH.trench;
    for (let x = -96; x < 96; x += 4.2) { const z = z0 + Math.sin(x * 0.21) * 2.6; if (Math.abs(x - roadX(z)) < 6) continue; sandbags(stat, x, z, Math.atan2(Math.cos(x * 0.21) * 2.6 * 0.21, 1) * -1 + 0, 4.2, 4); } }
  if (TH.teeth) { CONC ||= pbr("white_rough_plaster", { color: 0x8f8c84 }); const g = new THREE.ConeGeometry(0.85, 1.25, 4, 1); g.translate(0, 0.55, 0); g.rotateY(Math.PI / 4); const list = [];
    for (let row = 0; row < 3; row++) for (let x = -110; x < 110; x += 3.2) { const xx = x + (row % 2) * 1.6, z = TH.teeth + row * 2.6; if (Math.abs(xx - roadX(z)) < 5) continue;
      const y = height(xx, z); list.push(new THREE.Matrix4().compose(new THREE.Vector3(xx, y - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(-0.2, 0.2)), new THREE.Vector3().setScalar(R(0.9, 1.1))));
      COLLIDE.push({ min: new THREE.Vector3(xx - 0.6, y - 0.2, z - 0.6), max: new THREE.Vector3(xx + 0.6, y + 1.1, z + 0.6), kind: "wall" }); BLOCK.push({ min: new THREE.Vector3(xx - 0.5, y - 0.2, z - 0.5), max: new THREE.Vector3(xx + 0.5, y + 0.9, z + 0.5), kind: "wall" });
      if (row === 0 && Math.abs(xx) < 60 && rng() < 0.25) COVER.push({ p: new THREE.Vector3(xx, 0, z - 1.2), low: true }); }
    const im = new THREE.InstancedMesh(g, CONC, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); }
  if (TH.mines) { const t = signTex("МІНИ", "#b3261e", "#f4efe6", 256, 128), sm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), post = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1 });
    const z0 = (TH.teeth || 86) - 5;
    for (let x = -100; x < 100; x += R(14, 22)) { const z = z0 + R(-1.5, 1.5); if (Math.abs(x - roadX(z)) < 6) continue; const y = height(x, z);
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
async function props(scene, stat) {
  const place = async (id, x, z, ry, s = 1, opts = {}) => {
    const src = await prop(id), o = (opts.only ? (() => { const g = new THREE.Group(); src.traverse(m => { if (m.isMesh && opts.only.test(m.name)) { const c = m.clone(); m.updateWorldMatrix(true, false); c.applyMatrix4(m.matrixWorld.clone()); g.add(c); } }); return g; })() : src.clone(true));
    if (opts.shift) o.children.forEach(c => c.position.add(opts.shift));
    const y = height(x, z) + (opts.dy || 0); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); stat.add(o);
    o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
    if (opts.box) { const [hw, hd, hh] = opts.box; aabb(COLLIDE, x, z, hw * s, hd * s, y - 0.2, y + hh * s, ry, opts.kind || "wood"); if (opts.block !== false) aabb(BLOCK, x, z, hw * s, hd * s, y - 0.2, y + hh * s * 0.95, ry, opts.kind || "wood"); }
    if (opts.cover) COVER.push({ p: new THREE.Vector3(x + Math.sin(ry) * opts.cover, 0, z + Math.cos(ry) * opts.cover), low: true });
    return o;
  };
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
  await base(stat, place);
}

// ---------------------------------------------------------------------------------------------------- the base
// HESCO walls (wire baskets lined with geotextile and filled with earth) round a square, a gate north toward the
// village and one east onto the road; an armoury tent, open at the front, with ammunition, a first-aid chest and a
// table of weapons; a quarters tent; a truck, cans, a generator; sandbags either side of the north gate.
export const ARMOURY = { p: new THREE.Vector3(), r: 2.6, rack: null };
function hescoMats() {
  const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  c.fillStyle = "#a89a7c"; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${90 + Math.random() * 60},${80 + Math.random() * 50},${60 + Math.random() * 40},.25)`; c.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 3, 1 + Math.random() * 2); }
  // (the earth bulging through the fabric between the wires, and the wire grid itself)
  for (let y = 0; y < S; y += 16) for (let x = 0; x < S; x += 16) { const g = c.createRadialGradient(x + 8, y + 8, 2, x + 8, y + 8, 11); g.addColorStop(0, "rgba(255,245,220,.12)"); g.addColorStop(1, "rgba(40,30,20,.18)"); c.fillStyle = g; c.fillRect(x, y, 16, 16); }
  c.strokeStyle = "rgba(60,62,60,.95)"; c.lineWidth = 1.4; for (let i = 0; i <= S; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, S); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(S, i); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return { side: new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), top: new THREE.MeshStandardMaterial({ map: tex("brown_mud_02", "diff"), normalMap: tex("brown_mud_02", "nor"), roughness: 1 }) };
}
function signTex(text, bg = "#20241c", fg = "#e8e4d6", w = 512, h = 128, cross = false) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d");
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = fg; c.font = `700 ${h * 0.46}px Oswald, Impact, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2 + (cross ? h * 0.35 : 0), h / 2 + 4);
  if (cross) { const x = h * 0.62, y = h / 2, a = h * 0.13, b = h * 0.36; c.fillStyle = "#1f8a3c"; c.fillRect(x - a, y - b, a * 2, b * 2); c.fillRect(x - b, y - a, b * 2, a * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// a tent w wide (x) and d deep (z), its door (open) on the +z side when `open`; at x, z, turned ry (a quarter turn at most)
function tent(parent, x, z, ry, w, d, open, cloth) {
  const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const eave = 1.9, ridge = 3.1, T = 0.04;
  add(g, new THREE.BoxGeometry(w, eave, T), cloth, 0, eave / 2, -d / 2);
  for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(T, eave, d), cloth, sx * w / 2, eave / 2, 0);
  if (open) { for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(w * 0.22, eave, T), cloth, sx * (w / 2 - w * 0.11), eave / 2, d / 2);
    // the door's flaps rolled up over it
    const roll = new THREE.CylinderGeometry(0.09, 0.09, w * 0.56, 10); roll.rotateZ(Math.PI / 2); add(g, roll, cloth, 0, eave - 0.05, d / 2 + 0.06); }
  else add(g, new THREE.BoxGeometry(w, eave, T), cloth, 0, eave / 2, d / 2);
  // the roof, two pitches over the ridge, and the gable ends
  const pitch = Math.hypot(w / 2 + 0.25, ridge - eave), ang = Math.atan2(ridge - eave, w / 2 + 0.25);
  for (const sx of [-1, 1]) { const r = add(g, new THREE.BoxGeometry(pitch, 0.04, d + 0.4), cloth, sx * (w / 4 + 0.06), (eave + ridge) / 2 - 0.02, 0); r.rotation.z = -sx * ang; }
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, ridge - eave)]);
  for (const sz of [-1, 1]) { const tg = new THREE.ShapeGeometry(tri); const m = add(g, tg, cloth, 0, eave, sz * d / 2); m.material = cloth; }
  // its guy ropes and pegs
  const rope = new THREE.MeshStandardMaterial({ color: 0x8c8466, roughness: 1 }), rp = [];
  for (const sx of [-1, 1]) for (const k of [-0.35, 0.35]) { const a = new THREE.Vector3(sx * (w / 2 + 0.2), eave - 0.05, k * d), b = new THREE.Vector3(sx * (w / 2 + 1.5), 0.02, k * d * 1.1);
    const geo = new THREE.CylinderGeometry(0.008, 0.008, a.distanceTo(b), 4); geo.translate(0, a.distanceTo(b) / 2, 0); geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); geo.translate(a.x, a.y, a.z); rp.push(geo); }
  g.add(new THREE.Mesh(mergeGeometries(rp), rope));
  // walls to walk into (and to stop bullets, a little: canvas doesn't, but the crates inside do)
  const c = Math.cos(ry), sn = Math.sin(ry), W = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
  const wall = (lx, lz, hw, hd) => { const [wx, wz] = W(lx, lz); aabb(COLLIDE, wx, wz, hw, hd, y - 0.2, y + eave, ry, "wood"); };
  wall(0, -d / 2, w / 2, 0.08); wall(-w / 2, 0, 0.08, d / 2); wall(w / 2, 0, 0.08, d / 2);
  if (open) { wall(-(w / 2 - w * 0.11), d / 2, w * 0.11, 0.08); wall(w / 2 - w * 0.11, d / 2, w * 0.11, 0.08); } else wall(0, d / 2, w / 2, 0.08);
  return { g, W };
}
async function base(stat, place) {
  const B = BASE, M2 = hescoMats(), y0 = height(B.x, B.z);
  // the wall: baskets a metre and a bit square, two gaps
  const sideGeos = [], topGeos = [], S = 1.1, H = 1.45;
  const basket = (x, z) => { const y = height(x, z) - 0.05; const b = new THREE.BoxGeometry(S, H, S); b.translate(x, y + H / 2, z); sideGeos.push(b);
    const t = new THREE.BoxGeometry(S * 0.96, 0.06, S * 0.96); t.translate(x, y + H - 0.01, z); topGeos.push(t);
    COLLIDE.push({ min: new THREE.Vector3(x - S / 2, y - 0.2, z - S / 2), max: new THREE.Vector3(x + S / 2, y + H, z + S / 2), kind: "dirt" });
    BLOCK.push({ min: new THREE.Vector3(x - S / 2, y - 0.2, z - S / 2), max: new THREE.Vector3(x + S / 2, y + H, z + S / 2), kind: "dirt" }); };
  const nx = Math.round(B.hw * 2 / S), nz = Math.round(B.hd * 2 / S);
  for (let i = 0; i <= nx; i++) { const x = B.x - B.hw + i * S;
    if (Math.abs(x - B.x) > 2.3) basket(x, B.z + B.hd);       // the north gate
    basket(x, B.z - B.hd); }
  for (let i = 1; i < nz; i++) { const z = B.z - B.hd + i * S;
    basket(B.x - B.hw, z);
    if (Math.abs(z - (B.z + 3)) > 2.6) basket(B.x + B.hw, z); }  // the east gate, onto the road
  for (const [geos, m] of [[sideGeos, M2.side], [topGeos, M2.top]]) { const ms = new THREE.Mesh(mergeGeometries(geos), m); ms.castShadow = ms.receiveShadow = true; stat.add(ms); }
  // sandbags either side of the north gate, outside
  sandbags(stat, B.x - 3.6, B.z + B.hd + 1.4, 0, 2.6, 4); sandbags(stat, B.x + 3.6, B.z + B.hd + 1.4, 0, 2.6, 4);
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
}

// all the static village merged by material (a handful of draws for the whole village)
function mergeStatic(stat, scene) {
  stat.updateMatrixWorld(true);
  const by = new Map();
  stat.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    // (colours kept where the material uses them, as the sandbags' do; every other extra dropped, so all merge)
    const keep = o.material.vertexColors ? ["position", "normal", "uv", "color"] : ["position", "normal", "uv"];
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(o.matrixWorld); g.morphAttributes = {};
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g);
  });
  for (const [m, geos] of by) {
    const merged = mergeGeometries(geos); if (!merged) continue;
    merged.setAttribute("uv1", merged.attributes.uv);
    const ms = new THREE.Mesh(merged, m); ms.castShadow = ms.receiveShadow = true; ms.name = "village"; scene.add(ms);
  }
}

// ---------------------------------------------------------------------------------------------------- trees
// the Poly Haven trees and shrubs, as instances; far off, a belt of plain low trees to close the horizon
async function instanced(scene, id, mats, { shadow = true } = {}) {
  const src = await prop(id); src.updateMatrixWorld(true);
  src.traverse(o => { if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
    if (o.material.map) o.material.map.anisotropy = 4;
    mats.forEach((m, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld)));
    im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); });
}
const blocked = (x, z, r) => !!houseAt({ x, z }) || COLLIDE.some(b => x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) || Math.abs(x - roadX(z)) < 5;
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
      im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); } });
}
// the trees: Reckoning's own (trees.js) — oaks and birches in the gardens, birch, oak and Scots pine in the shelter belts,
// and the far woods round the fight drawn with fewer boughs; bushes along the belts and fences
async function trees(scene) {
  const KB = [treeGeo(5, true), treeGeo(9, true)];
  const L = [], S = [];
  const TRUNK = { oak: 0.4, birch: 0.16, pine: 0.28, spruce: 0.3 };
  const tree = (x, z, kind, h) => { if (blocked(x, z, 1.5)) return; const y = height(x, z), r = TRUNK[kind] * (h / 12);
    L.push({ x, y, z, h, kind, rot: R(0, 6.28) });
    BLOCK.push({ min: new THREE.Vector3(x - r, y, z - r), max: new THREE.Vector3(x + r, y + h * 0.55, z + r), kind: "wood" });
    COLLIDE.push({ min: new THREE.Vector3(x - r, y, z - r), max: new THREE.Vector3(x + r, y + 3, z + r), kind: "wood" }); };
  const pick = (w) => { let t = rng() * w.reduce((n, [, k]) => n + k, 0); for (const [kind, k] of w) if ((t -= k) <= 0) return kind; return w[0][0]; };
  // gardens: an oak or a birch behind each house
  for (const h of HOUSES) for (let i = 0; i < 2; i++) { const side = Math.sign(h.x - roadX(h.z)) || 1; const k = pick([["oak", 2], ["birch", 1]]); tree(h.x + side * R(5, 14), h.z + R(-9, 9), k, k === "oak" ? R(8, 12) : R(11, 15)); }
  // shelter belts: lines of trees along the field edges, west and east, and one across the south where the squad starts
  const TK = TH.trees.k, belt = () => pick(TH.trees.belt), bh = k => k === "oak" ? R(10, 14) : k === "pine" || k === "spruce" ? R(14, 19) : R(13, 18);
  const wet = z => WATER && Math.abs(z - WATER.z) < WATER.w + 3;
  for (let z = -165; z < 120; z += R(4, 6.5) / TK) { if (wet(z)) continue; let k = belt(); tree(-92 + R(-3, 3), z, k, bh(k)); k = belt(); tree(96 + R(-3, 3), z, k, bh(k)); }
  // (the shelter belt where the squad comes in stays on every front: it hides the base)
  for (let x = -92; x < 92; x += R(3, 4.5)) if (Math.abs(x - roadX(-150)) > 6) { let k = belt(); tree(x, -151 + R(-1.5, 1.5), k, bh(k)); if (rng() < 0.6 * Math.min(1, TK)) { k = belt(); tree(x + R(-1.2, 1.2), -146.5 + R(-1.2, 1.2), k, bh(k) * 0.85); } }
  // woods: stands of trees out in the fields where the land runs to them, never in the village or on the road
  if (TH.trees.woods) for (let i = 0; i < 9000 && L.length < 1100; i++) { const x = R(-180, 180), z = R(-140, 170);
    if (fbm(x * 0.018 + 40, z * 0.018) < 1 - TH.trees.woods * 0.75 || Math.hypot(x * 0.85, z * 0.6) < 68 || Math.abs(x - roadX(z)) < 9 || wet(z) || Math.hypot(x - BASE.x, z - BASE.z) < 32) continue;
    const k = belt(); tree(x, z, k, bh(k)); }
  for (const m of forestInstances(L)) { m.frustumCulled = false; scene.add(m); }
  // bushes along the belts, the fences and the gardens
  for (let i = 0; i < 2400 && S.length < 420; i++) { const x = R(-110, 110), z = R(-170, 110); if (blocked(x, z, 0.8)) continue;
    const near = Math.abs(Math.abs(x) - 94) < 7 || Math.abs(z + 149) < 6 || HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < 16); if (!near) continue;
    S.push({ k: Math.floor(rng() * KB.length), m: new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 6.28)), new THREE.Vector3(R(0.9, 1.6), R(0.7, 1.3), R(0.9, 1.6))) }); }
  plant(scene, KB, S, false);
  // the far woods: a ring well outside the fight, the same trees with fewer boughs
  const far = [];
  // (out past the boundary too, into the haze, so the skyline is a treeline every way you look)
  for (let i = 0; i < 4600; i++) { const a = R(0, Math.PI * 2), r = R(215, 880), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 20; if (Math.abs(x) > 1400 || Math.abs(z) > 1400) continue;
    if (fbm(x * 0.006 + 11, z * 0.006) < 0.42 || Math.hypot(x - BASE.x, z - BASE.z) < 60 || (MOTOR.heli && Math.hypot(x - MOTOR.pad.x, z - MOTOR.pad.z) < 40)) continue; if (Math.abs(x - roadX(z)) < 6) continue;
    const kind = pick([["pine", 3], ["birch", 2], ["oak", 2], ["spruce", 1]]); far.push({ x, y: height(x, z), z, h: kind === "oak" ? R(11, 15) : R(14, 21), kind, rot: R(0, 6.28) }); }
  for (const m of forestInstances(far, true)) { m.frustumCulled = false; m.castShadow = false; scene.add(m); }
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
    if (blocked(x, z, 0.4) || Math.abs(x - roadX(z)) < 3.6) continue;
    const near = Math.hypot(x * 0.8, z * 0.5) < 80 || Math.abs(z + 150) < 25; if (!near && rng() < 0.6) continue;
    if (fbm(x * 0.05, z * 0.05) < 0.36) continue;
    M.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.03, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 3.14)), new THREE.Vector3().setScalar(R(0.7, 1.5))));
  }
  const im = new THREE.InstancedMesh(cross, mat, M.length); M.forEach((m, i) => im.setMatrixAt(i, m));
  im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  scene.userData.grassMat = mat; scene.userData.leafMat = LEAF;
}
