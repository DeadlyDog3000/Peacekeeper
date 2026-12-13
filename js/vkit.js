// PEACEKEEPER — what each vehicle can be fitted with in the garage, what it costs, and what it does.
//   KIT[k].slots: [slot, its name, [[part, its name, price, what it says], ...]] — the first part of each slot is
//   what the vehicle comes with (free, always yours). KIT[k].base: those, as a fit.
//   stats(k, fit): what a vehicle fitted so is in battle — hp, how much of a rifle round's harm gets through, what an
//   RPG does, the chance a slat cage sets one off short, the top speed on and off the road, its gun, its gunner's cover.
// The models carry every fitting under a Kit_ node (tools/blender/humvee.py, pickup.py, m113.py); vehicles.js shows
// the ones a fit has (NODES) and paints it (PAINTS).
export const PAINTS = {
  olive: { name: "OLIVE DRAB", c: 0x545943 }, green: { name: "FIELD GREEN", c: 0x4f6347 }, tan: { name: "DESERT TAN", c: 0xa38f66 },
  grey: { name: "WINTER GREY", c: 0x8c908b }, black: { name: "BLACK", c: 0x2b2c2d }, white: { name: "CIVILIAN WHITE", c: 0xcfcfc6 },
};
const paints = first => [first, ...Object.keys(PAINTS).filter(p => p !== first)].map((p, i) => [p, PAINTS[p].name, i ? 80 : 0, "Painted over, top to bottom"]);
export const KIT = {
  jeep: { slots: [
    ["gun", "ROOF GUN", [["none", "OPEN HATCH", 0, "No gun: room for one more in the back"], ["m2", "M2 .50 ON THE RING", 500, "Heavy machine gun, the gunner out in the open"],
      ["m2s", "M2 · GUNNER'S SHIELD", 1000, "Steel plates round the ring: the gunner covered at the front and sides"], ["mk19", "MK 19 · GUNNER'S SHIELD", 1700, "40 mm grenades, bursting where they land"]]],
    ["armour", "ARMOUR", [["std", "FACTORY ARMOUR", 0, "The doors as they came"], ["plates", "UP-ARMOUR PLATES", 700, "Bolted plates on the doors and the tail · a little slower"],
      ["heavy", "UP-ARMOUR · HEAVY KIT", 1500, "Plates, skirts, a grille plate, a belly plate · slower"]]],
    ["slat", "CAGE", [["none", "NONE", 0, ""], ["slat", "SLAT CAGE", 800, "Steel slats round the sides and tail: half the RPGs go off short"]]],
    ["bumper", "FRONT", [["none", "FACTORY BUMPER", 0, ""], ["guard", "BRUSH GUARD", 200, "A push bar: rams fences and walls for a third of the harm"]]],
    ["smoke", "SMOKE", [["none", "NONE", 0, ""], ["smoke", "SMOKE DISCHARGERS", 400, "Fires a screen round her the first time she's badly hit"]]],
    ["rack", "STOWAGE", [["none", "NONE", 0, ""], ["rack", "JERRYCANS · SPARE WHEEL", 120, "Spares: she takes a little more before she's done"]]],
    ["paint", "PAINT", paints("olive")]], seats: 3, gunner: true },
  pickup: { slots: [
    ["gun", "BED GUN", [["none", "EMPTY BED", 0, "No gun"], ["pkm", "PKM ON A PEDESTAL", 300, "A light machine gun bolted in the bed"],
      ["m2", "M2 .50 ON A PEDESTAL", 600, "The heavy gun in the bed, the gunner standing behind it"], ["m2s", "M2 · GUNNER'S SHIELD", 1100, "Plates round the gun"]]],
    ["armour", "ARMOUR", [["std", "NONE", 0, "Sheet steel: rifle rounds go through"], ["plates", "WELDED PLATE", 500, "Steel plate over the doors, the bed and the windscreen's foot"]]],
    ["bumper", "FRONT", [["none", "FACTORY BUMPER", 0, ""], ["guard", "BULL BAR", 150, "Rams for a third of the harm"]]],
    ["rack", "STOWAGE", [["none", "NONE", 0, ""], ["rack", "ROLL BAR · LAMPS · JERRYCANS", 120, "A little more before she's done"]]],
    ["paint", "PAINT", paints("green")]], seats: 3, gunner: true },
  m113: { slots: [
    ["gun", "CUPOLA GUN", [["m2", "M2 .50 ON THE CUPOLA", 0, "The commander's heavy gun"], ["m2s", "M2 · ACAV SHIELD", 900, "Steel plates round the cupola"],
      ["mk19", "MK 19 · ACAV SHIELD", 1600, "40 mm grenades, bursting where they land"]]],
    ["armour", "ARMOUR", [["std", "ALUMINIUM HULL", 0, "Stops rifle rounds"], ["plates", "APPLIQUÉ ARMOUR", 1200, "Steel tiles on the sides and glacis · slower"]]],
    ["slat", "CAGE", [["none", "NONE", 0, ""], ["slat", "SLAT CAGE", 900, "Half the RPGs go off short"]]],
    ["smoke", "SMOKE", [["none", "NONE", 0, ""], ["smoke", "SMOKE DISCHARGERS", 400, "A screen the first time she's badly hit"]]],
    ["rack", "STOWAGE", [["none", "NONE", 0, ""], ["rack", "JERRYCANS · ROOF BOXES", 150, "A little more before she's done"]]],
    ["paint", "PAINT", paints("olive")]], seats: 8, gunner: true, tracked: true },
};
for (const k in KIT) KIT[k].base = Object.fromEntries(KIT[k].slots.map(([s, , ps]) => [s, ps[0][0]]));
export const part = (k, slot, id) => { const s = KIT[k] && KIT[k].slots.find(x => x[0] === slot); const p = s && s[2].find(x => x[0] === id); return p ? { id: p[0], name: p[1], price: p[2], says: p[3] } : null; };
// a fit, its gaps filled from what she came with, anything unknown put back
export function full(k, fit = {}) { const o = { ...KIT[k].base }; for (const s in o) if (fit[s] && part(k, s, fit[s])) o[s] = fit[s]; return o; }

// the Kit_ nodes a fit shows (every other Kit_ node is hidden), and the muzzle its gun fires from
export function nodes(k, f) {
  const on = new Set(), g = f.gun;
  if (g && g !== "none") on.add("Kit_Pintle");
  if (g === "m2" || g === "m2s") on.add("Kit_M2"); if (g === "pkm") on.add("Kit_PKM"); if (g === "mk19") on.add("Kit_Mk19");
  if (g === "m2s" || g === "mk19") { on.add("Kit_Shield"); on.add("Kit_Mantlet"); }
  if (f.armour === "plates" || f.armour === "heavy") on.add("Kit_Plates"); if (f.armour === "heavy") on.add("Kit_Heavy");
  if (f.slat === "slat") on.add("Kit_Slat"); if (f.bumper === "guard") on.add("Kit_Bumper"); if (f.smoke === "smoke") on.add("Kit_Smoke"); if (f.rack === "rack") on.add("Kit_Rack");
  return { on, muzzle: g === "mk19" ? "Muzzle_Mk19" : g === "pkm" ? "Muzzle_PKM" : "Muzzle" };
}

// what she is in battle
const BASE = {
  jeep: { hp: 200, rifle: 0.04, rpg: 110, road: 28, field: 19 },
  pickup: { hp: 150, rifle: 0.07, rpg: 160, road: 32, field: 22 },
  m113: { hp: 320, rifle: 0.006, rpg: 80, road: 18, field: 14 },
};
export const GUNS = {
  none: null, pkm: { name: "PKM", dmg: 42, gap: 0.085, spread: 0.012, snd: "pkm" }, m2: { name: "M2 .50 CAL", dmg: 95, gap: 0.11, spread: 0.01, snd: "m2" },
  m2s: { name: "M2 .50 CAL", dmg: 95, gap: 0.11, spread: 0.01, snd: "m2" }, mk19: { name: "MK 19 40 MM", dmg: 0, gap: 0.33, spread: 0.012, he: true, snd: "mk19" },
};
export function stats(k, fit) {
  const f = full(k, fit), b = BASE[k], s = { hp: b.hp, rifle: b.rifle, rpg: b.rpg, slat: 0, speed: 1, ram: 1, smoke: f.smoke === "smoke", gun: GUNS[f.gun] || null, cover: 0 };
  if (f.armour === "plates") { s.hp += k === "m113" ? 80 : k === "pickup" ? 50 : 60; s.rifle *= k === "pickup" ? 0.45 : 0.6; s.rpg -= 25; s.speed *= 0.95; }
  if (f.armour === "heavy") { s.hp += 130; s.rifle *= 0.4; s.rpg -= 40; s.speed *= 0.88; }
  if (f.slat === "slat") { s.slat = 0.5; s.speed *= 0.97; }
  if (f.bumper === "guard") s.ram = 0.35;
  if (f.rack === "rack") s.hp += 20;
  if (f.gun === "m2s" || f.gun === "mk19") s.cover = 0.65;
  s.road = b.road * s.speed; s.field = b.field * s.speed; s.kmh = Math.round(s.road * 3.6);
  return s;
}
