// PEACEKEEPER — the game's server: the war everyone fights in, and the rooms co-op squads meet in.
//
//   Every war call takes the front it's for (?front=yemen, or front in the body): each front has its own war, the
//   eastern front's when none is named (the games from before the other fronts had one)
//   GET  /pk/war            the war town by town: who holds each (points), the battles under way there (ops: an
//                           enemy assault holding out or calling for help, or an attack of ours), the server's clock,
//                           how many are in the theatre, which war this is and how the last ended
//   POST /pk/beat           {id, where, plat, v}: a player in the menu or a battle says it's there (a random id made by
//                           the game, forgotten two minutes after the last beat; counted in stats.json, scrambled);
//                           answers with the war
//   POST /pk/deploy         {id, point}: into the battle at a town: defending it (an assault past its garrison's two
//                           minutes), or attacking it (theirs, beside ours: the town goes gray until the battle ends).
//                           Everyone who deploys to the same town fights the same battle: the answer is its co-op
//                           room and whether you host it or join it
//   POST /pk/result         {id, point, won}: a battle's end (its host's): an assault beaten off holds the town, an
//                           attack won takes it (one a minute from each address)
//   WS   /pk/coop?room=CODE&role=host|guest
//                           a co-op room: the host's battle is the real one; what the host sends goes to every guest,
//                           what a guest sends goes to the host (marked with which guest). Four in a room at most.
//   WS   /pk/lobby?id=ID     the lobby: everyone in the menu or a battle. Its chat (the last forty lines, kept in memory
//                           only), and friends: each player has a friend code (made from his id, so it never shows the
//                           id itself); a request sent by code, accepted on the other side, makes two friends. A friend
//                           in a battle with room for more shows JOIN, and only friends are told his room.
//                           Money sent to a friend ({t:"give", code, a}) is kept for him (friends.json, g) till his
//                           game has it: sent to him when he's in, taken off when his game says it has it ({t:"got"}).
//
// The enemy attacks by itself, now and then: one assault at a time, twelve to twenty-five quiet minutes after the last ends; its garrison holds
// out for two minutes, then calls for reinforcements for four. Won there, it holds; lost, or no one came, it's theirs.
// Each front's war stands still at night there (ten in the evening to six in the morning, its own time) and while no one is in
// its theatre: every clock in it (the battles' and the next assault's) held where it was, and moved on by the time lost when it
// goes again. A battle can still be fought and won while it's still.
// The rules are js/war.js's (the game's solo war runs on them too); the towns are data/points.json.
//
// What it keeps: who holds each town and the battles under way (war.json beside it). The beat ids live in memory for
// two minutes, the addresses for the minute between results. stats.json: the play counts for the studio's panel (below,
// "the numbers"): each install only by a salted one-way scramble of its id, with its days, time played, platform, version.
//   GET  /pk/stats          those numbers, summed: with the panel's key only (Authorization: Bearer KEY)
// friends.json: for each friend code, the callsign last used with it, its friends' codes and the requests waiting
// for it, and the day it was last seen (a code not seen for a year, with no friends, is forgotten). The chat isn't kept.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
// (the caller's address, for the rate limit: behind Caddy on this machine, the last X-Forwarded-For — Caddy's own entry)
const ipOf = req => { const a = req.socket.remoteAddress || "x"; if (/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(a)) { const f = String(req.headers["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean); if (f.length) return f[f.length - 1]; } return a; };
const PORT = +process.env.PK_PORT || 47820;
// (PK_FAST: a test server's clocks run this many times faster)
const F = Math.max(1, +process.env.PK_FAST || 1), HOLD = 2 * 60e3 / F, R = { open: 4 * 60e3 / F, push: 30 * 60e3 / F, fight: 20 * 60e3 / F, every: [12 / F, 25 / F], most: 1 };
// the fronts, each with its towns (beside this file on the server, or the game's own copy), its war file, and its scale
// (js/nation.js FRONTS: lat, near; js/war.js neighbours)
const FRONT_DEFS = {
  east: { points: "points.json", file: "war.json", lat: 48, near: 0.62, close: true, tz: "Europe/Kyiv" },
  yemen: { points: "points-yemen.json", file: "war-yemen.json", lat: 15, near: 1.0, close: false, tz: "Asia/Aden" },
};
function makeFront(key, def) {
  const PFILE = [path.join(__dirname, def.points), path.join(__dirname, "..", "data", def.points)].find(f => fs.existsSync(f));
  if (!PFILE) return null;
  const POINTS = JSON.parse(fs.readFileSync(PFILE, "utf8")).map(([id, name, lon, lat, side, sector]) => ({ id, name, at: [lon, lat], start: side, sector }));
  const BY = Object.fromEntries(POINTS.map(p => [p.id, p]));
  const d = (a, b) => Math.hypot((a.at[0] - b.at[0]) * Math.cos(def.lat * Math.PI / 180), a.at[1] - b.at[1]);
  // (as js/war.js: the eastern front's towns join those within reach; the newer fronts' also their three nearest, both ways)
  let NB;
  if (def.close) NB = Object.fromEntries(POINTS.map(a => [a.id, POINTS.filter(b => b !== a && d(a, b) < def.near).map(b => b.id)]));
  else { const N = Object.fromEntries(POINTS.map(a => [a.id, new Set(POINTS.filter(b => b !== a && d(a, b) < def.near).map(b => b.id))]));
    for (const a of POINTS) for (const b of POINTS.filter(b => b !== a).sort((x, y) => d(a, x) - d(a, y)).slice(0, 3)) { N[a.id].add(b.id); N[b.id].add(a.id); }
    NB = Object.fromEntries(POINTS.map(a => [a.id, [...N[a.id]]])); }
  // (the side that loses: down to eight towns on the eastern front, to two in five of its first towns on the others)
  const loseAt = key === "east" ? 8 : Math.max(2, Math.round(POINTS.filter(p => p.start === "ua").length * 0.4));
  const FILE = path.join(__dirname, def.file);
  const fresh = now => ({ own: Object.fromEntries(POINTS.map(p => [p.id, p.start])), ops: {}, next: now + R.every[0] * 60e3 });
  const Fr = { key, POINTS, BY, NB, FILE, loseAt, fresh, dirty: true, tz: def.tz };
  Fr.WAR = { ...fresh(Date.now()), war: 1, history: [], battles: 0, won: 0, since: Date.now() };
  try { const w = JSON.parse(fs.readFileSync(FILE, "utf8")); if (w && w.own) Fr.WAR = { ...Fr.WAR, ...w, own: { ...Fr.WAR.own, ...w.own }, ops: w.ops || {} }; else if (w) Fr.WAR = { ...Fr.WAR, war: w.war || 1, history: w.history || [] }; } catch {}
  return Fr;
}
const FRONTS = Object.fromEntries(Object.entries(FRONT_DEFS).map(([k, d]) => [k, makeFront(k, d)]).filter(([, f]) => f));
const frontOf = k => FRONTS[k || "east"] || null;
const save = Fr => { if (!Fr.dirty) return; Fr.dirty = false; fs.writeFile(Fr.FILE + ".tmp", JSON.stringify(Fr.WAR), e => { if (!e) fs.rename(Fr.FILE + ".tmp", Fr.FILE, () => {}); }); };
const saveAll = () => { for (const k in FRONTS) save(FRONTS[k]); };
setInterval(saveAll, 15000);
// (a quiet spell after each assault ends, before the next)
const quiet = (Fr, now) => { Fr.WAR.next = Math.max(Fr.WAR.next, now + (R.every[0] * 60 + crypto.randomInt(Math.max(1, Math.round((R.every[1] - R.every[0]) * 60)))) * 1000); };
const onLine = (Fr, id) => Fr.NB[id].some(n => Fr.WAR.own[n] !== Fr.WAR.own[id]);
// a side has won: they're down to three towns, or we are down to the front's last few; written down, and the next war begins
function checkWon(Fr, now) {
  const WAR = Fr.WAR, ua = Fr.POINTS.filter(p => WAR.own[p.id] === "ua").length, ru = Fr.POINTS.length - ua;
  const winner = ru <= 3 ? "ukraine" : ua <= Fr.loseAt ? "russia" : null; if (!winner) return;
  WAR.history.unshift({ war: WAR.war, winner, ended: now, battles: WAR.battles }); WAR.history.length = Math.min(WAR.history.length, 10);
  Object.assign(WAR, Fr.fresh(now), { war: WAR.war + 1, battles: 0, won: 0, since: now }); Fr.dirty = true;
}
// time passing, every five seconds, on every front: garrisons that held two minutes call for help; calls no one answered
// lost; the next assault when it's due (on the town of ours with most of their ground round it, more or less)
// (the hour at the front, its own time; PK_HOUR pins it for a test)
const hourAt = tz => { if (process.env.PK_HOUR !== undefined) return +process.env.PK_HOUR; try { return +new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()) % 24; } catch { return 12; } };
// (why a front's war is standing still, if it is: night there, or no one in its theatre)
const stillWhy = Fr => { const h = hourAt(Fr.tz); return h >= 22 || h < 6 ? "night" : online(Fr.key) === 0 ? "empty" : null; };
function stillOrGo(Fr, now) {
  const WAR = Fr.WAR, why = stillWhy(Fr);
  if (why) { if (!WAR.pausedAt) { WAR.pausedAt = now; Fr.dirty = true; } if (WAR.paused !== why) { WAR.paused = why; Fr.dirty = true; } return true; }
  if (WAR.pausedAt) { const lost = Math.max(0, now - WAR.pausedAt); for (const id in WAR.ops) WAR.ops[id].end += lost; WAR.next += lost; WAR.pausedAt = 0; WAR.paused = null; Fr.dirty = true; }
  return false;
}
function tick() {
  const now = Date.now();
  for (const k in FRONTS) { const Fr = FRONTS[k], WAR = Fr.WAR;
    if (stillOrGo(Fr, now)) continue;
    for (const id in WAR.ops) { const op = WAR.ops[id];
      if (op.phase === "hold" && now >= op.end) { op.phase = "open"; op.end = now + R.open; Fr.dirty = true; }
      else if (op.phase === "open" && now >= op.end) { if (op.kind === "assault") { WAR.own[id] = "ru"; quiet(Fr, now); } delete WAR.ops[id]; Fr.dirty = true; } }
    if (now >= WAR.next && Object.values(WAR.ops).filter(o => o.kind === "assault").length < R.most) {
      const ours = Fr.POINTS.filter(p => WAR.own[p.id] === "ua" && !WAR.ops[p.id] && onLine(Fr, p.id));
      if (ours.length) { const w = ours.map(p => Fr.NB[p.id].filter(n => WAR.own[n] === "ru").length); let r = crypto.randomInt(Math.max(1, w.reduce((a, b) => a + b, 0))), i = 0;
        while (i < w.length - 1 && (r -= w[i]) >= 0) i++;
        WAR.ops[ours[i].id] = { kind: "assault", phase: "hold", end: now + HOLD }; }
      WAR.next = now + (R.every[0] * 60 + crypto.randomInt(Math.max(1, Math.round((R.every[1] - R.every[0]) * 60)))) * 1000; Fr.dirty = true;
    }
    checkWon(Fr, now); }
}
setInterval(tick, 5000); setImmediate(tick);
// (who's in each theatre: a beat says which front it's from, the eastern front's if it doesn't say)
const BEATS = new Map(), RESULTS = new Map();
const online = key => { const now = Date.now(); let n = 0; for (const [k, b] of BEATS) { if (now - b.t > 120e3) { BEATS.delete(k); continue; } if (b.f === key) n++; } return n; };
setInterval(() => { const now = Date.now(); for (const [k, t] of RESULTS) if (now - t > 60e3) RESULTS.delete(k); }, 30e3);
// (the old map's sector holds, for a game from before the towns: each sector's share of its towns that are ours)
const sectors = Fr => { const o = {}; for (const p of Fr.POINTS) { const s = o[p.sector] || (o[p.sector] = [0, 0]); s[1]++; if (Fr.WAR.own[p.id] === "ua") s[0]++; } return Object.fromEntries(Object.entries(o).map(([k, [a, n]]) => [k, Math.round(a / n * 100)])); };
// (who is in a town's battle: the men in each of its rooms, a host still loading in counted; and how many places, four a room)
function crowd(op) {
  let n = 0, slots = 0; const now = Date.now();
  for (const c of op.rooms || (op.room ? [op.room] : [])) { const r = ROOMS.get(c);
    if (r && r.host && r.host.open) { n += 1 + r.guests.filter(g => g && g.open).length; slots += 4; }
    else if (c === op.room && op.claim && now - op.claim < 30e3) { n += 1 + (op.waiting || 0); slots += 4; } }
  return { players: n, slots };
}
// the newest game there is, from the GitHub release the apps update from: looked at every ten minutes, and sent with
// the war, so a game that's older (an app left open for days never looks for itself) says so on its menu
let LATEST = null;
const lookLatest = () => fetch("https://github.com/DeadlyDog3000/Peacekeeper/releases/latest/download/update.json", { cache: "no-store", signal: AbortSignal.timeout(15000) })
  .then(r => r.ok ? r.json() : null).then(m => { if (m && /^\d+\.\d+\.\d+$/.test(m.version || "")) LATEST = m.version; }).catch(() => {});
lookLatest(); setInterval(lookLatest, 10 * 60e3).unref();
const war = Fr => { const WAR = Fr.WAR; return { front: Fr.key, points: WAR.own, ops: Object.fromEntries(Object.entries(WAR.ops).map(([k, o]) => [k, { kind: o.kind, phase: o.phase, end: o.end, ...crowd(o) }])), now: Date.now(),
  paused: WAR.pausedAt ? WAR.paused : null, pausedAt: WAR.pausedAt || 0,
  online: online(Fr.key), battles: WAR.battles, won: WAR.won, war: WAR.war, history: WAR.history.slice(0, 5), sectors: sectors(Fr), attacks: {}, open: {}, latest: LATEST }; };
const code5 = () => Array.from(crypto.randomBytes(5), b => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

function body(req, max = 4096) { return new Promise((res, rej) => { let n = 0, out = ""; req.on("data", d => { n += d.length; if (n > max) { rej(new Error("too big")); req.destroy(); } else out += d; }); req.on("end", () => { try { res(JSON.parse(out || "{}")); } catch (e) { rej(e); } }); }); }
function send(res, code, obj) { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); }
const ID = /^[a-z0-9]{8,32}$/;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), p = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204, {});
  try {
    if (p === "/pk/stats" && req.method === "GET") { const k = statsKey(), a = Buffer.from(String(req.headers.authorization || "").replace(/^Bearer /, "")), e = Buffer.from(k);
      return k.length >= 24 && a.length === e.length && crypto.timingSafeEqual(a, e) ? send(res, 200, stats()) : send(res, 403, { error: "no" }); }
    if (p === "/pk/war" && req.method === "GET") { const Fr = frontOf(url.searchParams.get("front")); return Fr ? send(res, 200, war(Fr)) : send(res, 404, { error: "no such front" }); }
    const b = req.method === "POST" ? await body(req) : {}, Fr = frontOf(typeof b.front === "string" ? b.front : null);
    if (!Fr) return send(res, 404, { error: "no such front" });
    const WAR = Fr.WAR, BY = Fr.BY;
    if (p === "/pk/beat" && req.method === "POST") { if (ID.test(b.id || "")) { BEATS.set(b.id, { t: Date.now(), f: Fr.key }); played(b.id, b.where, b.plat, b.v, b.act, b.own); } return send(res, 200, war(Fr)); }
    if (p === "/pk/deploy" && req.method === "POST") {
      const id = b.point, now = Date.now();
      if (!BY[id] || !ID.test(b.id || "")) return send(res, 400, { error: "bad deploy" });
      let op = WAR.ops[id];
      if (op && op.kind === "assault" && op.phase === "hold") return send(res, 409, { error: "THE GARRISON IS STILL HOLDING", war: war(Fr) });
      if (!op) {
        if (WAR.own[id] !== "ru" || !onLine(Fr, id)) return send(res, 409, { error: "NOTHING TO FIGHT FOR THERE", war: war(Fr) });
        op = WAR.ops[id] = { kind: "push", phase: "open", end: now + R.push };
      } else op.end = Math.max(op.end, now + R.fight);
      // (one battle at the town: its room, hosted by the first in; the next three join him; a fifth starts another)
      const rm = op.room && ROOMS.get(op.room), hosted = rm && rm.host && rm.host.open, claimed = op.room && op.claim && now - op.claim < 30e3;
      let role = "host";
      if (hosted || claimed) { const n = hosted ? rm.guests.filter(g => g && g.open).length + (op.waiting || 0) : (op.waiting || 0);
        if (n < 3) { role = "guest"; op.waiting = (op.waiting || 0) + 1; setTimeout(() => { if (op.waiting) op.waiting--; }, 20e3); } }
      if (role === "host") { op.room = code5(); op.claim = now; op.waiting = 0; op.rooms = [...(op.rooms || []).filter(c => ROOMS.has(c)), op.room].slice(-12); }
      Fr.dirty = true;
      return send(res, 200, { room: op.room, role, kind: op.kind === "assault" ? "defend" : "secure", war: war(Fr) });
    }
    if (p === "/pk/result" && req.method === "POST") {
      const ip = ipOf(req), id = b.point;
      if (typeof b.won !== "boolean") return send(res, 400, { error: "bad result" });
      // (a game from before the towns sends a sector: counted, and nothing more)
      if (!BY[id]) { WAR.battles++; if (b.won) WAR.won++; Fr.dirty = true; return send(res, 200, war(Fr)); }
      const op = WAR.ops[id]; if (!op) return send(res, 409, war(Fr));
      if (RESULTS.has(ip)) return send(res, 429, war(Fr));
      RESULTS.set(ip, Date.now());
      if (op.kind === "assault") { if (!b.won) WAR.own[id] = "ru"; quiet(Fr, Date.now()); } else if (b.won) WAR.own[id] = "ua";
      delete WAR.ops[id];
      WAR.battles++; if (b.won) WAR.won++; Fr.dirty = true; checkWon(Fr, Date.now());
      return send(res, 200, war(Fr));
    }
    send(res, 404, { error: "not here" });
  } catch (e) { send(res, 400, { error: "bad request" }); }
});

// ---------------------------------------------------------------------------------------------------- co-op rooms
const ROOMS = new Map();   // code -> { host, guests: [sock|null ×3] }
const CODE = /^[A-Z0-9]{5}$/;
server.on("upgrade", (req, socket) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/pk/lobby") return lobby(req, socket, url);
  if (url.pathname !== "/pk/coop") return socket.destroy();
  const code = (url.searchParams.get("room") || "").toUpperCase(), role = url.searchParams.get("role");
  if (!CODE.test(code) || (role !== "host" && role !== "guest")) return socket.destroy();
  const ws = upgrade(req, socket); if (!ws) return;
  let room = ROOMS.get(code);
  if (role === "host") {
    if (room && room.host && room.host.open) { ws.send({ t: "error", why: "THAT ROOM IS TAKEN" }); return ws.close(); }
    room = { host: ws, guests: [null, null, null] }; ROOMS.set(code, room);
    ws.send({ t: "room", code });
    ws.onmessage = m => { if (m.length > 60000) return; const j = safe(m); if (!j) return;
      // (to one guest, or to them all)
      if (typeof j.to === "number") { const g = room.guests[j.to]; if (g && g.open) g.send(m); } else for (const g of room.guests) if (g && g.open) g.send(m); };
    ws.onclose = () => { for (const g of room.guests) if (g && g.open) { g.send({ t: "end", why: "THE HOST HAS LEFT" }); g.close(); } if (ROOMS.get(code) === room) ROOMS.delete(code); };
  } else {
    if (!room || !room.host || !room.host.open) { ws.send({ t: "error", why: "NO ROOM WITH THAT CODE" }); return ws.close(); }
    const i = room.guests.findIndex(g => !g || !g.open); if (i < 0) { ws.send({ t: "error", why: "THE ROOM IS FULL" }); return ws.close(); }
    room.guests[i] = ws; ws.send({ t: "joined", you: i }); room.host.send({ t: "join", from: i });
    ws.onmessage = m => { if (m.length > 20000) return; const j = safe(m); if (!j) return; j.from = i; room.host.send(j); };
    ws.onclose = () => { if (room.host.open) room.host.send({ t: "leave", from: i }); room.guests[i] = null; };
  }
});
// ---------------------------------------------------------------------------------------------------- the lobby
// friends.json: { code: { n: callsign, f: [codes], q: [codes asking], d: day last seen, g: [money sent him, not yet had:
//   { i: its id, f: the friend's code, n: his callsign, a: how much, at }] } }
const SFILE = path.join(__dirname, "friends.json");
let SOC = {}; try { SOC = JSON.parse(fs.readFileSync(SFILE, "utf8")) || {}; } catch {}
let sdirty = false;
const ssave = () => { if (!sdirty) return; sdirty = false; fs.writeFile(SFILE + ".tmp", JSON.stringify(SOC), e => { if (!e) fs.rename(SFILE + ".tmp", SFILE, () => {}); }); };
setInterval(ssave, 10000);
const today = () => Math.floor(Date.now() / 864e5);
// (forgotten: a code not seen for a year that has no friends)
setInterval(() => { const d = today(); for (const c in SOC) { const r = SOC[c]; if (d - (r.d || 0) > 365 && !(r.f || []).length) { delete SOC[c]; sdirty = true; } } }, 6 * 3600e3);
const FCODE = /^[A-Z2-9]{6}$/;
const fcode = id => { const h = crypto.createHash("sha256").update("peacekeeper-friend:" + id).digest(); return Array.from(h.subarray(0, 6), b => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join(""); };
const rec = c => SOC[c] || (SOC[c] = { n: "SOLDIER", f: [], q: [], d: today() });
const cleanName = v => String(v || "").toUpperCase().replace(/[^A-Z0-9 _.-]/g, "").trim().slice(0, 14) || "SOLDIER";
const cleanMsg = v => String(v || "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 140);
const LOBBY = new Map();     // code -> Set of sockets (a player in two windows counts once)
const CHAT = [];             // the last forty lines: { n, m, at }
const LOBIP = new Map();     // address -> sockets open (eight at most)
function roomInfo(code) { const r = code && ROOMS.get(code); if (!r || !r.host || !r.host.open) return null; return { room: code, free: r.guests.filter(g => !g || !g.open).length }; }
// what a player's friends see of him: online, where, and his battle's room if there's a place in it
function statusOf(c) { const ss = LOBBY.get(c); if (!ss || !ss.size) return { online: false };
  let best = null; for (const s of ss) { const st = s.st || {}; if (!best || (st.where === "battle" && best.where !== "battle")) best = st; }
  const o = { online: true, where: best.where || "menu" };
  if (best.where === "battle") { const ri = roomInfo(best.room); if (ri) { o.room = ri.room; o.free = ri.free; } o.point = best.point || ""; o.town = best.town || ""; }
  return o; }
function friendsOf(c) { const r = rec(c);
  return { t: "friends", me: c, name: r.n, list: r.f.map(f => ({ code: f, name: (SOC[f] || {}).n || "SOLDIER", ...statusOf(f) })), asks: r.q.map(f => ({ code: f, name: (SOC[f] || {}).n || "SOLDIER" })) }; }
const tell = (c, o) => { for (const s of LOBBY.get(c) || []) s.send(o); };
// (money waiting for him: sent while he's in, again each time he comes in, till his game says it has it)
const gifts = c => { const g = (SOC[c] || {}).g; if (g && g.length) tell(c, { t: "gifts", list: g }); };
const GIVE_MAX = 1000000;
const tellFriends = c => { tell(c, friendsOf(c)); for (const f of rec(c).f) if (LOBBY.has(f)) tell(f, friendsOf(f)); };
const countOnline = () => { let n = 0; for (const ss of LOBBY.values()) if (ss.size) n++; return n; };
// (every so often, the rooms filling and emptying: friends' JOIN buttons kept true)
setInterval(() => { for (const c of LOBBY.keys()) tell(c, friendsOf(c)); }, 8000);
function lobby(req, socket, url) {
  const id = url.searchParams.get("id") || "", ip = ipOf(req);
  if (!ID.test(id) || (LOBIP.get(ip) || 0) >= 8) return socket.destroy();
  const ws = upgrade(req, socket); if (!ws) return;
  LOBIP.set(ip, (LOBIP.get(ip) || 0) + 1);
  const c = fcode(id), r = rec(c); r.d = today(); sdirty = true;
  if (!LOBBY.has(c)) LOBBY.set(c, new Set()); LOBBY.get(c).add(ws);
  ws.st = { where: "menu" }; let lastSay = 0, lastAsk = 0, said = 0;
  ws.send({ t: "chat", list: CHAT.slice(-40), online: countOnline() }); tellFriends(c); gifts(c); let lastGive = 0;
  ws.onmessage = m => { if (m.length > 2000) return; const j = safe(m); if (!j) return; const now = Date.now();
    if (j.t === "hi") { const n = cleanName(j.n); if (n !== r.n) { r.n = n; sdirty = true; }
      ws.st = { where: j.where === "battle" ? "battle" : "menu", room: CODE.test(String(j.room || "")) ? j.room : null, point: String(j.point || "").slice(0, 24), town: cleanName(j.town).slice(0, 24) };
      tellFriends(c); return; }
    if (j.t === "say") { const msg = cleanMsg(j.m); if (!msg) return;
      // (a line a second and a half at most, and twenty a minute)
      if (now - lastSay < 1500) return ws.send({ t: "note", why: "SLOW DOWN" }); if (now - lastSay > 60e3) said = 0; if (++said > 20) return ws.send({ t: "note", why: "SLOW DOWN" });
      lastSay = now; const line = { n: r.n, m: msg, at: now, c }; CHAT.push(line); if (CHAT.length > 40) CHAT.shift();
      for (const ss of LOBBY.values()) for (const s of ss) s.send({ t: "chat", line }); return; }
    if (j.t === "got") { const ids = Array.isArray(j.ids) ? j.ids.map(String).slice(0, 50) : []; if (r.g && r.g.length) { const n = r.g.length; r.g = r.g.filter(x => !ids.includes(x.i)); if (r.g.length !== n) sdirty = true; if (!r.g.length) delete r.g; } return; }
    const o = String(j.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!FCODE.test(o)) return ws.send({ t: "note", why: "A FRIEND CODE IS SIX LETTERS AND NUMBERS" });
    // (money to a friend: friends only, a whole number of dollars, a million at most, one send every three seconds; kept
    //  for him till his game has it, twenty waiting at most. The sender's game takes it off his funds when told "gave")
    if (j.t === "give") { const a = Number(j.a), ref = String(j.ref || "").slice(0, 16), no = why => ws.send({ t: "gave", ok: false, ref, why });
      if (!Number.isInteger(a) || a < 1 || a > GIVE_MAX) return no("BETWEEN $1 AND $1,000,000");
      if (!r.f.includes(o) || !SOC[o]) return no("ONLY TO A FRIEND");
      if (now - lastGive < 3000) return no("SLOW DOWN"); const t = SOC[o]; if ((t.g || []).length >= 20) return no(t.n + " HAS TOO MUCH WAITING · TRY LATER");
      lastGive = now; (t.g || (t.g = [])).push({ i: crypto.randomBytes(8).toString("hex"), f: c, n: r.n, a, at: now }); sdirty = true;
      ws.send({ t: "gave", ok: true, ref, a, to: t.n }); gifts(o); return; }
    if (j.t === "add") { if (o === c) return ws.send({ t: "note", why: "THAT'S YOUR OWN CODE" });
      if (now - lastAsk < 3000) return ws.send({ t: "note", why: "SLOW DOWN" }); lastAsk = now;
      if (!SOC[o]) return ws.send({ t: "note", why: "NO ONE HAS THAT CODE YET" });
      const t = SOC[o]; if (t.f.includes(c)) return ws.send({ t: "note", why: "ALREADY FRIENDS" });
      // (he'd asked you already: that's a yes both ways)
      if (r.q.includes(o)) { r.q = r.q.filter(x => x !== o); if (!r.f.includes(o)) r.f.push(o); if (!t.f.includes(c)) t.f.push(c); sdirty = true; tellFriends(c); tellFriends(o); return; }
      if (!t.q.includes(c)) { t.q.push(c); if (t.q.length > 50) t.q.shift(); sdirty = true; }
      ws.send({ t: "note", why: "REQUEST SENT TO " + t.n }); tell(o, friendsOf(o)); return; }
    if (j.t === "accept") { if (!r.q.includes(o) || !SOC[o]) return; r.q = r.q.filter(x => x !== o); if (!r.f.includes(o)) r.f.push(o); if (!SOC[o].f.includes(c)) SOC[o].f.push(c); r.f = r.f.slice(-200); sdirty = true; tellFriends(c); tellFriends(o); return; }
    if (j.t === "decline") { r.q = r.q.filter(x => x !== o); sdirty = true; tell(c, friendsOf(c)); return; }
    if (j.t === "remove") { r.f = r.f.filter(x => x !== o); if (SOC[o]) SOC[o].f = SOC[o].f.filter(x => x !== c); sdirty = true; tellFriends(c); tell(o, friendsOf(o)); return; }
  };
  ws.onclose = () => { const ss = LOBBY.get(c); if (ss) { ss.delete(ws); if (!ss.size) LOBBY.delete(c); } LOBIP.set(ip, Math.max(0, (LOBIP.get(ip) || 1) - 1)); if (!LOBIP.get(ip)) LOBIP.delete(ip); tellFriends(c); };
}
const safe = m => { try { const j = JSON.parse(m); return j && typeof j === "object" ? j : null; } catch { return null; } };

// ---------------------------------------------------------------------------------------------------- a small WebSocket (RFC 6455)
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
class Sock {
  constructor(socket) {
    this.s = socket; this.parts = []; this.have = 0; this.need = 2; this.buf = Buffer.alloc(0); this.open = true; this.max = 64 * 1024; this.onmessage = null; this.onclose = null;
    socket.setNoDelay(true);
    socket.on("data", d => { this.parts.push(d); this.have += d.length; if (this.have > this.max + 16) return this.close(); if (this.have < this.need) return;
      this.buf = this.parts.length === 1 ? this.parts[0] : Buffer.concat(this.parts); this.parts = [];
      try { this.parse(); } catch (e) { return this.close(); }
      if (this.buf.length) this.parts = [this.buf]; this.have = this.buf.length; });
    socket.on("close", () => this.gone()); socket.on("error", () => this.gone());
  }
  gone() { if (!this.open) return; this.open = false; if (this.onclose) this.onclose(); }
  parse() {
    for (;;) {
      const b = this.buf; if (b.length < 2) { this.need = 2; return; }
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80; let len = b[1] & 0x7f, o = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) throw new Error("too big");
      if (len > this.max || !fin && op !== 0 && op !== 1) throw new Error("no fragments");
      const mo = o; if (masked) o += 4; if (b.length < o + len) { this.need = o + len; return; } this.need = 2;
      let data = b.subarray(o, o + len); if (masked) { const m = b.subarray(mo, mo + 4); data = Buffer.from(data); for (let i = 0; i < data.length; i++) data[i] ^= m[i & 3]; }
      this.buf = b.subarray(o + len);
      if (op === 8) { this.raw(0x88, Buffer.alloc(0)); this.s.end(); this.gone(); return; }
      if (op === 9) { this.raw(0x8a, data); continue; }
      if (op === 1 && fin && this.onmessage) { try { this.onmessage(data.toString("utf8")); } catch (e) { console.error(e); } }
    }
  }
  raw(head, data) { if (!this.open) return; const n = data.length, h = n < 126 ? Buffer.from([head, n]) : Buffer.from([head, 126, n >> 8, n & 255]); try { this.s.write(Buffer.concat([h, data])); } catch {} }
  send(obj) { const d = Buffer.from(typeof obj === "string" ? obj : JSON.stringify(obj)); if (d.length < 65536) this.raw(0x81, d); }
  close() { try { this.raw(0x88, Buffer.alloc(0)); this.s.end(); } catch {} this.gone(); }
}
function upgrade(req, socket) {
  const key = req.headers["sec-websocket-key"]; if (!key) { socket.destroy(); return null; }
  const acc = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
  return new Sock(socket);
}

// ---------------------------------------------------------------------------------------------------- the numbers
// Counts for the studio's own admin panel, and nothing else: how many play, how long and on what. Each install is kept
// under a one-way scramble of its random id (salted, so the stored value can't be matched to the id, the friend code or
// anything a player sees): the first and last day it played, its total time, and the platform and version it last
// played on. Each day keeps only sums: players, new players, time played (in battles and in all), sessions and battles.
// GET /pk/stats answers only with the panel's key (PK_STATS_KEY, or stats.key beside this file) and only with sums.
const TFILE = path.join(__dirname, "stats.json"), STZ = "America/Chicago";
let ST = { since: null, salt: crypto.randomBytes(16).toString("hex"), p: {}, d: {}, m: {} };
try { ST = { ...ST, ...JSON.parse(fs.readFileSync(TFILE, "utf8")) }; } catch {}
let tdirty = true;
const tsave = () => { if (!tdirty) return; tdirty = false; fs.writeFile(TFILE + ".tmp", JSON.stringify(ST), e => { if (!e) fs.rename(TFILE + ".tmp", TFILE, () => {}); }); };
setInterval(tsave, 60e3);
const dayOf = t => new Intl.DateTimeFormat("en-CA", { timeZone: STZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
const SESS = new Map();   // (in memory: an install's last beat and where it was, so time is counted between beats)
const PLATS = ["mac", "windows", "linux", "browser"], cleanV = v => /^\d{1,3}\.\d{1,3}\.\d{1,4}$/.test(String(v || "")) ? v : null;
function played(id, where, plat, v, act, own) {
  const now = Date.now(), d = dayOf(now), m = d.slice(0, 7), h = crypto.createHash("sha256").update(ST.salt + id).digest("hex").slice(0, 20);
  // (the studio's own copies aren't players: kept by their scrambled number in ST.own, marked by hand or by a browser the
  //  admin page has marked as the studio's, and never counted)
  const OWN = ST.own || (ST.own = []);
  if (own === 1 && !OWN.includes(h)) { OWN.push(h); tdirty = true; }
  if (OWN.includes(h)) return;
  const D = ST.d[d] || (ST.d[d] = { n: 0, new: 0, s: 0, bs: 0, ses: 0, b: 0 }), M = ST.m[m] || (ST.m[m] = { n: 0, new: 0, s: 0 });
  const S = SESS.get(h), gap = S ? (now - S.t) / 1000 : Infinity;
  // (the time: the seconds the game says were really played since its last beat — in front, the player at it — no more than
  //  the time since the beat before plus a little, and five minutes at most; games before 0.3.94 send none, the gap counts)
  const sent = act !== undefined && act !== null, n = +act, add = !sent ? (gap <= 75 ? gap : 0) : Number.isFinite(n) ? Math.max(0, Math.min(n, S ? gap + 2 : 30, 300)) : 0;
  // (a player, new, or one of the day's and the month's, only once he's really played: the game in front and him at it. A
  //  game left open behind something else, or on the title and walked away from, isn't a player)
  let P = ST.p[h];
  //  (a beat with nothing played keeps a sitting going, but doesn't start one: that waits for real play)
  if (sent && !(add > 0)) { SESS.set(h, { t: now, w: where === "battle" ? "battle" : "menu", u: !S || gap > 75 || S.u ? 1 : 0 }); return; }
  if (!ST.since) ST.since = d;
  if (!P) { P = ST.p[h] = { f: d, l: null, lm: null, s: 0 }; D.new++; M.new++; }
  if (!sent || add > 0) { if (P.l !== d) { P.l = d; D.n++; } if (P.lm !== m) { P.lm = m; M.n++; } }
  if (PLATS.includes(plat)) P.pl = plat; const cv = cleanV(v); if (cv) P.v = cv;
  if (add > 0) { D.s += add; M.s += add; P.s += add; if (where === "battle" && S && S.w === "battle") D.bs += add; }
  // (a sitting, and a battle, counted with its first real play: one that began unplayed starts when he starts)
  const fresh = gap > 75 || !!(S && S.u);
  if (fresh) D.ses++;
  if (where === "battle" && (!S || S.w !== "battle" || fresh)) D.b++;
  SESS.set(h, { t: now, w: where === "battle" ? "battle" : "menu" }); tdirty = true;
}
setInterval(() => { const now = Date.now(); for (const [k, s] of SESS) if (now - s.t > 120e3) SESS.delete(k); }, 60e3);
const statsKey = () => process.env.PK_STATS_KEY || (() => { try { return fs.readFileSync(path.join(__dirname, "stats.key"), "utf8").trim(); } catch { return ""; } })();
function stats() {
  const now = Date.now(), d0 = dayOf(now), ago = n => dayOf(now - n * 864e5), wk = ago(6), mo = ago(29);
  let total = 0, a7 = 0, a30 = 0, secs = 0; const plat = {}, ver = {}, back = { once: 0, twoDays: 0, week: 0 };
  for (const h in ST.p) { const P = ST.p[h]; total++; secs += P.s;
    if (P.l >= wk) a7++;
    if (P.l >= mo) { a30++; plat[P.pl || "unknown"] = (plat[P.pl || "unknown"] || 0) + 1; ver[P.v || "unknown"] = (ver[P.v || "unknown"] || 0) + 1; }
    // (came back: played on a later day than the first; the share of players who did, of those who started over a week ago)
    if (P.f <= ago(7)) { back.once++; if (P.l > P.f) back.twoDays++; if (P.l >= dayOf(Date.parse(P.f + "T12:00:00Z") + 7 * 864e5)) back.week++; } }
  const days = Object.keys(ST.d).sort().slice(-120).map(d => ({ d, ...ST.d[d], s: Math.round(ST.d[d].s), bs: Math.round(ST.d[d].bs) }));
  const months = Object.keys(ST.m).sort().map(m => ({ m, ...ST.m[m], s: Math.round(ST.m[m].s) }));
  return { at: now, since: ST.since, today: d0, total, a1: (ST.d[d0] || {}).n || 0, a7, a30, secs: Math.round(secs), plat, ver, back, days, months };
}

server.listen(PORT, "127.0.0.1", () => console.log(`peacekeeper server on ${PORT}`));
process.on("SIGTERM", () => { for (const k in FRONTS) FRONTS[k].dirty = true; saveAll(); sdirty = true; ssave(); tdirty = true; tsave(); setTimeout(() => process.exit(0), 300); });
