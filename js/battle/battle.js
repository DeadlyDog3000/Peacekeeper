// PEACEKEEPER — a battle: your squad of four sets out from the base to the south and takes the village from the men
// holding it. Over the right shoulder, or (scroll the wheel) through your own eyes; the squad's other three, and every
// hostile, are AI. At the base's armoury you change your guns and their kit, refill your magazines and take bandages
// and field dressings.
//
//   WASD move · Shift run · C crouch · mouse aim · left button fire · right button aim down the sights · R reload
//   C crouch (held: lie flat and crawl; Space up) · Space over low cover · K the squad clears the village by itself · F the helipad, the motor pool
//   Q / E lean left, right · 1 / 2 / 3 rifle, pistol, special (the RPG) · B fire mode · 3 bandage · 4 field dressing · F armoury · V shoulder
//   U an FPV strike on enemy armour (threats.js: what the contract didn't tell you)
//   wheel: first person / third person · Esc pause
//   ?threat=drones,armour,heli,mortars,mines,ambush,snipers,reinforced force threats · ?threatnow bring them in at once
//   ?mute silent · ?god can't be hurt · ?noai hostiles hold fire · ?cam=over a look from above · ?fp start in first person
import * as THREE from "three";
import "../rk/aaa.js";
import { setRenderer } from "../rk/core.js";
import { post, renderFrame } from "../rk/post.js";
import { TH } from "./theatre.js";
import { route, navFrame, findPath } from "./nav.js";
import { wheel, ICON } from "./radial.js";
import { buildWorld, layPaths, height, COLLIDE, BLOCK, COVER, roadX, BASE, ARMOURY, HOUSES, MOTOR, EDGE, houseAt, COMPOUND, inCompound, DEFENDING, groundAt, lodWorld, onlyNear, flatLights } from "./world.js";
import { loadOperatorAssets, operatorTemplate, Operator } from "../operator.js";
import { myLook, lookKey, FACES } from "../look.js";
import { GFX } from "../gfx.js";
import * as C from "../campaign.js";
import * as LB from "../lobby.js";
import { inBrowser, watchSpeed } from "../browser.js";
import { loadVehicles } from "./vehicles.js";
import { openArmoury as armouryUI } from "../armouryui.js";
import { initEase, easeFrame, EASE } from "./ease.js";
import { WEAPONS, ATT, PRIMARIES, SECONDARIES, statsFor, defaultAtt, buildGun, dmgAt, handling } from "../arms.js";
import * as FX from "./fx.js";
import { click as clickUI } from "../clicks.js";
import { initThreats, threatUpdate, TARGETS, callStrike, callRecon, dronePos, launchRocket, pilotActive, pilotSteer, pilotCamera, orderSquadDrone } from "./threats.js";
import { initNade, throwNade, nadePin, nadeUpdate, enemyNade, smokeBlocks, nadeNear, NADE } from "./nade.js";
import { initIntel, intelUpdate, spot, radioStart, onRadio, toggleMap, mapOpen, raiseAlarm } from "./intel.js";
import { offVehicles, initDrive, driveUpdate, driveCamera, driveKey, drivePrompt, driving, ridingNow, driveDrop, driveSwap, airDrop } from "./drive.js";
import { stepFlags } from "./flagcloth.js";
import * as MI from "./missions.js";
import * as DO from "./doors.js";
import * as CO from "./callouts.js";
import { coopRespawn, sendPing } from "./coop.js";
import { initPing, placePing, pingUpdate, showPing } from "./ping.js";
import { initCoop, sendUse, coopRide, coopUpdate, coopShot, guestHit, hurtRemote, creditRemote, coopEnd, sendChat, talk, talking, guestCount, hadGuests, radioOn, toggleRadio } from "./coop.js";
import { postResult, battleBeating } from "../net.js";
battleBeating();
import * as W from "../war.js";
import { bakeLight, lightScene, GI } from "./light.js";
import { initDaylight, updateDaylight, daylightCamera, night } from "./daylight.js";

import { nk, ME as NAT, FRONT } from "../nation.js";
const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const SECTOR = (Q.get("name") || "Kharkiv").toUpperCase(), VILLAGE = TH.village;
// co-op: hosting (?host=CODE) or a guest in the host's battle (?join=CODE: he brings no squad, the hostiles are the host's)
const COOP = Q.get("host") ? { role: "host", code: Q.get("host").toUpperCase() } : Q.get("join") ? { role: "guest", code: Q.get("join").toUpperCase() } : null, GUEST = COOP && COOP.role === "guest";
// (the nation's kit, its own save: nation.js)
const KIT = (() => { const d = { camo: NAT.camo, helmet: "camo" }; try { return Object.assign(d, JSON.parse(localStorage.getItem(nk("peacekeeper.kit")) || "{}")); } catch { return d; } })();
// the career: money, what you own and carry, the squad, the orders (campaign.js); the battle's order from ?order=
const PRO = C.load(), LOADOUT = PRO.loadout, GEARK = C.gearStats(LOADOUT);
// (the pack as it went into the battle, or as it left the armoury: what it's packed back to afterwards)
let PACK0 = JSON.parse(JSON.stringify(PRO.pack));
// (with no contract, the town's own mission, as its card on the map said: ?mission=)
const ORDER = { ...((PRO.orders || []).find(o => o.id === Q.get("order")) || C.freeBattle(Q.get("kind") === "defend" ? "defend" : C.KINDS[Q.get("mission")] ? Q.get("mission") : "secure")) };
// (a town of yours under attack is a defence whatever the contract was for: hold it, and the contract's paid)
if (DEFENDING) ORDER.kind = "defend";
if (!ORDER.threats) Object.assign(ORDER, C.freeBattle(ORDER.kind), { id: ORDER.id, pay: ORDER.pay, diff: ORDER.diff });
if (GUEST) { ORDER.threats = []; ORDER.kind = "secure"; }
// how hard the fighting is in this sector (1–5, from the war map): the further the war has been pushed, the more men,
// armour and helicopters — heavy fighting always brings a tank, fierce a helicopter too, and more of each after
// (a beginner level, in the solo war only: C.soloLevel. Fewer of them, and less of what's sent; the rest in hurt() and the AI)
const BEGIN = Q.get("war") === "solo" && !GUEST ? C.soloLevel(PRO) : null, FOES = BEGIN ? BEGIN.foes : 1;
const INTENSITY = Math.max(1, Math.min(BEGIN ? BEGIN.int : 5, +Q.get("int") || 1));
if (!GUEST && INTENSITY > 1) {
  ORDER.threats = [...(ORDER.threats || [])];
  if (INTENSITY >= 3 && !ORDER.threats.includes("armour")) ORDER.threats.push("armour");
  if (INTENSITY >= 4 && !ORDER.threats.includes("heli")) ORDER.threats.push("heli");
  ORDER.tanks = 1 + Math.floor((INTENSITY - 1) / 2); ORDER.helis = Math.max(1, INTENSITY - 2);
  if (ORDER.hostiles) ORDER.hostiles = Math.round(ORDER.hostiles * (1 + (INTENSITY - 1) * 0.12));
}
if (BEGIN) { ORDER.hostiles = Math.max(5, Math.round((ORDER.hostiles || 14 + ORDER.diff * 3) * FOES));
}
// (cut off: every town round it is ours, so nothing gets through to them — no lorries, no tank, no helicopter)
const CUT = Q.get("cut") === "1" && !GUEST && Q.get("kind") !== "defend";
if (CUT) { ORDER.threats = (ORDER.threats || []).filter(t => t !== "armour" && t !== "heli" && t !== "reinforced"); ORDER.tanks = 0; ORDER.helis = 0;
  setTimeout(() => toast("THEY'RE CUT OFF. NO REINFORCEMENTS, NO ARMOUR, NO HELICOPTERS ARE GETTING THROUGH"), 4000);
}
// (a town you hold: the base is in its streets, and there's no taking it first)
const MISSION = DEFENDING && ORDER.kind === "defend" ? { ...C.KINDS.defend, name: "HOLD THE TOWN", text: "The town is ours, the base in its streets. Hold it: they're coming from the north and round the sides, and more behind them." } : C.KINDS[ORDER.kind];
// first aid: what's in the pack
const MED = { get bandage() { return PRO.pack.filter(i => i.kind === "bandage").length; }, get dressing() { return PRO.pack.filter(i => i.kind === "dressing").length; },
  use(k) { const i = PRO.pack.findIndex(x => x.kind === k); if (i >= 0) { PRO.pack.splice(i, 1); if (C.PRICE[k] && (k === "fpv" || k === "recon")) S.drones = (S.drones || 0) + C.PRICE[k]; } C.save(); } };
const RED_FACES = ["soldier9", "soldier6", "soldier8"];
const FLASH_SIZE = { m4: 1, l85: 1, akm: 1.25, ak12: 1.1, vityaz: 0.7, mp133: 1.7, saiga: 1.6, mosin: 1.6, rpg7: 2.4, g3: 1.4, svd: 1.5, pistol: 0.6, makarov: 0.5, glock: 0.55, grach: 0.65, deagle: 1.2 };
const UP = new THREE.Vector3(0, 1, 0);

let renderer, scene, camera, clock = new THREE.Clock(), sun, CINE = false;
const units = []; let player = null;
const S = { kills: 0, heads: 0, squadKills: 0, pay: 0, shots: 0, hits: 0, t0: 0, time: 0, over: false, paused: true, wave2: false, wave3: false, started: false, armoury: false,
  sq: { mode: "follow", at: null }, hvt: null, cache: null, met: [] };
// a threat the contract didn't (or did) speak of, made known the first time it shows itself: on the radio, and paid for
function meet(t) { if (S.met.includes(t) || S.over) return; S.met.push(t); FX.radioSound(); toast(C.THREATS[t].radio + (ORDER.reported && !ORDER.reported.includes(t) ? (C.THREATS[t].radio.endsWith("!") ? " " : ". ") + "THAT WASN'T IN THE BRIEFING" : "")); }

// ---------------------------------------------------------------------------------------------------- loading
const LD = { p: 0 };
function ld(p, step) { LD.p = Math.max(LD.p, p); $("ldFill").style.width = (LD.p * 100).toFixed(0) + "%"; $("ldPct").textContent = Math.round(LD.p * 100) + "%"; if (step) $("ldStep").textContent = step; }
const TIPS = ["Cover first, shooting second. Out in the open you're the first thing they see.", "Crouch behind sandbags. Your aim steadies and you're harder to hit.",
  "Your squad follows you and shoots what they see. Don't leave them behind.", "Short bursts. The first round goes where you aim. The fifth goes where it likes.", "They're in the houses. Take them one at a time.",
  "With a suppressor they can't hear you past about thirty metres. They still hear the bullets land.", "Bleeding? A bandage stops it. A field dressing stops it and patches you up, but takes longer.",
  "The armoury back at base refills your ammo, bandages, dressings, drones and grenades.", "Scroll the mouse wheel to go first person.", "The gold mark on the compass shows where you need to go.",
  "4 throws a grenade. Count to three in your head and get your head down.", "Pinned in the open? 5 throws smoke. They can't shoot what they can't see.", "Out of grenades? The ones you put down might still have theirs. Walk over them.", "A grenade doesn't have to hit anyone. Land it close and they keep their heads down while you move.", "Ears ringing? That one was close. Get behind something till it clears.",
  "If he saw you go behind that wall, he might put a grenade over it. Don't stay put.", "H marks a spot for everyone. Mark a man and the squad goes for him first."];
$("ldTip").textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

async function start() {
  ld(0.04, "STARTING RENDERER");
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, GFX.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = GFX.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
  $("view").appendChild(renderer.domElement);
  setRenderer(renderer); post.on = !Q.has("nopost"); post.keepAlpha = false; post.adapt = false;
  // (the Cinematic setting: the baked light, the sun's beams and glow in the air, the eye's adjustment; Standard without)
  CINE = GFX.cine;
  // (in a browser, which draws slower than the app: the sun's shadows a step coarser, the edges smoothed a little less)
  if (inBrowser) { GFX.shadowMap = Math.min(GFX.shadowMap, 2048); post.samples = GFX.low ? 0 : 2; }
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 900);
  addEventListener("resize", resize); resize();
  const sounds = FX.loadSounds();
  ({ sun } = await buildWorld(scene, renderer, ld));
  // (a footpath from every door to the road or the lane, worn along the way a man walks it: nav.js's routes)
  layPaths(scene, findPath);
  FX.initFx(scene, camera, height);
  ld(0.6, "LOADING OPERATORS");
  await loadOperatorAssets();
  ld(0.68, "ISSUING KIT");
  // (each man his own face: a template for each)
  const cover = KIT.helmet === "camo" ? null : { tan: 0x9c8a68, black: 0x1d1f22, green: 0x4a5240 }[KIT.helmet] || null;
  const FL = NAT.flag, ISS = C.ISSUE[0], EN = FRONT.enemy;
  const blue = await operatorTemplate("blue", { camo: KIT.camo, cover, gun: LOADOUT.primary, att: LOADOUT.pAtt, head: "soldier", look: myLook(), gear: LOADOUT.gear, flag: FL });
  const mates = [];
  // (no squad left: the base still has its own men on the guns)
  if (!PRO.squad.length) S.guardT = await operatorTemplate("blue", { camo: KIT.camo, cover, gun: ISS, head: FACES[1 + Math.floor(Math.random() * (FACES.length - 1))], flag: FL });
  for (const m of PRO.squad) mates.push(await operatorTemplate("blue", { camo: KIT.camo, cover, gun: ISS, head: m.face, flag: FL }));
  ld(0.78, "HOSTILE FORCES");
  // (the enemy as the front has them: each face in one of its looks, no insignia on the newer fronts)
  const red = []; for (const [i, f] of RED_FACES.entries()) { const L = EN.looks[i % EN.looks.length]; red.push(await operatorTemplate("red", { camo: L.camo, cover: L.cover || (L.helmet ? null : 0x4a5240), gun: EN.gun, head: f, flag: EN.flag, wrap: L.wrap || null, vest: L.vest || null, helmetKind: L.helmet || null })); }
  await loadVehicles((Q.get("threat") ? Q.get("threat").split(",") : ORDER.threats || []).concat(MOTOR.heli ? ["hawk", "bird"] : [], MOTOR.tank ? ["armour", "jeep"] : [], ORDER.kind === "recover" ? ["jeep"] : [], ORDER.kind === "pilot" ? ["bird"] : []));
  if ((ORDER.threats || []).includes("snipers") || Q.get("threat")) S.sniperT = await operatorTemplate("red", { camo: EN.looks[0].camo, cover: EN.looks[0].cover || (EN.looks[0].helmet ? null : 0x4a5240), gun: EN.sniper, head: "soldier6", flag: EN.flag, wrap: EN.looks[0].wrap || null, vest: EN.looks[0].vest || null, helmetKind: EN.looks[0].helmet || null });
  ld(0.86, "DEPLOYING SQUAD");
  const guestT = COOP || ["rescue", "pilot", "story"].includes(ORDER.kind) ? await operatorTemplate("blue", { camo: KIT.camo, cover, gun: ISS, head: "soldier4", flag: FL }) : null;
  // (each co-op player in his own face, skin and facial hair: a template for each look, made when it's first seen)
  const LOOKT = new Map(), lookT = L => { const k = lookKey(L); if (!LOOKT.has(k)) LOOKT.set(k, operatorTemplate("blue", { camo: KIT.camo, cover, gun: ISS, look: L, flag: FL })); return LOOKT.get(k); };
  spawn(blue, GUEST ? [] : mates, red);
  // (guest: a co-op guest's game sends up no men of its own — the host's are sent to it)
  initNade({ player: () => player, units, scene, camera, cast, toast, hud: () => updateHud() });
  initThreats({ guest: !!GUEST, scene, units, player: () => player, hurt, toast, cast, S, VIEW, ORDER, earn, meet, camera, COVER, visible,
    fpvs: () => PRO.pack.filter(i => i.kind === "fpv").length, useFpv: () => MED.use("fpv"),
    recons: () => PRO.pack.filter(i => i.kind === "recon").length, useRecon: () => MED.use("recon"), spot,
    // (a recon drone landed: into the pack again, its place found anew; not paid back twice)
    alarm: u => raiseAlarm(u),
    returnRecon: () => { if (!C.place(PRO.pack, { kind: "recon" })) return false; S.drones = Math.max(0, (S.drones || 0) - (C.PRICE.recon || 0)); C.save(); return true; },
    spawnRed: (at, yaw, o = {}) => new Unit(o.sniper && S.sniperT ? S.sniperT : S.reds[Math.floor(Math.random() * S.reds.length)], "red", o.sniper ? "SNIPER" : "HOSTILE", at, yaw) });
  initIntel({ S, units, player: () => player, camera, toast, visible, drone: dronePos });
  initDrive({ scene, units, player: () => player, hurt, kill, toast, cast, S, VIEW, IN, damageFlash, updateMoney, clearVillage, animate, VILLAGE: (Q.get("name") || "").toUpperCase() });
  CO.init({ units, VIEW, player: () => player });
  DO.init({ units, toast, VIEW, player: () => player });
  MI.initMission({ cleared: () => { if (!S.over && S.wave2) cleared(); }, scene, units, Unit, player: () => player, toast, cast, hurt, S, VIEW, ORDER, earn, end, camera, blueT: guestT, guest: !!GUEST, drone: dronePos,
    newMark: (u, t) => { u.wantMk = t || u.name; }, sendUse, village: VILLAGE });
  // (the lobby told where you are: a friend sees you're in a battle, and, hosting or in one, its room to join)
  LB.connect({ where: "battle", room: COOP ? COOP.code : null, point: Q.get("point") || "", town: Q.get("name") || "" });
  if (COOP) setTimeout(() => { radioTag(); const st = document.createElement("style"); st.textContent = "body:has(#pause.on) #radioTag { opacity: 0 !important; }"; document.head.appendChild(st); }, 0);
  initPing({ camera: () => camera, player: () => player, cast, units, FX, toast, S });
  if (COOP) initCoop({ VIEW, role: COOP.role, code: COOP.code, units, player: () => player, camera: () => camera, Unit, guestT, lookT, redT: n => red[n % red.length], hurt, end, leave, toast, FX, S, animate, mission: () => MI.net(`${MISSION.name} · ${VILLAGE}`), takeMission: MI.take, useMission: MI.use,
    sector: Q.get("sector") || "kharkiv", sectorId: Q.get("sector") || "kharkiv", name: Q.get("name") || "Kharkiv", gunKey: () => player.arm.key,
    layout: TH.layout, seed: TH.seed, chat: chatLine, level: BEGIN ? BEGIN.name : "", tooGood: w => !!BEGIN && w >= C.BEGIN_CAP, wins: () => C.load().soloWon || 0, ping: (n, p, k) => { showPing(n, p, k); if (k) markFoeNear(p); }, point: Q.get("point") || "", defend: DEFENDING,
    goto: (sector, name, lay, seed, point, kind) => { const q = new URLSearchParams(location.search); q.set("sector", sector); q.set("name", name); if (lay) { q.set("lay", lay); q.set("seed", seed); } if (point) q.set("point", point); else if (point === "") q.delete("point"); if (kind) q.set("kind", kind); else if (kind === "") q.delete("kind"); location.replace("battle.html?" + q.toString().replace(/=(&|$)/g, "$1")); },
    credit: head => { S.kills++; player.kills = (player.kills || 0) + 1; if (head) S.heads++; earn(C.PAY.kill + (head ? C.PAY.head : 0), head ? "HEADSHOT" : "KILL"); } });
  await rackGuns();
  if (CINE && post.on) {
    ld(0.9, "LIGHTING THE VILLAGE");
    try {
      const vis = [], ground = [], box = new THREE.Box3();
      scene.traverse(o => { if (!o.isMesh) return; if (o.name === "village") { vis.push(o); ground.push(o); box.expandByObject(o); } else if (o.name === "terrain") ground.push(o); });
      box.expandByScalar(6);
      bakeLight(scene, renderer, { height, sun, vis, ground, box });
      lightScene(scene); setInterval(() => lightScene(scene), 2000);
    } catch (e) { console.warn("Peacekeeper: the baked light isn't available here", e); }
    post.lights = { sun }; post.sunC = sun.color; post.sunI = sun.intensity; post.sunDir = new THREE.Vector3();
    post.fogN = 25; post.fogF = scene.fog && scene.fog.density ? 1.1 / scene.fog.density : 260; post.shaftK = 0.45;
    post.adapt = true; post.adaptK = 0.35;
  }
  initDaylight({ scene, sun, post, renderer, toast }); daylightCamera(camera);
  ld(0.92, "RECORDING THE RANGE");
  await sounds;
  hud(); controls();
  if (Q.has("fp")) VIEW.fp = true, VIEW.fpK = 1;
  // (a few frames drawn before the curtain lifts, so every shader is compiled behind it)
  renderer.compile(scene, camera);
  for (let i = 0; i < 3; i++) frame();
  ld(1, "READY");
  // (the briefing once the loading screen has gone, not through it)
  setTimeout(() => { $("loading").classList.add("done"); setTimeout(() => pause(true, true), 750); }, 400);
  if (!Q.has("noease")) initEase(renderer, resize);
  renderer.setAnimationLoop(frame);
}
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

// ---------------------------------------------------------------------------------------------------- units
// a gun as carried: what's fitted to it, its rounds in the magazine and spare, its fire mode
// (the second sight, Z: the canted dot, or the magnifier swung aside and back)
function swapSight(u) { const a = u.arm; if (!a.st.second) return; a.alt = !a.alt; a.st = statsFor(a.key, a.att, a.alt); FX.clickSound("empty"); if (!u.isPlayer) return; toast(a.st.second === "cant" ? (a.alt ? "CANTED SIGHT" : "MAIN SIGHT") : a.alt ? "MAGNIFIER ASIDE" : "MAGNIFIER IN"); updateHud(); }
function arm(key, att) { const st = statsFor(key, att); return { key, att, st, mag: st.magSize, spare: st.spare, mode: st.modes[0] }; }
class Unit {
  constructor(T, team, name, at, yaw) {
    this.op = new Operator(T, scene); this.team = team; this.name = name; this.hp = 100; this.alive = true;
    this.arms = [arm(T.gun, T.att || defaultAtt(T.gun))]; this.wi = 0;
    this.reload = 0; this.cool = 0; this.bloom = 0; this.bleed = 0;
    this.pos = this.op.root.position; this.pos.copy(at); this.pos.y = height(at.x, at.z);
    this.yaw = this.op.yaw = yaw; this.pitch = 0; this.crouch = false; this.vel = new THREE.Vector3(); this.speed = 0; this.step = 0;
    this.ai = { think: Math.random() * 0.3, target: null, react: 0, burst: 0, gap: 0, goal: null, goalT: 0, alert: 0, heard: null, stuck: 0, slot: null };
    this.hurtT = 9;
    units.push(this);
  }
  get arm() { return this.arms[this.wi]; }
  get gun() { return this.arm.st; }
  get mag() { return this.arm.mag; } set mag(v) { this.arm.mag = v; }
  get spare() { return this.isPlayer ? packRounds(this.arm.key) + (this.arm.bag ? LOADOUT.rockets || 0 : 0) : this.arm.spare; } set spare(v) { if (!this.isPlayer) this.arm.spare = v; }
  get eye() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.prone ? 0.38 : this.crouch ? 1.05 : 1.58), this.pos.z); }
  get chest() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.prone ? 0.22 : this.crouch ? 0.85 : 1.3), this.pos.z); }
}
// a magazine's rounds (an unopened one full), and the rounds in all the pack's magazines for a gun
const magRounds = it => it.rounds ?? C.magCap(it.type);
function packRounds(key) { const t = C.MAG_TYPE[key]; return PRO.pack.reduce((n, it) => n + (it.kind === "mag" && it.type === t ? magRounds(it) : 0), 0); }
// the squad's places round you: a wedge behind, wider as it grows
const SLOTS = [[-2.5, -2.5], [2.5, -3], [-1, -5.5], [4.5, -6], [-4.5, -6.5], [1.5, -8]];
function spawn(blue, mates, reds) {
  const s0 = BASE.spawn; S.blueT = blue;
  player = new Unit(blue, "blue", "YOU", s0.clone(), 0); player.isPlayer = true;
  issue();
  if (GUEST) return;
  PRO.squad.forEach((m, i) => { const [dx, dz] = SLOTS[i]; const T = mates[i]; T.gun = m.gun; T.att = m.att;
    const u = new Unit(T, "blue", m.name, new THREE.Vector3(s0.x + dx, 0, s0.z + dz), 0); u.ai.slot = new THREE.Vector3(dx * 1.4, 0, dz);
    u.man = m; u.ms = C.manStats(m); u.kills = 0; u.idx = i; });
  // the base's machine gunners: a man of the base on each gun in its nests (drive.js works the guns), not of the squad
  (BASE.mgs || []).forEach((g, i) => { const T = mates.length ? mates[(mates.length * 2 - 1 - i) % mates.length] : S.guardT, u = new Unit(T, "blue", ["BRICK", "DUTCH", "MOOSE", "SPARKY", "TEX", "BISCUIT"][i % 6], g.man.clone(), g.yaw);
    u.crew = true; u.ai.gunner = g; u.ai.post = g.man.clone(); g.crew = u; });
  const red = reds[0]; S.reds = reds;
  // the hostiles, at the corners of the houses and behind the sandbags, facing south
  const nRed = ORDER.hostiles || 14 + ORDER.diff * 3;
  // (seven in ten at the windows inside the houses, front and back, the rest outside at the corners and the bags)
  // (defending a town of the war: the town is yours, the base in it; they come at it from the north and round the sides)
  if (DEFENDING) { attackers(reds, nRed); return; }
  const sh = a => a.sort(() => Math.random() - 0.5), inner = sh(COVER.filter(c => c.in && c.p.z > -75 && c.p.z < 60)), outer = sh(COVER.filter(c => !c.in && c.p.z > -75 && c.p.z < 45));
  const posts = inner.slice(0, Math.round(nRed * 0.7)).concat(outer, inner.slice(Math.round(nRed * 0.7))), taken = [];
  for (const c of posts) { if (taken.length >= nRed) break; if (taken.some(t => t.distanceTo(c.p) < (c.in ? 2.2 : 9))) continue; taken.push(c.p); }
  taken.length = Math.min(taken.length, nRed);
  taken.forEach((p, i) => { const cv = COVER.find(c => c.p === p), u = new Unit(reds[i % reds.length], "red", "HOSTILE", p, cv && cv.in ? (cv.face ?? cv.in.ry) + (Math.random() - 0.5) * 0.5 : Math.PI + (Math.random() - 0.5) * 0.8); u.ai.post = p.clone(); u.ai.house = !!(cv && cv.in); u.crouch = !!COVER.find(c => c.p === p && c.low);
    u.ai.flank = i % 3 === 1; });
  // the compound's garrison, if the town has one: a man on each machine gun, and the rest at the building's windows
  // and the yard's sandbags. They guard it: none of them goes outside its walls
  if (COMPOUND.on) {
    for (const g of COMPOUND.mgs) { const u = new Unit(reds[0], "red", "MG GUNNER", g.man.clone(), g.yaw); u.ai.gunner = g; u.ai.compound = true; u.ai.post = g.man.clone(); g.gunner = u; }
    const inside = sh(COVER.filter(c => c.in && inCompound(c.p.x, c.p.z))).map(c => [c.p, (c.face ?? c.in.ry)]).concat(sh(COMPOUND.posts.slice()).map(p => [p, Math.PI]));
    const n = Math.min(inside.length, 9 + ORDER.diff * 3);
    for (let i = 0; i < n; i++) { const [p, yaw] = inside[i], u = new Unit(reds[(i + 1) % reds.length], "red", "HOSTILE", p.clone(), yaw + (Math.random() - 0.5) * 0.4);
      u.ai.post = p.clone(); u.ai.house = true; u.ai.compound = true; }
  }
  // the order's own business: a commander among them, or a cache of weapons beside one of the houses
  const reds0 = units.filter(u => u.team === "red");
  if (ORDER.kind === "hvt" && reds0.length) { const u = reds0.sort((a, b) => b.pos.z - a.pos.z)[0]; u.name = "COMMANDER"; u.hp = 160; u.ai.flank = false; S.hvt = u; }
  if (ORDER.kind === "raid") cache();
}
// the attack on a town you hold: the first wave out in the fields to the north, a few working round the flanks, all
// coming on into the streets; then the waves after it (wave2, wave3) as before
function attackers(reds, n) {
  toast(`HOLD ${(Q.get("name") || "THE TOWN").toUpperCase()}. THEY'RE COMING FROM THE NORTH`);
  for (let i = 0; i < n; i++) {
    const flank = i % 4 === 3, side = i % 8 === 3 ? -1 : 1;
    const z = flank ? 40 + Math.random() * 60 : 150 + Math.random() * 60, x = flank ? side * (110 + Math.random() * 40) : roadX(z) + (Math.random() - 0.5) * 120;
    const u = new Unit(reds[i % reds.length], "red", "HOSTILE", new THREE.Vector3(x, 0, z), flank ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.PI);
    u.ai.alert = 25; u.ai.heard = new THREE.Vector3(roadX(0) + (Math.random() - 0.5) * 40, 0, -10 + Math.random() * 50); u.ai.flank = flank;
    // (they come on by bounds, cover to cover, at where the squad is: in no hurry all at once)
    u.ai.push = true; u.ai.react = 0.5; u.ai.goalT = 1 + Math.random() * 10;
  }
}
// the weapons cache: crates under a tarp at a corner of a house in the village
function cache() {
  const spots = COVER.filter(c => c.p.z > -60 && c.p.z < 40 && HOUSES.some(h => h.distanceTo(c.p) < 9)), c = spots[Math.floor(Math.random() * spots.length)] || COVER[0];
  const g = new THREE.Group(); g.position.copy(c.p); g.position.y = height(c.p.x, c.p.z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4d5536, roughness: 0.85 }), tarp = new THREE.MeshStandardMaterial({ color: 0x3b4230, roughness: 0.95, side: THREE.DoubleSide });
  for (const [x, y, z, w, h, d] of [[0, 0.2, 0, 1.1, 0.4, 0.55], [0.05, 0.6, 0.02, 1.1, 0.4, 0.55], [0, 0.2, 0.62, 1.1, 0.4, 0.55], [0.9, 0.15, 0.3, 0.6, 0.3, 0.4]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); }
  const t = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.3, 6, 6), tarp); t.rotation.x = -Math.PI / 2 + 0.25; t.position.set(0.1, 0.86, 0.25);
  { const a = t.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, -Math.abs(a.getX(i)) * 0.35 - Math.random() * 0.05); t.geometry.computeVertexNormals(); }
  t.castShadow = true; g.add(t); scene.add(g);
  S.cache = { g, p: g.position.clone(), hold: 0, fuse: 0, gone: false };
}
// the player's two guns, from the loadout, full; the primary in his hands
function issue() {
  const u = player; u.arms = [arm(LOADOUT.primary, LOADOUT.pAtt), arm(LOADOUT.secondary, LOADOUT.sAtt)].concat(LOADOUT.special ? [Object.assign(arm(LOADOUT.special, LOADOUT.xAtt || defaultAtt(LOADOUT.special)), { bag: true })] : []); u.wi = 0; u.reload = 0;
  u.op.slung && u.op.slung.parent && u.op.slung.parent.remove(u.op.slung); u.op.slung = null;
  u.op.setWeapon(LOADOUT.primary, LOADOUT.pAtt);
  // (the sidearm's gloves made now, not at the first draw)
  u.op.setWeapon(LOADOUT.secondary, LOADOUT.sAtt); if (LOADOUT.special) u.op.setWeapon(LOADOUT.special, LOADOUT.xAtt || defaultAtt(LOADOUT.special)); u.op.setWeapon(LOADOUT.primary, LOADOUT.pAtt);
}
// (the counter-attack: half by lorry down the north road (missions.js), half on foot from the east, setting out from
// 150 m beyond the easternmost of ours, where none of us can see them start)
function wave3() {
  S.wave3 = true; toast("THEY WANT IT BACK. HOLD THE VILLAGE");
  const n = Math.round((8 + ORDER.diff * 3) * FOES), east = Math.ceil(n / 2); MI.reinforce(n - east);
  const far = Math.min(EDGE - 40, Math.max(170, ...units.filter(u => u.alive && u.team === "blue").map(u => u.pos.x + 150)));
  for (let i = 0; i < east; i++) { const z = 10 + i * 6, u = new Unit(S.reds[i % S.reds.length], "red", "HOSTILE", new THREE.Vector3(far + i * 2, 0, z), -Math.PI / 2);
    u.ai.alert = 30; u.ai.heard = player.pos.clone(); u.ai.push = true; u.ai.flank = i % 3 === 0; }
}
// (the second wave: lorries in from the north edge of the map, the men down off them short of the fight: missions.js)
function wave2() {
  S.wave2 = true; toast("LORRIES ON THE NORTH ROAD. THEY'VE CALLED FOR HELP");
  const big = (ORDER.threats || []).includes("reinforced");
  if (big) { setTimeout(() => meet("reinforced"), 2500); setTimeout(() => { if (!S.over) wave3(); }, 40000); }
  MI.reinforce(Math.round((5 + ORDER.diff * 3) * (big ? 2 : 1) * FOES));
}
// (no one left to fight, and nothing more on the road)
function cleared() {
  CO.clear();
  if (ORDER.kind === "defend" && !S.wave3) setTimeout(wave3, 6000);
  else if (ORDER.kind !== "raid") setTimeout(() => end(true), 1800);
  else if (S.cache && !S.cache.gone) toast("VILLAGE IS CLEAR. NOW BLOW THE CACHE");
}
// every gun the armoury has, laid on its side on the table at the back of the tent, muzzles to the right
async function rackGuns() {
  const R = ARMOURY.rack; if (!R) return;
  const A = await loadOperatorAssets(), keys = [...PRIMARIES, ...SECONDARIES];
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)));
  keys.forEach((k, i) => {
    const { obj } = buildGun(A.guns, k, defaultAtt(k)), w = WEAPONS[k];
    const col = i % 2, row = Math.floor(i / 2), mid = (w.muzzle[2] + (w.butt || -0.1)) / 2;
    obj.quaternion.copy(q); obj.position.set(R.at.x + (col ? 0.78 : -0.78) - mid, R.at.y + 0.035, R.at.z - 0.27 + row * 0.27);
    obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.name === "beam") o.visible = false; } });
    scene.add(obj); onlyNear(obj, obj.position, 30);
  });
}

// ---------------------------------------------------------------------------------------------------- movement
function move(u, dx, dz) {
  const r = 0.32, y0 = u.pos.y + 0.3, y1 = u.pos.y + 1.6;
  let nx = u.pos.x + dx, nz = u.pos.z + dz;
  // (each box pushes the circle out along its shallowest side)
  for (const b of COLLIDE) {
    if (y1 <= b.min.y || y0 >= b.max.y) continue;
    const cx = Math.max(b.min.x, Math.min(nx, b.max.x)), cz = Math.max(b.min.z, Math.min(nz, b.max.z)), ddx = nx - cx, ddz = nz - cz, d2 = ddx * ddx + ddz * ddz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = cx + ddx / d * r; nz = cz + ddz / d * r; }
    else { const o = [nx - b.min.x, b.max.x - nx, nz - b.min.z, b.max.z - nz], m = Math.min(...o);
      if (m === o[0]) nx = b.min.x - r; else if (m === o[1]) nx = b.max.x + r; else if (m === o[2]) nz = b.min.z - r; else nz = b.max.z + r; }
  }
  for (const o of units) { if (o === u || !o.alive || Math.abs(o.pos.y - u.pos.y) > 1.5) continue; const ex = nx - o.pos.x, ez = nz - o.pos.z, d = Math.hypot(ex, ez); if (d < 0.6 && d > 1e-4) { nx = o.pos.x + ex / d * 0.6; nz = o.pos.z + ez / d * 0.6; } }
  if (!u.aboard) [nx, nz] = offVehicles(nx, nz, u.pos.y, r);
  const lim = EDGE; nx = Math.max(-lim, Math.min(lim, nx)); nz = Math.max(-lim, Math.min(lim, nz));
  const moved = Math.hypot(nx - u.pos.x, nz - u.pos.z);
  u.pos.x = nx; u.pos.z = nz; u.pos.y = height(nx, nz, u.pos.y);
  return moved;
}
// the clip for how he's moving: f, s his speed forward and to his right (m/s)
function animate(u, f, s, run, lowered = false) {
  const sp = Math.hypot(f, s);
  u.op.prone = !!u.prone;
  // (crawling: the legs' side-step, laid flat, draws the knees up along the ground in turn)
  if (u.prone) { u.op.play(sp > 0.15 ? "Strafe" : "Idle", sp > 0.15 ? sp / 0.9 : 1); u.op.lower += (0 - u.op.lower) * 0.15; u.op.footfall = 0; u.step += sp * 0.01; if (u.step > 1.6) { u.step = 0; FX.stepSound(u.pos, false, groundAt(u.pos.x, u.pos.z), 0.4); } return; }
  let clip;
  if (u.crouch) clip = sp > (u.gait === "CrouchWalk" ? 0.2 : 0.35) ? "CrouchWalk" : "Crouch";
  else if (sp < (u.gait === "Idle" ? 0.45 : 0.25)) clip = "Idle";
  else if (run) clip = "Run";
  // (walking or side-stepping: changed over only when it's clearly the other, so it doesn't flicker between them)
  else clip = (u.gait === "Strafe" ? Math.abs(s) > Math.abs(f) * 0.75 : Math.abs(s) > Math.abs(f) * 1.4) ? "Strafe" : "Walk";
  // (and on his feet, a new way of moving taken up only once it's been wanted a moment: a frame's stop or start, a
  //  glance, no longer blends a sliver of another clip into his legs — the twitch. Crouching and standing go at once)
  const now = performance.now(), feet = c => c === "Idle" || c === "Walk" || c === "Strafe" || c === "Run";
  if (clip !== u.gait && u.gait && feet(clip) && feet(u.gait)) {
    if (u.gaitWant !== clip) { u.gaitWant = clip; u.gaitSince = now; }
    if (now - u.gaitSince < 130) clip = u.gait;
  } else u.gaitWant = null;
  u.gait = clip;
  const rate = clip === "Run" ? sp / 5.2 : clip === "Strafe" ? -Math.sign(s || 1) * Math.max(sp, 0.6) / 1.6 : clip === "Walk" ? Math.sign(f || 1) * Math.max(sp, 0.5) / 1.5
    : clip === "CrouchWalk" ? Math.sign(f || 1) * sp / 1.3 : 1;
  u.op.play(clip, clip === "Run" ? Math.max(rate, 0.5) : rate);
  u.op.lower += (Math.max(run ? 1 : 0, +lowered) - u.op.lower) * 0.15;
  // (each footfall the clip makes, heard as it lands)
  if (u.op.footfall) { if (sp > 0.3 && !u.op.prone) FX.stepSound(u.pos, run, groundAt(u.pos.x, u.pos.z), u.crouch ? 0.5 : 1); u.op.footfall = 0; }
}

// ---------------------------------------------------------------------------------------------------- bullets
const _ray = new THREE.Ray(), _hit = new THREE.Vector3(), _box = new THREE.Box3();
// what a line from `o` along `d` meets first within `max` metres: a wall, the ground, or a man (skip: who fired)
// a mark where you're looking (ping.js), and to everyone else in the battle
// (a hostile marked, yours or a guest's: for twelve seconds the squad takes him first, whoever of them can see him)
const CALLED = { u: null, until: 0 };
function markSpot() { const m = placePing(); if (!m) return; if (m.u) { CALLED.u = m.u; CALLED.until = S.time + 12; } if (COOP) sendPing(m.p, m.k); }
function markFoeNear(p) { let b = null, bd = 4; for (const r of units) if (r.alive && r.team === "red") { const d = Math.hypot(r.pos.x - p[0], r.pos.z - p[2]); if (d < bd) { bd = d; b = r; } }
  if (b) { CALLED.u = b; CALLED.until = S.time + 12; } }
function cast(o, d, max, skip, withUnits = true) {
  let best = { t: max, kind: null, point: null, normal: new THREE.Vector3(0, 1, 0), unit: null, head: false };
  _ray.set(o, d);
  for (const b of BLOCK) { _box.min.copy(b.min); _box.max.copy(b.max); const p = _ray.intersectBox(_box, _hit); if (!p) continue; const t = p.distanceTo(o);
    if (t < best.t) { best = { t, kind: b.kind, point: p.clone(), normal: boxNormal(p, b), unit: null, head: false }; } }
  // the ground: stepped along, then the crossing found by halves
  { let prev = 0, step = 1.5; for (let t = step; t < best.t; t += step) { const p = o.clone().addScaledVector(d, t);
      if (p.y < height(p.x, p.z)) { let a = prev, b = t; for (let i = 0; i < 10; i++) { const m = (a + b) / 2, q = o.clone().addScaledVector(d, m); if (q.y < height(q.x, q.z)) b = m; else a = m; }
        best = { t: b, kind: "dirt", point: o.clone().addScaledVector(d, b), normal: new THREE.Vector3(0, 1, 0), unit: null, head: false }; break; }
      prev = t; if (t > 40) step = 3; } }
  // (the drones, the tank, the helicopter)
  if (withUnits) for (const T of TARGETS) { if (!T.alive || T === skip) continue; const t = raySphere(o, d, T.pos, T.r);
    if (t !== null && t < best.t) best = { t, kind: "metal", point: o.clone().addScaledVector(d, t), normal: d.clone().negate(), unit: null, head: false, target: T }; }
  if (withUnits) for (const u of units) {
    if (u === skip || !u.alive || u.aboard) continue;   // (whoever is inside a vehicle: it is what is hit)
    const h = u.op.head(new THREE.Vector3()), feet = u.pos.y + (u.prone ? 0 : 0.15), top = u.prone ? u.pos.y + 0.42 : h.y - 0.12;
    // (the head: a ball; the body: an upright capsule)
    const ht = raySphere(o, d, h, 0.13); if (ht !== null && ht < best.t) best = { t: ht, kind: "flesh", point: o.clone().addScaledVector(d, ht), normal: d.clone().negate(), unit: u, head: true };
    const bt = rayCapsule(o, d, u.pos.x, u.pos.z, feet, top, 0.27); if (bt !== null && bt < best.t) best = { t: bt, kind: "flesh", point: o.clone().addScaledVector(d, bt), normal: d.clone().negate(), unit: u, head: false };
  }
  return best;
}
function boxNormal(p, b) { const e = 0.01;
  if (Math.abs(p.x - b.min.x) < e) return new THREE.Vector3(-1, 0, 0); if (Math.abs(p.x - b.max.x) < e) return new THREE.Vector3(1, 0, 0);
  if (Math.abs(p.z - b.min.z) < e) return new THREE.Vector3(0, 0, -1); if (Math.abs(p.z - b.max.z) < e) return new THREE.Vector3(0, 0, 1); return new THREE.Vector3(0, 1, 0); }
function raySphere(o, d, c, r) { const oc = o.clone().sub(c), b = oc.dot(d), q = oc.lengthSq() - r * r, h = b * b - q; if (h < 0) return null; const t = -b - Math.sqrt(h); return t > 0 ? t : null; }
function rayCapsule(o, d, cx, cz, y0, y1, r) {
  const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z; if (a < 1e-8) return null;
  const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, h = b * b - a * c; if (h < 0) return null;
  const t = (-b - Math.sqrt(h)) / a; if (t <= 0) return null; const y = o.y + d.y * t; return y > y0 && y < y1 ? t : null;
}
function fire(u, aimPoint, spread) { if (!u.gun || !(u.gun.quiet < 0.6)) u.shotAt = S.time;
  if (u.reload > 0 || u.cool > 0 || !u.alive || u.switching || u.healing) return false;
  if (u.mag <= 0) { if (u.isPlayer) { FX.clickSound("empty"); u.cool = 0.25; } return false; }
  const st = u.gun;
  // (one of theirs pressed to a wall, his barrel out the other side of it: he can't fire through it from there)
  if (!u.isPlayer) { const e = u.eye, dm = u.op.muzzle(new THREE.Vector3()).sub(e), L = dm.length(); if (L > 0.05 && cast(e, dm.normalize(), L, u, false).point) { u.cool = 0.25; return false; } }
  u.mag--; u.cool = 60 / st.rpm; u.op.kick = 1; u.lastFire = S.time;
  const m = u.op.muzzle(new THREE.Vector3());
  const dir = aimPoint.clone().sub(m).normalize();
  // (the spread: a random turn inside a cone)
  const s = spread + u.bloom; const r1 = Math.random() * Math.PI * 2, r2 = Math.sqrt(Math.random()) * s;
  const side = new THREE.Vector3().crossVectors(dir, UP).normalize(), up2 = new THREE.Vector3().crossVectors(side, dir);
  dir.addScaledVector(side, Math.cos(r1) * r2).addScaledVector(up2, Math.sin(r1) * r2).normalize();
  u.bloom = Math.min(0.035, u.bloom + (u.isPlayer ? 0.0025 : 0.004) * st.recoilK);
  const bore = u.op.aimDir(new THREE.Vector3());
  FX.flash(m, bore, FLASH_SIZE[st.key] || 1, st.flashK); FX.shotSound(m, st, u.isPlayer);
  // the RPG: the rocket goes, the backblast behind; its flight and its warhead are threats.js's
  if (st.kind === "launcher") {
    launchRocket(m.clone(), dir.clone(), u); CO.rpg(u);
    if (u.op.mag) u.op.mag.visible = false;
    FX.column(m.clone().addScaledVector(bore, -1.6), 0.9, 6, 0xb9b3a6); FX.column(m.clone().addScaledVector(bore, -2.8), 1.2, 7, 0xb9b3a6);
    if (u.isPlayer) { S.shots++; VIEW.shake = Math.max(VIEW.shake, 1.2); }
    S.loud = true;
    for (const o of units) if (o.team !== u.team && o.alive && !o.isPlayer && o.pos.distanceTo(m) < 140) { o.ai.alert = Math.max(o.ai.alert, 12); o.ai.heard = m.clone(); }
    return true;
  }
  // (the case, thrown out of the port to his right)
  { const g = u.op.gun.matrixWorld, port = new THREE.Vector3(-0.02, st.kind === "pistol" ? 0.08 : 0.06, st.kind === "pistol" ? 0.05 : 0.04).applyMatrix4(g);
    const right = new THREE.Vector3(-1, 0, 0).transformDirection(g), upv = new THREE.Vector3(0, 1, 0).transformDirection(g);
    FX.brass(port, right, upv, bore.clone().negate(), st.kind); }
  // a shotgun: the other pellets, each its own way inside the choke's cone; this one goes on as the first
  if (st.pellets) for (let k = 1; k < st.pellets; k++) {
    const a1 = Math.random() * Math.PI * 2, a2 = Math.sqrt(Math.random()) * st.choke, pd = dir.clone().addScaledVector(side, Math.cos(a1) * a2).addScaledVector(up2, Math.sin(a1) * a2).normalize();
    const ph = cast(m, pd, 120, u); if (ph.point && Math.random() < 0.5) FX.impact(ph.point, ph.normal, ph.kind);
    const fall = Math.max(0.1, 1 - (ph.t || 120) / 40);
    if (ph.unit) hurt(ph.unit, st.dmgK * fall * (ph.head ? 1.6 : 1), u, false);
    if (ph.target) ph.target.onHit(st.dmgK * fall * 0.3, u, ph.point);
  }
  if (st.pellets) { const a1 = Math.random() * Math.PI * 2, a2 = Math.sqrt(Math.random()) * st.choke; dir.addScaledVector(side, Math.cos(a1) * a2).addScaledVector(up2, Math.sin(a1) * a2).normalize(); }
  const h = cast(m, dir, st.pellets ? 120 : 450, u); DO.shot(m, dir, h.point ? h.t : st.pellets ? 120 : 450);
  const end = h.point || m.clone().addScaledVector(dir, st.pellets ? 120 : 450);
  // (tracers: every other round of theirs, one in three of ours, lit from a few metres out)
  if (Math.random() < (u.team === "red" ? 0.5 : 0.33) && h.t > 12) FX.tracer(m.clone().addScaledVector(dir, u.isPlayer ? 9 : 3), end);
  if (h.point) FX.impact(h.point, h.normal, h.kind);
  coopShot(u, end);
  // (a round past your ear: the snap)
  if (!u.isPlayer && player.alive) { const c = camera.position, toC = c.clone().sub(m), along = toC.dot(dir); if (along > 0 && along < h.t) { const miss = toC.clone().addScaledVector(dir, -along).length(); if (miss < 2.5 && h.unit !== player) FX.snapSound(c); } }
  if (u.isPlayer) S.shots++;
  S.loud = true;
  if (h.unit && h.unit.alive && !h.unit.aboard) { FX.blood(h.point, dir, h.head ? 1.6 : 1); h.unit.lastHit = { dir: dir.clone(), at: h.point.clone(), k: st.pellets ? 0.6 : 1, t: performance.now() }; }
  if (h.unit) hurt(h.unit, st.pellets ? st.dmgK * Math.max(0.1, 1 - h.t / 40) * (h.head ? 1.6 : 1) : h.head ? 100 : dmgAt(st, h.t) * (0.85 + Math.random() * 0.3), u, st.pellets ? false : h.head);
  if (h.target) h.target.onHit(dmgAt(st, h.t) * (st.hard || 1), u, h.point);
  if (u.ai.sniper) meet("snipers");
  // (everyone in earshot knows where the shooting is: ninety metres, or thirty through a suppressor)
  for (const o of units) if (o.team !== u.team && o.alive && !o.isPlayer && o.pos.distanceTo(m) < st.hear) { o.ai.alert = Math.max(o.ai.alert, 12); o.ai.heard = m.clone(); }
  for (const o of units) if (o.team !== u.team && o.alive && !o.isPlayer && o.pos.distanceTo(end) < 6) { o.ai.alert = Math.max(o.ai.alert, 12); o.ai.heard = (st.suppressed ? end.clone().lerp(m, 0.4) : m.clone()); o.ai.suppress = 1.2; CO.say(o, "fire", 0.12); }
  return true;
}
function hurt(v, dmg, by, head = false) {
  if (!v.alive || v.aboard || (v.isPlayer && Q.has("god"))) return;
  if (by && v.team === by.team) return;   // (no friendly fire: rounds that hit your own side do no harm)
  if (by && by.team) { v.hitBy = by; v.hitT = S.time; }   // (who last shot at him: the base's gunners answer it, drive.js)
  // (co-op: a guest's round into the host's men goes to the host; the host's AI hitting a guest goes to that guest)
  if (guestHit(v, dmg, head)) { if (by.isPlayer) { S.hits++; FX.hitSound(); hitMark(false); } return; }
  if (hurtRemote(v, dmg, by, head)) return;
  // (the AI's rounds hurt the squad less than yours hurt them: a few hits to go down, time to get to cover)
  if (v.team === "blue" && !by.isPlayer) dmg *= (v.isPlayer ? 0.4 : 0.35) * (BEGIN ? BEGIN.hurt : 1);
  if (v.ms) dmg *= v.ms.armour;
  // (your own helmet and plates)
  if (v.isPlayer) dmg *= head ? GEARK.head : GEARK.body;
  if (MI.missionHurt(v, dmg, head)) return;
  v.hp -= dmg; v.hurtT = 0; if (v.hp > 0 && !v.isPlayer) CO.say(v, "hit", 0.5);
  if (v.isPlayer) { damageFlash(by.pos); v.bleed = Math.min(3, v.bleed + 0.45 + dmg * 0.025); }
  if (by.isPlayer) { S.hits++; FX.hitSound(); hitMark(v.hp <= 0); }
  v.ai.alert = 20; v.ai.heard = by.pos.clone();
  if (v.hp <= 0) kill(v, by, head);
}
function kill(v, by, head = false) {
  if (!v.alive) return;
  // (a ragdoll: pushed by what killed him, if that was just now; down on the ground's own shape; a pool under him once he's still)
  v.alive = false; v.op.ground = v.pos.y; const deadY = v.pos.y; v.op.groundAt = (x, z) => height(x, z, deadY) + 0.06; v.op.onRest = p => FX.pool(p);
  const lh = v.lastHit && performance.now() - v.lastHit.t < 400 ? v.lastHit : null; v.lastHit = null;
  v.op.die(by ? by.pos : null, lh);
  if (v.man) C.fallen(v.man.id);
  feed(by, v); CO.killed(v, by);
  // (paid by the kill: yours and a headshot's more, the squad's less)
  if (by && by.isPlayer && v.team === "red") { S.kills++; by.kills = (by.kills || 0) + 1; if (head) S.heads++; earn(C.PAY.kill + (head ? C.PAY.head : 0), head ? "HEADSHOT" : "KILL"); }
  else if (by && by.remote && v.team === "red") by.kills = (by.kills || 0) + 1;
  else if (by && by.team === "blue" && v.team === "red" && by.man) { by.kills++; S.squadKills++; earn(C.PAY.squad, by.name); }
  if (v.isPlayer) setTimeout(downed, 2400);
  creditRemote(by, head);
  if (GUEST) { updateHud(); return; }
  if (v === S.hvt) { toast("THEIR COMMANDER'S DOWN"); setTimeout(() => end(true), 2200); }
  const left = units.filter(o => o.team === "red" && o.alive && !o.captive).length;
  if (!S.wave2 && left <= 3 && !S.noWave && !CUT) wave2();
  else if (left === 0 && MI.missionClear()) {}
  else if ((S.wave2 || CUT) && left === 0 && !MI.reinforcing()) cleared();
  updateHud();
}
// killed, and the battle goes on: what's been done stays done (the dead stay dead, the objectives met, the pay earned),
// and after a count you're back at the base with your pack made up again from the armoury, even with none of your side
// left in the field. Or leave the battle: it's lost
const REDEPLOY = 10;
function downed() {
  if (S.over || player.alive) return;
  if (document.pointerLockElement) document.exitPointerLock(); IN.fire = IN.aim = false; IN.keys = {};
  let el = $("downed"); if (!el) { el = document.createElement("div"); el.id = "downed";
    el.style.cssText = "position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:radial-gradient(ellipse at center,rgba(60,8,4,.35),rgba(0,0,0,.72));text-align:center;letter-spacing:.2em";
    document.body.appendChild(el); }
  const left = units.filter(u => u.team === "red" && u.alive && !u.captive).length;
  el.innerHTML = `<div><div style="font-size:44px;font-weight:600;color:#e9e3d6">KILLED IN ACTION</div>
    <div style="margin:10px 0 4px;font-size:13px;opacity:.8">THE BATTLE GOES ON WITHOUT YOU FOR NOW. ${left} HOSTILE${left === 1 ? "" : "S"} LEFT, AND EVERYTHING YOU DID STILL COUNTS</div>
    <div style="margin:16px 0 22px;font-size:15px">REDEPLOYING AT THE BASE IN <b id="downedT">${REDEPLOY}</b></div>
    <button id="downedGo" style="font:inherit;font-size:13px;letter-spacing:.2em;padding:10px 18px;margin:0 6px;background:#e9e6df;color:#0b0c0d;border:0;cursor:pointer">REDEPLOY NOW</button>
    <button id="downedQuit" style="font:inherit;font-size:13px;letter-spacing:.2em;padding:10px 18px;margin:0 6px;background:transparent;color:#e9e6df;border:1px solid rgba(255,255,255,.35);cursor:pointer">LEAVE THE BATTLE</button></div>`;
  el.style.display = "grid";
  let t = REDEPLOY; clearInterval(S.downT);
  const go = () => { clearInterval(S.downT); el.style.display = "none"; redeploy(); };
  $("downedGo").onclick = go; $("downedQuit").onclick = () => { clearInterval(S.downT); el.style.display = "none"; end(false); };
  S.downT = setInterval(() => { if (S.over) { clearInterval(S.downT); el.style.display = "none"; return; } if (S.paused) return; t -= 1; const c = $("downedT"); if (c) c.textContent = t; if (t <= 0) go(); }, 1000);
}
function redeploy() {
  if (S.over || player.alive) return;
  const old = player; old.isPlayer = false; old.wasPlayer = true; S.deaths = (S.deaths || 0) + 1;
  const s0 = BASE.spawn; player = new Unit(S.blueT, "blue", "YOU", s0.clone(), 0); player.isPlayer = true; issue();
  VIEW.pitch = 0.02; VIEW.shake = 0;
  // (the pack made up again as it went in, paid for as at the battle's end)
  const rs = C.restock(PACK0); updateMoney(); NADE.left = 2; NADE.smoke = 1;
  toast(`BACK AT THE BASE${rs.cost ? `, PACK RESTOCKED FOR $${rs.cost.toLocaleString("en-US")}` : ""}. THE BATTLE'S STILL GOING`);
  if (COOP) coopRespawn();
  updateHud();
}
// pay in the field: added to what the battle's worth, settled at its end
let earnT = 0;
// (paid the moment it's earned: into the money and the saved game at once, not held for the end of the battle)
function earn(n, why) { PRO.money += n; PRO.earned = (PRO.earned || 0) + n; S.banked = (S.banked || 0) + n; C.save(); const e = $("money"); updateMoney(); const em = e.querySelector("em"); if (em) { em.textContent = `+$${n} ${why}`; em.classList.add("on"); clearTimeout(earnT); earnT = setTimeout(() => em.classList.remove("on"), 1600); } }
function updateMoney() { const e = $("money"); if (!e.firstChild) e.innerHTML = "<b></b><em></em>"; e.querySelector("b").textContent = "$" + (PRO.money + S.pay).toLocaleString("en-US"); }

// ---------------------------------------------------------------------------------------------------- AI
// (the shelter belt along z = -150 hides whoever is behind it from whoever is in front, but at the road's gap)
const BELT = -150;
const visible = (u, o) => { const e = u.eye, c = o.chest;
  if ((e.z - BELT) * (c.z - BELT) < 0) { const t = (BELT - e.z) / (c.z - e.z), x = e.x + (c.x - e.x) * t; if (Math.abs(x - roadX(BELT)) > 4) return false; }
  if (smokeBlocks(e, c)) return false;
  const d = c.clone().sub(e), dist = d.length(); d.normalize(); const h = cast(e, d, dist, u, false); return !h.point; };
const _blind = new THREE.Vector3();
function think(u, dt) {
  const A = u.ai, enemies = u.unarmed ? [] : units.filter(o => o.alive && o.team !== u.team && !o.captive && (!o.aboard || o.isPlayer));
  if (u.team === "blue" && !u.unarmed) for (const T of TARGETS) if (T.alive && T.air && T.team !== "blue") enemies.push(T);
  A.alert = Math.max(0, A.alert - dt); A.suppress = Math.max(0, (A.suppress || 0) - dt);
  const c0 = u.crouch;
  A.think -= dt;
  if (A.think <= 0) {
    A.think = 0.25 + Math.random() * 0.15;
    // the nearest enemy he can see: in front of him, or anywhere once he's alert, or close
    let best = null, bd = 1e9;
    // (by night half as far, but a muzzle flash or a lamp gives a man away as by day)
    const dark = 1 - 0.5 * night(), range = (A.sniper ? 300 : u.team === "red" ? (A.alert > 0 ? 130 : 95) : 120), fwd = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));
    for (const o of enemies) { const d = o.pos.distanceTo(u.pos); if (d > range || d > bd || (dark < 1 && d > range * dark && !(o.shotAt > S.time - 2.5) && !(o.isPlayer && LAMP.on))) continue;
      const to = o.pos.clone().sub(u.pos).setY(0).normalize(); if (to.dot(fwd) < -0.2 && A.alert <= 0 && d > 14) continue;
      // (a man in the open and moving is seen sooner; a crouching one in the grass at long range, later)
      if (d > 70 && o.crouch && o.speed < 0.5 && Math.random() < 0.6) continue;
      if (o.prone && d > 30 && Math.random() < (o.speed < 0.3 ? 0.85 : 0.6)) continue;   // (flat in the grass: hard to pick out)
      if (visible(u, o)) { best = o; bd = d; } }
    { const c = CALLED.u; if (u.team === "blue" && c && c !== best && c.alive && S.time < CALLED.until) { const d = c.pos.distanceTo(u.pos); if (d < range && visible(u, c)) { best = c; bd = d; } } }
    if (best && best !== A.target) { A.react = best === A.foe && S.time - A.foeT < 8 ? 0.1 + Math.random() * 0.15 : ((u.team === "red" ? 0.6 : 0.35) + Math.random() * 0.6 + bd / 200) * (u.ms ? u.ms.react : 1) * (u.team === "red" && BEGIN ? BEGIN.react : 1) + (A.sniper ? 2.5 : 0); A.burst = 0; }
    if (best) { A.lastSeen = best.pos.clone(); A.alert = Math.max(A.alert, 15); A.foe = best; A.foeT = S.time;
      // (the compound doesn't know you're here yet: the man who sees you goes for his radio, intel.js)
      if (u.team === "red" && !S.alarm) radioStart(u); }
    if (best && !A.target) CO.contact(u, best);
    // (he's just seen him: so he sees him. The last look, from before, said otherwise and dropped him the next frame,
    //  ten times a second — each time the body turned to him and back and the legs went from running to walking)
    if (best) { A.sees = true; A.visT = 0.1 + Math.random() * 0.05; }
    A.target = best;
  }
  const T = A.target && A.target.alive ? A.target : null;
  // (his grenade, if he has one: for a man who's just gone out of sight into cover, thrown where he was last seen;
  //  your squad carry one each too, but won't throw it anywhere near one of you)
  const squadMan = u.team === "blue" && !u.isPlayer && !u.remote && !u.crew && !u.captive;
  if ((u.team === "red" || squadMan) && !GUEST && !u.unarmed && !T && A.foe && A.foe.alive && A.lastSeen && S.time - A.foeT < 6
    && !(squadMan && units.some(o => o.team === "blue" && o.alive && o.pos.distanceTo(A.lastSeen) < 10))) {
    if (A.nade === undefined) A.nade = squadMan ? 1 : Math.random() < (BEGIN ? 0.12 : 0.4) ? 1 : 0;
    if (A.nade) { A.nadeT = (A.nadeT === undefined ? 1.5 + Math.random() * 3 : A.nadeT) - dt;
      if (A.nadeT <= 0) { A.nadeT = 6 + Math.random() * 6; const d = A.lastSeen.distanceTo(u.pos);
        if (d > 8 && d < 26 && Math.random() < 0.55 && S.time - (S.lastNade || -99) > 7 && enemyNade(u, A.lastSeen)) { A.nade = 0; S.lastNade = S.time; if (squadMan) toast(`${u.name}: GRENADE OUT`); } } }
  }
  // where to go
  let goal = null, run = false;
  if (u.team === "blue" && A.gunner) {
    // (a gunner of the base: at his gun, or a step off it while you have it; drive.js turns him with it)
    u.crouch = false; u.prone = false;
  } else if (u.team === "blue") {
    const O = S.sq; let dest, low = false;
    if (O.mode === "follow" || u.escort || !player.alive) {
      // (with the squad leader: a slot beside and behind him, turned the way he's going — not the way he's looking, so
      //  turning on the spot to look round doesn't send them all round him; in a fight, the nearest cover to it)
      dest = A.slot.clone().applyAxisAngle(UP, squadHeading()).add(player.pos);
      // (him at a Humvee's wheel and stopped: to her side, to climb in — drive.js board())
      const car = player.aboard; if (car && car.jeep && Math.abs(car.speed) < 1.5) dest = new THREE.Vector3(u.idx % 2 ? -2.3 : 2.3, 0, -0.6).applyAxisAngle(UP, car.yaw).add(car.m.g.position);
      // (him at a helicopter's controls, set down: to her doors, to climb in)
      if (car && car.air && car.vel && Math.hypot(car.vel.x, car.vel.z) < 2.5 && car.m.g.position.y - height(car.m.g.position.x, car.m.g.position.z) < 1.2)
        { dest = new THREE.Vector3((u.idx % 2 ? -1 : 1) * (car.kind === "bird" ? 2.2 : 3), 0, 1).applyQuaternion(car.m.g.quaternion).add(car.m.g.position); dest.y = height(dest.x, dest.z); }
      A.coverT = (A.coverT || 0) - dt;
      if (T && A.coverT <= 0) { A.coverT = 2; A.fcover = bestCover(u, freeList(u, dest, 8), eyeOf(T), false); }
      if (!T && !(A.foe && A.foe.alive && S.time - A.foeT < 8)) A.fcover = null;
      if (A.fcover && A.fcover.p.distanceTo(dest) < 9) { dest = A.fcover.p; low = A.fcover.low; }
    } else { dest = A.spot || u.pos; low = A.spotLow;
      if (T && A.spot && (O.mode === "move" || O.mode === "assault" || O.mode === "clear")) { A.spT = (A.spT || 0) - dt;
        if (A.spT <= 0) { A.spT = 3; if (!shelteredAt(A.spot, eyeOf(T))) { const c = bestCover(u, freeList(u, O.at || A.spot, 12), eyeOf(T), true); if (c) { A.spot = c.p.clone(); A.spotLow = !!c.low; dest = A.spot; low = A.spotLow; } } } } }
    // (an assault goes by bounds: half the squad moves while the other half covers it, in turns every four seconds)
    const hold = (O.mode === "assault" || O.mode === "clear") && T && (u.idx % 2) !== (Math.floor(S.time / 4) % 2);
    // (the flank turned: all of them round the side, then the assault)
    if (O.flank && O.mode === "move" && units.filter(o => o.man && o.alive).every(o => !o.ai.spot || o.ai.spot.distanceTo(o.pos) < 2.5)) { const t = O.flank.target; O.flank = null; S.sq.mode = "move"; player && (S.sq.at = t);
      const mates = units.filter(o => o.man && o.alive); mates.forEach((o, i) => { const c = freeCover(o, t, 14); o.ai.spot = c ? c.p.clone() : t.clone().add(new THREE.Vector3(Math.cos(i * 2) * 2.5, 0, Math.sin(i * 2) * 2.5)); o.ai.spotLow = !!(c && c.low); });
      S.sq.mode = "assault"; toast("WE'RE ROUND THEIR SIDE. GOING IN"); }
    const d = dest.distanceTo(u.pos);
    // (moving off once he's fallen 2.2 m behind his place, and on until he's within a metre of it: no stop-start at the
    //  edge; following, at about your pace, faster the further back he is)
    // (being treated: he stays put, down on a knee, until it's done)
    A.going = !hold && !A.treated && (A.going ? d > (O.mode === "follow" ? 1.0 : 0.5) : d > (O.mode === "follow" ? 2.2 : 0.8));
    if (A.going) { goal = dest; run = d > (T ? (O.mode === "assault" || O.mode === "clear" ? 3 : 16) : 9); A.pace = (O.mode === "follow" || u.escort) && !A.fcover ? Math.min(4.6, 1.2 + d * 0.55) : 0; }
    const pk = d < 1.5 && !A.treated ? peekState(u, T, dt) : (A.up = true, null);
    const wantCrouch = pk !== null ? pk : !!A.treated || (d < 1.5 && (low || !!T)) || (!!T && d < 6 && player.crouch && O.mode === "follow") || (hold && !!T);
    // (and he doesn't bob up and down at the edge of it either: a change of posture holds for a while)
    A.postT = (A.postT || 0) - dt; if (wantCrouch !== u.crouch && A.postT <= 0) { u.crouch = wantCrouch; A.postT = 0.8; }
    u.prone = false;
  } else if (A.sniper || A.gunner || A.perch) {
    // (a sniper stays where he lies; a machine gunner stands to his gun; a man posted on the roof or the stairs of the
    //  open block holds there, down behind the parapet till he has someone to shoot)
    u.crouch = !!A.sniper || (A.perch && (A.crew || !T));
    if (A.perch && !A.crew && !A.sniper) { const pk = peekState(u, T, dt); if (pk !== null) u.crouch = pk; }
  } else if (T || A.alert > 0) {
    // (a hostile engaged moves now and then to another corner or bag-wall near him, away from the side he's taking fire)
    A.goalT -= dt;
    { const foe = T || (A.foe && A.foe.alive && S.time - A.foeT < 8 ? A.foe : null); A.expT = (A.expT || 0) - dt;
      if (foe && !A.goal && A.expT <= 0 && !A.sniper) { A.expT = 1.0;
        if ((T || A.suppress > 0) && S.time - (A.pickAt ?? -9) > 3.5 && !shelteredAt(u.pos, eyeOf(foe))) { A.goalT = 0; A.exposedPick = true; } } }
    if (A.goalT <= 0) { A.goalT = 7 + Math.random() * 9;
      const from = T ? T.pos : (A.heard || u.pos), here = A.post || u.pos;
      const hurtBad = u.hp < 45;
      let opts = COVER.filter(c => c.p.distanceTo(here) < (hurtBad ? 32 : 22) && c.p.distanceTo(from) > 18 && !units.some(o => o !== u && o.alive && o.ai.goal && o.ai.goal.distanceTo(c.p) < 3));
      // (badly hit, he falls back: cover farther from the fight than he is)
      // (a man pushing on takes only cover that brings him closer)
      if (A.push && !hurtBad) opts = COVER.filter(c => c.p.distanceTo(u.pos) < 35 && c.p.distanceTo(from) < u.pos.distanceTo(from) - 10 && c.p.distanceTo(from) > 18 && !units.some(o => o !== u && o.alive && o.ai.goal && o.ai.goal.distanceTo(c.p) < 3));
      if (hurtBad) { const far = opts.filter(c => c.p.distanceTo(from) > u.pos.distanceTo(from) + 5); if (far.length) opts = far; }
      // (a flanker works round the side: cover well off the line between his enemy and where he was)
      else if (A.flank && T) { const base = u.pos.clone().sub(from).setY(0).normalize();
        const side = opts.map(c => { const v = c.p.clone().sub(from).setY(0), dd = v.length(); v.normalize(); return { c, a: Math.acos(Math.max(-1, Math.min(1, v.dot(base)))), dd }; })
          .filter(o => o.a > 0.35 && o.a < 1.3 && o.dd < 60).sort((a, b) => b.a - a.a);
        if (side.length) opts = side.slice(0, 3).map(o => o.c); }
      // (a man posted in a house fights from the houses: to another window, his own or a neighbour's, or he stays put)
      if (A.house && !A.push) { opts = opts.filter(c => c.in || (A.compound && inCompound(c.p.x, c.p.z))); A.goalT += 6; }
      if (A.compound) opts = opts.filter(c => inCompound(c.p.x, c.p.z, -0.5));
      const foeEye = T ? eyeOf(T) : A.lastSeen ? A.lastSeen.clone().setY(A.lastSeen.y + 1.5) : null, pick = foeEye ? bestCover(u, opts, foeEye, !!A.exposedPick) : null;
      if (A.bad && S.time - A.badT < 40) opts = opts.filter(c => !A.bad.some(q => q.distanceTo(c.p) < 1.5));
      A.goal = pick ? pick.p.clone() : A.exposedPick ? null : opts.length ? opts[Math.floor(Math.random() * opts.length)].p.clone() : null; if (A.goal) { A.post = A.goal.clone(); A.pickAt = S.time; A.peekAt = null; A.duck = null; A.peekGo = null; } A.exposedPick = false;
      // (badly hit and getting out, he may put smoke down between him and whoever's shooting at him)
      if (A.goal && hurtBad && T && u.team === "red" && !GUEST && !u.unarmed) { if (A.smokeCan === undefined) A.smokeCan = Math.random() < (BEGIN ? 0.15 : 0.35) ? 1 : 0;
        const dT = T.pos.distanceTo(u.pos); if (A.smokeCan && dT > 10 && dT < 70 && enemyNade(u, u.pos.clone().lerp(T.pos, Math.min(0.5, 7 / dT)), "smoke")) A.smokeCan = 0; }
      // (pushing on over a long open stretch toward you, the same man may put his smoke down across it first)
      else if (A.goal && A.push && T && u.team === "red" && !GUEST && !u.unarmed && A.goal.distanceTo(u.pos) > 15) { if (A.smokeCan === undefined) A.smokeCan = Math.random() < (BEGIN ? 0.15 : 0.35) ? 1 : 0;
        const dT = T.pos.distanceTo(u.pos); if (A.smokeCan && Math.random() < 0.5 && dT > 18 && dT < 70 && enemyNade(u, u.pos.clone().lerp(T.pos, Math.min(0.45, 12 / dT)), "smoke")) A.smokeCan = 0; }
      // (the second wave comes straight on toward the fight)
      if (!A.goal && S.wave2 && u.pos.z > 60) A.goal = (A.heard || player.pos).clone().lerp(u.pos, 0.6);
      // (men landed to attack — off a helicopter — push on at the squad by bounds when there's no cover near to go to,
      //  told by radio where it is; in the open they don't wait to be shot)
      if (A.push) { A.alert = Math.max(A.alert, 20); CO.say(u, "push", 0.25); if (!T) A.heard = player.pos.clone(); A.goalT = Math.min(A.goalT, 4 + Math.random() * 4);
        if (!A.goal) { const at = (T ? T.pos : A.heard).clone(), d = at.distanceTo(u.pos);
          if (d > 25) { A.goal = at.lerp(u.pos, Math.max(0.35, 1 - 22 / d)); A.goal.x += (Math.random() - 0.5) * 8; A.goal.z += (Math.random() - 0.5) * 8; A.goal.y = height(A.goal.x, A.goal.z); } } }
    }
    // (a place he can't get to, round whatever's in the way: after three seconds no nearer he gives it up for another)
    if (A.goal && A.goal !== A.gFor) { A.gFor = A.goal; A.gBest = 1e9; A.gProg = S.time; }
    if (A.goal) { const gd = A.goal.distanceTo(u.pos); if (gd < A.gBest - 0.5) { A.gBest = gd; A.gProg = S.time; }
      else if (S.time - A.gProg > 3) { (A.bad = (A.bad || []).slice(-3)).push(A.goal.clone()); A.badT = S.time; A.goal = null; A.goalT = Math.min(A.goalT, 0.4); } }
    if (A.goal && A.goal.distanceTo(u.pos) > 1) { goal = A.goal; run = true; A.up = true; } else { A.goal = null; const pk = peekState(u, T, dt);
      u.crouch = pk !== null ? pk : !!COVER.find(c => c.low && c.p.distanceTo(u.pos) < 1.5) || u.crouch;
      if (A.peekGo && A.peekGo.distanceTo(u.pos) > 0.3) { goal = A.peekGo; run = false; } }
  }
  // (once he's gone down or come up he stays so a while: no bobbing, unless he's off at a run)
  if (u.crouch !== c0) { if (S.time - (A.postAt ?? -9) < 1.8 && !run) u.crouch = c0; else A.postAt = S.time; }
  // (a grenade at his feet: after a moment to take it in, he's away from it at a run, whatever he was doing)
  if (!A.sniper && !A.gunner && !u.crew && !u.captive) { const gz = nadeNear(u.pos, 7);
    if (!gz) A.nadeSeen = 0; else { A.nadeSeen = (A.nadeSeen || 0) + dt;
      if (A.nadeSeen > (A.nadeReact || (A.nadeReact = 0.25 + Math.random() * 0.5))) { const away = u.pos.clone().sub(gz).setY(0);
        if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
        goal = u.pos.clone().addScaledVector(away.normalize(), 10); goal.y = height(goal.x, goal.z); run = true; u.crouch = false; u.prone = false; A.up = true; A.fleeing = S.time + 0.4; } } }
  // moving
  let f = 0, s = 0;
  // (by the door or the gate if it's that way, and round whatever stands between: nav.js)
  // (the compound's men never leave it)
  if (goal && A.compound && !inCompound(goal.x, goal.z, -0.5)) { goal = null; A.goal = null; }
  if (goal) { goal = via(u, goal); goal = route(u, goal, dt); }
  if (goal) {
    const to = goal.clone().sub(u.pos).setY(0), d = to.length(); to.normalize();
    if (A.stuck > 0) { to.applyAxisAngle(UP, A.stuckDir * (A.path ? 0.5 : 1)); A.stuck -= dt; }
    // (the way he's heading eased round, not jumped, when the route turns a corner or he works round something)
    if (!A.dirS) A.dirS = to.clone(); else { A.dirS.lerp(to, Math.min(1, dt * 7)); if (A.dirS.lengthSq() < 1e-4) A.dirS.copy(to); A.dirS.normalize(); }
    to.copy(A.dirS);
    const sp0 = A.pace || (run ? 4.6 : 2.2);
    if ((!T || run) && u.crouch && (A.postT || 0) <= 0) { u.crouch = false; A.postT = 0.8; }
    // (his speed eased up and down, not switched)
    A.sp = (A.sp || 0) + (sp0 - (A.sp || 0)) * Math.min(1, dt * 4); const sp = A.sp; run = sp > 3.4;
    const moved = move(u, to.x * sp * dt, to.z * sp * dt);
    if (moved < sp * dt * 0.2 && A.stuck <= 0) { A.stuck = 0.8; A.stuckDir = Math.random() < 0.5 ? 1.3 : -1.3; A.repath = true; A.navT = 0; }
    u.speed += (moved / dt - u.speed) * Math.min(1, dt * 8);
    // (he faces where he's going unless there's someone to shoot; running from a grenade he turns his back on it all)
    if (!T || A.fleeing > S.time) turnTo(u, Math.atan2(to.x, to.z), dt * (A.fleeing > S.time ? 9 : 5));
    const fw = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw)), rt = new THREE.Vector3(-Math.cos(u.yaw), 0, Math.sin(u.yaw));
    f = to.dot(fw) * u.speed; s = to.dot(rt) * u.speed;
  } else { A.sp = (A.sp || 0) * Math.max(0, 1 - dt * 6); u.speed *= Math.max(0, 1 - dt * 8); if (u.speed < 0.05) u.speed = 0; move(u, 0, 0); if (!T && A.heard && A.alert > 0) turnTo(u, Math.atan2(A.heard.x - u.pos.x, A.heard.z - u.pos.z), dt * 2); }
  // (the rifle up and the run down to a walk while he's had someone to shoot just now, not only this very frame)
  A.aimT = T ? 0.6 : (A.aimT || 0) - dt;
  animate(u, f, s, run && (!(A.aimT > 0) || A.fleeing > S.time), T || (u.team === "blue" && S.sq.fireT > 0) ? 0 : A.alert > 0 ? 0.35 : 0.6);
  // shooting
  if (A.fleeing > S.time) { u.pitch *= 0.9; }
  else if (T) {
    const c = T.chest, to = c.clone().sub(u.eye); const want = Math.atan2(to.x, to.z);
    turnTo(u, want, dt * 6); u.pitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    A.react -= dt; A.gap -= dt;
    const onTarget = Math.abs(angDiff(u.yaw, want)) < 0.12;
    if (u.mag <= 0 && u.reload <= 0) { u.reload = u.gun.reload + 0.2; u.op.reload(u.reload); FX.reloadSound(u.pos, u.gun.kind, u.reload); CO.say(u, "reload", 0.6); }
    // (the squad holds its fire until the shooting starts: you open it, or they're seen)
    A.visT = (A.visT || 0) - dt; if (A.visT <= 0) { A.visT = 0.1; A.sees = !T.op || visible(u, T); }
    if (!A.sees) { A.target = null; A.think = Math.min(A.think, 0.1); }
    else if (A.react <= 0 && onTarget && A.gap <= 0 && A.up !== false && !(Q.has("noai") && u.team === "red") && (u.team === "red" || S.loud) && !onRadio(u)) {
      if (A.burst <= 0) A.burst = A.sniper ? 1 : 3 + Math.floor(Math.random() * 4);
      if (u.cool <= 0 && fire(u, c, A.sniper ? 0.0025 + (T.speed > 1 ? 0.006 : 0) : ((u.team === "red" ? 0.02 + c.distanceTo(u.pos) * 0.00028 : 0.01 + c.distanceTo(u.pos) * 0.00012) + (T.speed > 1 ? 0.014 : 0) + (A.suppress > 0 ? 0.025 : 0) + (A.blind > S.time ? 0.05 : 0) + (A.shaken > S.time ? 0.045 : 0) + (T.crouch ? 0.006 : 0)) * (u.ms ? u.ms.spread : 1) * (u.team === "red" && BEGIN ? BEGIN.aim : 1))) {
        if (--A.burst <= 0) A.gap = A.sniper ? 3.5 + Math.random() * 3 : 0.45 + Math.random() * 1.0 + (u.team === "red" ? 0.3 : 0); }
    }
  } else if (u.team === "blue" && !u.unarmed && S.sq.fireT > 0) {
    // (suppressing fire: no target of his own, so at the place he was told, a few rounds at a time)
    const c = S.sq.fireAt, to = c.clone().sub(u.eye), want = Math.atan2(to.x, to.z); turnTo(u, want, dt * 6); u.pitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    if (u.mag <= 0 && u.reload <= 0) { u.reload = u.gun.reload + 0.2; u.op.reload(u.reload); FX.reloadSound(u.pos, u.gun.kind, u.reload); CO.say(u, "reload", 0.6); }
    A.gap -= dt; if (A.gap <= 0 && u.cool <= 0 && Math.abs(angDiff(u.yaw, want)) < 0.15 && fire(u, c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 1.2, (Math.random() - 0.5) * 3)), 0.02)) { if (Math.random() < 0.3) A.gap = 0.4 + Math.random() * 0.6; }
  } else if (A.foe && A.foe.alive && A.lastSeen && S.time - A.foeT < 8) { const to = A.lastSeen.clone().sub(u.pos), want = Math.atan2(to.x, to.z); turnTo(u, want, dt * 6); u.pitch *= 0.95;
    // (he lost you into smoke: bursts into it where you were, blind — the smoke hides you, it doesn't stop a round)
    if (u.team === "red" && !u.unarmed && smokeBlocks(u.eye, _blind.copy(A.lastSeen).setY(A.lastSeen.y + 1.2))) {
      if (u.mag <= 0 && u.reload <= 0) { u.reload = u.gun.reload + 0.2; u.op.reload(u.reload); FX.reloadSound(u.pos, u.gun.kind, u.reload); }
      A.gap -= dt; if (A.gap <= 0 && u.cool <= 0 && Math.abs(angDiff(u.yaw, want)) < 0.2 && fire(u, A.lastSeen.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, 0.4 + Math.random() * 1.3, (Math.random() - 0.5) * 5)), 0.035))
        A.gap = Math.random() < 0.22 ? 0.9 + Math.random() * 1.6 : 0.09 + Math.random() * 0.06; } }
  else { u.pitch *= 0.95; }
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
// (eased, and no faster than a man turns: about seven radians a second, so a new direction never snaps him round)
function turnTo(u, want, k) { const d = angDiff(u.yaw, want) * Math.min(1, k), m = Math.max(0.02, k * 1.4); u.yaw += Math.max(-m, Math.min(m, d)); }
// the base's walls: in or out by a gate (the north toward the village, the east onto the road)
const inBase = p => Math.abs(p.x - BASE.x) < BASE.hw && Math.abs(p.z - BASE.z) < BASE.hd;
let GATES = null;
function via(u, goal) {
  // (into a house or out of one: by its door, the step outside it and the one inside)
  { const hu = houseAt(u.pos), hg = houseAt(goal);
    if (hu !== hg) { const H = hu || hg, first = hu ? H.din : H.dout, second = hu ? H.dout : H.din;
      return u.pos.distanceTo(first) > 0.7 && u.pos.distanceTo(second) > first.distanceTo(second) - 0.2 ? first : second; } }
  const a = inBase(u.pos), b = inBase(goal); if (a === b) return goal;
  if (!GATES) GATES = [[0, BASE.hd, 0, 1], [BASE.hw, 3, 1, 0]].map(([gx, gz, nx, nz]) => { const c = new THREE.Vector3(BASE.x + gx, 0, BASE.z + gz), n = new THREE.Vector3(nx, 0, nz);
    const i = c.clone().addScaledVector(n, -1.6), o = c.clone().addScaledVector(n, 2.2); i.y = height(i.x, i.z); o.y = height(o.x, o.z); return { i, o }; });
  const g = GATES.reduce((m, g) => { const c = u.pos.distanceTo(g.i) + g.o.distanceTo(goal); return c < m.c ? { g, c } : m; }, { g: null, c: 1e9 }).g;
  const first = a ? g.i : g.o, second = a ? g.o : g.i;
  return u.pos.distanceTo(first) > 1.0 && u.pos.distanceTo(second) > first.distanceTo(second) - 0.2 ? first : second;
}
// ---- cover that is cover: something solid between him and the man he's fighting, at a crouching man's chest
const _sh = new THREE.Vector3(), _sd = new THREE.Vector3(), _fe = new THREE.Vector3();
// (a man's eye, or a helicopter's middle)
const eyeOf = o => o.eye || o.chest || o.pos;
const groundY = p => { const F = houseAt(p); return F ? F.y : height(p.x, p.z); };
function shelteredAt(p, from, h = 0.85) {
  _sh.set(p.x, groundY(p) + h, p.z); _sd.copy(_sh).sub(from); const d = _sd.length(); if (d < 1) return false; _sd.normalize();
  return !!cast(from, _sd, d - 0.45, null, false).point;
}
// (and he can fight from it: risen there, standing, he sees him)
function firesFrom(p, from, h = 1.58) { _sh.set(p.x, groundY(p) + h, p.z); _sd.copy(from).sub(_sh); const d = _sd.length(); _sd.normalize(); return !cast(_sh, _sd, d - 0.6, null, false).point; }
// the cover not taken by another of his side, within r of p
function freeList(u, p, r) { return COVER.filter(c => c.p.distanceTo(p) < r && !units.some(o => o !== u && o.alive && o.team === u.team && ((o.ai.spot && o.ai.spot.distanceTo(c.p) < 1.5) || (o.ai.fcover && o.ai.fcover.p.distanceTo(c.p) < 1.5) || (o.ai.goal && o.ai.goal.distanceTo(c.p) < 1.5)))); }
// of these, the best against an enemy's eye at `from`: hidden there crouching first, then able to shoot from it, then
// near; the twelve nearest weighed. need: only cover that hides him
function bestCover(u, opts, from, need) {
  let best = null, bs = -1e9;
  for (const c of opts.slice().sort((a, b) => a.p.distanceTo(u.pos) - b.p.distanceTo(u.pos)).slice(0, 12)) {
    if (c.p.distanceTo(from) < 8 || (u.ai.leave && S.time - u.ai.leaveT < 25 && c.p.distanceTo(u.ai.leave) < 2) || (u.ai.bad && S.time - u.ai.badT < 40 && u.ai.bad.some(q => q.distanceTo(c.p) < 1.5))) continue;
    const sh = shelteredAt(c.p, from), fi = firesFrom(c.p, from); if (need && !sh) continue;
    const sc = (sh ? 4 : 0) + (fi ? 2 : 0) + (c.low ? 0.5 : 0) - c.p.distanceTo(u.pos) / 9;
    if (sc > bs) { bs = sc; best = c; } }
  return best;
}
// in cover with an enemy about: down behind it, then up to fire a burst, then down again — down to reload, and longer
// while the rounds are landing round him. Returns whether he crouches, or null: no enemy, or nothing here hides him
function peekState(u, T, dt) {
  const A = u.ai, foe = T || (A.foe && A.foe.alive && S.time - A.foeT < 8 ? A.foe : null);
  // (no one seen yet, but he heard where the shooting is: he times his look over the wall by that)
  const fe = foe && foe.eye ? foe.eye : !foe && A.alert > 0 && A.heard ? _fe.copy(A.heard).setY(A.heard.y + 1.5) : null;
  if (!fe || A.sniper || A.gunner) { A.up = true; A.peekGo = null; return null; }
  if (A.peekAt && u.pos.distanceTo(A.peekAt) > 2.5) { A.peekAt = null; A.duck = null; A.peekGo = null; }
  A.covT = (A.covT || 0) - dt; if (A.covT <= 0) { A.covT = 1.2; const at = A.peekAt || u.pos, ok = shelteredAt(at, fe), lo = ok && firesFrom(at, fe, 1.05);
    if (A.covOk === undefined || (ok === A.covNew && lo === A.lowNew)) { A.covOk = ok; A.lowOk = lo; } A.covNew = ok; A.lowNew = lo;
    // (nothing to crouch behind where he fires from: a step to the side behind the wall, or back into the room, to duck into)
    if (!A.covOk && !A.peekAt && u.speed < 0.5 && u.team === "red") { A.duck = duckSpot(u, fe); if (A.duck) A.peekAt = u.pos.clone(); } }
  if (!A.covOk && !A.duck) { A.up = true; A.peekGo = null; return null; }
  // (a wall he can fire over on one knee: he stays down behind it and fires from there)
  if (A.covOk && A.lowOk && u.team === "blue") { A.up = true; A.peekGo = null; return true; }
  A.peekT = (A.peekT || 0) - dt;
  if (u.reload > 0 && A.up) { A.up = false; A.peekT = Math.max(A.peekT, u.reload + 0.3); }
  if (A.up && T) A.upSaw = true;
  if (A.peekT <= 0) { A.up = !A.up; A.peekT = A.up ? 3.6 + Math.random() * 2.4 : 1.6 + Math.random() * 1.2 + (A.suppress > 0 ? 1.0 : 0); if (A.up) A.think = Math.min(A.think, 0.2);
    // (twice up and nobody to be seen from here: a hostile goes to somewhere he can fight from)
    if (!A.up) { A.blindUps = A.upSaw ? 0 : (A.blindUps || 0) + 1; A.upSaw = false;
      if (A.blindUps >= 2 && u.team === "red" && !A.perch) { A.blindUps = 0; A.leave = u.pos.clone(); A.leaveT = S.time; A.goalT = 0; } } }
  if (!A.covOk) { A.peekGo = A.up ? A.peekAt : A.duck; return false; }
  A.peekGo = null; return !A.up;
}
// a place within a step or two of him, in the same room or out in the same street, that a standing man is hidden in
function duckSpot(u, from) {
  const away = u.pos.clone().sub(from).setY(0).normalize(), side = new THREE.Vector3(-away.z, 0, away.x), H0 = houseAt(u.pos);
  for (const [a, b] of [[0, 0.9], [0, -0.9], [0, 1.4], [0, -1.4], [1.3, 0], [1.0, 1.0], [1.0, -1.0], [2.0, 0]]) {
    const p = u.pos.clone().addScaledVector(away, a).addScaledVector(side, b); if (houseAt(p) !== H0) continue; p.y = groundY(p);
    const o = new THREE.Vector3(u.pos.x, u.pos.y + 1.0, u.pos.z), q = new THREE.Vector3(p.x, p.y + 1.0, p.z), dd = q.clone().sub(o), L = dd.length(); dd.normalize();
    if (cast(o, dd, L + 0.35, u, false).point) continue;
    if (shelteredAt(p, from, 1.3)) return p; }
  return null;
}
// the nearest place to fight from within r of p that no one else of his side has taken
function freeCover(u, p, r) {
  let best = null, bd = r;
  for (const c of COVER) { const d = c.p.distanceTo(p); if (d >= bd) continue;
    if (units.some(o => o !== u && o.alive && o.team === u.team && ((o.ai.spot && o.ai.spot.distanceTo(c.p) < 1.5) || (o.ai.fcover && o.ai.fcover.p.distanceTo(c.p) < 1.5)))) continue;
    best = c; bd = d; }
  return best;
}
// the way the squad is formed up on you: the way you last walked (a few metres of it), not where you look
function squadHeading() {
  const q = S.sq; if (q.head === undefined) { q.head = player.yaw; q.from = player.pos.clone(); }
  const mv = player.pos.clone().sub(q.from).setY(0);
  if (mv.length() > 2.5) { q.head = Math.atan2(mv.x, mv.z); q.from.copy(player.pos); }
  return q.head;
}
// orders to the squad: Z follow me, L move there, T assault there (by bounds), H hold where you are
function order(mode) {
  const mates = units.filter(u => u.team === "blue" && !u.isPlayer && !u.crew && !u.escort && !u.captive && u.alive); if (!mates.length) return;
  if (!LOADOUT.orders.includes(mode)) { toast(`YOUR RADIO CAN'T SEND "${C.ORDERS[mode].name}"`); return; }
  // (suppressing: they stay where they are and fire at the place for eight seconds)
  if (mode === "suppress") { S.sq.fireAt = crosshairPoint(); S.sq.fireT = 8; S.loud = true; toast("PUTTING ROUNDS ON IT. KEEP THEIR HEADS DOWN"); FX.clickSound("empty"); return; }
  let flank = null;
  if (mode === "flank") { const at = crosshairPoint(), d = at.clone().sub(player.pos).setY(0); const side = new THREE.Vector3(-d.z, 0, d.x).normalize();
    // (round whichever side has more to hide behind)
    const score = k => COVER.filter(c => c.p.distanceTo(at.clone().addScaledVector(side, k * 22)) < 14).length;
    flank = { target: at.clone(), side: score(1) >= score(-1) ? 1 : -1 }; mode = "move";
    S.sq.flank = flank; }
  else S.sq.flank = null;
  S.sq.mode = mode; S.sq.at = mode === "move" || mode === "assault" ? (flank ? flank.target.clone().addScaledVector(new THREE.Vector3(-(flank.target.z - player.pos.z), 0, flank.target.x - player.pos.x).normalize(), flank.side * 22) : crosshairPoint()) : null;
  // (no farther than 150 m, and on the map)
  if (S.sq.at) { const at = S.sq.at, d = at.clone().sub(player.pos).setY(0); if (d.length() > 150) at.copy(player.pos).addScaledVector(d.normalize(), 150); at.x = Math.max(-EDGE + 5, Math.min(EDGE - 5, at.x)); at.z = Math.max(-EDGE + 5, Math.min(EDGE - 5, at.z)); }
  for (const u of mates) { u.ai.spot = null; u.ai.fcover = null; }
  if (S.sq.at) { const at = S.sq.at; at.y = height(at.x, at.z);
    mates.forEach((u, i) => { const c = freeCover(u, at, 14);
      if (c) { u.ai.spot = c.p.clone(); u.ai.spotLow = !!c.low; }
      else { const a = i / mates.length * Math.PI * 2; u.ai.spot = at.clone().add(new THREE.Vector3(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5)); u.ai.spotLow = false; } }); }
  if (mode === "hold") for (const u of mates) { u.ai.spot = u.pos.clone(); u.ai.spotLow = false; }
  CO.order(mates, flank ? "move" : mode);
  toast(flank ? "SQUAD, FLANK THEM" : { follow: "SQUAD, ON ME", move: "SQUAD, MOVE UP THERE", assault: "SQUAD, ASSAULT. BOUND FORWARD", hold: "SQUAD, HOLD HERE" }[mode]);
  FX.clickSound("empty");
}

// K: clear the village. The squad goes through it by itself, house by house from the nearest: the men to cover round
// the house, bounding when they're shot at, and on to the next once they're all there and nobody of theirs is left
// within twenty metres of it. Done when every house is clear (or any other order, Z to have them back with you).
function clearVillage() {
  const mates = units.filter(u => u.team === "blue" && !u.isPlayer && !u.crew && !u.escort && !u.captive && u.alive && !u.aboard); if (!mates.length) { toast("NO SQUAD TO SEND"); return; }
  S.sq.mode = "clear"; S.sq.flank = null; S.sq.at = null; S.sq.house = null; S.sq.cleared = S.sq.cleared || [];
  for (const u of mates) { u.ai.spot = null; u.ai.fcover = null; }
  CO.order(mates, "assault"); toast("CLEARING THE HOUSES. ONE AT A TIME"); FX.clickSound("empty"); FX.radioSound();
}
function clearStep(dt) {
  const O = S.sq; if (O.mode !== "clear") return;
  O.clearT = (O.clearT || 0) - dt; if (O.clearT > 0) return; O.clearT = 0.5;
  const mates = units.filter(u => u.team === "blue" && !u.isPlayer && !u.crew && !u.escort && !u.captive && u.alive && !u.aboard); if (!mates.length) { O.mode = "follow"; return; }
  const mid = mates.reduce((a, u) => a.add(u.pos), new THREE.Vector3()).multiplyScalar(1 / mates.length);
  const reds = units.filter(u => u.team === "red" && u.alive);
  // (this house done: every man at his place by it, and no one of theirs alive near it)
  if (O.house) { const h = O.house, there = mates.every(u => !u.ai.spot || u.ai.spot.distanceTo(u.pos) < 3), held = reds.some(r => r.pos.distanceTo(h) < 20);
    if (there && !held) { O.cleared.push(h); O.house = null; } }
  if (!O.house) {
    const left = HOUSES.filter(h => !O.cleared.includes(h));
    if (!left.length) { O.mode = "hold"; for (const u of mates) { u.ai.spot = u.pos.clone(); u.ai.spotLow = false; } toast("THAT'S THE VILLAGE CLEAR"); FX.radioSound(); return; }
    // (the nearest one next, leaning toward the far side so they work on through rather than back)
    O.house = left.reduce((b, h) => { const c = h.distanceTo(mid) - h.z * 0.15; return c < b.c ? { h, c } : b; }, { h: null, c: 1e9 }).h;
    const n = O.cleared.length;
    if (n) toast(`HOUSE CLEAR, MOVING ON (${n} OF ${HOUSES.length})`);
    const at = O.house.clone(); at.y = height(at.x, at.z);
    for (const u of mates) { u.ai.spot = null; u.ai.fcover = null; }
    mates.forEach((u, i) => { const c = freeCover(u, at, 13);
      if (c) { u.ai.spot = c.p.clone(); u.ai.spotLow = !!c.low; }
      else { const a = i / mates.length * Math.PI * 2 + 0.4; u.ai.spot = at.clone().add(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6)); u.ai.spot.y = height(u.ai.spot.x, u.ai.spot.z); u.ai.spotLow = false; } });
  }
}

// ---------------------------------------------------------------------------------------------------- the player
const IN = { keys: {}, fire: false, pull: false, aim: false, dx: 0, dy: 0 };
// (the player's own settings from OPTIONS: how fast the mouse turns him, and how wide he sees, 75 being as it was)
const SET = (() => { const r = (k, lo, hi, d) => { try { const v = +localStorage.getItem(k); return v >= lo && v <= hi ? v : d; } catch { return d; } };
  let inv = false; try { inv = localStorage.getItem("peacekeeper.invert") === "1"; } catch {}
  try { const c = localStorage.getItem("peacekeeper.cross"); if (/^#[0-9a-f]{6}$/i.test(c || "")) document.documentElement.style.setProperty("--cross", c); } catch {}
  return { sens: r("peacekeeper.sens", 20, 300, 100) / 100, fov: r("peacekeeper.fov", 60, 100, 75) / 75, inv: inv ? -1 : 1 }; })();
const VIEW = { yaw: 0, pitch: 0.02, aimK: 0, shake: 0, side: 1, fp: false, fpK: 0, lean: 0 };
// the action wheel (Tab, radial.js): the squad's orders, and first aid
let WH = null;
// (smoke on your word: the nearest man who still has his throws it where you're looking, as far as he can reach)
const smokers = () => units.filter(u => u.team === "blue" && !u.isPlayer && !u.remote && !u.crew && !u.escort && !u.captive && u.alive && !u.unarmed && u.ai && !u.ai.smokeUsed);
function squadSmoke() {
  const ms = smokers(); if (!ms.length) return;
  const dir = camera.getWorldDirection(new THREE.Vector3()), eye = camera.position.clone(), h = cast(eye, dir, 35, player, false);
  const at = h.point ? h.point.clone().addScaledVector(dir, -0.5) : eye.clone().addScaledVector(dir, 35); at.y = height(at.x, at.z);
  const m = ms.sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at))[0], d = m.pos.distanceTo(at);
  if (d < 4) { toast(`${m.name}: THAT'S RIGHT ON TOP OF ME`); return; }
  const far = d > 26; if (far) { const w = at.clone().sub(m.pos).setY(0).normalize(); at.copy(m.pos).addScaledVector(w, 25); at.y = height(at.x, at.z); }
  if (enemyNade(m, at, "smoke")) { m.ai.smokeUsed = true; toast(far ? `${m.name}: SMOKE OUT, AS FAR AS I CAN THROW IT` : `${m.name}: SMOKE OUT`); } else toast(`${m.name}: I CAN'T GET IT THERE FROM HERE`);
}
function wheelNodes() {
  // (flying a helicopter with men aboard: the wheel is how they get out — on parachutes, or down the ropes)
  const A = airDrop();
  if (A) { const who = `${A.n} m${A.n === 1 ? "an" : "en"} aboard · ${Math.round(A.agl)} m up`;
    return [
      { label: "PARACHUTE OUT", short: "JUMP", desc: `Every man out on his parachute. Over 70 m. ${who}`, icon: ICON.squad, off: A.chute, act: () => driveDrop("chute") },
      { label: A.kind === "bird" ? "OFF THE BENCHES" : "FAST-ROPE", short: "ROPE", desc: `Down the ropes, in a hover under 35 m. ${who}`, icon: ICON.assault, off: A.rope, act: () => driveDrop("rope") } ]; }
  const mates = units.filter(u => u.team === "blue" && !u.isPlayer && !u.crew && !u.escort && !u.captive && u.alive).length;
  const orders = Object.keys(C.ORDERS).map(k => { const o = C.ORDERS[k];
    return { label: o.name, short: o.name.replace(" THERE", "").replace(" ME", ""), desc: o.desc, icon: ICON[k],
      off: !mates ? "NO ONE LEFT TO ORDER" : !LOADOUT.orders.includes(k) ? "YOUR RADIO CAN'T DO THAT. THE BARRACKS SELL ONE THAT CAN" : null, act: () => order(k) }; });
  orders.push({ label: "CLEAR THE HOUSES", short: "CLEAR", desc: "The squad goes through the buildings one by one, clearing each.", icon: ICON.assault, off: !mates ? "NO ONE LEFT TO ORDER" : null, act: () => clearVillage() });
  { const sm = smokers().length;
    orders.push({ label: "SMOKE THERE", short: "SMOKE", desc: "The nearest of them throws smoke where you're looking. Each man carries one.", note: sm + (sm === 1 ? " SMOKE LEFT" : " SMOKES LEFT"), icon: ICON.squad,
      off: !mates ? "NO ONE LEFT TO ORDER" : !sm ? "THEY'VE THROWN ALL THEIR SMOKE" : null, act: () => squadSmoke() }); }
  // (looking at one of your men close by and hurt: the first aid is his, from your pack)
  const who = woundedMate();
  const heal = [
    { label: "BANDAGE", desc: who ? `Patches ${who.name} up a little. Two and a half seconds.` : "Stops the bleeding. Two and a half seconds.", note: MED.bandage + " IN THE PACK", icon: ICON.bandage,
      off: !MED.bandage ? "NONE LEFT IN YOUR PACK. THE ARMOURY HAS MORE" : null, act: () => treat("bandage", who) },
    { label: "FIELD DRESSING", short: "DRESSING", desc: who ? `Dresses ${who.name}'s wounds. Four and a half seconds.` : "Heals a wound and stops the bleeding. Four and a half seconds.", note: MED.dressing + " IN THE PACK", icon: ICON.dressing,
      off: !MED.dressing ? "NONE LEFT IN YOUR PACK. THE ARMOURY HAS MORE" : null, act: () => treat("dressing", who) } ];
  return [
    { label: "SQUAD ORDERS", short: "SQUAD", desc: mates ? `${mates} m${mates > 1 ? "en" : "an"} under your command` : "Your squad is gone", icon: ICON.squad, kids: () => orders },
    who ? { label: "TREAT " + who.name, short: "TREAT", desc: `${who.name} · ${Math.round(who.hp)}% · ${MED.bandage} bandage${MED.bandage === 1 ? "" : "s"} · ${MED.dressing} dressing${MED.dressing === 1 ? "" : "s"}`, icon: ICON.heal, kids: () => heal }
      : { label: "FIRST AID", short: "HEAL", desc: `${MED.bandage} bandage${MED.bandage === 1 ? "" : "s"} · ${MED.dressing} dressing${MED.dressing === 1 ? "" : "s"}`, icon: ICON.heal, kids: () => heal } ];
}
function controls() {
  const cv = renderer.domElement;
  WH = wheel($("wheel"));
  WH.onDeny = n => toast(n.off);
  // (shut when the game stops, he's down, or he's in a vehicle)
  setInterval(() => { if (WH.on && (S.paused || S.over || S.armoury || !player.alive || (driving() && !airDrop()))) WH.close(); }, 150);
  addEventListener("keydown", e => {
    // (typing a line of chat: the game's keys are the box's until Enter sends it or Escape drops it)
    if (CH.on) { if (e.code === "Enter") { e.preventDefault(); chatClose(true); } else if (e.code === "Escape") { e.preventDefault(); chatClose(false); } return; }
    if (COOP && e.code === "Enter" && !S.paused && !S.over && !S.armoury) { e.preventDefault(); chatOpen(); return; }
    if (COOP && e.code === "KeyT" && !e.repeat && !S.paused) { talk(true); $("talk").textContent = radioOn() ? "● TALKING · ON THE RADIO" : "● TALKING · NEARBY"; $("talk").classList.add("on"); return; }
    if (COOP && e.code === "BracketLeft" && !e.repeat && !S.paused) { const on = toggleRadio(); radioTag(); toast(on ? "RADIO ON. HOLD T AND EVERYONE ON IT HEARS YOU" : "RADIO OFF. T ONLY REACHES PEOPLE NEAR YOU");
      if ($("talk").classList.contains("on")) $("talk").textContent = on ? "● TALKING · ON THE RADIO" : "● TALKING · NEARBY"; return; }
    if (e.code === "Tab") { e.preventDefault(); if (!e.repeat && !S.paused && !S.over && !S.armoury && player.alive && (!driving() || airDrop())) { if (WH.on) WH.close(); else { WH.open(wheelNodes()); WH.t0 = performance.now(); IN.fire = false; IN.aim = false; } } return; }
    // (in the armoury or at the vehicle tablet: F, tapped, closes it — as Escape does)
    if (S.armoury) { if (e.code === "KeyF" && !e.repeat) { const b = $("armoury").querySelector("[data-close]"); if (b && $("armoury").classList.contains("on")) b.click(); else { const pt = document.querySelector("#portal.on .pt-x"); if (pt) pt.click(); } return; } if (e.code === "Escape") { const b = $("armoury").querySelector("[data-close]"); if (b) b.click(); } return; }
    if (!S.paused) IN.keys[e.code] = true; if (S.paused || S.over || !player.alive) return;
    // C: crouch, or held, down flat; Space: up again
    if (e.code === "KeyC" && !e.repeat && !driving()) { clearTimeout(IN.proneT); const was = player.prone; IN.proneT = setTimeout(() => { player.prone = true; player.crouch = false; IN.proneT = null; }, 330); IN.cTap = () => { if (was) { player.prone = false; player.crouch = true; } else player.crouch = !player.crouch; }; }
    // X: down flat to crawl, or up again from it
    if (e.code === "KeyX" && !e.repeat && !driving() && !player.vault) { player.prone = !player.prone; player.crouch = false; }
    if (e.code === "Space" && !e.repeat && !driving() && !player.vault) { if (player.prone || player.crouch) { player.prone = false; player.crouch = false; } else tryVault(player); }
    if (e.code === "KeyR") reload(player);
    if (e.code === "KeyV") VIEW.side *= -1;
    if (e.code === "KeyZ" && !e.repeat && !driving()) swapSight(player);
    if (e.code === "KeyL" && !e.repeat && !driving() && player.gun.light) { LAMP.on = !LAMP.on; FX.clickSound("empty"); }
    // (Q and E: the camera over the left or the right shoulder; aiming, they lean instead)
    if (e.code === "KeyQ" && !IN.aim) VIEW.side = -1; if (e.code === "KeyE" && !IN.aim) VIEW.side = 1;
    if (e.code === "Digit1") switchTo(0); if (e.code === "Digit2") switchTo(1);
    if (e.code === "Digit3") { if (player.arms[2]) switchTo(2); else toast("NO SPECIAL WEAPON ON YOU. GRAB THE RPG-7 AT THE ARMOURY"); }
    if ((e.code === "Digit4" || e.code === "Digit5") && !e.repeat && !driving() && !ridingNow() && player.alive && !pilotActive() && !NH.code) { const smoke = e.code === "Digit5";
      if ((smoke ? NADE.smoke : NADE.left) > 0) nadeHoldStart(e.code);
      else toast(smoke ? "NO SMOKE LEFT. THE ARMOURY HAS MORE" : "NO GRENADES LEFT. THE ARMOURY HAS MORE, OR YOU GET TWO WHEN YOU REDEPLOY"); }
    if (e.code === "KeyB") { const a = player.arm, m = a.st.modes; if (m.length > 1) { a.mode = m[(m.indexOf(a.mode) + 1) % m.length]; FX.clickSound("empty"); updateHud(); } }
    if (e.code === "KeyF" && !e.repeat && !nearCache() && !MI.missionHere()) { if (doorFirst()) DO.use(player); else startHold(); }
    if (e.code === "KeyG" && !e.repeat && !driving() && player.alive) DO.kick(player);
    if (e.code === "KeyU" && !driving()) callStrike();
    if (e.code === "KeyJ" && driving()) driveDrop();
    if (e.code === "KeyG" && driving()) driveSwap();
    if (e.code === "KeyM" && !e.repeat) toggleMap();
    if (e.code === "KeyN" && !driving() && !e.repeat) callRecon();
    if (e.code === "KeyK" && !driving() && !e.repeat && !GUEST) orderSquadDrone();
    if (e.code === "KeyH" && !e.repeat && !driving()) markSpot();
    // (squad orders and first aid: the TAB wheel only)
  });
  addEventListener("keyup", e => { if (e.code === "KeyT" && COOP) { talk(false); $("talk").classList.remove("on"); } IN.keys[e.code] = false;
    // (Tab held, then let go: the wheel takes the slice leaned into; tapped, it stays open for a click)
    if (e.code === "Tab" && WH.on && WH.t0 && performance.now() - WH.t0 > 280) { WH.t0 = 0; WH.release(); return; } if (e.code === "KeyC" && IN.proneT) { clearTimeout(IN.proneT); IN.proneT = null; IN.cTap && IN.cTap(); } });
  cv.addEventListener("mousedown", e => { if (S.paused || S.over || S.armoury || CH.on) return; if (document.pointerLockElement !== cv) { cv.requestPointerLock(); return; }
    if (WH.on) { if (e.button === 0) WH.click(); if (e.button === 2) WH.back(); return; }
    if (e.button === 0) { IN.fire = true; IN.pull = true; } if (e.button === 2) IN.aim = true; if (e.button === 1) { e.preventDefault(); if (!driving()) markSpot(); } FX.startAudio(); });
  addEventListener("mouseup", e => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.aim = false; });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  addEventListener("mousemove", e => { if (document.pointerLockElement !== cv || CH.on) return; if (WH.on) { WH.move(e.movementX, e.movementY); return; } IN.dx += e.movementX; IN.dy += e.movementY; });
  // the wheel: up into his eyes, down back over his shoulder
  addEventListener("wheel", e => { if (S.paused || S.armoury || WH.on || mapOpen() || Math.abs(e.deltaY) < 4) return; VIEW.fp = e.deltaY < 0; }, { passive: true });   // (not while the map is zoomed with it, or the orders wheel is open)
  document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== cv && !S.over && !S.paused && !S.armoury && player.alive) pause(true); });
  $("resume").addEventListener("click", () => { pause(false); });
  // (the mouse's speed and which way it looks up, from the pause screen too, without leaving the battle; kept for the next)
  { const s = $("pSens"), v = $("pInv"); if (s && v) { s.value = Math.round(SET.sens * 100); v.value = SET.inv < 0 ? "1" : "0";
    s.addEventListener("input", () => { SET.sens = +s.value / 100; try { localStorage.setItem("peacekeeper.sens", s.value); } catch {} });
    v.addEventListener("change", () => { SET.inv = v.value === "1" ? -1 : 1; try { localStorage.setItem("peacekeeper.invert", v.value); } catch {} }); } }
  $("leave").addEventListener("click", () => leave());
  $("again").addEventListener("click", () => location.reload());
  $("back").addEventListener("click", () => leave());
}
// ---- chat (co-op): Enter opens the line, Enter sends it; the last lines stay a while, then fade
const CH = { on: false };
function chatOpen() {
  CH.on = true; IN.keys = {}; IN.fire = IN.aim = false; const box = $("chatIn"); box.value = ""; $("chat").classList.add("typing"); box.focus();
}
function chatClose(send) {
  const box = $("chatIn"), t = box.value; CH.on = false; $("chat").classList.remove("typing"); box.blur();
  if (send && t.trim()) sendChat(t);
  if (!S.paused && !S.over) renderer.domElement.requestPointerLock();
}
function chatLine(name, text, mine = false) {
  const row = document.createElement("div"); row.className = "cl" + (mine ? " me" : "");
  const b = document.createElement("b"); b.textContent = name; const sp = document.createElement("span"); sp.textContent = text; row.append(b, sp);
  const log = $("chatLog"); log.append(row); while (log.children.length > 8) log.firstChild.remove();
  setTimeout(() => row.classList.add("old"), 12000);
}
function leave() { location.href = "index.html" + (Q.has("mute") ? "?mute" : ""); }
function pause(on, first = false, quiet = false) {
  S.paused = on; $("pause").classList.toggle("on", on); if (on) { IN.keys = {}; IN.fire = IN.aim = false; }
  $("pauseTitle").textContent = first ? VILLAGE : "PAUSED"; $("resume").textContent = first ? "DEPLOY" : "RESUME";
  { const k = $("pauseKeys"), b = $("keysMore"); if (k && b && !b.onclick) { let all = false; try { all = localStorage.getItem("peacekeeper.allkeys") === "1"; } catch {}
      const set = v => { all = v; k.classList.toggle("all", v); b.textContent = v ? "FEWER ‹" : "ALL CONTROLS ›"; try { localStorage.setItem("peacekeeper.allkeys", v ? "1" : "0"); } catch {} };
      set(all); b.onclick = e => { e.stopPropagation(); set(!all); }; } }
  { const l = $("pLook"); if (l) l.style.display = first ? "none" : "flex"; }
  $("pauseSub").textContent = first ? `${SECTOR} SECTOR, ${MISSION.name}: ${MISSION.text.toUpperCase()}` : "";
  if (!on) { FX.startAudio(); if (!quiet) renderer.domElement.requestPointerLock(); if (!S.started) { S.started = true; S.t0 = performance.now(); watchSpeed(renderer);
    // (an easier battle for someone new: said once he's in it, not under the loading screen where no one saw it)
    if (BEGIN) setTimeout(() => toast(`${BEGIN.name} LEVEL: THERE ARE FEWER OF THEM, AND THEY'RE WORSE SHOTS. YOU CAN TURN IT OFF IN OPTIONS`), 1500); } }
  else { IN.fire = IN.aim = false; if (document.pointerLockElement) document.exitPointerLock(); }
}
function reload(u) {
  if (u.reload > 0 || u.switching || u.healing || u.mag >= u.gun.magSize || u.spare <= 0) return;
  u.reload = u.gun.reload; u.op.reload(u.reload); FX.reloadSound(u.pos, u.gun.kind, u.reload, u.isPlayer);
}
// to the other gun: the one in his hands lowered (a rifle slung on his back), the other brought up
function switchTo(i) {
  const u = player; if (i === u.wi || u.switching || u.healing || !u.arms[i]) return;
  u.reload = 0; u.op.rl = null; u.switching = { to: i, t: 0, swapped: false };
}
function updateSwitch(u, dt) {
  const s = u.switching; if (!s) return;
  s.t += dt;
  if (!s.swapped && s.t > 0.28) { s.swapped = true; u.wi = s.to; const a = u.arm; u.op.setWeapon(a.key, a.att, (a.st.kind === "pistol" || s.to === 2) && u.op.kind !== "pistol"); FX.clickSound("empty"); updateHud(); }
  if (s.t > 0.6) u.switching = null;
}
// first aid on himself: a bandage stops the bleeding; a field dressing stops it and closes the wound
function treat(kind, who = null) {
  const u = player; if (u.healing || u.switching || MED[kind] <= 0) return;
  if (who) { if (!who.alive || who.hp >= 100) { toast(`${who.name} ISN'T WOUNDED`); return; }
    if (who.pos.distanceTo(u.pos) > MATE_REACH + 0.5) { toast(`TOO FAR FROM ${who.name}`); return; } }
  else {
    if (kind === "bandage" && u.bleed <= 0 && u.hp >= 100) { toast("NOT BLEEDING"); return; }
    if (kind === "dressing" && u.hp >= 100 && u.bleed <= 0) { toast("NOT WOUNDED"); return; } }
  MED.use(kind); u.reload = 0; u.op.rl = null; u.healing = { kind, t: 0, dur: kind === "bandage" ? 2.4 : 4.5, who }; updateHud();
  if (who) { who.ai.treated = true; toast(`TREATING ${who.name}`); }
}
// one of your men in front of you, near enough to reach, and hurt: the one first aid on the wheel goes to
const MATE_REACH = 3;
function woundedMate() {
  const f = new THREE.Vector3(); camera.getWorldDirection(f); let best = null, bc = Math.cos(0.42);
  for (const m of units) {
    if (m.team !== "blue" || m.isPlayer || m.remote || m.proxy || !m.alive || m.aboard || m.hp >= 100) continue;
    if (m.pos.distanceTo(player.pos) > MATE_REACH) continue;
    const c = m.chest.clone().sub(camera.position).normalize().dot(f); if (c > bc) { bc = c; best = m; } }
  return best;
}
// F is held, never tapped: a bar fills under the crosshair with what it will do, and it's done when the bar is full;
// let go before, and nothing happens
const HOLD_F = 0.65; let fHold = null;
function fWhat() {
  if (S.armoury) return "CLOSING THE ARMOURY";
  if (!driving() && nearArmoury()) return "OPENING THE ARMOURY";
  const dp = drivePrompt(); return dp && dp.includes("<b>F</b>") ? dp.replace(/<[^>]+>/g, "").replace(/^\s*HOLD F\s*/, "") : null;
}
// (in co-op: whether your radio's on, under the talk light — [ to switch it)
function radioTag() { if (!COOP) return; let el = $("radioTag");
  if (!el) { el = document.createElement("div"); el.id = "radioTag"; el.style.cssText = "position:fixed;left:28px;bottom:166px;font-size:10px;letter-spacing:.22em;opacity:.75;pointer-events:none;text-shadow:0 1px 2px #000"; document.body.appendChild(el); }
  const on = radioOn(); el.innerHTML = `<b style="border:1px solid currentColor;padding:0 4px;margin-right:6px">[</b>RADIO ${on ? "ON" : "OFF · NEARBY ONLY"}`; el.style.color = on ? "#cfe3c4" : "#d6a46a"; }
// (a door or a gate in reach, and nothing else F would do here: F is the door's)
function doorFirst() { return !driving() && player.alive && !S.armoury && !nearArmoury() && !drivePrompt() && !!DO.prompt(player); }
function startHold() {
  if (fHold || (player && player.healing)) return;
  const what = fWhat(); if (!what) { driveKey(); return; }
  const t0 = performance.now();
  fHold = setInterval(() => {
    const k = (performance.now() - t0) / 1000 / HOLD_F;
    $("healBar").style.width = Math.min(100, k * 100) + "%"; $("healing").classList.add("on"); $("healLabel").textContent = what;
    if (k >= 1) { stopHold(); if (S.armoury) { const b = $("armoury").querySelector("[data-close]"); if (b) b.click(); } else if (!driving() && nearArmoury()) openArmoury(); else driveKey(); }
  }, 30);
}
function stopHold() { if (!fHold) return; clearInterval(fHold); fHold = null; if (!player.healing) $("healing").classList.remove("on"); }
addEventListener("keyup", e => { if (e.code === "KeyF") stopHold(); if (NH.code && e.code === NH.code) nadeHoldEnd(); });
// (a grenade is thrown when you let go of 4 or 5: a tap lobs it a few metres, held a moment it goes as far as you can throw)
const NH = { code: null, t: 0, bar: null };
const nadePower = () => Math.min(1, 0.15 + (performance.now() - NH.t) / 800);
function nadeHoldStart(code) {
  NH.code = code; NH.t = performance.now(); nadePin();
  if (!NH.bar) { NH.bar = document.createElement("div"); NH.bar.style.cssText = "position:fixed;left:50%;top:calc(50% + 30px);width:60px;height:3px;margin-left:-30px;background:rgba(0,0,0,.45);pointer-events:none;z-index:20;display:none";
    NH.bar.innerHTML = '<i style="display:block;height:100%;width:0;background:#e8dcc0"></i>'; document.body.appendChild(NH.bar); }
  NH.bar.style.display = "block";
  const tick = () => { if (!NH.code) return; NH.bar.firstChild.style.width = (nadePower() * 100).toFixed(0) + "%"; requestAnimationFrame(tick); }; tick();
}
function nadeHoldEnd(cancel) {
  if (!NH.code) return; const code = NH.code, k = nadePower(); NH.code = null; if (NH.bar) NH.bar.style.display = "none";
  if (cancel || !player.alive || driving()) return;
  if (code === "Digit4") { if (throwNade("frag", k, true)) { S.loud = true; updateHud(); } } else if (throwNade("smoke", k, true)) updateHud();
}
addEventListener("blur", () => nadeHoldEnd(true));
addEventListener("blur", stopHold);
function updateHealing(u, dt) {
  const h = u.healing; if (!h) { u.op.hl = null; return; }
  const t0 = h.t; h.t += dt; u.op.hl = { p: Math.min(1, h.t / h.dur), t: h.t, kind: h.kind }; $("healBar").style.width = Math.min(100, h.t / h.dur * 100) + "%";
  // (heard as it's done: the packet torn open, the gauze wound on (twice for a dressing), then taped, or the strap pulled tight)
  const at = k => t0 < h.dur * k && h.t >= h.dur * k, ear = h.who ? h.who.chest : u.chest;
  if (t0 === 0) FX.healSound("tear", ear, 1.1);
  if (at(0.22)) FX.healSound("wrap", ear, 1);
  if (h.kind === "dressing" && at(0.55)) FX.healSound("wrap", ear, 0.9);
  if (at(h.kind === "bandage" ? 0.78 : 0.84)) FX.healSound(h.kind === "bandage" ? "tape" : "velcro", ear, 1.1);
  // (treating one of your men: he must stay alive and within reach, or it stops — the packet back in your pack)
  if (h.who && (!h.who.alive || h.who.pos.distanceTo(u.pos) > MATE_REACH + 1)) { h.who.ai.treated = false; u.healing = null; C.place(PRO.pack, { kind: h.kind }); C.save();
    toast(h.who.alive ? `${h.who.name} GOT TOO FAR AWAY, SO YOU STOPPED` : `${h.who.name} IS GONE`); $("healing").classList.remove("on"); updateHud(); return; }
  if (h.t >= h.dur && h.who) { const m = h.who; m.ai.treated = false; m.hp = Math.min(100, m.hp + (h.kind === "bandage" ? 20 : 55)); u.healing = null;
    toast(`${m.name}'S ${h.kind === "bandage" ? "PATCHED UP" : "WOUNDS ARE DRESSED"}, ${Math.round(m.hp)}%`); updateHud(); return; }
  if (h.t >= h.dur) { u.bleed = 0; u.hp = Math.min(100, u.hp + (h.kind === "bandage" ? 10 : 45)); u.healing = null; toast(h.kind === "bandage" ? "BLEEDING STOPPED" : "WOUND DRESSED"); updateHud(); }
}
// ---- over the cover: SPACE beside or in front of something low (a fence, sandbags, a concrete block, a crate, a wall
// to the waist or chest) takes him over it, a hand on the top and the legs swung across, landing on the far side. Not a
// house's wall, nothing above 1.45 m, nothing deeper than 1.25 m, and only where there's room to land
const VAULT = { reach: 1.0, high: 1.45, deep: 1.25 };
function lowTop(x, z, g) {
  // (-Infinity: nothing here. The ground's height can be below zero, so a top can be too)
  let top = -Infinity;
  for (const b of COLLIDE) {
    if (x < b.min.x - 0.04 || x > b.max.x + 0.04 || z < b.min.z - 0.04 || z > b.max.z + 0.04) continue;
    if (b.max.y <= g + 0.25 || b.min.y > g + 1.6) continue;
    if (b.max.y - g > VAULT.high) return Infinity;
    top = Math.max(top, b.max.y);
  }
  return top;
}
function vaultAlong(u, dir) {
  const g = u.pos.y; let enter = -1, leave = -1, top = -Infinity;
  for (let t = 0.08; t <= VAULT.reach + VAULT.deep + 0.2; t += 0.04) {
    const h = lowTop(u.pos.x + dir.x * t, u.pos.z + dir.z * t, g);
    if (h === Infinity) return null;
    if (h > -Infinity) { if (enter < 0) { if (t > VAULT.reach) return null; enter = t; } top = Math.max(top, h); }
    else if (enter >= 0) { leave = t; break; }
  }
  if (enter < 0 || leave < 0 || leave - enter > VAULT.deep) return null;
  const land = leave + 0.4, lx = u.pos.x + dir.x * land, lz = u.pos.z + dir.z * land, ly = height(lx, lz, g);
  if (Math.abs(ly - g) > 0.8 || Math.abs(lx) > EDGE || Math.abs(lz) > EDGE) return null;
  // (room to land: nothing at his body's height where his feet come down)
  for (const b of COLLIDE) { if (ly + 1.6 <= b.min.y || ly + 0.3 >= b.max.y) continue;
    const cx = Math.max(b.min.x, Math.min(lx, b.max.x)), cz = Math.max(b.min.z, Math.min(lz, b.max.z)); if (Math.hypot(lx - cx, lz - cz) < 0.3) return null; }
  return { to: new THREE.Vector3(lx, ly, lz), top, depth: leave - enter, dir: dir.clone() };
}
function tryVault(u) {
  if (!u.alive || u.healing || u.aboard) return false;
  const fw = new THREE.Vector3(Math.sin(VIEW.yaw), 0, Math.cos(VIEW.yaw)), tries = [];
  if (Math.hypot(u.vel.x, u.vel.z) > 0.5) tries.push(new THREE.Vector3(u.vel.x, 0, u.vel.z).normalize());
  tries.push(fw);
  // (beside it, facing along it or away: toward the nearest low thing within reach)
  let best = null, bd = 0.9;
  for (const b of COLLIDE) { if (b.max.y <= u.pos.y + 0.25 || b.max.y - u.pos.y > VAULT.high || b.min.y > u.pos.y + 1.6) continue;
    const cx = Math.max(b.min.x, Math.min(u.pos.x, b.max.x)), cz = Math.max(b.min.z, Math.min(u.pos.z, b.max.z)), d = Math.hypot(cx - u.pos.x, cz - u.pos.z);
    if (d < bd && d > 1e-3) { bd = d; best = new THREE.Vector3(cx - u.pos.x, 0, cz - u.pos.z).normalize(); } }
  if (best) tries.push(best);
  for (const d of tries) { const v = vaultAlong(u, d); if (!v) continue;
    u.vault = { t: 0, dur: 0.42 + v.depth * 0.22 + Math.max(0, v.top - u.pos.y - 0.9) * 0.35, from: u.pos.clone(), ...v };
    u.crouch = u.prone = false; FX.stepSound(u.pos, true, groundAt(u.pos.x, u.pos.z));
    return true; }
  return false;
}
// (the vault itself: along and up over the top, the feet clearing it with the legs tucked, down onto the far side)
function vaultStep(u, dt) {
  const v = u.vault; v.t += dt;
  const k = Math.min(1, v.t / v.dur), e = k * k * (3 - 2 * k);
  const base = v.from.y + (v.to.y - v.from.y) * e, lift = Math.max(0, v.top - 0.42 - Math.max(v.from.y, v.to.y));
  u.pos.lerpVectors(v.from, v.to, e); u.pos.y = base + Math.sin(Math.PI * Math.min(1, k * 1.08)) * (lift + 0.12);
  u.vel.copy(v.dir).multiplyScalar(k < 1 ? 2.6 : 1.2); u.speed = 2.6;
  if (k >= 1) { u.vault = null; u.pos.y = height(u.pos.x, u.pos.z, v.to.y); FX.stepSound(u.pos, true, groundAt(u.pos.x, u.pos.z), 1.5); }
}

function playerUpdate(dt) {
  const u = player; if (!u.alive) { u.op.update(dt); return; }
  // (flying the FPV: the mouse and the keys are its; he crouches where he is)
  if (pilotActive()) { pilotSteer(IN, dt); IN.dx = IN.dy = 0; IN.fire = IN.aim = false; u.crouch = true; }
  // (in a vehicle: the tank's turret follows the view; the helicopter took the mouse for her cyclic in driveUpdate)
  if (driving()) { if (!u.aboard.air) { VIEW.yaw -= IN.dx * 0.0022 * SET.sens * (IN.aim ? 0.3 : 1); VIEW.pitch = Math.max(-0.5, Math.min(0.6, VIEW.pitch - IN.dy * SET.inv * 0.0022 * SET.sens * (IN.aim ? 0.3 : 1))); } IN.dx = IN.dy = 0; return; }
  const st = u.gun;
  const sens = 0.0022 * SET.sens * (IN.aim ? 0.55 / Math.max(1, st.zoom * (VIEW.fpK > 0.5 || st.scope ? 0.6 : 0.3)) : 1);
  VIEW.yaw -= IN.dx * sens; VIEW.pitch = Math.max(-1.2, Math.min(1.1, VIEW.pitch - IN.dy * SET.inv * sens)); IN.dx = IN.dy = 0;
  if (u.vault) { vaultStep(u, dt); u.yaw = VIEW.yaw; u.pitch = VIEW.pitch;
    const fwv = new THREE.Vector3(Math.sin(VIEW.yaw), 0, Math.cos(VIEW.yaw)), rtv = new THREE.Vector3(-Math.cos(VIEW.yaw), 0, Math.sin(VIEW.yaw));
    u.crouch = !!u.vault; animate(u, u.vel.dot(fwv), u.vel.dot(rtv), false, 1); u.crouch = false; plant(u, dt); return; }
  const k = pilotActive() ? {} : IN.keys, fwdIn = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), sideIn = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
  const busy = !!(u.healing || u.switching);
  const run = (k.ShiftLeft || k.ShiftRight) && fwdIn > 0 && !IN.aim && !IN.fire;
  if (run) u.crouch = u.prone = false;
  const sp = run ? 5.6 : u.prone ? 0.75 : u.crouch ? 1.5 : IN.aim ? 2.0 : u.healing ? 1.4 : 2.8;
  const len = Math.hypot(fwdIn, sideIn) || 1;
  const fw = new THREE.Vector3(Math.sin(VIEW.yaw), 0, Math.cos(VIEW.yaw)), rt = new THREE.Vector3(-Math.cos(VIEW.yaw), 0, Math.sin(VIEW.yaw));
  const want = fw.clone().multiplyScalar(fwdIn / len * sp).addScaledVector(rt, sideIn / len * sp);
  u.vel.lerp(want, Math.min(1, dt * 10));
  const moved = move(u, u.vel.x * dt, u.vel.z * dt); u.speed = moved / dt;
  u.yaw = VIEW.yaw; u.pitch = VIEW.pitch;
  // (the gun up only while he's aiming or shooting; otherwise at the low ready)
  // (through his own eyes the rifle stays up, pointing where he looks: lowered only to run, heal or change guns)
  const ready = IN.aim || IN.fire || S.time - (u.lastFire ?? -9) < 1.2 || VIEW.fpK > 0.5;
  animate(u, u.vel.dot(fw), u.vel.dot(rt), run, busy && (u.healing || (u.switching && u.switching.t < 0.45)) ? 1 : ready ? 0 : 0.55);
  plant(u, dt);
  VIEW.aimK += ((IN.aim && !busy && !run ? 1 : 0) - VIEW.aimK) * Math.min(1, dt * Math.min(22, 3.9 / handling(st).ads));
  // leaning (Q left, E right): not running; not into a wall (a line from his chest out to where his head would go)
  { let want = run || !IN.aim ? 0 : (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0);
    if (want) { const side = new THREE.Vector3(Math.cos(VIEW.yaw), 0, -Math.sin(VIEW.yaw)).multiplyScalar(-want), c = u.chest; const h = cast(c, side, 0.75, u, false); if (h.point) want *= Math.max(0, (h.t - 0.25) / 0.5); }
    VIEW.lean += (want - VIEW.lean) * Math.min(1, dt * 9); u.op.tilt = VIEW.lean; }
  updateSwitch(u, dt); updateHealing(u, dt);
  // firing at what's under the crosshair
  if (u.reload > 0) { u.reload -= dt; if (u.reload <= 0) { swapMag(u); updateHud(); } }
  const semi = u.arm.mode === "semi";
  if (IN.fire && u.reload <= 0 && !busy && (!semi || IN.pull)) {
    if (u.mag <= 0) { if (u.cool <= 0) { reload(u); } }
    else { const aimPt = crosshairPoint(); const spread = (IN.aim ? st.spread : st.hipK) + (u.speed > 0.5 ? 0.008 : 0) * (IN.aim ? 0.4 : 1) - (u.prone ? 0.004 : u.crouch ? 0.002 : 0);
      if (fire(u, aimPt, Math.max(0.0008, spread))) { IN.pull = false; const rk = st.recoilK * (u.prone ? 0.55 : 1) * (u.op.braced ? st.bipod : 1); VIEW.pitch += (0.0045 + Math.random() * 0.002) * rk; VIEW.yaw += (Math.random() - 0.5) * 0.003 * rk; VIEW.shake = Math.min(1.5, rk); } }
  }
  if (!IN.fire) IN.pull = false;
  // wounds: bleeding drains him until it's bandaged; out of the fight, not bleeding, he steadies (up to 60)
  if (u.bleed > 0 && !Q.has("god")) { u.hp -= u.bleed * dt; if (u.hp <= 0) { kill(u, null); return; } }
  u.hurtT += dt; if (u.hurtT > 6 && u.bleed <= 0 && u.hp < 60) u.hp = Math.min(60, u.hp + dt * 4);
}
// the weapon light: a cone from its lamp, the one light moved to whichever gun is out. A man of theirs looking into it
// from close by can't see to shoot straight (S.blind, read where they aim)
const LAMP = { on: false, l: null, o: new THREE.Vector3(), d: new THREE.Vector3() };
// (how shut in he is: of nine looks up and round from his head — straight up and eight about it, halfway to the sky —
//  how many meet a roof, a ceiling or a wall within 14 m. Indoors it's all nine; out in a street, three or four)
const COVER_DIRS = [new THREE.Vector3(0, 1, 0), ...Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.sin(i * Math.PI / 4) * 0.64, 0.77, Math.cos(i * Math.PI / 4) * 0.64).normalize())];
const _co = new THREE.Vector3();
function covered(u) { if (!u || !u.alive || u.aboard) return 0; _co.set(u.pos.x, u.pos.y + 1.5, u.pos.z); let n = 0; for (const d of COVER_DIRS) if (cast(_co, d, 14, u, false).point) n++; return n; }
function updateLamp(dt) {
  // (it comes on by itself where it's dark — as the light goes, or under a roof indoors — and off again in the light;
  //  L still turns it off or on in between)
  if ((LAMP.inT = (LAMP.inT || 0) - dt) <= 0) { LAMP.inT = 0.25; const c = covered(player); LAMP.in = c >= 8 ? true : c <= 6 ? false : !!LAMP.in; }
  { const n = night(), dk = n > 0.55 || LAMP.in ? 1 : n < 0.4 ? 0 : LAMP.dk; if (dk !== LAMP.dk) { if (LAMP.dk !== undefined || dk) LAMP.on = !!dk; LAMP.dk = dk; } }
  const u = player, st = u.gun, info = u.op.info, on = LAMP.on && u.alive && !!st.light && !!info.lamp && !driving() && !u.aboard && u.op.lower < 0.8;   // (at the low ready too: off only with the gun right down)
  if (info.lamp) info.lamp.material.emissiveIntensity = on ? 6 : 0.06;
  if (!LAMP.l) { if (!on) return; LAMP.l = new THREE.SpotLight(0xf2f6ff, 0, 60, 0.3, 0.55, 1.4); LAMP.l.castShadow = false; scene.add(LAMP.l, LAMP.l.target); }
  LAMP.l.intensity = on ? 130 * st.light : 0; LAMP.l.distance = 34 * st.light; LAMP.l.angle = st.light > 1 ? 0.24 : 0.32; if (!on) return;
  info.lamp.getWorldPosition(LAMP.o); u.op.aimDir(LAMP.d); LAMP.l.position.copy(LAMP.o).addScaledVector(LAMP.d, 0.06); LAMP.l.target.position.copy(LAMP.o).addScaledVector(LAMP.d, 10); LAMP.l.target.updateMatrixWorld();
  { const hw = cast(LAMP.o, LAMP.d, 7, u, false), nd = hw.point ? hw.t : 7, k = Math.min(1, 0.07 + Math.pow(nd / 7, 1.6)); LAMP.k = (LAMP.k ?? k) + (k - (LAMP.k ?? k)) * Math.min(1, dt * 12); LAMP.l.intensity = 130 * st.light * LAMP.k; }
  LAMP.t = (LAMP.t || 0) - dt; if (LAMP.t > 0) return; LAMP.t = 0.2;
  for (const v of units) if (v.team !== u.team && v.alive) { const to = v.chest.sub(LAMP.o), d = to.length(); if (d < 16 * st.light && to.normalize().dot(LAMP.d) > 0.93 && v.ai.target === u) { const h = cast(LAMP.o, to, d, u); if (h.unit === v) v.ai.blind = S.time + 0.6; } }
}
function crosshairPoint() {
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), o = camera.position.clone();
  const start = o.clone().addScaledVector(d, Math.max(0.3, camera.position.distanceTo(player.eye) * 0.9));
  const h = cast(start, d, 450, player); return h.point || o.addScaledVector(d, 450);
}
const _tp = new THREE.Vector3(), _fp = new THREE.Vector3();
const SUN_L = new THREE.Vector3(-60, 90, -50).normalize(), SUN_R = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_L).normalize(), SUN_U = new THREE.Vector3().crossVectors(SUN_L, SUN_R);
function placeCamera(dt) {
  const u = player, a = VIEW.aimK, st = u.gun;
  // first person: chosen with the wheel, or forced while looking through a magnifying scope
  const fpWant = VIEW.fp || (st.scope && IN.aim) || VIEW.squeeze;
  VIEW.fpK += ((fpWant ? 1 : 0) - VIEW.fpK) * Math.min(1, dt * 10); const f = VIEW.fpK;
  const dir = new THREE.Vector3(Math.sin(VIEW.yaw) * Math.cos(VIEW.pitch), Math.sin(VIEW.pitch), Math.cos(VIEW.yaw) * Math.cos(VIEW.pitch));
  const right = new THREE.Vector3(-Math.cos(VIEW.yaw), 0, Math.sin(VIEW.yaw));
  // over the shoulder
  const pivot = new THREE.Vector3(u.pos.x, u.pos.y + (u.prone ? 0.62 : u.crouch ? 1.15 : 1.62), u.pos.z).addScaledVector(right, VIEW.lean * 0.42);
  pivot.y -= Math.abs(VIEW.lean) * 0.06;
  const back = 2.7 - a * 1.15, side = (0.62 + a * 0.1) * VIEW.side;
  _tp.copy(pivot).addScaledVector(dir, -back).addScaledVector(right, side).addScaledVector(UP, 0.12 + a * 0.08);
  if (!u.alive) _tp.copy(pivot).addScaledVector(dir, -4).addScaledVector(UP, 1.5);
  // (pulled in where a wall would come between him and the camera)
  const off = _tp.clone().sub(pivot), dl = off.length(); off.normalize();
  const h = cast(pivot, off, dl + 0.3, u, false); let ct = h.point ? h.t : dl + 0.3;
  if (!u.aboard && u.alive) { _ray.set(pivot, off); const y0 = Math.min(pivot.y, _tp.y) - 0.3, y1 = Math.max(pivot.y, _tp.y) + 0.3;
    // (everything solid to walk into, not only what stops a round: tents, fences, sheds, the doors)
    for (const b of COLLIDE) { if (b.max.y < y0 || b.min.y > y1) continue; _box.min.copy(b.min); _box.max.copy(b.max);
      if (_box.containsPoint(pivot)) { _hit.copy(pivot).addScaledVector(off, 0.05); if (_box.containsPoint(_hit)) ct = 0; continue; }
      const p = _ray.intersectBox(_box, _hit); if (p) { const t = p.distanceTo(pivot) - 0.12; if (t < ct) ct = Math.max(0, t); } }
    for (const o of units) { if (o === u || !o.alive || o.aboard || o.team !== u.team) continue; const t = rayCapsule(pivot, off, o.pos.x, o.pos.z, o.pos.y, o.pos.y + (o.prone ? 0.5 : 1.85), 0.4); if (t !== null && t < ct) ct = Math.max(0, t); } }
  if (ct < dl + 0.3) _tp.copy(pivot).addScaledVector(off, Math.max(0.3, ct - 0.3));
  VIEW.squeeze = !u.alive || u.aboard ? false : ct < 1.0 ? true : ct > 1.5 ? false : !!VIEW.squeeze;
  _tp.y = Math.max(_tp.y, height(_tp.x, _tp.z) + 0.3);
  // through his eyes: down the sights when aiming, just over and left of them from the hip
  const op = u.op;
  if (op.eyeW && u.alive) {
    const hip = op.eyeW.clone().addScaledVector(op.eyeU, st.kind === "pistol" ? 0.08 : 0.085).addScaledVector(op.eyeR, st.kind === "pistol" ? -0.05 : -0.1).addScaledVector(op.eyeF, -0.06);
    // (down the sights: the eye a hand's width behind the rear sight, not pressed against it — the sight then frames the target instead of filling the screen)
    const ads = st.scope ? op.eyeW : op.eyeW.clone().addScaledVector(op.eyeF, st.kind === "pistol" ? 0.02 : -0.09);
    _fp.copy(hip).lerp(ads, a);
    // (steadied: the head's walk and run animation lurched the view every step. The eye's place is kept in the body's
    //  own frame, so turning is instant, and eased there; a still aim settles exactly on the sights)
    const loc = _fp.clone().sub(u.pos).applyAxisAngle(UP, -u.yaw);
    if (!VIEW.fpLoc || VIEW.fpLoc.distanceTo(loc) > 0.6) VIEW.fpLoc = loc.clone();
    else VIEW.fpLoc.lerp(loc, Math.min(1, dt * (a > 0.5 ? 14 : 5)));
    _fp.copy(VIEW.fpLoc).applyAxisAngle(UP, u.yaw).add(u.pos);
  } else _fp.copy(_tp);
  camera.position.lerpVectors(_tp, _fp, f);
  op.hideHead = f > 0.4 && u.alive;
  op.alt = (op.alt || 0) + ((u.arm.alt ? 1 : 0) - (op.alt || 0)) * Math.min(1, dt * 11);
  op.braced = st.bipod < 1 && (u.prone || u.crouch) && u.speed < 0.4;
  VIEW.shake = Math.max(0, VIEW.shake - dt * 10);
  camera.lookAt(camera.position.clone().add(dir));
  op.fpView = f > 0.5;
  // (first aid, through his eyes: the look goes down to his hands at work, and back up when it's done)
  if (u.healing && f > 0.05) { const p = u.healing.t / u.healing.dur, k = Math.min(1, p / 0.12) * Math.min(1, (1 - p) / 0.12); camera.position.addScaledVector(dir, 0.1 * k * f); camera.rotateX(-0.42 * k * f); }
  if (VIEW.kickLook && f > 0.05) { const p = (performance.now() - VIEW.kickLook) / 600; if (p >= 1) VIEW.kickLook = 0;
    else { const k = Math.sin(Math.PI * Math.min(1, p * 1.15)); camera.rotateX(-0.62 * k * f); camera.position.addScaledVector(dir, -0.06 * k * f); } }
  if (VIEW.shake) camera.rotateZ((Math.random() - 0.5) * 0.004 * VIEW.shake);
  if (VIEW.lean) camera.rotateZ(-VIEW.lean * (0.05 + f * 0.13));
  op.fpClip(f > 0.5 && u.alive && !u.aboard ? camera : null);
  const tpFov = (62 - a * 24) * SET.fov, F = 72 * SET.fov, fpFov = F + (F / st.zoom - F) * a;
  camera.fov = tpFov + (fpFov - tpFov) * f; camera.near = f > 0.5 ? 0.02 : 0.08; camera.updateProjectionMatrix();
  // looking through a scope: the scope's picture (its reticle, the black round it) instead of the gun
  const scoped = f > 0.9 && a > 0.85 && st.scope && u.alive;
  op.gun.visible = !scoped && !u.aboard; for (const sd in op.gloves) op.gloves[sd].visible = !scoped && !u.aboard;
  $("scope").className = scoped ? "on " + st.reticle : "";
  if (VIEW.glow !== st.glow) { VIEW.glow = st.glow; document.documentElement.style.setProperty("--glow", st.glow); }
  $("dot").className = f > 0.9 && a > 0.85 && !st.scope && st.reticle ? "on " + st.reticle : "";
  $("cross").style.display = f > 0.5 && a > 0.3 ? "none" : "";
  // the sun's shadow box follows him
  // (moved in whole shadow-map texels across the light's view, so the shadows' edges don't crawl as he moves)
  { const t = new THREE.Vector3(u.pos.x, u.pos.y, u.pos.z + 20), tx = 110 / 4096;
    const a = Math.round(t.dot(SUN_R) / tx) * tx, b = Math.round(t.dot(SUN_U) / tx) * tx, c = t.dot(SUN_L);
    sun.target.position.set(0, 0, 0).addScaledVector(SUN_R, a).addScaledVector(SUN_U, b).addScaledVector(SUN_L, c); }
  sun.position.copy(sun.target.position).add(new THREE.Vector3(-60, 90, -50));
  if (post.sunDir) post.sunDir.copy(sun.position).sub(sun.target.position).normalize();
}
// looking into a scope (anyone's: yours, a squad man's, one on the armoury's table) from close behind it, without
// aiming: its eyepiece shows the view through it — the world drawn from the scope out along the gun, magnified, in a
// dark round with the crosshair. One at a time: the nearest eyepiece turned toward the camera within a metre and a half
const SCV = { rt: null, cam: null, mat: null, list: [], t: 0, on: null, old: null };
const _lp = new THREE.Vector3(), _ln = new THREE.Vector3(), _cd = new THREE.Vector3();
function scopeView(dt) {
  SCV.t -= dt; if (SCV.t <= 0) { SCV.t = 0.5; SCV.list = []; scene.traverse(o => { if (o.name === "scopeLens") SCV.list.push(o); }); }
  if (!SCV.rt) {
    SCV.rt = new THREE.WebGLRenderTarget(384, 384, { type: THREE.HalfFloatType }); SCV.cam = new THREE.PerspectiveCamera(10, 1, 0.9, 900);
    SCV.mat = new THREE.MeshBasicMaterial({ map: SCV.rt.texture }); SCV.cross = { value: 1 };
    SCV.mat.onBeforeCompile = sh => { sh.uniforms.uCross = SCV.cross; sh.fragmentShader = "uniform float uCross;\n" + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 q = vMapUv * 2.0 - 1.0; float r = length(q);
        diffuseColor.rgb *= smoothstep(1.0, 0.78, r) * 0.9;
        float ln = step(abs(q.x), 0.006) * step(0.06, abs(q.y)) + step(abs(q.y), 0.006) * step(0.06, abs(q.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), clamp(ln, 0.0, 1.0) * step(r, 0.9) * uCross); }`); };
  }
  let best = null, bd = 1.5;
  camera.getWorldDirection(_cd);
  for (const l of SCV.list) {
    if (!l.parent) continue; let vis = true; for (let o = l; o; o = o.parent) if (!o.visible) { vis = false; break; } if (!vis) continue;
    l.getWorldPosition(_lp); const d = _lp.distanceTo(camera.position); if (d > bd) continue;
    _ln.set(0, 0, 1).transformDirection(l.matrixWorld);
    const toCam = camera.position.clone().sub(_lp).normalize();
    if (_ln.dot(toCam) < 0.5 || _cd.dot(toCam) > -0.6) continue;
    best = l; bd = d;
  }
  if (SCV.on && SCV.on !== best) { SCV.on.material = SCV.old; SCV.on = null; }
  if (!best) return;
  if (SCV.on !== best) { SCV.old = best.material; best.material = SCV.mat; SCV.on = best; }
  best.getWorldPosition(_lp); _ln.set(0, 0, -1).transformDirection(best.matrixWorld);
  SCV.cam.position.copy(_lp).addScaledVector(_ln, 0.05); SCV.cam.up.set(0, 1, 0).transformDirection(best.parent.matrixWorld);
  SCV.cam.lookAt(_lp.clone().addScaledVector(_ln, 10)); SCV.cam.fov = 34 / (best.userData.zoom || 4);
  // (a magnifier behind a dot: the same view the eye has, three times the size, with no crosshair of its own)
  SCV.cross.value = best.userData.plain ? 0 : 1; if (best.userData.plain) SCV.cam.fov = 2 * Math.atan(0.0152 / Math.max(bd, 0.02)) * 57.3 * 72 / (best.userData.zoom * camera.fov);
  SCV.cam.updateProjectionMatrix();
  best.visible = false; renderer.setRenderTarget(SCV.rt); renderer.render(scene, SCV.cam); renderer.setRenderTarget(null); best.visible = true;
}
// the laser: from its emitter along the bore to what it touches, a red point there
const laserDot = (() => { const m = new THREE.SpriteMaterial({ color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, map: (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 32; const c = cv.getContext("2d"); const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,80,60,.8)"); g.addColorStop(1, "rgba(255,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(cv); })() }); return new THREE.Sprite(m); })();
function updateLaser() {
  const b = player.op.info.beam;
  if (!b || !player.alive || player.op.lower > 0.5 || !player.op.gun.visible) { laserDot.visible = false; if (b) b.visible = false; return; }
  b.visible = true; b.updateWorldMatrix(true, false);
  // (the bore's line from the laser's housing, the beam's parent: the beam itself is turned each frame, below)
  const o = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld), d = new THREE.Vector3(0, 0, 1).transformDirection(b.parent.matrixWorld);
  // (zeroed: the beam laid on the point the rounds go to, the crosshair's, not along the swaying bore — so the dot is
  //  where you hit; the bore's own line only if that point is somewhere the gun isn't pointing at all)
  const ap = crosshairPoint(), to = ap.clone().sub(o); if (to.lengthSq() > 1 && to.normalize().dot(d) > 0.8) d.copy(to);
  const h = cast(o, d, 200, player); const t = h.point ? h.t : 200;
  b.scale.z = t / (b.parent.getWorldScale(new THREE.Vector3()).z || 1);
  b.lookAt(o.clone().add(d)); b.updateWorldMatrix(false, false);
  if (!laserDot.parent) scene.add(laserDot);
  laserDot.material.color.setHex(b.userData.color || 0xff3020); laserDot.visible = !!h.point; if (h.point) { laserDot.position.copy(h.point).addScaledVector(d, -0.02); laserDot.scale.setScalar(0.05 + t * 0.002); }
}

// ---------------------------------------------------------------------------------------------------- the armoury
// a reload: the fullest magazine in the pack into the gun, the one coming out back into its place (with what's left in it)
function swapMag(u) {
  const t = C.MAG_TYPE[u.arm.key], mags = PRO.pack.filter(i => i.kind === "mag" && i.type === t && magRounds(i) > 0);
  // (the special weapon: its next rocket out of its own bag on his back)
  if (u.arm.bag && LOADOUT.rockets > 0) { LOADOUT.rockets--; u.mag = 1; C.save(); return; }
  if (!mags.length) return; mags.sort((a, b) => magRounds(b) - magRounds(a));
  const m = mags[0], r = magRounds(m); m.rounds = u.mag; u.mag = r;
  if (C.MAG_PRICE[t]) PRO.pack.splice(PRO.pack.indexOf(m), 1);   // (a rocket: it's in the tube now, nothing goes back in the pack)
  C.save();
}
// the raid: hold F at the cache to set the charge; ten seconds, then it goes up
const nearCache = () => S.cache && !S.cache.gone && !S.cache.fuse && player.alive && player.pos.distanceTo(S.cache.p) < 2.4;
function plant(u, dt) {
  // (a mission's own work, missions.js: a charge set, leads cut, a man freed; F held beside it)
  { const was = MI.missionHolding(), h = MI.missionHold(dt, IN.keys.KeyF && !busyFor(u) && u.alive); if (h) { $("healBar").style.width = Math.min(100, h.k * 100) + "%"; $("healing").classList.add("on"); $("healLabel").textContent = h.text; } else if (was && !u.healing) $("healing").classList.remove("on"); }
  const K = S.cache; if (!K || K.gone) return;
  if (K.fuse) { K.fuse -= dt; if (K.fuse <= 0) blowCache(); return; }
  if (nearCache() && IN.keys.KeyF && !busyFor(u)) { K.hold += dt; $("healBar").style.width = Math.min(100, K.hold / 3 * 100) + "%"; $("healing").classList.add("on"); $("healLabel").textContent = "SETTING THE CHARGE";
    if (K.hold >= 3) { K.fuse = 10; K.hold = 0; $("healing").classList.remove("on"); toast("CHARGE SET. TEN SECONDS, GET CLEAR!"); FX.clickSound("reload"); } }
  else if (K.hold) { K.hold = 0; if (!u.healing) $("healing").classList.remove("on"); }
}
const busyFor = u => !!(u.healing || u.switching || u.reload > 0);
function blowCache() {
  const K = S.cache; K.gone = true; K.fuse = 0; scene.remove(K.g);
  const p = K.p.clone().add(new THREE.Vector3(0, 0.6, 0));
  FX.flash(p, UP, 9, 3); for (let i = 0; i < 14; i++) { const d = new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize(); FX.impact(p.clone().addScaledVector(d, Math.random() * 1.5), d, i % 2 ? "dirt" : "wood"); }
  FX.shotSound(p, { ...statsFor("svd", defaultAtt("svd")), suppressed: false }, false); FX.shotSound(p, { ...statsFor("g3", defaultAtt("g3")), suppressed: false }, false);
  VIEW.shake = Math.max(VIEW.shake, 1.5 * Math.max(0, 1 - player.pos.distanceTo(p) / 60));
  for (const o of units) if (o.alive) { const d = o.pos.distanceTo(p); if (d < 9) hurt(o, (9 - d) * 22, player); }
  toast("CACHE GONE. NICE WORK"); S.bonus = (S.bonus || 0) + 400; earn(400, "CACHE"); setTimeout(() => end(true), 3500);
}
const nearArmoury = () => player && player.alive && player.pos.distanceTo(ARMOURY.p) < ARMOURY.r;
let ARM = null;
async function openArmoury(fromDeploy = false) {
  S.armoury = true; S.armFromDeploy = fromDeploy; IN.fire = IN.aim = false; IN.keys = {}; if (document.pointerLockElement) document.exitPointerLock();
  const before = JSON.stringify([LOADOUT.primary, LOADOUT.pAtt, LOADOUT.secondary, LOADOUT.sAtt, LOADOUT.special, LOADOUT.xAtt]);
  const A = await loadOperatorAssets();
  ARM = armouryUI($("armoury"), { guns: A.guns, inBattle: true,
    onChange: () => { updateHud(); updateMoney(); },
    onRefill: () => { for (const a of player.arms) a.mag = a.st.magSize; updateHud(); },
    onClose: () => { const now = JSON.stringify([LOADOUT.primary, LOADOUT.pAtt, LOADOUT.secondary, LOADOUT.sAtt, LOADOUT.special, LOADOUT.xAtt]); if (now !== before) reissue(); closeArmoury(); } });
}
function closeArmoury() {
  S.armoury = false; $("armoury").classList.remove("on"); C.save(); PACK0 = JSON.parse(JSON.stringify(PRO.pack));
  // (back at the armoury: two grenades and a smoke in the pack again, whatever you threw)
  if (NADE.left < 2 || NADE.smoke < 1) { NADE.left = 2; NADE.smoke = 1; updateHud(); }
  if (!S.over) { renderer.domElement.requestPointerLock(); if (!S.started) { S.started = true; S.t0 = performance.now(); watchSpeed(renderer); } }
}
// the loadout changed at the armoury: the guns issued again, the one in his hands rebuilt
function reissue() {
  const u = player, held = u.wi; issue();
  if (held === 1 || (held === 2 && u.arms[2])) { u.wi = held; u.op.setWeapon(u.arm.key, u.arm.att, true); }
  updateHud();
}

// ---------------------------------------------------------------------------------------------------- each frame
let lastHud = 0;
let lodN = 0;   // (frames, for what's only looked over every few)
let STEP_DT = 0;   // (tests: __bt.step(n) runs n frames of 1/30 s each, whatever the page's own frame rate)
function frame() {
  const dt = STEP_DT || Math.min(clock.getDelta(), 0.05);
  // (in co-op the war doesn't wait: a man in the pause menu or at the armoury stands where he is while it goes on. It
  //  starts only when the host deploys, though, not behind the battle's opening card; a guest's war is the host's)
  // (hosting with no one in yet: a solo battle, paused by the menu like one)
  const run = COOP ? (GUEST || (S.started && (guestCount() > 0 || (!S.paused && !S.armoury)))) : !S.paused && !S.armoury;
  if (run) {
    S.time += dt; if (S.sq.fireT > 0) S.sq.fireT -= dt;
    driveUpdate(dt, IN); clearStep(dt); coopUpdate(dt); pingUpdate(dt); stepFlags(dt); intelUpdate(dt); navFrame();
    playerUpdate(dt); coopRide();   // (after the player has moved: a rider sat back in his seat)
    for (const u of units) {
      u.cool = Math.max(0, u.cool - dt); u.bloom = Math.max(0, u.bloom - dt * (u.isPlayer && !IN.fire ? 0.08 : 0.04));
      if (u.isPlayer) continue;
      if (!u.alive) { u.op.update(dt); continue; }
      if (u.reload > 0) { u.reload -= dt; if (u.reload <= 0) u.mag = u.gun.magSize; }
      if (u.proxy || u.remote) continue;
      if (u.captive) { animate(u, 0, 0, false, 1); continue; }
      if (!u.aboard) { think(u, dt); DO.aiNear(u); }
    }
    threatUpdate(dt); DO.update(dt); MI.missionUpdate(dt, IN, IN.aim && VIEW.aimK > 0.5); MI.guestStep(dt);
  } else if (COOP) coopUpdate(dt);   // (before the host deploys: still in touch, each other's men where they stand)
  for (const u of units) { if (u.alive || u.isPlayer) { u.op.yaw = u.yaw; u.op.pitch = u.pitch; } if (u.alive) u.op.update(run ? dt : 0); }
  if (player) { placeCamera(dt); redLineFrame(); updateLaser(); updateLamp(dt); scopeView(dt); if (pilotActive()) { pilotCamera(camera); player.op.hideHead = false; } if (driving()) driveCamera(camera, dt, IN); }
  // (the battle over: the camera pulls away from you and drifts round, slowly, over the field)
  if (S.outro && player) { const O = S.outro; O.t += STEP_DT || Math.min(0.05, dt);
    const k = 1 - Math.exp(-O.t * 0.6), a = O.yaw + Math.PI * 0.85 + O.t * 0.05, r = 2.5 + k * 7, h = 1.3 + k * (player.alive ? 2.6 : 5.5);
    const at = player.pos.clone().add(new THREE.Vector3(0, player.alive ? 1.2 : 0.3, 0));
    camera.position.set(at.x + Math.sin(a) * r, at.y + h, at.z + Math.cos(a) * r); camera.up.set(0, 1, 0); camera.lookAt(at);
    camera.fov += (55 - camera.fov) * 0.05; camera.updateProjectionMatrix(); player.op.hideHead = false; player.op.fpView = false; }
  // (a probe's camera, for close looks while testing: window.__cam = { p, t, fov })
  if (window.__cam) { camera.position.copy(window.__cam.p); camera.lookAt(window.__cam.t); camera.fov = window.__cam.fov || 40; camera.near = 0.02; camera.updateProjectionMatrix(); player.op.hideHead = false; }
  if (Q.get("cam") === "over" && player) { camera.position.set(player.pos.x + 30, player.pos.y + 40, player.pos.z - 30); camera.lookAt(player.pos); }
  if (window.__camHook) window.__camHook(camera);
  FX.shade(1 - 0.8 * night()); FX.updateFx(dt); nadeUpdate(dt); updateDaylight(dt); flatLights(night());
  for (const m of [scene.userData.grassMat, scene.userData.leafMat]) if (m && m.userData.sh) m.userData.sh.uniforms.uT.value += dt;
  if (scene.userData.sway) scene.userData.sway.t.value += dt;
  // (each man drawn in as much detail as his distance from the camera needs: operator.js lod — checked every 6th frame)
  if (++lodN % 6 === 1) lodWorld(camera);
  if (lodN % 6 === 0) for (const u of units) if (u.op && u.op.lod) u.op.lod(u.pos.distanceTo(camera.position));
  if (!STEP_DT) easeFrame(performance.now());
  if (!(STEP_DT && window.__dry)) renderFrame(scene, camera);   // (tests: __dry steps the battle without drawing it)
  const now = performance.now(); if (now - lastHud > 90) { lastHud = now; updateHud(); }
  markers();
}

// ---------------------------------------------------------------------------------------------------- HUD
function hud() {
  $("obj").textContent = ORDER.kind === "secure" ? `SECURE ${VILLAGE}` : `${MISSION.name} · ${VILLAGE}`;
  updateMoney();
  // the radio: the orders this loadout carries, and their keys
  const ords = LOADOUT.orders.map(k => C.ORDERS[k]);
  $("radioKeys").outerHTML = `<span><b>TAB</b> SQUAD ORDERS · FIRST AID</span>` + (MOTOR.heli ? `<span><b>J · TAB</b> SQUAD OUT (FLYING): PARACHUTE OR ROPE</span>` : "") + `<span><b>K</b> SQUAD DRONE WHERE YOU LOOK</span>`;
  $("radio").innerHTML = `<span class="tag">RADIO · ${C.GEAR.radio[LOADOUT.gear.radio].name}</span>` + `<div><b>TAB</b>ORDERS</div>` + ords.map(o => `<div>${o.name}</div>`).join("") + `<div>CLEAR THE HOUSES</div>`;
  // (the compass strip: 4 px a degree, a tick every 15, the quarters named)
  const cv = document.createElement("canvas"); cv.width = 1440; cv.height = 22; const c = cv.getContext("2d");
  c.fillStyle = "#f4f5f7"; c.font = "500 12px Oswald, sans-serif"; c.textAlign = "center";
  const NAME = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = 0; d < 360; d += 15) { const x = d * 4; if (NAME[d] !== undefined) c.fillText(NAME[d], x, 13); else c.fillRect(x - 0.5, 5, 1, d % 45 ? 6 : 9); }
  $("compass").style.backgroundImage = `url(${cv.toDataURL()})`;
  updateHud();
}
// the last of them: once no more are coming and five or fewer are left, each is drawn edged in red, and seen as a red
// shape through the walls, so the fight doesn't end in a search for the one hiding in a shed
const RL = {};
function redMats() {
  if (RL.o) return RL;
  RL.o = new THREE.MeshBasicMaterial({ color: 0xff2414, side: THREE.BackSide, fog: false });
  RL.o.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <skinning_vertex>", "#include <skinning_vertex>\n  transformed += normalize(objectNormal) * 0.028;"); };
  RL.o.customProgramCacheKey = () => "redline";
  RL.x = new THREE.MeshBasicMaterial({ color: 0xff2414, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false, fog: false });
  return RL;
}
function redLine(u) {
  const M = redMats(), L = { hull: [], xray: [], seen: true, t: 0 }, sk = (g, mat, list, ro) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(u.op.one.far[0].skeleton, u.op.one.far[0].bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = ro; m.name = "redline"; u.op.one.far[0].parent.add(m); list.push(m); return m; };
  // (the edge: his whole kit, a little fatter, its inside faces in red behind him; the shape through walls: his plain far-off figure)
  for (const f of u.op.one.full) if (f.near >= 3 && f.geometry.attributes.normal) sk(f.geometry, M.o, L.hull, 0);
  for (const f of u.op.one.far) if (f.mid && f.mid.attributes.normal) sk(f.mid, M.x, L.xray, 990).visible = false;
  return L;
}
function outlineLast(red) {
  const last = ORDER.kind === "defend" ? !!S.wave3 : ORDER.kind === "raid" || ORDER.kind === "hvt" ? true : !!S.wave2, want = last && red > 0 && red <= 5;
  for (const u of units) { const on = want && u.team === "red" && u.alive && !u.captive && !!(u.op && u.op.one && u.op.one.far.length);
    if (on && !u.redLine) u.redLine = redLine(u); else if (!on && u.redLine) { for (const m of [...u.redLine.hull, ...u.redLine.xray]) m.removeFromParent(); u.redLine = null; } }
}
// (each frame: the red shape shown only while a wall or the ground is between the eye and him)
const _rl = new THREE.Vector3();
function redLineFrame() {
  for (const u of units) { const L = u.redLine; if (!L) continue; if ((L.t -= 1) > 0) continue; L.t = 6;
    let seen = false; for (const hy of [1.55, 1.1, 0.5]) { _rl.set(u.pos.x, u.pos.y + (u.prone ? 0.3 : hy), u.pos.z).sub(camera.position); const d = _rl.length(); _rl.normalize(); if (!cast(camera.position, _rl, d - 0.3, player, false).point) { seen = true; break; } }
    for (const m of L.xray) m.visible = !seen; }
}
function updateHud() {
  if (!player) return;
  const red = units.filter(u => u.team === "red" && u.alive && !u.captive).length; outlineLast(red);
  const mt = MI.missionText(), ti = MI.missionTitle(); if (ti && $("obj").textContent !== ti) $("obj").textContent = ti;
  $("objSub").textContent = mt ? mt : ORDER.kind === "raid" ? (S.cache && S.cache.gone ? "CACHE GONE. NICE WORK" : S.cache && S.cache.fuse ? `CHARGE · ${Math.ceil(S.cache.fuse)}` : `FIND THE CACHE · HOSTILES: ${red}`)
    : ORDER.kind === "hvt" ? (S.hvt && S.hvt.alive ? `THE COMMANDER IS ALIVE · HOSTILES: ${red}` : "TARGET DOWN")
    : ORDER.kind === "defend" && S.wave3 ? `HOLD · HOSTILES: ${red}` : `HOSTILES REMAINING: ${red}${S.wave2 ? "" : "+"}`;
  const a = player.arm;
  $("ammo").textContent = player.mag; $("spare").textContent = player.spare;
  $("gunName").textContent = a.st.name + (a.st.suppressed ? " · SUPPRESSED" : "");
  $("fireMode").textContent = a.mode === "auto" ? "AUTO" : "SEMI";
  $("ammo").classList.toggle("low", player.mag <= Math.max(2, a.st.magSize / 6));
  $("reloadHint").classList.toggle("on", player.alive && player.mag === 0 && player.reload <= 0);
  $("reloading").classList.toggle("on", player.reload > 0);
  $("hpFill").style.width = Math.max(0, player.hp) + "%"; $("hp").classList.toggle("low", player.hp < 35);
  $("hurt").style.opacity = Math.max(0, (60 - player.hp) / 60) * 0.85;
  $("med").innerHTML = `<span><b>TAB</b> BANDAGE ×${MED.bandage}</span><span>DRESSING ×${MED.dressing}</span><span><b>4</b> GRENADE ×${NADE.left}</span><span><b>5</b> SMOKE ×${NADE.smoke}</span>`;
  $("bleeding").classList.toggle("on", player.bleed > 0 && player.alive);
  $("healing").classList.toggle("on", !!player.healing || !!fHold || !!(S.cache && S.cache.hold) || MI.missionHolding()); if (player.healing) $("healLabel").textContent = (player.healing.kind === "bandage" ? "APPLYING BANDAGE" : "APPLYING FIELD DRESSING") + (player.healing.who ? " · " + player.healing.who.name : "");
  { const mh = MI.missionHere(), dp = mh ? `<b>HOLD F</b> ${mh.verb}` : nearArmoury() && !driving() ? null : drivePrompt() || (!nearCache() && !driving() && player.alive ? DO.prompt(player) : null);
    $("prompt").classList.toggle("on", (nearArmoury() || nearCache() || !!dp) && !S.armoury && !S.paused); $("prompt").innerHTML = nearCache() ? "<b>HOLD F</b> SET THE CHARGE" : dp || "HOLD <b>F</b> FOR THE ARMOURY: AMMO, FIRST AID, GRENADES AND SMOKE"; }
  if (player.spare + player.mag < player.gun.magSize && !S.lowWarned) { S.lowWarned = true; toast("RUNNING LOW ON AMMO. THERE'S MORE AT THE ARMOURY"); }
  if (player.spare + player.mag >= player.gun.magSize) S.lowWarned = false;
  // the squad
  $("squad").innerHTML = units.filter(u => u.team === "blue" && !u.isPlayer && !u.wasPlayer && !u.crew && !u.captive).map(u => `<div class="sq${u.alive ? "" : " kia"}"><b>${u.name}</b><i style="width:${Math.max(0, u.hp)}%"></i><span>${u.alive ? (u.unarmed ? "WITH YOU" : u.ai.target ? "ENGAGING" : ({ follow: "ON YOU", move: "MOVING", assault: "ASSAULT", hold: "HOLDING", clear: "CLEARING" }[S.sq.mode] || "ON YOU")) : "KIA"}</span></div>`).join("");
  // compass
  const deg = ((-VIEW.yaw * 180 / Math.PI) % 360 + 360) % 360;
  $("compass").style.backgroundPositionX = `${-deg * 4 + 200}px`; $("heading").textContent = String(Math.round(deg)).padStart(3, "0"); compassMark();
  const sp = (IN.aim ? 6 : 16) + player.bloom * 600 + (player.speed > 0.5 ? 10 : 0) - (player.op.info.beam && !IN.aim ? 4 : 0);
  $("cross").style.setProperty("--s", sp.toFixed(1) + "px"); $("cross").classList.toggle("aim", IN.aim);
}
// the squad's names over their heads
const _mp = new THREE.Vector3();
function markers() {
  const box = $("marks"); if (!S.marked) { S.marked = true; for (const u of units) if ((u.team === "blue" && !u.isPlayer && !u.crew && !u.captive) || u === S.hvt) { const d = document.createElement("div"); d.className = "mk" + (u === S.hvt ? " hvt" : ""); d.textContent = u === S.hvt ? "HVT" : u.name; box.appendChild(d); u.mk = d; }
    if (S.cache) { const d = document.createElement("div"); d.className = "mk obj"; d.textContent = "CACHE"; box.appendChild(d); S.cache.mk = d; } }
  // (the objective's marker, and where the squad was sent)
  const pin = (el, p, label) => { const v = p.clone().project(camera), on = !!p && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && !S.paused && !($("scope").className);
    el.style.display = on ? "block" : "none"; if (on) { el.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px) translate(-50%, -100%)`; if (label) el.lastChild.textContent = label; } return on; };
  if (S.cache && S.cache.mk) { if (S.cache.gone) S.cache.mk.style.display = "none"; else pin(S.cache.mk, S.cache.p.clone().setY(S.cache.p.y + 1.6)); }
  // (the mission's marks: the things to be done, a label over each)
  { const L = MI.missionMarks(), M = S.mks || (S.mks = []); while (M.length < L.length) { const d = document.createElement("div"); d.className = "mk obj"; d.appendChild(document.createTextNode("")); box.appendChild(d); M.push(d); }
    // (the nearest first; one whose words would lie over a nearer one's isn't drawn)
    for (const m of L) m.d = m.p.distanceTo(player.pos); const LN = L.slice().sort((a, b) => a.d - b.d), at2 = [];
    M.forEach((d, i) => { const m = LN[i]; if (!m) { d.style.display = "none"; return; } const D = Math.round(m.d); if (!pin(d, _mp.copy(m.p).setY(m.p.y + m.up), D > 12 ? `${m.label} · ${D} M` : m.label)) return;
      const v = _mp.project(camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; if (at2.some(q => Math.abs(q[0] - x) < 130 && Math.abs(q[1] - y) < 24)) d.style.display = "none"; else at2.push([x, y]); }); }
  for (const u of units) if (u.wantMk && u.mkT !== u.wantMk) { u.mkT = u.wantMk; if (!u.mk) { u.mk = document.createElement("div"); box.appendChild(u.mk); } u.mk.className = "mk" + (u.team === "red" ? " hvt" : ""); u.mk.textContent = u.wantMk; }
  // (the order's mark over where it sends them: gone once they're there, or you are — it stayed up the whole battle)
  // (and once reached it's done with for good: the mark doesn't come back when you walk on, and an assault with no one
  //  left near the place settles into holding it)
  { const om = $("orderMark"), at = S.sq.at, men = at ? units.filter(o => o.man && o.alive) : [];
    // (an assault's men go to cover round the place, up to 14 m off it: there once most are in their spots or near it)
    const arrived = o => o.pos.distanceTo(at) < (S.sq.mode === "assault" || S.sq.mode === "clear" ? 15 : 7) || (o.ai.spot && o.ai.spot.distanceTo(o.pos) < 3 && o.ai.spot.distanceTo(at) < 16);
    const there = at && (at.distanceTo(player.pos) < 8 || (men.length && men.filter(arrived).length * 2 > men.length));
    if (there) S.sq.reached = at;
    if (at && S.sq.reached === at && S.sq.mode === "assault" && !units.some(o => o.team === "red" && o.alive && !o.captive && o.pos.distanceTo(at) < 35)) { S.sq.mode = "hold"; toast("WE'VE GOT THE SPOT. HOLDING HERE"); }
    const show = !!at && !!men.length && S.sq.mode !== "follow" && S.sq.mode !== "hold" && S.sq.reached !== at; om.classList.toggle("on", show);
    if (show) pin(om, at.clone().setY(at.y + 0.4), `${S.sq.mode === "assault" ? "ASSAULT" : "MOVE"} · ${Math.round(at.distanceTo(player.pos))} M`); }
  for (const u of units) { if (!u.mk) continue; const p = u.op.head(new THREE.Vector3()); p.y += 0.45; const v = p.clone().project(camera);
    const on = u.alive && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !S.paused && !($("scope").className);
    u.mk.style.display = on ? "block" : "none"; if (on) { u.mk.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px) translate(-50%, -100%)`; u.mk.style.opacity = Math.max(0.35, 1 - p.distanceTo(camera.position) / 60); } }
}
// the way to go, on the compass: the nearest thing the mission wants done; else the town, till you're in it; and the
// last few hostiles once no more are coming, so the end of a battle isn't a hunt through every house for one man
const _cv = new THREE.Vector3(), _cq = new THREE.Quaternion(); let _town = null;
function compassMark() {
  let el = $("compassObj"); const box = $("compassBox"); if (!box) return;
  if (!el) { el = document.createElement("div"); el.id = "compassObj";
    el.style.cssText = "position:absolute;top:1px;width:0;height:0;pointer-events:none;transform:translateX(-50%);font:600 11px/1 inherit;color:#f0c24a;text-shadow:0 0 3px #000;white-space:nowrap";
    el.innerHTML = '<i style="position:absolute;left:-5px;top:0;width:8px;height:8px;background:#f0c24a;transform:rotate(45deg);box-shadow:0 0 4px #000"></i><b style="position:absolute;top:-1px;font-weight:700"></b>'; box.appendChild(el); }
  let at = null; const L = MI.missionMarks();
  if (L.length) { let bd = 1e9; for (const m of L) { const d = m.p.distanceTo(player.pos); if (d < bd) { bd = d; at = m.p; } } }
  else { const red = units.filter(u => u.team === "red" && u.alive && !u.captive && !u.crew);
    if (S.wave2 && red.length && red.length <= 3) { let bd = 1e9; for (const u of red) { const d = u.pos.distanceTo(player.pos); if (d < bd) { bd = d; at = u.pos; } } }
    else if (HOUSES.length) { if (!_town) { _town = new THREE.Vector3(); for (const h of HOUSES) _town.add(h); _town.divideScalar(HOUSES.length); }
      if (_town.distanceTo(player.pos) > 60) at = _town; } }
  if (!at || S.over || !player.alive) { el.style.display = "none"; return; }
  _cv.copy(at).sub(camera.position).applyQuaternion(_cq.copy(camera.quaternion).invert());
  const a = Math.atan2(_cv.x, -_cv.z) * 180 / Math.PI, x = Math.max(-47, Math.min(47, a)), edge = Math.abs(a) > 47;
  el.style.display = "block"; el.style.left = `calc(50% + ${x * 4}px)`;
  const b = el.lastChild; b.textContent = edge ? (a < 0 ? "‹" : "›") : ""; b.style.left = a < 0 ? "6px" : "-14px";
}
let hmT = 0; function hitMark(kill) { const h = $("hitmark"); h.classList.remove("on", "kill"); void h.offsetWidth; h.classList.add("on"); if (kill) h.classList.add("kill"); clearTimeout(hmT); hmT = setTimeout(() => h.classList.remove("on", "kill"), 220); }
function damageFlash(from) {
  const d = $("dmg"), to = from.clone().sub(player.pos), a = Math.atan2(to.x, to.z) - VIEW.yaw;
  d.style.transform = `rotate(${-a * 180 / Math.PI}deg)`; d.classList.remove("on"); void d.offsetWidth; d.classList.add("on");
}
function feed(by, v) {
  const row = document.createElement("div"); row.className = "kf" + (by && by.isPlayer ? " me" : "");
  row.innerHTML = by ? `<b class="${by.team}">${by.name}</b> <span>${by.gun ? by.gun.name : ""}</span> <b class="${v.team}">${v.name}</b>` : `<b class="${v.team}">${v.name}</b> <span>BLED OUT</span>`;
  $("feed").prepend(row); setTimeout(() => row.remove(), 6000);
}
let toastT = 0; function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 3800); }
function end(won) {
  if (S.over) return; S.over = true; IN.fire = false; if (document.pointerLockElement) document.exitPointerLock();
  // (the war moves with every battle fought: the host's result for the room, none for a guest)
  // (the town fought for: in the solo war its result is this machine's; in the global war the host's is everyone's)
  coopEnd(won);
  const POINT = Q.get("point");
  if (POINT && !GUEST) { if (Q.get("war") === "solo") W.loadPoints().then(() => W.soloResult(POINT, won)).catch(() => {}); else postResult(POINT, won); }
  const secs = Math.round((performance.now() - S.t0) / 1000);
  $("endTitle").textContent = won ? "SECTOR SECURED" : "KILLED IN ACTION"; $("end").classList.toggle("won", won);
  $("endSub").textContent = won ? `${VILLAGE} IS HELD. THE ${SECTOR} FRONT MOVES ${FRONT.ours === "UKRAINE" ? "EAST" : "ON"}.` : `${VILLAGE} REMAINS IN HOSTILE HANDS.`;
  const men = units.filter(u => u.man), res = C.settle({ won, banked: true, kills: S.kills, heads: S.heads, squadKills: S.squadKills, bonus: S.bonus || 0, drones: S.drones || 0, dead: !player.alive, met: S.met.length, order: ORDER, town: !!Q.get("point"), coop: !!COOP && hadGuests(), squad: men.map(u => ({ id: u.man.id, alive: u.alive, kills: u.kills })) });
  // (back at the base the pack is made up again as it went in; what it cost comes off the pay shown)
  const rs = C.restock(PACK0); if (rs.cost || rs.short) { res.lines.push({ t: `PACK RESTOCKED${rs.bought ? `: ${rs.bought} BOUGHT AGAIN` : ""}${rs.short ? `${rs.bought ? "," : ":"} ${rs.short} YOU COULDN'T AFFORD` : ""}`, v: -rs.cost }); res.pay -= rs.cost; res.money -= rs.cost; }
  const blue = units.filter(u => u.team === "blue" && !u.proxy && !u.wasPlayer);
  // the report: who, where, what it was; the stamp; the numbers; the pay, line by line; the squad, each man
  const TOWN = Q.get("point") ? (Q.get("name") || "").toUpperCase() : null, DEF = Q.get("kind") === "defend";
  let sub = TOWN ? (won ? (DEF ? `${TOWN} HOLDS. THE ATTACK IS THROWN BACK.` : `${TOWN} IS OURS. THE LINE MOVES.`) : (DEF ? `${TOWN} HAS FALLEN. THE LINE MOVES BACK.` : `${TOWN} STAYS IN THEIR HANDS.`))
    : won ? `${VILLAGE} IS HELD. THE ${SECTOR} FRONT MOVES ${FRONT.ours === "UKRAINE" ? "EAST" : "ON"}.` : player.alive ? `${VILLAGE} REMAINS IN HOSTILE HANDS.` : `YOU FELL AT ${VILLAGE}. IT REMAINS IN HOSTILE HANDS.`;
  if (TOWN && Q.get("war") === "global") sub += GUEST ? " THE HOST REPORTS IT TO THE WAR." : " THE WHOLE FRONT SEES IT.";
  if (!won && S.why) sub = S.why + ". " + sub;
  // (a story operation: its own ending, written for how it went)
  if (S.storyEnd) { sub = S.storyEnd; $("endTitle").textContent = won ? "OPERATION COMPLETE" : "OPERATION FAILED"; }
  if (S.deaths) sub += ` YOU WERE KILLED ${S.deaths === 1 ? "ONCE" : S.deaths + " TIMES"} AND REDEPLOYED.`;
  if (S.met.length) sub += ` MET: ${S.met.map(t => C.THREATS[t].name).join(", ")}.`;
  const fmt = n => (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-US"), day = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
  const stats = [["KILLS", S.kills, ""], ["HEADSHOTS", S.heads, ""], ["ACCURACY", S.shots ? Math.round(S.hits / S.shots * 100) : 0, "%"], ["SQUAD HOME", blue.filter(u => u.alive).length, "/" + blue.length]];
  const roll = blue.map(u => `<div class="rl ${u.alive ? "" : "kia"}"><b>${u.isPlayer ? "YOU" : u.remote ? (u.tagName || u.name) : u.name}</b><span>${u.kills || 0} KILL${(u.kills || 0) === 1 ? "" : "S"}</span><em>${u.alive ? (u.isPlayer ? "COMMANDING" : u.remote ? "CO-OP" : "RETURNED") : "KILLED IN ACTION"}</em></div>`).join("");
  const ledger = res.lines.map((l, i) => `<div class="lg" style="animation-delay:${1.5 + i * 0.22}s"><span>${l.t}</span><i>${l.n ? `${l.n} × ${fmt(l.r)}` : ""}</i><b>${fmt(l.v)}</b></div>`).join("") || `<div class="lg" style="animation-delay:1.5s"><span>NOTHING EARNED</span><i></i><b>$0</b></div>`;
  const tDelay = 1.6 + res.lines.length * 0.22;
  $("end").innerHTML = `<div class="ep">
      <div class="ep-top"><span>AFTER-ACTION REPORT</span><span>${SECTOR} SECTOR · ${day}</span></div>
      <div class="ep-stamp">${S.storyEnd && won ? "COMPLETE" : won ? "SECURED" : player.alive ? "FAILED" : "K.I.A."}</div>
      <h1>${S.storyEnd ? (won ? "OPERATION COMPLETE" : "OPERATION FAILED") : won ? "SECTOR SECURED" : player.alive ? "MISSION FAILED" : "KILLED IN ACTION"}</h1>
      <p>${sub}</p>
      <div class="ep-stats">${stats.map(([k, v, u], i) => `<div style="animation-delay:${0.7 + i * 0.12}s"><b data-n="${v}">0</b><em>${u}</em><span>${k}</span></div>`).join("")}</div>
      <div class="ep-cols">
        <div class="ep-pay"><h2>PAY</h2>${ledger}
          <div class="lg tot ${res.forfeit ? "void" : ""}" style="animation-delay:${tDelay}s"><span>${res.forfeit ? "LEFT EARLY: KILLS ONLY" : "TOTAL"}</span><i></i><b data-n="${res.pay}" data-d="${tDelay}">$0</b></div>
          <div class="ep-bal" style="animation-delay:${tDelay + 0.3}s">FUNDS NOW <b>${fmt(res.money)}</b></div>
          <div class="ep-bal ep-xp ${res.up ? "up" : ""}" style="animation-delay:${tDelay + 0.5}s">+${(res.xp || 0).toLocaleString("en-US")} EXP · <b>${res.up ? "LEVEL UP · " : ""}LEVEL ${res.level}</b>${res.up ? " · NEW GUNS AND VEHICLES AT THEIR PRICE" : ""}</div></div>
        <div class="ep-roll"><h2>SQUAD</h2>${roll}</div>
      </div>
      <div class="btns"><button class="go" id="back">RETURN TO WAR MAP</button><button class="go ghost" id="again">REDEPLOY</button></div>
    </div>`;
  $("back").onclick = () => leave(); $("again").onclick = () => location.reload();
  if (!player.alive && !(COOP && hadGuests())) updateMoneyDead();
  // (the numbers counted up, each when it shows; a tick as each pay line lands)
  setTimeout(() => {
    for (const el of $("end").querySelectorAll("[data-n]")) { const n = +el.dataset.n, d = (+el.dataset.d || 0.8) * 1000, money = el.textContent.startsWith("$");
      setTimeout(() => { const t0 = performance.now(); const go = () => { const k = Math.min(1, (performance.now() - t0) / 900), v = Math.round(n * (1 - Math.pow(1 - k, 3)));
        el.textContent = money ? fmt(v) : v; if (k < 1) requestAnimationFrame(go); }; go(); }, Math.max(0, d - 800)); }
    res.lines.forEach((_, i) => setTimeout(() => clickUI("tick"), 1500 + i * 220));
    setTimeout(() => clickUI(won ? "buy" : "press"), tDelay * 1000);
  }, 800);
  S.outro = { t: 0, won, yaw: VIEW.yaw };
  document.body.classList.add("ended");
  $("end").classList.add("on");
}
// (on his death the pay he was earning is gone: the counter back to what he had)
function updateMoneyDead() { S.pay = 0; updateMoney(); const em = $("money").querySelector("em"); if (em) { em.textContent = "CONTRACT FORFEIT"; em.classList.add("on"); } }

// the debug handle (as the menu has __pm)
window.__bt = { EASE, get WH() { return WH; }, end: won => end(won), step(n) { STEP_DT = 1 / 30; try { for (let i = 0; i < n; i++) frame(); } finally { STEP_DT = 0; } }, meet, TARGETS, get player() { return player; }, units, S, VIEW, IN, MED, LOADOUT, PRO, ORDER, order, blowCache, via, inBase, get camera() { return camera; }, get scene() { return scene; }, cast, pause, end, switchTo, reload, treat, openArmoury, closeArmoury, scopeView, SCV, kill, get renderer() { return renderer; }, THREE };
start().catch(e => { console.error(e); $("ldStep").textContent = "FAILED: " + e.message; });
