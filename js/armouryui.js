// PEACEKEEPER — the armoury: buy guns and attachments, fit them, fill the pack (a grid: each thing takes the room it
// needs; drag to rearrange, right-click or drag out to put it back), take ammunition and first aid, and run the squad
// (recruit, train, armour, arm them). The battle opens it at the base; the menu opens it as LOADOUT.
//
//   openArmoury(root, { guns, inBattle, onChange, onClose, carried })
//     guns     the loaded guns (loadGuns), for the pictures
//     carried  in battle: the rounds left in each magazine and the gun's own, so the pack shows the truth
import * as C from "./campaign.js";
import * as THREE from "three";
import { gunIcon as gunPic, openGunsmith } from "./gunsmith.js";
import { openGear } from "./gearui.js";
import { click } from "./clicks.js";

const CELL = 52;
// a gun's picture at its size in the pack
const gunIcon = (guns, key, att) => { const [w, h] = C.itemSize({ kind: "gun", gun: key }); return gunPic(guns, key, att, w * CELL * 2, h * CELL * 2); };
// the small things, drawn: a magazine, a bandage roll, a field dressing in its packet
function thingIcon(it) {
  const [w, h] = C.itemSize(it), cv = document.createElement("canvas"); cv.width = w * CELL * 2; cv.height = h * CELL * 2; const c = cv.getContext("2d"), W = cv.width, H = cv.height;
  if (it.kind === "mag") {
    const curved = it.type === "ak" || it.type === "stanag", col = it.type === "ak" ? "#4a3428" : "#2a2b2c";
    c.fillStyle = col; c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 2;
    c.beginPath(); const x0 = W * 0.3, x1 = W * 0.7, bend = curved ? W * 0.18 : 0; c.moveTo(x0, H * 0.1); c.lineTo(x1, H * 0.1); c.quadraticCurveTo(x1 + bend * 0.5, H * 0.55, x1 + bend, H * 0.9); c.lineTo(x0 + bend, H * 0.9); c.quadraticCurveTo(x0 + bend * 0.5, H * 0.55, x0, H * 0.1); c.fill(); c.stroke();
    c.fillStyle = "#b48b3c"; c.fillRect(W * 0.38, H * 0.04, W * 0.24, H * 0.07);
  } else if (it.kind === "bandage") {
    c.fillStyle = "#e9e5da"; c.beginPath(); c.arc(W / 2, H / 2, W * 0.32, 0, 7); c.fill(); c.fillStyle = "#cfc9ba"; c.beginPath(); c.arc(W / 2, H / 2, W * 0.12, 0, 7); c.fill();
    c.strokeStyle = "rgba(0,0,0,.15)"; for (let r = 0.16; r < 0.32; r += 0.04) { c.beginPath(); c.arc(W / 2, H / 2, W * r, 0, 7); c.stroke(); }
  } else if (it.kind === "dressing") {
    c.fillStyle = "#5d6147"; c.fillRect(W * 0.08, H * 0.2, W * 0.84, H * 0.6); c.fillStyle = "#e8e4d6"; c.font = `600 ${H * 0.2}px Oswald, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("FIELD DRESSING", W / 2, H / 2);
  } else if (it.kind === "fpv") {
    // (a racing quad from above: the X of its arms, four props, the warhead strapped under its middle)
    const cx = W / 2, cy = H / 2, a = Math.min(W, H) * 0.36; c.strokeStyle = "#2a2c2a"; c.lineWidth = H * 0.07; c.lineCap = "round";
    c.beginPath(); c.moveTo(cx - a * 1.25, cy - a); c.lineTo(cx + a * 1.25, cy + a); c.moveTo(cx + a * 1.25, cy - a); c.lineTo(cx - a * 1.25, cy + a); c.stroke();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.fillStyle = "rgba(160,165,160,.35)"; c.beginPath(); c.arc(cx + sx * a * 1.25, cy + sy * a, a * 0.55, 0, 7); c.fill(); c.fillStyle = "#1c1d1c"; c.beginPath(); c.arc(cx + sx * a * 1.25, cy + sy * a, a * 0.12, 0, 7); c.fill(); }
    c.fillStyle = "#56603f"; c.fillRect(cx - a * 0.45, cy - a * 0.32, a * 0.9, a * 0.64); c.fillStyle = "#c9a43a"; c.fillRect(cx - a * 0.12, cy - a * 0.32, a * 0.24, a * 0.64);
  }
  return cv.toDataURL();
}
const label = it => it.kind === "gun" ? C.WEAPONS[it.gun].name : it.kind === "mag" ? C.MAG_NAME[it.type] : it.kind === "bandage" ? "BANDAGE" : it.kind === "fpv" ? "FPV DRONE" : "FIELD DRESSING";
const money = n => "$" + n.toLocaleString("en-US");

export function openArmoury(root, opt = {}) {
  // (in the field the armoury is only the pack: guns, kit, radio and squad are settled in the barracks before you deploy)
  const P = C.load(); let tab = opt.inBattle ? "pack" : opt.tab || "gear", sub = null;
  root.classList.add("on");
  const changed = () => { C.save(); opt.onChange && opt.onChange(); body(); head(); };
  root.innerHTML = `<div class="arin"><div class="arhead"></div><div class="armtabs"></div><div class="arbody"></div></div>`;
  const $ = s => root.querySelector(s);
  function head() {
    $(".arhead").innerHTML = `<span class="tag">${opt.inBattle ? "FORWARD OPERATING BASE" : "BARRACKS"}</span><h1>ARMOURY</h1><span class="tag">${P.loadout.name}</span><b class="money">${money(P.money)}</b><button class="go ghost" data-close>${opt.inBattle ? "DONE · F" : "DONE"}</button>`;
    $("[data-close]").onclick = () => { if (sub) sub.close(); root.classList.remove("on"); opt.onClose && opt.onClose(); };
    $(".armtabs").innerHTML = (opt.inBattle ? [["pack", "PACK"]] : [["gear", "PRIMARY"], ["side", "SIDEARM"], ["equip", "EQUIPMENT"], ["radio", "RADIO"], ["pack", "PACK"], ["squad", "SQUAD"]]).map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${n}</button>`).join("");
    root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { if (opt.inBattle) return; tab = b.dataset.tab; head(); body(); });
  }
  function body() {
    if (sub) { sub.close(); sub = null; }
    const el = $(".arbody"); el.className = "arbody " + tab;
    if (opt.inBattle) tab = "pack";
    const back = () => { tab = "pack"; head(); body(); };
    const live = () => { opt.onChange && opt.onChange(); head(); };
    if (tab === "gear" || tab === "side") sub = openGunsmith(el, { guns: opt.guns, slot: tab === "gear" ? "p" : "s", onChange: live, onBack: back });
    else if (tab === "equip" || tab === "radio") sub = openGear(el, { page: tab === "equip" ? "equipment" : "radio", onChange: live, onBack: back });
    else { el.innerHTML = tab === "pack" ? pack() : squad(); tab === "pack" ? wirePack() : wireSquad(); }
  }
  // ---- the pack: a grid; the armoury's stock beside it to take from
  function pack() {
    const items = P.pack, lo = P.loadout;
    const stock = [{ kind: "mag", type: C.MAG_TYPE[lo.primary] }, { kind: "mag", type: C.MAG_TYPE[lo.secondary] }, { kind: "bandage" }, { kind: "dressing" }, { kind: "fpv" }];
    const [PW, PH] = C.packSize(), free = PW * PH - items.reduce((n, i) => { const [w, h] = C.itemSize(i); return n + w * h; }, 0);
    return `<div class="packwrap">
      <div><div class="grid" style="--cw:${CELL}px;width:${PW * CELL}px;height:${PH * CELL}px">
        ${items.map((it, i) => { const [w, h] = C.itemSize(it), src = it.kind === "gun" ? gunIcon(opt.guns, it.gun, it.slot === "p" ? lo.pAtt : lo.sAtt) : thingIcon(it);
          const rounds = it.kind === "mag" ? (it.rounds ?? C.magCap(it.type)) : null;
          return `<div class="it ${it.kind}" data-i="${i}" style="left:${it.x * CELL}px;top:${it.y * CELL}px;width:${w * CELL}px;height:${h * CELL}px"><img src="${src}" alt="" draggable="false"><span>${label(it)}</span>${rounds !== null ? `<b>${rounds}</b>` : ""}</div>`; }).join("")}
      </div><p class="note">${C.GEAR.pack[lo.gear.pack].name} · ${free} CELLS FREE · DRAG TO MOVE · RIGHT-CLICK TO PUT BACK</p></div>
      <div class="supply">
        <h3>AMMUNITION · FIRST AID · DRONES</h3>
        ${stock.map((s, i) => `<button data-take="${i}"><img src="${thingIcon(s)}" alt=""><span>${label(s)}</span><em>${C.itemSize(s).join("×")} · ${s.kind === "fpv" ? money(C.PRICE.fpv) + " EACH · U TO FLY" : "FREE"}</em></button>`).join("")}
        <button data-refill="1" class="wide">REFILL EVERY MAGAZINE</button>
        <button data-fill="1" class="wide">FILL THE PACK</button>
      </div></div>`;
  }
  function wirePack() {
    const items = P.pack, lo = P.loadout, grid = root.querySelector(".grid");
    const stock = [{ kind: "mag", type: C.MAG_TYPE[lo.primary] }, { kind: "mag", type: C.MAG_TYPE[lo.secondary] }, { kind: "bandage" }, { kind: "dressing" }, { kind: "fpv" }];
    // (an FPV is bought, one at a time: it's spent when it's flown)
    root.querySelectorAll("[data-take]").forEach(b => b.onclick = () => { const it = { ...stock[+b.dataset.take] }, cost = it.kind === "fpv" ? C.PRICE.fpv : 0;
      if (P.money < cost) return flash(b, "NOT ENOUGH MONEY"); if (!C.place(items, it)) return flash(b, "NO ROOM"); P.money -= cost; if (cost) click("buy"); changed(); });
    root.querySelector("[data-refill]").onclick = () => { for (const it of items) if (it.kind === "mag") delete it.rounds; opt.onRefill && opt.onRefill(); changed(); };
    root.querySelector("[data-fill]").onclick = () => { let k = 0; for (let n = 0; n < 40; n++) { const s = { ...stock[[0, 0, 1, 2, 3][k++ % 5]] }; C.place(items, s); } opt.onRefill && opt.onRefill(); changed(); };
    // dragging: the item follows the pointer, snapped to the cells; dropped where it fits, or back where it was
    grid.querySelectorAll(".it").forEach(el => {
      const it = items[+el.dataset.i];
      el.oncontextmenu = e => { e.preventDefault(); if (it.kind === "gun") return flash(el, "A GUN STAYS IN ITS SLOT"); items.splice(items.indexOf(it), 1); if (it.kind === "fpv") P.money += C.PRICE.fpv; changed(); };
      el.onpointerdown = e => {
        if (e.button !== 0) return; e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add("drag");
        const r = grid.getBoundingClientRect(), ox = e.clientX - r.left - it.x * CELL, oy = e.clientY - r.top - it.y * CELL; let tx = it.x, ty = it.y;
        // (it snaps from cell to cell as it goes, with a light tick each time; dragged right off the grid, it follows freely)
        el.onpointermove = m => { const x = m.clientX - r.left - ox, y = m.clientY - r.top - oy;
          const away = m.clientX < r.left - 30 || m.clientX > r.right + 30 || m.clientY < r.top - 30 || m.clientY > r.bottom + 30;
          const nx = Math.round(x / CELL), ny = Math.round(y / CELL);
          if (away) { el.style.left = x + "px"; el.style.top = y + "px"; }
          else { el.style.left = nx * CELL + "px"; el.style.top = ny * CELL + "px"; if (nx !== tx || ny !== ty) click("tick"); }
          tx = nx; ty = ny; el.classList.toggle("bad", !away && !C.fits(items, it, tx, ty)); el.classList.toggle("out", away && it.kind !== "gun"); };
        el.onpointerup = m => { el.onpointermove = el.onpointerup = null; el.classList.remove("drag", "bad", "out");
          const out = m.clientX < r.left - 30 || m.clientX > r.right + 30 || m.clientY < r.top - 30 || m.clientY > r.bottom + 30;
          if (out && it.kind !== "gun") { items.splice(items.indexOf(it), 1); if (it.kind === "fpv") P.money += C.PRICE.fpv; } else if (C.fits(items, it, tx, ty)) { it.x = tx; it.y = ty; }
          changed(); };
      };
    });
  }
  // ---- the squad
  function squad() {
    const owned = C.PRIMARIES.filter(C.ownsGun);
    return `<div class="squadlist">${P.squad.map((m, i) => `<div class="man">
        <div class="who"><b>${m.name}</b><span>${C.gradeKnown(m) ? (C.GRADES[m.grade] || C.GRADES.steady).name : "UNKNOWN · NOT YET UNDER FIRE"} · ${m.battles} BATTLES · ${m.kills} KILLS</span></div>
        <div class="up"><span>TRAINING</span><i>${[0, 1, 2].map(l => `<u class="${l < m.aim ? "on" : ""}"></u>`).join("")}</i>${m.aim < 3 ? `<button data-up="${i}" data-w="aim">${money(C.PRICE.aim[m.aim])}</button>` : "<em>MAX</em>"}</div>
        <div class="up"><span>ARMOUR</span><i>${[0, 1, 2].map(l => `<u class="${l < m.armour ? "on" : ""}"></u>`).join("")}</i>${m.armour < 3 ? `<button data-up="${i}" data-w="armour">${money(C.PRICE.armour[m.armour])}</button>` : "<em>MAX</em>"}</div>
        <div class="up gunsel"><span>WEAPON</span><select data-gun="${i}">${owned.map(k => `<option value="${k}" ${k === m.gun ? "selected" : ""}>${C.WEAPONS[k].name}</option>`).join("")}</select>
          <select data-opt="${i}">${C.WEAPONS[m.gun].att.optic.filter(C.ownsAtt).map(a => `<option value="${a}" ${a === m.att.optic ? "selected" : ""}>${C.ATT.optic[a].name}</option>`).join("")}</select>
          <select data-muz="${i}">${C.WEAPONS[m.gun].att.muzzle.filter(C.ownsAtt).map(a => `<option value="${a}" ${a === m.att.muzzle ? "selected" : ""}>${C.ATT.muzzle[a].name}</option>`).join("")}</select></div>
      </div>`).join("")}
      ${P.squad.length < C.squadCap(P) ? `<button class="recruit" data-recruit>RECRUIT A SOLDIER<em>${money(C.PRICE.recruit)} · ${P.squad.length} / ${C.squadCap(P)}</em></button>`
        : P.squad.length < C.SQUAD_MAX ? `<p class="note">SQUAD ${P.squad.length} / ${C.squadCap(P)} · WIN A BATTLE TO LEAD ANOTHER MAN</p>` : ""}
      <p class="note">${opt.inBattle ? "Changes to the squad take effect from the next battle." : "A man killed in action is lost. Recruit another to fill his place."}</p></div>`;
  }
  function wireSquad() {
    root.querySelectorAll("[data-up]").forEach(b => b.onclick = () => { if (!C.upgrade(P.squad[+b.dataset.up], b.dataset.w)) return flash(b, "NOT ENOUGH MONEY"); changed(); });
    root.querySelectorAll("[data-gun]").forEach(s => s.onchange = () => { const m = P.squad[+s.dataset.gun]; C.equipMan(m, s.value, { ...C.defaultAtt(s.value), optic: C.ownsAtt("dot") && C.WEAPONS[s.value].att.optic.includes("dot") ? "dot" : C.defaultAtt(s.value).optic }); changed(); });
    root.querySelectorAll("[data-opt]").forEach(s => s.onchange = () => { const m = P.squad[+s.dataset.opt]; m.att.optic = s.value; changed(); });
    root.querySelectorAll("[data-muz]").forEach(s => s.onchange = () => { const m = P.squad[+s.dataset.muz]; m.att.muzzle = s.value; changed(); });
    const r = root.querySelector("[data-recruit]"); if (r) r.onclick = () => { if (!C.buyRecruit()) return flash(r, "NOT ENOUGH MONEY"); changed(); };
  }
  function flash(el, t) { el.classList.add("deny"); el.setAttribute("data-deny", t); setTimeout(() => { el.classList.remove("deny"); }, 900); }
  head(); body();
  return { render: () => { head(); body(); }, close: () => { if (sub) sub.close(); root.classList.remove("on"); } };
}
