// PEACEKEEPER — the flags, as they look after months at the front: the colours gone dull and faded, dirt and soot worked
// into them, stains, and (cloth) a frayed, ripped fly edge with holes through it; (paint) chipped down to the metal.
//   flagCanvas(k, kind)   k "ua", "ru", "il", "ye" or "sa"; kind "cloth" (an antenna flag), "patch" (a sewn shoulder patch), "paint"
// Seeded, so every copy of one kind looks the same.
const MUTED = {
  ua: ["#3f5a72", "#a8955a"],                 // the blue gone slate, the yellow gone mustard
  ru: ["#b9b5a8", "#3a4566", "#7c3a31"],      // the white gone grey, the blue dark, the red brick
  il: ["#c9c5b8"],                            // (white, its blue stripes and the star drawn on it below)
  ye: ["#7c3a31", "#bcb7aa", "#2b2b29"],      // red, white, black
  sa: ["#335a3e"],                            // (green, the palm and the crossed swords drawn on it below)
};
// the emblems the bands don't make: Israel's stripes and star, Saudi Arabia's palm over two crossed swords
function emblem(k, x, w, h) {
  if (k === "il") { x.fillStyle = "#38557c"; x.fillRect(0, h * 0.1, w, h * 0.15); x.fillRect(0, h * 0.75, w, h * 0.15);
    x.strokeStyle = "#38557c"; x.lineWidth = Math.max(1.5, h * 0.045); const cx = w / 2, cy = h / 2, r = h * 0.2;
    for (const a0 of [-Math.PI / 2, Math.PI / 2]) { x.beginPath(); for (let i = 0; i < 3; i++) { const a = a0 + i * Math.PI * 2 / 3; x[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.stroke(); } }
  if (k === "sa") { const cx = w / 2, cy = h * 0.42, u = h / 100; x.strokeStyle = x.fillStyle = "#d6d1c2"; x.lineCap = "round";
    x.lineWidth = 3.2 * u; x.beginPath(); x.moveTo(cx, cy + 22 * u); x.lineTo(cx, cy - 12 * u); x.stroke();
    x.lineWidth = 2.4 * u; for (let i = 0; i < 7; i++) { const a = Math.PI * (0.08 + i * 0.14); x.beginPath(); x.moveTo(cx, cy - 12 * u); x.quadraticCurveTo(cx - Math.cos(a) * 14 * u, cy - 12 * u - Math.sin(a) * 18 * u, cx - Math.cos(a) * 24 * u, cy - 12 * u - Math.sin(a) * 6 * u); x.stroke(); }
    x.lineWidth = 2.6 * u; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx - s * 30 * u, cy + 34 * u); x.quadraticCurveTo(cx, cy + 22 * u, cx + s * 30 * u, cy + 14 * u); x.stroke(); x.beginPath(); x.moveTo(cx - s * 26 * u, cy + 38 * u); x.lineTo(cx - s * 33 * u, cy + 30 * u); x.stroke(); } }
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function flagCanvas(k, kind = "cloth", w = 256, h = 160) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  const R = rng((k === "ua" ? 11 : 23) + (kind === "cloth" ? 0 : kind === "patch" ? 100 : 200));
  const bands = MUTED[k] || MUTED.ua;
  bands.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * h / bands.length, w, h / bands.length + 1); }); emblem(k, x, w, h);
  // (faded unevenly: lighter where the sun had it, darker in the folds)
  for (let i = 0; i < 14; i++) {
    const g = x.createRadialGradient(R() * w, R() * h, 0, R() * w, R() * h, (0.15 + R() * 0.4) * w);
    const light = R() < 0.5; g.addColorStop(0, light ? "rgba(220,214,196,.16)" : "rgba(30,28,22,.2)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  // (the dirt: a fine grain all over, heavier toward the bottom and the hoist where hands and mud get at it)
  for (let i = 0; i < w * h * 0.09; i++) {
    const px = R() * w, py = R() * h, heavy = (py / h) * 0.6 + (1 - px / w) * 0.25;
    x.fillStyle = `rgba(${40 + R() * 30 | 0},${36 + R() * 26 | 0},${26 + R() * 18 | 0},${(0.05 + R() * 0.18) * (0.5 + heavy)})`;
    x.fillRect(px, py, 1 + R() * 2.5, 1 + R() * 2.5);
  }
  // (stains and soot: a few blotches, and streaks run down by the rain)
  for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(35,30,22,${0.12 + R() * 0.2})`; x.beginPath(); x.ellipse(R() * w, R() * h, 4 + R() * w * 0.08, 3 + R() * h * 0.08, R() * 3, 0, 7); x.fill(); }
  for (let i = 0; i < 10; i++) { const sx = R() * w, sy = R() * h * 0.6; x.strokeStyle = `rgba(30,27,20,${0.08 + R() * 0.12})`; x.lineWidth = 1 + R() * 3; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (R() - 0.5) * 6, sy + h * (0.2 + R() * 0.5)); x.stroke(); }
  if (kind === "paint") {
    // (chipped: flecks down to the dark primer, more along the edges)
    for (let i = 0; i < 90; i++) { const edge = R() < 0.5, px = edge ? (R() < 0.5 ? R() * w * 0.1 : w - R() * w * 0.1) : R() * w, py = R() * h;
      x.fillStyle = `rgba(22,23,22,${0.5 + R() * 0.4})`; x.beginPath(); x.ellipse(px, py, 1 + R() * 4, 1 + R() * 2.5, R() * 3, 0, 7); x.fill(); }
    return c;
  }
  if (kind === "patch") {
    // (a sewn patch: its edge stitched in dark thread, worn through at a corner)
    x.strokeStyle = "rgba(34,34,26,.85)"; x.lineWidth = Math.max(2, w * 0.04); x.strokeRect(x.lineWidth / 2, x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth);
    x.globalCompositeOperation = "destination-out"; x.fillStyle = "#000"; x.beginPath(); x.moveTo(w, h); x.lineTo(w - w * 0.12, h); x.lineTo(w, h - h * 0.16); x.fill(); x.globalCompositeOperation = "source-over";
    return c;
  }
  // (cloth: the fly end ripped to tatters by the wind and the shooting, threads hanging; holes through it)
  x.globalCompositeOperation = "destination-out"; x.fillStyle = "#000";
  x.beginPath(); x.moveTo(w, 0);
  let yy = 0; while (yy < h) { const d = w * (0.04 + R() * 0.22); x.lineTo(w - d, yy); yy += h * (0.03 + R() * 0.07); x.lineTo(w - d * (0.3 + R() * 0.5), yy); }
  x.lineTo(w, h); x.closePath(); x.fill();
  for (let i = 0; i < 4; i++) { const px = w * (0.25 + R() * 0.55), py = h * (0.1 + R() * 0.8), r = 2 + R() * 6; x.beginPath();
    for (let a = 0; a < 7; a++) { const rr = r * (0.6 + R() * 0.8); x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); } x.fill(); }
  x.globalCompositeOperation = "source-over";
  return c;
}
