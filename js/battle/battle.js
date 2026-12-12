// PEACEKEEPER — a battle: your squad of four comes in from the tree line to the south and takes the village from the
// men holding it. Third person over the right shoulder; the squad's other three, and every hostile, are AI.
//
//   WASD move · Shift run · C crouch · mouse aim · left button fire · right button aim down the sights · R reload
//   Esc pause.   ?mute silent · ?god can't be hurt · ?noai hostiles hold fire · ?cam=over a look from above
import * as THREE from "three";
import "../rk/aaa.js";
import { setRenderer } from "../rk/core.js";
import { post, renderFrame } from "../rk/post.js";
import { buildWorld, height, COLLIDE, BLOCK, COVER, roadX } from "./world.js";
import { loadOperatorAssets, operatorTemplate, Operator } from "../operator.js";
import * as FX from "./fx.js";

const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const SECTOR = (Q.get("name") || "Kharkiv").toUpperCase(), VILLAGE = "NOVOSELIVKA";
const KIT = (() => { try { return Object.assign({ camo: "marpat", helmet: "camo" }, JSON.parse(localStorage.getItem("peacekeeper.kit") || "{}")); } catch { return { camo: "marpat", helmet: "camo" }; } })();
const GUN = { m4: { name: "M4A1", rpm: 780, dmg: 34, mag: 30, spare: 150, spread: 0.0035, hip: 0.03 }, akm: { name: "AKM", rpm: 600, dmg: 40, mag: 30, spare: 90, spread: 0.006, hip: 0.035 } };
const UP = new THREE.Vector3(0, 1, 0);

let renderer, scene, camera, clock = new THREE.Clock(), sun;
const units = []; let player = null;
const S = { kills: 0, shots: 0, hits: 0, t0: 0, over: false, paused: true, wave2: false, started: false };

// ---------------------------------------------------------------------------------------------------- loading
const LD = { p: 0 };
function ld(p, step) { LD.p = Math.max(LD.p, p); $("ldFill").style.width = (LD.p * 100).toFixed(0) + "%"; $("ldPct").textContent = Math.round(LD.p * 100) + "%"; if (step) $("ldStep").textContent = step; }
const TIPS = ["Move between cover. Out in the open field, you are seen first.", "Crouch behind the sandbags and the walls: it steadies your aim and makes you smaller.",
  "Your squad follows you and fires on what it sees. Stay near them.", "Short bursts. The first round goes where you aim; the fifth does not.", "The hostiles hold the houses. Clear them one by one."];
$("ldTip").textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

async function start() {
  ld(0.04, "STARTING RENDERER");
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  $("view").appendChild(renderer.domElement);
  setRenderer(renderer); post.on = !Q.has("nopost"); post.keepAlpha = false; post.adapt = false;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 900);
  addEventListener("resize", resize); resize();
  ({ sun } = await buildWorld(scene, renderer, ld));
  FX.initFx(scene, camera);
  ld(0.6, "LOADING OPERATORS");
  await loadOperatorAssets();
  ld(0.7, "ISSUING KIT");
  const blue = await operatorTemplate("blue", { camo: KIT.camo, cover: KIT.helmet === "camo" ? null : { tan: 0x9c8a68, black: 0x1d1f22, green: 0x4a5240 }[KIT.helmet] || null, gun: "m4" });
  ld(0.82, "HOSTILE FORCES");
  const red = await operatorTemplate("red", { camo: "flecktarn", cover: 0x4a5240, gun: "akm" });
  ld(0.9, "DEPLOYING SQUAD");
  spawn(blue, red);
  hud(); controls();
  // (a few frames drawn before the curtain lifts, so every shader is compiled behind it)
  renderer.compile(scene, camera);
  for (let i = 0; i < 3; i++) frame();
  ld(1, "READY");
  setTimeout(() => { $("loading").classList.add("done"); pause(true, true); }, 400);
  renderer.setAnimationLoop(frame);
}
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

// ---------------------------------------------------------------------------------------------------- units
class Unit {
  constructor(T, team, name, at, yaw) {
    this.op = new Operator(T, scene); this.team = team; this.name = name; this.hp = 100; this.alive = true;
    this.gun = GUN[T.gun]; this.mag = this.gun.mag; this.spare = this.gun.spare; this.reload = 0; this.cool = 0; this.bloom = 0;
    this.pos = this.op.root.position; this.pos.copy(at); this.pos.y = height(at.x, at.z);
    this.yaw = this.op.yaw = yaw; this.pitch = 0; this.crouch = false; this.vel = new THREE.Vector3(); this.speed = 0; this.step = 0;
    this.ai = { think: Math.random() * 0.3, target: null, react: 0, burst: 0, gap: 0, goal: null, goalT: 0, alert: 0, heard: null, stuck: 0, slot: null };
    this.hurtT = 9;
    units.push(this);
  }
  get eye() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.crouch ? 1.05 : 1.58), this.pos.z); }
  get chest() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.crouch ? 0.85 : 1.3), this.pos.z); }
}
const NAMES = ["HAWK", "MILLER", "REYES", "KOVAL"];
function spawn(blue, red) {
  const z0 = -172, x0 = roadX(z0) + 9;
  player = new Unit(blue, "blue", "YOU", new THREE.Vector3(x0, 0, z0), 0); player.isPlayer = true;
  [[-2.5, -2.5], [2.5, -3], [-1, -5.5]].forEach(([dx, dz], i) => { const u = new Unit(blue, "blue", NAMES[i], new THREE.Vector3(x0 + dx, 0, z0 + dz), 0); u.ai.slot = new THREE.Vector3(dx * 1.4, 0, dz); });
  // the hostiles, at the corners of the houses and behind the sandbags, facing south
  const posts = COVER.filter(c => c.p.z > -75 && c.p.z < 45).sort(() => Math.random() - 0.5), taken = [];
  for (const c of posts) { if (taken.length >= 11) break; if (taken.some(t => t.distanceTo(c.p) < 9)) continue; taken.push(c.p); }
  taken.forEach((p, i) => { const u = new Unit(red, "red", "HOSTILE", p, Math.PI + (Math.random() - 0.5) * 0.8); u.ai.post = p.clone(); u.crouch = !!COVER.find(c => c.p === p && c.low); });
  S.redT = red;
}
function wave2() {
  S.wave2 = true; toast("ENEMY REINFORCEMENTS FROM THE NORTH");
  for (let i = 0; i < 5; i++) { const z = 120 + i * 4, u = new Unit(S.redT, "red", "HOSTILE", new THREE.Vector3(roadX(z) + (i % 2 ? 2 : -2), 0, z), Math.PI); u.ai.alert = 30; u.ai.heard = player.pos.clone(); }
}

// ---------------------------------------------------------------------------------------------------- movement
function blockedAt(x, z, y0, y1, r) { for (const b of COLLIDE) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r && y1 > b.min.y && y0 < b.max.y) return b; return null; }
function move(u, dx, dz) {
  const r = 0.32, y0 = u.pos.y + 0.3, y1 = u.pos.y + 1.6;
  let nx = u.pos.x + dx, nz = u.pos.z + dz;
  // (each box pushes the circle out along its shallowest side)
  for (const b of COLLIDE) {
    if (y1 <= b.min.y || y0 >= b.max.y) continue;
    const cx = Math.max(b.min.x, Math.min(nx, b.max.x)), cz = Math.max(b.min.z, Math.min(nz, b.max.z)), ddx = nx - cx, ddz = nz - cz, d2 = ddx * ddx + ddz * ddz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = cx + ddx / d * r; nz = cz + ddz / d * r; }
    else { const o = [nx - b.min.x, b.max.x - nx, nz - b.min.z, b.max.z - nz], m = Math.min(...o);
      if (m === o[0]) nx = b.min.x - r; else if (m === o[1]) nx = b.max.x + r; else if (m === o[2]) nz = b.min.z - r; else nz = b.max.z + r; }
  }
  for (const o of units) { if (o === u || !o.alive) continue; const ex = nx - o.pos.x, ez = nz - o.pos.z, d = Math.hypot(ex, ez); if (d < 0.6 && d > 1e-4) { nx = o.pos.x + ex / d * 0.6; nz = o.pos.z + ez / d * 0.6; } }
  const lim = 205; nx = Math.max(-lim, Math.min(lim, nx)); nz = Math.max(-lim, Math.min(lim, nz));
  const moved = Math.hypot(nx - u.pos.x, nz - u.pos.z);
  u.pos.x = nx; u.pos.z = nz; u.pos.y = height(nx, nz);
  return moved;
}
// the clip for how he's moving: f, s his speed forward and to his right (m/s)
function animate(u, f, s, run) {
  const sp = Math.hypot(f, s);
  if (u.crouch) u.op.play(sp > 0.3 ? "CrouchWalk" : "Crouch", sp > 0.3 ? Math.sign(f || 1) * sp / 1.3 : 1);
  else if (sp < 0.3) u.op.play("Idle", 1);
  else if (run) u.op.play("Run", sp / 5.2);
  else if (Math.abs(f) >= Math.abs(s) * 0.8) u.op.play("Walk", Math.sign(f) * sp / 1.5);
  else u.op.play("Strafe", -Math.sign(s) * sp / 1.6);
  u.op.lower += ((run ? 1 : 0) - u.op.lower) * 0.15;
  u.step += sp * 0.016 * (run ? 1.3 : 1); if (u.step > 1.6) { u.step = 0; FX.stepSound(u.pos, run); }
}

// ---------------------------------------------------------------------------------------------------- bullets
const _ray = new THREE.Ray(), _hit = new THREE.Vector3(), _box = new THREE.Box3();
// what a line from `o` along `d` meets first within `max` metres: a wall, the ground, or a man (skip: who fired)
function cast(o, d, max, skip, withUnits = true) {
  let best = { t: max, kind: null, point: null, normal: new THREE.Vector3(0, 1, 0), unit: null, head: false };
  _ray.set(o, d);
  for (const b of BLOCK) { _box.min.copy(b.min); _box.max.copy(b.max); const p = _ray.intersectBox(_box, _hit); if (!p) continue; const t = p.distanceTo(o);
    if (t < best.t) { best = { t, kind: b.kind, point: p.clone(), normal: boxNormal(p, b), unit: null, head: false }; } }
  // the ground: stepped along, then the crossing found by halves
  { let prev = 0, step = 1.5; for (let t = step; t < best.t; t += step) { const p = o.clone().addScaledVector(d, t);
      if (p.y < height(p.x, p.z)) { let a = prev, b = t; for (let i = 0; i < 10; i++) { const m = (a + b) / 2, q = o.clone().addScaledVector(d, m); if (q.y < height(q.x, q.z)) b = m; else a = m; }
        best = { t: b, kind: "dirt", point: o.clone().addScaledVector(d, b), normal: new THREE.Vector3(0, 1, 0), unit: null, head: false }; break; }
      prev = t; if (t > 40) step = 3; } }
  if (withUnits) for (const u of units) {
    if (u === skip || !u.alive) continue;
    const h = u.op.head(new THREE.Vector3()), feet = u.pos.y + 0.15, top = h.y - 0.12;
    // (the head: a ball; the body: an upright capsule)
    const ht = raySphere(o, d, h, 0.13); if (ht !== null && ht < best.t) best = { t: ht, kind: "flesh", point: o.clone().addScaledVector(d, ht), normal: d.clone().negate(), unit: u, head: true };
    const bt = rayCapsule(o, d, u.pos.x, u.pos.z, feet, top, 0.27); if (bt !== null && bt < best.t) best = { t: bt, kind: "flesh", point: o.clone().addScaledVector(d, bt), normal: d.clone().negate(), unit: u, head: false };
  }
  return best;
}
function boxNormal(p, b) { const e = 0.01;
  if (Math.abs(p.x - b.min.x) < e) return new THREE.Vector3(-1, 0, 0); if (Math.abs(p.x - b.max.x) < e) return new THREE.Vector3(1, 0, 0);
  if (Math.abs(p.z - b.min.z) < e) return new THREE.Vector3(0, 0, -1); if (Math.abs(p.z - b.max.z) < e) return new THREE.Vector3(0, 0, 1); return new THREE.Vector3(0, 1, 0); }
function raySphere(o, d, c, r) { const oc = o.clone().sub(c), b = oc.dot(d), q = oc.lengthSq() - r * r, h = b * b - q; if (h < 0) return null; const t = -b - Math.sqrt(h); return t > 0 ? t : null; }
function rayCapsule(o, d, cx, cz, y0, y1, r) {
  // (the circle in plan, then the height checked)
  const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z; if (a < 1e-8) return null;
  const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, h = b * b - a * c; if (h < 0) return null;
  const t = (-b - Math.sqrt(h)) / a; if (t <= 0) return null; const y = o.y + d.y * t; return y > y0 && y < y1 ? t : null;
}
function fire(u, aimPoint, spread) {
  if (u.reload > 0 || u.cool > 0 || !u.alive) return false;
  if (u.mag <= 0) { if (u.isPlayer) { FX.clickSound("empty"); u.cool = 0.25; } return false; }
  u.mag--; u.cool = 60 / u.gun.rpm; u.op.kick = 1;
  const m = u.op.muzzle(new THREE.Vector3());
  const dir = aimPoint.clone().sub(m).normalize();
  // (the spread: a random turn inside a cone)
  const s = spread + u.bloom; const r1 = Math.random() * Math.PI * 2, r2 = Math.sqrt(Math.random()) * s;
  const side = new THREE.Vector3().crossVectors(dir, UP).normalize(), up2 = new THREE.Vector3().crossVectors(side, dir);
  dir.addScaledVector(side, Math.cos(r1) * r2).addScaledVector(up2, Math.sin(r1) * r2).normalize();
  u.bloom = Math.min(0.03, u.bloom + (u.isPlayer ? 0.0025 : 0.004));
  FX.flash(m, dir); FX.shotSound(m, u.gun === GUN.akm, u.isPlayer);
  const h = cast(m, dir, 400, u);
  const end = h.point || m.clone().addScaledVector(dir, 400);
  // (tracers: every other round of theirs, one in three of ours, lit from a few metres out)
  if (Math.random() < (u.team === "red" ? 0.5 : 0.33) && h.t > 12) FX.tracer(m.clone().addScaledVector(dir, u.isPlayer ? 9 : 3), end);
  if (h.point) FX.impact(h.point, h.normal, h.kind);
  // (a round past your ear: the snap)
  if (!u.isPlayer && player.alive) { const c = camera.position, toC = c.clone().sub(m), along = toC.dot(dir); if (along > 0 && along < h.t) { const miss = toC.clone().addScaledVector(dir, -along).length(); if (miss < 2.5 && h.unit !== player) FX.snapSound(c); } }
  if (u.isPlayer) S.shots++;
  S.loud = true;
  if (h.unit) hurt(h.unit, h.head ? 100 : u.gun.dmg * (0.85 + Math.random() * 0.3), u);
  // (everyone in earshot knows where the shooting is)
  for (const o of units) if (o.team !== u.team && o.alive && !o.isPlayer && o.pos.distanceTo(m) < 90) { o.ai.alert = Math.max(o.ai.alert, 12); o.ai.heard = m.clone(); }
  for (const o of units) if (o.team !== u.team && o.alive && !o.isPlayer && o.pos.distanceTo(end) < 6) { o.ai.alert = Math.max(o.ai.alert, 12); o.ai.heard = m.clone(); o.ai.suppress = 1.2; }
  return true;
}
function hurt(v, dmg, by) {
  if (!v.alive || (v.isPlayer && Q.has("god"))) return;
  if (v.team === by.team && !v.isPlayer && !by.isPlayer) return;   // (the AI doesn't shoot its own)
  // (the AI's rounds hurt the squad less than yours hurt them: a few hits to go down, time to get to cover)
  if (v.team === "blue" && !by.isPlayer) dmg *= v.isPlayer ? 0.4 : 0.35;
  v.hp -= dmg; v.hurtT = 0;
  if (v.isPlayer) { damageFlash(by.pos); }
  if (by.isPlayer) { S.hits++; FX.hitSound(); hitMark(v.hp <= 0); }
  v.ai.alert = 20; v.ai.heard = by.pos.clone();
  if (v.hp <= 0) {
    v.alive = false; v.op.ground = v.pos.y; v.op.die(by.pos);
    feed(by, v);
    if (by.isPlayer) S.kills++;
    if (v.isPlayer) setTimeout(() => end(false), 2600);
    const left = units.filter(o => o.team === "red" && o.alive).length;
    if (!S.wave2 && left <= 3) wave2();
    else if (S.wave2 && left === 0) setTimeout(() => end(true), 1800);
    updateHud();
  }
}

// ---------------------------------------------------------------------------------------------------- AI
// (the shelter belt along z = -150 hides whoever is behind it from whoever is in front, but at the road's gap)
const BELT = -150;
const visible = (u, o) => { const e = u.eye, c = o.chest;
  if ((e.z - BELT) * (c.z - BELT) < 0) { const t = (BELT - e.z) / (c.z - e.z), x = e.x + (c.x - e.x) * t; if (Math.abs(x - roadX(BELT)) > 4) return false; }
  const d = c.clone().sub(e), dist = d.length(); d.normalize(); const h = cast(e, d, dist, u, false); return !h.point; };
function think(u, dt) {
  const A = u.ai, enemies = units.filter(o => o.alive && o.team !== u.team);
  A.alert = Math.max(0, A.alert - dt); A.suppress = Math.max(0, (A.suppress || 0) - dt);
  A.think -= dt;
  if (A.think <= 0) {
    A.think = 0.25 + Math.random() * 0.15;
    // the nearest enemy he can see: in front of him, or anywhere once he's alert, or close
    let best = null, bd = 1e9;
    const range = u.team === "red" ? (A.alert > 0 ? 130 : 95) : 120, fwd = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));
    for (const o of enemies) { const d = o.pos.distanceTo(u.pos); if (d > range || d > bd) continue;
      const to = o.pos.clone().sub(u.pos).setY(0).normalize(); if (to.dot(fwd) < -0.2 && A.alert <= 0 && d > 14) continue;
      // (a man in the open and moving is seen sooner; a crouching one in the grass at long range, later)
      if (d > 70 && o.crouch && o.speed < 0.5 && Math.random() < 0.6) continue;
      if (visible(u, o)) { best = o; bd = d; } }
    if (best && best !== A.target) { A.react = (u.team === "red" ? 0.6 : 0.35) + Math.random() * 0.6 + bd / 200; A.burst = 0; }
    if (best) { A.lastSeen = best.pos.clone(); A.alert = Math.max(A.alert, 15); }
    A.target = best;
  }
  const T = A.target && A.target.alive ? A.target : null;
  // where to go
  let goal = null, run = false;
  if (u.team === "blue") {
    // (with the squad leader: a slot beside and behind him, turned with him)
    const slot = A.slot.clone().applyAxisAngle(UP, player.yaw).add(player.pos);
    const d = slot.distanceTo(u.pos); if (d > 2.2) { goal = slot; run = d > (T ? 16 : 9); }
    u.crouch = !!T && d < 6 && player.crouch;
  } else if (T || A.alert > 0) {
    // (a hostile engaged moves now and then to another corner or bag-wall near him, away from the side he's taking fire)
    A.goalT -= dt;
    if (A.goalT <= 0) { A.goalT = 7 + Math.random() * 9;
      const from = T ? T.pos : (A.heard || u.pos), here = A.post || u.pos;
      const opts = COVER.filter(c => c.p.distanceTo(here) < 22 && c.p.distanceTo(from) > 18 && !units.some(o => o !== u && o.alive && o.ai.goal && o.ai.goal.distanceTo(c.p) < 3));
      A.goal = opts.length ? opts[Math.floor(Math.random() * opts.length)].p.clone() : null; if (A.goal) A.post = A.goal.clone();
      // (the second wave comes straight on toward the fight)
      if (!A.goal && S.wave2 && u.pos.z > 60) A.goal = (A.heard || player.pos).clone().lerp(u.pos, 0.6);
    }
    if (A.goal && A.goal.distanceTo(u.pos) > 1) { goal = A.goal; run = true; } else { A.goal = null; u.crouch = !!COVER.find(c => c.low && c.p.distanceTo(u.pos) < 1.5) || (!!T && Math.random() < 0.002 ? !u.crouch : u.crouch); }
  }
  // moving
  let f = 0, s = 0;
  if (goal) {
    const to = goal.clone().sub(u.pos).setY(0), d = to.length(); to.normalize();
    if (A.stuck > 0) { to.applyAxisAngle(UP, A.stuckDir); A.stuck -= dt; }
    const sp = run ? 4.6 : 2.2;
    if (!T || run) u.crouch = false;
    const moved = move(u, to.x * sp * dt, to.z * sp * dt);
    if (moved < sp * dt * 0.2 && A.stuck <= 0) { A.stuck = 0.8; A.stuckDir = Math.random() < 0.5 ? 1.3 : -1.3; }
    u.speed = moved / dt;
    // (he faces where he's going unless there's someone to shoot)
    if (!T) turnTo(u, Math.atan2(to.x, to.z), dt * 5);
    const fw = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw)), rt = new THREE.Vector3(-Math.cos(u.yaw), 0, Math.sin(u.yaw));
    f = to.dot(fw) * u.speed; s = to.dot(rt) * u.speed;
  } else { u.speed = 0; move(u, 0, 0); if (!T && A.heard && A.alert > 0) turnTo(u, Math.atan2(A.heard.x - u.pos.x, A.heard.z - u.pos.z), dt * 2); }
  animate(u, f, s, run && !T);
  // shooting
  if (T) {
    const c = T.chest, to = c.clone().sub(u.eye); const want = Math.atan2(to.x, to.z);
    turnTo(u, want, dt * 6); u.pitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    A.react -= dt; A.gap -= dt;
    const onTarget = Math.abs(angDiff(u.yaw, want)) < 0.12;
    if (u.mag <= 0 && u.reload <= 0) { u.reload = 2.4; }
    // (the squad holds its fire until the shooting starts: you open it, or they're seen)
    if (A.react <= 0 && onTarget && A.gap <= 0 && !(Q.has("noai") && u.team === "red") && (u.team === "red" || S.loud)) {
      if (A.burst <= 0) A.burst = 3 + Math.floor(Math.random() * 4);
      if (u.cool <= 0 && fire(u, c, (u.team === "red" ? 0.02 + c.distanceTo(u.pos) * 0.00028 : 0.01 + c.distanceTo(u.pos) * 0.00012) + (T.speed > 1 ? 0.014 : 0) + (A.suppress > 0 ? 0.025 : 0) + (T.crouch ? 0.006 : 0))) {
        if (--A.burst <= 0) A.gap = 0.45 + Math.random() * 1.0 + (u.team === "red" ? 0.3 : 0); }
    }
  } else { u.pitch *= 0.95; }
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
function turnTo(u, want, k) { u.yaw += angDiff(u.yaw, want) * Math.min(1, k); }

// ---------------------------------------------------------------------------------------------------- the player
const IN = { keys: {}, fire: false, aim: false, dx: 0, dy: 0 };
const VIEW = { yaw: 0, pitch: 0.02, aimK: 0, shake: 0, side: 1 };
function controls() {
  const cv = renderer.domElement;
  addEventListener("keydown", e => { IN.keys[e.code] = true;
    if (e.code === "KeyC" && !S.paused) player.crouch = !player.crouch;
    if (e.code === "KeyR" && !S.paused) reload(player);
    if (e.code === "KeyV" && !S.paused) VIEW.side *= -1; });
  addEventListener("keyup", e => { IN.keys[e.code] = false; });
  cv.addEventListener("mousedown", e => { if (S.paused || S.over) return; if (document.pointerLockElement !== cv) { cv.requestPointerLock(); return; } if (e.button === 0) IN.fire = true; if (e.button === 2) IN.aim = true; FX.startAudio(); });
  addEventListener("mouseup", e => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.aim = false; });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  addEventListener("mousemove", e => { if (document.pointerLockElement !== cv) return; IN.dx += e.movementX; IN.dy += e.movementY; });
  document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== cv && !S.over && !S.paused) pause(true); });
  $("resume").addEventListener("click", () => { pause(false); });
  $("leave").addEventListener("click", () => leave());
  $("again").addEventListener("click", () => location.reload());
  $("back").addEventListener("click", () => leave());
}
function leave() { location.href = "index.html" + (Q.has("mute") ? "?mute" : ""); }
function pause(on, first = false) {
  S.paused = on; $("pause").classList.toggle("on", on);
  $("pauseTitle").textContent = first ? VILLAGE : "PAUSED"; $("resume").textContent = first ? "DEPLOY" : "RESUME";
  $("pauseSub").textContent = first ? `${SECTOR} SECTOR · SECURE THE VILLAGE · ELIMINATE ALL HOSTILE FORCES` : "";
  if (!on) { FX.startAudio(); renderer.domElement.requestPointerLock(); if (!S.started) { S.started = true; S.t0 = performance.now(); } }
  else { IN.fire = IN.aim = false; if (document.pointerLockElement) document.exitPointerLock(); }
}
function reload(u) { if (u.reload > 0 || u.mag === u.gun.mag || u.spare <= 0) return; u.reload = 2.2; if (u.isPlayer) FX.clickSound("reload"); }
function playerUpdate(dt) {
  const u = player; if (!u.alive) { u.op.update(dt); return; }
  const sens = 0.0022 * (IN.aim ? 0.55 : 1);
  VIEW.yaw -= IN.dx * sens; VIEW.pitch = Math.max(-1.2, Math.min(1.1, VIEW.pitch - IN.dy * sens)); IN.dx = IN.dy = 0;
  const k = IN.keys, fwdIn = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), sideIn = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
  const run = (k.ShiftLeft || k.ShiftRight) && fwdIn > 0 && !IN.aim && !IN.fire;
  if (run) u.crouch = false;
  const sp = run ? 5.6 : u.crouch ? 1.5 : IN.aim ? 2.0 : 2.8;
  const len = Math.hypot(fwdIn, sideIn) || 1;
  const fw = new THREE.Vector3(Math.sin(VIEW.yaw), 0, Math.cos(VIEW.yaw)), rt = new THREE.Vector3(-Math.cos(VIEW.yaw), 0, Math.sin(VIEW.yaw));
  const want = fw.clone().multiplyScalar(fwdIn / len * sp).addScaledVector(rt, sideIn / len * sp);
  u.vel.lerp(want, Math.min(1, dt * 10));
  const moved = move(u, u.vel.x * dt, u.vel.z * dt); u.speed = moved / dt;
  u.yaw = VIEW.yaw; u.pitch = VIEW.pitch;
  animate(u, u.vel.dot(fw), u.vel.dot(rt), run);
  VIEW.aimK += ((IN.aim ? 1 : 0) - VIEW.aimK) * Math.min(1, dt * 12);
  // firing at what's under the crosshair
  if (u.reload > 0) { u.reload -= dt; if (u.reload <= 0) { const n = Math.min(u.gun.mag - u.mag, u.spare); u.mag += n; u.spare -= n; } }
  if (IN.fire && u.reload <= 0) {
    if (u.mag <= 0) { if (u.cool <= 0) { reload(u); } }
    else { const aimPt = crosshairPoint(); const spread = (IN.aim ? u.gun.spread : u.gun.hip) + (u.speed > 0.5 ? 0.008 : 0) * (IN.aim ? 0.4 : 1) - (u.crouch ? 0.002 : 0);
      if (fire(u, aimPt, Math.max(0.001, spread))) { VIEW.pitch += 0.0045 + Math.random() * 0.002; VIEW.yaw += (Math.random() - 0.5) * 0.003; VIEW.shake = 1; } }
  }
  // (out of the fight for a few seconds, he gets his breath and his wounds stop telling)
  u.hurtT += dt; if (u.hurtT > 5 && u.hp < 100) u.hp = Math.min(100, u.hp + dt * 12);
}
function crosshairPoint() {
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), o = camera.position.clone();
  const start = o.clone().addScaledVector(d, camera.position.distanceTo(player.eye) * 0.9);
  const h = cast(start, d, 400, player); return h.point || o.addScaledVector(d, 400);
}
function placeCamera(dt) {
  const u = player, a = VIEW.aimK;
  const pivot = new THREE.Vector3(u.pos.x, u.pos.y + (u.crouch ? 1.15 : 1.62), u.pos.z);
  const dir = new THREE.Vector3(Math.sin(VIEW.yaw) * Math.cos(VIEW.pitch), Math.sin(VIEW.pitch), Math.cos(VIEW.yaw) * Math.cos(VIEW.pitch));
  const right = new THREE.Vector3(-Math.cos(VIEW.yaw), 0, Math.sin(VIEW.yaw));
  const back = 2.7 - a * 1.15, side = (0.62 + a * 0.1) * VIEW.side;
  const want = pivot.clone().addScaledVector(dir, -back).addScaledVector(right, side).addScaledVector(UP, 0.12 + a * 0.08);
  if (!u.alive) want.copy(pivot).addScaledVector(dir, -4).addScaledVector(UP, 1.5);
  // (pulled in where a wall would come between him and the camera)
  const off = want.clone().sub(pivot), dl = off.length(); off.normalize();
  const h = cast(pivot, off, dl + 0.3, u, false); if (h.point) want.copy(pivot).addScaledVector(off, Math.max(0.3, h.t - 0.3));
  want.y = Math.max(want.y, height(want.x, want.z) + 0.3);
  camera.position.copy(want);
  VIEW.shake = Math.max(0, VIEW.shake - dt * 10);
  camera.lookAt(want.clone().add(dir));
  if (VIEW.shake) camera.rotateZ((Math.random() - 0.5) * 0.004 * VIEW.shake);
  camera.fov = 62 - a * 24; camera.updateProjectionMatrix();
  // the sun's shadow box follows him
  sun.target.position.set(u.pos.x, u.pos.y, u.pos.z + 20); sun.position.copy(sun.target.position).add(new THREE.Vector3(-60, 90, -50));
  // (aiming: the man faded a little where he'd block the view)
}

// ---------------------------------------------------------------------------------------------------- each frame
let lastHud = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!S.paused) {
    playerUpdate(dt);
    for (const u of units) {
      u.cool = Math.max(0, u.cool - dt); u.bloom = Math.max(0, u.bloom - dt * (u.isPlayer && !IN.fire ? 0.08 : 0.04));
      if (u.isPlayer) continue;
      if (!u.alive) { u.op.update(dt); continue; }
      if (u.reload > 0) { u.reload -= dt; if (u.reload <= 0) u.mag = u.gun.mag; }
      think(u, dt);
    }
  }
  for (const u of units) { if (u.alive || u.isPlayer) { u.op.yaw = u.yaw; u.op.pitch = u.pitch; } if (u.alive) u.op.update(S.paused ? 0 : dt); }
  if (player) placeCamera(dt);
  if (Q.get("cam") === "over" && player) { camera.position.set(player.pos.x + 30, player.pos.y + 40, player.pos.z - 30); camera.lookAt(player.pos); }
  if (window.__camHook) window.__camHook(camera);
  FX.updateFx(dt);
  for (const m of [scene.userData.grassMat, scene.userData.leafMat]) if (m && m.userData.sh) m.userData.sh.uniforms.uT.value += dt;
  renderFrame(scene, camera);
  const now = performance.now(); if (now - lastHud > 90) { lastHud = now; updateHud(); }
  markers();
}

// ---------------------------------------------------------------------------------------------------- HUD
function hud() {
  $("obj").textContent = `SECURE ${VILLAGE}`; $("gunName").textContent = GUN.m4.name;
  // (the compass strip: 4 px a degree, a tick every 15, the quarters named)
  const cv = document.createElement("canvas"); cv.width = 1440; cv.height = 22; const c = cv.getContext("2d");
  c.fillStyle = "#f4f5f7"; c.font = "500 12px Oswald, sans-serif"; c.textAlign = "center";
  const NAME = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = 0; d < 360; d += 15) { const x = d * 4; if (NAME[d] !== undefined) c.fillText(NAME[d], x, 13); else c.fillRect(x - 0.5, 5, 1, d % 45 ? 6 : 9); }
  $("compass").style.backgroundImage = `url(${cv.toDataURL()})`;
  updateHud();
}
function updateHud() {
  if (!player) return;
  const red = units.filter(u => u.team === "red" && u.alive).length;
  $("objSub").textContent = `HOSTILES REMAINING: ${red}${S.wave2 ? "" : "+"}`;
  $("ammo").textContent = player.mag; $("spare").textContent = player.spare;
  $("ammo").classList.toggle("low", player.mag <= 5);
  $("reloadHint").classList.toggle("on", player.alive && player.mag === 0 && player.reload <= 0);
  $("reloading").classList.toggle("on", player.reload > 0);
  $("hpFill").style.width = Math.max(0, player.hp) + "%"; $("hp").classList.toggle("low", player.hp < 35);
  $("hurt").style.opacity = Math.max(0, (60 - player.hp) / 60) * 0.85;
  // the squad
  $("squad").innerHTML = units.filter(u => u.team === "blue" && !u.isPlayer).map(u => `<div class="sq${u.alive ? "" : " kia"}"><b>${u.name}</b><i style="width:${Math.max(0, u.hp)}%"></i><span>${u.alive ? (u.ai.target ? "ENGAGING" : "OK") : "KIA"}</span></div>`).join("");
  // compass
  const deg = ((-VIEW.yaw * 180 / Math.PI) % 360 + 360) % 360;
  $("compass").style.backgroundPositionX = `${-deg * 4 + 200}px`; $("heading").textContent = String(Math.round(deg)).padStart(3, "0");
  const sp = (IN.aim ? 6 : 16) + player.bloom * 600 + (player.speed > 0.5 ? 10 : 0);
  $("cross").style.setProperty("--s", sp.toFixed(1) + "px"); $("cross").classList.toggle("aim", IN.aim);
}
// the squad's names over their heads
function markers() {
  const box = $("marks"); if (!box.children.length) for (const u of units) if (u.team === "blue" && !u.isPlayer) { const d = document.createElement("div"); d.className = "mk"; d.textContent = u.name; box.appendChild(d); u.mk = d; }
  for (const u of units) { if (!u.mk) continue; const p = u.op.head(new THREE.Vector3()); p.y += 0.45; const v = p.clone().project(camera);
    const on = u.alive && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !S.paused;
    u.mk.style.display = on ? "block" : "none"; if (on) { u.mk.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px) translate(-50%, -100%)`; u.mk.style.opacity = Math.max(0.35, 1 - p.distanceTo(camera.position) / 60); } }
}
let hmT = 0; function hitMark(kill) { const h = $("hitmark"); h.classList.remove("on", "kill"); void h.offsetWidth; h.classList.add("on"); if (kill) h.classList.add("kill"); clearTimeout(hmT); hmT = setTimeout(() => h.classList.remove("on", "kill"), 220); }
function damageFlash(from) {
  const d = $("dmg"), to = from.clone().sub(player.pos), a = Math.atan2(to.x, to.z) - VIEW.yaw;
  d.style.transform = `rotate(${-a * 180 / Math.PI}deg)`; d.classList.remove("on"); void d.offsetWidth; d.classList.add("on");
}
function feed(by, v) {
  const row = document.createElement("div"); row.className = "kf" + (by.isPlayer ? " me" : "");
  row.innerHTML = `<b class="${by.team}">${by.name}</b> <span>${by.gun.name}</span> <b class="${v.team}">${v.name}</b>`;
  $("feed").prepend(row); setTimeout(() => row.remove(), 6000);
}
let toastT = 0; function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 3800); }
function end(won) {
  if (S.over) return; S.over = true; IN.fire = false; if (document.pointerLockElement) document.exitPointerLock();
  const secs = Math.round((performance.now() - S.t0) / 1000);
  $("endTitle").textContent = won ? "SECTOR SECURED" : "KILLED IN ACTION"; $("end").classList.toggle("won", won);
  $("endSub").textContent = won ? `${VILLAGE} IS HELD. THE ${SECTOR} FRONT MOVES EAST.` : `${VILLAGE} REMAINS IN HOSTILE HANDS.`;
  $("stats").innerHTML = [["KILLS", S.kills], ["ACCURACY", S.shots ? Math.round(S.hits / S.shots * 100) + "%" : "—"], ["TIME", `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`], ["SQUAD", units.filter(u => u.team === "blue" && u.alive).length + "/4"]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join("");
  $("end").classList.add("on");
  try { const k = "peacekeeper.record"; const r = JSON.parse(localStorage.getItem(k) || "{}"); r.battles = (r.battles || 0) + 1; r.kills = (r.kills || 0) + S.kills; if (won) r.won = (r.won || 0) + 1; localStorage.setItem(k, JSON.stringify(r)); } catch {}
}

// the debug handle (as the menu has __pm)
window.__bt = { get player() { return player; }, units, S, VIEW, IN, get camera() { return camera; }, get scene() { return scene; }, cast, pause, end, THREE };
start().catch(e => { console.error(e); $("ldStep").textContent = "FAILED: " + e.message; });
