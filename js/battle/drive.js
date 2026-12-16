// PEACEKEEPER — your own vehicles. On a front with a motor pool (world.js MOTOR) the base has a helipad west of its
// wall and a vehicle lot behind it. At each, a post: F there calls one in (the Mi-8, black, the trident's blue and
// yellow on its boom; or the T-80), F beside it gets you in, F again (stopped, and on the ground) gets you out.
//
// The helicopter flies as one does, not as a camera on a string:
//   W / S        the collective: more or less pitch on the blades, held where you leave it (about half hovers)
//   the mouse    the cyclic: forward tips the nose down, back lifts it, sideways rolls it. The stick springs back to
//                centre when you let the mouse be, and she settles toward level slowly by herself
//   A / D        the pedals: the tail rotor yaws her
//   left button  the gun pods under the nose; the crew in the doors fire the side guns at what they see on their own
// Lift is the rotor's thrust along her own up: tilted, she goes that way, and loses height unless you pull more
// collective. The rotors take seconds to run up; she lifts better moving (translational lift) and near the ground
// (ground effect), worse up high (thin air: she won't climb past six hundred metres or so). Touch down gently and level:
// fast, tipped over, or with the rotor in a tree or a wall, and she's lost, and you with her. The squad near you when
// you get in goes aboard, and gets out where you land.
//
// The tank: W / S drive (and brake), A / D turn the hull, the mouse lays the turret (it turns at its own pace), left
// button the main gun (seven seconds to load), Space the coaxial machine gun, right button the gunner's sight.
//
// The Little Bird (the MH-6) has its own small pad beside the big one: six men ride its benches outside, and shoot
// from them. Every vehicle is bought (campaign.js VEHICLES), the first time at its post, and is yours until it's lost.
// J, flying: the squad aboard goes out. Low and slow (under 35 m, under 6 m/s) they fast-rope down; high (over 110 m)
// they jump, and their canopies open; either way, once down they go in and clear the village.
//
// The fight's ground has an edge: past LIMIT the radio calls you back, at EDGE nothing goes further.
import * as THREE from "three";
import * as FX from "./fx.js";
import * as V from "./vehicles.js";
import { height, SLABS, MOTOR, BLOCK, COLLIDE, LIMIT, EDGE, roadX, BASE, BELTS, WATER } from "./world.js";
import { explode, TARGETS } from "./threats.js";
import * as C from "../campaign.js";
import * as VK from "../vkit.js";

let B = null;
const UP = new THREE.Vector3(0, 1, 0), R = Math.random, G = 9.81;
const DV = { heli: null, bird: null, tank: null, jeep: null, pickup: null, m113: null, in: null, posts: [], cool: { heli: 0, bird: 0, tank: 0, jeep: 0, pickup: 0, m113: 0 }, el: null, warn: 0, look: 0, drops: [], ask: null };
const KINDS = ["heli", "bird", "tank"];
// what each of yours can take before it's a wreck (an RPG: 60 to a helicopter, 70–110 to a Humvee, 35–55 to the tank)
const HP = { jeep: 200, pickup: 150, m113: 320, bird: 220, heli: 300, tank: 320 };
// the cars (the garage fits them: vkit.js): their names, where the wheels touch (for her pitch and roll), the corners
// that strike walls, her engine
const CAR = {
  jeep: { name: "HUMVEE", corn: [0.9, 1.65], hit: [1.05, 2.3], snd: "humvee" },
  pickup: { name: "PICKUP", corn: [0.79, 1.55], hit: [0.95, 2.65], snd: "humvee" },
  m113: { name: "M113", corn: [1.17, 1.8], hit: [1.35, 2.45], snd: "m113" },
};
const CARS = Object.keys(CAR);
const hpPart = v => Math.max(0, v.hp / v.max);
// each aircraft's measure: its rotor tips and its ends (for what it strikes), where it sits on its pad, its guns, how
// lively it is on the stick, how many ride, and where a man goes out of it
const SPEC = {
  // (the Black Hawk: her 16.4 m rotor, the canted tail rotor, nose and tail; eight on the benches by the open doors)
  heli: { disc: [...Array(8)].map((_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4) * 8.18, 3.62, Math.sin(i * Math.PI / 4) * 8.18)).concat([new THREE.Vector3(-0.4, 3.55, -9.95), new THREE.Vector3(0, 1.4, 5.0), new THREE.Vector3(0, 1.6, -8.5)]),
    pods: false, doors: true, agile: 1.1, seats: 8, vmax: 42, rope: [new THREE.Vector3(1.6, 1.9, 0.95), new THREE.Vector3(-1.6, 1.9, 0.95)] },
  bird: { disc: [...Array(8)].map((_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4) * 4.15, 2.9, Math.sin(i * Math.PI / 4) * 4.15 + 0.35)).concat([new THREE.Vector3(-0.25, 2.1, -6.6), new THREE.Vector3(0, 1.4, 1.5), new THREE.Vector3(0, 2.9, -6.2)]),
    pods: false, doors: false, agile: 1.45, seats: 6, vmax: 48, rope: null },
};
if (typeof window !== "undefined") window.__dv = DV;
// (test runs: call one in and climb aboard from the console)
if (typeof window !== "undefined" && /[?&]god/.test(location.search)) DV.test = { spawn: k => spawn(k), getIn: v => getIn(v) };
if (typeof window !== "undefined" && /[?&]god/.test(location.search)) window.__spawnV = k => spawn(k);
DV.test = { spawn: k => spawn(k), getIn: v => getIn(v), getOut: () => getOut(), step: (dt, IN) => driveUpdate(dt, IN) };

export function initDrive(ctx) {
  B = ctx;
  if (MOTOR.heli) DV.posts.push(post("heli", MOTOR.pad.x + 12.5, MOTOR.pad.z - 2, "HELIPAD"));
  if (MOTOR.heli) { DV.small = smallPad(); DV.posts.push(post("bird", DV.small.x + 7.5, DV.small.z, "LITTLE BIRD")); }
  if (MOTOR.tank) DV.posts.push(post("tank", MOTOR.lot.x - 2, MOTOR.lot.z + 10.5, "MOTOR POOL"));
  if (MOTOR.heli) helipad();
  if (MOTOR.tank) lot();
}
export const driving = () => !!DV.in;
// co-op: the vehicles of this battle that are out (driven, or off their bay or pad), to be drawn on the others' screens
// — each player keeps his own motor pool, so only what's moving shows up on theirs: [kind, x, y, z, qx, qy, qz, qw,
// rotor, turret, gun, speed]
const r2 = v => Math.round(v * 100) / 100;
export function myVehicles() {
  const out = []; if (!B) return out;
  for (const k of ["tank", ...CARS, "heli", "bird"]) { const v = DV[k]; if (!v || !v.alive || !v.m) continue;
    const h = spot(k), g = v.m.g; if (DV.in !== v && (!h || Math.hypot(g.position.x - h.x, g.position.z - h.z) < 4)) continue;
    const q = g.quaternion; out.push([k, r2(g.position.x), r2(g.position.y), r2(g.position.z), r2(q.x), r2(q.y), r2(q.z), r2(q.w), r2(v.rpm || 0), r2(v.tur || 0), r2(v.gun || 0), r2(Math.abs(v.speed || 0)), v.air || v.started ? 1 : 0]); }
  return out;
}
// ---- riding in another player's vehicle (coop.js keeps the riders): where each one sits. In the open he sits and can
// shoot from there: a helicopter's benches (the far end of them, the squad's from the near), a pickup's bed, the tank's
// back deck behind the turret. In a Humvee or the M113 he rides inside, out of sight, till he's out.
const RIDE_AT = {
  pickup: [[0.5, 0.77, -1.0, 1], [-0.5, 0.77, -1.0, -1], [0.5, 0.77, -2.0, 1], [-0.5, 0.77, -2.0, -1]],
  tank: [[0.8, 1.36, -2.7, 1], [-0.8, 1.36, -2.7, -1], [0, 1.34, -3.1, 2], [0, 1.34, -3.1, 2]],
};
// (the i-th rider's seat in a vehicle of kind k, model m: where his feet are, in her own frame, which way he faces
//  (out: a quarter turn each, 2 the back) and whether he's in the open)
export function rideSeat(k, m, i) {
  if (k === "heli" || k === "bird") { const S = m.seats || []; if (!S.length) return null; const s = S[Math.max(0, S.length - 1 - i % S.length)];
    return { p: s.p.clone().add(new THREE.Vector3(0, -0.45, 0)), out: s.out, open: true }; }
  if (RIDE_AT[k]) { const a = RIDE_AT[k][i % RIDE_AT[k].length]; return { p: new THREE.Vector3(a[0], a[1], a[2]), out: a[3], open: true }; }
  if (CAR[k]) { const S = m.seats || []; const s = S[Math.min(S.length - 1, 1 + i)] || new THREE.Vector3(0, 1, 0); return { p: s.clone ? s.clone() : new THREE.Vector3(s.x, s.y, s.z), out: 0, open: false }; }
  return null;
}
// (one of my own out in the field, for a rider of another player's sat in it on this machine)
export const ownVehicle = k => { const v = DV[k]; return v && v.alive && v.m ? v : null; };
// (coop.js: whether this player rides with someone, what F offers, and F)
let RH = null; export const rideHook = h => { RH = h; };
// (in a seat of another player's vehicle)
export const ridingNow = () => !!(RH && RH.riding());
export const vehicleName = k => k === "heli" ? "BLACK HAWK" : k === "bird" ? "LITTLE BIRD" : k === "tank" ? "TANK" : CAR[k] ? CAR[k].name : "VEHICLE";
// a stand-in for another player's vehicle: the same model as his, and its engine heard
export function proxyVehicle(k) {
  if (!B) return null;
  const m = k === "heli" ? V.hawk() : k === "bird" ? V.bird() : k === "tank" ? V.tank() : CAR[k] ? V.car(k, C.vehicleFit(k)) : null; if (!m) return null;
  B.scene.add(m.g);
  const snd = FX.engineLoop(k === "heli" || k === "bird" ? "heli" : k === "tank" ? "tank" : CAR[k].snd);
  return { m, snd, air: k === "heli" || k === "bird", k, gone() { snd.stop(); B.scene.remove(m.g); } };
}

// ---------------------------------------------------------------------------------------------------- the pad, the lot
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function helipad() {
  const { x, z } = MOTOR.pad, y = height(x, z);
  const t = canvasTex(512, 512, (c, w) => {
    c.fillStyle = "#6d6c66"; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${R() * 0.06})`; c.fillRect(R() * w, R() * w, 2 + R() * 5, 2 + R() * 5); }
    c.strokeStyle = "rgba(40,40,38,.5)"; c.lineWidth = 2; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, w); c.moveTo(0, i * w / 4); c.lineTo(w, i * w / 4); c.stroke(); }
    c.strokeStyle = "#d8c24a"; c.lineWidth = 16; c.beginPath(); c.arc(w / 2, w / 2, w * 0.36, 0, 7); c.stroke();
    c.fillStyle = "#e9e7df"; const s = w * 0.2; c.fillRect(w / 2 - s * 0.8, w / 2 - s, s * 0.32, s * 2); c.fillRect(w / 2 + s * 0.48, w / 2 - s, s * 0.32, s * 2); c.fillRect(w / 2 - s * 0.5, w / 2 - s * 0.14, s, s * 0.28);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(17, 0.3, 17), [0, 0, new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }), 0, 0, 0].map(k => k || new THREE.MeshStandardMaterial({ color: 0x5a5953, roughness: 0.95 })));
  m.position.set(x, y + 0.02, z); m.receiveShadow = true; B.scene.add(m); SLABS.push({ x, z, hw: 8.5, hd: 8.5, top: y + 0.17 });
  // (the windsock on its pole at the pad's corner)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5, 8), new THREE.MeshStandardMaterial({ color: 0x8a8a84, metalness: 0.6, roughness: 0.4 }));
  pole.position.set(x - 9.5, height(x - 9.5, z + 9.5) + 2.5, z + 9.5); pole.castShadow = true; B.scene.add(pole); solid(x - 9.5, z + 9.5, 0.08, 5);
  // (its sock in five bands, orange and white, on a hoop, sagging towards its tail; a sleeve where it turns on the pole)
  const sc = document.createElement("canvas"); sc.width = 8; sc.height = 80; const sx = sc.getContext("2d");
  for (let i = 0; i < 5; i++) { sx.fillStyle = i % 2 ? "#e8e4da" : "#d8622a"; sx.fillRect(0, i * 16, 8, 16); }
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  const sg = new THREE.CylinderGeometry(0.3, 0.13, 1.9, 16, 10, true), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const s = (0.95 - sp.getY(i)) / 1.9; sp.setX(i, sp.getX(i) - s * s * 0.35); sp.setZ(i, sp.getZ(i) + Math.sin(s * 5) * 0.03 * s); }
  sg.computeVertexNormals();
  const sock = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: st, roughness: 0.85, side: THREE.DoubleSide }));
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 5, 18), pole.material); hoop.rotation.x = Math.PI / 2; hoop.position.y = 0.95; sock.add(hoop);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.65, 5), pole.material); arm.rotation.z = Math.PI / 2; arm.position.set(0.32, 0.95, 0); sock.add(arm);
  sock.rotation.z = Math.PI / 2 - 0.25; sock.position.set(x - 8.45, pole.position.y + 2.28, z + 9.5); sock.castShadow = true; B.scene.add(sock);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 10), pole.material); sleeve.position.set(x - 9.5, pole.position.y + 2.35, z + 9.5); B.scene.add(sleeve);
}
// the Little Bird's pad: a smaller slab beside the big one, on whichever side is clear of walls and trees
const solid = (x, z, r, h) => { const y = height(x, z); COLLIDE.push({ min: new THREE.Vector3(x - r, y - 0.1, z - r), max: new THREE.Vector3(x + r, y + h, z + r), kind: "wood" }); };
// your vehicles' bodies, for a man walking into one: half its width, its back and front, its height (a helicopter's
// cabin, not her rotor or her tail boom, which are over his head)
const BODY = { tank: [1.75, -3.5, 3.3, 2.4], jeep: [1.12, -2.35, 2.4, 1.9], pickup: [0.98, -2.7, 2.75, 1.85], m113: [1.36, -2.45, 2.45, 2.0], bird: [0.78, -1.3, 1.6, 2.3], heli: [1.2, -3.6, 4.6, 2.7] };
export function offVehicles(x, z, y, r) {
  for (const k in BODY) { const v = DV[k]; if (!v || DV.in === v || !v.m) continue; const g = v.m.g.position, dx = x - g.x, dz = z - g.z; if (dx * dx + dz * dz > 36 || Math.abs(g.y - y) > 2) continue;
    const [w, b, f] = BODY[k], a = v.air ? yawOf(v.q) : v.yaw, c = Math.cos(a), s = Math.sin(a); let lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) >= w + r || lz <= b - r || lz >= f + r) continue;
    const o = [w + r - lx, lx + w + r, f + r - lz, lz - b + r], m = Math.min(...o); if (m === o[0]) lx = w + r; else if (m === o[1]) lx = -w - r; else if (m === o[2]) lz = f + r; else lz = b - r;
    x = g.x + lx * c + lz * s; z = g.z - lx * s + lz * c; }
  return [x, z];
}
function smallPad() {
  const p = { x: MOTOR.small.x, z: MOTOR.small.z }, y = height(p.x, p.z);
  const t = canvasTex(256, 256, (c, w) => { c.fillStyle = "#6d6c66"; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${R() * 0.06})`; c.fillRect(R() * w, R() * w, 2 + R() * 4, 2 + R() * 4); }
    c.strokeStyle = "#d8c24a"; c.lineWidth = 10; c.strokeRect(14, 14, w - 28, w - 28);
    c.fillStyle = "#e9e7df"; c.font = "700 120px Oswald, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("H", w / 2, w / 2 + 6); });
  const m = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 9), [0, 0, new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }), 0, 0, 0].map(k => k || new THREE.MeshStandardMaterial({ color: 0x5a5953, roughness: 0.95 })));
  m.position.set(p.x, y + 0.02, p.z); m.receiveShadow = true; B.scene.add(m); SLABS.push({ x: p.x, z: p.z, hw: 4.5, hd: 4.5, top: y + 0.17 });
  return p;
}
// the lot: one hardstanding, 26 by 16, painted in bays — the tank's on the west, the two Humvees' side by side on the
// east under the net — each vehicle parked nose to the vehicle gate in the east wall
const LOT_W = 26, LOT_D = 16;
function lot() {
  const { x, z } = MOTOR.lot, y = height(x, z);
  const t = canvasTex(1024, 630, (c, w, h) => {
    c.fillStyle = "#6a655b"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 12000; i++) { const v = 70 + R() * 80; c.fillStyle = `rgba(${v},${v - 4},${v - 10},.5)`; c.fillRect(R() * w, R() * h, 2 + R() * 3, 2 + R() * 3); }
    // (oil stains where they stand, tyre and track marks out to the gate)
    for (const [bx, by, r] of [[0.25, 0.5, 70], [0.75, 0.29, 40], [0.75, 0.71, 40]]) { const g = c.createRadialGradient(bx * w, by * h, 4, bx * w, by * h, r); g.addColorStop(0, "rgba(25,22,18,.45)"); g.addColorStop(1, "rgba(25,22,18,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    c.fillStyle = "rgba(30,28,24,.18)"; for (const by of [0.42, 0.58]) c.fillRect(w * 0.3, by * h - 10, w * 0.7, 20);
    // (the bays: yellow lines, each bay's name)
    const px = mx => (mx / LOT_W + 0.5) * w, pz = mz => (0.5 - mz / LOT_D) * h;
    c.strokeStyle = "rgba(214,190,70,.85)"; c.lineWidth = 7;
    const bay = (x0, z0, x1, z1, name) => { c.strokeRect(px(x0), pz(z1), px(x1) - px(x0), pz(z0) - pz(z1));
      c.save(); c.fillStyle = "rgba(225,220,200,.7)"; c.font = "700 34px Oswald, sans-serif"; c.textAlign = "center"; c.translate(px(x0) + 26, (pz(z0) + pz(z1)) / 2); c.rotate(-Math.PI / 2); c.fillText(name, 0, 12); c.restore(); };
    bay(-12.5, -7, -0.5, 7, "ARMOUR"); bay(0.5, -7, 12.5, -0.2, "HMMWV 2"); bay(0.5, 0.2, 12.5, 7, "HMMWV 1");
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(LOT_W, 0.16, LOT_D), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  m.position.set(x, y - 0.02, z); m.receiveShadow = true; B.scene.add(m); SLABS.push({ x, z, hw: LOT_W / 2, hd: LOT_D / 2, top: y + 0.06 });
}
// where each is parked on the lot: [x, z] from its middle, all facing east (+x), toward the gate
const BAY = { tank: [-6.5, 0], jeep: [6.5, 3.6], pickup: [6.5, -3.6], m113: [0.5, 0] }, EAST = Math.PI / 2;
// a vehicle's own spot: its bay, or its pad
const spot = k => k === "bird" ? DV.small : k === "heli" ? MOTOR.pad : { x: MOTOR.lot.x + BAY[k][0], z: MOTOR.lot.z + BAY[k][1] };
// what stands on a vehicle's spot: one of yours, alive (it has to be moved off first), and wrecks (cleared away for the new one)
function onSpot(k) { const p = spot(k), r = k === "heli" ? 9 : k === "bird" ? 5 : k === "tank" ? 4.5 : 3;
  return ["tank", ...CARS, "heli", "bird"].map(j => DV[j]).find(v => v && v.alive && v.kind !== k && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < r + v.r * 0.6) || null; }
function clearWrecks(k) { const p = spot(k), r = k === "heli" ? 12 : k === "bird" ? 7 : 6;
  DV.wrecks = (DV.wrecks || []).filter(w => { if (Math.hypot(w.m.g.position.x - p.x, w.m.g.position.z - p.z) > r) return true;
    B.scene.remove(w.m.g); const i = TARGETS.indexOf(w); if (i >= 0) TARGETS.splice(i, 1); return false; }); }
// a post with its sign, and the radio handset box at its foot
function post(kind, x, z, text) {
  const y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x5b4a36, roughness: 0.95 });
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood); p.position.y = 1.1; g.add(p);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, map: canvasTex(384, 108, (c, w, h) => {
    c.fillStyle = "#20241c"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e8e4d6"; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = "#e8e4d6"; c.font = "600 46px Oswald, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2 + 2); }) }));
  sign.position.y = 2.05; sign.rotation.y = Math.PI / 2; g.add(sign);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.22), new THREE.MeshStandardMaterial({ color: 0x3d4430, roughness: 0.7 })); box.position.set(0.12, 1.05, 0); g.add(box);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); B.scene.add(g); solid(x, z, 0.12, 2.2);
  return { kind, p: new THREE.Vector3(x, y, z) };
}

// ---------------------------------------------------------------------------------------------------- calling one in
function spawn(kind) {
  clearWrecks(kind);
  if (kind === "bird") {
    const m = V.bird(); if (!m) { B.toast("NO LITTLE BIRD ON THIS FRONT"); return; }
    const { x, z } = DV.small, y = height(x, z);
    m.g.position.set(x, y, z); B.scene.add(m.g);
    DV.bird = vehicle({ kind, m, frail: 1.3, r: 3, air: true, centre: new THREE.Vector3(0, 1.5, 0),
      vel: new THREE.Vector3(), w: new THREE.Vector3(), q: m.g.quaternion, coll: 0, rpm: 0, stick: new THREE.Vector2(), ground: true, crew: [0, 0], crewN: [0, 0], gunT: 0,
      snd: FX.engineLoop("heli"), aboard: [] });
    B.toast("THE LITTLE BIRD'S ON ITS PAD. HOLD F NEXT TO IT TO GET IN");
  } else if (kind === "heli") {
    const m = V.hawk(); if (!m) { B.toast("NO HELICOPTER ON THIS FRONT"); return; }
    const { x, z } = MOTOR.pad, y = height(x, z);
    m.g.position.set(x, y, z); B.scene.add(m.g);
    DV.heli = vehicle({ kind, m, r: 4.2, air: true, centre: new THREE.Vector3(0, 1.6, -0.5),
      vel: new THREE.Vector3(), w: new THREE.Vector3(), q: m.g.quaternion, coll: 0, rpm: 0, stick: new THREE.Vector2(), ground: true, crew: [0, 0], crewN: [0, 0], gunT: 0,
      snd: FX.engineLoop("heli"), aboard: [] });
    B.toast("THE HELICOPTER'S ON THE PAD. HOLD F NEXT TO HER TO GET IN");
  } else if (CAR[kind]) {
    const m = V.car(kind, C.vehicleFit(kind)); if (!m) { B.toast(`NO ${CAR[kind].name} ON THIS FRONT`); return; }
    const { x, z } = spot(kind); m.g.position.set(x, height(x, z), z); m.g.rotation.y = EAST; B.scene.add(m.g);
    DV[kind] = carOf(kind, m, EAST);
    B.toast(`THE ${C.VEHICLES[kind].name} IS ON THE LOT. HOLD F NEXT TO IT TO GET IN`);
  } else {
    const m = V.tank(); if (!m) { B.toast("NO TANK ON THIS FRONT"); return; }
    const { x, z } = spot("tank"); m.g.position.set(x, height(x, z), z); m.g.rotation.y = EAST; B.scene.add(m.g);
    DV.tank = vehicle({ kind, m, r: 3.4, air: false, centre: new THREE.Vector3(0, 1.3, 0), armour: true,
      yaw: EAST, speed: 0, tur: 0, gun: 0, reload: 0, coax: 0, snd: FX.engineLoop("tank") });
    B.toast("THE TANK'S ON THE LOT. HOLD F NEXT TO IT TO GET IN");
  }
  FX.radioSound();
}
// a Humvee the enemy took, standing in the town (missions.js): yours again once you're in it
export function placeHumvee(x, z, yaw) {
  const m = V.car("jeep", { gun: "m2" }); if (!m) return null;
  m.g.position.set(x, height(x, z), z); m.g.rotation.y = yaw; B.scene.add(m.g);
  return DV.jeep = carOf("jeep", m, yaw);
}
// a car: her fit's numbers (vkit.js) for what she takes, how fast she goes, her gun; a man on the gun if she has one
function carOf(kind, m, yaw) {
  const st = VK.stats(kind, m.fit), v = vehicle({ kind, m, st, r: kind === "m113" ? 2.9 : 2.6, air: false, centre: new THREE.Vector3(0, 1.1, 0), jeep: true, tracked: kind === "m113",
    yaw, speed: 0, steer: 0, tur: 0, gun: 0, fireT: 0, burst: 0, gunner: null, riders: [], playerGun: false, snd: FX.engineLoop(CAR[kind].snd) });
  v.hp = v.max = st.hp; return v;
}
// what every vehicle of yours is, to the rest of the battle: a target the enemy can hit (rounds, blasts), on your side
function vehicle(o) {
  const v = Object.assign(o, { hp: HP[o.kind], max: HP[o.kind], alive: true, team: "blue", name: o.kind === "heli" ? "YOUR BLACK HAWK" : o.kind === "bird" ? "YOUR LITTLE BIRD" : o.jeep ? "YOUR " + CAR[o.kind].name : "YOUR TANK", pos: new THREE.Vector3(), crouch: false, speedNow: 0,
    get chest() { return this.pos.clone(); } });
  v.top = () => v.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
  // (rifle rounds: nothing to a tank, a little to a helicopter, some to a Humvee's armour; less to the armoured one)
  v.onHit = (dmg, by) => { if (!v.alive || (by && by.team === "blue")) return; hurtV(v, v.air ? dmg * 0.045 : v.jeep ? dmg * v.st.rifle * (v.screen > B.S.time ? 0.5 : 1) : 0, by); if (v.jeep) exposed(v, dmg, by); };
  v.onBlast = p => { if (!v.alive) return; const d = v.pos.distanceTo(p); hurtV(v, (v.air ? 55 : v.jeep ? 60 : 24) * Math.max(0.25, 1 - d / 8), null); };
  // (an RPG's warhead: a tank's side or rear goes in two, its front takes three; a Humvee goes in one, the armoured one
  //  nearly; a helicopter is badly hurt)
  v.rocket = (dir, by) => { if (!v.alive) return;
    if (v.air) return hurtV(v, 60, by);
    if (v.jeep) { if (v.st.slat && R() < v.st.slat) { FX.column(v.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0.8, 4, 0x55524c); if (DV.in === v) B.toast("RPG HIT. THE CAGE TOOK IT"); return hurtV(v, 12, by); }
      return hurtV(v, v.st.rpg, by); }
    const front = -(dir.x * Math.sin(v.yaw) + dir.z * Math.cos(v.yaw)) > 0.75;
    hurtV(v, front ? 35 : 55, by); if (v.alive && DV.in === v) B.toast(front ? "RPG ON THE FRONT ARMOUR" : "RPG IN THE SIDE! GET HER OUT OF THERE"); };
  v.strike = p => { hurtV(v, v.air ? 120 : 45, null); explode(p, 5, 80, { team: "red", name: "FPV", pos: p, isPlayer: false, ai: {} }, 0.9); };
  place(v); TARGETS.push(v);
  return v;
}
function place(v) { v.pos.copy(v.centre).applyQuaternion(v.m.g.quaternion).add(v.m.g.position); }
function hurtV(v, dmg, by) {
  if (dmg <= 0) return; v.hp -= dmg * (v.frail || 1);
  if (DV.in === v) { B.VIEW.shake = Math.max(B.VIEW.shake, Math.min(1.5, dmg * 0.05)); if (B.damageFlash && by) B.damageFlash(by.pos); }
  if (v.hp <= 0) wreck(v, by);
  else if (hpPart(v) < 0.35 && !v.smoking) { v.smoking = true; if (DV.in === v) B.toast(v.air ? "SHE'S HIT BAD. PUT HER DOWN" : `THE ${v.jeep ? CAR[v.kind].name : "TANK"} IS BADLY HIT`); }
  // (the smoke dischargers: the first time she's badly hurt, a screen all round her)
  if (v.alive && v.jeep && v.st.smoke && !v.smoked && hpPart(v) < 0.6) { v.smoked = true; v.screen = B.S.time + 14; FX.boomSound(v.pos, 0.35);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, p = v.pos.clone().add(new THREE.Vector3(Math.cos(a) * 9, 0, Math.sin(a) * 9)); p.y = height(p.x, p.z); setTimeout(() => FX.column(p, 2.4, 16, 0xbdb9b0), 250 + i * 60); }
    if (DV.in === v) B.toast("SMOKE, SMOKE, SMOKE!"); }
}
// (a car's gunner up in the open: some of what hits her finds him — far less behind a shield; you, on the gun, too)
function exposed(v, dmg, by) {
  const m = v.playerGun ? B.player() : v.gunner; if (!m || !m.alive || R() > 0.22) return;
  const d = dmg * 0.6 * (1 - v.st.cover);
  if (m.isPlayer) { m.hp -= d * 0.4; if (B.damageFlash && by) B.damageFlash(by.pos); if (m.hp <= 0) { getOut(true); B.kill(m, by); } }
  else { m.hp -= d * 0.35; if (m.hp <= 0) { v.gunner = null; m.aboard = null; show(m, true); B.kill(m, by); } }
}
function wreck(v, by) {
  if (!v.alive) return;
  if (v.air && !v.falling && !v.ground) { v.falling = true; v.hp = 0; if (DV.in === v) B.toast("TAIL ROTOR'S GONE. BRACE!"); return; }
  v.alive = false; v.snd.stop();
  const p = v.pos.clone();
  explode(p, v.air ? 12 : 9, 140, { team: "red", name: "WRECK", pos: p, isPlayer: false, ai: {} }, v.air ? 2.4 : 2.0);
  B.S.threats.wrecks.push({ p: p.clone().add(new THREE.Vector3(0, 1.5, 0)), t: 0, burn: 150, k: 1.3 });
  v.m.g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color && o.material.color.multiplyScalar(0.3); } });
  const P = B.player();
  if (v.aboard) for (const u of v.aboard) { u.aboard = null; show(u, true); B.kill(u, null); }
  // (a car's crew: hurt and out, not dead — her doors are armoured)
  if (v.jeep) { for (const u of [v.gunner, ...v.riders].filter(Boolean)) { u.aboard = null; show(u, true); u.hp = Math.min(u.hp, 35); const a = new THREE.Vector3((R() - 0.5) * 6, 0, (R() - 0.5) * 6).add(v.m.g.position); u.pos.set(a.x, height(a.x, a.z), a.z); } v.gunner = null; v.riders = []; }
  if (DV.in === v) {
    getOut(true);
    // (out of a tank you get, hurt; out of a helicopter that hit the ground, you don't)
    if (v.air) B.kill(P, null); else { P.hp = Math.min(P.hp, 30); P.bleed = Math.max(P.bleed, 1.2); B.toast(`${v.jeep ? "THE " + CAR[v.kind].name : "THE TANK"} IS BURNING. YOU GOT OUT`); }
  }
  DV.cool[v.kind] = 45; DV[v.kind] = null; (DV.wrecks = DV.wrecks || []).push(v);
  // (lost: it has to be bought again)
  C.loseVehicle(v.kind); B.toast(C.ownsVehicle(v.kind) ? `THE ${C.VEHICLES[v.kind].name} IS A WRECK. IT'S STILL YOURS, AND THE MOTOR POOL CAN FIX IT FOR $${C.wreckRepairPrice(v.kind).toLocaleString("en-US")}` : `THE ${C.VEHICLES[v.kind].name}'S GONE`);
}

// ---------------------------------------------------------------------------------------------------- F
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
function nearVehicle() {
  const P = B.player();
  for (const v of [DV.heli, DV.bird, DV.tank, ...CARS.map(k => DV[k])]) if (v && v.alive && near(P.pos, v.m.g.position, v.air ? 7.5 : v.jeep ? 4 : 5.5) && Math.abs(P.pos.y - v.m.g.position.y) < 3) return v;
  for (const n of nests()) if (near(P.pos, n.g.man, 1.9) && Math.abs(P.pos.y - n.g.p.y) < 2) return n;
  return null;
}
function nearPost() { const P = B.player(); return DV.posts.find(p => near(P.pos, p.p, 2.6)) || null; }
// the words under the crosshair when F would do something here (null when it wouldn't)
export function drivePrompt() {
  if (!B || !B.player()) return null;
  if (RH && RH.riding()) return RH.prompt();
  if (DV.in) return canLeave(DV.in) ? (DV.in.nest ? `HOLD <b>F</b> OFF THE GUN` : `HOLD <b>F</b> GET OUT`) : null;
  const v = nearVehicle(); if (v) return `HOLD <b>F</b> ${v.nest ? "MAN THE MACHINE GUN" : v.kind === "bird" ? "FLY THE LITTLE BIRD" : v.air ? "FLY THE BLACK HAWK" : v.jeep ? "DRIVE THE " + CAR[v.kind].name : "DRIVE THE TANK"}`;
  const p = nearPost(); if (p) return `HOLD <b>F</b> VEHICLE REQUEST`;
  return RH ? RH.prompt() : null;
}
export function driveKey() {
  if (!B) return false;
  if (DV.in) { if (canLeave(DV.in)) getOut(); else B.toast(DV.in.air ? "PUT HER DOWN FIRST" : "STOP FIRST"); return true; }
  if (RH && RH.riding()) return RH.key();
  const v = nearVehicle(); if (v) { getIn(v); return true; }
  // (at a post: the vehicle request tablet, everything this front's motor pool can send)
  const p = nearPost(); if (p) { openPortal(p.kind); return true; }
  return RH ? RH.key() : false;
}
// (a helicopter: sat on her wheels, near enough still. Not only the frame she touched down: with the collective at idle
//  she can rest a hair above the ground, lifting and settling, and "put her down first" came up while she sat there)
const canLeave = v => v.air ? (v.ground || v.m.g.position.y - height(v.m.g.position.x, v.m.g.position.z, v.m.g.position.y + 0.6) < 0.4) && Math.hypot(v.vel.x, v.vel.z) < 2.5 && Math.abs(v.vel.y) < 2 : Math.abs(v.speed) < 1.5;
function getIn(v) {
  const P = B.player();
  if (v.nest) return manGun(v);
  if (!v.air) { const at = v.m.g.position; if (v.jeep) { FX.driveSound("door_open", at); setTimeout(() => FX.driveSound("door_close", at), 700); } else FX.driveSound("hatch", at);
    // (her engine running from the moment someone's in, with no starter heard; off again when he gets out)
    v.started = true; }
  DV.in = v; P.aboard = v; show(P, v.air ? !!v.m.pilot : !!(v.jeep && GLAZED[v.kind]), false); P.crouch = false;
  B.VIEW.yaw = v.air ? yawOf(v.q) : v.yaw + v.tur; B.VIEW.pitch = v.air ? -0.15 : -0.05;
  if (v.air) {
    // (the squad close by climbs in with you)
    v.aboard = B.units.filter(u => u.alive && u.team === "blue" && !u.isPlayer && !u.crew && !u.captive && !u.aboard && !u.drop && u.pos.distanceTo(P.pos) < 35)
      .sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, SPEC[v.kind].seats);
    // (on the benches: the Little Bird's out in the wind, the Black Hawk's in her doorways)
    for (const u of v.aboard) { u.aboard = v; show(u, !!v.m.seats, v.kind === "bird"); u.crouch = !!v.m.seats; }
    B.toast((v.aboard.length ? `${v.aboard.length} ABOARD · ` : "") + "RUNNING UP THE ROTORS" + (v.aboard.length ? " · J TO PUT THEM OUT" : ""));
  } else if (v.jeep) {
    // (the nearest of the squad up on the gun; up to three more in the back)
    const mates = B.units.filter(u => u.alive && u.team === "blue" && !u.isPlayer && !u.crew && !u.captive && !u.aboard && !u.drop && u.pos.distanceTo(P.pos) < 35).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos));
    // (a man you're bringing home has no gun to work: he rides inside, and first)
    v.gunner = v.m.hasGun ? mates.find(u => !u.unarmed) || null : null; v.riders = mates.filter(u => u !== v.gunner).sort((a, b) => (b.unarmed ? 1 : 0) - (a.unarmed ? 1 : 0)).slice(0, seatsOf(v)); v.playerGun = false;
    if (v.gunner) { v.gunner.aboard = v; v.gunner.crouch = false; }
    for (const u of v.riders) { u.aboard = v; show(u, false); }
    B.toast(`${CAR[v.kind].name}. ${!v.m.hasGun ? (v.riders.length ? v.riders.length + " IN THE BACK" : "NO GUN ON HER") : v.gunner ? v.gunner.name + " IS ON THE GUN" : "NOBODY ON THE GUN, G TO TAKE IT"}. W/S TO DRIVE, A/D TO ${v.tracked ? "TURN" : "STEER"}`);
  } else B.toast("TANK. W/S TO DRIVE, A/D TO TURN, THE MOUSE TURNS THE TURRET. LEFT BUTTON FOR THE GUN, SPACE FOR THE MG");
  hud();
}
function boardHeli(v, dt) {
  v.boardT = (v.boardT || 0) - dt; if (v.boardT > 0) return; v.boardT = 0.3;
  v.aboard = v.aboard || []; const at = v.m.g.position, got = [];
  for (const u of B.units) {
    if (v.aboard.length >= SPEC[v.kind].seats) break;
    if (!u.alive || u.team !== "blue" || u.isPlayer || u.crew || u.captive || u.aboard || u.drop || u.escort || u.remote || u.proxy) continue;
    if (Math.hypot(u.pos.x - at.x, u.pos.z - at.z) > 6.5 || Math.abs(u.pos.y - at.y) > 4) continue;
    v.aboard.push(u); u.aboard = v; show(u, !!v.m.seats, v.kind === "bird"); u.crouch = !!v.m.seats; got.push(u);
  }
  if (got.length) B.toast(got.length === 1 ? `${got[0].name} IS ABOARD` : `${got.length} MORE ABOARD`);
}
function getOut(dead = false) {
  const v = DV.in, P = B.player(); if (!v) return;
  if (v.nest) return offGun(v, dead);
  DV.in = null; P.aboard = null; show(P, true); P.crouch = false;
  // (out of a car or the tank: he switches her off, her engine quiet and no smoke from her pipe)
  if (!v.air) v.started = false;
  if (!v.air && !dead) FX.driveSound(v.jeep ? "door_open" : "hatch", v.m.g.position);
  // (out of the door, or off the back deck)
  const side = new THREE.Vector3(v.air ? 3.4 : 2.9, 0, v.air ? 3 : 0).applyQuaternion(v.m.g.quaternion), at = v.m.g.position.clone().add(side);
  if (!dead) { P.pos.set(at.x, height(at.x, at.z, v.m.g.position.y + 0.6), at.z); P.vel.set(0, 0, 0); }
  if (v.air && v.aboard && !dead) { v.aboard.forEach((u, i) => { u.aboard = null; show(u, true);
      const a = new THREE.Vector3((v.kind === "bird" ? 2.2 : 4) + (i % 3) * 1.2, 0, 2 - Math.floor(i / 3) * 1.6).applyQuaternion(v.m.g.quaternion).add(v.m.g.position); u.pos.set(a.x, height(a.x, a.z, v.m.g.position.y + 0.6), a.z); u.crouch = false; });
    if (v.aboard.length) B.toast("THE SQUAD IS OUT"); v.aboard = []; }
  // (out of the Humvee: the gunner down off the roof, the rest out of the doors)
  if (v.jeep && !dead) { const out = [v.gunner, ...v.riders].filter(Boolean);
    out.forEach((u, i) => { u.aboard = null; show(u, true); u.crouch = false; const a = new THREE.Vector3(i % 2 ? -2.2 : 2.2, 0, -1 - Math.floor(i / 2) * 1.4).applyQuaternion(v.m.g.quaternion).add(v.m.g.position); u.pos.set(a.x, height(a.x, a.z), a.z); });
    v.gunner = null; v.riders = []; v.playerGun = false; }
  B.VIEW.pitch = 0; hud();
}
// G, in a Humvee: you from the wheel up to the gun, or back (your gunner, if you have one, takes the other place)
// (how many ride in the back: a Humvee or a pickup three, four with no gun on the roof; an M113 her eight)
const seatsOf = v => (VK.KIT[v.kind] || { seats: 3 }).seats + (v.m.hasGun ? 0 : 1);
export function driveSwap() {
  const v = DV.in; if (!v || !v.jeep) return false;
  if (!v.m.hasGun) { B.toast("NO GUN ON HER. YOU CAN FIT ONE IN THE GARAGE"); return true; }
  v.playerGun = !v.playerGun; FX.driveSound("hatch", v.m.g.position, 0.8);
  if (v.playerGun && v.gunner) { v.riders.push(v.gunner); show(v.gunner, false); v.gunner = null; }
  else if (!v.playerGun && v.riders.length) { v.gunner = v.riders.shift(); show(v.gunner, true); }
  B.toast(v.playerGun ? "ON THE GUN · MOUSE AIM · LEFT BUTTON FIRE · G BACK TO THE WHEEL" : `AT THE WHEEL${v.gunner ? " · " + v.gunner.name + " ON THE GUN" : ""}`);
  hud(); return true;
}
// a man shown or hidden in his seat: his body, and his rifle and gloves with him (they hang off the scene, not him)
// (his body, and what stands apart from it: the gun in his hands, the gloves closed on it — shown only with the gun, or
//  they'd hang in the air where it was — and the rifle slung on his back)
function show(u, on, armed = on) { u.op.root.visible = on; if (u.op.gun) u.op.gun.visible = on && armed; for (const k in u.op.gloves || {}) u.op.gloves[k].visible = on && armed;
  if (u.op.slung) u.op.slung.visible = on; }
const yawOf = q => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };

// ---------------------------------------------------------------------------------------------------- each frame
export function driveUpdate(dt, IN) {
  if (!B) return;
  for (const k in DV.cool) DV.cool[k] = Math.max(0, DV.cool[k] - dt);
  const P = B.player();
  if (DV.heli) heliStep(DV.heli, dt, DV.in === DV.heli ? IN : null);
  if (DV.bird) heliStep(DV.bird, dt, DV.in === DV.bird ? IN : null);
  if (DV.tank) tankStep(DV.tank, dt, DV.in === DV.tank ? IN : null);
  for (const k of CARS) if (DV[k]) jeepStep(DV[k], dt, DV.in === DV[k] ? IN : null);
  for (const n of nests()) nestStep(n, dt, DV.in === n ? IN : null);
  // (whoever's aboard goes where it goes)
  const v = DV.in;
  if (v && v.air && v.alive && B.S.sq && B.S.sq.mode === "follow" && canLeave(v)) boardHeli(v, dt);
  // (behind glass you're seen in your seat: at the wheel (seatAll), or at a helicopter's controls; elsewhere you're the vehicle)
  if (v && P) { const sat = !v.nest && (v.air ? !!v.m.pilot : !!(v.jeep && GLAZED[v.kind] && !v.playerGun));
    if (sat && v.air) { v.m.g.updateMatrixWorld(true); P.pos.copy(v.m.pilot).applyMatrix4(v.m.g.matrixWorld); P.pos.y -= 0.45; P.yaw = yawOf(v.q); P.pitch = -0.05; P.crouch = true; if (B.animate) B.animate(P, 0, 0, false); }
    else if (!sat) { P.pos.copy(v.nest ? v.seat : v.m.g.position); P.yaw = B.VIEW.yaw; }
    P.vel.set(0, 0, 0); P.speed = v.air ? v.vel.length() : Math.abs(v.speed); }
  // (on the benches, the Little Bird's outside, the Black Hawk's in her open doors: each man in his seat, facing out,
  //  his rifle on what he can see)
  for (const w of [DV.bird, DV.heli]) if (w && w.aboard && w.m.seats) { const g = w.m.g; g.updateMatrixWorld(true); const yaw = yawOf(w.q);
    w.aboard.forEach((u, i) => { const s = w.m.seats[i]; if (!s) return; u.pos.copy(s.p).applyMatrix4(g.matrixWorld); u.pos.y -= 0.45; u.yaw = yaw + s.out * Math.PI / 2; u.pitch = -0.15; u.speed = 0; u.crouch = true; if (B.animate) B.animate(u, 0, 0, false); });
    if (w.kind === "bird" && w.rpm > 0.9 && !w.ground) riders(w, dt); }
  dropStep(dt);
  // the edge of the fight, on foot as much as in anything
  if (P && P.alive) { const far = Math.max(Math.abs(P.pos.x), Math.abs(P.pos.z));
    if (far > LIMIT) { DV.warn -= dt; if (DV.warn <= 0) { DV.warn = 5; FX.radioSound(); B.toast("WRONG WAY. THE FIGHT'S BEHIND YOU"); } } else DV.warn = 0; }
  if (v) { DV.hudT = (DV.hudT || 0) - dt; if (DV.hudT <= 0) { DV.hudT = 0.1; hud(); } }
}
// a vehicle kept inside the edge: put back on it, and what was carrying it further taken away
function fence(p, vel) {
  for (const a of ["x", "z"]) if (Math.abs(p[a]) > EDGE) { p[a] = Math.sign(p[a]) * EDGE; if (vel && Math.sign(vel[a]) === Math.sign(p[a])) vel[a] = 0; }
}

// ---- the helicopter
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _w = new THREE.Vector3();
// flown by you: the flight computer between you and her. The mouse turns her, W/S fly her forward and back, A/D slide
// her sideways, Space and Ctrl climb and sink; let go and she holds her height and slows to a hover. She still leans
// into what she does and carries her weight through it, but she can't be rolled over or flown into the ground by a
// slip of the stick. (Shot down she falls as she would, with nothing between.)
function assisted(H, dt, IN, SP) {
  const k = IN.keys, g = H.m.g;
  H.rpm = Math.min(1, H.rpm + dt / 3.5);
  if (H.head === undefined) H.head = yawOf(H.q);
  H.head -= IN.dx * 0.0022 * (B.sens || 1);
  const fw = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), sd = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), cl = (k.Space ? 1 : 0) - (k.ControlLeft || k.KeyC ? 1 : 0);
  const agl = g.position.y - height(g.position.x, g.position.z), lift = H.rpm > 0.9;
  const vmax = SP.vmax, low = agl < 4 ? 0.25 : 1;
  const F = new THREE.Vector3(Math.sin(H.head), 0, Math.cos(H.head)), R = new THREE.Vector3(-Math.cos(H.head), 0, Math.sin(H.head));
  const want = F.clone().multiplyScalar(fw * vmax * low).addScaledVector(R, sd * vmax * 0.45 * low);
  // (climb and sink at a pace she can take, slower near the ground so she settles rather than lands hard)
  let wy = cl > 0 ? 8 : cl < 0 ? (agl < 8 ? -2.2 : -7) : 0;
  if (!lift) { want.set(0, 0, 0); wy = H.ground ? 0 : -3; }
  // (coming down to land with way on her: low over the ground she brakes hard, and holds just off it until she's slowed
  //  enough to set down — flying her down onto the field at speed had her touch down at 90 km/h and blow up)
  const hs0 = Math.hypot(H.vel.x, H.vel.z), flare = agl < 7 && lift;
  if (flare && wy < 0 && hs0 > 6 && agl < 2.5) wy = Math.max(wy, (2.5 - agl) * 1.5 - 0.6);
  const acc = Math.min(1, dt * (flare && hs0 > want.length() ? 2.6 : 0.75)), accY = Math.min(1, dt * 1.6);
  const dvx = (want.x - H.vel.x) * acc, dvz = (want.z - H.vel.z) * acc;
  H.vel.x += dvx; H.vel.z += dvz; H.vel.y += (wy - H.vel.y) * accY;
  H.coll = THREE.MathUtils.clamp(0.55 + H.vel.y * 0.05 + Math.hypot(dvx, dvz) / Math.max(dt, 1e-3) * 0.01, 0, 1);
  // (her lean: nose down into the speed she's gaining, banked into the turn and the slide)
  const af = (dvx * F.x + dvz * F.z) / Math.max(dt, 1e-3), ar = (dvx * R.x + dvz * R.z) / Math.max(dt, 1e-3);
  const yawNow = yawOf(H.q); let dy = H.head - yawNow; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const turn = THREE.MathUtils.clamp(dy * 2, -1, 1);
  const tp = H.ground ? 0 : THREE.MathUtils.clamp(af * 0.045 + (H.vel.dot(F) / vmax) * 0.12, -0.38, 0.38);
  const tr = H.ground ? 0 : THREE.MathUtils.clamp(ar * 0.05 - turn * 0.18 * Math.min(1, Math.hypot(H.vel.x, H.vel.z) / 10), -0.42, 0.42);
  H.tp = (H.tp || 0) + (tp - (H.tp || 0)) * Math.min(1, dt * 3); H.tr = (H.tr || 0) + (tr - (H.tr || 0)) * Math.min(1, dt * 3);
  const yawTo = yawNow + THREE.MathUtils.clamp(dy, -dt * 1.6, dt * 1.6) * (H.ground && !lift ? 0 : 1);
  _q.setFromEuler(new THREE.Euler(H.tp, yawTo, H.tr, "YXZ")); H.q.copy(_q); H.w.set(0, 0, 0); H.stick.set(0, 0);
}
// her rotor's tips (eight points round the disc) and the tail rotor, for what she might strike
function heliStep(H, dt, IN) {
  const g = H.m.g, q = H.q, SP = SPEC[H.kind], DISC = SP.disc;
  _f.set(0, 0, 1).applyQuaternion(q); _u.set(0, 1, 0).applyQuaternion(q); _r.set(-1, 0, 0).applyQuaternion(q);
  if (IN && H.alive && !H.falling) assisted(H, dt, IN, SP);
  else {
  // the controls: collective, cyclic (the mouse moves the stick; it springs back), pedals
  let pedal = 0;
  if (IN && H.alive) {
    const k = IN.keys;
    if (k.KeyW || k.Space) H.coll = Math.min(1, H.coll + dt * 0.42);
    if (k.KeyS || k.ControlLeft || k.KeyC) H.coll = Math.max(0, H.coll - dt * 0.42);
    pedal = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0);
    H.stick.x = THREE.MathUtils.clamp(H.stick.x + IN.dx * 0.0042, -1, 1); H.stick.y = THREE.MathUtils.clamp(H.stick.y - IN.dy * 0.0042, -1, 1);
    H.rpm = Math.min(1, H.rpm + dt / 7);
  } else H.rpm = Math.max(0, H.rpm - dt / (H.alive ? 14 : 4));
  // (nobody at the controls: the collective goes down with him getting out, and she stays on her wheels while the rotor
  //  winds down — it stayed where he'd left it before, and she flew off empty and came down hard)
  if (!IN && H.alive && !H.falling) { H.coll = Math.max(0, H.coll - dt * 2.5); const up = g.position.y - height(g.position.x, g.position.z); if (up < 5) { H.coll = 0; H.vel.y = Math.max(-1.6, Math.min(0, H.vel.y)); H.vel.x *= 1 - Math.min(1, dt * 3); H.vel.z *= 1 - Math.min(1, dt * 3); } }
  const back = Math.min(1, dt * 2.4); H.stick.x -= H.stick.x * back; H.stick.y -= H.stick.y * back;
  if (H.falling) { H.coll = 0.25; pedal = 0; H.stick.set(0, 0); }
  // the rotor's thrust along her up: the collective times the rotor's speed squared; thinner air higher up, more lift
  // moving (translational lift, past ~10 m/s) and in ground effect (within a rotor's width of the ground)
  const agl = g.position.y - height(g.position.x, g.position.z), hs = Math.hypot(H.vel.x, H.vel.z);
  const air = Math.max(0, 1 - g.position.y / 1200), etl = 1 + 0.14 * THREE.MathUtils.smoothstep(hs, 5, 18), ge = 1 + 0.16 * Math.max(0, 1 - agl / 21);
  const T = H.coll * 2.0 * G * H.rpm * H.rpm * air * etl * ge;
  _v.copy(_u).multiplyScalar(T); _v.y -= G;
  // drag, in her own axes: little nose-on, more side-on, most flat-on (a falling Mi-8 is a barn door)
  const lf = H.vel.dot(_f), lu = H.vel.dot(_u), lr = H.vel.dot(_r);
  _v.addScaledVector(_f, -lf * Math.abs(lf) * 0.0011).addScaledVector(_r, -lr * Math.abs(lr) * 0.006).addScaledVector(_u, -lu * Math.abs(lu) * 0.02);
  H.vel.addScaledVector(_v, dt);
  // her turning: the stick and the pedals push, the air and the rotor's own stiffness damp it, and she rights herself a
  // little when you let the stick go; moving, the tail fin turns her into the wind (weathervaning)
  const pitch = Math.asin(THREE.MathUtils.clamp(-_f.y, -1, 1)), roll = Math.asin(THREE.MathUtils.clamp(-_r.y, -1, 1));
  const auth = H.rpm * H.rpm * (H.ground ? 0.25 : 1) * SP.agile;
  _w.set(H.stick.y * 2.3 * auth - pitch * 0.55 - H.w.x * 1.9,
    pedal * 1.35 * auth - H.w.y * 1.6 - lr * 0.018 * (hs > 8 ? 1 : 0) + (H.falling ? 4.5 : 0),
    H.stick.x * 2.6 * auth - roll * 0.7 - H.w.z * 2.1);
  H.w.addScaledVector(_w, dt);
  if (H.w.lengthSq() > 1e-10) { const a = H.w.length() * dt; _q.setFromAxisAngle(_w.copy(H.w).normalize(), a); q.multiply(_q).normalize(); }
  }
  const hs = Math.hypot(H.vel.x, H.vel.z);
  // move, then the ground and what's standing on it
  g.position.addScaledVector(H.vel, dt); fence(g.position, H.vel);
  // (her wheels on the ground, or on the pad's slab)
  const gy = height(g.position.x, g.position.z, g.position.y + 0.6);
  H.ground0 = H.ground; H.ground = false;
  if (g.position.y <= gy) {
    const vy = -H.vel.y, level = _u.y; H.ground = true;
    // (a crash: falling, dropped in, on her side, or flown into the ground fast; a rough landing short of that hurts her)
    if (H.falling || vy > 9 || level < 0.72 || hs > 24) { g.position.y = gy; wreck(H, null); return; }
    const rough = Math.max(0, vy - 4.5) * 14 + Math.max(0, hs - 9) * 9 + Math.max(0, 0.86 - level) * 600;
    if (rough > 0 && !H.ground0) { hurtV(H, rough, null); if (DV.in === H) B.toast("HARD LANDING"); if (!H.alive) return; }
    g.position.y = gy; if (H.vel.y < 0) H.vel.y = 0;
    // (on her wheels: rolling to a stop, settled level, yaw held by the tyres)
    H.vel.x *= 1 - Math.min(1, dt * 2.2); H.vel.z *= 1 - Math.min(1, dt * 2.2); H.w.x *= 0.5; H.w.z *= 0.5; H.w.y *= 1 - Math.min(1, dt * 3);
    const yaw = yawOf(q); _q.setFromAxisAngle(UP, yaw); q.slerp(_q, Math.min(1, dt * 5));
  }
  // (the rotor in a tree or a wall; the nose or the tail against one)
  if (H.alive && H.rpm > 0.3) { g.updateMatrixWorld(true);
    for (const lp of DISC) { const wp = lp.clone().applyMatrix4(g.matrixWorld);
      for (const b of BLOCK) if (wp.x > b.min.x && wp.x < b.max.x && wp.z > b.min.z && wp.z < b.max.z && wp.y > b.min.y && wp.y < b.max.y) { if (DV.in === H) B.toast("ROTOR STRIKE"); wreck(H, null); if (H.alive) { H.hp = 0; H.falling = true; } return; }
      if (lp.y > 5 && wp.y < height(wp.x, wp.z) + 0.1 && !H.ground) { if (DV.in === H) B.toast("ROTOR STRIKE"); H.falling = true; } } }
  if (!H.alive) return;
  // (her downwash raising the dust under her, near the ground: thickest as she settles and sits with the rotor turning)
  { const agl = g.position.y - gy; if (H.rpm > 0.4 && agl < 16 && !H.falling && !(WATER && Math.abs(g.position.z - WATER.z) < WATER.w)) { H.dustT = (H.dustT || 0) - dt;
    if (H.dustT <= 0) { H.dustT = 0.08; FX.rotorDust(new THREE.Vector3(g.position.x, gy, g.position.z), (1 - agl / 16) * H.rpm * H.rpm, H.kind === "bird" ? 5 : 8); } } }
  // the rotors turning, her sound
  H.spin = (H.spin || 0) + H.rpm * dt * 27; H.m.rotor.rotation.y = H.spin; if (!H.falling) H.m.tail.rotateOnAxis(H.m.tailAxis, dt * 90 * H.rpm);
  place(H); H.snd.at(H.pos, 0, Math.max(0, H.coll - 0.4) * H.rpm, Math.max(0.05, H.rpm));
  if (H.smoking || H.falling) { H.smokeT = (H.smokeT || 0) - dt; if (H.smokeT <= 0) { H.smokeT = 0.14; FX.column(H.pos.clone().add(new THREE.Vector3(0, 2.4, -1.4)), 0.35, 5, 0x2a2826); } }
  // the gun pods under the nose: yours; the door guns: the crew's
  if (SP.pods && IN && IN.fire && H.rpm > 0.9) { H.gunT -= dt; if (H.gunT <= 0) { H.gunT = 0.075;
      for (const sx of [0.9, -0.9]) { const m = new THREE.Vector3(sx, 0.9, 5.2).applyMatrix4(g.matrixWorld);
        // (laid on the crosshair's point, as far as the pods can swing: about forty degrees off her nose)
        let d = DV.aimP ? DV.aimP.clone().sub(m).normalize() : _f.clone(); if (d.dot(_f) < 0.76) d = _f.clone();
        shoot(m, d, 0.006, 75, H, true); } } }
  else H.gunT = 0;
  if (SP.doors && H.rpm > 0.9) doorGuns(H, dt);
}
// the side guns, swung onto the enemy each side can see by whoever sits on that side's bench, by its door: no one
// there, no one on the gun, and it doesn't fire
function doorGuns(H, dt) {
  const g = H.m.g;
  for (let i = 0; i < 2; i++) {
    H.crew[i] -= dt; if (H.crew[i] > 0) continue;
    const sx = i ? -1 : 1;
    if (!(H.aboard || []).some((u, j) => u && u.alive && H.m.seats[j] && H.m.seats[j].out === sx)) { H.crew[i] = 0.5; H.crewN[i] = 0; continue; }
    const from = new THREE.Vector3(sx * 2.0, 1.6, 1.75).applyMatrix4(g.matrixWorld), side = new THREE.Vector3(sx, 0, 0).transformDirection(g.matrixWorld);
    let tg = null, bd = 320;
    for (const u of B.units) { if (!u.alive || u.team !== "red") continue; const d = u.pos.distanceTo(from); if (d > bd) continue;
      const to = u.chest.sub(from).normalize(); if (to.dot(side) < 0.25) continue;
      const h = B.cast(from, to, d, null, false); if (h.point && h.t < d - 1) continue; tg = u; bd = d; }
    if (!tg) { H.crew[i] = 0.6; continue; }
    if (H.crewN[i] <= 0) H.crewN[i] = 7 + Math.floor(R() * 7);
    shoot(from, tg.chest.sub(from).normalize(), 0.03, 60, H, false);
    H.crew[i] = --H.crewN[i] <= 0 ? 1.0 + R() * 1.2 : 0.09;
  }
}
// the men on the Little Bird's benches: each picks an enemy on his side he can see, and fires short bursts at it
function riders(H, dt) {
  const g = H.m.g;
  H.aboard.forEach((u, i) => {
    const s = H.m.seats[i]; if (!s) return;
    u.rideT = (u.rideT || 0) - dt; if (u.rideT > 0) return;
    const from = u.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), side = new THREE.Vector3(s.out, 0, 0).transformDirection(g.matrixWorld);
    let tg = null, bd = 260;
    for (const e of B.units) { if (!e.alive || e.team !== "red") continue; const d = e.pos.distanceTo(from); if (d > bd) continue;
      const to = e.chest.sub(from).normalize(); if (to.dot(side) < 0.2) continue;
      const h = B.cast(from, to, d, null, false); if (h.point && h.t < d - 1) continue; tg = e; bd = d; }
    if (!tg) { u.rideT = 0.7; return; }
    const to = tg.chest.sub(from).normalize(); u.yaw = Math.atan2(to.x, to.z); u.pitch = Math.asin(THREE.MathUtils.clamp(to.y, -1, 1));
    const h = B.cast(from, to.clone().add(new THREE.Vector3((R() - 0.5) * 0.05, (R() - 0.5) * 0.05, (R() - 0.5) * 0.05)).normalize(), 400, u, true);
    FX.shotSound(from, { snd: u.gun && u.gun.snd || "m4", vol: 0.8, suppressed: false }, false);
    if (R() < 0.3) FX.tracer(from, h.point || from.clone().addScaledVector(to, 400));
    if (h.point) FX.impact(h.point, h.normal, h.kind || "dirt");
    if (h.unit && h.unit.team === "red") B.hurt(h.unit, 34, u);
    u.burst = (u.burst || 0) > 0 ? u.burst - 1 : 2 + Math.floor(R() * 3); u.rideT = u.burst > 0 ? 0.12 : 0.9 + R() * 0.8;
  });
}

// ---- J (or TAB's wheel): the squad out of the aircraft you're flying. Low and slow, down the ropes; high, out on
// parachutes. how: "chute" or "rope" for that one only (the wheel's), or either, as the height allows (J)
const CHUTE_MIN = 70;
// (for the wheel: who's aboard, and whether each way out is open from where she is now, and if not, why)
export function airDrop() {
  const H = DV.in; if (!H || !H.air) return null;
  const g = H.m.g, agl = g.position.y - height(g.position.x, g.position.z), hs = Math.hypot(H.vel.x, H.vel.z), n = (H.aboard || []).length;
  const none = n ? null : "NO ONE ABOARD";
  return { n, kind: H.kind, agl,
    chute: none || (H.ground ? "IN THE AIR FIRST" : agl < CHUTE_MIN ? `CLIMB OVER ${CHUTE_MIN} m TO JUMP · ${Math.round(agl)} m NOW` : null),
    rope: none || (H.ground ? "IN THE AIR FIRST" : agl >= 35 ? `UNDER 35 m TO FAST-ROPE · ${Math.round(agl)} m NOW` : hs >= 6 || H.vel.length() >= 7 ? "SLOW TO A HOVER TO FAST-ROPE" : null) };
}
export function driveDrop(how) {
  const H = DV.in; if (!H || !H.air) return false;
  if (!H.aboard || !H.aboard.length) { B.toast("NO ONE ABOARD"); return true; }
  if (H.ground) { if (how) { B.toast("IN THE AIR FIRST"); return true; } getOut(); return true; }
  const g = H.m.g, agl = g.position.y - height(g.position.x, g.position.z), hs = Math.hypot(H.vel.x, H.vel.z);
  const canRope = agl < 35 && hs < 6 && H.vel.length() < 7, canChute = agl > CHUTE_MIN;
  const rope = how === "chute" ? false : canRope, chute = how === "rope" ? false : !rope && canChute;
  if (!rope && !chute) { const A = airDrop(); B.toast(how ? A[how] : agl <= CHUTE_MIN && hs >= 6 ? "SLOW TO A HOVER TO FAST-ROPE" : `UNDER 35 m TO FAST-ROPE · OVER ${CHUTE_MIN} m TO JUMP`); return true; }
  g.updateMatrixWorld(true);
  H.aboard.forEach((u, i) => {
    // (from the Mi-8, out of the doors in turn; from the Little Bird, each off his own seat)
    const SP = SPEC[H.kind], from = H.kind === "bird" ? H.m.seats[i] ? H.m.seats[i].p.clone().add(new THREE.Vector3(H.m.seats[i].out * 0.3, -0.2, 0)) : new THREE.Vector3() : SP.rope[i % 2].clone();
    const p = from.applyMatrix4(g.matrixWorld);
    DV.drops.push({ u, kind: rope ? "rope" : "chute", wait: H.kind === "bird" ? (i % 3) * 0.25 : Math.floor(i / 2) * 0.7, p, vel: H.vel.clone(), t: 0, H });
  });
  B.toast(rope ? `ROPES OUT. ${H.aboard.length} GOING DOWN` : `GO, GO, GO! ${H.aboard.length} OUT`); FX.radioSound();
  H.aboard = [];
  return true;
}
const ropeMat = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.95 });
const chuteMat = new THREE.MeshStandardMaterial({ color: 0x4b5038, roughness: 0.9, side: THREE.DoubleSide });
function dropStep(dt) {
  if (!DV.drops.length) return;
  for (const d of DV.drops) {
    const u = d.u; if (!u.alive) { d.done = true; continue; }
    if (d.wait > 0) { d.wait -= dt; if (d.H && d.H.alive) { d.H.m.g.updateMatrixWorld(true); } u.pos.copy(d.p); if (d.kind === "rope" && d.H) d.p.add(d.H.vel.clone().multiplyScalar(dt)); continue; }
    if (!d.started) { d.started = true; u.drop = d; u.pos.copy(d.p); u.aboard = { air: true, drop: true }; show(u, true); u.crouch = false;
      if (d.kind === "rope") { const len = Math.max(1, d.p.y - height(d.p.x, d.p.z)); d.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 5), ropeMat); d.rope.position.set(d.p.x, d.p.y - len / 2, d.p.z); B.scene.add(d.rope); }
      else d.vel.y = Math.min(d.vel.y, 0); }
    d.t += dt;
    const gy = height(u.pos.x, u.pos.z);
    if (d.kind === "rope") {
      // (hand over hand, fast: about 5 m a second down the rope)
      u.pos.set(d.p.x, Math.max(gy, d.p.y - d.t * 5.2), d.p.z); u.speed = 0;
      if (u.pos.y <= gy + 0.01) d.done = true;
    } else {
      // (a second and a half falling, then the canopy: down at five metres a second, drifting toward the village)
      if (d.t < 1.6) { d.vel.y -= G * dt; d.vel.x *= 1 - dt * 0.3; d.vel.z *= 1 - dt * 0.3; }
      else { if (!d.chute) { d.chute = new THREE.Group();
          const c = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.32), chuteMat); c.position.y = 3.6; d.chute.add(c);
          // (the rigging lines: from the canopy's rim down to the risers at his shoulders)
          const rimR = 3.4 * Math.sin(Math.PI * 0.32), rimY = 3.6 + 3.4 * Math.cos(Math.PI * 0.32), sh = new THREE.Vector3(0, 1.55, 0);
          for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, top = new THREE.Vector3(Math.cos(a) * rimR, rimY, Math.sin(a) * rimR), len = top.distanceTo(sh);
            const l = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 3), ropeMat); l.position.copy(top).add(sh).multiplyScalar(0.5);
            l.quaternion.setFromUnitVectors(UP, top.clone().sub(sh).normalize()); d.chute.add(l); }
          d.chute.traverse(o => { if (o.isMesh) o.castShadow = true; }); B.scene.add(d.chute); FX.radioSound(); }
        const to = new THREE.Vector3(roadX(170) - u.pos.x, 0, 170 - u.pos.z); if (to.lengthSq() > 1) to.normalize().multiplyScalar(3.2);
        d.vel.x += (to.x - d.vel.x) * dt * 0.8; d.vel.z += (to.z - d.vel.z) * dt * 0.8; d.vel.y += (-5.2 - d.vel.y) * Math.min(1, dt * 2.5); }
      u.pos.addScaledVector(d.vel, dt); fence(u.pos, d.vel);
      if (d.chute) d.chute.position.copy(u.pos);
      if (d.vel.lengthSq() > 0.5) u.yaw = Math.atan2(d.vel.x, d.vel.z);
      if (u.pos.y <= gy) { u.pos.y = gy; if (!d.chute) B.kill(u, null); d.done = true; }
    }
    if (d.done) { u.pos.y = Math.max(u.pos.y, gy); u.drop = null; u.aboard = null; u.crouch = true;
      if (d.rope) { const r = d.rope; setTimeout(() => B.scene.remove(r), 2500); }
      if (d.chute) { const c = d.chute; c.position.y -= 1.5; setTimeout(() => B.scene.remove(c), 6000); } }
  }
  const was = DV.drops.length; DV.drops = DV.drops.filter(d => !d.done);
  // (all down: in they go, house by house)
  if (was && !DV.drops.length) { B.toast("SQUAD'S OUT, CLEARING THE VILLAGE"); if (B.clearVillage) B.clearVillage(); }
}

// a heavy machine gun's round: the tracer, the strike, the hurt (yours, so it pays)
function shoot(from, dir, spread, dmg, V0, own, snd = "m2") {
  const d = dir.clone().add(new THREE.Vector3((R() - 0.5) * spread, (R() - 0.5) * spread, (R() - 0.5) * spread)).normalize();
  const h = B.cast(from, d, 700, B.player(), true), end = h.point || from.clone().addScaledVector(d, 700);
  FX.shotSound(from, { snd: snd === "pkm" ? "m1917" : "svd", vol: own ? 1.25 : 1.05, suppressed: false }, own); FX.sendFx(["g", Math.round(from.x * 10) / 10, Math.round(from.y * 10) / 10, Math.round(from.z * 10) / 10, Math.round(end.x * 10) / 10, Math.round(end.y * 10) / 10, Math.round(end.z * 10) / 10, snd === "pkm" ? 1 : 3]);
  // (the heavy gun's flash at the muzzle, every round: a big star by day, bigger by night)
  FX.flash(from, dir, 1.8, 1.3);
  if (R() < 0.5) FX.tracer(from, end);
  if (h.point) FX.impact(h.point, h.normal, h.kind || "dirt");
  if (h.unit && h.unit.team === "red") B.hurt(h.unit, dmg, B.player());
  if (h.target && h.target !== V0 && h.target.team !== "blue" && h.target.onHit) h.target.onHit(dmg, B.player(), h.point);
  B.S.loud = true;
}

// ---- the tank
const CORNERS = [[1.7, 3.3], [-1.7, 3.3], [1.7, -3.3], [-1.7, -3.3]];
function tankStep(T, dt, IN) {
  const g = T.m.g;
  let thr = 0, turn = 0;
  if (IN && T.alive) { const k = IN.keys; thr = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0); turn = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0); }
  // the engine and the tracks: pulling up to speed, braking hard, slower off the road and up a slope
  const onRoad = Math.abs(g.position.x - roadX(g.position.z)) < 4, top = onRoad ? 17 : 12;
  if (thr > 0) T.speed = T.speed < 0 ? T.speed + 7 * dt : Math.min(top, T.speed + 2.6 * dt);
  else if (thr < 0) T.speed = T.speed > 0 ? T.speed - 7 * dt : Math.max(-5.5, T.speed - 2 * dt);
  else T.speed -= Math.sign(T.speed) * Math.min(Math.abs(T.speed), 2.2 * dt);
  // (up a slope it labours, down one it runs on)
  if (thr || Math.abs(T.speed) > 0.3) T.speed -= Math.sin(T.pitch || 0) * G * 0.3 * dt;
  T.speed = THREE.MathUtils.clamp(T.speed, -5.5, top);
  // (it turns on the spot, its tracks counter-rotating; less sharply the faster it goes; reversing, the hull turns the other way)
  T.yaw += turn * (0.62 - Math.min(0.3, Math.abs(T.speed) * 0.02)) * dt * (T.speed < -0.3 ? -1 : 1);
  // (moved, unless the hull would go into a house, a wall or a tree: then stopped dead, with a jolt)
  const nx = g.position.x + Math.sin(T.yaw) * T.speed * dt, nz = g.position.z + Math.cos(T.yaw) * T.speed * dt;
  if (blockedHull(nx, nz, T.yaw, g.position.y)) { if (Math.abs(T.speed) > 4 && DV.in === T) B.VIEW.shake = 1.2; T.speed = -T.speed * 0.15; }
  else { g.position.x = nx; g.position.z = nz; }
  fence(g.position, null);
  // (sitting on the ground under its tracks: pitched and rolled to it)
  const h = CORNERS.map(([cx, cz]) => { const x = g.position.x + Math.cos(T.yaw) * cx + Math.sin(T.yaw) * cz, z = g.position.z - Math.sin(T.yaw) * cx + Math.cos(T.yaw) * cz; return height(x, z); });
  g.position.y = (h[0] + h[1] + h[2] + h[3]) / 4;
  const pitch = Math.atan2(((h[0] + h[1]) - (h[2] + h[3])) / 2, 6.6), roll = Math.atan2(((h[1] + h[3]) - (h[0] + h[2])) / 2, 3.4);
  T.pitch = pitch; g.rotation.set(0, 0, 0); g.rotateY(T.yaw); g.rotateX(-pitch); g.rotateZ(-roll);
  // the turret after the mouse at its own pace (about 40° a second), the gun's elevation after it
  if (IN && T.alive) {
    const want = B.VIEW.yaw - T.yaw; let dd = want - T.tur; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
    T.tur += Math.sign(dd) * Math.min(Math.abs(dd), 0.7 * dt);
    T.gun += THREE.MathUtils.clamp(THREE.MathUtils.clamp(B.VIEW.pitch, -0.09, 0.32) - T.gun, -0.4 * dt, 0.4 * dt);
  }
  T.m.tur.rotation.y = T.tur; T.m.mant.rotation.x = -T.gun;
  runOver(T, T.speed); place(T); T.snd.at(T.pos, Math.abs(T.speed), thr ? 0.6 : 0.15, T.started && T.alive ? 0.55 : 0);
  if (T.smoking) { T.smokeT = (T.smokeT || 0) - dt; if (T.smokeT <= 0) { T.smokeT = 0.2; FX.column(T.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0.4, 6, 0x2a2826); } }
  // the main gun; the coax
  T.reload = Math.max(0, T.reload - dt);
  if (IN && T.alive) {
    g.updateMatrixWorld(true);
    const mz = T.m.muzzle.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(0, 0, 1).transformDirection(T.m.mant.matrixWorld);
    if (IN.fire && T.reload <= 0) { T.reload = 7; cannon(T, mz, dir); }
    T.coax -= dt; if (IN.keys.Space && T.coax <= 0) { T.coax = 0.085; shoot(mz.clone().addScaledVector(dir, -4.5).add(new THREE.Vector3(0, 0.15, 0)), dir, 0.012, 55, T, true); }
  }
}
// the Mk 19's 40 mm: a slow grenade on its arc, bursting where it lands (a second or so out to 300 m)
function grenade(from, dir, spread, V0, own) {
  const d = dir.clone().add(new THREE.Vector3((R() - 0.5) * spread, (R() - 0.5) * spread, (R() - 0.5) * spread)).normalize();
  const h = B.cast(from, d, 600, B.player(), true), end = h.point || from.clone().addScaledVector(d, 600);
  FX.shotSound(from, { snd: "mp133", vol: own ? 0.9 : 0.75, suppressed: false }, own); FX.flash(from, dir, 1.2, 0.8);
  if (R() < 0.6) FX.tracer(from, end);
  setTimeout(() => { if (!B) return; explode(end, 4.5, 85, B.player(), 0.7); if (h.target && h.target !== V0 && h.target.team !== "blue" && h.target.onHit) h.target.onHit(300, B.player(), end); },
    Math.max(80, from.distanceTo(end) / 240 * 1000));
  B.S.loud = true;
}
// ---- the cars: four wheels, the front two steering (an M113 on her tracks); the gun on the roof
// (run down: a man in her path at any speed above a walk — the enemy killed under her, ours knocked aside (offVehicles))
function runOver(v, speed) {
  if (Math.abs(speed) < 2.5 || !v.alive) return;
  const [w, b, f] = BODY[v.kind] || BODY.jeep, g = v.m.g.position, a = v.yaw, c = Math.cos(a), s = Math.sin(a), by = DV.in === v ? B.player() : null;
  for (const u of B.units) {
    if (!u.alive || u.team !== "red" || u.aboard || u.captive || Math.abs(u.pos.y - g.y) > 2) continue;
    const dx = u.pos.x - g.x, dz = u.pos.z - g.z; if (dx * dx + dz * dz > 36) continue;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < w + 0.35 && lz > b - 0.35 && lz < f + 0.35) { FX.driveSound("skid", u.pos, 0.6); B.kill(u, by); }
  }
}
function jeepStep(J, dt, IN) {
  const CC = CAR[J.kind], [jx, jz] = CC.corn, JCORN = [[jx, jz], [-jx, jz], [jx, -jz], [-jx, -jz]];
  const g = J.m.g;
  let thr = 0, st = 0;
  if (IN && J.alive && !J.playerGun) { const k = IN.keys; thr = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0); st = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0); }
  // the engine: quick to pick up, 100 km/h on the road, less across the fields; brakes hard
  const onRoad = Math.abs(g.position.x - roadX(g.position.z)) < 4, top = onRoad ? J.st.road : J.st.field;
  if (thr > 0) J.speed = J.speed < 0 ? J.speed + 12 * dt : Math.min(top, J.speed + (5.5 - J.speed * 0.12) * dt);
  else if (thr < 0) J.speed = J.speed > 0 ? J.speed - 12 * dt : Math.max(-7, J.speed - 4 * dt);
  else J.speed -= Math.sign(J.speed) * Math.min(Math.abs(J.speed), (IN ? 3 : 8) * dt);
  if (Math.abs(J.speed) > 0.3) J.speed -= Math.sin(J.pitch || 0) * G * 0.35 * dt;
  // (the wheels steered, less at speed; the hull turns about its back axle)
  // (an M113 turns on her tracks, on the spot if need be: one track driven, the other held)
  if (J.tracked) { J.steer = 0; J.yaw += st * (Math.abs(J.speed) < 2 ? 0.75 : 0.55) * dt * (J.speed < -0.5 ? -1 : 1); }
  else { J.steer += ((st * (0.55 - Math.min(0.35, Math.abs(J.speed) * 0.014))) - J.steer) * Math.min(1, dt * 6);
    J.yaw += J.speed / (2 * jz) * Math.tan(J.steer) * dt; }
  const nx = g.position.x + Math.sin(J.yaw) * J.speed * dt, nz = g.position.z + Math.cos(J.yaw) * J.speed * dt;
  if (blockedJeep(nx, nz, J.yaw, g.position.y, CC.hit)) { if (Math.abs(J.speed) > 5) { if (DV.in === J) B.VIEW.shake = 1; hurtV(J, (Math.abs(J.speed) - 5) * 3 * J.st.ram, null); } J.speed = -J.speed * 0.2; }
  else { g.position.x = nx; g.position.z = nz; }
  fence(g.position, null);
  const h = JCORN.map(([cx, cz]) => { const x = g.position.x + Math.cos(J.yaw) * cx + Math.sin(J.yaw) * cz, z = g.position.z - Math.sin(J.yaw) * cx + Math.cos(J.yaw) * cz; return height(x, z); });
  g.position.y = (h[0] + h[1] + h[2] + h[3]) / 4;
  const pitch = Math.atan2(((h[0] + h[1]) - (h[2] + h[3])) / 2, 2 * jz), roll = Math.atan2(((h[1] + h[3]) - (h[0] + h[2])) / 2, 2 * jx);
  J.pitch = pitch; g.rotation.set(0, 0, 0); g.rotateY(J.yaw); g.rotateX(-pitch); g.rotateZ(-roll);
  // (the wheels: rolling with the ground, the front ones turned)
  J.roll = (J.roll || 0) + J.speed / (J.m.wheelR || 0.465) * dt;
  for (const w of J.m.wheels) { w.w.rotation.x = J.roll; w.k.rotation.y = w.front && !J.tracked ? J.steer : 0; }
  // (her tracks: each side's speed, the inside one slower in a turn, back the other way pivoting on the spot)
  if (J.m.tracks) { const om = dt > 0 ? (J.yaw - (J.lastYaw ?? J.yaw)) / dt : 0; J.lastYaw = J.yaw; for (const t of J.m.tracks) t.move((J.speed - t.x * om) * dt); }
  // (a hard stop at speed: the tyres skid on the dirt)
  J.skidT = Math.max(0, (J.skidT || 0) - dt);
  if (thr && Math.sign(thr) !== Math.sign(J.speed) && Math.abs(J.speed) > 9 && !J.skidT) { J.skidT = 2.5; FX.driveSound("skid", J.pos); }
  // (her engine runs while someone's in her; quiet on the lot, and once he's out)
  // (a Humvee's diesel heard over the fight: her real speed, the running engine soon over the idle, and loud in the cab)
  runOver(J, J.speed); place(J); J.snd.at(J.pos, Math.abs(J.speed) * (J.tracked ? 0.6 : 1), thr ? 0.6 : 0.15, J.started && J.alive ? (J.tracked ? 1 : 1.8) : 0);
  // (her exhaust: a thin grey breath at idle, a dark puff when she's given the throttle)
  if (J.started && J.alive) { J.exT = (J.exT || 0) - dt;
    if (J.exT <= 0) { const hard = thr && Math.abs(J.speed) < top - 1; J.exT = hard ? 0.07 : 0.22;
      // (out of her own pipe's end, in her frame as she sits, tipped and rolled, blowing out along it)
      const E = J.m.exhaust; g.updateMatrixWorld();
      if (E) FX.exhaust(g.localToWorld(E.p.clone()), hard ? 1 : 0.45, J.tracked, E.d.clone().transformDirection(g.matrixWorld));
      else { const [ex, ey, ez] = J.tracked ? [jx * 0.75, 2.0, jz + 0.6] : [-jx * 0.85, 0.55, -jz - 0.75], c = Math.cos(J.yaw), sn = Math.sin(J.yaw);
        FX.exhaust(new THREE.Vector3(g.position.x + c * ex + sn * ez, g.position.y + ey, g.position.z - sn * ex + c * ez), hard ? 1 : 0.45, J.tracked); } } }
  if (DV.in === J) board(J);
  seatAll(J);
  if (J.smoking) { J.smokeT = (J.smokeT || 0) - dt; if (J.smokeT <= 0) { J.smokeT = 0.2; FX.column(J.pos.clone().add(new THREE.Vector3(0, 1.2, 1.6)), 0.35, 5, 0x2a2826); } }
  // the gun: yours, on the mouse; or your gunner's, on what he can see
  J.fireT -= dt; g.updateMatrixWorld(true);
  if (!J.m.hasGun) return;
  const GN = J.st.gun, gunner = J.gunner && J.gunner.alive ? J.gunner : null;
  if (gunner) { const p = J.m.gunner.clone().applyMatrix4(g.matrixWorld); gunner.pos.copy(p); gunner.yaw = J.yaw + J.tur; gunner.pitch = J.gun; gunner.speed = 0; if (B.animate) B.animate(gunner, 0, 0, false); }
  let want = null, fire = false;
  // (aims in the hull's own frame, so the gun stays on what it's aimed at when the Humvee's tilted on a slope)
  const local = w => { const l = w.clone().applyQuaternion(g.quaternion.clone().invert()); return [Math.atan2(l.x, l.z), THREE.MathUtils.clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.25, 0.6)]; };
  if (J.playerGun && IN && J.alive) { want = local(new THREE.Vector3(Math.sin(B.VIEW.yaw) * Math.cos(B.VIEW.pitch), Math.sin(B.VIEW.pitch), Math.cos(B.VIEW.yaw) * Math.cos(B.VIEW.pitch))); fire = IN.fire; }
  else if (gunner) {
    J.look = (J.look || 0) - dt;
    if (J.look <= 0) { J.look = 0.4; const from = J.m.muzzle.getWorldPosition(new THREE.Vector3()); let best = null, bd = 380;
      for (const e of B.units) { if (!e.alive || e.team !== "red") continue; const d = e.pos.distanceTo(from); if (d > bd) continue;
        if (GN.he && d < 25) continue;   // (the Mk 19's grenades don't arm that close)
        const to = e.chest.sub(from).normalize(), h = B.cast(from, to, d, null, false); if (h.point && h.t < d - 1) continue; best = e; bd = d; }
      J.target = best; }
    if (J.target && J.target.alive) { const piv = J.m.elev ? J.m.elev.getWorldPosition(new THREE.Vector3()) : g.position.clone().add(new THREE.Vector3(0, 2.3, 0)); want = local(J.target.chest.sub(piv)); fire = true; }
  }
  if (want) { let dd = want[0] - J.tur; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); J.tur += Math.sign(dd) * Math.min(Math.abs(dd), 2.2 * dt);
    J.gun += THREE.MathUtils.clamp(want[1] - J.gun, -1.5 * dt, 1.5 * dt); if (Math.abs(dd) > 0.08) fire = fire && J.playerGun; }
  if (J.m.mount) J.m.mount.rotation.y = J.tur; if (J.m.elev) J.m.elev.rotation.x = -J.gun;
  // (the .50 in bursts: 9 rounds a second, a heavy round that goes through a wall's worth)
  if (fire && J.fireT <= 0 && J.alive) {
    if (J.burst <= 0 && !J.playerGun) J.burst = 6 + Math.floor(R() * 6);
    const mz = J.m.muzzle.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(0, 0, 1).transformDirection(J.m.elev ? J.m.elev.matrixWorld : g.matrixWorld);
    if (GN.he) grenade(mz, dir, J.playerGun ? 0.008 : 0.02, J, J.playerGun); else shoot(mz, dir, J.playerGun ? 0.006 : GN.spread * 1.4, GN.dmg, J, J.playerGun, GN.snd);
    J.fireT = J.playerGun ? GN.gap : (--J.burst <= 0 ? 0.8 + R() * 0.8 : GN.gap);
  }
}
// you at the wheel and the squad told to follow: whoever reaches her climbs in, the first up on the gun (unless you're
// on it), the rest in the back, three at most
// (the Humvee and the pickup are glazed: you at the wheel and the squad in the other seats, seen through the glass.
//  The M113 is steel all round: her men ride unseen)
const GLAZED = { jeep: 1, pickup: 1 };
function seatAll(J) {
  if (J.gunner && J.gunner.op.gun) J.gunner.op.gun.visible = false;   // (his hands are on the mounted gun)
  if (!GLAZED[J.kind] || !J.m.seats) return;
  const g = J.m.g, P = B.player(), S = J.m.seats; g.updateMatrixWorld(true);
  const sit = (u, s) => { u.pos.copy(s).applyMatrix4(g.matrixWorld); u.pos.y -= 0.45; u.yaw = J.yaw; u.pitch = -0.1; u.speed = 0; u.crouch = true; if (B.animate) B.animate(u, 0, 0, false); };
  if (DV.in === J && P) { show(P, !J.playerGun, false); if (!J.playerGun) sit(P, S[0]); }
  (J.riders || []).forEach((u, i) => { const s = S[i + 1]; show(u, !!s, false); if (s) sit(u, s); });
}
function board(J) {
  if (Math.abs(J.speed) > 1.5 || !B.S.sq || B.S.sq.mode !== "follow") return;
  for (const u of B.units) {
    if (!u.alive || u.team !== "blue" || u.isPlayer || u.captive || u.aboard || u.drop) continue;
    if (u.pos.distanceTo(J.pos) > 3.6) continue;
    if (!J.gunner && !J.playerGun && !u.unarmed && J.m.hasGun) { J.gunner = u; u.aboard = J; u.crouch = false; FX.driveSound("hatch", J.pos, 0.7); B.toast(`${u.name} ON THE GUN`); }
    else if (J.riders.length < seatsOf(J)) { J.riders.push(u); u.aboard = J; show(u, false); FX.driveSound("door_close", J.pos, 0.6); }
  }
}
function blockedJeep(x, z, yaw, y, [hx, hz] = [1.05, 2.3]) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  for (const [cx, cz] of [[hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz], [hx, 0], [-hx, 0]]) {
    const px = x + c * cx + s * cz, pz = z - s * cx + c * cz;
    for (const b of COLLIDE) if (px > b.min.x && px < b.max.x && pz > b.min.z && pz < b.max.z && b.max.y > y + 0.5 && b.min.y < y + 1.8) return true;
  }
  return false;
}
function blockedHull(x, z, yaw, y) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  for (const [cx, cz] of [[1.75, 3.5], [-1.75, 3.5], [1.75, -3.5], [-1.75, -3.5], [1.75, 0], [-1.75, 0], [0, 3.6], [0, -3.6]]) {
    const px = x + c * cx + s * cz, pz = z - s * cx + c * cz;
    for (const b of COLLIDE) if (px > b.min.x && px < b.max.x && pz > b.min.z && pz < b.max.z && b.max.y > y + 0.6 && b.min.y < y + 2.2) return true;
  }
  return false;
}
function cannon(T, mz, dir) {
  FX.flash(mz, dir, 4, 1.4); FX.boomSound(mz, 1.3); FX.column(mz.clone(), 0.7, 3, 0x6d675e);
  B.VIEW.shake = Math.max(B.VIEW.shake, 1.6); T.speed -= 0.6;
  const h = B.cast(mz.clone().addScaledVector(dir, 0.5), dir, 900, B.player(), true), p = h.point || mz.clone().addScaledVector(dir, 900);
  FX.tracer(mz, p); FX.sendFx(["c", Math.round(mz.x * 10) / 10, Math.round(mz.y * 10) / 10, Math.round(mz.z * 10) / 10, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10]);
  setTimeout(() => {
    if (h.target && h.target.armour && h.target !== T) { h.target.hp -= 45; h.target.strike ? h.target.strike(p) : explode(p, 7, 200, B.player(), 1.4); return; }
    if (h.target && h.target.air && h.target.onHit) h.target.onHit(900, B.player(), p);
    explode(p, 7, 200, B.player(), 1.4);
  }, Math.max(30, (h.t / 1700) * 1000));
}

// ---------------------------------------------------------------------------------------------------- the base's guns
// The machine guns in the nests at the base's north corners (world.js BASE.mgs): a man of the base on each (battle.js),
// firing on whatever comes at the base in his arc, in bursts; hold F at one to take it yourself (he stands aside, and
// takes it back when you go). On it the bags in front take what comes at you from ahead; a round that finds you still
// hurts (most of it: the gunner's head and shoulders are over the bags).
const NEST_ST = { snd: "m1917", vol: 1.2, suppressed: false }, NEST_ARC = 1.25, NEST_DMG = 32;
// (the gun turns on its pintle (pivot) and lifts on its trunnion (elev): world.js / mg.js; down to -0.3, up to 0.45)
const NEST_LO = -0.3, NEST_HI = 0.45;
const lift = n => n.g.gun.elev || n.g.gun.pivot;
// the way the rounds go: along the bore, laid up a touch so they cross the sight line at 250 m (the sights sit
// above the bore)
const _gd = new THREE.Vector3();
function boreDir(n) {
  const e = lift(n); e.updateWorldMatrix(true, false); _gd.set(0, 0, 1).transformDirection(e.matrixWorld);
  const eye = n.g.gun.eye; if (!eye) return _gd.clone();
  const to = eye.getWorldPosition(new THREE.Vector3()).addScaledVector(_gd, 250).sub(n.g.gun.muzzle.getWorldPosition(new THREE.Vector3()));
  return to.normalize();
}
function nests() {
  if (DV.nests) return DV.nests;
  DV.nests = (BASE.mgs || []).map(g => {
    const seat = g.man.clone(); seat.y = height(seat.x, seat.z);
    const n = { nest: true, kind: "mg", name: "MACHINE GUN", team: "blue", air: false, jeep: false, speed: 0, hp: 100, g, seat, yaw: g.yaw, tur: 0, r: 0.45,
      fireT: 0, look: 0, aim: null, burst: 0, m: { g: g.gun.g },
      pos: seat.clone().add(new THREE.Vector3(0, 1.35, 0)), get alive() { return DV.in === this; }, get chest() { return this.pos.clone(); } };
    const hurtP = (dmg, by) => { const P = B.player(); if (DV.in !== n || !P || !P.alive) return; P.aboard = null; B.hurt(P, dmg, by); if (P.alive) P.aboard = n; };
    n.onHit = (dmg, by) => { if (by && by.team === "blue") return; hurtP(dmg * 0.8, by); };
    n.onBlast = p => hurtP(90 * Math.max(0, 1 - p.distanceTo(n.pos) / 7), null);
    n.rocket = (dir, by) => hurtP(120, by); n.strike = () => hurtP(150, null);
    TARGETS.push(n); return n; });
  return DV.nests;
}
function manGun(n) {
  const P = B.player();
  DV.in = n; P.aboard = n; show(P, false); P.crouch = P.prone = false; n.fireT = 0.2;
  // (his gunner off it, a step to the side)
  const c = n.g.crew; if (c && c.alive) { const sx = Math.sign(n.yaw) || 1; c.pos.set(n.seat.x - sx * 1.3, n.seat.y, n.seat.z - 0.4); c.ai.off = true; }
  B.VIEW.yaw = n.yaw + n.g.gun.pivot.rotation.y; B.VIEW.pitch = -0.04;
  FX.driveSound("hatch", n.seat, 0.5);
  B.toast("ON THE GUN. AIM WITH THE MOUSE, LEFT BUTTON TO FIRE, RIGHT FOR THE SIGHTS, F TO GET OFF"); hud();
}
function offGun(n, dead) {
  const P = B.player();
  DV.in = null; P.aboard = null; show(P, true);
  if (!dead) { const sx = Math.sign(n.yaw) || 1; P.pos.set(n.seat.x - sx * 1.2, n.seat.y, n.seat.z - 0.9); P.vel.set(0, 0, 0); }
  const c = n.g.crew; if (c && c.alive) { c.pos.copy(n.seat); c.ai.off = false; }
  B.VIEW.pitch = 0; hud();
}
function nestStep(n, dt, IN) {
  const piv = n.g.gun.pivot, P = B.player();
  n.fireT -= dt;
  if (DV.in === n) {
    if (!P || !P.alive) { offGun(n, true); return; }
    // (the gun laid where you look, inside its arc: the view kept to the arc with it)
    let off = B.VIEW.yaw - n.yaw; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2;
    off = THREE.MathUtils.clamp(off, -NEST_ARC, NEST_ARC); B.VIEW.yaw = n.yaw + off;
    B.VIEW.pitch = THREE.MathUtils.clamp(B.VIEW.pitch, NEST_LO, NEST_HI);
    piv.rotation.y = off; lift(n).rotation.x = -B.VIEW.pitch;
    if (IN && IN.fire && n.fireT <= 0) { n.fireT = 0.085; nestRound(n, P, 0.006 + (IN.aim ? 0 : 0.004), true); }
    return;
  }
  // (his man on it: the gun traversed at a man's pace, bursts. He fires on armour and helicopters; on a man only if
  //  he's come through to the gun's own side of the tree line, or is shooting at a gunner — the fight beyond the
  //  trees is the squad's, not his)
  const man = n.g.crew; if (!man || !man.alive || man.ai.off) return;
  const from = n.g.gun.muzzle.getWorldPosition(new THREE.Vector3());
  n.look -= dt;
  if (n.look <= 0) { n.look = 0.5; n.aim = null; let bd = 260;
    const t = B.S.time;
    for (const T of TARGETS) { if (!T.alive || T.team === "blue" || !(T.air || T.armour) || !T.pos) continue;
      const d = T.pos.distanceTo(from); if (d > 400) continue;
      let a = Math.atan2(T.pos.x - from.x, T.pos.z - from.z) - n.yaw; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; if (Math.abs(a) > NEST_ARC) continue;
      const aim = T.chest || T.pos, dir = aim.clone().sub(from), L = dir.length(); dir.normalize(); const h = B.cast(from.clone().addScaledVector(dir, 0.3), dir, L, man, true);
      if (h.point && h.t < L - 2 && h.target !== T) continue;
      n.aim = T; bd = -1; break; }
    const belts = [-151, ...BELTS.map(b => b.z)];
    const past = u => belts.some(z => (from.z < z - 2 && u.pos.z > z + 2) || (from.z > z + 2 && u.pos.z < z - 2));
    const firing = u => u.ai && (u.ai.target === man || u.ai.target === n || u.ai.target === B.player() && DV.in === n)
      || (man.hitBy === u && t - (man.hitT || -99) < 10) || (u.ai && u.ai.target && u.ai.target.crew && u.ai.target.ai && u.ai.target.ai.gunner);
    if (bd >= 0) for (const u of B.units) { if (!u.alive || u.team !== "red" || u.aboard) continue;
      if (past(u) && !firing(u)) continue;
      const d = u.pos.distanceTo(from); if (d > bd) continue;
      let a = Math.atan2(u.pos.x - from.x, u.pos.z - from.z) - n.yaw; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; if (Math.abs(a) > NEST_ARC) continue;
      const dir = u.chest.sub(from), L = dir.length(); dir.normalize(); const h = B.cast(from.clone().addScaledVector(dir, 0.3), dir, L, man, true);
      if (h.point && h.t < L - 1 && h.unit !== u) continue;
      bd = d; n.aim = u; } }
  if (!n.aim || !n.aim.alive) { n.burst = 0; return; }
  const to = n.aim.chest.clone().sub(from); let dd = Math.atan2(to.x, to.z) - n.yaw - piv.rotation.y; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
  piv.rotation.y += Math.sign(dd) * Math.min(Math.abs(dd), dt * 1.6); lift(n).rotation.x = -THREE.MathUtils.clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), NEST_LO, NEST_HI);
  man.yaw = n.yaw + piv.rotation.y;
  if (Math.abs(dd) > 0.08 || n.fireT > 0) return;
  if (!n.burst) n.burst = 6 + Math.floor(R() * 6);
  n.burst--; n.fireT = n.burst > 0 ? 0.085 : 1.1 + R() * 1.1;
  nestRound(n, man, 0.012 + n.aim.pos.distanceTo(from) * 0.00016 + (n.aim.crouch ? 0.004 : 0), false);
}
function nestRound(n, by, spread, own) {
  const from = n.g.gun.muzzle.getWorldPosition(new THREE.Vector3()), gd = boreDir(n);
  const d = gd.clone().add(new THREE.Vector3((R() - 0.5) * spread, (R() - 0.5) * spread, (R() - 0.5) * spread)).normalize();
  const h = B.cast(from.clone().addScaledVector(d, 0.3), d, 700, by, true), end = h.point || from.clone().addScaledVector(d, 700);
  FX.shotSound(from, NEST_ST, own); FX.flash(from, gd, 1.1, 1); FX.sendFx(["g", Math.round(from.x * 10) / 10, Math.round(from.y * 10) / 10, Math.round(from.z * 10) / 10, Math.round(end.x * 10) / 10, Math.round(end.y * 10) / 10, Math.round(end.z * 10) / 10, 1]);
  if (R() < 0.4) FX.tracer(from, end);
  if (h.point) FX.impact(h.point, h.normal, h.kind || "dirt");
  if (h.unit && h.unit.team === "red") { h.unit.lastHit = { dir: d.clone(), at: h.point.clone(), k: 1.2, t: performance.now() }; B.hurt(h.unit, NEST_DMG, by); }
  if (h.target && h.target.team && h.target.team !== "blue" && h.target.onHit) h.target.onHit(NEST_DMG, by, h.point);
  B.S.loud = true;
}
function nestCamera(n, cam, IN) {
  // (from behind the gun, over its feed cover, its grips in your hands; the right button down to the sights: your eye
  //  behind the rear sight's aperture, the front sight's blade in the middle of it)
  const e = lift(n); e.updateWorldMatrix(true, false);
  const gd = new THREE.Vector3(0, 0, 1).transformDirection(e.matrixWorld), sights = IN && IN.aim && n.g.gun.eye;
  if (sights) { n.g.gun.eye.getWorldPosition(cam.position); cam.up.set(0, 1, 0); cam.lookAt(cam.position.clone().addScaledVector(gd, 10)); cam.fov = 34; cam.near = 0.02; }
  else { const at = e.getWorldPosition(new THREE.Vector3());
    cam.position.copy(at).addScaledVector(gd, -0.95).add(new THREE.Vector3(0, 0.38, 0)); cam.up.set(0, 1, 0); cam.lookAt(cam.position.clone().addScaledVector(gd, 10));
    cam.fov = IN && IN.aim ? 32 : 62; cam.near = 0.05; }
  cam.updateProjectionMatrix();
  const pip = DV.el && DV.el.querySelector(".pip");
  if (pip && sights) pip.style.display = "none";
  else if (pip) { const s = n.g.gun.muzzle.getWorldPosition(new THREE.Vector3()).addScaledVector(gd, 200).project(cam); pip.style.display = s.z < 1 ? "" : "none"; pip.style.left = ((s.x + 1) / 2 * 100) + "%"; pip.style.top = ((1 - s.y) / 2 * 100) + "%"; }
}

// ---------------------------------------------------------------------------------------------------- the camera
const _cp = new THREE.Vector3(), _ct = new THREE.Vector3();
export function driveCamera(cam, dt, IN) {
  const v = DV.in; if (!v) return;
  if (v.nest) return nestCamera(v, cam, IN);
  const g = v.m.g;
  if (v.air) {
    // (behind and above her, following her heading; the wheel brings it in or takes it out)
    const yaw = yawOf(v.q), back = B.VIEW.fp ? 16 : 26, f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    _ct.copy(g.position).add(new THREE.Vector3(0, 3, 0)).addScaledVector(f, 8);
    _cp.copy(g.position).addScaledVector(f, -back).add(new THREE.Vector3(0, 8 + Math.max(0, -v.vel.y) * 0.2, 0));
    _cp.y = Math.max(_cp.y, height(_cp.x, _cp.z) + 1.5);
    if (!DV.camInit) { DV.camP = _cp.clone(); DV.camInit = true; }
    DV.camP.lerp(_cp, Math.min(1, dt * 4)); cam.position.copy(DV.camP);
    cam.up.set(0, 1, 0); cam.lookAt(_ct);
    cam.rotateZ(-Math.asin(THREE.MathUtils.clamp(new THREE.Vector3(-1, 0, 0).applyQuaternion(v.q).y, -1, 1)) * 0.35);
    cam.fov = 62; cam.near = 0.2;
  } else if (v.jeep) {
    // (behind and over the Humvee, the mouse looking round; on the gun, from behind the gun's spade grips)
    DV.camInit = false;
    const dir = new THREE.Vector3(Math.sin(B.VIEW.yaw) * Math.cos(B.VIEW.pitch), Math.sin(B.VIEW.pitch), Math.cos(B.VIEW.yaw) * Math.cos(B.VIEW.pitch));
    if (v.playerGun && v.m.elev) {
      const piv = v.m.elev.getWorldPosition(new THREE.Vector3()), gd = new THREE.Vector3(0, 0, 1).transformDirection(v.m.elev.matrixWorld);
      cam.position.copy(piv).addScaledVector(gd, -0.75).add(new THREE.Vector3(0, 0.28, 0)); cam.up.set(0, 1, 0); cam.lookAt(cam.position.clone().addScaledVector(dir, 10)); cam.fov = IN && IN.aim ? 30 : 62; cam.near = 0.05;
    } else {
      const piv = g.position.clone().add(new THREE.Vector3(0, 2.0, 0));
      cam.position.copy(piv).addScaledVector(dir, -8.5).add(new THREE.Vector3(0, 1.4, 0)); cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + 1);
      cam.up.set(0, 1, 0); cam.lookAt(piv.clone().addScaledVector(dir, 30)); cam.fov = 62; cam.near = 0.1;
    }
  } else {
    // (over the turret, the mouse turning the view; the right button looks through the gunner's sight)
    DV.camInit = false;
    const dir = new THREE.Vector3(Math.sin(B.VIEW.yaw) * Math.cos(B.VIEW.pitch), Math.sin(B.VIEW.pitch), Math.cos(B.VIEW.yaw) * Math.cos(B.VIEW.pitch));
    if (IN && IN.aim) {
      const mz = v.m.mant.getWorldPosition(new THREE.Vector3()), gd = new THREE.Vector3(0, 0, 1).transformDirection(v.m.mant.matrixWorld);
      cam.position.copy(mz).add(new THREE.Vector3(0.7, 0.35, 0).applyQuaternion(v.m.tur.getWorldQuaternion(new THREE.Quaternion()))); cam.up.set(0, 1, 0); cam.lookAt(cam.position.clone().add(gd)); cam.fov = 14; cam.near = 0.3;
    } else {
      const piv = g.position.clone().add(new THREE.Vector3(0, 3.2, 0));
      cam.position.copy(piv).addScaledVector(dir, -11).add(new THREE.Vector3(0, 1.6, 0)); cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + 1);
      cam.up.set(0, 1, 0); cam.lookAt(piv.clone().addScaledVector(dir, 30)); cam.fov = 60; cam.near = 0.1;
    }
  }
  cam.updateProjectionMatrix();
  // (the tank's gun pip: where the gun is actually laid, on the screen)
  const pip = DV.el && DV.el.querySelector(".pip");
  if (pip) { if (v.jeep) pip.style.display = "none"; else if (!v.air) { const mz = v.m.muzzle.getWorldPosition(new THREE.Vector3()), gd = new THREE.Vector3(0, 0, 1).transformDirection(v.m.mant.matrixWorld);
      const s = mz.addScaledVector(gd, 300).project(cam); pip.style.display = s.z < 1 ? "" : "none"; pip.style.left = ((s.x + 1) / 2 * 100) + "%"; pip.style.top = ((1 - s.y) / 2 * 100) + "%"; }
    else { pip.style.display = ""; pip.style.left = "50%"; pip.style.top = "50%"; } }
  // (flying: the crosshair stays still in the middle of the screen, and the gun pods are laid on what's under it — the
  //  ground or the first thing the middle of the view meets, out to four hundred metres)
  if (v.air) { const d = cam.getWorldDirection(new THREE.Vector3()), p = cam.position.clone(); let t = 0;
    for (; t < 400; t += 6) { p.addScaledVector(d, 6); if (p.y < height(p.x, p.z)) break; }
    DV.aimP = (DV.aimP || new THREE.Vector3()).copy(p); }
}

// ---------------------------------------------------------------------------------------------------- the instruments
function hud() {
  if (!DV.el) { const e = document.createElement("div"); e.id = "drive"; document.body.appendChild(e); DV.el = e;
    e.innerHTML = `<div class="pip"></div><div class="hp"><span></span><i><u></u></i><b></b></div><div class="gauges"></div><div class="keys"></div><div class="warn"></div>`; }
  const e = DV.el, v = DV.in;
  document.body.classList.toggle("driving", !!v); e.classList.toggle("on", !!v); if (!v) return;
  e.classList.toggle("air", v.air);
  const G2 = e.querySelector(".gauges"), K = e.querySelector(".keys"), W = e.querySelector(".warn");
  // (her hit points: a bar over the gauges, green, amber under two thirds, red when she's nearly gone)
  const HB = e.querySelector(".hp"), part = v.nest ? 1 : hpPart(v); HB.style.display = v.nest ? "none" : "";
  if (!v.nest) { HB.className = "hp " + (part < 0.35 ? "low" : part < 0.67 ? "mid" : ""); HB.children[0].textContent = C.VEHICLES[v.kind].name.replace("THE ", "");
    HB.querySelector("u").style.width = (part * 100).toFixed(1) + "%"; HB.children[2].textContent = `${Math.ceil(Math.max(0, v.hp))} / ${v.max} HP`; }
  if (v.nest) {
    G2.innerHTML = `<span>M2 .50 <b>YOU</b></span><span>ARC <b>${Math.round(Math.abs(v.g.gun.pivot.rotation.y) / NEST_ARC * 100)}</b>%</span>`;
    K.textContent = "MOUSE AIM · LEFT BUTTON FIRE · RIGHT BUTTON SIGHTS · F OFF THE GUN"; W.textContent = ""; return;
  }
  if (v.air) {
    const g = v.m.g, agl = g.position.y - height(g.position.x, g.position.z), up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.q);
    G2.innerHTML = `<span>SPEED <b>${Math.round(Math.hypot(v.vel.x, v.vel.z) * 3.6)}</b> km/h</span><span>ALT <b>${Math.round(agl)}</b> m</span><span>V/S <b>${v.vel.y >= 0 ? "+" : ""}${v.vel.y.toFixed(1)}</b></span>`
      + `<span>ROTOR <b>${Math.round(v.rpm * 100)}</b>%</span>${v.aboard && v.aboard.length ? `<span>ABOARD <b>${v.aboard.length}</b></span>` : ""}`;
    K.textContent = "MOUSE TURN · W/S FORWARD/BACK · A/D SIDEWAYS · SPACE UP · CTRL DOWN · " + (v.kind === "bird" ? "" : "LEFT BUTTON GUNS · ") + (v.aboard && v.aboard.length ? "J OR TAB PUT THE SQUAD OUT · " : "") + "WHEEL CAMERA · F GET OUT (LANDED)";
    W.textContent = v.falling ? "AUTOROTATE · LEVEL HER" : (agl < 25 && v.vel.y < -5) ? "SINK RATE · PULL UP" : up.y < 0.6 ? "BANK ANGLE" : v.rpm < 0.95 && !v.ground ? "ROTOR LOW" : outside(g.position) ? "WRONG WAY. THE FIGHT'S BEHIND YOU" : "";
  } else if (v.jeep) {
    G2.innerHTML = `<span>SPEED <b>${Math.round(Math.abs(v.speed) * 3.6)}</b> km/h</span>${v.st.gun ? `<span>${v.st.gun.name} <b>${v.playerGun ? "YOU" : v.gunner ? v.gunner.name : "NO ONE"}</b></span>` : ""}${v.riders.length ? `<span>IN THE BACK <b>${v.riders.length}</b></span>` : ""}`;
    K.textContent = v.playerGun ? "MOUSE AIM · LEFT BUTTON FIRE · RIGHT BUTTON CLOSER · G BACK TO THE WHEEL" : `W/S DRIVE · A/D ${v.tracked ? "TURN" : "STEER"} · MOUSE LOOK · ${v.m.hasGun ? "G TAKE THE GUN · " : ""}F GET OUT`;
    W.textContent = outside(v.m.g.position) ? "WRONG WAY. THE FIGHT'S BEHIND YOU" : "";
  } else {
    G2.innerHTML = `<span>SPEED <b>${Math.round(Math.abs(v.speed) * 3.6)}</b> km/h</span><span>GUN <b>${v.reload > 0 ? "LOADING " + v.reload.toFixed(1) : "READY"}</b></span>`;
    K.textContent = "W/S DRIVE · A/D TURN · MOUSE TURRET · LEFT BUTTON GUN · SPACE MG · RIGHT BUTTON SIGHT · F GET OUT";
    W.textContent = outside(v.m.g.position) ? "WRONG WAY. THE FIGHT'S BEHIND YOU" : "";
  }
}
const outside = p => Math.max(Math.abs(p.x), Math.abs(p.z)) > LIMIT;

// ---------------------------------------------------------------------------------------------------- the tablet
// The vehicle request tablet at the motor pool's posts: a card for every vehicle, its picture (drawn once from its own
// model), what it carries, what it costs; ORDER buys it and sends it to its pad or bay, CALL IN sends one you own.
const CARDS = [
  { k: "pickup", cat: "light", name: "PICKUP", sub: "a four-by-four with a gun in the bed", armour: "NONE", seats: "4 + GUNNER", speed: 115, arm: "", need: "tank", car: true },
  { k: "jeep", cat: "light", name: "M1151 HUMVEE", sub: "fitted out in the garage", armour: "LIGHT", seats: "4 + GUNNER", speed: 100, arm: "", need: "tank", car: true },
  { k: "m113", cat: "armour", name: "M113", sub: "a tracked carrier: eight in the back", armour: "MEDIUM", seats: "2 + 8", speed: 64, arm: "", need: "tank", car: true },
  { k: "bird", cat: "air", name: "MH-6 LITTLE BIRD", sub: "six on the benches, outside", armour: "NONE", seats: "2 + 6", speed: 175, arm: "THE SQUAD'S RIFLES", need: "heli" },
  { k: "heli", cat: "air", name: "UH-60 BLACK HAWK", sub: "eight in the doors, door guns both sides", armour: "LIGHT", seats: "2 + 8", speed: 150, arm: "2 × M240 DOOR GUNS", need: "heli" },
  { k: "tank", cat: "armour", name: "T-80U", sub: "a main battle tank, its crew our own", armour: "HEAVY", seats: "3", speed: 60, arm: "125 mm · PKT COAX", need: "tank" },
];
const PIC = {};
// a repair at the motor pool: brought back near her pad or bay and stopped, the damage put right for money — about a
// third of her price for a wreck's worth, less for less
const home = k => spot(k);
const repairCost = v => Math.max(50, Math.round(C.VEHICLES[v.kind].price * 0.3 * (1 - hpPart(v)) / 50) * 50);
const atHome = v => { const h = home(v.kind); return h && Math.hypot(v.m.g.position.x - h.x, v.m.g.position.z - h.z) < 45 && (v.air ? v.ground : Math.abs(v.speed) < 1); };
function pictures() {
  // (each drawn once: the model in three-quarter view on its own small canvas, lit from above)
  if (PIC.done) return; PIC.done = true;
  let R3; try { R3 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return; }
  R3.setSize(360, 200); R3.outputColorSpace = THREE.SRGBColorSpace; R3.toneMapping = THREE.ACESFilmicToneMapping; R3.toneMappingExposure = 1.15;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xdfe6ee, 0x3a3428, 1.4)); const sun = new THREE.DirectionalLight(0xfff2dd, 2.4); sun.position.set(4, 8, 6); sc.add(sun);
  const build = { jeep: () => V.car("jeep", C.vehicleFit("jeep")), pickup: () => V.car("pickup", C.vehicleFit("pickup")), m113: () => V.car("m113", C.vehicleFit("m113")), bird: () => V.bird(), heli: () => V.hawk(), tank: () => V.tank() };
  for (const c of CARDS) {
    const m = build[c.k] && build[c.k](); if (!m) continue;
    sc.add(m.g); m.g.rotation.y = -0.7; m.g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.g), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), r = Math.max(size.x, size.z) * 0.62;
    const cam = new THREE.PerspectiveCamera(30, 1.8, 0.1, 200); cam.position.copy(mid).add(new THREE.Vector3(r * 1.25, r * 0.75, r * 1.55)); cam.lookAt(mid);
    R3.render(sc, cam); PIC[c.k] = R3.domElement.toDataURL("image/png"); sc.remove(m.g);
  }
  R3.dispose();
}
let portalEl = null, portalCat = "all";
function openPortal(from) {
  if (!portalEl) { portalEl = document.createElement("div"); portalEl.id = "portal"; document.body.appendChild(portalEl);
    addEventListener("keydown", e => { if (portalEl.classList.contains("on") && e.code === "Escape") { e.stopImmediatePropagation(); closePortal(); } }, true); }
  B.S.armoury = true; B.IN.keys = {}; B.IN.fire = B.IN.aim = false; if (document.pointerLockElement) document.exitPointerLock();
  portalEl.keepY = 0; pictures(); drawPortal(); portalEl.classList.add("on"); FX.clickSound && FX.clickSound("press");
  clearInterval(portalEl.tick); portalEl.tick = setInterval(() => { if (portalEl.classList.contains("on")) drawPortal(); }, 1000);
}
function closePortal() { if (!portalEl) return; portalEl.classList.remove("on"); clearInterval(portalEl.tick); B.S.armoury = false; }
// (it's drawn again every second, for the timers on it: where the list was scrolled to is kept, or the tank at the
//  bottom could never be reached)
function drawPortal() {
  const P = C.load(), money = P.money, fmt = n => "$" + n.toLocaleString("en-US");
  const cats = [["all", "ALL"], ["air", "AIR"], ["armour", "ARMOUR"], ["light", "LIGHT VEHICLES"]];
  const cards = CARDS.filter(c => portalCat === "all" || c.cat === portalCat).map(c => {
    const V0 = C.VEHICLES[c.k], here = !!MOTOR[c.need], owned = C.ownsVehicle(c.k), out = DV[c.k], cool = DV.cool[c.k];
    let btn, cls = "";
    if (!here) { btn = "NOT ON THIS FRONT"; cls = "off"; }
    else if (out && out.alive && hpPart(out) < 0.995 && atHome(out)) { const rc = repairCost(out); btn = money >= rc ? `REPAIR ${fmt(rc)}` : `REPAIR: NEED ${fmt(rc - money)} MORE`; cls = money >= rc ? "own rep" : "off poor"; }
    else if (out && out.alive && hpPart(out) < 0.995) { btn = "BRING HER BACK HERE TO REPAIR"; cls = "off"; }
    else if (out) { btn = "ON THE FIELD"; cls = "off"; }
    else if (cool > 0) { btn = `READY IN ${Math.ceil(cool)} s`; cls = "off"; }
    else if (owned && C.vehicleWrecked(c.k)) { const rc = C.wreckRepairPrice(c.k); btn = money >= rc ? `REPAIR THE WRECK ${fmt(rc)}` : `REPAIR: NEED ${fmt(rc - money)} MORE`; cls = money >= rc ? "own fix" : "off poor"; }
    else if (owned) { btn = "CALL IN"; cls = "own"; }
    else if (money >= C.vehiclePrice(c.k)) btn = "ORDER";
    else { btn = `NEED ${fmt(C.vehiclePrice(c.k) - money)} MORE`; cls = "off poor"; }
    // (a car: as the garage fitted her)
    const fit = c.car ? C.vehicleFit(c.k) : null, cs = fit && VK.stats(c.k, fit);
    const arm = cs ? (cs.gun ? cs.gun.name + (cs.cover ? " · SHIELD" : "") : "NONE") : c.arm, armour = cs ? (fit.armour === "std" ? c.armour : VK.part(c.k, "armour", fit.armour).name) + (fit.slat === "slat" ? " · CAGE" : "") : c.armour;
    return `<div class="pc"><div class="pc-l"><b>${c.name}</b><em>${c.sub}</em>
        <dl><dt>ARMOUR</dt><dd>${armour}</dd><dt>SEATS</dt><dd>${c.seats}</dd><dt>SPEED</dt><dd>${cs ? cs.kmh : c.speed} km/h</dd><dt>ARMED</dt><dd>${arm}</dd></dl>
        <span class="pc-price">${owned ? (C.vehicleWrecked(c.k) ? "OWNED · WRECKED" : "OWNED") : fmt(C.vehiclePrice(c.k)) + (C.shortBy(C.VEHICLE_LEVEL[c.k]) ? ` · LEVEL ${C.VEHICLE_LEVEL[c.k]} (+${Math.round((C.markUp(C.VEHICLE_LEVEL[c.k]) - 1) * 100)}% UNTIL THEN)` : "")}</span></div>
      <div class="pc-r">${PIC[c.k] ? `<img src="${PIC[c.k]}" alt="">` : ""}<button class="pc-go ${cls}" data-k="${c.k}" ${btn === "ORDER" ? "data-buy" : ""} ${cls.includes("off") ? "disabled" : ""}>${btn}</button></div></div>`; }).join("");
  portalEl.innerHTML = `<div class="pt"><div class="pt-scr">
    <header><div class="pt-band"><i></i><div><b>VEHICLE REQUEST</b><span>MOTOR POOL · ${B.VILLAGE ? B.VILLAGE + " · " : ""}FUNDS ${fmt(money)}</span></div></div><button class="pt-x">RETURN</button></header>
    <nav>${cats.map(([k, n]) => `<label class="${portalCat === k ? "on" : ""}" data-c="${k}"><i></i>${n}</label>`).join("")}</nav>
    <div class="pt-grid">${cards}</div></div><div class="pt-btn"></div></div>`;
  { const gr = portalEl.querySelector(".pt-grid"); if (gr && portalEl.keepY) gr.scrollTop = portalEl.keepY; if (gr) gr.onscroll = () => { portalEl.keepY = gr.scrollTop; }; }
  portalEl.querySelector(".pt-x").onclick = closePortal;
  for (const l of portalEl.querySelectorAll("nav label")) l.onclick = () => { portalCat = l.dataset.c; portalEl.keepY = 0; drawPortal(); };
  for (const b of portalEl.querySelectorAll(".pc-go")) b.onclick = () => {
    const k = b.dataset.k, V0 = C.VEHICLES[k], out = DV[k];
    if (out && out.alive && b.classList.contains("rep")) { const rc = repairCost(out); if (!C.spend(rc)) return;
      out.hp = out.max; out.smoking = false; FX.driveSound("hatch", out.m.g.position, 0.8); B.toast(`${V0.name} REPAIRED FOR ${fmt(rc)}`); if (B.updateMoney) B.updateMoney(); drawPortal(); return; }
    { const bl = onSpot(k); if (bl) { B.toast(`${bl.name} IS ON THE ${k === "heli" || k === "bird" ? "PAD" : "BAY"}. MOVE IT OFF FIRST`); return; } }
    if (b.classList.contains("fix")) { const rc = C.wreckRepairPrice(k); if (!C.repairWreck(k)) return; FX.driveSound("hatch", B.player().pos, 0.6); B.toast(`${V0.name} REPAIRED FOR ${fmt(rc)}. CALL HER IN WHEN YOU'RE READY`); if (B.updateMoney) B.updateMoney(); drawPortal(); return; }
    if (!C.ownsVehicle(k)) { const pr = C.vehiclePrice(k); if (!C.buyVehicle(k)) return; B.toast(`ORDERED A ${V0.name} FOR ${fmt(pr)}`); if (B.updateMoney) B.updateMoney(); }
    closePortal(); spawn(k);
  };
}
