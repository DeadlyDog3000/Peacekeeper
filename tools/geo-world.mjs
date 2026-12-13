// PEACEKEEPER — builds data/world.js, the one war map every front is fought on: Europe as tools/geo.mjs draws it (the
// same projection, so every point of the eastern front stays where it was), carried south over the Levant and Arabia to
// the Gulf of Aden. Natural Earth (public domain, via world-atlas): 1:50m for most, 1:10m for the Middle East, where
// the fronts are small (Gaza is 40 km long) and the map is looked at close. Run: node tools/geo-world.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const GEO = path.join(os.homedir(), "reckoning-app/tools/geo/node_modules");
const require = createRequire(path.join(GEO, "x.js"));
const topo = require("topojson-client");
const load = f => { const w = JSON.parse(fs.readFileSync(path.join(GEO, "world-atlas", f), "utf8")); return topo.feature(w, w.objects.countries).features; };
const C50 = load("countries-50m.json"), C10 = load("countries-10m.json");
// (the countries drawn at 1:10m)
const FINE = new Set(["Israel", "Palestine", "Lebanon", "Syria", "Jordan", "Egypt", "Saudi Arabia", "Yemen", "Oman", "Eritrea", "Djibouti", "Ethiopia", "Somalia", "Somaliland",
  "Sudan", "Iraq", "Kuwait", "Qatar", "Bahrain", "United Arab Emirates", "Cyprus", "N. Cyprus", "Iran"]);

// Europe's projection, from data/proj.json, so the eastern front's points and views are unchanged
const P = JSON.parse(fs.readFileSync(new URL("../data/proj.json", import.meta.url), "utf8"));
const W = 2080, H = 2060;
const BOX = { lon0: -26, lon1: 70, lat0: 9, lat1: 72 };
const px = (lon, lat) => { const l = lon * Math.PI / 180 - P.L0, p = lat * Math.PI / 180;
  const k = Math.sqrt(2 / (1 + Math.sin(P.P0) * Math.sin(p) + Math.cos(P.P0) * Math.cos(p) * Math.cos(l)));
  const x = k * Math.cos(p) * Math.sin(l), y = -k * (Math.cos(P.P0) * Math.sin(p) - Math.sin(P.P0) * Math.cos(p) * Math.cos(l));
  return [P.ox + (x - P.x0) * P.s, P.oy + (y - P.y0) * P.s]; };
const cut = (p, q, k, v) => { const t = (v - p[k]) / (q[k] - p[k]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
const clip = ring => { const edges = [[p => p[0] >= BOX.lon0, (p, q) => cut(p, q, 0, BOX.lon0)], [p => p[0] <= BOX.lon1, (p, q) => cut(p, q, 0, BOX.lon1)],
    [p => p[1] >= BOX.lat0, (p, q) => cut(p, q, 1, BOX.lat0)], [p => p[1] <= BOX.lat1, (p, q) => cut(p, q, 1, BOX.lat1)]]; let out = ring;
  for (const [inside, inter] of edges) { const inp = out; out = []; for (let i = 0; i < inp.length; i++) { const p = inp[i], q = inp[(i + 1) % inp.length];
    if (inside(q)) { if (!inside(p)) out.push(inter(p, q)); out.push(q); } else if (inside(p)) out.push(inter(p, q)); } if (!out.length) return out; } return out; };
// (fine rings to two decimals of a pixel, a point kept only once it's a tenth of a pixel on; the rest as Europe's)
const ringPath = (ring, fine) => { const r = clip(ring); if (r.length < 3) return ""; let d = "", lx = 1e9, ly = 1e9, n = 0;
  const dp = fine ? 2 : 1, step = fine ? 0.1 : 0;
  for (const [lon, lat] of r) { const [x, y] = px(lon, lat); if (Math.hypot(x - lx, y - ly) <= step || (!fine && x.toFixed(1) === lx.toFixed(1) && y.toFixed(1) === ly.toFixed(1))) continue;
    d += (d ? "L" : "M") + `${+x.toFixed(dp)},${+y.toFixed(dp)}`; lx = x; ly = y; n++; }
  return n >= 3 ? d + "Z" : ""; };
const out = [];
const add = (f, fine) => { const g = f.geometry; if (!g) return; const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  // (Palestine in two: Gaza, by the sea in the south-west, and the West Bank)
  const parts = f.properties.name === "Palestine" ? [["Gaza", polys.filter(p => p[0][0][0] < 34.7)], ["West Bank", polys.filter(p => p[0][0][0] >= 34.7)]] : [[f.properties.name, polys]];
  for (const [name, ps] of parts) { let d = ""; for (const poly of ps) for (const ring of poly) d += ringPath(ring, fine); if (d) out.push({ id: f.id, name, d }); } };
for (const f of C50) if (!FINE.has(f.properties.name)) add(f, false);
for (const f of C10) if (FINE.has(f.properties.name)) add(f, true);

// the towns labelled: Europe's, as tools/geo.mjs has them, and the Middle East's
const towns = { Kyiv: [30.52, 50.45], Moscow: [37.62, 55.75], Warsaw: [21.01, 52.23], Minsk: [27.56, 53.9], Kharkiv: [36.23, 49.99],
  Odesa: [30.73, 46.48], Lviv: [24.03, 49.84], Donetsk: [37.8, 48.0], Berlin: [13.4, 52.52], Vilnius: [25.28, 54.69],
  Riga: [24.1, 56.95], Bucharest: [26.1, 44.43], Chisinau: [28.86, 47.01], Dnipro: [35.05, 48.46], Zaporizhzhia: [35.14, 47.84],
  Kherson: [32.62, 46.64], Sevastopol: [33.52, 44.6], Smolensk: [32.05, 54.78], Bryansk: [34.37, 53.24], Kursk: [36.19, 51.73],
  Belgorod: [36.59, 50.6], Rostov: [39.72, 47.23], Voronezh: [39.2, 51.66], Kaliningrad: [20.51, 54.71], Budapest: [19.04, 47.5],
  Tallinn: [24.75, 59.44], Helsinki: [24.94, 60.17], "St Petersburg": [30.32, 59.94], Mariupol: [37.55, 47.1], Luhansk: [39.3, 48.57],
  "Tel Aviv": [34.78, 32.08], Jerusalem: [35.21, 31.77], Haifa: [34.99, 32.79], Ashkelon: [34.57, 31.67], Beersheba: [34.79, 31.25], Beirut: [35.5, 33.89],
  Sidon: [35.37, 33.56], "El Arish": [33.8, 31.13], Amman: [35.93, 31.95], Safed: [35.5, 32.96], Damascus: [36.29, 33.51], Cairo: [31.24, 30.04],
  Riyadh: [46.72, 24.69], Jeddah: [39.17, 21.49], Abha: [42.5, 18.22], "Al Mukalla": [49.12, 14.54], Sayun: [48.79, 15.94], Djibouti: [43.15, 11.59],
  Asmara: [38.93, 15.32], Muscat: [58.4, 23.6], Baghdad: [44.37, 33.31], Ankara: [32.86, 39.93], Istanbul: [28.98, 41.01] };
const T = Object.fromEntries(Object.entries(towns).map(([k, [lon, lat]]) => [k, px(lon, lat).map(v => +v.toFixed(2))]));
const grat = [];
for (let lon = -20; lon <= 70; lon += 10) { let s = ""; for (let lat = 10; lat <= 72; lat += 1) { const [x, y] = px(lon, lat); s += (s ? "L" : "M") + `${x.toFixed(1)},${y.toFixed(1)}`; } grat.push(s); }
for (let lat = 10; lat <= 70; lat += 5) { let s = ""; for (let lon = -26; lon <= 70; lon += 1) { const [x, y] = px(lon, lat); s += (s ? "L" : "M") + `${x.toFixed(1)},${y.toFixed(1)}`; } grat.push(s); }
const js = `// PEACEKEEPER — the war map, Europe to Arabia, from Natural Earth (public domain, via world-atlas). Generated by tools/geo-world.mjs: edit that, not this.
export const MAP_W = ${W}, MAP_H = ${H};
export const COUNTRIES = ${JSON.stringify(out)};
export const TOWNS = ${JSON.stringify(T)};
export const GRATICULE = ${JSON.stringify(grat)};
`;
fs.writeFileSync(new URL("../data/world.js", import.meta.url), js);
fs.writeFileSync(new URL("../data/proj-world.json", import.meta.url), JSON.stringify({ ...P, W, H }));
console.log(out.length, "countries,", (js.length / 1024).toFixed(0), "KB");
