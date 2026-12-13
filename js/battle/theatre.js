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
// the Middle East's fronts (style: their houses, flat-roofed; see world.js): Gaza's sand and orchards, Lebanon's limestone
// hills and olive terraces, Israel's coastal plain and Negev; Yemen's highland terraces, its deserts and its Red Sea plain
const GAZA = { style: "levant", motor: { tank: true }, village: "GAZA", seed: 211, hills: 0.25, tint: [1.13, 1.03, 0.82], dry: 1.0, mud: 0.12, fog: [0xcabfa6, 0.0027], sun: [0xfff1d6, 2.5], sky: 0.86,
  trees: { belt: [["palm", 2], ["scrub", 2], ["oak", 1]], k: 0.6, woods: 0 }, ruin: 0.55, craters: 20, dense: true };
const LEBANON = { style: "levant", motor: { tank: true, heli: true }, village: "LEBANON", seed: 223, hills: 1.55, tint: [1.04, 1.0, 0.86], dry: 0.75, mud: 0.25, fog: [0xb9b8aa, 0.003], sun: [0xfff3de, 2.3], sky: 0.82,
  trees: { belt: [["oak", 3], ["scrub", 2], ["pine", 1]], k: 0.95, woods: 0.2 }, ruin: 0.35, craters: 12 };
const HIGHLANDS = { style: "yemen", motor: { tank: true }, village: "YEMEN", seed: 307, hills: 1.9, tint: [1.12, 0.98, 0.8], dry: 0.92, mud: 0.18, fog: [0xc4b49a, 0.0026], sun: [0xfff0d4, 2.5], sky: 0.86,
  trees: { belt: [["acacia", 2], ["scrub", 3]], k: 0.45, woods: 0 }, ruin: 0.35, craters: 12 };
const DESERT = { ...HIGHLANDS, motor: { tank: true, heli: true }, seed: 311, hills: 0.6, tint: [1.2, 1.03, 0.76], dry: 1.0, mud: 0.04, fog: [0xd6c6a4, 0.0024], sun: [0xfff4dc, 2.7], sky: 0.9,
  trees: { belt: [["acacia", 1], ["scrub", 2]], k: 0.25, woods: 0 }, ruin: 0.2, craters: 10 };
const TIHAMA = { ...DESERT, seed: 317, hills: 0.2, tint: [1.14, 1.04, 0.84], dry: 0.9, mud: 0.1, fog: [0xd2c8b0, 0.0032], trees: { belt: [["palm", 3], ["acacia", 1], ["scrub", 1]], k: 0.7, woods: 0 }, ruin: 0.3 };
Object.assign(THEATRES, {
  gaza_north: { ...GAZA, village: "BEIT LAHIA", seed: 211, ruin: 0.75, craters: 30 }, gaza_city: { ...GAZA, village: "GAZA CITY", seed: 217, ruin: 0.7 },
  gaza_central: { ...GAZA, village: "NUSEIRAT", seed: 227, ruin: 0.45 }, khan_younis: { ...GAZA, village: "KHAN YOUNIS", seed: 229, ruin: 0.55, dense: false },
  rafah: { ...GAZA, village: "RAFAH", seed: 233, ruin: 0.5, hills: 0.4 },
  leb_west: { ...LEBANON, village: "NAQOURA", seed: 239 }, leb_central: { ...LEBANON, village: "BINT JBEIL", seed: 241, ruin: 0.45, craters: 16 },
  leb_east: { ...LEBANON, village: "KHIAM", seed: 251, hills: 1.1, trees: { ...LEBANON.trees, k: 0.7 } }, tyre: { ...LEBANON, village: "TYRE", seed: 257, hills: 0.5, dense: true, trees: { belt: [["palm", 2], ["oak", 2]], k: 0.9, woods: 0 } },
  nabatieh: { ...LEBANON, village: "NABATIEH", seed: 263, dense: true }, sidon: { ...LEBANON, village: "SIDON", seed: 269, ruin: 0.2, dense: true },
  beirut: { ...LEBANON, village: "BEIRUT", seed: 271, hills: 0.7, ruin: 0.3, dense: true, trees: { belt: [["pine", 1], ["oak", 1]], k: 0.5, woods: 0 } },
  bekaa: { ...LEBANON, village: "BAALBEK", seed: 277, hills: 0.5, dry: 0.85, trees: { belt: [["oak", 2], ["scrub", 2]], k: 0.6, woods: 0 } },
  negev: { ...GAZA, village: "NETIVOT", seed: 281, ruin: 0.1, craters: 4, dense: false }, coast: { ...GAZA, motor: { tank: true, heli: true }, village: "ASHDOD", seed: 283, ruin: 0.05, craters: 2, trees: { belt: [["palm", 2], ["pine", 2], ["oak", 1]], k: 0.8, woods: 0 } },
  galilee: { ...LEBANON, village: "SAFED", seed: 293, ruin: 0.1, craters: 4 },
  marib: { ...DESERT, village: "MARIB", seed: 331, trench: 76 }, jawf: { ...DESERT, village: "AL-HAZM", seed: 337, dense: false, ruin: 0.25 },
  shabwa: { ...HIGHLANDS, village: "AL-BAYDA", seed: 347, hills: 1.4 }, taiz: { ...HIGHLANDS, village: "TAIZ", seed: 349, dense: true, ruin: 0.55, craters: 18 },
  west_coast: { ...TIHAMA, village: "AL-KHOKHA", seed: 353 }, hodeidah: { ...TIHAMA, village: "HODEIDAH", seed: 359, dense: true },
  dhale: { ...HIGHLANDS, village: "QATABAH", seed: 367, hills: 2.1 }, border: { ...HIGHLANDS, motor: { tank: true, heli: true }, village: "AL-BUQ", seed: 373, trench: 80 },
  saada: { ...HIGHLANDS, village: "SAADA", seed: 379, ruin: 0.45 }, sanaa: { ...HIGHLANDS, village: "SANAA", seed: 383, dense: true, ruin: 0.3 },
  hadramawt: { ...DESERT, village: "SAYUN", seed: 389, hills: 1.2 },
});
const Q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
export const THEATRE_ID = THEATRES[Q.get("sector")] ? Q.get("sector") : "kharkiv";
// (a battle for a town of the war is fought in that town: its name on the village)
// Every town of the war its own ground, as the place is: its rivers, its mines' spoil heaps, a plant or works walled
// into a compound, a city's streets, how badly it's been shelled, the woods round it, the lines dug across it. Over its
// front's land and light (above); anything not said here is the front's. lay: village (a road through it; dense, a city's
// edge), farm, fields (open ground, trenches), hamlet. compound: the walled machine-gun compound (only where it's said).
const SLAG = [[150, 95, 34, 30], [-165, 120, 26, 22]];
export const POINT_MAPS = {
  sumy: { lay: "village", dense: true, ruin: 0.2, craters: 4 },
  okhtyrka: { lay: "village", dense: true, ruin: 0.35 },
  krasnopillia: { lay: "hamlet", woods: 0.45, ruin: 0.25 },
  sudzha: { lay: "village", compound: true, ruin: 0.5, craters: 18 },                       // (the gas metering station)
  kharkiv: { lay: "village", dense: true, ruin: 0.3, craters: 8 },
  vovchansk: { lay: "village", ruin: 0.85, craters: 30, river: { z: 124, flood: false } },   // (the Vovcha)
  chuhuiv: { lay: "village", river: { z: 116, flood: false }, woods: 0.3 },                  // (the Donets)
  balakliia: { lay: "farm", compound: true, craters: 14 },                                   // (the arsenal)
  kupiansk: { lay: "village", dense: true, ruin: 0.6 },                                      // (the Oskil, the front's)
  izium: { lay: "village", hills: 1.5, river: { z: 110, flood: false }, ruin: 0.5 },
  borova: { lay: "fields", river: { z: 104, flood: true }, trench: 70 },                     // (the Oskil reservoir)
  svatove: { lay: "fields", river: null, trench: 80, mines: true },
  troitske: { lay: "hamlet", river: null },
  lyman: { lay: "village", woods: 0.7, ruin: 0.6 },
  sloviansk: { lay: "village", dense: true, hills: 1.4, ruin: 0.25, woods: 0.2 },
  kramatorsk: { lay: "village", dense: true, compound: true, ruin: 0.3 },                    // (the machine works)
  siversk: { lay: "hamlet", woods: 0.5, trench: 76, ruin: 0.6 },
  kreminna: { lay: "fields", woods: 0.85, trench: 70 },                                      // (the forest)
  sievierodonetsk: { lay: "village", dense: true, compound: true, ruin: 0.75, river: { z: 150, flood: false } },   // (Azot)
  lysychansk: { lay: "village", hills: 1.7, compound: true, ruin: 0.6 },                     // (the refinery)
  kostiantynivka: { lay: "village", dense: true, compound: true, ruin: 0.5 },
  chasiv_yar: { lay: "fields", hills: 1.4, ruin: 0.85, trench: 76 },
  bakhmut: { lay: "village", dense: true, ruin: 0.95, craters: 44 },
  horlivka: { lay: "village", dense: true, slag: SLAG, ruin: 0.5 },
  druzhkivka: { lay: "village", compound: true, ruin: 0.35 },
  pokrovsk: { lay: "village", dense: true, ruin: 0.6 },                                      // (the front's spoil heaps)
  myrnohrad: { lay: "village", ruin: 0.55 },
  dobropillia: { lay: "hamlet", ruin: 0.3 },
  avdiivka: { lay: "village", compound: true, ruin: 0.95, craters: 40, trench: 74 },        // (the coke plant)
  selydove: { lay: "farm", ruin: 0.5 },
  pavlohrad: { lay: "village", dense: true, slag: null, ruin: 0.1, craters: 4 },
  kurakhove: { lay: "village", compound: true, river: { z: 160, flood: true }, ruin: 0.7 }, // (the power station, its reservoir)
  vuhledar: { lay: "village", dense: true, hills: 1.8, ruin: 0.85 },
  velyka_novosilka: { lay: "hamlet", river: { z: 112, flood: false }, ruin: 0.6 },
  volnovakha: { lay: "village", ruin: 0.8 },
  huliaipole: { lay: "farm" },
  orikhiv: { lay: "village", ruin: 0.7 },
  zaporizhzhia: { lay: "village", dense: true, river: { z: 130, flood: false }, teeth: null, trench: null, mines: false, ruin: 0.15, craters: 6 },
  polohy: { lay: "farm" },
  tokmak: { lay: "fields" },
  vasylivka: { lay: "hamlet" },
  dnipro: { lay: "village", dense: true, ruin: 0.1, craters: 3, river: { z: 118, flood: false } },
  nikopol: { lay: "village", ruin: 0.4 },
  enerhodar: { lay: "village", dense: true, compound: true, river: { z: 160, flood: true } }, // (the power plant)
  kakhovka: { lay: "hamlet" },
  beryslav: { lay: "village", hills: 0.9 },
  kherson: { lay: "village", dense: true, ruin: 0.4 },
  mykolaiv: { lay: "village", dense: true, ruin: 0.2 },
  oleshky: { lay: "village", river: { z: 110, flood: true }, woods: 0.4 },
  hola_prystan: { lay: "hamlet", river: { z: 104, flood: true }, dense: false },
  skadovsk: { lay: "fields", river: null, dense: false },
  luhansk: { lay: "village", dense: true, ruin: 0.25 },
  alchevsk: { lay: "village", dense: true, compound: true, slag: SLAG, river: null },       // (the steel works)
  starobilsk: { lay: "farm" },
  donetsk: { lay: "village", dense: true, slag: SLAG, ruin: 0.45 },
  makiivka: { lay: "village", slag: SLAG, ruin: 0.4 },
  mariupol: { lay: "village", compound: true, ruin: 0.85 },                                 // (Azovstal)
  berdiansk: { lay: "village", teeth: null, trench: null, ruin: 0.2 },
  melitopol: { lay: "village", dense: true, ruin: 0.2 },
  henichesk: { lay: "hamlet", teeth: null },
  nova_kakhovka: { lay: "village", river: { z: 112, flood: true }, ruin: 0.6 },
  dzhankoi: { lay: "fields", compound: true },                                              // (the airfield)
  simferopol: { lay: "village", dense: true, hills: 1.3, ruin: 0.1, craters: 3 },
  sevastopol: { lay: "village", dense: true, hills: 1.6, compound: true, ruin: 0.15 },
};
const PM = Q.get("point") ? POINT_MAPS[Q.get("point")] : null;
const withPoint = (th, m) => { if (!m) return th; const { lay, woods, ...o } = m; const t = { ...th, ...o, compound: !!m.compound };
  if (woods !== undefined) t.trees = { ...th.trees, woods }; return t; };
const BASE_TH = Q.get("point") && Q.get("name") ? withPoint({ ...THEATRES[THEATRE_ID], village: Q.get("name").toUpperCase() }, PM) : THEATRES[THEATRE_ID];
// what kind of ground the fight is on: a village on its road, a farm, open fields with tree lines and trenches, a hamlet.
// A town of the war is always the same place (its layout and its seed from its name); a free battle is any of them.
// (?lay= and ?seed= say it outright: a co-op guest is sent to the host's)
export const LAYOUTS = ["village", "farm", "fields", "hamlet"];
const hash = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pk = Q.get("point");
const lay = LAYOUTS.includes(Q.get("lay")) ? Q.get("lay") : PM && PM.lay ? PM.lay : pk ? LAYOUTS[hash(pk + ":lay") % LAYOUTS.length] : LAYOUTS[Math.floor(Math.random() * LAYOUTS.length)];
const seed = Q.get("seed") ? (+Q.get("seed") | 0) : pk ? BASE_TH.seed + hash(pk) % 997 : BASE_TH.seed + Math.floor(Math.random() * 997);
export const TH = { ...BASE_TH, layout: lay, seed };
