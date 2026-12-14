// PEACEKEEPER — the vehicles' models: the tank, the FPV drone and the helicopter, from models/vehicles (credited in
// models/CREDITS.md). Loaded once, before the battle, only if its contract has the threat; then threats.js builds each
// one from them. Where a model didn't load, threats.js falls back to the one it builds itself.
//   tank()   -> { g, hull, tur, mant, muzzle }        the T-80U: the turret on its ring, the gun in its mantlet
//   fpv()    -> { g, props }                           the FPV with its RPG warhead strapped under it, nose to +z
//   heli()   -> { g, rotor, tail, tailAxis }           the Mi-8 (the enemy's): main rotor about y, tail rotor about tailAxis
//   hawk()   -> { g, rotor, tail, tailAxis, seats, doors, ropes }   the UH-60, yours
//   jeep(a)  -> { g, wheels, mount, elev, muzzle, gunner, seats }  the M1151 Humvee, a: with the gunner's shield
import * as THREE from "three";
import * as VK from "../vkit.js";
import { flagCanvas } from "../flags.js";
import { ME as NAT } from "../nation.js";
// (ours carry our nation's flag; a flag of null is none: the newer fronts' enemy fly none)
const OURS = NAT.flag;
import { FlagCloth, addFlag } from "./flagcloth.js";
import { GLTFLoader } from "../../lib/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../lib/libs/meshopt_decoder.module.js";

const T = {};
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const load = async (k, file) => { try { T[k] = (await loader.loadAsync(file)).scene; } catch (e) { console.warn("vehicle model", file, e); } };
export async function loadVehicles(threats = []) {
  const jobs = [];
  if (threats.includes("armour")) jobs.push(load("tank", "models/vehicles/t80u.glb"));
  if (threats.includes("bird")) jobs.push(load("bird", "models/vehicles/mh6.glb"));
  if (threats.includes("drones")) jobs.push(load("fpv", "models/vehicles/fpv.glb"));
  if (threats.includes("heli")) jobs.push(load("heli", "models/vehicles/mi8.glb"));
  // (your own: the Black Hawk and the Humvees, in the motor pool)
  if (threats.includes("hawk")) jobs.push(load("hawk", "models/vehicles/uh60.glb"));
  if (threats.includes("jeep")) jobs.push(load("jeep", "models/vehicles/humvee_kit.glb"), load("pickup", "models/vehicles/pickup.glb"), load("m113", "models/vehicles/m113.glb"));
  await Promise.all(jobs);
}
export const hasModel = k => !!T[k];

const shadows = g => g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
const under = (o, name) => { for (let p = o; p; p = p.parent) if (p.name === name) return true; return false; };

// ---- the tank: the T-80U at its real size (its hull 7 m), nose to +z
export function tank(flag = OURS) {
  if (!T.tank) return null;
  const s = 0.885, src = T.tank.clone(true); src.scale.setScalar(s); src.updateMatrixWorld(true);
  const g = new THREE.Group(), hull = new THREE.Group(), tur = new THREE.Group(), mant = new THREE.Group(), muzzle = new THREE.Object3D();
  g.add(hull); g.add(tur); tur.position.set(0, 1.52 * s, -0.4 * s);
  tur.add(mant); mant.position.set(-0.08 * s, 1.75 * s - tur.position.y, 1.0 * s - tur.position.z);
  mant.add(muzzle); muzzle.position.set(0, 0, (6.93 - 1.0) * s);
  g.updateMatrixWorld(true);
  const meshes = []; src.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) (under(o, "Object1101_22") ? mant : under(o, "Object09_24") ? tur : hull).attach(o);
  // (the side's flag, flown from the whip antenna at the back of the turret)
  { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 2.1, 6), new THREE.MeshStandardMaterial({ color: 0x23251f, roughness: 0.7 }));
    pole.position.set(-0.95, 0.55 + 1.05, -1.45); tur.add(pole);
    // (real cloth, blowing in the wind and in the tank's own going: flagcloth.js)
    const cloth = new FlagCloth({ w: 0.66, h: 0.44, nx: 12, ny: 8, material: new THREE.MeshStandardMaterial({ visible: !!flag, map: flagTex(flag, "cloth"), roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.5 }) });
    cloth.mesh.position.set(-0.95, 0.55 + 1.82, -1.45); cloth.mesh.rotation.y = Math.PI / 2; cloth.mesh.castShadow = true; tur.add(cloth.mesh); addFlag(cloth); }
  shadows(g);
  return { g, hull, tur, mant, muzzle };
}

// ---- the FPV: its four props spin about their own hubs
export function fpv() {
  if (!T.fpv) return null;
  const g = new THREE.Group(), src = T.fpv.clone(true); g.add(src); g.updateMatrixWorld(true);
  const props = [];
  for (const k of ["vint_fl", "vint_fr", "vint_bl", "vint_br"]) {
    let o = null; src.traverse(n => { if (!o && n.name.startsWith(k)) o = n; }); if (!o) continue;
    const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    const hub = new THREE.Group(); hub.position.copy(c); g.add(hub); g.updateMatrixWorld(true); hub.attach(o);
    props.push(hub);
  }
  // (its materials its own: a downed one is darkened without touching the rest)
  g.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
  shadows(g);
  return { g, props, spinY: true };
}

// ---- the helicopter: the Mi-8 (made ready by tools/blender/mi8.py), in centimetres, nose to +z. Its rotors are their
// own nodes: each put on a hub of its own at its node's origin, the main rotor turning about y, the tail rotor about x.
export function heli(flag = "ru") {
  if (!T.heli) return null;
  const src = T.heli.clone(true), g = new THREE.Group(); src.scale.setScalar(0.01); g.add(src); g.updateMatrixWorld(true);
  const hub = (name, axis) => {
    let o = null; src.traverse(n => { if (!o && n.name === name) o = n; }); if (!o) return new THREE.Group();
    const h = new THREE.Group(); h.position.copy(o.getWorldPosition(new THREE.Vector3())); g.add(h); g.updateMatrixWorld(true); h.attach(o); h.userData.axis = axis; return h;
  };
  const rotor = hub("Rotor_Hub", "y"), tail = hub("rotor_q", "x");
  g.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
  // the flag painted on each side of the tail boom, and a machine gun on a swing arm in each cabin side
  const fm = new THREE.MeshStandardMaterial({ visible: !!flag, map: flagTex(flag), roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const sx of [1, -1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.72), fm);
    f.position.set(0.462 * sx, 2.92, -6.4); f.rotation.y = sx * Math.PI / 2; g.add(f);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.39), fm);   // a small one under the cockpit glazing too
    f2.position.set(1.3 * sx, 1.45, 4.6); f2.rotation.y = sx * Math.PI / 2 + sx * 0.12; g.add(f2);
    g.add(sideGun(sx));
  }
  shadows(g);
  return { g, rotor, tail, tailAxis: new THREE.Vector3(1, 0, 0) };
}

// ---- the Little Bird: the MH-6 (DeadlyDog's own, tools/blender/mh6.py), in metres, nose to +z. The main rotor's hub
// turns about y, the tail rotor about x; the benches' seats and the ropes' arms are named points in it
export function bird(flag = OURS) {
  if (!T.bird) return null;
  const src = T.bird.clone(true), g = new THREE.Group(); g.add(src); g.updateMatrixWorld(true);
  const find = name => { let o = null; src.traverse(n => { if (!o && n.name === name) o = n; }); return o; };
  const hub = name => { const o = find(name); if (!o) return new THREE.Group(); const h = new THREE.Group(); h.position.copy(o.getWorldPosition(new THREE.Vector3())); g.add(h); g.updateMatrixWorld(true); h.attach(o); return h; };
  const rotor = hub("Rotor_Hub"), tail = hub("Tail_Rotor");
  const at = name => { const o = find(name); return o ? g.worldToLocal(o.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(); };
  // (the seats: left side first, then right; each with the way its rider faces, outboard)
  const seats = ["L1", "L2", "L3", "R1", "R2", "R3"].map(n => ({ p: at("Seat_" + n), out: n[0] === "L" ? -1 : 1 }));
  const ropes = [at("Rope_L"), at("Rope_R")];
  g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.name === "Glass") { o.material.transparent = true; o.material.opacity = 0.62; o.material.depthWrite = false; } } });
  const fm = new THREE.MeshStandardMaterial({ visible: !!flag, map: flagTex(flag), roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const sx of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.29), fm); f.position.set(0.215 * sx, 2.06, -2.7); f.rotation.y = sx * Math.PI / 2; g.add(f); }
  shadows(g);
  seeThrough(g);
  return { g, rotor, tail, tailAxis: new THREE.Vector3(1, 0, 0), pilot: pilotAt(at, find, "Seat"), seats, ropes };
}

// ---- the Black Hawk: the UH-60 (DeadlyDog's own, tools/blender/uh60.py), in metres, nose to +z. The main rotor's hub
// turns about y; the tail rotor, canted 20 deg on the left of the fin, about its own shaft; troops sit on the benches
// (Seat_L1..4, Seat_R1..4) facing out of the open doors (Door_L, Door_R), where the door guns are too
export function hawk(flag = OURS) {
  if (!T.hawk) return null;
  const src = T.hawk.clone(true), g = new THREE.Group(); g.add(src); g.updateMatrixWorld(true);
  const find = name => { let o = null; src.traverse(n => { if (!o && n.name === name) o = n; }); return o; };
  const hub = name => { const o = find(name); if (!o) return new THREE.Group(); const h = new THREE.Group(); h.position.copy(o.getWorldPosition(new THREE.Vector3())); g.add(h); g.updateMatrixWorld(true); h.attach(o); return h; };
  const rotor = hub("Rotor_Hub"), tail = hub("Tail_Rotor");
  const at = name => { const o = find(name); return o ? g.worldToLocal(o.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(); };
  const seats = ["L1", "L2", "L3", "L4", "R1", "R2", "R3", "R4"].map(n => ({ p: at("Seat_" + n), out: n[0] === "L" ? -1 : 1 }));
  const doors = [at("Door_L"), at("Door_R")];
  g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.name === "Glass") { o.material.transparent = true; o.material.opacity = 0.62; o.material.depthWrite = false; } } });
  const fm = new THREE.MeshStandardMaterial({ visible: !!flag, map: flagTex(flag), roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const sx of [1, -1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), fm); f.position.set(0.5 * sx, 2.05, -5.2); f.rotation.y = sx * Math.PI / 2; g.add(f);
    // (an M240 on its arm in each door's forward edge, out over the sill)
    const gun = sideGun(sx); gun.position.set(1.22 * sx, 1.55, 1.75); gun.scale.setScalar(0.85); g.add(gun);
  }
  shadows(g);
  seeThrough(g);
  return { g, rotor, tail, tailAxis: new THREE.Vector3(0.940, -0.342, 0), pilot: pilotAt(at, find, "PilotSeat"), seats, doors, ropes: doors.map(d => d.clone().add(new THREE.Vector3(Math.sign(d.x) * 0.4, 1.2, 0))) };
}

// ---- the cars of the motor pool, as the garage fitted them (vkit.js): the Humvee (the M1151, tools/blender/humvee.py),
// the pickup (pickup.py), the M113 (m113.py) — in metres, nose to +z. Each model carries every fitting under a Kit_
// node; the fit shows its own and hides the rest, and paints her. The gun turns on Gun_Mount (about y) and lifts on
// Gun_Elev (about x); the wheels spin about x, the front two steer about y (an M113's road wheels only spin)
const CARS = {
  jeep: { flag: [1.085, 1.3, -1.6], plated: 1.16, head: [0.72, 1.02, 2.26], tail: [0.86, 0.96, -2.26], r: 0.465, seats: ["Driver", "FR", "RL", "RR"] },
  pickup: { flag: [0.94, 0.8, -0.3], plated: 0.99, head: [0.7, 0.88, 2.67], tail: [0.89, 0.95, -2.67], r: 0.38, seats: ["Driver", "FR", "RL", "RR"] },
  m113: { flag: [1.345, 1.5, -0.6], plated: 1.405, head: [1.1, 1.22, 2.39], tail: [1.15, 1.6, -2.46], r: 0.3, seats: ["Driver"] },
};
const KIT_NODES = ["Kit_Pintle", "Kit_M2", "Kit_PKM", "Kit_Mk19", "Kit_Shield", "Kit_Mantlet", "Kit_Plates", "Kit_Heavy", "Kit_Slat", "Kit_Bumper", "Kit_Smoke", "Kit_Rack"];
// glass you see through: the cab's inside, and whoever's sat in it, behind a faint tint and the sky's glint
const GLASS = new Map();
function seeThrough(g) {
  g.traverse(o => {
    if (!o.isMesh || !o.material) return; const m = o.material, nm = m.name || "";
    if (!/glass|window|windshield|windscreen/i.test(nm)) return;
    let t = GLASS.get(nm);
    if (!t) { t = m.clone(); t.color.setHex(0x9fb4bc); t.transparent = true; t.opacity = 0.16; t.depthWrite = false; t.roughness = 0.03; t.metalness = 0.1; t.envMapIntensity = 1.6; t.side = THREE.DoubleSide; GLASS.set(nm, t); }
    o.material = t; o.renderOrder = 2;
  });
}
// where the pilot sits in a helicopter: the right-hand seat (three's loader drops the "." from "Seat.001")
const pilotAt = (at, find, n) => { const nm = [n + ".001", n + "001", n].find(x => find(x)); const p = nm ? at(nm) : null; if (p) p.y += 0.06; return p; };
export function car(k, fit, flag = OURS) {
  const S = T[k], C0 = CARS[k]; if (!S || !C0) return null;
  const f = VK.full(k, fit), kn = VK.nodes(k, f);
  const src = S.clone(true), g = new THREE.Group(); g.add(src); g.updateMatrixWorld(true);
  const find = name => { let o = null; src.traverse(n => { if (!o && n.name === name) o = n; }); return o; };
  // (her fittings: the ones the fit has shown, the rest hidden)
  src.traverse(n => { if (KIT_NODES.includes(n.name)) n.visible = kn.on.has(n.name); });
  const wheels = []; src.traverse(o => { const w = /^Wheel_([A-Z0-9]+)$/.exec(o.name); if (w) wheels.push([o, w[1]]); });
  // (each wheel on a knuckle of its own, so it can steer and spin without the two turns mixing)
  const W = wheels.map(([o, n]) => { const kn_ = new THREE.Group(); kn_.position.copy(o.position); o.parent.add(kn_); o.position.set(0, 0, 0); kn_.add(o); return { k: kn_, w: o, front: n === "FL" || n === "FR" }; });
  const at = name => { const o = find(name); return o ? g.worldToLocal(o.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(); };
  if (typeof tuneVehicle === "function") tuneVehicle(g, true); else g.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
  // (glass see-through; the paint the garage chose)
  const paint = (VK.PAINTS[f.paint] || {}).c;
  g.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.name === "Paint" && paint != null) m.color.setHex(paint); });
  const fm = new THREE.MeshStandardMaterial({ visible: !!flag, map: flagTex(flag), roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
  const plated = f.armour === "plates" || f.armour === "heavy";
  for (const sx of [1, -1]) {
    const f_ = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), fm); f_.position.set((plated ? C0.plated : C0.flag[0]) * sx, C0.flag[1], C0.flag[2]); f_.rotation.y = sx * Math.PI / 2; g.add(f_);
    if (typeof navLight === "function") { navLight(g, C0.head[0] * sx, C0.head[1], C0.head[2], NAV.head, 0.055); navLight(g, C0.tail[0] * sx, C0.tail[1], C0.tail[2], NAV.red, 0.045); }
  }
  seeThrough(g); shadows(g);
  // (an M113's tracks: the links of each side drawn one by one, so they can run round the sprocket, the road wheels and
  //  the idler as she goes — each side at its own speed, the two running opposite ways when she turns on the spot)
  const tracks = k === "m113" ? ["TrackL", "TrackR"].map(nm => movingTrack(find(nm))).filter(Boolean) : null;
  // (the gunner up through the hatch or in the bed: his chest at the gun, so his head and shoulders are over it)
  const gp = at("Gunner"), ge = at("Gun_Elev"); gp.y = Math.max(gp.y, ge.y - 1.32);
  // (where her exhaust comes out, for drive.js's puffs: the open end of the model's pipe, blowing out along it — a
  //  Humvee's and a pickup's at the back, under the right side; an M113's up through the grille on her front right)
  let exhaust = null; { const ex = find("Exhaust"), gr = find("Grille");
    if (ex) { const b = new THREE.Box3().setFromObject(ex), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), ax = sz.x > sz.z ? "x" : "z";
      const s = Math.sign(c[ax]) || -1, p = c.clone(); p[ax] = s > 0 ? b.max[ax] : b.min[ax]; const d = new THREE.Vector3(); d[ax] = s; exhaust = { p, d }; }
    else if (k === "m113" && gr) { const b = new THREE.Box3().setFromObject(gr), p = b.getCenter(new THREE.Vector3()); p.y = b.max.y; exhaust = { p, d: new THREE.Vector3(0, 1, 0.25).normalize() }; } }
  return { g, kind: k, exhaust, fit: f, wheels: W, wheelR: C0.r, mount: find("Gun_Mount"), elev: find("Gun_Elev"), muzzle: find(kn.muzzle) || find("Muzzle"), gunner: gp,
    seats: C0.seats.map(n => at("Seat_" + n)), armoured: f.gun === "m2s" || f.gun === "mk19", hasGun: f.gun !== "none", tracks };
}
// the path the track runs round (m113.py's links(): (y, z) in Blender, its -y the nose), a link every 15 cm of it
const TRACK_PATH = [[-1.65, 0.02], [1.75, 0.02], [2.42, 0.42], [2.2, 0.76], [-2.1, 0.88], [-2.4, 0.6]];
function movingTrack(o) {
  if (!o || !o.isMesh) return null;
  o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, x = (bb.min.x + bb.max.x) / 2;
  const P = TRACK_PATH.map(([by, bz]) => new THREE.Vector3(x, bz, -by));
  // (only if the model is laid out the way the path says: else she keeps her still tracks)
  if (P.some(p => p.y < bb.min.y - 0.1 || p.y > bb.max.y + 0.1 || p.z < bb.min.z - 0.1 || p.z > bb.max.z + 0.1)) return null;
  const n = P.length, len = P.map((p, i) => p.distanceTo(P[(i + 1) % n])), cum = [0]; for (const l of len) cum.push(cum[cum.length - 1] + l);
  const L = cum[n], N = Math.round(L / 0.15), sp = L / N;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.05, sp * 0.92), o.material, N);
  mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  o.parent.add(mesh); o.visible = false;
  const d = new THREE.Object3D();
  const T = { mesh, x, s: 0, move(ds) {
    T.s = ((T.s + ds) % L + L) % L;
    for (let i = 0, j = 0; i < N; i++) {
      const u = (i * sp + T.s) % L; j = 0; while (j < n - 1 && cum[j + 1] <= u) j++;
      const a = P[j], b = P[(j + 1) % n], f = (u - cum[j]) / len[j];
      d.position.lerpVectors(a, b, f); d.rotation.set(Math.atan2(-(b.y - a.y), b.z - a.z), 0, 0); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true; } };
  T.move(0); return T;
}
export const jeep = (fit, flag = OURS) => car("jeep", fit, flag);

// a flag as a texture (js/flags.js: faded, dirty, worn): "ru" the tricolour, "ua" the blue over yellow; kind "paint" for
// one painted on a hull, "cloth" for one flown (ripped at the fly, holed: drawn with alphaTest)
const flagCache = {};
function flagTex(k, kind = "paint") {
  if (!k) return null;
  const key = k + kind; if (flagCache[key]) return flagCache[key];
  const t = new THREE.CanvasTexture(flagCanvas(k, kind)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (flagCache[key] = t);
}
// a PKT-style gun on a pintle out of the cabin side: receiver, box, long barrel with its flash hider, pointing outboard
const gunMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.45, metalness: 0.7 });
function sideGun(sx) {
  const m = new THREE.Group(), box = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gunMat); b.position.set(x, y, z); m.add(b); return b; };
  box(0.06, 0.34, 0.06, 0, -0.2, 0);                    // the pintle post
  box(0.42, 0.11, 0.12, 0.12, 0, 0);                    // receiver
  box(0.14, 0.14, 0.12, 0.0, -0.12, 0.08);              // the ammunition box
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8), gunMat); bar.rotation.z = Math.PI / 2; bar.position.set(0.68, 0.02, 0); m.add(bar);
  const hid = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.1, 8), gunMat); hid.rotation.z = Math.PI / 2; hid.position.set(1.06, 0.02, 0); m.add(hid);
  box(0.05, 0.12, 0.05, -0.1, -0.08, 0);                // grips
  m.position.set(1.3 * sx, 2.0, 2.4); if (sx < 0) m.rotation.y = Math.PI; m.rotation.y += sx * -0.2;
  shadows(m); return m;
}
