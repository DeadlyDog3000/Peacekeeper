// PEACEKEEPER — the soldier on the main menu: a Reckoning MakeHuman rig re-dressed in modern kit (camouflage, a high-cut
// helmet with headset, a plate carrier with its pouches, a carbine held at the low ready), on a rooftop at night.
import * as THREE from "three";
import { myLook, applyLook } from "./look.js";
import { FRONT_ID } from "./nation.js";
import { GLTFLoader } from "../lib/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../lib/libs/meshopt_decoder.module.js";
import { camoTexture } from "./camo.js";
// (Forester: Reckoning's own shaders: its soft shadows, patched into three as it loads, and its finishing pass)
import "./rk/aaa.js";
import { setRenderer } from "./rk/core.js";
import { post, renderFrame } from "./rk/post.js";
import { fitHead } from "./face.js";
import { makeGlove, wearGlove, wrap, meshDist, seatPalm } from "./hands.js";
import { buildGun, WEAPONS } from "./arms.js";
import { M, initMats, mesh, helmet, faceUnder, carrier, backpack, radioSet, belt, kneepad, camoGear, loadGuns, boot, blouse } from "./kit.js";

const Q = new URLSearchParams(location.search);
export const S = { kit: { camo: "marpat", helmet: "camo" } };

const P = {};
let guns = {};
let renderer, scene, camera, model, mixer, bones = {}, gear = {}, clothMats = [], helmetCover, yaw = 0, yawGoal = 0, clock = new THREE.Clock();
const host = () => document.getElementById("stage");

// ---------------------------------------------------------------------------------------------------- the scene
// how far the loading has got, for the loading screen (main.js listens)
const progress = (p, step) => dispatchEvent(new CustomEvent("pk-load", { detail: { p, step } }));
let readyFrames = -1, onReady = null;
export async function startSoldier() {
  progress(0.08, "STARTING RENDERER");
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // (Reckoning's: aaa.js softens its edge)
  renderer.setClearColor(0x000000, 0);
  host().appendChild(renderer.domElement);
  setRenderer(renderer);
  // (the finish: Reckoning's bloom, filmic grade, shade where things meet, lifted shadows, vignette and grain — over the
  //  city drawn behind, so its clear parts are kept clear; ?nopost to compare)
  post.keepAlpha = true; post.on = !Q.has("nopost"); post.adapt = false;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  scene.environment = nightEnv();
  scene.environmentIntensity = 0.55;
  lights(); roof();
  addEventListener("resize", resize); resize();
  // (again when the header grows, as the funds and the level come in)
  { const top = document.getElementById("top"); if (top && window.ResizeObserver) new ResizeObserver(() => resize()).observe(top); }
  frameSquad(false);   // (the squad's light made now, dark, so turning it up later recompiles nothing)
  drag();
  await loadSoldier();
  progress(0.9, "FITTING GRIP");
  // (ready once the first frames are drawn: the hands are fitted to the gun on the first)
  const ready = new Promise(r => { onReady = r; }); readyFrames = 3;
  renderer.setAnimationLoop(frame);
  await ready;
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  // (framed from the knees up, the man a little low so the top bar has the sky)
  const narrow = w / h < 1.2;
  VIEW.fov = (narrow ? 30 : 22) * VIEW.fovK; VIEW.z = narrow ? 4.6 : 4.15; VIEW.look = narrow ? 1.12 : 1.22;
  // (and the top of his helmet below the header, however tall it is on this screen: on a wide one it sat behind the tabs)
  //  (found by putting the camera there and looking where the helmet's top lands, a few times over)
  if (!VIEW.full && !VIEW.squad && !Q.get("cam")) {
    // (the canvas is drawn a little bigger than the window, so measured on it; the helmet's top is at 1.74 m)
    const top = document.getElementById("top"), cr = renderer.domElement.getBoundingClientRect(), ys = (top ? top.getBoundingClientRect().bottom : 0.16 * h) + 0.035 * h;
    const want = 1 - 2 * (ys - cr.top) / (cr.height || h);
    const half = VIEW.z * Math.tan(THREE.MathUtils.degToRad(VIEW.fov) / 2), base = VIEW.look, k = VIEW.zoom, v = new THREE.Vector3(); VIEW.zoom = 0;
    for (let i = 0; i < 5; i++) { placeCamera(); camera.updateMatrixWorld(); v.set(0, 1.76, 0).project(camera); VIEW.look += (v.y - want) * half; }
    VIEW.look = Math.max(base, VIEW.look); VIEW.zoom = k; }
  // (the loadout screen: all of him, head to boots, a little smaller)
  if (VIEW.full) { VIEW.fov = (narrow ? 40 : 30) * VIEW.fovK; VIEW.z = 4.6; VIEW.look = 0.98; }
  // (the squad screen: far enough back for him and every man with him, the group in the part of the screen left of the card)
  if (VIEW.squad) {
    const xs = [0, ...squadOps.map(o => o.root.position.x)], lo = Math.min(...xs) - 0.55, hi = Math.max(...xs) + 0.55, gw = hi - lo, gc = (lo + hi) / 2;
    VIEW.fov = (narrow ? 46 : 32) * VIEW.fovK; VIEW.look = 0.95;
    const tw = 2 * Math.tan(THREE.MathUtils.degToRad(VIEW.fov) / 2) * camera.aspect, share = narrow ? 0.9 : 0.46;
    VIEW.z = Math.max(narrow ? 6.5 : 5.2, gw / (share * tw) + 1.2);
    // (the group's middle at a quarter of the way across, not under the card)
    VIEW.sx = narrow ? gc : gc + 0.23 * tw * (VIEW.z + 0.7);
  }
  placeCamera();
  // (?cam=face, ?cam=side: close looks to judge the head and the kit by)
  const cam = Q.get("cam");
  if (cam === "face") { camera.fov = 7; camera.position.set(0.9, 1.68, 3.0); camera.lookAt(0, 1.63, 0); camera.updateProjectionMatrix(); }
  if (cam === "chest") { camera.fov = 11; camera.position.set(0.5, 1.45, 3.0); camera.lookAt(0, 1.3, 0); camera.updateProjectionMatrix(); }
  if (cam === "back") { camera.fov = 13; camera.position.set(-1.4, 1.55, -2.6); camera.lookAt(0, 1.3, 0); camera.updateProjectionMatrix(); }
  if (cam === "hands") { camera.fov = 16; camera.position.set(0.25, 1.25, 1.6); camera.lookAt(0.02, 1.1, 0.25); camera.updateProjectionMatrix(); }
  if (cam === "handsL") { camera.fov = 16; camera.position.set(1.3, 1.0, 1.0); camera.lookAt(0.05, 1.08, 0.28); camera.updateProjectionMatrix(); }
  if (cam === "handsR") { camera.fov = 16; camera.position.set(-1.3, 1.15, 1.0); camera.lookAt(-0.08, 1.08, 0.25); camera.updateProjectionMatrix(); }
  if (cam === "boots") { camera.fov = 14; camera.position.set(0.8, 0.45, 1.5); camera.lookAt(0, 0.2, 0); camera.updateProjectionMatrix(); }
  if (cam === "bootsS") { camera.fov = 14; camera.position.set(1.8, 0.3, 0.2); camera.lookAt(0, 0.15, 0); camera.updateProjectionMatrix(); }
  if (cam === "side") { camera.fov = 9; camera.position.set(3.2, 1.6, 0.4); camera.lookAt(0, 1.5, 0); camera.updateProjectionMatrix(); }
}

// ---- the view, and zooming in on him: the scroll wheel or a pinch brings the camera in (to 1.2 m off at the closest),
// dragging up and down then moves it from his boots to his face; a double-click goes back out
const VIEW = { fov: 19, fovK: 1, z: 4.15, look: 1.22, zoom: 0, zoomGoal: 0, focus: 1.45, focusGoal: 1.45 };
function placeCamera() {
  if (!camera || Q.get("cam")) return;
  const k = VIEW.zoom, e = k * k * (3 - 2 * k);
  const ly = VIEW.look + (VIEW.focus - VIEW.look) * e, z = VIEW.z + (1.25 - VIEW.z) * e;
  const sx = VIEW.squad ? VIEW.sx : 0;
  camera.fov = VIEW.fov; camera.position.set(sx, 1.36 + (VIEW.focus + 0.06 - 1.36) * e, z);
  camera.lookAt(sx, ly, 0); camera.updateProjectionMatrix();
}
function zoomBy(d) { VIEW.zoomGoal = Math.min(1, Math.max(0, VIEW.zoomGoal + d)); }
export function zoomTo(k) { VIEW.zoomGoal = Math.min(1, Math.max(0, k)); }

// a night sky to reflect: city glow low, cold blue above, a warm street lamp off to one side
function nightEnv() {
  const pm = new THREE.PMREMGenerator(renderer), env = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const g = box.geometry, col = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10, c = new THREE.Color().setRGB(0.02, 0.025, 0.05).lerp(new THREE.Color(0.28, 0.16, 0.1), Math.max(0, 0.25 - y) * 2.2);
    if (y > 0.3) c.lerp(new THREE.Color(0.05, 0.05, 0.16), (y - 0.3));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); env.add(box);
  const lamp = (x, y, z, r, c, s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s) })); m.position.set(x, y, z); env.add(m); };
  lamp(-6, 3, 5, 1.6, 0xffc68a, 3.5); lamp(6, 4, -4, 2.2, 0x6a70ff, 2.2); lamp(0, 8, 2, 2.5, 0xbfc8ff, 1.2);
  const t = pm.fromScene(env, 0.02).texture; pm.dispose(); return t;
}

function lights() {
  // key: a warm work light high on his right, front
  const key = new THREE.SpotLight(0xffd7a8, 110, 12, 0.5, 0.7, 1.6);
  key.position.set(-2.2, 3.4, 3.0); key.target.position.set(0, 1.2, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  scene.add(key, key.target);
  // fill: the city's cold blue from his left
  // (each front in its own light, as its battles are: the east's cold overcast going dark; Yemen's dust lit by the sundown)
  const YE = FRONT_ID === "yemen";
  const fill = new THREE.DirectionalLight(YE ? 0xb89a80 : 0x8a9ab4, 1.4); fill.position.set(3, 1.6, 2.4); scene.add(fill);
  // rim: the sky's last light behind and above him
  const rim = new THREE.SpotLight(YE ? 0xffb070 : 0xa9b8d2, 90, 10, 0.6, 0.8, 1.4); rim.position.set(1.2, 3.2, -2.6); rim.target.position.set(0, 1.3, 0); scene.add(rim, rim.target);
  const rim2 = new THREE.SpotLight(0xff9a5a, 35, 10, 0.6, 0.8, 1.4); rim2.position.set(-2.4, 2.2, -2.2); rim2.target.position.set(0, 1.2, 0); scene.add(rim2, rim2.target);
  scene.add(new THREE.HemisphereLight(0x22283a, 0x0a0806, 0.6));
}

// the roof he stands on, and the railing behind him
function roof() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c = cv.getContext("2d");
  c.fillStyle = "#3a3936"; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) { const v = 40 + Math.random() * 40 | 0; c.fillStyle = `rgba(${v},${v},${v - 4},.35)`; c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 2; c.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 8); t.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.05, color: 0x8a8a8a }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const metal = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.35, metalness: 0.85 });
  const rail = new THREE.Group(); rail.position.z = -1.7;
  for (let x = -6; x <= 6; x += 1.5) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), metal); p.position.set(x, 0.55, 0); rail.add(p); }
  for (const [y, h] of [[1.08, 0.06], [0.62, 0.035], [0.3, 0.035]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(12, h, 0.05), metal); r.position.y = y; rail.add(r); }
  rail.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(rail);
}

// ---------------------------------------------------------------------------------------------------- the man
const HIDE = /_(hat|cuff|belt|coat|leather|metal|wood|linen|vest|stockings|legs|hand(rest|grip)[LR]_skin)$/;
async function loadSoldier() {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  progress(0.15, "LOADING OPERATOR");
  const gltf = await loader.loadAsync("models/soldier_base.glb");
  model = gltf.scene; scene.add(model);
  model.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    if (o.name === "Icosphere" || HIDE.test(o.name)) { o.visible = false; return; }
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const re = mats.map(m => dress(m));
    o.material = Array.isArray(o.material) ? re : re[0];
    if (re.some(m => m.name.startsWith("cloth_"))) wrapUV(o);
    // (gloves: the closed hands darkened to worn tan leather and nylon)
    if (/handgrip[LR]_skin/.test(o.name)) o.material = glove(o.material);
  });
  mixer = new THREE.AnimationMixer(model);
  const want = Q.get("anim") || "Idle";
  const clip = gltf.animations.find(a => a.name === want) || gltf.animations.find(a => a.name === "Idle");
  if (clip) mixer.clipAction(clip).play();
  window.__pm = { THREE, scene, model, bones, camera, gltf, gear, S };
  model.updateMatrixWorld(true);
  // the face: Reckoning's new MakeHuman head (models/soldier_head.glb, from tools/blender/mpfb_head.py soldier)
  progress(0.35, "LOADING FACE");
  // (in the player's own look: his face, his skin, his facial hair, look.js)
  try { const L = myLook(), head = await loader.loadAsync(L.face === "soldier" ? "models/soldier_head.glb" : `models/heads/${L.face}.glb`); P.modelScene = model; fitHead(P, "soldier", head); applyLook(model, L); }
  catch (e) { console.warn("head", e); }
  earsUnderCups();
  model.updateMatrixWorld(true);
  progress(0.62, "CHECKING WEAPONS");
  guns = await loadGuns(loader, Object.keys(WEAPONS));   // (every gun: the armoury, the gunsmith and the squad's rifles show them all)
  progress(0.8, "ISSUING KIT");
  buildGear();
}

// the ears pressed in under the headset's cups, as cups press them: nothing of them stands out past the cushions
function earsUnderCups() {
  model.traverse(o => { if (!/soldier_head_(skin)$/.test(o.name)) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(x) < 0.07 || y < 1.57 || y > 1.67 || z < -0.04 || z > 0.02) continue;
      // (drawn in toward the skull by how far out it stands, smoothly at the edges of the patch)
      const ey = Math.max(0, 1 - Math.abs(y - 1.62) / 0.05), ez = Math.max(0, 1 - Math.abs(z + 0.009) / 0.031), f = Math.min(1, ey * 1.6) * Math.min(1, ez * 1.6);
      const lim = 0.077; if (Math.abs(x) > lim) p.setX(i, Math.sign(x) * (Math.abs(x) - (Math.abs(x) - lim) * 0.75 * f)); }
    o.geometry.computeBoundingSphere(); });
}

// the clothes have no UVs (Reckoning paints them in their vertices): wrap the cloth round him like a cylinder, in
// metres — so the camouflage is the same size on the shirt as on the trousers and the pouches
const TILE = 0.42;
function wrapUV(o) {
  const g = o.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix);
    // (each arm wrapped round its own axis, the body round its middle)
    const arm = Math.abs(v.x) > 0.17 && v.y > 0.95, cx = arm ? Math.sign(v.x) * 0.22 : 0;
    const a = Math.atan2(v.x - cx, v.z), r = arm ? 0.05 : 0.14;
    uv[i * 2] = (a * r + (arm ? 0.31 * Math.sign(v.x) : 0)) / TILE; uv[i * 2 + 1] = v.y / TILE;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
let _glove;
function glove(m) {
  if (!_glove) { _glove = m.clone(); _glove.color.set(0x55493a); _glove.roughness = 0.8; }
  return _glove;
}

// each of the model's materials, as worn now
function dress(m) {
  const n = m.name.replace(/^musketeer_/, ""); let n2 = n;
  if (n === "stockings") n2 = "legs";
  if (n === "coat" || n === "legs" || n === "stockings") {
    // (the body's shirt and trousers: camouflage, matte, with the weave)
    const c = new THREE.MeshStandardMaterial({ userData: { part: n2 }, name: "cloth_" + n2, map: camoTexture(S.kit.camo, 1), roughness: 0.93, metalness: 0, color: 0xb8b8b8 });
    clothMats.push(c); return c;
  }
  // (the rig's buckled shoes: under the combat boots, left off)
  if (n === "leather") return new THREE.MeshStandardMaterial({ name: "shoe", visible: false });
  if (m.isMeshStandardMaterial) { m.envMapIntensity = 0.6; }
  return m;
}

export function setCamo(key) {
  S.kit.camo = key;
  for (const m of clothMats) { m.map = camoTexture(key, 1); m.needsUpdate = true; }
  if (helmetCover && S.kit.helmet === "camo") { helmetCover.map = camoTexture(key, 1.2); helmetCover.needsUpdate = true; }
  for (const m of gear.camoMats || []) { m.map = camoTexture(key, 2.4); m.needsUpdate = true; }
}
export function setHelmet(kind) {
  S.kit.helmet = kind;
  if (!helmetCover) return;
  helmetCover.map = kind === "camo" ? camoTexture(S.kit.camo, 1.2) : null;
  helmetCover.color.set(kind === "tan" ? 0x9c8a68 : kind === "black" ? 0x1d1f22 : kind === "green" ? 0x4a5240 : 0xcfcfcf);
  helmetCover.needsUpdate = true;
  if (gear.helmet) gear.helmet.visible = kind !== "none";
}


// the shirt's sleeves down to the gloves: the body's own end at the elbow (a musketeer's coat had cuffs over the rest),
// and the bare forearm showed pale between. A tapered tube on the forearm bone, in the shirt's camouflage, its UVs in
// metres like the shirt's; a glove's cuff where it meets the hand
function sleeve(side) {
  const b = bones["forearm" + side], h = bones["hand" + side]; if (!b || !h) return null;
  const p0 = b.getWorldPosition(new THREE.Vector3()), p1 = h.getWorldPosition(new THREE.Vector3()), len = p0.distanceTo(p1);
  const geo = new THREE.CylinderGeometry(0.033, 0.047, len, 20, 4, true); geo.translate(0, len / 2 - 0.01, 0);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.26 / TILE, uv.getY(i) * len / TILE);
  const mat = new THREE.MeshStandardMaterial({ name: "cloth_sleeve", map: camoTexture(S.kit.camo, 1), roughness: 0.93, color: 0xb8b8b8 });
  clothMats.push(mat);
  const g = new THREE.Group(); b.updateWorldMatrix(true, false);
  const q = new THREE.Quaternion(); b.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  g.position.copy(p0); g.quaternion.copy(q);
  mesh(geo, mat, 0, 0, 0, g);
  // (a fold or two where it's pushed up, and the glove's cuff over the wrist)
  for (const [y, r] of [[0.35, 0.043], [0.62, 0.039]]) mesh(new THREE.TorusGeometry(r, 0.0045, 6, 24), mat, 0, len * y, 0, g).rotation.x = Math.PI / 2;
  // the glove's cuff over the sleeve's end, on the forearm (in line with the arm), closed down to the wrist
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x6a5840, roughness: 0.9, side: THREE.DoubleSide });
  const cg = new THREE.CylinderGeometry(0.0335, 0.037, 0.06, 20, 1, true); cg.translate(0, len - 0.035, 0);
  mesh(cg, cuffMat, 0, 0, 0, g);
  const lip = new THREE.TorusGeometry(0.0365, 0.0025, 6, 24); lip.rotateX(Math.PI / 2); lip.translate(0, len - 0.064, 0);
  mesh(lip, cuffMat, 0, 0, 0, g);
  // (its end closed: the wrist goes on from it, so it never shows hollow when the hand turns)
  const cap = new THREE.SphereGeometry(0.0335, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.35, 1); cap.translate(0, len - 0.005, 0);
  mesh(cap, cuffMat, 0, 0, 0, g);
  scene.add(g); g.updateMatrixWorld(true); b.attach(g); return g;
}

// fit a piece to the body in its rest pose, then hang it on its bone so it moves with him
const _v = new THREE.Vector3();
function wear(obj, bone, at, rot = [0, 0, 0], scale = 1) {
  const b = bones[bone]; if (!b) return obj;
  obj.position.copy(b.getWorldPosition(_v)).add(new THREE.Vector3(...at));
  obj.rotation.set(...rot); obj.scale.setScalar(scale);
  scene.add(obj); obj.updateMatrixWorld(true); b.attach(obj); return obj;
}

function buildGear() {
  initMats();
  // (fitted in the rest pose: the clip not yet stepped)
  bones.head.updateWorldMatrix(true, false);
  helmetCover = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.85, map: camoTexture(S.kit.camo, 1.2) });
  const cam = camoGear(camoTexture(S.kit.camo, 2.4)); gear.camoMats = [cam];
  model.updateMatrixWorld(true); gear.face = faceUnder(model, bones.head, [0, 0.11, 0.016], [-0.06, 0, 0], 0.8);
  gear.helmet = wear(helmet(helmetCover, "fast", gear.face), "head", [0, 0.11, 0.016], [-0.06, 0, 0], 0.8);
  gear.carrier = wear(carrier(cam), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  gear.pack = wear(backpack(cam), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  gear.belt = wear(belt(cam), "hips", [0, 0.02, 0.0]);
  gear.knees = [wear(kneepad(), "shinL", [0, 0, 0.07]), wear(kneepad(), "shinR", [0, 0, 0.07])];
  // the boots on the feet (their frame is the ground under the foot), the trousers bloused over their tops
  const trouser = new THREE.MeshStandardMaterial({ name: "cloth_blouse", map: camoTexture(S.kit.camo, 1), roughness: 0.93, color: 0xb8b8b8 });
  clothMats.push(trouser);
  gear.boots = ["L", "R"].map(sd => {
    const f = bones["foot" + sd]; if (!f) return null;
    f.updateWorldMatrix(true, false); const fy = f.getWorldPosition(new THREE.Vector3()).y, fz = f.getWorldPosition(new THREE.Vector3()).z;
    const b = wear(boot(sd === "L" ? 1 : -1), "foot" + sd, [0, -fy, -fz]);
    wear(blouse(trouser), "shin" + sd, [0, -bones["shin" + sd].getWorldPosition(new THREE.Vector3()).y, -bones["shin" + sd].getWorldPosition(new THREE.Vector3()).z]);
    return b;
  });
  if (guns.m4) { gear.rifle = guns.m4.pivot; scene.add(gear.rifle); }
  // (the rig's fist-shaped hands left off: gloves with fingers instead)
  gear.gloves = { R: makeGlove("R"), L: makeGlove("L") }; scene.add(gear.gloves.R.root, gear.gloves.L.root);
  gear.sleeves = ["L", "R"].map(sleeve);
  setHelmet(S.kit.helmet);
}

// ---------------------------------------------------------------------------------------------------- the pose
// The carbine held at the low ready across the body, and both hands brought to it by two-bone IK: the right on the
// pistol grip, the left on the handguard. The hips and legs keep the idle clip's breathing and weight.
const RIFLE = { at: new THREE.Vector3(-0.11, 1.13, 0.235), dir: new THREE.Vector3(0.86, -0.36, 0.36).normalize(), up: new THREE.Vector3(-0.15, 0.7, 0.7) };
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

function placeRifle(t) {
  const r = gear.rifle; if (!r) return;
  const chest = bones.chest; chest.updateWorldMatrix(true, false);
  // (the gun rides with the chest's breathing, a hair's sway)
  const z = RIFLE.dir.clone(), x = new THREE.Vector3().crossVectors(RIFLE.up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  _m.makeBasis(x, y, z); r.quaternion.setFromRotationMatrix(_m);
  r.rotateZ(Math.sin(t * 1.3) * 0.01);
  r.position.copy(RIFLE.at); r.position.y += Math.sin(t * 1.6) * 0.004;
  r.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), model.rotation.y); r.quaternion.premultiply(_q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), model.rotation.y));
  r.updateMatrixWorld(true);
}

// turn a bone so the direction it points (its local +y) points along `dir` in the world
function aim(bone, dir) {
  bone.updateWorldMatrix(true, false);
  const cur = _a.set(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(_q)).normalize();
  _q2.setFromUnitVectors(cur, dir.clone().normalize());
  const world = _q2.multiply(_q);   // new world rotation
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parentQ.invert().multiply(world));
  bone.updateWorldMatrix(false, false);
}
function ik(side, target, pole, handFwd, handUp, turn = null) {
  const up = bones[`upper_arm${side}`], fo = bones[`forearm${side}`], ha = bones[`hand${side}`];
  if (!up || !fo || !ha) return;
  up.updateWorldMatrix(true, true);
  const S0 = up.getWorldPosition(new THREE.Vector3()), E0 = fo.getWorldPosition(new THREE.Vector3()), H0 = ha.getWorldPosition(new THREE.Vector3());
  const a = S0.distanceTo(E0), b = E0.distanceTo(H0);
  // (the target is where the palm closes: the wrist sits back from it along the fingers)
  const T = handFwd ? target.clone().addScaledVector(handFwd.clone().normalize(), -0.075) : target.clone(); const d = Math.min(T.distanceTo(S0), (a + b) * 0.999), dir = T.clone().sub(S0).normalize();
  T.copy(S0).addScaledVector(dir, d);
  // elbow on the circle where the two bones meet, toward the pole
  const cosA = (a * a + d * d - b * b) / (2 * a * d), h = a * Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const mid = S0.clone().addScaledVector(dir, a * cosA);
  const pl = pole.clone().sub(mid); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
  const E = mid.addScaledVector(pl, h);
  aim(up, E.clone().sub(S0));
  fo.updateWorldMatrix(true, false);
  aim(fo, T.clone().sub(fo.getWorldPosition(new THREE.Vector3())));
  // the hand: fingers along handFwd, the back of the hand toward handUp
  if (handFwd) {
    ha.updateWorldMatrix(true, false);
    const yA = handFwd.clone().normalize(), xA = new THREE.Vector3().crossVectors(yA, handUp).normalize(), zA = new THREE.Vector3().crossVectors(xA, yA);
    const want = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(xA, yA, zA));
    const pq = ha.parent.getWorldQuaternion(new THREE.Quaternion());
    want.multiply(HAND_FIX[side]); if (turn) want.multiply(turn);
    ha.quaternion.copy(pq.invert().multiply(want));
    ha.updateWorldMatrix(false, true);
  }
}
const HAND_FIX = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
window.__handFix = HAND_FIX;

// The M4's pistol grip, in the gun's frame (muzzle +z, top +y, his right -x): its middle, the line it runs down (raked
// back 35 deg) and its half-width. The hand: X down the grip (the thumb, on -X, at the top), the back of the hand to the
// right, the fingers forward round the front; the grip's middle 7 cm up the palm from the wrist, 1.2 cm above its own
// middle so the forefinger's knuckle is up under the trigger guard, the palm flat on its right side.
const R_GRIP = (() => {
  const c = new THREE.Vector3(0, -0.046, -0.014), a = new THREE.Vector3(0, -0.82, -0.57).normalize(), hx = 0.0115;
  const Z = new THREE.Vector3(-1, 0, 0), X = a.clone(), Y = new THREE.Vector3().crossVectors(Z, X).normalize();
  const P = c.clone().addScaledVector(a, -0.012);
  const O = P.clone().addScaledVector(Y, -0.07).addScaledVector(Z, 0.015 + hx);
  return { O, Y, Z };
})();
// the hands' seats on the gun (seatPalm): a turn of each hand in its own frame and a move in the gun's frame, found once
// (the search takes seconds, so its answer is kept here: ?seat runs it again and logs the new one, after a change to
//  the hold or the gun)
const SEAT = { R: null, L: { q: new THREE.Quaternion().setFromEuler(new THREE.Euler(35 * Math.PI / 180, -30 * Math.PI / 180, 10 * Math.PI / 180)), local: new THREE.Vector3(-0.0047, 0.0378, 0.0082) } };
if (Q.has("seat")) SEAT.L = null;
function posArms() {
  const r = gear.rifle; if (!r) return;
  const toW = (x, y, z, side) => { const v = new THREE.Vector3(x, y, z); if (SEAT[side]) v.add(SEAT[side].local); return v.applyMatrix4(r.matrixWorld); };
  const dirW = (x, y, z) => new THREE.Vector3(x, y, z).transformDirection(r.matrixWorld);
  const rY = model.rotation.y, rot = v => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), rY);
  // right hand: round the pistol grip, elbow back and out — the grip across the palm, the back of the hand out to his
  // right, the fingers round its front strap and the thumb over its left side (the frame from the M4's own grip, below)
  const RG = R_GRIP, tR = RG.O.clone().addScaledVector(RG.Y, 0.075);
  ik("R", toW(tR.x, tR.y, tR.z, "R"), rot(new THREE.Vector3(-0.6, -0.2, -0.6)), dirW(RG.Y.x, RG.Y.y, RG.Y.z), dirW(RG.Z.x, RG.Z.y, RG.Z.z), SEAT.R && SEAT.R.q);
  // left hand: under the handguard, elbow down
  ik("L", toW(0.0, 0.035, 0.24, "L"), rot(new THREE.Vector3(0.5, -1, 0.2)), dirW(-1, 0.4, 0.15), dirW(0, -0.5, 0.2), SEAT.L && SEAT.L.q);
  for (const side of ["R", "L"]) {
    const G = gear.gloves && gear.gloves[side]; if (!G) continue;
    wearGlove(G, bones["hand" + side]);
    if (!G.fitted) { if (side === "L" && seatHand(G, side)) return posArms(); fitGlove(G); }
  }
}
// the palm laid on the gun, then the fingers closed on it: each joint bent in until it lies on the M4's own surface
// (its triangles, not a box standing in for them), so nothing floats off the grip or the handguard or sinks into it
let gunDist = null;
const HEAD_SCALE = 0.93;
function seatHand(G, side) {
  if (SEAT[side]) return false;
  const r = gear.rifle; r.updateMatrixWorld(true);
  if (!gunDist) gunDist = meshDist(r);
  const b = seatPalm(G, gunDist);
  // (the move, into the gun's frame — and the wrist moves with the palm, so the IK target moves the same)
  if (b) console.log("seat", side, b.ang, b.move.clone().transformDirection(new THREE.Matrix4().copy(r.matrixWorld).invert()).multiplyScalar(b.move.length()).toArray().map(v => +v.toFixed(4)));
  SEAT[side] = b ? { q: b.q, local: b.move.clone().transformDirection(new THREE.Matrix4().copy(r.matrixWorld).invert()).multiplyScalar(b.move.length()), info: b } : { q: null, local: new THREE.Vector3(), info: null };
  window.__seat = SEAT;
  return !!b;
}
function fitGlove(G) {
  const r = gear.rifle; r.updateMatrixWorld(true);
  if (!gunDist) gunDist = meshDist(r);
  wrap(G, gunDist, { most: 100, step: 1.5 });
}
// ---------------------------------------------------------------------------------------------------- each frame
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (mixer) mixer.update(dt);
  // (the head a little smaller than the rig's: the MakeHuman head sat large on the kit — the helmet and headset, worn
  //  on the head bone, come down with it)
  if (bones.head) bones.head.scale.setScalar(HEAD_SCALE);
  if (P.liveFace) P.liveFace(dt);
  if (model) {
    yaw += (yawGoal - yaw) * Math.min(1, dt * 6); model.rotation.y = yaw;
    { const k = Math.min(1, dt * 7); VIEW.zoom += (VIEW.zoomGoal - VIEW.zoom) * k; VIEW.focus += (VIEW.focusGoal - VIEW.focus) * k; placeCamera(); }
    model.updateMatrixWorld(true);
    if (!Q.has("nopose")) { placeRifle(t); posArms(); }
    // (the head, when the clip turns it, eased back to look ahead with a slow scan)
    if (bones.head) { bones.head.rotation.y += Math.sin(t * 0.35) * 0.12 * 0.02; }
  }
  for (const o of squadOps) o.update(dt);
  if (squadLight) { squadLight.intensity += ((squadLight.userData.goal || 0) - squadLight.intensity) * Math.min(1, dt * 4); }
  renderFrame(scene, camera);
  if (readyFrames > 0 && --readyFrames === 0 && onReady) onReady();
}

// ---- his squad, with him on the roof: the men he leads stood behind him in a loose wedge, each as he goes into battle
// (his face, his gun), at ease, the gun lowered. The battle's own soldiers (operator.js), loaded once the man himself is in
// (the first at his right shoulder: on the main screen the war map's card is over his left)
const SPOTS = [[0.95, -0.95, -0.2], [-0.95, -0.9, 0.22], [1.85, -1.3, -0.28], [-1.85, -1.25, 0.3], [2.75, -1.5, -0.34], [-2.75, -1.45, 0.36]];
let squadOps = [], squadSig = "", OPM = null;
export async function setSquad(men, { camo = S.kit.camo, cover = null } = {}) {
  const sig = JSON.stringify([men.map(m => [m.id, m.face, m.gun, m.att]), camo, cover]);
  if (!scene || sig === squadSig) return; squadSig = sig;
  try {
    const O = OPM || (OPM = await import("./operator.js")); await O.loadOperatorAssets();
    const made = [];
    for (let i = 0; i < Math.min(men.length, SPOTS.length); i++) { const m = men[i];
      const T = await O.operatorTemplate("blue", { camo, cover, gun: m.gun || "m4", att: m.att, head: m.face });
      if (sig !== squadSig) { for (const o of made) o.root.removeFromParent(); return; }
      const op = new O.Operator(T, scene), [x, z, yw] = SPOTS[i];
      op.root.position.set(x, 0, z); op.yaw = yw; op.lower = 1; op.pitch = -0.15;
      op.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      made.push(op); }
    for (const o of squadOps) o.root.removeFromParent();
    squadOps = made;
    if (VIEW.squad) resize();
  } catch (e) { console.warn("Peacekeeper: the squad couldn't stand in the lobby", e); }
}
export const squadShown = () => squadOps.length;
// (the squad screen: the camera back far enough to take in all of them)
// (and a broad work light over the whole group, as on a flight line at night, on that screen only: the main view keeps its
//  one man in the key light, the men behind him in the half-dark)
let squadLight = null;
export function frameSquad(on) {
  VIEW.squad = on; VIEW.zoomGoal = 0;
  if (scene && !squadLight) { squadLight = new THREE.SpotLight(0xffd9b0, 0, 18, 0.62, 0.85, 1.3); squadLight.position.set(0.5, 5.2, 5.5); squadLight.target.position.set(0, 0.9, -1.1);
    squadLight.castShadow = true; squadLight.shadow.mapSize.set(1024, 1024); squadLight.shadow.bias = -0.0005; scene.add(squadLight, squadLight.target); }
  if (squadLight) squadLight.userData.goal = on ? 70 : 0;
  if (camera) resize();
}

// drag to turn him
function drag() {
  let down = null;
  host().addEventListener("pointerdown", e => { down = { x: e.clientX, cy: e.clientY, y: yawGoal, f: VIEW.focusGoal }; host().setPointerCapture(e.pointerId); });
  host().addEventListener("pointermove", e => {
    if (!down) return;
    yawGoal = down.y + (e.clientX - down.x) * 0.008;
    // (zoomed in, up and down runs the camera along him: boots to face)
    if (VIEW.zoomGoal > 0.05) VIEW.focusGoal = Math.min(1.68, Math.max(0.2, down.f + (e.clientY - down.cy) * 0.004));
  });
  host().addEventListener("pointerup", () => { down = null; });
  // (a mouse wheel's clicks, a trackpad's scroll, and a pinch — which arrives as a wheel with ctrl held)
  host().addEventListener("wheel", e => { e.preventDefault(); zoomBy(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)); }, { passive: false });
  host().addEventListener("dblclick", () => { VIEW.zoomGoal = 0; VIEW.focusGoal = 1.45; });
  addEventListener("keydown", e => { if (e.target.closest && e.target.closest("input")) return; if (e.key === "+" || e.key === "=") zoomBy(0.15); if (e.key === "-") zoomBy(-0.15); });
}
export function setYaw(y) { yawGoal = y; }
export function frameFull(on) { VIEW.full = on; VIEW.zoomGoal = 0; if (camera) resize(); }
// the guns loaded (for the armoury's pictures and the gunsmith)
export const soldierGuns = () => guns;
// the gun he holds: the loadout's primary, as fitted out in the gunsmith; the gloves fitted to it again
export function setPrimary(key, att) {
  if (!guns || !guns[key] || !gear.gloves) return;
  const sig = key + JSON.stringify(att || {}); if (gear.rifleSig === sig) return;
  let obj; try { obj = buildGun(guns, key, att || undefined).obj; } catch (e) { console.warn("lobby gun", e); return; }
  if (gear.rifle) scene.remove(gear.rifle);
  gear.rifle = obj; gear.rifleSig = sig; scene.add(obj);
  gunDist = null; for (const sd of ["R", "L"]) gear.gloves[sd].fitted = false;
}
// where a bone is on the screen, in CSS pixels (for the loadout's callout lines)
export function boneScreen(name, off = [0, 0, 0]) {
  const b = bones[name]; if (!b || !camera) return null;
  const p = b.localToWorld(new THREE.Vector3(...off)).project(camera);
  return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, on: p.z < 1 };
}
// the loadout's pack (bigger or smaller) and its radio, on the back
export function setGear(g) {
  if (!gear.pack || !g) return;
  // (the helmet and the vest he has on, rebuilt in place when they change)
  const swap = (k, make) => { const old = gear[k]; if (!old) return; const n = make(); n.position.copy(old.position); n.quaternion.copy(old.quaternion); n.scale.copy(old.scale); n.visible = old.visible; old.parent.add(n); old.parent.remove(old); gear[k] = n; };
  if (g.helmet && gear.helmetKind !== g.helmet) { swap("helmet", () => helmet(helmetCover, g.helmet, gear.face)); gear.helmetKind = g.helmet; }
  if (g.vest && gear.vestKind !== g.vest) { swap("carrier", () => carrier(gear.camoMats[0], null, g.vest)); gear.vestKind = g.vest; }
  const k = ({ assault: 0.88, patrol: 0.96, ruck: 1.08 }[g.pack] || 0.88) / 0.88;
  // (the pack's body rebuilt at its size, in the old one's place; the straps stay fitted)
  if (gear.packK !== k) { const old = gear.pack, n = backpack(gear.camoMats[0], k); n.position.copy(old.position); n.quaternion.copy(old.quaternion); n.scale.copy(old.scale);
    old.parent.add(n); old.parent.remove(old); gear.pack = n; gear.packK = k; }
  if (gear.radio) { gear.radio.parent.remove(gear.radio); gear.radio = null; }
  if (g.radio && g.radio !== "hand") { const r = radioSet(g.radio); r.position.copy(gear.pack.position); r.quaternion.copy(gear.pack.quaternion); r.scale.copy(gear.pack.scale); gear.pack.parent.add(r); gear.radio = r; }
}
export function soldierRenderer() { return renderer; }
export function setShadows(lv) { if (!renderer) return; renderer.shadowMap.enabled = lv > 0; scene.traverse(o => { if (o.isLight && o.shadow) o.shadow.mapSize.set(lv > 1 ? 2048 : 1024, lv > 1 ? 2048 : 1024); if (o.material) o.material.needsUpdate = true; }); }
export function setFov(f) { VIEW.fovK = f / 75; if (camera) resize(); }
