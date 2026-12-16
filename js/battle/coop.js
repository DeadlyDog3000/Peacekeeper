// PEACEKEEPER — co-op in the field. The host's battle is the real one: his AI, his hostiles, his waves. Ten times a
// second he sends every man's place, posture and the shots fired; each guest draws them as stand-ins (proxies) and
// sends back his own man, his shots and what his rounds hit. The host deals the guests' hits and tells a guest when
// he's hit; the end of the battle is the host's, and every guest's with it.
//   battle.html?host=CODE   hosting (the menu's HOST CO-OP, then DEPLOY)
//   battle.html?join=CODE   a guest (the menu sends him on when the host says where)
import * as THREE from "three";
import { room } from "../net.js";
import { defaultAtt } from "../arms.js";
import * as V from "./voice.js";
import { myDrone, droneProxy, squadDroneList, threatList, threatProxy, blastFelt } from "./threats.js";
import { myVehicles, proxyVehicle, rideSeat, ownVehicle, rideHook, vehicleName } from "./drive.js";
import { height } from "./world.js";
import { ghostNade, popSmoke } from "./nade.js";
import { myLook, pack as packLook, lookKey, unpack as unpackLook } from "../look.js";

let X = null, R = null, role = null, sendT = 0, nid = 0;
const remotes = [null, null, null];    // host: the guests' men, by their seat in the room
const byId = new Map();                // guest: the host's men by their id; host: every unit by id
const shots = [];                      // shots fired since the last snapshot: [id, end x, y, z]
let selfId = -1, mySeat = null;                       // guest: his own man's id in the host's battle (not drawn twice)
const f2 = v => Math.round(v * 100) / 100;

export const coop = () => role;
// (killed and back at the base: a guest says so in his next few reports, till the host has made him a new man)
let reT = 0; export const coopRespawn = () => { reT = 3; };
export const sendUse = i => { if (role === "guest") R.send({ t: "use", i }); };
let misT = 0;
// (the host: how many guests are in now, and whether anyone has joined at all — alone, his battle is a solo one: it
// pauses, and the pay is a solo battle's)
let everJoined = false;
export const guestCount = () => remotes.filter(Boolean).length;
export const hadGuests = () => role === "guest" || everJoined;
// callsigns: each man's own, kept on his machine; shown over the other players' heads
const clean = v => String(v || "").toUpperCase().replace(/[^A-Z0-9 _.-]/g, "").trim().slice(0, 14);
const myName = () => { try { return clean(localStorage.getItem("peacekeeper.callsign")) || "SOLDIER"; } catch { return "SOLDIER"; } };
const tagNames = new Map();            // guest: the names the host sent, by man id
let namesT = 0; const tags = new Map();
// (each player's own face, skin and facial hair, look.js: the host keeps the guests' by seat and sends everyone's with the names;
//  a man already in the field is given his new body where he stands, his gun and all)
const looks = new Map(), tagLooks = new Map();
function wear(u, lk) { const L = unpackLook(lk); if (!L || !X.lookT || u.team !== "blue") return; const k = lookKey(L); if (u.lookK === k) return; u.lookK = k;
  X.lookT(L).then(T => { if (!T || u.lookK !== k || !u.alive) return; u.lookT = T;
    const old = u.op, par = old.root.parent; if (!par) return; const op = new old.constructor(T, par); op.root.position.copy(old.root.position); op.yaw = old.yaw; op.root.rotation.y = old.root.rotation.y;
    unhang(u); u.op = op; u.pos = op.root.position;
    const was = !!u.netIn; u.netIn = false; if (was) inside(u, true);
    if (u.netGun) { try { op.setWeapon(u.netGun, defaultAtt(u.netGun)); } catch {} } }).catch(e => console.warn("look", e)); }
// ctx: { role, code, units, player(), Unit, guestT, redT(i), hurt, end, leave, toast, FX, S, animate, sector, name, gunKey() }
// ---- riding with another player: in his helicopter, his pickup's bed, on his tank or in his Humvee. His vehicle is
// his machine's; everywhere else it's a stand-in (drawVehicles). The rider says which and which seat ("rd": [owner's
// id, kind, seat]), and every machine sits him there itself, on the real vehicle or the stand-in, so he rides with it
// and doesn't trail behind it at speed
let RIDE = null;
const KINDS = ["heli", "bird", "tank", "jeep", "pickup", "m113"];
const myNid = () => role === "host" ? id(X.player()) : selfId;
const rideOk = r => Array.isArray(r) && r.length === 3 && Number.isInteger(r[0]) && KINDS.includes(r[1]) && Number.isInteger(r[2]) && r[2] >= 0 && r[2] < 8 ? r : null;
const ownerName = n => { if (role === "host") { const g = remotes.find(u => u && u.nid === n); return (g && (g.tagName || g.name)) || "THE OTHER PLAYER"; } return tagNames.get(n) || "THE HOST"; };
// (the vehicle a rider sits in, on this machine: mine, or the stand-in for another's)
function rideTarget(owner, k) {
  if (owner === myNid()) { const v = ownVehicle(k); return v ? { g: v.m.g, m: v.m, speed: () => v.air ? Math.hypot(v.vel.x, v.vel.z) : Math.abs(v.speed || 0), air: !!v.air } : null; }
  const P = VEH.get(owner + ":" + k); return P ? { g: P.m.m.g, m: P.m.m, speed: () => P.mv || 0, air: P.m.air } : null;
}
// (someone sat in a seat: his feet there, facing out, crouched on a bench or deck)
const _rp = new THREE.Vector3();
function sit(u, t, s) { t.g.updateMatrixWorld(true); _rp.copy(s.p).applyMatrix4(t.g.matrixWorld); u.pos.copy(_rp);
  if (u.vel) u.vel.set(0, 0, 0); u.speed = 0; u.prone = false; if (s.open) u.crouch = true; }
// (the nearest other player's vehicle stopped near enough to climb on, and the seat that'd be mine)
function rideOffer() {
  const P = X.player(); if (!P || !P.alive || RIDE || P.aboard) return null;
  let best = null, bd = 1e9;
  for (const [key, V] of VEH) { const c = key.lastIndexOf(":"), owner = +key.slice(0, c), k = key.slice(c + 1); if (owner === myNid()) continue;
    const g = V.m.m.g, d = Math.hypot(g.position.x - P.pos.x, g.position.z - P.pos.z), reach = V.m.air ? 7.5 : k === "tank" ? 5.5 : 4.5;
    if (d > reach || Math.abs(g.position.y - P.pos.y) > 4 || d >= bd) continue; best = { owner, k, V }; bd = d; }
  return best;
}
function stoppedEnough(t) { if (!t) return false; const sp = t.speed(); if (!t.air) return sp < 1.5; const g = t.g.position; return sp < 3 && g.y - height(g.x, g.z) < 2.2; }
function rideIn(o) {
  const P = X.player(), i = role === "host" ? 3 : (mySeat || 0), s = rideSeat(o.k, o.V.m.m, i); if (!s) return false;
  RIDE = { owner: o.owner, k: o.k, i, s };
  if (!s.open) { P.aboard = { ride: true, jeep: false, air: false, m: { g: o.V.m.m.g } }; inside(P, true); }
  X.FX.driveSound(s.open ? "hatch" : "door_open", o.V.m.m.g.position, 0.8);
  X.toast(`WITH ${ownerName(o.owner)} IN THE ${vehicleName(o.k)}${s.open ? ". YOU CAN SHOOT FROM THERE" : ""}. HOLD F TO GET OUT`);
  return true;
}
function rideOut(fell) {
  const P = X.player(), r = RIDE; if (!r) return; RIDE = null;
  if (P.aboard && P.aboard.ride) { P.aboard = null; inside(P, false); P.op.root.visible = true; }
  P.crouch = false; const t = rideTarget(r.owner, r.k);
  if (t && !fell) { const side = new THREE.Vector3(r.s.out < 0 ? -1 : 1, 0, r.s.out === 2 ? -1.4 : 0).multiplyScalar(t.air ? 3.2 : 2.6).applyQuaternion(t.g.quaternion), at = t.g.position.clone().add(side);
    P.pos.set(at.x, height(at.x, at.z, t.g.position.y + 0.6), at.z); X.FX.driveSound(r.s.open ? "hatch" : "door_open", t.g.position, 0.8); }
  if (fell && P.alive) X.toast(t ? "OFF" : "THE VEHICLE'S GONE");
}
export function coopRide() {
  if (!role) return;
  const P = X.player();
  if (RIDE) { const t = rideTarget(RIDE.owner, RIDE.k);
    if (!P || !P.alive || !t) rideOut(true); else sit(P, t, RIDE.s); }
  // (the other players riding: each in his seat on this machine's copy of the vehicle)
  for (const u of X.units) { if (!u.ride || !u.alive || !(u.remote || u.proxy)) continue;
    const t = rideTarget(u.ride[0], u.ride[1]); if (!t) continue; const s = rideSeat(u.ride[1], t.m, u.ride[2]); if (s) sit(u, t, s); }
}
const rideHookOf = () => ({
  riding: () => !!RIDE,
  prompt: () => { if (RIDE) return stoppedEnough(rideTarget(RIDE.owner, RIDE.k)) ? "HOLD <b>F</b> GET OUT" : null;
    const o = rideOffer(); return o && stoppedEnough(rideTarget(o.owner, o.k)) ? `HOLD <b>F</b> RIDE IN ${ownerName(o.owner)}'S ${vehicleName(o.k)}` : null; },
  key: () => { if (RIDE) { const t = rideTarget(RIDE.owner, RIDE.k); if (stoppedEnough(t)) rideOut(false); else X.toast(t && t.air ? "WAIT TILL SHE'S DOWN" : "WAIT TILL IT STOPS"); return true; }
    const o = rideOffer(); if (!o) return false; if (!stoppedEnough(rideTarget(o.owner, o.k))) { X.toast("WAIT TILL IT STOPS"); return true; } return rideIn(o); },
});
export function initCoop(ctx) {
  X = ctx; role = ctx.role; rideHook(rideHookOf());
  R = room(ctx.code, role);
  // (the effects made here, gathered for the next news; and this game's version, to be compared with the others')
  X.FX.netFx(ev => { if (FXQ.length < 80) FXQ.push(ev); });
  fetch("data/updates.json").then(r => r.json()).then(L => { MYVER = (L && L[0] && L[0].v) || null; }).catch(() => {});
  // (the voices: whose each is, and where he stands)
  V.micPicker(document.getElementById("pMic"), document.getElementById("pMicRow"));
  V.start(R, role, ctx.toast, { me: () => X.player(), id: u => id(u), unit: n => byId.get(n), seatUnit: s => remotes[s] || null, selfId: () => selfId, camera: X.camera });
  if (role === "host") {
    R.on("room", () => X.toast(`CO-OP ROOM ${ctx.code} IS OPEN`))
     .on("join", j => { const i = j.from; drop(i); everJoined = true; const p = X.player(), at = p.pos.clone().add(new THREE.Vector3(1.5 + i, 0, -2));
        const u = new X.Unit(X.guestT, "blue", "GUEST " + (i + 1), at, p.yaw); u.remote = true; u.seat = i; u.net = { p: at.clone(), yaw: p.yaw, pitch: 0 }; remotes[i] = u; id(u);
        R.send({ t: "hello", to: i, ver: MYVER, sector: X.sector, name: X.name, self: u.nid, lay: X.layout, seed: X.seed, point: X.point || "", kind: X.defend ? "defend" : "" }); namesT = 0; V.peer(i); })
     .on("name", j => { const u = remotes[j.from]; if (!u) return; const n = clean(j.n); if (!n) return;
        // (a beginner's battle, and he's won too many on his own: sent back, and told why)
        if (X.tooGood && X.tooGood(+j.w || 0)) { const lv = X.level || "BEGINNER"; R.send({ t: "nope", to: j.from, why: `THIS IS A ${lv} BATTLE, FOR NEW PLAYERS. YOU'VE WON TOO MANY ON YOUR OWN TO JOIN IT` });
          X.toast(`${n} CAN'T JOIN: THIS IS A ${lv} BATTLE`); drop(j.from); V.gone(j.from); return; } const first = !u.tagName; u.tagName = u.name = n; namesT = 0; if (unpackLook(j.lk)) { looks.set(j.from, j.lk); wear(u, j.lk); } if (first) X.toast(`${n} HAS JOINED`);
        if (first) versions(n, j.v); })
     .on("leave", j => { const u = remotes[j.from]; if (u) X.toast(`${u.tagName || u.name} HAS LEFT`); drop(j.from); V.gone(j.from); })
     // (a guest's line of chat: shown here, and passed on to everyone with his name)
     .on("chat", j => { const u = remotes[j.from], m = cleanChat(j.m); if (!m) return; const n = (u && (u.tagName || u.name)) || "GUEST"; X.chat(n, m); R.send({ t: "chat", n, m, s: j.from }); })
     // (a guest's mark: shown here, and passed on to everyone with his name)
     .on("ping", j => { const u = remotes[j.from], p = Array.isArray(j.p) ? j.p.slice(0, 3).map(Number) : null; if (!u || !p || !p.every(Number.isFinite)) return;
        const n = u.tagName || u.name || "GUEST"; if (X.ping) X.ping(n, p, !!j.k); R.send({ t: "ping", n, p, k: j.k ? 1 : 0, s: j.from }); })
     .on("me", j => { let u = remotes[j.from]; if (!u) return;
        // (back from the base: a new man for him, his old body left where it fell; told his new id)
        if (j.a && !u.alive && j.re) { const i = j.from, at = new THREE.Vector3(j.p[0], j.p[1], j.p[2]), n = new X.Unit(u.lookT || X.guestT, "blue", u.tagName || u.name, at, j.y || 0); n.lookT = u.lookT; n.lookK = u.lookK;
          n.remote = true; n.seat = i; n.tagName = u.tagName; n.net = { p: at.clone(), yaw: j.y || 0, pitch: 0 }; u.wasPlayer = true; remotes[i] = n; u = n; id(n);
          R.send({ t: "self", to: i, self: n.nid }); namesT = 0; X.toast(`${n.tagName || n.name} IS BACK IN THE FIGHT`); }
        take(u, j, j.ts); u.netDrone = j.dr || null; if (j.dr) droneSeen(u.nid, j.dr);
        u.netVeh = Array.isArray(j.vh) ? j.vh.slice(0, 2) : []; for (const r of u.netVeh) vehSeen(u.nid, r); inside(u, !!j.ab); u.ride = rideOk(j.rd);
        for (const e of Array.isArray(j.x) ? j.x.slice(0, 80) : []) { playFx(e); if (RELAY.length < 160) RELAY.push([j.from, ...e]); }
        if (!j.a && u.alive) { u.alive = false; u.op.ground = u.pos.y; u.op.die(null); X.toast(`${u.tagName || u.name} IS DOWN`); } })
     .on("shot", j => { const u = remotes[j.from]; if (u && u.alive) { fx(u, j.e); shots.push([u.nid, ...j.e]); } })
     .on("hit", j => { const u = remotes[j.from], v = byId.get(j.id); if (u && v && v.alive) X.hurt(v, Math.min(120, +j.dmg || 0), u, !!j.head); })
     // (a guest's work on the mission, done where he stands: a charge set, a man freed)
     .on("use", j => { const u = remotes[j.from]; if (u && u.alive && X.useMission) X.useMission(+j.i | 0, u.pos); })
     .on("error", j => X.toast(j.why));
  } else {
    R.on("hello", j => { if ((j.sector && j.sector !== X.sectorId) || (j.lay && (j.lay !== X.layout || j.seed !== X.seed)) || (j.point !== undefined && j.point !== (X.point || "")) || (j.kind !== undefined && (j.kind === "defend") !== X.defend)) return X.goto(j.sector || X.sectorId, j.name || X.name, j.lay, j.seed, j.point, j.kind); selfId = j.self; mySeat = j.to; V.setSeat(j.to); V.guestReady(); R.send({ t: "name", n: myName(), v: MYVER, lk: packLook(myLook()), w: X.wins ? X.wins() : 0 }); X.toast("IN THE FIELD WITH THE HOST'S SQUAD"); versions("THE HOST", j.ver); })
     .on("chat", j => { if (j.s === mySeat) return; const m = cleanChat(j.m); if (m) X.chat(clean(j.n) || "PLAYER", m); })
     .on("nope", j => { if (j.to !== undefined && j.to !== mySeat) return; X.toast(String(j.why || "YOU CAN'T JOIN THIS BATTLE").slice(0, 140)); setTimeout(X.leave, 4500); })
     .on("ping", j => { if (j.s === mySeat || !Array.isArray(j.p)) return; if (X.ping) X.ping(clean(j.n) || "PLAYER", j.p.slice(0, 3).map(Number), !!j.k); })
     .on("names", j => { for (const [n, nm, lk] of j.m || []) { if (n === selfId) continue; const c = clean(nm); tagNames.set(n, c); const u = byId.get(n); if (u) u.tagName = u.name = c; if (unpackLook(lk)) { tagLooks.set(n, lk); if (u) wear(u, lk); } } })
     .on("snap", snap)
     .on("self", j => { if (j.to === undefined || j.to === mySeat) selfId = j.self; })
     .on("hurt", j => { const p = X.player(); X.hurt(p, +j.dmg || 0, { pos: new THREE.Vector3(j.from[0], 0, j.from[1]), team: "red", name: "HOSTILE", isPlayer: false, ai: {} }, !!j.head); })
     .on("kill", j => X.credit(!!j.head))
     .on("end", j => { if (typeof j.won === "boolean") X.end(j.won); else { X.toast(j.why || "THE HOST HAS LEFT"); setTimeout(X.leave, 3500); } })
     .on("error", j => { X.toast(j.why); setTimeout(X.leave, 3500); })
     .on("close", () => { if (!X.S.over) { X.toast("LOST THE HOST"); setTimeout(X.leave, 3500); } });
  }
  return R;
}
const id = u => u.nid || (u.nid = ++nid, byId.set(u.nid, u), u.nid);
function drop(i) { const u = remotes[i]; if (!u) return; remotes[i] = null; byId.delete(u.nid); unhang(u); const k = X.units.indexOf(u); if (k >= 0) X.units.splice(k, 1);
  const el = tags.get(u); if (el) { el.remove(); tags.delete(u); } }
// (a man taken out of the battle altogether: his body, and the gun, gloves and slung rifle that hang off the scene beside it)
function unhang(u) { for (const o of [u.op.root, u.op.gun, u.op.slung, ...Object.values(u.op.gloves || {})]) if (o && o.parent) o.parent.remove(o); }
// a man's place as sent: where he's going to, eased there each frame
// (each piece of news kept with the time it was sent, by the sender's clock: a man is drawn a little in the past,
//  between two places he really was, so the net's jitter — news bunched up, then a gap — never makes him lurch,
//  speed up and slow down, or flick between walking and standing. His pace comes from those two places too)
const NET_DELAY = 120;
function take(u, j, ts) { const N = u.net = u.net || {};
  const now = performance.now(), np = new THREE.Vector3(j.p[0], j.p[1], j.p[2]); ts = Number.isFinite(ts) ? ts : now;
  // (the sender's clock against ours: the quickest the news has come, drifting up slowly if the way gets longer)
  const off = now - ts; N.off = N.off === undefined || off < N.off ? off : N.off + (off - N.off) * 0.02;
  const B = N.buf || (N.buf = []); if (B.length && ts <= B[B.length - 1].t) { if (ts < B[B.length - 1].t - 1000) B.length = 0; else return; }
  B.push({ t: ts, p: np, yaw: j.y || 0, pitch: j.pi || 0 }); if (B.length > 10) B.shift();
  N.p = np; N.t = now; N.yaw = j.y; N.pitch = j.pi; u.crouch = j.po === 1; u.prone = j.po === 2; N.run = !!j.r;
  if (j.g && u.arm && u.arm.key !== j.g && u.netGun !== j.g) { u.netGun = j.g; try { u.op.setWeapon(j.g, defaultAtt(j.g)); } catch {} } }
function fx(u, e) { const m = u.op.muzzle(new THREE.Vector3()), end = new THREE.Vector3(e[0], e[1], e[2]), dir = end.clone().sub(m).normalize();
  u.op.kick = 1; X.FX.flash(m, u.op.aimDir(new THREE.Vector3()), 1, u.gun.flashK); X.FX.shotSound(m, u.gun, false);
  if (Math.random() < 0.4 && m.distanceTo(end) > 12) X.FX.tracer(m.clone().addScaledVector(dir, 3), end); }

// ---- the guest: the host's men drawn from his snapshot
function snap(j) {
  lastSnap = performance.now(); if (heardGap) { heardGap = false; X.toast("THE HOST IS BACK"); }
  if (X.S.over) return;
  // (the effects first, then the rest: whatever goes wrong further on, the bangs and the rounds still come through)
  for (const e of Array.isArray(j.x) ? j.x.slice(0, 200) : []) if (e[0] !== mySeat) { try { playFx(e.slice(1)); } catch {} }
  for (const r of Array.isArray(j.th) ? j.th.slice(0, 20) : []) { try { threatSeen(r); } catch {} }
  if (j.m && X.takeMission) { try { X.takeMission(j.m); } catch (e) { console.warn("co-op mission", e); } }
  const seen = new Set();
  for (const r of j.u) { const [n, red, x, y, z, yaw, pitch, alive, po, run, ab, rd] = r; if (n === selfId) continue; seen.add(n);
    let u = byId.get(n);
    if (!u) { if (!alive) continue; u = new X.Unit(red ? X.redT(n) : X.guestT, red ? "red" : "blue", red ? "HOSTILE" : "SQUAD", new THREE.Vector3(x, y, z), yaw); u.proxy = true; u.nid = n; byId.set(n, u); if (tagNames.has(n)) u.tagName = u.name = tagNames.get(n); if (!red && tagLooks.has(n)) wear(u, tagLooks.get(n)); }
    take(u, { p: [x, y, z], y: yaw, pi: pitch, po, r: run }, j.ts); if (u.alive) inside(u, !!ab); u.ride = rideOk(rd);
    if (!alive && u.alive) { u.alive = false; u.op.ground = u.pos.y; u.op.die(null); } }
  for (const r of j.v || []) if (r[0] !== selfId) vehSeen(r[0], r.slice(1));
  // (anyone the host no longer has: gone)
  // (anyone the host no longer has: gone, his gun, gloves and slung rifle with him, not left hanging in the air)
  for (const [n, u] of byId) if (!seen.has(n) && u.alive) { u.alive = false; u.op.root.visible = false;
    for (const o of [u.op.gun, u.op.slung, ...Object.values(u.op.gloves || {})]) if (o) o.visible = false; }
  for (const r of j.d || []) if (r[0] !== selfId) droneSeen(r[0], r.slice(1));
  for (const s of j.s || []) { const u = byId.get(s[0]); if (u && u.alive && s[0] !== selfId) fx(u, s.slice(1)); }
}
// a guest's round into one of the host's men: told to the host, who deals it
export function guestHit(v, dmg, head) { if (role === "guest" && v.proxy) { R.send({ t: "hit", id: v.nid, dmg: f2(dmg), head: head ? 1 : 0 }); return true; } return false; }
// a shot fired here: the host collects them for the snapshot, a guest sends his own
export function coopShot(u, end) {
  if (!role) return;
  if (role === "host") shots.push([id(u), f2(end.x), f2(end.y), f2(end.z)]);
  else if (u.isPlayer) R.send({ t: "shot", e: [f2(end.x), f2(end.y), f2(end.z)] });
}
// the host: a guest's man hit by one of his own AI (dealt on the guest's side, his armour and all)
export function hurtRemote(v, dmg, by, head) { if (role !== "host" || !v.remote) return false; R.send({ t: "hurt", to: v.seat, dmg: f2(dmg), head: head ? 1 : 0, from: [f2(by.pos.x), f2(by.pos.z)] }); return true; }
// the host: a guest's round made a kill — his to be paid for
export function creditRemote(by, head) { if (role === "host" && by && by.remote) R.send({ t: "kill", to: by.seat, head: head ? 1 : 0 }); }
export function coopEnd(won) { if (role === "host") R.send({ t: "end", won }); }

// each frame: the stand-ins eased to where they were sent, walking as they go; ten times a second, the news sent
export function coopUpdate(dt) {
  if (!role) return; V.frame();
  const k = 1 - Math.exp(-dt * 12);
  for (const u of X.units) { if (!u.net || !u.alive || !(u.proxy || u.remote)) continue;
    // (where he was NET_DELAY ago by his clock: between the two pieces of news either side of then; past the last, carried
    //  on at his pace a little way, no further)
    const N = u.net, Bf = N.buf, rT = performance.now() - (N.off || 0) - NET_DELAY; let pace = new THREE.Vector3();
    if (Bf && Bf.length) { let i = Bf.length - 1; while (i > 0 && Bf[i - 1].t > rT) i--;
      const b = Bf[Math.max(1, i)] || Bf[0], a = Bf[Math.max(0, Math.max(1, i) - 1)], span = Math.max(1, b.t - a.t);
      if (a !== b) { pace = b.p.clone().sub(a.p).divideScalar(span / 1000); pace.y = 0; if (pace.length() > 12) pace.set(0, 0, 0); }
      const f = a === b ? 1 : Math.min(1 + 150 / span, Math.max(0, (rT - a.t) / span));
      const goal = a.p.clone().lerp(b.p, f), dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      if (u.pos.distanceTo(goal) > 12) u.pos.copy(goal); else u.pos.lerp(goal, 1 - Math.exp(-dt * 25));
      const yaw = a.yaw + dy * Math.min(1, f); u.yaw += Math.atan2(Math.sin(yaw - u.yaw), Math.cos(yaw - u.yaw)) * (1 - Math.exp(-dt * 25));
      u.pitch += ((a.pitch + (b.pitch - a.pitch) * Math.min(1, f)) - u.pitch) * (1 - Math.exp(-dt * 25)); }
    // (his legs from his pace, eased: not from how far he happened to move this frame)
    N.vs = (N.vs || new THREE.Vector3()).lerp(pace, 1 - Math.exp(-dt * 5));
    const v = u.net.vs.clone(), fw = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw)), rt = new THREE.Vector3(-Math.cos(u.yaw), 0, Math.sin(u.yaw));
    u.speed += (Math.hypot(v.x, v.z) - u.speed) * k; X.animate(u, v.dot(fw), v.dot(rt), u.net.run, false); }
  drawTags(); drawDrones(dt); drawVehicles(dt); drawThreats(dt);
  // (a guest who hasn't heard from the host for a while is told so, not left in a battle that's stopped for him)
  if (role === "guest" && lastSnap && !heardGap && performance.now() - lastSnap > 4000 && !X.S.over) { heardGap = true; X.toast("NOTHING FROM THE HOST. THEIR GAME MIGHT HAVE CLOSED"); console.warn("co-op: no news from the host for 4 s"); }
  sendT -= dt; if (sendT > 0) return; sendT = 0.1;
  if (role === "host") {
    if (!remotes.some(Boolean)) { shots.length = 0; FXQ.length = 0; RELAY.length = 0; return; }
    const x = [...FXQ.splice(0).map(e => [-1, ...e]), ...RELAY.splice(0)], th = threatList();
    const u = X.units.map(o => [id(o), o.team === "red" ? 1 : 0, f2(o.pos.x), f2(o.pos.y), f2(o.pos.z), f2(o.yaw), f2(o.pitch), o.alive ? 1 : 0, o.prone ? 2 : o.crouch ? 1 : 0, o.speed > 3.5 ? 1 : 0, (o.aboard || o.netIn) ? 1 : 0, o.isPlayer ? (RIDE ? [RIDE.owner, RIDE.k, RIDE.i] : 0) : o.ride || 0]);
    // (the vehicles out: the host's own, and each guest's passed on, so every guest sees every one)
    const v = myVehicles().map(r => [id(X.player()), ...r]);
    for (const g of remotes) if (g && g.alive) for (const r of g.netVeh || []) v.push([g.nid, ...r]);
    const d = []; const mine = packDrone(myDrone()); if (mine) d.push([id(X.player()), ...mine]);
    for (const g of remotes) if (g && g.alive && g.netDrone) d.push([g.nid, ...g.netDrone]);
    for (const q of squadDroneList()) d.push([id(q.owner), ...packDrone(q)]);
    // (the mission, twice a second: its words, its marks, its things — missions.js)
    misT = (misT + 1) % 5; const m = misT === 1 && X.mission ? X.mission() : null;
    const ts = Math.round(performance.now());
    R.send(m ? { t: "snap", ts, u, s: shots.splice(0), d, v, x, th, m } : { t: "snap", ts, u, s: shots.splice(0), d, v, x, th });
    // (who's who, every few seconds: a guest who joins late learns every name)
    namesT -= 0.1; if (namesT <= 0) { namesT = 2; R.send({ t: "names", m: [[id(X.player()), myName(), packLook(myLook())], ...remotes.filter(u => u && u.tagName).map(u => [id(u), u.tagName, looks.get(u.seat) || 0])] }); }
  } else {
    const p = X.player(); if (!p) return;
    R.send({ t: "me", ts: Math.round(performance.now()), p: [f2(p.pos.x), f2(p.pos.y), f2(p.pos.z)], y: f2(p.yaw), pi: f2(p.pitch), po: p.prone ? 2 : p.crouch ? 1 : 0, r: p.speed > 3.5 ? 1 : 0, a: p.alive ? 1 : 0, re: reT > 0 ? (reT -= 0.1, 1) : 0, g: X.gunKey(), dr: packDrone(myDrone()) || 0, ab: p.aboard ? 1 : 0, rd: RIDE ? [RIDE.owner, RIDE.k, RIDE.i] : 0, vh: myVehicles(), x: FXQ.splice(0) });
  }
}

// the name over each other player's head: drawn where his head is on screen, while he's in front of the camera
const _v = new THREE.Vector3();
function drawTags() {
  const cam = X.camera && X.camera(); if (!cam) return;
  const live = new Set();
  // (the living only: a man down, or the body left behind when he's back from the base, carries no name)
  for (const u of X.units) { if (!u.tagName || !u.alive || !(u.proxy || u.remote) || u.op.root.visible === false) continue;
    _v.copy(u.pos); _v.y += u.prone ? 0.9 : u.crouch ? 1.6 : 2.05;
    const d = cam.position.distanceTo(_v); _v.project(cam);
    if (_v.z > 1 || d > 220 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
    let el = tags.get(u); if (!el) { el = document.createElement("div"); el.className = "coopTag"; document.body.appendChild(el); tags.set(u, el); }
    live.add(u); if (el.textContent !== u.tagName) el.textContent = u.tagName; el.classList.toggle("down", !u.alive);
    el.style.left = ((_v.x + 1) / 2 * innerWidth).toFixed(1) + "px"; el.style.top = ((1 - _v.y) / 2 * innerHeight).toFixed(1) + "px";
    el.style.opacity = X.S.over ? 0 : Math.max(0.45, 1 - d / 260); el.style.display = ""; }
  for (const [u, el] of tags) if (!live.has(u)) { el.style.display = "none"; if (!X.units.includes(u)) { el.remove(); tags.delete(u); } }
}

// ---- chat: a line typed (Enter) goes to everyone in the battle, shown with the sender's callsign; T held talks
const cleanChat = v => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 120);
export function sendChat(text) {
  const m = cleanChat(text); if (!m || !role) return false;
  if (role === "host") R.send({ t: "chat", n: myName(), m, s: -1 }); else R.send({ t: "chat", m });
  X.chat(myName(), m, true); return true;
}
// a mark of yours, to everyone
export function sendPing(p, k) { if (!role || !R) return; const m = { t: "ping", p: [f2(p.x), f2(p.y), f2(p.z)], k: k ? 1 : 0 };
  if (role === "host") R.send({ ...m, n: myName(), s: -1 }); else R.send(m); }
export const talk = on => { if (role) V.ptt(on); };
export const talking = () => V.isTalking();
// [ : the radio on or off (voice.js)
export const radioOn = () => V.radio();
export const toggleRadio = () => { V.setRadio(!V.radio()); return V.radio(); };
export const leaveVoice = () => V.stop();

// ---- the other players' drones: where each is flying (sent ten times a second with his man), drawn here with its
// props turning and its motors heard; gone a second after the last word of it (landed, lost or gone off)
const DRONES = new Map();   // by the owner's man id
const packDrone = m => m ? [f2(m.p.x), f2(m.p.y), f2(m.p.z), f2(m.q.x), f2(m.q.y), f2(m.q.z), f2(m.q.w), m.recon ? 1 : 0] : null;
function droneSeen(n, r) {
  if (!Array.isArray(r) || r.length < 8) return;
  let D = DRONES.get(n); const recon = !!r[7];
  if (D && D.m.recon !== recon) { D.m.gone(); D = null; }
  if (!D) { D = { m: droneProxy(recon), p: new THREE.Vector3(r[0], r[1], r[2]), q: new THREE.Quaternion() }; D.m.g.position.copy(D.p); DRONES.set(n, D); }
  D.p.set(r[0], r[1], r[2]); D.q.set(r[3], r[4], r[5], r[6]).normalize(); D.t = 0;
}
function drawDrones(dt) {
  const k = 1 - Math.exp(-dt * 12);
  for (const [n, D] of DRONES) {
    D.t += dt; if (D.t > 1 || X.S.over) { D.m.gone(); DRONES.delete(n); continue; }
    const g = D.m.g; g.position.lerp(D.p, k); if (g.position.distanceTo(D.p) > 15) g.position.copy(D.p); g.quaternion.slerp(D.q, k);
    D.m.spin(dt); D.m.snd.at(g.position, 20, 0.5);
  }
}

// ---- a man in a vehicle: not drawn standing where he sits (over the seat, or up in the sky with a helicopter), his gun
// and gloves with him; drawn again when he's out
function inside(u, on) { if (!!u.netIn === on) return; u.netIn = on;
  u.op.root.visible = !on; for (const o of [u.op.gun, u.op.slung, ...Object.values(u.op.gloves || {})]) if (o) o.visible = !on; }
// ---- the other players' vehicles out in the field: each drawn where it's said to be, its rotors turning, its turret
// laid, its engine heard; gone two seconds after the last word of it (back on its bay, or lost)
const VEH = new Map();   // by owner and kind
function vehSeen(n, r) {
  if (!Array.isArray(r) || r.length < 12 || typeof r[0] !== "string") return;
  const key = n + ":" + r[0]; let P = VEH.get(key);
  if (!P) { const m = proxyVehicle(r[0]); if (!m) return; P = { m, p: new THREE.Vector3(r[1], r[2], r[3]), q: new THREE.Quaternion(r[4], r[5], r[6], r[7]).normalize(), spin: 0 };
    m.m.g.position.copy(P.p); m.m.g.quaternion.copy(P.q); VEH.set(key, P); }
  { const now = performance.now(); if (P.at0) { const dtv = (now - P.at0) / 1000; if (dtv > 0.03) P.mv = Math.hypot(r[1] - P.p.x, r[3] - P.p.z) / dtv; } P.at0 = now; }
  P.p.set(r[1], r[2], r[3]); P.q.set(r[4], r[5], r[6], r[7]).normalize(); P.rpm = +r[8] || 0; P.tur = +r[9] || 0; P.gun = +r[10] || 0; P.spd = +r[11] || 0; P.on = r[12] === undefined ? 2 : r[12] ? 1 : 0; P.t = 0;
}
function drawVehicles(dt) {
  const k = 1 - Math.exp(-dt * 10);
  for (const [key, P] of VEH) {
    P.t += dt; if (P.t > 2 || X.S.over) { P.m.gone(); VEH.delete(key); continue; }
    const M = P.m.m, g = M.g; g.position.lerp(P.p, k); if (g.position.distanceTo(P.p) > 20) g.position.copy(P.p); g.quaternion.slerp(P.q, k);
    if (P.m.air) { P.spin += P.rpm * dt * 27; if (M.rotor) M.rotor.rotation.y = P.spin; if (M.tail && M.tailAxis) M.tail.rotateOnAxis(M.tailAxis, dt * 90 * P.rpm);
      P.m.snd.at(g.position, 0, 0.3 * P.rpm, Math.max(0.05, P.rpm)); }
    else { if (M.tur) M.tur.rotation.y = P.tur; if (M.mant) M.mant.rotation.x = -P.gun;
      if (M.wheels) { P.roll = (P.roll || 0) + P.spd / (M.wheelR || 0.465) * dt; for (const w of M.wheels) w.w.rotation.x = P.roll; }
      if (M.tracks) for (const t of M.tracks) t.move(P.spd * dt);
      P.m.snd.at(g.position, P.spd, P.spd > 0.5 ? 0.45 : 0.15, !P.on ? 0 : P.m.k === "tank" ? 0.55 : P.m.k === "m113" ? 1 : 1.8);
      // (her exhaust, as his own machine draws it: out of her pipe's end while her engine runs, dark when he's pulling away)
      const E = M.exhaust; P.exT = (P.exT || 0) - dt;
      if (E && P.on === 1 && P.exT <= 0) { const hard = P.spd > (P.spd0 || 0) + 0.02 && P.spd < 25; P.exT = hard ? 0.07 : 0.22; g.updateMatrixWorld();
        X.FX.exhaust(g.localToWorld(E.p.clone()), hard ? 1 : 0.45, !!M.tracks, E.d.clone().transformDirection(g.matrixWorld)); }
      P.spd0 = P.spd; }
  }
}

// ---- what else the others see happen: blasts, a mortar round's whistle, machine guns' and cannons' rounds
const FXQ = [], RELAY = [];
let MYVER = null, lastSnap = 0, heardGap = false;
const SND_MG = { snd: "m1917", vol: 1.2, suppressed: false }, SND_SVD = { snd: "svd", vol: 1.1, suppressed: false };
function playFx(e) {
  if (!Array.isArray(e) || typeof e[0] !== "string") return; const F = X.FX, V3 = i => new THREE.Vector3(+e[i] || 0, +e[i + 1] || 0, +e[i + 2] || 0);
  if (e[0] === "b") { const p = V3(1), size = Math.min(3, +e[4] || 1); F.blast(p, size, !!e[5]); F.boomSound(p, size); blastFelt(p, size);
    const cam = X.camera && X.camera(); if (cam && X.VIEW) X.VIEW.shake = Math.max(X.VIEW.shake || 0, 2.2 * size * Math.max(0, 1 - cam.position.distanceTo(p) / (60 * size))); }
  else if (e[0] === "w") F.whistleSound(V3(1), 2);
  else if (e[0] === "g") { const a = V3(1), b = V3(4), dir = b.clone().sub(a).normalize();
    F.shotSound(a, e[7] === 2 ? SND_SVD : SND_MG, false); F.flash(a, dir, e[7] === 3 ? 1.8 : 1.1, e[7] === 3 ? 1.3 : 1);
    if (Math.random() < 0.45) F.tracer(a, b); F.impact(b, dir.clone().negate(), "dirt"); }
  else if (e[0] === "k") { const at = V3(1), me = X.player && X.player(); let best = null, bd = 1.6;
    for (const u of X.units) { if (!u.alive || u === me) continue; const d = u.pos.distanceTo(at); if (d < bd) { bd = d; best = u; } }
    if (best && best.op && best.op.bootKick) best.op.bootKick(); if (typeof e[4] === "string" && /^[a-z_0-9]+$/.test(e[4])) F.doorSound(e[4], V3(5), 1); }
  else if (e[0] === "c") { const a = V3(1), b = V3(4), dir = b.clone().sub(a).normalize(); F.flash(a, dir, 4, 1.4); F.boomSound(a, 1.5); F.tracer(a, b); }
  else if (e[0] === "n") { const v = V3(4); if (v.length() < 40) ghostNade(V3(1), v, e[7] === 1); }
  else if (e[0] === "s") popSmoke(V3(1), false);
}
// ---- the versions: both games should be the same one, or they'll differ in what they build and send
function versions(who, theirs) {
  const say = m => { X.toast(m); if (X.chat) X.chat("GAME", m); };
  setTimeout(() => { if (!MYVER) return;
    if (!theirs) say(`${who} IS ON AN OLDER VERSION OF THE GAME. THEY NEED TO RESTART IT TO UPDATE (YOU'RE ON ${MYVER})`);
    else if (theirs !== MYVER) say(`${who} IS ON ${theirs} AND YOU'RE ON ${MYVER}. WHOEVER'S OLDER SHOULD RESTART THE GAME TO UPDATE`); }, 1500);
}
// ---- the host's tank, helicopters and drones, as he sees them: drawn here, eased, gone two seconds after the last word
const THR = new Map();
function threatSeen(r) {
  if (!Array.isArray(r) || r.length < 10 || !"THD".includes(r[0])) return;
  const key = r[0] + r[1]; let P = THR.get(key);
  if (!P) { const m = threatProxy(r[0], !!r[9]); if (!m) return; P = { m, p: new THREE.Vector3(r[2], r[3], r[4]), q: new THREE.Quaternion(), spin: 0, spd: 0 }; m.g.position.copy(P.p); THR.set(key, P); }
  const np = new THREE.Vector3(r[2], r[3], r[4]); P.spd = P.t0 ? np.distanceTo(P.p) / Math.max(0.05, (performance.now() - P.t0) / 1000) : 0; P.t0 = performance.now(); P.p.copy(np); P.t = 0; P.r = r;
  if (r[0] === "T") { P.alive = !!r[9]; if (!P.alive && !P.burnt) { P.burnt = true; P.m.snd.stop(); P.m.g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.35); } }); } }
  else { P.q.set(r[5], r[6], r[7], r[8]).normalize(); P.alive = r[0] === "D" || !!r[9]; }
}
function drawThreats(dt) {
  const k = 1 - Math.exp(-dt * 10);
  for (const [key, P] of THR) {
    P.t += dt; if (P.t > 2 || X.S.over) { P.m.gone(); THR.delete(key); continue; }
    const g = P.m.g, r = P.r; g.position.lerp(P.p, k); if (g.position.distanceTo(P.p) > 25) g.position.copy(P.p);
    if (r[0] === "T") { g.rotation.y = r[5]; g.rotation.x = r[6]; if (P.m.tur) P.m.tur.rotation.y = r[7]; if (P.m.mant) P.m.mant.rotation.x = r[8];
      if (P.alive) P.m.snd.at(g.position, P.spd, P.spd > 0.5 ? 0.6 : 0.2, 0.4, 1.5); }
    else if (r[0] === "H") { g.quaternion.slerp(P.q, k); if (P.m.rot) P.m.rot.rotation.y += dt * 27; if (P.m.tr && P.m.tailAxis) P.m.tr.rotateOnAxis(P.m.tailAxis, dt * 90);
      if (P.alive) P.m.snd.at(g.position, 0, 0.3, 1); }
    else { g.quaternion.slerp(P.q, k); if (P.m.spin) P.m.spin(dt); P.m.snd.at(g.position, 20, 0.5); }
  }
}
