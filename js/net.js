// PEACEKEEPER — the game's line to its server (server/pkserver.cjs): the shared war, the count of who's in the theatre,
// the co-op rooms. Every call fails quietly: off the network the game is the same game, the map as it was last seen.
const Q = new URLSearchParams(location.search);
export const SERVER = Q.get("pkserver") || "https://45-76-245-44.sslip.io";
// (a random id for this install, only so a player in two tabs is counted once; nothing else is sent with it)
const ID_KEY = "peacekeeper.id";
export const myId = (() => { let id = null; try { id = localStorage.getItem(ID_KEY); } catch {} if (!id || !/^[a-z0-9]{8,32}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(""); try { localStorage.setItem(ID_KEY, id); } catch {} } return id; })();
import { FRONT_ID } from "./nation.js";
// (each front's war on the server, the eastern front's when no front is named)
const FQ = FRONT_ID === "east" ? "" : "?front=" + FRONT_ID;
const WAR_KEY = FRONT_ID === "east" ? "peacekeeper.war" : "peacekeeper.war." + FRONT_ID;
export const lastWar = () => { try { return JSON.parse(localStorage.getItem(WAR_KEY) || "null"); } catch { return null; } };
// (test runs never count, never move the war — unless they're pointed at a test server on this machine)
export const testing = /[?&](god|noai|threat|nonet)/.test(location.search) && !/^http:\/\/127\.0\.0\.1/.test(SERVER);

// (the first apps, before 0.3.5, block every line to the server from inside: no update to the game can open it again, only
// the new app. When that happens, say so, and where to get it)
export let STALE = false;
const NEW_APP = "https://deadlydog3000.github.io/deadlydog-productions/peacekeeper.html#play";
addEventListener("securitypolicyviolation", e => {
  const host = new URL(SERVER).host;
  if (STALE || !/^connect-src/.test(e.effectiveDirective || e.violatedDirective || "") || !String(e.blockedURI || "").includes(host)) return;
  STALE = true;
  const b = document.createElement("div"); b.id = "staleApp";
  b.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9999;background:#2a0d08;border:1px solid #ff5b3a;color:#ffd9cf;font:600 12px/1.5 'Oswald',sans-serif;letter-spacing:.08em;padding:10px 14px;display:flex;gap:14px;align-items:center;max-width:90vw";
  b.innerHTML = "<span>THIS PEACEKEEPER APP IS FROM BEFORE THE APP COULD UPDATE ITSELF, AND IT CAN'T REACH THE WAR SERVER. DOWNLOAD IT ONCE MORE — FROM THEN ON IT UPDATES ITSELF.</span>";
  const go = document.createElement("button"); go.textContent = "GET THE NEW APP"; go.style.cssText = "background:#ff5b3a;color:#140604;border:0;font:inherit;padding:6px 10px;cursor:pointer";
  go.onclick = () => window.open(NEW_APP, "_blank"); b.appendChild(go); document.body.appendChild(b);
});
// (when the server last answered: the global map says so when it's showing an old copy)
export const LIVE = { at: Date.now() };
async function call(path, body, ms = 4000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms); LIVE.status = 0;
  try { const r = await fetch(SERVER + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ac.signal } : { signal: ac.signal });
    LIVE.at = Date.now(); LIVE.status = r.status; LIVE.ok = true; if (!r.ok && r.status !== 429) return null; const j = await r.json(); if (j && j.points) try { localStorage.setItem(WAR_KEY, JSON.stringify(j)); } catch {} return j; }
  catch { LIVE.ok = false; return null; } finally { clearTimeout(t); }
}
export const getWar = () => testing ? Promise.resolve(lastWar()) : call("/pk/war" + FQ);
// (with where it's from, the menu or a battle, the kind of computer and the game's version: for the play counts, kept
// only as sums)
const PLAT = location.protocol === "app:" ? (/Mac/.test(navigator.userAgent) ? "mac" : /Windows/.test(navigator.userAgent) ? "windows" : "linux") : "browser";
let VER = null; const ver = () => VER || (VER = fetch(new URL("../data/updates.json", import.meta.url)).then(r => r.json()).then(L => L[0].v).catch(() => null));
// (time played is only the seconds really played: the game's window in front and this tab showing, and the player at it
// — a key, the mouse or a touch in the last minute. Left open behind another tab or window, or walked away from, it isn't
// counted. Each beat takes the seconds since the last one that got through)
const ACT = { s: 0, at: Date.now() }, IDLE = 60e3;
// (the studio's own browser, marked by its admin page, says so: its play isn't counted)
const OWN = (() => { try { return localStorage.getItem("dd-admin") === "1" ? 1 : 0; } catch { return 0; } })();
for (const e of ["keydown", "mousedown", "mousemove", "wheel", "pointerdown", "touchstart"]) addEventListener(e, () => { ACT.at = Date.now(); }, { passive: true, capture: true });
export const playingNow = () => document.visibilityState === "visible" && document.hasFocus() && Date.now() - ACT.at < IDLE;
setInterval(() => { if (playingNow()) ACT.s++; }, 1000);
export const beat = (where = "menu") => { if (testing) return Promise.resolve(null); const act = ACT.s; ACT.s = 0;
    return ver().then(v => call("/pk/beat", { id: myId, front: FRONT_ID, where, plat: PLAT, v, act, own: OWN })).then(j => { if (!j) ACT.s += act; return j; }); };
// (a battle's end that didn't reach the server — the network down as it ended — is kept and sent again, so a town won is
// never lost on the way; kept for an hour at most, the life of a battle)
const OWED = "peacekeeper.owed";
export async function postResult(point, won) {
  if (testing) return null;
  const j = await call("/pk/result", { id: myId, point, won, front: FRONT_ID }, 8000);
  if (!LIVE.status || LIVE.status === 429) try { localStorage.setItem(OWED, JSON.stringify({ point, won, at: Date.now(), front: FRONT_ID })); } catch {}
  return j;
}
export async function payDebts() {
  let o = null; try { o = JSON.parse(localStorage.getItem(OWED) || "null"); } catch {}
  if (!o || testing) return; if (Date.now() - o.at > 3600e3) { try { localStorage.removeItem(OWED); } catch {} return; }
  const j = await call("/pk/result", { id: myId, point: o.point, won: o.won, front: o.front || "east" }, 8000); if (LIVE.status && LIVE.status !== 429) try { localStorage.removeItem(OWED); } catch {}
}
// into the battle at a town of the global war: its room, and whether this player hosts it or joins it
export async function deployTo(point) {
  if (testing) return { error: "TEST RUNS DON'T FIGHT IN THE GLOBAL WAR" };
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 5000);
  try { const r = await fetch(SERVER + "/pk/deploy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: myId, point, front: FRONT_ID }), signal: ac.signal });
    const j = await r.json(); if (j.war) try { localStorage.setItem(WAR_KEY, JSON.stringify(j.war)); } catch {} return j; }
  catch { return { error: STALE ? "THIS APP IS TOO OLD — DOWNLOAD THE NEW ONE" : "THE SERVER CAN'T BE REACHED" }; } finally { clearTimeout(t); }
}
// a beat now and every minute while this page is open
// (every fifteen seconds: the war's clocks run in minutes)
// (a battle says it's there too, every half minute, so time in battles is counted; it doesn't need the war back)
export function battleBeating() { const go = () => beat("battle"); go(); return setInterval(go, 30e3); }
export function keepBeating(onWar) { const go = () => payDebts().then(() => beat("menu")).then(w => w && onWar && onWar(w)); go(); return setInterval(go, 15e3); }

// ---- co-op: a room on the server. The host's battle is the real one; it sends, the guests listen and send back their
// own man. on(type, fn) for messages; send(obj) to the other side (the host may give `to` for one guest)
export function room(code, role) {
  const url = SERVER.replace(/^http/, "ws") + `/pk/coop?room=${encodeURIComponent(code)}&role=${role}`;
  const ws = new WebSocket(url), H = {}, R = { open: false, ws, on(t, fn) { H[t] = fn; return R; }, send(o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }, close() { try { ws.close(); } catch {} } };
  ws.onopen = () => { R.open = true; H.open && H.open(); };
  ws.onmessage = e => { let j; try { j = JSON.parse(e.data); } catch { return; } (H[j.t] || H.any || (() => {}))(j); };
  ws.onclose = () => { R.open = false; H.close && H.close(); };
  return R;
}
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
