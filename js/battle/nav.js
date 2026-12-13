// PEACEKEEPER — the soldiers' way round things. A grid over the built-up ground, 0.5 m a cell, marking every cell where a
// man can't stand: each solid box in COLLIDE that stands in his way at the ground there (not a roof overhead, not a
// kerb he steps over), widened by his own width so a route never grazes a corner. A route is an A* search over it
// (eight ways, no cutting a blocked corner), drawn tight into as few straight legs as see each other, so a man walks
// round the end of a wall, in at a door and out of the gate, instead of into the wall and along it.
import * as THREE from "three";
import { COLLIDE, EDGE, height, HOUSES, INTERIORS } from "./world.js";

// (widened by 0.2 m, not 0.16: a gap a man's shoulders don't go through is off the grid, yet a metre doorway always
//  keeps a cell in it, the cells half a metre apart)
const CELL = 0.5, R = 0.2, MARGIN = 40;
// (the grid covers what's built, and a margin round it: beyond that the field is open, and a man walks straight)
let NX = 0, NZ = 0, OX = 0, OZ = 0, grid = null, built = -1;
// (the search's scratch, reused: a stamp marks what this search has touched — negative once closed — so nothing needs
//  clearing between searches)
let G = null, P = null, stamp = null, fc = null, run = 0;
export const NAV = { budget: 0, made: 0, failed: 0, fails: [] };
// (the last few routes that couldn't be made, and why: for the test bench)
const failed = (from, to, why) => { NAV.failed++; NAV.fails.push({ from: [+from.x.toFixed(1), +from.z.toFixed(1)], to: [+to.x.toFixed(1), +to.z.toFixed(1)], why }); if (NAV.fails.length > 30) NAV.fails.shift(); return null; };

const ci = x => Math.floor((x - OX) / CELL), cj = z => Math.floor((z - OZ) / CELL);
const cx = i => OX + i * CELL + CELL / 2, cz = j => OZ + j * CELL + CELL / 2;

function build() {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const b of COLLIDE) { x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); }
  if (x0 > x1) { x0 = z0 = -1; x1 = z1 = 1; }
  OX = Math.max(-EDGE, x0 - MARGIN); OZ = Math.max(-EDGE, z0 - MARGIN);
  NX = Math.ceil((Math.min(EDGE, x1 + MARGIN) - OX) / CELL); NZ = Math.ceil((Math.min(EDGE, z1 + MARGIN) - OZ) / CELL);
  grid = new Uint8Array(NX * NZ);
  // (a cell is shut when its middle is inside a box — widened a little — that stands between a man's knees and his head
  //  there: not a roof overhead, not a kerb he steps over. Widened only a little, so every doorway a man can pass shows)
  for (const b of COLLIDE) { if (b.door) continue;   // (doors and gates: they're opened on the way)
    const i0 = Math.max(0, ci(b.min.x - R)), i1 = Math.min(NX - 1, ci(b.max.x + R)), j0 = Math.max(0, cj(b.min.z - R)), j1 = Math.min(NZ - 1, cj(b.max.z + R));
    for (let i = i0; i <= i1; i++) { const x = cx(i); if (x < b.min.x - R || x > b.max.x + R) continue;
      for (let j = j0; j <= j1; j++) { const z = cz(j); if (z < b.min.z - R || z > b.max.z + R || grid[j * NX + i]) continue;
        const g = height(Math.max(b.min.x, Math.min(b.max.x, x)), Math.max(b.min.z, Math.min(b.max.z, z)));
        if (b.max.y > g + 0.45 && b.min.y < g + 1.7) grid[j * NX + i] = 1; } }
  }
  // (and the house doors, opened along the line through each, from the step outside to the one in: the houses' rooms
  //  and the dugouts know their doors)
  for (const H of [...(HOUSES || []), ...(INTERIORS || [])]) { if (!H.din || !H.dout) continue;
    const a = H.dout.clone().lerp(H.din, -0.3), b = H.din.clone().lerp(H.dout, -0.3), n = Math.ceil(a.distanceTo(b) / (CELL / 3));
    for (let k = 0; k <= n; k++) { const i = ci(a.x + (b.x - a.x) * k / n), j = cj(a.z + (b.z - a.z) * k / n); if (i >= 0 && j >= 0 && i < NX && j < NZ) grid[j * NX + i] = 0; } }
  G = new Float32Array(NX * NZ); P = new Int32Array(NX * NZ); stamp = new Int32Array(NX * NZ); fc = new Float32Array(NX * NZ);
  built = COLLIDE.length;
}
const ready = () => { if (!grid || built !== COLLIDE.length) build(); };
const inGrid = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ;
const free = (i, j) => !inGrid(i, j) || !grid[j * NX + i];
export const walkable = p => { ready(); return free(ci(p.x), cj(p.z)); };

// a straight line from a to b with nothing in the way (sampled a third of a cell at a time)
export function clearLine(a, b) {
  ready();
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), n = Math.ceil(d / (CELL / 3));
  for (let k = 1; k <= n; k++) { const t = k / n; if (!free(ci(a.x + dx * t), cj(a.z + dz * t))) return false; }
  return true;
}
// the nearest cell in the grid a man can stand in, within a few cells of (i, j) (pulled into the grid first)
function nearestFree(i, j) {
  i = Math.max(0, Math.min(NX - 1, i)); j = Math.max(0, Math.min(NZ - 1, j));
  if (free(i, j)) return [i, j];
  for (let r = 1; r <= 8; r++) for (let a = -r; a <= r; a++) for (const [p, q] of [[i + a, j - r], [i + a, j + r], [i - r, j + a], [i + r, j + a]]) if (inGrid(p, q) && free(p, q)) return [p, q];
  return null;
}

// a binary heap of cell indices by F-cost
const heap = { a: new Int32Array(1 << 16), n: 0, f: null,
  push(v) { if (this.n >= this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; } let i = this.n++; const a = this.a, f = this.f;
    while (i > 0) { const p = (i - 1) >> 1; if (f[a[p]] <= f[v]) break; a[i] = a[p]; i = p; } a[i] = v; },
  pop() { const a = this.a, f = this.f, top = a[0], v = a[--this.n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= this.n) break; if (c + 1 < this.n && f[a[c + 1]] < f[a[c]]) c++; if (f[a[c]] >= f[v]) break; a[i] = a[c]; i = c; }
    a[i] = v; return top; } };

// the route from `from` to `to`: a list of points to walk to in turn (the last is `to`), or null if there's none within
// the search's reach. Partial: when the goal can't be reached, as near to it as the search got.
let warned = false;
export function findPath(from, to, most = 24000) {
  // (a point off the map — not a number — has no route; once said, so it's found)
  if (!Number.isFinite(from.x + from.z + to.x + to.z)) { if (!warned) { warned = true; console.warn("nav: no route for a point not on the map", from, to, new Error().stack); } NAV.failed++; return null; }
  ready();
  const s = nearestFree(ci(from.x), cj(from.z)), g = nearestFree(ci(to.x), cj(to.z)); if (!s || !g) return failed(from, to, !s ? "start shut in" : "goal shut in");
  const S = s[1] * NX + s[0], T = g[1] * NX + g[0]; if (S === T) return [to.clone()];
  run++; heap.f = fc; heap.n = 0;
  const hx = g[0], hz = g[1], h = (i, j) => { const ax = Math.abs(i - hx), az = Math.abs(j - hz); return (Math.max(ax, az) + 0.4142 * Math.min(ax, az)) * 1.05; };
  stamp[S] = run; G[S] = 0; P[S] = -1; fc[S] = h(s[0], s[1]); heap.push(S);
  let best = S, bestH = fc[S], n = 0, found = false;
  while (heap.n && n++ < most) {
    const c = heap.pop(); if (stamp[c] === -run) continue; stamp[c] = -run;
    if (c === T) { found = true; break; }
    const i = c % NX, j = (c / NX) | 0, hc = h(i, j); if (hc < bestH) { bestH = hc; best = c; }
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (!inGrid(ni, nj) || grid[nj * NX + ni]) continue;
      if (di && dj && (grid[j * NX + ni] || grid[nj * NX + i])) continue;   // (no squeezing past a corner diagonally)
      const k = nj * NX + ni; if (stamp[k] === -run) continue;
      const gg = G[c] + (di && dj ? 1.4142 : 1);
      if (stamp[k] !== run || gg < G[k]) { stamp[k] = run; G[k] = gg; P[k] = c; fc[k] = gg + h(ni, nj); heap.push(k); }
    }
  }
  const end = found ? T : best; if (end === S) return failed(from, to, "no nearer");
  // (walked back to the start; never longer than the grid has cells, so a broken parent chain can't run away)
  const cells = []; for (let c = end; c !== -1 && c !== undefined && cells.length <= NX * NZ; c = P[c]) cells.push(c);
  if (cells.length > NX * NZ) { NAV.failed++; return null; }
  cells.reverse();
  const pts = cells.map(c => new THREE.Vector3(cx(c % NX), 0, cz((c / NX) | 0)));
  // (the goal itself at the end, when it was reached or lies out in the open field past the grid)
  //  — not when the goal is in something solid (a wreck, a wall): then the free cell beside it is where he stops
  if ((found && free(ci(to.x), cj(to.z))) || clearLine(pts[pts.length - 1], to)) pts.push(to.clone());
  // (drawn tight: from each point straight on to the farthest one it can see)
  const out = []; let a = from.clone();
  for (let i = 0; i < pts.length;) {
    let j = pts.length - 1; while (j > i && !clearLine(a, pts[j])) j--;
    out.push(pts[j]); a = pts[j]; i = j + 1;
  }
  for (const p of out) p.y = height(p.x, p.z);
  NAV.made++;
  return out;
}

// where a man should walk now to get to `goal`: straight there when nothing's in the way, otherwise along his route
// (made when he needs one, again when the goal moves or he's stuck; a few routes a frame at most)
export function route(u, goal, dt) {
  const A = u.ai;
  A.navT = (A.navT || 0) - dt; A.pathT = (A.pathT || 0) - dt;
  // (stuck walking straight at it — something the grid doesn't see between — he takes the long way a few seconds)
  A.ban = Math.max(0, (A.ban || 0) - dt); if (A.repath && A.direct) { A.direct = false; A.ban = 4; A.navT = 0.4; }
  if (A.navT <= 0) { A.navT = 0.3 + Math.random() * 0.2; A.direct = A.ban <= 0 && u.pos.distanceTo(goal) < 90 && clearLine(u.pos, goal); }
  if (A.direct) { A.path = null; return goal; }
  if (!A.path || !A.pathGoal || A.pathGoal.distanceTo(goal) > 2.5 || A.pathT <= 0 || A.repath) {
    if (NAV.budget <= 0 && A.path) return A.path[0];
    if (NAV.budget <= 0) return goal;
    NAV.budget--; A.repath = false; A.path = findPath(u.pos, goal); A.pathGoal = goal.clone(); A.pathT = 5 + Math.random() * 2;
    if (!A.path) { A.pathT = 1.5; return goal; }
  }
  const p = A.path;
  while (p.length > 1 && (Math.hypot(u.pos.x - p[0].x, u.pos.z - p[0].z) < 0.8)) p.shift();
  // (a short look ahead: if the next leg's end is in sight already, cut the corner)
  if (p.length > 1 && A.navT > 0.25 && clearLine(u.pos, p[1])) p.shift();
  return p[0] || goal;
}
// each frame: how many routes may be made in it
export function navFrame() { NAV.budget = 2; }
if (typeof window !== "undefined") window.__nav = { NAV, findPath, clearLine, walkable };
