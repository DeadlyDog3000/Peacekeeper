// PEACEKEEPER — the gunsmith: a gun big in the middle, turned with the mouse, a marker on each part that can change
// (muzzle, optic, laser, magazine). Click a marker and its parts are listed on the left, each with its price; click
// one and it's on the gun. The optic's marker drags along the rail to slide the sight forward or back. Parts not yet
// bought go in the cart on the right until PURCHASE; leave without buying and the gun goes back as it was. Below, the
// gun as it is (A) against the gun as you're building it (B): damage over distance, shots to put a man down, and the
// numbers.
//
//   openGunsmith(root, { guns, slot: "p" | "s", onChange, onBack })   →   { close }
//   gunIcon(guns, key, att, w, h)   a gun's picture, side on (cached)
//   objIcon(obj, w, h, view)        any object's picture (gear)
import * as THREE from "three";
import * as C from "./campaign.js";
import { buildGun, dmgAt, handling } from "./arms.js";

// ---------------------------------------------------------------------------------------------------- pictures
let ICONR = null; const ICONS = new Map();
function iconRenderer(W, H) {
  if (!ICONR) { ICONR = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); ICONR.outputColorSpace = THREE.SRGBColorSpace; ICONR.toneMapping = THREE.ACESFilmicToneMapping; }
  ICONR.setSize(W, H, false); return ICONR;
}
function lit(s) { s.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 2.5); d.position.set(-1, 2, 3); s.add(d); }
// an object fitted into a w × h picture, seen from `view` (side: from its left, muzzle to the left; front: three-quarter)
export function objIcon(obj, W = 240, H = 160, view = "front", id = null) {
  if (id && ICONS.has(id)) return ICONS.get(id);
  const r = iconRenderer(W, H), s = new THREE.Scene(); lit(s); s.add(obj); obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const a = W / H, dir = view === "side" ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0.55, 0.25, 1).normalize();
  const span = view === "side" ? Math.max(sz.x / a, sz.y) : Math.max(Math.hypot(sz.x, sz.z) / a, sz.y * 1.1);
  const k = span / 2 * 1.1, cam = new THREE.OrthographicCamera(-k * a, k * a, k, -k, -10, 10);
  cam.position.copy(c).addScaledVector(dir, 3); cam.lookAt(c); cam.updateProjectionMatrix();
  r.setClearColor(0, 0); r.render(s, cam); s.remove(obj);
  const url = r.domElement.toDataURL(); if (id) ICONS.set(id, url); return url;
}
export function gunIcon(guns, key, att, W = 240, H = 90) {
  if (!guns || !guns[key]) return "";
  const id = key + JSON.stringify(att) + W + "x" + H; if (ICONS.has(id)) return ICONS.get(id);
  const { obj } = buildGun(guns, key, att); obj.traverse(o => { if (o.name === "beam") o.visible = false; }); obj.rotation.y = -Math.PI / 2;
  return objIcon(obj, W, H, "side", id);
}

const money = n => "$" + Math.round(n).toLocaleString("en-US");
const SLOT_NAME = { muzzle: "MUZZLE", optic: "OPTIC", laser: "LASER", mag: "MAGAZINE" };

// ---------------------------------------------------------------------------------------------------- the gunsmith
export function openGunsmith(root, opt) {
  const P = C.load(), lo = P.loadout, slot = opt.slot || "p";
  const list = slot === "p" ? C.PRIMARIES : C.SECONDARIES;
  // the gun as it's carried (A), and as it's being built (B)
  const carried = () => ({ key: slot === "p" ? lo.primary : lo.secondary, att: { ...(slot === "p" ? lo.pAtt : lo.sAtt) } });
  let A = carried(), B = { key: A.key, att: { ...A.att } }, panel = "guns", hover = null;
  root.innerHTML = `<div class="gs">
    <canvas class="gs-view"></canvas>
    <div class="gs-dots"></div>
    <div class="gs-left"><div class="gs-head"><button class="gs-back" aria-label="Back">&#8592;</button><b class="gs-title"></b></div><div class="gs-list"></div></div>
    <div class="gs-cart"></div>
    <div class="gs-hint">DRAG TO TURN · WHEEL TO ZOOM · DRAG THE OPTIC'S MARKER ALONG THE RAIL</div>
    <div class="gs-stats"></div></div>`;
  const $ = s => root.querySelector(s), cv = $(".gs-view");

  // ---- the view
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.4; R.setClearColor(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, 0.05, 20);
  scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x2a303c, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-2, 3, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb8ff, 1.8); rim.position.set(2, 1, -3); scene.add(rim);
  const turn = new THREE.Group(); scene.add(turn);
  let gun = null, info = null, dist = 2.2, yaw = 0, pitch = 0.08, yawGoal = 0.25, pitchGoal = 0.08, size = 1;
  function build() {
    if (gun) turn.remove(gun);
    ({ obj: gun, info } = buildGun(opt.guns, B.key, B.att)); gun.traverse(o => { if (o.name === "beam") o.visible = false; });
    gun.rotation.y = -Math.PI / 2; turn.add(gun); gun.updateMatrixWorld(true);
    // (centred on the turntable, the camera back far enough to see all of it)
    gun.position.set(0, 0, 0); gun.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gun), c = box.getCenter(new THREE.Vector3()); gun.position.sub(c);
    size = box.getSize(new THREE.Vector3()).length(); dist = size * 2.5;
  }
  function resize() { const w = root.clientWidth, h = root.clientHeight; R.setSize(w, h, false); cv.style.width = w + "px"; cv.style.height = h + "px"; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  // (dragging: turn the gun; on the optic's marker: slide the optic)
  let drag = null;
  cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, yaw: yawGoal, pitch: pitchGoal }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e => { if (!drag) return; yawGoal = drag.yaw + (e.clientX - drag.x) * 0.008; pitchGoal = Math.max(-0.7, Math.min(0.7, drag.pitch + (e.clientY - drag.y) * 0.006)); });
  cv.addEventListener("pointerup", () => { drag = null; });
  cv.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(0.45, Math.min(1.4, zoom * (1 + e.deltaY * 0.001))); }, { passive: false });
  let zoom = 1;
  // ---- the markers: a point on each part, in the gun's own frame
  const W = () => C.WEAPONS[B.key];
  function spots() {
    const w = W(), out = [];
    const opt = gun.getObjectByName("optic");
    out.push({ s: "muzzle", p: info.muzzle.clone() });
    if (w.att.optic.length > 1) out.push({ s: "optic", p: opt ? new THREE.Vector3(0, w.rail[0] + 0.03, opt.position.z) : new THREE.Vector3(0, w.rail[0] + 0.02, w.rail[1]) });
    if (w.att.laser.length > 1) out.push({ s: "laser", p: new THREE.Vector3(w.kind === "pistol" ? 0 : -0.03, w.side[0] - (w.kind === "pistol" ? 0.035 : 0), w.side[1]) });
    if (w.att.mag.length > 1) { const m = gun.getObjectByProperty("isMesh", true) && findMag(); out.push({ s: "mag", p: m || new THREE.Vector3(0, -0.08, 0.05) }); }
    return out;
  }
  function findMag() { let m = null; gun.traverse(o => { if (!m && o.isMesh && /_mag$/.test(o.name)) m = o; }); if (!m) return null;
    const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); return gun.worldToLocal(c); }
  const dots = $(".gs-dots");
  function drawDots() {
    dots.innerHTML = spots().map(d => `<button class="gs-dot ${panel === d.s ? "on" : ""} ${d.s === "optic" && W().railLen[1] > W().railLen[0] ? "slide" : ""}" data-s="${d.s}" title="${SLOT_NAME[d.s]}"><i></i><span>${SLOT_NAME[d.s]}</span></button>`).join("");
    dots.querySelectorAll(".gs-dot").forEach(b => {
      b.onpointerdown = e => { e.stopPropagation(); const s = b.dataset.s; b.setPointerCapture(e.pointerId);
        // (the optic's marker dragged: along the rail, the gun's z, as the mouse goes left and right on the screen)
        const sl = s === "optic" && b.classList.contains("slide") && B.att.optic !== "iron" ? { x: e.clientX, z: B.att.opticZ || 0, moved: false } : null;
        b.onpointermove = m => { if (!sl) return; const px = projLen(); if (!px) return; const dz = (m.clientX - sl.x) / px; if (Math.abs(m.clientX - sl.x) > 3) sl.moved = true;
          const w = W(); B.att.opticZ = Math.max(w.railLen[0], Math.min(w.railLen[1], sl.z + dz)); const o = gun.getObjectByName("optic"); if (o) o.position.z = w.rail[1] + B.att.opticZ; };
        b.onpointerup = () => { b.onpointermove = b.onpointerup = null; if (sl && sl.moved) { B.att.opticZ = Math.round(B.att.opticZ * 1000) / 1000; changed(false); } else { panel = s; drawLeft(); drawDots(); } };
      };
    });
  }
  // (how many screen pixels one metre along the gun's length is, now)
  function projLen() { const a = new THREE.Vector3(0, 0, 0).applyMatrix4(gun.matrixWorld).project(cam), b = new THREE.Vector3(0, 0, 0.1).applyMatrix4(gun.matrixWorld).project(cam);
    return (b.x - a.x) / 2 * root.clientWidth / 0.1 || 0; }
  function placeDots() {
    const sp = spots(), els = dots.children;
    for (let i = 0; i < sp.length && i < els.length; i++) { const v = sp[i].p.clone().applyMatrix4(gun.matrixWorld).project(cam);
      els[i].style.transform = `translate(${(v.x + 1) / 2 * root.clientWidth}px, ${(1 - v.y) / 2 * root.clientHeight}px)`; }
  }
  let alive = true;
  const clock = new THREE.Clock();
  function frame() {
    if (!alive) return; requestAnimationFrame(frame);
    if (root.clientWidth !== R.domElement.width / R.getPixelRatio()) resize();
    const dt = Math.min(0.05, clock.getDelta()); if (!drag) yawGoal += dt * 0.0;
    yaw += (yawGoal - yaw) * Math.min(1, dt * 8); pitch += (pitchGoal - pitch) * Math.min(1, dt * 8);
    turn.rotation.set(pitch, yaw, 0);
    // (the gun a little right of the middle and up: the list on the left, the numbers below)
    const d = dist * zoom; cam.position.set(-size * 0.08, -size * 0.06, d); cam.lookAt(-size * 0.08, -size * 0.06, 0);
    R.render(scene, cam); placeDots();
  }

  // ---- the left: guns, or a part's choices
  function drawLeft() {
    const head = $(".gs-title"), box = $(".gs-list");
    if (panel === "guns") {
      head.textContent = slot === "p" ? "PRIMARY WEAPON SYSTEM" : "SECONDARY WEAPON SYSTEM";
      box.className = "gs-list two";
      box.innerHTML = list.map(k => { const w = C.WEAPONS[k], own = C.ownsGun(k);
        return `<button class="gs-card ${k === B.key ? "on" : ""}" data-gun="${k}"><img src="${gunIcon(opt.guns, k, C.defaultAtt(k))}" alt=""><b>${w.name}</b><span>${w.cls}</span>${own ? (k === A.key ? "<em class='eq'>EQUIPPED</em>" : "") : `<em>${money(C.gunPrice(k))}${C.shortBy(C.GUN_LEVEL[k]) ? ` · LVL ${C.GUN_LEVEL[k]}` : ""}</em>`}</button>`; }).join("");
      box.querySelectorAll("[data-gun]").forEach(b => b.onclick = () => { const k = b.dataset.gun; if (k === B.key) return; B = { key: k, att: C.defaultAtt(k) }; if (C.ownsGun(k) && k === A.key) B.att = { ...A.att }; changed(true); });
    } else {
      const s = panel, w = W(); head.textContent = SLOT_NAME[s];
      box.className = "gs-list";
      box.innerHTML = w.att[s].map(a => { const d = C.ATT[s][a], own = C.ownsAtt(a), price = C.attPrice(s, a), att = { ...B.att, [s]: a };
        return `<button class="gs-card wide ${B.att[s] === a ? "on" : ""}" data-att="${a}"><img src="${gunIcon(opt.guns, B.key, att, 200, 70)}" alt=""><b>${d.name}</b>${own ? (A.key === B.key && A.att[s] === a ? "<em class='eq'>EQUIPPED</em>" : "") : `<em>${money(price)}</em>`}<p>${d.desc || ""}</p></button>`; }).join("");
      box.querySelectorAll("[data-att]").forEach(b => { b.onclick = () => { B.att[s] = b.dataset.att; if (s === "optic") B.att.opticZ = 0; changed(true); };
        b.onmouseenter = () => { hover = { ...B.att, [s]: b.dataset.att }; drawStats(); }; b.onmouseleave = () => { hover = null; drawStats(); }; });
    }
  }
  $(".gs-back").onclick = () => { if (panel !== "guns") { panel = "guns"; drawLeft(); drawDots(); } else { close(); opt.onBack && opt.onBack(); } };

  // ---- the cart: what B needs that isn't owned
  function cart() {
    const out = []; if (!C.ownsGun(B.key)) out.push({ kind: "gun", id: B.key, name: C.WEAPONS[B.key].name, price: C.gunPrice(B.key) });
    for (const s of ["muzzle", "optic", "laser", "mag"]) { const a = B.att[s]; if (a && !C.ownsAtt(a)) out.push({ kind: "att", s, id: a, name: C.ATT[s][a].name, price: C.attPrice(s, a) }); }
    return out;
  }
  function drawCart() {
    const c = cart(), el = $(".gs-cart"); el.classList.toggle("on", c.length > 0);
    if (!c.length) { el.innerHTML = ""; return; }
    const total = c.reduce((n, i) => n + i.price, 0), can = P.money >= total;
    el.innerHTML = `<div class="gs-head"><b>SHOPPING CART</b></div>${c.map(i => `<div class="gs-line"><span>${i.name}</span><em>${money(i.price)}</em></div>`).join("")}
      <div class="gs-line total"><span>TOTAL</span><em>${money(total)}</em></div><div class="gs-line"><span>YOU HAVE</span><em class="${can ? "" : "short"}">${money(P.money)}</em></div>
      <div class="gs-buy"><button data-buy ${can ? "" : "disabled"}>${can ? "PURCHASE" : "NOT ENOUGH MONEY"}</button><button data-revert class="ghost">REVERT</button></div>`;
    el.querySelector("[data-buy]").onclick = () => { if (P.money < total) return;
      for (const i of c) i.kind === "gun" ? C.buyGun(i.id) : C.buyAtt(i.s, i.id); commit(); };
    el.querySelector("[data-revert]").onclick = () => { B = { key: A.key, att: { ...A.att } }; changed(true); };
  }
  // ---- B on the gun: if nothing in it needs buying, it's what's carried
  function commit() {
    if (B.key !== A.key) C.swapGun(slot, B.key);
    if (slot === "p") lo.pAtt = { ...B.att }; else lo.sAtt = { ...B.att };
    C.save(); A = carried(); opt.onChange && opt.onChange(); drawLeft(); drawCart(); drawStats();
  }
  function changed(rebuild) {
    if (rebuild) build();
    if (!cart().length) commit(); else { drawLeft(); drawCart(); drawStats(); }
    drawDots();
  }

  // ---- the numbers: A against B (or against the part under the mouse)
  function drawStats() {
    const a = C.statsFor(A.key, A.att), bAtt = hover || B.att, b = C.statsFor(B.key, bAtt), ha = handling(a), hb = handling(b), same = JSON.stringify([A.key, A.att]) === JSON.stringify([B.key, bAtt]);
    // (lower is better for some: the colour says which way it went)
    const row = (name, va, vb, unit, better, max, fix = 0) => {
      const f = v => (+v).toFixed(fix), diff = !same && Math.abs(va - vb) > 1e-6, good = better === "up" ? vb > va : vb < va;
      return `<div class="gs-row"><span>${name}</span><b>${diff ? `<i class="a">${f(va)}</i> › <i class="${good ? "up" : "down"}">${f(vb)}</i>` : f(vb)} <small>${unit}</small></b><u><s style="width:${Math.max(2, Math.min(100, vb / max * 100))}%"></s></u></div>`; };
    const modes = b.modes.map(m => m.toUpperCase()).join(" | ");
    $(".gs-stats").innerHTML = `<canvas class="gs-graph" width="460" height="230"></canvas>
      <div class="gs-col">
        <div class="gs-row top"><span>AMMUNITION</span><b>${b.cal}</b></div>
        ${row("MUZZLE VELOCITY", a.velK, b.velK, "m/s", "up", 1000)}
        ${row("MAXIMUM RANGE", ha.range, hb.range, "m", "up", 2000)}
        ${row("DISPERSION", ha.moa, hb.moa, "MOA", "down", 40, 1)}
        ${row("DAMAGE", a.dmgK, b.dmgK, "", "up", 90)}
        ${row("MAGAZINE", a.magSize, b.magSize, "rds", "up", 45)}
      </div>
      <div class="gs-col">
        <div class="gs-row top"><span>FIRE MODES</span><b>${modes} | SAFE</b></div>
        ${row("RATE OF FIRE", a.rpm, b.rpm, "rds/min", "up", 900)}
        ${row("MASS", a.massK, b.massK, "kg", "down", 6, 2)}
        ${row("DRAW TIME", ha.draw, hb.draw, "s", "down", 1.2, 2)}
        ${row("ADS TIME", ha.ads, hb.ads, "s", "down", 0.8, 2)}
        ${row("RELOAD TIME", a.reload, b.reload, "s", "down", 3.5, 2)}
        ${row("RECOIL", a.recoilK, b.recoilK, "", "down", 2.5, 2)}
        ${row("HEARD AT", a.hear, b.hear, "m", "down", 90)}
      </div>`;
    graph($(".gs-graph"), a, b, same);
  }
  // damage against distance: the body (A dim, B bright), and the shots to put a man down (100 hp) at the hip's range
  // and at the sight's
  function graph(cv, a, b, same) {
    const c = cv.getContext("2d"), W = cv.width, H = cv.height, L = 44, T = 26, Rr = 14, Bm = 34, D = 500, top = 100;
    c.clearRect(0, 0, W, H); c.font = "11px Rajdhani, Oswald, sans-serif"; c.fillStyle = "rgba(240,242,246,.55)"; c.strokeStyle = "rgba(240,242,246,.12)"; c.lineWidth = 1;
    const x = d => L + d / D * (W - L - Rr), y = v => T + (1 - v / top) * (H - T - Bm);
    for (let d = 0; d <= D; d += 100) { c.beginPath(); c.moveTo(x(d), T); c.lineTo(x(d), H - Bm); c.stroke(); c.textAlign = "center"; c.fillText(d, x(d), H - Bm + 14); }
    for (let v = 0; v <= top; v += 25) { c.beginPath(); c.moveTo(L, y(v)); c.lineTo(W - Rr, y(v)); c.stroke(); c.textAlign = "right"; c.fillText(v, L - 6, y(v) + 4); }
    c.textAlign = "center"; c.fillText("DISTANCE (M)", (L + W - Rr) / 2, H - 6);
    c.save(); c.translate(12, (T + H - Bm) / 2); c.rotate(-Math.PI / 2); c.fillText("DAMAGE", 0, 0); c.restore();
    const line = (st, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let d = 0; d <= D; d += 5) { const v = dmgAt(st, d); d ? c.lineTo(x(d), y(v)) : c.moveTo(x(d), y(v)); } c.stroke(); };
    // (a headshot: always a kill, drawn as a line at the top)
    c.strokeStyle = "rgba(232,120,120,.7)"; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x(0), y(100)); c.lineTo(x(D), y(100)); c.stroke(); c.setLineDash([]);
    if (!same) line(a, "rgba(200,170,110,.55)", 1.5);
    line(b, "#e3b65e", 2.2);
    c.textAlign = "left"; c.fillStyle = "rgba(232,120,120,.9)"; c.fillText("HEAD", L + 6, y(100) - 5);
    // the shots to down, in circles
    const stk = d => Math.ceil(100 / dmgAt(b, d));
    [[25, "HIP"], [150, "SIGHT"], [400, "FAR"]].forEach(([d, n], i) => { const cx = W - 30 - (2 - i) * 46, cy = T + 22;
      c.fillStyle = "rgba(201,160,80,.85)"; c.beginPath(); c.arc(cx, cy, 16, 0, 7); c.fill(); c.fillStyle = "#14161a"; c.textAlign = "center"; c.font = "600 13px Rajdhani, Oswald, sans-serif"; c.fillText(stk(d), cx, cy + 4);
      c.fillStyle = "rgba(240,242,246,.6)"; c.font = "9px Rajdhani, Oswald, sans-serif"; c.fillText(n, cx, cy + 28); c.font = "11px Rajdhani, Oswald, sans-serif"; });
    c.fillStyle = "rgba(240,242,246,.45)"; c.textAlign = "right"; c.fillText("SHOTS TO DOWN", W - 14 - 2 * 46 - 46, T + 26);
  }
  function close() {
    alive = false;
    // (leaving with things in the cart: the gun goes back as it was)
    R.dispose(); root.innerHTML = "";
  }
  build(); resize(); drawLeft(); drawCart(); drawStats(); drawDots(); frame();
  addEventListener("resize", resize);
  return { close, get draft() { return B; } };
}
