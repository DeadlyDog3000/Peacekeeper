// PEACEKEEPER — voice in a co-op battle: hold T to talk. The host is the hub: each guest's voice goes to the host
// over WebRTC, and the host passes it on to the other guests with his own. Voices go player to player, never
// through the game's server; the room's relay carries only the handshake (offers, answers, candidates). A public
// STUN server tells each machine its own outside address so the two can find each other.
//   start(R, role, toast)   R: the co-op room (send / on); call once the room is open
//   ptt(on)                 T down / T up
//   peer(seat) / gone(seat) host: a guest joined / left
const ICE = [{ urls: "stun:stun.l.google.com:19302" }];
let R = null, role = null, toast = () => {}, mic = null, micTried = false, talking = false;
const pcs = new Map();      // host: a connection per guest seat; guest: one, to the host (key -1)
const heard = new Map();    // host: each guest's incoming voice track, to pass on
const els = new Map();      // the audio elements playing voices, by track id

export function start(room, r, t) {
  R = room; role = r; toast = t || toast;
  R.on("rtc", j => onSignal(j));
}
// (the microphone: asked for the first time T is held; muted until T is down)
async function getMic() {
  if (mic || micTried) return mic; micTried = true;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { toast("NO MICROPHONE · VOICE IS OFF (CHAT WITH ENTER)"); return null; }
  for (const tr of mic.getAudioTracks()) tr.enabled = talking;
  // (now there's something to send: onto every connection, or the connection to the host made)
  if (role === "host") for (const [seat, pc] of pcs) addMine(pc);
  else ensureGuest();
  return mic;
}
export async function ptt(on) {
  talking = on; const m = await getMic(); if (!m) return;
  for (const tr of m.getAudioTracks()) tr.enabled = talking;
}
export const isTalking = () => talking && !!mic;

function addMine(pc) { if (!mic) return; for (const tr of mic.getAudioTracks()) if (!pc.getSenders().some(s => s.track === tr)) pc.addTrack(tr, mic); }
function play(track, stream) {
  if (els.has(track.id)) return; const a = new Audio(); a.autoplay = true; a.srcObject = stream || new MediaStream([track]); a.play().catch(() => {}); els.set(track.id, a);
  track.addEventListener("ended", () => { a.srcObject = null; els.delete(track.id); });
}
function makePC(key) {
  const pc = new RTCPeerConnection({ iceServers: ICE }); pc.polite = role === "guest"; pc.making = false;
  pc.onicecandidate = e => { if (e.candidate) send(key, { c: e.candidate.toJSON() }); };
  pc.onnegotiationneeded = async () => { try { pc.making = true; await pc.setLocalDescription(); send(key, { d: pc.localDescription.toJSON() }); } catch {} finally { pc.making = false; } };
  pc.ontrack = e => {
    play(e.track, e.streams[0]);
    // (the host passes a guest's voice on to every other guest)
    if (role === "host") { heard.set(key, e.track); for (const [s2, p2] of pcs) if (s2 !== key && !p2.getSenders().some(s => s.track === e.track)) p2.addTrack(e.track, new MediaStream([e.track])); }
  };
  pcs.set(key, pc); return pc;
}
// host: a guest is in the room — a connection to him with the host's voice and the other guests' on it
export function peer(seat) {
  if (role !== "host") return; gone(seat);
  const pc = makePC(seat); addMine(pc);
  for (const [s2, tr] of heard) if (s2 !== seat && tr.readyState === "live") pc.addTrack(tr, new MediaStream([tr]));
  // (with nothing on it yet a connection still needs to be made to hear him: ask for audio both ways)
  if (!pc.getSenders().length) pc.addTransceiver("audio", { direction: "sendrecv" });
}
export function gone(seat) { const pc = pcs.get(seat); if (pc) { try { pc.close(); } catch {} pcs.delete(seat); } const tr = heard.get(seat); if (tr) heard.delete(seat); }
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
export function stop() { for (const [k] of pcs) gone(k); if (mic) for (const tr of mic.getTracks()) tr.stop(); mic = null; for (const a of els.values()) a.srcObject = null; els.clear(); }
