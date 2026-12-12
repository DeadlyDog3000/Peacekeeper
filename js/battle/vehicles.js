// PEACEKEEPER — the vehicles' models: the tank, the FPV drone and the helicopter, from models/vehicles (credited in
// models/CREDITS.md). Loaded once, before the battle, only if its contract has the threat; then threats.js builds each
// one from them. Where a model didn't load, threats.js falls back to the one it builds itself.
//   tank()   -> { g, hull, tur, mant, muzzle }        the T-80U: the turret on its ring, the gun in its mantlet
//   fpv()    -> { g, props }                           the FPV with its RPG warhead strapped under it, nose to +z
//   heli()   -> { g, rotor, tail, tailAxis }           the Mi-8: main rotor about y, tail rotor about tailAxis
import * as THREE from "three";
import { GLTFLoader } from "../../lib/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../lib/libs/meshopt_decoder.module.js";

const T = {};
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const load = async (k, file) => { try { T[k] = (await loader.loadAsync(file)).scene; } catch (e) { console.warn("vehicle model", file, e); } };
export async function loadVehicles(threats = []) {
  const jobs = [];
  if (threats.includes("armour")) jobs.push(load("tank", "models/vehicles/t80u.glb"));
  if (threats.includes("drones")) jobs.push(load("fpv", "models/vehicles/fpv.glb"));
  if (threats.includes("heli")) jobs.push(load("heli", "models/vehicles/mi8.glb"));
  await Promise.all(jobs);
}
export const hasModel = k => !!T[k];

const shadows = g => g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
const under = (o, name) => { for (let p = o; p; p = p.parent) if (p.name === name) return true; return false; };

// ---- the tank: the T-80U at its real size (its hull 7 m), nose to +z
export function tank(flag = "ua") {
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
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.44), new THREE.MeshStandardMaterial({ map: flagTex(flag), roughness: 0.8, side: THREE.DoubleSide }));
    fl.position.set(-0.95, 0.55 + 1.82, -1.45 - 0.34); fl.rotation.y = Math.PI / 2; tur.add(fl); }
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
  const fm = new THREE.MeshStandardMaterial({ map: flagTex(flag), roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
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

// a flag as a texture: "ru" the white-blue-red tricolour, "ua" the blue over yellow
const flagCache = {};
function flagTex(k) {
  if (flagCache[k]) return flagCache[k];
  const c = document.createElement("canvas"); c.width = 192; c.height = 120; const x = c.getContext("2d");
  const bands = k === "ua" ? ["#0057b7", "#ffd700"] : ["#f2f2f2", "#1c3f94", "#d52b1e"];
  bands.forEach((b, i) => { x.fillStyle = b; x.fillRect(0, i * 120 / bands.length, 192, 120 / bands.length + 1); });
  x.strokeStyle = "rgba(0,0,0,.55)"; x.lineWidth = 6; x.strokeRect(3, 3, 186, 114);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (flagCache[k] = t);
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
