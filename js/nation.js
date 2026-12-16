// PEACEKEEPER — the nation you fight for, and its front. Each nation has its own career (money, guns, squad, kit and
// its own war), kept apart from the others': what you earn fighting for Ukraine stays with Ukraine.
//   NATION        the one chosen (localStorage "peacekeeper.nation", or ?nation= in a test), "ua" when none is
//   nk(key)       a save's key for this nation: Ukraine's keys are the ones the game always had
//   FRONT         the chosen nation's front: its map, towns, sectors, who holds what, and the enemy
// The fronts are fought against the AI, alone or co-op. The enemy on the new fronts is named in the briefings, but
// wears no flag or emblem; only nations are played.
export const NATIONS = {
  ua: { name: "UKRAINE", front: "east", army: "ARMED FORCES OF UKRAINE", flag: "ua", camo: "marpat", cover: null, helmet: "fast" },
  ye: { name: "YEMEN", front: "yemen", army: "YEMENI GOVERNMENT FORCES", flag: "ye", camo: "woodland", cover: 0x4e5236, helmet: "ach" },
  sa: { name: "SAUDI ARABIA", front: "yemen", army: "ROYAL SAUDI LAND FORCES", flag: "sa", camo: "desert", cover: 0xa89470, helmet: "fast" },
};
// the guns each nation's armoury sells (the rest of the world's stay off its shelves); null: every gun
export const ARMOURY = {
  ua: null,
  ye: { p: ["akm", "ak12", "svd", "mosin", "rpg7", "g3", "saiga"], s: ["makarov", "pistol", "glock"] },
  sa: { p: ["g3", "m4", "mp133", "svd", "rpg7", "l85"], s: ["glock", "pistol", "deagle"] },
};
// the enemy's soldiers on each front: their cloth, what's on their heads (a wrap: a scarf or balaclava, no helmet),
// their rig, and the guns they carry
export const FRONTS = {
  east: { name: "EASTERN FRONT", ours: "UKRAINE", theirs: "RUSSIA", global: true, geo: "../data/world.js", points: "data/points.json", proj: "data/proj-world.json",
    enemy: { name: "RUSSIAN FORCES", flag: "ru", looks: [{ camo: "emr", helmet: "6b47" }, { camo: "emr", helmet: "6b47", wrap: 0x1c1d1b }, { camo: "emr", helmet: "6b47" }], gun: "akm", sniper: "svd" } },
  yemen: { name: "YEMEN", ours: "THE COALITION", theirs: "THE HOUTHIS", global: true, lat: 15, near: 1.0, geo: "../data/world.js", points: "data/points-yemen.json", proj: "data/proj-world.json",
    enemy: { name: "HOUTHI FIGHTERS", flag: null, looks: [{ camo: "olive", wrap: "shemagh_rw", vest: "rig" }, { camo: "khaki", wrap: 0x6e6448, vest: "rig" }, { camo: "woodland", wrap: "shemagh_rw", vest: "rig" }, { camo: "khaki", wrap: 0x2a2b2c, vest: "rig" }], gun: "akm", sniper: "mosin" } },
};
const Q = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
const KEY = "peacekeeper.nation";
export const NATION = (() => { const q = Q.get("nation"); if (q && NATIONS[q]) return q; try { const v = localStorage.getItem(KEY); if (v && NATIONS[v]) return v; } catch {} return "ua"; })();
export const ME = NATIONS[NATION];
// (a battle is on the front its sector is on, whoever joins it: a co-op guest of another nation fights the host's enemy)
const SECTORS_OF = {
  yemen: ["marib", "jawf", "shabwa", "taiz", "west_coast", "dhale", "border", "saada", "sanaa", "hodeidah", "hadramawt"],
};
const sectorFront = s => { if (!s) return null; for (const f in SECTORS_OF) if (SECTORS_OF[f].includes(s)) return f; return "east"; };
export const FRONT_ID = sectorFront(Q.get("sector")) || ME.front, FRONT = FRONTS[FRONT_ID];
export const nk = key => NATION === "ua" ? key : key + "." + NATION;
// (has this nation been played yet: its career saved)
export const played = n => { try { return !!localStorage.getItem(n === "ua" ? "peacekeeper.profile" : "peacekeeper.profile." + n); } catch { return false; } };
export function setNation(n) { if (!NATIONS[n]) return; try { localStorage.setItem(KEY, n); } catch {} const u = new URL(location.href); u.searchParams.delete("nation"); location.href = u.toString(); }
