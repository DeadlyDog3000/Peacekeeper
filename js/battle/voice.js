// PEACEKEEPER — voice in a co-op battle: hold T to talk. The host is the hub: each guest's voice goes to the host
// over WebRTC, and the host passes it on to the other guests with his own. Voices go player to player, never
// through the game's server; the room's relay carries only the handshake (offers, answers, candidates). A public
// STUN server tells each machine its own outside address so the two can find each other.
// Each voice is heard from where its man stands: loud beside you, fading out by 40 m, from his side. [ turns your
// radio on or off: on, what you say goes out on the radio too — everyone with theirs on hears you, wherever they are,
// thin and boxed through the handset with the carrier's static under it, a click as you key it and the squelch as you
// let go. Off, only the men near you hear you, and you hear no one on the radio.
//   start(R, role, toast, who)   R: the co-op room (send / on); who: { unit(nid), me(), camera() }
//   ptt(on)                       T down / T up
//   radio() / setRadio(on)        [
//   peer(seat) / gone(seat)       host: a guest joined / left
//   frame()                       each frame: every voice's loudness and side
import * as FX from "./fx.js";
const ICE = [{ urls: "stun:stun.l.google.com:19302" }];
let R = null, role = null, toast = () => {}, mic = null, micTried = false, talking = false, who = null;
const pcs = new Map();      // host: a connection per guest seat; guest: one, to the host (key -1)
const heard = new Map();    // host: each guest's incoming voice track, to pass on, and the one stream it goes out in
const voices = new Map();   // the voices playing, by track id: { el, stream, key, chain }
const owner = new Map();    // guest: whose voice each stream is (the host says: vmap), stream id → man id
const state = new Map();    // each man's radio: man id → { r: radio on, k: keyed (talking) }
let RADIO = true; try { RADIO = localStorage.getItem("peacekeeper.radio") !== "0"; } catch {}

export function start(room, r, t, w) {
  R = room; role = r; toast = t || toast; who = w || null;
  R.on("rtc", j => onSignal(j));
  // (who's on the radio and who's keyed: a guest tells the host, the host tells everyone)
  R.on("vox", j => {
    if (role === "host") { const u = who && who.seatUnit(j.from); if (!u) return; const id = who.id(u); state.set(id, { r: !!j.r, k: !!j.k }); R.send({ t: "vox", id, r: !!j.r, k: !!j.k }); }
    else if (j.id !== undefined && j.id !== (who && who.selfId())) state.set(j.id, { r: !!j.r, k: !!j.k });
  });
  R.on("vmap", j => { if (role !== "guest") return; for (const [s, id] of (j.m || []).slice(0, 8)) owner.set(String(s), +id); });
  setInterval(() => { tell(); if (role === "host") map(); }, 3000);
}
// (my radio and my key, to the others)
function tell() { if (!R) return; if (role === "host") { const me = who && who.me(); if (me) R.send({ t: "vox", id: who.id(me), r: RADIO, k: talking && !!mic }); } else R.send({ t: "vox", r: RADIO, k: talking && !!mic }); }
// (the host: which stream is whose — his own microphone, and each guest's he passes on)
function map() { if (!R || !who) return; const m = []; const me = who.me(); if (mic && me) m.push([mic.id, who.id(me)]);
  for (const [seat, h] of heard) { const u = who.seatUnit(seat); if (u) m.push([h.stream.id, who.id(u)]); } if (m.length) R.send({ t: "vmap", m }); }

// (the microphone: asked for the first time T is held; muted until T is down)
async function getMic() {
  if (mic || micTried) return mic; micTried = true;
  mic = await openMic(); if (!mic) return null;
  for (const tr of mic.getAudioTracks()) tr.enabled = talking;
  // (now there's something to send: onto every connection, or the connection to the host made)
  if (role === "host") { for (const [seat, pc] of pcs) addMine(pc); map(); }
  else ensureGuest();
  return mic;
}
// (the microphone chosen in OPTIONS or on the pause screen, or the system's own; if the chosen one is gone, the system's)
async function openMic() {
  let pick = "", st = null; try { pick = localStorage.getItem("peacekeeper.mic") || ""; } catch {}
  const want = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try { st = await navigator.mediaDevices.getUserMedia({ audio: pick ? { ...want, deviceId: { exact: pick } } : want }); }
  catch { try { if (!pick) throw 0; st = await navigator.mediaDevices.getUserMedia({ audio: want }); toast("COULDN'T FIND THAT MICROPHONE, SO IT'S USING THE DEFAULT ONE"); }
    catch { toast("NO MICROPHONE, SO VOICE IS OFF. YOU CAN STILL CHAT WITH ENTER"); return null; } }
  const tr = st.getAudioTracks()[0]; if (tr) toast("TALKING ON " + (tr.label || "THE MICROPHONE").toUpperCase().slice(0, 48));
  return st;
}
// another microphone, mid-battle: its sound put on every connection in place of the old one's (the same stream, so the
// others still know whose voice it is), the old one let go
async function switchMic() {
  if (!mic) { micTried = false; return; }
  const st = await openMic(); if (!st) return; const nt = st.getAudioTracks()[0]; if (!nt) return; nt.enabled = talking;
  const old = mic.getAudioTracks();
  for (const pc of pcs.values()) for (const sd of pc.getSenders()) if (sd.track && old.includes(sd.track)) { try { await sd.replaceTrack(nt); } catch {} }
  for (const t of old) { mic.removeTrack(t); t.stop(); } mic.addTrack(nt);
}
// the pause screen's choice of microphone: every input by name (asked for once, if the names aren't to be had yet)
export function micPicker(sel, row) {
  if (!sel || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return; if (row) row.style.display = "flex";
  let asked = false;
  const fill = async () => {
    let list = []; try { list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications"); } catch {}
    let cur = ""; try { cur = localStorage.getItem("peacekeeper.mic") || ""; } catch {}
    sel.innerHTML = ""; const o0 = document.createElement("option"); o0.value = ""; o0.textContent = "SYSTEM DEFAULT"; sel.appendChild(o0);
    list.forEach((d, i) => { const o = document.createElement("option"); o.value = d.deviceId; o.textContent = (d.label || "MICROPHONE " + (i + 1)).toUpperCase(); sel.appendChild(o); });
    sel.value = list.some(d => d.deviceId === cur) ? cur : ""; return list;
  };
  const unlock = async () => { if (asked) return; asked = true; const list = await fill(); if (mic || (list.length && list.every(d => d.label))) return;
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); } catch {} await fill(); };
  fill(); sel.addEventListener("pointerdown", unlock); sel.addEventListener("focus", unlock);
  sel.addEventListener("keydown", e => e.stopPropagation());
  sel.onchange = () => { try { localStorage.setItem("peacekeeper.mic", sel.value); } catch {} switchMic(); };
  if (navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", () => fill());
}
export async function ptt(on) {
  if (talking === on) return; talking = on; const m = await getMic(); if (!m) return;
  for (const tr of m.getAudioTracks()) tr.enabled = talking;
  // (on the radio: the click of the key, the carrier's hiss in your own handset while you hold it, the squelch after)
  if (RADIO) {
    if (on) { FX.radioKey("grab", 0.45); setTimeout(() => { if (talking) FX.radioKey("key_on", 0.7); }, 90); }
    else { FX.radioKey("key_off", 0.6); FX.radioKey("squelch", 0.32); }
    FX.radioHiss("me", on ? 0.08 : 0); FX.radioCrackle("me", on ? 0.05 : 0); }
  tell();
}
export const isTalking = () => talking && !!mic;
export const radio = () => RADIO;
export function setRadio(on) {
  RADIO = !!on; try { localStorage.setItem("peacekeeper.radio", RADIO ? "1" : "0"); } catch {}
  FX.radioKey(RADIO ? "key_on" : "key_off", 0.5); if (!RADIO) FX.radioHiss("me", 0); else if (isTalking()) FX.radioHiss("me", 0.08);
  tell();
}

function addMine(pc) { if (!mic) return; for (const tr of mic.getAudioTracks()) if (!pc.getSenders().some(s => s.track === tr)) pc.addTrack(tr, mic); }
// a voice: played through the game's sound (its loudness, its side, the radio's band) when there is any; the element is
// kept, muted, for Chrome only lets a call's sound into Web Audio while an element is playing it
function play(track, stream, key) {
  if (voices.has(track.id)) return; stream = stream || new MediaStream([track]);
  const el = new Audio(); el.autoplay = true; el.srcObject = stream; const chain = FX.voiceChain(stream);
  if (chain) el.muted = true; el.play().catch(() => {});
  voices.set(track.id, { el, stream, key, chain });
  track.addEventListener("ended", () => { el.srcObject = null; if (chain) chain.stop(); voices.delete(track.id); });
}
// each frame: who each voice is, where he is, whether he's on the radio and keyed
const _st = { r: true, k: false };
export function frame() {
  if (!who) return; const me = who.me(), cam = who.camera && who.camera();
  for (const v of voices.values()) { if (!v.chain) continue;
    const id = role === "host" ? (() => { const u = who.seatUnit(v.key); return u ? who.id(u) : null; })() : owner.get(v.stream.id);
    const u = id != null ? who.unit(id) : null, st = (id != null && state.get(id)) || _st;
    // (near: full to 4 m, gone by 40 m; heard from his side)
    const d = u && me ? u.pos.distanceTo(me.pos) : 999, near = Math.pow(Math.max(0, Math.min(1, (40 - d) / 36)), 1.6);
    const onAir = RADIO && st.r;
    // (his key: the click on your radio as he keys, the squelch's burst of static as he lets go; the carrier's hiss
    //  under his voice while he's on, crackling more the farther off he is, and now and then his voice breaking up)
    const k = onAir && st.k; if (k !== !!v.keyed) { v.keyed = k; if (k) FX.radioKey("key_on", 0.55); else { FX.radioKey("squelch", 0.5); FX.radioKey("key_off", 0.4); } }
    const far = Math.min(1, d / 400), now = performance.now();
    if (k && now > (v.brkT || 0)) { v.brkT = now + 700 + Math.random() * (3500 - far * 2500); v.brkEnd = now + 50 + Math.random() * (60 + far * 140); }
    const brk = k && now < (v.brkEnd || 0) ? 0.55 + far * 0.4 : 0;
    v.chain.set(near, onAir ? 1 : 0, u && cam ? u.pos : null, brk);
    FX.radioHiss(v.el, k ? 0.2 + brk * 0.25 : 0); FX.radioCrackle(v.el, k ? 0.06 + far * 0.14 : 0);
  }
}
function makePC(key) {
  const pc = new RTCPeerConnection({ iceServers: ICE }); pc.polite = role === "guest"; pc.making = false;
  pc.onicecandidate = e => { if (e.candidate) send(key, { c: e.candidate.toJSON() }); };
  pc.onnegotiationneeded = async () => { try { pc.making = true; await pc.setLocalDescription(); send(key, { d: pc.localDescription.toJSON() }); } catch {} finally { pc.making = false; } };
  pc.ontrack = e => {
    play(e.track, e.streams[0], key);
    // (the host passes a guest's voice on to every other guest, in one stream of its own, so they know whose it is)
    if (role === "host") { const h = { track: e.track, stream: new MediaStream([e.track]) }; heard.set(key, h);
      for (const [s2, p2] of pcs) if (s2 !== key && !p2.getSenders().some(s => s.track === e.track)) p2.addTrack(e.track, h.stream); map(); }
  };
  pcs.set(key, pc); return pc;
}
// host: a guest is in the room — a connection to him with the host's voice and the other guests' on it
export function peer(seat) {
  if (role !== "host") return; gone(seat);
  const pc = makePC(seat); addMine(pc);
  for (const [s2, h] of heard) if (s2 !== seat && h.track.readyState === "live") pc.addTrack(h.track, h.stream);
  // (with nothing on it yet a connection still needs to be made to hear him: ask for audio both ways)
  if (!pc.getSenders().length) pc.addTransceiver("audio", { direction: "sendrecv" });
  setTimeout(() => { map(); tell(); }, 1500);
}
export function gone(seat) { const pc = pcs.get(seat); if (pc) { try { pc.close(); } catch {} pcs.delete(seat); } heard.delete(seat); }
// (a guest never opens the connection: the host does, when he joins; the guest's voice goes onto it once both are there)
function ensureGuest() { if (role !== "guest") return; const pc = pcs.get(-1); if (pc) addMine(pc); }
export function guestReady() { if (role === "guest") ensureGuest(); }
function send(key, body) { if (!R) return; R.send(role === "host" ? { t: "rtc", to: key, ...body } : { t: "rtc", ...body }); }
// the handshake, "perfect negotiation": the guest gives way when both offer at once
async function onSignal(j) {
  const key = role === "host" ? j.from : -1;
  if (role === "guest" && j.to !== undefined && j.to !== mySeat) return;
  let pc = pcs.get(key); if (!pc) { if (role === "host") return; pc = makePC(key); }
  try {
    if (j.d) {
      const clash = j.d.type === "offer" && (pc.making || pc.signalingState !== "stable");
      if (clash && !pc.polite) return;
      await pc.setRemoteDescription(j.d);
      if (j.d.type === "offer") { await pc.setLocalDescription(); send(key, { d: pc.localDescription.toJSON() }); if (role === "guest") addMine(pc); }
    } else if (j.c) await pc.addIceCandidate(j.c).catch(() => {});
  } catch {}
}
let mySeat = null; export const setSeat = s => { mySeat = s; };
export function stop() { for (const [k] of pcs) gone(k); if (mic) for (const tr of mic.getTracks()) tr.stop(); mic = null;
  for (const v of voices.values()) { v.el.srcObject = null; if (v.chain) v.chain.stop(); FX.radioHiss(v.el, 0); FX.radioCrackle(v.el, 0); } voices.clear(); FX.radioHiss("me", 0); FX.radioCrackle("me", 0); }
