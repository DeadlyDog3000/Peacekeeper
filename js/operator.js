// PEACEKEEPER — soldiers for the battlefield: the menu's operator (Reckoning's MakeHuman rig, the MPFB face, the kit,
// the gloves) dressed once per side as a template, then cloned for each man. Each clone carries its own skeleton,
// clips (idle, walk, run, strafe, crouch) and rifle; every frame the rifle is put to his shoulder along where he aims
// and both arms are brought to it by two-bone IK, the gloves already closed on that gun.
//
// The kit is many small parts: on the template every piece hung on a bone is merged into one mesh per material, and
// each glove, closed on its gun, into one more — a man is ~40 draws instead of ~400.
import * as THREE from "three";
import { GLTFLoader } from "../lib/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../lib/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "../lib/utils/SkeletonUtils.js";
import { mergeGeometries } from "../lib/utils/BufferGeometryUtils.js";
import { camoTexture } from "./camo.js";
import { fitHead } from "./face.js";
import { makeGlove, wrap, meshDist } from "./hands.js";
import { initMats, helmet, carrier, backpack, belt, kneepad, camoGear, loadGuns, boot, blouse, mesh } from "./kit.js";

const D = Math.PI / 180;
const HIDE = /_(hat|cuff|belt|coat|leather|metal|wood|linen|vest|stockings|legs|hand(rest|grip)[LR]_skin)$/;
const TILE = 0.42, HEAD_SCALE = 0.93;
export const CLIPS = ["Idle", "Walk", "Run", "Strafe", "Crouch", "CrouchWalk", "HitChest"];

// ---------------------------------------------------------------------------------------------------- the guns' holds
// Each hand's place on each gun, in the gun's frame (origin at the pistol grip, muzzle +z, top +y, his right -x): where
// the palm closes, the way the fingers run, the way the back of the hand faces, and a last turn of the hand.
const HOLDS = (() => {
  const grip = (c, a, hx) => {
    a = new THREE.Vector3(...a).normalize(); c = new THREE.Vector3(...c);
    const Z = new THREE.Vector3(-1, 0, 0), X = a.clone(), Y = new THREE.Vector3().crossVectors(Z, X).normalize();
    const P = c.clone().addScaledVector(a, -0.012), O = P.clone().addScaledVector(Y, -0.07).addScaledVector(Z, 0.015 + hx);
    return { at: O.clone().addScaledVector(Y, 0.075), fwd: Y, up: Z, turn: null };
  };
  const seatL = new THREE.Quaternion().setFromEuler(new THREE.Euler(35 * D, -30 * D, 10 * D));
  return {
    m4: { R: grip([0, -0.046, -0.014], [0, -0.82, -0.57], 0.0115),
      L: { at: new THREE.Vector3(0, 0.035, 0.24).add(new THREE.Vector3(-0.0047, 0.0378, 0.0082)), fwd: new THREE.Vector3(-1, 0.4, 0.15).normalize(), up: new THREE.Vector3(0, -0.5, 0.2), turn: seatL } },
    akm: { R: grip([-0.009, -0.05, -0.02], [0, -0.86, -0.5], 0.012),
      L: { at: new THREE.Vector3(-0.009, 0.05, 0.33), fwd: new THREE.Vector3(-1, 0.4, 0.15).normalize(), up: new THREE.Vector3(0, -0.5, 0.2), turn: seatL } },
  };
})();
// the hand's frame for a hold: the wrist (the hand bone's origin) 7.5 cm back from the palm, and its turn
function handFrame(h) {
  const yA = h.fwd.clone().normalize(), xA = new THREE.Vector3().crossVectors(yA, h.up).normalize(), zA = new THREE.Vector3().crossVectors(xA, yA);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA));
  if (h.turn) q.multiply(h.turn);
  return { wrist: h.at.clone().addScaledVector(yA, -0.075), q };
}

// ---------------------------------------------------------------------------------------------------- merging
// every mesh under `g` merged into one per material, in g's own frame (positions, normals and uvs only)
function bake(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), by = new Map(), drop = [];
  g.traverse(o => {
    if (!o.isMesh || o === g || o.isSkinnedMesh) return;
    drop.push(o); if (!o.visible || (o.material && o.material.visible === false)) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    geo.morphAttributes = {};
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!by.has(m)) by.set(m, []); by.get(m).push(geo);
  });
  for (const o of drop) o.parent && o.parent.remove(o);
  // (and the empty groups left behind)
  const empty = []; g.traverse(o => { if (o !== g && !o.isMesh && o.children.length === 0 && !o.isBone) empty.push(o); }); for (const o of empty) o.parent && o.parent.remove(o);
  for (const [m, geos] of by) {
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const ms = new THREE.Mesh(merged, m); ms.castShadow = ms.receiveShadow = true; ms.name = "baked"; g.add(ms);
  }
  return g;
}

// ---------------------------------------------------------------------------------------------------- assets
let A = null;
export async function loadOperatorAssets(onStep = () => {}) {
  if (A) return A;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  onStep("LOADING OPERATORS");
  const [gltf, guns] = await Promise.all([loader.loadAsync("models/soldier_base.glb"), loadGuns(loader)]);
  A = { loader, gltf, guns, templates: {}, gloves: {} };
  return A;
}

// a side's look: its camouflage, helmet cover and rifle
export async function operatorTemplate(key, { camo = "marpat", cover = null, gun = "m4" } = {}) {
  if (A.templates[key]) return A.templates[key];
  const scene = new THREE.Scene(), bones = {};
  const model = SkeletonUtils.clone(A.gltf.scene); scene.add(model);
  const clothMat = new THREE.MeshStandardMaterial({ name: "cloth", map: camoTexture(camo, 1), roughness: 0.93, metalness: 0, color: 0xb8b8b8 });
  const hidden = new THREE.MeshStandardMaterial({ name: "shoe", visible: false });
  model.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    if (o.name === "Icosphere" || HIDE.test(o.name)) { o.visible = false; return; }
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const re = m => { const n = m.name.replace(/^musketeer_/, "");
      if (n === "coat" || n === "legs" || n === "stockings") return clothMat;
      if (n === "leather") return hidden;
      if (m.isMeshStandardMaterial) m.envMapIntensity = 0.6; return m; };
    const was = Array.isArray(o.material) ? o.material : [o.material];
    const now = was.map(re); o.material = Array.isArray(o.material) ? now : now[0];
    if (now.includes(clothMat)) wrapUV(o);
  });
  model.updateMatrixWorld(true);
  // the face (its own copy of the head: fitting it takes its meshes)
  try { const head = await A.loader.loadAsync("models/soldier_head.glb"); fitHead({ modelScene: model }, "soldier", head); } catch (e) { console.warn("head", e); }
  earsUnderCups(model);
  model.updateMatrixWorld(true);
  // the kit, in the rest pose, hung on the bones
  initMats();
  const wear = (obj, bone, at, rot = [0, 0, 0], s = 1) => { const b = bones[bone]; b.updateWorldMatrix(true, false);
    obj.position.copy(b.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(...at)); obj.rotation.set(...rot); obj.scale.setScalar(s);
    scene.add(obj); obj.updateMatrixWorld(true); b.attach(obj); return bake(obj); };
  const helmetCover = new THREE.MeshStandardMaterial({ color: cover || 0xcfcfcf, roughness: 0.85, map: cover ? null : camoTexture(camo, 1.2) });
  const cam = camoGear(camoTexture(camo, 2.4));
  wear(helmet(helmetCover), "head", [0, 0.11, 0.016], [-0.06, 0, 0], 0.8);
  wear(carrier(cam), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  wear(backpack(cam), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  wear(belt(cam), "hips", [0, 0.02, 0]);
  wear(kneepad(), "shinL", [0, 0, 0.07]); wear(kneepad(), "shinR", [0, 0, 0.07]);
  const trouser = clothMat;
  for (const sd of ["L", "R"]) {
    const f = bones["foot" + sd].getWorldPosition(new THREE.Vector3()), sh = bones["shin" + sd].getWorldPosition(new THREE.Vector3());
    wear(boot(sd === "L" ? 1 : -1), "foot" + sd, [0, -f.y, -f.z]);
    wear(blouse(trouser), "shin" + sd, [0, -sh.y, -sh.z]);
    sleeve(scene, bones, sd, clothMat);
  }
  // the gloves, closed on this gun
  const gloves = glovesFor(gun);
  const T = { key, scene, model, bones, gun, gloves, clothMat };
  A.templates[key] = T; return T;
}

function earsUnderCups(model) {
  model.traverse(o => { if (!/soldier_head_(skin)$/.test(o.name)) return;
    const g = o.geometry = o.geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(x) < 0.07 || y < 1.57 || y > 1.67 || z < -0.04 || z > 0.02) continue;
      const ey = Math.max(0, 1 - Math.abs(y - 1.62) / 0.05), ez = Math.max(0, 1 - Math.abs(z + 0.009) / 0.031), f = Math.min(1, ey * 1.6) * Math.min(1, ez * 1.6);
      const lim = 0.077; if (Math.abs(x) > lim) p.setX(i, Math.sign(x) * (Math.abs(x) - (Math.abs(x) - lim) * 0.75 * f)); }
    g.computeBoundingSphere(); });
}
function wrapUV(o) {
  const g = o.geometry; if (g.userData.wrapped) return;
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix);
    const arm = Math.abs(v.x) > 0.17 && v.y > 0.95, cx = arm ? Math.sign(v.x) * 0.22 : 0;
    const a = Math.atan2(v.x - cx, v.z), r = arm ? 0.05 : 0.14;
    uv[i * 2] = (a * r + (arm ? 0.31 * Math.sign(v.x) : 0)) / TILE; uv[i * 2 + 1] = v.y / TILE;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.userData.wrapped = true;
}
// the shirt's sleeve down the forearm, and the glove's cuff over its end (as on the menu)
function sleeve(scene, bones, side, mat) {
  const b = bones["forearm" + side], h = bones["hand" + side];
  const p0 = b.getWorldPosition(new THREE.Vector3()), p1 = h.getWorldPosition(new THREE.Vector3()), len = p0.distanceTo(p1);
  const geo = new THREE.CylinderGeometry(0.033, 0.047, len, 20, 4, true); geo.translate(0, len / 2 - 0.01, 0);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.26 / TILE, uv.getY(i) * len / TILE);
  const g = new THREE.Group(); b.updateWorldMatrix(true, false);
  const q = new THREE.Quaternion(); b.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  g.position.copy(p0); g.quaternion.copy(q);
  mesh(geo, mat, 0, 0, 0, g);
  for (const [y, r] of [[0.35, 0.043], [0.62, 0.039]]) mesh(new THREE.TorusGeometry(r, 0.0045, 6, 24), mat, 0, len * y, 0, g).rotation.x = Math.PI / 2;
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x6a5840, roughness: 0.9, side: THREE.DoubleSide });
  const cg = new THREE.CylinderGeometry(0.0335, 0.037, 0.06, 20, 1, true); cg.translate(0, len - 0.035, 0); mesh(cg, cuffMat, 0, 0, 0, g);
  const lip = new THREE.TorusGeometry(0.0365, 0.0025, 6, 24); lip.rotateX(Math.PI / 2); lip.translate(0, len - 0.064, 0); mesh(lip, cuffMat, 0, 0, 0, g);
  const cap = new THREE.SphereGeometry(0.0335, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.35, 1); cap.translate(0, len - 0.005, 0); mesh(cap, cuffMat, 0, 0, 0, g);
  scene.add(g); g.updateMatrixWorld(true); b.attach(g); bake(g);
}
// both gloves closed on a gun: each set where its hold puts it on the gun (standing alone at the origin), its fingers
// bent in until they lie on the gun's own surface, then merged into one mesh in the hand's frame
function glovesFor(gun) {
  if (A.gloves[gun]) return A.gloves[gun];
  const src = A.guns[gun].pivot.clone(true); src.position.set(0, 0, 0); src.quaternion.identity(); src.updateMatrixWorld(true);
  const dist = meshDist(src), out = {};
  for (const side of ["R", "L"]) {
    const G = makeGlove(side), f = handFrame(HOLDS[gun][side]);
    G.root.position.copy(f.wrist); G.root.quaternion.copy(f.q); G.root.updateMatrixWorld(true);
    wrap(G, dist, { most: 100, step: 1.5 });
    G.root.position.set(0, 0, 0); G.root.quaternion.identity();
    out[side] = bake(G.root);
  }
  return (A.gloves[gun] = out);
}

// ---------------------------------------------------------------------------------------------------- a man
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export class Operator {
  constructor(T, parent) {
    this.T = T; this.root = new THREE.Group(); parent.add(this.root);
    this.model = SkeletonUtils.clone(T.model); this.root.add(this.model);
    this.bones = {}; this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isMesh) o.frustumCulled = false; });
    this.gun = A.guns[T.gun].pivot.clone(true); parent.add(this.gun);
    this.gun.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.hold = HOLDS[T.gun];
    this.gloves = {}; for (const sd of ["R", "L"]) { const g = T.gloves[sd].clone(true); parent.add(g); this.gloves[sd] = g; }
    this.mixer = new THREE.AnimationMixer(this.model); this.acts = {};
    for (const n of CLIPS) { const c = A.gltf.animations.find(a => a.name === n); if (c) { const a = this.mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play(); this.acts[n] = a; } }
    this.weights = {}; for (const n in this.acts) this.weights[n] = 0;
    this.want = "Idle"; this.weights.Idle = 1; this.acts.Idle.setEffectiveWeight(1);
    this.yaw = 0; this.pitch = 0; this.lower = 0; this.dead = 0; this.kick = 0;
    this.mixer.update(Math.random() * 3);
  }
  set position(v) { this.root.position.copy(v); }
  get position() { return this.root.position; }
  // which clip plays (blended over a fifth of a second), and how fast
  play(name, speed = 1) { this.want = name; if (this.acts[name]) this.acts[name].timeScale = speed; }
  // where the muzzle is and which way it points (for shots and flashes)
  muzzle(out = new THREE.Vector3()) { const g = A.guns[this.T.gun]; return out.set(0, 0.02, g.box.max.z + g.scene.position.z).applyMatrix4(this.gun.matrixWorld); }
  aimDir(out = new THREE.Vector3()) { return out.set(0, 0, 1).transformDirection(this.gun.matrixWorld); }
  head(out = new THREE.Vector3()) { return this.bones.head.getWorldPosition(out); }
  update(dt) {
    const k = Math.min(1, dt * 6);
    for (const n in this.acts) { const goal = n === this.want ? 1 : 0; this.weights[n] += (goal - this.weights[n]) * k; this.acts[n].setEffectiveWeight(this.weights[n]); }
    if (this.dead) return this.fall(dt);
    this.mixer.update(dt);
    this.root.rotation.y = this.yaw;
    if (this.bones.head) this.bones.head.scale.setScalar(HEAD_SCALE);
    this.root.updateMatrixWorld(true);
    this.lean();
    this.shoulder(dt);
    this.arms();
  }
  // the chest and neck bent with the aim, so the head and the gun look up and down together
  lean() {
    const p = this.pitch * (1 - this.lower);
    for (const [b, f] of [["spine", 0.25], ["chest", 0.3], ["neck", 0.25]]) { const bn = this.bones[b]; if (!bn) continue;
      _a.set(1, 0, 0).applyQuaternion(this.root.quaternion);   // his left-right axis, in the world
      bn.updateWorldMatrix(true, false); bn.getWorldQuaternion(_q);
      _q2.setFromAxisAngle(_a, -p * f).multiply(_q);
      bn.parent.getWorldQuaternion(_q); bn.quaternion.copy(_q.invert().multiply(_q2)); bn.updateWorldMatrix(false, true); }
  }
  // the rifle in his shoulder, along the aim (or lowered, running), riding with the chest
  shoulder(dt) {
    const ch = this.bones.chest; ch.updateWorldMatrix(true, false); ch.getWorldPosition(_v);
    const pitch = this.pitch * (1 - this.lower) - this.lower * 0.55;
    const fwd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), up = new THREE.Vector3().crossVectors(fwd, right).multiplyScalar(-1);
    // (the shoulder pocket: up and out to his right of the chest bone; the grip a forearm's length ahead of it)
    this.kick = Math.max(0, this.kick - dt * 9);
    // (the shoulder pocket: up and out to his right of the chest bone, at the front of the carrier; the stock in it, the
    //  grip a stock's length ahead, the sights at his cheek)
    const sh = _v.clone().addScaledVector(right, 0.12).addScaledVector(UP, 0.17 - this.lower * 0.08).addScaledVector(fwd, 0.08);
    const at = sh.addScaledVector(fwd, 0.27 - this.kick * 0.035 - this.lower * 0.04).addScaledVector(up, -0.06).addScaledVector(right, this.lower * -0.06);
    this.gun.position.copy(at);
    const x = right.clone().negate(); _m.makeBasis(x, up, fwd); this.gun.quaternion.setFromRotationMatrix(_m);
    if (this.lower) this.gun.rotateZ(this.lower * 0.5);
    if (this.kick) this.gun.rotateX(-this.kick * 0.06);
    this.gun.updateMatrixWorld(true);
  }
  arms() {
    const toW = v => v.clone().applyMatrix4(this.gun.matrixWorld), dirW = v => v.clone().transformDirection(this.gun.matrixWorld);
    for (const sd of ["R", "L"]) {
      const h = this.hold[sd], f = handFrame(h);
      const pole = sd === "R" ? new THREE.Vector3(-0.6, -0.4, -0.5) : new THREE.Vector3(0.5, -1, 0.2);
      pole.applyAxisAngle(UP, this.yaw);
      this.ik(sd, toW(f.wrist), pole, _q.copy(this.gun.quaternion).multiply(f.q));
      // (the glove, closed already, on the hand)
      const ha = this.bones["hand" + sd]; ha.updateWorldMatrix(true, false); ha.matrixWorld.decompose(this.gloves[sd].position, this.gloves[sd].quaternion, _s);
      this.gloves[sd].updateMatrixWorld(true);
    }
  }
  // two-bone IK: the wrist to `W`, the elbow toward `pole`, the hand turned to `q` (all in the world)
  ik(sd, W, pole, q) {
    const up = this.bones["upper_arm" + sd], fo = this.bones["forearm" + sd], ha = this.bones["hand" + sd];
    up.updateWorldMatrix(true, true);
    const S0 = up.getWorldPosition(new THREE.Vector3()), E0 = fo.getWorldPosition(new THREE.Vector3()), H0 = ha.getWorldPosition(new THREE.Vector3());
    const a = S0.distanceTo(E0), b = E0.distanceTo(H0), d = Math.min(W.distanceTo(S0), (a + b) * 0.999), dir = W.clone().sub(S0).normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d), h = a * Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const mid = S0.clone().addScaledVector(dir, a * cosA), pl = pole.clone(); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
    const E = mid.addScaledVector(pl, h), T = S0.clone().addScaledVector(dir, d);
    aim(up, E.clone().sub(S0)); fo.updateWorldMatrix(true, false);
    aim(fo, T.clone().sub(fo.getWorldPosition(new THREE.Vector3())));
    ha.updateWorldMatrix(true, false); ha.parent.getWorldQuaternion(_q2);
    ha.quaternion.copy(_q2.invert().multiply(q)); ha.updateWorldMatrix(false, true);
  }
  // shot dead: he goes down backwards and lies there, the rifle dropped beside him
  die(from) {
    if (this.dead) return; this.dead = 1e-3;
    this.fallAxis = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); if (from && Math.random() < 0.5) this.fallAxis.negate();
    this.fallQ = this.root.quaternion.clone(); this.gunV = new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6);
    for (const sd in this.gloves) this.bones["hand" + sd].attach(this.gloves[sd]);
    this.play("HitChest", 1);
  }
  fall(dt) {
    const t0 = this.dead; this.dead = Math.min(1, this.dead + dt * 1.6);
    const e = this.dead * this.dead;
    this.root.quaternion.copy(this.fallQ).premultiply(_q.setFromAxisAngle(this.fallAxis, -e * Math.PI / 2 * 0.96));
    this.root.position.y = this.ground + 0.12 * e;
    if (t0 < 1) this.mixer.update(dt * 0.7);
    if (this.gun.position.y > this.ground + 0.05) { this.gunV.y -= 9.8 * dt; this.gun.position.addScaledVector(this.gunV, dt); this.gun.rotateZ(dt * 3); }
    this.root.updateMatrixWorld(true);
  }
}
function aim(bone, dir) {
  bone.updateWorldMatrix(true, false);
  const cur = _a.set(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(_q)).normalize();
  _q2.setFromUnitVectors(cur, dir.clone().normalize());
  const world = _q2.multiply(_q), parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parentQ.invert().multiply(world)); bone.updateWorldMatrix(false, false);
}
