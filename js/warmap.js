// PEACEKEEPER — the War Map: Europe's east as a tactical display. Ukraine and its allies in blue, Russia and Belarus in
// red, the alliance's eastern flank in slate; the front line burning down from Kharkiv to the Dnipro's mouth, the
// ground behind it hatched; the contested sectors along it to choose from.
import { COUNTRIES, TOWNS, GRATICULE, MAP_W, MAP_H } from "../data/europe.js";

const NS = "http://www.w3.org/2000/svg";
let P = null;
export async function loadProjection() { P = await (await fetch("data/proj.json")).json(); }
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
// the front, north to south (lon, lat)
const FRONT = [[37.9, 50.36], [37.55, 49.95], [37.65, 49.7], [37.95, 49.25], [37.85, 48.98], [38.05, 48.6], [37.85, 48.3], [37.55, 48.12],
  [37.25, 47.9], [36.6, 47.72], [36.0, 47.52], [35.6, 47.45], [35.1, 47.55], [34.5, 47.5], [33.9, 47.15], [33.37, 46.77], [32.85, 46.68], [32.4, 46.52], [31.95, 46.48]];
// the ground held beyond it: back east along the border, round Crimea and the Azov shore
const HELD = [...FRONT, [31.5, 46.1], [32.4, 45.3], [33.4, 44.3], [35.4, 44.5], [36.7, 45.3], [38.4, 46.8], [40.2, 47.2], [40.3, 48.6], [40.2, 49.6], [38.6, 50.1], [38.1, 50.45]];

export const SECTORS = [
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
// a sector can be fought in if it's on the line, or the line beside it has been pushed past 65
export const sectorOpen = s => !s.deep || s.deep.some(id => (SECTORS.find(o => o.id === id) || {}).hold >= 65);
// how hard the fighting is there, 1 to 5: the further the war has been pushed, the more armour and helicopters
export const intensity = s => Math.min(5, (s.deep ? 4 : 1 + Math.floor(s.hold / 30)) + (WAR_NOW.attacks && WAR_NOW.attacks[s.id] ? 1 : 0));
export const WAR_NOW = { attacks: {}, war: 1, history: [] };

// the war as the server has it (net.js): each sector's hold, and the line moved with it — a point of hold is about a
// kilometre and a half of ground, east where we've gained, west where we've lost, near each sector
const START = Object.fromEntries(SECTORS.map(s => [s.id, s.hold]));
export function applyWar(w) { if (!w || !w.sectors) return; for (const s of SECTORS) if (typeof w.sectors[s.id] === "number") s.hold = Math.round(w.sectors[s.id]);
  WAR_NOW.attacks = w.attacks || {}; WAR_NOW.war = w.war || 1; WAR_NOW.history = w.history || []; }
const live = pts => pts.map(([lon, lat]) => { let best = null, bd = 1e9; for (const s of SECTORS) { if (s.deep) continue; const d = Math.hypot(s.at[0] - lon, s.at[1] - lat); if (d < bd) { bd = d; best = s; } }
  const k = Math.max(0, 1 - bd / 1.2); return [lon + (best.hold - START[best.id]) * 0.02 * k, lat]; });
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const path = pts => pts.map(([lon, lat], i) => (i ? "L" : "M") + px(lon, lat).map(v => v.toFixed(1)).join(",")).join("");

// build one map; `big` adds the towns' names, the units and the pan and zoom
export function buildMap(host, { big = false, onHover, onPick } = {}) {
  const svg = el("svg", { viewBox: `0 0 ${MAP_W} ${MAP_H}`, preserveAspectRatio: "xMidYMid slice" }, host);
  const defs = el("defs", {}, svg);
  const hatch = el("pattern", { id: "hatch", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { width: 7, height: 7, fill: "rgba(150,30,20,.35)" }, hatch); el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "rgba(255,90,60,.55)", "stroke-width": 2 }, hatch);
  const ukr = COUNTRIES.find(c => c.name === "Ukraine");
  const cp = el("clipPath", { id: "ukrClip" + (big ? "B" : "S") }, defs); el("path", { d: ukr.d }, cp);
  const glowF = el("filter", { id: "soft", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs); el("feGaussianBlur", { stdDeviation: 18 }, glowF);

  const world = el("g", {}, svg);
  el("rect", { class: "sea", x: -2000, y: -2000, width: MAP_W + 4000, height: MAP_H + 4000 }, world);
  for (const d of GRATICULE) el("path", { class: "grat", d }, world);
  for (const c of COUNTRIES) el("path", { class: "land " + (SIDE[c.name] || ""), d: c.d, "data-name": c.name }, world);
  // the glow of the fighting under the front
  const LF = live(FRONT), LH = live(FRONT).concat(HELD.slice(FRONT.length));
  el("path", { d: path(LF), stroke: "#ff3a10", "stroke-width": 40, fill: "none", opacity: 0.35, filter: "url(#soft)" }, world);
  el("path", { class: "occupied", d: path(LH) + "Z", "clip-path": `url(#ukrClip${big ? "B" : "S"})` }, world);
  el("path", { class: "front", d: path(LF) }, world);
  el("path", { class: "front dash", d: path(LF) }, world);

  // countries' names
  const NAMES = [["UKRAINE", 31.2, 49.3], ["RUSSIA", 43.5, 55.2, "big"], ["BELARUS", 27.9, 53.4], ["POLAND", 19.4, 52.1], ["ROMANIA", 24.8, 45.9],
    ["LITHUANIA", 23.9, 55.35], ["LATVIA", 25.4, 56.85], ["ESTONIA", 25.6, 58.7], ["FINLAND", 26.5, 63.5], ["HUNGARY", 19.4, 47.1], ["SLOVAKIA", 19.6, 48.7],
    ["GERMANY", 10.4, 51.0], ["MOLDOVA", 28.6, 47.4], ["TURKEY", 33.5, 39.4], ["BULGARIA", 25.3, 42.7], ["SWEDEN", 15.5, 62.5], ["BLACK SEA", 34.0, 43.2]];
  for (const [n, lon, lat, cls] of NAMES) { const [x, y] = px(lon, lat); const t = el("text", { class: "cname " + (cls || ""), x, y }, world); t.textContent = n; if (n === "BLACK SEA") t.style.fill = "rgba(120,160,210,.3)"; }

  // towns
  const CAPS = new Set(["Kyiv", "Moscow", "Warsaw", "Minsk", "Berlin", "Vilnius", "Riga", "Bucharest", "Chisinau", "Budapest", "Tallinn", "Helsinki"]);
  // (on the big map, the towns a sector already names are left to the sector)
  const show = big ? Object.keys(TOWNS).filter(n => !["Kharkiv", "Kherson", "Zaporizhzhia"].includes(n)) : ["Kyiv", "Moscow", "Warsaw", "Minsk", "Kharkiv", "Odesa", "Dnipro"];
  for (const n of show) {
    if (SECTORS.some(s => s.name === n.toUpperCase())) continue;   // (a sector of the same name labels it)
    const [x, y] = TOWNS[n], g = el("g", { class: "town" + (CAPS.has(n) ? " cap" : "") }, world);
    el("circle", { cx: x, cy: y, r: CAPS.has(n) ? 4.5 : 2.6 }, g);
    const t = el("text", { x: x + 7, y: y + 4.5 }, g); t.textContent = n.toUpperCase();
  }

  // units either side of the line (infantry: a cross; armour: an oval)
  if (big) {
    const U = [["b", 35.9, 49.75, "inf"], ["b", 36.7, 49.3, "arm"], ["b", 36.9, 48.75, "inf"], ["b", 36.3, 48.25, "arm"], ["b", 35.2, 47.95, "inf"], ["b", 34.0, 47.75, "inf"], ["b", 32.9, 47.2, "arm"],
      ["r", 39.0, 49.9, "arm"], ["r", 39.0, 49.0, "inf"], ["r", 38.8, 48.1, "arm"], ["r", 37.6, 47.4, "inf"], ["r", 36.0, 46.95, "inf"], ["r", 34.6, 46.7, "arm"], ["r", 33.4, 46.15, "inf"]];
    for (const [s, lon, lat, k] of U) {
      const [x, y] = px(lon, lat), g = el("g", { class: "unit " + s, transform: `translate(${x - 7.7},${y - 4.9}) scale(.7)` }, world);
      el("rect", { width: 22, height: 14 }, g);
      el("path", { d: k === "inf" ? "M0,0L22,14M22,0L0,14" : "M5,4h12a3,3 0 0 1 0,6h-12a3,3 0 0 1 0,-6z" }, g);
    }
  }

  // the sectors: a hexagon on each, a pulse where the fighting is worst
  const hex = r => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + i * Math.PI / 3; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(" ");
  const nodes = {};
  for (const s of SECTORS) {
    const [x, y] = px(...s.at), g = el("g", { transform: `translate(${x},${y})` }, world);
    const shut = !sectorOpen(s), hit = WAR_NOW.attacks && WAR_NOW.attacks[s.id];
    if (hit) el("circle", { class: "ping attack", r: 18 }, g); else if (s.hold < 50 && !shut) el("circle", { class: "ping", r: 14 }, g);
    const h = el("polygon", { class: "sector" + (shut ? " shut" : "") + (s.deep ? " deep" : "") + (hit ? " hit" : ""), points: hex(big ? 20 : 34) }, g);
    el("polygon", { points: hex(7), fill: s.hold >= 50 ? "#4f8fd8" : "#d0452f", stroke: "#05070a", "stroke-width": 1.5 }, g);
    if (big) { const left = SECTORS.indexOf(s) % 2 === 1; const t = el("text", { x: left ? -14 : 14, y: 4, "text-anchor": left ? "end" : "start", fill: "#f4f5f7", "font-size": 9, "letter-spacing": ".14em", "paint-order": "stroke", stroke: "#05070a", "stroke-width": 3 }, g); t.textContent = s.name; }
    h.addEventListener("pointerenter", () => onHover && onHover(s));
    h.addEventListener("pointerleave", () => onHover && onHover(null));
    h.addEventListener("click", e => { e.stopPropagation(); for (const k in nodes) nodes[k].classList.toggle("on", k === s.id); onPick && onPick(s); });
    nodes[s.id] = h;
  }

  // the view: the eastern front framed; the big map pans and zooms
  const [cx, cy] = big ? px(34.8, 48.6) : px(33.5, 49.0);
  let view = big ? { x: cx - 470, y: cy - 260, w: 940, h: 520 } : { x: cx - 330, y: cy - 330, w: 660, h: 640 };
  // (the view kept on the map: what shows on screen — more than the viewBox one way, as it's sliced to fill — never runs
  // past the edge of the land drawn, where the coast and the borders stop in a straight line)
  const setView = () => {
    if (big && svg.clientWidth) { const sc = Math.max(svg.clientWidth / view.w, svg.clientHeight / view.h), vw = svg.clientWidth / sc, vh = svg.clientHeight / sc;
      if (vw > MAP_W || vh > MAP_H) { const f = Math.min(MAP_W / vw, MAP_H / vh); view.w *= f; view.h *= f; return setView(); }
      const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
      const nx = Math.max(vw / 2, Math.min(MAP_W - vw / 2, cx)), ny = Math.max(vh / 2, Math.min(MAP_H - vh / 2, cy)); view.x += nx - cx; view.y += ny - cy; }
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`); };
  setView();
  if (big) {
    let drag = null;
    // (the pointer held only once it moves, so a click still reaches the sector under it)
    svg.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, id: e.pointerId, held: false }; });
    svg.addEventListener("pointermove", e => { if (!drag) return; if (!drag.held) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; drag.held = true; svg.setPointerCapture(drag.id); } const k = view.w / svg.clientWidth * Math.max(1, (svg.clientWidth / svg.clientHeight) / (view.w / view.h)); view.x = drag.vx - (e.clientX - drag.x) * k; view.y = drag.vy - (e.clientY - drag.y) * k; setView(); });
    svg.addEventListener("pointerup", () => { drag = null; });
    svg.addEventListener("wheel", e => {
      e.preventDefault(); const f = Math.exp(e.deltaY * 0.0015), r = svg.getBoundingClientRect();
      const nw = Math.max(380, Math.min(MAP_W * 1.2, view.w * f)), nh = nw * view.h / view.w;
      const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
      view.x += (view.w - nw) * mx; view.y += (view.h - nh) * my; view.w = nw; view.h = nh; setView();
    }, { passive: false });
  }
  return { svg, select: id => { for (const k in nodes) nodes[k].classList.toggle("on", k === id); } };
}

// the front's length in km, measured on the ground
export function frontKm() {
  let km = 0;
  for (let i = 1; i < FRONT.length; i++) {
    const [a, b] = [FRONT[i - 1], FRONT[i]], r = Math.PI / 180, dl = (b[0] - a[0]) * r, p1 = a[1] * r, p2 = b[1] * r;
    km += 6371 * Math.acos(Math.min(1, Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl)));
  }
  return Math.round(km);
}
