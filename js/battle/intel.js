// PEACEKEEPER — what you know of the enemy, and what the enemy knows of you.
//
// SPOTTED: an enemy you've seen with your own eyes, or one the recon drone's camera has had in view, is marked where he
// was last seen; the map (M) shows him there as a red dot, fading as the sighting gets old.
//
// THE ALARM: you go in unseen. The first of them to see you (or one of the squad) goes for his radio: a small radio
// over his head, a ring round it filling as he calls it in, white at first and turning red, shaking harder as it fills.
// He doesn't shoot while he's on the radio. Kill him before the ring closes and the call never goes out; let it close
// and the whole compound knows where you are, and comes for you.
//
// M: the map of the ground round you — the road, the houses and the barn, the base and its pads, your squad, your
// vehicles, the drone, and every enemy spotted. The wheel zooms it.
import * as THREE from "three";
import * as FX from "./fx.js";
import { INTERIORS, BASE, MOTOR, CAMP, roadX, LIMIT, DEFENDING } from "./world.js";

let B = null;
export const SPOT = new Map();          // enemy unit -> { p: last seen, t: when (battle seconds), by: "eye" | "drone" }
const RADIO_T = 7;                       // seconds on the radio before the compound is alerted
const ICONS = new Map();                 // enemy unit -> his radio's element
const MAP = { el: null, cv: null, open: false, span: 400, t: 0 };

export function initIntel(ctx) {
  B = ctx; B.S.alarm = false;
  addEventListener("wheel", e => { if (!MAP.open) return; MAP.span = Math.max(160, Math.min(1000, MAP.span * Math.exp(e.deltaY * 0.0012))); draw(); }, { passive: true });
}

// ---- spotting
export function spot(u, by = "eye") {
  if (!u || !u.alive || u.team !== "red") return;
  const s = SPOT.get(u); if (s) { s.p.copy(u.pos); s.t = B.S.time; s.by = by; return; }
  SPOT.set(u, { p: u.pos.clone(), t: B.S.time, by });
}
// what you see yourself: an enemy in front of the camera, in range, with nothing between
const _f = new THREE.Vector3(), _to = new THREE.Vector3();
let eyeT = 0;
function eyes(dt) {
  eyeT -= dt; if (eyeT > 0) return; eyeT = 0.3;
  const P = B.player(), cam = B.camera; if (!P || !P.alive) return;
  cam.getWorldDirection(_f); const cos = Math.cos(THREE.MathUtils.degToRad(Math.min(cam.fov, 80) * 0.62));
  for (const u of B.units) {
    if (!u.alive || u.team !== "red") continue;
    const d = u.pos.distanceTo(cam.position); if (d > 260) continue;
    _to.copy(u.chest).sub(cam.position).normalize(); if (_to.dot(_f) < cos) continue;
    if (B.visible(P, u)) spot(u, "eye");
  }
}

// ---- the radio: one of them has seen you
export function radioStart(u) {
  if (B.S.alarm || !u.alive || u.ai.radio) return;
  u.ai.radio = { t: 0 }; FX.radioSound && FX.radioSound();
}
export const onRadio = u => !!(u.ai.radio && !B.S.alarm);
export function raiseAlarm(by) { alarm(by); }
function alarm(by) {
  if (B.S.alarm) return; B.S.alarm = true;
  B.S.alarmBy = { t: +B.S.time.toFixed(1), by: by.name, saw: by.ai && by.ai.target ? (by.ai.target.isPlayer ? "PLAYER" : by.ai.target.name) : null, d: by.ai && by.ai.target ? Math.round(by.pos.distanceTo(by.ai.target.pos)) : null, sniper: !!(by.ai && by.ai.sniper), gunner: !!(by.ai && by.ai.gunner) };   // (for tests: who raised it)
  const at = (by.ai.lastSeen || B.player().pos).clone();
  for (const u of B.units) if (u.alive && u.team === "red" && !u.isPlayer) { u.ai.alert = Math.max(u.ai.alert, 90); u.ai.heard = at.clone(); u.ai.radio = null; }
  B.toast(DEFENDING ? "THEY'VE SPOTTED YOU. THEY KNOW WHERE YOU ARE" : "THE COMPOUND'S BEEN WARNED. THEY KNOW WHERE YOU ARE"); FX.radioSound && FX.radioSound();
}
function radios(dt) {
  for (const u of B.units) {
    const r = u.ai && u.ai.radio;
    if (!r) continue;
    if (!u.alive || B.S.alarm) { u.ai.radio = null; continue; }
    r.t += dt; if (r.t >= RADIO_T) { u.ai.radio = null; alarm(u); }
  }
}
// the icons: a handset in a ring over his head, white to red, shaking as the ring closes
const RADIO_SVG = `<svg viewBox="0 0 40 40"><circle class="bg" cx="20" cy="20" r="17"/><circle class="ring" cx="20" cy="20" r="17"/>
  <g class="set"><rect x="14.5" y="13" width="11" height="17" rx="2"/><rect x="21.5" y="6" width="2" height="8" rx="1"/><rect x="16.5" y="16" width="7" height="4" class="win"/><circle cx="18" cy="24.5" r="1.1" class="win"/><circle cx="22" cy="24.5" r="1.1" class="win"/></g></svg>`;
const _p = new THREE.Vector3();
function icons() {
  const cam = B.camera, W = innerWidth, H = innerHeight;
  for (const [u, el] of ICONS) if (!u.ai.radio || !u.alive) { el.remove(); ICONS.delete(u); }
  for (const u of B.units) {
    const r = u.ai && u.ai.radio; if (!r || !u.alive) continue;
    let el = ICONS.get(u);
    if (!el) { el = document.createElement("div"); el.className = "radio-ic"; el.innerHTML = RADIO_SVG; document.body.appendChild(el); ICONS.set(u, el); }
    _p.copy(u.pos); _p.y += 2.25; _p.project(cam);
    const on = _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.1; el.style.display = on ? "" : "none"; if (!on) continue;
    const k = Math.min(1, r.t / RADIO_T), shake = k * k * 3.5, d = u.pos.distanceTo(cam.position), s = Math.max(0.55, Math.min(1.3, 26 / d));
    const col = `rgb(255,${Math.round(255 * (1 - k * 0.85))},${Math.round(255 * (1 - k * 0.9))})`;
    el.style.transform = `translate(${(_p.x * 0.5 + 0.5) * W + (Math.random() - 0.5) * shake * 2}px,${(-_p.y * 0.5 + 0.5) * H + (Math.random() - 0.5) * shake * 2}px) translate(-50%,-50%) scale(${s.toFixed(2)})`;
    el.style.color = col; el.querySelector(".ring").style.strokeDashoffset = (106.8 * (1 - k)).toFixed(1);
  }
}

// ---- the map
export function toggleMap(force) {
  MAP.open = force === undefined ? !MAP.open : force;
  if (!MAP.el) {
    const e = document.createElement("div"); e.id = "areaMap";
    e.innerHTML = `<div class="am-frame"><canvas></canvas><div class="am-head">AREA OF OPERATIONS<span>M CLOSE · WHEEL ZOOM</span></div><div class="am-key"><i class="k-you"></i>YOU<i class="k-sq"></i>SQUAD<i class="k-red"></i>ENEMY SPOTTED<i class="k-old"></i>SEEN A WHILE AGO</div></div>`;
    document.body.appendChild(e); MAP.el = e; MAP.cv = e.querySelector("canvas");
  }
  MAP.el.classList.toggle("on", MAP.open);
  if (MAP.open) draw();
}
export const mapOpen = () => MAP.open;
function draw() {
  const cv = MAP.cv, P = B.player(); if (!cv || !P) return;
  const S = Math.min(innerWidth * 0.86, innerHeight * 0.82) | 0; if (cv.width !== S) { cv.width = S; cv.height = S; }
  const x = cv.getContext("2d"), span = MAP.span, k = S / span, cx = P.pos.x, cz = P.pos.z;
  // (north up: +z is up the sheet, +x to the left as the camera sees it from behind the base looking north... east to the right)
  const X = wx => S / 2 - (wx - cx) * k, Y = wz => S / 2 - (wz - cz) * k;
  x.fillStyle = "#3d3f33"; x.fillRect(0, 0, S, S);
  // the grid, a line each fifty metres
  x.strokeStyle = "rgba(220,215,190,.07)"; x.lineWidth = 1;
  for (let g = Math.floor((cx - span) / 50) * 50; g < cx + span; g += 50) { x.beginPath(); x.moveTo(X(g), 0); x.lineTo(X(g), S); x.stroke(); }
  for (let g = Math.floor((cz - span) / 50) * 50; g < cz + span; g += 50) { x.beginPath(); x.moveTo(0, Y(g)); x.lineTo(S, Y(g)); x.stroke(); }
  // the edge of the fight
  x.strokeStyle = "rgba(200,80,60,.5)"; x.setLineDash([8, 6]); x.strokeRect(X(LIMIT), Y(LIMIT), (X(-LIMIT) - X(LIMIT)), (Y(-LIMIT) - Y(LIMIT))); x.setLineDash([]);
  // the road
  x.strokeStyle = "#7d7563"; x.lineWidth = Math.max(2, 7 * k); x.beginPath();
  for (let z = -LIMIT; z <= LIMIT; z += 8) { const px = X(roadX(z)), py = Y(z); z === -LIMIT ? x.moveTo(px, py) : x.lineTo(px, py); } x.stroke();
  // the base, its pads and the lot
  x.fillStyle = "rgba(90,110,150,.35)"; x.strokeStyle = "rgba(150,175,215,.8)"; x.lineWidth = 1.5;
  x.fillRect(X(BASE.x + BASE.hw), Y(BASE.z + BASE.hd), BASE.hw * 2 * k, BASE.hd * 2 * k); x.strokeRect(X(BASE.x + BASE.hw), Y(BASE.z + BASE.hd), BASE.hw * 2 * k, BASE.hd * 2 * k);
  x.setLineDash([3, 3]); x.strokeRect(X(CAMP.x1), Y(CAMP.z1), (CAMP.x1 - CAMP.x0) * k, (CAMP.z1 - CAMP.z0) * k); x.setLineDash([]);
  if (MOTOR.heli) { x.strokeRect(X(MOTOR.pad.x + 8.5), Y(MOTOR.pad.z + 8.5), 17 * k, 17 * k); }
  if (MOTOR.tank) { x.strokeRect(X(MOTOR.lot.x + 13), Y(MOTOR.lot.z + 8), 26 * k, 16 * k); }
  // the houses and the barn
  x.fillStyle = "#b9ae94"; x.strokeStyle = "#2a2a22"; x.lineWidth = 1;
  for (const F of INTERIORS) {
    if (F.hw === undefined) continue;
    x.beginPath();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => { const lx = a * F.hw, lz = b * F.hd, wx = F.x + lx * F.c + lz * F.s, wz = F.z - lx * F.s + lz * F.c; i ? x.lineTo(X(wx), Y(wz)) : x.moveTo(X(wx), Y(wz)); });
    x.closePath(); x.fill(); x.stroke();
  }
  // the enemy, where last seen: bright when it's fresh, dull and small when it's old
  const now = B.S.time;
  for (const [u, s] of SPOT) {
    const age = now - s.t; if (!u.alive && age > 4) { SPOT.delete(u); continue; }
    const fresh = age < 12, a = fresh ? 1 : Math.max(0.25, 1 - (age - 12) / 90);
    x.fillStyle = fresh ? `rgba(230,55,40,${a})` : `rgba(160,70,60,${a})`; x.beginPath(); x.arc(X(s.p.x), Y(s.p.z), fresh ? 5 : 3.5, 0, 7); x.fill();
    if (u.ai && u.ai.radio) { x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.beginPath(); x.arc(X(s.p.x), Y(s.p.z), 9, 0, 7); x.stroke(); }
    if (!u.alive) { x.strokeStyle = "rgba(0,0,0,.7)"; x.lineWidth = 2; x.beginPath(); x.moveTo(X(s.p.x) - 4, Y(s.p.z) - 4); x.lineTo(X(s.p.x) + 4, Y(s.p.z) + 4); x.stroke(); }
  }
  // the squad, the vehicles, the drone
  for (const u of B.units) if (u.alive && u.team === "blue" && !u.isPlayer && !u.proxy) { x.fillStyle = "#5c9be6"; x.beginPath(); x.arc(X(u.pos.x), Y(u.pos.z), 4, 0, 7); x.fill(); }
  for (const u of B.units) if (u.alive && (u.proxy || u.remote)) { x.fillStyle = "#9fd0ff"; x.beginPath(); x.arc(X(u.pos.x), Y(u.pos.z), 4.5, 0, 7); x.fill(); }
  const dv = window.__dv; if (dv) for (const kk of ["heli", "bird", "tank"]) { const v = dv[kk]; if (v && v.alive) { x.fillStyle = "#5c9be6"; x.fillRect(X(v.pos.x) - 5, Y(v.pos.z) - 5, 10, 10); } }
  if (B.drone && B.drone()) { const d = B.drone(); x.strokeStyle = "#e8e4d6"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X(d.x) - 5, Y(d.z) - 5); x.lineTo(X(d.x) + 5, Y(d.z) + 5); x.moveTo(X(d.x) + 5, Y(d.z) - 5); x.lineTo(X(d.x) - 5, Y(d.z) + 5); x.stroke(); }
  // you: an arrow the way you face
  const yaw = P.yaw; x.save(); x.translate(X(P.pos.x), Y(P.pos.z)); x.rotate(Math.PI - yaw + Math.PI);
  x.fillStyle = "#f4f2ea"; x.strokeStyle = "#111"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 7); x.lineTo(0, 3); x.lineTo(-6, 7); x.closePath(); x.fill(); x.stroke(); x.restore();
  // the scale bar
  x.fillStyle = "#e8e4d6"; x.fillRect(16, S - 46, 100 * k, 3); x.font = "600 12px Oswald, sans-serif"; x.fillText("100 m", 16, S - 52);
  x.fillText("N ↑", S - 34, 52);
}

// ---- each frame
export function intelUpdate(dt) {
  if (!B) return;
  eyes(dt); radios(dt); icons();
  if (MAP.open) { MAP.t -= dt; if (MAP.t <= 0) { MAP.t = 0.15; draw(); } }
}
