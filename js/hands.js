// PEACEKEEPER — gloved hands with fingers. The Reckoning rig's hands are closed fists with no finger bones, so each hand
// here is a glove of its own: a padded palm, four fingers of three joints and a thumb, set on the hand bone each frame
// (the arm's IK has already put the bone where the hand holds the gun and turned it). The fingers close round what's
// held as Reckoning's first-person arms close theirs (fparms.js): joint by joint, knuckle first, each bent in a little
// at a time until the next joint lies on the surface — never into it. Fitted once and kept: the hand lies the same way
// on the same grip frame after frame.
//
// The hand's frame (the bone's, as ik() sets it): +Y from the wrist to the knuckles, +Z out of the back of the hand,
// the thumb on -X for the right hand and +X for the left. The palm's surface is at z -0.015.
import * as THREE from "three";

const D = Math.PI / 180;
// knuckle offsets across the hand (thumb side first), lengths of the three bones, thickness — a man's hand in a glove
const FING = {
  index:  { x: 0.027, y: 0.093, len: [0.043, 0.026, 0.021], r: 0.0094 },
  middle: { x: 0.009, y: 0.097, len: [0.047, 0.029, 0.022], r: 0.0097 },
  ring:   { x: -0.009, y: 0.093, len: [0.044, 0.027, 0.021], r: 0.0093 },
  pinky:  { x: -0.025, y: 0.084, len: [0.034, 0.021, 0.018], r: 0.0084 },
};
const THUMB = { len: [0.042, 0.032, 0.026], r: 0.0108 };

let MAT = null, PAD = null, MAT_IN = null;
function mats() {
  if (MAT) return;
  // (tactical gloves in coyote tan — black ones read as part of the black rifle they hold — with darker synthetic-leather palms and pads)
  MAT = new THREE.MeshStandardMaterial({ color: 0x6a5840, roughness: 0.9 });
  PAD = new THREE.MeshStandardMaterial({ color: 0x4a3e30, roughness: 0.76 });
}
const seg = (len, r, mat) => { const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 0.6), 4, 10); g.translate(0, len / 2, 0); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; };

// opts.thumb: { dir, axis } in the hand's frame (x across the knuckles toward the thumb's side for t = 1, y along the
// fingers, z the back of the hand) — a support hand's thumb laid along the side of a handguard instead of across the palm
export function makeGlove(side, opts = {}) {
  mats();
  const t = side === "R" ? -1 : 1;   // which way the thumb is
  const root = new THREE.Group(); root.matrixAutoUpdate = true;
  // the palm: a rounded slab, fuller at the heel and the ball of the thumb, a padded knuckle guard on the back
  const palm = new THREE.Mesh(roundSlab(0.084, 0.098, 0.03), MAT); palm.position.set(0, 0.05, 0); palm.castShadow = palm.receiveShadow = true; root.add(palm);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), PAD); heel.scale.set(1.9, 1.3, 0.6); heel.position.set(-t * 0.004, 0.03, -0.01); root.add(heel);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), PAD); ball.scale.set(1.1, 1.6, 0.8); ball.position.set(t * 0.024, 0.036, -0.008); root.add(ball);
  const guard = new THREE.Mesh(roundSlab(0.07, 0.022, 0.01), MAT); guard.position.set(0, 0.087, 0.014); root.add(guard);
  // the cuff, closed round the wrist with its tab
  // (the wrist: a short collar from the hand into the cuff — the cuff itself is on the forearm, with the sleeve, so it
  //  stays in line with the arm however the wrist bends)
  const cuff = new THREE.Mesh(gauntlet(), MAT_IN || (MAT_IN = Object.assign(MAT.clone(), { side: THREE.DoubleSide }))); cuff.castShadow = cuff.receiveShadow = true; root.add(cuff);
  const tab = new THREE.Mesh(roundSlab(0.03, 0.022, 0.006), PAD); tab.position.set(0, 0.002, 0.026); root.add(tab);
  const G = { root, side, t, fingers: {}, fitted: false };
  for (const [name, F] of Object.entries(FING)) {
    const chain = []; let parent = root;
    for (let i = 0; i < 3; i++) {
      const j = new THREE.Group();
      if (i === 0) j.position.set(t * F.x, F.y, -0.002); else j.position.set(0, F.len[i - 1], 0);
      parent.add(j);
      const m = seg(F.len[i], F.r * (1 - i * 0.06), i === 2 ? PAD : MAT); j.add(m);
      chain.push({ j, len: F.len[i], r: F.r, q0: j.quaternion.clone(), axis: new THREE.Vector3(-1, 0, 0) });
      parent = j;
    }
    G.fingers[name] = chain;
  }
  // the thumb: from the ball of the hand, out and forward along the palm's side; it closes across the palm
  { const base = new THREE.Group(); base.position.set(t * 0.03, 0.03, -0.01); root.add(base);
    const T0 = opts.thumb, dir = (T0 ? new THREE.Vector3(t * T0.dir[0], T0.dir[1], T0.dir[2]) : new THREE.Vector3(t * 0.62, 0.72, -0.32)).normalize(), back = new THREE.Vector3(0, 0, 1);
    const z = back.clone().addScaledVector(dir, -back.dot(dir)).normalize(), x = new THREE.Vector3().crossVectors(dir, z);
    base.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, z));
    const chain = []; let parent = base;
    // (its bend: down toward the palm and in toward the fingers)
    const axis = (T0 && T0.axis ? new THREE.Vector3(T0.axis[0], T0.axis[1], -t * T0.axis[2]) : new THREE.Vector3(-1, 0, -t * 0.55)).normalize();
    for (let i = 0; i < 3; i++) {
      const j = new THREE.Group(); if (i > 0) j.position.set(0, THUMB.len[i - 1], 0); parent.add(j);
      j.add(seg(THUMB.len[i], THUMB.r * (1 - i * 0.07), i === 2 ? PAD : MAT));
      chain.push({ j, len: THUMB.len[i], r: THUMB.r, q0: j.quaternion.clone(), axis }); parent = j;
    }
    G.fingers.thumb = chain; }
  return G;
}

function gauntlet() {
  const ny = 8, na = 24, pos = [], idx = [];
  for (let i = 0; i <= ny; i++) {
    const t = i / ny, y = -0.012 + t * 0.027;
    // (snug over the sleeve's end — 3.85 cm round at the back, only a few millimetres over the sleeve's 3.6 — easing
    //  to the hand's 3.7 x 2.6 cm at the front; the back edge turned in onto the sleeve, no flare)
    const rx = 0.031 + (0.036 - 0.031) * t, rz = 0.026 + (0.026 - 0.026) * t, lip = 0;
    for (let j = 0; j < na; j++) { const a = j / na * Math.PI * 2; pos.push((rx + lip) * Math.sin(a), y, (rz + lip) * Math.cos(a)); }
  }
  for (let i = 0; i < ny; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na, c = a + na, d = b + na; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function roundSlab(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d, 6, 6, 3), p = g.attributes.position, r = Math.min(d / 2, 0.012), v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(Math.max(-(w / 2 - r), Math.min(w / 2 - r, v.x)), Math.max(-(h / 2 - r), Math.min(h / 2 - r, v.y)), Math.max(-(d / 2 - r), Math.min(d / 2 - r, v.z)));
    const dv = v.clone().sub(c); if (dv.lengthSq() > 1e-12) v.copy(c).addScaledVector(dv.normalize(), r); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}

// put the glove on the hand bone: its world position and turn, without the bone's scale
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
export function wearGlove(G, bone) {
  bone.updateWorldMatrix(true, false); bone.matrixWorld.decompose(_p, _q, _s);
  G.root.position.copy(_p); G.root.quaternion.copy(_q); G.root.updateMatrixWorld(true);
}

// close the fingers round a surface. `dist(p)` is how far a world point is outside what's held (negative inside).
// `fixed` gives angles (degrees, knuckle to tip) for fingers that keep a set shape instead — the trigger finger laid
// straight along the receiver; `most` caps any joint
const _w = new THREE.Vector3(), _tip = new THREE.Vector3();
export function wrap(G, dist, { fixed = {}, most = 100, step = 2 } = {}) {
  for (const [name, chain] of Object.entries(G.fingers)) {
    for (const c of chain) c.j.quaternion.copy(c.q0);
    G.root.updateMatrixWorld(true);
    if (fixed[name]) { const f = fixed[name];
      // (abd: the knuckle turned sideways toward the thumb first — the trigger finger laid forward along the gun)
      chain.forEach((c, i) => { c.j.quaternion.copy(c.q0); if (i === 0 && f.abd) c.j.quaternion.multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -G.t * f.abd * D)); c.j.quaternion.multiply(_q.setFromAxisAngle(c.axis, f.bend[i] * D)); });
      continue; }
    chain.forEach((c, i) => {
      let a = 0;
      // (a joint that starts inside what's held — a thumb laid on its side — opens out until it's clear of it first)
      const touching = () => { c.j.updateMatrixWorld(true); _tip.set(0, c.len, 0).applyMatrix4(c.j.matrixWorld); _w.set(0, c.len * 0.5, 0).applyMatrix4(c.j.matrixWorld); return Math.min(dist(_tip), dist(_w)); };
      c.j.quaternion.copy(c.q0); if (touching() < c.r * 0.75) {
        for (a = 0; a >= -45; a -= step) { c.j.quaternion.copy(c.q0).multiply(_q.setFromAxisAngle(c.axis, a * D)); if (touching() >= c.r * 0.9) break; }
        c.j.quaternion.copy(c.q0).multiply(_q.setFromAxisAngle(c.axis, a * D)); c.j.updateMatrixWorld(true); return;
      }
      for (; a <= most; a += step) {
        c.j.quaternion.copy(c.q0).multiply(_q.setFromAxisAngle(c.axis, a * D)); c.j.updateMatrixWorld(true);
        // (the far end of this bone: if it's touching, stop)
        _tip.set(0, c.len, 0).applyMatrix4(c.j.matrixWorld);
        _w.set(0, c.len * 0.5, 0).applyMatrix4(c.j.matrixWorld);
        if (dist(_tip) < c.r * 0.9 || dist(_w) < c.r * 0.9) break;
      }
      // (a joint never bent back, and the outer joints follow the first a little even when it's already touching:
      //  a hand round a grip, not fingers sticking out straight from the knuckles)
      if (i > 0 && a < 12) a = Math.max(a, 12);
      c.j.quaternion.copy(c.q0).multiply(_q.setFromAxisAngle(c.axis, Math.min(a, most) * D)); c.j.updateMatrixWorld(true);
    });
  }
  G.fitted = true;
}

// a distance to a cylinder (point A, unit axis U, radius r) — in world space
export function cylDist(A, U, r) {
  const d = new THREE.Vector3();
  return p => { d.copy(p).sub(A); d.addScaledVector(U, -d.dot(U)); return d.length() - r; };
}
// a distance to a box in a frame (matrix M's inverse takes world to the box's frame; half sizes h; corners rounded rr)
export function boxDist(Minv, h, rr = 0.004) {
  const q = new THREE.Vector3();
  return p => { q.copy(p).applyMatrix4(Minv); const dx = Math.max(Math.abs(q.x) - h.x + rr, 0), dy = Math.max(Math.abs(q.y) - h.y + rr, 0), dz = Math.max(Math.abs(q.z) - h.z + rr, 0);
    const inside = Math.min(Math.max(Math.abs(q.x) - h.x, Math.abs(q.y) - h.y, Math.abs(q.z) - h.z), 0); return Math.hypot(dx, dy, dz) + inside - rr; };
}

// a distance to the surface of a model itself (the gun's own triangles, not a box standing in for them): its surface
// sampled every few millimetres into a grid of 1 cm cells, in the model's own frame; how far a world point is from the
// nearest sample. Far points (over 2 cm) all read 0.03. Made once; `obj`'s matrixWorld read at each call.
export function meshDist(obj, spacing = 0.0032) {
  const pts = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), inv = new THREE.Matrix4();
  obj.updateMatrixWorld(true); inv.copy(obj.matrixWorld).invert();
  obj.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const g = o.geometry, p = g.attributes.position, idx = g.index, m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(p, i0).applyMatrix4(m); b.fromBufferAttribute(p, i1).applyMatrix4(m); c.fromBufferAttribute(p, i2).applyMatrix4(m);
      const e = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), k = Math.max(1, Math.ceil(e / spacing));
      for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
        const s = u / k, t = v / k; pts.push(a.x + (b.x - a.x) * s + (c.x - a.x) * t, a.y + (b.y - a.y) * s + (c.y - a.y) * t, a.z + (b.z - a.z) * s + (c.z - a.z) * t);
      }
    }
  });
  const C = 0.01, cells = new Map(), key = (x, y, z) => x + "," + y + "," + z;
  for (let i = 0; i < pts.length; i += 3) { const k = key(Math.floor(pts[i] / C), Math.floor(pts[i + 1] / C), Math.floor(pts[i + 2] / C)); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(i); }
  const q = new THREE.Vector3(), wi = new THREE.Matrix4();
  const f = p => {
    wi.copy(obj.matrixWorld).invert(); q.copy(p).applyMatrix4(wi);
    const cx = Math.floor(q.x / C), cy = Math.floor(q.y / C), cz = Math.floor(q.z / C); let best = 0.03 * 0.03;
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) {
      const l = cells.get(key(cx + dx, cy + dy, cz + dz)); if (!l) continue;
      for (const i of l) { const ex = pts[i] - q.x, ey = pts[i + 1] - q.y, ez = pts[i + 2] - q.z, d = ex * ex + ey * ey + ez * ez; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  };
  f.count = pts.length / 3; return f;
}

// seat the palm on what's held: try the hand turned a little every way about the wrist (flexed, rolled, tipped toward
// the thumb or the little finger), each moved straight in along the palm until its first point touches; keep the one
// that leaves the least gap under the palm. Returns the turn (in the hand's own frame) and the move (world), for the
// arm's IK to take up — the wrist and the forearm follow the hand, the glove isn't slid off its arm.
const PALM = [[0, 0.028], [0, 0.05], [0, 0.075], [0.026, 0.04], [-0.026, 0.04], [0.026, 0.07], [-0.026, 0.07]];
export function seatPalm(G, dist) {
  const R = G.root, W = R.position.clone(), Q = R.quaternion.clone(), e = new THREE.Euler(), aq = new THREE.Quaternion(), wq = new THREE.Quaternion();
  const p = new THREE.Vector3(), nrm = new THREE.Vector3();
  let best = null;
  for (let ax = -50; ax <= 50; ax += 5) for (let ay = -45; ay <= 45; ay += 5) for (let az = -25; az <= 25; az += 5) {
    aq.setFromEuler(e.set(ax * D, ay * D, az * D)); wq.copy(Q).multiply(aq);
    nrm.set(0, 0, -1).applyQuaternion(wq);
    // (how far each point of the palm is from the gun, measured along the palm's normal by stepping in)
    let t = 0.04;
    for (const [x, y] of PALM) {
      for (let s = 0; s < 0.04; s += 0.0015) { p.set(x, y, -0.015).applyQuaternion(wq).add(W).addScaledVector(nrm, s); if (dist(p) < 0.0025) { t = Math.min(t, s); break; } }
    }
    if (t >= 0.04) continue;
    let gap = 0;
    for (const [x, y] of PALM) { p.set(x, y, -0.015).applyQuaternion(wq).add(W).addScaledVector(nrm, t); gap += Math.min(0.03, dist(p)); }
    const score = gap + (Math.abs(ax) + Math.abs(ay) + Math.abs(az)) * 0.00004 + t * 0.15;
    if (!best || score < best.score) best = { score, q: aq.clone(), move: nrm.clone().multiplyScalar(t), gap, t, ang: [ax, ay, az] };
  }
  return best;
}
