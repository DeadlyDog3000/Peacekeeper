// PEACEKEEPER — marks. H, or the middle mouse button, puts a mark where you're looking: a diamond over the spot and how
// far off it is, for ten seconds. Look at a hostile when you do it and it's a red one, CONTACT, over where he stood.
// In co-op everyone sees your marks with your callsign on them (coop.js passes them round); one each, a new one
// takes the place of your last.
import * as THREE from "three";

let X = null;
const MARKS = new Map();          // whose (a callsign, or "" for your own) → { p, foe, n, t, el }
const LIFE = 10, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

export function initPing(ctx) { X = ctx; }

// your own mark, where you're looking; what it was, for the others
export function placePing() {
  const P = X && X.player(); if (!P || !P.alive) return null;
  const cam = X.camera(), dir = cam.getWorldDirection(new THREE.Vector3()), h = X.cast(cam.position.clone(), dir, 400, P, false);
  const reach = Math.min(180, h.point ? h.t + 2.5 : 400);
  // (a hostile close to the line you're looking down, and not behind what it hits: him)
  let foe = null, best = 0.045;
  for (const u of X.units) { if (!u.alive || u.team !== "red") continue;
    const to = _v.copy(u.pos).setY(u.pos.y + 1.2).sub(cam.position), d = to.length(); if (d > reach) continue;
    const a = to.normalize().angleTo(dir); if (a < best) { best = a; foe = u; } }
  const p = foe ? foe.pos.clone() : h.point ? h.point.clone() : null;
  if (!p) { X.toast("NOTHING THERE TO MARK"); return null; }
  showPing("", [p.x, p.y, p.z], !!foe);
  return { p, k: !!foe, u: foe };
}

// a mark, yours or somebody else's
export function showPing(n, at, foe) {
  if (!Array.isArray(at) || at.length < 3) return; const p = new THREE.Vector3(+at[0], +at[1], +at[2]);
  if (![p.x, p.y, p.z].every(Number.isFinite)) return;
  let m = MARKS.get(n);
  if (!m) { const el = document.createElement("div"); el.className = "pingMark"; el.innerHTML = "<i></i><span></span>"; document.body.appendChild(el); m = { el }; MARKS.set(n, m); }
  m.p = p; m.foe = foe; m.n = n; m.t = LIFE; m.el.classList.toggle("foe", !!foe); m.el.classList.remove("gone"); void m.el.offsetWidth; m.el.classList.add("new");
  if (X && X.FX && X.FX.radioSound) X.FX.radioSound();
}

export function pingUpdate(dt) {
  if (!X || !MARKS.size) return; const cam = X.camera(), P = X.player(), over = X.S && X.S.over;
  for (const [k, m] of MARKS) {
    m.t -= dt; if (m.t <= 0 || over) { m.el.remove(); if (m.c) m.c.remove(); MARKS.delete(k); continue; }
    // (and on the compass, a small diamond under the strip, while it's within the strip's reach)
    const box = document.getElementById("compassBox");
    if (box) { if (!m.c) { m.c = document.createElement("div"); m.c.className = "pingC"; box.appendChild(m.c); } m.c.classList.toggle("foe", !!m.foe);
      _w.copy(m.p).sub(cam.position).applyQuaternion(_q.copy(cam.quaternion).invert()); const a = Math.atan2(_w.x, -_w.z) * 180 / Math.PI;
      if (Math.abs(a) > 48) m.c.style.display = "none"; else { m.c.style.display = ""; m.c.style.left = `calc(50% + ${(a * 4).toFixed(1)}px)`; m.c.style.opacity = Math.min(1, m.t / 1.5).toFixed(2); } }
    _v.copy(m.p); _v.y += m.foe ? 2.2 : 0.4; const d = P ? P.pos.distanceTo(m.p) : 0; _v.project(cam);
    // (behind you: held to the bottom edge, on the side it's on, so you know to turn)
    let x = _v.x, y = _v.y; if (_v.z > 1) { x = -Math.sign(x || 1); y = -0.85; }
    x = Math.max(-0.95, Math.min(0.95, x)); y = Math.max(-0.9, Math.min(0.9, y));
    m.el.style.left = ((x + 1) / 2 * innerWidth).toFixed(1) + "px"; m.el.style.top = ((1 - y) / 2 * innerHeight).toFixed(1) + "px";
    const who = [m.n, m.foe ? "CONTACT" : ""].filter(Boolean).join(" · "), words = (who ? who + " · " : "") + Math.round(d) + " M";
    const sp = m.el.lastChild; if (sp.textContent !== words) sp.textContent = words;
    m.el.style.opacity = Math.min(1, m.t / 1.5).toFixed(2);
  }
}
