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
import { buildGun, dmgAt, handling, SLOTS, pairs } from "./arms.js";
import { paintZones } from "./parts.js";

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

// close in on one part of a gun: `p` its place on the gun, `span` how much of it to show (m); the laser's is on his right
function partIcon(guns, key, att, slot, p, span) {
  const id = "part" + slot + key + JSON.stringify(att); if (ICONS.has(id)) return ICONS.get(id); const W = 240, H = 130, r = iconRenderer(W, H), s = new THREE.Scene(); lit(s, r);
  const { obj } = buildGun(guns, key, att); obj.traverse(o => { if (o.name === "beam") o.visible = false; }); const rt = slot === "laser"; obj.rotation.y = rt ? Math.PI / 2 : -Math.PI / 2; s.add(obj); obj.updateMatrixWorld(true);
  const c = p.clone().applyMatrix4(obj.matrixWorld), cam = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2 * H / W, -span / 2 * H / W, 0.01, 10); cam.position.set(c.x - 0.5 * (rt ? -1 : 1), c.y + 0.4, c.z + 2); cam.lookAt(c); cam.updateMatrixWorld();
  r.setClearColor(0, 0); const ex = r.toneMappingExposure; r.toneMappingExposure = 2; r.render(s, cam); r.toneMappingExposure = ex; const url = r.domElement.toDataURL(); ICONS.set(id, url); return url;
}
const SPAN = { muzzle: 0.26, barrel: 0.42, foregrip: 0.3, laser: 0.26, light: 0.28, optic: 0.34, sight2: 0.34, mag: 0.38, grip: 0.28, stock: 0.46 };
const money = n => "$" + Math.round(n).toLocaleString("en-US");
const SLOT_NAME = { muzzle: "MUZZLE", barrel: "BARREL", foregrip: "FOREGRIP", laser: "LASER", light: "LIGHT", optic: "OPTIC", sight2: "SECOND SIGHT", glow: "RETICLE COLOUR", mag: "MAGAZINE", ammo: "AMMUNITION", internals: "INTERNALS", grip: "PISTOL GRIP", stock: "STOCK", finish: "FINISH" };
// (the numbers a part changes, in words, for its card: [field, what it's called, whether more is better])
const CHANGES = [["recoil", "RECOIL", -1], ["spread", "SPREAD", -1], ["hip", "HIP SPREAD", -1], ["ads", "TIME TO AIM", -1], ["vel", "VELOCITY", 1], ["dmg", "DAMAGE", 1], ["rpm", "RATE OF FIRE", 1], ["reloadK", "RELOAD", -1], ["range", "RANGE", 1], ["hard", "AGAINST METAL", 1]];
const effects = d => { const out = CHANGES.filter(([f]) => d[f] && d[f] !== 1).map(([f, n, up]) => `<i class="${(d[f] > 1) === (up > 0) ? "up" : "down"}">${n} ${d[f] > 1 ? "+" : "−"}${Math.round(Math.abs(d[f] - 1) * 100)}%</i>`);
  if (d.more) out.push(`<i class="${d.more > 0 ? "up" : "down"}">ROUNDS ${d.more > 0 ? "+" : "−"}${Math.round(Math.abs(d.more) * 100)}%</i>`); if (d.hear || d.hearK) out.push(`<i class="${(d.hear || 90) * (d.hearK || 1) < 90 ? "up" : "down"}">${d.hear ? `HEARD AT ${d.hear} M` : `HEARD ${d.hearK > 1 ? "FURTHER" : "LESS FAR"}`}</i>`); if (d.zoom >= 2) out.push(`<i class="up">${d.zoom}×</i>`);
  if (d.mass) out.push(`<i class="${d.mass < 0 ? "up" : "down"}">${d.mass > 0 ? "+" : "−"}${Math.abs(d.mass * 1000).toFixed(0)} G</i>`); return out.length ? `<span class="fx">${out.join("")}</span>` : ""; };

// ---------------------------------------------------------------------------------------------------- the gunsmith
export function openGunsmith(root, opt) {
  const P = C.load(), lo = P.loadout, slot = opt.slot || "p";
  const list = slot === "p" ? C.PRIMARIES : slot === "x" ? C.SPECIALS : C.SECONDARIES;
  // the gun as it's carried (A), and as it's being built (B)
  const carried = () => { const k = slot === "p" ? lo.primary : slot === "x" ? (lo.special || C.SPECIALS[0] || "rpg7") : lo.secondary; return { key: k, att: { ...C.defaultAtt(k), ...(slot === "p" ? lo.pAtt : slot === "x" ? (lo.xAtt || C.gunAtt(k)) : lo.sAtt) } }; };
  // (the slots this gun has more than one thing for)
  const open = () => SLOTS.filter(s => C.WEAPONS[B.key].att[s].length > 1);
  let A = carried(), B = { key: A.key, att: { ...A.att } }, panel = "guns", hover = null;
  const seen = {};   // (what each gun was set up with while this menu's open: clicking between guns keeps it)
  let zone = "all";  // (the finish panel: painting the whole gun, or one part of it)
  root.innerHTML = `<div class="gs">
    <canvas class="gs-view"></canvas>
    <div class="gs-dots"></div>
    <div class="gs-left"><div class="gs-head"><button class="gs-back" aria-label="Back">&#8592;</button><b class="gs-title"></b></div><div class="gs-tabs"></div><div class="gs-list"></div></div>
    <div class="gs-cart"></div>
    <div class="gs-hint">DRAG TO TURN · WHEEL TO ZOOM · DRAG THE OPTIC'S MARKER ALONG THE RAIL</div>
    <div class="gs-stats"></div></div>`;
  const swatch = (s, a) => { const d = (C.ATT[s] || {})[a] || {}; return s === "finish" && d.paint ? `<i class="sw" style="background:linear-gradient(120deg,${d.paint.c.map(c => "#" + c.toString(16).padStart(6, "0")).concat(d.paint.c.length < 2 ? "#" + d.paint.c[0].toString(16).padStart(6, "0") : []).join(",")})"></i>` : s === "glow" ? `<i class="sw" style="background:rgb(${d.rgb})"></i>` : ""; };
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
    const at = (n, dy = 0) => { const o = gun.getObjectByName(n); if (!o) return null; const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return null; const p = gun.worldToLocal(b.getCenter(new THREE.Vector3())); p.y += dy; return p; };
    const hg = w.hg || [0.07, 0.28], V = (x, y, z) => new THREE.Vector3(x, y, z), my = w.muzzle[1], P = {
      muzzle: info.muzzle.clone(), barrel: V(0, my, w.muzzle[2] - (w.kind === "pistol" ? 0.06 : 0.12)), foregrip: at("foregrip") || V(0, hg[0] - 0.03, hg[1] + 0.07), light: at("light") || V(0.03, w.side[0] + 0.012, w.side[1] + 0.05),
      optic: opt ? V(0, w.rail[0] + 0.03, opt.position.z) : V(0, w.rail[0] + 0.02, w.rail[1]), sight2: at("sight2") || (opt ? V(0, w.rail[0] + 0.034, opt.position.z - 0.085) : V(0, w.rail[0] + 0.03, w.rail[1] + 0.09)), glow: opt ? V(0, w.rail[0] + 0.075, opt.position.z) : V(0, w.rail[0] + 0.065, w.rail[1]),
      laser: V(w.kind === "pistol" ? 0 : -0.03, w.side[0] - (w.kind === "pistol" ? 0.035 : 0), w.side[1]), mag: findMag() || V(0, -0.08, 0.05), ammo: (findMag() || V(0, -0.03, 0.12)).add(V(0, 0.055, 0)), internals: V(0, my - 0.012, w.kind === "pistol" ? 0 : 0.015), grip: V(0, -0.045, -0.02), stock: V(0, Math.min(my, 0.06), w.butt * 0.72), finish: V(0, my + 0.005, w.kind === "pistol" ? 0.09 : hg[1] - 0.05) };
    for (const s of open()) out.push({ s, p: P[s] });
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
  let alive = true, camX = -size * 0.08, camD = dist || 2.2;
  const clock = new THREE.Clock();
  function frame() {
    if (!alive) return; requestAnimationFrame(frame);
    if (root.clientWidth !== R.domElement.width / R.getPixelRatio()) resize();
    const dt = Math.min(0.05, clock.getDelta()); if (!drag) yawGoal += dt * 0.0;
    yaw += (yawGoal - yaw) * Math.min(1, dt * 8); pitch += (pitchGoal - pitch) * Math.min(1, dt * 8);
    turn.rotation.set(pitch, yaw, 0);
    // (the gun a little right of the middle and up: the list on the left, the numbers below)
    const full = $(".gs-cart").classList.contains("on"), ox = full ? size * 0.015 : -size * 0.08, d = dist * zoom * (full ? 1.22 : 1); camX += (ox - camX) * Math.min(1, dt * 6); camD += (d - camD) * Math.min(1, dt * 8); cam.position.set(camX, -size * 0.06, camD); cam.lookAt(camX, -size * 0.06, 0);
    R.render(scene, cam); placeDots();
  }

  // ---- the left: guns, or a part's choices
  function drawLeft() {
    const head = $(".gs-title"), box = $(".gs-list");
    $(".gs-tabs").innerHTML = panel === "guns" || panel === "parts" ? `<button class="${panel === "guns" ? "on" : ""}" data-tab="guns">GUNS</button><button class="${panel === "parts" ? "on" : ""}" data-tab="parts">PARTS · ${open().length}</button>` : "";
    root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { panel = b.dataset.tab; drawLeft(); drawDots(); });
    if (panel === "parts") {
      // (every slot of the gun, with what's in it)
      head.textContent = C.WEAPONS[B.key].name; box.className = "gs-list parts";
      box.innerHTML = open().map(s => { const a = B.att[s], d = C.ATT[s][a] || {}, plain = a === C.defaultAtt(B.key)[s];
        const own = s === "finish" ? Object.keys(B.att.paint || {}).length : 0;
        return `<button class="gs-part ${plain && !own ? "" : "fit"}" data-part="${s}"><span>${SLOT_NAME[s]}</span><b>${swatch(s, a)}${d.name || "NONE"}${own ? ` · ${own} PART${own > 1 ? "S" : ""} OWN COLOURS` : ""}</b><em>${C.ownsAtt(a) ? (W().att[s].length - 1) + " MORE" : money(C.attPrice(s, a))}</em></button>`; }).join("") + `<button class="gs-part strip" data-strip><b>STRIP TO STANDARD</b></button>`;
      box.querySelectorAll("[data-part]").forEach(b => { b.onclick = () => { panel = b.dataset.part; drawLeft(); drawDots(); }; b.onmouseenter = () => dots.querySelector(`[data-s="${b.dataset.part}"]`)?.classList.add("hot"); b.onmouseleave = () => dots.querySelectorAll(".hot").forEach(d => d.classList.remove("hot")); });
      box.querySelector("[data-strip]").onclick = () => { B.att = C.defaultAtt(B.key); changed(true); };
    } else if (panel === "guns") {
      head.textContent = slot === "p" ? "PRIMARY WEAPON SYSTEM" : slot === "x" ? "SPECIAL WEAPON · CARRIED AS WELL" : "SECONDARY WEAPON SYSTEM";
      box.className = "gs-list two";
      box.innerHTML = list.map(k => { const w = C.WEAPONS[k], own = C.ownsGun(k);
        return `<button class="gs-card ${k === B.key ? "on" : ""}" data-gun="${k}"><img src="${gunIcon(opt.guns, k, C.defaultAtt(k))}" alt=""><b>${w.name}</b><span>${w.cls}</span>${own ? (k === A.key && (slot !== "x" || lo.special) ? "<em class='eq'>EQUIPPED</em>" : "") : `<em>${money(C.gunPrice(k))}${C.shortBy(C.GUN_LEVEL[k]) ? ` · LVL ${C.GUN_LEVEL[k]}` : ""}</em>`}</button>`; }).join("");
      // (the special weapon: carried on your back as a third weapon, or left at the base)
      if (slot === "x") {
        box.insertAdjacentHTML("afterbegin", `<button class="gs-card wide" data-carry style="grid-column:1/-1;text-align:left;padding:14px 16px"><b>${lo.special ? "CARRIED · KEY 3" : "NOT CARRIED"}</b><span>${lo.special ? `ON YOUR BACK, WITH ${C.ROCKET_BAG} ROCKETS IN ITS BAG · CLICK TO LEAVE IT AT THE BASE` : C.ownsGun(B.key) ? "CLICK TO CARRY IT AS YOUR THIRD WEAPON" : "BUY IT TO CARRY IT AS YOUR THIRD WEAPON"}</span></button>`);
        box.querySelector("[data-carry]").onclick = () => { if (lo.special) C.swapGun("x", null); else if (C.ownsGun(B.key)) C.swapGun("x", B.key); else return;
          A = carried(); B = { key: A.key, att: { ...A.att } }; opt.onChange && opt.onChange(); drawLeft(); drawCart(); drawStats(); };
      }
      box.querySelectorAll("[data-gun]").forEach(b => b.onclick = () => { const k = b.dataset.gun; if (k === B.key) return; seen[B.key] = { ...B.att }; B = { key: k, att: seen[k] ? { ...seen[k] } : C.gunAtt(k) }; if (C.ownsGun(k) && k === A.key && !seen[k]) B.att = { ...A.att }; changed(true); });
    } else if (panel === "finish" && paintZones(B.key).length) drawPaint(head, box);
    else {
      const s = panel, w = W(), spot = (spots().find(d => d.s === s) || { p: new THREE.Vector3() }).p; head.textContent = SLOT_NAME[s];
      box.className = "gs-list";
      box.innerHTML = w.att[s].map(a => { const d = C.ATT[s][a], own = C.ownsAtt(a), price = C.attPrice(s, a), att = { ...B.att, [s]: a }, flat = s === "ammo" || s === "internals" || s === "glow", ok = pairs(att);
        return `<button class="gs-card wide ${B.att[s] === a ? "on" : ""}" data-att="${a}">${flat ? `<u class="gs-flat ${s}" style="--g:${d.rgb || "227,182,94"}"><i></i></u>` : `<img src="${SPAN[s] ? partIcon(opt.guns, B.key, att, s, spot, SPAN[s]) : gunIcon(opt.guns, B.key, att, 200, 70)}" alt="">`}<b>${d.name}</b>${own ? (A.key === B.key && A.att[s] === a ? "<em class='eq'>EQUIPPED</em>" : "") : `<em>${money(price)}</em>`}<p>${d.desc || (a === "none" ? "Nothing fitted." : "The gun's own.")}${ok || a === "none" ? "" : ` <i class="down">${a === "mag3" ? "NEEDS A RED DOT, HOLOGRAPHIC OR REFLEX SIGHT" : "NEEDS A MAGNIFYING SCOPE"}</i>`}</p>${effects(d)}</button>`; }).join("");
      box.querySelectorAll("[data-att]").forEach(b => { b.onclick = () => { B.att[s] = b.dataset.att; if (s === "optic") B.att.opticZ = 0; if (!pairs(B.att)) { if (s === "sight2") B.att.optic = B.att.sight2 === "mag3" ? "dot" : "acog"; else B.att.sight2 = "none"; } changed(true); };
        b.onmouseenter = () => { hover = { ...B.att, [s]: b.dataset.att }; drawStats(); }; b.onmouseleave = () => { hover = null; drawStats(); }; });
    }
  }
  // ---- paint: the whole gun, or part by part (a part left alone takes the whole gun's; "AS ISSUED" leaves it bare)
  function drawPaint(head, box) {
    const zs = paintZones(B.key), P = B.att.paint || {}; if (zone !== "all" && !zs.some(([z]) => z === zone)) zone = "all";
    head.textContent = "FINISH"; box.className = "gs-list";
    const cur = z => z === "all" ? B.att.finish : P[z] !== undefined ? P[z] : B.att.finish;
    $(".gs-tabs").innerHTML = `<div class="gs-zones">${[["all", "WHOLE GUN"], ...zs].map(([z, n]) => `<button class="${zone === z ? "on" : ""} ${z !== "all" && P[z] !== undefined ? "own" : ""}" data-zone="${z}">${swatch("finish", cur(z)) || `<i class="sw bare"></i>`}${n}</button>`).join("")}</div>`;
    root.querySelectorAll("[data-zone]").forEach(b => b.onclick = () => { zone = b.dataset.zone; drawLeft(); });
    const pick = a => zone === "all" ? { ...B.att, finish: a } : { ...B.att, paint: a === undefined ? (({ [zone]: _, ...r }) => r)(P) : { ...P, [zone]: a } };
    const name = zs.find(([z]) => z === zone)?.[1];
    const cards = (zone === "all" ? [] : [[undefined, { name: "SAME AS THE GUN", desc: `The ${name.toLowerCase()} takes the whole gun's finish.` }]]).concat(W().att.finish.map(a => [a, C.ATT.finish[a]]));
    box.innerHTML = (zone === "all" && Object.keys(P).length ? `<p class="gs-note">${Object.keys(P).length} part${Object.keys(P).length > 1 ? "s have" : " has"} a finish of ${Object.keys(P).length > 1 ? "their" : "its"} own, kept over this.</p>` : "") + cards.map(([a, d]) => { const on = zone === "all" ? B.att.finish === a : P[zone] === a, own = a === undefined || C.ownsAtt(a), att = pick(a);
      return `<button class="gs-card wide ${on ? "on" : ""}" data-fin="${a === undefined ? "" : a}"><img src="${gunIcon(opt.guns, B.key, att, 200, 70)}" alt=""><b>${a === undefined ? "" : swatch("finish", a)}${zone !== "all" && a === "std" ? "BARE" : d.name}</b>${own ? "" : `<em>${money(C.attPrice("finish", a))}</em>`}<p>${zone !== "all" && a === "std" ? `No paint on the ${name.toLowerCase()}, whatever the rest has.` : d.desc || ""}</p></button>`; }).join("");
    box.querySelectorAll("[data-fin]").forEach(b => b.onclick = () => { const a = b.dataset.fin || undefined; B.att = pick(a); if (B.att.paint && !Object.keys(B.att.paint).length) delete B.att.paint; changed(true); });
  }
  $(".gs-back").onclick = () => { if (panel !== "guns" && panel !== "parts") { panel = "parts"; drawLeft(); drawDots(); } else { close(); opt.onBack && opt.onBack(); } };

  // ---- the cart: what B needs that isn't owned
  function cart() {
    const out = []; if (!C.ownsGun(B.key)) out.push({ kind: "gun", id: B.key, name: C.WEAPONS[B.key].name, price: C.gunPrice(B.key) });
    for (const s of SLOTS) { const a = B.att[s]; if (a && !C.ownsAtt(a)) out.push({ kind: "att", s, id: a, name: `${SLOT_NAME[s]} · ${C.ATT[s][a].name}`, price: C.attPrice(s, a) }); }
    // (a finish bought once paints any part of any gun)
    for (const a of new Set(Object.values(B.att.paint || {}))) if (!C.ownsAtt(a) && !out.some(i => i.id === a)) out.push({ kind: "att", s: "finish", id: a, name: `FINISH · ${C.ATT.finish[a].name}`, price: C.attPrice("finish", a) });
    return out;
  }
  function drawCart() {
    const c = cart(), el = $(".gs-cart"); el.classList.toggle("on", c.length > 0);
    if (!c.length) { el.innerHTML = ""; return; }
    const total = c.reduce((n, i) => n + i.price, 0), can = P.money >= total;
    el.innerHTML = `<div class="gs-head"><b>SHOPPING CART · ${c.length}</b></div><div class="gs-lines">${c.map(i => `<div class="gs-line"><span>${i.name}</span><em>${money(i.price)}</em></div>`).join("")}</div>
      <div class="gs-line total"><span>TOTAL</span><em>${money(total)}</em></div><div class="gs-line"><span>YOU HAVE</span><em class="${can ? "" : "short"}">${money(P.money)}</em></div>
      <div class="gs-buy"><button data-buy ${can ? "" : "disabled"}>${can ? "PURCHASE" : "NOT ENOUGH MONEY"}</button><button data-revert class="ghost">REVERT</button></div>`;
    el.querySelector("[data-buy]").onclick = () => { if (P.money < total) return;
      for (const i of c) i.kind === "gun" ? C.buyGun(i.id) : C.buyAtt(i.s, i.id); commit(); };
    el.querySelector("[data-revert]").onclick = () => { B = { key: A.key, att: { ...A.att } }; changed(true); };
  }
  // ---- B on the gun: if nothing in it needs buying, it's what's carried
  function commit() {
    if (B.key !== A.key || (slot === "x" && !lo.special && C.ownsGun(B.key))) C.swapGun(slot, B.key);
    if (slot === "p") lo.pAtt = { ...B.att }; else if (slot === "x") { if (lo.special) lo.xAtt = { ...B.att }; } else lo.sAtt = { ...B.att };
    C.keepAtt(B.key, B.att); C.save(); A = carried(); opt.onChange && opt.onChange(); drawLeft(); drawCart(); drawStats();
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
        ${row("DISPERSION, AIMED", ha.moa, hb.moa, "MOA", "down", 40, 1)}
        ${row("DISPERSION, HIP", a.hipK * 3438, b.hipK * 3438, "MOA", "down", 180)}
        ${row("DAMAGE", a.dmgK, b.dmgK, b.pellets ? "× " + b.pellets : "", "up", 90)}
        ${row("AGAINST METAL", a.dmgK * a.hard, b.dmgK * b.hard, "", "up", 180)}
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
    [[25, "25 M"], [150, "150 M"], [400, "400 M"]].forEach(([d, n], i) => { const cx = W - 30 - (2 - i) * 46, cy = T + 22;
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
