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
// The fight's ground has an edge: past LIMIT the radio calls you back, at EDGE nothing goes further.
import * as THREE from "three";
import * as FX from "./fx.js";
import * as V from "./vehicles.js";
import { height, MOTOR, BLOCK, COLLIDE, LIMIT, EDGE, roadX } from "./world.js";
import { explode, TARGETS } from "./threats.js";

let B = null;
const UP = new THREE.Vector3(0, 1, 0), R = Math.random, G = 9.81;
const DV = { heli: null, tank: null, in: null, posts: [], cool: { heli: 0, tank: 0 }, el: null, warn: 0, look: 0 };
if (typeof window !== "undefined") window.__dv = DV;

export function initDrive(ctx) {
  B = ctx;
  if (MOTOR.heli) DV.posts.push(post("heli", MOTOR.pad.x + 12.5, MOTOR.pad.z - 2, "HELIPAD"));
  if (MOTOR.tank) DV.posts.push(post("tank", MOTOR.lot.x - 2, MOTOR.lot.z + 9.5, "MOTOR POOL"));
  if (MOTOR.heli) helipad();
  if (MOTOR.tank) lot();
}
export const driving = () => !!DV.in;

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
  m.position.set(x, y + 0.02, z); m.receiveShadow = true; B.scene.add(m);
  // (the windsock on its pole at the pad's corner)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5, 8), new THREE.MeshStandardMaterial({ color: 0x8a8a84, metalness: 0.6, roughness: 0.4 }));
  pole.position.set(x - 9.5, height(x - 9.5, z + 9.5) + 2.5, z + 9.5); pole.castShadow = true; B.scene.add(pole);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.12, 1.8, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8692e, roughness: 0.85, side: THREE.DoubleSide }));
  sock.rotation.z = Math.PI / 2 - 0.25; sock.position.set(x - 8.6, pole.position.y + 2.3, z + 9.5); B.scene.add(sock);
}
function lot() {
  const { x, z } = MOTOR.lot, y = height(x, z);
  const t = canvasTex(512, 384, (c, w, h) => {
    c.fillStyle = "#6a655b"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 70 + R() * 80; c.fillStyle = `rgba(${v},${v - 4},${v - 10},.5)`; c.fillRect(R() * w, R() * h, 2 + R() * 3, 2 + R() * 3); }
    c.fillStyle = "rgba(230,226,210,.7)"; for (const px of [0.06, 0.5, 0.94]) c.fillRect(px * w - 4, h * 0.08, 8, h * 0.84);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(18, 0.16, 13.5), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  m.position.set(x, y - 0.02, z); m.receiveShadow = true; B.scene.add(m);
}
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
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); B.scene.add(g);
  return { kind, p: new THREE.Vector3(x, y, z) };
}

// ---------------------------------------------------------------------------------------------------- calling one in
function spawn(kind) {
  if (kind === "heli") {
    const m = V.heli("ua"); if (!m) { B.toast("NO HELICOPTER ON THIS FRONT"); return; }
    const { x, z } = MOTOR.pad, y = height(x, z) + 0.17;
    m.g.position.set(x, y, z); B.scene.add(m.g);
    DV.heli = vehicle({ kind, m, hp: 100, r: 4.6, air: true, centre: new THREE.Vector3(0, 2.1, 0.5),
      vel: new THREE.Vector3(), w: new THREE.Vector3(), q: m.g.quaternion, coll: 0, rpm: 0, stick: new THREE.Vector2(), ground: true, crew: [0, 0], crewN: [0, 0], gunT: 0,
      snd: FX.engineLoop("heli"), aboard: [] });
    B.toast("THE HELICOPTER IS ON THE PAD · F BESIDE HER TO GET IN");
  } else {
    const m = V.tank(); if (!m) { B.toast("NO TANK ON THIS FRONT"); return; }
    const { x, z } = MOTOR.lot; m.g.position.set(x, height(x, z), z); m.g.rotation.y = 0; B.scene.add(m.g);
    DV.tank = vehicle({ kind, m, hp: 100, r: 3.4, air: false, centre: new THREE.Vector3(0, 1.3, 0), armour: true,
      yaw: 0, speed: 0, tur: 0, gun: 0, reload: 0, coax: 0, snd: FX.engineLoop("tank") });
    B.toast("THE TANK IS ON THE LOT · F BESIDE IT TO GET IN");
  }
  FX.radioSound();
}
// what every vehicle of yours is, to the rest of the battle: a target the enemy can hit (rounds, blasts), on your side
function vehicle(o) {
  const v = Object.assign(o, { alive: true, team: "blue", name: o.kind === "heli" ? "YOUR HELICOPTER" : "YOUR TANK", pos: new THREE.Vector3(), crouch: false, speedNow: 0,
    get chest() { return this.pos.clone(); } });
  v.top = () => v.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
  v.onHit = (dmg, by) => { if (!v.alive || (by && by.team === "blue")) return; hurtV(v, v.air ? dmg * 0.045 : 0, by); };
  v.onBlast = p => { if (!v.alive) return; const d = v.pos.distanceTo(p); hurtV(v, (v.air ? 55 : 24) * Math.max(0.25, 1 - d / 8), null); };
  v.strike = p => { hurtV(v, v.air ? 120 : 45, null); explode(p, 5, 80, { team: "red", name: "FPV", pos: p, isPlayer: false, ai: {} }, 0.9); };
  place(v); TARGETS.push(v);
  return v;
}
function place(v) { v.pos.copy(v.centre).applyQuaternion(v.m.g.quaternion).add(v.m.g.position); }
function hurtV(v, dmg, by) {
  if (dmg <= 0) return; v.hp -= dmg;
  if (DV.in === v) { B.VIEW.shake = Math.max(B.VIEW.shake, Math.min(1.5, dmg * 0.05)); if (B.damageFlash && by) B.damageFlash(by.pos); }
  if (v.hp <= 0) wreck(v, by);
  else if (v.hp < 35 && !v.smoking) { v.smoking = true; if (DV.in === v) B.toast(v.air ? "WARNING · SHE'S HIT BAD · PUT HER DOWN" : "THE TANK IS BADLY HIT"); }
}
function wreck(v, by) {
  if (!v.alive) return;
  if (v.air && !v.falling && !v.ground) { v.falling = true; v.hp = 0; if (DV.in === v) B.toast("THE TAIL ROTOR'S GONE · BRACE"); return; }
  v.alive = false; v.snd.stop();
  const p = v.pos.clone();
  explode(p, v.air ? 12 : 9, 140, { team: "red", name: "WRECK", pos: p, isPlayer: false, ai: {} }, v.air ? 2.4 : 2.0);
  B.S.threats.wrecks.push({ p: p.clone().add(new THREE.Vector3(0, 1.5, 0)), t: 0, burn: 150, k: 1.3 });
  v.m.g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color && o.material.color.multiplyScalar(0.3); } });
  const P = B.player();
  if (v.aboard) for (const u of v.aboard) { u.aboard = null; u.op.root.visible = true; B.kill(u, null); }
  if (DV.in === v) {
    getOut(true);
    // (out of a tank you get, hurt; out of a helicopter that hit the ground, you don't)
    if (v.air) B.kill(P, null); else { P.hp = Math.min(P.hp, 30); P.bleed = Math.max(P.bleed, 1.2); B.toast("THE TANK IS BURNING · YOU GOT OUT"); }
  }
  DV.cool[v.kind] = 45; DV[v.kind] = null;
}

// ---------------------------------------------------------------------------------------------------- F
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
function nearVehicle() {
  const P = B.player();
  for (const v of [DV.heli, DV.tank]) if (v && v.alive && near(P.pos, v.m.g.position, v.air ? 7.5 : 5.5) && Math.abs(P.pos.y - v.m.g.position.y) < 3) return v;
  return null;
}
function nearPost() { const P = B.player(); return DV.posts.find(p => near(P.pos, p.p, 2.6)) || null; }
// the words under the crosshair when F would do something here (null when it wouldn't)
export function drivePrompt() {
  if (!B || !B.player()) return null;
  if (DV.in) return canLeave(DV.in) ? `<b>F</b> GET OUT` : null;
  const v = nearVehicle(); if (v) return `<b>F</b> ${v.air ? "FLY THE HELICOPTER" : "DRIVE THE TANK"}`;
  const p = nearPost(); if (p) { const k = p.kind, cool = DV.cool[k];
    return DV[k] ? `${k === "heli" ? "THE HELICOPTER IS OUT" : "THE TANK IS OUT"}` : cool > 0 ? `A NEW ${k === "heli" ? "HELICOPTER" : "TANK"} IN ${Math.ceil(cool)} s` : `<b>F</b> CALL IN ${k === "heli" ? "THE HELICOPTER" : "A TANK"}`; }
  return null;
}
export function driveKey() {
  if (!B) return false;
  if (DV.in) { if (canLeave(DV.in)) getOut(); else B.toast(DV.in.air ? "PUT HER DOWN FIRST" : "STOP FIRST"); return true; }
  const v = nearVehicle(); if (v) { getIn(v); return true; }
  const p = nearPost(); if (p && !DV[p.kind] && DV.cool[p.kind] <= 0) { spawn(p.kind); return true; }
  return false;
}
const canLeave = v => v.air ? v.ground && v.vel.length() < 2.5 : Math.abs(v.speed) < 1.5;
function getIn(v) {
  const P = B.player(); DV.in = v; P.aboard = v; P.op.root.visible = false; P.crouch = false;
  B.VIEW.yaw = v.air ? yawOf(v.q) : v.yaw + v.tur; B.VIEW.pitch = v.air ? -0.15 : -0.05;
  if (v.air) {
    // (the squad close by climbs in with you)
    v.aboard = B.units.filter(u => u.alive && u.team === "blue" && !u.isPlayer && u.pos.distanceTo(P.pos) < 35);
    for (const u of v.aboard) { u.aboard = v; u.op.root.visible = false; }
    B.toast(v.aboard.length ? `${v.aboard.length} ABOARD · RUNNING UP THE ROTORS` : "RUNNING UP THE ROTORS");
  } else B.toast("TANK · W/S DRIVE · A/D TURN · MOUSE TURRET · LEFT BUTTON GUN · SPACE MG");
  hud();
}
function getOut(dead = false) {
  const v = DV.in, P = B.player(); if (!v) return;
  DV.in = null; P.aboard = null; P.op.root.visible = true;
  // (out of the door, or off the back deck)
  const side = new THREE.Vector3(v.air ? 3.4 : 2.9, 0, v.air ? 3 : 0).applyQuaternion(v.m.g.quaternion), at = v.m.g.position.clone().add(side);
  if (!dead) { P.pos.set(at.x, height(at.x, at.z), at.z); P.vel.set(0, 0, 0); }
  if (v.air && v.aboard && !dead) { v.aboard.forEach((u, i) => { u.aboard = null; u.op.root.visible = true;
      const a = new THREE.Vector3(4 + (i % 3) * 1.2, 0, 2 - Math.floor(i / 3) * 1.6).applyQuaternion(v.m.g.quaternion).add(v.m.g.position); u.pos.set(a.x, height(a.x, a.z), a.z); });
    if (v.aboard.length) B.toast("THE SQUAD IS OUT"); v.aboard = []; }
  B.VIEW.pitch = 0; hud();
}
const yawOf = q => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };

// ---------------------------------------------------------------------------------------------------- each frame
export function driveUpdate(dt, IN) {
  if (!B) return;
  for (const k in DV.cool) DV.cool[k] = Math.max(0, DV.cool[k] - dt);
  const P = B.player();
  if (DV.heli) heliStep(DV.heli, dt, DV.in === DV.heli ? IN : null);
  if (DV.tank) tankStep(DV.tank, dt, DV.in === DV.tank ? IN : null);
  // (whoever's aboard goes where it goes)
  const v = DV.in;
  if (v && P) { P.pos.copy(v.air ? v.m.g.position : v.m.g.position); P.vel.set(0, 0, 0); P.speed = v.air ? v.vel.length() : Math.abs(v.speed); P.yaw = B.VIEW.yaw; }
  for (const w of [DV.heli]) if (w && w.aboard) for (const u of w.aboard) u.pos.copy(w.m.g.position);
  // the edge of the fight, on foot as much as in anything
  if (P && P.alive) { const far = Math.max(Math.abs(P.pos.x), Math.abs(P.pos.z));
    if (far > LIMIT) { DV.warn -= dt; if (DV.warn <= 0) { DV.warn = 5; FX.radioSound(); B.toast("RETURN TO THE AREA OF OPERATIONS"); } } else DV.warn = 0; }
  if (v) { DV.hudT = (DV.hudT || 0) - dt; if (DV.hudT <= 0) { DV.hudT = 0.1; hud(); } }
}
// a vehicle kept inside the edge: put back on it, and what was carrying it further taken away
function fence(p, vel) {
  for (const a of ["x", "z"]) if (Math.abs(p[a]) > EDGE) { p[a] = Math.sign(p[a]) * EDGE; if (vel && Math.sign(vel[a]) === Math.sign(p[a])) vel[a] = 0; }
}

// ---- the helicopter
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _w = new THREE.Vector3();
// her rotor's tips (eight points round the disc) and the tail rotor, for what she might strike
const DISC = [...Array(8)].map((_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4) * 10.2, 5.1, Math.sin(i * Math.PI / 4) * 10.2 - 0.14)).concat([new THREE.Vector3(-0.4, 3.9, -12.8), new THREE.Vector3(0, 2.4, 5.8), new THREE.Vector3(0, 2.2, -8)]);
function heliStep(H, dt, IN) {
  const g = H.m.g, q = H.q;
  _f.set(0, 0, 1).applyQuaternion(q); _u.set(0, 1, 0).applyQuaternion(q); _r.set(-1, 0, 0).applyQuaternion(q);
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
  const auth = H.rpm * H.rpm * (H.ground ? 0.25 : 1);
  _w.set(H.stick.y * 2.3 * auth - pitch * 0.55 - H.w.x * 1.9,
    pedal * 1.35 * auth - H.w.y * 1.6 - lr * 0.018 * (hs > 8 ? 1 : 0) + (H.falling ? 4.5 : 0),
    H.stick.x * 2.6 * auth - roll * 0.7 - H.w.z * 2.1);
  H.w.addScaledVector(_w, dt);
  if (H.w.lengthSq() > 1e-10) { const a = H.w.length() * dt; _q.setFromAxisAngle(_w.copy(H.w).normalize(), a); q.multiply(_q).normalize(); }
  // move, then the ground and what's standing on it
  g.position.addScaledVector(H.vel, dt); fence(g.position, H.vel);
  // (her wheels on the ground, or on the pad's slab)
  const pad = MOTOR.heli && Math.abs(g.position.x - MOTOR.pad.x) < 8.5 && Math.abs(g.position.z - MOTOR.pad.z) < 8.5, gy = height(g.position.x, g.position.z) + (pad ? 0.17 : 0);
  H.ground = false;
  if (g.position.y <= gy) {
    const vy = -H.vel.y, level = _u.y; H.ground = true;
    if (H.falling || vy > 7.5 || level < 0.86 || hs > 16) { g.position.y = gy; wreck(H, null); return; }
    if (vy > 4.5) { hurtV(H, (vy - 4.5) * 14, null); if (DV.in === H) B.toast("HARD LANDING"); if (!H.alive) return; }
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
  // the rotors turning, her sound
  H.spin = (H.spin || 0) + H.rpm * dt * 27; H.m.rotor.rotation.y = H.spin; if (!H.falling) H.m.tail.rotateOnAxis(H.m.tailAxis, dt * 90 * H.rpm);
  place(H); H.snd.at(H.pos, 0, Math.max(0, H.coll - 0.4) * H.rpm, Math.max(0.05, H.rpm));
  if (H.smoking || H.falling) { H.smokeT = (H.smokeT || 0) - dt; if (H.smokeT <= 0) { H.smokeT = 0.14; FX.column(H.pos.clone().add(new THREE.Vector3(0, 2.4, -1.4)), 0.35, 5, 0x2a2826); } }
  // the gun pods under the nose: yours; the door guns: the crew's
  if (IN && IN.fire && H.rpm > 0.9) { H.gunT -= dt; if (H.gunT <= 0) { H.gunT = 0.075;
      for (const sx of [0.9, -0.9]) { const m = new THREE.Vector3(sx, 0.9, 5.2).applyMatrix4(g.matrixWorld); shoot(m, _f.clone(), 0.006, 75, H, true); } } }
  else H.gunT = 0;
  if (H.rpm > 0.9) doorGuns(H, dt);
}
// the side guns, swung by the crew onto the enemy each side can see
function doorGuns(H, dt) {
  const g = H.m.g;
  for (let i = 0; i < 2; i++) {
    H.crew[i] -= dt; if (H.crew[i] > 0) continue;
    const sx = i ? -1 : 1, from = new THREE.Vector3(sx * 2.35, 2.0, 2.4).applyMatrix4(g.matrixWorld), side = new THREE.Vector3(sx, 0, 0).transformDirection(g.matrixWorld);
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
// a heavy machine gun's round: the tracer, the strike, the hurt (yours, so it pays)
function shoot(from, dir, spread, dmg, V0, own) {
  const d = dir.clone().add(new THREE.Vector3((R() - 0.5) * spread, (R() - 0.5) * spread, (R() - 0.5) * spread)).normalize();
  const h = B.cast(from, d, 700, B.player(), true), end = h.point || from.clone().addScaledVector(d, 700);
  FX.shotSound(from, { snd: "svd", vol: own ? 1.25 : 1.05, suppressed: false }, own);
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
  place(T); T.snd.at(T.pos, Math.abs(T.speed), thr ? 0.6 : 0.15);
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
  FX.tracer(mz, p);
  setTimeout(() => {
    if (h.target && h.target.armour && h.target !== T) { h.target.hp -= 45; h.target.strike ? h.target.strike(p) : explode(p, 7, 200, B.player(), 1.4); return; }
    if (h.target && h.target.air && h.target.onHit) h.target.onHit(900, B.player(), p);
    explode(p, 7, 200, B.player(), 1.4);
  }, Math.max(30, (h.t / 1700) * 1000));
}

// ---------------------------------------------------------------------------------------------------- the camera
const _cp = new THREE.Vector3(), _ct = new THREE.Vector3();
export function driveCamera(cam, dt, IN) {
  const v = DV.in; if (!v) return;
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
  if (pip) { if (!v.air) { const mz = v.m.muzzle.getWorldPosition(new THREE.Vector3()), gd = new THREE.Vector3(0, 0, 1).transformDirection(v.m.mant.matrixWorld);
      const s = mz.addScaledVector(gd, 300).project(cam); pip.style.display = s.z < 1 ? "" : "none"; pip.style.left = ((s.x + 1) / 2 * 100) + "%"; pip.style.top = ((1 - s.y) / 2 * 100) + "%"; }
    else { const s = g.position.clone().add(new THREE.Vector3(0, 1, 0)).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(v.q), 250).project(cam); pip.style.display = s.z < 1 ? "" : "none"; pip.style.left = ((s.x + 1) / 2 * 100) + "%"; pip.style.top = ((1 - s.y) / 2 * 100) + "%"; } }
}

// ---------------------------------------------------------------------------------------------------- the instruments
function hud() {
  if (!DV.el) { const e = document.createElement("div"); e.id = "drive"; document.body.appendChild(e); DV.el = e;
    e.innerHTML = `<div class="pip"></div><div class="gauges"></div><div class="keys"></div><div class="warn"></div>`; }
  const e = DV.el, v = DV.in;
  document.body.classList.toggle("driving", !!v); e.classList.toggle("on", !!v); if (!v) return;
  e.classList.toggle("air", v.air);
  const G2 = e.querySelector(".gauges"), K = e.querySelector(".keys"), W = e.querySelector(".warn");
  const hpc = v.hp < 35 ? "low" : "";
  if (v.air) {
    const g = v.m.g, agl = g.position.y - height(g.position.x, g.position.z), up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.q);
    G2.innerHTML = `<span>SPEED <b>${Math.round(Math.hypot(v.vel.x, v.vel.z) * 3.6)}</b> km/h</span><span>ALT <b>${Math.round(agl)}</b> m</span><span>V/S <b>${v.vel.y >= 0 ? "+" : ""}${v.vel.y.toFixed(1)}</b></span>`
      + `<span>COLLECTIVE <b>${Math.round(v.coll * 100)}</b>%</span><span>ROTOR <b>${Math.round(v.rpm * 100)}</b>%</span><span class="${hpc}">HULL <b>${Math.max(0, Math.round(v.hp))}</b>%</span>${v.aboard && v.aboard.length ? `<span>ABOARD <b>${v.aboard.length}</b></span>` : ""}`;
    K.textContent = "W/S COLLECTIVE · MOUSE CYCLIC · A/D PEDALS · LEFT BUTTON GUNS · WHEEL CAMERA · F GET OUT (LANDED)";
    W.textContent = v.falling ? "AUTOROTATE · LEVEL HER" : (agl < 25 && v.vel.y < -5) ? "SINK RATE · PULL UP" : up.y < 0.6 ? "BANK ANGLE" : v.rpm < 0.95 && !v.ground ? "ROTOR LOW" : outside(g.position) ? "RETURN TO THE AREA OF OPERATIONS" : "";
  } else {
    G2.innerHTML = `<span>SPEED <b>${Math.round(Math.abs(v.speed) * 3.6)}</b> km/h</span><span>GUN <b>${v.reload > 0 ? "LOADING " + v.reload.toFixed(1) : "READY"}</b></span><span class="${hpc}">HULL <b>${Math.max(0, Math.round(v.hp))}</b>%</span>`;
    K.textContent = "W/S DRIVE · A/D TURN · MOUSE TURRET · LEFT BUTTON GUN · SPACE MG · RIGHT BUTTON SIGHT · F GET OUT";
    W.textContent = outside(v.m.g.position) ? "RETURN TO THE AREA OF OPERATIONS" : "";
  }
}
const outside = p => Math.max(Math.abs(p.x), Math.abs(p.z)) > LIMIT;
