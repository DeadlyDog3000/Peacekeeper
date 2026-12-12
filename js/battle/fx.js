// PEACEKEEPER — what a shot looks and sounds like: the muzzle flash (a star of fire and a moment's light), the tracer,
// the puff where it strikes (dust off earth, grit off plaster, sparks off metal, splinters off wood, a dark spray off a
// man), and the report — a crack, a body and a tail, louder and sharper close by, dull and late far off.
import * as THREE from "three";

const Q = new URLSearchParams(location.search);
let scene, cam;
const live = [];
export function initFx(s, c) {
  scene = s; cam = c;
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

export function flash(at, dir) {
  const s = new THREE.Sprite(flashMat); s.position.copy(at).addScaledVector(dir, 0.06); s.scale.setScalar(0.35 + Math.random() * 0.2); s.material.rotation = Math.random() * 6; scene.add(s);
  live.push({ o: s, t: 0, life: 0.045, kind: "flash" });
  const l = LIGHTS[li++ % LIGHTS.length]; l.position.copy(at); l.intensity = 14; live.push({ l, t: 0, life: 0.06, kind: "light" });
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
  for (let i = live.length - 1; i >= 0; i--) {
    const f = live[i]; f.t += dt; const k = f.t / f.life;
    if (k >= 1) { if (f.o) { scene.remove(f.o); if (f.kind === "puff") f.o.material.dispose(); } if (f.l) f.l.intensity = 0; live.splice(i, 1); continue; }
    if (f.kind === "flash") f.o.material.opacity = 1 - k;
    else if (f.kind === "light") f.l.intensity = 14 * (1 - k);
    else if (f.kind === "tracer") f.o.position.lerpVectors(f.a, f.b, k);
    else if (f.kind === "puff") { f.o.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 2.5); f.v.y -= dt * 0.4; f.o.scale.setScalar(0.15 + f.grow * Math.sqrt(k)); f.o.material.opacity = 0.75 * (1 - k); }
    else if (f.kind === "spark") { f.o.position.addScaledVector(f.v, dt); f.v.y -= 9.8 * dt; }
  }
}

// ---------------------------------------------------------------------------------------------------- sound
// all made here, from noise: nothing to load. ?mute keeps it silent (as on the menu)
let ctx = null, master = null, noise = null, verb = null;
export function startAudio() {
  if (ctx || Q.has("mute")) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  const n = ctx.sampleRate * 2; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  // (the village's echo: a short, dark room of noise tails)
  verb = ctx.createConvolver(); const L = ctx.sampleRate * 1.6, ir = ctx.createBuffer(2, L, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2) * (i < 900 ? 0 : 1); }
  verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.35; verb.connect(vg); vg.connect(master);
  // wind over the fields, always there under everything
  const w = ctx.createBufferSource(); w.buffer = noise; w.loop = true; const wf = ctx.createBiquadFilter(); wf.type = "lowpass"; wf.frequency.value = 380; const wg = ctx.createGain(); wg.gain.value = 0.05;
  w.connect(wf); wf.connect(wg); wg.connect(master); w.start();
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
}
export function setVolume(v) { if (master) master.gain.value = v; }
// a shot at `at`; heavy: the AK's rounder, lower report
export function shotSound(at, heavy = false, own = false) {
  if (!ctx) return;
  const d = cam.position.distanceTo(at), t = ctx.currentTime + Math.min(0.6, d / 343), near = Math.max(0, 1 - d / 140);
  const out = ctx.createGain(), pan = ctx.createStereoPanner();
  const rel = at.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); pan.pan.value = Math.max(-0.9, Math.min(0.9, rel.x / Math.max(1, Math.hypot(rel.x, rel.z))));
  out.connect(pan); pan.connect(master); pan.connect(verb);
  const vol = own ? 0.9 : Math.min(0.85, 0.12 + 9 / (d + 8));
  // the crack: bright noise, a few milliseconds
  const c = ctx.createBufferSource(); c.buffer = noise; c.playbackRate.value = 1 + Math.random() * 0.2;
  const cf = ctx.createBiquadFilter(); cf.type = "highpass"; cf.frequency.value = 900 + near * 1400; const cg = ctx.createGain();
  cg.gain.setValueAtTime(vol * (0.4 + near * 0.8), t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + (1 - near) * 0.04);
  c.connect(cf); cf.connect(cg); cg.connect(out); c.start(t, Math.random()); c.stop(t + 0.15);
  // the body: low noise falling fast
  const b = ctx.createBufferSource(); b.buffer = noise; const bf = ctx.createBiquadFilter(); bf.type = "lowpass";
  bf.frequency.setValueAtTime(heavy ? 1500 : 2200, t); bf.frequency.exponentialRampToValueAtTime(heavy ? 120 : 180, t + 0.22); const bg = ctx.createGain();
  bg.gain.setValueAtTime(vol * (heavy ? 1.1 : 0.9), t); bg.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.4 : 0.32));
  b.connect(bf); bf.connect(bg); bg.connect(out); b.start(t, Math.random()); b.stop(t + 0.5);
  // the thump under it
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(heavy ? 90 : 120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); const og = ctx.createGain();
  og.gain.setValueAtTime(vol * 0.5 * (0.3 + near), t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.2);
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
