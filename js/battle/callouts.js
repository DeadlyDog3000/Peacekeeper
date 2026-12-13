// PEACEKEEPER — the men call out. Your squad, in English: the contact and where it is (front, left, right, rear of
// where you're looking), reloading, a kill, hit, a man down, an RPG, under fire, your orders answered, the village
// clear. The enemy in his own language — Russian on the eastern front, Arabic in Yemen: contact, reloading, a kill,
// hit, a man down, a blast near ("get down"), pushing on, under fire. Each man has his own voice (one of three), says
// one thing at a time, and is heard from where he is; the same call isn't made over and over (a wait for each kind).
// The squad's words are shown under the crosshair as well, with who said them.
//   init({ units, player(), VIEW })   once, when the battle starts (loads the takes in the background)
//   say(u, ev, p)                     u calls out ev (with chance p)
//   contact(u, enemy), killed(v, by), rpg(by), blast(p), order(mates, mode), clear()
import * as FX from "./fx.js";
import { FRONT_ID } from "../nation.js";
// (how many lines each call has: the takes are sounds/voice/<side>_<call>_<line>_<voice>.ogg, three voices a side)
const N = {
  en: { contact_front: 2, contact_left: 2, contact_right: 2, contact_rear: 2, reload: 3, kill: 3, hit: 3, mandown: 3, rpg: 2, fire: 3, follow: 2, hold: 2, move: 2, assault: 2, clear: 2 },
  ru: { contact: 3, reload: 2, kill: 2, hit: 2, mandown: 3, grenade: 2, push: 3, fire: 2 },
  ar: { contact: 3, reload: 2, kill: 2, hit: 2, mandown: 2, grenade: 2, push: 2, fire: 2 },
};
// (the squad's words, for the line under the crosshair)
const EN = {
  contact_front: ["Contact front!", "Enemy, front!"], contact_left: ["Contact left!", "Enemy on the left!"], contact_right: ["Contact right!", "Enemy on the right!"],
  contact_rear: ["Contact rear!", "Behind us!"], reload: ["Reloading!", "Changing mags, cover me!", "Reloading, cover!"], kill: ["Tango down!", "Got him!", "Enemy down!"],
  hit: ["I'm hit!", "Argh! I'm hit!", "Taking hits!"], mandown: ["Man down! Man down!", "We lost one!", "Medic!"], rpg: ["RPG!", "Rocket! Get down!"],
  fire: ["Taking fire!", "Get down!", "They're shooting at us!"], follow: ["Copy, on you.", "Moving with you."], hold: ["Holding here.", "Copy, holding."],
  move: ["Moving!", "Roger, moving."], assault: ["Moving up!", "Pushing in!"], clear: ["Clear!", "Area clear."],
};
// (the wait before a side makes the same kind of call again, seconds)
const WAIT = { contact: 10, reload: 5, kill: 3, hit: 3.5, mandown: 4, rpg: 5, fire: 9, follow: 1, hold: 1, move: 1, assault: 1, clear: 0, grenade: 4, push: 12 };
const THEM = FRONT_ID === "yemen" ? "ar" : "ru";
const BUF = {}, last = {}; let B = null, sub = null, subT = 0, talkingNow = { en: 0, them: 0 };
const now = () => performance.now() / 1000;
export function init(ctx) {
  B = ctx; if (new URLSearchParams(location.search).has("nocallouts")) return;
  // (the takes, a side at a time, while the battle runs: the squad's first)
  (async () => { for (const side of ["en", THEM]) for (const [ev, n] of Object.entries(N[side])) for (let l = 0; l < n; l++) for (let v = 0; v < 3; v++) {
    const k = `${side}_${ev}_${l}_${v}`; try { const b = await FX.decodeUrl(`sounds/voice/${k}.ogg`); if (b) BUF[k] = b; } catch (e) {} } })();
}
const sideOf = u => u.team === "blue" ? "en" : THEM;
const kind = ev => ev.startsWith("contact") ? "contact" : ev;
export function say(u, ev, p = 1) {
  if (!B || !u || !u.alive || u.isPlayer || u.remote || u.proxy || u.captive || Math.random() > p) return false;
  const side = sideOf(u), group = side === "en" ? "en" : "them", t = now();
  if (side === "en") return false;
  if (u.team === "red" && ev.startsWith("contact")) ev = "contact";
  if (!N[side][ev]) return false;
  // (one thing at a time from each man; two voices at most from a side at once; the same call not again too soon)
  if ((u.sayT || 0) > t || talkingNow[group] >= 2) return false;
  const kk = side + kind(ev); if ((last[kk] || 0) > t) return false;
  // (too far to matter: the squad's within 60 m of you, the enemy's within 70)
  const P = B.player(); if (!P || P.pos.distanceTo(u.pos) > (side === "en" ? 60 : 70)) return false;
  if (u.vox === undefined) u.vox = (u.idx ?? Math.floor(Math.random() * 3)) % 3;
  const l = Math.floor(Math.random() * N[side][ev]), b = BUF[`${side}_${ev}_${l}_${u.vox}`]; if (!b) return false;
  const src = FX.playBuf(b, u.pos.clone().setY(u.pos.y + 1.6), side === "en" ? 1.05 : 0.95, 45); if (!src) return false;
  last[kk] = t + (WAIT[kind(ev)] ?? 4); u.sayT = t + b.duration + 1.2; talkingNow[group]++;
  src.onended = () => { talkingNow[group] = Math.max(0, talkingNow[group] - 1); };
  if (side === "en" && EN[ev]) subtitle(u.name, EN[ev][l]);
  // (the last twenty, for a test to read: window.__callouts)
  const log = window.__callouts || (window.__callouts = []); log.push([side, ev, l, u.vox, Math.round(P.pos.distanceTo(u.pos))]); if (log.length > 20) log.shift();
  return true;
}
function subtitle(who, text) {
  if (!sub) { sub = document.createElement("div"); sub.id = "callsub";
    sub.style.cssText = "position:fixed;left:50%;bottom:24vh;transform:translateX(-50%);font-size:13px;letter-spacing:.12em;color:#e8e4d6;text-shadow:0 1px 3px #000,0 0 8px #000;pointer-events:none;opacity:0;transition:opacity .25s;z-index:20;white-space:nowrap";
    document.body.appendChild(sub); }
  sub.innerHTML = `<b style="color:#9fc7e8;margin-right:8px">${String(who || "").toUpperCase()}</b>${text}`; sub.style.opacity = 1;
  clearTimeout(subT); subT = setTimeout(() => { sub.style.opacity = 0; }, 2600);
}
// a man sees the enemy: the squad says where, from where you're looking
export function contact(u, e) {
  // (a man calls it when he first sees them, not each time he finds the same lot again)
  const t = now(); if ((u.contactT || 0) > t) return false; u.contactT = t + 15;
  if (u.team !== "blue") return say(u, "contact", 0.7);
  const P = B.player(), y = B.VIEW.yaw, dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z;
  const f = dx * Math.sin(y) + dz * Math.cos(y), r = -dx * Math.cos(y) + dz * Math.sin(y);
  const dir = Math.abs(f) >= Math.abs(r) ? (f >= 0 ? "front" : "rear") : (r >= 0 ? "right" : "left");
  return say(u, "contact_" + dir, 0.85);
}
// a man killed: who killed him may say so; one of his own near him calls it
export function killed(v, by) {
  if (by && by !== v && by.team && by.team !== v.team) say(by, "kill", 0.5);
  if (v.team !== "blue" && v.team !== "red") return;
  const P = B.player(), mate = B.units.filter(o => o !== v && o.alive && o.team === v.team && !o.isPlayer && o.pos.distanceTo(v.pos) < 40 && o.pos.distanceTo(P.pos) < 55).sort((a, b) => a.pos.distanceTo(v.pos) - b.pos.distanceTo(v.pos))[0];
  if (mate) setTimeout(() => say(mate, "mandown", 0.8), 500 + Math.random() * 500);
}
// an RPG fired at the squad: the man nearest the shooter shouts it
export function rpg(by) {
  if (!by || by.team !== "red") return;
  const P = B.player(), m = B.units.filter(o => o.alive && o.team === "blue" && !o.isPlayer && o.pos.distanceTo(by.pos) < 120 && o.pos.distanceTo(P.pos) < 55).sort((a, b) => a.pos.distanceTo(by.pos) - b.pos.distanceTo(by.pos))[0];
  if (m) say(m, "rpg", 0.9);
}
// a blast: the enemy near it shouts to get down
export function blast(p) {
  if (!B) return; const m = B.units.find(o => o.alive && o.team === "red" && o.pos.distanceTo(p) < 25 && o.pos.distanceTo(p) > 4);
  if (m) setTimeout(() => say(m, "grenade", 0.7), 250);
}
// your order, answered by one of the squad
export function order(mates, mode) {
  if (!N.en[mode] || !mates || !mates.length) return;
  // (the one who answers waits till he's done saying whatever he was)
  const m = mates[Math.floor(Math.random() * mates.length)], busy = Math.max(0, (m.sayT || 0) - now());
  clearTimeout(m.orderT); m.orderT = setTimeout(() => say(m, mode, 1), 350 + Math.random() * 300 + busy * 1000);
}
// the village clear
export function clear() {
  if (!B) return; const P = B.player(), m = B.units.filter(o => o.alive && o.team === "blue" && !o.isPlayer && !o.captive).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; if (m) setTimeout(() => say(m, "clear", 1), 600);
}
