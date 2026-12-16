// PEACEKEEPER — what a shot looks and sounds like: the muzzle flash (a star of fire at the muzzle, flame jetting along
// the bore, a moment's light, a wisp of smoke after; small and dull through a suppressor, big through a compensator),
// the brass thrown out of the right side, the tracer, the puff where it strikes (dust off earth, grit off plaster,
// sparks off metal, splinters off wood, a dark spray off a man), and the report: real recordings of each gun (The Free
// Firearm Sound Library, CC0) — the close take near, the mid-distance take farther off, duller and later with distance,
// and through a suppressor the blast filtered down and its echo cut short.
import * as THREE from "three";

const Q = new URLSearchParams(location.search);
let scene, cam;
const live = [];
let ground = () => 0;
export function initFx(s, c, groundAt) {
  scene = s; cam = c; if (groundAt) ground = groundAt;
  // a few lights for muzzle flashes, always in the scene (so no shader ever recompiles when one fires)
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(l); LIGHTS.push(l); }
}
const LIGHTS = []; let li = 0;
const glowTex = (() => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const c = cv.getContext("2d");
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(0.25, "rgba(255,200,110,.9)"); g.addColorStop(1, "rgba(255,120,30,0)");
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.globalCompositeOperation = "lighter"; c.strokeStyle = "rgba(255,220,150,.9)"; c.lineWidth = 3;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; c.beginPath(); c.moveTo(32, 32); c.lineTo(32 + Math.cos(a) * 31, 32 + Math.sin(a) * 31); c.stroke(); }
  return new THREE.CanvasTexture(cv);
})();
const puffTex = (() => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const c = cv.getContext("2d");
  for (let i = 0; i < 9; i++) { const x = 32 + (Math.random() - 0.5) * 22, y = 32 + (Math.random() - 0.5) * 22, r = 10 + Math.random() * 12;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
  return new THREE.CanvasTexture(cv);
})();
const flashMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const tracerGeo = (() => { const g = new THREE.CylinderGeometry(0.008, 0.008, 1, 4, 1, true); g.rotateX(Math.PI / 2); return g; })();

// the flame jetting out along the bore, seen from the side: hot white at the muzzle, orange and ragged to its tip
const sideTex = (() => {
  const W = 256, H = 96, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 70; i++) {
    const t = Math.random(), x = t * W * 0.92, w = (1 - t) * 0.5 + 0.12, y = H / 2 + (Math.random() - 0.5) * H * 0.55 * w * (0.4 + t), r = H * 0.4 * w * (0.5 + Math.random() * 0.6);
    const g = c.createRadialGradient(x, y, 0, x, y, r), hot = t < 0.25;
    g.addColorStop(0, hot ? "rgba(255,250,225,.55)" : "rgba(255,190,90,.38)"); g.addColorStop(0.5, hot ? "rgba(255,200,110,.3)" : "rgba(255,120,30,.18)"); g.addColorStop(1, "rgba(255,90,10,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  // (fade out toward the tip and along the edges)
  c.globalCompositeOperation = "destination-in"; const f = c.createLinearGradient(0, 0, W, 0); f.addColorStop(0, "#fff"); f.addColorStop(0.6, "rgba(255,255,255,.8)"); f.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = f; c.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
// the star at the muzzle, seen head-on: a bright core and four to six ragged petals
const starTex = (() => {
  const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"); c.globalCompositeOperation = "lighter";
  const core = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.22); core.addColorStop(0, "rgba(255,255,240,1)"); core.addColorStop(0.5, "rgba(255,215,140,.7)"); core.addColorStop(1, "rgba(255,140,40,0)");
  c.fillStyle = core; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + (Math.random() - 0.5) * 0.5, L = S * (0.3 + Math.random() * 0.18);
    for (let k = 0; k < 10; k++) { const d = L * k / 10, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, r = S * 0.07 * (1 - k / 11);
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,220,150,.45)"); g.addColorStop(1, "rgba(255,120,30,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const sideMat = new THREE.MeshBasicMaterial({ map: sideTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
const starMat = new THREE.SpriteMaterial({ map: starTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
const sideGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateY(-Math.PI / 2); g.translate(0, 0, 0.5); const g2 = g.clone(); g2.rotateZ(Math.PI / 2);
  // (two planes crossed along the bore, their uv's u running out from the muzzle)
  const m = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
  for (const gg of [g, g2]) { const o = pos.length / 3, p = gg.attributes.position, u = gg.attributes.uv; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(p.getZ(i), u.getY(i)); } for (const i of gg.index.array) idx.push(o + i); }
  m.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); return m; })();
const _z = new THREE.Vector3(0, 0, 1);
// a shot's flash at the muzzle `at`, the bore along `dir`. size: the gun's (a G3's long fireball, a pistol's short
// one); k: what the muzzle device leaves of it (a suppressor almost nothing, a compensator more)
// co-op: a blast, a whistle, a machine gun's or a cannon's round, as it happens here, passed on to the other players
// (coop.js); soldiers' own rifle shots go with their men, not this way
let NETFX = null;
export const netFx = fn => { NETFX = fn; };
export function sendFx(ev) { if (NETFX) NETFX(ev); }
export function flash(at, dir, size = 1, k = 1) {
  if (k > 0.05) {
    const g = new THREE.Group(); g.position.copy(at); g.quaternion.setFromUnitVectors(_z, dir); g.rotateZ(Math.random() * Math.PI);
    const L = (0.26 + Math.random() * 0.16) * size * Math.min(1.25, k), W = L * (0.4 + Math.random() * 0.15) * (k > 1 ? 1.4 : 1);
    const m = new THREE.Mesh(sideGeo, sideMat); m.scale.set(W, W, L); m.frustumCulled = false; g.add(m); scene.add(g);
    live.push({ o: g, t: 0, life: 0.05, kind: "flame" });
    const s = new THREE.Sprite(starMat); s.position.copy(at).addScaledVector(dir, 0.03); s.scale.setScalar((0.2 + Math.random() * 0.14) * size * Math.min(1.3, k)); s.material.rotation = Math.random() * 6; scene.add(s);
    live.push({ o: s, t: 0, life: 0.04, kind: "flash" });
  }
  const l = LIGHTS[li++ % LIGHTS.length]; l.position.copy(at).addScaledVector(dir, 0.2); l.distance = 9; l.intensity = 16 * Math.min(1.2, k) * size; live.push({ l, t: 0, life: 0.06, kind: "light", i0: l.intensity });
  // the wisp of smoke left hanging at the muzzle
  if (cam.position.distanceTo(at) < 60) smoke(at.clone().addScaledVector(dir, 0.12), dir, k < 0.2 ? 0.5 : 1);
}
const smokeTex = (() => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const c = cv.getContext("2d");
  for (let i = 0; i < 12; i++) { const x = 32 + (Math.random() - 0.5) * 26, y = 32 + (Math.random() - 0.5) * 26, r = 8 + Math.random() * 14;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,255,255,.4)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
  return new THREE.CanvasTexture(cv);
})();
function smoke(at, dir, k) {
  const m = new THREE.SpriteMaterial({ map: smokeTex, color: 0xb8b4ac, transparent: true, opacity: 0, depthWrite: false });
  const s = new THREE.Sprite(m); s.position.copy(at); s.scale.setScalar(0.08); s.material.rotation = Math.random() * 6; scene.add(s);
  live.push({ o: s, t: 0, life: 1.4 + Math.random() * 0.8, kind: "smoke", v: dir.clone().multiplyScalar(0.7).add(new THREE.Vector3(0, 0.25, 0)), a: 0.22 * k, grow: 0.5 + Math.random() * 0.3 });
}
// ---------------------------------------------------------------------------------------------------- brass
// each round's case thrown out of the ejection port to his right, tumbling, bouncing once or twice where it lands
const brassMat = new THREE.MeshStandardMaterial({ color: 0xb48a3c, roughness: 0.32, metalness: 0.95 });
const brassGeo = { rifle: (() => { const g = new THREE.CylinderGeometry(0.0048, 0.0048, 0.045, 8); return g; })(), pistol: new THREE.CylinderGeometry(0.006, 0.006, 0.023, 8) };
const BRASS = []; let bi = 0;
export function brass(at, right, up, back, kind = "rifle") {
  if (cam.position.distanceTo(at) > 25) return;
  let b = BRASS[bi % 48];
  if (!b) { b = { m: new THREE.Mesh(brassGeo.rifle, brassMat) }; b.m.castShadow = true; BRASS[bi % 48] = b; }
  bi++; b.m.geometry = brassGeo[kind] || brassGeo.rifle; scene.add(b.m); b.m.position.copy(at);
  b.v = right.clone().multiplyScalar(2.2 + Math.random() * 1.2).addScaledVector(up, 1.2 + Math.random() * 0.9).addScaledVector(back, 0.4 + Math.random() * 0.5);
  b.w = new THREE.Vector3(Math.random() * 30 - 15, Math.random() * 30 - 15, Math.random() * 30 - 15); b.t = 0; b.bounces = 0; b.live = true;
}
function updateBrass(dt) {
  for (const b of BRASS) { if (!b || !b.live) continue; b.t += dt;
    if (b.t > 5) { b.live = false; scene.remove(b.m); continue; }
    if (b.bounces > 2) continue;
    b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt;
    const g = ground(b.m.position.x, b.m.position.z) + 0.005;
    if (b.m.position.y < g) { b.m.position.y = g; b.v.y = -b.v.y * 0.35; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.4); b.bounces++;
      if (b.bounces === 1) tink(b.m.position); if (b.bounces > 2) b.m.rotation.set(Math.PI / 2, b.m.rotation.y, 0); }
  }
}
// a tracer from a to b, flying at bullet speed (a streak 3 m long)
export function tracer(a, b) {
  const m = new THREE.Mesh(tracerGeo, tracerMat); m.scale.set(1, 1, 2.2); m.position.copy(a); m.lookAt(b); scene.add(m);
  live.push({ o: m, t: 0, life: a.distanceTo(b) / 600, kind: "tracer", a: a.clone(), b: b.clone() });
}
const IMPACT = { dirt: [0x6b5a43, 1.2, 0], wall: [0xbab3a3, 0.9, 0], wood: [0x6e5a40, 0.7, 0], metal: [0x999999, 0.3, 1], flesh: [0x4a0a08, 0.45, 0] };
export function impact(at, normal, kind = "dirt") {
  const [col, size, sparks] = IMPACT[kind] || IMPACT.dirt;
  for (let i = 0; i < (kind === "flesh" ? 2 : 3); i++) {
    const m = new THREE.SpriteMaterial({ map: puffTex, color: col, transparent: true, opacity: 0.8, depthWrite: false });
    const s = new THREE.Sprite(m); s.position.copy(at).addScaledVector(normal, 0.05); s.scale.setScalar(0.15 * size); scene.add(s);
    const v = normal.clone().multiplyScalar(0.6 + Math.random() * 1.2).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.8, (Math.random() - 0.5) * 0.6));
    live.push({ o: s, t: 0, life: 0.5 + Math.random() * 0.6, kind: "puff", v, grow: size * (0.9 + Math.random() * 0.8) });
  }
  if (sparks) for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(flashMat); s.position.copy(at); s.scale.setScalar(0.04); scene.add(s);
    live.push({ o: s, t: 0, life: 0.18, kind: "spark", v: normal.clone().multiplyScalar(3).add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4)) });
  }
}
// ---------------------------------------------------------------------------------------------------- blood
// a hit: a mist where the round goes in, droplets thrown on along its line that fall and spatter where they land;
// the dead: a pool that spreads under them, slowly, and stays. Ground marks are flat, irregular, darkening as they dry
const bloodTex = (() => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128; const c = cv.getContext("2d");
  const blob = (x, y, r, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.7, `rgba(255,255,255,${a})`); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  blob(64, 64, 34, 1); for (let i = 0; i < 14; i++) { const a = Math.random() * 7, d = 18 + Math.random() * 22; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + Math.random() * 14, 1); }
  for (let i = 0; i < 26; i++) { const a = Math.random() * 7, d = 40 + Math.random() * 22; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1.5 + Math.random() * 3, 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const BLOODC = new THREE.Color(0x480604), BLOOD_FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const MARKS = []; const MAX_MARKS = 160;
function mark(at, r, grow = 0) {
  const m = new THREE.MeshStandardMaterial({ map: bloodTex, color: BLOODC, transparent: true, depthWrite: false, roughness: 0.35, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0.9 });
  const o = new THREE.Mesh(BLOOD_FLAT, m); o.position.set(at.x, surface(at.x, at.z) + 0.012 + (MARKS.length % 40) * 2e-4, at.z); o.rotation.y = Math.random() * 7; o.receiveShadow = true;
  o.scale.setScalar(grow ? 0.1 : r * 2); scene.add(o);   // (r: the mark's radius; the plane is a metre across)
  const M = { o, r, grow, t: 0 }; MARKS.push(M);
  if (MARKS.length > MAX_MARKS) { const old = MARKS.shift(); scene.remove(old.o); old.o.material.dispose(); }
  return M;
}
// (the drawn ground under a point: the floors and paths sit a few centimetres off the height field)
const surface = (x, z) => ground(x, z) + 0.06;
const drops = [];
export function blood(at, dir, k = 1) {
  for (let i = 0; i < 3; i++) {
    const m = new THREE.SpriteMaterial({ map: puffTex, color: 0x6e0b08, transparent: true, opacity: 0.85, depthWrite: false });
    const s = new THREE.Sprite(m); s.position.copy(at); s.scale.setScalar(0.08); scene.add(s);
    const v = dir.clone().multiplyScalar(0.8 + Math.random() * 1.4).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.4, (Math.random() - 0.5) * 0.5));
    live.push({ o: s, t: 0, life: 0.35 + Math.random() * 0.3, kind: "puff", v, grow: 0.35 * k * (0.7 + Math.random() * 0.6) });
  }
  const dm = new THREE.SpriteMaterial({ color: 0x4a0604, depthWrite: false });
  for (let i = 0; i < 9 * k; i++) {
    const s = new THREE.Sprite(dm); s.position.copy(at); s.scale.setScalar(0.012 + Math.random() * 0.014); scene.add(s);
    const v = dir.clone().multiplyScalar(1.5 + Math.random() * 3.5).add(new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.2, (Math.random() - 0.5) * 1.6));
    drops.push({ o: s, v, t: 0 });
  }
}
// (a pool under the dead: from where they lie, growing to its size over half a minute)
export function pool(at, r = 0.55) { return mark(at, r * (0.8 + Math.random() * 0.5), 1); }
function updateBlood(dt) {
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.t += dt; d.v.y -= 9.8 * dt; d.o.position.addScaledVector(d.v, dt);
    const g = ground(d.o.position.x, d.o.position.z); if (d.o.position.y <= g || d.t > 3) { if (d.o.position.y <= g + 0.05 && Math.random() < 0.7) mark(d.o.position, 0.05 + Math.random() * 0.09); scene.remove(d.o); drops.splice(i, 1); } }
  for (const M of MARKS) { if (M.t > 60) continue; M.t += dt;
    if (M.grow) M.o.scale.setScalar(2 * M.r * Math.min(1, 0.08 + Math.sqrt(M.t / 30)));
    M.o.material.color.copy(BLOODC).multiplyScalar(1 - Math.min(0.45, M.t / 120)); }
}
// how much light falls on smoke and dust: 1 by day, low under the moon. They're sprites, unlit, so without this a
// smoke screen at night glowed white like a lamp
let SHADE = 1;
export function shade(k) { SHADE = k; }
const SHADED = new Set(["puff", "smoke", "clod", "column"]);
export function updateFx(dt) {
  updateBrass(dt);
  updateBlood(dt);
  for (let i = live.length - 1; i >= 0; i--) {
    const f = live[i]; f.t += dt; const k = f.t / f.life;
    if (f.o && f.o.isSprite && SHADED.has(f.kind)) { if (!f.c0) f.c0 = f.o.material.color.clone(); f.o.material.color.copy(f.c0).multiplyScalar(SHADE); }
    if (k >= 1) { if (f.o) { scene.remove(f.o); if (f.kind === "puff" || f.kind === "smoke" || f.kind === "clod" || f.kind === "column") f.o.material.dispose(); } if (f.l) f.l.intensity = 0; live.splice(i, 1); continue; }
    if (f.kind === "flash") f.o.material.opacity = 1 - k;
    else if (f.kind === "flame") { f.o.scale.setScalar(1 + k * 0.6); }
    else if (f.kind === "light") f.l.intensity = f.i0 * (1 - k);
    else if (f.kind === "smoke") { f.o.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 1.6); f.v.y += dt * 0.08; f.o.scale.setScalar(0.08 + f.grow * Math.sqrt(k)); f.o.material.opacity = f.a * Math.min(1, k * 8) * (1 - k); }
    else if (f.kind === "tracer") f.o.position.lerpVectors(f.a, f.b, k);
    else if (f.kind === "puff") { f.o.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 2.5); f.v.y -= dt * 0.4; f.o.scale.setScalar(0.15 + f.grow * Math.sqrt(k)); f.o.material.opacity = 0.75 * (1 - k); }
    else if (f.kind === "spark") { f.o.position.addScaledVector(f.v, dt); f.v.y -= 9.8 * dt; }
    else if (f.kind === "clod") { f.o.position.addScaledVector(f.v, dt); f.v.y -= 9.8 * dt * 0.6; f.v.multiplyScalar(1 - dt * 0.8); f.o.scale.setScalar(0.5 + f.grow * Math.sqrt(k)); f.o.material.opacity = 0.9 * (1 - k * k); }
    else if (f.kind === "column") { f.o.position.addScaledVector(f.v, dt); if (f.drift) f.o.position.addScaledVector(f.drift, dt); f.v.multiplyScalar(Math.max(0, 1 - dt * (f.drag || 0.15))); f.o.scale.setScalar((f.base ?? 1) + f.grow * Math.sqrt(k)); f.o.material.opacity = f.a * Math.min(1, k * 10) * (1 - k); }
  }
}

// ---------------------------------------------------------------------------------------------------- sound
// The reports are recordings (sounds/guns: each gun's close take and mid-distance take, single shots cut from The Free
// Firearm Sound Library); the rest — wind, the snap of a round going past, clicks — is made here from noise.
// ?mute keeps it all silent (as on the menu).
let ctx = null, master = null, noise = null, verb = null, verbIn = null, deafLP = null, LIM = null;
const SHOTS = { ar: { near: 2, mid: 1 }, ak: { near: 4, mid: 1 }, g3: { near: 2, mid: 2 }, svd: { near: 4, mid: 3 }, pistol: { near: 2, mid: 2 },
  // (the Free Firearm Sound Library's Mosin-Nagant, Mossberg 500 and Benelli Nova, Carl Gustav M/45 (9 mm); the RPG's
  //  launch cut from "U.S. Paratroopers Fire Polish RPGs", US Army, public domain, Wikimedia Commons)
  mosin: { near: 3 }, shotgun: { near: 5 }, smg: { near: 4 }, rpg: { near: 2 },
  // (each gun its own: the L85 from the library's AR-15, the AK-12 from its AK-47 (a touch higher, the 5.45's crack),
  //  the Saiga from its Winchester Model 12)
  l85: { near: 2, mid: 2 }, ak12: { near: 4, mid: 2 }, saiga: { near: 2 },
  // (the library's M1917 Browning: the compound's machine guns)
  m1917: { near: 2 } };
const BUF = {};
function makeCtx() {
  if (ctx || Q.has("mute")) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  // (everything through a gentle limiter: a burst's tails pile up)
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.2;
  // (?tap, for tests: everything built and played as usual, but into an analyser and a silent output — nothing heard)
  if (Q.has("tap")) { const an = ctx.createAnalyser(); an.fftSize = 8192; const z = ctx.createGain(); z.gain.value = 0; lim.connect(an); an.connect(z); z.connect(ctx.destination); window.__tap = { an, ctx }; }
  else lim.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = 0.85;
  // (between them, the ears: wide open, till a blast close by stuffs them for a few seconds, deafen())
  deafLP = ctx.createBiquadFilter(); deafLP.type = "lowpass"; deafLP.frequency.value = 20000; deafLP.Q.value = 0.5; master.connect(deafLP); deafLP.connect(lim); LIM = lim;
  const n = ctx.sampleRate * 2; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  // (the fields' echo: a long, dark tail that distant shots are mostly made of)
  verb = ctx.createConvolver(); const L = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, L, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.6) * (i < 2400 ? 0 : 1); }
  verb.buffer = ir; verbIn = ctx.createBiquadFilter(); verbIn.type = "lowpass"; verbIn.frequency.value = 2400; verbIn.connect(verb);
  const vg = ctx.createGain(); vg.gain.value = 0.5; verb.connect(vg); vg.connect(master);
  return ctx;
}
// fetch and decode every gun's takes (during the loading screen)
export async function loadSounds() {
  if (!makeCtx()) return;
  const jobs = [];
  for (const [k, sets] of Object.entries(SHOTS)) { BUF[k] = { near: [], mid: [] };
    for (const [d, n] of Object.entries(sets)) for (let i = 0; i < n; i++) jobs.push(fetch(`sounds/guns/${k}_${d}_${i}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => BUF[k][d].push(b)).catch(e => console.warn("sound", k, d, i, e))); }
  for (const k of ["rifle", "pistol"]) jobs.push(fetch(`sounds/guns/reload_${k}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { RELOAD[k] = b; }).catch(e => console.warn("sound reload", k, e)));
  for (const k of HEAL_SET) jobs.push(fetch(`sounds/heal/${k}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { DRIVE["heal_" + k] = b; }).catch(e => console.warn("sound heal", k, e)));
  for (const k of RADIO_SET) jobs.push(fetch(`sounds/radio/${k}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { DRIVE["rd_" + k] = b; }).catch(e => console.warn("sound radio", k, e)));
  for (const k of NADE_SET) jobs.push(fetch(`sounds/nade/${k}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { DRIVE["nd_" + k] = b; }).catch(e => console.warn("sound grenade", k, e)));
  for (const k of DOOR_SET) jobs.push(fetch(`sounds/doors/${k}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { DRIVE["dr_" + k] = b; }).catch(e => console.warn("sound door", k, e)));
  for (const k of DRIVE_SET) jobs.push(fetch(`sounds/drive/${k}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { DRIVE[k] = b; }).catch(e => console.warn("sound drive", k, e)));
  for (const [k, n] of Object.entries(STEPS)) for (let i = 0; i < n; i++) jobs.push(fetch(`sounds/steps/${k}_${i}.ogg`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => (STEP[k] ||= []).push(b)).catch(e => console.warn("sound step", k, i, e)));
  await Promise.all(jobs);
}
// footsteps, recorded on each kind of ground (sounds/steps, made with ElevenLabs for the studio's Forester: Reckoning)
// (no wet steps: the user had the mud and water ones taken out; mud sounds as earth does, a stream's shallows as its bed)
const STEPS = { grass: 7, dirt: 8, wood: 8, stone: 8 }, STEP = {}, DRY = { mud: "dirt", water: "stone" };
// the vehicles' recordings (sounds/drive, made with ElevenLabs sound generation): each engine's idle and its run under
// load as loops, crossfaded by speed and pitched by the throttle; and the doors, the roof hatch, the starter, a skid
const DRIVE = {}, DRIVE_SET = ["hmv_idle", "hmv_drive", "tank_idle", "tank_drive", "m113_idle", "m113_drive", "track", "tyre", "door_open", "door_close", "hatch", "skid"];
// first aid heard: the wrapper torn, the gauze wound on, the tape or the strap (sounds/heal, made with ElevenLabs)
const HEAL_SET = ["tear", "wrap", "tape", "velcro"];
export function healSound(name, at, vol = 1) { driveSound("heal_" + name, at, vol); }
// the co-op voices (voice.js): each a voice heard where its man is, and the same voice through a radio handset — thin,
// boxed, a little broken up; the handset's key and squelch; the carrier's static while someone's on
const RADIO_SET = ["static", "key_on", "key_off", "squelch", "crackle", "grab"];
let RCURVE = null;
export function voiceChain(stream) {
  if (!ctx) return null; let src; try { src = ctx.createMediaStreamSource(stream); } catch (e) { return null; }
  const nearG = ctx.createGain(); nearG.gain.value = 0; const pan = ctx.createStereoPanner(); src.connect(nearG); nearG.connect(pan); pan.connect(master);
  if (!RCURVE) { RCURVE = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; RCURVE[i] = Math.tanh(x * 2.6) / Math.tanh(2.6); } }
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 480; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
  const mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1500; mid.gain.value = 6; const sh = ctx.createWaveShaper(); sh.curve = RCURVE;
  const rg = ctx.createGain(); rg.gain.value = 0; src.connect(hp); hp.connect(lp); lp.connect(mid); mid.connect(sh); sh.connect(rg); rg.connect(master);
  return { set(near, rad, at, brk = 0) { const t = ctx.currentTime; nearG.gain.setTargetAtTime(near * 1.4, t, 0.06); rg.gain.setTargetAtTime(rad * 0.9 * (1 - brk), t, brk ? 0.008 : 0.03); if (at && cam) pan.pan.setTargetAtTime(pan3(at), t, 0.06); },
    stop() { try { src.disconnect(); } catch (e) {} } };
}
export function radioKey(name, vol = 1) { driveSound("rd_" + name, null, vol); }
// (the crackle and pops of a signal under the static: more of it the farther off he is)
export function radioCrackle(key, level) { radioHiss("c:" + key, level, "crackle"); }
const HISS = new Map();
export function radioHiss(key, level, buf = "static") {
  if (!ctx || !DRIVE["rd_" + buf]) return; let h = HISS.get(key);
  if (!h) { if (!level) return; const s = ctx.createBufferSource(); s.buffer = DRIVE["rd_" + buf]; s.loop = true; const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(master);
    s.start(0, Math.random() * 4); h = { s, g, l: 0 }; HISS.set(key, h); }
  if (h.l === level) return; h.l = level; h.g.gain.setTargetAtTime(level, ctx.currentTime, 0.04); clearTimeout(h.off);
  if (!level) h.off = setTimeout(() => { if (h.l) return; try { h.s.stop(); } catch (e) {} HISS.delete(key); }, 500);
}
// (other modules' sounds — the men's callouts, callouts.js: decoded here, played from where they are, farther off
//  fainter, duller and partly in the fields' echo)
export async function decodeUrl(url) { if (!makeCtx()) return null; const a = await (await fetch(url)).arrayBuffer(); return ctx.decodeAudioData(a); }
export function playBuf(buf, at, vol = 1, maxD = 60) {
  if (!ctx || !buf || ctx.state !== "running") return null; const d = at ? cam.position.distanceTo(at) : 0; if (d > maxD) return null;
  const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.max(1800, 12000 - d * 160);
  const near = 0.5 * vol, k = Math.pow(1 + Math.max(0, d - 2) * 0.2, 1.4);
  const g = ctx.createGain(); g.gain.value = near / k; const p = ctx.createStereoPanner(); if (at) p.pan.value = pan3(at);
  src.connect(lp); lp.connect(g); g.connect(p); p.connect(master);
  if (verbIn && d > 8) { const vg = ctx.createGain(); vg.gain.value = Math.min(0.25, d / 160) * near / Math.sqrt(k); lp.connect(vg); vg.connect(verbIn); }
  src.start(); return src;
}
// the doors, the gates, the locks and the glass (doors.js)
// a grenade's: the pin and the spoon, the arm going over, and it landing on earth or on something hard
const NADE_SET = ["pin_0", "pin_1", "throw_0", "bounce_dirt_0", "bounce_dirt_1", "bounce_hard_0", "bounce_hard_1", "smoke_hiss"], NADE_PICK = { pin: ["pin_0", "pin_1"], throw: ["throw_0"], dirt: ["bounce_dirt_0", "bounce_dirt_1"], hard: ["bounce_hard_0", "bounce_hard_1"], hiss: ["smoke_hiss"] };
export function nadeSound(kind, at, vol = 1) { const L = NADE_PICK[kind]; if (L) driveSound("nd_" + L[Math.floor(Math.random() * L.length)], at, vol); }
const DOOR_SET = ["glass_0", "glass_1", "glass_2", "wdoor_open", "wdoor_close", "gate_open", "gate_close", "kick_0", "kick_1", "kick_break", "pick_0", "pick_set", "pick_slip", "pick_open", "locked"];
export function doorSound(name, at, vol = 1) { driveSound("dr_" + name, at, vol); }
export function driveSound(name, at, vol = 1) {
  if (!ctx || !DRIVE[name]) return;
  const d = at ? cam.position.distanceTo(at) : 0; if (d > 60) return;
  const src = ctx.createBufferSource(); src.buffer = DRIVE[name]; src.playbackRate.value = 0.95 + Math.random() * 0.1;
  const g = ctx.createGain(); g.gain.value = vol * 0.8 / (1 + d * 0.12); const p = ctx.createStereoPanner(); if (at) p.pan.value = pan3(at);
  src.connect(g); g.connect(p); p.connect(master); src.start();
}
function recordedEngine(pre, roll = null) {
  const out = ctx.createGain(); out.gain.value = 0; const p = ctx.createStereoPanner(); out.connect(p); p.connect(master);
  const send = ctx.createGain(); send.gain.value = 0.15; p.connect(send); send.connect(verbIn);
  let L = null;
  const make = () => { if (L || !DRIVE[pre + "_idle"] || !DRIVE[pre + "_drive"]) return L;
    L = [pre + "_idle", pre + "_drive", roll].filter(k => k && DRIVE[k]).map(k => { const s = ctx.createBufferSource(); s.buffer = DRIVE[k]; s.loop = true; const g = ctx.createGain(); g.gain.value = 0;
      s.connect(g); g.connect(out); s.start(0, Math.random() * 6); return { s, g }; }); return L; };
  return {
    at(pos, speed = 0, load = 0, k = 1, far = 1) {
      if (!make()) return;
      const d = cam.position.distanceTo(pos), t = ctx.currentTime, R = 40 * far, v = Math.min(0.75, R / (d + R * 0.4)) * k;   // (k: how loud close by; far: how far off it carries)
      out.gain.setTargetAtTime(v, t, 0.1); p.pan.setTargetAtTime(pan3(pos), t, 0.1);
      const run = Math.min(1, speed / 9 + load * 0.5);
      L[0].g.gain.setTargetAtTime(Math.cos(run * Math.PI / 2), t, 0.25); L[1].g.gain.setTargetAtTime(Math.sin(run * Math.PI / 2), t, 0.25);
      L[0].s.playbackRate.setTargetAtTime(1 + load * 0.15, t, 0.2); L[1].s.playbackRate.setTargetAtTime(0.85 + Math.min(1, speed / 16) * 0.3 + load * 0.08, t, 0.2);
      // (the ground: still, nothing; rolling, the tracks' clatter or the tyres' rumble, faster as she goes faster)
      if (L[2]) { L[2].g.gain.setTargetAtTime(Math.min(1, speed / 7) * 0.9, t, 0.2); L[2].s.playbackRate.setTargetAtTime(0.8 + Math.min(1, speed / 14) * 0.45, t, 0.2); }
    },
    stop() { const t = ctx.currentTime; out.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { if (L) for (const n of L) try { n.s.stop(); } catch {} out.disconnect(); }, 1500); },
  };
}
// a reload heard: the recording started so its magazine seats when the hand pushes it home (72% through the
// animation); a soldier's own close and dry, another man's quieter with distance
const RELOAD = {}, SEAT = { rifle: 1.048, pistol: 0.659 };
export function reloadSound(at, kind, dur, own = false) {
  if (kind === "shotgun") kind = "rifle";
  if (!ctx || !RELOAD[kind]) return;
  const d = own ? 0 : at.distanceTo(cam.position); if (d > 30) return;
  const src = ctx.createBufferSource(); src.buffer = RELOAD[kind];
  const g = ctx.createGain(); g.gain.value = own ? 0.75 : 0.6 / (1 + d * 0.35);
  src.connect(g); g.connect(master);
  const t0 = Math.max(0, dur * 0.72 - SEAT[kind]);
  src.start(ctx.currentTime + t0);
}
export function startAudio() {
  if (!makeCtx()) return;
  if (ctx.state === "suspended") ctx.resume();
  if (startAudio.wind) return; startAudio.wind = true;
  // wind over the fields, always there under everything
  const w = ctx.createBufferSource(); w.buffer = noise; w.loop = true; const wf = ctx.createBiquadFilter(); wf.type = "lowpass"; wf.frequency.value = 380; const wg = ctx.createGain(); wg.gain.value = 0.05;
  w.connect(wf); wf.connect(wg); wg.connect(master); w.start();
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
}
export function setVolume(v) { if (master) master.gain.value = v; }
// a shot at `at`. st: the gun as fitted (statsFor: its recordings, loudness, suppressor); own: the player's
export function shotSound(at, st, own = false) {
  if (!ctx || ctx.state !== "running") return;
  const set = BUF[st.snd] || BUF.ar; if (!set) return;
  const d = own ? 0 : cam.position.distanceTo(at), t = ctx.currentTime + Math.min(1.2, d / 343);
  const take = d < 38 || !set.mid.length ? set.near : set.mid; if (!take.length) return;
  const src = ctx.createBufferSource(); src.buffer = take[Math.floor(Math.random() * take.length)]; src.playbackRate.value = (0.96 + Math.random() * 0.08) * (st.pitch || 1);
  let node = src;
  const sup = st.suppressed, q = st.quiet || 1;
  // a suppressor: the blast filtered down (the crack of the round and the action's clatter are what's left)
  if (sup) { const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 220; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = q < 0.3 ? 2100 : 3000; lp.Q.value = 0.5;
    const pk = ctx.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = 1300; pk.gain.value = 5; node.connect(hp); hp.connect(lp); lp.connect(pk); node = pk; }
  // distance: the highs go first
  if (d > 30) { const air = ctx.createBiquadFilter(); air.type = "lowpass"; air.frequency.value = 1400 + 16000 * Math.exp(-(d - 30) / 120); node.connect(air); node = air; }
  const g = ctx.createGain(); node.connect(g);
  const base = (st.vol || 1) * (own ? 0.8 : Math.min(0.85, (d < 38 ? 14 : 34) / (d + 10))) * (sup ? q * 1.4 : 1);
  g.gain.setValueAtTime(base, t);
  if (sup) { g.gain.setValueAtTime(base, t + 0.05); g.gain.exponentialRampToValueAtTime(base * 0.03, t + 0.45); }
  const pan = ctx.createStereoPanner();
  const rel = at.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); pan.pan.value = own ? 0 : Math.max(-0.85, Math.min(0.85, rel.x / Math.max(1, Math.hypot(rel.x, rel.z))));
  g.connect(pan); pan.connect(master);
  // (farther off, more of it is the echo)
  const send = ctx.createGain(); send.gain.value = sup ? 0.08 : Math.min(1.2, 0.12 + d / 160); pan.connect(send); send.connect(verbIn);
  src.start(t); src.stop(t + src.buffer.duration + 0.1);
  // the action cycling, close to a suppressed gun (heard over what's left of the shot)
  if (sup && d < 12) clack(t + 0.012, own ? 0.22 : 0.12 * (1 - d / 12));
}
function clack(t, v) {
  for (const [dt, f] of [[0, 2600], [0.045, 1700]]) { const s = ctx.createBufferSource(); s.buffer = noise; const bf = ctx.createBiquadFilter(); bf.type = "bandpass"; bf.frequency.value = f; bf.Q.value = 3; const g = ctx.createGain();
    g.gain.setValueAtTime(v, t + dt); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.03); s.connect(bf); bf.connect(g); g.connect(master); s.start(t + dt, Math.random()); s.stop(t + dt + 0.05); }
}
// a case landing on the ground near you
function tink(at) {
  if (!ctx || ctx.state !== "running") return; const d = cam.position.distanceTo(at); if (d > 10) return; const t = ctx.currentTime;
  for (const f of [4200 + Math.random() * 900, 6900 + Math.random() * 900]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain();
    g.gain.setValueAtTime(0.018 * (1 - d / 10), t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.1); }
}
// a round going past close (snap) or striking near
export function snapSound(at) {
  if (!ctx) return; const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3200; f.Q.value = 1.2; const g = ctx.createGain();
  g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 0.06);
}
export function clickSound(kind = "reload") {
  if (!ctx) return; const t = ctx.currentTime;
  const steps = kind === "reload" ? [0, 0.55, 1.5, 1.75] : kind === "empty" ? [0] : [0];
  for (const dt of steps) { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2400 + Math.random() * 1200; f.Q.value = 4; const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, t + dt); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.035); s.connect(f); f.connect(g); g.connect(master); s.start(t + dt, Math.random()); s.stop(t + dt + 0.05); }
}
// a hit of yours landing: the dull smack of a round going in, not a tone — and no more than one each 90 ms, so a burst
// or a shell into a crowd doesn't pile them up into a din
let hitT = 0;
export function hitSound() {
  if (!ctx) return; const t = ctx.currentTime; if (t - hitT < 0.09) return; hitT = t;
  const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520; const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 0.09);
}
export function stepSound(at, run, ground = "grass", k = 1) {
  if (!ctx) return; const d = cam.position.distanceTo(at), R = run ? 32 : 22; if (d > R) return;
  const L = STEP[DRY[ground] || ground] || STEP.grass; if (!L || !L.length) return;
  // (never the same one twice running; run on, harder and a little quicker)
  let i = Math.floor(Math.random() * L.length); if (i === L.last && L.length > 1) i = (i + 1) % L.length; L.last = i;
  const s = ctx.createBufferSource(); s.buffer = L[i]; s.playbackRate.value = (run ? 1.06 : 0.97) * (0.95 + Math.random() * 0.1);
  const g = ctx.createGain(); g.gain.value = (run ? 0.3 : 0.17) * k * Math.pow(1 - d / R, 1.6) * ({ wood: 0.9, stone: 0.85, water: 1.1 }[ground] || 1);
  const p = ctx.createStereoPanner(); p.pan.value = d < 4 ? 0 : pan3(at); s.connect(g); g.connect(p); p.connect(master); s.start();
}

// ---------------------------------------------------------------------------------------------------- the war's other noises
// (made from noise and oscillators, as real ones are shaped: a blast's crack and its long low roll, a mortar round's
//  falling whistle, a drone's motor whine, a helicopter's blade-slap, a tank's engine and its tracks)
const pan3 = at => { const rel = at.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); return Math.max(-0.85, Math.min(0.85, rel.x / Math.max(1, Math.hypot(rel.x, rel.z)))); };
// a blast close to you: everything goes dull and far away, with a thin ringing over it, and comes back over a few seconds.
// k from 0 (just in range) to 1 (right beside it)
export function deafen(k) {
  if (!ctx || !deafLP || ctx.state !== "running" || k <= 0) return;
  const t = ctx.currentTime, f = deafLP.frequency, low = 20000 * Math.pow(0.012 + 0.2 * (1 - k), 1), hold = 0.4 + 1.6 * k;
  f.cancelScheduledValues(t); f.setValueAtTime(Math.min(f.value, 20000), t); f.exponentialRampToValueAtTime(Math.max(250, low), t + 0.03);
  f.setValueAtTime(Math.max(250, low), t + hold); f.exponentialRampToValueAtTime(20000, t + hold + 2.2 + 1.5 * k);
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = 3600 + Math.random() * 700;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025 * k, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0005, t + hold + 2.4 + 1.5 * k);
  o.connect(g); g.connect(LIM); o.start(t); o.stop(t + hold + 2.6 + 1.5 * k);
}
export function boomSound(at, size = 1) {
  if (!ctx || ctx.state !== "running") return;
  const d = cam.position.distanceTo(at), t = ctx.currentTime + Math.min(1.5, d / 343), v = Math.min(1, 26 * size / (d + 12));
  const out = ctx.createStereoPanner(); out.pan.value = pan3(at); out.connect(master);
  const send = ctx.createGain(); send.gain.value = Math.min(1.4, 0.3 + d / 120); out.connect(send); send.connect(verbIn);
  // the crack (gone with distance), the body, and the low roll under it
  for (const [f, q, a, dec, type] of [[2600, 0.7, d < 80 ? 0.9 : 0.2, 0.12, "bandpass"], [420, 0.8, 1, 0.6, "lowpass"], [90, 0.5, 1.3, 1.8 * Math.min(1.5, size), "lowpass"]]) {
    const s = ctx.createBufferSource(); s.buffer = noise; const bf = ctx.createBiquadFilter(); bf.type = type; bf.frequency.value = f * (d > 60 ? 0.7 : 1); bf.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * a, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
    s.connect(bf); bf.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dec + 0.1); }
  // (debris pattering down after a close one)
  if (d < 40) for (let i = 0; i < 9; i++) { const tt = t + 0.5 + Math.random() * 1.2, s = ctx.createBufferSource(); s.buffer = noise; const bf = ctx.createBiquadFilter(); bf.type = "bandpass"; bf.frequency.value = 900 + Math.random() * 2500; bf.Q.value = 2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.04 * (1 - d / 40), tt); g.gain.exponentialRampToValueAtTime(0.0005, tt + 0.05); s.connect(bf); bf.connect(g); g.connect(out); s.start(tt, Math.random()); s.stop(tt + 0.07); }
}
// a mortar round coming down: a falling whistle for `dur` seconds, louder the nearer it lands to you
export function whistleSound(at, dur = 1.6) {
  if (!ctx || ctx.state !== "running") return;
  const d = cam.position.distanceTo(at), t = ctx.currentTime, o = ctx.createOscillator(), bf = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(1350, t); o.frequency.exponentialRampToValueAtTime(520, t + dur);
  const n = ctx.createBufferSource(); n.buffer = noise; bf.type = "bandpass"; bf.Q.value = 9; bf.frequency.setValueAtTime(1350, t); bf.frequency.exponentialRampToValueAtTime(520, t + dur);
  const v = Math.min(0.12, 3 / (d + 20)); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const og = ctx.createGain(); og.gain.value = 0.35; o.connect(og); og.connect(g); n.connect(bf); bf.connect(g);
  const p = ctx.createStereoPanner(); p.pan.value = pan3(at); g.connect(p); p.connect(master);
  o.start(t); o.stop(t + dur); n.start(t, Math.random()); n.stop(t + dur);
}
// the radio: a squelch before a call
export function radioSound() {
  if (!ctx || ctx.state !== "running") return; const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noise; const bf = ctx.createBiquadFilter(); bf.type = "bandpass"; bf.frequency.value = 1900; bf.Q.value = 0.9; const g = ctx.createGain();
  g.gain.setValueAtTime(0.09, t); g.gain.setValueAtTime(0.09, t + 0.16); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.22); s.connect(bf); bf.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 0.25);
  const o = ctx.createOscillator(); o.frequency.value = 1050; const og = ctx.createGain(); og.gain.setValueAtTime(0.025, t + 0.24); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.32); o.connect(og); og.connect(master); o.start(t + 0.24); o.stop(t + 0.34);
}
// a running machine heard from where it is: kind "drone" (motor whine), "heli" (blade-slap and turbine), "tank" (diesel
// and track clatter). Returns { at(pos, speed), stop() }
export function engineLoop(kind) {
  if (!ctx) return { at() {}, stop() {} };
  const REC = { tank: ["tank", "track"], m113: ["m113", "track"], humvee: ["hmv", "tyre"] };
  if (REC[kind]) return recordedEngine(...REC[kind]);
  const out = ctx.createGain(); out.gain.value = 0; const p = ctx.createStereoPanner(); out.connect(p); p.connect(master);
  const send = ctx.createGain(); send.gain.value = 0.2; p.connect(send); send.connect(verbIn);
  const nodes = [];
  const osc = (type, f, v, into = out) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = v; o.connect(g); g.connect(into); o.start(); nodes.push(o); return o; };
  const nz = (type, f, q, v, into = out) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const bf = ctx.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q; const g = ctx.createGain(); g.gain.value = v; s.connect(bf); bf.connect(g); g.connect(into); s.start(0, Math.random()); nodes.push(s); return { s, bf, g }; };
  let pitch = [];
  if (kind === "drone") {
    // four motors a little out of tune with each other, through the props' hiss
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.7; bp.connect(out);
    for (const f of [212, 219, 226, 231]) pitch.push(osc("sawtooth", f, 0.05, bp));
    nz("bandpass", 3200, 0.8, 0.12);
  } else if (kind === "heli") {
    // the blade-slap: low noise beaten by the rotor (about 5 a second for two blades... a big rotor, four blades, ~17)
    const slap = nz("lowpass", 260, 0.7, 0.9), am = ctx.createGain(); am.gain.value = 0.5; slap.g.disconnect(); slap.g.connect(am); am.connect(out);
    const lfo = osc("sine", 17, 0.5, am.gain); void lfo;
    nz("bandpass", 2400, 3, 0.05); nz("bandpass", 1900, 6, 0.03);   // (the turbine's whine: a narrow hiss, not a tone)
  } else if (kind === "tank") {
    // the diesel's knock, low, and the tracks' clatter over it
    const die = nz("lowpass", 120, 1.2, 1.1), am = ctx.createGain(); am.gain.value = 0.6; die.g.disconnect(); die.g.connect(am); am.connect(out); const k = osc("square", 23, 0.35, am.gain); pitch.push(k);
    const tr = nz("bandpass", 1400, 2.5, 0.0, out), am2 = ctx.createGain(); am2.gain.value = 0; tr.g.disconnect(); tr.g.connect(am2); am2.connect(out); const k2 = osc("square", 9, 0.25, am2.gain); nodes.track = { am2, k2 };
  }
  const base = pitch.map(o => o.frequency.value);
  return {
    at(pos, speed = 0, load = 0, k = 1) {
      const d = cam.position.distanceTo(pos), t = ctx.currentTime;
      const R = kind === "drone" ? 9 : kind === "heli" ? 90 : 40, v = Math.min(kind === "heli" ? 0.9 : 0.6, R / (d + R * 0.4)) * (kind === "drone" ? 0.7 : 1) * k;
      out.gain.setTargetAtTime(v, t, 0.1); p.pan.setTargetAtTime(pan3(pos), t, 0.1);
      pitch.forEach((o, i) => o.frequency.setTargetAtTime(base[i] * (1 + load * 0.45), t, 0.15));
      if (nodes.track) { nodes.track.am2.gain.setTargetAtTime(Math.min(0.5, speed * 0.12), t, 0.2); nodes.track.k2.frequency.setTargetAtTime(4 + speed * 2.2, t, 0.2); }
    },
    stop() { const t = ctx.currentTime; out.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { for (const n of nodes) try { n.stop(); } catch {} out.disconnect(); }, 1500); },
  };
}
// an explosion at `at`: the fireball, its light, earth thrown up, and smoke left hanging and drifting up
export function blast(at, size = 1, earth = true) {
  const s = new THREE.Sprite(flashMat); s.position.copy(at); s.scale.setScalar(3.2 * size); scene.add(s); live.push({ o: s, t: 0, life: 0.18, kind: "flash" });
  const l = LIGHTS[li++ % LIGHTS.length]; l.position.copy(at).add(new THREE.Vector3(0, 1, 0)); l.distance = 40 * size; l.intensity = 900 * size; live.push({ l, t: 0, life: 0.3, kind: "light", i0: l.intensity });
  const n = Math.round(10 * size);
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: puffTex, color: earth ? (i % 3 ? 0x4e4334 : 0x2a2622) : 0x2b2927, transparent: true, opacity: 0.9, depthWrite: false });
    const p = new THREE.Sprite(m); p.position.copy(at); p.scale.setScalar(0.5 * size); p.material.rotation = Math.random() * 6; scene.add(p);
    const v = new THREE.Vector3((Math.random() - 0.5) * 6, 5 + Math.random() * 9, (Math.random() - 0.5) * 6).multiplyScalar(Math.sqrt(size));
    live.push({ o: p, t: 0, life: 1 + Math.random() * 1.2, kind: "clod", v, grow: (2.2 + Math.random() * 2) * size });
  }
  for (let i = 0; i < 4 * size; i++) column(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 * size, 0.5 + Math.random(), (Math.random() - 0.5) * 2 * size)), size, 6 + Math.random() * 5);
}
// a helicopter's downwash on the ground under her: dust and dry grass blown out in a ring from under the rotor, thick
// as she comes down to land and settles, rolling outward and hanging a moment (k 0..1: how hard it blows; r her rotor)
const DUST = [0xa49276, 0x8f7f66, 0xb3a387];
export function rotorDust(at, k = 1, r = 7) {
  if (!scene || k <= 0.02) return;
  for (let i = 0, n = 2 + Math.round(k * 6); i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = r * (0.35 + Math.random() * 0.6), o = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const m = new THREE.SpriteMaterial({ map: smokeTex, color: DUST[i % 3], transparent: true, opacity: 0, depthWrite: false });
    const s = new THREE.Sprite(m); s.position.set(at.x + o.x * d, at.y + 0.4 + Math.random() * 0.6, at.z + o.z * d); s.material.rotation = Math.random() * 6; scene.add(s);
    const v = o.multiplyScalar((7 + Math.random() * 9) * (0.4 + k * 0.6)); v.y = 0.4 + Math.random() * 1.4;
    live.push({ o: s, t: 0, life: 2.2 + Math.random() * 2, kind: "smoke", v, a: 0.85 * Math.min(1, 0.4 + k), grow: (6 + Math.random() * 6) * (0.6 + k * 0.6) });
  }
}
// a puff of thick smoke that climbs and spreads (burning wrecks put these out every few frames)
// a vehicle's exhaust: a small puff that drifts up and spreads, darker and thicker on the throttle (up from the roof
// for an M113, out low behind for a Humvee)
// (dir: which way the pipe's end points, the puff blown out along it at first; it starts small, the pipe's width)
export function exhaust(at, hard = 0.5, up = false, dir = null) {
  const m = new THREE.SpriteMaterial({ map: smokeTex, color: hard > 0.7 ? 0x3c3a38 : 0x77777a, transparent: true, opacity: 0, depthWrite: false });
  const s = new THREE.Sprite(m); s.position.copy(at); s.scale.setScalar(dir ? 0.14 : 0.25); s.material.rotation = Math.random() * 6; scene.add(s);
  const v = new THREE.Vector3((Math.random() - 0.5) * 0.5, (up ? 1.4 : 0.5) + Math.random() * 0.5, (Math.random() - 0.5) * 0.5);
  if (dir) v.addScaledVector(dir, 1.1 + hard * 1.6);
  live.push({ o: s, t: 0, life: 1.2 + hard * 1.3, kind: "column", v, a: 0.18 + hard * 0.3, grow: 0.9 + hard * 1.6, base: dir ? 0.12 : 0.2, drag: dir ? 1.4 : 0 });
}
// a smoke grenade's: low, slow and thick, drifting and spreading at a man's height rather than climbing away
// dust thrown out low by a blast on the ground: fast outward, stopped quickly by the air, hanging a few seconds
export function blastPuff(at, vel, size = 1, life = 4, col = 0x6e6352) {
  const m = new THREE.SpriteMaterial({ map: smokeTex, color: col, transparent: true, opacity: 0, depthWrite: false });
  const s = new THREE.Sprite(m); s.position.copy(at); s.material.rotation = Math.random() * 6; scene.add(s);
  live.push({ o: s, t: 0, life, kind: "column", v: vel, a: 0.62, grow: (2.2 + Math.random() * 1.4) * size, base: 0.6 * size, drag: 2.2 });
}
export function screenPuff(at, size = 1, life = 9, drift = null) {
  const m = new THREE.SpriteMaterial({ map: smokeTex, color: 0xdedcd6, transparent: true, opacity: 0, depthWrite: false });
  const s = new THREE.Sprite(m); s.position.copy(at); s.material.rotation = Math.random() * 6; scene.add(s);
  live.push({ o: s, t: 0, life, kind: "column", v: new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.12 + Math.random() * 0.28, (Math.random() - 0.5) * 0.9), a: 0.92, grow: (3.2 + Math.random() * 2) * size, base: 1.2 * size, drag: 0.3, drift });
}
export function column(at, size = 1, life = 8, col = 0x3a3733) {
  const m = new THREE.SpriteMaterial({ map: smokeTex, color: col, transparent: true, opacity: 0, depthWrite: false });
  const s = new THREE.Sprite(m); s.position.copy(at); s.scale.setScalar(1); s.material.rotation = Math.random() * 6; scene.add(s);
  live.push({ o: s, t: 0, life, kind: "column", v: new THREE.Vector3((Math.random() - 0.3) * 0.6, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6), a: 0.55, grow: (5 + Math.random() * 4) * size });
}
