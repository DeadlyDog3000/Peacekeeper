// PEACEKEEPER — the war's rules, town by town. The front is the towns either side of it (data/points.json), each held
// by one side; the line on the map is wherever their ground meets. Two wars run by the same rules: the solo one, kept
// on this machine and fought alone, and the global one on the server (server/pkserver.cjs keeps its own copy of these
// rules), fought by everyone, co-op.
//
//   the enemy attacks: every few minutes one of our towns beside their ground. Its garrison holds out alone for two
//     minutes (HOLD); then it calls for reinforcements and turns gray (OPEN) until a battle there is won (it holds),
//     lost, or no one comes in time (they take it)
//   we attack: deploying on one of their towns beside our ground turns it gray until the battle there ends; won, it's ours
//
// state: { own: {town: "ua"|"ru"}, ops: {town: {kind: "assault"|"push", phase: "hold"|"open", end}}, next, war, history }
import { nk, FRONT, FRONT_ID } from "./nation.js";
export const HOLD_MS = 2 * 60e3;
export let POINTS = [], BY = {}, NB = {};
export async function loadPoints() {
  if (POINTS.length) return POINTS;
  const raw = await (await fetch(FRONT.points)).json();   // (the chosen nation's front: nation.js)
  POINTS = raw.map(([id, name, lon, lat, side, sector]) => ({ id, name, at: [lon, lat], start: side, sector }));
  BY = Object.fromEntries(POINTS.map(p => [p.id, p]));
  NB = neighbours(POINTS);
  return POINTS;
}
// (two towns are neighbours within about 45 km of each other)
export function neighbours(P) {
  // (each front at its own scale: Gaza's towns a few km apart, Yemen's a day's drive — FRONT.near, in degrees)
  const lat = FRONT.lat || 48, near = FRONT.near || 0.62, d = (a, b) => Math.hypot((a.at[0] - b.at[0]) * Math.cos(lat * Math.PI / 180), a.at[1] - b.at[1]);
  if (FRONT_ID === "east") return Object.fromEntries(P.map(a => [a.id, P.filter(b => b !== a && d(a, b) < near).map(b => b.id)]));
  // (the newer fronts' towns are close-packed at the border and spread out behind it: each joined to those within reach
  // and to its three nearest, both ways, so the war can roll on across the country)
  const N = Object.fromEntries(P.map(a => [a.id, new Set(P.filter(b => b !== a && d(a, b) < near).map(b => b.id))]));
  for (const a of P) for (const b of P.filter(b => b !== a).sort((x, y) => d(a, x) - d(a, y)).slice(0, 3)) { N[a.id].add(b.id); N[b.id].add(a.id); }
  return Object.fromEntries(P.map(a => [a.id, [...N[a.id]]]));
}
// a town on the line: one of its neighbours is the other side's
export const onLine = (S, id) => NB[id].some(n => S.own[n] !== S.own[id]);
// what can be fought for at a town: defending it (an assault on it past its garrison's two minutes), joining an attack
// under way, or attacking it (theirs, beside ours)
export function action(S, id) {
  const op = S.ops[id];
  if (op && op.kind === "assault") return op.phase === "open" ? "defend" : "holding";
  if (op && op.kind === "push") return "join";
  if (S.own[id] === "ru" && onLine(S, id)) return "attack";
  return null;
}

// ---------------------------------------------------------------------------------------------------- the rules
// (the enemy attacks now and then, not all the time: one assault at a time, and a quiet spell after each ends before
// the next — fifteen to thirty minutes of menu time alone, twenty to forty in the global war)
export const RULES = { solo: { open: 4 * 60e3, push: 30 * 60e3, fight: 20 * 60e3, every: [15, 30], most: 1 }, global: { open: 4 * 60e3, push: 30 * 60e3, fight: 20 * 60e3, every: [20, 40], most: 1 } };
const quiet = (S, now, R, rnd = Math.random) => { S.next = Math.max(S.next, now + (R.every[0] + rnd() * (R.every[1] - R.every[0])) * 60e3); };
export function fresh(now = Date.now(), R = RULES.solo) {
  return { own: Object.fromEntries(POINTS.map(p => [p.id, p.start])), ops: {}, next: now + R.every[0] * 60e3, war: 1, history: [], last: now };
}
// time passing: garrisons that held two minutes call for help; calls no one answered lost; a new assault when it's due
export function tick(S, now = Date.now(), R = RULES.solo, rnd = Math.random) {
  const news = [];
  for (const id in S.ops) {
    const op = S.ops[id];
    if (op.phase === "hold" && now >= op.end) { op.phase = "open"; op.end = now + R.open; news.push({ t: "help", id }); }
    else if (op.phase === "open" && now >= op.end) {
      if (op.kind === "assault") { S.own[id] = "ru"; news.push({ t: "lost", id }); quiet(S, now, R, rnd); } else news.push({ t: "stalled", id });
      delete S.ops[id];
    }
  }
  const assaults = Object.values(S.ops).filter(o => o.kind === "assault").length;
  if (now >= S.next && assaults < R.most) {
    {
      // (where they have most of their own ground round it)
      const ours = POINTS.filter(p => S.own[p.id] === "ua" && !S.ops[p.id] && onLine(S, p.id));
      if (ours.length) {
        const w = ours.map(p => NB[p.id].filter(n => S.own[n] === "ru").length);
        let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++;
        S.ops[ours[i].id] = { kind: "assault", phase: "hold", end: now + HOLD_MS }; news.push({ t: "attack", id: ours[i].id });
      }
    }
    S.next = now + (R.every[0] + rnd() * (R.every[1] - R.every[0])) * 60e3;
  }
  news.push(...over(S, now, R));
  return news;
}
// a battle begun at a town: an attack opened there, or the time left made enough to fight it out
export function deploy(S, id, now = Date.now(), R = RULES.solo) {
  const a = action(S, id); if (!a || a === "holding") return null;
  if (a === "attack") S.ops[id] = { kind: "push", phase: "open", end: now + R.push };
  else S.ops[id].end = Math.max(S.ops[id].end, now + R.fight);
  return S.ops[id].kind === "assault" ? "defend" : "secure";
}
// a battle's end: an assault beaten off holds the town, an attack won takes it
export function result(S, id, won, now = Date.now(), R = RULES.solo) {
  const op = S.ops[id]; if (!op) return [];
  const news = [];
  if (op.kind === "assault") { if (!won) S.own[id] = "ru"; news.push({ t: won ? "held" : "lost", id }); quiet(S, now, R); }
  else { if (won) S.own[id] = "ua"; news.push({ t: won ? "taken" : "stalled", id }); }
  delete S.ops[id];
  return news.concat(over(S, now, R));
}
// the war won: they're down to three towns, or we are down to eight; written down, and the next begins
function over(S, now, R) {
  const ua = POINTS.filter(p => S.own[p.id] === "ua").length, ru = POINTS.length - ua;
  const winner = ru <= 3 ? "ukraine" : ua <= (FRONT_ID === "east" ? 8 : Math.max(2, Math.round(POINTS.filter(p => p.start === "ua").length * 0.4))) ? "russia" : null;
  // ("ukraine"/"russia": ours/theirs, whatever the front)
  if (!winner) return [];
  const war = S.war + 1, history = [{ war: S.war, winner, ended: now }, ...S.history].slice(0, 10);
  Object.assign(S, fresh(now, R), { war, history });
  return [{ t: "war", winner }];
}
// how hard the fighting is at a town, 1 to 5: defending is hard; attacking deeper into their ground harder
export function intensity(S, id) {
  const op = S.ops[id]; if (op && op.kind === "assault") return 3;
  const theirs = NB[id].filter(n => S.own[n] === "ru").length;
  return Math.max(1, Math.min(5, 1 + theirs));
}

// ---------------------------------------------------------------------------------------------------- the solo war
// Kept on this machine. Its clock runs only while the game's menu is open on the solo war: time away, in a battle, or
// on the global war is not time the enemy gets
const KEY = nk("peacekeeper.solowar");
let SOLO = null;
export function solo() {
  if (SOLO) return SOLO;
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.own && s.ops) SOLO = s; } catch {}
  if (!SOLO) SOLO = fresh();
  for (const p of POINTS) if (!SOLO.own[p.id]) SOLO.own[p.id] = p.start;
  // (the time since it was last open taken off every clock)
  const now = Date.now(), gap = now - (SOLO.last || now);
  if (gap > 3000) { SOLO.next += gap; for (const id in SOLO.ops) SOLO.ops[id].end += gap; }
  SOLO.last = now; saveSolo();
  return SOLO;
}
export function saveSolo() { if (!SOLO) return; SOLO.last = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(SOLO)); } catch {} }
export function soloTick() { const n = tick(solo()); saveSolo(); return n; }
// (while the global war is on the screen the solo war waits: every clock in it pushed on by the time that passed)
export function soloPause() { const S = solo(), now = Date.now(), gap = now - (S.last || now);
  if (gap > 0) { S.next += gap; for (const id in S.ops) S.ops[id].end += gap; } saveSolo(); }
export function soloDeploy(id) { const k = deploy(solo(), id); saveSolo(); return k; }
export function soloResult(id, won) { const n = result(solo(), id, won); saveSolo(); return n; }
