// PEACEMAKER — the main menu: tabs, the War Map card and the whole war map, loadout and options.
import { startSoldier, setCamo, setHelmet, setShadows, setFov, S } from "./soldier.js";
import { paintCity } from "./city.js";
import { CAMOS, camoCanvas } from "./camo.js";
import { loadProjection, buildMap, SECTORS, frontKm } from "./warmap.js";

const $ = id => document.getElementById(id);
const SAVE = "peacemaker.kit";
try { Object.assign(S.kit, JSON.parse(localStorage.getItem(SAVE) || "{}")); } catch {}
const save = () => localStorage.setItem(SAVE, JSON.stringify(S.kit));

paintCity($("city"));
startSoldier().then(() => { setCamo(S.kit.camo); setHelmet(S.kit.helmet); });

// ---- tabs
const PANELS = { map: "pMap", loadout: "pLoadout", options: "pOptions" };
for (const b of document.querySelectorAll(".tab")) b.addEventListener("click", () => {
  for (const o of document.querySelectorAll(".tab")) o.classList.toggle("on", o === b);
  for (const k in PANELS) $(PANELS[k]).classList.toggle("on", k === b.dataset.tab);
  if (b.dataset.tab === "map" && b.dataset.was === "map") openMap();
  b.dataset.was = b.dataset.tab;
});
document.querySelector(".tab.on").dataset.was = "map";

// ---- the war map
await loadProjection();
$("stFront").textContent = frontKm().toLocaleString() + " km";
$("stSectors").textContent = SECTORS.filter(s => s.hold < 70).length;
$("stOnline").textContent = (1800 + Math.floor(Math.random() * 900)).toLocaleString();
buildMap($("miniMap"), { onHover: s => { $("miniSector").textContent = s ? `${s.name} — ${s.hold}% HELD` : "Hover a sector"; }, onPick: s => { openMap(); pick(s); big.select(s.id); } });
const big = buildMap($("bigMap"), { big: true, onPick: s => pick(s) });
$("mapCard").addEventListener("click", openMap);
$("openMap").addEventListener("click", e => { e.stopPropagation(); openMap(); });
$("closeMap").addEventListener("click", closeMap);
addEventListener("keydown", e => { if (e.key === "Escape") closeMap(); });
function openMap() { $("warMap").classList.add("on"); $("warMap").setAttribute("aria-hidden", "false"); }
function closeMap() { $("warMap").classList.remove("on"); $("warMap").setAttribute("aria-hidden", "true"); }
let chosen = null;
function pick(s) {
  chosen = s;
  $("scName").textContent = s.name; $("scText").textContent = s.text;
  $("scHold").style.width = s.hold + "%"; $("scPct").textContent = `${s.hold}% / ${100 - s.hold}%`;
  $("deploy").disabled = false;
}
$("deploy").addEventListener("click", () => chosen && toast(`DEPLOYMENT TO ${chosen.name} — COMING SOON`));

// ---- loadout
function swatchBtn(label, on, paint, click) {
  const b = document.createElement("button"), cv = document.createElement("canvas"); cv.width = cv.height = 44;
  paint(cv.getContext("2d")); b.append(cv, label); b.classList.toggle("on", on); b.addEventListener("click", click); return b;
}
function loadoutUI() {
  const co = $("camoOpts"); co.innerHTML = "";
  for (const k in CAMOS) co.appendChild(swatchBtn(CAMOS[k].name, S.kit.camo === k, c => c.drawImage(camoCanvas(k, 128), 0, 0, 44, 44), () => { setCamo(k); save(); loadoutUI(); }));
  const ho = $("helmOpts"); ho.innerHTML = "";
  const H = { camo: ["COVERED", null], tan: ["TAN", "#9c8a68"], green: ["RANGER", "#4a5240"], black: ["BLACK", "#1d1f22"], none: ["NONE", "#000"] };
  for (const k in H) ho.appendChild(swatchBtn(H[k][0], S.kit.helmet === k, c => { if (H[k][1]) { c.fillStyle = H[k][1]; c.fillRect(0, 0, 44, 44); if (k === "none") { c.strokeStyle = "#666"; c.lineWidth = 3; c.beginPath(); c.moveTo(6, 6); c.lineTo(38, 38); c.stroke(); } } else c.drawImage(camoCanvas(S.kit.camo, 128), 0, 0, 44, 44); }, () => { setHelmet(k); save(); loadoutUI(); }));
}
loadoutUI();

// ---- options
$("optShadows").addEventListener("change", e => setShadows(+e.target.value));
$("optFov").addEventListener("input", e => setFov(+e.target.value));

// ---- the squad slot: a little badge of him, drawn
{
  const c = $("meFace").getContext("2d"), g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "#2c3a2a"); g.addColorStop(1, "#11160f"); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.fillStyle = "#c79a7a"; c.beginPath(); c.ellipse(32, 38, 14, 17, 0, 0, 7); c.fill();
  c.fillStyle = "#3a2a1e"; c.beginPath(); c.ellipse(32, 47, 13, 9, 0, 0, Math.PI); c.fill();
  c.drawImage(camoCanvas(S.kit.camo, 64), 0, 0, 64, 64, 14, 10, 36, 18);
  c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(14, 24, 36, 3);
}

function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); }
