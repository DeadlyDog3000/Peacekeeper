// PEACEKEEPER — the career between battles: money, what you own, what you carry, who's in your squad, what you're ordered
// to do next. One save (localStorage "peacekeeper.profile"), read by the menu, the battle and the armoury.
//
//   money     earned in battle: each kill, each headshot, the objective, every man of the squad brought home
//   owned     guns and attachments bought (the M4, the M1911 and their standard parts are issued free)
//   loadout   the primary and sidearm you carry and what's fitted to them
//   pack      a grid of cells: each thing you carry takes the room it needs (a rifle a row of cells, a magazine two,
//             a bandage one); what doesn't fit stays behind
//   squad     the men under you: each with his face, his gun, his training (aim) and his armour, bought up with money;
//             a man killed is lost, and another has to be recruited
//   orders    the contracts on offer for the next battle: what to do, how hard, what it pays
import { WEAPONS, ATT, PRIMARIES, SECONDARIES, statsFor, defaultAtt } from "./arms.js";
import { EXTRA_PRICE } from "./parts.js";
import * as VK from "./vkit.js";
import { nk, NATION, ARMOURY } from "./nation.js";

const KEY = nk("peacekeeper.profile");   // (each nation its own career: nation.js)
// the guns each nation issues free (the rest are bought), the first the squad's too
export const ISSUE = { ua: ["m4", "pistol"], ye: ["akm", "makarov"], sa: ["g3", "glock"] }[NATION] || ["m4", "pistol"];
const MAN_ISSUE = ISSUE[0];
export const PRICE = {
  gun: { m4: 0, pistol: 0, makarov: 200, glock: 400, grach: 550, deagle: 1200, akm: 700, ak12: 1300, vityaz: 900, l85: 1100, g3: 1600, mp133: 800, saiga: 1500, mosin: 600, svd: 2600, rpg7: 3500 },
  att: { muzzle: { flash: 0, none: 0, comp: 250, supp: 600, supp2: 1100 }, optic: { iron: 0, pso: 0, dot: 300, holo: 450, rmr: 350, acog: 900, scope: 1400 },
    laser: { none: 0, peq: 350 }, mag: { std: 0, ext: 400 } },
  // (and the rest: parts.js)
  fpv: 100, recon: 100, recruit: 900, aim: [500, 900, 1500], armour: [400, 800, 1300],
};
// ---------------------------------------------------------------------------------------------------- level
// experience from every battle (each kill, each headshot, the battle fought, more for a win); the level it makes
// unlocks the better guns and vehicles. Not there yet, you can still buy one, but dearer: a quarter on its price for
// each level short (two and a half times it at most)
for (const s in EXTRA_PRICE) PRICE.att[s] = Object.assign(PRICE.att[s] || {}, EXTRA_PRICE[s]);
// (another nation's issue guns are bought like the rest; its own are free)
if (NATION !== "ua") { PRICE.gun.m4 = 900; PRICE.gun.pistol = 300; for (const k of ISSUE) PRICE.gun[k] = 0; }
export const XP = { battle: 100, win: 400, kill: 40, head: 20, town: 300 };
export const LEVEL_MAX = 30;
export const xpFor = n => 250 * (n - 1) * n;                  // (the experience level n starts at: 2 at 500, 5 at 5,000, 10 at 22,500)
export const levelOf = xp => { let n = 1; while (n < LEVEL_MAX && xp >= xpFor(n + 1)) n++; return n; };
export const xpNow = (p = load()) => p.xp || 0;
export const level = (p = load()) => levelOf(xpNow(p));
// beginner levels, for the solo war's battles only: fewer hostiles, slower to react and wilder with their rounds, softer
// hits, and no armour or helicopters early on. AUTO (the default) gives a new player RECRUIT for his first three battles
// and BEGINNER up to his tenth; or chosen in OPTIONS (SOLO BATTLES), kept on this machine
export const BEGINNER = {
  recruit: { name: "RECRUIT", foes: 0.55, hurt: 0.5, aim: 1.9, react: 1.7, int: 1 },
  beginner: { name: "BEGINNER", foes: 0.75, hurt: 0.72, aim: 1.4, react: 1.3, int: 2 } };
// (a battle at a beginner level is for beginners: a friend who's won this many on his own can't come into it)
export const BEGIN_CAP = 5;
export const soloLevelSet = () => { try { return localStorage.getItem("peacekeeper.soloLevel") || "auto"; } catch { return "auto"; } };
export function soloLevel(p = load()) { const set = soloLevelSet();
  if (set === "normal") return null; if (BEGINNER[set]) return BEGINNER[set];
  const n = p.battles || 0; return n < 3 ? BEGINNER.recruit : n < 10 ? BEGINNER.beginner : null; }
export const GUN_LEVEL = { m4: 1, pistol: 1, makarov: 1, glock: 2, grach: 3, deagle: 5, mosin: 1, akm: 2, mp133: 2, vityaz: 3, l85: 4, ak12: 5, saiga: 6, g3: 7, svd: 9, rpg7: 10 };
export const VEHICLE_LEVEL = { pickup: 1, jeep: 2, m113: 5, bird: 6, heli: 8, tank: 12 };
export const shortBy = need => Math.max(0, (need || 1) - level());
export const markUp = need => Math.min(2.5, 1 + 0.25 * shortBy(need));
const round50 = v => Math.round(v / 50) * 50;
// (guns and vehicles dear: three times the list price to buy — a gun or a machine is something worked for over many
//  battles, not bought after one. Repairs stay at the list price)
export const DEAR = 3;
export const gunPrice = k => round50((PRICE.gun[k] || 0) * DEAR * markUp(GUN_LEVEL[k]));
export const manGunPrice = k => round50((MAN_GUN[k] || 0) * DEAR * markUp(GUN_LEVEL[k]));
export const TOWN_PRIZE = 2500;
export const PAY = { kill: 25, head: 15, survivor: 150, squad: 15 };   // (a kill $25: the contract and the men brought home are the pay; killing is the job, not a bounty)
export const SQUAD_MAX = 6;
// (how many men he may lead: one to begin with, and a place more for every battle won, up to six)
export const squadCap = (p = load()) => Math.min(SQUAD_MAX, 1 + (p.won || 0));
const NAMES = { ye: ["AL-HADDAD", "SALEH", "AL-AHMAR", "BAWAZIR", "AL-YAFII", "QASSEM", "NASSER", "AL-AMRI", "HUSSEIN", "ABDULLAH", "AL-MAQTARI", "SAEED", "AL-ZUBAIDI", "MANSOUR", "AL-SHAMI", "YAHYA"],
  sa: ["AL-OTAIBI", "AL-QAHTANI", "AL-GHAMDI", "AL-HARBI", "AL-SHAMMARI", "AL-DOSARI", "AL-ZAHRANI", "AL-MUTAIRI", "AL-ANAZI", "AL-SUBAIE", "AL-SHEHRI", "AL-ASMARI", "AL-JOHANI", "AL-MALKI", "AL-BUQAMI", "AL-RASHEED"] }[NATION] || ["HAWK", "MILLER", "REYES", "KOVAL", "OKAFOR", "TANAKA", "BRANDT", "MORAN", "SILVA", "NOWAK", "DUBOIS", "ASANTE", "PARK", "HALE", "IVANOV", "QUINN"];
const FACES = ["soldier2", "soldier3", "soldier4", "soldier5", "soldier6", "soldier7", "soldier8", "soldier9"];

// ---------------------------------------------------------------------------------------------------- the pack
// (the grid's size is the pack's: a bigger pack, more cells)
export const packSize = (P = load()) => { const g = GEAR.pack[((P.loadout || {}).gear || {}).pack || "assault"] || GEAR.pack.assault; return [g.w, g.h]; };
export let PACK_W = 10, PACK_H = 5;
const sizeUp = () => { [PACK_W, PACK_H] = packSize(); };
// the room a thing takes, in cells (w across, h down)
// (a gun is the biggest thing in the pack, as it is in life: a rifle three rows deep and most of the pack long)
const GUN_CELLS = { m4: 8, akm: 8, ak12: 8, vityaz: 6, mp133: 9, saiga: 9, mosin: 10, rpg7: 10, g3: 9, l85: 7, svd: 10, pistol: 3, makarov: 2, glock: 3, grach: 3, deagle: 4 };
export const MAG_TYPE = { m4: "stanag", l85: "stanag", akm: "ak", g3: "g3", svd: "svd", pistol: "m1911", makarov: "pm", glock: "g17", grach: "grach", deagle: "ae50", ak12: "ak545", vityaz: "9mm", mp133: "shells", saiga: "saiga", mosin: "clip", rpg7: "pg7" };
export const MAG_NAME = { stanag: "5.56 MAG", ak: "7.62×39 MAG", g3: "7.62×51 MAG", svd: "7.62×54R MAG", m1911: ".45 MAG", pm: "9×18 MAG", g17: "GLOCK 9MM MAG", grach: "GRACH 9MM MAG", ae50: ".50 AE MAG", ak545: "5.45×39 MAG", "9mm": "9MM MAG", shells: "12 GA SHELLS ×6", saiga: "12 GA BOX MAG", clip: "7.62×54R STRIPPER CLIP", pg7: "PG-7V ROCKET" };
// (what costs money to take: rockets)
export const MAG_PRICE = { pg7: 150 };
// (the special weapons: carried as well as the rifle and the sidearm, slung on the back, on 3 in battle)
export const SPECIAL = ["rpg7"], ROCKET_BAG = 2;
export function itemSize(it) {
  if (it.kind === "gun") return SECONDARIES.includes(it.gun) ? [GUN_CELLS[it.gun] || 3, 2] : [GUN_CELLS[it.gun] || 8, 3];
  if (it.kind === "mag") return ["m1911", "pm", "g17", "grach", "ae50", "clip"].includes(it.type) ? [1, 1] : it.type === "pg7" ? [4, 1] : it.type === "shells" ? [2, 1] : [1, 2];
  if (it.kind === "bandage") return [1, 1];
  if (it.kind === "dressing") return [2, 1];
  if (it.kind === "fpv") return [3, 2];
  if (it.kind === "recon") return [2, 2];
  return [1, 1];
}
// the rounds a magazine of this type holds, as the gun that takes it is fitted (an extended one holds half again)
export function magCap(type, P = load()) {
  for (const [slot, key, att] of [["p", P.loadout.primary, P.loadout.pAtt], ["s", P.loadout.secondary, P.loadout.sAtt], ["x", P.loadout.special, P.loadout.xAtt]]) if (key && MAG_TYPE[key] === type) return statsFor(key, att).magSize; void 0;
  const g = Object.keys(MAG_TYPE).find(k => MAG_TYPE[k] === type); return WEAPONS[g].mag;
}
const occ = (items, skip) => { const g = Array.from({ length: PACK_H }, () => new Array(PACK_W).fill(null));
  for (const it of items) { if (it === skip) continue; const [w, h] = itemSize(it); for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) if (g[y]) g[y][x] = it; } return g; };
export function fits(items, it, x, y) {
  sizeUp(); const [w, h] = itemSize(it); if (x < 0 || y < 0 || x + w > PACK_W || y + h > PACK_H) return false;
  const g = occ(items, it); for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (g[yy][xx]) return false; return true;
}
// put a thing in the first place it fits (top-left first); false if there's no room
export function place(items, it) {
  sizeUp();
  for (let y = 0; y < PACK_H; y++) for (let x = 0; x < PACK_W; x++) if (fits(items, it, x, y)) { it.x = x; it.y = y; items.push(it); return true; }
  return false;
}
// after a battle: the pack as it went in (start, a copy of it), so it needn't be packed again — magazines full, the
// bandages and dressings back, and what costs money (drones, rockets) bought again if there's the money for it;
// anything picked up on the way that's still there stays, where there's room
const restockKey = it => it.kind === "mag" ? "mag:" + it.type : it.kind === "gun" ? "gun:" + it.gun : it.kind;
const restockPrice = it => it.kind === "fpv" || it.kind === "recon" ? PRICE[it.kind] || 0 : it.kind === "mag" ? MAG_PRICE[it.type] || 0 : 0;
export function restock(start) {
  const p = load(); sizeUp(); if (!Array.isArray(start) || !start.length) return { cost: 0, bought: 0, short: 0 };
  const left = {}; for (const it of p.pack) { const k = restockKey(it); left[k] = (left[k] || 0) + 1; }
  const out = []; let cost = 0, bought = 0, short = 0;
  for (const it0 of start) {
    const it = { ...it0 }; if (it.kind === "mag") delete it.rounds;
    const k = restockKey(it);
    if (left[k] > 0) left[k]--;
    else { const pr = restockPrice(it); if (pr) { if (p.money - cost < pr) { short++; continue; } cost += pr; bought++; } }
    out.push(it);
  }
  // (whatever else is still in it, picked up or landed back: kept where it fits)
  for (const it of p.pack) { const k = restockKey(it); if (left[k] > 0) { left[k]--; const c = { ...it }; delete c.x; delete c.y; place(out, c); } }
  // (the special weapon's rocket bag, filled again at the rockets' price)
  { const lo = p.loadout, t = lo.special && MAG_TYPE[lo.special]; if (t) { const pr = MAG_PRICE[t] || 0; lo.rockets = lo.rockets || 0;
    while (lo.rockets < ROCKET_BAG) { if (p.money - cost < pr) { short++; break; } cost += pr; bought++; lo.rockets++; } } }
  p.loadout.pack = out; p.money -= cost; save();
  return { cost, bought, short };
}
export function defaultPack(lo) {
  const items = [];
  place(items, { kind: "gun", gun: lo.primary, slot: "p" }); place(items, { kind: "gun", gun: lo.secondary, slot: "s" });
  for (let i = 0; i < 5; i++) place(items, { kind: "mag", type: MAG_TYPE[lo.primary] });
  for (let i = 0; i < 3; i++) place(items, { kind: "mag", type: MAG_TYPE[lo.secondary] });
  for (let i = 0; i < 3; i++) place(items, { kind: "bandage" });
  for (let i = 0; i < 2; i++) place(items, { kind: "dressing" });
  return items;
}

// ---------------------------------------------------------------------------------------------------- gear
// what a loadout wears, each piece bought once and then worn by any loadout: the helmet (how much of a round to the head
// it stops), the body armour (how much of one to the body), the pack (the grid's size), the radio (how many orders it
// carries to the squad)
export const GEAR = {
  helmet: {
    ach: { name: "ACH", price: 0, head: 1, desc: "The issue helmet. Stops fragments; a rifle round to the head still kills." },
    fast: { name: "HIGH-CUT BALLISTIC", price: 900, head: 0.7, desc: "Lighter and harder. Takes some of a rifle round." },
    exfil: { name: "LEVEL IIIA+ SHELL", price: 2200, head: 0.48, desc: "The best there is: a man walks away from one round to the head." },
  },
  vest: {
    rig: { name: "CHEST RIG", price: 0, body: 1, desc: "Pouches, no plates. Light." },
    plate3: { name: "PLATE CARRIER · III", price: 800, body: 0.82, desc: "Steel plates front and back." },
    plate4: { name: "PLATE CARRIER · IV", price: 1900, body: 0.66, desc: "Ceramic plates that stop armour-piercing rounds." },
  },
  pack: {
    assault: { name: "ASSAULT PACK", price: 0, w: 10, h: 5, desc: "A day's kit. 10 × 5 cells." },
    patrol: { name: "PATROL PACK", price: 650, w: 11, h: 6, desc: "Room for more magazines and first aid. 11 × 6 cells." },
    ruck: { name: "RUCKSACK", price: 1500, w: 12, h: 8, desc: "Everything you can carry. 12 × 8 cells." },
  },
  radio: {
    hand: { name: "HANDHELD RADIO", price: 0, slots: 2, desc: "Two orders to the squad." },
    prc152: { name: "MANPACK · PRC-152", price: 600, slots: 3, desc: "Three orders." },
    prc117: { name: "MANPACK · PRC-117", price: 1400, slots: 4, desc: "Four orders." },
    satcom: { name: "SATCOM TERMINAL", price: 2600, slots: 6, desc: "Six: every order the squad knows." },
  },
};
export const GEAR_SLOTS = { helmet: "HEADGEAR", vest: "BODY ARMOUR", pack: "PACK", radio: "RADIO" };
// the orders a squad can be given by radio (each with its key in battle); a loadout carries as many as its radio holds
export const ORDERS = {
  follow: { name: "FOLLOW ME", key: "Z", price: 0, desc: "The squad keeps a wedge behind you and takes cover near you when it's shot at." },
  hold: { name: "HOLD", key: "H", price: 0, desc: "Stay where you are and fight from there." },
  move: { name: "MOVE THERE", key: "L", price: 300, desc: "Each man to cover near where you're looking." },
  assault: { name: "ASSAULT", key: "T", price: 700, desc: "Forward to where you're looking by bounds: half moves while half covers it." },
  suppress: { name: "SUPPRESS", key: "G", price: 500, desc: "Every man puts fire on where you're looking: heads down there while you move." },
  flank: { name: "FLANK", key: "Y", price: 900, desc: "Round the side of where you're looking, then in." },
};
export const LOADOUT_PRICE = [0, 1500, 3000, 5000, 8000], LOADOUT_MAX = 5;
const newLoadout = (name, from) => { const lo = from ? JSON.parse(JSON.stringify(from)) : { primary: ISSUE[0], pAtt: defaultAtt(ISSUE[0]), secondary: ISSUE[1], sAtt: defaultAtt(ISSUE[1]),
  gear: { helmet: "ach", vest: "rig", pack: "assault", radio: "hand" }, orders: ["follow", "hold"] };
  lo.name = name; if (!from) lo.pack = defaultPack(lo); return lo; };

// ---------------------------------------------------------------------------------------------------- the save
function fresh() {
  // (packV: the layout's version, 2 since guns grew)
  return { v: 2, money: 1200, earned: 0, battles: 0, won: 0, kills: 0,
    owned: { guns: [...ISSUE], att: ["flash", "none", "iron", "std", "pso"], gear: ["ach", "rig", "assault", "hand"], orders: ["follow", "hold"] },
    loadouts: [null], cur: 0,
    squad: [Object.assign(recruit(0), { name: NAMES[0], face: FACES[0] })],
    nextName: 1, orders: null, packV: 2 };
}
// (a new man's worth isn't known until he's been under fire: green, steady or a veteran, found out after his first fight)
export const GRADES = { green: { name: "GREEN", k: 0.82 }, steady: { name: "STEADY", k: 1 }, veteran: { name: "VETERAN", k: 1.22 } };
export function recruit(i = 0) { const r = Math.random(); return { id: Math.random().toString(36).slice(2, 8), name: NAMES[i % NAMES.length], face: FACES[i % FACES.length], aim: 0, armour: 0, gun: MAN_ISSUE, att: { ...defaultAtt(MAN_ISSUE), optic: "dot" }, kills: 0, battles: 0, grade: r < 0.35 ? "green" : r < 0.82 ? "steady" : "veteran" }; }
export const gradeKnown = m => (m.battles || 0) > 0;
let P = null;
export function load() {
  if (P) return P;
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && (s.v === 1 || s.v === 2)) P = s; } catch {}
  if (!P) P = fresh();
  // (experience: from before levels, what the battles fought and won would have given)
  // (battles won on your own, no one else in it: before it was counted, every win)
  if (P.soloWon == null) P.soloWon = P.won || 0;
  if (P.xp == null) P.xp = (P.battles || 0) * XP.battle + (P.won || 0) * XP.win + (P.kills || 0) * XP.kill;
  // (a first-version save: its one loadout and pack become the first of the loadouts)
  if (P.v === 1) { const lo = P.loadout; lo.name = "LOADOUT 1"; lo.gear = { helmet: "ach", vest: "rig", pack: "patrol", radio: "hand" }; lo.orders = ["follow", "hold"]; lo.pack = P.pack;
    delete P.loadout; delete P.pack; P.loadouts = [lo]; P.cur = 0; P.owned.gear = ["ach", "rig", "assault", "patrol", "hand"]; P.owned.orders = ["follow", "hold", "move", "assault"]; P.v = 2; }
  // (the loadout chosen, and its pack, as P.loadout and P.pack: kept out of the save itself)
  Object.defineProperty(P, "loadout", { get() { return P.loadouts[P.cur] || P.loadouts[0]; }, configurable: true, enumerable: false });
  Object.defineProperty(P, "pack", { get() { return P.loadout.pack; }, configurable: true, enumerable: false });
  if (!P.loadouts[0]) { P.loadouts[0] = newLoadout("LOADOUT 1"); save(); }
  // (from before each man owned his own guns: he keeps the one he was carrying)
  for (const m of P.squad || []) if (!m.guns) m.guns = m.gun === MAN_ISSUE ? [MAN_ISSUE] : [MAN_ISSUE, m.gun];
  // (packed when guns took less room: each loadout's pack laid out again, guns first, what no longer fits left out)
  if ((P.packV || 1) < 2) { const was = P.cur;
    P.loadouts.forEach((lo, i) => { P.cur = i; const old = (lo.pack || []).slice().sort((a, b) => (b.kind === "gun") - (a.kind === "gun")); lo.pack = [];
      for (const it of old) { delete it.x; delete it.y; place(lo.pack, it); } });
    P.cur = was; P.packV = 2; save(); }
  // (the RPG was a primary once: now it's the special weapon, carried as well, and the rifle it pushed out comes back)
  if ((P.specV || 0) < 1) {
    for (const lo of P.loadouts) if (SPECIAL.includes(lo.primary)) {
      const k = ISSUE[0]; lo.special = lo.primary; lo.xAtt = lo.pAtt; lo.rockets = ROCKET_BAG; lo.primary = k; lo.pAtt = { ...defaultAtt(k), ...((lo.attOf || {})[k] || {}) };
      const gi = (lo.pack || []).find(i => i.kind === "gun" && i.slot === "p"); if (gi) gi.gun = k; }
    P.specV = 1; save(); }
  return P;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {} }

// ---------------------------------------------------------------------------------------------------- gear, orders, loadouts
// a different gun in a slot: its place in the pack taken (if it fits), its magazines in place of the old one's
// (each gun keeps the attachments it was last set up with: put down for another and taken up again, it comes back
//  as it was, not stripped to its issue parts; loadout.attOf, by gun)
export function gunAtt(k) { const a = (load().loadout.attOf || {})[k]; return a ? { ...defaultAtt(k), ...a } : defaultAtt(k); }
export function keepAtt(k, att) { if (!k || !att) return; const lo = load().loadout; (lo.attOf ||= {})[k] = { ...att }; }
export function swapGun(sl, k) {
  // (the special weapon: on his back, not in the pack, with its own bag of rockets, full the first time it's carried)
  if (sl === "x") { const P = load(), lo = P.loadout; if (lo.special) keepAtt(lo.special, lo.xAtt);
    lo.special = k || null; lo.xAtt = k ? gunAtt(k) : null; if (k && lo.rockets == null) lo.rockets = ROCKET_BAG;
    save(); return; }
  const P = load(), lo = P.loadout, old = sl === "p" ? lo.primary : lo.secondary;
  keepAtt(old, sl === "p" ? lo.pAtt : lo.sAtt);
  if (sl === "p") { lo.primary = k; lo.pAtt = gunAtt(k); } else { lo.secondary = k; lo.sAtt = gunAtt(k); }
  const items = lo.pack, gi = items.find(i => i.kind === "gun" && i.slot === sl);
  if (gi) items.splice(items.indexOf(gi), 1);
  const n = { kind: "gun", gun: k, slot: sl };
  if (gi && fits(items, n, gi.x, gi.y)) { n.x = gi.x; n.y = gi.y; items.push(n); } else if (!place(items, n)) {
    // (no room: the smallest things put back until it fits)
    const small = items.filter(i => i.kind !== "gun").sort((a, b) => itemSize(a)[0] * itemSize(a)[1] - itemSize(b)[0] * itemSize(b)[1]);
    while (small.length && !place(items, n)) items.splice(items.indexOf(small.shift()), 1);
  }
  // (the old gun's magazines become the new one's; rockets aren't magazines: bought ones are paid back, and no magazine turns into one)
  { const ot = MAG_TYPE[old], nt = MAG_TYPE[k];
    if (ot !== nt) for (const it of [...items]) if (it.kind === "mag" && it.type === ot) {
      if (MAG_PRICE[ot]) { P.money += MAG_PRICE[ot]; items.splice(items.indexOf(it), 1); }
      else if (MAG_PRICE[nt]) items.splice(items.indexOf(it), 1);
      else { it.type = nt; delete it.rounds; } } }
  // (magazines that no longer fit — a rifle's are taller than a pistol's — put back)
  for (const it of [...items]) if (it.kind === "mag" && !fits(items, it, it.x, it.y)) { items.splice(items.indexOf(it), 1); place(items, it); }
  save();
}
export const ownsGear = id => load().owned.gear.includes(id);
export function buyGear(slot, id) { const p = load(), c = GEAR[slot][id].price; if (ownsGear(id) || p.money < c) return false; p.money -= c; p.owned.gear.push(id); save(); return true; }
// wearing it: a smaller pack puts back whatever no longer fits
export function wear(slot, id) {
  const p = load(), lo = p.loadout; if (!ownsGear(id)) return false; lo.gear[slot] = id;
  if (slot === "pack") { const keep = [], items = lo.pack.slice().sort((a, b) => (b.kind === "gun") - (a.kind === "gun")); lo.pack.length = 0;
    for (const it of items) { if (!fits(lo.pack, it, it.x, it.y)) { if (!place(lo.pack, it)) continue; } else lo.pack.push(it); keep.push(it); } }
  if (slot === "radio") lo.orders = lo.orders.slice(0, GEAR.radio[id].slots);
  save(); return true;
}
// the vehicles: bought once and yours for good. One destroyed is a wreck at the motor pool, put right for money (a
// third of its price) before it can be called in again
export const VEHICLES = { bird: { name: "THE LITTLE BIRD", price: 7000 }, tank: { name: "THE TANK", price: 30000 }, heli: { name: "THE BLACK HAWK", price: 18000 },
  jeep: { name: "THE HUMVEE", price: 3500 }, pickup: { name: "THE PICKUP", price: 1600 }, m113: { name: "THE M113", price: 9000 } };
// (saves from before: one lost then is still yours, wrecked)
function vehicleBook() { const p = load(); p.vehicles = p.vehicles || {}; p.wrecked = p.wrecked || {};
  if (p.lostVehicles) { for (const k in p.lostVehicles) if (p.lostVehicles[k]) { p.vehicles[k] = true; p.wrecked[k] = true; } delete p.lostVehicles; save(); }
  // (from before the garage: the armoured Humvee was a Humvee of its own. Whoever had either has the one Humvee now,
  //  with the gun it had — and the shield, for the armoured one's owner — bought and fitted; wrecked only if every one
  //  they had was)
  if (!p.vkit) { p.vkit = { owned: {}, fit: {} }; const J = p.vehicles.jeep, A = p.vehicles.jeepA;
    if (J || A) { p.vehicles.jeep = true; p.vkit.owned.jeep = A ? ["m2", "m2s"] : ["m2"]; p.vkit.fit.jeep = { gun: A ? "m2s" : "m2" };
      if ((!J || p.wrecked.jeep) && (!A || p.wrecked.jeepA)) p.wrecked.jeep = true; else delete p.wrecked.jeep; }
    delete p.vehicles.jeepA; delete p.wrecked.jeepA; save(); }
  return p; }
// ---- the garage: the parts bought for each vehicle (yours for good) and what each has fitted (vkit.js)
export const vehicleFit = k => VK.full(k, (vehicleBook().vkit.fit || {})[k]);
export const ownsPart = (k, slot, id) => { const q = VK.part(k, slot, id); return !!q && (q.price === 0 || ((vehicleBook().vkit.owned || {})[k] || []).includes(slot + ":" + id) || ((vehicleBook().vkit.owned || {})[k] || []).includes(id)); };
export const partPrice = (k, slot, id) => { const q = VK.part(k, slot, id); return q ? round50(q.price * DEAR) : 0; };
// (buy what the list has that isn't yours yet, all or none; then fit the whole fit, if every part of it is yours)
export function buyParts(k, list) { const p = vehicleBook(), need = list.filter(([s, id]) => !ownsPart(k, s, id)), c = need.reduce((a, [s, id]) => a + partPrice(k, s, id), 0);
  if (p.money < c) return false; p.money -= c; const o = p.vkit.owned[k] = p.vkit.owned[k] || []; for (const [s, id] of need) o.push(s + ":" + id); save(); return true; }
export function fitVehicle(k, fit) { const f = VK.full(k, fit); for (const s in f) if (!ownsPart(k, s, f[s])) return false; const p = vehicleBook(); p.vkit.fit[k] = f; save(); return true; }
export const ownsVehicle = k => !!vehicleBook().vehicles[k];
export const vehicleWrecked = k => !!vehicleBook().wrecked[k];
export const vehiclePrice = k => round50(VEHICLES[k].price * DEAR * markUp(VEHICLE_LEVEL[k]));
export const wreckRepairPrice = k => Math.round(VEHICLES[k].price * 0.3 / 50) * 50;
export function buyVehicle(k) { const p = vehicleBook(), c = vehiclePrice(k); if (p.money < c) return false; p.money -= c; p.vehicles[k] = true; delete p.wrecked[k]; save(); return true; }
export function repairWreck(k) { const p = vehicleBook(), c = wreckRepairPrice(k); if (!p.wrecked[k] || p.money < c) return false; p.money -= c; delete p.wrecked[k]; save(); return true; }
export function loseVehicle(k) { const p = vehicleBook(); if (p.vehicles[k]) { p.wrecked[k] = true; save(); } }
// money spent in the field (a repair at the motor pool): false if there isn't enough
export function spend(n) { const p = load(); if (p.money < n) return false; p.money -= n; save(); return true; }
export const ownsOrder = k => load().owned.orders.includes(k);
export function buyOrder(k) { const p = load(), c = ORDERS[k].price; if (ownsOrder(k) || p.money < c) return false; p.money -= c; p.owned.orders.push(k); save(); return true; }
export const radioSlots = (lo = load().loadout) => GEAR.radio[lo.gear.radio].slots;
// on the radio or off it: only as many as its slots
export function toggleOrder(k) { const lo = load().loadout; const i = lo.orders.indexOf(k);
  if (i >= 0) lo.orders.splice(i, 1); else { if (!ownsOrder(k) || lo.orders.length >= radioSlots(lo)) return false; lo.orders.push(k); }
  save(); return true; }
export function buyLoadout() { const p = load(), n = p.loadouts.length, c = LOADOUT_PRICE[n]; if (n >= LOADOUT_MAX || p.money < c) return false;
  p.money -= c; p.loadouts.push(newLoadout("LOADOUT " + (n + 1), p.loadout)); p.cur = n; save(); return true; }
export function useLoadout(i) { const p = load(); if (!p.loadouts[i]) return; p.cur = i; save(); }
// what the loadout's gear does in battle
export function gearStats(lo = load().loadout) { return { head: GEAR.helmet[lo.gear.helmet].head, body: GEAR.vest[lo.gear.vest].body }; }

// ---------------------------------------------------------------------------------------------------- buying
export const ownsGun = k => load().owned.guns.includes(k);
export const ownsAtt = a => load().owned.att.includes(a);
export function buyGun(k) { const p = load(), c = gunPrice(k); if (ownsGun(k) || p.money < c) return false; p.money -= c; p.owned.guns.push(k); save(); return true; }
export function attPrice(slot, a) { return (PRICE.att[slot] || {})[a] ?? 0; }
export function buyAtt(slot, a) { const p = load(), c = attPrice(slot, a); if (ownsAtt(a) || p.money < c) return false; p.money -= c; p.owned.att.push(a); save(); return true; }
export function buyRecruit() {
  const p = load(); if (p.squad.length >= squadCap(p) || p.money < PRICE.recruit) return false;
  p.money -= PRICE.recruit; const r = recruit(p.nextName); p.nextName++;
  // (a face not already in the squad)
  const used = new Set(p.squad.map(m => m.face)); r.face = FACES.find(f => !used.has(f)) || r.face;
  p.squad.push(r); save(); return r;
}
export function upgrade(m, what) {
  const p = load(), lvl = m[what], c = PRICE[what][lvl]; if (c === undefined || p.money < c) return false;
  p.money -= c; m[what]++; save(); return true;
}
// a squad man's guns: his own, each bought for him (the M4 he's issued free); he carries the one chosen, with
// attachments you own
export const SQUAD_GUNS = ["m4", "akm", "ak12", "vityaz", "l85", "g3", "mp133", "saiga", "mosin", "svd"].filter(k => !ARMOURY[NATION] || ARMOURY[NATION].p.includes(k) || k === MAN_ISSUE).sort((a, b) => (b === MAN_ISSUE) - (a === MAN_ISSUE));
export const MAN_GUN = { m4: 900, akm: 450, ak12: 850, vityaz: 600, l85: 750, g3: 1100, mp133: 500, saiga: 950, mosin: 350, svd: 1800 };
// a squad man's drones: FPVs and recon quads bought for him, carried in his kit and flown by him in battle (threats.js),
// two of each at most. One flown is gone (paid back when the battle's won, as yours are); a recon quad that lands comes back
export const MAN_DRONES = 2;
export function buyManDrone(m, kind) { const p = load(), c = PRICE[kind]; m.drones = m.drones || { fpv: 0, recon: 0 };
  if (!c || (m.drones[kind] || 0) >= MAN_DRONES || p.money < c) return false; p.money -= c; m.drones[kind] = (m.drones[kind] || 0) + 1; save(); return true; }
export function sellManDrone(m, kind) { const p = load(); if (!m.drones || !(m.drones[kind] > 0)) return false; m.drones[kind]--; p.money += PRICE[kind]; save(); return true; }
MAN_GUN[MAN_ISSUE] = 0;
export const manOwns = (m, k) => k === MAN_ISSUE || (m.guns || []).includes(k);
export function equipMan(m, gun, att) { if (!manOwns(m, gun)) return false; m.gun = gun; m.att = att; save(); return true; }
export function buyManGun(m, k) { const p = load(), c = MAN_GUN[k] === undefined ? undefined : manGunPrice(k); if (c === undefined || manOwns(m, k) || p.money < c) return false; p.money -= c; (m.guns = m.guns || ["m4"]).push(k); save(); return true; }

// what a squad man is, in the fight: how fast he finds a target and how true he shoots, how much a hit takes off him
export function manStats(m) { const g = (GRADES[m.grade] || GRADES.steady).k; return { react: (1 - m.aim * 0.18) / g, spread: (1 - m.aim * 0.2) / g, armour: 1 - m.armour * 0.15 }; }

// ---------------------------------------------------------------------------------------------------- orders
// three contracts on offer at a time, each for a sector; done or failed, new ones come
export const KINDS = {
  secure: { name: "SECURE", text: "Clear the village of every hostile.", pay: 2500 },
  raid: { name: "RAID", text: "Find the weapons cache in the village and destroy it. Then get out.", pay: 3000 },
  hvt: { name: "HIGH-VALUE TARGET", text: "A hostile commander is in the village. Kill him; the rest may run.", pay: 3300 },
  defend: { name: "HOLD THE CROSSROADS", text: "Take the village, then hold it against the counter-attack.", pay: 3800 },
  // (the rest are laid out and run by battle/missions.js)
  demolition: { name: "DEMOLITION", text: "Three dumps of shells and fuel are hidden round the town. Put a charge on each.", pay: 3400 },
  silence: { name: "SILENCE THE GUNS", text: "Three mortars behind the town are shelling our line, and will shell you. Blow all three.", pay: 3800 },
  comms: { name: "CUT THE WIRE", text: "Bring down their radio mast, then get back to the base. Until it falls they can call for more men.", pay: 3000 },
  documents: { name: "DOCUMENTS", text: "Their plans are in one of four houses. Search them, find the papers and bring them home.", pay: 3300 },
  rescue: { name: "RESCUE", text: "One of ours is held in the town. Find the house, free him and bring him home alive.", pay: 3900 },
  snatch: { name: "TAKE HIM ALIVE", text: "We want their officer talking. Wound or corner him, take him, and bring him back. Dead, he's worth nothing.", pay: 4200 },
  pilot: { name: "DOWNED PILOT", text: "A helicopter is down near the town. Reach the pilot before he bleeds out of luck, and hold until the medevac comes.", pay: 4000 },
  hold3: { name: "TAKE THREE POSITIONS", text: "Take the three marked positions one by one: clear each, and stand on it until it's ours.", pay: 3600 },
  convoy: { name: "CONVOY AMBUSH", text: "Three lorries are coming down the north road. Be waiting. Stop them before they unload in the town.", pay: 3700 },
  recon: { name: "RECONNAISSANCE", text: "Put your sights, or a drone, on three things in the town and report them, then get home. Unseen pays more.", pay: 2900 },
  defuse: { name: "BOMB DISPOSAL", text: "They've wired the town to blow. Find the four charges and cut the leads before the clock runs out.", pay: 4000 },
  recover: { name: "RECOVER THE HUMVEE", text: "They took one of our Humvees. Get to it, get in and drive it home in one piece.", pay: 3300 },
  // (the story's operations: never offered as contracts, played from their own card on the war map)
  story: { name: "OPERATION NIGHTINGALE", text: "A drone crew, callsign Nightingale, has been silent for two hours behind the village. Find their drone, find them, and bring them home.", pay: 6000, story: true },
};
// What's waiting is never known for certain. Each contract has its truth — how many hostiles, and what else is there —
// and the intel on it, which may be good, fair or poor: a count to within one, to within a few, or none at all; the
// threats it reports, some of them (poor intel misses most and may report what isn't there). The briefing shows the
// intel; the battle is the truth, each threat made known on the radio when it shows itself, each one met paid extra.
export const THREATS = {
  drones: { name: "DRONES", radio: "DRONE OVERHEAD, GET UNDER COVER!" },
  armour: { name: "ARMOUR", radio: "ARMOUR ON THE ROAD. STAY OFF IT" },
  heli: { name: "HELICOPTER", radio: "ENEMY HELICOPTER INBOUND, AND IT'S CARRYING TROOPS" },
  snipers: { name: "SNIPERS", radio: "SNIPER! HE'S IN THE TREES" },
  mortars: { name: "MORTARS", radio: "INCOMING! MORTARS" },
  ambush: { name: "AMBUSH", radio: "CONTACT REAR, IT'S AN AMBUSH!" },
  reinforced: { name: "REINFORCEMENTS", radio: "MORE OF THEM COMING. A LOT MORE" },
  mines: { name: "MINES", radio: "MINES. WATCH YOUR STEP" },
};
export const HAZARD = 0.15;   // (each threat met: this much of the contract's pay again)
const pickN = (arr, n) => arr.slice().sort(() => Math.random() - 0.5).slice(0, n);
function brief(diff) {
  const R = Math.random, hostiles = 14 + diff * 3 + Math.floor(R() * 10) - 3;
  const nT = Math.min(3, Math.floor(R() * (diff + 1.4))), threats = pickN(Object.keys(THREATS), nT);
  const intel = R() < 0.3 ? "POOR" : R() < 0.65 ? "FAIR" : "GOOD", w = { POOR: 0, FAIR: 3, GOOD: 1 }[intel];
  const est = intel === "POOR" ? null : [Math.max(4, hostiles - Math.floor(R() * (w + 1))), hostiles + Math.floor(R() * (w + 1))];
  // (what the intel says is there: good, most of the truth; fair, some; poor, little — and now and then a false report)
  const seen = threats.filter(() => R() < { POOR: 0.2, FAIR: 0.5, GOOD: 0.85 }[intel]);
  if (R() < { POOR: 0.4, FAIR: 0.2, GOOD: 0.05 }[intel]) { const f = pickN(Object.keys(THREATS).filter(t => !threats.includes(t)), 1)[0]; if (f) seen.push(f); }
  return { hostiles, threats, intel, est, reported: seen };
}
export function orders(sectors = []) {
  const p = load();
  if (!p.orders || !p.orders.length || p.orders.some(o => !o.intel)) {
    const kinds = pickN(Object.keys(KINDS).filter(k => !KINDS[k].story), 3), out = [];
    for (let i = 0; i < 3; i++) { const k = kinds[i], diff = 1 + Math.floor(Math.random() * 3);
      const sec = sectors.length ? sectors[Math.floor(Math.random() * sectors.length)] : null;
      out.push({ id: Math.random().toString(36).slice(2, 8), kind: k, diff, sector: sec, pay: Math.round(KINDS[k].pay * (0.7 + diff * 0.3) / 50) * 50, ...brief(diff) }); }
    p.orders = out; save();
  }
  return p.orders;
}
// the mission at a town attacked with no contract: each town's its own, and another the next day
export function townMission(id, day = Math.floor(Date.now() / 864e5)) { const K = Object.keys(KINDS).filter(k => k !== "defend" && !KINDS[k].story); let h = 2166136261 ^ day * 7919; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; return K[(h >>> 0) % K.length]; }
// a battle with no contract: still not what it seems
export function freeBattle(kind = "secure") { const diff = 1 + Math.floor(Math.random() * 2);
  // (a story operation: what's there is what the story says, no more)
  if (KINDS[kind] && KINDS[kind].story) return { id: null, kind, diff: 2, pay: KINDS[kind].pay, hostiles: 12, threats: [], intel: "GOOD", est: [10, 14], reported: [] };
  return { id: null, kind, diff, pay: KINDS[kind].pay, ...brief(diff) }; }
// the battle's end: pay, the dead struck off, the orders renewed
// (killed, he's paid nothing at all: not for his kills, the squad's, the survivors or the contract)
// (a battle won pays back every drone flown in it, as kit the contract covers)
// a man of your squad killed in a battle: off the roll and saved at once, as he falls (so leaving the battle before
// its end doesn't bring him back; settle() at the end finds him already gone)
export function fallen(id) {
  const p = load(), n = p.squad.length; p.squad = p.squad.filter(m => m.id !== id);
  if (p.squad.length !== n) save();
}
export function settle({ won, banked = false, kills, heads, squadKills = 0, bonus = 0, drones = 0, order, squad, dead = false, met = 0, town = false, coop = false }) {
  const p = load(); let pay = kills * PAY.kill + heads * PAY.head + squadKills * PAY.squad + bonus;
  // (the kills and the objectives were paid as they came, in the battle (banked): counted in the ledger, not paid twice)
  const paid = banked ? pay : 0;
  const alive = squad.filter(s => s.alive);
  pay += alive.length * PAY.survivor;
  // (the ledger, line by line, for the report)
  const lines = [["HOSTILES KILLED", kills, PAY.kill], ["HEADSHOTS", heads, PAY.head], ["SQUAD KILLS", squadKills, PAY.squad], ["MEN BROUGHT HOME", alive.length, PAY.survivor]]
    .filter(l => l[1]).map(([t, n, r]) => ({ t, n, r, v: n * r }));
  if (bonus) lines.push({ t: "OBJECTIVES", v: bonus });
  if (won && order) { pay += order.pay; lines.push({ t: "CONTRACT · " + (KINDS[order.kind] || { name: "ORDERS" }).name, v: order.pay }); }
  if (order && met) { const h = Math.round(order.pay * HAZARD * met / 50) * 50; pay += h; lines.push({ t: `HAZARD PAY (${met} THREAT${met > 1 ? "S" : ""} MET)`, v: h }); }
  // (killed alone, the pay is forfeit; in co-op the squad brings you home and you're paid for what you did)
  if (dead && !coop) pay = paid;
  // (a town taken on the war map: the front moves, and the men who moved it are paid for it)
  if (won && town) { pay += TOWN_PRIZE; lines.push({ t: "TOWN TAKEN, THE FRONT MOVES", v: TOWN_PRIZE }); }
  if (won && drones) { pay += drones; lines.push({ t: "DRONES PAID BACK", v: drones }); }
  p.money += pay - paid; p.earned += pay - paid; p.battles++; p.kills += kills; if (won) { p.won++; if (!coop) p.soloWon = (p.soloWon || 0) + 1; }
  const lvl0 = level(p), xp = XP.battle + kills * XP.kill + heads * XP.head + (won ? XP.win : 0) + (won && town ? XP.town : 0); p.xp = (p.xp || 0) + xp;
  for (const s of squad) { const m = p.squad.find(x => x.id === s.id); if (!m) continue; m.battles++; m.kills += s.kills || 0; }
  const lost = squad.filter(s => !s.alive).map(s => s.id);
  p.squad = p.squad.filter(m => !lost.includes(m.id));
  if (order) p.orders = (p.orders || []).filter(o => o.id !== order.id);
  if (!p.orders || p.orders.length < 2) p.orders = null;
  save(); return { pay, lost: lost.length, lines, money: p.money, forfeit: dead && !coop, xp, level: level(p), up: level(p) > lvl0 };
}
// (the guns this nation's armoury sells: nation.js)
const shelf = (L, s) => ARMOURY[NATION] ? L.filter(k => ARMOURY[NATION][s].includes(k) || ISSUE.includes(k) || load().owned.guns.includes(k)) : L;
const PRIMARIES_N = shelf(PRIMARIES.filter(k => !SPECIAL.includes(k)), "p"), SECONDARIES_N = shelf(SECONDARIES, "s"), SPECIALS_N = shelf(SPECIAL, "p");
export { WEAPONS, ATT, PRIMARIES_N as PRIMARIES, SECONDARIES_N as SECONDARIES, SPECIALS_N as SPECIALS, statsFor, defaultAtt };
