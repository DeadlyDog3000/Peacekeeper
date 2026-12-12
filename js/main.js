// PEACEKEEPER — the main menu: tabs, the War Map card and the whole war map, loadout and options.
import { startSoldier, setCamo, setHelmet, setShadows, setFov, S, soldierGuns, boneScreen, setGear, setPrimary, frameFull } from "./soldier.js";
import * as C from "./campaign.js";
import { gunIcon, openGunsmith } from "./gunsmith.js";
import { openGear, gearIcon } from "./gearui.js";
import { openArmoury } from "./armouryui.js";
import { paintCity } from "./city.js";
import { CAMOS, camoCanvas } from "./camo.js";
import { startMusic, setMusicVolume, renderMusic } from "./music.js";
import { setClickVolume } from "./clicks.js";
import { loadProjection, buildMap, SECTORS, frontKm, applyWar, sectorOpen, intensity, WAR_NOW } from "./warmap.js";
import { getWar, lastWar, keepBeating, room, newCode } from "./net.js";

const $ = id => document.getElementById(id);
const SAVE = "peacekeeper.kit";
// (carried over from before the name was put right)
if (!localStorage.getItem(SAVE) && localStorage.getItem("peacemaker.kit")) localStorage.setItem(SAVE, localStorage.getItem("peacemaker.kit"));
try { Object.assign(S.kit, JSON.parse(localStorage.getItem(SAVE) || "{}")); } catch {}
const save = () => localStorage.setItem(SAVE, JSON.stringify(S.kit));

paintCity($("city"));
// ---- the loading screen: the soldier's steps (pk-load events), the map's, then a fade
const LD = { p: 0, tips: [
  "Co-op: the front is held together. Stay within reach of your squad.",
  "Hostile forces are AI-controlled. They flank, suppress and fall back.",
  "Sectors held by your side push the front line on the War Map.",
  "Short controlled bursts keep the muzzle on target.",
  "Change the camouflage and helmet cover in LOADOUT.",
] };
const ldSet = (p, step) => {
  LD.p = Math.max(LD.p, p); $("ldFill").style.width = (LD.p * 100).toFixed(0) + "%"; $("ldPct").textContent = Math.round(LD.p * 100) + "%";
  if (step) $("ldStep").textContent = step;
};
addEventListener("pk-load", e => ldSet(e.detail.p, e.detail.step));
{ let i = Math.floor(Math.random() * LD.tips.length); const tip = $("ldTip");
  const next = () => { tip.style.opacity = 0; setTimeout(() => { tip.textContent = LD.tips[i++ % LD.tips.length]; tip.style.opacity = 1; }, 400); };
  tip.textContent = LD.tips[i++ % LD.tips.length]; LD.tipTimer = setInterval(next, 4200); }
// the soldier in the lobby as the loadout has him: his gear, and the gun he carries as the gunsmith fitted it
function dressUp() { const L = C.load().loadout; setGear(L.gear); setPrimary(L.primary, L.pAtt); }
const soldierReady = startSoldier().then(() => { setCamo(S.kit.camo); setHelmet(S.kit.helmet); dressUp(); loadoutUI(); }).catch(e => console.error(e));

// ---- tabs
const PANELS = { map: "pMap", loadout: "pLoadout", options: "pOptions" };
for (const b of document.querySelectorAll(".tab")) b.addEventListener("click", () => {
  for (const o of document.querySelectorAll(".tab")) o.classList.toggle("on", o === b);
  for (const k in PANELS) $(PANELS[k]).classList.toggle("on", k === b.dataset.tab);
  if (b.dataset.tab === "map" && b.dataset.was === "map") openMap();
  frameFull(b.dataset.tab === "loadout");
  b.dataset.was = b.dataset.tab;
});
document.querySelector(".tab.on").dataset.was = "map";

// ---- the war map
await loadProjection();
// (the war as everyone's fought it: the server's holds, or the last seen if it can't be reached in a moment and a half)
applyWar(lastWar()); applyWar(await Promise.race([getWar(), new Promise(r => setTimeout(r, 1500))]));
const warStats = w => { $("stSectors").textContent = SECTORS.filter(s => sectorOpen(s) && s.hold < 70).length; $("stOnline").textContent = w && typeof w.online === "number" ? w.online.toLocaleString() : "—"; };
$("stFront").textContent = frontKm().toLocaleString() + " km";
warStats(lastWar());
keepBeating(w => { applyWar(w); warStats(w); if (chosen) pick(chosen); });
// (which war this is, and how the last one ended: when one side takes the whole front, the map starts over)
const warLine = () => `WAR ${WAR_NOW.war}` + (WAR_NOW.history[0] ? ` · THE LAST WON BY ${WAR_NOW.history[0].winner === "ukraine" ? "UKRAINE" : "RUSSIA"}` : "") + (Object.keys(WAR_NOW.attacks || {}).length ? " · ENEMY OFFENSIVE UNDER WAY" : "");
setTimeout(() => { $("miniSector").textContent = warLine(); }, 1600);
buildMap($("miniMap"), { onHover: s => { $("miniSector").textContent = s ? `${s.name} — ${s.hold}% HELD` + (WAR_NOW.attacks[s.id] ? " · UNDER ATTACK" : !sectorOpen(s) ? " · BEHIND THEIR LINE" : "") : warLine(); }, onPick: s => { openMap(); pick(s); big.select(s.id); } });
const big = buildMap($("bigMap"), { big: true, onPick: s => pick(s) });
// (the map's in: once the soldier is too, the loading screen fades)
soldierReady.then(() => { ldSet(1, "READY"); setTimeout(() => { $("loading").classList.add("done"); clearInterval(LD.tipTimer); }, 450); });
$("mapCard").addEventListener("click", openMap);
$("openMap").addEventListener("click", e => { e.stopPropagation(); openMap(); });
$("closeMap").addEventListener("click", closeMap);
addEventListener("keydown", e => { if (e.key === "Escape") closeMap(); });
function openMap() { $("warMap").classList.add("on"); $("warMap").setAttribute("aria-hidden", "false"); }
function closeMap() { $("warMap").classList.remove("on"); $("warMap").setAttribute("aria-hidden", "true"); }
let chosen = null;
let order = null;
function pick(s) {
  chosen = s; drawOrders();
  const shut = !sectorOpen(s), hit = WAR_NOW.attacks && WAR_NOW.attacks[s.id], n = intensity(s);
  $("scName").textContent = s.name;
  $("scText").textContent = (hit ? "UNDER ATTACK — the enemy is pushing here now. Win a battle to throw them back. " : "") +
    (shut ? "Behind the enemy's line: push " + s.deep.map(id => SECTORS.find(o => o.id === id).name).join(" or ") + " past 65% to open it. " : "") + s.text +
    " Fighting: " + ["", "LIGHT", "STEADY", "HEAVY", "FIERCE", "ALL-OUT"][n] + ".";
  $("scHold").style.width = s.hold + "%"; $("scPct").textContent = `${s.hold}% / ${100 - s.hold}%`;
  $("deploy").disabled = shut;
}
// DEPLOY: into the battle for the chosen sector (battle.html), the menu's ?mute carried over
// the contracts on offer: one picked, its sector chosen with it
function drawOrders() {
  const os = C.orders(SECTORS.filter(sectorOpen).map(s => s.name)), el = $("scOrders");
  if (order && !os.includes(order)) order = null;
  el.innerHTML = os.map(o => `<button class="sco ${order === o ? "on" : ""}" data-o="${o.id}"><b>${C.KINDS[o.kind].name}</b><span>${o.sector || "ANY SECTOR"} · ${"▮".repeat(o.diff)}${"▯".repeat(3 - o.diff)}</span><em>$${o.pay.toLocaleString("en-US")}</em><p>${C.KINDS[o.kind].text}</p><i class="intel ${(o.intel || "").toLowerCase()}">INTEL: ${o.intel || "NONE"} · ${o.est ? `EST. ${o.est[0]}–${o.est[1]} HOSTILES` : "STRENGTH UNKNOWN"}${o.reported && o.reported.length ? " · REPORTED: " + o.reported.map(t => C.THREATS[t].name).join(", ") : ""}</i></button>`).join("");
  el.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { order = os.find(o => o.id === b.dataset.o);
    const sec = SECTORS.find(s => s.name === order.sector); if (sec && sec !== chosen) { pick(sec); big.select(sec.id); } else drawOrders(); });
}
drawOrders();
// CO-OP: host a room (a code for your friends; DEPLOY takes them with you), or join one by its code. A guest waits here
// until the host is in the field, then follows him into the same sector
let coopCode = null, coopRoom = null;
// (a test server named on the menu's address goes on into the battle)
const carry = q => { const v = new URLSearchParams(location.search).get("pkserver"); if (v) q.set("pkserver", v); };
$("coopHost").onclick = () => { coopCode = coopCode ? null : newCode(); $("coopHost").textContent = coopCode ? "STOP HOSTING" : "HOST CO-OP";
  $("coopMsg").innerHTML = coopCode ? `ROOM CODE <b>${coopCode}</b> · GIVE IT TO YOUR SQUAD, THEN DEPLOY` : ""; };
$("coopJoin").onclick = () => {
  const code = $("coopCode").value.trim().toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(code)) { $("coopMsg").textContent = "A ROOM CODE IS FIVE LETTERS"; return; }
  if (coopRoom) coopRoom.close();
  const go = () => { $("coopMsg").textContent = "WAITING FOR THE HOST TO DEPLOY…";
    coopRoom = room(code, "guest").on("hello", j => { coopRoom.close(); coopRoom = null;
        const q = new URLSearchParams({ sector: j.sector, name: j.name, join: code }); carry(q); if (new URLSearchParams(location.search).has("mute")) q.set("mute", "");
        location.href = "battle.html?" + q.toString().replace(/mute=(&|$)/, "mute$1"); })
      .on("error", j => { $("coopMsg").textContent = j.why + " · TRYING AGAIN"; })
      .on("close", () => { if (coopRoom) { coopRoom = null; setTimeout(() => { if (!coopRoom && $("coopCode").value.trim().toUpperCase() === code) go(); }, 3000); } }); };
  go();
};
$("deploy").addEventListener("click", () => {
  if (!chosen) return;
  const q = new URLSearchParams({ sector: chosen.id || "", name: chosen.name }); if (order) q.set("order", order.id); q.set("int", intensity(chosen)); if (coopCode) q.set("host", coopCode); carry(q); if (new URLSearchParams(location.search).has("mute")) q.set("mute", "");
  location.href = "battle.html?" + q.toString().replace(/mute=(&|$)/, "mute$1");
});

// ---- loadout: the soldier under the light, a card for each part of his kit with a line to where it's carried
const COVERS = { camo: ["COVERED", null], tan: ["TAN", "#9c8a68"], green: ["RANGER", "#4a5240"], black: ["BLACK", "#1d1f22"], none: ["NONE", "#000"] };
const CALL = { primary: ["handR", [0, 0.05, 0.08]], secondary: ["hips", [-0.17, -0.05, 0.02]], equipment: ["chest", [0, 0.05, 0.14]], radio: ["chest", [0.13, 0.22, -0.2]], pack: ["chest", [-0.1, 0.0, -0.28]] };
function money() { $("cash").innerHTML = `<b>$${C.load().money.toLocaleString("en-US")}</b> FUNDS`; }
function loadoutUI() {
  const P = C.load(), lo = P.loadout, guns = soldierGuns() || {};
  money();
  // the loadouts down the left
  $("loCards").innerHTML = P.loadouts.map((l, i) => `<button class="lo-card ${i === P.cur ? "on" : ""}" data-lo="${i}"><img src="${gunIcon(guns, l.primary, l.pAtt, 240, 80)}" alt=""><b>${l.name}</b><span>${C.WEAPONS[l.primary].name} · ${C.WEAPONS[l.secondary].name}</span></button>`).join("");
  document.querySelectorAll("[data-lo]").forEach(b => { b.onclick = () => { C.useLoadout(+b.dataset.lo); dressUp(); loadoutUI(); };
    b.ondblclick = () => { const n = prompt("Name this loadout", P.loadouts[+b.dataset.lo].name); if (n) { P.loadouts[+b.dataset.lo].name = n.toUpperCase().slice(0, 18); C.save(); loadoutUI(); } }; });
  const n = P.loadouts.length; $("loBuy").style.display = n >= C.LOADOUT_MAX ? "none" : ""; $("loBuyPrice").textContent = n >= C.LOADOUT_MAX ? "" : `NEW LOADOUT · $${C.LOADOUT_PRICE[n].toLocaleString("en-US")}`;
  // the cards round him
  const card = k => document.querySelector(`.lo-call[data-go="${k}"]`), set = (k, img, b) => { const c = card(k); c.querySelector("img").src = img; c.querySelector("b").textContent = b; };
  set("primary", gunIcon(guns, lo.primary, lo.pAtt, 360, 130), C.WEAPONS[lo.primary].name);
  set("secondary", gunIcon(guns, lo.secondary, lo.sAtt, 220, 130), C.WEAPONS[lo.secondary].name);
  set("equipment", gearIcon("vest", lo.gear.vest, S.kit.camo), `${C.GEAR.helmet[lo.gear.helmet].name} · ${C.GEAR.vest[lo.gear.vest].name}`);
  set("radio", gearIcon("radio", lo.gear.radio, S.kit.camo), `${lo.orders.length} / ${C.radioSlots(lo)} ORDERS`);
  set("pack", gearIcon("pack", lo.gear.pack, S.kit.camo), `${C.GEAR.pack[lo.gear.pack].name} · SQUAD OF ${P.squad.length}`);
}
$("loBuy").onclick = () => { if (!C.buyLoadout()) { toast("NOT ENOUGH MONEY FOR ANOTHER LOADOUT"); return; } dressUp(); loadoutUI(); toast("NEW LOADOUT · A COPY OF THE LAST ONE"); };
// the lines from each card to the man, kept on him as he turns
function lines() {
  requestAnimationFrame(lines);
  if (!$("pLoadout").classList.contains("on") || $("loScreen").classList.contains("on")) return;
  const svg = $("loLines"); let d = "";
  for (const c of document.querySelectorAll(".lo-call")) { const [bone, off] = CALL[c.dataset.go], p = boneScreen(bone, off); if (!p) continue;
    const r = c.getBoundingClientRect(), x = c.dataset.side === "l" ? r.right : r.left, y = r.bottom;
    d += `<path d="M${x - (c.dataset.side === "l" ? r.width : -r.width)} ${y} H${x} L${p.x} ${p.y}"/><circle cx="${p.x}" cy="${p.y}" r="5"/>`; }
  svg.innerHTML = d;
}
lines();
// a card opens its screen over everything
const SCREEN = $("loScreen");
function screen(kind) {
  const guns = soldierGuns(), done = () => { SCREEN.classList.remove("on", "clear"); document.body.classList.remove("screen"); SCREEN.innerHTML = ""; dressUp(); loadoutUI(); };
  SCREEN.classList.add("on"); document.body.classList.add("screen"); SCREEN.classList.toggle("clear", kind === "equipment" || kind === "radio");
  if (kind === "primary" || kind === "secondary") openGunsmith(SCREEN, { guns, slot: kind === "primary" ? "p" : "s", onChange: money, onBack: done });
  else if (kind === "equipment" || kind === "radio") openGear(SCREEN, { page: kind, onChange: () => { money(); dressUp(); }, onBack: done,
    look: { camo: S.kit.camo, helmet: S.kit.helmet, camos: CAMOS, covers: COVERS, setCamo: k => { setCamo(k); save(); }, setHelmet: k => { setHelmet(k); save(); } } });
  else openArmoury(SCREEN, { guns, tab: "pack", onChange: money, onClose: done });
}
document.querySelectorAll(".lo-call").forEach(c => c.onclick = () => screen(c.dataset.go));
addEventListener("keydown", e => { if (e.key === "Escape" && SCREEN.classList.contains("on")) { const b = SCREEN.querySelector(".gs-back, [data-close]"); if (b) b.click(); } });

// ---- options
// (the music: in on the first click or key, as browsers want; the two sliders together set how loud)
const musicVol = () => { setMusicVolume(($("optVol").value / 100) * ($("optMus").value / 100) * 1.4); setClickVolume($("optVol").value / 100); };
for (const id of ["optVol", "optMus"]) $(id).addEventListener("input", musicVol);
musicVol();
const firstTouch = () => { startMusic(); removeEventListener("pointerdown", firstTouch); removeEventListener("keydown", firstTouch); };
addEventListener("pointerdown", firstTouch); addEventListener("keydown", firstTouch);
window.__music = { renderMusic };
$("optShadows").addEventListener("change", e => setShadows(+e.target.value));
$("optFov").addEventListener("input", e => setFov(+e.target.value));


function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); }
