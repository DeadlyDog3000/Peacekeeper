// PEACEKEEPER — the city behind the roof at night, painted on a canvas and blurred by CSS into bokeh: towers with lit
// windows, a river's reflections, far fires on the horizon to the east, a searchlight or two. Drawn once per size.
export function paintCity(cv) {
  const draw = () => {
    const W = cv.width = Math.round(cv.clientWidth / 2), H = cv.height = Math.round(cv.clientHeight / 2), c = cv.getContext("2d");
    let s = 1234567; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#06060c"); sky.addColorStop(0.45, "#0d0c18"); sky.addColorStop(0.62, "#2a1a1c"); sky.addColorStop(0.7, "#160f12"); sky.addColorStop(1, "#060506");
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    const horizon = H * 0.64;
    // fires far off on the horizon, their glow up into the smoke
    for (let i = 0; i < 5; i++) {
      const x = W * (0.55 + R() * 0.45), r = W * (0.05 + R() * 0.08), g = c.createRadialGradient(x, horizon, 0, x, horizon, r);
      g.addColorStop(0, "rgba(255,120,40,.35)"); g.addColorStop(1, "rgba(255,80,20,0)"); c.fillStyle = g; c.fillRect(x - r, horizon - r, r * 2, r * 2);
    }
    // searchlights
    c.globalCompositeOperation = "lighter";
    for (const [x, a] of [[0.18, -0.25], [0.86, 0.2]]) {
      const g = c.createLinearGradient(W * x, horizon, W * x + Math.sin(a) * H, 0); g.addColorStop(0, "rgba(170,180,255,.16)"); g.addColorStop(1, "rgba(170,180,255,0)");
      c.fillStyle = g; c.beginPath(); c.moveTo(W * x - 4, horizon); c.lineTo(W * x + Math.sin(a) * H - 40, 0); c.lineTo(W * x + Math.sin(a) * H + 40, 0); c.lineTo(W * x + 4, horizon); c.fill();
    }
    c.globalCompositeOperation = "source-over";
    // three rows of towers, far to near
    for (const [depth, tone, hmin, hmax, lit] of [[0, "#0e0d14", 0.06, 0.2, 0.25], [1, "#0a090e", 0.08, 0.32, 0.4], [2, "#060508", 0.04, 0.16, 0.55]]) {
      let x = -10;
      while (x < W) {
        const w = W * (0.02 + R() * 0.05), h = H * (hmin + R() * (hmax - hmin)), y = horizon - h + depth * H * 0.02;
        c.fillStyle = tone; c.fillRect(x, y, w, horizon - y + H * 0.05);
        // windows
        const cols = Math.max(2, Math.floor(w / 5)), rows = Math.floor(h / 6);
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          if (R() > lit * 0.8) continue;
          const warm = R() < 0.75; c.fillStyle = warm ? `rgba(255,${170 + R() * 50 | 0},${90 + R() * 50 | 0},${0.5 + R() * 0.5})` : `rgba(160,190,255,${0.4 + R() * 0.4})`;
          c.fillRect(x + 2 + i * (w - 3) / cols, y + 3 + j * 6, 3, 3);
        }
        // a red light on the tallest
        if (h > H * 0.25) { c.fillStyle = "rgba(255,40,40,.9)"; c.fillRect(x + w / 2 - 1, y - 3, 3, 3); }
        x += w + R() * 6;
      }
    }
    // the river: the lights drawn down into it, broken
    const ry = horizon + H * 0.04;
    c.fillStyle = "#050508"; c.fillRect(0, ry, W, H - ry);
    const src = c.getImageData(0, horizon - H * 0.3, W, H * 0.3);
    for (let y = 0; y < H - ry; y += 2) {
      const row = Math.max(0, Math.floor(H * 0.3) - 1 - Math.floor(y * 1.3)), off = Math.sin(y * 0.7) * 3;
      for (let x = 0; x < W; x += 2) {
        const i = (row * W + Math.max(0, Math.min(W - 1, Math.round(x + off)))) * 4, d = src.data;
        const k = 0.45 * (1 - y / (H - ry));
        if (d[i] + d[i + 1] > 140 && R() < 0.6) { c.fillStyle = `rgba(${d[i]},${d[i + 1]},${d[i + 2]},${k})`; c.fillRect(x, ry + y, 3, 1); }
      }
    }
    // big soft bokeh discs over all
    for (let i = 0; i < 26; i++) {
      const x = R() * W, y = horizon - H * 0.25 + R() * H * 0.4, r = 4 + R() * 14, warm = R() < 0.7;
      c.fillStyle = warm ? `rgba(255,190,120,${0.08 + R() * 0.12})` : `rgba(150,170,255,${0.06 + R() * 0.1})`;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
  };
  draw(); let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 150); });
}
