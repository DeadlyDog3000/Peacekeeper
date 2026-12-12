// PEACEKEEPER — the menus' clicks: real mechanical ones, made from what a click is. The contact's snap (a few
// milliseconds of bright noise), the small hard body it's in ringing for an instant (two damped partials), and the low
// faint knock of the plunger landing; then, a moment later, the quieter, higher click of the release. Light and crisp,
// a small switch under a fingertip, nothing deep:
//   hover — a faint tick   tick — an item snapping into a cell   press — a light tactile switch
//   buy   — a bright little latch, two clicks and a short ring   back — a slightly lower press
// Each rendered once, then played a few percent off in pitch and level, so no two sound quite alike.
// Any button, tab, card or tile in the page clicks by itself (delegated); `click(kind)` plays one by hand.
const Q = new URLSearchParams(location.search);
let ctx = null, out = null, BUF = null, vol = 0.7;
const SR = 48000;

function render(ac, spec) {
  const n = Math.ceil(SR * spec.len), d = new Float32Array(n);
  let seed = spec.seed || 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const ev of spec.events) {
    const t0 = Math.floor(ev.at * SR);
    // (the snap: noise, differentiated to take its weight out, in a very fast decay)
    let prev = 0;
    for (let i = 0; i < SR * 0.012; i++) { const w = rnd(), hp = w - prev * 0.6; prev = w; const k = t0 + i; if (k < n) d[k] += hp * ev.snap * Math.exp(-i / (SR * ev.snapT)); }
    // (the body ringing: damped partials, a touch of downward pitch as the plastic or steel settles)
    for (const [f, a, tau] of ev.ring) for (let i = 0; i < SR * tau * 6; i++) { const k = t0 + i; if (k >= n) break; const t = i / SR; d[k] += Math.sin(2 * Math.PI * f * t * (1 - 0.02 * t / tau)) * a * Math.exp(-t / tau); }
    // (the thock: the plunger bottoming out, a low thump that drops in pitch)
    if (ev.thock) { let ph = 0; for (let i = 0; i < SR * 0.12; i++) { const k = t0 + i; if (k >= n) break; const t = i / SR, f = ev.thock[0] * (1 + 0.6 * Math.exp(-t / 0.004)); ph += 2 * Math.PI * f / SR; d[k] += Math.sin(ph) * ev.thock[1] * Math.exp(-t / ev.thock[2]) * Math.min(1, i / 24); } }
  }
  // (a whisper of the room: the click heard close, not in a void)
  for (let i = 1; i < n; i++) { const j = i - Math.floor(SR * 0.0031); if (j > 0) d[i] += d[j] * 0.08; }
  let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); const g = spec.peak / (pk || 1);
  const b = ac.createBuffer(1, n, SR); const c = b.getChannelData(0); for (let i = 0; i < n; i++) c[i] = d[i] * g;
  return b;
}
const SPECS = {
  hover: { len: 0.03, peak: 0.1, seed: 3, events: [{ at: 0.001, snap: 1, snapT: 0.0003, ring: [[7400, 0.18, 0.0015], [10800, 0.08, 0.001]] }] },
  tick: { len: 0.03, peak: 0.16, seed: 9, events: [{ at: 0.001, snap: 1, snapT: 0.0004, ring: [[6100, 0.3, 0.002], [9300, 0.12, 0.0012]] }] },
  press: { len: 0.07, peak: 0.34, seed: 7, events: [
    { at: 0.001, snap: 1, snapT: 0.0005, ring: [[5200, 0.35, 0.0025], [8600, 0.15, 0.0015]], thock: [520, 0.12, 0.004] },
    { at: 0.034, snap: 0.4, snapT: 0.0004, ring: [[6400, 0.16, 0.0018], [9800, 0.06, 0.001]] }] },
  buy: { len: 0.12, peak: 0.42, seed: 11, events: [
    { at: 0.001, snap: 1, snapT: 0.0006, ring: [[4300, 0.35, 0.006], [6900, 0.2, 0.004], [9900, 0.08, 0.002]], thock: [600, 0.15, 0.005] },
    { at: 0.045, snap: 0.55, snapT: 0.0005, ring: [[5100, 0.2, 0.004], [8200, 0.08, 0.002]] }] },
  back: { len: 0.06, peak: 0.28, seed: 5, events: [
    { at: 0.001, snap: 0.9, snapT: 0.0005, ring: [[4200, 0.3, 0.0025], [7000, 0.12, 0.0015]], thock: [450, 0.1, 0.004] },
    { at: 0.03, snap: 0.3, snapT: 0.0004, ring: [[5000, 0.12, 0.0018]] }] },
};

function init() {
  if (ctx || Q.has("mute")) return !!ctx;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }); } catch (e) { return false; }
  out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
  BUF = {}; for (const k in SPECS) BUF[k] = render(ctx, SPECS[k]);
  document.addEventListener("visibilitychange", () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
  return true;
}
let last = 0;
export function click(kind = "press") {
  if (!init() || !BUF[kind]) return;
  const now = ctx.currentTime; if (kind === "hover" && now - last < 0.035) return; last = now;
  if (ctx.state === "suspended") ctx.resume();
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = BUF[kind]; s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.08; g.gain.value = 0.85 + Math.random() * 0.3;
  s.connect(g).connect(out); s.start();
}
export function setClickVolume(v) { vol = Math.max(0, Math.min(1, v)); if (out) out.gain.value = vol; }

// ---- every clickable thing in the page
const SEL = "button, a[href], [data-go], [data-tab], [data-close], label[data-c], .lo-call, .card, .tile, [class*='-card'], [class*='-tile'], [class*='-slot'], [class*='-part'], .sco, select, input[type=range], input[type=checkbox]";
const kindOf = el => {
  const t = (el.textContent || "").trim().toUpperCase();
  if (/^(PURCHASE|BUY\b|EQUIP|WEAR|DEPLOY)/.test(t) || el.matches("[data-buy], .buy, [class*='purchase']")) return "buy";
  if (/^(‹|←|BACK|DONE|CLOSE|REVERT|CANCEL|RETURN)/.test(t) || el.matches("[data-close], .back, [class*='back']")) return "back";
  return "press";
};
let over = null;
addEventListener("pointerdown", e => { const el = e.target.closest?.(SEL); if (!el || el.disabled || el.matches("input[type=range]")) return; click(kindOf(el)); }, true);
addEventListener("pointerover", e => { const el = e.target.closest?.(SEL); if (el === over) return; over = el; if (el && !el.disabled && ctx) click("hover"); }, true);
addEventListener("input", e => { if (e.target.matches?.("input[type=range]")) click("hover"); }, true);
// (for checking, silently: each click rendered, with its peak and how long it rings)
export function renderClicks() {
  const ac = new OfflineAudioContext(1, SR, SR), r = {};
  for (const k in SPECS) { const d = render(ac, SPECS[k]).getChannelData(0); let pk = 0, end = 0; d.forEach((v, i) => { const a = Math.abs(v); if (a > pk) pk = a; if (a > 0.003) end = i; }); r[k] = { peak: +pk.toFixed(3), ms: +(end / SR * 1000).toFixed(1), data: d }; }
  return r;
}
