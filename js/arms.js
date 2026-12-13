// PEACEKEEPER — the armoury: every gun a man can draw (its numbers: rate, damage, magazine, spread, recoil, its report),
// and what can go on it — a muzzle device (flash hider, compensator, two suppressors), an optic (iron sights, red dot,
// holographic, a 4× prism, an 8× scope, the SVD's own PSO-1, a pistol's micro dot), a laser, a longer magazine. The
// attachments are built here in code and fixed to the gun in its own frame (the pivot: the middle of the pistol grip,
// or the M4's and AKM's own; muzzle +z, top +y, his right -x), and each gun with its kit reports where its muzzle is
// and where the eye goes to look down its sights.
import * as THREE from "three";
import { initMats, M, mesh, cyl } from "./kit.js";
import { addParts, EXTRA_SLOTS, bodyFor, fitParts, muzzlePart, opticPart, greenLaser, barrelShift, frontRides, pairs } from "./parts.js";

// ---------------------------------------------------------------------------------------------------- the guns
// irons: the iron sights as the model has them, measured off its own geometry: [the rear aperture's (or notch's) middle,
// the front post's tip], each [y, z]; the eye goes on the line through them (see buildGun), however far that is from level
// muzzle: the bore's end [x, y, z]; sight: the iron sights' line (y) and the eye's place behind them (z); rail: where an
// optic sits on top (y of the rail's top, z of its middle); side: the right-hand rail for a laser (y, z); hg: the
// handguard's middle (y) and where the left hand holds it (z); butt: the end of the stock (z)
export const WEAPONS = {
  m4: { vel: 910, mass: 3.1, railLen: [-0.07, 0.06], cls: "CARBINE", name: "M4A1", cal: "5.56×45mm NATO", kind: "rifle", rpm: 800, modes: ["auto", "semi"], dmg: 34, mag: 30, spare: 180, spread: 0.0035, hip: 0.03, recoil: 1, snd: "ar", vol: 1,
    muzzle: [0, 0.08, 0.61], sight: [0.138, -0.16], irons: [[0.1325, 0.007], [0.138, 0.42]], rail: [0.105, 0.04], side: [0.075, 0.33], butt: -0.248, reload: 2.2,
    att: { muzzle: ["flash", "comp", "supp", "supp2"], optic: ["iron", "dot", "holo", "acog", "scope"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "The squad's carbine: light, quick, controllable on automatic." },
  akm: { vel: 715, mass: 3.6, railLen: [-0.06, 0.03], cls: "ASSAULT RIFLE", name: "AKM", cal: "7.62×39mm", kind: "rifle", rpm: 600, modes: ["auto", "semi"], dmg: 41, mag: 30, spare: 150, spread: 0.0055, hip: 0.034, recoil: 1.35, snd: "ak", vol: 1.05,
    muzzle: [0, 0.062, 0.682], sight: [0.111, -0.08], irons: [[0.111, 0.22], [0.115, 0.62]], rail: [0.108, 0.08], side: [0.075, 0.4], butt: -0.292, reload: 2.5,
    att: { muzzle: ["flash", "comp", "supp", "supp2"], optic: ["iron", "dot", "holo", "acog", "scope"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "Heavier round, heavier kick. Hits hard through cover." },
  g3: { vel: 800, mass: 4.4, railLen: [-0.06, 0.05], cls: "BATTLE RIFLE", name: "G3A3", cal: "7.62×51mm NATO", kind: "rifle", rpm: 550, modes: ["auto", "semi"], dmg: 56, mag: 20, spare: 120, spread: 0.003, hip: 0.037, recoil: 1.75, snd: "g3", vol: 1.15,
    muzzle: [0, 0.103, 0.701], sight: [0.158, -0.13], irons: [[0.151, -0.01], [0.157, 0.55]], rail: [0.14, 0.08], side: [0.095, 0.35], butt: -0.322, hg: [0.101, 0.25], reload: 2.6,
    att: { muzzle: ["flash", "comp", "supp", "supp2"], optic: ["iron", "dot", "holo", "acog", "scope"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "A battle rifle. Two shots where a carbine needs three; hard to hold on automatic." },
  l85: { vel: 940, mass: 4.1, railLen: [-0.05, 0.07], cls: "BULLPUP RIFLE", name: "L85A1", cal: "5.56×45mm NATO", kind: "rifle", rpm: 700, modes: ["auto", "semi"], dmg: 34, mag: 30, spare: 180, spread: 0.0028, hip: 0.031, recoil: 0.9, snd: "l85", vol: 0.95,
    muzzle: [0, 0.099, 0.434], sight: [0.195, -0.2], irons: [[0.194, -0.12], [0.197, 0.22]], rail: [0.2, -0.06], side: [0.1, 0.24], butt: -0.354, hg: [0.1, 0.19], reload: 2.6,
    att: { muzzle: ["flash", "comp", "supp", "supp2"], optic: ["iron", "dot", "holo", "acog", "scope"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "A bullpup: a full-length barrel in a short gun. Accurate, steady." },
  svd: { vel: 830, mass: 4.3, railLen: [0, 0], cls: "DESIGNATED MARKSMAN RIFLE", name: "SVD", cal: "7.62×54mmR", kind: "rifle", rpm: 160, modes: ["semi"], dmg: 82, mag: 10, spare: 60, spread: 0.0012, hip: 0.045, recoil: 2.3, snd: "svd", vol: 1.2,
    muzzle: [0, 0.079, 0.955], sight: [0.149, -0.15], rail: [0.148, 0.0], side: [0.08, 0.4], butt: -0.267, hg: [0.084, 0.27], reload: 2.8, builtin: "pso",
    att: { muzzle: ["flash", "supp2"], optic: ["pso"], laser: ["none"], mag: ["std"] },
    desc: "Marksman's rifle with its own 4× PSO-1. Semi-automatic, one round in the chest is enough." },
  // (the newer guns, from "CC0 Flat Guns East", the Mosin from "Various Small Arms", the RPG-7 from "low poly rpg7":
  //  tools/blender/arms.py. eyeBack: how far behind the rear sight the eye sits, where that isn't a hand's breadth)
  ak12: { vel: 900, mass: 3.5, railLen: [-0.08, 0.06], cls: "ASSAULT RIFLE", name: "AK-12", cal: "5.45×39mm", kind: "rifle", rpm: 700, modes: ["auto", "semi"], dmg: 33, mag: 30, spare: 180, spread: 0.003, hip: 0.032, recoil: 0.95, snd: "ak12", vol: 1,
    muzzle: [0, 0.095, 0.61], sight: [0.18, -0.16], irons: [[0.18, -0.005], [0.175, 0.51]], rail: [0.165, 0.08], side: [0.095, 0.34], butt: -0.33, hg: [0.1, 0.34], reload: 2.4,
    att: { muzzle: ["flash", "comp", "supp", "supp2"], optic: ["iron", "dot", "holo", "acog", "scope"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "The new Kalashnikov: the lighter 5.45 round and a rail on top. Steady on automatic." },
  vityaz: { vel: 400, mass: 2.9, railLen: [-0.05, 0.05], cls: "SUBMACHINE GUN", name: "PP-19-01 VITYAZ", cal: "9×19mm", kind: "rifle", rpm: 750, modes: ["auto", "semi"], dmg: 25, mag: 30, spare: 210, spread: 0.0055, hip: 0.022, recoil: 0.55, snd: "smg", vol: 0.85,
    muzzle: [0, 0.09, 0.455], sight: [0.17, -0.15], irons: [[0.17, 0.025], [0.165, 0.39]], rail: [0.145, 0.1], side: [0.09, 0.3], butt: -0.245, hg: [0.1, 0.31], reload: 2.0,
    att: { muzzle: ["flash", "supp", "supp2"], optic: ["iron", "dot", "holo", "acog"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "A 9 mm submachine gun on the AK's pattern. Quick in a house, weak past fifty metres." },
  mp133: { vel: 400, mass: 3.4, railLen: [-0.04, 0.04], cls: "PUMP SHOTGUN", name: "MP-133", cal: "12 gauge buckshot", kind: "shotgun", rpm: 70, modes: ["semi"], dmg: 16, pellets: 9, choke: 0.035, mag: 6, spare: 30, spread: 0.004, hip: 0.03, recoil: 2.2, snd: "shotgun", vol: 1.2,
    muzzle: [0, 0.072, 0.845], sight: [0.095, -0.16], irons: [[0.093, 0.25], [0.103, 0.835]], eyeBack: 0.42, rail: [0.093, 0.2], side: [0.04, 0.55], butt: -0.25, hg: [0.03, 0.45], reload: 3.4,
    att: { muzzle: ["none"], optic: ["iron", "dot", "holo"], laser: ["none", "peq"], mag: ["std"] },
    desc: "Nine pellets of buckshot a shot. In a room nothing puts a man down faster; across the street, little." },
  saiga: { vel: 400, mass: 3.8, railLen: [-0.05, 0.05], cls: "SEMI-AUTOMATIC SHOTGUN", name: "SAIGA-12", cal: "12 gauge buckshot", kind: "shotgun", rpm: 240, modes: ["semi"], dmg: 15, pellets: 9, choke: 0.04, mag: 8, spare: 32, spread: 0.004, hip: 0.032, recoil: 2.0, snd: "saiga", vol: 1.2,
    muzzle: [0, 0.12, 0.665], sight: [0.215, -0.15], irons: [[0.215, 0.045], [0.21, 0.555]], rail: [0.19, 0.1], side: [0.11, 0.42], butt: -0.325, hg: [0.11, 0.42], reload: 2.8,
    att: { muzzle: ["none"], optic: ["iron", "dot", "holo"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "A shotgun built on the Kalashnikov: a box magazine, and a shot as fast as you pull." },
  mosin: { vel: 865, mass: 4.0, railLen: [0, 0], cls: "BOLT-ACTION RIFLE", name: "MOSIN-NAGANT 91/30", cal: "7.62×54mmR", kind: "rifle", rpm: 40, modes: ["semi"], dmg: 95, mag: 5, spare: 40, spread: 0.0012, hip: 0.05, recoil: 2.4, snd: "mosin", vol: 1.25,
    muzzle: [0, 0.035, 0.915], sight: [0.065, -0.16], irons: [[0.0705, 0.3], [0.0748, 0.9]], eyeBack: 0.42, rail: [0.07, 0.3], side: [0.04, 0.5], butt: -0.295, hg: [0.005, 0.3], reload: 3.6,
    att: { muzzle: ["none"], optic: ["iron"], laser: ["none"], mag: ["std"] },
    desc: "A hundred years old and still in the line. The bolt to work after every shot; one is enough." },
  rpg7: { vel: 115, mass: 6.3, railLen: [0, 0], cls: "ROCKET LAUNCHER", name: "RPG-7", cal: "PG-7V rocket", kind: "launcher", rpm: 30, modes: ["semi"], dmg: 0, mag: 1, spare: 0, spread: 0.004, hip: 0.04, recoil: 1.2, snd: "rpg", vol: 1.4,
    muzzle: [0, 0.09, 0.21], sight: [0.04, -0.3], irons: [[0.138, -0.14], [0.15, 0.15]], rail: [0.1, -0.1], side: [0.05, 0.1], butt: -0.3, hg: [0.07, 0.14], reload: 4.2,
    att: { muzzle: ["none"], optic: ["iron"], laser: ["none"], mag: ["std"] },
    desc: "The PG-7V: through a tank's side, or in at a window. Each rocket bought at the armoury." },
  pistol: { vel: 253, mass: 1.1, railLen: [0, 0], cls: "PISTOL", name: "M1911", cal: ".45 ACP", kind: "pistol", rpm: 420, modes: ["semi"], dmg: 38, mag: 8, spare: 40, spread: 0.008, hip: 0.02, recoil: 1.6, snd: "pistol", vol: 0.85,
    muzzle: [0, 0.068, 0.19], sight: [0.096, -0.3], irons: [[0.095, -0.01], [0.096, 0.17]], rail: [0.09, -0.03], side: [0.058, 0.115], butt: 0, reload: 1.7,
    att: { muzzle: ["none", "supp"], optic: ["iron", "rmr"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "Sidearm. When the rifle runs dry, it's faster to draw than to reload." },
  makarov: { vel: 340, mass: 0.75, railLen: [0, 0], cls: "PISTOL", name: "MAKAROV PMM", cal: "9×18mm", kind: "pistol", rpm: 440, modes: ["semi"], dmg: 27, mag: 12, spare: 60, spread: 0.0095, hip: 0.017, recoil: 1.05, snd: "pistol", pitch: 1.16, vol: 0.75,
    muzzle: [0, 0.0657, 0.1295], sight: [0.078, -0.3], irons: [[0.0777, -0.011], [0.0777, 0.1167]], rail: [0.0745, 0], side: [0.048, 0.1], butt: 0, reload: 1.5,
    att: { muzzle: ["none", "supp"], optic: ["iron", "rmr"], laser: ["none", "peq"], mag: ["std"] },
    desc: "The little one every officer carries. Light, quick to draw, easy to hold on; it wants two or three hits." },
  grach: { vel: 450, mass: 0.95, railLen: [0, 0], cls: "PISTOL", name: "MP-443 GRACH", cal: "9×19mm", kind: "pistol", rpm: 440, modes: ["semi"], dmg: 33, mag: 17, spare: 68, spread: 0.0075, hip: 0.019, recoil: 1.3, snd: "pistol", pitch: 1.07, vol: 0.85,
    muzzle: [0, 0.0658, 0.1593], sight: [0.078, -0.3], irons: [[0.0771, -0.0237], [0.0771, 0.1377]], rail: [0.0715, 0], side: [0.037, 0.117], butt: 0, reload: 1.7,
    att: { muzzle: ["none", "supp"], optic: ["iron", "rmr"], laser: ["none", "peq"], mag: ["std"] },
    desc: "Their army's new sidearm: hot nine-millimetre, seventeen rounds, all steel. It shoots flat." },
  glock: { vel: 375, mass: 0.7, railLen: [0, 0], cls: "PISTOL", name: "GLOCK 17", cal: "9×19mm", kind: "pistol", rpm: 480, modes: ["semi"], dmg: 30, mag: 17, spare: 85, spread: 0.0078, hip: 0.017, recoil: 1.15, snd: "pistol", pitch: 1.1, vol: 0.8,
    muzzle: [0, 0.068, 0.1455], sight: [0.083, -0.3], irons: [[0.0818, -0.023], [0.0818, 0.1365]], rail: [0.077, 0], side: [0.047, 0.11], butt: 0, reload: 1.5,
    att: { muzzle: ["none", "supp"], optic: ["iron", "rmr"], laser: ["none", "peq"], mag: ["std", "ext"] },
    desc: "Polymer, plain and dependable. Seventeen rounds, a short reload, and as fast as you can pull." },
  deagle: { vel: 450, mass: 2.0, railLen: [-0.02, 0.02], cls: "HEAVY PISTOL", name: "DESERT EAGLE", cal: ".50 AE", kind: "pistol", rpm: 240, modes: ["semi"], dmg: 82, mag: 7, spare: 28, spread: 0.006, hip: 0.03, recoil: 3.1, snd: "pistol", pitch: 0.78, vol: 1.15,
    muzzle: [0, 0.072, 0.219], sight: [0.1, -0.32], irons: [[0.0984, -0.026], [0.0988, 0.206]], rail: [0.0956, 0.1], side: [0.048, 0.138], butt: 0, reload: 2.1,
    att: { muzzle: ["none"], optic: ["iron", "rmr", "dot"], laser: ["none", "peq"], mag: ["std"] },
    desc: "Two kilos of steel and a half-inch bullet. One in the chest is nearly always enough; mind the kick." },
};
export const PRIMARIES = ["m4", "akm", "ak12", "g3", "l85", "vityaz", "mp133", "saiga", "mosin", "svd", "rpg7"], SECONDARIES = ["pistol", "makarov", "glock", "grach", "deagle"];

// ---------------------------------------------------------------------------------------------------- attachments
// quiet: the report's loudness left by a suppressor; hear: how far off the hostiles hear it (m); flash: what's left of
// the flash; recoil and spread: multipliers
export const ATT = {
  muzzle: {
    flash: { name: "FLASH HIDER", desc: "The standard birdcage: hides the flash from your own eyes." },
    none: { name: "NONE", desc: "The bare muzzle." },
    comp: { mass: 0.1, name: "COMPENSATOR", recoil: 0.72, flashK: 1.5, len: 0.055, desc: "Ports the gas up and out: less climb, a bigger flash, a louder report." },
    supp: { mass: 0.45, vel: 1.01, name: "SUPPRESSOR", len: 0.155, r: 0.019, quiet: 0.36, hear: 32, flashK: 0.1, dmg: 0.97, desc: "Takes the blast down to a crack. They hear it at thirty metres, not ninety." },
    supp2: { mass: 0.65, vel: 1.02, name: "HEAVY SUPPRESSOR", len: 0.205, r: 0.023, quiet: 0.2, hear: 18, flashK: 0.03, dmg: 0.94, recoil: 0.85, desc: "Longer and heavier: nearly silent, no flash at all. Slower to swing." },
  },
  optic: {
    iron: { name: "IRON SIGHTS", zoom: 1.3, desc: "The gun's own sights." },
    dot: { mass: 0.2, name: "RED DOT", zoom: 1.4, reticle: "dot", h: 0.037, desc: "A red dot at infinity. Fast to find, both eyes open." },
    holo: { mass: 0.33, name: "HOLOGRAPHIC", zoom: 1.4, reticle: "holo", h: 0.036, desc: "A ring and a dot in a wide window." },
    acog: { mass: 0.45, name: "4× PRISM", zoom: 4, reticle: "acog", scope: true, h: 0.04, desc: "Four times magnification and a lit chevron." },
    scope: { mass: 0.75, name: "8× SCOPE", zoom: 8, reticle: "mil", scope: true, h: 0.045, desc: "Eight times. For the far side of the village." },
    pso: { name: "PSO-1 4×", zoom: 4, reticle: "pso", scope: true, builtin: true, desc: "The SVD's own sight, with its range chevrons." },
    rmr: { mass: 0.05, name: "MICRO RED DOT", zoom: 1.2, reticle: "dot", h: 0.022, desc: "A small dot on the slide." },
  },
  laser: {
    none: { name: "NONE", desc: "" },
    peq: { mass: 0.2, name: "LASER", hip: 0.65, desc: "A visible laser on the side rail: tighter shooting from the hip." },
  },
  mag: {
    std: { name: "STANDARD", desc: "" },
    ext: { mass: 0.15, name: "EXTENDED", more: 0.5, reloadK: 1.15, desc: "Half as many rounds again; slower to change." },
  },
};
// (and the rest of what can go on a gun: barrels, stocks, grips, lights, ammunition, paint — parts.js)
addParts(WEAPONS, ATT);
export const SLOTS = ["muzzle", "barrel", "foregrip", "laser", "light", "optic", "sight2", "glow", "mag", "ammo", "internals", "grip", "stock", "finish"];
export function defaultAtt(key) { const w = WEAPONS[key]; return { muzzle: w.att.muzzle[0], optic: w.builtin || w.att.optic[0], laser: "none", mag: "std", ...Object.fromEntries(EXTRA_SLOTS.map(s => [s, w.att[s][0]])) }; }
export { pairs };
// a loadout's stats for one gun: the weapon's own, with its attachments' changes
// alt: the second sight in use (the canted dot) or the magnifier swung aside
export function statsFor(key, att, alt = false) {
  const w = WEAPONS[key], mu = ATT.muzzle[att.muzzle] || {}, op = ATT.optic[att.optic] || {}, la = ATT.laser[att.laser] || {}, mg = ATT.mag[att.mag] || {};
  const on = SLOTS.map(s => (ATT[s] || {})[att[s]]).filter(Boolean), K = f => on.reduce((n, a) => n * (a[f] || 1), 1);
  const s2 = pairs(att) ? ATT.sight2[att.sight2] || {} : {}, dot = s2.cant && alt, mag3 = s2.mag && !alt;
  return { ...w, key, att, alt, spread: w.spread * K("spread"), rpm: Math.round(w.rpm * K("rpm")), adsK: K("ads"), drawK: K("draw"), rangeK: K("range"), hard: K("hard"), bipod: (ATT.foregrip[att.foregrip] || {}).bipod || 1, light: (ATT.light[att.light] || {}).light || 0,
    glow: (ATT.glow[att.glow] || ATT.glow.std).rgb, second: s2.cant ? "cant" : s2.mag ? "mag" : null, magSize: Math.round(w.mag * (1 + (mg.more || 0))), reload: w.reload * (mg.reloadK || 1), recoilK: w.recoil * K("recoil"), hipK: w.hip * K("hip"),
    dmgK: w.dmg * K("dmg"), velK: w.vel * K("vel"), massK: w.mass + on.reduce((n, a) => n + (a.mass || 0), 0), quiet: (mu.quiet || 1) * (mu.quiet ? (ATT.ammo[att.ammo] || {}).quiet || 1 : 1), hear: Math.round((mu.hear || 90) * K("hearK")), flashK: mu.flashK ?? 1, suppressed: !!mu.quiet, zoom: dot ? 1.35 : mag3 ? s2.mag : op.zoom || 1.3, reticle: dot ? "dot" : op.reticle || null, scope: dot ? false : !!op.scope };
}

// a round's damage at d metres: full out to where it has lost a little speed, then falling to 60% far out (a faster
// round carries further)
export function dmgAt(st, d) { const v = st.velK * (st.rangeK || 1), r0 = v * 0.12, r1 = v * 0.55, t = Math.min(1, Math.max(0, (d - r0) / (r1 - r0))); return st.dmgK * (1 - 0.4 * t * t * (3 - 2 * t)); }
// how long to bring it up to the eye, to draw it, and its other numbers, for the gunsmith
export function handling(st) { return { ads: (0.16 + st.massK * 0.055 + (st.scope ? 0.06 : 0)) * (st.adsK || 1), draw: (st.kind === "pistol" ? 0.35 : 0.45 + st.massK * 0.06) * (st.drawK || 1), moa: st.spread * 3438, range: Math.round(st.velK * (st.rangeK || 1) * 1.9) }; }

// ---------------------------------------------------------------------------------------------------- the parts
let MAT = null;
function mats() {
  if (MAT) return MAT; initMats();
  MAT = {
    cera: new THREE.MeshStandardMaterial({ color: 0x2a2b2c, roughness: 0.62, metalness: 0.35 }),       // a suppressor's cerakote
    anod: new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.48, metalness: 0.55 }),       // anodised aluminium
    lens: new THREE.MeshStandardMaterial({ color: 0x3a5a66, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 2 }),
    coat: new THREE.MeshStandardMaterial({ color: 0x0b1215, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.8 }), // a scope's coated glass, seen from outside
    rub: M.rubber,
    bore: new THREE.MeshBasicMaterial({ color: 0x050505 }),
    beam: new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  };
  return MAT;
}
const ring = (r, t, z, mat, g) => { const geo = new THREE.TorusGeometry(r, t, 6, 24); const m = mesh(geo, mat, 0, 0, z, g); return m; };
// a tube along +z from z0, radius r (r2 at the far end)
const tube = (r, len, z0, mat, g, r2 = r, seg = 24) => mesh(cyl(r, len, seg, r2), mat, 0, 0, z0 + len / 2, g);
const box = (w, h, d, x, y, z, mat, g) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, g);

function muzzleDevice(kind, g) {
  const T = mats(), A = ATT.muzzle[kind];
  if (kind === "supp" || kind === "supp2") {
    const L = A.len, r = A.r;
    tube(r * 0.62, 0.03, -0.02, T.anod, g);                      // the mount over the flash hider
    tube(r, L, 0.005, T.cera, g);
    tube(r * 1.02, 0.012, 0.005, T.anod, g); tube(r * 1.02, 0.012, L - 0.007, T.anod, g);
    for (let i = 1; i < 6; i++) ring(r * 1.005, 0.0012, 0.005 + L * i / 6, T.anod, g);
    const cap = new THREE.CircleGeometry(r, 24); const c = mesh(cap, T.anod, 0, 0, L + 0.0051, g);
    const bore = new THREE.CircleGeometry(r * 0.28, 16); mesh(bore, M.rubber, 0, 0, L + 0.0053, g);
    void c; return L + 0.005;
  }
  if (kind === "comp") {
    tube(0.0125, A.len, -0.004, T.anod, g);
    for (let i = 0; i < 3; i++) box(0.012, 0.004, 0.006, 0, 0.0115, 0.012 + i * 0.013, M.rubber, g);   // the ports on top
    for (const s of [-1, 1]) box(0.004, 0.006, 0.02, s * 0.0115, 0.002, 0.028, M.rubber, g);
    return A.len - 0.004;
  }
  return 0;
}
// an optic sat on the rail; returns its line of sight (y over the rail) and where the eye goes (z)
function optic(kind, g) {
  const T = mats(), A = ATT.optic[kind], h = A.h || 0;
  const mount = (w, len, top) => box(w, top, len, 0, top / 2, 0, T.anod, g);
  if (kind === "dot") {
    mount(0.026, 0.05, h - 0.012);
    const o = new THREE.Group(); o.position.set(0, h, 0); g.add(o);
    tube(0.0165, 0.075, -0.04, T.anod, o); tube(0.0185, 0.012, 0.025, T.anod, o);
    for (const z of [-0.04, 0.035]) { const l = mesh(new THREE.CircleGeometry(0.0135, 20), T.lens, 0, 0, z + 0.004, o); l.renderOrder = 2; }
    mesh(cyl(0.006, 0.012, 12), T.anod, 0.019, 0, 0, o).rotation.y = Math.PI / 2;            // the brightness turret
    mesh(cyl(0.006, 0.012, 12), T.anod, 0, 0.018, 0, o).rotation.x = Math.PI / 2;
    return { y: h, eye: -0.2 };
  }
  if (kind === "holo") {
    box(0.044, 0.016, 0.092, 0, 0.008, -0.005, T.anod, g);                                    // the base and its battery box
    box(0.036, 0.014, 0.04, 0, 0.022, -0.03, T.anod, g);
    for (const s of [-1, 1]) box(0.004, 0.034, 0.05, s * 0.02, 0.031, 0.015, T.anod, g);      // the hood over the window
    box(0.044, 0.004, 0.05, 0, 0.049, 0.015, T.anod, g);
    for (const z of [-0.005, 0.034]) { const l = mesh(new THREE.PlaneGeometry(0.036, 0.03), T.lens, 0, h, z, g); l.renderOrder = 2; }
    return { y: h, eye: -0.2 };
  }
  if (kind === "acog") {
    mount(0.024, 0.06, h - 0.018);
    const o = new THREE.Group(); o.position.set(0, h, 0); g.add(o);
    tube(0.017, 0.05, -0.085, T.anod, o, 0.016); tube(0.019, 0.07, -0.035, T.anod, o, 0.0215); tube(0.0215, 0.02, 0.035, T.anod, o);
    box(0.03, 0.02, 0.06, 0, 0.015, -0.02, T.anod, o);                                         // the prism housing
    box(0.012, 0.007, 0.07, 0, 0.028, -0.02, T.coat, o);                                       // the fibre on top
    mesh(new THREE.CircleGeometry(0.018, 24), T.coat, 0, 0, 0.0551, o);
    lens(mesh(new THREE.CircleGeometry(0.014, 24), T.coat, 0, 0, -0.0851, o), 4);
    tube(0.0175, 0.012, -0.097, M.rubber, o);
    return { y: h, eye: -0.17 };
  }
  if (kind === "scope") {
    for (const z of [-0.06, 0.05]) { box(0.022, h - 0.012, 0.022, 0, (h - 0.012) / 2, z, T.anod, g); ring(0.0145, 0.004, z, T.anod, g).position.y = h; }
    const o = new THREE.Group(); o.position.set(0, h, 0); g.add(o);
    tube(0.0127, 0.2, -0.11, T.anod, o);
    tube(0.0127, 0.06, 0.09, T.anod, o, 0.025); tube(0.025, 0.04, 0.15, T.anod, o);           // the objective's bell
    tube(0.02, 0.04, -0.16, T.anod, o, 0.0127); tube(0.02, 0.05, -0.21, M.rubber, o);        // the eyepiece
    mesh(cyl(0.011, 0.022, 16), T.anod, 0, 0.022, -0.005, o).rotation.x = Math.PI / 2;        // the turrets
    mesh(cyl(0.011, 0.022, 16), T.anod, 0.022, 0, -0.005, o).rotation.y = Math.PI / 2;
    mesh(new THREE.CircleGeometry(0.024, 24), T.coat, 0, 0, 0.1901, o);
    lens(mesh(new THREE.CircleGeometry(0.019, 24), T.coat, 0, 0, -0.2101, o), 8);
    return { y: h, eye: -0.29 };
  }
  if (kind === "rmr") {
    box(0.026, 0.012, 0.042, 0, 0.006, 0, T.anod, g);
    for (const s of [-1, 1]) box(0.004, 0.02, 0.014, s * 0.011, 0.018, 0.012, T.anod, g);
    box(0.026, 0.004, 0.014, 0, 0.03, 0.012, T.anod, g);
    const l = mesh(new THREE.PlaneGeometry(0.018, 0.016), T.lens, 0, h, 0.012, g); l.rotation.x = -0.15; l.renderOrder = 2;
    return { y: h, eye: -0.3 };
  }
  return null;
}
// a magnifying sight's eyepiece: marked, so the battle can show the view through it to whoever looks in
function lens(m, zoom) { m.rotation.y = Math.PI; m.name = "scopeLens"; m.userData.zoom = zoom; return m; }
function laser(g) {
  const T = mats();
  box(0.026, 0.03, 0.075, 0, 0, 0, T.anod, g);
  for (const y of [-0.006, 0.007]) mesh(new THREE.CircleGeometry(0.0055, 12), T.coat, 0, y, 0.0376, g);
  box(0.03, 0.006, 0.02, 0, 0.017, -0.012, M.rubber, g);
  // the beam: a thin line, scaled to where it lands each frame
  const geo = new THREE.CylinderGeometry(0.0012, 0.0012, 1, 4, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, 0.5);
  const beam = mesh(geo, T.beam, 0, -0.006, 0.038, g); beam.castShadow = beam.receiveShadow = false; beam.name = "beam"; beam.frustumCulled = false;
  return beam;
}

// ---------------------------------------------------------------------------------------------------- a gun with its kit
// `guns`: the loaded models (kit.js loadGuns); returns { obj: the pivot group to hold, info }. info has, in the gun's
// frame, the muzzle (after any device), the eye (where the camera goes looking down the sights), and the laser's beam
export function buildGun(guns, key, att = defaultAtt(key)) {
  const w = WEAPONS[key], G = guns[key]; const obj = bodyFor(G, key, att), bs = barrelShift(key, att);
  obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const info = { key, muzzle: new THREE.Vector3(...w.muzzle).add(new THREE.Vector3(0, 0, bs)), eye: new THREE.Vector3(0, w.sight[0], w.sight[1]), beam: null, scope: false };
  // muzzle device
  if (att.muzzle && att.muzzle !== "flash" && att.muzzle !== "none") {
    const g = new THREE.Group(); g.position.copy(info.muzzle); obj.add(g); g.name = "muzzle";
    const mz = muzzlePart(att.muzzle, g); info.muzzle.z += mz ?? muzzleDevice(att.muzzle, g);
  }
  // optic
  const op = ATT.optic[att.optic];
  if (op && !op.builtin && att.optic !== "iron") {
    // (slid along the rail as far as it goes: att.opticZ, metres from the rail's middle)
    const oz = Math.max(w.railLen[0], Math.min(w.railLen[1], att.opticZ || 0));
    const g = new THREE.Group(); g.position.set(0, w.rail[0], w.rail[1] + oz); obj.add(g); g.name = "optic";
    const r = opticPart(att.optic, g, lens) || optic(att.optic, g);
    if (r) info.eye.set(0, w.rail[0] + r.y, w.rail[1] + oz + r.eye);
    info.opticObj = g;
  }
  // (on the irons: the eye a hand's breadth behind the rear sight — the pistol's at arm's length — on the line through
  //  the rear sight and the front post's tip; info.tilt, how far that line climbs from the bore's, for the hold to
  //  take out, so it's the sights that point where he looks)
  else if (w.irons && (!op || att.optic === "iron")) {
    const [[yr, zr], [yf, zf0]] = w.irons, zf = zf0 + (frontRides(key) ? bs : 0), t = Math.atan2(yf - yr, zf - zr), back = w.kind === "pistol" ? -w.sight[1] : w.eyeBack || 0.1;
    info.eye.set(0, yr - Math.sin(t) * back, zr - Math.cos(t) * back); info.tilt = t;
  }
  if (op && op.builtin) info.opticObj = null;
  info.scope = !!(op && op.scope);
  // laser on the right-hand rail
  if (att.laser === "peq" || att.laser === "green") {
    const g = new THREE.Group(); g.position.set(-0.03 - (w.kind === "pistol" ? -0.03 : 0), w.side[0] - (w.kind === "pistol" ? 0.035 : 0), w.side[1]); obj.add(g);
    if (w.kind === "pistol") g.position.x = 0;
    info.beam = att.laser === "green" ? greenLaser(g) : laser(g);
  }
  // the bore: a dark hole at the muzzle (a suppressor has its own), to look down
  if (!(ATT.muzzle[att.muzzle] || {}).len || att.muzzle === "comp") { const b = mesh(new THREE.CircleGeometry(w.kind === "pistol" ? 0.0058 : key === "g3" || key === "svd" || key === "akm" ? 0.0052 : 0.0042, 16), mats().bore, ...w.muzzle, obj); b.position.z += 0.0015 + bs; b.name = "bore"; }
  // the SVD's own PSO-1: its eyepiece, a little behind where the eye goes
  if (op && op.builtin) { const l = lens(mesh(new THREE.CircleGeometry(0.016, 24), mats().coat, 0, w.sight[0], w.sight[1] + 0.065, obj), 4); void l; }
  // everything else: barrel, stock, grips, light, magazine, second sight, paint
  fitParts(obj, key, att, w, info);
  obj.userData.info = info;
  return { obj, info };
}
