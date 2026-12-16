// PEACEKEEPER — the doors, the gates and the glass.
//   Every house's door hangs shut in its frame, and the little gate in the fence across its front yard; F opens and
//   shuts them (and the gates and the doors of every house: the soldiers open them as they come to them). Some doors
//   are locked: F tries the handle, then picks the lock (the pins, one at a time, set as each is at the shear line),
//   or G kicks it in — which doesn't always take, and is heard. A blast blows them open.
//   Every window's glass breaks when a round goes through it or a blast is near, and falls in pieces.
// world.js builds them (addDoor, addPane: in the house's frame), finish() makes each kind one instanced mesh; battle.js
// steps them (update), asks them (use, kick, prompt, shot) and lets the AI through (aiNear); threats.js's explode()
// calls blast(). In co-op the host's doors and glass are sent with the mission's state (state, apply).
import * as THREE from "three";
import * as FX from "./fx.js";
import { mergeGeometries } from "../../lib/utils/BufferGeometryUtils.js";
import { height } from "./world.js";

export const DOORS = [], PANES = [];
const UP = new THREE.Vector3(0, 1, 0), R = Math.random, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
let B = null;
export function init(ctx) { B = ctx; }

// ---------------------------------------------------------------------------------------------------- the things
// o: { kind: "door" | "gate", x, y, z (the hinge at the floor), ry (the house's turn: the leaf runs along its +x shut,
//   and swings in toward its -z), w, h, max (how far it swings), mat, style, locked, pins, c: [x, z] the doorway's middle,
//   block (stops bullets and sight when shut) }
export function addDoor(o) {
  const d = { ...o, i: DOORS.length, ang: 0, want: 0, broken: false, known: false, kicks: 0, c: new THREE.Vector3(o.c[0], o.y, o.c[1]) };
  // (shut, a box across the doorway for whoever would walk through it — nav.js leaves it out: soldiers route through
  //  doors and open them on the way)
  const cx = o.c[0], cz = o.c[1], along = Math.abs(Math.cos(o.ry)) > 0.5, ex = along ? o.w / 2 : 0.09, ez = along ? 0.09 : o.w / 2;
  d.y0 = o.y - 0.2; d.y1 = o.y + o.h;
  d.box = { min: new THREE.Vector3(cx - ex, d.y0, cz - ez), max: new THREE.Vector3(cx + ex, d.y1, cz + ez), kind: "wood", door: true };
  o.collide.push(d.box); if (o.block) { d.bbox = { min: d.box.min.clone(), max: d.box.max.clone(), kind: "wood", door: true }; o.blockList.push(d.bbox); }
  DOORS.push(d); return d;
}
export function addPane(world, w, h, mat, broken) {
  const p = { i: PANES.length, m: world.clone(), w, h, mat, broken: !!broken, c: new THREE.Vector3().setFromMatrixPosition(world),
    n: new THREE.Vector3(0, 0, 1).transformDirection(world), u: new THREE.Vector3(1, 0, 0).transformDirection(world) };
  PANES.push(p); return p;
}
// the leaves: a plank door, a picket gate, a sheet-metal gate — each its own geometry, hinged at x = 0, standing on y = 0
function leafGeo(style, w, h, metal = false) {
  if (style === "door" && metal) { const g = [new THREE.BoxGeometry(w - 0.02, h, 0.05).translate(w / 2, h / 2, 0)];
    for (const y of [0.35, h - 0.35]) g.push(new THREE.BoxGeometry(w - 0.16, 0.12, 0.03).translate(w / 2, y, -0.04));
    g.push(new THREE.BoxGeometry(0.03, 0.03, 0.16).translate(w - 0.12, 1.0, 0)); return uv1(mergeGeometries(g.map(x => x.toNonIndexed()))); }
  if (style === "door") {
    // (boards side by side, a groove between each and none quite level with the next; a thin back behind the grooves;
    //  its ledges across the inside and a brace between them. The picture laid over the whole leaf, as on the one board
    //  it was, so the planks' grain carries across)
    const n = Math.max(4, Math.round((w - 0.02) / 0.14)), pw = (w - 0.02) / n, g = [];
    for (let i = 0; i < n; i++) g.push(new THREE.BoxGeometry(pw - 0.009, h - (i % 3 === 1 ? 0.006 : 0), 0.034).translate(0.01 + pw * (i + 0.5), h / 2, 0.004 + ((i * 7) % 3 - 1) * 0.0015));
    g.push(new THREE.BoxGeometry(w - 0.03, h - 0.02, 0.012).translate(w / 2, h / 2, -0.008));
    for (const y of [0.35, h - 0.35]) g.push(new THREE.BoxGeometry(w - 0.16, 0.12, 0.03).translate(w / 2, y, -0.03));
    const L = Math.hypot(w - 0.3, h - 0.82), br = new THREE.BoxGeometry(0.1, L, 0.026); br.rotateZ(-Math.atan2(w - 0.3, h - 0.82)); br.translate(w / 2, h / 2, -0.03); g.push(br);
    const m = mergeGeometries(g.map(x => x.toNonIndexed())), p = m.attributes.position, uv = m.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w, p.getY(i) / h);
    return uv1(m); }
  if (style === "picket") { const g = [], n = Math.round(w / 0.16);
    for (let i = 0; i < n; i++) g.push(new THREE.BoxGeometry(0.075, h - (i % 2) * 0.05, 0.022).translate(0.08 + i * (w - 0.16) / (n - 1), (h - (i % 2) * 0.05) / 2, 0));
    for (const y of [0.22, h - 0.22]) g.push(new THREE.BoxGeometry(w, 0.07, 0.03).translate(w / 2, y, -0.026));
    const br = new THREE.BoxGeometry(0.05, Math.hypot(w, h - 0.44), 0.025); br.rotateZ(Math.atan2(w, h - 0.44)); br.translate(w / 2, h / 2, -0.026); g.push(br);
    return uv1(mergeGeometries(g.map(x => x.toNonIndexed()))); }
  // (sheet metal on a frame, its top edge rolled)
  const g = [new THREE.BoxGeometry(w - 0.04, h - 0.06, 0.025).translate(w / 2, h / 2, 0)];
  for (const [x, y, ww, hh] of [[w / 2, h - 0.03, w, 0.06], [w / 2, 0.03, w, 0.06], [0.03, h / 2, 0.06, h], [w - 0.03, h / 2, 0.06, h]]) g.push(new THREE.BoxGeometry(ww, hh, 0.045).translate(x, y, 0));
  return uv1(mergeGeometries(g.map(x => x.toNonIndexed())));
}
// a plank door's ironwork: two strap hinges out from the hinge side, a pull and its plate, the latch's thumb-plate inside
function ironGeo(w, h) { const g = [];
  for (const y of [0.35, h - 0.35]) { g.push(new THREE.BoxGeometry(w * 0.55, 0.045, 0.006).translate(w * 0.275 + 0.02, y, 0.024));
    for (const x of [0.08, w * 0.3, w * 0.52]) g.push(new THREE.BoxGeometry(0.014, 0.014, 0.008).translate(x, y, 0.028)); }
  g.push(new THREE.BoxGeometry(0.05, 0.17, 0.006).translate(w - 0.1, 1.0, 0.024));
  for (const dy of [-0.06, 0.06]) g.push(new THREE.BoxGeometry(0.016, 0.016, 0.04).translate(w - 0.1, 1.0 + dy, 0.042));
  g.push(new THREE.BoxGeometry(0.016, 0.14, 0.014).translate(w - 0.1, 1.0, 0.062));
  g.push(new THREE.BoxGeometry(0.04, 0.12, 0.006).translate(w - 0.1, 1.0, -0.027));
  return mergeGeometries(g.map(x => x.toNonIndexed())); }
const IRON = new THREE.MeshStandardMaterial({ color: 0x2b2824, metalness: 0.55, roughness: 0.6 });
// (the second set of texture coordinates the town's materials read their shading from)
function uv1(g) { g.setAttribute("uv1", g.attributes.uv.clone()); return g; }
const sets = [];   // { mesh, list }
let paneMesh = null, shardMesh = null;
const SHARDS = [], NSHARD = 260;
export function finish(live) {
  // the doors and the gates: one instanced mesh for each kind of leaf in each paint
  const by = new Map();
  for (const d of DOORS) { const k = d.style + "|" + d.mat.uuid + "|" + d.w.toFixed(2) + "|" + d.h.toFixed(2); if (!by.has(k)) by.set(k, []); by.get(k).push(d); }
  for (const list of by.values()) { const d0 = list[0], metal = d0.mat.metalness > 0.3, mesh = new THREE.InstancedMesh(leafGeo(d0.style, d0.w, d0.h, metal), d0.mat, list.length);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = "doors";
    // (a plank door's ironwork its own mesh, moved with the leaf)
    const iron = d0.style === "door" && !metal ? new THREE.InstancedMesh(ironGeo(d0.w, d0.h), IRON, list.length) : null;
    if (iron) { iron.castShadow = false; iron.receiveShadow = true; iron.frustumCulled = false; iron.name = "doors"; live.add(iron); }
    list.forEach((d, k) => { d.mesh = mesh; d.iron = iron; d.k = k; place(d); }); live.add(mesh); sets.push(mesh); }
  // the glass, every pane one instance; a broken one shrunk to nothing
  if (PANES.length) { paneMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), PANES[0].mat, PANES.length); paneMesh.frustumCulled = false; paneMesh.name = "glass";
    for (const p of PANES) paneAt(p); live.add(paneMesh); }
  // the pieces it falls in
  const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-0.05, -0.04, 0, 0.06, -0.03, 0, -0.01, 0.07, 0], 3)); tri.computeVertexNormals();
  shardMesh = new THREE.InstancedMesh(tri, new THREE.MeshStandardMaterial({ color: 0xc4d2da, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), NSHARD);
  shardMesh.frustumCulled = false; shardMesh.name = "shards";
  for (let i = 0; i < NSHARD; i++) { SHARDS.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 0, s: 1, rest: false }); shardMesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); }
  live.add(shardMesh);
}
function place(d) {
  _q.setFromAxisAngle(UP, d.ry + d.ang); _m.compose(_v.set(d.x, d.y, d.z), _q, _s.set(1, 1, 1)); d.mesh.setMatrixAt(d.k, _m); d.mesh.instanceMatrix.needsUpdate = true;
  if (d.iron) { d.iron.setMatrixAt(d.k, _m); d.iron.instanceMatrix.needsUpdate = true; }
}
function paneAt(p) { if (p.broken) _m.makeScale(0, 0, 0); else _m.copy(p.m).multiply(new THREE.Matrix4().makeScale(p.w, p.h, 0.02)); paneMesh.setMatrixAt(p.i, _m); paneMesh.instanceMatrix.needsUpdate = true; }

// ---------------------------------------------------------------------------------------------------- opening, shutting
const shut = d => d.ang < 0.2;
// (a ruined house's door, kicked in long ago: standing open, off its lock)
export function openNow(d) { d.locked = false; d.broken = true; d.want = 1; d.ang = d.max; solid(d, false); }
function solid(d, on) { for (const b of [d.box, d.bbox]) if (b) { b.min.y = on ? d.y0 : -99; b.max.y = on ? d.y1 : -99; } }
function swing(d, open, how = "hand") {
  if (open && d.want) return; if (!open && (!d.want || d.broken)) return;
  d.want = open ? 1 : 0; d.fast = how === "kick" || how === "blast";
  if (how === "hand" || how === "ai") FX.doorSound(d.kind === "gate" ? (open ? "gate_open" : "gate_close") : open ? "wdoor_open" : "wdoor_close", d.c, how === "ai" ? 0.7 : 1);
  if (open) solid(d, false);
}
// ---- each frame: the leaves swing, the glass falls, the lock's pins bob
export function update(dt) {
  for (const d of DOORS) { const to = d.want * d.max; if (Math.abs(d.ang - to) < 1e-3) continue;
    const sp = d.fast ? 9 : d.kind === "gate" ? 3.2 : 2.4, was = d.ang; d.ang += Math.sign(to - d.ang) * Math.min(Math.abs(to - d.ang), sp * dt);
    // (shut once it's back in the frame: solid again)
    if (!d.want && d.ang < 0.05 && was >= 0.05) solid(d, true);
    place(d); }
  if (shardMesh) { let moved = false;
    for (let i = 0; i < NSHARD; i++) { const s = SHARDS[i]; if (!s.on) continue; moved = true; s.t += dt;
      if (!s.rest) { s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
        const g = s.floor ?? height(s.p.x, s.p.z); if (s.p.y < g + 0.01) { s.p.y = g + 0.01; s.rest = true; s.r.x = -Math.PI / 2 + (R() - 0.5) * 0.3; s.t = 0; } }
      // (on the ground a while, glinting, then gone)
      const k = s.rest ? Math.max(0, 1 - Math.max(0, s.t - 12) / 2) : 1; if (k <= 0) { s.on = false; shardMesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      _q.setFromEuler(s.r); _m.compose(s.p, _q, _s.setScalar(s.s * k)); shardMesh.setMatrixAt(i, _m); }
    if (moved) shardMesh.instanceMatrix.needsUpdate = true; }
  pickStep(dt);
}

// ---------------------------------------------------------------------------------------------------- the glass
let nextShard = 0;
function shatter(p, dir, quiet) {
  if (p.broken) return; p.broken = true; paneAt(p);
  if (!quiet) FX.doorSound("glass_" + Math.floor(R() * 3), p.c, 1);
  if (!shardMesh) return;
  // (the pieces: out the way the round went, most of them straight down; the floor inside a house is its floor)
  const n = quiet ? 6 : 16, f = dir ? dir.clone().setY(0).normalize() : p.n.clone();
  for (let k = 0; k < n; k++) { const s = SHARDS[nextShard]; nextShard = (nextShard + 1) % NSHARD; s.on = true; s.rest = false; s.t = 0; s.s = 0.5 + R() * 1.1;
    s.p.copy(p.c).addScaledVector(p.u, (R() - 0.5) * p.w).add(_v.set(0, (R() - 0.5) * p.h, 0));
    s.v.copy(f).multiplyScalar(R() * (dir ? 2.6 : 1.2)).add(_v.set((R() - 0.5) * 0.8, R() * 0.9, (R() - 0.5) * 0.8));
    s.w.set((R() - 0.5) * 18, (R() - 0.5) * 18, (R() - 0.5) * 18); s.r.set(R() * 6, R() * 6, R() * 6); s.floor = undefined; }
}
// a round from o along d (unit) for t metres: every pane it goes through breaks (the glass doesn't stop it)
export function shot(o, d, t) {
  for (const p of PANES) { if (p.broken) continue; const dn = d.dot(p.n); if (Math.abs(dn) < 0.05) continue;
    const s = _v.copy(p.c).sub(o).dot(p.n) / dn; if (s < 0 || s > t) continue;
    const qx = o.x + d.x * s - p.c.x, qy = o.y + d.y * s - p.c.y, qz = o.z + d.z * s - p.c.z;
    if (Math.abs(qx * p.u.x + qz * p.u.z) < p.w / 2 && Math.abs(qy) < p.h / 2) shatter(p, d); }
}
// a blast at p, r metres: the glass round it, and the doors near enough blown in
export function blast(p, r) {
  for (const q of PANES) if (!q.broken && q.c.distanceTo(p) < r * 1.6) shatter(q, q.c.clone().sub(p).normalize(), q.c.distanceTo(p) > r);
  for (const d of DOORS) if (shut(d) && d.c.distanceTo(p) < r * 0.75) { d.locked = false; d.broken = true; swing(d, true, "blast"); }
}

// ---------------------------------------------------------------------------------------------------- him at a door
// the door or the gate he's at: in reach, and in front of him
function at(u) {
  let best = null, bd = 1.7;
  for (const d of DOORS) { const dx = d.c.x - u.pos.x, dz = d.c.z - u.pos.z; if (Math.abs(dx) > bd || Math.abs(dz) > bd) continue; const dd = Math.hypot(dx, dz);
    if (dd < bd && Math.abs(d.c.y - u.pos.y) < 1.6) { bd = dd; best = d; } }
  return best;
}
const word = d => d.kind === "gate" ? "GATE" : "DOOR";
export function prompt(u) {
  if (PK.on) return null; const d = at(u); if (!d) return null;
  if (!shut(d) || d.want) return d.broken ? null : `<b>F</b> SHUT THE ${word(d)}`;
  if (d.locked && d.known) return `LOCKED · <b>F</b> PICK THE LOCK · <b>G</b> KICK IT IN`;
  return `<b>F</b> OPEN THE ${word(d)}` + (d.kind === "door" ? ` · <b>G</b> KICK IT IN` : "");
}
// F: open it, shut it, or — locked — try it, then pick it
export function use(u) {
  if (PK.on) return true; const d = at(u); if (!d) return false;
  if (d.want) { if (d.broken) return false;
    if (B.units.some(o => o.alive && !o.aboard && Math.hypot(o.pos.x - d.c.x, o.pos.z - d.c.z) < 0.55)) { B.toast("SOMEONE'S IN THE WAY"); return true; }
    swing(d, false); return true; }
  if (d.locked) { if (!d.known) { d.known = true; FX.doorSound("locked", d.c, 1); B.toast("IT'S LOCKED · F TO PICK THE LOCK · G TO KICK IT IN"); return true; } startPick(d); return true; }
  swing(d, true); return true;
}
// G: the boot. An unlocked door flies open; a locked one takes it most times, not every time, the better for each kick
export function kick(u) {
  const d = at(u); if (!d || d.want || PK.on) return false;
  const now = performance.now(); if (now < (u.kickAt || 0)) return true; u.kickAt = now + 1100;
  if (u.op && u.op.bootKick) u.op.bootKick(); if (u === B.player()) B.VIEW.kickLook = now;
  setTimeout(() => { if (d.want) return;
    B.VIEW.shake = Math.max(B.VIEW.shake || 0, 0.9); heard(d.c, 35);
    if (!d.locked) { boot(u, d, d.kind === "gate" ? "gate_open" : "kick_0", 1); swing(d, true, "kick"); return; }
    d.known = true; d.kicks++; const p = Math.min(0.75, 0.25 + 0.14 * (d.kicks - 1));
    if (R() < p) { boot(u, d, "kick_break", 1.1); d.locked = false; d.broken = true; swing(d, true, "kick"); B.toast("IT'S IN"); }
    else { boot(u, d, R() < 0.5 ? "kick_0" : "kick_1", 1); B.toast(d.kicks === 1 ? "IT HOLDS · KICK AGAIN" : "STILL HOLDING"); } }, KICK_LAND);
  return true;
}
// (the heel landing: the door's sound, and the same to the other players' games, who see the man there kick)
const KICK_LAND = 230;
function boot(u, d, snd, vol) { FX.doorSound(snd, d.c, vol); FX.sendFx(["k", Math.round(u.pos.x * 10) / 10, Math.round(u.pos.y * 10) / 10, Math.round(u.pos.z * 10) / 10, snd, Math.round(d.c.x * 10) / 10, Math.round(d.c.y * 10) / 10, Math.round(d.c.z * 10) / 10]); }
// (the noise: the enemy near enough comes to look)
function heard(p, r) { for (const o of B.units) if (o.team === "red" && o.alive && !o.isPlayer && o.pos.distanceTo(p) < r) { o.ai.alert = Math.max(o.ai.alert || 0, 10); o.ai.heard = p.clone(); } }
// the soldiers: walking into a shut door or gate, they open it; a locked one, theirs, they have the key to — ours kick it in
export function aiNear(u) {
  for (const d of DOORS) { if (d.want) continue; const dx = d.c.x - u.pos.x, dz = d.c.z - u.pos.z; if (dx * dx + dz * dz > 1.2) continue; if (Math.abs(d.c.y - u.pos.y) > 1.2) continue;
    if (d.locked && u.team !== "red") { const now = performance.now(); if (now < (u.kickAt || 0)) continue; u.kickAt = now + 1300; if (u.op && u.op.bootKick) u.op.bootKick();
      setTimeout(() => { if (d.want || !d.locked) return; heard(d.c, 30); d.kicks++;
        if (R() < Math.min(0.75, 0.3 + 0.15 * (d.kicks - 1))) { boot(u, d, "kick_break", 0.9); d.locked = false; d.broken = true; swing(d, true, "kick"); } else boot(u, d, "kick_0", 0.8); }, KICK_LAND); continue; }
    d.locked = false; swing(d, true, "ai"); }
}

// ---------------------------------------------------------------------------------------------------- picking the lock
// The lock's pins, one at a time from the front: each bobs on its spring; F (or a click) as it's at the shear line sets
// it, and the next; too soon or too late and the pick slips — the last one set drops again. All set, the plug turns.
const PK = { on: false, d: null, el: null, cv: null, n: 0, cur: 0, t: 0, sp: [], ph: [], set: [], band: 0.16, scrape: 0, flash: 0, ok: null };
export const picking = () => PK.on;
// (where the lock stands: the pin being lifted, how high, the line and the band — for the test bench)
export const pickState = () => PK.on ? { cur: PK.cur, n: PK.n, h: pinH(PK.cur), line: LINE, band: PK.band } : null;
function startPick(d) {
  const P = B.player(); PK.on = true; PK.d = d; PK.n = d.pins; PK.cur = 0; PK.t = 0; PK.set = []; PK.flash = 0; PK.hp = P.hp; PK.at = P.pos.clone();
  PK.sp = [...Array(PK.n)].map((_, i) => 2.3 + i * 0.35 + R() * 1.2); PK.ph = [...Array(PK.n)].map(() => R() * 6.28); PK.band = Math.max(0.1, 0.2 - d.pins * 0.02);
  if (!PK.el) { const st = document.createElement("style"); st.textContent = `#lockpick { position: fixed; left: 50%; bottom: 13vh; transform: translateX(-50%); z-index: 40; padding: 14px 18px 12px; background: rgba(8,9,10,.86); border: 1px solid rgba(255,255,255,.16); text-align: center; pointer-events: none; }
      #lockpick canvas { display: block; width: 440px; height: 190px; } #lockpick b { display: block; margin-bottom: 8px; font-size: 15px; letter-spacing: .26em; font-weight: 600; } #lockpick span { display: block; margin-top: 8px; font-size: 11px; letter-spacing: .18em; opacity: .7; }`;
    document.head.appendChild(st); PK.el = document.createElement("div"); PK.el.id = "lockpick"; PK.el.innerHTML = `<b>PICKING THE LOCK</b><canvas width="880" height="380"></canvas><span>F OR CLICK AS THE PIN REACHES THE LINE · MOVE OR ESC TO STOP</span>`;
    PK.cv = PK.el.querySelector("canvas"); }
  document.body.appendChild(PK.el); FX.doorSound("pick_0", d.c, 0.9);
}
function stopPick(done) { if (!PK.on) return; PK.on = false; if (PK.el) PK.el.remove();
  if (done) { const d = PK.d; d.locked = false; FX.doorSound("pick_open", d.c, 1); B.toast("THE LOCK'S OPEN"); setTimeout(() => swing(d, true), 350); } }
const pinH = i => 0.5 - 0.5 * Math.cos(PK.ph[i] + PK.t * PK.sp[i]);   // 0 down on its spring, 1 pushed up past the line
const LINE = 0.82;
function tryPin() {
  const i = PK.cur, h = pinH(i);
  if (Math.abs(h - LINE) < PK.band / 2) { PK.set[i] = true; PK.cur++; FX.doorSound("pick_set", PK.d.c, 1); PK.flash = 0.25;
    if (PK.cur >= PK.n) setTimeout(() => stopPick(true), 250); }
  else { FX.doorSound("pick_slip", PK.d.c, 1); PK.flash = -0.35; if (PK.cur > 0) { PK.cur--; PK.set[PK.cur] = false; } }
}
function pickStep(dt) {
  if (!PK.on) return; const P = B.player(); PK.t += dt; PK.flash += PK.flash > 0 ? -dt : PK.flash < 0 ? dt : 0;
  // (hit, moved off, or gone: it stops)
  if (!P.alive || P.hp < PK.hp - 1 || P.pos.distanceTo(PK.at) > 0.6 || !PK.d.locked) { stopPick(false); return; }
  PK.scrape -= dt; if (PK.scrape <= 0) { PK.scrape = 1.4 + R() * 0.8; FX.doorSound("pick_0", PK.d.c, 0.5); }
  draw();
}
function draw() {
  // (the lock cut through: the housing above the shear line, the plug — brass — below; in each chamber the key pin
  //  (brass) on the pick, the driver pin (steel) on it, the spring above. A key pin's top at the line: set)
  const c = PK.cv.getContext("2d"), W = 880, H = 380, n = PK.n, gap = (W - 120) / n, top = 34, shear = 200, pw = 40, rise = 64;
  c.clearRect(0, 0, W, H);
  c.fillStyle = "#3a3d40"; c.fillRect(30, top, W - 60, shear - top);
  c.fillStyle = "#6e5a2c"; c.fillRect(30, shear, W - 60, 120);
  // the band either side of the line the pin's top must be in
  const bh = PK.band / LINE * rise; c.fillStyle = "rgba(240,215,130,.22)"; c.fillRect(30, shear - bh / 2, W - 60, bh);
  for (let i = 0; i < n; i++) { const x = 60 + gap * (i + 0.5), set = PK.set[i], h = set ? LINE : i === PK.cur ? pinH(i) : 0;
    c.fillStyle = "#121314"; c.fillRect(x - pw / 2 - 5, top + 6, pw + 10, shear + 96 - top);
    const kt = shear + rise - h / LINE * rise, kl = 74 + (i % 3) * 8, dl = 52;
    // (the spring, squeezed as the pins go up)
    c.strokeStyle = "#8c9298"; c.lineWidth = 3; c.beginPath(); const s0 = top + 8, s1 = kt - dl - 2, turns = 7;
    for (let k = 0; k <= turns * 2; k++) { const yy = s0 + (s1 - s0) * k / (turns * 2), xx = x + (k % 2 ? 12 : -12); k ? c.lineTo(xx, yy) : c.moveTo(x, yy); } c.stroke();
    c.fillStyle = set ? "#a9d38f" : "#b9bfc4"; c.fillRect(x - pw / 2, kt - dl, pw, dl - 2);
    c.fillStyle = set ? "#7fb06a" : "#d8b45a"; c.beginPath(); c.moveTo(x - pw / 2, kt); c.lineTo(x + pw / 2, kt); c.lineTo(x + pw / 2, kt + kl - 12); c.lineTo(x, kt + kl); c.lineTo(x - pw / 2, kt + kl - 12); c.closePath(); c.fill();
    if (i === PK.cur) { c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 2; c.strokeRect(x - pw / 2 - 5, top + 6, pw + 10, shear + 96 - top);
      // (the pick along the keyway, its tip lifting this pin)
      c.strokeStyle = "#dfe3e6"; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(W - 8, H - 22); c.lineTo(x + 14, H - 22); c.lineTo(x, kt + kl + 2); c.stroke(); } }
  // the shear line: gold, flashing green on a set pin, red on a slip
  c.strokeStyle = PK.flash < 0 ? "#e0503c" : PK.flash > 0 ? "#9be07f" : "#f0cf72"; c.lineWidth = 3; c.beginPath(); c.moveTo(30, shear); c.lineTo(W - 30, shear); c.stroke();
}
// (while picking, F, space and the left button set pins, and nothing else gets them — no shot fired, no vehicle got into;
//  Escape or a step stops it)
if (typeof window !== "undefined") {
  addEventListener("keydown", e => { if (!PK.on) return;
    if ((e.code === "KeyF" || e.code === "Space") ) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) tryPin(); return; }
    if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); stopPick(false); return; }
    if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) stopPick(false); }, true);
  addEventListener("mousedown", e => { if (!PK.on) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.button === 0) tryPin(); }, true);
}

// ---------------------------------------------------------------------------------------------------- co-op
// (the host's: which doors stand open, which panes are broken; a guest opens and breaks them to match)
export function state() { return { o: DOORS.filter(d => d.want).map(d => d.i), b: PANES.filter(p => p.broken).map(p => p.i) }; }
export function apply(st) {
  for (const i of (st.o || []).slice(0, 400)) { const d = DOORS[i]; if (d && !d.want) { d.locked = false; swing(d, true, "ai"); } }
  for (const i of (st.b || []).slice(0, 4000)) { const p = PANES[i]; if (p && !p.broken) shatter(p, null, true); }
}
