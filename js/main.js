// PEACEKEEPER — the main menu: tabs, the War Map card and the whole war map, loadout and options.
import { startSoldier, setCamo, setHelmet, setShadows, setFov, S, soldierGuns, boneScreen, setGear, setPrimary, frameFull, setSquad, frameSquad, soldierRenderer } from "./soldier.js";
import * as KEYS from "./keys.js";
import * as C from "./campaign.js";
import { gunIcon, openGunsmith } from "./gunsmith.js";
import { openGear, gearIcon } from "./gearui.js";
import { openArmoury } from "./armouryui.js";
import { openGarage } from "./garage.js";
import { openLook } from "./lookui.js";
import { paintCity } from "./city.js";
import { CAMOS, camoCanvas } from "./camo.js";
import { startMusic, setMusicVolume, renderMusic } from "./music.js";
import { setClickVolume } from "./clicks.js";
import { loadProjection, buildMap, sectorOf } from "./warmap.js";
import { getWar, lastWar, keepBeating, room, newCode, deployTo, LIVE, STALE, testing } from "./net.js";
import * as LB from "./lobby.js";
import { watchSpeed, inBrowser } from "./browser.js";
import * as W from "./war.js";
import { NATIONS, NATION, ME, FRONT, FRONT_ID, FRONTS, nk, played, setNation } from "./nation.js";
import { flagCanvas } from "./flags.js";

const $ = id => document.getElementById(id);
const SAVE = nk("peacekeeper.kit");
// (the front's name wherever the menu shows it, and a nation's first career dressed in its army's uniform)
for (const e of document.querySelectorAll("#brand .sub, #loading .sub, #pMap .cardhead:first-child b, .wm-head > div > b")) e.textContent = FRONT.name;
if (!localStorage.getItem(SAVE) && NATION !== "ua") { S.kit.camo = ME.camo; }
document.documentElement.dataset.nation = NATION;
// ---- the nation: picked under the name at the top left; each its own front and its own career, so the menu starts
// again on the one picked
{ const sub = document.querySelector("#brand .sub"), flag = k => flagCanvas(NATIONS[k].flag, "patch", 54, 36).toDataURL();
  sub.classList.add("nation-pick"); sub.tabIndex = 0; sub.setAttribute("role", "button"); sub.title = "Choose your nation";
  sub.innerHTML = `<img src="${flag(NATION)}" alt="">${ME.name === FRONT.name ? ME.name : ME.name + " · " + FRONT.name}<i>▾</i>`;
  const box = document.createElement("div"); box.id = "nationBox"; box.hidden = true;
  box.innerHTML = `<b>CHOOSE YOUR NATION</b><p>Each nation fights on its own front, with its own career: its own money, guns, squad and war. What you earn for one stays with it.</p>` +
    Object.entries(NATIONS).map(([k, n]) => `<button data-n="${k}" class="${k === NATION ? "on" : ""}"><img src="${flag(k)}" alt=""><span>${n.name}<small>${n.army}</small></span><em>${FRONTS[n.front].name}<small>${k === NATION ? "PLAYING NOW" : played(k) ? "CAREER UNDER WAY" : "NEW CAREER"}</small></em></button>`).join("");
  document.body.appendChild(box);
  const open = on => { box.hidden = !on; sub.classList.toggle("on", on); };
  sub.onclick = e => { e.stopPropagation(); open(box.hidden); }; sub.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(box.hidden); } };
  box.onclick = e => e.stopPropagation(); addEventListener("click", () => open(false)); addEventListener("keydown", e => { if (e.key === "Escape") open(false); });
  for (const b of box.querySelectorAll("[data-n]")) b.onclick = () => { if (b.dataset.n === NATION) return open(false); setNation(b.dataset.n); }; }
// (carried over from before the name was put right)
if (!localStorage.getItem(SAVE) && localStorage.getItem("peacemaker.kit")) localStorage.setItem(SAVE, localStorage.getItem("peacemaker.kit"));
try { Object.assign(S.kit, JSON.parse(localStorage.getItem(SAVE) || "{}")); } catch {}
const save = () => localStorage.setItem(SAVE, JSON.stringify(S.kit));

paintCity($("city"), FRONT_ID); document.body.classList.add("front-" + FRONT_ID);
// ---- the loading screen: the soldier's steps (pk-load events), the map's, then a fade
const LD = { p: 0, tips: [
  "Stay close to your squad. They're better shots than they look.",
  "They flank. If one side has gone quiet, look at that side.",
  "Short bursts. Holding the trigger down mostly hits the sky.",
  "Get behind something solid. Grass isn't solid.",
  "Every town on the war map was fought for by somebody. Some of them were you.",
  "Lost a town? Take it back. The front moves every day.",
  "Grow a moustache in FACE. Nobody's going to stop you.",
  "Camouflage and helmet covers are in LOADOUT.",
  "Co-op is better with a friend. Mostly so there's someone to blame.",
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
function dressUp() { const L = C.load().loadout; setGear(L.gear); setPrimary(L.primary, L.pAtt); showSquad(); }
// his squad stood with him on the roof, in his camouflage and helmet cover, as they'll go into battle
const showSquad = () => setSquad(C.load().squad, { camo: S.kit.camo, cover: S.kit.helmet === "camo" ? null : { tan: 0x9c8a68, black: 0x1d1f22, green: 0x4a5240 }[S.kit.helmet] || null });
// the SQUAD tab: the men's card on the right (hire, train, armour, arm), the camera back to take them all in
function openSquad() { openArmoury($("sqBox"), { only: "squad", guns: soldierGuns(), onChange: () => { money(); showSquad(); } }); }
const soldierReady = startSoldier().then(() => { watchSpeed(soldierRenderer(), { wait: 9000 }); setCamo(S.kit.camo); setHelmet(S.kit.helmet); dressUp(); loadoutUI(); }).catch(e => console.error(e));

// ---- tabs
const PANELS = { map: "pMap", loadout: "pLoadout", squad: "pSquad", friends: "pFriends", options: "pOptions", updates: "pUpdates" };
for (const b of document.querySelectorAll(".tab[data-tab]")) b.addEventListener("click", () => {
  for (const o of document.querySelectorAll(".tab[data-tab]")) o.classList.toggle("on", o === b);
  for (const k in PANELS) $(PANELS[k]).classList.toggle("on", k === b.dataset.tab);
  if (b.dataset.tab === "map" && b.dataset.was === "map") openMap();
  frameFull(b.dataset.tab === "loadout"); frameSquad(b.dataset.tab === "squad");
  if (b.dataset.tab === "squad") openSquad();
  if (b.dataset.tab === "updates") openUpdates();
  b.dataset.was = b.dataset.tab;
});
document.querySelector(".tab.on").dataset.was = "map";

// ---- the war map: two wars on the same front, town by town (js/war.js). SOLO is yours alone, kept on this machine;
// GLOBAL is everyone's, on the server, fought co-op — deploy to a town and you're in the battle there with whoever else
// went. The enemy attacks in both: a town's garrison holds out two minutes, then calls for reinforcements (a card at
// the top right, wherever you are in the menu, with a button to go)
await loadProjection(); await W.loadPoints();
// (the newer fronts' choice kept afresh: it was solo only, saved as such, until their wars went on the server)
const MODE_KEY = FRONT_ID === "east" ? nk("peacekeeper.warmode") : nk("peacekeeper.warmode.shared");
// (every front has its global war; a server from before the other fronts had one only knows the eastern front's, and then
// the others are each player's own war, alone or co-op)
let mode = !FRONT.global ? "solo" : (() => { try { return localStorage.getItem(MODE_KEY) || "global"; } catch { return "global"; } })();
if (!FRONT.global) for (const b of document.querySelectorAll('[data-war="global"]')) b.hidden = true;
// (the global war as the server last told it, its clock against ours)
let GLOBAL = null, skew = 0;
const fromServer = w => { if (!w || !w.points || !FRONT.global || (w.front || "east") !== FRONT_ID) return; GLOBAL = { own: { ...Object.fromEntries(W.POINTS.map(p => [p.id, p.start])), ...w.points }, ops: w.ops || {}, war: w.war || 1, history: w.history || [], online: w.online, paused: w.paused || null, pausedAt: w.pausedAt || 0 };
  if (w.now) skew = w.now - Date.now(); };
fromServer(lastWar());
fromServer(await Promise.race([getWar(), new Promise(r => setTimeout(r, 1500))]));
// (a newer front with no war on the server: solo only)
const noGlobal = () => !FRONT.global || (FRONT_ID !== "east" && !GLOBAL);
if (noGlobal()) { mode = "solo"; for (const b of document.querySelectorAll('[data-war="global"]')) b.hidden = true; }
const war = () => mode === "global" && GLOBAL ? GLOBAL : W.solo();
// (a global war standing still: its clocks drawn as they stood when it stopped)
const clock = () => mode === "global" ? (GLOBAL && GLOBAL.paused && GLOBAL.pausedAt ? GLOBAL.pausedAt : Date.now() + skew) : Date.now();
const big = buildMap($("bigMap"), { big: true, onPick: p => pick(p), onHover: p => p && hoverLine(p) });
const mini = buildMap($("miniMap"), { onHover: p => { $("miniSector").textContent = p ? hoverLine(p) : warLine(); }, onPick: p => { openMap(); pick(p); big.select(p.id); big.focus(p.id); } });
const hoverLine = p => { const S = war(), op = S.ops[p.id], a = W.action(S, p.id);
  return `${p.name} — ${S.own[p.id] === "ua" ? "OURS" : "THEIRS"}` + (op ? (op.kind === "assault" ? (op.phase === "hold" ? ", UNDER ATTACK AND HOLDING" : ", AND THEY NEED REINFORCEMENTS") : ", OUR ATTACK IS UNDER WAY") : a === "attack" ? ", AND WE CAN ATTACK IT" : ""); };
const warLine = () => { const S = war(), n = Object.keys(S.ops).length;
  return `${mode === "global" ? "GLOBAL" : "SOLO"} WAR ${S.war || 1}` + (S.history && S.history[0] ? ` (THE LAST ONE WON BY ${S.history[0].winner === "ukraine" ? FRONT.ours : FRONT.theirs})` : "") + (n ? `, ${n} TOWN${n > 1 ? "S" : ""} BEING FOUGHT FOR` : "") + "."
    + (mode === "global" && GLOBAL && GLOBAL.paused ? (GLOBAL.paused === "night" ? " IT'S NIGHT AT THE FRONT, SO THE WAR WAITS TILL 06:00 THERE" : " THE WAR WAITS TILL SOMEONE ELSE IS IN THE THEATRE") : ""); };
let drawnKey = "";
function redraw(force) {
  const S = war(), now = clock(), key = mode + JSON.stringify(S.own) + JSON.stringify(S.ops);
  // (the ground and the line only when a town or a battle has changed; the clocks every second on the big map)
  if (force || key !== drawnKey) { drawnKey = key; const gd = mini.update(S, now); $("stFront").textContent = Math.round(gd.km).toLocaleString() + " km"; }
  if ($("warMap").classList.contains("on")) big.update(S, now);
  const ours = W.POINTS.filter(p => S.own[p.id] === "ua").length;
  $("stSectors").textContent = Object.keys(S.ops).length; $("stOnline").textContent = mode === "global" ? (GLOBAL && typeof GLOBAL.online === "number" ? GLOBAL.online.toLocaleString() : "—") : "1";
  $("wmHeld").textContent = `${ours} OF ${W.POINTS.length} TOWNS HELD` + (mode === "global" && !testing && Date.now() - LIVE.at > 40e3 ? (STALE ? " · APP TOO OLD" : " · OFFLINE, AS LAST SEEN") : "");
  // (the theatre's light: LIVE only when the server's really answering; your own war is just yours, and with the server
  //  out of reach it says so, rather than a red light blinking at a map from an hour ago)
  const off = mode === "global" && !testing && LIVE.ok === false, th = $("thLive");
  if (th) { th.textContent = mode !== "global" ? "YOUR OWN WAR" : off ? (STALE ? "○ APP TOO OLD" : "○ OFFLINE") : "● LIVE"; th.classList.toggle("off", mode !== "global" || off); }
  if (!$("miniSector").matches(":hover")) $("miniSector").textContent = warLine();
  quick(S, now);
  if (chosen) pick(chosen, true);
  alerts(); battles();
}
// ---- the battles under way: our attacks, and the enemy's once the garrison has called for help (while it still holds
// out alone it isn't a battle anyone can go to). Each with who's in it, its time, and the way in. Rows made once per
// battle and kept, only their numbers changing.
const fighting = (S = war()) => Object.entries(S.ops).filter(([, o]) => o.kind === "push" || o.phase === "open").sort((a, b) => a[1].end - b[1].end);
function battles() {
  const L = fighting(), box = $("blRows"), now = clock();
  $("wmBattlesN").textContent = L.length; $("wmBattles").classList.toggle("hot", L.length > 0);
  if ($("battleList").hidden) return;
  const keys = L.map(([id, o]) => mode + id + o.kind);
  if (box.dataset.k !== keys.join()) { box.dataset.k = keys.join();
    box.innerHTML = L.length ? L.map(([id, o]) => { const p = W.BY[id]; return `<div class="bl ${o.kind === "push" ? "atk" : "def"}" data-id="${id}"><i></i>
        <div><b>${p.name}</b><span>${o.kind === "push" ? "OUR ATTACK" : "THEY'RE IN THE TOWN. DEFEND IT"}${sectorOf(p.sector).name !== p.name ? " · " + sectorOf(p.sector).name + " SECTOR" : ""}</span></div>
        <em class="n"></em><em class="t"></em><button class="go">${o.kind === "push" ? "JOIN" : "DEFEND"}</button></div>`; }).join("")
      : `<p class="bl-none">No battles under way${mode === "global" ? " anywhere on the front" : ""}. Choose a town of theirs on the line to start one.</p>`;
    for (const r of box.querySelectorAll(".bl")) { const p = W.BY[r.dataset.id];
      r.onclick = () => { pick(p); big.select(p.id); big.focus(p.id); };
      r.querySelector(".go").onclick = e => { e.stopPropagation(); pick(p); deployAt(p); }; } }
  for (const [id, o] of L) { const r = box.querySelector(`[data-id="${id}"]`); if (!r) continue;
    r.querySelector(".n").textContent = mode === "global" ? `${o.players || 0}/${o.slots || 4}` : "SOLO";
    r.querySelector(".n").classList.toggle("in", !!o.players);
    r.querySelector(".t").textContent = mmss(o.end - now); }
}
const showBattles = on => { $("battleList").hidden = !on; $("wmBattles").setAttribute("aria-expanded", String(on)); $("wmBattles").classList.toggle("on", on); $("blRows").dataset.k = ""; battles(); };
$("wmBattles").onclick = () => showBattles($("battleList").hidden);
$("blClose").onclick = () => showBattles(false);
function setMode(m) { if (noGlobal()) m = "solo"; mode = m; try { localStorage.setItem(MODE_KEY, m); } catch {}
  for (const b of document.querySelectorAll("[data-war]")) b.classList.toggle("on", b.dataset.war === m);
  $("coopBox").hidden = m === "global"; redraw(true); }
for (const b of document.querySelectorAll("[data-war]")) b.onclick = () => setMode(b.dataset.war);
keepBeating(w => { fromServer(w); redraw(); newGameOut(w); });
// (a newer game out than this one, as the server has it: said on the menu till it's closed — an app left open never
//  looks for its own updates, and a browser tab can be days old)
let MYV = null, toldNew = null;
fetch("data/updates.json", { cache: "no-store" }).then(r => r.json()).then(L => { MYV = L && L[0] && L[0].v; }).catch(() => {});
const newerV = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
function newGameOut(w) {
  if (!w || typeof w.latest !== "string" || !/^\d+\.\d+\.\d+$/.test(w.latest) || !MYV || toldNew === w.latest || !newerV(w.latest, MYV)) return;
  toldNew = w.latest; document.getElementById("newGame")?.remove();
  const b = document.createElement("div"); b.id = "newGame";
  b.style.cssText = "position:fixed;right:22px;bottom:22px;max-width:min(560px,60vw);z-index:60;display:flex;gap:14px;align-items:center;padding:10px 16px;background:rgba(14,16,18,.94);border:1px solid #d9b45a;color:#f0d58c;font:600 12px/1.2 inherit;letter-spacing:.12em;box-shadow:0 6px 24px rgba(0,0,0,.5)";
  const say = document.createElement("span"); say.textContent = `PEACEKEEPER ${w.latest} IS OUT. ` + (inBrowser ? "RELOAD THE PAGE TO PLAY IT" : "CLOSE THE GAME AND OPEN IT AGAIN TO GET IT"); b.appendChild(say);
  const btn = (t, f) => { const e = document.createElement("button"); e.textContent = t; e.style.cssText = "background:none;border:1px solid rgba(240,213,140,.5);color:inherit;font:inherit;letter-spacing:inherit;padding:5px 10px;cursor:pointer"; e.onclick = f; b.appendChild(e); };
  if (inBrowser) btn("RELOAD", () => location.reload());
  btn("×", () => b.remove());
  document.body.appendChild(b);
}
// (the solo war's clock, and every clock on the map, each second)
setInterval(() => { if (mode === "solo") { for (const n of W.soloTick()) soloNews(n); } else W.soloPause(); redraw(); }, 1000);
const soloNews = n => { const p = W.BY[n.id]; if (!p && n.t !== "war") return;
  if (n.t === "lost" && mode === "solo") toast(`${p.name} HAS FALLEN`); if (n.t === "war") toast(n.winner === "ukraine" ? "THE WAR IS WON" : "THE WAR IS LOST"); };
// (the loading screen fades once the soldier is in)
soldierReady.then(() => { ldSet(1, "READY"); setTimeout(() => { $("loading").classList.add("done"); clearInterval(LD.tipTimer); }, 450); });
$("mapCard").addEventListener("click", openMap);
$("openMap").addEventListener("click", e => { e.stopPropagation(); openMap(); });
$("closeMap").addEventListener("click", closeMap);
addEventListener("keydown", e => { if (e.key === "Escape") closeMap(); });
function openMap() { $("warMap").classList.add("on"); $("warMap").setAttribute("aria-hidden", "false"); big.update(war(), clock()); }
function closeMap() { $("warMap").classList.remove("on"); $("warMap").setAttribute("aria-hidden", "true"); }
// (townJob: the town's own mission, taken on: none unless you pick it — with neither, a battle is to secure the town)
let chosen = null, order = null, townJob = false;
const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function pick(p, quiet) {
  if (chosen !== p) townJob = false; chosen = p; if (!quiet) drawOrders();
  const S = war(), op = S.ops[p.id], a = W.action(S, p.id), sec = sectorOf(p.sector), left = op ? op.end - clock() : 0;
  $("scName").textContent = p.name;
  $("scMode").textContent = mode === "global" ? "GLOBAL WAR · CO-OP" : "SOLO WAR";
  const K = C.KINDS[townJob ? C.townMission(p.id) : order ? order.kind : "secure"], ms = `${K.name}: ${K.text} `;
  $("scText").textContent = (a === "holding" ? `UNDER ATTACK — the garrison is holding out alone. In ${mmss(left)} it calls for reinforcements. ` :
    a === "defend" ? `REINFORCEMENTS NEEDED — the enemy is in the town. ${mmss(left)} to get there and throw them out, or it falls. ` :
    a === "join" ? `OUR ATTACK IS UNDER WAY. ${ms}${mode === "global" ? "Deploy to fight in it alongside whoever is there. " : ""}${mmss(left)} left. ` :
    a === "attack" ? ms + "The town goes gray until the battle's won or lost; win, and the line moves. " :
    S.own[p.id] === "ua" ? "Ours. Nothing to fight for here now. " : "Theirs, behind their line: take the towns between first. ") + sec.text;
  const btn = $("deploy");
  btn.textContent = { defend: "DEFEND " + p.name, join: "JOIN THE ATTACK", attack: "ATTACK " + p.name, holding: "GARRISON HOLDING: " + mmss(left) }[a] || "NOTHING TO FIGHT FOR";
  btn.disabled = !a || a === "holding";
  btn.classList.toggle("red", a === "defend");
}
// the contracts on offer: one picked, it pays for the battle if its sector is the town's (or it names none)
function drawOrders() {
  const S = war(), names = [...new Set(W.POINTS.filter(p => W.action(S, p.id) && W.action(S, p.id) !== "holding").map(p => sectorOf(p.sector).name))];
  const os = C.orders(names.length ? names : ["KHARKIV"]), el = $("scOrders");
  if (order && !os.includes(order)) order = null;
  // (the town picked: its own mission, there to take on or leave, above the contracts)
  const can = chosen && W.action(S, chosen.id) && W.action(S, chosen.id) !== "holding" && W.action(S, chosen.id) !== "defend", TK = can && C.KINDS[C.townMission(chosen.id)];
  if (!can) townJob = false;
  // (the story: its operation pinned above everything, on the eastern front, played alone at once)
  const SD = (C.load().story || {}).nightingale, storyH = FRONT_ID === "east" ? `<button class="sco" data-story="1" style="border-color:rgba(214,178,102,.55);background:linear-gradient(90deg,rgba(214,178,102,.16),rgba(214,178,102,.03))"><b style="color:#e2c27a">STORY · OPERATION NIGHTINGALE</b><span>KHERSON · SOLO · ${SD ? (SD === 2 ? "DONE. PLAY IT AGAIN" : "DONE, BUT YOU LOST ONE. PLAY IT AGAIN") : "NEW. START HERE"} ▸</span><em>$6,000</em><p>A drone crew has gone silent behind the line. Find their wreck, find them, and bring them home.</p></button>` : "";
  el.innerHTML = storyH + (can ? `<button class="sco town ${townJob ? "on" : ""}" data-t="1"><b>${TK.name}</b><span>${chosen.name} ONLY · TODAY</span><em>$${TK.pay.toLocaleString("en-US")}</em><p>${TK.text}</p></button>` : "") + os.map(o => `<button class="sco ${order === o ? "on" : ""}" data-o="${o.id}"><b>${C.KINDS[o.kind].name}</b><span>${o.sector || "ANY SECTOR"} · ${"▮".repeat(o.diff)}${"▯".repeat(3 - o.diff)}</span><em>$${o.pay.toLocaleString("en-US")}</em><p>${C.KINDS[o.kind].text}</p><i class="intel ${(o.intel || "").toLowerCase()}">INTEL ${o.intel || "—"}</i></button>`).join("");
  const sb = el.querySelector("[data-story]"); if (sb) sb.onclick = () => { const q = new URLSearchParams({ sector: "kherson", name: "Kherson", war: "solo", kind: "secure", mission: "story", lay: "village", seed: "7", clock: "0.99" }); carry(q); go(q); };
  const tb = el.querySelector("[data-t]"); if (tb) tb.onclick = () => { townJob = !townJob; if (townJob) order = null; drawOrders(); pick(chosen, true); };
  el.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { townJob = false; order = order && order.id === b.dataset.o ? null : os.find(o => o.id === b.dataset.o);
    // (a contract's sector: its town on the line picked with it)
    if (order && order.sector && (!chosen || sectorOf(chosen.sector).name !== order.sector)) { const t = W.POINTS.find(p => sectorOf(p.sector).name === order.sector && W.action(war(), p.id) && W.action(war(), p.id) !== "holding"); if (t) { pick(t); big.select(t.id); big.focus(t.id); return; } }
    drawOrders(); if (chosen) pick(chosen, true); });
}
drawOrders();
// CO-OP in the solo war: host a room (a code for your friends; DEPLOY takes them with you), or join one by its code. In
// the global war co-op is the town's own battle. A guest waits here until the host is in the field, then follows him
let coopCode = null, coopRoom = null;
// (a test server named on the menu's address goes on into the battle)
const carry = q => { const v = new URLSearchParams(location.search).get("pkserver"); if (v) q.set("pkserver", v); if (new URLSearchParams(location.search).has("mute")) q.set("mute", ""); };
const go = q => { location.href = "battle.html?" + q.toString().replace(/mute=(&|$)/, "mute$1"); };
$("coopHost").onclick = () => { coopCode = coopCode ? null : newCode(); $("coopHost").textContent = coopCode ? "STOP HOSTING" : "HOST CO-OP";
  $("coopMsg").innerHTML = coopCode ? `ROOM CODE <b>${coopCode}</b>. GIVE IT TO YOUR SQUAD, THEN DEPLOY` : ""; };
function joinRoom(code, extra = {}, msg = "WAITING FOR THE HOST TO DEPLOY…") {
  if (coopRoom) coopRoom.close();
  const tryIt = () => { $("coopMsg").textContent = msg; toast(msg);
    coopRoom = room(code, "guest").on("hello", j => { coopRoom.close(); coopRoom = null;
        const q = new URLSearchParams({ sector: j.sector, name: j.name, join: code, ...extra }); carry(q); go(q); })
      .on("error", j => { $("coopMsg").textContent = j.why + " · TRYING AGAIN"; })
      .on("close", () => { if (coopRoom) { coopRoom = null; setTimeout(() => { if (!coopRoom) tryIt(); }, 3000); } }); };
  tryIt();
}
// (your callsign: the name over your man in co-op, kept on this machine)
{ const cs = $("callsign"), clean = v => v.toUpperCase().replace(/[^A-Z0-9 _.-]/g, "").trim().slice(0, 14);
  let v = ""; try { v = localStorage.getItem("peacekeeper.callsign") || ""; } catch {}
  if (!v) { v = "SOLDIER " + (100 + Math.floor(Math.random() * 900)); try { localStorage.setItem("peacekeeper.callsign", v); } catch {} }
  const named = () => { try { localStorage.setItem("peacekeeper.callsign.set", "1"); } catch {} };
  if (cs) { cs.value = v; cs.onchange = () => { const n = clean(cs.value) || v; cs.value = n; try { localStorage.setItem("peacekeeper.callsign", n); } catch {} named(); }; }
  // (and in OPTIONS, where anyone looks for it first: the two kept the same, a change in either the war map's co-op box's)
  const oc = $("optCall");
  if (oc && cs) { oc.value = v; oc.onchange = () => { cs.value = oc.value; cs.dispatchEvent(new Event("change")); oc.value = cs.value; };
    cs.addEventListener("change", () => { oc.value = cs.value; }); }
  // (the name up in the corner changed with it, not left as it was until the game's next opened)
  if (cs) cs.addEventListener("change", () => { const pc = document.querySelector("#profile .callsign"); if (pc) pc.textContent = cs.value; });
  // (the first time the game is opened — or by anyone still on the "SOLDIER 123" made up for them — it asks for a
  //  callsign, once the loading screen has gone: the name over your man in co-op, in the lobby and to your friends)
  let asked = false; try { asked = !!localStorage.getItem("peacekeeper.callsign.set") || !/^SOLDIER \d{3}$/.test(v); } catch {}
  if (!asked) soldierReady.then(() => setTimeout(() => {
    const st = document.createElement("style"); st.textContent = `#csAsk { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: rgba(4,5,6,.72); backdrop-filter: blur(6px); }
      #csAsk form { width: min(420px, 88vw); padding: 26px 28px 24px; background: rgba(14,16,18,.96); border: 1px solid rgba(255,255,255,.14); box-shadow: 0 24px 70px rgba(0,0,0,.6); }
      #csAsk h2 { margin: 0 0 6px; font-size: 26px; font-weight: 600; letter-spacing: .12em; } #csAsk p { margin: 0 0 18px; font-size: 12px; line-height: 1.6; letter-spacing: .08em; opacity: .7; }
      #csAsk input { width: 100%; box-sizing: border-box; padding: 11px 12px; font: inherit; font-size: 20px; letter-spacing: .14em; text-transform: uppercase; color: #fff; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.22); outline: none; }
      #csAsk input:focus { border-color: rgba(255,255,255,.6); } #csAsk button { margin-top: 14px; width: 100%; padding: 11px; font: inherit; font-size: 15px; font-weight: 600; letter-spacing: .2em; color: #0b0c0d; background: #e9e6df; border: 0; cursor: pointer; }
      #csAsk button:disabled { opacity: .35; cursor: default; }`;
    const box = document.createElement("div"); box.id = "csAsk";
    box.innerHTML = `<form autocomplete="off"><h2>YOUR CALLSIGN</h2><p>The name over your man in co-op, in the lobby's chat and to your friends. Up to 14 letters and numbers; you can change it later in OPTIONS.</p>
      <input maxlength="14" placeholder="CALLSIGN" spellcheck="false" aria-label="Your callsign"><button type="submit" disabled>THAT'S ME</button></form>`;
    document.body.append(st, box); const f = box.querySelector("form"), inp = box.querySelector("input"), ok = box.querySelector("button");
    inp.oninput = () => { ok.disabled = !clean(inp.value); }; setTimeout(() => inp.focus(), 50);
    f.onsubmit = e => { e.preventDefault(); const n = clean(inp.value); if (!n) return; v = n; try { localStorage.setItem("peacekeeper.callsign", n); } catch {} named();
      if (cs) { cs.value = n; cs.dispatchEvent(new Event("change")); } const pc = document.querySelector("#profile .callsign"); if (pc) pc.textContent = n; box.remove(); st.remove(); };
  }, 600)); }
$("coopJoin").onclick = () => { const code = $("coopCode").value.trim().toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(code)) { $("coopMsg").textContent = "A ROOM CODE IS FIVE LETTERS"; return; } joinRoom(code); };
// DEPLOY: into the battle at the town (battle.html): solo, at once; global, into its room, hosting or joining
async function deployAt(p, m = mode) {
  if (m !== mode) setMode(m);
  const S = war(), a = W.action(S, p.id); if (!a || a === "holding") return;
  const q = new URLSearchParams({ sector: p.sector, name: p.name, point: p.id, war: m, int: W.intensity(S, p.id) });
  if (S.own[p.id] === "ru" && (W.NB[p.id] || []).length && W.NB[p.id].every(n => S.own[n] === "ua")) q.set("cut", "1");
  if (townJob) q.set("mission", C.townMission(p.id));
  if (order && (!order.sector || order.sector === sectorOf(p.sector).name)) q.set("order", order.id);
  carry(q);
  if (m === "solo") { q.set("kind", W.soloDeploy(p.id)); if (coopCode) q.set("host", coopCode); else if (LB.openToFriends() && LB.L.up && LB.L.friends.length) q.set("host", newCode()); return go(q); }
  $("deploy").disabled = true; $("deploy").textContent = "CALLING IT IN…";
  const j = await deployTo(p.id);
  if (!j || j.error) { toast(j && j.error || "THE SERVER CAN'T BE REACHED"); if (j && j.war) fromServer(j.war); redraw(true); return; }
  fromServer(j.war); q.set("kind", j.kind);
  if (j.role === "host") { q.set("host", j.room); return go(q); }
  joinRoom(j.room, { point: p.id, war: "global", kind: j.kind }, `JOINING THE BATTLE AT ${p.name}…`);
}
$("deploy").addEventListener("click", () => chosen && deployAt(chosen));
// the next battle, on the menu's front page: a town of ours they're in (defend it) first, then one of our attacks with
// the most men already in it, then the town of theirs on the line most worth taking. One press and you're on your way
var quickP = null, quickM = null;
// (a new player's first three battles: from the solo war, at the RECRUIT level, whatever war the menu is showing — his
//  first battle isn't a full-strength attack in the dark; after that, the war he's chosen)
const newcomer = () => (C.load().battles || 0) < 3 && C.soloLevelSet() === "auto" && W.solo();
function quick(S = war(), now = clock()) {
  const NEW = newcomer(); if (NEW) { S = NEW; now = Date.now(); } quickM = NEW ? "solo" : mode;
  let best = null, bs = -1;
  for (const p of W.POINTS) { const a = W.action(S, p.id); if (!a || a === "holding") continue; const op = S.ops[p.id];
    const sc = a === "defend" ? 300 - (op ? (op.end - now) / 1e4 : 0) : a === "join" ? 200 + (op && op.players || 0) * 10 : 100 + (W.intensity(S, p.id) || 0);
    if (sc > bs) { bs = sc; best = p; } }
  quickP = best; const el = $("quickGo"); if (!el) return;
  el.disabled = !best; el.classList.toggle("def", !!best && W.action(S, best.id) === "defend");
  if (!best) { $("qgHead").textContent = "NEXT BATTLE"; $("qgName").textContent = "NOTHING TO FIGHT FOR"; $("qgSub").textContent = ""; return; }
  const a = W.action(S, best.id), op = S.ops[best.id], sec = sectorOf(best.sector).name;
  $("qgHead").textContent = NEW ? (n => `YOUR FIRST BATTLES: ${n} EASY ONE${n === 1 ? "" : "S"} LEFT`)(3 - (C.load().battles || 0)) : a === "defend" ? "THEY'RE IN THE TOWN. DEFEND IT" : a === "join" ? "OUR ATTACK'S ALREADY GOING IN" : "NEXT BATTLE";
  $("qgName").textContent = (a === "attack" ? "ATTACK " : a === "defend" ? "DEFEND " : "JOIN IT AT ") + best.name;
  $("qgSub").textContent = [sec !== best.name ? sec + " SECTOR" : "", NEW ? "JUST YOU AND YOUR SQUAD, AND EASIER" : mode === "global" ? (op ? `${op.players || 0}/${op.slots || 4} IN` : "CO-OP") : "SOLO", op ? ((t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`)(Math.max(0, Math.round((op.end - now) / 1000)))) + " LEFT" : ""].filter(Boolean).join(". ");
}
$("quickGo").addEventListener("click", () => { if (!quickP) return;
  // (a newcomer's battle is the solo war's, but the menu stays on the war he chose: not saved as his choice)
  if (quickM === "solo" && mode !== "solo") { const was = mode; mode = "solo"; return void deployAt(quickP).finally(() => { mode = was; }); }
  pick(quickP); $("quickGo").disabled = true; $("qgName").textContent = "CALLING IT IN…"; deployAt(quickP).finally(() => quick()); });
// (the panels below the bar of tabs: its height, as it is on this screen)
{ const fit = () => document.documentElement.style.setProperty("--topH", Math.ceil($("top").getBoundingClientRect().bottom) + "px"); fit(); addEventListener("resize", fit); document.fonts && document.fonts.ready.then(fit);
  // (and whenever the header itself grows: the funds, the level and the name come in after the first measure, and the
  //  panels slid up under the tabs)
  if (window.ResizeObserver) new ResizeObserver(fit).observe($("top")); }

// ---- the calls for reinforcements: a card for each town of ours the enemy is in (both wars), with its time left
const gone = new Set();
function alerts() {
  const box = $("alerts"), list = [];
  for (const [m, S, now] of [["global", GLOBAL, Date.now() + skew], ["solo", W.solo(), Date.now()]]) if (S) for (const id in S.ops) {
    const op = S.ops[id]; if (op.kind !== "assault") continue;
    const k = m + id + op.phase; if (gone.has(k)) continue; list.push({ m, id, op, k, left: op.end - now });
  }
  // (each card made once and kept: only its clock changes, so it doesn't slide in again every second)
  const keep = new Set(list.map(l => l.k));
  for (const c of [...box.children]) if (!keep.has(c.dataset.k)) c.remove();
  for (const { m, id, op, k, left } of list) {
    let c = box.querySelector(`[data-k="${k}"]`);
    if (!c) {
      c = document.createElement("div"); c.className = "al " + op.phase; c.dataset.k = k; c.dataset.t = Date.now();
      c.innerHTML = `<i></i><div><span>${m === "global" ? "GLOBAL WAR" : "SOLO WAR"} · ${op.phase === "hold" ? "UNDER ATTACK" : "REINFORCEMENTS NEEDED"}</span><b>${W.BY[id].name}</b><em></em></div>
        ${op.phase === "open" ? `<button class="go">DEPLOY</button>` : ""}<button class="x" title="Dismiss">×</button>`;
      const go = c.querySelector(".go"); if (go) go.onclick = () => deployAt(W.BY[id], m);
      c.querySelector(".x").onclick = () => { gone.add(k); c.remove(); };
      box.appendChild(c);
    }
    // (a call stays up twenty seconds, not until it's dismissed: the war map's ACTIVE BATTLES keeps it after that)
    if (Date.now() - c.dataset.t > 20000 && !c.matches(":hover")) { gone.add(k); c.remove(); continue; }
    const t = (op.phase === "hold" ? "THE GARRISON IS HOLDING: " : "FALLS IN ") + mmss(Math.max(0, left)), em = c.querySelector("em");
    if (em.textContent !== t) em.textContent = t;
  }
}
setMode(mode);

// ---- loadout: the soldier under the light, a card for each part of his kit with a line to where it's carried
const COVERS = { camo: ["COVERED", null], tan: ["TAN", "#9c8a68"], green: ["RANGER", "#4a5240"], black: ["BLACK", "#1d1f22"], none: ["NONE", "#000"] };
const CALL = { primary: ["handR", [0, 0.05, 0.08]], secondary: ["hips", [-0.17, -0.05, 0.02]], special: ["chest", [0.12, 0.2, -0.24]], equipment: ["chest", [0, 0.05, 0.14]], radio: ["chest", [0.13, 0.22, -0.2]], pack: ["chest", [-0.1, 0.0, -0.28]] };
function money() { $("cash").innerHTML = `<b>$${C.load().money.toLocaleString("en-US")}</b> FUNDS`;
  // (the level beside it: experience into this level, out of what the next needs)
  const xp = C.xpNow(), n = C.level(), a = C.xpFor(n), b = C.xpFor(n + 1), top = n >= C.LEVEL_MAX;
  const xe = document.querySelector("#profile .xp"), xb = document.querySelector("#profile .xpbar i");
  if (xe) xe.innerHTML = top ? `<b>${xp.toLocaleString("en-US")}</b> EXP <span>(LVL. ${n} · MAX)</span>` : `<b>${(xp - a).toLocaleString("en-US")}</b>/${(b - a).toLocaleString("en-US")} EXP <span>(LVL. ${n})</span>`;
  if (xb) xb.style.width = (top ? 100 : Math.max(1, (xp - a) / (b - a) * 100)).toFixed(1) + "%";
  const cs = document.querySelector("#profile .callsign"); if (cs) { let v = ""; try { v = localStorage.getItem("peacekeeper.callsign") || ""; } catch {} cs.textContent = v; } }
function loadoutUI() {
  const P = C.load(), lo = P.loadout, guns = soldierGuns() || {};
  money();
  // the loadouts down the left
  $("loCards").innerHTML = P.loadouts.map((l, i) => `<button class="lo-card ${i === P.cur ? "on" : ""}" data-lo="${i}"><img src="${gunIcon(guns, l.primary, l.pAtt, 240, 80)}" alt=""><b>${l.name}</b><span>${C.WEAPONS[l.primary].name} · ${C.WEAPONS[l.secondary].name}${l.special ? " · " + C.WEAPONS[l.special].name : ""}</span></button>`).join("");
  document.querySelectorAll("[data-lo]").forEach(b => { b.onclick = () => { C.useLoadout(+b.dataset.lo); dressUp(); loadoutUI(); };
    b.ondblclick = () => { const n = prompt("Name this loadout", P.loadouts[+b.dataset.lo].name); if (n) { P.loadouts[+b.dataset.lo].name = n.toUpperCase().slice(0, 18); C.save(); loadoutUI(); } }; });
  const n = P.loadouts.length; $("loBuy").style.display = n >= C.LOADOUT_MAX ? "none" : ""; $("loBuyPrice").textContent = n >= C.LOADOUT_MAX ? "" : `NEW LOADOUT · $${C.LOADOUT_PRICE[n].toLocaleString("en-US")}`;
  // the cards round him
  const card = k => document.querySelector(`.lo-call[data-go="${k}"]`), set = (k, img, b) => { const c = card(k); c.querySelector("img").src = img; c.querySelector("b").textContent = b; };
  set("primary", gunIcon(guns, lo.primary, lo.pAtt, 360, 130), C.WEAPONS[lo.primary].name);
  set("secondary", gunIcon(guns, lo.secondary, lo.sAtt, 220, 130), C.WEAPONS[lo.secondary].name);
  { const k = lo.special || "rpg7"; set("special", gunIcon(guns, k, lo.special ? lo.xAtt || C.defaultAtt(k) : C.defaultAtt(k), 360, 130), lo.special ? C.WEAPONS[k].name : "NONE YET. THE RPG-7 GOES HERE"); card("special").querySelector("img").style.opacity = lo.special ? "" : "0.35"; }
  set("equipment", gearIcon("vest", lo.gear.vest, S.kit.camo), `${C.GEAR.helmet[lo.gear.helmet].name} · ${C.GEAR.vest[lo.gear.vest].name}`);
  set("radio", gearIcon("radio", lo.gear.radio, S.kit.camo), `${lo.orders.length} / ${C.radioSlots(lo)} ORDERS`);
  set("pack", gearIcon("pack", lo.gear.pack, S.kit.camo), `${C.GEAR.pack[lo.gear.pack].name}`);
}
$("loBuy").onclick = () => { if (!C.buyLoadout()) { toast("NOT ENOUGH MONEY FOR ANOTHER LOADOUT"); return; } dressUp(); loadoutUI(); toast("NEW LOADOUT. IT'S A COPY OF THE LAST ONE"); };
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
  if (kind === "primary" || kind === "secondary" || kind === "special") openGunsmith(SCREEN, { guns, slot: kind === "primary" ? "p" : kind === "special" ? "x" : "s", onChange: money, onBack: done });
  else if (kind === "garage") openGarage(SCREEN, { onChange: money, onBack: done });
  else if (kind === "look") openLook(SCREEN, { camo: S.kit.camo, onBack: done });
  else if (kind === "equipment" || kind === "radio") openGear(SCREEN, { page: kind, onChange: () => { money(); dressUp(); }, onBack: done,
    look: { camo: S.kit.camo, helmet: S.kit.helmet, camos: Object.fromEntries(Object.entries(CAMOS).filter(([, c]) => !c.enemy)), covers: COVERS, setCamo: k => { setCamo(k); save(); }, setHelmet: k => { setHelmet(k); save(); } } });
  else openArmoury(SCREEN, { guns, tab: "pack", onChange: money, onClose: done });
}
document.querySelectorAll(".lo-call").forEach(c => c.onclick = () => screen(c.dataset.go));
// (the garage: from the tabs, over everything like the gunsmith)
document.querySelectorAll(".tab[data-go]").forEach(c => c.onclick = () => screen(c.dataset.go));
addEventListener("keydown", e => { if (e.key === "Escape" && SCREEN.classList.contains("on")) { const b = SCREEN.querySelector(".gs-back, [data-close]"); if (b) b.click(); } });

// ---- options
// (the music: in on the first click or key, as browsers want; the two sliders together set how loud)
const musicVol = () => { setMusicVolume(($("optVol").value / 100) * ($("optMus").value / 100) * 1.4); setClickVolume($("optVol").value / 100); };
for (const id of ["optVol", "optMus"]) $(id).addEventListener("input", musicVol);
musicVol();
const firstTouch = () => { startMusic(); removeEventListener("pointerdown", firstTouch); removeEventListener("keydown", firstTouch); };
addEventListener("pointerdown", firstTouch); addEventListener("keydown", firstTouch);
window.__music = { renderMusic };
// (the shadows: kept, and read by the battle too (js/gfx.js))
{ const s = $("optShadows"); try { const v = localStorage.getItem("peacekeeper.shadows"); if (v !== null) { s.value = v; setShadows(+v); } } catch {}
  s.addEventListener("change", e => { setShadows(+e.target.value); try { localStorage.setItem("peacekeeper.shadows", e.target.value); } catch {} }); }
// (the battle's graphics: CINEMATIC bakes how much sky and bounced sun every corner of the village gets, and adds the
//  sun's shafts through the haze; STANDARD is the plain light; PERFORMANCE is the plain light with less drawn, for
//  slower machines (js/gfx.js). Read by the battle as it loads)
{ const g = $("optGfx"); try { const v = localStorage.getItem("peacekeeper.gfx"); g.value = v === "standard" || v === "performance" ? v : "cinematic"; } catch {}
  g.addEventListener("change", () => { try { localStorage.setItem("peacekeeper.gfx", g.value); } catch {} }); }
// (the field of view and the mouse's speed: kept, and read by the battle as it loads; the view's here on the menu too)
{ const f = $("optFov"), m = $("optSens");
  try { const v = +localStorage.getItem("peacekeeper.fov"); if (v >= 60 && v <= 100) { f.value = v; setFov(v); } } catch {}
  try { const v = +localStorage.getItem("peacekeeper.sens"); if (v >= 20 && v <= 300) m.value = v; } catch {}
  f.addEventListener("input", e => { setFov(+e.target.value); try { localStorage.setItem("peacekeeper.fov", e.target.value); } catch {} });
  m.addEventListener("input", e => { try { localStorage.setItem("peacekeeper.sens", e.target.value); } catch {} });
  // (the keys: a row for each, click it and press the new one; Escape leaves it as it was)
  { const box = $("optKeys"), btn = $("optKeysBtn"); let waiting = null;
    const draw = () => { const b = KEYS.load();
      box.innerHTML = KEYS.ACTIONS.map(([d, n]) => `<div class="setting">${n}<button type="button" class="keyBtn" data-k="${d}">${KEYS.label(KEYS.bound(b, d))}</button></div>`).join("")
        + `<div class="keyNote"><span>CLICK ONE, THEN PRESS THE KEY YOU WANT. ESC LEAVES IT.</span><button type="button" class="keyBtn" data-reset>RESET ALL</button></div>`; };
    btn.onclick = () => { box.hidden = !box.hidden; btn.textContent = box.hidden ? "CHANGE ›" : "DONE ‹"; if (!box.hidden) draw(); };
    box.addEventListener("click", e => { const t = e.target.closest("button"); if (!t) return;
      if (t.dataset.reset !== undefined) { KEYS.save({}); waiting = null; draw(); return; }
      if (waiting) waiting.classList.remove("wait"); waiting = t; t.classList.add("wait"); t.textContent = "PRESS A KEY"; });
    addEventListener("keydown", e => { if (!waiting) return; e.preventDefault(); e.stopImmediatePropagation(); const d = waiting.dataset.k; waiting = null;
      if (e.code !== "Escape" && !KEYS.FIXED.has(e.code) && e.code) { const b = KEYS.load(); KEYS.assign(b, d, e.code); KEYS.save(b); }
      draw(); }, true); }
  // (the crosshair's colour, for whatever's behind it: read by the battle)
  { const c = $("optCross"); try { const v = localStorage.getItem("peacekeeper.cross"); if (v && [...c.options].some(o => o.value === v)) c.value = v; } catch {}
    c.addEventListener("change", () => { try { localStorage.setItem("peacekeeper.cross", c.value); } catch {} }); }
  const iv = $("optInv"); try { iv.value = localStorage.getItem("peacekeeper.invert") === "1" ? "1" : "0"; } catch {}
  iv.addEventListener("change", () => { try { localStorage.setItem("peacekeeper.invert", iv.value); } catch {} }); }


function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); }

// ---- an app from before the open beta, with a newer one out that it can't fetch by itself (it waits for an alpha
// code): the beta is open to everyone now, so it's downloaded once more from the game's page. Newer apps update themselves
if (location.protocol === "app:") setTimeout(async () => {
  let st = null; try { st = await (await fetch("/__app/status", { cache: "no-store" })).json(); } catch { return; }
  if (!st || !st.version || !st.needCode) return;
  const box = document.createElement("div"); box.id = "appUpdate";
  box.innerHTML = `<b>PEACEKEEPER IS IN OPEN BETA</b><p>DOWNLOAD THE APP ONE MORE TIME (NO CODE NEEDED). AFTER THAT IT UPDATES ITSELF</p><div><button data-get>GET THE NEW APP</button><button data-x>LATER</button></div>`;
  box.querySelector("[data-get]").onclick = () => window.open("https://deadlydog3000.github.io/deadlydog-productions/peacekeeper.html#play", "_blank");
  box.querySelector("[data-x]").onclick = () => box.remove(); document.body.appendChild(box);
}, 9000);

// ---- the update log: every version, newest first (data/updates.json)
let updLoaded = false;
async function openUpdates() {
  if (updLoaded) return; const box = $("updList");
  try {
    const L = await (await fetch("data/updates.json")).json(); updLoaded = true;
    const esc = t => String(t).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
    box.innerHTML = L.map(u => `<article class="up"><header><b>${esc(u.v)}</b><span>${esc(u.date)}</span></header><h4>${esc(u.title)}</h4><ul>${u.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul></article>`).join("");
  } catch { box.textContent = "THE UPDATE LOG COULDN'T BE READ"; }
}

// ---- FRIENDS: your code, your friends and the lobby's chat (js/lobby.js). A friend in a battle with room in it:
// JOIN takes you into it, as a guest (the same as a room code typed in)
{
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  LB.connect({ where: "menu" });
  const note = t => { $("frNote").textContent = t; clearTimeout(note.t); note.t = setTimeout(() => $("frNote").textContent = "", 5000); };
  const where = f => !f.online ? "OFFLINE" : f.where === "battle" ? (f.room ? `IN BATTLE${f.town ? " · " + f.town : ""} · ${f.free ? f.free + " PLACE" + (f.free > 1 ? "S" : "") + " FREE" : "FULL"}` : `IN A BATTLE${f.town ? " · " + f.town : ""} · CLOSED TO FRIENDS`) : "IN THE MENU";
  function drawFriends() {
    const L = LB.L; $("frCode").textContent = L.me ? L.me.slice(0, 3) + "-" + L.me.slice(3) : "—";
    $("frBadge").textContent = L.asks.length ? L.asks.length : "";
    const asksH = L.asks.map(a => `<div class="frm ask"><i></i><div><b>${esc(a.name)}</b><span>WANTS TO BE FRIENDS (${a.code})</span></div><button class="go" data-acc="${a.code}">ACCEPT</button><button class="go x" data-dec="${a.code}">NO</button></div>`).join("");
    const fs = L.friends.slice().sort((a, b) => (b.online - a.online) || ((b.where === "battle") - (a.where === "battle")) || a.name.localeCompare(b.name));
    const listH = fs.length ? fs.map(f => `<div class="frm ${f.online ? f.where === "battle" ? "bat" : "on" : ""}"><i></i><div><b>${esc(f.name)}</b><span>${where(f)}</span></div>
        ${f.online && f.where === "battle" && f.room && f.free ? `<button class="go" data-join="${f.room}" data-n="${esc(f.name)}">JOIN</button>` : ""}<button class="go" data-give="${f.code}" data-n="${esc(f.name)}" title="Send ${esc(f.name)} money">$</button><button class="go x" data-rm="${f.code}" title="Remove friend">×</button></div>`).join("")
      : `<p class="frEmpty">${L.up ? "No friends yet. Give your friend code to a friend and put theirs in above: once they accept, you'll see when they're on and can join their battles." : "The lobby can't be reached right now. It comes back by itself."}</p>`;
    // (drawn again only when something changed: the buttons stay put under the pointer)
    if (asksH === drawFriends.a && listH === drawFriends.l) return;
    // (not while money is being typed for a friend: that box is in the list, and drawing it again would wipe it)
    if ($("frGive")) { drawFriends.later = true; return; } drawFriends.a = asksH; drawFriends.l = listH;
    $("frAsks").innerHTML = asksH; $("frList").innerHTML = listH;
    $("frAsks").querySelectorAll("[data-acc]").forEach(b => b.onclick = () => LB.accept(b.dataset.acc));
    $("frAsks").querySelectorAll("[data-dec]").forEach(b => b.onclick = () => LB.decline(b.dataset.dec));
    $("frList").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { if (b.dataset.sure) LB.unfriend(b.dataset.rm); else { b.dataset.sure = 1; b.textContent = "REMOVE?"; } });
    $("frList").querySelectorAll("[data-join]").forEach(b => b.onclick = () => { b.disabled = true; b.textContent = "JOINING…"; joinRoom(b.dataset.join, {}, `JOINING ${b.dataset.n}…`); });
    $("frList").querySelectorAll("[data-give]").forEach(b => b.onclick = () => giveTo(b));
  }
  function drawChat(j) {
    const log = $("chLog"), L = LB.L, down = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
    const line = c => `<p class="${c.c === L.me ? "mine" : ""}"><b>${esc(c.n)}</b>${esc(c.m)}</p>`;
    if (j && j.line) log.insertAdjacentHTML("beforeend", line(j.line)); else log.innerHTML = L.chat.length ? L.chat.map(line).join("") : `<p class="sys">NOBODY'S SAID ANYTHING YET. SAY HELLO</p>`;
    while (log.children.length > 80) log.firstChild.remove();
    if (down || !j || !j.line) log.scrollTop = log.scrollHeight;
    $("chOnline").textContent = L.online ? `● ${L.online} ON` : "";
  }
  // money to a friend: how much, typed under his name; taken off your funds once the server has it for him
  const GOT = "peacekeeper.gifts.got", gotIds = () => { try { return JSON.parse(localStorage.getItem(GOT) || "[]"); } catch { return []; } };
  const usd = n => "$" + Math.round(n).toLocaleString("en-US");
  let giving = null;
  const shut = box => { box.remove(); if (drawFriends.later) { drawFriends.later = false; drawFriends(); } };
  function giveTo(b) {
    const row = b.closest(".frm"), old = $("frGive"); if (old) { shut(old); if (old.dataset.code === b.dataset.give) return; }
    const have = C.load().money, box = document.createElement("form"); box.id = "frGive"; box.className = "frGive"; box.dataset.code = b.dataset.give; box.autocomplete = "off";
    box.innerHTML = `<span>SEND ${esc(b.dataset.n)} MONEY. YOU'VE GOT ${usd(have)}</span><div><input inputmode="numeric" placeholder="AMOUNT" maxlength="9"><button class="go" type="submit">SEND</button><button class="go x" type="button">CANCEL</button></div>`;
    row.after(box); const inp = box.querySelector("input"); inp.focus();
    inp.addEventListener("keydown", e => e.stopPropagation());
    inp.addEventListener("input", () => { const v = inp.value.replace(/[^0-9]/g, ""); inp.value = v ? (+v).toLocaleString("en-US") : ""; });
    box.querySelector(".x").onclick = () => shut(box);
    box.onsubmit = e => { e.preventDefault(); const a = +inp.value.replace(/[^0-9]/g, "");
      if (!a) return note("HOW MUCH?"); if (a > C.load().money) return note(`YOU HAVE ${usd(C.load().money)}`); if (a > 1e6) return note("A MILLION AT A TIME AT MOST");
      giving = { ref: Math.random().toString(36).slice(2, 10), a, n: b.dataset.n };
      if (!LB.give(b.dataset.give, a, giving.ref)) { giving = null; return note("THE LOBBY CAN'T BE REACHED"); }
      box.querySelector("[type=submit]").disabled = true; box.querySelector("[type=submit]").textContent = "SENDING…"; };
  }
  LB.on("gave", j => { if (!giving || j.ref !== giving.ref) return; const g = giving; giving = null; const box = $("frGive");
    if (!j.ok) { note(j.why || "NOT SENT"); if (box) { const s = box.querySelector("[type=submit]"); s.disabled = false; s.textContent = "SEND"; } return; }
    const p = C.load(); p.money = Math.max(0, p.money - g.a); C.save(); money(); if (box) shut(box); note(`SENT ${usd(g.a)} TO ${j.to || g.n}`); });
  // money sent to you: added to your funds once (each gift has its id, kept here so a second window doesn't add it again),
  // and the server told it's had
  LB.on("gifts", j => { const had = gotIds(), now = [], ids = [];
    for (const g of j.list || []) { if (!g || typeof g.i !== "string") continue; ids.push(g.i); if (had.includes(g.i)) continue; const a = Math.floor(+g.a); if (!(a > 0 && a <= 1e6)) continue; had.push(g.i); now.push(g); }
    if (now.length) { try { localStorage.setItem(GOT, JSON.stringify(had.slice(-200))); } catch {} const p = C.load(); for (const g of now) p.money += Math.floor(g.a); C.save(); money();
      const total = now.reduce((t, g) => t + Math.floor(g.a), 0), who = [...new Set(now.map(g => String(g.n || "A FRIEND").slice(0, 14)))];
      note(`${who.join(", ")} SENT YOU ${usd(total)}`); }
    if (ids.length) LB.got(ids); });
  LB.on("friends", drawFriends); LB.on("chat", drawChat); LB.on("down", drawFriends); LB.on("note", j => note(j.why));
  const send = () => { const v = $("chIn").value.trim(); if (!v) return; if (!LB.say(v)) return note("THE LOBBY CAN'T BE REACHED"); $("chIn").value = ""; };
  $("chSend").onclick = send; $("chIn").addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") send(); });
  const add = () => { const v = $("frIn").value.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (v.length !== 6) return note("A FRIEND CODE IS SIX LETTERS AND NUMBERS"); if (!LB.addFriend(v)) return note("THE LOBBY CAN'T BE REACHED"); $("frIn").value = ""; };
  $("frSend").onclick = add; $("frIn").addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") add(); });
  drawFriends(); drawChat();
  // (the callsign changed: the lobby told)
  const cs = $("callsign"); if (cs) cs.addEventListener("change", () => LB.setStatus({ where: "menu" }));
  micOption();
  // (the solo war's beginner levels: campaign.js soloLevel)
  const os = $("optSolo"); if (os) { os.value = C.soloLevelSet(); os.onchange = () => { try { localStorage.setItem("peacekeeper.soloLevel", os.value); } catch {} const b = C.soloLevel(); toast(b ? `SOLO BATTLES: ${b.name} LEVEL` : "SOLO BATTLES: NORMAL"); }; }
  const oo = $("optOpen"); if (oo) { oo.value = LB.openToFriends() ? "1" : "0"; oo.onchange = () => { try { localStorage.setItem("peacekeeper.openBattles", oo.value); } catch {} }; }
}

// the microphone for co-op voice: any of the machine's inputs, by name, kept for the battles (voice.js asks for it);
// the names come once the game has been let use one, so the first look asks. Chosen, it's listened to for a few
// seconds, its level on the bar, to show it's the one that hears you
function micOption() {
  const sel = $("optMic"), bar = $("micLvl") && $("micLvl").firstElementChild; if (!sel || !navigator.mediaDevices) return;
  let saved = ""; try { saved = localStorage.getItem("peacekeeper.mic") || ""; } catch {}
  let asked = false, test = null;
  const fill = async () => {
    let list = []; try { list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications"); } catch {}
    const cur = sel.value || saved; sel.innerHTML = "";
    const o0 = document.createElement("option"); o0.value = ""; o0.textContent = "SYSTEM DEFAULT"; sel.appendChild(o0);
    list.forEach((d, i) => { const o = document.createElement("option"); o.value = d.deviceId; o.textContent = (d.label || "MICROPHONE " + (i + 1)).toUpperCase(); sel.appendChild(o); });
    sel.value = list.some(d => d.deviceId === cur) ? cur : "";
    return list;
  };
  const unlock = async () => { if (asked) return; asked = true;
    const list = await fill(); if (list.length && list.every(d => d.label)) return;
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); } catch {}
    await fill(); };
  const listen = async () => {
    if (test) { test.stop(); test = null; }
    let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: sel.value ? { deviceId: { exact: sel.value } } : true }); } catch { if (bar) bar.style.width = "0"; return; }
    const ac = new AudioContext(), an = ac.createAnalyser(); ac.resume().catch(() => {}); an.fftSize = 1024; ac.createMediaStreamSource(st).connect(an);
    const buf = new Float32Array(an.fftSize), end = performance.now() + 6000; let live = true;
    test = { stop() { live = false; st.getTracks().forEach(t => t.stop()); ac.close().catch(() => {}); if (bar) bar.style.width = "0"; } };
    const me = test;
    const tick = () => { if (!live) return; if (performance.now() > end) { if (test === me) test = null; me.stop(); return; }
      an.getFloatTimeDomainData(buf); let q = 0; for (const x of buf) q += x * x; const db = 10 * Math.log10(q / buf.length + 1e-12);
      if (bar) bar.style.width = Math.max(0, Math.min(100, (db + 60) * 2)) + "%"; requestAnimationFrame(tick); };
    tick();
  };
  fill();
  sel.addEventListener("pointerdown", unlock); sel.addEventListener("focus", unlock);
  sel.onchange = () => { try { localStorage.setItem("peacekeeper.mic", sel.value); } catch {} listen(); };
  if (navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", () => fill());
}
