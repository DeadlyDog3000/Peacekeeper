// PEACEKEEPER — equipment and the radio. Equipment: a tile for each thing a loadout wears (headgear, body armour, the
// pack, the radio, and in the barracks the camouflage and the helmet's cover); open one and its choices are listed,
// each with what it does and its price, to buy once and wear in any loadout. The radio: as many orders to the squad
// as the set carries; buy orders, put them on the radio or take them off.
//
//   openGear(root, { page: "equipment" | "radio", onChange, onBack, look })   →   { close }
//     look   in the barracks: { camo, helmet, camos, covers, setCamo(k), setHelmet(k) } for the camouflage tiles
import * as THREE from "three";
import * as C from "./campaign.js";
import { objIcon } from "./gunsmith.js";
import { helmet, carrier, backpack, radioSet, camoGear, initMats, M } from "./kit.js";
import { camoTexture, camoCanvas } from "./camo.js";

const money = n => "$" + Math.round(n).toLocaleString("en-US");
// each piece's picture, drawn from the same code that dresses the soldier
const TINT = { ach: null, fast: 0x8f7f60, exfil: 0x2b2e2c, rig: 0x6d6a52, plate3: null, plate4: 0x3d4236 };
export function gearIcon(slot, id, camo) {
  initMats();
  const cam = () => camoGear(camoTexture(camo, 2.4)), key = `gear:${slot}:${id}:${camo}`;
  let obj;
  if (slot === "helmet") { const t = TINT[id]; obj = helmet(new THREE.MeshStandardMaterial({ color: t || 0xcfcfcf, roughness: 0.85, map: t ? null : camoTexture(camo, 1.2) }), id); }
  else if (slot === "vest") { const m = TINT[id] ? new THREE.MeshStandardMaterial({ color: TINT[id], roughness: 0.9 }) : cam(); obj = carrier(m, null, id); }
  else if (slot === "pack") { obj = new THREE.Group(); const b = backpack(cam(), { assault: 1, patrol: 0.96 / 0.88, ruck: 1.08 / 0.88 }[id]); obj.add(b); obj.rotation.y = Math.PI; }
  else if (slot === "radio") { obj = new THREE.Group();
    if (id === "hand") { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.035), M.poly); g.add(b); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.12, 8), M.rubber); a.position.set(0.018, 0.13, 0); g.add(a); obj.add(g); }
    else { const r = radioSet(id); obj.add(r); obj.rotation.y = Math.PI * 0.85; } }
  return objIcon(obj, 260, 200, "front", key);
}

export function openGear(root, opt = {}) {
  const P = C.load();
  let page = opt.page || "equipment", open = null;
  const lo = () => P.loadout;
  root.innerHTML = `<div class="gr"><div class="gs-left wide"><div class="gs-head"><button class="gs-back" aria-label="Back">&#8592;</button><b class="gs-title"></b></div><div class="gr-body"></div></div></div>`;
  const $ = s => root.querySelector(s);
  $(".gs-back").onclick = () => { if (open) { open = null; draw(); } else { close(); opt.onBack && opt.onBack(); } };
  const changed = () => { C.save(); opt.onChange && opt.onChange(); draw(); };
  function draw() { page === "radio" ? radio() : open ? choices(open) : tiles(); }
  const camo = () => (opt.look && opt.look.camo) || "marpat";

  // ---- the tiles
  function tiles() {
    $(".gs-title").textContent = "APPEARANCE / EQUIPMENT";
    const g = lo().gear, T = [];
    for (const s in C.GEAR_SLOTS) T.push(`<button class="gr-tile ${s === "pack" || s === "vest" ? "tall" : ""}" data-open="${s}"><img src="${gearIcon(s, g[s], camo())}" alt=""><span>${C.GEAR_SLOTS[s]}</span><b>${C.GEAR[s][g[s]].name}</b></button>`);
    if (opt.look) {
      T.push(`<button class="gr-tile" data-open="camo"><img src="${camoCanvas(camo(), 128).toDataURL()}" alt="" class="sw"><span>CAMOUFLAGE</span><b>${opt.look.camos[camo()].name}</b></button>`);
      T.push(`<button class="gr-tile" data-open="cover"><span>HELMET COVER</span><b>${opt.look.covers[opt.look.helmet][0]}</b></button>`);
    }
    $(".gr-body").innerHTML = `<div class="gr-tiles">${T.join("")}</div>
      <div class="gr-sum"><div><span>HEAD</span><b>${Math.round((1 - C.GEAR.helmet[g.helmet].head) * 100)}%</b><em>OF A ROUND STOPPED</em></div><div><span>BODY</span><b>${Math.round((1 - C.GEAR.vest[g.vest].body) * 100)}%</b><em>OF A ROUND STOPPED</em></div>
      <div><span>PACK</span><b>${C.GEAR.pack[g.pack].w} × ${C.GEAR.pack[g.pack].h}</b><em>CELLS</em></div><div><span>RADIO</span><b>${C.GEAR.radio[g.radio].slots}</b><em>ORDERS</em></div></div>`;
    root.querySelectorAll("[data-open]").forEach(b => b.onclick = () => { open = b.dataset.open; draw(); });
  }
  // ---- a slot's choices
  function choices(s) {
    if (s === "camo" || s === "cover") return looks(s);
    $(".gs-title").textContent = C.GEAR_SLOTS[s];
    const cur = lo().gear[s];
    $(".gr-body").innerHTML = `<div class="gr-list">${Object.entries(C.GEAR[s]).map(([id, d]) => { const own = C.ownsGear(id);
      return `<button class="gs-card wide gr-card ${cur === id ? "on" : ""}" data-id="${id}"><img src="${gearIcon(s, id, camo())}" alt=""><b>${d.name}</b>${cur === id ? "<em class='eq'>WORN</em>" : own ? "<em class='eq'>OWNED</em>" : `<em>${money(d.price)}</em>`}<p>${d.desc}</p></button>`; }).join("")}</div>
      <p class="gr-note">${s === "pack" ? "A smaller pack leaves behind what no longer fits." : s === "radio" ? "Orders beyond what the set holds come off the radio." : "Bought once: every loadout can wear it."}</p>`;
    root.querySelectorAll("[data-id]").forEach(b => b.onclick = () => { const id = b.dataset.id;
      if (!C.ownsGear(id) && !C.buyGear(s, id)) return deny(b, "NOT ENOUGH MONEY");
      C.wear(s, id); changed(); });
  }
  function looks(s) {
    const L = opt.look; $(".gs-title").textContent = s === "camo" ? "CAMOUFLAGE" : "HELMET COVER";
    const items = s === "camo" ? Object.entries(L.camos).map(([k, c]) => [k, c.name, camoCanvas(k, 128).toDataURL()]) : Object.entries(L.covers).map(([k, c]) => [k, c[0], null, c[1]]);
    $(".gr-body").innerHTML = `<div class="gr-list three">${items.map(([k, n, img, col]) => `<button class="gs-card gr-sw ${(s === "camo" ? L.camo : L.helmet) === k ? "on" : ""}" data-k="${k}">${img ? `<img src="${img}" alt="">` : `<i style="background:${col || "transparent"}"></i>`}<b>${n}</b></button>`).join("")}</div>`;
    root.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { const k = b.dataset.k; if (s === "camo") { L.setCamo(k); L.camo = k; } else { L.setHelmet(k); L.helmet = k; } draw(); });
  }
  // ---- the radio and its orders
  function radio() {
    const l = lo(), n = C.radioSlots(l), r = C.GEAR.radio[l.gear.radio];
    $(".gs-title").textContent = "RADIO · ORDERS";
    $(".gr-body").innerHTML = `<div class="gr-radio"><img src="${gearIcon("radio", l.gear.radio, camo())}" alt=""><div><b>${r.name}</b><span>${l.orders.length} OF ${n} ORDERS ON THE RADIO</span><button class="ghost" data-upgrade>CHANGE RADIO</button></div></div>
      <div class="gr-slots">${Array.from({ length: 6 }, (_, i) => { const k = l.orders[i]; return i >= n ? `<div class="gr-slot locked"><span>LOCKED</span></div>` : k ? `<button class="gr-slot full" data-off="${k}"><b>${C.ORDERS[k].key}</b><span>${C.ORDERS[k].name}</span></button>` : `<div class="gr-slot"><span>EMPTY</span></div>`; }).join("")}</div>
      <div class="gr-list">${Object.entries(C.ORDERS).map(([k, o]) => { const own = C.ownsOrder(k), on = l.orders.includes(k);
        return `<button class="gs-card wide gr-order ${on ? "on" : ""}" data-order="${k}"><kbd>${o.key}</kbd><b>${o.name}</b>${on ? "<em class='eq'>ON THE RADIO</em>" : own ? "<em class='eq'>OWNED</em>" : `<em>${money(o.price)}</em>`}<p>${o.desc}</p></button>`; }).join("")}</div>
      <p class="gr-note">In battle, press an order's key with the crosshair on the place you mean.</p>`;
    root.querySelectorAll("[data-off]").forEach(b => b.onclick = () => { C.toggleOrder(b.dataset.off); changed(); });
    root.querySelectorAll("[data-order]").forEach(b => b.onclick = () => { const k = b.dataset.order;
      if (!C.ownsOrder(k)) { if (!C.buyOrder(k)) return deny(b, "NOT ENOUGH MONEY"); if (l.orders.length < n) C.toggleOrder(k); return changed(); }
      if (!l.orders.includes(k) && l.orders.length >= n) return deny(b, "THE RADIO IS FULL");
      C.toggleOrder(k); changed(); });
    $("[data-upgrade]").onclick = () => { page = "equipment"; open = "radio"; draw(); };
  }
  function deny(el, t) { el.classList.add("deny"); el.setAttribute("data-deny", t); setTimeout(() => el.classList.remove("deny"), 1000); }
  function close() { root.innerHTML = ""; }
  draw();
  return { close, draw };
}
