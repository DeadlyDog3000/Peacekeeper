// PEACEKEEPER — the main menu: tabs, the War Map card and the whole war map, loadout and options.
import { startSoldier, setCamo, setHelmet, setShadows, setFov, S } from "./soldier.js";
import { paintCity } from "./city.js";
import { CAMOS, camoCanvas } from "./camo.js";
import { startMusic, setMusicVolume, renderMusic } from "./music.js";
import { loadProjection, buildMap, SECTORS, frontKm } from "./warmap.js";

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
const soldierReady = startSoldier().then(() => { setCamo(S.kit.camo); setHelmet(S.kit.helmet); }).catch(e => console.error(e));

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
// (the map's in: once the soldier is too, the loading screen fades)
soldierReady.then(() => { ldSet(1, "READY"); setTimeout(() => { $("loading").classList.add("done"); clearInterval(LD.tipTimer); }, 450); });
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
// DEPLOY: into the battle for the chosen sector (battle.html), the menu's ?mute carried over
$("deploy").addEventListener("click", () => {
  if (!chosen) return;
  const q = new URLSearchParams({ sector: chosen.id || "", name: chosen.name }); if (new URLSearchParams(location.search).has("mute")) q.set("mute", "");
  location.href = "battle.html?" + q.toString().replace(/mute=(&|$)/, "mute$1");
});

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
// (the music: in on the first click or key, as browsers want; the two sliders together set how loud)
const musicVol = () => setMusicVolume(($("optVol").value / 100) * ($("optMus").value / 100) * 1.4);
for (const id of ["optVol", "optMus"]) $(id).addEventListener("input", musicVol);
musicVol();
const firstTouch = () => { startMusic(); removeEventListener("pointerdown", firstTouch); removeEventListener("keydown", firstTouch); };
addEventListener("pointerdown", firstTouch); addEventListener("keydown", firstTouch);
window.__music = { renderMusic };
$("optShadows").addEventListener("change", e => setShadows(+e.target.value));
$("optFov").addEventListener("input", e => setFov(+e.target.value));


function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); }
