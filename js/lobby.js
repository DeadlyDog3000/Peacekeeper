// PEACEKEEPER — the lobby (server/pkserver.cjs /pk/lobby): its chat, your friends and where they are. One connection
// from the menu or a battle; it says where you are (in the menu, or in a battle and its co-op room, so a friend can
// join you), and the server answers with your friend code, your friends and the chat. Fails quietly off the network,
// and comes back by itself.
import { SERVER, myId, testing } from "./net.js";

const H = {}; let ws = null, status = { where: "menu" }, retry = 2000, closed = false;
export const L = { me: null, name: "", friends: [], asks: [], chat: [], online: 0, up: false };
export const on = (t, fn) => { (H[t] || (H[t] = [])).push(fn); };
const emit = (t, j) => { for (const f of H[t] || []) try { f(j); } catch (e) { console.error(e); } };
const callsign = () => { try { return localStorage.getItem("peacekeeper.callsign") || "SOLDIER"; } catch { return "SOLDIER"; } };
const send = o => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; };
export function connect(st) {
  if (st) status = st; if (testing && !/[?&]pkserver=/.test(location.search)) return;
  closed = false; if (ws && ws.readyState <= 1) return hi();
  try { ws = new WebSocket(SERVER.replace(/^http/, "ws") + "/pk/lobby?id=" + encodeURIComponent(myId)); } catch { return; }
  ws.onopen = () => { retry = 2000; L.up = true; hi(); emit("up"); };
  ws.onmessage = e => { let j; try { j = JSON.parse(e.data); } catch { return; }
    if (j.t === "chat") { if (j.list) { L.chat = j.list; L.online = j.online || L.online; } if (j.line) { L.chat.push(j.line); if (L.chat.length > 60) L.chat.shift(); } emit("chat", j); }
    else if (j.t === "friends") { L.me = j.me; L.name = j.name; L.friends = j.list || []; L.asks = j.asks || []; emit("friends", j); }
    else if (j.t === "note") emit("note", j);
    else if (j.t === "gifts") emit("gifts", j);
    else if (j.t === "gave") emit("gave", j); };
  ws.onclose = () => { L.up = false; emit("down"); if (!closed) setTimeout(() => connect(), retry = Math.min(30000, retry * 1.6)); };
}
function hi() { send({ t: "hi", n: callsign(), ...status }); }
export const setStatus = st => { status = st; hi(); };
export const say = m => send({ t: "say", m });
export const addFriend = code => send({ t: "add", code });
export const accept = code => send({ t: "accept", code });
export const decline = code => send({ t: "decline", code });
export const unfriend = code => send({ t: "remove", code });
// (money to a friend, and word that the money sent to you has come)
export const give = (code, a, ref) => send({ t: "give", code, a, ref });
export const got = ids => send({ t: "got", ids });
export const disconnect = () => { closed = true; try { ws && ws.close(); } catch {} };
// (whether a battle you start may be joined by your friends: on unless turned off in the options)
export const openToFriends = () => { try { return localStorage.getItem("peacekeeper.openBattles") !== "0"; } catch { return true; } };
