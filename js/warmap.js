// PEACEKEEPER — the War Map: Europe's east as a tactical display. Ukraine and its allies in blue, Russia and Belarus in
// red, the alliance's eastern flank in slate; the towns of the front (js/war.js), each held by one side, and the line
// burning where their ground meets — moved the moment a town changes hands. A town under attack rings; one calling for
// reinforcements, or being fought for, goes gray.
import { POINTS, NB, action } from "./war.js";
import { FRONT, FRONT_ID, NATION } from "./nation.js";
// (the chosen nation's front: its countries, towns and grid, nation.js)
const { COUNTRIES, TOWNS, GRATICULE, MAP_W, MAP_H } = await import(FRONT.geo);

const NS = "http://www.w3.org/2000/svg";
let P = null;
export async function loadProjection() { P = await (await fetch(FRONT.proj)).json(); }
export function px(lon, lat) {
  const l = lon * Math.PI / 180 - P.L0, p = lat * Math.PI / 180;
  const k = Math.sqrt(2 / (1 + Math.sin(P.P0) * Math.sin(p) + Math.cos(P.P0) * Math.cos(p) * Math.cos(l)));
  const x = k * Math.cos(p) * Math.sin(l), y = -k * (Math.cos(P.P0) * Math.sin(p) - Math.sin(P.P0) * Math.cos(p) * Math.cos(l));
  return [P.ox + (x - P.x0) * P.s, P.oy + (y - P.y0) * P.s];
}

const SIDE = {
  Ukraine: "allied", Russia: "hostile", Belarus: "hostile",
  Poland: "alliance", Lithuania: "alliance", Latvia: "alliance", Estonia: "alliance", Romania: "alliance", Slovakia: "alliance",
  Hungary: "alliance", Finland: "alliance", Czechia: "alliance", Bulgaria: "alliance", Germany: "alliance", Sweden: "alliance", Norway: "alliance",
  Denmark: "alliance", Netherlands: "alliance", Belgium: "alliance", France: "alliance", "United Kingdom": "alliance", Italy: "alliance",
  Greece: "alliance", Turkey: "alliance", Croatia: "alliance", Slovenia: "alliance", Albania: "alliance", Montenegro: "alliance", Macedonia: "alliance",
  "N. Macedonia": "alliance", "North Macedonia": "alliance", Portugal: "alliance", Spain: "alliance", Luxembourg: "alliance", Iceland: "alliance",
  Moldova: "neutral", Georgia: "neutral",
};
const EAST_SECTORS = [
  { id: "sumy", name: "SUMY", at: [34.9, 50.95], hold: 76, text: "The northern border. Glide bombs and raids across the line from Kursk; the villages along it emptied." },
  { id: "kharkiv", name: "KHARKIV", at: [36.6, 50.15], hold: 72, text: "The city holds. Drones overhead day and night; the border villages change hands by the week." },
  { id: "kupiansk", name: "KUPIANSK", at: [37.7, 49.72], hold: 54, text: "The river crossings at Oskil. Armour moves at night across the open fields." },
  { id: "lyman", name: "LYMAN", at: [38.0, 49.05], hold: 48, text: "Pine forest and ponds. Trench lines run through the burned woods north of the Siversky Donets." },
  { id: "bakhmut", name: "BAKHMUT", at: [38.15, 48.62], hold: 31, text: "The ruins west of the city. Every house a strongpoint, every road under the guns." },
  { id: "pokrovsk", name: "POKROVSK", at: [37.4, 48.2], hold: 39, text: "The rail hub. Mines, slag heaps and the steppe beyond; the hottest sector on the front." },
  { id: "vuhledar", name: "VUHLEDAR", at: [37.0, 47.8], hold: 44, text: "High ground over the open steppe; minefields thick enough to stop a column." },
  { id: "zaporizhzhia", name: "ZAPORIZHZHIA", at: [35.8, 47.5], hold: 58, text: "Dragon's teeth and three lines of trenches across the farmland south of the city." },
  { id: "dnipro", name: "DNIPRO RIVER", at: [33.6, 47.0], hold: 63, text: "The river is the line. Boats, islands, the flooded shore at night." },
  { id: "kherson", name: "KHERSON", at: [32.6, 46.62], hold: 66, text: "The city on the right bank, shelled from the left. Snipers across the water." },
  // (beyond the line: the ground the enemy holds, opened as the front beside it is pushed past 65)
  { id: "luhansk", name: "LUHANSK", at: [39.1, 48.95], hold: 10, deep: ["kupiansk", "lyman"], text: "Occupied since 2014. Fortified towns on the Donets, and every road watched." },
  { id: "donetsk", name: "DONETSK", at: [37.95, 47.95], hold: 8, deep: ["bakhmut", "pokrovsk"], text: "The city and its mining towns, ten years of trenches round them. The heaviest defences on the front." },
  { id: "mariupol", name: "MARIUPOL", at: [37.55, 47.15], hold: 6, deep: ["vuhledar"], text: "The ruined port on the Azov. The road along the coast to Crimea runs through it." },
  { id: "melitopol", name: "MELITOPOL", at: [35.4, 46.85], hold: 9, deep: ["zaporizhzhia"], text: "The land bridge to Crimea: rail yards, depots and the open steppe to the sea." },
  { id: "crimea", name: "CRIMEA", at: [34.1, 45.35], hold: 4, deep: ["kherson", "dnipro"], text: "The isthmus at Chonhar, and the peninsula beyond. The last of it." },
];
// the newer fronts: their sectors, and how their map is drawn. lands: the countries the ground is coloured over (each
// patch the side of the town nearest it, within reach degrees); G the grid; the labels, rivers and the views
const MAPS = {
  levant: { lands: ["Israel", "Gaza", "Lebanon"], field: ["Israel", "Gaza", "Lebanon"], taken: ["Gaza", "Lebanon"], reach: 0.2, G: { lon0: 34.15, lat0: 29.45, d: 0.008, nx: 320, ny: 660 },
    rivers: [[2, [[35.85, 33.72], [35.72, 33.55], [35.62, 33.43], [35.56, 33.34], [35.46, 33.32], [35.34, 33.33], [35.24, 33.34]]], [2, [[35.63, 33.25], [35.62, 33.05], [35.6, 32.88], [35.57, 32.72], [35.56, 32.4], [35.53, 32.0], [35.55, 31.76]]]],
    major: ["jabalia", "rimal", "khan_younis", "rafah", "tyre", "nabatieh", "bint_jbeil", "sidon", "beirut", "baalbek", "tel_aviv", "haifa", "beersheba", "kiryat_shmona", "sderot"],
    big: [37.45, 32.6, 430], mini: [35.4, 32.6, 200] },
  yemen: { lands: ["Yemen", "Saudi Arabia"], field: ["Yemen"], taken: ["Yemen"], reach: 1.3, G: { lon0: 41.6, lat0: 12.0, d: 0.03, nx: 388, ny: 250 },
    rivers: [], major: ["sanaa", "marib", "aden", "taiz", "hodeidah", "saada", "najran", "jizan", "ibb", "mukalla", "abha"], big: [47.0, 15.5, 380], mini: [46.0, 15.5, 260] },
};
// the nations on the one map, each in its colour (your own drawn the brighter), their enemies in red
const NATION_LAND = { Ukraine: "n-ua", Israel: "n-il", Yemen: "n-ye", "Saudi Arabia": "n-sa", Russia: "foe", Belarus: "foe", Gaza: "foe", Lebanon: "foe" };
const MINE = { ua: ["Ukraine"], il: ["Israel"], ye: ["Yemen"], sa: ["Saudi Arabia"] }[NATION] || [];
// (the Middle East's names, small: the fronts there are looked at close)
const FINE_NAMES = [["ISRAEL", 34.9, 30.6], ["GAZA", 34.1, 31.45], ["LEBANON", 35.95, 34.05], ["SYRIA", 37.4, 33.6], ["JORDAN", 36.6, 31.0], ["EGYPT", 32.4, 29.6], ["WEST BANK", 35.27, 32.0],
  ["YEMEN", 47.8, 15.0], ["SAUDI ARABIA", 45.6, 20.5], ["OMAN", 54.6, 19.0], ["ERITREA", 38.6, 15.8], ["DJIBOUTI", 42.4, 11.3], ["IRAQ", 43.5, 32.8],
  ["RED SEA", 39.6, 19.5, "sea"], ["GULF OF ADEN", 47.6, 12.6, "sea"], ["MEDITERRANEAN SEA", 31.0, 33.6, "sea"], ["ARABIAN SEA", 55.0, 14.5, "sea"]];
const MAP = MAPS[FRONT_ID] || null;
// the newer fronts' sectors: as the east's, the deep ones opened as the line beside them is pushed past 65
const FRONT_SECTORS = {
  levant: [
    { id: "gaza_north", name: "NORTHERN GAZA", at: [34.52, 31.55], hold: 22, text: "Beit Hanoun, Beit Lahia and the Jabalia camp: dense concrete blocks, tunnel shafts under the rubble." },
    { id: "gaza_city", name: "GAZA CITY", at: [34.46, 31.51], hold: 14, text: "The city's districts block by block: high-rises, narrow streets, every floor a firing position." },
    { id: "gaza_central", name: "CENTRAL CAMPS", at: [34.39, 31.43], hold: 18, text: "Nuseirat, Bureij and Maghazi: crowded camps of flat-roofed houses between the orchards." },
    { id: "khan_younis", name: "KHAN YOUNIS", at: [34.32, 31.34], hold: 16, text: "The south's biggest town, and the farmland to its east: greenhouses, sand and low walls." },
    { id: "rafah", name: "RAFAH", at: [34.25, 31.28], hold: 20, text: "The border with Egypt: the corridor along it, and the tunnels under it." },
    { id: "leb_west", name: "WESTERN SECTOR", at: [35.23, 33.1], hold: 30, text: "The coast road at Naqoura and the hills above it: limestone ridges, olive groves and bunkers in the scrub." },
    { id: "leb_central", name: "CENTRAL SECTOR", at: [35.44, 33.1], hold: 26, text: "Bint Jbeil and Maroun al-Ras on their hilltops: stone villages, terraces and anti-tank teams on every ridge." },
    { id: "leb_east", name: "EASTERN SECTOR", at: [35.56, 33.26], hold: 28, text: "The Khiam plain and the villages along the border fence, overlooked from the Marjayoun heights." },
    { id: "tyre", name: "TYRE", at: [35.24, 33.25], hold: 6, deep: ["leb_west", "leb_central"], text: "The coast city and the orchards round it: launch sites hidden in the groves." },
    { id: "nabatieh", name: "NABATIEH", at: [35.49, 33.37], hold: 6, deep: ["leb_east", "leb_central"], text: "The market town north of the Litani: depots and command posts in the hills." },
    { id: "sidon", name: "SIDON & JEZZINE", at: [35.45, 33.6], hold: 4, text: "The coast city and the mountain road above it: orchards, old stone towns and the pine-covered ridges." },
    { id: "beirut", name: "BEIRUT", at: [35.52, 33.83], hold: 3, text: "The capital's southern suburbs: tower blocks shoulder to shoulder, and the hills behind." },
    { id: "bekaa", name: "THE BEKAA", at: [36.0, 33.9], hold: 4, text: "The high valley between the mountain ranges: farms, depots and the roads to the border." },
    { id: "negev", name: "THE NEGEV", at: [34.7, 31.4], hold: 96, text: "The towns of the south: open farmland, dunes and the desert beyond Beersheba." },
    { id: "coast", name: "THE COAST", at: [34.8, 32.0], hold: 98, text: "The coastal plain: cities, highways and orange groves between the dunes and the hills." },
    { id: "galilee", name: "THE GALILEE", at: [35.3, 32.85], hold: 94, text: "The north: hill towns, forests and the valleys down to the Sea of Galilee." },
  ],
  yemen: [
    { id: "marib", name: "MARIB", at: [45.2, 15.3], hold: 52, text: "The oil city in the desert, held through years of attack: trenches across the sand and the dams' valley." },
    { id: "jawf", name: "AL-JAWF", at: [44.8, 16.1], hold: 24, text: "Open desert and dry wadis north of Marib: technicals racing across the flats." },
    { id: "shabwa", name: "SHABWA & BAYDA", at: [45.9, 14.3], hold: 46, text: "The mountain passes between the highlands and the eastern desert." },
    { id: "taiz", name: "TAIZ", at: [43.95, 13.5], hold: 40, text: "The city under siege in its valley: the front runs through its streets, the hills above it fortified." },
    { id: "west_coast", name: "WEST COAST", at: [43.3, 14.0], hold: 44, text: "The Tihama plain along the Red Sea: palm groves, sand and the coast road north to Hodeidah." },
    { id: "dhale", name: "AL-DHALE", at: [44.72, 13.65], hold: 58, text: "The mountain road from Aden to the highlands: terraced slopes and stone villages on the crests." },
    { id: "border", name: "SAUDI BORDER", at: [43.7, 17.1], hold: 50, text: "The mountains along the border: raids across it, and the coalition's posts in the passes." },
    { id: "saada", name: "SAADA", at: [43.75, 16.6], hold: 4, deep: ["border", "jawf"], text: "The movement's heartland in the northern highlands: mud-brick towers and caves in the rock." },
    { id: "sanaa", name: "SANAA", at: [44.2, 15.0], hold: 4, deep: ["marib", "dhale", "taiz"], text: "The capital in its high valley, and the highland towns round it." },
    { id: "hadramawt", name: "HADRAMAWT", at: [48.6, 15.4], hold: 90, text: "The great wadi and the coast: mud-brick tower towns, oil fields and the long desert roads east." },
    { id: "hodeidah", name: "HODEIDAH", at: [43.05, 14.9], hold: 5, deep: ["west_coast"], text: "The port on the Red Sea, its harbour and the farms of the plain behind it." },
  ],
};
export const SECTORS = FRONT_SECTORS[FRONT_ID] || EAST_SECTORS;
// (the sectors: what each kind of ground is like, for the towns in it)
export const sectorOf = id => SECTORS.find(s => s.id === id) || SECTORS[FRONT_ID === "east" ? 1 : 0];

// ---- the ground each side holds: every patch of it belongs to the town nearest it (within a hundred km or so); the
// line runs where one side's patches meet the other's, smoothed
const G = MAP ? MAP.G : { lon0: 30.0, lat0: 44.2, d: 0.04, nx: 275, ny: 200 };
const COS = Math.cos((FRONT.lat || 48) * Math.PI / 180);
let NEAR = null;
function nearest() {
  if (NEAR) return NEAR;
  NEAR = new Int16Array(G.nx * G.ny).fill(-1);
  // (the newer fronts: every patch of the lands fought over goes to the town nearest it within reach; the rest is no one's)
  // (the lands fought over, MAP.field, all of them; the neighbours' only within reach of a town)
  if (MAP) { const ctx = document.createElement("canvas").getContext("2d"), P2 = n => COUNTRIES.filter(c => c.name === n).map(c => new Path2D(c.d));
    const field = MAP.field.flatMap(P2), rest = MAP.lands.filter(n => !MAP.field.includes(n)).flatMap(P2);
    for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const lon = G.lon0 + (i + 0.5) * G.d, lat = G.lat0 + (j + 0.5) * G.d, [x, y] = px(lon, lat);
      const all = field.some(p => ctx.isPointInPath(p, x, y)); if (!all && !rest.some(p => ctx.isPointInPath(p, x, y))) continue; let b = -1, bd = all ? 99 : MAP.reach;
      for (let k = 0; k < POINTS.length; k++) { const d = Math.hypot((POINTS[k].at[0] - lon) * COS, POINTS[k].at[1] - lat); if (d < bd) { bd = d; b = k; } }
      NEAR[j * G.nx + i] = b; }
    return NEAR; }
  // (ground outside Ukraine is Russia's, unless the town nearest it is one of the towns over the border — Sudzha)
  const ctx = document.createElement("canvas").getContext("2d"), ukr = new Path2D(COUNTRIES.find(c => c.name === "Ukraine").d);
  const inUkr = (lon, lat) => ctx.isPointInPath(ukr, ...px(lon, lat));
  const pIn = POINTS.map(p => inUkr(...p.at));
  // (how far each cell is from Ukraine, in degrees of latitude: a chamfer pass each way over the grid)
  const U = new Float32Array(G.nx * G.ny), hx = G.d * COS, hy = G.d, hd = Math.hypot(hx, hy);
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) U[j * G.nx + i] = inUkr(G.lon0 + (i + 0.5) * G.d, G.lat0 + (j + 0.5) * G.d) ? 0 : 1e9;
  const relax = (c, n, w) => { if (U[n] + w < U[c]) U[c] = U[n] + w; };
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const c = j * G.nx + i;
    if (i > 0) relax(c, c - 1, hx); if (j > 0) { relax(c, c - G.nx, hy); if (i > 0) relax(c, c - G.nx - 1, hd); if (i + 1 < G.nx) relax(c, c - G.nx + 1, hd); } }
  for (let j = G.ny - 1; j >= 0; j--) for (let i = G.nx - 1; i >= 0; i--) { const c = j * G.nx + i;
    if (i + 1 < G.nx) relax(c, c + 1, hx); if (j + 1 < G.ny) { relax(c, c + G.nx, hy); if (i + 1 < G.nx) relax(c, c + G.nx + 1, hd); if (i > 0) relax(c, c + G.nx - 1, hd); } }
  const cellOf = ([lon, lat]) => Math.max(0, Math.min(G.ny - 1, Math.floor((lat - G.lat0) / G.d))) * G.nx + Math.max(0, Math.min(G.nx - 1, Math.floor((lon - G.lon0) / G.d)));
  const pU = POINTS.map(p => U[cellOf(p.at)]);
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const lon = G.lon0 + (i + 0.5) * G.d, lat = G.lat0 + (j + 0.5) * G.d, c = j * G.nx + i; let b = -1, bd = 1.0;
    for (let k = 0; k < POINTS.length; k++) { const d = Math.hypot((POINTS[k].at[0] - lon) * COS, POINTS[k].at[1] - lat); if (d < bd) { bd = d; b = k; } }
    // (a town over the border holds the ground just round it, not half a province — and the ground between it and the
    //  border, so no strip of the other side is left behind it)
    const holds = b >= 0 && !pIn[b] && (bd < 0.26 || (U[c] < pU[b] && bd < pU[b] + 0.06));
    NEAR[c] = b >= 0 && !pIn[b] ? (holds ? b : -2) : b >= 0 && !inUkr(lon, lat) ? -2 : b;
  }
  return NEAR;
}
// (a scrap of ground with no town of its own in it — left behind when the towns around it changed hands — goes to
// the side all round it, so the map never shows slivers and islands that nobody holds)
const HAS = (() => { let m = null; return () => m || (m = (() => { const N = nearest(), t = new Uint8Array(N.length);
  POINTS.forEach((p, k) => { const i = Math.floor((p.at[0] - G.lon0) / G.d), j = Math.floor((p.at[1] - G.lat0) / G.d); if (i >= 0 && j >= 0 && i < G.nx && j < G.ny) t[j * G.nx + i] = 1; }); return t; })()); })();
export let TIDIED = 0;
function tidy(side) {
  const T = HAS(), seen = new Int32Array(side.length).fill(-1), q = new Int32Array(side.length); TIDIED = 0;
  for (let s0 = 0; s0 < side.length; s0++) { const v = side[s0]; if (!v || seen[s0] >= 0) continue;
    let h = 0, t = 0, town = false; const nbr = { 1: 0, 2: 0 }; q[t++] = s0; seen[s0] = s0;
    while (h < t) { const c = q[h++]; if (T[c]) town = true; const i = c % G.nx, j = (c - i) / G.nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= G.nx || b >= G.ny) continue;
        const n = b * G.nx + a, w = side[n]; if (w === v) { if (seen[n] < 0) { seen[n] = s0; q[t++] = n; } } else if (w) nbr[w]++; } }
    // (Russia's own ground beyond the border has no towns of ours to lose; it stays)
    if (!town && nbr[3 - v] > 0 && t < 4000) { for (let k = 0; k < t; k++) side[q[k]] = 3 - v; TIDIED += t; } }
}
export function ground(S) {
  const N = nearest(), side = new Int8Array(G.nx * G.ny);   // 0 none, 1 ours, 2 theirs
  for (let c = 0; c < N.length; c++) if (N[c] >= 0) side[c] = S.own[POINTS[N[c]].id] === "ru" ? 2 : 1; else if (N[c] === -2) side[c] = 2;
  tidy(side);
  // the fill, a rectangle for each run of a row
  const runs = { 1: [], 2: [] };
  for (let j = 0; j < G.ny; j++) { let i = 0; while (i < G.nx) { const v = side[j * G.nx + i]; let e = i + 1; while (e < G.nx && side[j * G.nx + e] === v) e++; if (v) runs[v].push([i, e, j]); i = e; } }
  const ll = (i, j) => [G.lon0 + i * G.d, G.lat0 + j * G.d];
  // (each row a hair deeper than its cell, so no seam shows between rows where the map's projection tilts them)
  const fill = v => runs[v].map(([a, b, j]) => path([ll(a, j - 0.2), ll(b, j - 0.2), ll(b, j + 1.2), ll(a, j + 1.2)]) + "Z").join("");
  // the line: every edge between a patch of ours and one of theirs, joined end to end, then rounded off
  const segs = [];
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const v = side[j * G.nx + i]; if (!v) continue;
    if (i + 1 < G.nx) { const w = side[j * G.nx + i + 1]; if (w && w !== v) segs.push([[i + 1, j], [i + 1, j + 1]]); }
    if (j + 1 < G.ny) { const w = side[(j + 1) * G.nx + i]; if (w && w !== v) segs.push([[i, j + 1], [i + 1, j + 1]]); } }
  const at = new Map(), key = p => p[0] + "," + p[1];
  segs.forEach((s, n) => { for (const p of s) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(n); } });
  const used = new Uint8Array(segs.length), lines = [];
  const walk = (n, from) => { const out = [from]; let cur = n, p = from;
    for (;;) { used[cur] = 1; const s = segs[cur], q = key(s[0]) === key(p) ? s[1] : s[0]; out.push(q); p = q;
      const nx = (at.get(key(q)) || []).find(m => !used[m]); if (nx === undefined) return out; cur = nx; } };
  // (from the loose ends first, so each line is whole)
  for (const [k, list] of at) if (list.length === 1 && !used[list[0]]) { const [a, b] = k.split(",").map(Number); lines.push(walk(list[0], [a, b])); }
  segs.forEach((s, n) => { if (!used[n]) lines.push(walk(n, s[0])); });
  const smooth = pts => { let P = pts; for (let r = 0; r < 4; r++) { const Q = [P[0]]; for (let k = 0; k < P.length - 1; k++) { const [a, b] = [P[k], P[k + 1]]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } Q.push(P[P.length - 1]); P = Q; } return P; };
  const front = lines.filter(l => l.length > 3).map(l => smooth(l.map(([i, j]) => ll(i, j))));
  return { ours: fill(1), theirs: fill(2), front: front.map(path).join(""), km: front.reduce((n, l) => n + km(l), 0) };
}
const km = l => { let n = 0; for (let i = 1; i < l.length; i++) { const r = Math.PI / 180, [a, b] = [l[i - 1], l[i]]; n += 6371 * Math.hypot((b[0] - a[0]) * r * Math.cos(a[1] * r), (b[1] - a[1]) * r); } return n; };
// the rivers, [width, points lon/lat] from source to mouth: the Dnipro and its reservoirs, the Siverskyi Donets, the
// Oskil, the Don, the Desna, the Southern Buh, the Dniester
const RIVERS = [
  [3, [[30.25, 52.6], [30.45, 51.5], [30.52, 50.45], [31.35, 49.95], [32.06, 49.44], [33.42, 49.07], [34.3, 48.75], [35.05, 48.46], [35.14, 47.84], [34.85, 47.6], [34.4, 47.55], [33.75, 47.25], [33.36, 46.75], [32.6, 46.62], [31.9, 46.58]]],
  [2, [[36.6, 50.6], [36.75, 50.05], [36.7, 49.84], [37.0, 49.55], [37.28, 49.21], [37.6, 49.05], [37.85, 48.98], [38.1, 48.87], [38.43, 48.92], [38.9, 48.75], [39.3, 48.62], [39.75, 48.45], [40.27, 48.32], [40.6, 47.95], [40.85, 47.6]]],
  [2, [[37.85, 51.1], [37.75, 50.5], [37.65, 50.05], [37.6, 49.7], [37.45, 49.4], [37.28, 49.21]]],
  [3, [[38.4, 53.6], [39.2, 51.7], [39.6, 50.9], [40.2, 50.2], [41.3, 49.9], [42.4, 49.4], [43.0, 48.6], [42.2, 47.7], [40.9, 47.55], [39.7, 47.23], [39.3, 47.1]]],
  [2, [[33.0, 53.9], [33.45, 52.9], [33.0, 52.0], [32.0, 51.5], [31.3, 51.55], [30.55, 50.6]]],
  [2, [[27.2, 49.65], [28.4, 49.2], [29.6, 48.7], [30.6, 48.0], [31.0, 47.4], [31.5, 47.0], [31.95, 46.7]]],
  [2, [[24.0, 49.3], [25.5, 48.9], [26.9, 48.45], [28.0, 48.05], [29.0, 47.4], [29.6, 46.85], [30.3, 46.3]]],
];
if (MAP) RIVERS.splice(0, RIVERS.length, ...MAP.rivers);
const smoothPath = pts => { let P = pts; for (let r = 0; r < 3; r++) { const Q = [P[0]]; for (let k = 0; k < P.length - 1; k++) { const [a, b] = [P[k], P[k + 1]];
  Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } Q.push(P[P.length - 1]); P = Q; } return path(P); };
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const path = pts => pts.map(([lon, lat], i) => (i ? "L" : "M") + px(lon, lat).map(v => v.toFixed(1)).join(",")).join("");

// ---- the other fronts, on the same map: each as its war last stood (the global war for the east, as the server last sent
// it; a nation's own war from its save), or as it starts if it was never fought. Read only: their held and occupied
// ground hatched in the side's colours, and the line between, under everything else
const OTHERS = {
  east: { points: "data/points.json", clip: ["Ukraine"], lat: 48, G: { lon0: 22, lat0: 44.2, d: 0.05, nx: 372, ny: 168 }, colour: "ua",
    state: () => { try { const w = JSON.parse(localStorage.getItem("peacekeeper.war") || "null"); if (w && w.points) return w.points; } catch {} return own("peacekeeper.solowar"); } },
  levant: { points: "data/points-levant.json", clip: ["Israel", "Gaza", "Lebanon"], lat: 32, G: MAPS.levant.G, colour: "il", state: () => own("peacekeeper.solowar.il") },
  yemen: { points: "data/points-yemen.json", clip: ["Yemen"], lat: 15, G: MAPS.yemen.G, colour: "ye",
    state: () => { const a = solo("peacekeeper.solowar.ye"), b = solo("peacekeeper.solowar.sa"); return ((a && b ? (a.last > b.last ? a : b) : a || b) || {}).own; } },
};
const solo = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const own = k => (solo(k) || {}).own;
const HATCH = { ua: ["rgba(45,115,215,.34)", "rgba(140,205,255,.45)"], il: ["rgba(40,160,180,.34)", "rgba(120,225,235,.45)"], ye: ["rgba(190,140,40,.34)", "rgba(240,200,110,.45)"], sa: ["rgba(40,150,90,.34)", "rgba(120,220,150,.45)"] };
// (one front's ground: every cell of its grid to the town nearest it, the side of that town; the fill a run of cells to
// a row, the line every edge between the sides, rounded off)
function frontGround(O, P, own) {
  const { G: g } = O, cos = Math.cos(O.lat * Math.PI / 180), side = new Int8Array(g.nx * g.ny);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const lon = g.lon0 + (i + 0.5) * g.d, lat = g.lat0 + (j + 0.5) * g.d; let b = -1, bd = 1e9;
    for (let k = 0; k < P.length; k++) { const d = (P[k][2] - lon) * (P[k][2] - lon) * cos * cos + (P[k][3] - lat) * (P[k][3] - lat); if (d < bd) { bd = d; b = k; } }
    side[j * g.nx + i] = (own[P[b][0]] || P[b][4]) === "ru" ? 2 : 1; }
  const ll = (i, j) => [g.lon0 + i * g.d, g.lat0 + j * g.d], runs = { 1: [], 2: [] };
  for (let j = 0; j < g.ny; j++) { let i = 0; while (i < g.nx) { const v = side[j * g.nx + i]; let e = i + 1; while (e < g.nx && side[j * g.nx + e] === v) e++; runs[v].push([i, e, j]); i = e; } }
  const fill = v => runs[v].map(([a, b, j]) => path([ll(a, j - 0.2), ll(b, j - 0.2), ll(b, j + 1.2), ll(a, j + 1.2)]) + "Z").join("");
  const segs = [];
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const v = side[j * g.nx + i];
    if (i + 1 < g.nx && side[j * g.nx + i + 1] !== v) segs.push([[i + 1, j], [i + 1, j + 1]]); if (j + 1 < g.ny && side[(j + 1) * g.nx + i] !== v) segs.push([[i, j + 1], [i + 1, j + 1]]); }
  const at = new Map(), key = p => p[0] + "," + p[1]; segs.forEach((sg, n) => { for (const p of sg) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(n); } });
  const used = new Uint8Array(segs.length), lines = [];
  const walk = (n, from) => { const out = [from]; let cur = n, p = from; for (;;) { used[cur] = 1; const sg = segs[cur], q = key(sg[0]) === key(p) ? sg[1] : sg[0]; out.push(q); p = q;
    const nx = (at.get(key(q)) || []).find(m => !used[m]); if (nx === undefined) return out; cur = nx; } };
  for (const [k, list] of at) if (list.length === 1 && !used[list[0]]) lines.push(walk(list[0], k.split(",").map(Number)));
  segs.forEach((sg, n) => { if (!used[n]) lines.push(walk(n, sg[0])); });
  const smooth = pts => { let Pp = pts; for (let rr = 0; rr < 3; rr++) { const Q = [Pp[0]]; for (let k = 0; k < Pp.length - 1; k++) { const [a, b] = [Pp[k], Pp[k + 1]]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } Q.push(Pp[Pp.length - 1]); Pp = Q; } return Pp; };
  return { ours: fill(1), theirs: fill(2), front: lines.filter(l => l.length > 3).map(l => path(smooth(l.map(([i, j]) => ll(i, j))))).join("") };
}
const OTHER_GROUND = {};   // (each worked out once a page: a few hundred milliseconds for the largest)
async function otherFronts() {
  for (const id in OTHERS) if (id !== FRONT_ID && !OTHER_GROUND[id]) { const O = OTHERS[id];
    try { const P = await (await fetch(O.points)).json(); OTHER_GROUND[id] = frontGround(O, P, O.state() || {}); } catch { OTHER_GROUND[id] = null; } }
  return OTHER_GROUND;
}

// build one map; `big` adds the towns' names, the units and the pan and zoom
export function buildMap(host, { big = false, onHover, onPick } = {}) {
  const svg = el("svg", { viewBox: `0 0 ${MAP_W} ${MAP_H}`, preserveAspectRatio: "xMidYMid slice" }, host);
  const defs = el("defs", {}, svg);
  const hatch = el("pattern", { id: "hatch", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { width: 7, height: 7, fill: "rgba(150,34,24,.42)" }, hatch); el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "rgba(255,110,80,.32)", "stroke-width": 1.2 }, hatch);
  // (the ground's hatching and the line drawn only over the lands fought for: Ukraine and Russia, or the newer front's)
  const landsOf = names => names.map(n => COUNTRIES.find(c => c.name === n)).filter(Boolean).map(c => c.d).join("");
  const ukr = { d: MAP ? landsOf(MAP.lands) : COUNTRIES.find(c => c.name === "Ukraine").d };
  const cp = el("clipPath", { id: "ukrClip" + (big ? "B" : "S") }, defs); el("path", { d: ukr.d }, cp);
  const glowF = el("filter", { id: "soft", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs); el("feGaussianBlur", { stdDeviation: 18 }, glowF);

  const world = el("g", {}, svg);
  el("rect", { class: "sea", x: -2000, y: -2000, width: MAP_W + 4000, height: MAP_H + 4000 }, world);
  for (const d of GRATICULE) el("path", { class: "grat", d }, world);
  // (the coasts: the water a shade lighter just off them, as a chart shades its shallows)
  const coast = el("g", { class: "coast" }, world); for (const c of COUNTRIES) { el("path", { class: "c2", d: c.d }, coast); el("path", { class: "c1", d: c.d }, coast); }
  for (const c of COUNTRIES) el("path", { class: ["land", !MAP && SIDE[c.name], NATION_LAND[c.name], MINE.includes(c.name) && "mine"].filter(Boolean).join(" "), d: c.d, "data-name": c.name }, world);
  // (the rivers the war is fought along)
  const rv = el("g", { class: "rivers", "clip-path": `url(#ukrClip${big ? "B" : "S"})` }, world);   // (only over Ukraine: run on across Russia and the sea they read as borders)
  for (const [w, pts] of RIVERS) el("path", { d: smoothPath(pts), class: "river w" + w }, rv);
  // the ground: theirs hatched red over Ukraine, ours hatched blue over Russia; the glow of the fighting along the line
  const rus = MAP ? { d: landsOf(MAP.taken) } : COUNTRIES.find(c => c.name === "Russia"), cr = el("clipPath", { id: "rusClip" + (big ? "B" : "S") }, defs); el("path", { d: rus.d }, cr);
  const land = el("clipPath", { id: "landClip" + (big ? "B" : "S") }, defs); el("path", { d: ukr.d }, land); el("path", { d: rus.d }, land);
  const hatchB = el("pattern", { id: "hatchB", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  // (our ground hatched in our nation's colour)
  const [hf, hl] = { il: ["rgba(40,160,180,.42)", "rgba(120,225,235,.35)"], ye: ["rgba(190,140,40,.42)", "rgba(240,200,110,.35)"], sa: ["rgba(40,150,90,.42)", "rgba(120,220,150,.35)"] }[NATION] || ["rgba(40,90,170,.42)", "rgba(130,180,255,.35)"];
  el("rect", { width: 7, height: 7, fill: hf }, hatchB); el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: hl, "stroke-width": 1.2 }, hatchB);
  // (the enemy's ground, for the line's teeth: drawn only on their side of it, as a front line is on a staff map)
  const tc = el("clipPath", { id: "theirsClip" + (big ? "B" : "S") }, defs), tcp = el("path", {}, tc);
  const L = {
    theirs: el("path", { class: "occupied", "clip-path": `url(#ukrClip${big ? "B" : "S"})` }, world),
    ours: el("path", { class: "liberated", "clip-path": `url(#rusClip${big ? "B" : "S"})` }, world),
    glow: el("path", { stroke: "#ff3a10", "stroke-width": 18, fill: "none", opacity: 0.22, filter: "url(#soft)", "clip-path": `url(#landClip${big ? "B" : "S"})` }, world),
    teeth: el("path", { class: "teeth", "clip-path": `url(#theirsClip${big ? "B" : "S"})` }, world),
    front: el("path", { class: "front", "clip-path": `url(#landClip${big ? "B" : "S"})` }, world),
    dash: el("path", { class: "front dash", "clip-path": `url(#landClip${big ? "B" : "S"})` }, world),
  };

  // the other fronts, as their wars last stood (filled in once worked out)
  const otherG = el("g", { class: "others" }, world), PATS = [hatch, hatchB];
  otherFronts().then(OG => { for (const id in OG) { const o = OG[id]; if (!o) continue; const O = OTHERS[id], sfx = id + (big ? "B" : "S");
    const cp = el("clipPath", { id: "oc" + sfx }, defs); el("path", { d: landsOf(O.clip) }, cp);
    const pt = el("pattern", { id: "oh" + sfx, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs); PATS.push(pt);
    el("rect", { width: 7, height: 7, fill: HATCH[O.colour][0] }, pt); el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: HATCH[O.colour][1], "stroke-width": 1.1 }, pt);
    el("path", { d: o.ours, fill: `url(#oh${sfx})`, "clip-path": `url(#oc${sfx})`, "pointer-events": "none" }, otherG);
    el("path", { d: o.theirs, class: "occupied", "clip-path": `url(#oc${sfx})` }, otherG);
    el("path", { d: o.front, class: "front other", "clip-path": `url(#oc${sfx})` }, otherG); }
    rescale(); });

  // countries' names
  const NAMES = [["UKRAINE", 31.2, 49.3], ["RUSSIA", 43.5, 55.2, "big"], ["BELARUS", 27.9, 53.4], ["POLAND", 19.4, 52.1], ["ROMANIA", 24.8, 45.9],
    ["LITHUANIA", 23.9, 55.35], ["LATVIA", 25.4, 56.85], ["ESTONIA", 25.6, 58.7], ["FINLAND", 26.5, 63.5], ["HUNGARY", 19.4, 47.1], ["SLOVAKIA", 19.6, 48.7],
    ["GERMANY", 10.4, 51.0], ["MOLDOVA", 28.6, 47.4], ["TURKEY", 33.5, 39.4], ["BULGARIA", 25.3, 42.7], ["SWEDEN", 15.5, 62.5], ["BLACK SEA", 34.0, 43.2]];
  for (const [n, lon, lat, cls] of NAMES) { const [x, y] = px(lon, lat); const t = el("text", { class: "cname " + (cls || ""), x, y }, world); t.textContent = n; if (n === "BLACK SEA") t.style.fill = "rgba(120,160,210,.3)"; }
  for (const [n, lon, lat, cls] of FINE_NAMES) { const [x, y] = px(lon, lat); const t = el("text", { class: "cname fine " + (cls || ""), x, y }, world); t.textContent = n; }

  // towns
  const CAPS = new Set(["Jerusalem", "Beirut", "Amman", "Damascus", "Djibouti", "Cairo", "Riyadh", "Ankara", "Baghdad", "Muscat", "Asmara", "Kyiv", "Moscow", "Warsaw", "Minsk", "Berlin", "Vilnius", "Riga", "Bucharest", "Chisinau", "Budapest", "Tallinn", "Helsinki"]);
  // (on the big map, the towns a sector already names are left to the sector)
  const towns = [];
  const show = big ? Object.keys(TOWNS) : MAP ? ["Jerusalem", "Beirut", "Amman", "Damascus", "Cairo", "Riyadh", "Djibouti", "Al Mukalla", "Tel Aviv", "Haifa"] : ["Kyiv", "Moscow", "Warsaw", "Minsk", "Kharkiv", "Odesa", "Dnipro"];
  for (const n of show) {
    if (big && POINTS.some(p => p.name === n.toUpperCase())) continue;   // (a town of the front labels itself)
    const [x, y] = TOWNS[n], g = el("g", { class: "town" + (CAPS.has(n) ? " cap" : ""), "data-at": `translate(${x},${y})`, transform: `translate(${x},${y})` }, world); towns.push(g);
    el("circle", { cx: 0, cy: 0, r: CAPS.has(n) ? 4.5 : 2.6 }, g);
    const t = el("text", { x: 7, y: 4.5 }, g); t.textContent = n.toUpperCase();
  }

  // the towns of the front: ours blue, theirs red, gray where they're being fought for; a ring where the enemy attacks
  // (the names: the cities' always, a town's when it's fought for, the rest when zoomed in or pointed at)
  const MAJOR = MAP ? new Set(MAP.major) : new Set(["kharkiv", "sumy", "kupiansk", "kramatorsk", "bakhmut", "pokrovsk", "zaporizhzhia", "dnipro", "kherson", "mykolaiv", "donetsk", "luhansk", "mariupol", "melitopol", "sevastopol", "simferopol"]);
  const marks = el("g", {}, world), nodes = {}; let picked = null, last = null, K = 1, hov = null;
  svg.addEventListener("pointerleave", () => { if (hov) { hov = null; onHover && onHover(null); } });
  // (zoomed in, the towns stay the same size on screen)
  const rescale = () => { for (const g of marks.children) g.setAttribute("transform", g.dataset.at + ` scale(${K.toFixed(3)})`);
    const k = Math.min(1, Math.pow(view.w / 560, 1.4)); for (const g of towns) g.setAttribute("transform", g.dataset.at + ` scale(${k.toFixed(3)})`);
    for (const h of PATS) h.setAttribute("patternTransform", `rotate(45) scale(${k.toFixed(3)})`); declutter(); };
  // (names never over each other or over another town's mark: the picked town's first, then the fights, the cities,
  //  the rest; each tries the right of its mark, then the left, and if both are taken waits to be pointed at)
  let dcl = 0;
  const declutter = () => { if (!big) return; cancelAnimationFrame(dcl); dcl = requestAnimationFrame(() => {
    const G = [...marks.children], pad = 2, kept = [];
    const hit = (a, b) => a.left < b.right + pad && a.right + pad > b.left && a.top < b.bottom + pad && a.bottom + pad > b.top;
    const box = ts => { let R = null; for (const t of ts) { const q = t.getBoundingClientRect(); if (!q.width) continue; R = R ? { left: Math.min(R.left, q.left), right: Math.max(R.right, q.right), top: Math.min(R.top, q.top), bottom: Math.max(R.bottom, q.bottom) } : { left: q.left, right: q.right, top: q.top, bottom: q.bottom }; } return R; };
    const dots = G.map(g => { const d = g.querySelector(".dot"); return d ? d.getBoundingClientRect() : null; });
    const pr = g => g.classList.contains("on") ? 4 : g.classList.contains("op") ? 3 : +(g.dataset.pr || 0);
    const order = G.map((g, i) => i).sort((a, b) => pr(G[b]) - pr(G[a]));
    for (const i of order) { const g = G[i], ts = [...g.querySelectorAll("text")];
      for (const t of ts) { t.classList.remove("hid"); t.setAttribute("x", 7); t.removeAttribute("text-anchor"); }
      const free = R => R && !kept.some(k => hit(R, k)) && !dots.some((d, j) => j !== i && d && hit(R, d));
      let R = box(ts); if (!R) continue;
      if (!free(R)) { for (const t of ts) { t.setAttribute("x", -7); t.setAttribute("text-anchor", "end"); } R = box(ts);
        if (!free(R)) { for (const t of ts) { t.classList.add("hid"); t.setAttribute("x", 7); t.removeAttribute("text-anchor"); } continue; } }
      kept.push(R); } }); };
  function update(S, now = Date.now()) {
    last = S; const gd = ground(S);
    L.theirs.setAttribute("d", gd.theirs); L.ours.setAttribute("d", gd.ours);
    for (const k of ["glow", "front", "dash", "teeth"]) L[k].setAttribute("d", gd.front); tcp.setAttribute("d", gd.theirs);
    marks.textContent = "";
    for (const p of POINTS) {
      const [x, y] = px(...p.at), op = S.ops[p.id], a = action(S, p.id), line = NB[p.id].some(n => S.own[n] !== S.own[p.id]);
      if (!line && !op && !MAJOR.has(p.id)) continue;   // (only the towns on the line, and the cities behind it)
      const g = el("g", { class: "pt " + (op && op.phase === "open" ? "grey" : S.own[p.id]) + (op ? " op " + op.kind + " " + op.phase : "") + (a ? " act" : "") + (picked === p.id ? " on" : ""), "data-at": `translate(${x.toFixed(1)},${y.toFixed(1)})`, transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${K.toFixed(3)})`, "data-pr": MAJOR.has(p.id) ? 2 : line ? 1 : 0 }, marks);
      if (op && op.kind === "assault") el("circle", { class: "ping attack", r: big ? 14 : 20 }, g);
      el("circle", { class: "hit", r: big ? 11 : 16 }, g);
      // (marked as a staff map marks them: ours a frame, theirs a diamond, one being fought for a ring in turning sights;
      //  a city bigger, with a pip at its heart; each with a glow of its side's colour under it)
      const side = op && op.phase === "open" ? "grey" : S.own[p.id], big1 = MAJOR.has(p.id), r = big ? (big1 ? 4.8 : line ? 4.2 : 3) : 6;
      el("circle", { class: "halo", r: r * 2.2 }, g);
      if (side === "ua") el("path", { class: "dot", d: `M${-r * 1.05},${-r * 0.78}h${r * 2.1}v${r * 1.56}h${-r * 2.1}z` }, g);
      else if (side === "ru") el("path", { class: "dot", d: `M0,${-r * 1.25}L${r * 1.25},0L0,${r * 1.25}L${-r * 1.25},0z` }, g);
      else { el("circle", { class: "dot", r }, g); const t = el("g", { class: "ticks" }, g); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), sn = Math.sin(a); el("line", { x1: c * r * 1.45, y1: sn * r * 1.45, x2: c * r * 2.2, y2: sn * r * 2.2 }, t); } }
      if (big1) el("circle", { class: "pip", r: r * 0.36 }, g);
      if (big) { const t = el("text", { x: 7, y: 3.5, class: MAJOR.has(p.id) || op ? "" : "minor" }, g); t.textContent = p.name;
        if (op) { const left = Math.max(0, Math.round((op.end - now) / 1000)), c = el("text", { class: "clock", x: 7, y: 13 }, g);
          c.textContent = (op.kind === "assault" ? (op.phase === "hold" ? "HOLDING " : "HELP NEEDED ") : "UNDER ATTACK ") + `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
          // (the global war: how many are fighting there, of the places in its rooms)
          if (op.slots) { const n = el("text", { class: "crowd" + (op.players ? " in" : ""), x: 7, y: 23 }, g); n.textContent = `${op.players}/${op.slots} FIGHTING`; } } }
      g.addEventListener("pointerenter", () => { hov = p.id; onHover && onHover(p); });
      g.addEventListener("pointerleave", () => { hov = null; onHover && onHover(null); });
      g.addEventListener("click", e => { e.stopPropagation(); picked = p.id; for (const n of marks.children) n.classList.toggle("on", n === g); declutter(); onPick && onPick(p); });
      nodes[p.id] = g;
    }
    // (the marks are drawn again every second: the one pointed at is gone before the pointer leaves it, and its line
    //  stayed up. Let go of it unless the pointer's still on its new mark)
    if (hov && !(nodes[hov] && nodes[hov].isConnected && nodes[hov].matches(":hover"))) { hov = null; onHover && onHover(null); }
    declutter();
    return gd;
  }

  // the view: the eastern front framed; the big map pans and zooms
  const [cx, cy] = big ? px(34.8, 48.6) : px(33.5, 49.0);
  // (the big map opens on the front, left of the town card)
  const [fx, fy] = px(37.4, 48.1);
  let view = big ? { x: fx - 300, y: fy - 200, w: 700, h: 390 } : { x: cx - 330, y: cy - 330, w: 660, h: 640 };
  if (MAP) { const [lo, la, w] = big ? MAP.big : MAP.mini, [mx, my] = px(lo, la), h = big ? w * 0.56 : w * 0.97; view = { x: mx - w / 2, y: my - h / 2, w, h }; }
  // (the view kept on the map: what shows on screen — more than the viewBox one way, as it's sliced to fill — never runs
  // past the edge of the land drawn, where the coast and the borders stop in a straight line)
  const setView = () => {
    if (big && svg.clientWidth) { const sc = Math.max(svg.clientWidth / view.w, svg.clientHeight / view.h), vw = svg.clientWidth / sc, vh = svg.clientHeight / sc;
      if (vw > MAP_W || vh > MAP_H) { const f = Math.min(MAP_W / vw, MAP_H / vh); view.w *= f; view.h *= f; return setView(); }
      const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
      const nx = Math.max(vw / 2, Math.min(MAP_W - vw / 2, cx)), ny = Math.max(vh / 2, Math.min(MAP_H - vh / 2, cy)); view.x += nx - cx; view.y += ny - cy; }
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`); K = Math.max(0.07, Math.min(1, view.w / 1000)); svg.classList.toggle("zin", view.w < 560); svg.classList.toggle("zin2", view.w < 300); rescale(); };
  setView();
  if (big) {
    let drag = null;
    // (the pointer held only once it moves, so a click still reaches the sector under it)
    svg.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, id: e.pointerId, held: false }; });
    svg.addEventListener("pointermove", e => { if (!drag) return; if (!drag.held) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; drag.held = true; svg.setPointerCapture(drag.id); } const k = view.w / svg.clientWidth * Math.max(1, (svg.clientWidth / svg.clientHeight) / (view.w / view.h)); view.x = drag.vx - (e.clientX - drag.x) * k; view.y = drag.vy - (e.clientY - drag.y) * k; setView(); });
    svg.addEventListener("pointerup", () => { drag = null; });
    svg.addEventListener("wheel", e => {
      e.preventDefault(); const f = Math.exp(e.deltaY * 0.0015), r = svg.getBoundingClientRect();
      const nw = Math.max(MAP ? 24 : 70, Math.min(MAP_W * 1.2, view.w * f)), nh = nw * view.h / view.w;
      const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
      view.x += (view.w - nw) * mx; view.y += (view.h - nh) * my; view.w = nw; view.h = nh; setView();
    }, { passive: false });
  }
  return { svg, update, select: id => { picked = id; for (const k in nodes) nodes[k].classList.toggle("on", k === id); }, focus: id => { const p = POINTS.find(q => q.id === id); if (!p || !big) return; const [x, y] = px(...p.at); view.x = x - view.w / 2; view.y = y - view.h / 2; setView(); } };
}

