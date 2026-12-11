// PEACEKEEPER — the music: ambient electronic, no voices, made as it plays (WebAudio). Slow pads of detuned saws through a
// breathing low-pass, a sub bass under them, glassy plucks through a dotted-eighth echo, FM bells far off, a bed of
// filtered noise like a radio between stations, and in the later passes a soft pulse. Every pass round the chords is a
// little different (which layers play, which notes the plucks pick), so the menu can sit for an hour without looping.
//
//   startMusic()        — on the first click or key (browsers won't start sound before one); not with ?mute
//   setMusicVolume(v)   — 0..1, the master volume times the music slider
//   setMood("menu" | "battle")   — taken up at the next chord
//   renderMusic(sec)    — renders offline, silently, and returns its peak and loudness (for checking the mix)

const Q = new URLSearchParams(location.search);

// the two moods: their chords (a bass note and four pad notes, MIDI), their tempo, and how busy they get
const MOODS = {
  menu: { bpm: 80, chords: [
    [38, [53, 57, 60, 64]],   // Dm9
    [34, [50, 53, 57, 64]],   // Bbmaj7(9)
    [43, [57, 58, 62, 65]],   // Gm9
    [33, [55, 57, 62, 64]],   // A7sus4
  ], pulse: 0.0, tick: 0.35, dark: 0 },
  battle: { bpm: 92, chords: [
    [38, [50, 53, 57, 64]],   // Dm(add9)
    [39, [51, 55, 58, 62]],   // Ebmaj7 — the flat second, the threat
    [38, [50, 53, 57, 62]],   // Dm
    [36, [52, 55, 60, 64]],   // C(add9)
  ], pulse: 0.7, tick: 0.6, dark: 1 },
};
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// a small seeded random, so a render can be checked twice the same
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---------------------------------------------------------------------------------------------------- the graph
function build(ctx, seed = (Math.random() * 1e9) | 0) {
  const R = rng(seed);
  const out = ctx.createGain(); out.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
  comp.connect(out);
  const mix = ctx.createGain(); mix.gain.value = 0.8; mix.connect(comp);

  // the room: a long, dark hall, made from noise dying away (each side its own, so it's wide)
  const rev = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 6.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < len; i++) { const t = i / len; lp += ((R() * 2 - 1) - lp) * (0.5 - 0.42 * t); d[i] = lp * Math.pow(1 - t, 2.4) * (i < 300 ? i / 300 : 1); } }
  rev.buffer = ir; const revOut = ctx.createGain(); revOut.gain.value = 0.9; rev.connect(revOut); revOut.connect(mix);
  // the echo: a dotted eighth, each repeat darker, crossing side to side
  const dl = ctx.createDelay(2), dr = ctx.createDelay(2), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(), merge = ctx.createChannelMerger(2);
  dlp.type = "lowpass"; dlp.frequency.value = 2600; fb.gain.value = 0.46;
  const dIn = ctx.createGain(); dIn.connect(dl); dl.connect(dlp); dlp.connect(dr); dr.connect(fb); fb.connect(dl);
  dl.connect(merge, 0, 0); dr.connect(merge, 0, 1);
  const dOut = ctx.createGain(); dOut.gain.value = 0.55; merge.connect(dOut); dOut.connect(mix); dOut.connect(rev);

  // the pads' bus, which the pulse ducks a little when it plays
  const padBus = ctx.createGain(); padBus.connect(mix); const padSend = ctx.createGain(); padSend.gain.value = 0.55; padBus.connect(padSend); padSend.connect(rev);

  // the radio between stations: pink noise, through a slowly wandering band
  { const nb = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = nb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.03; b2 = 0.95 * b2 + w * 0.04; d[i] = (b0 + b1 + b2 + w * 0.02) * 0.6; }
    const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 2.2;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.031; lg.gain.value = 600; lfo.connect(lg); lg.connect(bp.frequency);
    const g = ctx.createGain(); g.gain.value = 0.05;
    src.connect(bp); bp.connect(g); g.connect(mix); g.connect(rev); src.start(); lfo.start(); }

  const S = { ctx, out, mix, rev, dIn, padBus, R, mood: "menu", want: "menu", step: 0, t: 0, cycle: 0, chord: 0, layers: {} };
  return S;
}

// ---------------------------------------------------------------------------------------------------- the voices
function pad(S, t, dur, notes, dark) {
  const { ctx } = S;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.8;
  const top = dark ? 1500 : 2400;
  lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(top, t + dur * 0.45); lp.frequency.linearRampToValueAtTime(500, t + dur + 3);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085, t + 2.8);
  g.gain.setValueAtTime(0.085, t + dur - 0.3); g.gain.linearRampToValueAtTime(0, t + dur + 3.2);
  lp.connect(g); g.connect(S.padBus);
  notes.forEach((n, i) => {
    const pan = ctx.createStereoPanner(); pan.pan.value = (i / (notes.length - 1)) * 1.2 - 0.6; pan.connect(lp);
    for (const det of [-8, 7]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(n); o.detune.value = det + (S.R() - 0.5) * 4;
      // (each voice wavering by itself, slowly: the pad breathes rather than buzzes)
      const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 0.15 + S.R() * 0.2; vg.gain.value = 5; v.connect(vg); vg.connect(o.detune);
      o.connect(pan); o.start(t); o.stop(t + dur + 3.4); v.start(t); v.stop(t + dur + 3.4); }
  });
  // (and under the four, the root an octave down in a soft sine, so it has a floor)
  const s = ctx.createOscillator(), sg = ctx.createGain(); s.type = "sine"; s.frequency.value = hz(notes[0] - 12);
  sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(0.025, t + 2); sg.gain.setValueAtTime(0.025, t + dur - 0.3); sg.gain.linearRampToValueAtTime(0, t + dur + 3);
  s.connect(sg); sg.connect(S.padBus); s.start(t); s.stop(t + dur + 3.2);
}

function bass(S, t, dur, n) {
  const { ctx } = S;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = "sine"; o2.type = "triangle"; o.frequency.value = o2.frequency.value = hz(n);
  lp.type = "lowpass"; lp.frequency.value = 220;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.9); g.gain.setValueAtTime(0.12, t + dur - 0.4); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
  const g2 = ctx.createGain(); g2.gain.value = 0.25;
  o.connect(g); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(S.mix);
  o.start(t); o2.start(t); o.stop(t + dur + 0.8); o2.stop(t + dur + 0.8);
}

// a glassy pluck: a sine with a little FM on its attack, fast to sound and slow to go, into the echo
function pluck(S, t, n, vel) {
  const { ctx } = S;
  const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), pan = ctx.createStereoPanner();
  c.type = "sine"; m.type = "sine"; c.frequency.value = hz(n); m.frequency.value = hz(n) * 2;
  mg.gain.setValueAtTime(hz(n) * 1.4, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.25);
  m.connect(mg); mg.connect(c.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07 * vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
  pan.pan.value = (S.R() - 0.5) * 0.9;
  c.connect(g); g.connect(pan); pan.connect(S.mix); pan.connect(S.dIn);
  const send = ctx.createGain(); send.gain.value = 0.35; pan.connect(send); send.connect(S.rev);
  c.start(t); m.start(t); c.stop(t + 1.2); m.stop(t + 1.2);
}

// a bell far off: inharmonic FM, a long ring, mostly reverb
function bell(S, t, n) {
  const { ctx } = S;
  const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  c.frequency.value = hz(n); m.frequency.value = hz(n) * 3.5;
  mg.gain.setValueAtTime(hz(n) * 2.2, t); mg.gain.exponentialRampToValueAtTime(hz(n) * 0.05, t + 3.5);
  m.connect(mg); mg.connect(c.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 5);
  const dry = ctx.createGain(); dry.gain.value = 0.3; c.connect(g); g.connect(dry); dry.connect(S.mix); g.connect(S.rev); g.connect(S.dIn);
  c.start(t); m.start(t); c.stop(t + 5.2); m.stop(t + 5.2);
}

// the pulse: a soft, round low thump (no click), the pads dipping under it a touch
function pulse(S, t, amt) {
  const { ctx } = S;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32 * amt, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  o.connect(g); g.connect(S.mix); o.start(t); o.stop(t + 0.55);
  S.padBus.gain.setValueAtTime(1, t); S.padBus.gain.linearRampToValueAtTime(1 - 0.25 * amt, t + 0.03); S.padBus.gain.linearRampToValueAtTime(1, t + 0.35);
}
// a tick: noise through a high band, very short — the clock of it
let NOISE = null;
function tick(S, t, amt) {
  const { ctx } = S;
  if (!NOISE || NOISE.sampleRate !== ctx.sampleRate) { NOISE = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
  s.buffer = NOISE; hp.type = "highpass"; hp.frequency.value = 7000;
  g.gain.setValueAtTime(0.03 * amt, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
  pan.pan.value = 0.35; s.connect(hp); hp.connect(g); g.connect(pan); pan.connect(S.mix); pan.connect(S.dIn); s.start(t); s.stop(t + 0.06);
}

// ---------------------------------------------------------------------------------------------------- the score
// in sixteenths; a chord every two bars (32 of them), four chords to a pass. Which layers play is chosen at the top of
// each pass: the pads always, then the plucks and bells and the pulse coming and going so it swells and thins
const ARPS = [[0, 1, 2, 3, 2, 1], [0, 2, 1, 3], [3, 2, 0, 1, 2], [0, 1, 3, 2, 3, 1, 2]];
function plan(S) {
  const M = MOODS[S.mood], c = S.cycle, R = S.R;
  const phase = c % 6;   // 0 bare, 1-2 the plucks come, 3-4 everything, 5 thinning out
  S.layers = {
    arp: phase >= 1 && phase <= 4 ? 0.55 + R() * 0.45 : phase === 5 ? 0.3 : 0,
    arpPat: ARPS[(R() * ARPS.length) | 0], arpOct: R() < 0.5 ? 12 : 24, arpDensity: 0.45 + R() * 0.4,
    bells: phase === 2 || phase === 4 || R() < 0.2,
    pulse: M.pulse > 0 ? (phase >= 2 ? M.pulse : 0) : (phase === 3 || phase === 4 ? 0.45 : 0),
    tick: phase >= 3 && phase <= 4 ? M.tick : 0,
  };
}

function step(S, t) {
  const M = MOODS[S.mood], sixteenth = 60 / M.bpm / 4, k = S.step % 128, inChord = k % 32;
  if (k === 0) {
    if (S.want !== S.mood) { S.mood = S.want; }
    plan(S); S.cycle++;
  }
  const M2 = MOODS[S.mood], [root, notes] = M2.chords[(k / 32) | 0], L = S.layers;
  if (inChord === 0) { pad(S, t, sixteenth * 32, notes, M2.dark); bass(S, t, sixteenth * 32, root); }
  if (L.arp && S.R() < L.arpDensity && inChord % 2 === 0) {
    const i = L.arpPat[(inChord / 2 | 0) % L.arpPat.length]; pluck(S, t, notes[i] + L.arpOct, L.arp * (inChord % 8 === 0 ? 1 : 0.7));
  }
  if (L.bells && inChord === 20 && S.R() < 0.7) bell(S, t, notes[(S.R() * 4) | 0] + 24);
  if (L.pulse && k % 4 === 0) pulse(S, t, L.pulse * (k % 16 === 0 ? 1 : 0.6));
  if (L.tick && k % 2 === 1) tick(S, t, L.tick * (k % 4 === 3 ? 1 : 0.5));
  S.step++;
  return sixteenth;
}

// ---------------------------------------------------------------------------------------------------- live
let LIVE = null, vol = 0.35, timer = 0;
export function setMusicVolume(v) {
  vol = Math.max(0, Math.min(1, v));
  if (LIVE) LIVE.out.gain.setTargetAtTime(vol * 0.9, LIVE.ctx.currentTime, 0.3);
}
export function setMood(m) { if (MOODS[m]) { if (LIVE) LIVE.want = m; else pending = m; } }
let pending = "menu";
export function startMusic() {
  if (LIVE || Q.has("mute")) return;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const S = build(ctx); S.out.connect(ctx.destination); S.mood = S.want = pending; LIVE = S;
  // (in from nothing over a few seconds)
  S.out.gain.setValueAtTime(0, ctx.currentTime); S.out.gain.linearRampToValueAtTime(vol * 0.9, ctx.currentTime + 4);
  S.t = ctx.currentTime + 0.1;
  const pump = () => { while (S.t < ctx.currentTime + 0.6) S.t += step(S, S.t); };
  pump(); timer = setInterval(pump, 150);
  document.addEventListener("visibilitychange", () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
}
export function stopMusic() { if (!LIVE) return; clearInterval(timer); LIVE.ctx.close(); LIVE = null; }

// ---------------------------------------------------------------------------------------------------- checking
export async function renderMusic(sec = 60, mood = "menu", seed = 7) {
  const ctx = new OfflineAudioContext(2, Math.floor(44100 * sec), 44100);
  const S = build(ctx, seed); S.out.gain.value = 0.9; S.out.connect(ctx.destination); S.mood = S.want = mood;
  S.t = 0.05; while (S.t < sec) S.t += step(S, S.t);
  const buf = await ctx.startRendering();
  let peak = 0, sum = 0; const n = buf.length, win = 44100, rmsW = [];
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; } }
  const d0 = buf.getChannelData(0);
  for (let w = 0; w + win <= n; w += win * 5) { let s = 0; for (let i = w; i < w + win; i++) s += d0[i] * d0[i]; rmsW.push(+(20 * Math.log10(Math.sqrt(s / win) + 1e-9)).toFixed(1)); }
  return { peak: +peak.toFixed(3), rmsDb: +(20 * Math.log10(Math.sqrt(sum / (2 * n)))).toFixed(1), every5s: rmsW, buf };
}
