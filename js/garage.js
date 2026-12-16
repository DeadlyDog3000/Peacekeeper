// PEACEKEEPER — the garage: the motor pool's vehicles, bought here as at the tablet in battle, and the cars fitted out
// the way the gunsmith fits a gun. The vehicle big in the middle, turned with the mouse; on the left the vehicles, and
// for a car the slots it has (its gun, its armour, the cage, the front, smoke, stowage, its paint), each with its parts
// and their prices; click one and it's on her. What isn't bought yet goes in the cart on the right, with the vehicle
// itself if she isn't yours; PURCHASE buys it all and fits it. Leave without buying and she goes back as she was.
// Below, her as she is (A) against her as you're building her (B).
//
//   openGarage(root, { onChange, onBack })
import * as THREE from "three";
import * as C from "./campaign.js";
import * as VK from "./vkit.js";

const LIST = [
  { k: "pickup", name: "PICKUP", sub: "LIGHT · FAST · CHEAP", car: true, load: "jeep" },
  { k: "jeep", name: "M1151 HUMVEE", sub: "LIGHT · THE ALL-ROUNDER", car: true, load: "jeep" },
  { k: "m113", name: "M113", sub: "TRACKED · CARRIES EIGHT", car: true, load: "jeep" },
  { k: "bird", name: "MH-6 LITTLE BIRD", sub: "AIR · SIX ON THE BENCHES", load: "bird" },
  { k: "heli", name: "UH-60 BLACK HAWK", sub: "AIR · DOOR GUNS", load: "hawk" },
  { k: "tank", name: "T-80U", sub: "ARMOUR · 125 MM", load: "armour" },
];
const fmt = n => "$" + Math.round(n).toLocaleString("en-US");

export function openGarage(root, opt) {
  let V = null, sel = LIST.find(l => C.ownsVehicle(l.k) && l.car) || LIST[1], slot = "gun", A = null, Bf = null, model = null, alive = true;
  root.innerHTML = `<div class="gs gg">
    <canvas class="gs-view"></canvas>
    <div class="gs-left"><div class="gs-head"><button class="gs-back" aria-label="Back">&#8592;</button><b>GARAGE</b></div>
      <div class="gs-list gg-cars"></div><div class="gg-tabs"></div><div class="gs-list gg-parts"></div></div>
    <div class="gs-cart on gg-cart"></div>
    <div class="gs-hint">DRAG TO TURN · WHEEL TO ZOOM</div>
    <div class="gg-stats"></div><div class="gg-wait">BRINGING HER ROUND…</div></div>`;
  const $ = s => root.querySelector(s), cv = $(".gs-view");

  // ---- the view: a turntable under studio lights, a shadow under her
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25; R.setClearColor(0, 0);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xd8e4ff, 0x30343c, 1.6));
  const key = new THREE.DirectionalLight(0xfff4e2, 2.6); key.position.set(-6, 10, 7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); key.shadow.bias = -0.0005; scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 1.6); rim.position.set(7, 4, -8); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 64), new THREE.ShadowMaterial({ opacity: 0.45 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const turn = new THREE.Group(); scene.add(turn);
  let yaw = 0.6, yawGoal = 0.6, pitch = 0.32, dist = 12, zoom = 1, drag = null, mid = new THREE.Vector3(0, 1, 0);
  cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, yaw: yawGoal, pitch }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e => { if (!drag) return; yawGoal = drag.yaw + (e.clientX - drag.x) * 0.008; pitch = Math.max(0.05, Math.min(0.9, drag.pitch + (e.clientY - drag.y) * 0.005)); });
  cv.addEventListener("pointerup", () => { drag = null; });
  cv.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(0.5, Math.min(1.5, zoom * (1 + e.deltaY * 0.001))); }, { passive: false });
  function resize() { const w = root.clientWidth, h = root.clientHeight; R.setSize(w, h, false); cv.style.width = w + "px"; cv.style.height = h + "px"; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  addEventListener("resize", resize); resize();
  (function frame() { if (!alive) return; requestAnimationFrame(frame);
    if (!drag) yawGoal += 0.0016; yaw += (yawGoal - yaw) * 0.12; const d = dist * zoom;
    // (she sits left of the middle of what's free between the panels)
    cam.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(mid);
    cam.setViewOffset(root.clientWidth, root.clientHeight, -root.clientWidth * 0.03, root.clientHeight * 0.06, root.clientWidth, root.clientHeight);
    R.render(scene, cam); })();

  // ---- her: built again each time something on her changes
  async function show() {
    $(".gg-wait").classList.add("on");
    if (!V) { V = await import("./battle/vehicles.js"); }
    if (!V.hasModel(sel.load === "jeep" ? sel.k : sel.load === "armour" ? "tank" : sel.load)) await V.loadVehicles([sel.load]);
    if (!alive) return;
    if (model) turn.remove(model);
    const m = sel.car ? V.car(sel.k, Bf) : sel.k === "tank" ? V.tank() : sel.k === "bird" ? V.bird() : V.hawk();
    $(".gg-wait").classList.remove("on"); if (!m) return;
    model = m.g; model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); turn.add(model); model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()); box.getCenter(mid); mid.y = size.y * 0.42;
    dist = Math.max(size.x, size.z) * 1.9 + size.y;
  }

  // ---- the panels
  const owned = () => C.ownsVehicle(sel.k);
  const cart = () => { const c = []; if (!owned()) c.push({ name: C.VEHICLES[sel.k].name, price: C.vehiclePrice(sel.k), veh: true });
    if (sel.car) for (const [s] of VK.KIT[sel.k].slots) if (!C.ownsPart(sel.k, s, Bf[s])) c.push({ name: VK.part(sel.k, s, Bf[s]).name, price: C.partPrice(sel.k, s, Bf[s]), s, id: Bf[s] });
    return c; };
  function pick(l) { sel = l; A = sel.car ? C.vehicleFit(sel.k) : null; Bf = A ? { ...A } : null; slot = "gun"; draw(); show(); }
  function draw() {
    const P = C.load(), money = P.money;
    $(".gg-cars").innerHTML = LIST.map(l => { const own = C.ownsVehicle(l.k), wr = own && C.vehicleWrecked(l.k);
      return `<button class="gs-card gg-car ${l === sel ? "on" : ""}" data-k="${l.k}"><b>${l.name}</b><span>${l.sub}</span><em class="${own ? "eq" : ""}">${own ? (wr ? "WRECKED" : "OWNED") : fmt(C.vehiclePrice(l.k))}</em></button>`; }).join("");
    for (const b of root.querySelectorAll(".gg-car")) b.onclick = () => pick(LIST.find(l => l.k === b.dataset.k));
    // the slots, and the parts of the one open
    if (sel.car) {
      const slots = VK.KIT[sel.k].slots;
      $(".gg-tabs").innerHTML = slots.map(([s, n]) => `<button class="${slot === s ? "on" : ""}" data-s="${s}">${n}</button>`).join("");
      for (const b of root.querySelectorAll(".gg-tabs button")) b.onclick = () => { slot = b.dataset.s; draw(); };
      const [, , parts] = slots.find(x => x[0] === slot);
      $(".gg-parts").innerHTML = parts.map(([id, n, , says]) => { const mine = C.ownsPart(sel.k, slot, id), on = Bf[slot] === id, fitted = A[slot] === id;
        const sw = slot === "paint" ? `<i class="gg-sw" style="background:#${VK.PAINTS[id].c.toString(16).padStart(6, "0")}"></i>` : "";
        return `<button class="gs-card gg-part ${on ? "on" : ""}" data-id="${id}">${sw}<b>${n}</b>${says ? `<p>${says}</p>` : ""}<em class="${mine ? "eq" : ""}">${fitted ? "FITTED" : mine ? "OWNED" : fmt(C.partPrice(sel.k, slot, id))}</em></button>`; }).join("");
      for (const b of root.querySelectorAll(".gg-part")) b.onclick = () => { Bf[slot] = b.dataset.id; draw(); show(); };
    } else { $(".gg-tabs").innerHTML = ""; $(".gg-parts").innerHTML = `<p class="gg-note">Bought here or at the motor pool's tablet in battle. Only the cars can be fitted out.</p>`; }
    // the cart
    const c = cart(), total = c.reduce((a, i) => a + i.price, 0), changed = sel.car && VK.KIT[sel.k].slots.some(([s]) => A[s] !== Bf[s]), wr = owned() && C.vehicleWrecked(sel.k);
    let btns = "";
    if (c.length) btns = `<button class="gg-go" ${money < total ? "disabled" : ""}>${money < total ? "NEED " + fmt(total - money) + " MORE" : "PURCHASE" + (sel.car ? " & FIT" : "")}</button>`;
    else if (changed) btns = `<button class="gg-go">FIT HER</button>`;
    if (changed) btns += `<button class="gg-undo">AS SHE WAS</button>`;
    if (wr) btns += `<button class="gg-fix" ${money < C.wreckRepairPrice(sel.k) ? "disabled" : ""}>REPAIR THE WRECK ${fmt(C.wreckRepairPrice(sel.k))}</button>`;
    $(".gg-cart").innerHTML = `<div class="gs-head"><b>${c.length ? "SHOPPING CART · " + c.length : sel.car && owned() ? "FITTED OUT" : "YOURS"}</b></div>
      <div class="gs-lines">${c.map(i => `<div class="gs-line"><span>${i.name}</span><em>${fmt(i.price)}</em></div>`).join("")}
      ${c.length ? `<div class="gs-line total"><span>TOTAL</span><em class="${money < total ? "short" : ""}">${fmt(total)}</em></div>` : ""}
      <div class="gs-line"><span>FUNDS</span><em>${fmt(money)}</em></div>
      ${C.shortBy(C.VEHICLE_LEVEL[sel.k]) && !owned() ? `<div class="gs-line"><span>LEVEL ${C.VEHICLE_LEVEL[sel.k]}. IT COSTS MORE UNTIL THEN</span><em>+${Math.round((C.markUp(C.VEHICLE_LEVEL[sel.k]) - 1) * 100)}%</em></div>` : ""}</div>
      <div class="gs-buy">${btns}</div>`;
    const go = $(".gg-go"), undo = $(".gg-undo"), fix = $(".gg-fix");
    if (go) go.onclick = () => { if (!owned() && !C.buyVehicle(sel.k)) return;
      if (sel.car) { if (!C.buyParts(sel.k, VK.KIT[sel.k].slots.map(([s]) => [s, Bf[s]]))) { draw(); return; } C.fitVehicle(sel.k, Bf); A = C.vehicleFit(sel.k); Bf = { ...A }; }
      opt.onChange && opt.onChange(); draw(); };
    if (undo) undo.onclick = () => { Bf = { ...A }; draw(); show(); };
    if (fix) fix.onclick = () => { if (C.repairWreck(sel.k)) { opt.onChange && opt.onChange(); draw(); } };
    stats();
  }
  // ---- A against B: what she'd be in battle
  function stats() {
    if (!sel.car) { $(".gg-stats").innerHTML = ""; return; }
    const a = VK.stats(sel.k, A), b = VK.stats(sel.k, Bf), rows = [
      ["HIT POINTS", x => x.hp, x => x.hp, 1], ["RIFLE ROUNDS STOPPED", x => Math.round((1 - x.rifle / 0.1) * 100) + "%", x => 1 - x.rifle, 1],
      ["AN RPG DOES", x => Math.round(x.rpg * (1 - x.slat)) + " AVG", x => -x.rpg * (1 - x.slat), 1], ["TOP SPEED", x => x.kmh + " km/h", x => x.kmh, 1],
      ["GUN", x => x.gun ? x.gun.name : "NONE", x => x.gun ? (x.gun.he ? 3 : x.gun.dmg > 60 ? 2 : 1) : 0, 1], ["GUNNER'S COVER", x => x.gun ? (x.cover ? "SHIELD" : "OPEN") : "—", x => x.cover, 1],
    ];
    $(".gg-stats").innerHTML = `<div class="gg-row gg-hd"><span></span><b>A · AS SHE IS</b><b>B · AS YOU'RE BUILDING HER</b></div>` + rows.map(([n, f, v]) => {
      const d = v(b) - v(a); return `<div class="gg-row"><span>${n}</span><b>${f(a)}</b><b class="${d > 1e-6 ? "up" : d < -1e-6 ? "down" : ""}">${f(b)}</b></div>`; }).join("");
  }
  function close() { alive = false; removeEventListener("resize", resize); R.dispose(); opt.onBack && opt.onBack(); }
  $(".gs-back").onclick = close;
  pick(sel);
  return { close };
}
