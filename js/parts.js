// PEACEKEEPER — the parts that make a gun yours, beyond its muzzle, sight, laser and magazine: barrels, stocks, pistol
// grips, foregrips, a light, a second sight, ammunition, internals and paint. The guns are one mesh each, so a part that
// replaces one of the gun's own (a stock, a grip, a magazine, the front of the barrel) has the old one cut out of the
// mesh first: CUT says where each gun comes apart, in the gun's frame (the pivot: the middle of the pistol grip, muzzle
// +z, top +y, his right -x). arms.js's buildGun puts them on; statsFor takes their changes from EXTRA's numbers.
//
// The numbers, multipliers unless said: spread (aimed), hip (from the hip), recoil, vel, dmg, ads (time to the eye),
// draw, rpm, reloadK, hear, quiet; mass is added (kg); more, rounds in the magazine (0.5: half as many again)
import * as THREE from "three";
import { initMats, M, mesh, cyl } from "./kit.js";

export const EXTRA = {
  muzzle: {
    brake: { mass: 0.14, name: "MUZZLE BRAKE", recoil: 0.6, flashK: 1.8, hearK: 1.3, len: 0.062, desc: "Throws the gas back past you: the least kick of all. Loud, bright, and heard further off." },
    prong: { mass: 0.07, name: "THREE-PRONG", flashK: 0.35, spread: 0.96, len: 0.06, desc: "Three open tines that break the flash up. Rings like a tuning fork." },
    suppk: { mass: 0.28, name: "COMPACT SUPPRESSOR", quiet: 0.52, hear: 48, flashK: 0.2, dmg: 0.99, len: 0.105, r: 0.0185, desc: "A short can: half the quiet of the full one, and little weight on the end of the gun." },
  },
  optic: {
    reflex: { mass: 0.12, name: "OPEN REFLEX", zoom: 1.3, reticle: "dot", h: 0.036, desc: "One pane of glass on a riser. The lightest sight, and the least in your way." },
    prism2: { mass: 0.32, name: "2× COMPACT PRISM", zoom: 2, reticle: "acog", scope: true, h: 0.038, ads: 0.94, desc: "Twice, with a lit chevron. Between a dot and a real scope." },
    lpvo: { mass: 0.6, name: "6× TACTICAL SCOPE", zoom: 6, reticle: "mil", scope: true, h: 0.043, desc: "Six times, in a one-piece mount. Lighter and quicker than the eight." },
  },
  laser: {
    green: { mass: 0.17, name: "GREEN LASER", hip: 0.6, desc: "A compact green laser: easier to see by day, tighter from the hip." },
  },
  mag: {
    fast: { mass: -0.12, name: "SHORT, PULL TAB", more: -0.33, reloadK: 0.76, ads: 0.96, desc: "Two thirds of the rounds, with a loop to pull it by: the fastest change there is." },
    drum: { mass: 0.95, name: "DRUM", more: 1, reloadK: 1.4, ads: 1.12, desc: "Twice the rounds, and all the weight of them." },
  },
  barrel: {
    std: { name: "STANDARD", desc: "The barrel it came with." },
    short: { mass: -0.28, name: "SHORT", d: -1, vel: 0.92, spread: 1.22, ads: 0.88, draw: 0.9, recoil: 1.08, desc: "Cut down for houses and vehicles: quick to swing, slower rounds, a wider group." },
    long: { mass: 0.3, name: "LONG", d: 1, vel: 1.06, spread: 0.84, ads: 1.08, recoil: 0.96, desc: "More barrel behind each round: faster, flatter, tighter." },
    heavy: { mass: 0.55, name: "HEAVY FLUTED", d: 0, spread: 0.68, ads: 1.12, recoil: 0.88, desc: "A thick match barrel, fluted to shed heat. The tightest group; you feel the weight." },
  },
  stock: {
    std: { name: "STANDARD", desc: "The stock it came with." },
    stk_tac: { mass: 0.05, name: "ADJUSTABLE", recoil: 0.9, ads: 0.98, desc: "Six positions and a thick rubber pad: it sits where your shoulder is." },
    stk_skel: { mass: -0.3, name: "SKELETON", recoil: 1.08, ads: 0.86, draw: 0.9, desc: "Alloy, with everything not needed cut away. Light and quick." },
    stk_prec: { mass: 0.55, name: "PRECISION", recoil: 0.74, spread: 0.84, ads: 1.12, desc: "A cheek riser and a butt plate, both on thumbwheels. For holding still." },
    stk_wire: { mass: -0.35, name: "WIRE", recoil: 1.15, ads: 0.82, draw: 0.82, desc: "Two rods and a plate. Barely a stock, barely there." },
    stk_none: { mass: -0.5, name: "NO STOCK", recoil: 1.5, spread: 1.6, hip: 1.1, ads: 0.72, draw: 0.68, desc: "A plate and a sling loop. Very short, very fast, very hard to hold." },
  },
  grip: {
    std: { name: "STANDARD", desc: "The grip it came with." },
    grp_ergo: { mass: 0.02, name: "ERGONOMIC", recoil: 0.94, spread: 0.96, desc: "A palm swell and a high beavertail: more of your hand on the gun." },
    grp_rub: { mass: 0.04, name: "RUBBER", hip: 0.88, recoil: 0.96, desc: "Soft, ribbed, and it doesn't slip when it's wet." },
    grp_vert: { mass: 0, name: "UPRIGHT", ads: 0.93, draw: 0.94, desc: "A steeper angle, for a gun held close to the chest." },
    grp_skel: { mass: -0.05, name: "SKELETON ALLOY", ads: 0.9, recoil: 1.04, desc: "Milled out to a frame. Saves a few grams and shows it." },
  },
  foregrip: {
    none: { name: "NONE", desc: "" },
    fg_vert: { mass: 0.11, name: "VERTICAL", recoil: 0.84, ads: 1.04, desc: "A post under the handguard to pull the gun into your shoulder with." },
    fg_ang: { mass: 0.07, name: "ANGLED", recoil: 0.91, ads: 0.92, desc: "A ramp for the palm: quicker to the eye, some of the kick gone." },
    fg_stub: { mass: 0.07, name: "STUBBY", recoil: 0.9, hip: 0.9, desc: "Half a vertical grip. Short enough to forget." },
    fg_stop: { mass: 0.03, name: "HAND STOP", hip: 0.92, ads: 0.97, desc: "A small hook your hand finds every time." },
    fg_bipod: { mass: 0.34, name: "BIPOD", recoil: 0.95, ads: 1.1, bipod: 0.42, desc: "Legs that fold forward. Down flat or crouched and still, most of the kick goes into the ground." },
  },
  light: {
    none: { name: "NONE", desc: "" },
    torch: { mass: 0.13, name: "WEAPON LIGHT", light: 1, desc: "A white light for dark rooms. L turns it on. Up close it blinds whoever looks into it." },
    torch2: { mass: 0.2, name: "HIGH-POWER LIGHT", light: 1.8, desc: "Twice the light, and it reaches across a street. L turns it on; so does everyone see it." },
  },
  sight2: {
    none: { name: "NONE", desc: "" },
    mag3: { mass: 0.24, name: "3× MAGNIFIER", mag: 3, desc: "Sits behind a red dot, holographic or reflex sight and makes it three times. Z flips it aside." },
    cant: { mass: 0.09, name: "CANTED RED DOT", cant: true, desc: "A small dot at forty-five degrees. Z rolls the gun onto it when they're too close for the scope." },
  },
  ammo: {
    std: { name: "BALL", desc: "Standard issue: a little of everything." },
    am_match: { name: "MATCH", spread: 0.76, recoil: 0.97, desc: "Every round weighed. For hitting what you aim at, far off." },
    am_ap: { name: "ARMOUR-PIERCING", dmg: 0.94, hard: 2.2, vel: 1.03, desc: "A hard core: more than twice the harm to trucks and helicopters, a little less to a man." },
    am_hp: { name: "HOLLOW POINT", dmg: 1.16, hard: 0.35, range: 0.72, desc: "Opens up where it hits. Deadly close; falls away with distance, and does nothing to metal." },
    am_sub: { name: "SUBSONIC", dmg: 0.84, vel: 0.42, quiet: 0.62, hearK: 0.5, recoil: 0.82, range: 1.5, desc: "Slower than sound, so no crack. With a suppressor, they hear next to nothing." },
  },
  internals: {
    std: { name: "STANDARD", desc: "As it left the factory." },
    in_trig: { name: "TWO-STAGE TRIGGER", spread: 0.88, desc: "A clean break at the same weight every time." },
    in_bolt: { mass: -0.08, name: "LIGHT BOLT CARRIER", rpm: 1.12, recoil: 0.95, desc: "Less steel moving back and forth: it cycles faster." },
    in_gas: { mass: 0.03, name: "ADJUSTABLE GAS", rpm: 0.94, recoil: 0.85, desc: "Only the gas it needs. Softer, and a touch slower." },
  },
  finish: {
    std: { name: "AS ISSUED", desc: "No paint." },
    fin_black: { name: "BLACK", paint: { c: [0x1b1d20] }, desc: "Flat black, all over." },
    fin_grey: { name: "WOLF GREY", paint: { c: [0x5c6268] }, desc: "The grey of wet concrete." },
    fin_tan: { name: "DESERT TAN", paint: { c: [0x8f7a58] }, desc: "Baked-on tan." },
    fin_od: { name: "OLIVE DRAB", paint: { c: [0x4a5136] }, desc: "Olive drab, as it ever was." },
    fin_wood: { name: "WOODLAND", paint: { c: [0x4b5232, 0x2c2f22, 0x6a5a3c], s: 16 }, desc: "Sprayed by hand in three colours, for the tree lines." },
    fin_steppe: { name: "STEPPE", paint: { c: [0x93825c, 0x6d6642, 0x57492f], s: 14 }, desc: "Dry grass and turned earth." },
    fin_snow: { name: "WINTER WASH", paint: { c: [0xc9cdd0, 0xb4babd, 0x6f767a], s: 12 }, desc: "Whitewash over the top, worn through where hands go." },
    fin_city: { name: "URBAN", paint: { c: [0x72777b, 0x3c4146, 0x9a9d9e], s: 18, hard: 1 }, desc: "Broken greys, for rubble and stairwells." },
    fin_coyote: { name: "COYOTE BROWN", paint: { c: [0x735c43] }, desc: "The brown most kit comes in now." },
    fin_ranger: { name: "RANGER GREEN", paint: { c: [0x3b4434] }, desc: "Darker than olive, nearly black in shade." },
    fin_bronze: { name: "BURNT BRONZE", paint: { c: [0x4a3222] }, desc: "A baked ceramic coat, brown with a warm cast." },
    fin_white: { name: "ARCTIC WHITE", paint: { c: [0xd3d5d2] }, desc: "Solid white, for snow fields." },
    fin_navy: { name: "NAVY BLUE", paint: { c: [0x26303f] }, desc: "Dark blue-grey ceramic coat." },
    fin_red: { name: "CRIMSON", paint: { c: [0x5f1c1c] }, desc: "Dark red ceramic coat. Not for hiding." },
    fin_multi: { name: "MULTI-TERRAIN", paint: { c: [0x8c7a5a, 0x5d5a3c, 0x6b4f37], s: 22 }, desc: "Tan, green and brown blended soft, for anywhere." },
    fin_tiger: { name: "TIGER STRIPE", paint: { c: [0x5a5f3a, 0x1f2219, 0x7a6a45], s: 14, st: 1, hard: 1 }, desc: "Long black stripes over green, brushed along the gun." },
    fin_digi: { name: "DIGITAL", paint: { c: [0x6f705c, 0x4b4f3c, 0x8e8a6e], s: 20, px: 1, hard: 1 }, desc: "Square pixels of grey-green and sand." },
  },
  glow: {
    std: { name: "RED", rgb: "255,58,42", desc: "The dot, and the lit part of a scope's reticle, in red." },
    gl_green: { name: "GREEN", rgb: "84,255,96", desc: "Easier on the eye by day." },
    gl_amber: { name: "AMBER", rgb: "255,186,40", desc: "Stands out against trees and snow both." },
    gl_blue: { name: "ICE", rgb: "110,220,255", desc: "Cold blue." },
  },
};
// what each part costs ($)
export const EXTRA_PRICE = {
  muzzle: { brake: 320, prong: 180, suppk: 480 }, optic: { reflex: 260, prism2: 600, lpvo: 1150 }, laser: { green: 420 }, mag: { fast: 220, drum: 950 },
  barrel: { std: 0, short: 450, long: 550, heavy: 900 },
  stock: { std: 0, stk_tac: 300, stk_skel: 420, stk_prec: 850, stk_wire: 200, stk_none: 120 },
  grip: { std: 0, grp_ergo: 180, grp_rub: 160, grp_vert: 170, grp_skel: 320 },
  foregrip: { none: 0, fg_vert: 220, fg_ang: 260, fg_stub: 200, fg_stop: 120, fg_bipod: 500 },
  light: { none: 0, torch: 240, torch2: 520 }, sight2: { none: 0, mag3: 550, cant: 380 },
  ammo: { std: 0, am_match: 700, am_ap: 800, am_hp: 600, am_sub: 450 },
  internals: { std: 0, in_trig: 400, in_bolt: 650, in_gas: 500 },
  finish: { std: 0, fin_black: 80, fin_grey: 80, fin_tan: 80, fin_od: 80, fin_wood: 180, fin_steppe: 180, fin_snow: 180, fin_city: 180, fin_coyote: 80, fin_ranger: 80, fin_bronze: 120, fin_white: 80, fin_navy: 120, fin_red: 120, fin_multi: 220, fin_tiger: 200, fin_digi: 200 },
  glow: { std: 0, gl_green: 60, gl_amber: 60, gl_blue: 60 },
};
export const EXTRA_SLOTS = ["barrel", "stock", "grip", "foregrip", "light", "sight2", "ammo", "internals", "finish", "glow"];

// ---------------------------------------------------------------------------------------------------- where each gun divides
// whole: [z0, z1, y0, y1], every piece of the mesh lying wholly inside it; from / to: everything behind / ahead of that
// z, cut straight through. stock.at: [y, z] where a new stock joins. tip: the front of the barrel, from z; d: how far it
// goes in (short) and out (long); r: the barrel's radius; front: the front sight rides on it. grip.at: [y, z] the top
// of a new grip and lean, how far it rakes back (degrees). fg: under the handguard [y, z]; lt: the light, on his left
// [x, y, z]; s2: the canted sight on the rail, z. cx: the gun's middle where it isn't at 0
const CUT = {
  m4: { stock: { whole: [-0.27, -0.054, -0.06, 0.1], at: [0.07, -0.05] }, grip: { whole: [-0.075, 0.032, -0.1, 0.03], at: [0.022, -0.004], lean: 33 }, tip: { z: 0.434, d: [-0.075, 0.1], r: 0.0075 }, fg: [0.052, 0.3], lt: [0.033, 0.075, 0.32], s2: 0.16 },
  akm: { stock: { to: -0.045, at: [0.058, -0.045] }, grip: { whole: [-0.05, 0.05, -0.1, 0.04], at: [0.03, 0.004], lean: 28 }, mag: { whole: [0.1, 0.3, -0.18, 0.06] }, tip: { z: 0.536, d: [-0.04, 0.08], r: 0.0072, front: true }, fg: [0.026, 0.385], lt: [0.03, 0.07, 0.36] },
  ak12: { stock: { whole: [-0.35, -0.038, -0.03, 0.14], at: [0.095, -0.044] }, grip: { whole: [-0.065, 0.055, -0.09, 0.072], at: [0.062, 0.002], lean: 22 }, mag: { whole: [0.12, 0.29, -0.18, 0.1] }, tip: { z: 0.526, d: [-0.045, 0.09], r: 0.0078 }, fg: [0.068, 0.42], lt: [0.04, 0.1, 0.4], s2: 0.2 },
  g3: { stock: { to: -0.112, at: [0.092, -0.112] }, grip: { whole: [-0.055, 0.06, -0.07, 0.07], at: [0.052, -0.002], lean: 24 }, mag: { whole: [0.12, 0.215, -0.07, 0.09] }, tip: { z: 0.567, d: [-0.06, 0.09], r: 0.0082 }, fg: [0.074, 0.35], lt: [0.034, 0.1, 0.36] },
  l85: { grip: { whole: [-0.055, 0.055, -0.07, 0.078], at: [0.07, -0.004], lean: 18 }, mag: { whole: [-0.18, -0.08, -0.11, 0.068] }, tip: { z: 0.327, d: [-0.045, 0.1], r: 0.0075 }, fg: [0.062, 0.255], lt: [0.04, 0.1, 0.24], cx: 0.002 },
  svd: { mag: { whole: [0.145, 0.25, -0.06, 0.06] }, tip: { z: 0.676, d: [-0.1, 0], r: 0.0078 }, fg: [0.063, 0.46], cx: 0.002 },
  vityaz: { stock: { whole: [-0.26, -0.028, -0.03, 0.125], at: [0.088, -0.012] }, grip: { whole: [-0.035, 0.075, -0.09, 0.062], at: [0.05, 0.01], lean: 20 }, mag: { whole: [0.155, 0.29, -0.2, 0.084] }, tip: { z: 0.41, d: [0, 0.09], r: 0.0078 }, fg: [0.064, 0.36], lt: [0.034, 0.1, 0.34], s2: 0.18, cx: 0.0025 },
  mp133: { tip: { z: 0.652, d: [-0.16, 0], r: 0.012, front: true }, lt: [0.03, 0.045, 0.6] },
  saiga: { stock: { whole: [-0.34, -0.03, -0.03, 0.155], at: [0.105, -0.034] }, grip: { whole: [-0.045, 0.07, -0.11, 0.076], at: [0.066, 0.006], lean: 20 }, mag: { whole: [0.165, 0.345, -0.21, 0.11] }, tip: { z: 0.622, d: [0, 0.1], r: 0.0115 }, fg: [0.078, 0.5], lt: [0.045, 0.11, 0.48], s2: 0.24, cx: 0.007 },
  mosin: { tip: { z: 0.762, d: [-0.22, 0], r: 0.0085, front: true }, cx: 0.0075 },
  pistol: { mag: null }, makarov: { mag: null }, grach: { mag: null }, glock: { mag: null }, deagle: { mag: null },
  rpg7: {},
};
// the parts each gun takes, slot by slot
const RIFLE_STOCKS = ["std", "stk_tac", "stk_skel", "stk_prec", "stk_wire", "stk_none"], GRIPS = ["std", "grp_ergo", "grp_rub", "grp_vert", "grp_skel"];
const FGS = ["none", "fg_vert", "fg_ang", "fg_stub", "fg_stop", "fg_bipod"], LIGHTS = ["none", "torch", "torch2"], FINS = Object.keys(EXTRA.finish), GLOWS = Object.keys(EXTRA.glow);
const FULL = { barrel: ["std", "short", "long", "heavy"], stock: RIFLE_STOCKS, grip: GRIPS, foregrip: FGS, light: LIGHTS, sight2: ["none", "mag3", "cant"], ammo: Object.keys(EXTRA.ammo), internals: Object.keys(EXTRA.internals), finish: FINS, glow: GLOWS };
const MORE = { muzzle: ["brake", "prong", "suppk"], optic: ["reflex", "prism2", "lpvo"], laser: ["green"], mag: ["fast", "drum"] };
const TAKES = {
  m4: FULL, akm: FULL, ak12: FULL, g3: FULL,
  l85: { ...FULL, stock: ["std"] },
  vityaz: { ...FULL, barrel: ["std", "long", "heavy"] },
  saiga: { ...FULL, barrel: ["std", "long"], ammo: ["std"], internals: ["std", "in_trig", "in_gas"], more: { optic: ["reflex"], laser: ["green"], mag: ["fast", "drum"] } },
  svd: { barrel: ["std", "short", "heavy"], foregrip: ["none", "fg_bipod"], ammo: ["std", "am_match", "am_ap"], internals: ["std", "in_trig", "in_gas"], finish: FINS, more: { mag: ["ext", "fast"], muzzle: ["brake"] } },
  mp133: { barrel: ["std", "short"], light: LIGHTS, internals: ["std", "in_trig"], finish: FINS, glow: GLOWS, more: { optic: ["reflex"], laser: ["green"] } },
  mosin: { barrel: ["std", "short"], ammo: ["std", "am_match", "am_ap", "am_hp"], internals: ["std", "in_trig"], finish: FINS, more: {} },
  pistol: { ammo: ["std", "am_match", "am_ap", "am_hp", "am_sub"], internals: ["std", "in_trig"], finish: FINS, glow: GLOWS, more: { laser: ["green"], muzzle: ["suppk"], mag: ["fast"] } },
  rpg7: { finish: FINS, more: {} },
};
for (const k of ["makarov", "grach", "glock"]) TAKES[k] = TAKES.pistol;
TAKES.deagle = { ...TAKES.pistol, ammo: ["std", "am_match", "am_ap", "am_hp"], more: { laser: ["green"], mag: ["fast"] } };
// arms.js's tables, with all of this in them
export function addParts(WEAPONS, ATT) {
  for (const s in EXTRA) ATT[s] = Object.assign(ATT[s] || {}, EXTRA[s]);
  for (const k in WEAPONS) { const a = WEAPONS[k].att, T = TAKES[k] || {};
    for (const s of EXTRA_SLOTS) a[s] = T[s] || [s === "foregrip" || s === "light" || s === "sight2" ? "none" : "std"];
    for (const [s, l] of Object.entries(T.more || MORE)) a[s] = [...new Set([...a[s], ...l])]; }
}
// (a second sight only goes with the right first one: the magnifier behind a plain dot, the canted dot beside a magnifying scope)
export const pairs = (att, a = att.sight2) => a === "mag3" ? ["dot", "holo", "reflex"].includes(att.optic) : a === "cant" ? ["acog", "scope", "lpvo", "prism2"].includes(att.optic) : true;

// ---------------------------------------------------------------------------------------------------- materials
let T = null;
function tex(draw, S = 128, rep = 1) { const cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"), h = new Float32Array(S * S); draw(h, S);
  const im = c.createImageData(S, S), H = (x, y) => h[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = H(x - 1, y) - H(x + 1, y), dy = H(x, y - 1) - H(x, y + 1), n = 1 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    im.data[i] = (dx * n * 0.5 + 0.5) * 255; im.data[i + 1] = (dy * n * 0.5 + 0.5) * 255; im.data[i + 2] = (n * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  c.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; }
function mats() {
  if (T) return T; initMats();
  const grain = tex((h, S) => { for (let i = 0; i < h.length; i++) h[i] = Math.random() * 0.7; }, 128, 14);
  const stip = tex((h, S) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + (Math.floor(y / 8) % 2) * 4) % 8 - 4, v = y % 8 - 4; h[y * S + x] = Math.max(0, 1 - Math.hypot(u, v) / 3.4) * 3; } }, 128, 9);
  const N = (o, t, k) => new THREE.MeshStandardMaterial({ ...o, normalMap: t, normalScale: new THREE.Vector2(k, k) });
  T = { poly: N({ color: 0x191a1c, roughness: 0.68, metalness: 0.05 }, grain, 0.35), grippy: N({ color: 0x151618, roughness: 0.82, metalness: 0 }, stip, 0.8), metal: N({ color: 0x1f2125, roughness: 0.42, metalness: 0.82 }, grain, 0.1),
    steel: new THREE.MeshStandardMaterial({ color: 0x3b3e43, roughness: 0.34, metalness: 0.9 }), bright: new THREE.MeshStandardMaterial({ color: 0x92979e, roughness: 0.28, metalness: 0.95 }),
    rub: M.rubber, bore: new THREE.MeshBasicMaterial({ color: 0x030304 }), lamp: new THREE.MeshStandardMaterial({ color: 0xdfe8f2, roughness: 0.08, metalness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.06 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x39707c, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }), coat: new THREE.MeshStandardMaterial({ color: 0x123038, roughness: 0.06, metalness: 0.85 }),
    beam: new THREE.MeshBasicMaterial({ color: 0x2aff4a, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }) };
  for (const k of ["poly", "grippy", "metal", "steel"]) T[k].userData.paint = true;
  return T;
}
const tube = (r, len, z0, mat, g, r2 = r, seg = 22) => mesh(cyl(r, len, seg, r2), mat, 0, 0, z0 + len / 2, g);
// a box with its edges broken
const GEO = new Map();
function box(w, h, d, x, y, z, mat, g, b = 0.0012) {
  const id = [w, h, d, b].map(n => n.toFixed(4)).join(); let geo = GEO.get(id);
  if (!geo) { b = Math.min(b, w * 0.3, h * 0.3, d * 0.3); const s = new THREE.Shape(), x1 = w / 2 - b, y1 = h / 2 - b; s.moveTo(-x1, -y1); s.lineTo(x1, -y1); s.lineTo(x1, y1); s.lineTo(-x1, y1); s.closePath();
    geo = new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1 }); geo.translate(0, 0, -d / 2 + b); GEO.set(id, geo); }
  return mesh(geo, mat, x, y, z, g);
}
// a side view [z, y]… cut out of a plate w thick, its edges rounded; holes: more outlines
function slab(pts, w, mat, g, o = {}) {
  const b = o.b ?? 0.003, path = (P, S) => { P.forEach(([z, y], i) => i ? S.lineTo(z, y) : S.moveTo(z, y)); S.closePath(); return S; };
  const s = path(pts, new THREE.Shape()); for (const h of o.holes || []) s.holes.push(path(h, new THREE.Path()));
  const geo = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 3, curveSegments: 6 });
  geo.translate(0, 0, -w / 2 + b); geo.rotateY(-Math.PI / 2);   // (the plate's x along the gun, its depth across it)
  return mesh(geo, mat, o.x || 0, 0, 0, g);
}
// a curve through points, as points
const smooth = (pts, n = 24) => new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(z, y, 0))).getPoints(n).map(p => [p.x, p.y]);
const rod = (a, b, r, mat, g) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), m = mesh(new THREE.CylinderGeometry(r, r, L, 12), mat, 0, 0, 0, g); m.position.copy(A).lerp(B, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return m; };
// a short length of rail, its teeth toward -y (dn) or outward
function rail(len, g, w = 0.021) { box(w, 0.005, len, 0, 0, 0, mats().metal, g); const n = Math.round(len / 0.01); for (let i = 0; i < n; i++) box(w, 0.003, 0.005, 0, -0.0036, -len / 2 + (i + 0.5) * len / n, mats().metal, g, 0.0006); }
const screw = (x, y, z, g, r = 0.003) => { const m = mesh(new THREE.CylinderGeometry(r, r, 0.002, 12), mats().steel, x, y, z, g); m.rotation.z = Math.PI / 2; return m; };

// ---------------------------------------------------------------------------------------------------- the parts themselves
// a muzzle device beyond arms.js's own; returns how far the muzzle moved, or null if it isn't one of these
export function muzzlePart(kind, g) {
  const T = mats(), A = EXTRA.muzzle[kind]; if (!A) return null;
  if (kind === "brake") {
    tube(0.0118, 0.012, -0.012, T.steel, g, 0.0135, 8);
    for (let i = 0; i < 3; i++) { const z = 0.004 + i * 0.019; box(0.034 - i * 0.002, 0.023, 0.0055, 0, 0, z, T.metal, g, 0.002); tube(0.0085, 0.014, z + 0.002, T.steel, g); for (const s of [-1, 1]) box(0.004, 0.017, 0.002, s * 0.0125, 0, z + 0.0035, T.steel, g, 0.0006).rotation.y = s * 0.5; }
    box(0.029, 0.022, 0.006, 0, 0, 0.058, T.metal, g, 0.002); mesh(new THREE.CircleGeometry(0.0052, 18), T.bore, 0, 0, 0.0613, g); return 0.061;
  }
  if (kind === "prong") {
    tube(0.0115, 0.02, -0.014, T.steel, g, 0.0115, 20); tube(0.0122, 0.005, -0.003, T.bright, g, 0.0122, 6);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + Math.PI / 2, p = new THREE.Group(); p.rotation.z = a - Math.PI / 2; g.add(p);
      const geo = new THREE.CylinderGeometry(0.0112, 0.0115, 0.054, 10, 1, false, -0.62, 1.24); geo.rotateX(Math.PI / 2); mesh(geo, T.metal, 0, 0, 0.032, p).rotation.z = Math.PI; const q = mesh(new THREE.BoxGeometry(0.0125, 0.0035, 0.053), T.steel, 0, -0.0075, 0.0325, p); void q; }
    mesh(new THREE.CircleGeometry(0.0045, 16), T.bore, 0, 0, 0.0065, g); return 0.058;
  }
  const L = A.len, r = A.r;   // the compact suppressor
  tube(r * 0.7, 0.024, -0.018, T.steel, g, r * 0.82, 18); tube(r * 0.97, 0.016, 0.002, T.grippy, g); tube(r, L - 0.034, 0.018, T.metal, g, r, 30);
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, m = box(0.003, 0.0016, L - 0.05, Math.cos(a) * r, Math.sin(a) * r, 0.018 + (L - 0.034) / 2, T.poly, g, 0.0004); m.rotation.z = a + Math.PI / 2; }
  tube(r * 0.99, 0.016, L - 0.016, T.steel, g, r * 0.9, 30); mesh(new THREE.RingGeometry(0.005, r * 0.9, 30), T.metal, 0, 0, L + 0.0004, g); mesh(new THREE.CircleGeometry(0.0052, 18), T.bore, 0, 0, L + 0.0006, g);
  return L + 0.001;
}
// an optic beyond arms.js's own: { y: its line of sight over the rail, eye: where the eye goes }; lens(mesh, zoom) marks an eyepiece
export function opticPart(kind, g, lens) {
  const T = mats(), A = EXTRA.optic[kind]; if (!A) return null; const h = A.h;
  if (kind === "reflex") {
    box(0.026, 0.009, 0.05, 0, 0.0045, 0, T.metal, g, 0.0016); box(0.022, 0.011, 0.042, 0, 0.0135, 0, T.metal, g); for (const z of [-0.014, 0.014]) screw(0.0135, 0.0045, z, g, 0.004);
    box(0.029, 0.007, 0.05, 0, 0.0215, -0.001, T.metal, g, 0.002);
    const s = new THREE.Shape(); s.absarc(0, 0.0015, 0.0165, -0.5, Math.PI + 0.5, false); s.lineTo(-0.0145, -0.0125); s.lineTo(0.0145, -0.0125); s.closePath(); const q = new THREE.Path(); q.absarc(0, 0.0015, 0.0138, -0.55, Math.PI + 0.55, false); q.lineTo(-0.0117, -0.0095); q.lineTo(0.0117, -0.0095); q.closePath(); s.holes.push(q);
    mesh(new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 22 }), T.metal, 0, h, 0.012, g);
    const l = mesh(new THREE.CircleGeometry(0.0142, 28), T.glass, 0, h + 0.001, 0.0145, g); l.renderOrder = 2; l.castShadow = false;
    box(0.011, 0.0045, 0.016, 0, 0.0262, -0.014, T.poly, g); for (const x of [-1, 1]) box(0.002, 0.004, 0.011, x * 0.0152, 0.0215, -0.005, T.rub, g, 0.0005);
    return { y: h, eye: -0.2 };
  }
  const o = new THREE.Group(); o.position.set(0, h, 0); g.add(o);
  if (kind === "prism2") {
    box(0.026, 0.008, 0.058, 0, 0.004, -0.006, T.metal, g); box(0.019, h - 0.02, 0.046, 0, 0.004 + (h - 0.02) / 2, -0.006, T.metal, g); for (const z of [-0.022, 0.012]) screw(0.0138, 0.004, z, g, 0.0044);
    tube(0.0175, 0.066, -0.04, T.metal, o, 0.0175, 30); tube(0.0192, 0.015, 0.02, T.poly, o, 0.0198, 30); tube(0.0186, 0.016, -0.052, T.rub, o, 0.0182, 30);
    for (const [x, y, rz] of [[0, 0.019, 0], [-0.019, 0, Math.PI / 2]]) { const m = mesh(new THREE.CylinderGeometry(0.0068, 0.0072, 0.009, 18), T.metal, x, y, -0.004, o); m.rotation.z = rz; const c = mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.0105, 6), T.steel, x, y, -0.004, o); c.rotation.z = rz; }
    const d = mesh(new THREE.CylinderGeometry(0.0088, 0.0088, 0.009, 20), T.grippy, 0.0205, 0.002, -0.006, o); d.rotation.z = Math.PI / 2;
    mesh(new THREE.CircleGeometry(0.0168, 30), T.coat, 0, 0, 0.0352, o); lens(mesh(new THREE.CircleGeometry(0.0145, 30), T.coat, 0, 0, -0.0522, o), 2);
    return { y: h, eye: -0.14 };
  }
  // the 6×: a one-piece mount, both rings on one base
  slab([[-0.075, 0], [0.06, 0], [0.066, 0.01], [0.05, h - 0.013], [0.03, h - 0.013], [0.018, 0.014], [-0.036, 0.014], [-0.046, h - 0.013], [-0.066, h - 0.013], [-0.08, 0.01]], 0.022, T.metal, g, { b: 0.0015 });
  for (const z of [-0.056, 0.04]) { const t = mesh(new THREE.CylinderGeometry(0.0196, 0.0196, 0.02, 28), T.metal, 0, h, z, g); t.rotation.x = Math.PI / 2; for (const s of [-1, 1]) for (const dz of [-0.006, 0.006]) screw(s * 0.0185, h + 0.004, z + dz, g, 0.0022); }
  for (const z of [-0.05, 0.04]) screw(0.0115, 0.006, z, g, 0.0052);
  tube(0.0156, 0.2, -0.1, T.metal, o, 0.0156, 30); tube(0.0168, 0.03, 0.098, T.metal, o, 0.0176, 30); tube(0.0192, 0.03, -0.13, T.metal, o, 0.0158, 30); tube(0.0204, 0.034, -0.164, T.rub, o, 0.0198, 30);
  tube(0.0186, 0.013, -0.1, T.grippy, o, 0.0186, 30); rod([0, 0.017, -0.094], [0.012, 0.03, -0.094], 0.0022, T.steel, o);
  const tu = (x, y, rz, H) => { const m = mesh(new THREE.CylinderGeometry(0.0112, 0.0122, H, 26), T.metal, x, y, -0.008, o), k = mesh(new THREE.CylinderGeometry(0.0117, 0.0117, H * 0.45, 26), T.grippy, x * 1.12, y * 1.12, -0.008, o); m.rotation.z = k.rotation.z = rz; };
  tu(0, 0.023, 0, 0.018); tu(-0.023, 0, Math.PI / 2, 0.016); tu(0.021, 0, Math.PI / 2, 0.012);
  mesh(new THREE.CircleGeometry(0.016, 30), T.coat, 0, 0, 0.1284, o); lens(mesh(new THREE.CircleGeometry(0.0172, 30), T.coat, 0, 0, -0.1642, o), 6);
  return { y: h, eye: -0.245 };
}
// stocks: built backwards from where they join (0, 0), L long to the shoulder
function stockPart(kind, g, L) {
  const T = mats();
  if (kind === "stk_none") { tube(0.0165, 0.012, -0.012, T.metal, g, 0.0185, 24); box(0.03, 0.044, 0.006, 0, 0, -0.003, T.metal, g, 0.002); const t = mesh(new THREE.TorusGeometry(0.009, 0.002, 8, 20), T.steel, 0.018, -0.004, -0.008, g); t.rotation.x = Math.PI / 2; return; }
  // (a plate to close the receiver, and a castle nut)
  box(0.03, 0.044, 0.006, 0, 0, -0.003, T.metal, g, 0.002);
  if (kind === "stk_wire") {
    tube(0.013, 0.02, -0.024, T.metal, g, 0.015, 20);
    for (const s of [-1, 1]) { rod([s * 0.0135, 0.006, -0.004], [s * 0.0135, 0.004, -L + 0.01], 0.0034, T.steel, g); }
    for (const s of [-1, 1]) rod([s * 0.0135, 0.004, -L + 0.01], [s * 0.0135, -0.082, -L + 0.004], 0.0034, T.steel, g);
    box(0.034, 0.02, 0.006, 0, 0.004, -L + 0.008, T.metal, g, 0.002); box(0.036, 0.1, 0.008, 0, -0.04, -L + 0.004, T.rub, g, 0.003); box(0.03, 0.008, 0.03, 0, 0.005, -L * 0.5, T.poly, g, 0.002); return; }
  tube(0.0148, L * 0.82, -L * 0.82, T.metal, g, 0.0148, 26); tube(0.0192, 0.009, -0.016, T.steel, g, 0.0192, 12);
  if (kind === "stk_tac") {
    const a = -L * 0.3, e = -L + 0.014;
    slab([[a, 0.022], [e, 0.024], [e, -0.096], [e + 0.02, -0.1], [e + 0.034, -0.078], [a - 0.018, -0.03], [a, -0.022]], 0.036, T.poly, g, { b: 0.005, holes: [[[e + 0.02, -0.03], [e + 0.02, -0.07], [e + 0.036, -0.062], [a - 0.03, -0.034], [a - 0.034, -0.026]]] });
    for (const s of [-1, 1]) { box(0.004, 0.018, L * 0.38, s * 0.0185, 0.006, (a + e) / 2 + 0.006, T.grippy, g, 0.0015); tube(0.0065, L * 0.36, (a + e) / 2 - L * 0.18, T.poly, g, 0.0065, 14).position.set(s * 0.0165, -0.014, (a + e) / 2); screw(s * 0.021, 0.006, a - 0.016, g, 0.0046); }
    slab([[e + 0.002, 0.026], [e - 0.012, 0.022], [e - 0.015, -0.04], [e - 0.011, -0.098], [e + 0.002, -0.1]], 0.035, T.rub, g, { b: 0.004 }); for (let i = 0; i < 6; i++) box(0.037, 0.0035, 0.006, 0, 0.012 - i * 0.018, e - 0.0095, T.grippy, g, 0.001);
    box(0.012, 0.012, 0.034, 0, -0.026, a - 0.012, T.metal, g, 0.002); return; }
  if (kind === "stk_skel") {
    const e = -L + 0.012;
    slab([[-0.03, 0.018], [e, 0.02], [e, -0.092], [e + 0.016, -0.094], [-L * 0.42, -0.03], [-0.03, -0.018]], 0.018, T.metal, g, { b: 0.003, holes: [[[e + 0.014, -0.018], [e + 0.014, -0.074], [-L * 0.5, -0.028], [-L * 0.46, -0.018]], [[-L * 0.34, 0.009], [-L * 0.34, -0.012], [-0.05, -0.01], [-0.05, 0.009]]] });
    for (let i = 0; i < 4; i++) { const z = e + 0.03 + i * 0.017, m = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.0196, 16), T.bore, 0, 0.004, z, g); m.rotation.z = Math.PI / 2; }
    box(0.033, 0.118, 0.007, 0, -0.035, e - 0.002, T.metal, g, 0.003); box(0.034, 0.116, 0.008, 0, -0.035, e - 0.008, T.rub, g, 0.003); return; }
  // the precision stock
  const e = -L + 0.026;
  slab([[-0.045, 0.02], [e, 0.018], [e, -0.098], [e + 0.03, -0.1], [e + 0.05, -0.066], [-L * 0.4, -0.04], [-0.05, -0.024]], 0.04, T.poly, g, { b: 0.006, holes: [[[e + 0.03, -0.034], [e + 0.036, -0.056], [-L * 0.46, -0.032], [-L * 0.46, -0.028]]] });
  // (the cheek riser on two posts, the butt plate on its rod, each with a thumbwheel)
  for (const z of [-L * 0.36, -L * 0.62]) rod([0, 0.014, z], [0, 0.034, z], 0.0035, T.bright, g);
  slab(smooth([[-L * 0.24, 0.03], [-L * 0.27, 0.041], [-L * 0.5, 0.043], [-L * 0.74, 0.04], [-L * 0.76, 0.03]], 18), 0.034, T.grippy, g, { b: 0.006 });
  for (const s of [-1, 1]) { const w = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 22), T.metal, s * 0.0215, -0.002, -L * 0.36, g); w.rotation.z = Math.PI / 2; box(0.003, 0.012, L * 0.26, s * 0.0205, -0.004, -L * 0.62, T.metal, g, 0.001); for (const z of [-L * 0.54, -L * 0.7]) screw(s * 0.0225, -0.004, z, g); }
  for (const y of [0.002, -0.07]) rod([0, y, e + 0.01], [0, y, e - 0.014], 0.0045, T.bright, g); box(0.033, 0.126, 0.006, 0, -0.038, e - 0.012, T.metal, g, 0.0025); slab(smooth([[e - 0.014, 0.03], [e - 0.027, 0.022], [e - 0.023, -0.036], [e - 0.029, -0.098], [e - 0.014, -0.102]], 16), 0.035, T.rub, g, { b: 0.004 });
  box(0.02, 0.005, 0.08, 0, -0.1015, e + 0.045, T.metal, g); 
}
// pistol grips: from the top (0, 0) down, leaning back
function gripPart(kind, g, lean) {
  const T = mats(), p = new THREE.Group(); g.add(p); p.rotation.x = (kind === "grp_vert" ? lean * 0.45 : lean) * Math.PI / 180; const H = 0.108;
  const prof = (f, b) => smooth([[f[0], 0.004], [f[1], -0.026], [f[2], -0.056], [f[3], -0.084], [f[4], -H]], 22).concat(smooth([[b[4], -H - 0.003], [b[3], -0.08], [b[2], -0.05], [b[1], -0.022], [b[0], 0.004]], 22));
  if (kind === "grp_skel") {
    slab(prof([0.021, 0.0185, 0.0185, 0.019, 0.021], [-0.021, -0.02, -0.021, -0.022, -0.023]), 0.023, T.metal, p, { b: 0.003, holes: [[[0.011, -0.014], [0.0105, -0.046], [-0.013, -0.03], [-0.012, -0.014]], [[0.0105, -0.054], [0.011, -0.094], [-0.014, -0.094], [-0.0135, -0.038]]] });
    for (let i = 0; i < 8; i++) box(0.0236, 0.0022, 0.003, 0, -0.018 - i * 0.0105, -0.0225, T.steel, p, 0.0005); box(0.026, 0.006, 0.046, 0, -H, -0.001, T.metal, p, 0.002); return; }
  if (kind === "grp_rub") {
    slab(prof([0.022, 0.0195, 0.021, 0.0205, 0.0225], [-0.022, -0.0245, -0.026, -0.025, -0.023]), 0.032, T.rub, p, { b: 0.008 });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) box(0.0022, 0.0036, 0.03, s * 0.0158, -0.02 - i * 0.0095, -0.002, T.grippy, p, 0.0008); for (let i = 0; i < 3; i++) box(0.024, 0.006, 0.006, 0, -0.038 - i * 0.021, 0.0195, T.rub, p, 0.0025); box(0.031, 0.007, 0.047, 0, -H - 0.001, 0, T.poly, p, 0.003); return; }
  if (kind === "grp_vert") {
    slab(prof([0.021, 0.019, 0.0185, 0.0195, 0.022], [-0.021, -0.0205, -0.0225, -0.022, -0.02]), 0.029, T.poly, p, { b: 0.007 });
    for (const s of [-1, 1]) slab([[0.012, -0.016], [0.0125, -0.092], [-0.0135, -0.092], [-0.0135, -0.016]], 0.002, T.grippy, p, { b: 0.0006, x: s * 0.0143 }); box(0.027, 0.006, 0.042, 0, -H - 0.001, 0.001, T.metal, p, 0.002); return; }
  // ergonomic: the palm swell, the beavertail over the hand
  slab(prof([0.022, 0.0185, 0.0205, 0.0185, 0.024], [-0.022, -0.023, -0.0285, -0.027, -0.025]), 0.031, T.poly, p, { b: 0.009 });
  slab(smooth([[-0.014, 0.004], [-0.03, 0.009], [-0.04, 0.006], [-0.031, -0.006], [-0.018, -0.02]], 18), 0.024, T.poly, p, { b: 0.006 });
  for (const s of [-1, 1]) slab(smooth([[0.013, -0.018], [0.0135, -0.06], [0.013, -0.094], [-0.015, -0.094], [-0.018, -0.056], [-0.013, -0.018]], 24), 0.0024, T.grippy, p, { b: 0.0008, x: s * 0.0152 });
  box(0.028, 0.006, 0.046, 0, -H - 0.001, -0.001, T.rub, p, 0.0025); screw(0.0148, -0.1, 0, p);
}
// under the handguard, hung from a piece of rail
function foregripPart(kind, g) {
  const T = mats(); { const r = new THREE.Group(); r.position.y = -0.001; g.add(r); rail(kind === "fg_bipod" ? 0.05 : kind === "fg_ang" ? 0.1 : 0.06, r); }
  const y0 = -0.006;
  if (kind === "fg_vert" || kind === "fg_stub") { const H = kind === "fg_vert" ? 0.085 : 0.046;
    box(0.028, 0.014, 0.044, 0, y0 - 0.005, 0, T.poly, g, 0.003); const pts = [[0, 0], [0.0155, 0], [0.0135, -0.012], [0.0138, -H * 0.6], [0.0152, -H + 0.004], [0.0135, -H], [0, -H]].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(pts.reverse(), 26), T.poly, 0, y0 - 0.01, 0, g); const n = kind === "fg_vert" ? 6 : 3; for (let i = 0; i < n; i++) { const t = mesh(new THREE.TorusGeometry(0.0138, 0.0013, 8, 26), T.rub, 0, y0 - 0.024 - i * 0.0095, 0, g); t.rotation.x = Math.PI / 2; } screw(0.0145, y0 - 0.005, 0, g, 0.0055); return; }
  if (kind === "fg_ang") {
    slab([[-0.05, 0], [0.05, 0], [0.053, -0.008], [0.036, -0.05], [0.028, -0.052], [0.016, -0.026], [-0.05, -0.008]], 0.027, T.poly, g, { b: 0.005, holes: [[[0.004, -0.0075], [0.034, -0.0075], [0.03, -0.03], [0.02, -0.018]]] }).position.y = y0 + 0.002;
    for (let i = 0; i < 6; i++) box(0.028, 0.0022, 0.004, 0, y0 - 0.0075 - i * 0.0028, -0.036 + i * 0.0095, T.grippy, g, 0.0006); return; }
  if (kind === "fg_stop") { slab([[-0.018, 0], [0.026, 0], [0.026, -0.008], [0.016, -0.027], [0.008, -0.028], [-0.002, -0.012], [-0.018, -0.008]], 0.02, T.metal, g, { b: 0.003 }).position.y = y0 + 0.002; screw(0.0105, y0 - 0.003, -0.008, g); return; }
  // the bipod: its legs folded forward; named, so the battle can drop them
  box(0.03, 0.016, 0.046, 0, y0 - 0.006, 0, T.metal, g, 0.003); const yoke = mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.05, 18), T.steel, 0, y0 - 0.017, 0.008, g); yoke.rotation.z = Math.PI / 2;
  const legs = new THREE.Group(); legs.name = "bipodLegs"; legs.position.set(0, y0 - 0.017, 0.008); g.add(legs);
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.x = s * 0.02; l.rotation.z = s * 0.36; l.userData.s = s; legs.add(l);
    box(0.012, 0.02, 0.014, 0, 0, 0, T.metal, l, 0.002); rod([0, 0, 0], [0, -0.1, 0], 0.0058, T.metal, l); rod([0, -0.09, 0], [0, -0.17, 0], 0.0042, T.steel, l); for (let i = 0; i < 5; i++) { const t = mesh(new THREE.TorusGeometry(0.0042, 0.0007, 6, 14), T.metal, 0, -0.108 - i * 0.011, 0, l); t.rotation.x = Math.PI / 2; }
    const c = mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.012, 16), T.grippy, 0, -0.1, 0, l); void c; mesh(new THREE.SphereGeometry(0.0078, 14, 10), T.rub, 0, -0.172, 0, l); }
  legs.rotation.x = -1.5;   // (forward under the barrel)
}
// the light on his left; returns its lamp
function lightPart(kind, g) {
  const T = mats(), big = kind === "torch2", r = big ? 0.0135 : 0.0112, L = big ? 0.125 : 0.092;
  const b = box(0.008, 0.018, 0.034, -0.012, 0, 0, T.metal, g, 0.002); void b; box(0.006, 0.014, 0.026, -0.006, 0, 0, T.metal, g);
  tube(r * 0.86, L * 0.62, -L * 0.5, T.metal, g, r * 0.86, 24).position.x = 0.006; const bz = tube(r * 0.9, L * 0.3, L * 0.12, T.metal, g, r * 1.18, 26); bz.position.x = 0.006;
  for (let i = 0; i < 4; i++) { const t = mesh(new THREE.TorusGeometry(r * 0.88, 0.0011, 8, 26), T.metal, 0.006, 0, -L * 0.3 + i * 0.0055, g); void t; }
  tube(r * 0.8, 0.012, -L * 0.5 - 0.011, T.rub, g, r * 0.84, 20).position.x = 0.006;
  const c = mesh(new THREE.RingGeometry(r * 0.86, r * 1.18, 26), T.steel, 0.006, 0, L * 0.42 + 0.0002, g); void c; const lamp = mesh(new THREE.CircleGeometry(r * 0.9, 24), T.lamp.clone(), 0.006, 0, L * 0.42 - 0.0012, g); lamp.name = "lamp"; lamp.castShadow = false;
  // (the switch's tape run back along the gun)
  box(0.003, 0.007, 0.05, -0.006, 0.013, -0.05, T.rub, g, 0.001); return lamp;
}
// the second sight
function magnifier(g, h) {   // (in a group turning about the rail's left edge, to fold aside)
  const T = mats(); box(0.026, 0.008, 0.034, 0, 0.004, 0, T.metal, g, 0.0015); const p = new THREE.Group(); p.name = "flip"; p.position.set(-0.016, 0.008, 0); g.add(p); const q = new THREE.Group(); q.position.set(0.016, h - 0.008, 0); p.add(q);
  const hb = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.036, 14), T.steel, 0, 0, 0, p); hb.rotation.x = Math.PI / 2; box(0.014, h - 0.02, 0.026, 0, -(h - 0.012) / 2 - 0.004, 0, T.metal, q, 0.0015);
  tube(0.0166, 0.062, -0.03, T.metal, q, 0.0166, 30); tube(0.0182, 0.018, 0.018, T.metal, q, 0.0188, 30); tube(0.0178, 0.02, -0.046, T.rub, q, 0.0184, 30); tube(0.0177, 0.009, -0.012, T.grippy, q, 0.0177, 30);
  for (const z of [0.0363, -0.0464]) { const l = mesh(new THREE.CircleGeometry(0.0152, 28), T.glass, 0, 0, z, q); l.castShadow = false; if (z > 0) l.renderOrder = 2; else { l.rotation.y = Math.PI; l.material = T.coat; l.name = "scopeLens"; l.userData.zoom = 3; l.userData.plain = true; } } return p;
}
function canted(g) {
  const T = mats(); box(0.02, 0.008, 0.032, 0, 0.004, 0, T.metal, g, 0.0015); box(0.015, 0.012, 0.026, 0, 0.012, 0, T.metal, g); const o = new THREE.Group(); o.position.y = 0.016; g.add(o);
  box(0.024, 0.007, 0.038, 0, 0.0035, 0, T.metal, o, 0.0016); for (const s of [-1, 1]) box(0.003, 0.018, 0.005, s * 0.0105, 0.0155, 0.011, T.metal, o, 0.0008); box(0.024, 0.003, 0.005, 0, 0.0255, 0.011, T.metal, o, 0.0008);
  const l = mesh(new THREE.PlaneGeometry(0.0185, 0.017), T.glass, 0, 0.0155, 0.011, o); l.renderOrder = 2; l.castShadow = false; return 0.0315;   // (the dot's height over the rail)
}
// a compact laser for the side rail; returns its beam
export function greenLaser(g) {
  const T = mats(); box(0.019, 0.023, 0.05, 0, 0, 0, T.metal, g, 0.003); box(0.015, 0.004, 0.03, 0, 0.0128, -0.004, T.grippy, g, 0.001); tube(0.0062, 0.006, 0.024, T.steel, g, 0.0058, 18); mesh(new THREE.CircleGeometry(0.0038, 16), T.coat, 0, 0, 0.0303, g); screw(-0.01, 0, -0.012, g, 0.0038); box(0.012, 0.012, 0.004, 0, 0, -0.026, T.rub, g, 0.001);
  const geo = new THREE.CylinderGeometry(0.0012, 0.0012, 1, 4, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, 0.5); const b = mesh(geo, T.beam, 0, 0, 0.031, g); b.castShadow = b.receiveShadow = false; b.name = "beam"; b.frustumCulled = false; b.userData.color = 0x40ff60; return b;
}

// ---------------------------------------------------------------------------------------------------- taking a gun apart
// the loaded model's triangles sorted into its body and the parts CUT names, in the gun's frame; done once a gun
function split(G, key) {
  if (G.split) return G.split; const C = CUT[key] || {}, names = ["stock", "grip", "mag", "tip"].filter(p => C[p]), out = {}; G.pivot.updateMatrixWorld(true);
  const inv = G.pivot.matrixWorld.clone().invert(), V = new THREE.Vector3(), Nn = new THREE.Vector3(), nm = new THREE.Matrix3();
  G.pivot.traverse(o => { if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, ix = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i), m4 = inv.clone().multiply(o.matrixWorld); nm.getNormalMatrix(m4);
    const vs = []; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(m4); n ? Nn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize() : Nn.set(0, 1, 0); vs.push([V.x, V.y, V.z, Nn.x, Nn.y, Nn.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0]); }
    // (the pieces the mesh is made of: vertices at one place are one vertex)
    const at = new Map(), par = [], id = vs.map(v => { const k = Math.round(v[0] * 2e4) + "," + Math.round(v[1] * 2e4) + "," + Math.round(v[2] * 2e4); if (!at.has(k)) { at.set(k, par.length); par.push(par.length); } return at.get(k); });
    const root = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }; for (let i = 0; i < ix.length; i += 3) { par[root(id[ix[i]])] = root(id[ix[i + 1]]); par[root(id[ix[i + 1]])] = root(id[ix[i + 2]]); }
    const ext = new Map(); vs.forEach((v, i) => { const r = root(id[i]), e = ext.get(r) || [9, -9, 9, -9]; e[0] = Math.min(e[0], v[2]); e[1] = Math.max(e[1], v[2]); e[2] = Math.min(e[2], v[1]); e[3] = Math.max(e[3], v[1]); ext.set(r, e); });
    const bins = { body: [] }; for (const q of names) bins[q] = [];
    const magMesh = /_mag$/.test(o.name), clip = (poly, z, keepAbove) => { const r = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], ia = keepAbove ? a[2] >= z : a[2] <= z, ib = keepAbove ? b[2] >= z : b[2] <= z; if (ia) r.push(a); if (ia !== ib) { const t = (z - a[2]) / (b[2] - a[2]); r.push(a.map((v, j) => v + (b[j] - v) * t)); } } return r; };
    const put = (bin, poly) => { for (let i = 2; i < poly.length; i++) bin.push(poly[0], poly[i - 1], poly[i]); };
    for (let i = 0; i < ix.length; i += 3) { let poly = [vs[ix[i]], vs[ix[i + 1]], vs[ix[i + 2]]]; if (magMesh) { bins.body.push(...poly); continue; }
      const e = ext.get(root(id[ix[i]])); let done = false;
      for (const q of names) { const w = C[q].whole; if (w && e[0] >= w[0] && e[1] <= w[1] && e[2] >= w[2] && e[3] <= w[3]) { bins[q].push(...poly); done = true; break; } } if (done) continue;
      for (const q of names) { const z = q === "tip" ? C.tip.z : C[q].to; if (z === undefined) continue; const ahead = q === "tip"; put(bins[q], clip(poly, z, ahead)); poly = clip(poly, z, !ahead); if (poly.length < 3) break; }
      if (poly.length >= 3) put(bins.body, poly); }
    for (const b in bins) if (bins[b].length) { const a = bins[b], G3 = new THREE.BufferGeometry(); const q = magMesh ? "mag" : b;
      G3.setAttribute("position", new THREE.Float32BufferAttribute(a.flatMap(v => v.slice(0, 3)), 3)); G3.setAttribute("normal", new THREE.Float32BufferAttribute(a.flatMap(v => v.slice(3, 6)), 3)); G3.setAttribute("uv", new THREE.Float32BufferAttribute(a.flatMap(v => v.slice(6)), 2));
      (out[q] = out[q] || []).push({ geo: G3, mat: o.material }); } });
  // (the magazine hung from its top, so it can be drawn longer or shorter from there and carried in the hand)
  if (out.mag) { const bb = new THREE.Box3(); for (const m of out.mag) { m.geo.computeBoundingBox(); bb.union(m.geo.boundingBox); } out.magTop = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2); out.magBox = bb; for (const m of out.mag) m.geo.translate(-out.magTop.x, -out.magTop.y, -out.magTop.z); }
  return G.split = out;
}
const TOUCHES = ["barrel", "stock", "grip"];
// the gun's own model for these parts: whole, as it was loaded, unless something on it has to come off
export function bodyFor(G, key, att) {
  const std = s => !att[s] || att[s] === "std"; if (TOUCHES.every(std) && !(CUT[key] && CUT[key].mag && att.mag && att.mag !== "std") && att.mag !== "drum" && att.mag !== "fast") return G.pivot.clone(true);
  const S = split(G, key), g = new THREE.Group(), add = (l, name) => { const h = []; for (const { geo, mat } of l || []) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.name = name; g.add(m); h.push(m); } return h; };
  add(S.body, key + "_body"); if (std("stock")) add(S.stock, key + "_stock"); if (std("grip")) add(S.grip, key + "_grip"); add(S.tip, key + "_tip");
  for (const m of add(S.mag, key + "_mag")) { m.position.copy(S.magTop); } return g;
}
// merges a group's meshes into one geometry, for a part the animations handle as one mesh
function fuse(g, mat) { g.updateMatrixWorld(true); const P = [], N = [], U = []; g.traverse(o => { if (!o.isMesh) return; const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); U.push(...q.attributes.uv.array); });
  const f = new THREE.BufferGeometry(); f.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); f.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); f.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); return new THREE.Mesh(f, mat); }
// how far these parts move the muzzle (and a front sight that rides on the barrel)
export function barrelShift(key, att) { const t = CUT[key] && CUT[key].tip, d = (EXTRA.barrel[att.barrel] || {}).d; return t && d ? t.d[d < 0 ? 0 : 1] : 0; }
export const frontRides = key => !!(CUT[key] && CUT[key].tip && CUT[key].tip.front);

// ---------------------------------------------------------------------------------------------------- putting them on
// obj: the gun from bodyFor; w: its WEAPONS entry; info: buildGun's, its eye already set for the first sight
export function fitParts(obj, key, att, w, info) {
  const C = CUT[key] || {}, T = mats(), cx = C.cx || 0, G = (x, y, z, n) => { const g = new THREE.Group(); g.position.set(x, y, z); if (n) g.name = n; obj.add(g); return g; };
  const has = s => att[s] && att[s] !== "std" && att[s] !== "none" && w.att[s] && w.att[s].includes(att[s]);
  if (has("barrel") && C.tip) { const d = barrelShift(key, att), z0 = C.tip.z, y = w.muzzle[1], x = w.muzzle[0];
    obj.traverse(o => { if (o.name === key + "_tip") o.position.z = d; });
    const g = G(x, y, 0, "barrel"); if (d > 0) tube(C.tip.r, d + 0.012, z0 - 0.006, T.steel, g);
    if (att.barrel === "heavy") { const L = Math.max(0.03, w.muzzle[2] - z0 - (key === "akm" ? 0.1 : 0.036)), r = C.tip.r + 0.0032; tube(r, L, z0 - 0.004, T.metal, g, r, 28); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; box(0.0026, 0.0012, Math.max(0.01, L - 0.016), Math.cos(a) * r, Math.sin(a) * r, z0 - 0.004 + L / 2, T.bore, g, 0.0003).rotation.z = a + Math.PI / 2; } tube(r + 0.0012, 0.006, z0 - 0.004, T.steel, g); } }
  if (has("stock") && C.stock) { const [y, z] = C.stock.at; stockPart(att.stock, G(cx, y, z, "stock"), Math.max(0.12, z - w.butt)); }
  if (has("grip") && C.grip) { const [y, z] = C.grip.at; gripPart(att.grip, G(cx, y, z, "grip"), C.grip.lean); }
  if (has("foregrip") && C.fg) foregripPart(att.foregrip, G(cx, C.fg[0], C.fg[1], "foregrip"));
  if (has("light") && C.lt) { info.lamp = lightPart(att.light, G(C.lt[0] + 0.006, C.lt[1], C.lt[2], "light")); info.light = EXTRA.light[att.light].light; }
  // the magazine: longer, shorter with a tab to pull, or a drum
  if (has("mag")) { let m = null; obj.traverse(o => { if (!m && o.isMesh && /_mag$/.test(o.name)) m = o; });
    if (m && att.mag === "ext") m.scale.y = w.kind === "pistol" ? 1.22 : 1.32;
    if (m && att.mag === "fast") { m.scale.y = w.kind === "pistol" ? 0.96 : 0.74; m.geometry.computeBoundingBox(); const t0 = magFoot(m.geometry); const t = mesh(new THREE.TorusGeometry(0.011, 0.0026, 8, 22, Math.PI), T.rub, t0.x, t0.y + 0.001, t0.z, m); t.rotation.set(Math.PI, Math.PI / 2, 0); t.scale.y = 1 / m.scale.y * 1.6; }
    if (m && att.mag === "drum") { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, d = new THREE.Group(), wd = Math.min(0.03, b.max.x - b.min.x), dz = Math.min(0.062, b.max.z - b.min.z), R = key === "vityaz" ? 0.046 : 0.056, yc = -0.05 - R;
      box(wd, 0.075, dz, 0, -0.036, 0, T.poly, d, 0.002); const c = tube(R, dz + 0.004, -(dz + 0.004) / 2, T.poly, d, R, 40); c.position.y = yc; for (const s of [-1, 1]) { const f = tube(R * 0.9, 0.004, s * (dz / 2 + 0.003) - 0.002, T.poly, d, R * 0.86, 40); f.position.y = yc; const hub = tube(0.012, 0.006, s * (dz / 2 + 0.005) - 0.003, T.poly, d, 0.011, 24); hub.position.y = yc; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = box(0.004, R * 0.56, 0.003, Math.sin(a) * R * 0.56, yc + Math.cos(a) * R * 0.56, s * (dz / 2 + 0.005), T.poly, d, 0.001); r.rotation.z = -a; } }
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; box(0.008, 0.003, dz - 0.01, Math.sin(a) * R, yc + Math.cos(a) * R, 0, T.poly, d, 0.001).rotation.z = -a; }
      let D = DRUM.get(key); if (!D) { D = fuse(d, T.poly).geometry; DRUM.set(key, D); } const top = m.position; const parent = m.parent; const n = new THREE.Mesh(D, T.poly); n.name = key + "_mag"; n.castShadow = n.receiveShadow = true; n.position.copy(top); parent.add(n);
      obj.traverse(o => { if (o !== n && o.isMesh && o.name === n.name) o.userData.gone = true; }); const gone = []; obj.traverse(o => { if (o.userData.gone) gone.push(o); }); for (const o of gone) o.parent.remove(o); } }
  // the second sight
  if (has("sight2") && pairs(att) && info.opticObj) { const oz = info.opticObj.position.z, ry = w.rail[0], h = info.eye.y - ry;
    if (att.sight2 === "mag3") { const g = G(cx, ry, oz - 0.082, "sight2"); info.flip = magnifier(g, h); info.eye.z -= 0.1; info.magnifier = true; }
    else { // (ahead of the scope where there's rail for it, canted to his right; the gun rolled to look down it)
      const g = G(cx - 0.0105, ry - 0.002, C.s2 !== undefined ? Math.max(C.s2, oz + 0.07) : oz + 0.085, "sight2"), a = Math.PI / 4; g.rotation.z = a; const y = canted(g);
      info.cant = { roll: -a, eye: new THREE.Vector3(g.position.x - Math.sin(a) * y, g.position.y + Math.cos(a) * y, g.position.z - 0.26) }; } }
  paintGun(obj, att, key, has("finish") ? att.finish : null);
}
const DRUM = new Map();
// the middle of a magazine's floor, however it curves: where the pull tab hangs from
function magFoot(g) { const p = g.attributes.position; let lo = 9; for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getY(i)); const c = new THREE.Vector3(); let n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < lo + 0.022) { c.x += p.getX(i); c.y += p.getY(i); c.z += p.getZ(i); n++; } return c.multiplyScalar(1 / n); }

// ---------------------------------------------------------------------------------------------------- paint
// the gun's own materials, and the parts', under a coat of paint: the shading its texture had kept, worn back to the
// metal along the brightest edges; more than one colour is sprayed on in patches, by place on the gun. A coat for the
// whole gun (the finish), and over it, part by part, a coat of its own (att.paint: { zone: finish }, "std" for bare)

// where each gun's own model divides for paint, in the gun's frame: fore, the handguard and barrel, ahead of that z;
// stock, behind that z (where CUT has no stock of its own); slide, a pistol's slide above that y; zones, the parts
// the gunsmith offers, in order. (The stock, grip and magazine pieces CUT already knows go to those, whatever the cuts)
const ZCUT = {
  m4: { fore: 0.075, zones: ["body", "stock", "grip", "fore", "mag"] }, akm: { fore: 0.33, zones: ["body", "stock", "grip", "fore", "mag"] },
  ak12: { fore: 0.31, zones: ["body", "stock", "grip", "fore", "mag"] }, g3: { fore: 0.25, zones: ["body", "stock", "grip", "fore", "mag"] },
  vityaz: { fore: 0.3, zones: ["body", "stock", "grip", "fore", "mag"] }, saiga: { fore: 0.36, zones: ["body", "stock", "grip", "fore", "mag"] },
  l85: { fore: 0.17, zones: ["body", "grip", "fore", "mag"] }, svd: { fore: 0.28, stock: -0.02, zones: ["body", "stock", "fore", "mag"] },
  mp133: { fore: 0.33, stock: -0.05, zones: ["body", "stock", "fore"] }, mosin: { fore: 0.4, stock: -0.06, zones: ["body", "stock", "fore"] },
  pistol: { slide: 0.05, zones: ["body", "fore", "mag"] }, makarov: { slide: 0.05, zones: ["body", "fore", "mag"] }, grach: { slide: 0.05, zones: ["body", "fore", "mag"] },
  glock: { slide: 0.05, zones: ["body", "fore", "mag"] }, deagle: { slide: 0.055, zones: ["body", "fore", "mag"] },
  rpg7: { zones: ["body", "mag"] },
};
const ZI = { stock: 0, grip: 1, fore: 2, mag: 3 };   // (the four a vertex can lean to; the rest of it is body)
// the parts of a gun that take paint of their own, with their names: [[zone, name], ...]
export function paintZones(key) {
  const Z = ZCUT[key]; if (!Z) return []; const pistol = Z.slide !== undefined;
  const N = { body: pistol ? "FRAME" : "RECEIVER", stock: "STOCK", grip: "PISTOL GRIP", fore: pistol ? "SLIDE" : key === "mp133" ? "FOREND & BARREL" : key === "mosin" || key === "svd" ? "FORESTOCK & BARREL" : "HANDGUARD & BARREL", mag: "MAGAZINE" }; if (key === "rpg7") Object.assign(N, { body: "LAUNCHER", mag: "ROCKET" });
  return Z.zones.map(z => [z, N[z]]);
}
// which part a point of the gun's own model belongs to; e: the extent of the piece it's on [z0, z1, y0, y1]
function boxed(key, e) { const C = CUT[key] || {}; for (const q of ["stock", "grip", "mag"]) { const w = C[q] && C[q].whole; if (w && e[0] >= w[0] && e[1] <= w[1] && e[2] >= w[2] && e[3] <= w[3]) return q; } return null; }
const cuts = key => { const C = CUT[key] || {}, Z = ZCUT[key] || {}, st = C.stock && C.stock.to !== undefined ? C.stock.to : Z.stock; return new THREE.Vector3(Z.fore ?? 99, st ?? -99, Z.slide ?? 99); };
function zoneAt(key, y, z, e) {
  const C = CUT[key] || {}, Z = ZCUT[key] || {}, b = boxed(key, e); if (b) return b;
  if (Z.slide !== undefined) return y > Z.slide ? "fore" : "body";
  const st = C.stock && C.stock.to !== undefined ? C.stock.to : Z.stock; if (st !== undefined && z < st) return "stock";
  if (Z.fore !== undefined && z > Z.fore) return "fore";
  return "body";
}
// (each vertex's part, as weights on the four: kept on the geometry, done once a model)
function bake(o, obj, key) {
  const g = o.geometry; if (g.userData.pzKey === key) return g.userData.pzIn;
  const m4 = obj.matrixWorld.clone().invert().multiply(o.matrixWorld), p = g.attributes.position, n = p.count, V = new THREE.Vector3(), ys = new Float32Array(n), zs = new Float32Array(n);
  const at = new Map(), par = [], id = new Int32Array(n);
  for (let i = 0; i < n; i++) { V.fromBufferAttribute(p, i).applyMatrix4(m4); ys[i] = V.y; zs[i] = V.z; const k = Math.round(V.x * 2e4) + "," + Math.round(V.y * 2e4) + "," + Math.round(V.z * 2e4); if (!at.has(k)) { at.set(k, par.length); par.push(par.length); } id[i] = at.get(k); }
  const root = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, ix = g.index ? g.index.array : null, T = ix ? ix.length : n;
  for (let i = 0; i < T; i += 3) { const a = ix ? ix[i] : i, b = ix ? ix[i + 1] : i + 1, c = ix ? ix[i + 2] : i + 2; par[root(id[a])] = root(id[b]); par[root(id[b])] = root(id[c]); }
  const ext = new Map(); for (let i = 0; i < n; i++) { const r = root(id[i]), e = ext.get(r) || [9, -9, 9, -9]; e[0] = Math.min(e[0], zs[i]); e[1] = Math.max(e[1], zs[i]); e[2] = Math.min(e[2], ys[i]); e[3] = Math.max(e[3], ys[i]); ext.set(r, e); }
  // (pzw: the pieces that are wholly a stock, grip or magazine; pyz: where each vertex is on the gun, for the cuts to
  //  be made exactly, pixel by pixel, however long the triangles that cross them)
  const w = new Float32Array(n * 4), yz = new Float32Array(n * 2), seen = new Set(); for (let i = 0; i < n; i++) { const e = ext.get(root(id[i])), q = zoneAt(key, ys[i], zs[i], e), b = boxed(key, e); seen.add(q); if (b) w[i * 4 + ZI[b]] = 1; yz[i * 2] = ys[i]; yz[i * 2 + 1] = zs[i]; }
  g.setAttribute("pzw", new THREE.BufferAttribute(w, 4)); g.setAttribute("pyz", new THREE.BufferAttribute(yz, 2)); g.userData.pzKey = key; return g.userData.pzIn = [...seen];
}
// (the part a mesh that isn't the gun's own model is: by its name, or what it hangs from)
const HUNG = { stock: "stock", grip: "grip", foregrip: "fore", barrel: "fore", light: "fore", muzzle: "fore" };
function fixedZone(o, key) {
  if (/_mag$/.test(o.name)) return "mag"; if (o.name === key + "_stock") return "stock"; if (o.name === key + "_grip") return "grip"; if (o.name === key + "_tip") return "fore";
  if (o.name === key || o.name === key + "_body") return null;
  for (let p = o.parent; p; p = p.parent) if (HUNG[p.name]) return HUNG[p.name];
  return "body";
}
const PAINTED = new Map();
function paintGun(obj, att, key, whole) {
  const zp = att.paint || {}, has = ZCUT[key] ? ZCUT[key].zones : [];
  // (the RPG's rocket keeps its own colours unless it's given paint of its own)
  const coat = z => { const id = has.includes(z) && zp[z] !== undefined ? zp[z] : key === "rpg7" && z === "mag" ? null : whole, F = id && EXTRA.finish[id]; return F && F.paint ? id : null; };
  if (!["body", "stock", "grip", "fore", "mag"].some(coat)) return;
  obj.updateMatrixWorld(true); const skip = new Set(); const o2 = obj.getObjectByName("optic"); if (o2) o2.traverse(o => skip.add(o));
  const list = []; obj.traverse(o => { if (!o.isMesh || skip.has(o)) return; const m = o.material, own = m.userData.paint || o.name === key || o.name.startsWith(key + "_") && key !== "rpg7" || m.map || /_(body|stock|grip|mag|tip)$/.test(o.name) || (!m.transparent && m.isMeshStandardMaterial && o.parent && !o.parent.name && o.geometry.attributes.position.count > 800);
    if (!own || m.isMeshBasicMaterial || m.transparent && (m.opacity < 1 || m.alphaMap) || o.name === "lamp") return; list.push(o); });
  for (const o of list) { const m = o.material, fz = fixedZone(o, key);
    if (fz) { const id = coat(fz); if (id) o.material = coated(m, id, EXTRA.finish[id].paint); continue; }
    const zs = bake(o, obj, key), ids = zs.map(coat);
    if (ids.every(i => i === ids[0])) { if (ids[0]) o.material = coated(m, ids[0], EXTRA.finish[ids[0]].paint); continue; }
    o.material = zoned(m, ["stock", "grip", "fore", "mag", "body"].map(coat), key); }
}
// the coat's pattern, shared by both kinds of painted material: P = (scale, hard edges, striped along the gun, squares)
const GLSL = `
float ph(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float pn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(ph(i), ph(i + vec3(1,0,0)), f.x), mix(ph(i + vec3(0,1,0)), ph(i + vec3(1,1,0)), f.x), f.y), mix(mix(ph(i + vec3(0,0,1)), ph(i + vec3(1,0,1)), f.x), mix(ph(i + vec3(0,1,1)), ph(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 coat(vec3 A, vec3 B, vec3 Cc, vec4 P, vec3 p){ vec3 pc = A;
  if (P.x > 0.) { vec3 q = p * P.x; if (P.z > 0.) q *= vec3(2.4, 2.4, 0.28); if (P.w > 0.) q = floor(q * 3.) / 3.; float w = P.y > 0. ? .015 : .06;
    float a = pn(q) * .65 + pn(q * 2.3 + 7.) * .35, b = pn(q * 1.2 + 31.) * .65 + pn(q * 2.7 + 3.) * .35; pc = mix(pc, B, smoothstep(.54 - w, .54 + w, a)); pc = mix(pc, Cc, smoothstep(.6 - w, .6 + w, b)); }
  float grime = pn(p * 60.) * .5 + pn(p * 190.) * .5; return pc * (.86 + .28 * grime); }`;
const pv = P => new THREE.Vector4(P.s || 0, P.hard ? 1 : 0, P.st ? 1 : 0, P.px ? 1 : 0), cols = P => { const L = P.c.map(h => new THREE.Color(h)); while (L.length < 3) L.push(L[0]); return L; };
function coated(m, id, P) {
  const k = m.uuid + id; if (PAINTED.has(k)) return PAINTED.get(k); const c = m.clone(); const L = cols(P); c.transparent = false;
  c.color.setHex(0xffffff); if (!m.map) c.color.setHex(0x6a6a6a); c.metalness = Math.min(0.25, m.metalness); c.roughness = Math.max(0.62, m.roughness * 0.95); if (c.metalnessMap) c.metalnessMap = null; c.userData.paint = false; c.envMapIntensity = 0.7;
  c.onBeforeCompile = sh => { sh.uniforms.pA = { value: L[0] }; sh.uniforms.pB = { value: L[1] }; sh.uniforms.pC = { value: L[2] }; sh.uniforms.pP = { value: pv(P) };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGun;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGun = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vGun; uniform vec3 pA, pB, pC; uniform vec4 pP;` + GLSL)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ float lum = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = coat(pA, pB, pC, pP, vGun) * (.62 + .5 * smoothstep(0., .16, lum)); }`); };
  c.customProgramCacheKey = () => "paint2"; PAINTED.set(k, c); return c;
}
// a model painted part by part: ids, the finish (or null, bare) of stock, grip, fore, mag and body, the vertices'
// weights saying which they're on
function zoned(m, ids, key) {
  const k = m.uuid + "z" + key + ids.join(","), cut = cuts(key); if (PAINTED.has(k)) return PAINTED.get(k); const c = m.clone(); c.userData.paint = false; c.transparent = false;
  const A = [], B = [], Cc = [], P = [], on = []; for (const id of ids) { const F = id && EXTRA.finish[id].paint, L = F ? cols(F) : [new THREE.Color(), new THREE.Color(), new THREE.Color()]; A.push(L[0]); B.push(L[1]); Cc.push(L[2]); P.push(F ? pv(F) : new THREE.Vector4()); on.push(F ? 1 : 0); }
  c.onBeforeCompile = sh => { Object.assign(sh.uniforms, { zCut: { value: cut }, zA: { value: A }, zB: { value: B }, zC: { value: Cc }, zP: { value: P }, zOn: { value: on } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGun; attribute vec4 pzw; attribute vec2 pyz; varying vec4 vPz; varying vec2 vYz;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGun = position; vPz = pzw; vYz = pyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vGun; varying vec4 vPz; varying vec2 vYz; uniform vec3 zCut; uniform vec3 zA[5], zB[5], zC[5]; uniform vec4 zP[5]; uniform float zOn[5]; float pwG = 0.;` + GLSL)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ float ws[5]; vec4 q = vPz; if (q.x + q.y + q.z + q.w < .5) { q = vec4(0.);
    if (zCut.z < 90.) q.z = step(zCut.z, vYz.x); else if (vYz.y < zCut.y) q.x = 1.; else if (vYz.y > zCut.x) q.z = 1.; }
  ws[0] = q.x; ws[1] = q.y; ws[2] = q.z; ws[3] = q.w; ws[4] = 1. - min(1., q.x + q.y + q.z + q.w);
  #ifdef USE_MAP
    float lum = dot(diffuseColor.rgb / max(diffuse, vec3(1e-3)), vec3(.3, .59, .11));
  #else
    float lum = .144;
  #endif
  vec3 pc = vec3(0.); for (int i = 0; i < 5; i++) { float w = ws[i] * zOn[i]; if (w > .001) { pc += w * coat(zA[i], zB[i], zC[i], zP[i], vGun); pwG += w; } }
  if (pwG > .001) diffuseColor.rgb = diffuseColor.rgb * (1. - pwG) + pc * (.62 + .5 * smoothstep(0., .16, lum)); }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, max(.62, roughnessFactor * .95), pwG);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, min(.25, metalnessFactor), pwG);"); };
  c.customProgramCacheKey = () => "paintZ"; PAINTED.set(k, c); return c;
}
