// The base's heavy machine gun: an M2HB .50 on a pintle, the pintle in a steel socket on a timber post dug in behind
// the bags. Built here in metres, the gun pointing down +z, its trunnion (where it lifts) at the origin of `elev`:
//   g      the whole of it, stood on the ground (y = 0 at the post's foot)
//   pivot  turns about up (the pintle in its socket): the yoke, the cradle and the gun go round on it
//   elev   lifts about the trunnion pin: the gun, its ammunition can on the cradle tray, the belt
//   muzzle at the flash hider's mouth; eye where your eye goes to look through the rear sight's aperture at the front
//          sight's blade (both on the line y = SIGHT, parallel to the bore)
// Each part is merged with the others of its material within its moving piece: a handful of draws for the whole gun.
import * as THREE from "three";
import { mergeGeometries } from "../../lib/utils/BufferGeometryUtils.js";

const PIVOT_Y = 1.05, SIGHT = 0.19;   // (the sight line clears the feed cover and its latch)
const M = {
  steel: new THREE.MeshStandardMaterial({ name: "m2_steel", color: 0x2a2c2b, roughness: 0.52, metalness: 0.7 }),
  barrel: new THREE.MeshStandardMaterial({ name: "m2_barrel", color: 0x1c1d1e, roughness: 0.38, metalness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ name: "m2_dark", color: 0x0c0c0c, roughness: 0.9, metalness: 0.2 }),
  grip: new THREE.MeshStandardMaterial({ name: "m2_grip", color: 0x171716, roughness: 0.82, metalness: 0.05 }),
  od: new THREE.MeshStandardMaterial({ name: "m2_can", color: 0x4a4e35, roughness: 0.72, metalness: 0.35 }),
  brass: new THREE.MeshStandardMaterial({ name: "m2_brass", color: 0xb88f42, roughness: 0.32, metalness: 0.95 }),
  tip: new THREE.MeshStandardMaterial({ name: "m2_tip", color: 0x7d5434, roughness: 0.4, metalness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ name: "m2_wood", color: 0x5b4330, roughness: 0.92, metalness: 0 }),
};

// a box with its edges rounded (r), centred, its depth along z
function rbox(w, h, d, r = 0.006) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -h / 2); s.lineTo(x, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -y); s.lineTo(w / 2, y); s.quadraticCurveTo(w / 2, h / 2, x, h / 2);
  s.lineTo(-x, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, y); s.lineTo(-w / 2, -y); s.quadraticCurveTo(-w / 2, -h / 2, -x, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * r) / 2); return g;
}
// a cylinder along z (or along `axis`: "x", "y")
function cyl(r0, r1, len, seg = 16, axis = "z") {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg);
  if (axis === "z") g.rotateX(Math.PI / 2); else if (axis === "x") g.rotateZ(-Math.PI / 2); return g;
}

// the parts of one moving piece, gathered by material and merged
class Piece {
  constructor() { this.by = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    if (!this.by.has(mat)) this.by.set(mat, []); this.by.get(mat).push(g); return this;
  }
  into(parent) {
    for (const [m, gs] of this.by) { const ms = new THREE.Mesh(mergeGeometries(gs), m); ms.castShadow = ms.receiveShadow = true; ms.name = "m2"; parent.add(ms); }
    return parent;
  }
}

export function m2Gun() {
  const g = new THREE.Group(), pivot = new THREE.Group(), elev = new THREE.Group();
  pivot.position.y = PIVOT_Y; g.add(pivot); elev.position.y = 0.075; pivot.add(elev);

  // ---- the post: a squared timber dug in, braced by two planks nailed across its foot; the steel socket on its head
  const S = new Piece();
  S.add(rbox(0.14, 0.86, 0.14, 0.012), M.wood, 0, 0.43, 0, Math.PI / 2, 0, 0);
  for (const a of [0, Math.PI / 2]) S.add(rbox(0.4, 0.05, 0.12, 0.008), M.wood, 0, 0.03, 0, 0, a, 0);
  S.add(cyl(0.05, 0.05, 0.1, 18, "y"), M.steel, 0, 0.9, 0);              // the socket's sleeve
  S.add(rbox(0.17, 0.012, 0.17, 0.004), M.steel, 0, 0.855, 0);          // its plate, screwed down on the timber
  for (const [x, z] of [[-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]]) S.add(cyl(0.007, 0.007, 0.01, 6, "y"), M.dark, x, 0.865, z);
  S.add(cyl(0.012, 0.012, 0.05, 8, "x"), M.steel, 0.065, 0.92, 0);        // the traverse lock's handle
  S.into(g);

  // ---- the pintle and the cradle: they turn with the gun but don't lift
  const P = new Piece();
  P.add(cyl(0.026, 0.026, 0.18, 14, "y"), M.steel, 0, -0.05, 0);         // the pintle down into the socket
  P.add(rbox(0.16, 0.03, 0.1, 0.006), M.steel, 0, 0.04, 0);              // the yoke's floor
  for (const sx of [-1, 1]) P.add(rbox(0.016, 0.1, 0.09, 0.004), M.steel, sx * 0.075, 0.085, 0);   // its cheeks
  P.into(pivot);

  // ---- the gun, lifting on the trunnion pin through the cheeks
  const G = new Piece();
  G.add(cyl(0.011, 0.011, 0.19, 10, "x"), M.steel, 0, 0, 0);             // the trunnion pin
  // the receiver: a long box of plate, riveted, the top plate carrying the feed cover
  G.add(rbox(0.118, 0.152, 0.64, 0.008), M.steel, 0, 0.045, -0.07);
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) G.add(cyl(0.0055, 0.0055, 0.006, 8, "x"), M.steel, sx * 0.061, i % 2 ? 0.0 : 0.095, -0.33 + i * 0.1);
  G.add(rbox(0.004, 0.06, 0.34, 0.001), M.dark, -0.0605, 0.05, -0.12);    // the seam of the side plate
  G.add(rbox(0.126, 0.026, 0.33, 0.006), M.steel, 0, 0.133, -0.14);      // the feed cover
  G.add(rbox(0.05, 0.014, 0.04, 0.004), M.steel, 0, 0.152, -0.27);      // its latch
  G.add(cyl(0.008, 0.008, 0.13, 8, "x"), M.steel, 0, 0.14, 0.025);       // its hinge pin
  // the feed tray's mouth, open on the left, where the belt goes in; the empty links' chute on the right
  G.add(rbox(0.02, 0.05, 0.1, 0.003), M.dark, -0.064, 0.095, -0.12);
  G.add(rbox(0.016, 0.035, 0.08, 0.003), M.steel, 0.066, 0.08, -0.12);
  // the charging handle down the right side, its knob out to the side
  G.add(rbox(0.012, 0.018, 0.22, 0.003), M.steel, 0.066, 0.025, -0.02);
  G.add(cyl(0.013, 0.013, 0.05, 10, "x"), M.grip, 0.1, 0.025, 0.07);
  // the barrel support: the front of the receiver, its perforated sleeve round the barrel's breech end
  G.add(rbox(0.11, 0.12, 0.1, 0.008), M.steel, 0, 0.04, 0.3);
  G.add(cyl(0.038, 0.038, 0.2, 18), M.steel, 0, 0.035, 0.44);
  for (let r = 0; r < 4; r++) for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2 + (r % 2) * 0.39;
    G.add(cyl(0.0075, 0.0075, 0.004, 8, "x"), M.dark, Math.cos(t) * 0.0385, 0.035 + Math.sin(t) * 0.0385, 0.375 + r * 0.045, 0, 0, t); }
  // the heavy barrel, the carrying handle clamped on it, the flash hider at the mouth
  G.add(cyl(0.027, 0.025, 0.86, 18), M.barrel, 0, 0.035, 0.97);
  G.add(cyl(0.029, 0.029, 0.03, 18), M.barrel, 0, 0.035, 0.56);          // the handle's clamp
  G.add(rbox(0.012, 0.07, 0.016, 0.003), M.steel, -0.03, 0.065, 0.56, 0, 0, 0.5);
  G.add(cyl(0.012, 0.012, 0.15, 10), M.grip, -0.058, 0.1, 0.56);
  for (const dz of [-0.07, 0.07]) G.add(rbox(0.01, 0.04, 0.01, 0.002), M.steel, -0.058, 0.08, 0.56 + dz);
  G.add(cyl(0.032, 0.029, 0.1, 18), M.barrel, 0, 0.035, 1.43);
  for (let a = 0; a < 4; a++) { const t = a * Math.PI / 2 + Math.PI / 4;
    G.add(rbox(0.006, 0.012, 0.06, 0.002), M.dark, Math.cos(t) * 0.03, 0.035 + Math.sin(t) * 0.03, 1.44, 0, 0, t); }
  // the sights. The front: a blade between two guard ears on a block on the sleeve, its tip on the sight line
  G.add(rbox(0.04, 0.03, 0.03, 0.004), M.steel, 0, 0.083, 0.5);
  for (const sx of [-1, 1]) G.add(rbox(0.006, SIGHT - 0.09, 0.022, 0.002), M.steel, sx * 0.016, (SIGHT + 0.105) / 2, 0.5);
  G.add(rbox(0.004, SIGHT - 0.098 + 0.004, 0.006, 0.001), M.steel, 0, (SIGHT + 0.098) / 2, 0.5);
  // the rear: its base on the top plate behind the feed cover, the leaf stood up, the aperture on the sight line
  const RZ = -0.33;
  G.add(rbox(0.06, 0.02, 0.06, 0.004), M.steel, 0, 0.13, RZ);
  // (one frame: the two posts up out of the base to the top bar, the aperture's ring held between them on two short
  //  arms, a bar under it; nothing of it standing apart from the rest)
  const top = SIGHT + 0.025;
  for (const sx of [-1, 1]) G.add(rbox(0.006, top - 0.135, 0.008, 0.002), M.steel, sx * 0.012, (top + 0.135) / 2, RZ);
  G.add(rbox(0.03, 0.007, 0.008, 0.002), M.steel, 0, top, RZ);
  G.add(new THREE.TorusGeometry(0.0055, 0.0022, 8, 18), M.steel, 0, SIGHT, RZ);
  for (const sx of [-1, 1]) G.add(rbox(0.006, 0.004, 0.006, 0.001), M.steel, sx * 0.0095, SIGHT, RZ);
  G.add(rbox(0.026, 0.008, 0.008, 0.002), M.steel, 0, SIGHT - 0.0095, RZ);
  G.add(cyl(0.008, 0.008, 0.012, 10, "x"), M.steel, 0.026, 0.15, RZ);    // the windage knob
  // the back plate, the spade grips out of it on their arms, the butterfly trigger between
  G.add(rbox(0.13, 0.16, 0.035, 0.008), M.steel, 0, 0.04, -0.405);
  for (const sx of [-1, 1]) {
    G.add(rbox(0.018, 0.02, 0.11, 0.004), M.steel, sx * 0.055, 0.075, -0.46);
    G.add(rbox(0.018, 0.02, 0.11, 0.004), M.steel, sx * 0.055, -0.005, -0.46);
    G.add(cyl(0.017, 0.017, 0.115, 12, "y"), M.grip, sx * 0.058, 0.035, -0.52);
  }
  G.add(rbox(0.07, 0.035, 0.008, 0.003), M.steel, 0, 0.04, -0.47);
  G.add(cyl(0.006, 0.006, 0.04, 8, "z"), M.steel, 0, 0.04, -0.445);
  // the tray on the cradle's left, and the ammunition can on it: olive, its lid latched, its handle folded
  G.add(rbox(0.14, 0.008, 0.2, 0.003), M.steel, -0.155, -0.075, -0.08);
  G.add(rbox(0.012, 0.04, 0.03, 0.003), M.steel, -0.085, -0.055, -0.08);
  G.add(rbox(0.12, 0.17, 0.28, 0.008), M.od, -0.155, 0.015, -0.08);
  G.add(rbox(0.126, 0.02, 0.29, 0.006), M.od, -0.155, 0.105, -0.08);
  G.add(rbox(0.05, 0.012, 0.014, 0.004), M.dark, -0.155, 0.122, -0.08);
  G.add(rbox(0.006, 0.04, 0.03, 0.002), M.steel, -0.218, 0.08, -0.08);
  // the belt: up out of the can's mouth, over and into the tray, a round to a link, the bullets forward
  const belt = 9;
  for (let i = 0; i < belt; i++) { const t = i / (belt - 1), x = -0.15 + t * 0.09, y = 0.115 + Math.sin(t * Math.PI) * 0.025 + t * 0.0;
    G.add(cyl(0.0105, 0.0105, 0.1, 10), M.brass, x, y, -0.13);
    G.add(cyl(0.0105, 0.003, 0.038, 10), M.tip, x, y, -0.061);
    G.add(rbox(0.016, 0.008, 0.06, 0.002), M.dark, x, y - 0.009, -0.15); }
  G.into(elev);

  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.035, 1.49); elev.add(muzzle);
  const eye = new THREE.Object3D(); eye.position.set(0, SIGHT, RZ - 0.3); elev.add(eye);
  return { g, pivot, elev, muzzle, eye };
}
