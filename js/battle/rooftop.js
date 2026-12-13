// PEACEKEEPER — the mortars on the roof. When the enemy has mortars and the town has its open block of flats (world.js
// stairwell(): the door under the middle canopy at the back, flight on flight up to the roof), the mortar team sits up
// there behind the parapet: two tubes and their crews, riflemen on the roof and on the landings below. Their observers
// still call the rounds (threats.js mortars()), but the rounds now come from up there, the thump and the smoke of each
// one off the roof; kill the crews or set a charge on the tubes (F) and the shelling stops for good.
import * as THREE from "three";
import * as FX from "./fx.js";
import { FLIGHTS } from "./world.js";
import { roofTube } from "./missions.js";

export const ROOF = { on: false, s: null, tubes: [], silent: false };
const R = Math.random;

export function initRoof(B) {
  const s = FLIGHTS[0]; if (!s) return;
  ROOF.on = true; ROOF.s = s; ROOF.B = B;
  const d = B.ORDER.diff || 0, at = (lx, lz, y) => { const [x, z] = s.W(s.bx + lx, lz); return new THREE.Vector3(x, y, z); };
  const man = (p, yaw, o = {}) => { const u = B.spawnRed(p, yaw); u.pos.y = p.y; u.ai.post = u.pos.clone(); u.ai.perch = true; Object.assign(u.ai, o); return u; };
  // the tubes, toward the front of the roof, aimed over the town (a pit's tube leans to its own -z)
  for (const lx of [-8, 7]) {
    const p = at(lx, 1.8, s.top), T = { p, crew: null, gone: false };
    T.o = roofTube(p, s.ry + Math.PI, () => { T.gone = true; B.earn(400, "MORTAR"); });
    T.crew = man(at(lx + 0.9, 0.6, s.top), s.ry, { crew: true }); T.crew.crouch = true; T.crew.name = "MORTAR CREW";
    ROOF.tubes.push(T);
  }
  // the riflemen on the roof, at the parapet, watching the town and the ground behind
  const spots = [[-14, 4.3, 0], [12, 4.3, 0], [-2, 4.4, 0], [15, -4.2, Math.PI], [-12, -4.2, Math.PI]];
  for (const [lx, lz, f] of spots.slice(0, 2 + Math.min(3, d))) man(at(lx, lz, s.top), s.ry + f);
  // and on the stairs: one on a landing half way, one at the top landing under the roof door (facing the way you come up)
  man(at(0, -0.9, s.F0 + 5 * s.r), s.ry + Math.PI);
  if (d >= 1) man(at(0.5, -4.75, s.F0 + 8 * s.r), s.ry);
  // a sentry at the door, outside
  const g = at(2.6, -s.D / 2 - 2.5, 0); const u = B.spawnRed(g, s.ry + Math.PI); u.ai.post = u.pos.clone();
}
// the blocks' garrisons: every block of flats held, its door locked; men at the foot of the stairs, on the landings,
// and on the roof at the parapet (the mortar block's roof has its own team, above)
export function initFlats(B) {
  const d = B.ORDER.diff || 0;
  for (const s of FLIGHTS) {
    const at = (lx, lz, y) => { const [x, z] = s.W(s.bx + lx, lz); return new THREE.Vector3(x, y, z); };
    const man = (p, yaw) => { const u = B.spawnRed(p, yaw); u.pos.y = p.y; u.ai.post = u.pos.clone(); u.ai.perch = true; return u; };
    // (the front landings, facing down the flight you come up; the back ones the other way)
    for (let m = 0; m < 5; m++) if (m % 2 === 0 || R() < 0.45 + d * 0.15) man(at(R() * 0.8 - 0.4, -0.9, s.F0 + (2 * m + 1) * s.r), s.ry + Math.PI);
    for (let m = 1; m < 5; m++) if (R() < 0.5 + d * 0.1) man(at(R() * 0.8 - 0.4, -4.75, s.F0 + 2 * m * s.r), s.ry);
    if (s === ROOF.s) continue;
    const spots = [[-14, 4.3, 0], [12, 4.3, 0], [-2, 4.4, 0], [15, -4.2, Math.PI], [-12, -4.2, Math.PI]];
    for (const [lx, lz, f] of spots.slice(0, 2 + Math.min(3, d))) man(at(lx, lz, s.top), s.ry + f);
  }
}
// a tube fires while it's in one piece and its crew is alive
const live = T => !T.gone && T.crew && T.crew.alive;
export const roofFiring = () => ROOF.tubes.filter(live);
// the team's position: no rounds on it (they don't shell their own roof, or the stairs under it)
export const onRoof = p => !!ROOF.s && ROOF.s.near(p.x, p.z, 4);
// one round off the roof: the thump, the flash and the smoke
export function roofShot() {
  const L = roofFiring(); if (!L.length) return;
  const T = L[Math.floor(R() * L.length)], p = T.p.clone().add(new THREE.Vector3(0, 1.1, 0));
  FX.boomSound(p, 0.35); FX.column(p, 0.35, 3, 0x8a8680);
}
export function roofUpdate() {
  if (!ROOF.on || ROOF.silent) return;
  if (!roofFiring().length) { ROOF.silent = true; const B = ROOF.B; if (B.S.over) return; B.toast("THE MORTARS ON THE ROOF ARE SILENT"); B.earn(300, "MORTARS SILENCED"); }
}
