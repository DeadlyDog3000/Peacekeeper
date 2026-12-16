// PEACEKEEPER — the missions: everything a battle can be about besides clearing the town, taking the cache, killing the
// commander and holding the crossroads (those are in battle.js). Each kind lays its own things in the town, says what's
// to be done next, and decides when it's won or lost:
//   demolition  three dumps, a charge on each          silence   three mortar pits shelling you, a charge on each
//   comms       the radio mast, then home              documents one of four houses has the papers, then home
//   rescue      a prisoner, brought home alive         snatch    their officer, brought home alive
//   pilot       a wounded pilot at his wreck, held     hold3     three positions taken, one by one
//   convoy      three trucks coming through            recon     three things seen and reported, then home
//   defuse      four charges under the town, a clock   recover   a Humvee they took, driven home
// In co-op the host runs it; his guests are sent the words, the marks and the things (net(), take()), and what they do
// with F is told back to him (use()).
import * as THREE from "three";
import * as FX from "./fx.js";
import * as V from "./vehicles.js";
import { height, roadX, COVER, HOUSES, BASE, COLLIDE, WATER, inCompound, INTERIORS, roofAt } from "./world.js";
import { explode, TARGETS } from "./threats.js";
import * as DO from "./doors.js";
import { placeHumvee } from "./drive.js";
import * as C from "../campaign.js";

const R = Math.random, UP = new THREE.Vector3(0, 1, 0), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const KINDS = ["demolition", "silence", "comms", "documents", "rescue", "snatch", "pilot", "hold3", "convoy", "recon", "defuse", "recover", "story"];
let B = null;
const MI = { on: false, kind: null, pts: [], props: [], step: 0, t: 0, said: 0, home: false, man: null, hold: 0, at: null, trucks: [], clock: 0, guest: null };
if (typeof window !== "undefined") window.__mi = MI;
export const missionOn = () => MI.on;

// ---------------------------------------------------------------------------------------------------- the things
let MT = null;
const mats = () => MT || (MT = (() => { const m = (color, roughness = 0.85, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  return { od: m(0x4a5136), dark: m(0x24261f, 0.8), steel: m(0x3c3f42, 0.5, 0.7), grey: m(0x74777a, 0.6, 0.5), wood: m(0x6b573d, 0.95), tarp: m(0x3a412f, 0.98, 0, { side: THREE.DoubleSide }), rubber: m(0x17171a, 0.95), glass: m(0x1c262c, 0.12, 0.3),
    bag: m(0x8d8060, 1), paper: m(0xd8d2bf, 0.95), red: m(0x7a2018, 0.7), yellow: m(0xb28a2a, 0.7), canvas: m(0x555b3f, 1, 0, { side: THREE.DoubleSide }), led: new THREE.MeshBasicMaterial({ color: 0xff3020 }), flagR: m(0xa32a22, 0.95, 0, { side: THREE.DoubleSide }), flagB: m(0x2f6fb5, 0.95, 0, { side: THREE.DoubleSide }), flagY: m(0xe0c040, 0.95, 0, { side: THREE.DoubleSide }), char: m(0x1b1a18, 1) }; })());
const put = (geo, mat, x, y, z, g, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const box = (w, h, d, mat, x, y, z, g, rx = 0, ry = 0, rz = 0) => put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, g, rx, ry, rz);
const cyl = (r0, r1, h, mat, x, y, z, g, n = 14, rx = 0, ry = 0, rz = 0) => put(new THREE.CylinderGeometry(r0, r1, h, n), mat, x, y, z, g, rx, ry, rz);
// a rod from one place to another
const rod = (a, b, r, mat, g, n = 6) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), n), mat); o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); o.castShadow = true; g.add(o); return o; };
const crate = (w, h, d, x, y, z, g, ry = 0) => { const T = mats(), c = new THREE.Group(); c.position.set(x, y, z); c.rotation.y = ry; g.add(c); box(w, h, d, T.od, 0, h / 2, 0, c);
  for (const s of [-1, 1]) { box(0.03, h + 0.012, d + 0.02, T.wood, s * w * 0.32, h / 2, 0, c); box(0.02, 0.05, 0.14, T.dark, s * (w / 2 + 0.012), h * 0.62, 0, c); } box(w + 0.012, 0.018, d + 0.012, T.dark, 0, h * 0.78, 0, c); return c; };
const MAKE = {
  // an ammunition and fuel dump: crates two high, drums, shells in their tubes, a net over half of it
  dump(g) { const T = mats(); crate(1.1, 0.4, 0.55, 0, 0, 0, g); crate(1.1, 0.4, 0.55, 0.04, 0.4, 0.02, g, 0.05); crate(1.1, 0.4, 0.55, 0.02, 0, 0.64, g, -0.04); crate(0.7, 0.32, 0.45, -0.95, 0, 0.3, g, 0.5);
    for (const [x, z, t] of [[1.0, 0.05, 0], [1.05, 0.68, 0], [1.62, 0.36, 1]]) { const d = cyl(0.29, 0.29, 0.88, t ? T.red : T.od, x, 0.44, z, g, 20); for (const y of [-0.29, 0, 0.29]) put(new THREE.TorusGeometry(0.292, 0.011, 6, 24), T.dark, 0, y, 0, d, Math.PI / 2); cyl(0.03, 0.03, 0.03, T.steel, 0.16, 0.45, 0, d, 10); }
    for (let i = 0; i < 4; i++) cyl(0.075, 0.075, 0.7, T.dark, -0.35 + i * 0.17, 0.47 + (i % 2) * 0.01, 0.66, g, 12, Math.PI / 2);
    const t = put(new THREE.PlaneGeometry(1.9, 1.5, 10, 8), T.tarp, 0.05, 0.9, 0.2, g, -Math.PI / 2 + 0.12); const a = t.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, -Math.pow(Math.max(0, Math.abs(x) - 0.5), 1.4) * 1.3 - Math.pow(Math.max(0, Math.abs(y) - 0.35), 1.4) * 1.2 + Math.sin(x * 9 + y * 5) * 0.012); } t.geometry.computeVertexNormals(); return { r: 1.2, h: 1 }; },
  // a mortar in its pit: the tube on its plate and bipod, rounds beside it, a ring of bags open to the south
  mortar(g) { const T = mats(), el = 0.32; cyl(0.3, 0.34, 0.05, T.steel, 0, 0.03, 0.1, g, 24);
    const base = V3(0, 0.06, 0.1), top = base.clone().add(V3(0, Math.cos(el), -Math.sin(el)).multiplyScalar(1.22)); const tube = rod(base, top, 0.052, T.od, g, 20); void tube; const c = base.clone().lerp(top, 0.66); rod(c.clone().add(V3(0, -0.03, 0)), c.clone().add(V3(0, 0.03, 0.01)), 0.066, T.steel, g, 18);
    for (const s of [-1, 1]) rod(c, V3(s * 0.34, 0, -0.62), 0.016, T.steel, g, 8); rod(V3(-0.2, 0.36, -0.46), V3(0.2, 0.36, -0.46), 0.01, T.steel, g); box(0.1, 0.09, 0.06, T.dark, 0.1, c.y + 0.05, c.z - 0.02, g);
    for (let i = 0; i < 5; i++) { const s = new THREE.Group(); s.position.set(0.75 + (i % 3) * 0.13, 0, 0.25 + Math.floor(i / 3) * 0.16); g.add(s); cyl(0.041, 0.041, 0.2, T.od, 0, 0.27, 0, s, 12); cyl(0.012, 0.041, 0.09, T.yellow, 0, 0.415, 0, s, 12); cyl(0.04, 0.014, 0.1, T.od, 0, 0.12, 0, s, 12); cyl(0.028, 0.028, 0.07, T.dark, 0, 0.035, 0, s, 8); } crate(0.8, 0.28, 0.4, -0.95, 0, 0.35, g, 0.3); crate(0.8, 0.28, 0.4, -0.93, 0.28, 0.36, g, 0.36);
    const bg = new THREE.SphereGeometry(0.5, 12, 8); for (let row = 0; row < 3; row++) for (let i = 0; i < 17; i++) { const a = Math.PI * 1.22 * ((i + (row % 2) * 0.5) / 16) - Math.PI * 0.11, q = put(bg, T.bag, Math.cos(a) * 2, 0.1 + row * 0.18, Math.sin(a) * 2, g, 0, -a + Math.PI / 2, 0); q.scale.set(0.62, 0.22, 0.34); } return { r: 0.5, h: 1 }; },
  // the radio mast: a lattice twelve metres high on three guys, its dishes and whips, the set and its generator at the foot
  mast(g) { const T = mats(), H = 12.5, w = y => 0.28 - y * 0.009, P = (k, y) => { const a = k * Math.PI * 2 / 3; return V3(Math.cos(a) * w(y), y, Math.sin(a) * w(y)); }, M = new THREE.Group(); M.name = "tower"; g.add(M);
    for (let k = 0; k < 3; k++) { rod(P(k, 0), P(k, H), 0.022, T.grey, M, 8); for (let y = 0; y < H - 0.1; y += 0.78) { rod(P(k, y), P((k + 1) % 3, y + 0.78), 0.009, T.grey, M, 5); rod(P(k, y), P((k + 1) % 3, y), 0.009, T.grey, M, 5); } const a = k * Math.PI * 2 / 3 + 0.5; rod(V3(0, H * 0.86, 0), V3(Math.cos(a) * 5.2, 0.05, Math.sin(a) * 5.2), 0.008, T.dark, M, 5); box(0.1, 0.3, 0.1, T.steel, Math.cos(a) * 5.2, 0.1, Math.sin(a) * 5.2, g); }
    cyl(0.012, 0.016, 2.6, T.dark, 0, H + 1.3, 0, M, 8); for (const [y, a, r] of [[H * 0.93, 0.4, 0.42], [H * 0.82, 2.6, 0.32]]) { const d = put(new THREE.SphereGeometry(r, 22, 8, 0, 7, 0, 0.95), T.grey, Math.cos(a) * 0.42, y, Math.sin(a) * 0.42, M, 0, -a, Math.PI / 2); d.material = T.grey.clone(); d.material.side = THREE.DoubleSide; } for (const s of [-1, 1]) cyl(0.008, 0.008, 1.7, T.dark, s * 0.36, H * 0.74, 0, M, 6);
    crate(0.95, 0.62, 0.6, 0.95, 0, 0.35, g, 0.2); box(0.7, 0.4, 0.06, T.dark, 0.98, 0.36, 0.03, g, 0, 0.2); for (let i = 0; i < 3; i++) box(0.05, 0.05, 0.02, i ? T.yellow : T.led, 0.78 + i * 0.12, 0.45, -0.02 + i * -0.025, g); box(0.9, 0.55, 0.55, T.red, -1.1, 0.34, 0.5, g, 0, -0.3); cyl(0.04, 0.04, 0.5, T.steel, -1.4, 0.8, 0.45, g, 10); rod(V3(0.6, 0.05, 0.3), V3(-0.8, 0.05, 0.45), 0.015, T.rubber, g); return { r: 0.5, h: 3 }; },
  // a demolition charge: an explosive crate, its leads, the battery and the clock
  bomb(g) { const T = mats(); crate(0.62, 0.3, 0.42, 0, 0, 0, g); for (let i = 0; i < 6; i++) cyl(0.032, 0.032, 0.34, i % 2 ? T.red : T.paper, -0.18 + i * 0.07, 0.335, 0, g, 12, Math.PI / 2); box(0.5, 0.012, 0.06, T.dark, 0, 0.37, 0.08, g); box(0.5, 0.012, 0.06, T.dark, 0, 0.37, -0.08, g); box(0.16, 0.06, 0.1, T.dark, 0.02, 0.4, 0, g); box(0.11, 0.035, 0.004, T.led, 0.02, 0.405, 0.052, g).name = "led";
    for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V3(0.02 + s * 0.06, 0.41, 0), V3(s * 0.2, 0.5, 0.05), V3(s * 0.3, 0.34, 0.14), V3(s * 0.24, 0.3, 0.02)]); put(new THREE.TubeGeometry(c, 16, 0.005, 6), s > 0 ? T.red : T.yellow, 0, 0, 0, g); } return { r: 0.35, h: 0.5 }; },
  // a field desk: papers, a map, a laptop, a lamp
  desk(g) { const T = mats(); box(1.15, 0.035, 0.62, T.wood, 0, 0.74, 0, g); for (const sx of [-1, 1]) { rod(V3(sx * 0.5, 0, -0.26), V3(sx * 0.5, 0.74, 0.24), 0.014, T.steel, g); rod(V3(sx * 0.5, 0, 0.26), V3(sx * 0.5, 0.74, -0.24), 0.014, T.steel, g); }
    box(0.34, 0.015, 0.24, T.dark, -0.28, 0.768, 0, g); box(0.34, 0.22, 0.012, T.dark, -0.28, 0.875, -0.125, g, -0.2); box(0.31, 0.19, 0.004, T.glass, -0.28, 0.876, -0.118, g, -0.2); for (let i = 0; i < 5; i++) box(0.21, 0.003, 0.297, T.paper, 0.16 + (i % 3) * 0.09, 0.762 + i * 0.003, 0.02 - (i % 2) * 0.05, g, 0, i * 0.4 - 0.7); box(0.28, 0.06, 0.36, T.od, 0.4, 0.79, -0.02, g, 0, 0.2).name = "case"; cyl(0.05, 0.06, 0.02, T.dark, 0.02, 0.767, -0.22, g, 14); rod(V3(0.02, 0.77, -0.22), V3(0.02, 1.02, -0.2), 0.006, T.steel, g); cyl(0.025, 0.06, 0.06, T.dark, 0.02, 1.03, -0.18, g, 14, 0.4); return { r: 0.45, h: 0.8 }; },
  // a position's flag: red till it's yours
  flag(g) { const T = mats(); cyl(0.028, 0.034, 5, T.grey, 0, 2.5, 0, g, 10); const f = new THREE.PlaneGeometry(1.35, 0.85, 16, 6); f.translate(0.69, 0, 0); const red = put(f, T.flagR, 0, 4.5, 0, g), b1 = put(new THREE.PlaneGeometry(1.35, 0.425, 16, 3).translate(0.69, 0.2125, 0), T.flagB, 0, 4.5, 0, g), b2 = put(new THREE.PlaneGeometry(1.35, 0.425, 16, 3).translate(0.69, -0.2125, 0), T.flagY, 0, 4.5, 0, g); red.name = "red"; b1.name = b2.name = "blue"; b1.visible = b2.visible = false; return { r: 0.1, h: 3 }; },
  // a helicopter down: broken on her side, burnt
  wreck(g) { const m = V.bird("ua"); if (m) { g.add(m.g); m.g.rotation.set(0.12, 0.6, 0.95); m.g.position.set(0, 0.75, 0); m.g.traverse(o => { if (o.isMesh) { const L = Array.isArray(o.material) ? o.material : [o.material], n = L.map(q => { const c = q.clone(); if (c.color) c.color.multiplyScalar(0.42); c.roughness = 1; return c; }); o.material = Array.isArray(o.material) ? n : n[0]; o.castShadow = true; } }); } const T = mats(); rod(V3(2.6, 0.1, 1.2), V3(5.4, 0.3, 2.6), 0.07, T.char, g); rod(V3(-2, 0.08, -2.2), V3(-4.6, 0.1, -3.1), 0.07, T.char, g); for (let i = 0; i < 7; i++) box(0.2 + R() * 0.5, 0.05, 0.2 + R() * 0.4, T.char, (R() - 0.5) * 9, 0.05, (R() - 0.5) * 9, g, R(), R() * 6, R()); return { r: 1.5, h: 2 }; },
  // a lorry: six wheels, bonnet and cab, canvas over the hoops behind
  uav(g) { const T = mats(); const d = new THREE.Group(); d.position.set(0, 0.32, 0); d.rotation.set(0.32, 0, 0.18); g.add(d);
    cyl(0.13, 0.1, 1.9, T.grey, 0, 0, 0, d, 12, Math.PI / 2); cyl(0.13, 0.02, 0.3, T.grey, 0, 0, 1.08, d, 12, Math.PI / 2); box(2.9, 0.035, 0.34, T.od, -0.55, 0.12, 0.15, d, 0, 0, 0.05); box(0.9, 0.03, 0.28, T.od, 0.95, 0.05, 0.12, d, 0, 0.5, -0.35);
    box(0.03, 0.28, 0.24, T.od, 0, 0.17, -0.86, d); box(0.7, 0.025, 0.18, T.od, 0, 0.06, -0.88, d); cyl(0.04, 0.04, 0.08, T.dark, 0, 0, -0.98, d, 8, Math.PI / 2); box(0.03, 0.42, 0.05, T.dark, 0, 0, -1.03, d, 0, 0, 0.7);
    box(0.9, 0.03, 0.3, T.od, 1.35, 0.02, -0.7, g, 0.05, 1.1, 0.08);
    const sc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 20), new THREE.MeshBasicMaterial({ color: 0x0c0b0a, transparent: true, opacity: 0.55, depthWrite: false })); sc.rotation.x = -Math.PI / 2; sc.position.y = 0.04; g.add(sc);
    return { r: 1.2, h: 0.6 }; },
  truck(g) { const T = mats(); box(0.9, 0.2, 7, T.dark, 0, 0.78, 0, g); for (const s of [-1, 1]) { for (const z of [2.35, -1.35, -2.6]) { const w = new THREE.Group(); w.position.set(s * 1.02, 0.56, z); w.name = "wheel"; g.add(w); cyl(0.56, 0.56, 0.34, T.rubber, 0, 0, 0, w, 24, 0, 0, Math.PI / 2); cyl(0.27, 0.27, 0.36, T.od, 0, 0, 0, w, 16, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) cyl(0.025, 0.025, 0.4, T.steel, 0, Math.cos(i * Math.PI / 3) * 0.15, Math.sin(i * Math.PI / 3) * 0.15, w, 6, 0, 0, Math.PI / 2); } box(0.5, 0.07, 1.4, T.od, s * 0.98, 1.2, 2.35, g); box(0.5, 0.34, 0.06, T.od, s * 0.98, 1.05, 1.64, g, 0.3); const l = cyl(0.11, 0.11, 0.06, T.glass, s * 0.82, 1.25, 3.5, g, 16, Math.PI / 2); void l; box(0.3, 0.4, 0.9, T.dark, s * 0.75, 0.75, 0.3, g); box(0.06, 0.28, 0.18, T.dark, s * 1.28, 2.05, 1.5, g); }
    box(1.25, 0.72, 1.55, T.od, 0, 1.35, 2.65, g); box(1.3, 0.06, 1.6, T.od, 0, 1.73, 2.62, g, 0.05); for (let i = 0; i < 7; i++) box(0.045, 0.5, 0.03, T.dark, -0.39 + i * 0.13, 1.32, 3.44, g); box(2.3, 0.26, 0.18, T.dark, 0, 0.82, 3.62, g);
    box(2.1, 0.95, 1.4, T.od, 0, 1.45, 1.15, g); box(2.02, 0.75, 0.06, T.glass, 0, 2.2, 1.78, g, -0.12); for (const s of [-1, 0, 1]) box(0.07, 0.78, 0.09, T.od, s, 2.2, 1.79, g, -0.12); for (const s of [-1, 1]) { box(0.05, 0.7, 1.2, T.glass, s * 1.02, 2.2, 1.12, g); box(0.07, 0.75, 0.1, T.od, s * 1.02, 2.2, 0.52, g); box(0.03, 0.02, 0.16, T.steel, s * 1.07, 1.75, 0.8, g); } box(2.14, 0.08, 1.5, T.od, 0, 2.62, 1.12, g); box(2.1, 0.8, 0.06, T.od, 0, 2.2, 0.46, g);
    box(2.36, 0.12, 4.2, T.wood, 0, 1.2, -1.75, g); for (const s of [-1, 1]) { box(0.06, 0.6, 4.2, T.od, s * 1.16, 1.55, -1.75, g); for (let i = 0; i < 5; i++) box(0.08, 0.64, 0.07, T.dark, s * 1.17, 1.55, -3.7 + i * 0.98, g); } box(2.36, 0.6, 0.06, T.od, 0, 1.55, -3.85, g);
    const cv = new THREE.CylinderGeometry(1.18, 1.18, 4.16, 22, 10, true, -Math.PI / 2, Math.PI); cv.rotateX(-Math.PI / 2); { const a = cv.attributes.position; for (let i = 0; i < a.count; i++) { const sag = Math.cos(a.getZ(i) * Math.PI * 2 / 1.04) * 0.02; a.setY(i, Math.abs(a.getY(i)) * 0.95 - (a.getY(i) > 0.3 ? 0.02 - sag : 0)); } cv.computeVertexNormals(); } put(cv, T.canvas, 0, 1.84, -1.75, g); return { r: 0, h: 0 }; },
};
const shade = m => { m.traverse(o => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(() => mats().char) : mats().char; } }); };
let pid = 0;
function prop(type, p, ry = 0) {
  const g = new THREE.Group(), q = MAKE[type](g) || {}; g.position.set(p.x, roofAt(p.x, p.z) ?? height(p.x, p.z), p.z); g.rotation.y = ry; B.scene.add(g);
  const o = { id: ++pid, type, g, p: g.position, ry, gone: 0, mix: 0 }; MI.props.push(o);
  if (q.r && !MI.guest) { o.box = { min: V3(p.x - q.r, g.position.y - 0.2, p.z - q.r), max: V3(p.x + q.r, g.position.y + q.h, p.z + q.r), kind: type === "dump" || type === "bomb" ? "wood" : "metal" }; COLLIDE.push(o.box); }
  return o;
}
// taken away (1), or left as it is but done with (2: a flag turned, a light out)
function gone(o, how = 1) { if (o.gone) return; o.gone = how; if (how === 1) { if (o.type === "mast") { o.fall = 0.001; return; } B.scene.remove(o.g); if (o.box) { o.box.min.y = o.box.max.y = -99; } }
  if (o.type === "flag") o.g.traverse(m => { if (m.name === "red") m.visible = false; if (m.name === "blue") m.visible = true; });
  if (o.type === "bomb") o.g.traverse(m => { if (m.name === "led") m.visible = false; });
  if (o.type === "desk") o.g.traverse(m => { if (m.name === "case") m.visible = false; });
  if (o.type === "truck") shade(o.g); }

// ---------------------------------------------------------------------------------------------------- where things go
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const shuffle = a => a.map(v => [R(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
const wet = p => WATER && Math.abs(p.z - WATER.z) < WATER.w + 4;
// ground with nothing standing on it, `r` round, as near `p` as can be
const open = (x, z, r) => !wet({ x, z }) && !inCompound(x, z, r + 1) && !COLLIDE.some(b => x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r && b.max.y > height(x, z) + 0.25);
function clear(p, r, road = 4.5) { for (let k = 0; k < 160; k++) { const a = R() * 6.283, d = k ? 0.4 + k * 0.06 : 0, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.abs(x - roadX(z)) < road || !open(x, z, r)) continue; return V3(x, 0, z); } return p.clone(); }
// n rooms, each in a house of its own: a place by an end wall, clear of the men in there and of the door, facing the room
function rooms(n, z0, z1) {
  const out = []; for (const F of shuffle(INTERIORS)) { if (F.hw === undefined || F.z < z0 || F.z > z1 || Math.abs(F.x) > 130 || inCompound(F.x, F.z, 2)) continue;
    for (let k = 0; k < 40; k++) { const s = R() < 0.5 ? -1 : 1, lx = s * (F.hw - 0.5), lz = (R() - 0.5) * 2 * (F.hd - 1), p = V3(F.x + lx * F.c + lz * F.s, 0, F.z - lx * F.s + lz * F.c);
      if (near(p, F.din) < 1.5 || B.units.some(u => near(u.pos, p) < 1.3) || COLLIDE.some(b => p.x > b.min.x - 0.35 && p.x < b.max.x + 0.35 && p.z > b.min.z - 0.35 && p.z < b.max.z + 0.35 && b.max.y > F.y + 0.3 && b.min.y < F.y + 1.5)) continue;
      p.face = Math.atan2(-s * F.c, s * F.s); p.room = F; out.push(p); break; }
    if (out.length === n) break; }
  return out;
}
// n places in the town, at least `gap` apart: outdoors by the houses, or inside them
function places(n, gap, { inside = false, z0 = -62, z1 = 66, r = 2 } = {}) {
  if (inside) { const out = rooms(n, z0, z1); if (out.length === n) return out; }
  for (let g = gap; g > 3; g *= 0.7) { const out = [];
    for (const c of shuffle(COVER)) { if (c.in || c.p.z < z0 || c.p.z > z1 || Math.abs(c.p.x) > 130 || wet(c.p) || inCompound(c.p.x, c.p.z, 2)) continue; if (Math.abs(c.p.x - roadX(c.p.z)) < 5) continue; if (!HOUSES.some(h => near(h, c.p) < 14)) continue;
      if (out.every(o => near(o, c.p) > g)) out.push(clear(c.p, r)); if (out.length === n) return out; } }
  return Array.from({ length: n }, (_, i) => V3(roadX(i * 24 - 20) + (i % 2 ? 11 : -11), 0, i * 24 - 20));
}
const red = (p, o = {}) => { const u = new B.Unit(B.S.reds[Math.floor(R() * B.S.reds.length)], "red", o.name || "HOSTILE", p.clone(), o.yaw ?? Math.PI + (R() - 0.5)); u.ai.post = p.clone(); Object.assign(u.ai, o.ai || {}); return u; };
const guards = (p, n, r = 5) => { if (p.room) { for (const c of shuffle(COVER.filter(c => c.in === p.room && !B.units.some(u => near(u.pos, c.p) < 1.2))).slice(0, n)) red(c.p, { yaw: c.face ?? R() * 6, ai: { house: true } }); return; }
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + R(); red(clear(V3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r), 0.4, 0), { yaw: Math.atan2(Math.cos(a), Math.sin(a)) }); } };
// men sent at a place: from the north, or out of the fields to a side
function rush(n, at, from) { for (let i = 0; i < n; i++) { const p = clear(from.clone().add(V3((R() - 0.5) * 22, 0, (R() - 0.5) * 22)), 0.4, 0), u = red(p, { yaw: Math.atan2(at.x - p.x, at.z - p.z) }); u.ai.alert = 60; u.ai.heard = at.clone(); u.ai.push = true; u.ai.goalT = R() * 3; u.ai.flank = i % 3 === 2; } }
const atBase = p => Math.abs(p.x - BASE.x) < BASE.hw + 7 && Math.abs(p.z - BASE.z) < BASE.hd + 7;
const humans = () => B.units.filter(u => u.alive && (u.isPlayer || u.remote));

// ---------------------------------------------------------------------------------------------------- setting one up
// a thing to do at a place with F held: { p, label, verb, secs, act }
const pt = (p, label, verb, secs, act, o = {}) => { const q = { p: p.clone().setY(height(p.x, p.z)), label, verb, secs, act, done: false, ...o }; MI.pts.push(q); return q; };
const boom = (o, dmg = 200, r = 9, by = B.player()) => { const p = o.p.clone().add(V3(0, 0.7, 0)); gone(o); explode(p, r, dmg, by, 2); setTimeout(() => B.S.over || explode(p.clone().add(V3(R() - 0.5, 0.8, R() - 0.5)), 5, 60, B.player(), 1.2), 450); FX.column(p, 1.1, 26, 0x1c1a18); };
const charge = (q, o, then) => { q.fuse = 10; q.act = null; B.toast("CHARGE SET. TEN SECONDS, GET CLEAR!"); FX.clickSound("reload"); q.boom = () => { q.done = true; boom(o); then(); }; };
export function initMission(ctx) {
  B = ctx; const K = B.ORDER.kind; if (B.guest) return; if (!KINDS.includes(K)) return;
  MI.on = true; MI.kind = K; ({ demolition, silence, comms, documents, rescue, snatch, pilot, hold3, convoy, recon, defuse, recover, story })[K]();
}
const pay = (n, why) => { B.S.bonus = (B.S.bonus || 0) + n; B.earn(n, why); };
const left = () => MI.pts.filter(q => !q.done).length;
const win = (t, ms = 3500) => { if (MI.won) return; MI.won = true; B.toast(t); setTimeout(() => B.end(true), ms); };
const lose = t => { if (MI.won || MI.lost) return; MI.lost = true; B.S.why = t; B.toast(t); setTimeout(() => B.end(false), 3200); };
function goHome(t) { MI.home = true; B.toast(t); FX.radioSound(); if (B.S.alarm || B.S.loud) { const p = B.player().pos; setTimeout(() => { if (!B.S.over) rush(3 + B.ORDER.diff * 2, B.player().pos, V3(roadX(p.z + 120) + (R() - 0.5) * 60, 0, Math.min(170, p.z + 120))); }, 6000); } }

function demolition() { places(3, 34, { r: 1.9 }).forEach((p, i) => { const o = prop("dump", p, R() * 6), q = pt(p, "DUMP " + "ABC"[i], "SET THE CHARGE", 3, () => charge(q, o, () => { pay(350, "DUMP"); if (!left()) win("ALL THREE DUMPS ARE BURNING"); else B.toast(`DUMP'S GONE. ${left()} LEFT`); })); guards(p, 1, 6); }); MI.say = () => `DUMPS LEFT: ${left()}`; }
function silence() {
  if (!B.ORDER.threats.includes("mortars")) B.ORDER.threats.push("mortars");
  const out = []; for (let i = 0, k = 0; i < 3 && k < 300; k++) { const z = 62 + R() * 46, x = roadX(z) + (i - 1) * 48 + (R() - 0.5) * 16 + (i === 1 ? (R() < 0.5 ? -18 : 18) : 0), p = V3(x, 0, z); if (wet(p) || inCompound(x, z, 4) || (k < 200 && (HOUSES.some(h => near(h, p) < 11) || COLLIDE.some(b => x > b.min.x - 3 && x < b.max.x + 3 && z > b.min.z - 3 && z < b.max.z + 3)))) continue; out.push(p); i++; }
  out.forEach((p, i) => { const o = prop("mortar", p, 0), q = pt(p, "MORTAR " + (i + 1), "SET THE CHARGE", 3, () => charge(q, o, () => { pay(400, "MORTAR"); if (!left()) { const T = B.ORDER.threats, k = T.indexOf("mortars"); if (k >= 0) T.splice(k, 1); win("THE GUNS ARE SILENT"); } else B.toast(`MORTAR'S DONE FOR. ${left()} LEFT`); })); red(V3(p.x + 1.1, 0, p.z + 0.8)); red(V3(p.x - 1.2, 0, p.z - 0.9)); });
  MI.say = () => `MORTARS FIRING: ${left()}`;
}
function comms() { const [p] = places(1, 10, { z0: -20, r: 1.6 }), o = prop("mast", p, R() * 6), q = pt(p, "RADIO MAST", "SET THE CHARGE", 3, () => charge(q, o, () => { B.S.noWave = true; pay(700, "MAST DOWN"); goHome("THE MAST IS DOWN, SO NOBODY CAN CALL FOR HELP. BACK TO THE BASE"); })); guards(p, 3); MI.say = () => MI.home ? homeText() : "BRING DOWN THE RADIO MAST. UNTIL YOU DO, THEY CAN CALL FOR MORE"; }
function documents() { const P = places(4, 16, { inside: true }), real = Math.floor(R() * P.length); P.forEach((p, i) => { const o = prop("desk", p, p.face || 0), q = pt(p, "HOUSE " + (i + 1), "SEARCH THE PAPERS", 3, () => { q.done = true; gone(o, 2); if (i === real) { for (const r of MI.pts) r.done = true; pay(700, "DOCUMENTS"); goHome("THESE ARE THE PLANS. GET THEM BACK TO THE BASE"); } else B.toast(`NOTHING USEFUL HERE. ${left()} HOUSE${left() === 1 ? "" : "S"} LEFT`); }); }); MI.say = () => MI.home ? homeText() : `SEARCH THE HOUSES · ${left()} LEFT`; }
const homeText = () => `BACK TO THE BASE · ${Math.round(near(B.player().pos, BASE))} M`;

// ---- the men: a prisoner freed, an officer taken, a pilot down
function hands(u) { u.captive = true; u.op.bare = "tied"; u.crouch = true; u.prone = false; u.ai.target = null; u.op.gun.visible = false; }
function follow(u, name) { u.captive = false; u.op.bare = "free"; u.crouch = false; u.team = "blue"; u.name = name; u.unarmed = true; u.escort = true; const n = B.units.filter(o => o.man).length; u.idx = n; u.ai = { think: 0, target: null, react: 0, burst: 0, gap: 0, goal: null, goalT: 0, alert: 0, heard: null, stuck: 0, slot: V3(0.9, 0, -1.8) }; B.newMark(u); }
function rescue() {
  const [p] = places(1, 10, { inside: true, z0: -10 }), u = new B.Unit(B.blueT, "blue", "PRISONER", p.clone(), p.face ?? R() * 6); hands(u); MI.man = u;
  const q = pt(p, "PRISONER", "CUT HIM LOOSE", 2.5, () => { q.done = true; follow(u, "PRISONER"); pay(500, "FREED"); goHome("HE CAN WALK. BRING HIM BACK TO THE BASE"); }); guards(p, 2, 2.2);
  MI.say = () => MI.home ? `KEEP HIM ALIVE · ${homeText()}` : "FIND THE PRISONER. HE'S IN ONE OF THE HOUSES";
}
function snatch() {
  const R0 = B.units.filter(u => u.team === "red" && !u.ai.gunner && !u.ai.compound && u.pos.z > -20), u = R0.sort((a, b) => b.pos.z - a.pos.z)[Math.floor(R0.length * 0.25)] || B.units.find(u => u.team === "red"); if (!u) return;
  u.name = "OFFICER"; u.hp = 130; u.ai.flank = false; MI.man = u; B.newMark(u, "OFFICER");
  MI.surrender = () => { if (u.captive || !u.alive) return; u.hp = Math.max(u.hp, 45); u.bleed = 0; hands(u); B.toast("HE'S GIVING UP. GO AND GET HIM"); const q = pt(u.pos, "OFFICER", "TAKE HIM", 2, () => { q.done = true; follow(u, "OFFICER"); pay(700, "TAKEN ALIVE"); goHome("HE'S YOURS. BRING HIM BACK TO THE BASE"); }); };
  MI.say = () => MI.home ? `KEEP HIM ALIVE · ${homeText()}` : u.captive ? "TAKE HIM" : "WOUND THE OFFICER OR CORNER HIM. NOT IN THE HEAD";
}
function pilot() {
  let p = null; for (let k = 0; k < 400 && !p; k++) { const s = R() < 0.5 ? -1 : 1, z = -20 + R() * 90, x = roadX(z) + s * (44 + R() * 34), c = V3(x, 0, z); if (wet(c) || inCompound(x, z, 12) || HOUSES.some(h => near(h, c) < 13) || COLLIDE.some(b => x > b.min.x - 5 && x < b.max.x + 5 && z > b.min.z - 5 && z < b.max.z + 5)) continue; p = c; } p = p || V3(50, 0, 20);
  const o = prop("wreck", p, R() * 6); MI.smoke = o; const at = V3(p.x + 2.6, 0, p.z - 3.2), u = new B.Unit(B.blueT, "blue", "PILOT", at, Math.PI); hands(u); u.op.bare = "free"; u.crouch = false; u.prone = true; u.hp = 60; MI.man = u; MI.need = 150; MI.waves = 0;
  const q = pt(at, "PILOT", "STOP THE BLEEDING", 4, () => { q.done = true; u.hp = 100; MI.holding = true; FX.healSound("wrap", u.pos, 1); pay(500, "PILOT TREATED"); B.toast("HE'LL LIVE. MEDEVAC'S TWO AND A HALF MINUTES OUT, HOLD HERE"); FX.radioSound(); });
  MI.say = () => MI.holding ? `HOLD THE CRASH SITE · MEDEVAC IN ${clock(MI.need)}${MI.away ? ". GET BACK TO HIM" : ""}` : "GET TO THE PILOT. HE'S BLEEDING";
}
// ---- positions taken
function hold3() {
  const P = [-40, 4, 48].map((z, i) => { for (let k = 0; k < 200; k++) { const x = roadX(z) + (i - 1 ? (R() < 0.5 ? -1 : 1) : 1) * (9 + R() * 12), zz = z + (R() - 0.5) * 16, p = V3(x, 0, zz); if (wet(p) || inCompound(x, zz, 3) || COLLIDE.some(b => x > b.min.x - 0.8 && x < b.max.x + 0.8 && zz > b.min.z - 0.8 && zz < b.max.z + 0.8)) continue; return p; } return V3(roadX(z) + 8, 0, z); });
  P.forEach((p, i) => { const o = prop("flag", p, R() * 6); MI.pts.push({ p: o.p.clone(), label: "POSITION " + "ABC"[i], zone: 11, k: 0, o, done: false }); guards(p, 2, 7); });
  MI.say = () => { const q = MI.pts.find(q => q.k > 0 && !q.done && q.busy); return q ? `${q.label} · ${q.fight ? "CONTESTED" : "TAKING IT · " + Math.round(q.k * 100) + "%"}` : `TAKE THE THREE POSITIONS · ${3 - left()} OF 3 HELD`; };
}
// ---- the convoy
function convoy() {
  MI.clock = 110; MI.through = 0;
  MI.say = () => MI.clock > 0 ? `THE CONVOY GETS HERE IN ${clock(MI.clock)}. GET TO THE ROAD` : `LORRIES LEFT: ${MI.trucks.filter(t => t.alive && !t.out).length}${MI.through ? ", ONE GOT THROUGH" : ""}. SHOOT THE ENGINES`;
}
function rollOut() {
  FX.radioSound(); B.toast("HERE THEY COME. THREE LORRIES, FROM THE NORTH");
  for (let i = 0; i < 3; i++) { const z = 235 + i * 17, o = prop("truck", V3(roadX(z), 0, z), Math.PI), t = { o, g: o.g, pos: o.g.position.clone(), z, r: 2.5, hp: 300, alive: true, air: false, team: "red", name: "LORRY", speed: 0, men: 3 + Math.floor(R() * 2), crouch: false, snd: FX.engineLoop("humvee"), get chest() { return this.pos.clone(); } };
    t.top = () => t.pos.clone().add(V3(0, 1, 0)); t.onHit = (dmg, by) => { if (!t.alive || (by && by.team === "red")) return; hitTruck(t, dmg * 0.45); }; t.onBlast = p => { if (t.alive) hitTruck(t, 260 * Math.max(0.3, 1 - t.pos.distanceTo(p) / 9)); }; t.strike = () => hitTruck(t, 999); TARGETS.push(t); MI.trucks.push(t);
    t.q = { p: t.pos, label: "LORRY", verb: "SET THE CHARGE", secs: 2.5, done: false, still: true, act: () => { t.q.fuse = 6; t.q.act = null; B.toast("CHARGE SET. SIX SECONDS!"); t.q.boom = () => hitTruck(t, 999); } }; MI.pts.push(t.q); }
}
function unload(t) { if (t.empty) return; t.empty = true; for (let i = 0; i < t.men; i++) { const s = i % 2 ? 1 : -1, u = red(V3(t.g.position.x + s * 2.4, 0, t.z + 1.5 + i * 1.2)); u.ai.alert = 40; u.ai.heard = B.player().pos.clone(); u.ai.goalT = 0; } }
function hitTruck(t, dmg) {
  if (!t.alive) return; t.hp -= dmg; if (t.hp < 170 && !t.stopped) { t.stopped = true; B.toast("ENGINE'S GONE. IT'S STOPPING, AND THEY'RE GETTING OUT"); }
  if (t.hp > 0) return; t.alive = false; t.q.done = true; t.snd.stop(); gone(t.o, 2); const p = t.pos.clone(); explode(p, 8, 150, B.player(), 2); FX.column(p, 1.3, 60, 0x1a1816); MI.burn = (MI.burn || []).concat({ p, t: 0 }); pay(500, "LORRY"); if (!t.empty) t.empty = true;
  if (!MI.trucks.some(t => t.alive && !t.out)) win(MI.through ? "THE REST OF THE CONVOY IS BURNING" : "NOTHING GOT THROUGH");
}
// ---- eyes on
function recon() {
  const K = shuffle(["dump", "mast", "mortar"]), P = places(3, 40, { z0: -30, r: 2.1 }); P.forEach((p, i) => { const o = prop(K[i], p, R() * 6); const q = { p: o.p.clone().add(V3(0, K[i] === "mast" ? 4 : 0.7, 0)), label: { dump: "SUPPLIES", mast: "RADIO", mortar: "MORTAR" }[K[i]], see: 0, done: false }; MI.pts.push(q); guards(p, 1); });
  MI.say = () => { if (MI.home) return homeText(); const q = MI.pts.find(q => !q.done && q.see > 0); return q ? `REPORTING, ${Math.round(q.see / 3 * 100)}%. KEEP YOUR SIGHTS ON IT` : `AIM AT EACH FROM WHERE YOU CAN SEE IT · ${left()} LEFT${B.S.alarm ? "" : " · UNSEEN"}`; };
}
// ---- the clock
function defuse() { MI.clock = 420 + (3 - B.ORDER.diff) * 45; places(4, 26, { r: 0.7 }).forEach((p, i) => { const o = prop("bomb", p, R() * 6), q = pt(p, "CHARGE " + (i + 1), "CUT THE LEADS", 4, () => { q.done = true; gone(o, 2); pay(300, "DEFUSED"); if (!left()) win("THE TOWN IS SAFE"); else B.toast(`DEFUSED. ${left()} LEFT`); }); q.o = o; }); MI.say = () => `CHARGES LEFT: ${left()} · ${clock(MI.clock)}`; }
const clock = t => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
function recover() {
  let p = null; for (let k = 0; k < 400 && !p; k++) { const z = -5 + R() * 55, x = roadX(z) + (R() < 0.5 ? -1 : 1) * (7 + R() * 5), c = V3(x, 0, z); if (wet(c) || inCompound(x, z, 5) || COLLIDE.some(b => x > b.min.x - 2.8 && x < b.max.x + 2.8 && z > b.min.z - 2.8 && z < b.max.z + 2.8)) continue; p = c; } p = p || V3(roadX(20) + 6, 0, 20);
  MI.car = placeHumvee(p.x, p.z, R() * 6); if (!MI.car) { MI.on = false; B.ORDER.kind = "secure"; return; } guards(p, 3, 4.5); const q = { p: MI.car.pos, label: "HUMVEE", done: false }; MI.pts.push(q);
  MI.say = () => MI.home ? `DRIVE IT HOME · ${homeText()}` : "TAKE THE HUMVEE BACK. HOLD F NEXT TO IT";
}


// ---------------------------------------------------------------------------------------------------- the story
// OPERATION NIGHTINGALE, the first of the story's operations: a drone crew gone quiet behind the town. Their drone
// first (its flight log says where they went), then the house they hid in, its wounded man treated, the house held while
// the road is under fire, and the two of them brought home. The radio tells it as it goes; the end of it is written for
// how it went. Played alone, in the solo war.
const STORY = { el: null, card: null, q: [], cur: null, curT: 0 };
const callsign = () => { try { return (localStorage.getItem("peacekeeper.callsign") || "VIPER").toUpperCase(); } catch { return "VIPER"; } };
function storyDom() {
  if (STORY.el || typeof document === "undefined") return;
  const st = document.createElement("style");
  st.textContent = `#stRadio { position: fixed; left: 50%; bottom: 17%; transform: translateX(-50%); z-index: 40; max-width: min(760px, 86vw); padding: 12px 20px 13px; background: linear-gradient(90deg, rgba(8,10,12,0), rgba(8,10,12,.78) 12%, rgba(8,10,12,.78) 88%, rgba(8,10,12,0)); text-align: center; pointer-events: none; opacity: 0; transition: opacity .35s; font-family: inherit; }
    #stRadio.on { opacity: 1; } #stRadio b { display: block; font-size: 11px; font-weight: 600; letter-spacing: .32em; color: #d6b266; margin-bottom: 5px; } #stRadio span { font-size: 17px; line-height: 1.45; letter-spacing: .03em; color: #eeeae2; text-shadow: 0 1px 3px #000; }
    #stCard { position: fixed; inset: 0; z-index: 45; display: grid; place-items: center; pointer-events: none; background: radial-gradient(ellipse at center, rgba(5,6,7,.55), rgba(5,6,7,.94)); opacity: 1; transition: opacity 1.6s; }
    #stCard.off { opacity: 0; } #stCard div { text-align: center; } #stCard i { display: block; font-style: normal; font-size: 13px; letter-spacing: .5em; color: #b9b3a6; opacity: 0; animation: stIn 1.2s .3s forwards; }
    #stCard h1 { margin: 14px 0 12px; font-size: clamp(34px, 6vw, 70px); font-weight: 600; letter-spacing: .24em; color: #f1ede4; opacity: 0; animation: stIn 1.4s .9s forwards; }
    #stCard hr { width: 0; margin: 0 auto; border: 0; border-top: 1px solid #c9a75e; animation: stRule 1.4s 1.5s forwards; } #stCard em { display: block; margin-top: 14px; font-style: normal; font-size: 13px; letter-spacing: .38em; color: #d6b266; opacity: 0; animation: stIn 1.2s 2s forwards; }
    @keyframes stIn { to { opacity: 1; } } @keyframes stRule { to { width: 260px; } }`;
  const el = document.createElement("div"); el.id = "stRadio"; el.innerHTML = "<b></b><span></span>";
  document.head.append(st); document.body.append(el); STORY.el = el;
}
// a line on the radio, after those already waiting: who says it and what
const say = (who, text, gap = 0.4) => STORY.q.push({ who, text, gap });
function radioStep(dt) {
  if (!STORY.el) return;
  if (STORY.cur) { STORY.curT -= dt; if (STORY.curT <= 0) { STORY.cur = null; STORY.el.classList.remove("on"); STORY.wait = 0.45; } return; }
  STORY.wait = (STORY.wait || 0) - dt; if (STORY.wait > 0 || !STORY.q.length) return;
  const l = STORY.q.shift(); STORY.cur = l; STORY.curT = Math.max(3.2, 1.6 + l.text.length * 0.052);
  STORY.el.querySelector("b").textContent = l.who; STORY.el.querySelector("span").textContent = l.text; STORY.el.classList.add("on"); FX.radioSound();
}
function storyCard(place, title, sub) {
  if (typeof document === "undefined") return; storyDom();
  const c = document.createElement("div"); c.id = "stCard"; c.innerHTML = `<div><i>${place}</i><h1>${title}</h1><hr><em>${sub}</em></div>`; document.body.append(c);
  setTimeout(() => c.classList.add("off"), 5200); setTimeout(() => c.remove(), 7000);
}
function story() {
  storyDom(); MI.stage = 0; MI.crew = []; const ME = callsign(), V = (B.village || "THE VILLAGE").toUpperCase();
  // the drone: down in the open at the town's south end, off the road, two of theirs looking it over
  let p = null; for (let k = 0; k < 400 && !p; k++) { const s = R() < 0.5 ? -1 : 1, z = -34 + R() * 30, x = roadX(z) + s * (24 + R() * 22), c = V3(x, 0, z); if (wet(c) || inCompound(x, z, 8) || HOUSES.some(h => near(h, c) < 9) || atBase(c) || COLLIDE.some(b => x > b.min.x - 3 && x < b.max.x + 3 && z > b.min.z - 3 && z < b.max.z + 3)) continue; p = c; } p = p || V3(roadX(-20) + 30, 0, -20);
  const o = prop("uav", p, R() * 6); MI.smoke = o;
  const q1 = pt(p, "THE DRONE", "TAKE THE FLIGHT LOG", 3, () => { q1.done = true; pay(400, "FLIGHT LOG"); MI.stage = 2; q2.hidden = false;
    say(ME, "Log's in hand. Their last fix is a house at the north end of the village.");
    say("HRYN · BATTALION", "That's them. Shevchuk and Marchenko. Shevchuk was hit getting out. Get to them before the enemy finds them first.", 0.6); });
  guards(p, 2, 9);
  // the crew: in a house at the north end, the wounded man down on the floor, the other beside him; men in the street
  const [h] = places(1, 10, { inside: true, z0: 22, z1: 70 }), a = new B.Unit(B.blueT, "blue", "SHEVCHUK", h.clone(), h.face ?? R() * 6), bp = h.clone().add(V3(0.9, 0, 0.5)), b = new B.Unit(B.blueT, "blue", "MARCHENKO", bp, (h.face ?? 0) + 0.6);
  for (const u of [a, b]) { hands(u); u.op.bare = "free"; } a.prone = true; a.crouch = false; a.hp = 55; MI.crew = [a, b]; MI.house = h.clone();
  const q2 = pt(h, "NIGHTINGALE", "STOP THE BLEEDING", 4, () => { q2.done = true; a.hp = 100; a.prone = false; a.tough = b.tough = 0.25; FX.healSound("wrap", a.pos, 1); pay(600, "CREW FOUND"); follow(a, "SHEVCHUK"); follow(b, "MARCHENKO"); b.ai.slot = V3(-0.9, 0, -1.8);
    MI.stage = 3; MI.need = 120; MI.waves = 0;
    say("MARCHENKO", "Thank God. They've been going house to house since dawn.");
    say("HRYN · BATTALION", `${ME}, they heard you. Men coming down from the north, and the road south is under their guns. Hold that house. We'll put smoke on the road in two minutes.`, 0.6); }, { hidden: true });
  guards(h.room ? h : h, 2, 2.4); guards(V3(h.x, 0, h.z + 14), 2, 6);
  MI.say = () => ({ 0: "", 1: "FIND NIGHTINGALE'S DRONE. IT CAME DOWN AT THE SOUTH END OF THE VILLAGE", 2: "FIND THE CREW. THEY'RE IN THE HOUSE AT THE NORTH END", 3: `HOLD THE HOUSE · SMOKE ON THE ROAD IN ${clock(MI.need)}${MI.away ? ". GET BACK TO THEM" : ""}`, 4: `BRING THEM HOME · ${homeText()}` })[MI.stage];
  // the opening: the card over the field, then the radio
  MI.card = [`KHERSON OBLAST · ${V} · FIRST LIGHT`, "OPERATION NIGHTINGALE", "THE SILENT CREW"]; MI.open = 5.6;
  say("HRYN · BATTALION", "All call signs, Hryn. Nightingale has been silent for two hours.", 0);
  say("HRYN · BATTALION", `Their drone came down at the south end of ${V}. Find it. The flight log will tell us where they went.`);
  say(ME, "Copy, Hryn. Moving.");
}
function storyStep(dt) {
  const S = B.S;
  MI.sm = (MI.sm || 0) - dt; if (MI.sm <= 0 && MI.smoke) { MI.sm = 0.7; FX.column(MI.smoke.p.clone().add(V3(0, 0.6, 0)), 0.45, 7, 0x24211f); }
  // (the card over the field as you go in, and the radio once it's lifted)
  if (MI.stage === 0) { if (MI.card) { storyCard(...MI.card); MI.card = null; } MI.open -= dt; if (MI.open <= 0) MI.stage = 1; return; }
  radioStep(dt);
  const [a, b] = MI.crew, alive = MI.crew.filter(u => u.alive);
  if (MI.stage >= 3 && !alive.length) { S.storyEnd = "NIGHTINGALE IS LOST. BOTH MEN WERE KILLED BEFORE THEY COULD BE BROUGHT HOME."; return lose("NIGHTINGALE IS LOST"); }
  if (MI.stage >= 3 && MI.crew.some(u => !u.alive && !u.mourned)) { const u = MI.crew.find(u => !u.alive && !u.mourned); u.mourned = true; say(alive[0] ? alive[0].name : "HRYN · BATTALION", u.name === "SHEVCHUK" ? "Shevchuk's down. He's gone." : "Marchenko… no. He's gone.", 0); }
  if (MI.stage === 3) {
    const at = alive[0].pos; MI.away = !humans().some(h => near(h.pos, at) < 32); if (!MI.away) MI.need -= dt;
    const due = MI.need < 100 ? MI.need < 60 ? MI.need < 25 ? 3 : 2 : 1 : 0;
    if (MI.waves < due) { MI.waves++; say("HRYN · BATTALION", ["", "Movement north of you. Three, maybe more.", "They're working round your flank. Watch the gardens.", "Last push. Hold on, the smoke's coming."][MI.waves], 0);
      const ang = MI.waves === 2 ? (at.x > roadX(at.z) ? 0 : Math.PI) : Math.PI / 2; rush(2 + MI.waves, at, V3(at.x + Math.cos(ang) * 90, 0, Math.min(190, at.z + Math.sin(ang) * 90))); }
    if (MI.need <= 0) { MI.stage = 4; MI.home = true; pay(700, "HOUSE HELD");
      // (the smoke on the road south: a wall of it, from the base to the town)
      for (let z = -50; z <= at.z - 6; z += 9) for (const s of [-1, 1]) FX.column(V3(roadX(z) + s * (5 + R() * 5), height(roadX(z), z) + 0.5, z), 1.4, 28, 0xbdbab2);
      say("HRYN · BATTALION", "Smoke's on the road. Go now, and bring them home.", 0);
      say(alive.length > 1 ? "SHEVCHUK" : alive[0].name, alive.length > 1 ? "I can walk. Just don't leave me behind." : "Let's go. Let's just go.", 0.5); }
    return;
  }
  if (MI.stage === 4 && alive.every(u => atBase(u.pos))) {
    const both = alive.length === 2, ME = callsign();
    S.storyEnd = both ? "SHEVCHUK AND MARCHENKO ARE HOME. THEIR FLIGHT LOG FOUND THE BATTERY THAT HAD BEEN SHELLING THE CROSSINGS FOR A WEEK; BY EVENING IT WAS SILENT."
      : `${alive[0].name} IS HOME. ${MI.crew.find(u => !u.alive).name} IS NOT. THE LOG HE DIED FOR FOUND THE BATTERY THAT HAD BEEN SHELLING THE CROSSINGS; BY EVENING IT WAS SILENT.`;
    if (both) pay(1000, "BOTH MEN HOME");
    try { const P = C.load(); P.story = { ...(P.story || {}), nightingale: both ? 2 : 1 }; C.save(); } catch {}
    say("HRYN · BATTALION", both ? `Good work, ${ME}. Both of them. Get some sleep.` : `You brought one home, ${ME}. That's one more than we had.`, 0);
    win(both ? "NIGHTINGALE IS HOME" : "ONE OF THEM IS HOME", 5200);
  }
}

// ---------------------------------------------------------------------------------------------------- each frame
export function missionUpdate(dt, IN, aiming) {
  for (const o of MI.props) if (o.fall && o.fall < 1) { o.fall = Math.min(1, o.fall + dt * (0.12 + o.fall * 1.1)); const t = o.g.getObjectByName("tower"); if (t) t.rotation.z = o.fall * o.fall * 1.52; if (o.fall >= 1) { FX.blast(o.p.clone().add(V3(-6, 0.3, 0)), 0.6, true); if (o.box) o.box.min.y = o.box.max.y = -99; } }
  if (B && !B.guest) rfStep(dt);
  if (MI.extra && !B.S.over) for (const q of MI.extra) if (q.fuse) { q.fuse -= dt; if (q.fuse <= 0) { q.fuse = 0; q.boom(); } }
  if (!MI.on) return; const P = B.player(), S = B.S; MI.t += dt;
  if (MI.kind === "story" && (S.over || MI.won || MI.lost)) radioStep(dt);
  if (S.over || MI.won || MI.lost) return;
  for (const q of MI.pts) if (q.fuse) { q.fuse -= dt; if (q.fuse <= 0) { q.fuse = 0; q.boom(); } }
  if (MI.kind === "story") return storyStep(dt);
  // his man: lost, he's lost it
  const M = MI.man; if (M && !M.alive) return lose({ rescue: "THE PRISONER IS DEAD", snatch: "THE OFFICER IS DEAD", pilot: "THE PILOT IS DEAD" }[MI.kind]);
  if (MI.kind === "snatch" && M && !M.captive && !MI.home) { const d = Math.min(...humans().map(h => near(h.pos, M.pos))); if (d < 7 && !B.units.some(u => u !== M && u.team === "red" && u.alive && !u.captive && near(u.pos, M.pos) < 14)) MI.surrender(); }
  if (MI.kind === "pilot") {
    MI.sm = (MI.sm || 0) - dt; if (MI.sm <= 0) { MI.sm = 0.5; FX.column(MI.smoke.p.clone().add(V3(0, 1.4, 0)), 0.7, 9, 0x24211f); }
    if (MI.holding) { MI.away = !humans().some(h => near(h.pos, M.pos) < 45); if (!MI.away) MI.need -= dt; const due = MI.need < 135 ? MI.need < 85 ? MI.need < 40 ? 3 : 2 : 1 : 0;
      if (MI.waves < due) { MI.waves++; B.toast(["", "MEN COMING FROM THE NORTH", "MORE OF THEM · ON THE FLANK", "LAST PUSH · HOLD ON"][MI.waves]); const a = MI.waves === 2 ? (M.pos.x > roadX(M.pos.z) ? 0 : Math.PI) : Math.PI / 2; rush(3 + B.ORDER.diff + MI.waves, M.pos, V3(M.pos.x + Math.cos(a) * 95, 0, Math.min(190, M.pos.z + Math.sin(a) * 95))); }
      if (MI.need <= 0) win("THE MEDEVAC HAS HIM · WELL DONE"); } }
  if (MI.kind === "hold3") for (const q of MI.pts) { if (q.done) continue; const us = B.units.filter(u => u.alive && u.team === "blue" && !u.crew && near(u.pos, q.p) < q.zone).length, them = B.units.filter(u => u.alive && u.team === "red" && near(u.pos, q.p) < q.zone).length; q.busy = us > 0; q.fight = us > 0 && them > 0;
      if (us && !them) q.k = Math.min(1, q.k + dt / Math.max(7, 15 - us * 1.5)); else if (!us) q.k = Math.max(0, q.k - dt / 30);
      if (q.k >= 1) { q.done = true; gone(q.o, 2); pay(350, q.label); if (!left()) win("ALL THREE POSITIONS ARE OURS"); else { B.toast(`${q.label} IS OURS. ${left()} TO GO`); if (left() === 1) setTimeout(() => { if (!S.over) { B.toast("COUNTER-ATTACK FROM THE NORTH"); rush(4 + B.ORDER.diff * 2, q.p, V3(roadX(150), 0, 150)); } }, 5000); } } }
  if (MI.kind === "convoy") convoyStep(dt);
  if (MI.kind === "recon" && !MI.home) { const c = B.camera, f = c.getWorldDirection(V3(0, 0, 0)), dr = B.drone && B.drone(); let any = null;
    for (const q of MI.pts) { if (q.done) continue; const to = q.p.clone().sub(c.position), d = to.length(); to.normalize(); let on = dr && Math.hypot(dr.x - q.p.x, dr.z - q.p.z) < 45; if (!on && aiming && d < 170 && to.dot(f) > 0.9972) { const h = B.cast(c.position.clone(), to, d - 2.5, P, false); on = !h.point; } if (on) { any = q; q.see += dt; if (q.see >= 3) { q.done = true; pay(350, q.label + " REPORTED"); FX.radioSound(); if (!left()) { if (!S.alarm) pay(800, "NEVER SEEN"); goHome(S.alarm ? "THAT'S ALL OF IT · BACK TO THE BASE" : "THAT'S ALL OF IT, AND THEY NEVER KNEW · BACK TO THE BASE"); } else B.toast(`${q.label} REPORTED. ${left()} LEFT`); } } else q.see = Math.max(0, q.see - dt * 0.5); } void any; }
  if (MI.kind === "defuse") { const was = MI.clock; MI.clock -= dt; for (const m of [180, 60, 20]) if (was > m && MI.clock <= m) { B.toast(`${clock(m)} LEFT`); FX.radioSound(); }
    if (MI.clock <= 0) { for (const q of MI.pts) if (!q.done) setTimeout(() => boom(q.o, 300, 14, { team: "red", name: "CHARGE", pos: q.p, isPlayer: false, ai: {} }), R() * 1500); lose("THE CHARGES WENT OFF"); } }
  if (MI.kind === "recover") { if (!MI.car.alive) return lose("THE HUMVEE IS DESTROYED"); if (P.aboard === MI.car && !MI.home) { MI.home = true; MI.pts[0].done = true; pay(500, "HUMVEE TAKEN"); B.toast("SHE RUNS. DRIVE HER HOME"); rush(3 + B.ORDER.diff, P.pos, V3(roadX(130), 0, 130)); } if (MI.home && atBase(MI.car.pos)) win("THE HUMVEE IS HOME", 2500); return; }
  // home
  if (MI.home) { if (M) { if (atBase(M.aboard ? M.aboard.pos : M.pos)) win(MI.kind === "rescue" ? "HE'S HOME" : "HE'S IN THE CELLS", 2500); } else if (humans().some(h => atBase(h.pos))) win({ comms: "BACK SAFE · THEIR RADIOS ARE DEAD", documents: "THE PLANS ARE IN", recon: "REPORT RECEIVED" }[MI.kind] || "BACK SAFE", 2000); }
}
function convoyStep(dt) {
  if (MI.clock > 0) { MI.clock -= dt; if (MI.clock <= 0) { MI.clock = 0; rollOut(); } return; }
  for (const b of MI.burn || []) { b.t -= dt; if (b.t <= 0) { b.t = 0.6; FX.column(b.p, 0.8, 10, 0x1c1a18); } }
  MI.trucks.forEach((t, i) => { if (!t.alive || t.out) return;
    // (stopped by what's burning on the road ahead, or by the one in front of it stopping)
    const block = MI.trucks.some((o, j) => j !== i && !o.out && o.z < t.z && t.z - o.z < (o.alive && !o.stopped ? 12 : 14)), go = !t.stopped && !block; t.speed += ((go ? 8.5 : 0) - t.speed) * Math.min(1, dt * (go ? 0.6 : 1.6));
    if (t.speed > 0.03) { t.z -= t.speed * dt; const g = t.g, x = roadX(t.z), nz = t.z - 2; g.position.set(x, height(x, t.z), t.z); g.rotation.y = Math.atan2(roadX(nz) - x, -2); g.rotation.x = -Math.atan2(height(roadX(t.z - 2.5), t.z - 2.5) - height(roadX(t.z + 2.5), t.z + 2.5), 5); g.children.forEach(w => { if (w.name === "wheel") w.rotation.x += t.speed * dt / 0.56; }); }
    // (whoever's in front of it; and a wall, once it's standing)
    if (t.speed > 3) for (const u of B.units) if (u.alive && !u.aboard && Math.abs(u.pos.x - t.g.position.x) < 1.5 && u.pos.z < t.z && u.pos.z > t.z - 4.4) B.hurt(u, 90, u.team === "red" ? { team: "blue", name: "LORRY", pos: t.pos, ai: {} } : { team: "red", name: "LORRY", pos: t.pos, ai: {} });
    if (t.speed < 0.05 && !t.box && (t.stopped || t.empty)) { const g = t.g.position; COLLIDE.push(t.box = { min: V3(g.x - 1.3, g.y, g.z - 3.8), max: V3(g.x + 1.3, g.y + 2.8, g.z + 3.8), kind: "metal" }); }
    t.pos.copy(t.g.position); t.pos.y += 1.5; t.snd.at(t.pos, t.speed, t.speed > 0.5 ? 0.6 : 0.2, 0.5, 1.4);
    if (t.speed < 0.6 && (t.stopped || (block && MI.trucks.some(o => o !== t && (o.stopped || !o.alive) && o.z < t.z)))) { if (t.wait === undefined) t.wait = 0.8; t.wait -= dt; if (t.wait <= 0) unload(t); }
    // (as far as the town's south end: it's delivered, the men down off it)
    if (t.z < -58 + i * 12) { t.out = true; t.q.done = true; t.snd.stop(); unload(t); MI.through++; if (MI.through > 1) lose("THE CONVOY GOT THROUGH"); else if (!MI.trucks.some(t => t.alive && !t.out)) win("THE REST OF THE CONVOY IS BURNING"); else B.toast("ONE GOT THROUGH. STOP THE OTHERS"); } });
}

// ---------------------------------------------------------------------------------------------------- with F, on the screen, on the map
const usable = q => !q.done && !q.hidden && q.verb && (MI.guest ? true : !!q.act) && !(q.still && MI.trucks.some(t => t.q === q && t.speed > 0.6));
const here = () => { const P = B && B.player(); if (!P || !P.alive || P.aboard || MI.won) return null; let b = null, bd = 2.6; const L = MI.guest ? MI.guest.pts : MI.extra ? MI.pts.concat(MI.extra) : MI.pts; for (let i = 0; i < L.length; i++) { const q = L[i]; if (!usable(q)) continue; const d = near(q.p, P.pos) - (q.still ? 2.2 : 0); if (d < bd && Math.abs(q.p.y - P.pos.y) < 3) { bd = d; b = q; b.i = i; } } return b; };
export const missionHere = () => (MI.on || MI.guest || MI.extra) ? here() : null;
// a mortar on the roof of the open block (rooftop.js): a charge on it, whatever the battle's about
export function roofTube(p, ry, then) { const o = prop("mortar", p, ry), q = { p: o.p.clone(), label: "MORTAR", verb: "SET THE CHARGE", secs: 3, done: false }; q.act = () => charge(q, o, then); (MI.extra || (MI.extra = [])).push(q); return o; }
// (the same thing still? a guest's list comes new from the host twice a second, so there it's known by its number and its job)
const same = (a, b) => a === b || (!!MI.guest && a.i === b.i && a.verb === b.verb);
// F held beside something: true while it's being done (the bar's share, its words)
export function missionHold(dt, down) { const q = missionHere(); if (!q || !down || (MI.at && !same(MI.at, q))) { MI.hold = 0; MI.at = null; return null; } MI.at = q; MI.hold += dt; if (MI.hold >= q.secs) { MI.hold = 0; MI.at = null; if (MI.guest) B.sendUse(q.i); else q.act(); return null; } return { k: MI.hold / q.secs, text: q.verb }; }
export const missionHolding = () => MI.hold > 0;
export const missionText = () => MI.guest ? MI.guest.s : MI.on && MI.say ? MI.say() : null;
export const missionTitle = () => MI.guest ? MI.guest.o : null;
// the marks: where each thing is (a charge under the town only once you're near it; the house searched, gone)
export function missionMarks() {
  if (MI.guest) return MI.guest.m; if (!MI.on) return [];
  const P = B.player(), out = []; for (const q of MI.pts) { if (q.done || q.out || q.hidden) continue; const d = near(q.p, P.pos); if (MI.kind === "rescue" && d > 55) continue; if (MI.kind === "defuse" && d > 60) continue; out.push({ p: q.p, label: q.fuse ? `${Math.ceil(q.fuse)}` : q.label, up: q.zone ? 3 : q.still ? 1.6 : 1.3 }); }
  if (MI.home) out.push({ p: V3(BASE.x, height(BASE.x, BASE.z), BASE.z), label: "BASE", up: 3 }); return out;
}
// a man hit: the officer's last hit to the body only puts him on his knees
export function missionHurt(v, dmg, head) { if (MI.kind === "story" && v.tough && dmg > 0) { v.hp -= dmg * v.tough; if (v.hp > 0) { v.bleed = 0; return true; } v.hp = 0.5; v.tough = 0; return false; } if (MI.kind === "snatch" && v === MI.man && !MI.home && !v.captive && !head && v.hp - dmg < 45) { MI.surrender(); return true; } return false; }
// everyone's down: is the battle over? not if there's something left to do
export function missionClear() { if (!MI.on) return false; if (MI.t - MI.said > 20) { MI.said = MI.t; B.toast({ convoy: "THE TOWN IS CLEAR · WATCH THE ROAD" }[MI.kind] || "THE TOWN IS CLEAR · FINISH THE JOB"); } return true; }

// ---------------------------------------------------------------------------------------------------- reinforcements
// The enemy's reinforcements come by road: lorries in from the north edge of the map, nose to tail, and the men get
// down off the back short of the fight (110 m from the nearest of ours, or at the village's north end), never on top
// of anyone. Shoot the engine and it stops where it is and they get out there; burn it and the men in the back go with it.
const RF = { trucks: [], burn: [] };
export const reinforcing = () => RF.trucks.some(t => t.alive && !t.empty);
export function reinforce(men) {
  if (!B || B.guest || men < 1) return;
  const n = Math.min(4, Math.max(2, Math.ceil(men / 5))), z0 = Math.max(445, ...RF.trucks.map(t => t.z + 16));
  for (let i = 0; i < n; i++) {
    const z = z0 + i * 16, o = prop("truck", V3(roadX(z), 0, z), Math.PI);
    const t = { o, g: o.g, pos: o.g.position.clone(), z, r: 2.5, hp: 300, alive: true, air: false, team: "red", name: "LORRY", speed: 0, men: Math.floor(men / n) + (i < men % n ? 1 : 0), crouch: false, snd: FX.engineLoop("humvee"), get chest() { return this.pos.clone(); } };
    t.top = () => t.pos.clone().add(V3(0, 1, 0)); t.onHit = (dmg, by) => { if (!t.alive || (by && by.team === "red")) return; rfHit(t, dmg * 0.45); };
    t.onBlast = p => { if (t.alive) rfHit(t, 260 * Math.max(0.3, 1 - t.pos.distanceTo(p) / 9)); }; t.strike = () => rfHit(t, 999);
    TARGETS.push(t); RF.trucks.push(t);
  }
}
function rfHit(t, dmg) {
  if (!t.alive) return; t.hp -= dmg; if (t.hp < 170 && !t.stopped) { t.stopped = true; if (!t.empty) B.toast("THE LORRY'S ENGINE IS GONE. THEY'RE GETTING OUT"); }
  if (t.hp > 0) return; t.alive = false; t.snd.stop(); gone(t.o, 2); const p = t.pos.clone(); explode(p, 8, 150, B.player(), 2); FX.column(p, 1.3, 60, 0x1a1816); RF.burn.push({ p, t: 0 });
  if (!t.empty) { t.empty = true; B.toast("LORRY DESTROYED, AND THE MEN IN THE BACK WITH IT"); }
  pay(300, "LORRY");
  if (!reinforcing() && !B.units.some(u => u.team === "red" && u.alive && !u.captive) && !missionClear()) B.cleared && B.cleared();
}
function rfUnload(t) {
  if (t.empty) return; t.empty = true; const P = B.player();
  // (over the tailgate, both sides, and off the road)
  for (let k = 0; k < t.men; k++) { const s = k % 2 ? 1 : -1, z = t.z + 3.6 + Math.floor(k / 2) * 1.1, p = clear(V3(roadX(z) + s * 2.4, 0, z), 0.4, 0);
    const u = new B.Unit(B.S.reds[k % B.S.reds.length], "red", "HOSTILE", p, Math.PI + (R() - 0.5) * 0.8); u.ai.alert = 30; u.ai.heard = P.pos.clone(); u.ai.goalT = 0.5 + R() * 2; u.ai.flank = k % 3 === 2; }
}
function rfStep(dt) {
  for (const b of RF.burn) { b.t -= dt; if (b.t <= 0) { b.t = 0.6; FX.column(b.p, 0.8, 10, 0x1c1a18); } }
  if (!RF.trucks.length) return; const blues = B.units.filter(u => u.alive && u.team === "blue");
  RF.trucks.forEach((t, i) => { if (!t.alive) return;
    if (!t.halt && !t.empty) { const d = Math.min(1e9, ...blues.map(u => Math.hypot(u.pos.x - t.g.position.x, u.pos.z - t.z))); if (d < 110 || t.z < 105 + i * 14) t.halt = true; }
    // (stopped by what's burning or halted on the road ahead)
    const block = RF.trucks.some((o, j) => j !== i && o.z < t.z && t.z - o.z < (o.alive && !o.halt && !o.stopped ? 12 : 14)), go = !t.stopped && !t.halt && !block;
    t.speed += ((go ? 9 : 0) - t.speed) * Math.min(1, dt * (go ? 0.6 : 1.6));
    if (t.speed > 0.03) { t.z -= t.speed * dt; const g = t.g, x = roadX(t.z), nz = t.z - 2; g.position.set(x, height(x, t.z), t.z); g.rotation.y = Math.atan2(roadX(nz) - x, -2); g.rotation.x = -Math.atan2(height(roadX(t.z - 2.5), t.z - 2.5) - height(roadX(t.z + 2.5), t.z + 2.5), 5); g.children.forEach(w => { if (w.name === "wheel") w.rotation.x += t.speed * dt / 0.56; }); }
    if (t.speed > 3) for (const u of B.units) if (u.alive && !u.aboard && Math.abs(u.pos.x - t.g.position.x) < 1.5 && u.pos.z < t.z && u.pos.z > t.z - 4.4) B.hurt(u, 90, { team: u.team === "red" ? "blue" : "red", name: "LORRY", pos: t.pos, ai: {} });
    if (t.speed < 0.05 && !t.box) { const g = t.g.position; COLLIDE.push(t.box = { min: V3(g.x - 1.3, g.y, g.z - 3.8), max: V3(g.x + 1.3, g.y + 2.8, g.z + 3.8), kind: "metal" }); }
    t.pos.copy(t.g.position); t.pos.y += 1.5; t.snd.at(t.pos, t.speed, t.empty ? 0.1 : t.speed > 0.5 ? 0.6 : 0.2, 0.5, 1.4);
    if (!t.empty && t.speed < 0.6 && (t.halt || t.stopped || block)) { if (t.wait === undefined) t.wait = 0.8; t.wait -= dt; if (t.wait <= 0) rfUnload(t); }
    if (t.empty && t.speed < 0.05 && !t.quiet) { t.quiet = true; t.snd.stop(); } });
}

// ---------------------------------------------------------------------------------------------------- co-op
const f1 = v => Math.round(v * 10) / 10;
export function net(title) { if (!MI.on) return { o: "", s: "", m: [], u: [], pr: MI.props.map(o => [o.id, o.type, f1(o.p.x), f1(o.p.z), Math.round(o.g.rotation.y * 100) / 100, o.gone]), dr: DO.state() }; return { dr: DO.state(), o: title, s: missionText(), m: missionMarks().map(m => [f1(m.p.x), f1(m.p.y), f1(m.p.z), m.label, m.up]), u: MI.pts.map(q => usable(q) ? [f1(q.p.x), f1(q.p.y), f1(q.p.z), q.verb, q.secs] : 0), pr: MI.props.map(o => [o.id, o.type, f1(o.p.x), f1(o.p.z), Math.round(o.g.rotation.y * 100) / 100, o.gone]) }; }
export function take(j) {
  if (!j || !B) return; if (j.dr) DO.apply(j.dr); const G = MI.guest || (MI.guest = { o: "", s: "", m: [], pts: [], by: new Map() });
  G.o = String(j.o || "").slice(0, 80); G.s = String(j.s || "").slice(0, 120); G.m = (j.m || []).slice(0, 16).map(r => ({ p: V3(+r[0], +r[1], +r[2]), label: String(r[3]).slice(0, 24), up: +r[4] || 1 }));
  G.pts = (j.u || []).slice(0, 16).map(r => r ? { p: V3(+r[0], +r[1], +r[2]), verb: String(r[3]).slice(0, 30), secs: +r[4] || 3, done: false } : { p: V3(0, 999, 0), done: true });
  for (const r of (j.pr || []).slice(0, 24)) { if (!MAKE[r[1]]) continue; let o = G.by.get(r[0]); if (!o) { if (r[5] === 1) continue; o = prop(r[1], V3(+r[2], 0, +r[3]), +r[4] || 0); G.by.set(r[0], o); } if (r[5] && !o.gone) gone(o, r[5]); if (o.type === "truck" && !o.gone) o.to = [+r[2], +r[3], +r[4]]; }
}
export function guestStep(dt) { if (!MI.guest) return; const k = Math.min(1, dt * 5); for (const o of MI.guest.by.values()) if (o.to && !o.gone) { const g = o.g.position; g.x += (o.to[0] - g.x) * k; g.z += (o.to[1] - g.z) * k; g.y = height(g.x, g.z); o.g.rotation.y = o.to[2]; } }
export function use(i, at) { const q = MI.pts[i]; if (MI.on && q && usable(q) && (!at || near(q.p, at) < 6)) q.act(); }
