// PEACEKEEPER — the nation you fight for, and its front. Each nation has its own career (money, guns, squad, kit and
// its own war), kept apart from the others': what you earn fighting for Ukraine stays with Ukraine.
//   NATION        the one chosen (localStorage "peacekeeper.nation", or ?nation= in a test), "ua" when none is
//   nk(key)       a save's key for this nation: Ukraine's keys are the ones the game always had
//   FRONT         the chosen nation's front: its map, towns, sectors, who holds what, and the enemy
// The fronts are fought against the AI, alone or co-op. The enemy on the new fronts is named in the briefings, but
// wears no flag or emblem; only nations are played.
export const NATIONS = {
  ua: { name: "UKRAINE", front: "east", army: "ARMED FORCES OF UKRAINE", flag: "ua", camo: "marpat", cover: null, helmet: "fast" },
  il: { name: "ISRAEL", front: "levant", army: "ISRAEL DEFENSE FORCES", flag: "il", camo: "idf", cover: 0x6c6a4c, helmet: "fast" },
  ye: { name: "YEMEN", front: "yemen", army: "YEMENI GOVERNMENT FORCES", flag: "ye", camo: "woodland", cover: 0x4e5236, helmet: "ach" },
  sa: { name: "SAUDI ARABIA", front: "yemen", army: "ROYAL SAUDI LAND FORCES", flag: "sa", camo: "desert", cover: 0xa89470, helmet: "fast" },
};
// the guns each nation's armoury sells (the rest of the world's stay off its shelves); null: every gun
export const ARMOURY = {
  ua: null,
  il: { p: ["m4", "mp133", "svd", "rpg7", "akm"], s: ["glock", "pistol", "deagle"] },
  ye: { p: ["akm", "ak12", "svd", "mosin", "rpg7", "g3", "saiga"], s: ["makarov", "pistol", "glock"] },
  sa: { p: ["g3", "m4", "mp133", "svd", "rpg7", "l85"], s: ["glock", "pistol", "deagle"] },
};
// the enemy's soldiers on each front: their cloth, what's on their heads (a wrap: a scarf or balaclava, no helmet),
// their rig, and the guns they carry
export const FRONTS = {
  east: { name: "EASTERN FRONT", ours: "UKRAINE", theirs: "RUSSIA", global: true, geo: "../data/world.js", points: "data/points.json", proj: "data/proj-world.json",
    enemy: { name: "RUSSIAN FORCES", flag: "ru", looks: [{ camo: "flecktarn", cover: 0x4a5240 }], gun: "akm", sniper: "svd" } },
  levant: { name: "GAZA & LEBANON", ours: "ISRAEL", theirs: "HAMAS & HEZBOLLAH", lat: 32, near: 0.12, geo: "../data/world.js", points: "data/points-levant.json", proj: "data/proj-world.json",
    enemy: { name: "MILITANTS", flag: null, looks: [{ camo: "olive", wrap: 0x1b1c1e, vest: "rig" }, { camo: "woodland", wrap: 0x3d4130, vest: "rig" }, { camo: "olive", wrap: "shemagh_bw", vest: "rig" }, { camo: "woodland", cover: 0x3f4430, vest: "rig" }], gun: "akm", sniper: "svd" } },
  yemen: { name: "YEMEN", ours: "THE COALITION", theirs: "THE HOUTHIS", lat: 15, near: 1.0, geo: "../data/world.js", points: "data/points-yemen.json", proj: "data/proj-world.json",
    enemy: { name: "HOUTHI FIGHTERS", flag: null, looks: [{ camo: "olive", wrap: "shemagh_rw", vest: "rig" }, { camo: "khaki", wrap: 0x6e6448, vest: "rig" }, { camo: "woodland", wrap: "shemagh_rw", vest: "rig" }, { camo: "khaki", wrap: 0x2a2b2c, vest: "rig" }], gun: "akm", sniper: "mosin" } },
};
const Q = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
const KEY = "peacekeeper.nation";
export const NATION = (() => { const q = Q.get("nation"); if (q && NATIONS[q]) return q; try { const v = localStorage.getItem(KEY); if (v && NATIONS[v]) return v; } catch {} return "ua"; })();
export const ME = NATIONS[NATION];
// (a battle is on the front its sector is on, whoever joins it: a co-op guest of another nation fights the host's enemy)
const SECTORS_OF = {
  levant: ["gaza_north", "gaza_city", "gaza_central", "khan_younis", "rafah", "leb_west", "leb_central", "leb_east", "tyre", "nabatieh", "sidon", "beirut", "bekaa", "negev", "coast", "galilee"],
  yemen: ["marib", "jawf", "shabwa", "taiz", "west_coast", "dhale", "border", "saada", "sanaa", "hodeidah", "hadramawt"],
};
const sectorFront = s => { if (!s) return null; for (const f in SECTORS_OF) if (SECTORS_OF[f].includes(s)) return f; return "east"; };
export const FRONT_ID = sectorFront(Q.get("sector")) || ME.front, FRONT = FRONTS[FRONT_ID];
export const nk = key => NATION === "ua" ? key : key + "." + NATION;
// (has this nation been played yet: its career saved)
export const played = n => { try { return !!localStorage.getItem(n === "ua" ? "peacekeeper.profile" : "peacekeeper.profile." + n); } catch { return false; } };
export function setNation(n) { if (!NATIONS[n]) return; try { localStorage.setItem(KEY, n); } catch {} const u = new URL(location.href); u.searchParams.delete("nation"); location.href = u.toString(); }
