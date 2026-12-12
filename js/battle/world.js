// PEACEKEEPER — the battlefield: a village on the steppe in late autumn, under an overcast sky. Rolling fields, a dirt
// road through the middle, whitewashed and yellow plaster houses with tin and slate roofs, plank fences round the
// gardens, a checkpoint of concrete blocks and sandbags at its southern edge, power poles along the road, orchards
// and shelter belts of trees. Everything solid is also a box in COLLIDE (for walking into) and many in BLOCK (for
// bullets and eyes).
//
// Textures and props: Poly Haven (CC0). Sky: Poly Haven's Kloofendal Overcast (CC0).
import * as THREE from "three";
import { forestInstances, SWAY } from "./trees.js";
import { GLTFLoader } from "../../lib/loaders/GLTFLoader.js";
import { mergeGeometries } from "../../lib/utils/BufferGeometryUtils.js";

export const SIZE = 700;
export const COLLIDE = [], BLOCK = [];   // {min: Vector3, max: Vector3, mat: "wall"|"metal"|"wood"|"dirt"}
export const COVER = [];                  // places to fight from: {p: Vector3, face: yaw toward the south (the attackers)}
let rng = mulberry(7);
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
export const BASE = { x: roadX(-182) - 18, z: -182, hw: 14, hd: 11 };
const baseFlat = (x, z) => (1 - smooth(BASE.hw - 1, BASE.hw + 7, Math.abs(x - BASE.x))) * (1 - smooth(BASE.hd - 1, BASE.hd + 7, Math.abs(z - BASE.z)));
export function height(x, z) {
  const f = baseFlat(x, z);
  return f > 0 ? rawHeight(x, z) * (1 - f) + BASE_H * f : rawHeight(x, z);
}
function rawHeight(x, z) {
  const big = (fbm(x * 0.009 + 3, z * 0.009) - 0.5) * 16, small = (fbm(x * 0.06, z * 0.06) - 0.5) * 0.9;
  const out = smooth(55, 120, Math.hypot(x * 0.85, z * 0.6));          // 0 in the village, 1 out in the fields
  let h = big * (0.18 + 0.82 * out) + small;
  const dr = Math.abs(x - roadX(z)), rk = 1 - smooth(3, 7.5, dr);       // the road: smoothed and worn down a little
  h = h * (1 - rk * 0.7) - rk * 0.18;
  return h;
}
const BASE_H = rawHeight(BASE.x, BASE.z) + 0.05;
const splatAt = (x, z) => {
  const road = 1 - smooth(1.5, 3.0, Math.abs(x - roadX(z)));
  const mud = smooth(0.58, 0.72, fbm(x * 0.03 + 9, z * 0.03)) * 0.8;
  const dry = smooth(0.35, 0.75, fbm(x * 0.015 - 4, z * 0.015 + 2));
  return [road, mud, dry];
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
  rng = mulberry(7);
  COLLIDE.length = BLOCK.length = COVER.length = 0;
  step(0.1, "SURVEYING TERRAIN");
  const sky = await loadHDR("models/tex/sky.hdr");
  scene.background = sky; scene.backgroundIntensity = 0.72; scene.backgroundBlurriness = 0.0;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(sky).texture; scene.environmentIntensity = 0.75; pm.dispose();
  scene.fog = new THREE.FogExp2(0xa3a9ac, 0.0029);
  // the light: a high, veiled sun from the south-west, the sky's grey from everywhere
  const sun = new THREE.DirectionalLight(0xfff1de, 2.1); sun.position.set(-60, 90, -50);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); const sc = sun.shadow.camera; sc.left = sc.bottom = -55; sc.right = sc.top = 55; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xb9c4cc, 0x4a4434, 0.55));
  terrain(scene);
  step(0.25, "BUILDING VILLAGE");
  const stat = new THREE.Group(); village(stat);
  step(0.4, "PLACING COVER");
  await props(scene, stat);
  mergeStatic(stat, scene);
  step(0.5, "PLANTING TREES");
  await trees(scene);
  grass(scene);
  return { sun };
}

function terrain(scene) {
  const N = 350, g = new THREE.PlaneGeometry(SIZE, SIZE, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, sp = new Float32Array(p.count * 3), uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z)); const s = splatAt(x, z); sp.set(s, i * 3); uv.setXY(i, x / 4, z / 4); }
  g.setAttribute("splat", new THREE.BufferAttribute(sp, 3)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: tex("leafy_grass", "diff"), normalMap: tex("leafy_grass", "nor"), roughness: 0.97, metalness: 0, normalScale: new THREE.Vector2(0.8, 0.8) });
  const T2 = { tDry: tex("sparse_grass", "diff"), tRoad: tex("dirt", "diff"), tMud: tex("brown_mud_02", "diff") };
  m.onBeforeCompile = sh => {
    for (const k in T2) sh.uniforms[k] = { value: T2[k] };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 splat; varying vec3 vSplat; varying vec3 vWp;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvSplat = splat; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tDry, tRoad, tMud; varying vec3 vSplat; varying vec3 vWp;")
      .replace("#include <map_fragment>", `
        vec2 wuv = vWp.xz / 4.0;
        vec3 gA = texture2D(map, wuv).rgb, gB = texture2D(map, wuv * 0.23 + 0.31).rgb;
        vec3 grass = mix(gA, gB, 0.35);
        vec3 dry = texture2D(tDry, wuv * 0.8 + 0.17).rgb * vec3(1.08, 1.0, 0.82);
        float rx = 5.0 * sin(vWp.z * 0.011) + 2.0 * sin(vWp.z * 0.031 + 1.0);
        vec3 road = texture2D(tRoad, vec2((vWp.x - rx) / 6.0 + 0.5, vWp.z / 6.0)).rgb;
        vec3 mud = texture2D(tMud, wuv * 0.7).rgb;
        road = mix(vec3(dot(road, vec3(0.3, 0.59, 0.11))), road, 0.5) * vec3(0.92, 0.9, 0.86);
        vec3 col = mix(grass, dry, vSplat.z * 0.45);
        col = mix(col, mud, vSplat.y);
        col = mix(col, road, smoothstep(0.0, 1.0, vSplat.x));
        // (big, slow changes of colour across the fields, so no copy of the texture is seen twice)
        float macro = texture2D(map, vWp.xz * 0.0071).g; col *= 0.82 + macro * 0.42;
        diffuseColor.rgb *= col;`);
  };
  const t = new THREE.Mesh(g, m); t.receiveShadow = true; t.name = "terrain"; scene.add(t);
}

// ---- houses
const WALLS = ["white_rough_plaster", "painted_plaster_wall", "blue_plaster_weathered", "yellow_plaster", "white_rough_plaster"];
const ROOFS = ["rusty_corrugated_iron", "grey_roof_01"];
const glassMat = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.2 });
const frameMats = [0x3d6e9a, 0xe7e4da, 0x4f7a54].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1 });
const add = (parent, geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
function aabb(list, cx, cz, hw, hd, y0, y1, ry, kind) {
  const sw = Math.abs(Math.cos(ry)) > 0.5; const ex = sw ? hw : hd, ez = sw ? hd : hw;
  list.push({ min: new THREE.Vector3(cx - ex, y0, cz - ez), max: new THREE.Vector3(cx + ex, y1, cz + ez), kind });
}
function house(parent, x, z, ry, o = {}) {
  const w = o.w || R(8, 11), d = o.d || R(6.5, 8), h = o.h || R(2.9, 3.3), y = height(x, z) - 0.1;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const wall = pbr(o.wall || WALLS[Math.floor(rng() * WALLS.length)]), roofM = pbr(o.roof || ROOFS[Math.floor(rng() * ROOFS.length)], { side: THREE.DoubleSide });
  const fr = frameMats[Math.floor(rng() * frameMats.length)];
  // the walls on a plinth a metre deep (the ground slopes under some), and the plinth's darker band
  add(g, boxGeo(w, h + 1, d), wall, 0, (h + 1) / 2 - 1, 0);
  add(g, boxGeo(w + 0.08, 0.5, d + 0.08), pbr("red_brick_03"), 0, -0.1, 0);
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
  // windows on the long sides, a door at the front
  const nwin = Math.max(2, Math.floor(w / 3));
  for (const s of [-1, 1]) for (let i = 0; i < nwin; i++) {
    const wx = -w / 2 + (i + 0.5) * (w / nwin); if (s === 1 && Math.abs(wx) < 1) continue;
    window_(g, wx, h * 0.55, s * (d / 2), s, fr);
  }
  const door = add(g, boxGeo(1.0, 2.1, 0.08), pbr("weathered_planks"), 0.9, 1.05, d / 2 + 0.02);
  add(g, boxGeo(1.6, 0.12, 1.2), pbr("red_brick_03"), 0.9, 0.06, d / 2 + 0.6);
  // what it is to the game: a solid box, a wall for bullets; and cover along its corners
  aabb(COLLIDE, x, z, w / 2, d / 2, y - 1, y + h + rise, ry, "wall"); aabb(BLOCK, x, z, w / 2, d / 2, y - 1, y + h + rise * 0.7, ry, "wall");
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
// sandbags: a curved wall of them, three rows high
let SANDBAG = null;
function sandbags(parent, x, z, ry, len = 3.2, rows = 5) {
  const g = []; const m = SANDBAG || (SANDBAG = new THREE.MeshStandardMaterial({ color: 0x9c8a66, roughness: 1, normalMap: tex("brown_mud_02", "nor"), normalScale: new THREE.Vector2(0.6, 0.6) }));
  const base = new THREE.SphereGeometry(0.5, 10, 6); base.scale(0.62, 0.22, 0.36);
  const y0 = height(x, z), c = Math.cos(ry), s = Math.sin(ry);
  for (let r = 0; r < rows; r++) for (let i = 0; i < Math.floor(len / 0.6); i++) {
    const lx = -len / 2 + (i + (r % 2) * 0.5) * 0.6 + 0.3; if (lx > len / 2) continue;
    const b = base.clone(); b.rotateY(ry + R(-0.12, 0.12)); b.translate(x + lx * c + R(-0.02, 0.02), y0 + 0.1 + r * 0.19, z - lx * s + R(-0.02, 0.02)); g.push(b);
  }
  const ms = new THREE.Mesh(mergeGeometries(g), m); ms.castShadow = ms.receiveShadow = true; parent.add(ms);
  aabb(COLLIDE, x, z, len / 2, 0.3, y0 - 0.2, y0 + rows * 0.19 + 0.1, ry, "dirt"); aabb(BLOCK, x, z, len / 2, 0.3, y0 - 0.2, y0 + rows * 0.19 + 0.05, ry, "dirt");
  COVER.push({ p: new THREE.Vector3(x + Math.sin(ry) * 0.9, 0, z + Math.cos(ry) * 0.9), low: true });
}

// the village: houses either side of the road, gardens fenced, sheds behind, a big tin barn to the east, a shelled house
export const HOUSES = [];
function village(stat) {
  const rows = [-48, -28, -8, 14, 34, 54];
  rows.forEach((z, i) => {
    for (const side of [-1, 1]) {
      if (rng() < 0.12) continue;
      const rx = roadX(z), x = rx + side * R(15, 19), ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const ruined = (i === 2 && side === 1) || (i === 4 && side === -1);
      house(stat, x, z + R(-2, 2), ry, { ruined }); HOUSES.push(new THREE.Vector3(x, 0, z));
      // the garden: a picket fence along the road with a gate, and the sides back to the shed
      const fx = rx + side * 7.5;
      fence(stat, fx, z - 8.5, fx, z + 8.5, 0.5);
      fence(stat, fx, z - 8.5, fx + side * 22, z - 8.5);
      if (rng() < 0.75) shed(stat, x + side * 9, z + R(-4, 4), ry + R(-0.1, 0.1));
    }
  });
  // second row, set back
  for (const [x, z] of [[-48, -20], [-44, 22], [46, -36], [52, 44]]) { house(stat, x, z, R(0, 2) < 1 ? 0 : Math.PI / 2); HOUSES.push(new THREE.Vector3(x, 0, z)); }
  // the barn
  { const x = 46, z = 6, y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z); stat.add(g);
    add(g, boxGeo(12, 6.5, 24), pbr("rusty_corrugated_iron", { metal: true }), 0, 2.75, 0);
    add(g, boxGeo(12.6, 0.06, 24.6), pbr("grey_roof_01"), 0, 6.05, 0);
    add(g, boxGeo(0.06, 4, 5), darkMat, -6.02, 2, 0);
    COLLIDE.push({ min: new THREE.Vector3(x - 6, y - 1, z - 12), max: new THREE.Vector3(x + 6, y + 6, z + 12), kind: "metal" });
    BLOCK.push({ min: new THREE.Vector3(x - 6, y - 1, z - 12), max: new THREE.Vector3(x + 6, y + 6, z + 12), kind: "metal" });
    COVER.push({ p: new THREE.Vector3(x - 6.8, 0, z - 12.8) }, { p: new THREE.Vector3(x + 6.8, 0, z - 12.8) }); }
  // the checkpoint at the southern edge: sandbags either side of the road, more in the village
  const cz = -66, cx = roadX(cz);
  sandbags(stat, cx - 6, cz, 0, 4); sandbags(stat, cx + 6, cz, 0, 4); sandbags(stat, cx - 9.5, cz + 2, -0.6, 3);
  sandbags(stat, cx + 3, 0, 0.2, 3.2); sandbags(stat, cx - 4, 26, -0.1, 3.6); sandbags(stat, 30, -20, 0.4, 3.2); sandbags(stat, -30, 4, -0.3, 3.2);
  // the attackers' side too: a low wall of them by the trees where the squad comes in
  sandbags(stat, roadX(-118) + 9, -118, 0, 3.6);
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
  // the power line along the east side of the road, its wires sagging between poles
  const tops = [];
  for (let z = -170; z <= 130; z += 34) { const x = roadX(z) + 10.5;
    await place("modular_electricity_poles", x, z, Math.PI / 2, 1, { only: /^preset_02_/, shift: new THREE.Vector3(4.5, 0, 0), box: [0.15, 0.15, 6], kind: "wood", block: false });
    tops.push(new THREE.Vector3(x, height(x, z) + 5.75, z)); }
  const wm = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }), wires = [];
  for (let i = 0; i < tops.length - 1; i++) for (const off of [-0.55, 0, 0.55]) {
    const a = tops[i].clone().add(new THREE.Vector3(off, 0, 0)), b = tops[i + 1].clone().add(new THREE.Vector3(off, 0, 0)), pts = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push(a.clone().lerp(b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.9, 0))); }
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 4));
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
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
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
const blocked = (x, z, r) => COLLIDE.some(b => x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) || Math.abs(x - roadX(z)) < 5;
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
  const belt = () => pick([["birch", 3], ["oak", 2], ["pine", 2]]), bh = k => k === "oak" ? R(10, 14) : k === "pine" ? R(14, 19) : R(13, 18);
  for (let z = -165; z < 120; z += R(4, 6.5)) { let k = belt(); tree(-92 + R(-3, 3), z, k, bh(k)); k = belt(); tree(96 + R(-3, 3), z, k, bh(k)); }
  for (let x = -92; x < 92; x += R(3, 4.5)) if (Math.abs(x - roadX(-150)) > 6) { let k = belt(); tree(x, -151 + R(-1.5, 1.5), k, bh(k)); if (rng() < 0.6) { k = belt(); tree(x + R(-1.2, 1.2), -146.5 + R(-1.2, 1.2), k, bh(k) * 0.85); } }
  for (const m of forestInstances(L)) { m.frustumCulled = false; scene.add(m); }
  // bushes along the belts, the fences and the gardens
  for (let i = 0; i < 2400 && S.length < 420; i++) { const x = R(-110, 110), z = R(-170, 110); if (blocked(x, z, 0.8)) continue;
    const near = Math.abs(Math.abs(x) - 94) < 7 || Math.abs(z + 149) < 6 || HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < 16); if (!near) continue;
    S.push({ k: Math.floor(rng() * KB.length), m: new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 6.28)), new THREE.Vector3(R(0.9, 1.6), R(0.7, 1.3), R(0.9, 1.6))) }); }
  plant(scene, KB, S, false);
  // the far woods: a ring well outside the fight, the same trees with fewer boughs
  const far = [];
  for (let i = 0; i < 900; i++) { const a = R(0, Math.PI * 2), r = R(215, 320), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 20; if (Math.abs(x - roadX(z)) < 6) continue;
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
