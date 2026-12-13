// PEACEKEEPER — what lies behind the roof the soldier stands on, painted on a canvas and blurred by CSS: the front's own
// town at dusk, in the front's own light, as its battles are. The east: a Ukrainian town under the overcast going dark,
// its panel blocks of flats mostly blacked out, an onion dome and a mast, smoke going up from fires on the horizon. Yemen:
// a highland town in the dust at sundown, tower houses with their white-edged windows lit, minarets, the mountains
// behind. Drawn once per size.
export function paintCity(cv, front = "east") {
  const ME = front === "yemen";
  const draw = () => {
    const W = cv.width = Math.round(cv.clientWidth / 2), H = cv.height = Math.round(cv.clientHeight / 2), c = cv.getContext("2d");
    let s = ME ? 7654321 : 1234567; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const horizon = H * 0.64;
    // the sky: the overcast's last grey light, or the dust lit amber by the sun just gone
    const sky = c.createLinearGradient(0, 0, 0, horizon);
    if (ME) { sky.addColorStop(0, "#14121a"); sky.addColorStop(0.45, "#3a2a2a"); sky.addColorStop(0.8, "#8a5a38"); sky.addColorStop(1, "#c08048"); }
    else { sky.addColorStop(0, "#0c0f14"); sky.addColorStop(0.5, "#1d232b"); sky.addColorStop(0.85, "#3a3c3e"); sky.addColorStop(1, "#4a4440"); }
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    // (cloud: long soft bands across it)
    for (let i = 0; i < 9; i++) { const y = R() * horizon * 0.8, h = 6 + R() * 18, g = c.createLinearGradient(0, y - h, 0, y + h);
      const col = ME ? "60,40,40" : "8,10,14"; g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.5, `rgba(${col},${0.25 + R() * 0.3})`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g; c.fillRect(0, y - h, W, h * 2); }
    // Yemen: the mountains behind, ridge over ridge into the dust
    if (ME) for (const [k, col] of [[0, "#6a4632"], [1, "#4a3228"], [2, "#2e2220"]]) {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, horizon); let y = horizon - H * (0.12 - k * 0.03);
      for (let x = 0; x <= W; x += 6) { y += (R() - 0.5) * 7 - (y - (horizon - H * (0.13 - k * 0.035))) * 0.08; c.lineTo(x, Math.min(horizon, y)); }
      c.lineTo(W, horizon); c.fill(); }
    // fires on the horizon to the east, and their smoke going up into the low cloud
    for (let i = 0; i < (ME ? 2 : 4); i++) {
      const x = W * (0.5 + R() * 0.5), r = W * (0.04 + R() * 0.06), g = c.createRadialGradient(x, horizon, 0, x, horizon, r);
      g.addColorStop(0, "rgba(255,120,40,.45)"); g.addColorStop(1, "rgba(255,80,20,0)"); c.fillStyle = g; c.fillRect(x - r, horizon - r, r * 2, r * 2);
      let px = x, w = 4; for (let y = horizon; y > horizon - H * (0.3 + R() * 0.25); y -= 3) { px += 0.6 + (R() - 0.5) * 1.5; w += 0.35;
        const lit = Math.max(0, 1 - (horizon - y) / (H * 0.12)); c.fillStyle = `rgba(${30 + lit * 120 | 0},${26 + lit * 50 | 0},${24 + lit * 20 | 0},${0.12 + lit * 0.15})`;
        c.beginPath(); c.ellipse(px, y, w, 3.5, 0, 0, 7); c.fill(); } }
    // the town, three rows far to near
    for (const [depth, tone, lit] of ME ? [[0, "#3a2a24", 0.16], [1, "#281d1a", 0.22], [2, "#160f0e", 0.3]] : [[0, "#1c1e22", 0.05], [1, "#131418", 0.08], [2, "#0a0a0c", 0.1]]) {
      let x = -10;
      while (x < W) {
        const base = horizon + depth * H * 0.02; let w, h;
        if (ME) {
          const r = R();
          if (r < 0.1) { // a minaret: a slim shaft, a gallery, a little dome
            const mh = H * (0.16 + R() * 0.1), mw = 4 + R() * 2; c.fillStyle = tone; c.fillRect(x, base - mh, mw, mh); c.fillRect(x - 1.5, base - mh * 0.78, mw + 3, 2);
            c.beginPath(); c.arc(x + mw / 2, base - mh, mw * 0.7, Math.PI, 0); c.fill(); c.fillStyle = "rgba(140,255,170,.5)"; c.fillRect(x + mw / 2 - 0.5, base - mh * 0.8, 1, 1.5);
            x += mw + 6 + R() * 10; continue; }
          w = W * (0.018 + R() * 0.03); h = H * (0.06 + R() * (depth === 1 ? 0.16 : 0.1));
          c.fillStyle = tone; c.fillRect(x, base - h, w, h + H * 0.05);
          // (the parapet's teeth along the flat roof)
          for (let k = 0; k < w; k += 3) if (R() < 0.6) c.fillRect(x + k, base - h - 2, 1.6, 2);
          const rows = Math.floor(h / 7), cols = Math.max(1, Math.floor(w / 6));
          for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { if (R() > lit) continue;
            const wx = x + 2 + i * (w - 3) / cols, wy = base - h + 4 + j * 7;
            c.fillStyle = "rgba(235,220,190,.5)"; c.fillRect(wx - 0.6, wy - 0.6, 3.2, 3.6);   // (the white plaster round it)
            c.fillStyle = `rgba(255,${160 + R() * 50 | 0},${70 + R() * 40 | 0},${0.6 + R() * 0.4})`; c.fillRect(wx, wy, 2, 2.4); }
        } else {
          const r = R();
          if (r < 0.06 && depth === 1) { // a church: the onion dome on its drum, a cross
            const cw = 10 + R() * 6, ch = H * 0.08; c.fillStyle = tone; c.fillRect(x, base - ch, cw, ch); c.fillRect(x + cw * 0.3, base - ch - 7, cw * 0.4, 7);
            c.beginPath(); c.ellipse(x + cw / 2, base - ch - 10, cw * 0.32, 6, 0, 0, 7); c.fill(); c.fillRect(x + cw / 2 - 0.5, base - ch - 22, 1, 7); c.fillRect(x + cw / 2 - 2.5, base - ch - 19, 5, 1);
            x += cw + 4; continue; }
          if (r < 0.1 && depth === 0) { // a mast with its warning lamps
            const mh = H * 0.3; c.strokeStyle = tone; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, base); c.lineTo(x + 2, base - mh); c.lineTo(x + 4, base); c.stroke();
            c.fillStyle = "rgba(255,40,40,.9)"; c.fillRect(x + 1, base - mh - 2, 2.5, 2.5); c.fillRect(x + 1.5, base - mh * 0.55, 2, 2); x += 10; continue; }
          // a panel block of flats: five storeys, or nine, long and flat-topped, its grid of windows mostly dark
          const tall = R() < 0.35; w = W * (tall ? 0.03 + R() * 0.03 : 0.06 + R() * 0.07); h = H * (tall ? 0.2 + R() * 0.06 : 0.1 + R() * 0.03) * (1 - depth * 0.12);
          c.fillStyle = tone; c.fillRect(x, base - h, w, h + H * 0.05);
          const rows = Math.floor(h / 5.5), cols = Math.max(2, Math.floor(w / 5));
          for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { if (R() > lit) continue;
            const warm = R() < 0.8; c.fillStyle = warm ? `rgba(255,${170 + R() * 40 | 0},${90 + R() * 40 | 0},${0.5 + R() * 0.5})` : `rgba(170,200,255,${0.3 + R() * 0.3})`;
            c.fillRect(x + 1.5 + i * (w - 2) / cols, base - h + 3 + j * 5.5, 2.6, 2.6); }
          // (the gutted one: a black hole torn in its side)
          if (R() < 0.18) { c.fillStyle = "#050506"; c.beginPath(); c.ellipse(x + w * (0.3 + R() * 0.4), base - h * (0.5 + R() * 0.3), w * 0.12, h * 0.16, R(), 0, 7); c.fill(); }
        }
        x += w + R() * 6;
      }
    }
    // the ground before it: dark fields, or the dust; and the lit edges of the near roofs over it
    const gy = horizon + H * 0.04, gg = c.createLinearGradient(0, gy, 0, H);
    gg.addColorStop(0, ME ? "#1a1210" : "#0b0b0d"); gg.addColorStop(1, "#040404"); c.fillStyle = gg; c.fillRect(0, gy, W, H - gy);
    // big soft lights over all, the colour of the place's lamps
    for (let i = 0; i < 22; i++) {
      const x = R() * W, y = horizon - H * 0.2 + R() * H * 0.3, r = 4 + R() * 12, warm = R() < (ME ? 0.92 : 0.75);
      c.fillStyle = warm ? `rgba(255,${ME ? 170 : 190},${ME ? 90 : 120},${0.06 + R() * 0.1})` : `rgba(170,190,230,${0.05 + R() * 0.08})`;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
  };
  draw(); let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 150); });
}
