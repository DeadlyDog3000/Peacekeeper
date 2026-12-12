// PEACEKEEPER — each front its own battlefield, as the War Map describes it. The same kind of fight everywhere (a
// village astride a road, taken from the south), but the land, the season's light, the woods and what the war has
// left on the ground are the front's own:
//   hills       how rolling the land is (1 the Kharkiv fields)       tint / dry / mud   the ground's colour and state
//   fog, sun    the air and the light                                trees              the mix, how many, and woods
//   ruin        how many houses are shelled                           craters            shell holes in the fields
//   river       a river across the north (its z), and the shore flooded or not
//   slag        the spoil heaps of the mines                          teeth              rows of dragon's teeth
//   trench      a trench line of sandbags across the fields           mines              minefield signs
//   dense       more houses (a town's edge)
//   motor       what the base's motor pool has: a tank on the lot, a helicopter on the pad (F at their posts)
export const THEATRES = {
  kharkiv: { motor: { tank: true, heli: true }, village: "NOVOSELIVKA", seed: 7, hills: 1, tint: [1, 1, 1], dry: 0.45, mud: 0.8, fog: [0xa3a9ac, 0.0029], sun: [0xfff1de, 2.1], sky: 0.72,
    trees: { belt: [["birch", 3], ["oak", 2], ["pine", 2]], k: 1, woods: 0 }, ruin: 0.15, craters: 6 },
  kupiansk: { motor: { tank: true }, village: "PISCHANE", seed: 19, hills: 0.7, tint: [1.04, 0.98, 0.86], dry: 0.75, mud: 0.5, fog: [0xb4a690, 0.0034], sun: [0xffd2a4, 1.7], sky: 0.62,
    trees: { belt: [["birch", 2], ["oak", 1]], k: 0.7, woods: 0 }, ruin: 0.2, craters: 10, river: { z: 128, flood: false } },
  lyman: { motor: { heli: true }, village: "TORSKE", seed: 31, hills: 1.25, tint: [0.92, 0.96, 0.9], dry: 0.25, mud: 1.0, fog: [0x8f9a96, 0.0042], sun: [0xe9ecef, 1.6], sky: 0.6,
    trees: { belt: [["pine", 4], ["spruce", 2], ["birch", 1]], k: 1.3, woods: 0.55, burnt: true }, ruin: 0.3, craters: 14, trench: 78 },
  bakhmut: { motor: { tank: true }, village: "IVANIVSKE", seed: 43, hills: 1.1, tint: [1.0, 0.94, 0.86], dry: 0.3, mud: 1.4, fog: [0xa79f92, 0.0046], sun: [0xffe6c8, 1.8], sky: 0.62,
    trees: { belt: [["oak", 2], ["birch", 1]], k: 0.45, woods: 0, burnt: true }, ruin: 0.75, craters: 34 },
  pokrovsk: { motor: { tank: true, heli: true }, village: "SELYDOVE", seed: 57, hills: 0.85, tint: [1.06, 1.0, 0.84], dry: 0.85, mud: 0.45, fog: [0xb9b2a2, 0.0031], sun: [0xfff0d6, 2.3], sky: 0.8,
    trees: { belt: [["oak", 1], ["birch", 2]], k: 0.6, woods: 0 }, ruin: 0.35, craters: 18, slag: [[150, 95, 34, 30], [-165, 120, 26, 22]] },
  vuhledar: { motor: { tank: true }, village: "PAVLIVKA", seed: 71, hills: 1.6, tint: [1.08, 1.0, 0.82], dry: 0.95, mud: 0.3, fog: [0xc2baa6, 0.0026], sun: [0xfff3dc, 2.4], sky: 0.85,
    trees: { belt: [["oak", 1]], k: 0.3, woods: 0 }, ruin: 0.3, craters: 22, mines: true },
  zaporizhzhia: { motor: { tank: true, heli: true }, village: "ROBOTYNE", seed: 89, hills: 0.6, tint: [1.05, 1.0, 0.85], dry: 0.7, mud: 0.6, fog: [0xb0ab9c, 0.003], sun: [0xfff0d8, 2.2], sky: 0.78,
    trees: { belt: [["oak", 2], ["birch", 2]], k: 0.8, woods: 0 }, ruin: 0.3, craters: 16, teeth: 92, trench: 72, mines: true },
  dnipro: { motor: { heli: true }, village: "KRYNKY", seed: 101, hills: 0.35, tint: [0.95, 1.0, 0.92], dry: 0.2, mud: 1.2, fog: [0x96a2a6, 0.005], sun: [0xdfe6ee, 1.5], sky: 0.58,
    trees: { belt: [["birch", 3], ["oak", 1]], k: 1.1, woods: 0.25 }, ruin: 0.45, craters: 20, river: { z: 96, flood: true } },
  kherson: { motor: { heli: true }, village: "ANTONIVKA", seed: 113, hills: 0.4, tint: [1.0, 0.98, 0.92], dry: 0.4, mud: 0.8, fog: [0xa4aaae, 0.0036], sun: [0xfff0e0, 1.9], sky: 0.7,
    trees: { belt: [["oak", 2], ["birch", 2]], k: 0.8, woods: 0 }, ruin: 0.4, craters: 12, river: { z: 118, flood: false }, dense: true },
};
// the rest of the front, and the ground beyond it the enemy holds: each like its neighbour, its own village and seed
Object.assign(THEATRES, {
  sumy: { ...THEATRES.kharkiv, village: "YUNAKIVKA", seed: 131 },
  luhansk: { ...THEATRES.kupiansk, motor: { tank: true, heli: true }, village: "BILOHORIVKA", seed: 139, ruin: 0.55, craters: 26 },
  donetsk: { ...THEATRES.bakhmut, motor: { tank: true, heli: true }, village: "PISKY", seed: 149, ruin: 0.7 },
  mariupol: { ...THEATRES.zaporizhzhia, village: "SARTANA", seed: 157, ruin: 0.6, dense: true },
  melitopol: { ...THEATRES.zaporizhzhia, village: "VASYLIVKA", seed: 163 },
  crimea: { ...THEATRES.kherson, village: "CHONHAR", seed: 173, river: null, dense: false },
});
const Q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
export const THEATRE_ID = THEATRES[Q.get("sector")] ? Q.get("sector") : "kharkiv";
// (a battle for a town of the war is fought in that town: its name on the village)
const BASE_TH = Q.get("point") && Q.get("name") ? { ...THEATRES[THEATRE_ID], village: Q.get("name").toUpperCase() } : THEATRES[THEATRE_ID];
// what kind of ground the fight is on: a village on its road, a farm, open fields with tree lines and trenches, a hamlet.
// A town of the war is always the same place (its layout and its seed from its name); a free battle is any of them.
// (?lay= and ?seed= say it outright: a co-op guest is sent to the host's)
export const LAYOUTS = ["village", "farm", "fields", "hamlet"];
const hash = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pk = Q.get("point");
const lay = LAYOUTS.includes(Q.get("lay")) ? Q.get("lay") : pk ? LAYOUTS[hash(pk + ":lay") % LAYOUTS.length] : LAYOUTS[Math.floor(Math.random() * LAYOUTS.length)];
const seed = Q.get("seed") ? (+Q.get("seed") | 0) : pk ? BASE_TH.seed + hash(pk) % 997 : BASE_TH.seed + Math.floor(Math.random() * 997);
export const TH = { ...BASE_TH, layout: lay, seed };
