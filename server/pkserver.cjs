// PEACEKEEPER — the game's server: the war everyone fights in, and the rooms co-op squads meet in.
//
//   GET  /pk/war            every sector's hold (how much of it is ours, 0–100), how many are in the theatre now
//   POST /pk/beat           {id}: a player in the menu or a battle says it's there (a random id made by the game,
//                           forgotten two minutes after the last beat); answers with the war
//   POST /pk/result         {id, sector, won}: a battle's end moves its sector's line a little (one a minute from
//                           each address); the front also gives a little ground back by itself every hour
//   WS   /pk/coop?room=CODE&role=host|guest
//                           a co-op room: the host's battle is the real one; what the host sends goes to every guest,
//                           what a guest sends goes to the host (marked with which guest). Four in a room at most.
//
// What it keeps: the sectors' numbers (war.json beside it). Nothing about anyone: the beat ids live in memory for two
// minutes, the addresses for the minute between results.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
// (the caller's address, for the rate limit: behind Caddy on this machine, the last X-Forwarded-For — Caddy's own entry)
const ipOf = req => { const a = req.socket.remoteAddress || "x"; if (/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(a)) { const f = String(req.headers["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean); if (f.length) return f[f.length - 1]; } return a; };
const PORT = +process.env.PK_PORT || 47820, FILE = path.join(__dirname, "war.json");

const START = { kharkiv: 72, kupiansk: 54, lyman: 48, bakhmut: 31, pokrovsk: 39, vuhledar: 44, zaporizhzhia: 58, dnipro: 63, kherson: 66 };
let WAR = { sectors: { ...START }, battles: 0, won: 0, since: Date.now() };
try { const w = JSON.parse(fs.readFileSync(FILE, "utf8")); if (w && w.sectors) WAR = { ...WAR, ...w, sectors: { ...START, ...w.sectors } }; } catch {}
let dirty = false;
const save = () => { if (!dirty) return; dirty = false; fs.writeFile(FILE + ".tmp", JSON.stringify(WAR), e => { if (!e) fs.rename(FILE + ".tmp", FILE, () => {}); }); };
setInterval(save, 15000);
// (the enemy pushes too: every hour each sector gives back a tenth of a point, more where we hold more)
setInterval(() => { for (const k in WAR.sectors) WAR.sectors[k] = Math.max(5, +(WAR.sectors[k] - 0.05 - WAR.sectors[k] * 0.001).toFixed(2)); dirty = true; }, 3600e3);

const BEATS = new Map(), RESULTS = new Map();
const online = () => { const now = Date.now(); for (const [k, t] of BEATS) if (now - t > 120e3) BEATS.delete(k); return BEATS.size; };
setInterval(() => { const now = Date.now(); for (const [k, t] of RESULTS) if (now - t > 60e3) RESULTS.delete(k); }, 30e3);
const war = () => ({ sectors: WAR.sectors, online: online(), battles: WAR.battles, won: WAR.won });

function body(req, max = 4096) { return new Promise((res, rej) => { let n = 0, out = ""; req.on("data", d => { n += d.length; if (n > max) { rej(new Error("too big")); req.destroy(); } else out += d; }); req.on("end", () => { try { res(JSON.parse(out || "{}")); } catch (e) { rej(e); } }); }); }
function send(res, code, obj) { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); }
const ID = /^[a-z0-9]{8,32}$/;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), p = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204, {});
  try {
    if (p === "/pk/war" && req.method === "GET") return send(res, 200, war());
    if (p === "/pk/beat" && req.method === "POST") { const b = await body(req); if (ID.test(b.id || "")) BEATS.set(b.id, Date.now()); return send(res, 200, war()); }
    if (p === "/pk/result" && req.method === "POST") {
      const b = await body(req), ip = ipOf(req);
      if (!START[b.sector] || typeof b.won !== "boolean") return send(res, 400, { error: "bad result" });
      if (RESULTS.has(ip)) return send(res, 429, war());
      RESULTS.set(ip, Date.now());
      const s = WAR.sectors[b.sector]; WAR.sectors[b.sector] = +Math.max(5, Math.min(95, s + (b.won ? 0.3 : -0.15))).toFixed(2);
      WAR.battles++; if (b.won) WAR.won++; dirty = true;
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
