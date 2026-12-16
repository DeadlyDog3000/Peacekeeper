// PEACEKEEPER — what a contract didn't tell you. Each order carries its truth (campaign.js brief()): the threats that are
// really there, which the intel may or may not have reported. Each one comes when it comes, and is made known on the
// radio the first time it shows itself (B.meet): then it's paid for at the end (campaign HAZARD).
//
//   mortars     salvoes of three, walked in on the squad, closer each time (closer still with a drone spotting)
//   mines       anti-personnel mines in the approaches: a small dark disc in the grass, seen if you go slowly, crouched
//   ambush      hostiles in the fields behind you, once you're on your way
//   snipers     a marksman or two with an SVD out in the treelines, far off
//   reinforced  the second wave twice as strong, and a third from the east
//   drones      a spotter quadcopter high over the squad (the hostiles know where you are), then FPV drones with RPG
//               warheads strapped under them, diving on a man: shoot them down
//   armour      a tank down the road from the north: rifles won't touch it. U flies your own FPV into it (from above,
//               one kills it; from the side it takes two)
//   heli        a troop helicopter (a Mi-8) puts a squad down at a landing zone short of yours, its door guns
//               covering them; it lifts off and goes. Enough rifle fire brings it down, before or after
//
// B, from battle.js: { scene, units, player(), hurt, toast, cast, S, VIEW, ORDER, earn, spawnRed(at, yaw, opts), COVER }
import * as THREE from "three";
import { height, roadX, WATER, COMPOUND, inCompound, DEFENDING, BASE, inCamp } from "./world.js";
import * as FX from "./fx.js";
import * as DO from "./doors.js";
import { ROOF, initRoof, initFlats, roofFiring, roofShot, roofUpdate, onRoof } from "./rooftop.js";
import * as CO from "./callouts.js";
import * as C from "../campaign.js";
import * as V from "./vehicles.js";
import { FRONT, FRONT_ID } from "../nation.js";

// things a round can hit that aren't men: { pos, r, alive, air, armour, onHit(dmg, by, point) } (cast() in battle.js
// tries them, and the squad shoots at the air ones). Duck-typed as targets for the AI: pos, chest, speed, crouch.
export const TARGETS = [];
let B = null;
const UP = new THREE.Vector3(0, 1, 0), R = Math.random;
const Q = new URLSearchParams(location.search);
const ST = { oldT: [], oldH: [], list: [], at: {}, mortar: null, mines: [], drones: [], tank: null, heli: null, proj: [], wrecks: [], reconT: 0, nextFpv: 0, fpvLeft: 0 };
if (/[?&](god|noai|threat)/.test(location.search)) window.__th = ST;

export function initThreats(ctx) {
  B = ctx;
  // (?threat=drones,armour forces them, for testing; ?threatnow brings them in at once)
  const forced = Q.get("threat"); if (forced) B.ORDER.threats = forced.split(",").filter(t => C.THREATS[t]);
  ST.list = B.ORDER.threats || [];
  const soon = Q.has("threatnow"), when = (a, b) => soon ? 2 + R() * 3 : a + R() * (b - a);
  // (mortars, drones, armour and the helicopter count from when they know you're there: one of them has seen your side and
  //  got the alarm out on his radio. A defence too: you come in as reinforcements to a town they hold, unknown till seen)
  ST.at = { mortars: when(45, 130), drones: when(15, 50), armour: when(35, 100), heli: when(45, 120), ambush: soon ? 3 : 1e9 };
  if (ST.list.includes("mines") && !DEFENDING) layMines();   // (not behind your own lines, in a town you hold)
  // (the mortars, where the town has its open block of flats: on its roof, up the stairs — rooftop.js)
  if (ST.list.includes("mortars") && B.ORDER.kind !== "silence" && !B.guest) ST.roofT = true;
  // (every block of flats in a town of theirs held, up its stairs and on its roof)
  ST.flatsT = !B.guest && !DEFENDING;
  if (ST.list.includes("snipers")) for (let i = 0, n = 1 + (R() < 0.5 ? 1 : 0); i < n; i++) sniper(i);
  ST.fpvLeft = 2 + B.ORDER.diff;
  B.S.threats = ST;
}
// (the newer fronts' enemy have no helicopters)
const has = t => ST.list.includes(t) && !(t === "heli" && FRONT_ID !== "east");
export function threatUpdate(dt) {
  if (!B) return;
  const t = B.S.time, P = B.player();
  // (how long they've known: nothing sent up or driven in before the alarm)
  if (ST.knownAt == null && (B.S.alarm || Q.has("threatnow"))) ST.knownAt = t;
  const tk = ST.knownAt == null ? -1 : t - ST.knownAt;
  // (a tank or helicopter killed: the next one is a good while coming, counted from the kill, not from when the last arrived)
  if (tk >= 0 && ST.tank && !ST.tank.alive && !ST.tank.restT) { ST.tank.restT = true; ST.at.armour = Math.max(ST.at.armour, tk + 120 + R() * 90); }
  if (tk >= 0 && ST.heli && !ST.heli.alive && !ST.heli.restT) { ST.heli.restT = true; ST.at.heli = Math.max(ST.at.heli, tk + 100 + R() * 80); }
  if (has("mortars") && tk >= 0 && tk > ST.at.mortars) mortars(dt);
  if (ST.roofT) { ST.roofT = false; initRoof(B); }
  if (ST.flatsT) { ST.flatsT = false; initFlats(B); }
  roofUpdate();
  if (has("drones") && tk >= 0 && tk > ST.at.drones) drones(dt);
  // (deeper into the war, more of them: each comes when the last is dead or gone, the wrecks still burning)
  if (has("armour") && tk >= 0 && tk > ST.at.armour && (ST.nT || 0) < (B.ORDER.tanks || 1) && (!ST.tank || !ST.tank.alive)) { if (ST.tank) ST.oldT.push(ST.tank); ST.tank = tank(); ST.nT = (ST.nT || 0) + 1; ST.at.armour = tk + 50 + R() * 60; }
  if (has("heli") && tk >= 0 && tk > ST.at.heli && (ST.nH || 0) < (B.ORDER.helis || 1) && (!ST.heli || !ST.heli.alive || ST.heli.state === "gone" || ST.heli.state === "leave")) { if (ST.heli) ST.oldH.push(ST.heli); ST.heli = heli(); ST.nH = (ST.nH || 0) + 1; ST.at.heli = tk + 60 + R() * 70; }
  for (const h of ST.oldH) heliUpdate(h, dt);
  // the ambush: once the squad is well out of the base and on its way
  if (has("ambush") && !ST.ambushed && (t > ST.at.ambush || (P && P.pos.z > -130 && t > 30))) ambush();
  if (P && P.alive) checkMines();
  if (ST.tank) tankUpdate(ST.tank, dt);
  if (ST.heli) heliUpdate(ST.heli, dt);
  for (const d of ST.drones) droneUpdate(d, dt);
  projUpdate(dt); pilotUpdate(dt); squadDrones(dt);
  if (COMPOUND.on) for (const g of COMPOUND.mgs) nestUpdate(g, dt);
  for (const w of ST.wrecks) { w.t -= dt; if (w.t <= 0 && w.burn > 0) { w.t = 0.35; w.burn -= 0.35; FX.column(w.p.clone().add(new THREE.Vector3((R() - 0.5) * 2, 0, (R() - 0.5) * 2)), w.k, 9); } }
}

// ---------------------------------------------------------------------------------------------------- damage
// a blast at p: everyone within r hurt by how near (much less behind something solid), the ground shaken
// (frag: a fragmentation charge — a drone's — throws its splinters wide and over low cover: lethal across its radius)
// (and the eyes: a blur and a pale haze closing in from the edges, clearing over a second or two)
let CC = null;
function concuss(k) {
  if (!CC) { CC = document.createElement("div");
    CC.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;background:radial-gradient(ellipse at center,rgba(232,228,218,0) 35%,rgba(232,228,218,.5) 100%)";
    CC.addEventListener("transitionend", () => { if (CC.style.opacity === "0") CC.style.backdropFilter = CC.style.webkitBackdropFilter = "none"; });
    document.body.appendChild(CC); }
  CC.style.transition = "none"; CC.style.opacity = Math.min(1, 0.4 + 0.6 * k).toFixed(2); CC.style.backdropFilter = CC.style.webkitBackdropFilter = `blur(${(1.5 + 4 * k).toFixed(1)}px)`;
  requestAnimationFrame(() => requestAnimationFrame(() => { CC.style.transition = `opacity ${(1.2 + 1.8 * k).toFixed(1)}s ease-out`; CC.style.opacity = "0"; }));
}
// what a blast does to the ones it doesn't hurt: your ears and eyes, and theirs. Also called for a blast on another player's machine
export function blastFelt(p, size = 1, r = 11.7 * size) {
  const me = B.player && B.player(), R = 10 * size;
  if (me && me.alive && FX.deafen) { const d = me.chest.distanceTo(p); if (d < R) { FX.deafen(1 - d / R); if (d < R * 0.75) concuss(1 - d / R); } }
  // (the ones it didn't get are shaken: heads down a while, and their first shots go wide)
  for (const u of B.units) { if (!u.alive || u.isPlayer || !u.ai) continue; const d = u.chest.distanceTo(p), R2 = r * 1.6; if (d > R2) continue;
    const k = 1 - d / R2; u.ai.suppress = Math.max(u.ai.suppress || 0, 2 + 4 * k); u.ai.shaken = Math.max(u.ai.shaken || 0, B.S.time + 1 + 2.5 * k); }
}
export function explode(p, r, dmg, by, size = 1, frag = false) {
  CO.blast(p);
  FX.blast(p, size, p.y - height(p.x, p.z) < 1.5); FX.boomSound(p, size); DO.blast(p, r);
  blastFelt(p, size, r);
  FX.sendFx(["b", Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10, size, p.y - height(p.x, p.z) < 1.5 ? 1 : 0]);
  const cam = B.camera.position; B.VIEW.shake = Math.max(B.VIEW.shake, 2.2 * size * Math.max(0, 1 - cam.distanceTo(p) / (60 * size)));
  for (const u of B.units) { if (!u.alive) continue; const c = u.chest, d = c.distanceTo(p); if (d > r) continue;
    const o = p.clone().add(new THREE.Vector3(0, 0.4, 0)), dir = c.clone().sub(o), L = dir.length(); dir.normalize();
    const h = B.cast(o, dir, L, null, false), shield = h.point && h.t < L - 0.4 ? (frag ? 0.12 : 0.25) : 1;
    u.lastHit = { dir: dir.clone().setY(0).normalize(), at: c.clone(), k: 2.2 + 2 * (1 - d / r) * size, t: performance.now() }; B.hurt(u, dmg * Math.pow(1 - d / r, frag ? 0.5 : 1.2) * shield, by); }
  for (const tg of TARGETS) if (tg.alive && tg.pos.distanceTo(p) < r * 0.6 && tg.onBlast) tg.onBlast(p);
}
const shooter = (name, pos) => ({ team: "red", name, pos, isPlayer: false, ai: {}, man: null });

// ---------------------------------------------------------------------------------------------------- mortars
function mortars(dt) {
  // (a mortar team firing on what its observers can see: no eyes on the squad, no rounds — they don't drop out of an
  // empty sky. Salvoes walk in on a man who stays put; move and they start again from far off. After a few salvoes the
  // crew packs up and moves, as crews do, and the sky is quiet for a while)
  const M = ST.mortar || (ST.mortar = { next: 0, spread: 40, salvo: 0, aim: null });
  M.next -= dt; if (M.next > 0) return;
  if (ROOF.on && !roofFiring().length) return;
  const reds = B.units.filter(u => u.alive && u.team === "red"), spotter = ST.drones.some(d => d.recon && d.alive);
  const sees = u => spotter || reds.some(r => { const o = r.chest, dir = u.chest.clone().sub(o), L = dir.length(); if (L > 140) return false;
    dir.normalize(); const h = B.cast(o, dir, L, null, false); return !(h.point && h.t < L - 0.6); });
  const blues = B.units.filter(u => u.alive && u.team === "blue" && !onRoof(u.pos) && sees(u));
  if (!blues.length) { M.next = 6; return; }
  const target = blues[Math.floor(R() * blues.length)];
  if (!M.aim || M.aim.distanceTo(target.pos) > 15) M.spread = 40;
  M.aim = target.pos.clone(); M.salvo++;
  M.next = M.salvo % 4 === 0 ? 75 + R() * 45 : 28 + R() * 14;
  const aim = M.aim.clone();
  B.meet("mortars");
  for (let i = 0; i < 3; i++) setTimeout(() => {
    const a = R() * Math.PI * 2, s = M.spread * (0.4 + R() * 0.6), p = aim.clone().add(new THREE.Vector3(Math.cos(a) * s, 0, Math.sin(a) * s)); p.y = height(p.x, p.z);
    if (WATER && Math.abs(p.z - WATER.z) < WATER.w) return;
    // (the whistle a full two seconds before it lands: time to get down)
    if (ROOF.on) roofShot();
    FX.whistleSound(p, 2); FX.sendFx(["w", Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10]); setTimeout(() => { if (!B.S.over) explode(p, 7, 95, shooter("MORTAR", p), 1.1); }, 2000);
  }, i * 1100 + R() * 500);
  M.spread = Math.max(9, M.spread * (spotter ? 0.65 : 0.8));
}

// ---------------------------------------------------------------------------------------------------- mines
const mineMat = new THREE.MeshStandardMaterial({ color: 0x2f3427, roughness: 0.75 }), mineTop = new THREE.MeshStandardMaterial({ color: 0x23261f, roughness: 0.9 });
function layMines() {
  const n = 6 + B.ORDER.diff * 3;
  for (let i = 0; i < n; i++) {
    // (in the ground between the base and the village: by the road, where men walk, and out in the fields)
    const z = -150 + R() * 95, onRoad = R() < 0.4, x = roadX(z) + (onRoad ? (R() - 0.5) * 6 : (R() < 0.5 ? -1 : 1) * (6 + R() * 30));
    if (WATER && Math.abs(z - WATER.z) < WATER.w + 2) continue;
    const g = new THREE.Group(), y = height(x, z); g.position.set(x, y - 0.012, z);
    // a PMN: a squat bakelite drum with its rubber pressure plate, sunk most of the way into the earth
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.05, 18), mineMat); g.add(b);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.006, 16), mineTop); t.position.y = 0.027; g.add(t);
    g.rotation.set((R() - 0.5) * 0.15, R() * 6, (R() - 0.5) * 0.15); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    B.scene.add(g); ST.mines.push({ g, p: new THREE.Vector3(x, y, z), live: true, seen: false });
  }
}
function checkMines() {
  const P = B.player();
  for (const m of ST.mines) { if (!m.live) continue;
    for (const u of B.units) { if (!u.alive) continue; const d = Math.hypot(u.pos.x - m.p.x, u.pos.z - m.p.z);
      if (d < 0.55) { m.live = false; B.scene.remove(m.g); explode(m.p.clone().add(new THREE.Vector3(0, 0.1, 0)), 6, 170, shooter("MINE", m.p), 0.7); B.meet("mines"); break; } }
    // (careful going — crouched, slow — and you see it in the grass in front of you)
    if (m.live && !m.seen && P.crouch && P.speed < 2.4 && P.pos.distanceTo(m.p) < 4.5) { m.seen = true; B.meet("mines"); B.toast("MINE! IN THE GRASS, RIGHT AHEAD"); mark(m); }
  }
}
// a seen mine marked with a red-and-white strip of tape on a stick, as sappers mark them
function mark(m) {
  const g = new THREE.Group(); g.position.copy(m.p).add(new THREE.Vector3(0.35, 0, 0.2));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.7, 6), new THREE.MeshStandardMaterial({ color: 0x6b5a40, roughness: 0.9 })); stick.position.y = 0.35; g.add(stick);
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.04), new THREE.MeshStandardMaterial({ color: 0xc23a2a, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x200404 })); tape.position.set(0.11, 0.64, 0); tape.rotation.y = 0.4; g.add(tape);
  B.scene.add(g);
}

// ---------------------------------------------------------------------------------------------------- the ambush, snipers
function ambush() {
  ST.ambushed = true; const P = B.player(); if (!P) return;
  const n = 4 + B.ORDER.diff, base = R() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    // (out to one side and behind: from the treeline, the ditches)
    const a = base * (1.6 + R() * 0.9) + (R() - 0.5) * 0.4, d = 38 + R() * 25;
    const at = P.pos.clone().add(new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d - 8));
    const u = B.spawnRed(at, Math.atan2(P.pos.x - at.x, P.pos.z - at.z)); u.ai.alert = 30; u.ai.heard = P.pos.clone(); u.ai.flank = i % 2 === 0; u.ai.react = 0.3;
  }
  setTimeout(() => B.meet("ambush"), 1200);
}
function sniper(i) {
  const side = i ? -1 : 1, z = -20 + R() * 70, x = side * (85 + R() * 35);
  const u = B.spawnRed(new THREE.Vector3(x, 0, z), Math.PI + side * 0.6, { sniper: true });
  u.ai.sniper = true; u.ai.post = u.pos.clone(); u.crouch = true; u.hp = 80;
}

// ---------------------------------------------------------------------------------------------------- drones
const M = {
  dark: new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.6, metalness: 0.3 }),
  grey: new THREE.MeshStandardMaterial({ color: 0x6d7073, roughness: 0.5, metalness: 0.2 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x4a5236, roughness: 0.7 }),
  prop: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
  tape: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.95 }),
  lens: new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 0.1, metalness: 0.6 }),
};
const box = (w, h, d, m, x, y, z, p) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
const cyl = (r1, r2, h, m, x, y, z, p, seg = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(x, y, z); p.add(o); return o; };
// an FPV quad: a carbon X frame, four motors and props, the camera tilted up at the front, a battery strapped on top
// and an RPG warhead (a PG-7's cone and fuse) taped under it, pointing forward. recon: a grey folding quad instead.
function droneModel(recon) {
  const g = new THREE.Group(), props = [];
  if (recon) {
    box(0.09, 0.06, 0.22, M.grey, 0, 0, 0, g);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const arm = box(0.16, 0.015, 0.02, M.grey, sx * 0.1, 0.01, sz * 0.08, g); arm.rotation.y = sx * sz * 0.5;
      cyl(0.016, 0.016, 0.03, M.dark, sx * 0.17, 0.025, sz * 0.12, g); const pr = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), M.prop); pr.rotation.x = -Math.PI / 2; pr.position.set(sx * 0.17, 0.045, sz * 0.12); g.add(pr); props.push(pr); }
    const cam = cyl(0.022, 0.022, 0.04, M.dark, 0, -0.04, 0.11, g); cam.rotation.z = Math.PI / 2;
  } else {
    box(0.06, 0.012, 0.09, M.dark, 0, 0, 0, g);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const a = box(0.2, 0.008, 0.024, M.dark, sx * 0.07, 0, sz * 0.07, g); a.rotation.y = -sx * sz * Math.PI / 4;
      cyl(0.017, 0.017, 0.022, M.grey, sx * 0.135, 0.016, sz * 0.135, g); const pr = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), M.prop); pr.rotation.x = -Math.PI / 2; pr.position.set(sx * 0.135, 0.03, sz * 0.135); g.add(pr); props.push(pr); }
    box(0.04, 0.03, 0.1, M.olive, 0, 0.025, -0.01, g);                       // the battery
    const cam = box(0.022, 0.022, 0.02, M.dark, 0, 0.012, 0.055, g); cam.rotation.x = -0.4;
    // the warhead under it: the cone forward, the fuse at its nose, its tail block wrapped in tape
    const wh = new THREE.Group(); wh.position.set(0, -0.05, 0.02); wh.rotation.x = Math.PI / 2; g.add(wh);
    cyl(0.042, 0.042, 0.09, M.olive, 0, -0.02, 0, wh, 16); cyl(0.012, 0.042, 0.13, M.olive, 0, 0.09, 0, wh, 16); cyl(0.008, 0.01, 0.03, M.grey, 0, 0.17, 0, wh, 8);
    cyl(0.03, 0.035, 0.06, M.tape, 0, -0.09, 0, wh, 12);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(recon ? 1.2 : 1.35);
  return { g, props };
}
function drones(dt) {
  if (!ST.reconSent) { ST.reconSent = true; spawnDrone(true); }
  ST.nextFpv -= dt;
  if (ST.nextFpv <= 0 && ST.fpvLeft > 0) { ST.nextFpv = 22 + R() * 20; const n = R() < 0.35 && ST.fpvLeft > 1 ? 2 : 1; for (let i = 0; i < n; i++) { ST.fpvLeft--; setTimeout(() => spawnDrone(false), i * 3500); } }
  // (a spotter up: the hostiles told where you are)
  ST.reconT -= dt;
  if (ST.reconT <= 0 && ST.drones.some(d => d.recon && d.alive)) { ST.reconT = 9; const P = B.player();
    for (const u of B.units) if (u.alive && u.team === "red" && u.pos.distanceTo(P.pos) < 220) { u.ai.heard = P.pos.clone(); u.ai.alert = Math.max(u.ai.alert, 10); } }
}
function spawnDrone(recon, friendly = null) {
  const P = B.player(); if (!P) return;
  const { g, props, spinY } = (!recon && V.fpv()) || droneModel(recon);
  const a = friendly ? Math.PI + (R() - 0.5) : (R() - 0.5) * 1.6, d = friendly ? 60 : 260 + R() * 80;
  const from = friendly ? P.pos : P.pos;
  g.position.set(from.x + Math.sin(a) * d, height(from.x, from.z) + (recon ? 55 : 22), from.z + Math.cos(a) * d);
  B.scene.add(g);
  const D = { g, props, spinY, recon, friendly, pos: g.position, r: recon ? 0.45 : 0.4, alive: true, air: !friendly, armour: false, vel: new THREE.Vector3(), state: "in", t: 0, target: friendly, hp: recon ? 2 : 1,
    snd: FX.engineLoop("drone"), get chest() { return this.pos; }, speed: 20, crouch: false, team: friendly ? "blue" : "red", name: recon ? "DRONE" : "FPV DRONE" };
  D.onHit = (dmg, by) => { if (!D.alive || D.friendly) return; if (--D.hp > 0) return; downDrone(D, by); };
  D.onBlast = () => { if (!D.friendly) downDrone(D, null); };
  ST.drones.push(D); if (!friendly) TARGETS.push(D);
  if (!friendly) B.meet("drones");
  return D;
}
function downDrone(D, by) {
  if (!D.alive) return; D.alive = false; D.state = "fall"; D.snd.stop();
  if (by && by.isPlayer) B.earn(150, D.recon ? "DRONE DOWN" : "FPV DOWN");
  else if (by && by.man) B.toast(`${by.name} GOT THE DRONE`);
}
function droneUpdate(D, dt) {
  D.t += dt;
  for (const p of D.props) if (D.spinY) p.rotation.y += dt * 80; else p.rotation.z += dt * 80;
  if (D.state === "gone") return;
  if (D.state === "fall") {
    D.vel.y -= 9.8 * dt; D.pos.addScaledVector(D.vel, dt); D.g.rotation.x += dt * 4; D.g.rotation.z += dt * 3;
    const gy = height(D.pos.x, D.pos.z);
    if (D.pos.y < gy + 0.05) { D.state = "gone"; D.pos.y = gy + 0.03;
      // (an FPV's warhead may go off where it lands; a downed spotter just lies there)
      if (!D.recon && R() < 0.5) { B.scene.remove(D.g); explode(D.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 5, 120, shooter("FPV", D.pos), 0.6); } }
    return;
  }
  D.snd.at(D.pos, 0, D.state === "dive" ? 1 : 0.4);
  const P = B.player();
  if (D.recon) {
    // (a slow circle 50 m over the squad, drifting with it)
    const c = P.pos, a = D.t * 0.12, want = new THREE.Vector3(c.x + Math.cos(a) * 35, height(c.x, c.z) + 52, c.z + Math.sin(a) * 35);
    D.vel.lerp(want.sub(D.pos).clampLength(0, 9), dt * 0.8); D.pos.addScaledVector(D.vel, dt); D.g.rotation.y = Math.atan2(D.vel.x, D.vel.z);
    return;
  }
  // an FPV: picks a man (more often you), comes in high and fast, then dives on him
  let T = D.target;
  if (D.friendly) { if (!T || !T.alive) { D.state = "fall"; D.alive = false; D.snd.stop(); return; } }
  else if (!T || !T.alive) { const blues = B.units.filter(u => u.alive && u.team === "blue"); if (!blues.length) return; T = D.target = R() < 0.55 && P.alive ? P : blues[Math.floor(R() * blues.length)]; }
  const aim = D.friendly ? T.top() : T.chest, to = aim.clone().sub(D.pos), dist = to.length();
  if (D.state === "in" && Math.hypot(to.x, to.z) < (D.friendly ? 45 : 60)) { D.state = "dive"; if (!D.friendly && T.isPlayer) B.toast("DRONE! IT'S DIVING ON YOU"); }
  let want;
  if (D.state === "in") { want = to.clone().setY(0).normalize().multiplyScalar(26); want.y = (height(D.pos.x, D.pos.z) + 20 - D.pos.y) * 1.5; }
  else { want = to.clone().normalize().multiplyScalar(D.friendly ? 30 : 24);
    // (jinking as it comes: a weave across its line)
    if (!D.friendly) want.add(new THREE.Vector3(Math.cos(D.t * 3.1), Math.sin(D.t * 2.3) * 0.5, -Math.sin(D.t * 3.1)).multiplyScalar(4)); }
  D.vel.lerp(want, Math.min(1, dt * 2.5)); D.pos.addScaledVector(D.vel, dt);
  D.g.rotation.set(0, Math.atan2(D.vel.x, D.vel.z), 0); D.g.rotateX(Math.min(0.8, D.vel.length() * 0.025));
  const gy = height(D.pos.x, D.pos.z);
  if (dist < 1.3 || D.pos.y < gy + 0.2) {
    D.alive = false; D.state = "gone"; D.snd.stop(); B.scene.remove(D.g);
    if (D.friendly) { T.strike(D.pos.clone()); }
    else explode(D.pos.clone(), 5.5, 165, shooter("FPV DRONE", D.pos), 0.8);
  }
}

// ---------------------------------------------------------------------------------------------------- armour
// a T-72-pattern tank: the long low hull with its wedge glacis, six road wheels a side under the skirts, tracks; the
// domed turret, its blocks of reactive armour, the long gun with its thermal sleeve, the commander's cupola and a
// machine gun on it, logs and fuel drums at the back. Olive drab, dirtied.
function tankModel() {
  const g = new THREE.Group(), hull = new THREE.Group(); g.add(hull);
  const steel = new THREE.MeshStandardMaterial({ color: 0x484c38, roughness: 0.85, metalness: 0.12 }), dark = new THREE.MeshStandardMaterial({ color: 0x23251f, roughness: 0.9 }),
    era = new THREE.MeshStandardMaterial({ color: 0x555c40, roughness: 0.8 }), rubber = new THREE.MeshStandardMaterial({ color: 0x1a1a18, roughness: 0.95 });
  box(3.4, 0.9, 5.8, steel, 0, 1.05, -0.3, hull);
  // (the glacis: the long sloped plate from the hull roof down to the nose, and the short lower plate under it)
  const glacis = box(3.4, 0.16, 1.27, steel, 0, 1.12, 3.1, hull); glacis.rotation.x = 0.64;
  const lower = box(3.4, 0.16, 0.6, steel, 0, 0.62, 3.45, hull); lower.rotation.x = -0.9;
  box(3.6, 0.06, 6.9, steel, 0, 1.5, 0.1, hull);                                  // the fender line
  for (const s of [-1, 1]) {
    box(0.06, 0.5, 6.4, steel, s * 1.8, 1.25, 0.1, hull);                         // side skirts
    box(0.55, 0.7, 6.9, rubber, s * 1.5, 0.55, 0, hull);                           // the track run
    for (let i = 0; i < 6; i++) { const w = cyl(0.38, 0.38, 0.5, dark, s * 1.5, 0.42, -2.6 + i * 1.04, hull, 16); w.rotation.z = Math.PI / 2; }
    const sp = cyl(0.36, 0.36, 0.5, dark, s * 1.5, 0.72, 3.25, hull, 14); sp.rotation.z = Math.PI / 2;
    // (the fuel drums and a log across the back)
    const dr = cyl(0.3, 0.3, 0.9, steel, s * 0.8, 1.75, -3.25, hull, 14); dr.rotation.z = Math.PI / 2;
  }
  const log = cyl(0.14, 0.14, 3.4, new THREE.MeshStandardMaterial({ color: 0x5a4a36, roughness: 0.95 }), 0, 1.55, -3.6, hull, 10); log.rotation.z = Math.PI / 2;
  // turret (on its ring, turned on its own) and the gun in its mantlet (elevated on its own)
  const tur = new THREE.Group(); tur.position.set(0, 1.55, 0.4); g.add(tur);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), steel); dome.scale.set(1, 0.62, 1.15); tur.add(dome);
  cyl(1.5, 1.5, 0.25, steel, 0, 0.05, 0, tur, 24);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const b = box(0.55, 0.22, 0.35, era, s * (0.45 + i * 0.3), 0.6 - i * 0.08, 1.15 - i * 0.22, tur); b.rotation.y = -s * (0.4 + i * 0.25); b.rotation.x = 0.25; }
  for (let i = 0; i < 5; i++) box(0.4, 0.2, 0.36, era, -1.1 + i * 0.55, 0.78, 0.2 - Math.abs(i - 2) * 0.12, tur).rotation.x = 0.1;
  cyl(0.38, 0.42, 0.28, steel, -0.55, 0.92, -0.2, tur, 14);                       // the commander's cupola
  const mg = box(0.08, 0.1, 1.1, dark, -0.55, 1.15, 0.2, tur); void mg;
  box(0.32, 0.28, 0.42, dark, 0.6, 0.9, 0.55, tur);                              // the gunner's sight
  box(1.6, 0.55, 0.8, steel, 0, 0.6, -1.5, tur);                                  // the stowage at its back
  const mant = new THREE.Group(); mant.position.set(0, 0.42, 1.35); tur.add(mant);
  box(0.9, 0.55, 0.5, steel, 0, 0, 0, mant);
  cyl(0.13, 0.15, 3.6, steel, 0, 0, 2.0, mant, 14).rotation.x = Math.PI / 2;
  cyl(0.11, 0.12, 2.4, steel, 0, 0, 4.9, mant, 12).rotation.x = Math.PI / 2;
  cyl(0.15, 0.15, 0.35, steel, 0, 0, 3.6, mant, 12).rotation.x = Math.PI / 2;    // the bore evacuator
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, 6.15); mant.add(muzzle);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { g, tur, mant, muzzle, hull };
}
function tank() {
  const m = V.tank(FRONT.enemy.flag) || tankModel(), z = 230; m.g.position.set(roadX(z), height(roadX(z), z), z); m.g.rotation.y = Math.PI; B.scene.add(m.g);
  const T = { ...m, pos: m.g.position, z, hp: 100, alive: true, air: false, armour: true, r: 3.2, speed: 0, stopZ: DEFENDING ? BASE.z + BASE.hd + 70 + R() * 20 : -45 + R() * 15, reload: 6, coax: 0, coaxN: 0, aim: null, seen: false,
    snd: FX.engineLoop("tank"), team: "red", name: "TANK", get chest() { return this.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); }, crouch: false };
  T.top = () => T.tur.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.1, 0));
  T.onHit = () => {};   // (rifle rounds spark off it)
  T.strike = p => { T.hp -= 60; explode(p, 5, 80, B.player(), 0.9); if (T.hp <= 0) killTank(T); else B.toast("HIT! THE TANK'S STILL MOVING"); };
  TARGETS.push(T);
  return T;
}
function killTank(T) {
  T.alive = false; T.snd.stop(); const p = T.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
  explode(p, 9, 120, B.player(), 2.2); B.earn(1200, "ARMOUR DESTROYED"); B.toast("THE TANK'S ON FIRE");
  // (its ammunition goes up: the turret thrown off)
  setTimeout(() => { explode(p.clone().add(new THREE.Vector3(0, 0.6, 0)), 6, 60, B.player(), 1.6); T.flying = { v: new THREE.Vector3((R() < 0.5 ? -1 : 1) * (2 + R() * 2), 13, (R() - 0.5) * 3), w: (R() - 0.5) * 3 }; }, 1800);
  ST.wrecks.push({ p: T.pos.clone().add(new THREE.Vector3(0, 2, 0)), t: 0, burn: 120, k: 1.2 });
  T.g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.35); } });
}
function tankUpdate(T, dt) {
  if (T.flying) { const tp = T.tur.position; T.flying.v.y -= 9.8 * dt; tp.addScaledVector(T.flying.v, dt); T.tur.rotation.x += T.flying.w * dt;
    const floor = Math.abs(tp.x) < 1.9 && Math.abs(tp.z) < 3.4 ? 1.5 : 0.35; if (T.flying.v.y < 0 && tp.y < floor) { tp.y = floor; T.flying = null; T.tur.rotation.z = (R() - 0.5) * 0.6; } }
  if (!T.alive) return;
  const P = B.player();
  // down the road and through the town in bounds, to its south edge: on a target it halts to fight (six to ten
  // seconds), then rolls on at least another twenty metres before it halts again
  T.halt = (T.halt || 0) - dt;
  if (T.aim && T.halt <= 0 && T.z < 150 && T.z <= (T.nextHaltZ ?? 1e9)) { T.halt = 6 + R() * 4; T.nextHaltZ = T.z - (18 + R() * 12); }
  const go = T.z > T.stopZ && T.halt <= 0;
  T.speed += ((go ? 6 : 0) - T.speed) * Math.min(1, dt * 0.6);
  // (a dead tank on the road ahead or beside: it pulls out round it, the hulls kept apart, and back onto the road once past;
  //  a wreck it can't get round it waits behind)
  let wantX = 0, block = false;
  for (const o of ST.oldT) { if (o === T || o.alive) continue; const dz = T.z - o.z;
    if (dz > -9 && dz < 22) { const ox = o.pos.x - roadX(o.z); wantX = ox > 0 ? ox - 7.2 : ox + 7.2; if (dz < 8.5 && Math.abs((roadX(T.z) + (T.dx || 0)) - o.pos.x) < 6.4) block = true; } }
  T.dx = (T.dx || 0) + Math.sign(wantX - (T.dx || 0)) * Math.min(Math.abs(wantX - (T.dx || 0)), dt * 1.6);
  if (block && T.speed > 0) T.speed = Math.min(T.speed, 0.6);
  if (T.speed > 0.05) { T.z -= T.speed * dt; const x = roadX(T.z) + T.dx, x2 = roadX(T.z - 2) + T.dx; T.pos.set(x, height(x, T.z), T.z); T.g.rotation.y = Math.atan2(x2 - x, -2);
    const nose = height(roadX(T.z - 3), T.z - 3), tail = height(roadX(T.z + 3), T.z + 3); T.g.rotation.x = Math.atan2(nose - tail, 6) * -1; }
  // (heard coming: its engine and tracks carry a long way (far 2.2), but close by it's no louder than it was; moving near you, the ground shakes)
  T.snd.at(T.pos, T.speed, T.speed > 0.5 ? 0.6 : 0.2, 0.4, 1.5);   // (heard from far off, but it fades: loud only close by)
  { const d = B.camera.position.distanceTo(T.pos); if (d < 35 && T.speed > 0.8) B.VIEW.shake = Math.max(B.VIEW.shake, 0.35 * (1 - d / 35)); }
  // the turret on the nearest man it can see; the main gun when it's on him, the coax in bursts between
  T.reload -= dt; T.look = (T.look || 0) - dt;
  if (T.look <= 0) { T.look = 0.6; T.aim = null; let bd = 420;
    const eye = T.top(); for (const u0 of B.units) { if (!u0.alive || u0.team !== "blue") continue;
      // (a man inside a vehicle: the vehicle, where he is, if it's yours you're driving; the others hidden in one, not at all — their bodies aren't where they're drawn)
      const u = u0.aboard && u0.isPlayer ? u0.aboard : u0; if (u !== u0 && (!u.alive || u.air)) continue; if (u === u0 && u0.op && u0.op.root && u0.op.root.visible === false) continue; if (inCamp(u.pos.x, u.pos.z, 2)) continue; const d = u.pos.distanceTo(T.pos); if (d > bd) continue;
      const dir = u.chest.sub(eye), L = dir.length(); dir.normalize(); const h = B.cast(eye, dir, L, null, false); if (h.point && h.t < L - 0.6 && h.target !== u) continue;
      // (and its guns, lower than the commander's hatch, must have him too: not a wall or a rise between, that he'd only fire into)
      if (!fireLine(T, u)) continue; bd = d; T.aim = u; }
    if (T.aim && !T.seen) { T.seen = true; B.meet("armour"); B.toast(B.fpvs() ? `ARMOUR · PRESS U TO FLY AN FPV INTO IT (${B.fpvs()} IN YOUR PACK)` : "ARMOUR · NO FPV IN YOUR PACK · THE ARMOURY HAS THEM"); } }
  // (a man it was on, dead or gone into a vehicle since it last looked: it stops)
  if (T.aim && (!T.aim.alive || (T.aim.op && T.aim.op.root && T.aim.op.root.visible === false))) { T.aim = null; T.look = 0; }
  if (!T.aim) return;
  const tp = T.tur.getWorldPosition(new THREE.Vector3()), to = T.aim.chest.sub(tp);
  const want = Math.atan2(to.x, to.z) - T.g.rotation.y, cur = T.tur.rotation.y; let dd = want - cur; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
  T.tur.rotation.y += Math.sign(dd) * Math.min(Math.abs(dd), dt * 0.45);
  T.mant.rotation.x = -Math.atan2(to.y, Math.hypot(to.x, to.z));
  const on = Math.abs(dd) < 0.03;
  // (the line from the barrel looked at again as he moves: nothing fired into cover, and a man out of reach two seconds given up)
  T.lineT = (T.lineT || 0) - dt; if (T.lineT <= 0) { T.lineT = 0.25; T.clear = fireLine(T, T.aim); T.blockT = T.clear ? 0 : (T.blockT || 0) + 0.25; }
  if (T.blockT > 2) { T.aim = null; T.look = 0; T.blockT = 0; return; }
  if (!T.clear) return;
  if (on && T.reload <= 0) { T.reload = 9 + R() * 4; mainGun(T); }
  // (the coaxial machine gun: long, steady fire while it's laid on him, a short breath every thirty rounds or so)
  T.coax -= dt;
  if (Math.abs(dd) < 0.12 && T.coax <= 0) { if (!(T.coaxN > 0)) { T.coaxN = 25 + Math.floor(R() * 15); } T.coax = 0.09; if (--T.coaxN <= 0) T.coax = 0.4 + R() * 0.4; mg(T.muzzle.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.4, 0, 0)), T.aim.chest, 0.018, T, 28); }
}
// a clear line from the tank's gun to a man (or the vehicle he's driving): nothing solid, nor the ground, before him
function fireLine(T, u) {
  const m = T.muzzle.getWorldPosition(new THREE.Vector3()), to = u.chest.sub(m), L = to.length(); if (L < 2) return true; to.normalize();
  const h = B.cast(m.clone().addScaledVector(to, 0.5), to, L - 0.5, null, false);
  return !(h.point && h.t < L - 1.5 && h.target !== u);
}
function mainGun(T) {
  const m = T.muzzle.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(0, 0, 1).transformDirection(T.muzzle.matrixWorld);
  FX.blast(m, 0.55, false); FX.boomSound(m, 1.8); B.VIEW.shake = Math.max(B.VIEW.shake, 0.6);
  const sp = 0.008, d = dir.clone().add(new THREE.Vector3((R() - 0.5) * sp, (R() - 0.5) * sp, (R() - 0.5) * sp)).normalize();
  const h = B.cast(m.clone().addScaledVector(d, 1), d, 600, null, true), p = h.point || m.clone().addScaledVector(d, 600);
  FX.tracer(m, p); FX.sendFx(["c", Math.round(m.x * 10) / 10, Math.round(m.y * 10) / 10, Math.round(m.z * 10) / 10, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10]);
  setTimeout(() => explode(p, 8, 170, T, 1.3), (h.t / 1500) * 1000);
}
// the compound's machine guns: each on anyone outside the walls it can see in its arc (the near ones first), turned to
// him at a man's pace, in bursts of six to ten; silent once its gunner is down. It gives the compound away: the alarm
const MG_ST = { snd: "m1917", vol: 1.25, suppressed: false };
function nestUpdate(g, dt) {
  const man = g.gunner; if (!man || !man.alive) return;
  g.look = (g.look || 0) - dt; g.cool = (g.cool || 0) - dt;
  const from = g.gun.muzzle.getWorldPosition(new THREE.Vector3());
  if (g.look <= 0) { g.look = 0.5; g.aim = null; let bd = 230;
    for (const u0 of B.units) { if (!u0.alive || u0.team !== "blue") continue;
      const u = u0.aboard && u0.isPlayer ? u0.aboard : u0; if (u !== u0 && (!u.alive || u.air)) continue; if (u === u0 && u0.aboard) continue;
      if (inCompound(u.pos.x, u.pos.z)) continue;
      const d = u.pos.distanceTo(from); if (d > bd) continue;
      let off = Math.atan2(u.pos.x - from.x, u.pos.z - from.z) - g.yaw; while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2; if (Math.abs(off) > 1.25) continue;
      // (far off, he needs to have been seen; close in, the gunner sees him for himself)
      if (!B.S.alarm && d > 110) continue;
      const c = u.chest, dir = c.clone().sub(from), L = dir.length(); dir.normalize(); const h = B.cast(from.clone().addScaledVector(dir, 0.3), dir, L, man, false);
      if (h.point && h.t < L - 1 && h.unit !== u && h.target !== u) continue;
      bd = d; g.aim = u; }
    if (g.aim && !g.seen) { g.seen = true; B.toast("MACHINE GUN ON THE COMPOUND'S CORNER! GET INTO COVER"); }
    if (g.aim) { man.ai.alert = Math.max(man.ai.alert, 20); man.ai.heard = g.aim.pos.clone(); } }
  const piv = g.gun.pivot;
  if (!g.aim || !g.aim.alive) { g.burst = 0; return; }
  // (the gun traversed and laid on him; the gunner turned with it)
  const to = g.aim.chest.sub(from), want = Math.atan2(to.x, to.z) - g.yaw; let dd = want - piv.rotation.y; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
  piv.rotation.y += Math.sign(dd) * Math.min(Math.abs(dd), dt * 1.6); piv.rotation.x = -Math.atan2(to.y, Math.hypot(to.x, to.z));
  man.yaw = g.yaw + piv.rotation.y;
  if (Math.abs(dd) > 0.08 || g.cool > 0) return;
  if (!g.burst) g.burst = 6 + Math.floor(R() * 5);
  g.burst--; g.cool = g.burst > 0 ? 0.085 : 1.3 + R() * 1.2;
  const d = g.aim.pos.distanceTo(from), spread = 0.012 + d * 0.00018 + (g.aim.crouch ? 0.004 : 0);
  FX.flash(from, to.clone().normalize(), 1.1, 1);
  mgRound(from, g.aim.chest, spread, man, 16);
  if (!B.S.alarm && B.alarm) B.alarm(man);
}
function mgRound(from, at, spread, by, dmg) {
  const d = at.clone().sub(from).normalize().add(new THREE.Vector3((R() - 0.5) * spread, (R() - 0.5) * spread, (R() - 0.5) * spread)).normalize();
  const h = B.cast(from.clone().addScaledVector(d, 0.3), d, 600, by, true), end = h.point || from.clone().addScaledVector(d, 600);
  FX.shotSound(from, MG_ST, false); FX.sendFx(["g", Math.round(from.x * 10) / 10, Math.round(from.y * 10) / 10, Math.round(from.z * 10) / 10, Math.round(end.x * 10) / 10, Math.round(end.y * 10) / 10, Math.round(end.z * 10) / 10, 1]);
  if (R() < 0.4) FX.tracer(from, end);
  if (h.point) FX.impact(h.point, h.normal, h.kind || "dirt");
  if (h.unit) { FX.blood(h.point, d, 1); h.unit.lastHit = { dir: d.clone(), at: h.point.clone(), k: 1.2, t: performance.now() }; B.hurt(h.unit, dmg, by); }
  if (h.target && h.target.team && h.target.team !== by.team && h.target.onHit) h.target.onHit(dmg, by, h.point);
}
// a machine gun's round: a tracer, the strike, the hurt
function mg(from, at, spread, by, dmg) {
  const d = at.clone().sub(from).normalize().add(new THREE.Vector3((R() - 0.5) * spread, (R() - 0.5) * spread, (R() - 0.5) * spread)).normalize();
  const h = B.cast(from, d, 600, null, true), end = h.point || from.clone().addScaledVector(d, 600);
  FX.shotSound(from, { snd: "svd", vol: 1.1, suppressed: false }, false); FX.sendFx(["g", Math.round(from.x * 10) / 10, Math.round(from.y * 10) / 10, Math.round(from.z * 10) / 10, Math.round(end.x * 10) / 10, Math.round(end.y * 10) / 10, Math.round(end.z * 10) / 10, 2]);
  if (R() < 0.5) FX.tracer(from, end);
  if (h.point) FX.impact(h.point, h.normal, h.kind || "dirt");
  if (h.unit) B.hurt(h.unit, dmg, by);
  if (h.target && h.target.team && h.target.team !== by.team && h.target.onHit) h.target.onHit(dmg, by, h.point);
}
// U: your own FPV, flown by you. It goes up off your hands, and the view is its camera: the mouse turns it, W and S for
// speed, Space and Ctrl to climb and drop, U again to set it off where it is. Into a tank from above (its roof, the
// engine deck) it kills it; from the side it only hurts it. A man, a helicopter, a drone: the warhead's blast. One for
// each FPV DRONE carried in the pack (bought at the armoury), fifty seconds of battery each; while you fly it your man crouches where he is, and can be shot.
const PILOT = { D: null, yaw: 0, pitch: 0, bat: 0, el: null };
if (window.__th) window.__th.pilot = PILOT;
export const pilotActive = () => !!PILOT.D;
// (a drone goes up only where there's sky over it: under a roof, a tent or a tree it would hit it straight away and be lost)
function openSky(P) {
  const o = P.pos.clone().add(new THREE.Vector3(Math.sin(P.yaw) * 0.8, 1.6, Math.cos(P.yaw) * 0.8));
  if (o.y < height(o.x, o.z) + 0.3) o.y = height(o.x, o.z) + 0.3;
  const h = B.cast(o, new THREE.Vector3(0, 1, 0), 24, P, false);
  if (h.point) { B.toast("THERE'S NO SKY OVER YOU. GET OUT IN THE OPEN TO PUT A DRONE UP"); return false; }
  return true;
}
export function callStrike() {
  if (PILOT.D) { if (!PILOT.recon) pilotBoom(PILOT.D.pos.clone(), null); return; }
  const P = B.player(); if (!P || !P.alive) return;
  if (!B.fpvs()) { B.toast("NO FPV DRONE IN YOUR PACK. THE ARMOURY HAS THEM"); return; }
  if (!openSky(P)) return;
  B.useFpv(); FX.radioSound();
  const { g, props, spinY } = V.fpv() || droneModel(false);
  const fwd = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  g.position.copy(P.pos).addScaledVector(fwd, 0.8); g.position.y = Math.max(P.pos.y, height(g.position.x, g.position.z)) + 1.6; B.scene.add(g);
  PILOT.D = { g, props, spinY, pos: g.position, vel: fwd.clone().multiplyScalar(4).add(new THREE.Vector3(0, 3, 0)), snd: FX.engineLoop("drone"), t: 0 };
  PILOT.yaw = P.yaw; PILOT.pitch = 0.15; PILOT.bat = 50;
  P.crouch = true;
  hud(true); B.toast(`FPV UP, ${B.fpvs()} MORE IN THE PACK. U TO SET IT OFF`);
}
// N: the recon drone ($100 a flight, one in the pack for each). Flown the same way but slower and higher, two minutes of
// battery, no warhead: every enemy its camera has in view, with nothing between, is marked on the map (M). N again
// brings it down where it is; into a wall or the ground, it's lost.
export function callRecon() {
  // (N again: it comes home and back into the pack, to fly again)
  if (PILOT.D) { if (PILOT.recon) { const back = B.returnRecon ? B.returnRecon() : false; B.toast(back ? "RECON DRONE · LANDED · BACK IN YOUR PACK" : "RECON DRONE · LANDED"); B.scene.remove(PILOT.D.g); pilotEnd(); } return; }
  const P = B.player(); if (!P || !P.alive) return;
  if (!B.recons || !B.recons()) { B.toast("NO RECON DRONE IN YOUR PACK. THEY'RE $100 AT THE ARMOURY"); return; }
  if (!openSky(P)) return;
  B.useRecon(); FX.radioSound();
  const { g, props, spinY } = droneModel(true);
  const fwd = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  g.position.copy(P.pos).addScaledVector(fwd, 0.8); g.position.y = Math.max(P.pos.y, height(g.position.x, g.position.z)) + 1.6; B.scene.add(g);
  PILOT.D = { g, props, spinY, pos: g.position, vel: new THREE.Vector3(0, 5, 0), snd: FX.engineLoop("drone"), t: 0, spotT: 0, seen: 0 };
  PILOT.yaw = P.yaw; PILOT.pitch = -0.3; PILOT.bat = 120; PILOT.recon = true; D_climb = 2.2;
  P.crouch = true;
  hud(true); B.toast("RECON DRONE UP. WHAT IT SEES GOES ON THE MAP (M), AND N LANDS IT");
}
let D_climb = 0;
export const dronePos = () => PILOT.D ? PILOT.D.pos : null;
// (its camera: every enemy in a cone ahead of it, within 320 m, with a clear line)
function reconLook(D) {
  D.spotT -= 1; if (D.spotT > 0) return; D.spotT = 8;
  const look = new THREE.Vector3(Math.sin(PILOT.yaw) * Math.cos(PILOT.pitch), Math.sin(PILOT.pitch), Math.cos(PILOT.yaw) * Math.cos(PILOT.pitch)), cos = Math.cos(0.75);
  for (const u of B.units) {
    if (!u.alive || u.team !== "red") continue;
    const to = u.chest.sub(D.pos), d = to.length(); if (d > 320) continue; to.normalize(); if (to.dot(look) < cos) continue;
    const h = B.cast(D.pos, to, d - 0.6, B.player(), false); if (h.point && !h.unit) continue;
    if (B.spot) { const was = u.spottedBy; B.spot(u, "drone"); if (!was) { u.spottedBy = "drone"; D.seen++; } }
  }
}
// the mouse and keys, while you fly it (battle.js passes them on)
export function pilotSteer(IN, dt) {
  const D = PILOT.D; if (!D) return;
  PILOT.yaw -= IN.dx * 0.0024; PILOT.pitch = Math.max(-1.45, Math.min(0.9, PILOT.pitch - IN.dy * 0.0024));
  const k = IN.keys, spd = PILOT.recon ? (k.KeyW ? 20 : k.KeyS ? 3 : 10) : k.KeyW ? 32 : k.KeyS ? 7 : 19;
  const look = new THREE.Vector3(Math.sin(PILOT.yaw) * Math.cos(PILOT.pitch), Math.sin(PILOT.pitch), Math.cos(PILOT.yaw) * Math.cos(PILOT.pitch));
  const want = PILOT.recon ? new THREE.Vector3(Math.sin(PILOT.yaw) * spd, 0, Math.cos(PILOT.yaw) * spd) : look.multiplyScalar(spd);   // (the recon quad holds its height: the mouse only aims its camera)
  want.y += (k.Space ? 7 : 0) - (k.ControlLeft || k.ControlRight || k.KeyC ? 7 : 0);
  D.vel.lerp(want, Math.min(1, dt * 2.2));
}
// the view: from its nose, rolled into its turns
export function pilotCamera(cam) {
  const D = PILOT.D; if (!D) return;
  const look = new THREE.Vector3(Math.sin(PILOT.yaw) * Math.cos(PILOT.pitch), Math.sin(PILOT.pitch), Math.cos(PILOT.yaw) * Math.cos(PILOT.pitch));
  cam.position.copy(D.pos).addScaledVector(look, 0.32); cam.position.y += 0.05;
  cam.up.set(0, 1, 0); cam.lookAt(cam.position.clone().add(look));
  const side = new THREE.Vector3(Math.cos(PILOT.yaw), 0, -Math.sin(PILOT.yaw)).dot(D.vel) * 0.012; cam.rotateZ(Math.max(-0.5, Math.min(0.5, side)));
  cam.fov = 92; cam.near = 0.05; cam.updateProjectionMatrix();
}
function pilotUpdate(dt) {
  const D = PILOT.D; if (!D) return;
  const P = B.player();
  if (!P || !P.alive) { pilotBoom(null, null); return; }
  D.t += dt; PILOT.bat -= dt;
  for (const p of D.props) if (D.spinY) p.rotation.y += dt * 90; else p.rotation.z += dt * 90;
  D.snd.at(D.pos, 0, 1);
  const step = D.vel.length() * dt, dir = D.vel.clone().normalize();
  // (what it flies into: the ground, a wall, a tree, a man, the tank, the helicopter)
  const h = step > 0.001 ? B.cast(D.pos, dir, step + 0.35, P, D.t > 0.8) : {};   // (clear of your own hands and the men by you as it goes up)
  const T = ST.tank;
  const nearTank = T && T.alive && D.pos.distanceTo(T.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < 3.6;
  if (PILOT.recon) {
    // (the recon drone: no warhead; it looks, and what it hits, it's lost on)
    reconLook(D);
    // (straight up first, clear of the roofs and the trees, then off the way you look)
    if (D_climb > 0) { D_climb -= dt; D.vel.y = Math.max(D.vel.y, 9); D.vel.x *= 0.2; D.vel.z *= 0.2; }
    if (h.point || h.unit || h.target || D.pos.y < height(D.pos.x, D.pos.z) + 0.15) { B.toast("RECON DRONE DOWN"); FX.impact && h.point && FX.impact(h.point, h.normal, "dirt"); D.vel.set(0, -3, 0);
      ST.drones.push({ g: D.g, props: D.props, spinY: D.spinY, recon: true, friendly: true, pos: D.pos, vel: D.vel, alive: false, state: "fall", t: 0, snd: { stop() {}, at() {} }, target: null }); pilotEnd(); return; }
    D.pos.addScaledVector(D.vel, dt);
    D.g.rotation.set(0, Math.atan2(D.vel.x, D.vel.z), 0); D.g.rotateX(Math.min(0.5, Math.hypot(D.vel.x, D.vel.z) * 0.02));
    const far = D.pos.distanceTo(P.pos);
    if (PILOT.bat <= 0 || far > 900) { B.toast(PILOT.bat <= 0 ? "RECON DRONE · BATTERY FLAT" : "RECON DRONE · SIGNAL LOST"); D.vel.y = -2;
      ST.drones.push({ g: D.g, props: D.props, spinY: D.spinY, recon: true, friendly: true, pos: D.pos, vel: D.vel, alive: false, state: "fall", t: 0, snd: { stop() {}, at() {} }, target: null }); pilotEnd(); return; }
    hud(false, far); return;
  }
  if (nearTank || (h.target && h.target === T)) { pilotBoom(D.pos.clone(), T, dir); return; }
  if (h.point || h.unit || h.target) { pilotBoom(h.point ? h.point.clone() : D.pos.clone(), h.target || null, dir); return; }
  D.pos.addScaledVector(D.vel, dt);
  if (D.pos.y < height(D.pos.x, D.pos.z) + 0.15) { pilotBoom(D.pos.clone(), null, dir); return; }
  // (rolled and pitched with its speed, as a quad flies)
  D.g.rotation.set(0, Math.atan2(D.vel.x, D.vel.z), 0); D.g.rotateX(Math.min(0.9, Math.hypot(D.vel.x, D.vel.z) * 0.025));
  const far = D.pos.distanceTo(P.pos);
  if (PILOT.bat <= 0 || far > 700) { B.toast(PILOT.bat <= 0 ? "FPV · BATTERY FLAT" : "FPV · SIGNAL LOST"); D.lost = true; pilotEnd(); D.vel.y = -2;
    // (it falls where it was, and may go off when it lands)
    const fall = { g: D.g, props: D.props, spinY: D.spinY, recon: true, friendly: true, pos: D.pos, vel: D.vel, alive: false, state: "fall", t: 0, snd: { stop() {}, at() {} }, target: null };
    ST.drones.push(fall); return; }
  hud(false, far);
}
function pilotBoom(at, target, dir = null) {
  const D = PILOT.D; if (!D) return;
  const p = at || D.pos.clone();
  PILOT.last = { at: p.toArray().map(v => +v.toFixed(1)), target: target ? target.name : null, dir: dir && dir.toArray().map(v => +v.toFixed(2)) };
  B.scene.remove(D.g); pilotEnd();
  if (target && target === ST.tank) {
    // (the top: the roof and the engine deck, thinnest there; anything else only hurts it)
    const top = dir && dir.y < -0.35;
    ST.tank.hp -= top ? 120 : 60; explode(p, 5.5, 165, B.player(), 0.9);
    if (ST.tank.hp <= 0) killTank(ST.tank); else B.toast(top ? "HIT! THE TANK'S STILL MOVING" : "HIT ON THE SIDE · COME IN FROM ABOVE");
    return;
  }
  if (target && target.onHit) target.onHit(target.air && !target.recon ? 600 : 50, B.player());
  // (on men: a fragmentation charge — a section in the open, or crouched behind a wall, goes down together)
  explode(p, 9, 240, B.player(), 0.9, true);
}
// co-op: the drone you're flying, as the others are told of it; and another player's drone drawn here (coop.js)
export function myDrone() { const D = PILOT.D; return D && !D.lost ? { p: D.pos, q: D.g.quaternion, recon: !!PILOT.recon } : null; }
// co-op: the enemy's armour and aircraft as they are on the host's screen, for his guests' — the tank (hull, turret,
// gun, whether it's burning), each helicopter and each drone: [kind, id, x, y, z, then its own]
let TNID = 0; const tn = o => o.nid || (o.nid = ++TNID); const r2 = v => Math.round(v * 100) / 100;
export function threatList() {
  const out = [];
  for (const T of [ST.tank, ...(ST.oldT || [])]) { if (!T || !T.g || out.some(o => o[1] === tn(T))) continue;
    out.push(["T", tn(T), r2(T.pos.x), r2(T.pos.y), r2(T.pos.z), r2(T.g.rotation.y), r2(T.g.rotation.x), r2(T.tur ? T.tur.rotation.y : 0), r2(T.mant ? T.mant.rotation.x : 0), T.alive ? 1 : 0]); }
  for (const H of [ST.heli, ...(ST.oldH || [])]) { if (!H || !H.g || H.state === "gone" || out.some(o => o[1] === tn(H))) continue; const q = H.g.quaternion;
    out.push(["H", tn(H), r2(H.pos.x), r2(H.pos.y), r2(H.pos.z), r2(q.x), r2(q.y), r2(q.z), r2(q.w), H.alive ? 1 : 0]); }
  for (const D of ST.drones || []) { if (D.friendly || !D.alive || !D.g) continue; const q = D.g.quaternion;
    out.push(["D", tn(D), r2(D.pos.x), r2(D.pos.y), r2(D.pos.z), r2(q.x), r2(q.y), r2(q.z), r2(q.w), D.recon ? 1 : 0]); }
  return out;
}
// (a guest's stand-in for one: the same model, its engine heard)
export function threatProxy(kind, recon) {
  if (kind === "D") return droneProxy(recon);
  const m = kind === "T" ? (V.tank(FRONT.enemy.flag) || tankModel()) : heliRig(); B.scene.add(m.g);
  return { ...m, snd: FX.engineLoop(kind === "T" ? "tank" : "heli"), gone() { this.snd.stop(); B.scene.remove(m.g); } };
}
export function droneProxy(recon) {
  const m = (!recon && V.fpv()) || droneModel(recon); B.scene.add(m.g);
  return { ...m, recon, snd: FX.engineLoop("drone"), spin(dt) { for (const p of m.props) if (m.spinY) p.rotation.y += dt * 90; else p.rotation.z += dt * 90; },
    gone() { this.snd.stop(); B.scene.remove(m.g); } };
}
function pilotEnd() {
  const D = PILOT.D; if (!D) return;
  D.snd.stop(); PILOT.D = null; PILOT.recon = false; hud(false, 0, true);
}
// its picture: the camera's grain, the crosshair, the battery and the range; snow as the signal fades
function hud(open, far = 0, close = false) {
  if (!PILOT.el) {
    const e = document.createElement("div"); e.id = "fpv";
    e.innerHTML = `<div class="grain"></div><div class="x"></div><div class="tl">FPV · <b data-bat></b></div><div class="tr"><b data-rng></b></div><div class="bl">MOUSE STEER · W/S SPEED · SPACE/CTRL UP/DOWN · U DETONATE</div>`;
    document.body.appendChild(e); PILOT.el = e;
  }
  const e = PILOT.el;
  document.body.classList.toggle("flying", !close);
  if (close) { e.classList.remove("on"); return; }
  e.classList.add("on");
  e.querySelector("[data-bat]").textContent = `BATTERY ${Math.max(0, Math.ceil(PILOT.bat))}s`;
  e.querySelector(".tl").firstChild.textContent = PILOT.recon ? "RECON · " : "FPV · ";
  e.querySelector(".bl").textContent = PILOT.recon ? `MOUSE STEER · W/S SPEED · SPACE/CTRL UP/DOWN · N LAND · ${PILOT.D ? PILOT.D.seen : 0} SPOTTED` : "MOUSE STEER · W/S SPEED · SPACE/CTRL UP/DOWN · U DETONATE";
  const D = PILOT.D; if (!D) return;
  e.querySelector("[data-rng]").textContent = `${Math.round(far)} m · ${Math.round(D.vel.length() * 3.6)} km/h · ALT ${Math.round(D.pos.y - height(D.pos.x, D.pos.z))} m`;
  e.querySelector(".grain").style.opacity = (0.12 + Math.max(0, far - 350) / 350 * 0.7 + (PILOT.bat < 10 ? 0.2 : 0)).toFixed(2);
}

// ---------------------------------------------------------------------------------------------------- the helicopter
// a Mi-24-pattern gunship: the long fuselage with its stepped tandem canopies, the stub wings and their rocket pods, the
// chin gun, the five-bladed rotor over the engine hump, the tail boom and its rotor
function heliModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const skin = new THREE.MeshStandardMaterial({ color: 0x5b5f48, roughness: 0.7, metalness: 0.2 }), dark = new THREE.MeshStandardMaterial({ color: 0x25262a, roughness: 0.6 }),
    glass = new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.08, metalness: 0.7, transparent: true, opacity: 0.85 });
  const f = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 7, 8, 16), skin); f.rotation.x = Math.PI / 2; f.scale.set(1, 1, 1.35); body.add(f);
  // (the two canopies, the gunner's in front and low, the pilot's behind him and higher)
  const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), glass); c1.position.set(0, 0.55, 4.1); c1.scale.set(1, 0.9, 1.3); body.add(c1);
  const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), glass); c2.position.set(0, 1.0, 2.6); c2.scale.set(1, 0.9, 1.3); body.add(c2);
  box(1.7, 1.0, 3.6, skin, 0, 1.4, 0.2, body);                                      // the engine hump
  for (const s of [-1, 1]) { const ex = cyl(0.32, 0.38, 1.2, dark, s * 0.95, 1.5, -1.0, body, 12); ex.rotation.x = Math.PI / 2; }
  cyl(0.12, 0.12, 0.7, dark, 0, -0.95, 4.4, body, 8).rotation.x = Math.PI / 2;      // the chin gun
  // stub wings, drooped, a rocket pod under each and a rail at the tip
  for (const s of [-1, 1]) { const w = box(3.3, 0.12, 1.2, skin, s * 2.2, -0.1, 0.5, body); w.rotation.z = s * 0.2;
    const pod = cyl(0.3, 0.3, 1.6, dark, s * 2.3, -0.65, 0.6, body, 12); pod.rotation.x = Math.PI / 2;
    const tip = cyl(0.12, 0.12, 1.3, dark, s * 3.7, -0.65, 0.5, body, 8); tip.rotation.x = Math.PI / 2; }
  // tail boom, fin, tail rotor
  const boom = cyl(0.55, 0.3, 7.5, skin, 0, 0.9, -7.2, body, 12); boom.rotation.x = Math.PI / 2;
  const fin = box(0.15, 2.4, 1.4, skin, 0, 2.0, -10.6, body); fin.rotation.x = -0.35;
  const tr = new THREE.Group(); tr.position.set(0.25, 2.5, -10.9); body.add(tr);
  for (let i = 0; i < 3; i++) { const b = box(0.06, 1.7, 0.22, dark, 0, 0, 0, tr); b.rotation.x = i * Math.PI / 3 * 2; }
  // the main rotor: five long blades round the hub, and the blur of them turning
  const rot = new THREE.Group(); rot.position.set(0, 2.4, 0.4); body.add(rot);
  cyl(0.4, 0.5, 0.5, dark, 0, -0.1, 0, rot, 12);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 8.6), dark); b.geometry.translate(0, 0, 4.3); b.rotation.y = i * Math.PI * 2 / 5; rot.add(b); }
  const blur = new THREE.Mesh(new THREE.CircleGeometry(8.6, 40), new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); blur.rotation.x = -Math.PI / 2; rot.add(blur);
  const pods = [new THREE.Object3D(), new THREE.Object3D()]; pods[0].position.set(-2.3, -0.65, 1.5); pods[1].position.set(2.3, -0.65, 1.5); pods.forEach(p => body.add(p));
  const gun = new THREE.Object3D(); gun.position.set(0, -0.95, 4.8); body.add(gun);
  g.traverse(o => { if (o.isMesh && o !== blur) o.castShadow = true; });
  return { g, body, rot, tr, pods, gun };
}
// the helicopter: the Mi-8 model if it loaded (rotors cut out to turn), else the one built above. Both put in a
// body group, so it banks and pitches inside its heading
function heliRig() {
  const v = V.heli();
  if (!v) { const m = heliModel(); return { g: m.g, body: m.body, rot: m.rot, tr: m.tr, tailAxis: new THREE.Vector3(1, 0, 0), gear: 1.3,
    doors: [new THREE.Vector3(-1.2, -0.6, 1.0), new THREE.Vector3(1.2, -0.6, 1.0)],
    guns: [{ p: new THREE.Vector3(-1.2, 0.2, 2.2), face: new THREE.Vector3(-1, 0, 0) }, { p: new THREE.Vector3(1.2, 0.2, 2.2), face: new THREE.Vector3(1, 0, 0) }] }; }
  const g = new THREE.Group(); g.add(v.g);
  return { g, body: v.g, rot: v.rotor, tr: v.tail, tailAxis: v.tailAxis, gear: 0,
    // (the Mi-8: the sliding door forward on the left, the clamshell doors at the back; a machine gun out of each side)
    doors: [new THREE.Vector3(1.9, 0.1, 3.0), new THREE.Vector3(0, 0.1, -6.6)],
    guns: [{ p: new THREE.Vector3(2.3, 2.0, 2.4), face: new THREE.Vector3(1, 0, 0.2) }, { p: new THREE.Vector3(-2.3, 2.0, 2.4), face: new THREE.Vector3(-1, 0, 0.2) }] };
}
// a landing zone: open, flat ground short of the squad, on the side it comes from (no house, tree or wall under the
// rotor), well inside the map
function landingZone(from, c) {
  const base = Math.atan2(from.x - c.x, from.z - c.z); let best = null, bs = 1e9;
  for (let i = 0; i < 40; i++) {
    const a = base + (R() - 0.5) * 1.6, d = 150 + R() * 110, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    if (Math.abs(x) > 300 || Math.abs(z) > 300 || (WATER && Math.abs(z - WATER.z) < WATER.w + 12)) continue;
    const y0 = height(x, z); let lo = y0, hi = y0, blocked = 0;
    for (let k = 0; k < 8; k++) { const q = k / 8 * Math.PI * 2, px = x + Math.cos(q) * 9, pz = z + Math.sin(q) * 9, y = height(px, pz); lo = Math.min(lo, y); hi = Math.max(hi, y);
      const h = B.cast(new THREE.Vector3(px, y + 30, pz), new THREE.Vector3(0, -1, 0), 32, null, false); if (h.point && h.point.y > y + 0.6) blocked++; }
    const h0 = B.cast(new THREE.Vector3(x, y0 + 30, z), new THREE.Vector3(0, -1, 0), 32, null, false); if (h0.point && h0.point.y > y0 + 0.6) blocked += 3;
    const score = (hi - lo) * 3 + blocked * 10 + Math.abs(d - 200) * 0.02;
    if (score < bs) { bs = score; best = new THREE.Vector3(x, y0, z); }
  }
  return best || new THREE.Vector3(c.x, height(c.x, c.z + 200), c.z + 200);
}
function heli() {
  const m = heliRig(), P = B.player(), a = (R() - 0.5) * 1.4;
  m.g.position.set(P.pos.x + Math.sin(a) * 1400, 90, P.pos.z + Math.cos(a) * 1400); B.scene.add(m.g);
  const H = { ...m, pos: m.g.position, r: 4.2, alive: true, air: true, armour: false, hp: 900, vel: new THREE.Vector3(), yaw: a + Math.PI, state: "in", lz: null, t: 0,
    troops: Math.min(8, 6 + (B.ORDER.diff || 0)), out: 0, gunsT: [0, 0], gunsN: [0, 0],
    snd: FX.engineLoop("heli"), team: "red", name: "HELICOPTER", get chest() { return this.pos; }, speed: 50, crouch: false, smoke: 0 };
  H.lz = landingZone(H.pos, P.pos);
  H.onHit = (dmg, by) => { if (!H.alive) return; H.hp -= dmg; if (H.hp < 450 && !H.hurt) { H.hurt = true; B.toast("WE'RE HIT! SHE'S SMOKING"); } if (H.hp <= 0) downHeli(H, by); };
  TARGETS.push(H);
  return H;
}
function downHeli(H, by) {
  H.alive = false; H.state = "fall"; B.toast(H.out < H.troops && H.out > 0 ? "THE HELICOPTER IS GOING DOWN · MEN STILL ABOARD" : "THE HELICOPTER IS GOING DOWN");
  if (by && (by.isPlayer || by.team === "blue")) B.earn(1500, "HELICOPTER DOWN");
}
const world = (H, v) => v.clone().applyMatrix4(H.body.matrixWorld);
// the door gunners: a machine gun in each window, bursts at the nearest man of the squad either of them can see
function doorGuns(H, dt) {
  H.body.updateMatrixWorld(true);
  for (let i = 0; i < 2; i++) {
    H.gunsT[i] -= dt; if (H.gunsT[i] > 0) continue;
    const from = world(H, H.guns[i].p), side = H.guns[i].face.clone().normalize().transformDirection(H.body.matrixWorld);
    let tg = null, bd = 330;
    for (const u of B.units) { if (!u.alive || u.team !== "blue") continue; const to = u.chest.sub(from), d = to.length(); if (d > bd) continue;
      if (to.clone().normalize().dot(side) < 0.1) continue;                      // (each gun fires out of its own door)
      const h = B.cast(from.clone().addScaledVector(to.clone().normalize(), 1.5), to.clone().normalize(), d - 1.5, null, false); if (h.point && h.t < d - 2) continue; tg = u; bd = d; }
    if (!tg) { H.gunsT[i] = 0.5; continue; }
    if (H.gunsN[i] <= 0) H.gunsN[i] = 8 + Math.floor(R() * 8);
    mg(from, tg.chest, H.state === "land" ? 0.022 : 0.04, H, 26);
    H.gunsT[i] = --H.gunsN[i] <= 0 ? 1.2 + R() * 1.4 : 0.085;
  }
}
function heliUpdate(H, dt) {
  H.t += dt;
  H.rot.rotation.y += dt * (H.state === "land" ? 22 : 27); H.tr.rotateOnAxis(H.tailAxis, dt * 90);
  if (H.state === "gone") return;
  H.snd.at(H.pos, 0, H.state === "flare" || H.state === "lift" ? 0.3 : 0);
  if (H.hurt || H.state === "fall") { H.smoke -= dt; if (H.smoke <= 0) { H.smoke = 0.12; FX.column(world(H, new THREE.Vector3(0, 3.2, -1.5)), 0.35, 5, 0x2a2826); } }
  if (H.state === "fall") {
    // (spinning down, the tail rotor gone)
    H.yaw += dt * 3.2; H.vel.y -= 9.8 * dt * 0.7; H.vel.x *= 1 - dt * 0.3; H.vel.z *= 1 - dt * 0.3; H.pos.addScaledVector(H.vel, dt);
    H.g.rotation.set(0, H.yaw, 0); H.body.rotation.z = Math.sin(H.yaw) * 0.25;
    const gy = height(H.pos.x, H.pos.z) + H.gear;
    // (off the map's edge it's gone from sight: no wreck over nothing)
    if (H.pos.y < gy + 0.2 && (Math.abs(H.pos.x) > 560 || Math.abs(H.pos.z) > 560)) { H.state = "gone"; H.snd.stop(); B.scene.remove(H.g); FX.boomSound(H.pos, 2.4); return; }
    if (H.pos.y < gy + 0.2) { H.state = "gone"; H.snd.stop(); H.pos.y = gy; H.body.rotation.z = 0.5; H.rot.visible = false;
      explode(H.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 12, 140, B.player(), 2.4); ST.wrecks.push({ p: H.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), t: 0, burn: 150, k: 1.4 });
      H.g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color && o.material.color.multiplyScalar(0.3); } }); }
    return;
  }
  const c = B.player().pos, lz = H.lz, toLz = lz.clone().sub(H.pos).setY(0), dLz = toLz.length();
  if (H.state === "in" && H.pos.distanceTo(c) < 900) B.meet("heli");
  let goal = lz, alt = 60, spd = 55, face = null;
  if (H.state === "in") { if (dLz < 160) { H.state = "flare"; B.toast("HELICOPTER! THEY'RE LANDING TROOPS"); } }
  if (H.state === "flare") {
    // (slowing and settling: nose up, the last of its speed bled off over the zone)
    spd = Math.max(0, Math.min(40, dLz * 0.32)); alt = lz.y + H.gear + Math.max(0, (dLz - 8) * 0.28);
    if (dLz < 3 && H.pos.y < lz.y + H.gear + 0.8) { H.state = "land"; H.t = 0; H.vel.set(0, 0, 0); }
  } else if (H.state === "land") {
    // on the ground: the men out of both doors, one after another, and off at a run toward the squad
    spd = 0; alt = lz.y + H.gear;
    if (H.out < H.troops && H.t > 1.2 + H.out * 0.55) {
      H.body.updateMatrixWorld(true); const door = world(H, H.doors[H.out % 2]); door.y = height(door.x, door.z);
      const u = B.spawnRed(door, Math.atan2(c.x - door.x, c.z - door.z)); u.ai.alert = 30; u.ai.heard = c.clone(); u.ai.flank = H.out % 3 === 0; u.ai.react = 0.6; u.ai.push = true; u.ai.goalT = 0.5 + H.out * 0.3;
      H.out++; }
    if (H.out >= H.troops && H.t > 1.2 + H.troops * 0.55 + 2.5) { H.state = "lift"; H.t = 0; }
  } else if (H.state === "lift") {
    // (straight up, then nose down and away the way it came)
    alt = lz.y + 70; spd = H.t < 4 ? 0 : 60; goal = H.pos.clone().add(new THREE.Vector3(Math.sin(H.yaw), 0, Math.cos(H.yaw)).multiplyScalar(100));
    if (H.t > 4 && !H.away) { H.away = true; const back = H.pos.clone().sub(c).setY(0).normalize(); H.leaveTo = H.pos.clone().addScaledVector(back, 2000); }
    if (H.leaveTo) goal = H.leaveTo;
    if (H.t > 12) H.state = "leave";
  } else if (H.state === "leave") { goal = H.leaveTo; spd = 70; alt = 110;
    if (H.pos.distanceTo(c) > 1600) { H.state = "gone"; H.snd.stop(); B.scene.remove(H.g); H.alive = false; return; } }
  if (H.state !== "in" || H.pos.distanceTo(c) < 380) doorGuns(H, dt);
  // flying: turned toward its goal (on the ground, held still), speed and height eased in
  const to = goal.clone().sub(H.pos).setY(0);
  let turn = 0;
  if (H.state !== "land" && !(H.state === "lift" && H.t < 4) && to.length() > 2) { const want = Math.atan2(to.x, to.z); let dy = want - H.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    turn = Math.sign(dy) * Math.min(Math.abs(dy), dt * (H.state === "flare" ? 0.35 : 0.55)); H.yaw += turn; }
  const fwd = new THREE.Vector3(Math.sin(H.yaw), 0, Math.cos(H.yaw)), ground = height(H.pos.x, H.pos.z) + H.gear;
  const flat = H.state === "flare" ? toLz.clone().normalize().multiplyScalar(spd) : fwd.multiplyScalar(spd);
  const vy = (Math.max(alt, H.state === "flare" || H.state === "land" ? ground : ground + 25) - H.pos.y) * (H.state === "flare" ? 0.9 : 0.6);
  H.vel.x += (flat.x - H.vel.x) * Math.min(1, dt * 0.9); H.vel.z += (flat.z - H.vel.z) * Math.min(1, dt * 0.9); H.vel.y = Math.max(-9, Math.min(7, vy));
  H.pos.addScaledVector(H.vel, dt); if (H.pos.y < ground) H.pos.y = ground;
  // (banked into the turn; nose down when it's fast, nose up as it flares)
  const sp = Math.hypot(H.vel.x, H.vel.z);
  H.g.rotation.set(0, H.yaw, 0); H.body.rotation.z = H.state === "land" ? 0 : -turn / dt * 0.5;
  H.body.rotation.x = H.state === "land" ? 0 : H.state === "flare" ? -0.16 * Math.min(1, dLz / 60) : Math.min(0.14, sp * 0.0025);
}
// the RPG's rocket: off the launcher at 115 m/s on its booster, the sustainer burning and smoking behind it, the fins
// spinning it; a little drop over a long way. What it hits gets the warhead: 85 mm shaped charge (a tank's side goes,
// its front only hurt), the blast round about. Past 920 m it sets itself off, as the PG-7V does.
const ROCKETS = [];
let rocketGeo = null;
const rocketMat = new THREE.MeshStandardMaterial({ color: 0x3f4632, roughness: 0.6, metalness: 0.2 });
export function launchRocket(at, dir, by) {
  // (the shape: the launcher's own rocket if it has one, centred; else a cone and a tube)
  if (!rocketGeo) {
    const src = by && by.op && by.op.mag;
    if (src) { rocketGeo = src.geometry.clone(); rocketGeo.computeBoundingBox(); const c = rocketGeo.boundingBox.getCenter(new THREE.Vector3()); rocketGeo.translate(-c.x, -c.y, -c.z); }
    else { rocketGeo = new THREE.CylinderGeometry(0.02, 0.042, 0.95, 10); rocketGeo.rotateX(Math.PI / 2); }
  }
  const g = new THREE.Mesh(rocketGeo, by && by.op && by.op.mag ? by.op.mag.material : rocketMat); g.castShadow = true;
  g.position.copy(at).addScaledVector(dir, 0.5); B.scene.add(g);
  const r = { g, v: dir.clone().multiplyScalar(115), by, t: 0, puff: 0, d: 0, snd: null };   // (its roar is in the launch recording)
  ROCKETS.push(r); aimRocket(r);
}
function aimRocket(r) { r.g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), r.v.clone().normalize()); }
function rocketUpdate(dt) {
  for (let i = ROCKETS.length - 1; i >= 0; i--) { const r = ROCKETS[i]; r.t += dt;
    r.v.y -= 2.2 * dt;
    const step = r.v.length() * dt, dir = r.v.clone().normalize(), h = B.cast(r.g.position, dir, step + 0.3, r.by, true);
    r.puff -= dt; if (r.puff <= 0) { r.puff = 0.016; FX.column(r.g.position.clone().addScaledVector(dir, -0.6), 0.16, 3, 0xd6d2c8); }
    r.d += step;
    if (h.point || h.target || r.d > 920 || r.g.position.y < height(r.g.position.x, r.g.position.z)) {
      const p = h.point ? h.point.clone() : r.g.position.clone(); B.scene.remove(r.g); ROCKETS.splice(i, 1); if (r.snd) r.snd.stop();
      if (h.target && h.target === ST.tank && ST.tank.alive) {
        // (the hull's side and rear, or the turret's roof: through; the glacis and the turret's face: it shrugs it off, nearly)
        const T = ST.tank, fwd = new THREE.Vector3(Math.sin(T.g.rotation.y), 0, Math.cos(T.g.rotation.y)), front = -dir.dot(fwd) > 0.82;
        T.hp -= front ? 55 : 120; explode(p, 4, 160, r.by, 1.1);
        if (T.hp <= 0) killTank(T); else B.toast(front ? "HIT ON ITS FRONT. TAKE IT IN THE SIDE" : "HIT! THE TANK'S STILL MOVING");
      } else if (h.target && h.target.rocket) { h.target.rocket(dir, r.by); explode(p, 6, 190, r.by, 1.15);
      } else { if (h.target && h.target.onHit) h.target.onHit(h.target.air ? 600 : 120, r.by, p); explode(p, 6, 190, r.by, 1.15); }
      continue;
    }
    r.g.position.addScaledVector(r.v, dt); r.g.rotateOnAxis(new THREE.Vector3(0, 0, 1), dt * 12); aimRocket(r);
    if (r.snd) r.snd.at(r.g.position, 0, 0.6);
  }
}
function projUpdate(dt) {
  rocketUpdate(dt);
  for (let i = ST.proj.length - 1; i >= 0; i--) { const p = ST.proj[i]; p.t += dt;
    const step = p.v.length() * dt, dir = p.v.clone().normalize(), h = B.cast(p.g.position, dir, step, null, true);
    p.puff -= dt; if (p.puff <= 0) { p.puff = 0.03; FX.column(p.g.position.clone(), 0.12, 2.5, 0xaaa69e); }
    if (h.point || p.t > 4) { B.scene.remove(p.g); ST.proj.splice(i, 1); if (h.point) explode(h.point, 7, 130, p.by, 0.9); continue; }
    p.g.position.addScaledVector(p.v, dt);
  }
}

// ---------------------------------------------------------------------------------------------------- the squad's drones
// Bought for each man in the barracks (campaign buyManDrone), carried in his kit, and flown by him as he sees fit: a
// recon quad sent up over the fight once it starts, to find them (each hostile under it marked on the map, as yours
// does); an FPV into armour, or into a man he can see and can't reach with his rifle, well clear of his own side.
// K sends the next man's FPV at what you're looking at (or his recon quad, if FPVs are all gone). One drone in the air
// for the squad at a time; a recon quad that comes back lands in his kit again.
const SQ = { list: [], next: 12, lastAsk: 0 };
const kitOf = u => (u.man && u.man.drones) || null;
const flyers = kind => B.units.filter(u => u.alive && u.man && !u.aboard && kitOf(u) && kitOf(u)[kind] > 0);
export const squadDronesUp = () => SQ.list.filter(D => D.alive).length;
export const squadDroneCount = () => { let f = 0, r = 0; for (const u of B ? B.units : []) { const k = u.alive && kitOf(u); if (k) { f += k.fpv || 0; r += k.recon || 0; } } return { fpv: f, recon: r }; };
function launchSquad(u, kind, target, at) {
  const k = kitOf(u); if (!k || !(k[kind] > 0)) return null;
  k[kind]--; C.save(); B.S.drones = (B.S.drones || 0) + (C.PRICE[kind] || 0);
  const recon = kind === "recon", { g, props, spinY } = (!recon && V.fpv()) || droneModel(recon);
  g.position.copy(u.pos); g.position.y = Math.max(u.pos.y, height(u.pos.x, u.pos.z)) + 1.4; B.scene.add(g);
  const D = { g, props, spinY, recon, man: u, pos: g.position, vel: new THREE.Vector3(0, 4, 0), alive: true, state: "up", t: 0, target, at: at ? at.clone() : null,
    bat: recon ? 100 : 60, snd: FX.engineLoop("drone"), seen: 0, spotT: 0 };
  SQ.list.push(D); FX.radioSound();
  B.toast(recon ? `${u.name} · RECON DRONE UP` : `${u.name} · FPV UP · ${target && target.top ? "GOING FOR THE ARMOUR" : "GOING IN"}`);
  return D;
}
// K: your order to the squad: the next FPV at where you look; none left, a recon quad over it
export function orderSquadDrone() {
  const P = B.player(); if (!P || !P.alive) return;
  if (squadDronesUp()) { B.toast("THE SQUAD ALREADY HAS A DRONE UP"); return; }
  const cam = B.camera, dir = cam.getWorldDirection(new THREE.Vector3()), h = B.cast(cam.position.clone(), dir, 400, P, false);
  const at = h.point ? h.point.clone() : cam.position.clone().addScaledVector(dir, 250);
  // (a man near where you're looking: him; armour there: it)
  let target = null, best = 14;
  if (ST.tank && ST.tank.alive && ST.tank.pos.distanceTo(at) < 25) target = ST.tank;
  else for (const r of B.units) if (r.alive && r.team === "red") { const d = r.pos.distanceTo(at); if (d < best) { best = d; target = r; } }
  if (B.units.some(u => u.alive && u.team === "blue" && u.pos.distanceTo(at) < 9)) { B.toast("THAT'S TOO CLOSE TO OUR OWN. PICK A SPOT FURTHER OFF"); return; }
  const f = flyers("fpv").sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0];
  if (f) { launchSquad(f, "fpv", target, at); return; }
  const r = flyers("recon")[0];
  if (r) { launchSquad(r, "recon", null, at); return; }
  B.toast("NOBODY IN THE SQUAD HAS A DRONE. YOU CAN BUY THEM IN SQUAD");
}
// the men's own judgement, every couple of seconds
function squadThink() {
  if (squadDronesUp() || PILOT.D) return;
  const reds = B.units.filter(r => r.alive && r.team === "red");
  // (armour: an FPV into it, whatever else is going on)
  if (ST.tank && ST.tank.alive && ST.tank.aim) { const f = flyers("fpv")[0]; if (f) return void launchSquad(f, "fpv", ST.tank, null); }
  if (!B.S.alarm || !reds.length) return;
  // (a recon quad up once the shooting has started, while nothing is up)
  if (!SQ.reconDone && flyers("recon").length) { SQ.reconDone = true; const near = reds.slice().sort((a, b) => a.pos.distanceTo(B.player().pos) - b.pos.distanceTo(B.player().pos))[0];
    return void launchSquad(flyers("recon")[0], "recon", null, near.pos); }
  // (an FPV into a man he can see, too far for his rifle to settle it: 60–260 m, and nobody of ours within 15 m of him)
  for (const u of flyers("fpv")) for (const r of reds) { const d = r.pos.distanceTo(u.pos);
    if (d < 60 || d > 260 || r.aboard || B.units.some(b => b.alive && b.team === "blue" && b.pos.distanceTo(r.pos) < 15)) continue;
    if (B.visible && B.visible(u, r)) return void launchSquad(u, "fpv", r, null); }
}
function squadDrones(dt) {
  SQ.next -= dt; if (SQ.next <= 0) { SQ.next = 2.5; if (B.S.time > 10 && !B.S.over) squadThink(); }
  for (let i = SQ.list.length - 1; i >= 0; i--) {
    const D = SQ.list[i]; D.t += dt;
    for (const p of D.props) if (D.spinY) p.rotation.y += dt * 80; else p.rotation.z += dt * 80;
    if (D.state === "gone") { SQ.list.splice(i, 1); continue; }
    if (D.state === "fall") { D.vel.y -= 9.8 * dt; D.pos.addScaledVector(D.vel, dt); D.g.rotation.x += dt * 4;
      if (D.pos.y < height(D.pos.x, D.pos.z) + 0.05) { D.state = "gone"; D.snd.stop(); } continue; }
    D.snd.at(D.pos, 0, D.recon ? 0.35 : 0.8); D.bat -= dt;
    const gy = height(D.pos.x, D.pos.z);
    if (D.recon) {
      // up, then a slow circle 45 m over where it was sent, marking every hostile under it; then home, and into his kit
      const home = D.man.alive ? D.man.pos : null;
      let want;
      if (D.bat > 0 || !home) { const c = D.at || B.player().pos, a = D.t * 0.14;
        want = new THREE.Vector3(c.x + Math.cos(a) * 30, height(c.x, c.z) + 45, c.z + Math.sin(a) * 30).sub(D.pos).clampLength(0, 11);
        D.spotT -= dt; if (D.spotT <= 0) { D.spotT = 0.6; for (const r of B.units) if (r.alive && r.team === "red" && Math.hypot(r.pos.x - D.pos.x, r.pos.z - D.pos.z) < 75) { if (!r.sqSpotted) { r.sqSpotted = true; D.seen++; } B.spot && B.spot(r, "drone"); } }
        if (D.bat < -30) { D.alive = false; D.state = "fall"; D.vel.set(0, 0, 0); B.toast(`${D.man.name}'S RECON DRONE RAN OUT OF BATTERY`); continue; } }
      else { const to = home.clone().setY(height(home.x, home.z) + 1.2).sub(D.pos); want = to.clone().clampLength(0, 10);
        if (to.length() < 1.5) { D.alive = false; D.state = "gone"; D.snd.stop(); B.scene.remove(D.g); kitOf(D.man).recon++; C.save(); B.S.drones = Math.max(0, (B.S.drones || 0) - (C.PRICE.recon || 0));
          B.toast(`${D.man.name}'S DRONE IS BACK DOWN. IT SPOTTED ${D.seen}`); continue; } }
      D.vel.lerp(want, Math.min(1, dt * 1.2)); D.pos.addScaledVector(D.vel, dt); D.g.rotation.y = Math.atan2(D.vel.x, D.vel.z);
      continue;
    }
    // an FPV: up to 20 m, across, then the dive; the target gone, onto where it was going; battery out, down it comes
    const T = D.target && (D.target.alive !== false) ? D.target : null;
    const aim = T ? (T.top ? T.top() : T.chest || T.pos) : D.at;
    if (!aim || D.bat <= 0) { D.alive = false; D.state = "fall"; continue; }
    const to = aim.clone().sub(D.pos), flat = Math.hypot(to.x, to.z);
    if (D.state === "up") { if (D.pos.y > gy + 12 || D.t > 3) D.state = "in"; }
    if (D.state === "in" && flat < 40) D.state = "dive";
    let want;
    if (D.state === "up") want = new THREE.Vector3(0, 7, 0);
    else if (D.state === "in") { want = to.clone().setY(0).normalize().multiplyScalar(26); want.y = (gy + 20 - D.pos.y) * 1.5; }
    else want = to.clone().normalize().multiplyScalar(30);
    D.vel.lerp(want, Math.min(1, dt * 2.5)); D.pos.addScaledVector(D.vel, dt);
    D.g.rotation.set(0, Math.atan2(D.vel.x, D.vel.z), 0); D.g.rotateX(Math.min(0.8, D.vel.length() * 0.025));
    if (to.length() < 1.3 || (D.state === "dive" && D.pos.y < gy + 0.2)) {
      D.alive = false; D.state = "gone"; D.snd.stop(); B.scene.remove(D.g);
      if (T && T.strike) T.strike(D.pos.clone()); else explode(D.pos.clone(), 5.5, 165, D.man, 0.8);
    }
  }
}
// co-op: the squad's drones in the air, as the guests are told of them (coop.js), by the man who flies each
export const squadDroneList = () => SQ.list.filter(D => D.alive).map(D => ({ owner: D.man, p: D.pos, q: D.g.quaternion, recon: D.recon }));
