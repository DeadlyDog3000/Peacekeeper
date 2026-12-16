// PEACEKEEPER — hand grenades: yours. 4 throws one where you're looking, overarm, about thirty metres if you aim up a bit.
// An olive frag on its arc that bounces off the ground and the walls (most of its speed gone each time), rolls and stops;
// it goes three and a half seconds after it leaves your hand, wherever it's got to. The blast is threats.js's own, with
// the splinters thrown wide, so low cover helps less than you'd hope. The enemy near where it lands shouts about it.
// Two in the pack each time you go out; redeploying or a visit to the armoury makes it two again.
//
// 5 throws smoke: a canister that pops a second and a half after it lands and pours out white smoke for half a minute,
// a screen six metres round that no one sees through, either way (battle.js visible() asks smokeBlocks). One in the pack.
//
// And theirs: some of them carry one, and a man who's lost sight of you a moment after seeing you lobs it where you were.
// You hear about it when it lands near you.
import * as THREE from "three";
import { height, groundAt } from "./world.js";
import { explode } from "./threats.js";
import * as CO from "./callouts.js";
import * as FX from "./fx.js";
import { WIND } from "./flagcloth.js";
const DRIFT = WIND.clone().multiplyScalar(0.12);

export const NADE = { left: 2, smoke: 1 };
const FUSE = 3.5, FUSE_SMOKE = 1.6, LIVE = [], SMOKES = [];
const S_GROW = 3, S_HOLD = 24, S_END = 30, S_R = 6;
let B = null, M = null, CLOCK = 0;

export function initNade(ctx) { B = ctx; NADE.left = 2; NADE.smoke = 1; }

function body(kind) {
  if (!M) M = { shell: new THREE.MeshStandardMaterial({ color: 0x4a5236, roughness: 0.62, metalness: 0.15 }), metal: new THREE.MeshStandardMaterial({ color: 0x8c8a80, roughness: 0.4, metalness: 0.8 }),
    can: new THREE.MeshStandardMaterial({ color: 0x3f4a33, roughness: 0.55, metalness: 0.3 }), band: new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.6 }) };
  const g = new THREE.Group();
  if (kind === "smoke") {
    // (an M18-style can: a plain olive cylinder, a white band round its top for the colour of its smoke, the fuse on top)
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.115, 12), M.can); c.castShadow = true; g.add(c);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0315, 0.0315, 0.018, 12), M.band); b.position.y = 0.04; g.add(b);
    const fz = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.024, 8), M.metal); fz.position.y = 0.069; g.add(fz);
    return g;
  }
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), M.shell); s.scale.y = 1.1; s.castShadow = true; g.add(s);
  const fz = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.024, 8), M.metal); fz.position.y = 0.041; g.add(fz);
  return g;
}

// throws one (false when there's none left, or no one to throw it)
// the pin out as you start the throw (held, it's already out when you let go)
export function nadePin() { FX.nadeSound("pin", null, 0.75); }
// power: 0.15 a flick, a short lob of a few metres, to 1 a full overarm throw
export function throwNade(kind = "frag", power = 1, pinned = false) {
  const P = B.player(), smoke = kind === "smoke"; if (!P || !P.alive || (smoke ? NADE.smoke : NADE.left) <= 0) return false;
  if (smoke) NADE.smoke--; else NADE.left--;
  if (P.op && P.op.throwArm) P.op.throwArm();
  const cam = B.camera, dir = cam.getWorldDirection(new THREE.Vector3());
  // (out of the hand just ahead of the eye; if a wall's that close, it starts at the wall)
  const eye = cam.position.clone(), h0 = B.cast(eye, dir, 0.7, P, false), at = eye.clone().addScaledVector(dir, h0.point ? Math.max(0.05, h0.t - 0.1) : 0.6);
  const k = Math.max(0.15, Math.min(1, power)), v = dir.clone().multiplyScalar(6.5 + 9 * k).add(new THREE.Vector3(0, 2 + 1.4 * k, 0));
  const g = body(kind); g.position.copy(at); g.rotation.set(Math.random() * 6, Math.random() * 6, 0); B.scene.add(g);
  LIVE.push({ g, v, t: smoke ? FUSE_SMOKE + 1.2 : FUSE, by: P, rest: false, warned: smoke, kind });
  if (!pinned) FX.nadeSound("pin", null, 0.75); setTimeout(() => FX.nadeSound("throw", null, 0.5), pinned ? 0 : 120);
  // (in co-op the others see it fly too: the same throw, played out on their screens; the blast reaches them as any blast does)
  const r = x => Math.round(x * 100) / 100; FX.sendFx(["n", r(at.x), r(at.y), r(at.z), r(v.x), r(v.y), r(v.z), smoke ? 1 : 0]);
  // (the enemy hears the spoon and the thump: they look your way)
  if (!smoke) for (const o of B.units) if (o.team !== P.team && o.alive && !o.isPlayer && o.pos.distanceTo(P.pos) < 35 && o.ai) { o.ai.alert = Math.max(o.ai.alert || 0, 6); }
  return true;
}

// one of theirs, thrown by u at a spot: on an arc that comes down there, give or take (worse the further it is)
export function enemyNade(u, spot, kind = "frag") {
  const smoke = kind === "smoke";
  if (!B || LIVE.length > 12) return false;
  const from = u.pos.clone().add(new THREE.Vector3(0, 1.7, 0)), miss = 1.2 + from.distanceTo(spot) * 0.07, a = Math.random() * 6.283, r0 = Math.sqrt(Math.random()) * miss;
  const to = spot.clone().add(new THREE.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0)), flat = to.clone().sub(from).setY(0), D = flat.length(), h = to.y - from.y;
  if (D < 3) return false;
  // (a lob at forty degrees, the speed that lands it there: v^2 = g D^2 / (2 cos^2 a (D tan a - h)))
  const th = 0.7, den = 2 * Math.cos(th) ** 2 * (D * Math.tan(th) - h); if (den <= 0) return false;
  const sp = Math.min(19, Math.sqrt(9.8 * D * D / den)), v = flat.normalize().multiplyScalar(sp * Math.cos(th)).add(new THREE.Vector3(0, sp * Math.sin(th), 0));
  // (not from under a roof, nor into a wall in front of him: indoors he keeps it)
  if (B.cast(from, new THREE.Vector3(0, 1, 0), 3.5, u, false).point || B.cast(from, v.clone().normalize(), 5, u, false).point) return false;
  const g = body(kind); g.position.copy(from); B.scene.add(g); if (u.op && u.op.throwArm) u.op.throwArm();
  // (he shouts it as it goes, in his own language: your own squad's voices are off)
  if (!smoke && u.team === "red" && CO.say) CO.say(u, "grenade", 0.85);
  LIVE.push({ g, v, t: smoke ? FUSE_SMOKE + 1.2 : FUSE, by: u, rest: false, warned: smoke, kind }); FX.nadeSound("throw", from, 0.7);
  const q = x => Math.round(x * 100) / 100; FX.sendFx(["n", q(from.x), q(from.y), q(from.z), q(v.x), q(v.y), q(v.z), smoke ? 1 : 0]);
  return true;
}
// someone else's, in co-op: only to be seen, it does nothing when its time's up (their game makes the blast, or the smoke)
export function ghostNade(at, v, smoke) {
  if (!B || LIVE.length > 12) return;
  const kind = smoke ? "smoke" : "frag", g = body(kind); g.position.copy(at); B.scene.add(g);
  LIVE.push({ g, v, t: smoke ? S_END + FUSE_SMOKE : FUSE, by: null, rest: false, warned: smoke, ghost: true, kind });
  // (whoever threw it, as this machine draws him: the man standing where it came from swings his arm)
  let who = null, bd = 6.25; for (const u of B.units) { if (!u.alive || u.isPlayer || !u.op) continue; const d = (u.pos.x - at.x) ** 2 + (u.pos.z - at.z) ** 2; if (d < bd) { bd = d; who = u; } }
  if (who && who.op.throwArm) who.op.throwArm();
}

// a live grenade lying within r of p that a man there would have seen land (not smoke, not one in the air)
export function nadeNear(p, r) {
  let best = null, bd = r * r;
  // (a ghost is another player's grenade on this machine: it lands where his does, so it's run from all the same)
  for (const n of LIVE) { if (n.kind !== "frag" || n.t > FUSE - 1.4) continue; const d = n.g.position.distanceToSquared(p); if (d < bd) { bd = d; best = n.g.position; } }
  return best;
}

// ---- smoke
// (how far round it reaches, s seconds after it popped: up over three seconds, held, thinning out at the end)
const reach = s => { const t = CLOCK - s.t0; return t < 0 ? 0 : t < S_GROW ? S_R * t / S_GROW : t < S_HOLD ? S_R : t < S_END ? S_R * (S_END - t) / (S_END - S_HOLD) : 0; };
// (a screen where it popped; mine tells the others, theirs comes here the same way — popSmoke(p, false))
export function popSmoke(p, mine = true) {
  if (!B) return;
  SMOKES.push({ p: p.clone().add(new THREE.Vector3(0, 1.4, 0)), base: p.clone(), t0: CLOCK, emit: 0, jet: 0 });
  FX.nadeSound("hiss", p, 1);
  if (mine) { const r = x => Math.round(x * 10) / 10; FX.sendFx(["s", r(p.x), r(p.y), r(p.z)]); }
}
// (does the smoke stand between a and b? A line against each screen's ball)
const _ab = new THREE.Vector3(), _q = new THREE.Vector3();
export function smokeBlocks(a, b) {
  for (const s of SMOKES) { const r = reach(s); if (r < 0.8) continue;
    _ab.subVectors(b, a); const L2 = _ab.lengthSq(); let k = L2 ? _q.subVectors(s.p, a).dot(_ab) / L2 : 0; k = Math.max(0, Math.min(1, k));
    _q.copy(a).addScaledVector(_ab, k); if (_q.distanceToSquared(s.p) < r * r * 0.8) return true; }
  return false;
}
function smokeUpdate(dt) {
  for (let i = SMOKES.length - 1; i >= 0; i--) { const s = SMOKES[i], t = CLOCK - s.t0;
    if (t > S_END) { SMOKES.splice(i, 1); continue; }
    // (the screen carried off slowly downwind, the way the flags are blowing: a dozen metres over its half minute)
    if (t > 1) { s.p.addScaledVector(DRIFT, dt); s.base.addScaledVector(DRIFT, dt); }
    // (the can itself, pouring it out of the top in a hissing jet till it burns out)
    s.jet -= dt; if (s.jet <= 0 && t < S_HOLD) { s.jet = 0.06;
      FX.blastPuff(s.base.clone().add(new THREE.Vector3(0, 0.15, 0)), new THREE.Vector3((Math.random() - 0.5) * 0.8 + WIND.x * 0.3, 2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.8 + WIND.z * 0.3), 0.32 + Math.random() * 0.12, 2.2 + Math.random(), 0xe4e2dc); }
    // (puffs off the can, low and white, spreading as they rise; thick while it's burning, fewer as it runs out)
    s.emit -= dt; if (s.emit > 0 || t > S_HOLD + 2) continue;
    s.emit = t < S_GROW ? 0.05 : 0.08;
    const r = Math.max(0.5, Math.min(reach(s), S_R) * 0.6), a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, at = s.base.clone().add(new THREE.Vector3(Math.cos(a) * d, 0.4 + Math.random() * 1.8, Math.sin(a) * d));
    FX.screenPuff(at, 1.0 + Math.random() * 0.4, 8 + Math.random() * 3, DRIFT);
  }
}

// a live grenade within nine metres of you: marked where it lies, or at the edge of the screen on its side if you're not looking at it
let IND = null;
function indicator() {
  const me = B.player && B.player(); let best = null, bd = 81;
  if (me && me.alive) for (const n of LIVE) { if (n.kind !== "frag") continue; const d = n.g.position.distanceToSquared(me.pos); if (d < bd) { bd = d; best = n; } }
  if (!best) { if (IND) IND.style.display = "none"; return; }
  if (!IND) {
    IND = document.createElement("div");
    IND.style.cssText = "position:fixed;left:0;top:0;width:50px;height:50px;margin:-25px 0 0 -25px;pointer-events:none;z-index:30;display:none";
    IND.innerHTML = '<svg viewBox="0 0 38 38" width="50" height="50"><circle cx="19" cy="19" r="17" fill="rgba(20,18,14,0.62)" stroke="#e0a040" stroke-width="2.4"/>'
      + '<ellipse cx="19" cy="22" rx="6.2" ry="7.6" fill="#e8dcc0"/><rect x="16.5" y="11" width="5" height="4" rx="1" fill="#e8dcc0"/><path d="M21.5 12.5 q4 -1 4.5 5" stroke="#e8dcc0" stroke-width="1.8" fill="none"/></svg>';
    document.body.appendChild(IND);
  }
  const v = best.g.position.clone().project(B.camera), behind = v.z > 1;
  let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
  if (behind && Math.abs(x) + Math.abs(y) < 1e-3) y = -1;
  const k = Math.min(0.84 / Math.max(Math.abs(x), 1e-3), 0.6 / Math.max(Math.abs(y), 1e-3)); if (behind || k < 1) { x *= k; y *= k; }
  IND.style.display = "block";
  IND.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(0)}px, ${((1 - y) / 2 * innerHeight).toFixed(0)}px)`;
  IND.style.opacity = (0.7 + 0.3 * Math.sin(CLOCK * 14)).toFixed(2);
  IND.firstChild.firstChild.setAttribute("stroke", bd < 25 ? "#e05030" : "#e0a040");
}

// a ring of earth and grey smoke thrown out along the ground where it went off
function dust(p) {
  const hard = /stone|wood/.test(groundAt ? groundAt(p.x, p.z) || "" : "");
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * 6.283 + Math.random() * 0.5, sp = 3 + Math.random() * 4;
    const v = new THREE.Vector3(Math.cos(a) * sp, 0.5 + Math.random() * 1.6, Math.sin(a) * sp);
    FX.blastPuff(p.clone().add(new THREE.Vector3(Math.cos(a) * 0.4, 0.35 + Math.random() * 0.4, Math.sin(a) * 0.4)), v, 0.65 + Math.random() * 0.45, 3 + Math.random() * 2.5, hard ? 0x8c8880 : i % 3 ? 0x8f8470 : 0x7a7264);
  }
  FX.blastPuff(p.clone().setY(p.y + 0.8), new THREE.Vector3(0, 1.4, 0), 1.3, 5, 0x77736a);
}

// stepping over one of theirs who never got to throw his: you take it (a frag, or the smoke can off his webbing)
let SCR = 0;
function scrounge(dt) {
  if ((SCR -= dt) > 0) return; SCR = 0.25;
  const P = B.player(); if (!P || !P.alive || (NADE.left >= 2 && NADE.smoke >= 1)) return;
  for (const u of B.units) { if (u.alive || u.team !== "red" || !u.ai || u.searched || u.pos.distanceTo(P.pos) > 1.4) continue;
    const A = u.ai; let got = "";
    if (A.nade === undefined) A.nade = Math.random() < 0.35 ? 1 : 0;
    if (A.nade && NADE.left < 2) { NADE.left++; A.nade = 0; got = "A GRENADE"; }
    if (A.smokeCan === 1 && NADE.smoke < 1) { NADE.smoke++; A.smokeCan = 0; got = got ? "A GRENADE AND HIS SMOKE" : "HIS SMOKE"; }
    if (got) { B.toast(`TOOK ${got} OFF HIM`); if (B.hud) B.hud(); }
    u.searched = !(A.nade || A.smokeCan === 1);
    return; }
}
export function nadeUpdate(dt) {
  CLOCK += dt; smokeUpdate(dt); indicator(); scrounge(dt);
  for (let i = LIVE.length - 1; i >= 0; i--) {
    const n = LIVE[i], p = n.g.position; n.t -= dt;
    if (!n.rest) {
      n.v.y -= 9.8 * dt;
      const sp = n.v.length(), step = sp * dt;
      if (step > 1e-5) {
        const d = n.v.clone().divideScalar(sp), h = B.cast(p, d, step + 0.035, n.by, false);
        if (h.point && h.t <= step + 0.035) {
          // (off a wall or a roof: the part of its speed into the surface turned back, and most of everything lost)
          p.copy(h.point).addScaledVector(h.normal, 0.036);
          const into = n.v.dot(h.normal); if (into < 0) n.v.addScaledVector(h.normal, -1.3 * into);
          if (-into > 1.5) FX.nadeSound(h.kind === "dirt" ? "dirt" : "hard", p, Math.min(1, -into / 9));
          n.v.multiplyScalar(0.42);
        } else p.addScaledVector(n.v, dt);
      }
      // (the ground, or the floor it's on)
      const gy = height(p.x, p.z, p.y + 0.25) + 0.035;
      if (p.y <= gy) {
        p.y = gy;
        if (n.v.y < -1.2) { const g0 = groundAt(p.x, p.z); FX.nadeSound(g0 === "stone" || g0 === "wood" ? "hard" : "dirt", p, Math.min(1, -n.v.y / 9)); n.v.y = -n.v.y * 0.26; n.v.x *= 0.6; n.v.z *= 0.6; }
        else { n.v.y = 0; const k = Math.max(0, 1 - 3.2 * dt); n.v.x *= k; n.v.z *= k; if (Math.hypot(n.v.x, n.v.z) < 0.12) n.rest = true; }
      }
      // (it tumbles in the air and rolls on the ground)
      const s2 = Math.hypot(n.v.x, n.v.z); n.g.rotation.x += s2 * dt * 9; n.g.rotation.z += n.v.y * dt * 3;
    }
    // (a smoke can: it pops once it's lying still, or when its fuse is out; then it lies there till the smoke's gone)
    if (n.kind === "smoke") {
      if (!n.popped && !n.ghost && (n.t <= 1.2 || (n.rest && n.t <= FUSE_SMOKE))) { n.popped = true; n.t = S_END; popSmoke(p.clone()); }
      if (n.t <= 0) { B.scene.remove(n.g); LIVE.splice(i, 1); }
      continue;
    }
    // (once it's down and settling, whoever's near it sees it)
    if (!n.warned && n.t < FUSE - 1.3) { n.warned = true; if (n.by && n.by.isPlayer) CO.blast(p.clone());
      // (one that isn't yours, down near you: someone shouts it)
      const me = B.player(); if (me && me.alive && !(n.by && n.by.isPlayer) && me.pos.distanceTo(p) < 12 && B.toast) B.toast("GRENADE!"); }
    if (n.t <= 0 && n.ghost) { B.scene.remove(n.g); LIVE.splice(i, 1); continue; }
    if (n.t <= 0) { B.scene.remove(n.g); LIVE.splice(i, 1); explode(p.clone().add(new THREE.Vector3(0, 0.12, 0)), 11, 190, n.by, 0.7, true); dust(p); }
  }
}
