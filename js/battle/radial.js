// The action wheel (Tab): a ring of choices round the crosshair. The mouse, moved, leans into a slice; a left click takes
// it (a slice with more behind it opens its own ring), a right click goes back a ring (out, from the first), Tab shuts it.
// Held down instead, Tab let go takes the slice the mouse leans into (the wheel loose: a nudge picks, a flick swaps).
// The battle stops turning the camera and firing while it's up; the legs still work.
//   const W = wheel(el); W.open(nodes); W.move(dx, dy); W.click(); W.back(); W.close(); W.on
// a node: { label, desc, icon (an SVG's inside, drawn in a 24×24 box), kids: () => nodes | act: () => void, off: why not }

const NS = "http://www.w3.org/2000/svg";
const R1 = 168, R0 = 74, GAP = 0.025;   // (the ring's outer and inner radius, and the gap between slices, in radians)

export function wheel(root) {
  let stack = [], hover = -1, vx = 0, vy = 0;
  const W = { on: false };
  root.innerHTML = `<svg viewBox="-190 -190 380 380"></svg><div class="wh-mid"><b></b><p></p><em></em></div>
    <div class="wh-keys"><span><i>LEFT CLICK</i> SELECT</span><span><i>RIGHT CLICK</i> BACK</span><span><i>HOLD TAB</i> POINT, LET GO</span><span><i>TAB</i> CLOSE</span></div>`;
  const svg = root.querySelector("svg"), mid = root.querySelector(".wh-mid");
  const arc = (a0, a1, r0, r1) => {
    const p = (a, r) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`, big = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(a0, r1)} A${r1} ${r1} 0 ${big} 1 ${p(a1, r1)} L${p(a1, r0)} A${r0} ${r0} 0 ${big} 0 ${p(a0, r0)}Z`;
  };
  const nodes = () => stack[stack.length - 1] || [];
  // (slice i is centred on the angle from the top, clockwise: the first at the top)
  const span = () => Math.PI * 2 / Math.max(1, nodes().length);
  const centre = i => -Math.PI / 2 + i * span();
  function draw() {
    const N = nodes(), s = span();
    svg.innerHTML = `<circle r="${R1 + 6}" class="wh-back"/>` + N.map((n, i) => {
      const c = centre(i), a0 = c - s / 2 + (N.length > 1 ? GAP : 0), a1 = c + s / 2 - (N.length > 1 ? GAP : 0), rm = (R0 + R1) / 2;
      const x = Math.cos(c) * rm, y = Math.sin(c) * rm;
      return `<path d="${N.length > 1 ? arc(a0, a1, R0, R1) : arc(-Math.PI / 2, Math.PI * 1.5 - 0.0001, R0, R1)}" class="wh-s${i === hover ? " on" : ""}${n.off ? " off" : ""}"/>
        <g transform="translate(${(x - 18).toFixed(1)} ${(y - 22).toFixed(1)}) scale(1.5)" class="wh-i${i === hover ? " on" : ""}${n.off ? " off" : ""}">${n.icon || ""}</g>
        <text x="${x.toFixed(1)}" y="${(y + 30).toFixed(1)}" class="wh-t${i === hover ? " on" : ""}${n.off ? " off" : ""}">${n.short || n.label}</text>`;
    }).join("");
    const h = N[hover], top = stack.length === 1;
    mid.querySelector("b").textContent = h ? h.label : top ? "ACTIONS" : "BACK";
    mid.querySelector("p").textContent = h ? h.desc || "" : top ? "Move the mouse onto a choice" : "Right click for the first ring";
    mid.querySelector("em").textContent = h && h.off ? h.off : h && h.note ? h.note : "";
  }
  W.open = list => { stack = [list]; hover = -1; vx = vy = 0; W.on = true; root.classList.add("on"); draw(); };
  W.close = () => { W.on = false; stack = []; root.classList.remove("on"); };
  W.move = (dx, dy) => {
    if (!W.on) return;
    // (a short lever: a small move leans into a slice, and the other way swings straight round to the one opposite)
    vx += dx * 1.3; vy += dy * 1.3; const L = Math.hypot(vx, vy); if (L > 50) { vx *= 50 / L; vy *= 50 / L; }
    if (L < 9) return;
    const N = nodes(); let a = Math.atan2(vy, vx) + Math.PI / 2; a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const i = Math.round(a / span()) % N.length;
    if (i !== hover) { hover = i; draw(); W.onHover && W.onHover(); }
  };
  W.click = () => {
    const n = nodes()[hover]; if (!W.on || !n) return;
    if (n.off) { W.onDeny && W.onDeny(n); return; }
    if (n.kids) { stack.push(n.kids()); hover = -1; vx = vy = 0; draw(); W.onHover && W.onHover(); return; }
    W.close(); n.act && n.act();
  };
  // (Tab let go after holding it: the slice leaned into, if there is one; a slice with a ring behind it opens it)
  W.release = () => { if (W.on && hover >= 0) W.click(); };
  W.back = () => { if (!W.on) return; if (stack.length > 1) { stack.pop(); hover = -1; vx = vy = 0; draw(); } else W.close(); };
  return W;
}

// the icons, drawn on a 24×24 box with strokes in the slice's colour
const st = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
export const ICON = {
  squad: `<path ${st} d="M5 21V3M5 4h11l-2 4 2 4H5"/>`,
  heal: `<g fill="currentColor"><rect x="10" y="2" width="4" height="20" rx="1"/><rect x="10" y="2" width="4" height="20" rx="1" transform="rotate(60 12 12)"/><rect x="10" y="2" width="4" height="20" rx="1" transform="rotate(-60 12 12)"/></g>`,
  follow: `<path ${st} d="M6 17l6-6 6 6M6 11l6-6 6 6"/>`,
  hold: `<path ${st} d="M7 12V6a1.5 1.5 0 013 0v5M10 11V4a1.5 1.5 0 013 0v7M13 11V5a1.5 1.5 0 013 0v7M16 12V8a1.5 1.5 0 013 0v6c0 4-3 7-7 7s-6-2-7-5l-2-4a1.5 1.5 0 012.5-1.5L7 13"/>`,
  move: `<path ${st} d="M12 21s-6-6-6-11a6 6 0 0112 0c0 5-6 11-6 11z"/><circle ${st} cx="12" cy="10" r="2"/>`,
  assault: `<path ${st} d="M4 12h12M12 6l6 6-6 6M4 6l4 6-4 6"/>`,
  suppress: `<circle ${st} cx="12" cy="12" r="7"/><path ${st} d="M12 2v5M12 17v5M2 12h5M17 12h5"/>`,
  flank: `<path ${st} d="M5 20V12a7 7 0 017-7h6M15 2l3 3-3 3"/>`,
  bandage: `<circle ${st} cx="12" cy="12" r="8"/><circle ${st} cx="12" cy="12" r="3"/>`,
  dressing: `<rect ${st} x="4" y="6" width="16" height="12" rx="1.5"/><path ${st} d="M12 9v6M9 12h6"/>`,
};
