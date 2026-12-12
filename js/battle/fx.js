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
export function flash(at, dir, size = 1, k = 1) {
  if (k > 0.05) {
    const g = new THREE.Group(); g.position.copy(at); g.quaternion.setFromUnitVectors(_z, dir); g.rotateZ(Math.random() * Math.PI);
    const L = (0.26 + Math.random() * 0.16) * size * Math.min(1.25, k), W = L * (0.4 + Math.random() * 0.15) * (k > 1 ? 1.4 : 1);
    const m = new THREE.Mesh(sideGeo, sideMat); m.scale.set(W, W, L); m.frustumCulled = false; g.add(m); scene.add(g);
    live.push({ o: g, t: 0, life: 0.05, kind: "flame" });
    const s = new THREE.Sprite(starMat); s.position.copy(at).addScaledVector(dir, 0.03); s.scale.setScalar((0.2 + Math.random() * 0.14) * size * Math.min(1.3, k)); s.material.rotation = Math.random() * 6; scene.add(s);
    live.push({ o: s, t: 0, life: 0.04, kind: "flash" });
  }
  const l = LIGHTS[li++ % LIGHTS.length]; l.position.copy(at).addScaledVector(dir, 0.2); l.intensity = 16 * Math.min(1.2, k) * size; live.push({ l, t: 0, life: 0.06, kind: "light", i0: l.intensity });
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
export function updateFx(dt) {
  updateBrass(dt);
  for (let i = live.length - 1; i >= 0; i--) {
    const f = live[i]; f.t += dt; const k = f.t / f.life;
    if (k >= 1) { if (f.o) { scene.remove(f.o); if (f.kind === "puff" || f.kind === "smoke") f.o.material.dispose(); } if (f.l) f.l.intensity = 0; live.splice(i, 1); continue; }
    if (f.kind === "flash") f.o.material.opacity = 1 - k;
    else if (f.kind === "flame") { f.o.scale.setScalar(1 + k * 0.6); }
    else if (f.kind === "light") f.l.intensity = f.i0 * (1 - k);
    else if (f.kind === "smoke") { f.o.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 1.6); f.v.y += dt * 0.08; f.o.scale.setScalar(0.08 + f.grow * Math.sqrt(k)); f.o.material.opacity = f.a * Math.min(1, k * 8) * (1 - k); }
    else if (f.kind === "tracer") f.o.position.lerpVectors(f.a, f.b, k);
    else if (f.kind === "puff") { f.o.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 2.5); f.v.y -= dt * 0.4; f.o.scale.setScalar(0.15 + f.grow * Math.sqrt(k)); f.o.material.opacity = 0.75 * (1 - k); }
    else if (f.kind === "spark") { f.o.position.addScaledVector(f.v, dt); f.v.y -= 9.8 * dt; }
  }
}

// ---------------------------------------------------------------------------------------------------- sound
// The reports are recordings (sounds/guns: each gun's close take and mid-distance take, single shots cut from The Free
// Firearm Sound Library); the rest — wind, the snap of a round going past, clicks — is made here from noise.
// ?mute keeps it all silent (as on the menu).
let ctx = null, master = null, noise = null, verb = null, verbIn = null;
const SHOTS = { ar: { near: 2, mid: 1 }, ak: { near: 4, mid: 1 }, g3: { near: 2, mid: 2 }, svd: { near: 4, mid: 3 }, pistol: { near: 2, mid: 2 } };
const BUF = {};
function makeCtx() {
  if (ctx || Q.has("mute")) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  // (everything through a gentle limiter: a burst's tails pile up)
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.2; lim.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(lim);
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
  await Promise.all(jobs);
}
// a reload heard: the recording started so its magazine seats when the hand pushes it home (72% through the
// animation); a soldier's own close and dry, another man's quieter with distance
const RELOAD = {}, SEAT = { rifle: 1.048, pistol: 0.659 };
export function reloadSound(at, kind, dur, own = false) {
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
  const src = ctx.createBufferSource(); src.buffer = take[Math.floor(Math.random() * take.length)]; src.playbackRate.value = 0.96 + Math.random() * 0.08;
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
export function hitSound() {
  if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "triangle"; o.frequency.value = 1800; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.06);
}
export function stepSound(at, run) {
  if (!ctx) return; const t = ctx.currentTime, d = cam.position.distanceTo(at); if (d > 25) return;
  const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700 + Math.random() * 300; const g = ctx.createGain();
  g.gain.setValueAtTime((run ? 0.09 : 0.05) * (1 - d / 25), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 0.1);
}
