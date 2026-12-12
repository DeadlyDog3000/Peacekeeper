// PEACEKEEPER — the game's line to its server (server/pkserver.cjs): the shared war, the count of who's in the theatre,
// the co-op rooms. Every call fails quietly: off the network the game is the same game, the map as it was last seen.
const Q = new URLSearchParams(location.search);
export const SERVER = Q.get("pkserver") || "https://45-76-245-44.sslip.io";
// (a random id for this install, only so a player in two tabs is counted once; nothing else is sent with it)
const ID_KEY = "peacekeeper.id";
export const myId = (() => { let id = null; try { id = localStorage.getItem(ID_KEY); } catch {} if (!id || !/^[a-z0-9]{8,32}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(""); try { localStorage.setItem(ID_KEY, id); } catch {} } return id; })();
const WAR_KEY = "peacekeeper.war";
export const lastWar = () => { try { return JSON.parse(localStorage.getItem(WAR_KEY) || "null"); } catch { return null; } };
// (test runs never count, never move the war — unless they're pointed at a test server on this machine)
export const testing = /[?&](god|noai|threat|nonet)/.test(location.search) && !/^http:\/\/127\.0\.0\.1/.test(SERVER);

async function call(path, body, ms = 4000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(SERVER + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ac.signal } : { signal: ac.signal });
    if (!r.ok && r.status !== 429) return null; const j = await r.json(); if (j && j.points) try { localStorage.setItem(WAR_KEY, JSON.stringify(j)); } catch {} return j; }
  catch { return null; } finally { clearTimeout(t); }
}
export const getWar = () => testing ? Promise.resolve(lastWar()) : call("/pk/war");
export const beat = () => testing ? Promise.resolve(null) : call("/pk/beat", { id: myId });
export const postResult = (point, won) => testing ? Promise.resolve(null) : call("/pk/result", { id: myId, point, won });
// into the battle at a town of the global war: its room, and whether this player hosts it or joins it
export async function deployTo(point) {
  if (testing) return { error: "TEST RUNS DON'T FIGHT IN THE GLOBAL WAR" };
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 5000);
  try { const r = await fetch(SERVER + "/pk/deploy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: myId, point }), signal: ac.signal });
    const j = await r.json(); if (j.war) try { localStorage.setItem(WAR_KEY, JSON.stringify(j.war)); } catch {} return j; }
  catch { return { error: "THE SERVER CAN'T BE REACHED" }; } finally { clearTimeout(t); }
}
// a beat now and every minute while this page is open
// (every fifteen seconds: the war's clocks run in minutes)
export function keepBeating(onWar) { const go = () => beat().then(w => w && onWar && onWar(w)); go(); return setInterval(go, 15e3); }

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
