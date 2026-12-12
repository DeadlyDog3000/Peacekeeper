// PEACEKEEPER — the game's server: the war everyone fights in, and the rooms co-op squads meet in.
//
//   GET  /pk/war            the war town by town: who holds each (points), the battles under way there (ops: an
//                           enemy assault holding out or calling for help, or an attack of ours), the server's clock,
//                           how many are in the theatre, which war this is and how the last ended
//   POST /pk/beat           {id}: a player in the menu or a battle says it's there (a random id made by the game,
//                           forgotten two minutes after the last beat); answers with the war
//   POST /pk/deploy         {id, point}: into the battle at a town: defending it (an assault past its garrison's two
//                           minutes), or attacking it (theirs, beside ours: the town goes gray until the battle ends).
//                           Everyone who deploys to the same town fights the same battle: the answer is its co-op
//                           room and whether you host it or join it
//   POST /pk/result         {id, point, won}: a battle's end (its host's): an assault beaten off holds the town, an
//                           attack won takes it (one a minute from each address)
//   WS   /pk/coop?room=CODE&role=host|guest
//                           a co-op room: the host's battle is the real one; what the host sends goes to every guest,
//                           what a guest sends goes to the host (marked with which guest). Four in a room at most.
//
// The enemy attacks by itself, now and then: one assault at a time, twenty to forty quiet minutes after the last ends; its garrison holds
// out for two minutes, then calls for reinforcements for twelve. Won there, it holds; lost, or no one came, it's theirs.
// The rules are js/war.js's (the game's solo war runs on them too); the towns are data/points.json.
//
// What it keeps: who holds each town and the battles under way (war.json beside it). Nothing about anyone: the beat
// ids live in memory for two minutes, the addresses for the minute between results.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
// (the caller's address, for the rate limit: behind Caddy on this machine, the last X-Forwarded-For — Caddy's own entry)
const ipOf = req => { const a = req.socket.remoteAddress || "x"; if (/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(a)) { const f = String(req.headers["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean); if (f.length) return f[f.length - 1]; } return a; };
const PORT = +process.env.PK_PORT || 47820, FILE = path.join(__dirname, "war.json");

// the towns: beside this file on the server, or the game's own copy
const PFILE = [path.join(__dirname, "points.json"), path.join(__dirname, "..", "data", "points.json")].find(f => fs.existsSync(f));
const POINTS = JSON.parse(fs.readFileSync(PFILE, "utf8")).map(([id, name, lon, lat, side, sector]) => ({ id, name, at: [lon, lat], start: side, sector }));
const BY = Object.fromEntries(POINTS.map(p => [p.id, p]));
const NB = Object.fromEntries(POINTS.map(a => [a.id, POINTS.filter(b => b !== a && Math.hypot((a.at[0] - b.at[0]) * Math.cos(48 * Math.PI / 180), a.at[1] - b.at[1]) < 0.62).map(b => b.id)]));
// (PK_FAST: a test server's clocks run this many times faster)
const F = Math.max(1, +process.env.PK_FAST || 1), HOLD = 2 * 60e3 / F, R = { open: 12 * 60e3 / F, push: 30 * 60e3 / F, fight: 20 * 60e3 / F, every: [20 / F, 40 / F], most: 1 };
// (a quiet spell after each assault ends, before the next)
const quiet = now => { WAR.next = Math.max(WAR.next, now + (R.every[0] * 60 + crypto.randomInt(Math.max(1, Math.round((R.every[1] - R.every[0]) * 60)))) * 1000); };
const onLine = id => NB[id].some(n => WAR.own[n] !== WAR.own[id]);
const fresh = now => ({ own: Object.fromEntries(POINTS.map(p => [p.id, p.start])), ops: {}, next: now + R.every[0] * 60e3 });
let WAR = { ...fresh(Date.now()), war: 1, history: [], battles: 0, won: 0, since: Date.now() };
try { const w = JSON.parse(fs.readFileSync(FILE, "utf8")); if (w && w.own) WAR = { ...WAR, ...w, own: { ...WAR.own, ...w.own }, ops: w.ops || {} }; else if (w) WAR = { ...WAR, war: w.war || 1, history: w.history || [] }; } catch {}
let dirty = true;
const save = () => { if (!dirty) return; dirty = false; fs.writeFile(FILE + ".tmp", JSON.stringify(WAR), e => { if (!e) fs.rename(FILE + ".tmp", FILE, () => {}); }); };
setInterval(save, 15000);
// a side has won: they're down to three towns, or we are down to eight; written down, and the next war begins
function checkWon(now) {
  const ua = POINTS.filter(p => WAR.own[p.id] === "ua").length, ru = POINTS.length - ua;
  const winner = ru <= 3 ? "ukraine" : ua <= 8 ? "russia" : null; if (!winner) return;
  WAR.history.unshift({ war: WAR.war, winner, ended: now, battles: WAR.battles }); WAR.history.length = Math.min(WAR.history.length, 10);
  Object.assign(WAR, fresh(now), { war: WAR.war + 1, battles: 0, won: 0, since: now }); dirty = true;
}
// time passing, every five seconds: garrisons that held two minutes call for help; calls no one answered lost; the next
// assault when it's due (on the town of ours with most of their ground round it, more or less)
function tick() {
  const now = Date.now();
  for (const id in WAR.ops) { const op = WAR.ops[id];
    if (op.phase === "hold" && now >= op.end) { op.phase = "open"; op.end = now + R.open; dirty = true; }
    else if (op.phase === "open" && now >= op.end) { if (op.kind === "assault") { WAR.own[id] = "ru"; quiet(now); } delete WAR.ops[id]; dirty = true; } }
  if (now >= WAR.next && Object.values(WAR.ops).filter(o => o.kind === "assault").length < R.most) {
    {
      const ours = POINTS.filter(p => WAR.own[p.id] === "ua" && !WAR.ops[p.id] && onLine(p.id));
      if (ours.length) { const w = ours.map(p => NB[p.id].filter(n => WAR.own[n] === "ru").length); let r = crypto.randomInt(w.reduce((a, b) => a + b, 0)), i = 0;
        while (i < w.length - 1 && (r -= w[i]) >= 0) i++;
        WAR.ops[ours[i].id] = { kind: "assault", phase: "hold", end: now + HOLD }; }
    }
    WAR.next = now + (R.every[0] * 60 + crypto.randomInt(Math.max(1, Math.round((R.every[1] - R.every[0]) * 60)))) * 1000; dirty = true;
  }
  checkWon(now);
}
setInterval(tick, 5000); tick();
const BEATS = new Map(), RESULTS = new Map();
const online = () => { const now = Date.now(); for (const [k, t] of BEATS) if (now - t > 120e3) BEATS.delete(k); return BEATS.size; };
setInterval(() => { const now = Date.now(); for (const [k, t] of RESULTS) if (now - t > 60e3) RESULTS.delete(k); }, 30e3);
// (the old map's sector holds, for a game from before the towns: each sector's share of its towns that are ours)
const sectors = () => { const o = {}; for (const p of POINTS) { const s = o[p.sector] || (o[p.sector] = [0, 0]); s[1]++; if (WAR.own[p.id] === "ua") s[0]++; } return Object.fromEntries(Object.entries(o).map(([k, [a, n]]) => [k, Math.round(a / n * 100)])); };
// (who is in a town's battle: the men in each of its rooms, a host still loading in counted; and how many places, four a room)
function crowd(op) {
  let n = 0, slots = 0; const now = Date.now();
  for (const c of op.rooms || (op.room ? [op.room] : [])) { const r = ROOMS.get(c);
    if (r && r.host && r.host.open) { n += 1 + r.guests.filter(g => g && g.open).length; slots += 4; }
    else if (c === op.room && op.claim && now - op.claim < 30e3) { n += 1 + (op.waiting || 0); slots += 4; } }
  return { players: n, slots };
}
const war = () => ({ points: WAR.own, ops: Object.fromEntries(Object.entries(WAR.ops).map(([k, o]) => [k, { kind: o.kind, phase: o.phase, end: o.end, ...crowd(o) }])), now: Date.now(),
  online: online(), battles: WAR.battles, won: WAR.won, war: WAR.war, history: WAR.history.slice(0, 5), sectors: sectors(), attacks: {}, open: {} });
const code5 = () => Array.from(crypto.randomBytes(5), b => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

function body(req, max = 4096) { return new Promise((res, rej) => { let n = 0, out = ""; req.on("data", d => { n += d.length; if (n > max) { rej(new Error("too big")); req.destroy(); } else out += d; }); req.on("end", () => { try { res(JSON.parse(out || "{}")); } catch (e) { rej(e); } }); }); }
function send(res, code, obj) { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); }
const ID = /^[a-z0-9]{8,32}$/;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), p = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204, {});
  try {
    if (p === "/pk/war" && req.method === "GET") return send(res, 200, war());
    if (p === "/pk/beat" && req.method === "POST") { const b = await body(req); if (ID.test(b.id || "")) BEATS.set(b.id, Date.now()); return send(res, 200, war()); }
    if (p === "/pk/deploy" && req.method === "POST") {
      const b = await body(req), id = b.point, now = Date.now();
      if (!BY[id] || !ID.test(b.id || "")) return send(res, 400, { error: "bad deploy" });
      let op = WAR.ops[id];
      if (op && op.kind === "assault" && op.phase === "hold") return send(res, 409, { error: "THE GARRISON IS STILL HOLDING", war: war() });
      if (!op) {
        if (WAR.own[id] !== "ru" || !onLine(id)) return send(res, 409, { error: "NOTHING TO FIGHT FOR THERE", war: war() });
        op = WAR.ops[id] = { kind: "push", phase: "open", end: now + R.push };
      } else op.end = Math.max(op.end, now + R.fight);
      // (one battle at the town: its room, hosted by the first in; the next three join him; a fifth starts another)
      const rm = op.room && ROOMS.get(op.room), hosted = rm && rm.host && rm.host.open, claimed = op.room && op.claim && now - op.claim < 30e3;
      let role = "host";
      if (hosted || claimed) { const n = hosted ? rm.guests.filter(g => g && g.open).length + (op.waiting || 0) : (op.waiting || 0);
        if (n < 3) { role = "guest"; op.waiting = (op.waiting || 0) + 1; setTimeout(() => { if (op.waiting) op.waiting--; }, 20e3); } }
      if (role === "host") { op.room = code5(); op.claim = now; op.waiting = 0; op.rooms = [...(op.rooms || []).filter(c => ROOMS.has(c)), op.room].slice(-12); }
      dirty = true;
      return send(res, 200, { room: op.room, role, kind: op.kind === "assault" ? "defend" : "secure", war: war() });
    }
    if (p === "/pk/result" && req.method === "POST") {
      const b = await body(req), ip = ipOf(req), id = b.point;
      if (typeof b.won !== "boolean") return send(res, 400, { error: "bad result" });
      // (a game from before the towns sends a sector: counted, and nothing more)
      if (!BY[id]) { WAR.battles++; if (b.won) WAR.won++; dirty = true; return send(res, 200, war()); }
      const op = WAR.ops[id]; if (!op) return send(res, 409, war());
      if (RESULTS.has(ip)) return send(res, 429, war());
      RESULTS.set(ip, Date.now());
      if (op.kind === "assault") { if (!b.won) WAR.own[id] = "ru"; quiet(Date.now()); } else if (b.won) WAR.own[id] = "ua";
      delete WAR.ops[id];
      WAR.battles++; if (b.won) WAR.won++; dirty = true; checkWon(Date.now());
      return send(res, 200, war());
    }
    send(res, 404, { error: "not here" });
  } catch (e) { send(res, 400, { error: "bad request" }); }
});

// ---------------------------------------------------------------------------------------------------- co-op rooms
const ROOMS = new Map();   // code -> { host, guests: [sock|null ×3] }
const CODE = /^[A-Z0-9]{5}$/;
server.on("upgrade", (req, socket) => {
  const url = new URL(req.url, "http://x");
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

server.listen(PORT, "127.0.0.1", () => console.log(`peacekeeper server on ${PORT}`));
process.on("SIGTERM", () => { dirty = true; save(); setTimeout(() => process.exit(0), 300); });
