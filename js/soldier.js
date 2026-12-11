// PEACEMAKER — the soldier on the main menu: a Reckoning MakeHuman rig re-dressed in modern kit (camouflage, a high-cut
// helmet with headset, a plate carrier with its pouches, a carbine held at the low ready), on a rooftop at night.
import * as THREE from "three";
import { GLTFLoader } from "../lib/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../lib/libs/meshopt_decoder.module.js";
import { camoTexture } from "./camo.js";

const Q = new URLSearchParams(location.search);
export const S = { kit: { camo: "marpat", helmet: "camo" } };

let renderer, scene, camera, model, mixer, bones = {}, gear = {}, clothMats = [], helmetCover, yaw = 0, yawGoal = 0, clock = new THREE.Clock();
const host = () => document.getElementById("stage");

// ---------------------------------------------------------------------------------------------------- the scene
export async function startSoldier() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  host().appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  scene.environment = nightEnv();
  scene.environmentIntensity = 0.55;
  lights(); roof();
  addEventListener("resize", resize); resize();
  drag();
  await loadSoldier();
  renderer.setAnimationLoop(frame);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  // (framed from the knees up, the man a little low so the top bar has the sky)
  const narrow = w / h < 1.2;
  camera.fov = narrow ? 30 : 19; camera.position.set(0, 1.36, narrow ? 4.6 : 4.15);
  camera.lookAt(0, narrow ? 1.12 : 1.22, 0); camera.updateProjectionMatrix();
}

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
  const fill = new THREE.DirectionalLight(0x7f95c8, 1.4); fill.position.set(3, 1.6, 2.4); scene.add(fill);
  // rim: the violet glow behind and above
  const rim = new THREE.SpotLight(0x8a7dff, 90, 10, 0.6, 0.8, 1.4); rim.position.set(1.2, 3.2, -2.6); rim.target.position.set(0, 1.3, 0); scene.add(rim, rim.target);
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
const HIDE = /_(hat|cuff|belt|coat|leather|metal|wood|linen|vest|stockings|legs|handrest[LR]_skin)$/;
async function loadSoldier() {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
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
  buildGear();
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
  const n = m.name.replace(/^musketeer_/, "");
  if (n === "coat" || n === "legs") {
    // (the body's shirt and trousers: camouflage, matte, with the weave)
    const c = new THREE.MeshStandardMaterial({ name: "cloth_" + n, map: camoTexture(S.kit.camo, 1), roughness: 0.93, metalness: 0, color: 0xb8b8b8 });
    clothMats.push(c); return c;
  }
  if (n === "stockings" || n === "leather") return new THREE.MeshStandardMaterial({ name: "boot", color: 0x2a2722, roughness: 0.7, metalness: 0 });
  if (m.isMeshStandardMaterial) { m.envMapIntensity = 0.6; }
  return m;
}

export function setCamo(key) {
  S.kit.camo = key;
  for (const m of clothMats) { m.map = camoTexture(key, 1); m.needsUpdate = true; }
  if (helmetCover && S.kit.helmet === "camo") { helmetCover.map = camoTexture(key, 1.2); helmetCover.needsUpdate = true; }
  for (const m of gear.camoMats || []) { m.map = camoTexture(key, 1.5); m.needsUpdate = true; }
}
export function setHelmet(kind) {
  S.kit.helmet = kind;
  if (!helmetCover) return;
  helmetCover.map = kind === "camo" ? camoTexture(S.kit.camo, 1.2) : null;
  helmetCover.color.set(kind === "tan" ? 0x9c8a68 : kind === "black" ? 0x1d1f22 : kind === "green" ? 0x4a5240 : 0xcfcfcf);
  helmetCover.needsUpdate = true;
  if (gear.helmet) gear.helmet.visible = kind !== "none";
}

// ---------------------------------------------------------------------------------------------------- the kit
const M = {};
function mats() {
  M.poly = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.62, metalness: 0.1 });
  M.metal = new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.38, metalness: 0.75 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.6 });
  M.nylon = new THREE.MeshStandardMaterial({ color: 0x4f5240, roughness: 0.9, metalness: 0 });
  M.strap = new THREE.MeshStandardMaterial({ color: 0x2b2d25, roughness: 0.85 });
  M.rubber = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.75 });
  M.coyote = new THREE.MeshStandardMaterial({ color: 0x7a6a4e, roughness: 0.88 });
}
const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (parent) parent.add(m); return m; };

// a box with its edges rounded: an extruded rounded rectangle
function rbox(w, h, d, r = 0.01, seg = 3) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  const s = new THREE.Shape(), x = -w / 2 + r, y = -h / 2 + r, W = w - 2 * r, H = h - 2 * r;
  s.moveTo(x, y - r); s.lineTo(x + W, y - r); s.quadraticCurveTo(x + W + r, y - r, x + W + r, y); s.lineTo(x + W + r, y + H);
  s.quadraticCurveTo(x + W + r, y + H + r, x + W, y + H + r); s.lineTo(x, y + H + r); s.quadraticCurveTo(x - r, y + H + r, x - r, y + H);
  s.lineTo(x - r, y); s.quadraticCurveTo(x - r, y - r, x, y - r);
  const bev = Math.min(r, d / 2 - 1e-4);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.6, bevelSegments: seg, curveSegments: seg * 2 });
  g.translate(0, 0, -(d - 2 * bev) / 2); g.computeVertexNormals(); return g;
}
// a side profile (x along the gun, y up) pushed out sideways to a width, centred: the carbine's pieces
function profile(pts, width, bevel = 0.003) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -(width - 2 * bevel) / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g;   // (x along → z forward)
}
const cyl = (r, l, seg = 16, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, l, seg); g.rotateX(Math.PI / 2); return g; };   // along z

// the carbine: origin at the pistol grip where the right hand closes, the muzzle toward +z, its top toward +y
function carbine() {
  const g = new THREE.Group();
  // lower receiver and pistol grip
  mesh(profile([[-0.06, 0.0], [0.11, 0.0], [0.115, 0.03], [0.1, 0.045], [-0.06, 0.045]], 0.03), M.metal, 0, 0.0, 0, g);
  mesh(profile([[-0.04, 0.005], [0.0, 0.005], [-0.035, -0.105], [-0.075, -0.1], [-0.055, -0.01]], 0.028, 0.006), M.poly, 0, 0, 0, g);
  // trigger guard
  const tg = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 6, 16, Math.PI), M.metal); tg.rotation.set(0, Math.PI / 2, Math.PI); tg.position.set(0, 0.0, 0.03); g.add(tg);
  // magazine: curved, a little forward of the grip
  mesh(profile([[0.04, 0.005], [0.105, 0.005], [0.125, -0.08], [0.14, -0.17], [0.08, -0.18], [0.065, -0.09], [0.045, 0.005]], 0.024, 0.004), M.poly, 0, 0, 0, g);
  // upper receiver, with its rail
  mesh(rbox(0.032, 0.05, 0.2, 0.006), M.metal, 0, 0.07, 0.04, g);
  const rail = mesh(new THREE.BoxGeometry(0.022, 0.012, 0.2), M.metal, 0, 0.1, 0.04, g);
  for (let i = 0; i < 12; i++) mesh(new THREE.BoxGeometry(0.024, 0.006, 0.006), M.metal, 0, 0.107, -0.05 + i * 0.016, g);
  void rail;
  // charging handle, ejection port cover, forward assist
  mesh(new THREE.BoxGeometry(0.04, 0.008, 0.02), M.metal, 0, 0.09, -0.07, g);
  mesh(cyl(0.007, 0.03), M.metal, -0.022, 0.075, 0.02, g).rotation.y = 0.5;
  // handguard: long, eight-sided, with slots
  const hg = mesh(cyl(0.024, 0.33, 8), M.poly, 0, 0.068, 0.305, g); hg.rotation.z = Math.PI / 8; hg.scale.set(1, 1.08, 1);
  for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.004, 0.008, 0.03), M.rubber, sx * 0.023, 0.068, 0.18 + i * 0.042, g);
  mesh(new THREE.BoxGeometry(0.02, 0.008, 0.33), M.poly, 0, 0.095, 0.305, g);
  // barrel and muzzle device
  mesh(cyl(0.0085, 0.2), M.metal, 0, 0.068, 0.55, g);
  mesh(cyl(0.012, 0.055, 12), M.metal, 0, 0.068, 0.67, g);
  // buffer tube and stock
  mesh(cyl(0.015, 0.2), M.metal, 0, 0.055, -0.15, g);
  mesh(profile([[-0.31, -0.035], [-0.31, 0.09], [-0.17, 0.085], [-0.17, 0.035], [-0.24, 0.02], [-0.25, -0.03]], 0.04, 0.006), M.poly, 0, 0, 0, g);
  mesh(rbox(0.042, 0.13, 0.016, 0.006), M.rubber, 0, 0.028, -0.315, g);
  // optic: a compact 4x scope on a mount
  const op = new THREE.Group(); op.position.set(0, 0.145, 0.03); g.add(op);
  mesh(new THREE.BoxGeometry(0.03, 0.025, 0.06), M.metal, 0, -0.022, 0, op);
  mesh(cyl(0.02, 0.13, 20), M.metal, 0, 0.004, 0, op);
  mesh(cyl(0.024, 0.03, 20), M.metal, 0, 0.004, 0.065, op);
  mesh(cyl(0.023, 0.025, 20), M.metal, 0, 0.004, -0.06, op);
  mesh(new THREE.CircleGeometry(0.021, 20), M.glass, 0, 0.004, 0.0805, op);
  mesh(rbox(0.022, 0.012, 0.03, 0.004), M.metal, 0, 0.03, 0.01, op);
  // a sling, hanging slack from the stock forward
  const sl = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.02, 0.0, -0.28), new THREE.Vector3(-0.03, -0.12, -0.12), new THREE.Vector3(-0.03, -0.1, 0.18), new THREE.Vector3(-0.025, 0.04, 0.42)]);
  mesh(new THREE.TubeGeometry(sl, 30, 0.006, 5), M.strap, 0, 0, 0, g).scale.x = 1;
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  // (built a touch long: to an M4's 84 cm)
  const outer = new THREE.Group(); g.scale.setScalar(0.85); outer.add(g); return outer;
}

// the helmet: a high-cut shell in a cloth cover, rails at its sides, the shroud for night eyes at the brow
function helmet() {
  const g = new THREE.Group();
  helmetCover = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.85, map: camoTexture(S.kit.camo, 1.2) });
  const shell = new THREE.SphereGeometry(0.128, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5);
  // (cut high over the ears: the shell's edge lifted at the sides)
  const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), side = Math.abs(x) / 0.128;
    const front = z > 0 ? z / 0.128 : 0, back = z < 0 ? -z / 0.128 : 0;
    const lift = 0.05 * Math.pow(side, 3) * (1 - back * 0.6) + 0.012 * front;
    if (y < lift) p.setY(i, Math.max(y, lift - 0.002));
  }
  shell.computeVertexNormals();
  const sh = mesh(shell, helmetCover, 0, 0, 0, g); sh.scale.set(1.0, 0.95, 1.12);
  // its rim, a rubber edge
  mesh(new THREE.TorusGeometry(0.128, 0.006, 6, 48), M.rubber, 0, 0.004, 0, g).rotation.x = Math.PI / 2;
  g.children[g.children.length - 1].scale.set(1, 1.12, 1);
  // side rails
  for (const s of [-1, 1]) { const r = mesh(rbox(0.012, 0.025, 0.11, 0.004), M.poly, s * 0.124, 0.04, 0.0, g); r.rotation.z = -s * 0.25; }
  // NVG shroud
  mesh(rbox(0.05, 0.035, 0.018, 0.006), M.poly, 0, 0.075, 0.135, g).rotation.x = -0.35;
  // velcro patches top and back
  mesh(rbox(0.07, 0.004, 0.05, 0.002), M.coyote, 0, 0.122, -0.02, g).rotation.x = 0.1;
  // a strobe on the back
  mesh(rbox(0.025, 0.02, 0.02, 0.005), M.poly, 0, 0.08, -0.135, g);
  // headset: cups over the ears, a boom mic to the mouth
  for (const s of [-1, 1]) {
    const cup = mesh(cyl(0.042, 0.035, 24), M.poly, 0, 0, 0, g); cup.rotation.y = Math.PI / 2; cup.position.set(s * 0.112, -0.105, 0.0); cup.scale.set(1, 1.25, 1);
    mesh(cyl(0.034, 0.01, 20), M.rubber, 0, 0, 0, cup).position.z = s * 0;
  }
  const boom = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.125, -0.12, 0.025), new THREE.Vector3(-0.11, -0.16, 0.08), new THREE.Vector3(-0.065, -0.18, 0.12), new THREE.Vector3(-0.035, -0.178, 0.132)]);
  mesh(new THREE.TubeGeometry(boom, 16, 0.004, 6), M.poly, 0, 0, 0, g);
  mesh(new THREE.SphereGeometry(0.011, 10, 8), M.rubber, -0.033, -0.178, 0.134, g);
  // chin strap
  for (const s of [-1, 1]) { const st = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.112, -0.06, 0.035), new THREE.Vector3(s * 0.098, -0.17, 0.06), new THREE.Vector3(s * 0.05, -0.235, 0.08), new THREE.Vector3(0, -0.245, 0.085)]); mesh(new THREE.TubeGeometry(st, 12, 0.006, 4), M.strap, 0, 0, 0, g).scale.set(1, 1, 1); }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

// the plate carrier: front and back plates in cloth, a cummerbund round the sides, three rifle magazines in pouches,
// a radio, shoulder straps, a tourniquet
function carrier() {
  const g = new THREE.Group(), cam = new THREE.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 0.9, map: camoTexture(S.kit.camo, 1.5) });
  gear.camoMats = [cam];
  const front = mesh(rbox(0.3, 0.33, 0.045, 0.02), cam, 0, 0, 0.0, g);
  const back = mesh(rbox(0.31, 0.36, 0.04, 0.02), cam, 0, 0.0, -0.27, g); void front; void back;
  // cummerbund
  for (const s of [-1, 1]) { const c = mesh(rbox(0.03, 0.17, 0.25, 0.013), cam, s * 0.165, -0.07, -0.135, g); c.rotation.y = s * 0.06; }
  // shoulder straps over the top
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.1, 0.15, 0.0), new THREE.Vector3(s * 0.105, 0.2, -0.07), new THREE.Vector3(s * 0.105, 0.205, -0.17), new THREE.Vector3(s * 0.1, 0.16, -0.255)]);
    const st = mesh(new THREE.TubeGeometry(c, 14, 0.02, 8), cam, 0, 0, 0, g); st.scale.set(1, 0.55, 1); st.position.y = 0.075;
  }
  // magazine pouches across the front, with their flaps
  for (let i = -1; i <= 1; i++) {
    mesh(rbox(0.082, 0.12, 0.04, 0.012), cam, i * 0.088, -0.09, 0.04, g);
    mesh(rbox(0.084, 0.03, 0.045, 0.01), cam, i * 0.088, -0.03, 0.045, g);
    mesh(new THREE.BoxGeometry(0.02, 0.012, 0.004), M.rubber, i * 0.088, -0.035, 0.068, g);
  }
  // admin pouch above, with a patch
  mesh(rbox(0.2, 0.08, 0.025, 0.01), cam, 0, 0.065, 0.032, g);
  mesh(rbox(0.07, 0.035, 0.004, 0.003), M.coyote, 0.045, 0.07, 0.046, g);
  // radio on his left, the antenna up behind
  mesh(rbox(0.06, 0.11, 0.045, 0.01), M.nylon, 0.185, 0.03, -0.24, g);
  mesh(cyl(0.004, 0.32, 6), M.rubber, 0.19, 0.24, -0.25, g).rotation.x = Math.PI / 2 - 0.15;
  // tourniquet on the right shoulder strap
  mesh(rbox(0.035, 0.08, 0.03, 0.008), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 }), -0.1, 0.12, 0.03, g);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

// a belt with a holster and pouches
function belt() {
  const g = new THREE.Group(), cam = gear.camoMats[0];
  const b = mesh(new THREE.TorusGeometry(0.155, 0.02, 6, 40), M.nylon, 0, 0, 0, g); b.rotation.x = Math.PI / 2; b.scale.set(1, 0.62, 1.8);
  mesh(rbox(0.06, 0.035, 0.012, 0.004), M.metal, 0, 0, 0.13, g);
  // holster on the right thigh
  const h = mesh(rbox(0.05, 0.19, 0.11, 0.015), M.poly, -0.19, -0.1, 0.0, g); h.rotation.z = 0.08;
  mesh(rbox(0.06, 0.08, 0.05, 0.012), cam, 0.18, -0.02, -0.04, g);
  mesh(rbox(0.07, 0.09, 0.05, 0.012), cam, 0.08, -0.03, -0.14, g);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

function kneepad() { const g = new THREE.Group(); mesh(rbox(0.09, 0.11, 0.04, 0.02), M.poly, 0, 0, 0, g); g.children[0].castShadow = true; return g; }
function gloveCuff() { const g = new THREE.Group(); mesh(cyl(0.036, 0.05, 12), M.poly, 0, 0, 0, g); return g; }

// fit a piece to the body in its rest pose, then hang it on its bone so it moves with him
const _v = new THREE.Vector3();
function wear(obj, bone, at, rot = [0, 0, 0], scale = 1) {
  const b = bones[bone]; if (!b) return obj;
  obj.position.copy(b.getWorldPosition(_v)).add(new THREE.Vector3(...at));
  obj.rotation.set(...rot); obj.scale.setScalar(scale);
  scene.add(obj); obj.updateMatrixWorld(true); b.attach(obj); return obj;
}

function buildGear() {
  mats();
  // (fitted in the rest pose: the clip not yet stepped)
  const head = bones.head, chest = bones.chest;
  head.updateWorldMatrix(true, false);
  gear.helmet = wear(helmet(), "head", [0, 0.152, 0.008], [-0.06, 0, 0], 0.8);
  gear.carrier = wear(carrier(), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  gear.belt = wear(belt(), "hips", [0, 0.02, 0.0]);
  gear.knees = [wear(kneepad(), "shinL", [0, 0, 0.07]), wear(kneepad(), "shinR", [0, 0, 0.07])];
  gear.rifle = carbine(); scene.add(gear.rifle);
  for (const s of ["L", "R"]) for (const o of model.getObjectsByProperty("name", `musketeer_handgrip${s}_skin`)) o.visible = true;
  void chest;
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
function ik(side, target, pole, handFwd, handUp) {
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
    ha.quaternion.copy(pq.invert().multiply(want.multiply(HAND_FIX[side])));
    ha.updateWorldMatrix(false, true);
  }
}
const HAND_FIX = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
window.__handFix = HAND_FIX;

function posArms() {
  const r = gear.rifle; if (!r) return;
  const toW = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(r.matrixWorld);
  const dirW = (x, y, z) => new THREE.Vector3(x, y, z).transformDirection(r.matrixWorld);
  const rY = model.rotation.y, rot = v => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), rY);
  // right hand: round the pistol grip, elbow back and out
  ik("R", toW(-0.012, -0.04, -0.03), rot(new THREE.Vector3(-0.6, -0.2, -0.6)), dirW(-1, -0.3, 0.3), dirW(0, 0.2, -1));
  // left hand: under the handguard, elbow down
  ik("L", toW(0.0, 0.035, 0.24), rot(new THREE.Vector3(0.5, -1, 0.2)), dirW(-1, 0.4, 0.15), dirW(0, -0.5, 0.2));
}

// ---------------------------------------------------------------------------------------------------- each frame
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (mixer) mixer.update(dt);
  if (model) {
    yaw += (yawGoal - yaw) * Math.min(1, dt * 6); model.rotation.y = yaw;
    model.updateMatrixWorld(true);
    if (!Q.has("nopose")) { placeRifle(t); posArms(); }
    // (the head, when the clip turns it, eased back to look ahead with a slow scan)
    if (bones.head) { bones.head.rotation.y += Math.sin(t * 0.35) * 0.12 * 0.02; }
  }
  renderer.render(scene, camera);
}

// drag to turn him
function drag() {
  let down = null;
  host().addEventListener("pointerdown", e => { down = { x: e.clientX, y: yawGoal }; host().setPointerCapture(e.pointerId); });
  host().addEventListener("pointermove", e => { if (down) yawGoal = down.y + (e.clientX - down.x) * 0.008; });
  host().addEventListener("pointerup", () => { down = null; });
}
export function setYaw(y) { yawGoal = y; }
export function soldierRenderer() { return renderer; }
export function setShadows(lv) { if (!renderer) return; renderer.shadowMap.enabled = lv > 0; scene.traverse(o => { if (o.isLight && o.shadow) o.shadow.mapSize.set(lv > 1 ? 2048 : 1024, lv > 1 ? 2048 : 1024); if (o.material) o.material.needsUpdate = true; }); }
export function setFov(f) { if (camera) { camera.fov = 19 * f / 75; camera.updateProjectionMatrix(); } }
