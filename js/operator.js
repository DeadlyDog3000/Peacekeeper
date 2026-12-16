// PEACEKEEPER — soldiers for the battlefield: the menu's operator (Reckoning's MakeHuman rig, the MPFB face, the kit,
// the gloves) dressed once per side as a template, then cloned for each man. Each clone carries its own skeleton,
// clips (idle, walk, run, strafe, crouch) and rifle; every frame the rifle is put to his shoulder along where he aims
// and both arms are brought to it by two-bone IK, the gloves already closed on that gun.
//
// The kit is many small parts: on the template every piece hung on a bone is merged into one mesh per material, and
// each glove, closed on its gun, into one more — a man is ~40 draws instead of ~400.
import * as THREE from "three";
import { flagCanvas } from "./flags.js";
import { GLTFLoader } from "../lib/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../lib/libs/meshopt_decoder.module.js";
import { MeshoptSimplifier } from "../lib/libs/meshopt_simplifier.module.js";
import * as SkeletonUtils from "../lib/utils/SkeletonUtils.js";
import { sew, dress, single, singleLod } from "./onebody.js";
import { mergeGeometries } from "../lib/utils/BufferGeometryUtils.js";
import { camoTexture } from "./camo.js";
import { GFX } from "./gfx.js";
import { fitHead } from "./face.js";
import { applyLook, lookKey, clean as cleanLook } from "./look.js";
import { makeGlove, wrap, meshDist } from "./hands.js";
import { initMats, helmet, faceUnder, headWrap, wrapSkin, carrier, backpack, radioSet, belt, kneepad, camoGear, loadGuns, boot, blouse, mesh } from "./kit.js";
import { WEAPONS, buildGun, defaultAtt } from "./arms.js";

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
      L: { at: new THREE.Vector3(0, 0.035, 0.2).add(new THREE.Vector3(-0.0047, 0.0378, 0.0082)), fwd: new THREE.Vector3(-1, 0.4, 0.15).normalize(), up: new THREE.Vector3(0, -0.5, 0.2), turn: seatL } },
    akm: { R: grip([-0.009, -0.05, -0.02], [0, -0.86, -0.5], 0.012),
      L: { at: new THREE.Vector3(-0.009, 0.05, 0.3), fwd: new THREE.Vector3(-1, 0.4, 0.15).normalize(), up: new THREE.Vector3(0, -0.5, 0.2), turn: seatL } },
    // (the new rifles: the pivot is the middle of the pistol grip; the left hand under the handguard as on the M4)
    ...Object.fromEntries([["g3", [0, -0.908, -0.419]], ["l85", [0, -0.97, -0.24]], ["svd", [0, -0.916, -0.401]],
      ["ak12", [0, -0.94, -0.35]], ["vityaz", [0, -0.94, -0.34]], ["saiga", [0, -0.95, -0.32]], ["mp133", [0, -0.97, -0.24]], ["mosin", [0, -0.97, -0.24], -0.025], ["rpg7", [0, -0.99, -0.1]]].map(([k, axis, dy = 0]) => [k, {
      // (dy: lower on the wrist of a rifle whose sights sit low over its bore, so the thumb stays under the sight line)
      R: grip([0, dy, 0.008], axis, 0.013),
      L: { at: new THREE.Vector3(-0.005, WEAPONS[k].hg[0] - 0.002, WEAPONS[k].hg[1]), fwd: new THREE.Vector3(-1, 0.4, 0.15).normalize(), up: new THREE.Vector3(0, -0.5, 0.2), turn: seatL } }])),
    // the pistol in both hands: the right round the grip; the left's palm on the grip's left side under the right, its
    // fingers wrapped over the right hand's, the thumb along the frame
    ...Object.fromEntries([["pistol", -0.957, -0.29], ["makarov", -0.985, -0.17], ["grach", -0.95, -0.31], ["glock", -0.957, -0.29], ["deagle", -0.985, -0.17]].map(([k, ay, az]) => [k, { R: grip([0, 0, 0.004], [0, ay, az], 0.012),
      L: { at: new THREE.Vector3(0.03, -0.028, 0.012), fwd: new THREE.Vector3(-0.45, -0.35, 0.82).normalize(), up: new THREE.Vector3(0.9, -0.35, 0.2), turn: null } }])),
  };
})();
// for the reload: where the magazine goes in (the top of its well), and the charging handle or bolt the left hand works
// after (null: none — the pistol's slide is released with the thumb)
const MAGWELL = { ak12: [0, 0.05, 0.19], vityaz: [0, 0.02, 0.175], saiga: [0, 0.05, 0.225], mp133: [0, 0.02, 0.2], mosin: [0, 0.06, 0.3], rpg7: [0, 0.09, 0.21], m4: [0, -0.02, 0.07], akm: [0, -0.03, 0.1], g3: [0, -0.01, 0.13], l85: [0, -0.02, -0.11], svd: [0, -0.02, 0.05], pistol: [0, -0.07, -0.02], makarov: [0, -0.05, -0.01], grach: [0, -0.065, -0.02], glock: [0, -0.055, -0.01], deagle: [0, -0.06, -0.01] };
const CHARGE = { ak12: [-0.05, 0.13, 0.15], vityaz: [-0.05, 0.12, 0.2], saiga: [-0.05, 0.14, 0.22], mp133: [0, 0.03, 0.45], mosin: [-0.05, 0.04, 0.23], rpg7: null, m4: [0.0, 0.1, -0.11], akm: [-0.05, 0.075, 0.05], g3: [0.03, 0.12, 0.32], l85: [-0.05, 0.11, 0.0], svd: [-0.05, 0.07, -0.02], pistol: null, makarov: null, grach: null, glock: null, deagle: null };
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

// ---------------------------------------------------------------------------------------------------- detail by distance
// (how far off each begins, in metres: lod() below; what's drawn there: onebody.js)
let SIMPLE = false; const LODS = GFX.low ? [5, 13, 30] : [9, 20, 48];

// ---------------------------------------------------------------------------------------------------- assets
let A = null;
export async function loadOperatorAssets(onStep = () => {}) {
  if (A) return A;
  // (the simplifier that makes the low-detail copies of a man drawn far off: if it can't start, he's always drawn whole)
  try { await MeshoptSimplifier.ready; SIMPLE = true; } catch (e) { console.warn("Peacekeeper: no low-detail soldiers here", e); }
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  onStep("LOADING OPERATORS");
  const [gltf, guns] = await Promise.all([loader.loadAsync("models/soldier_base.glb"), loadGuns(loader, Object.keys(WEAPONS))]);
  A = { loader, gltf, guns, templates: {}, gloves: {} };
  for (const c of gltf.animations) if (LOOPS.includes(c.name)) seamless(c);
  return A;
}

// a side's look: its camouflage, helmet cover and rifle
// HEADS: every face there is (models/heads, from tools/blender/mpfb_head.py): each man drawn with one of them
export const HEADS = ["soldier", "soldier2", "soldier3", "soldier4", "soldier5", "soldier6", "soldier7", "soldier8", "soldier9"];
// a flag patch: a small sewn-on flag, one material for each side
const PATCH = new THREE.PlaneGeometry(0.072, 0.048), PATCHES = {};
function flagPatch(k) {
  if (PATCHES[k]) return PATCHES[k];
  // (worn and dirty, its colours gone dull: js/flags.js)
  const t = new THREE.CanvasTexture(flagCanvas(k, "patch", 108, 72)); t.colorSpace = THREE.SRGBColorSpace;
  return PATCHES[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
}
export async function operatorTemplate(key, { camo = "marpat", cover = null, gun = "m4", att = null, head = "soldier", gear = null, flag = undefined, wrap = null, vest = null, look = null, helmetKind = null } = {}) {
  // (look: a player's own face, skin and facial hair, look.js; without one, the face as it comes)
  if (look) { look = cleanLook(look); head = look.face; }
  // (flag: the side's on the sleeves, none if null; wrap: a head wrap instead of the helmet; vest: the rig's kind)
  const ck = key + ":" + head + ":" + gun + ":" + camo + ":" + cover + ":" + flag + ":" + wrap + ":" + vest + (gear ? ":" + gear.pack + gear.radio + gear.helmet + gear.vest : "") + ":" + lookKey(look) + ":" + helmetKind;
  if (A.templates[ck]) return A.templates[ck];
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
  try { const hd = await A.loader.loadAsync(head === "soldier" ? "models/soldier_head.glb" : `models/heads/${head}.glb`); fitHead({ modelScene: model }, "soldier", hd); } catch (e) { console.warn("head", e); }
  // (the skin round his neck in his face's colour, and a chosen tone or beard painted on)
  try { applyLook(model, look || { face: head }); } catch (e) { console.warn("look", e); }
  earsUnderCups(model);
  // (a head wrap: cut from his own head, so it fits: kit.js)
  if (wrap) { const heads = []; model.traverse(o => { if (o.isSkinnedMesh && /_head_skin$/.test(o.name)) heads.push(o); }); for (const o of heads) o.parent.add(wrapSkin(o, wrap));
    // (and the body's skin, all that shows of it being the neck below the face, the wrap's cloth too: a plain colour's
    //  a balaclava, worn down into the collar, not stopping short of it with a ring of bare neck)
    if (typeof wrap === "number") model.traverse(o => { if (!o.isMesh || /_head_|wrap_cloth|hand/i.test(o.name)) return;
      const re = m => m && /(^|_)skin$/.test(m.name || "") ? Object.assign(new THREE.MeshStandardMaterial({ name: "wrap_neck", color: wrap, roughness: 0.96 }), {}) : m;
      o.material = Array.isArray(o.material) ? o.material.map(re) : re(o.material); }); }
  model.updateMatrixWorld(true);
  // the kit, in the rest pose, hung on the bones
  initMats();
  const wear = (obj, bone, at, rot = [0, 0, 0], s = 1) => { const b = bones[bone]; b.updateWorldMatrix(true, false);
    obj.position.copy(b.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(...at)); obj.rotation.set(...rot); obj.scale.setScalar(s);
    scene.add(obj); obj.updateMatrixWorld(true); b.attach(obj); return bake(obj); };
  const helmetCover = new THREE.MeshStandardMaterial({ color: cover || 0xcfcfcf, roughness: 0.85, map: cover ? null : camoTexture(camo, 1.2) });
  const cam = camoGear(camoTexture(camo, 2.4));
  model.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); });
  // (a wrap and a helmet both: a balaclava under it)
  wear(wrap && !helmetKind ? headWrap(wrap) : helmet(helmetCover, helmetKind || (gear ? gear.helmet : "fast"), faceUnder(model, bones.head, [0, 0.11, 0.016], [-0.06, 0, 0], 0.8)), "head", [0, 0.11, 0.016], [-0.06, 0, 0], 0.8);
  wear(carrier(cam, null, vest || (gear ? gear.vest : "plate3")), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  // (the side's flag on each shoulder: Ukraine's blue and yellow on ours, Russia's tricolour on theirs)
  const fk = flag === undefined ? (key === "red" ? "ru" : "ua") : flag, flagM = fk ? flagPatch(fk) : null;
  //  sewn onto the sleeve: where the sleeve's cloth is (found from outside, on the man himself) and bent round the arm,
  //  so there's no gap under it — a flat card at a set distance stood off thin arms and at its own edges
  model.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); });
  if (flagM) for (const [bone, sx] of [["upper_armL", 1], ["upper_armR", -1]]) {
    const b = bones[bone]; b.updateWorldMatrix(true, false); const B = b.getWorldPosition(new THREE.Vector3());
    const from = B.clone().add(new THREE.Vector3(sx * 0.25, -0.075, 0.004));
    const hit = new THREE.Raycaster(from, new THREE.Vector3(-sx, 0, 0), 0, 0.3).intersectObject(model, true).find(h => h.object.isSkinnedMesh && h.object.visible && h.object.material && h.object.material.visible !== false);
    const out = hit ? Math.max(0.03, Math.min(0.09, (from.x - sx * hit.distance - B.x) * sx)) : 0.066;
    // (the patch bent to the arm's round: its width laid along a circle of the arm's radius)
    const r = Math.max(0.035, Math.min(0.075, out)), geo = new THREE.PlaneGeometry(0.072, 0.048, 12, 1), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const a = P.getX(i) / r; P.setX(i, Math.sin(a) * r); P.setZ(i, Math.cos(a) * r - r); }
    geo.computeVertexNormals();
    wear(new THREE.Mesh(geo, flagM), bone, [sx * (out + 0.0012), -0.075, 0.004], [0, sx * Math.PI / 2, 0]);
  }
  // (the pack as big as the loadout's, the radio on it)
  const PS = { assault: 0.88, patrol: 0.96, ruck: 1.08 }[gear ? gear.pack : "assault"] || 0.88;
  wear(backpack(cam, PS / 0.88), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  if (gear) wear(radioSet(gear.radio), "chest", [0, -0.03, 0.118], [0.04, 0, 0], 0.88);
  wear(belt(cam), "hips", [0, 0.02, 0]);
  wear(kneepad(), "shinL", [0, 0, 0.07]); wear(kneepad(), "shinR", [0, 0, 0.07]);
  const trouser = clothMat;
  for (const sd of ["L", "R"]) {
    const f = bones["foot" + sd].getWorldPosition(new THREE.Vector3()), sh = bones["shin" + sd].getWorldPosition(new THREE.Vector3());
    wear(boot(sd === "L" ? 1 : -1), "foot" + sd, [0, -f.y, -f.z]);
    wear(blouse(trouser), "shin" + sd, [0, -sh.y, -sh.z]);
    sleeve(scene, bones, sd, clothMat);
  }
  // the gloves, closed on this gun (and on any other he's given later: glovesFor makes them when first asked)
  glovesFor(gun);
  const T = { key, scene, model, bones, gun, att, clothMat, head };
  A.templates[ck] = T; return T;
}

function earsUnderCups(model) {
  model.traverse(o => { if (!/_head_(skin)$/.test(o.name)) return;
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
    // (the tops of the shoulders face up, and wound round they'd take one height all over: the pattern drawn out in
    //  streaks. There the cloth's laid on as if folded down from the wrap, the height added to as it comes in toward
    //  the neck or the top of the arm, from above the plate carrier's top edge, where any join is hidden)
    const rho = Math.hypot(v.x - cx, v.z), sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const cap = arm ? Math.max(0, 0.075 - rho) * sm(1.28, 1.38, v.y) : Math.max(0, 0.17 - rho) * sm(1.2, 1.3, v.y);
    uv[i * 2] = (a * r + (arm ? 0.31 * Math.sign(v.x) : 0)) / TILE; uv[i * 2 + 1] = (v.y + cap) / TILE;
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
// (a pistol's left hand closes over the right glove as well as the gun)
export const SUPPORT_THUMB = { dir: [0.467, 0.103, -0.878], axis: [-0.068, 0, -0.998] };   // (up the near side, toward the muzzle; curling in)
export function glovesFor(gun) {
  if (A.gloves[gun]) return A.gloves[gun];
  const src = A.guns[gun].pivot.clone(true); src.position.set(0, 0, 0); src.quaternion.identity(); src.updateMatrixWorld(true);
  let dist = meshDist(src); const out = {};
  for (const side of ["R", "L"]) {
    // (the support hand on a long gun: the thumb up the near side of the handguard, the fingers round the far side)
    const G = makeGlove(side, side === "L" && WEAPONS[gun].kind !== "pistol" ? { thumb: SUPPORT_THUMB } : {}), f = handFrame(HOLDS[gun][side]);
    G.root.position.copy(f.wrist); G.root.quaternion.copy(f.q); G.root.updateMatrixWorld(true);
    wrap(G, dist, { most: 100, step: 1.5 });
    G.root.position.set(0, 0, 0); G.root.quaternion.identity();
    out[side] = bake(G.root);
    if (side === "R" && WEAPONS[gun].kind === "pistol") {
      const both = new THREE.Group(); both.add(src); const rg = out.R.clone(true); rg.position.copy(f.wrist); rg.quaternion.copy(f.q); both.add(rg);
      both.updateMatrixWorld(true); dist = meshDist(both);
    }
  }
  return (A.gloves[gun] = out);
}

// the looping clips closed up, so each time round (every five seconds, standing) the legs don't give a small jerk:
// their keys moved to start at nought, and the last sixth of each track eased onto its first key
const LOOPS = ["Idle", "Walk", "Run", "Strafe", "Crouch", "CrouchWalk"];
const SHIFTED = new Set();
function seamless(clip) {
  // (its keys start a frame in, at 0.042 s: for the frame or two after each loop the mixer held a pose that wasn't the
  //  first key, the thighs out by most of a degree and back. Started at nought, the loop goes straight from last to first)
  const t0 = Math.min(...clip.tracks.map(t => t.times[0])); if (t0 > 0) { const done = SHIFTED; for (const t of clip.tracks) if (!done.has(t.times)) { done.add(t.times); for (let i = 0; i < t.times.length; i++) t.times[i] -= t0; } clip.resetDuration(); }   // (tracks, and clips, share their arrays of times: each moved once)
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), dq = new THREE.Quaternion(), id = new THREE.Quaternion(), w = new THREE.Quaternion();
  for (const tr of clip.tracks) { const n = tr.times.length, sz = tr.getValueSize(), V = tr.values; if (n < 4) continue;
    const k = Math.max(3, Math.round(n / 6)), i0 = n - k;
    if (sz === 4) { qa.fromArray(V, 0); qb.fromArray(V, (n - 1) * 4); if (qa.dot(qb) < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); dq.copy(qa).multiply(qb.invert());
      for (let i = i0; i < n; i++) { const t = (i - i0 + 1) / k, e = t * t * (3 - 2 * t); w.copy(id).slerp(dq, e); qb.fromArray(V, i * 4); w.multiply(qb); w.toArray(V, i * 4); } }
    else { const D = []; for (let j = 0; j < sz; j++) D[j] = V[j] - V[(n - 1) * sz + j];
      for (let i = i0; i < n; i++) { const t = (i - i0 + 1) / k, e = t * t * (3 - 2 * t); for (let j = 0; j < sz; j++) V[i * sz + j] += D[j] * e; } } }
}

// ---------------------------------------------------------------------------------------------------- a man
const _qT = new THREE.Quaternion(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export class Operator {
  constructor(T, parent) {
    this.T = T; this.root = new THREE.Group(); parent.add(this.root);
    this.model = SkeletonUtils.clone(T.model); this.root.add(this.model);
    // (his body and kit sewn into a few pieces: onebody.js; once for each look)
    this.one = dress(this.model, T.one || (T.one = sew(T.model, SIMPLE ? MeshoptSimplifier : null)));
    this.bones = {}; this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    // (each bone's rest turn: put back before the clips play each frame, so what lean() and the IK add never piles up)
    this.rest = Object.values(this.bones).map(b => [b, b.quaternion.clone()]);
    this.parent = parent; this.gun = null; this.gloves = {}; this.slung = null;
    this.setWeapon(T.gun, T.att || defaultAtt(T.gun));
    this.mixer = new THREE.AnimationMixer(this.model); this.acts = {};
    for (const n of CLIPS) { const c = A.gltf.animations.find(a => a.name === n); if (c) { const a = this.mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play(); this.acts[n] = a; } }
    this.weights = {}; for (const n in this.acts) this.weights[n] = 0;
    this.want = "Idle"; this.weights.Idle = 1; this.acts.Idle.setEffectiveWeight(1);
    this.yaw = 0; this.pitch = 0; this.lower = 0; this.dead = 0; this.kick = 0;
    this.mixer.update(Math.random() * 3);
  }
  // a gun in his hands (with its attachments), the gloves closed on it; keep: the one he had goes on his back
  setWeapon(key, att = defaultAtt(key), keep = false) {
    const old = this.gun;
    if (old) { if (keep) { this.slung = old; } else { old.parent && old.parent.remove(old); if (this.slung === old) this.slung = null; } }
    if (this.slung && this.slung.userData.info.key === key) { this.slung.parent && this.slung.parent.remove(this.slung); this.slung = null; }
    const { obj, info } = buildGun(A.guns, key, att); this.gun = obj; this.info = info; this.key = key; this.parent.add(obj);
    this.legs = undefined; this.alt = 0; this.kind = WEAPONS[key].kind; this.w = WEAPONS[key]; this.twist = this.kind === "pistol" ? 0.12 : 0.5;
    single(obj, "gun:" + key + JSON.stringify(att), SIMPLE ? MeshoptSimplifier : null); this.lodBand = undefined;
    this.hold = HOLDS[key];
    // (the magazine: the model's own, if it has one apart, and a copy of it to carry in the left hand during a reload)
    this.mag = null; obj.traverse(o => { if (o.isMesh && /_mag$/.test(o.name)) this.mag = o; });
    if (this.handMag) this.handMag.parent && this.handMag.parent.remove(this.handMag);
    this.handMag = this.mag ? new THREE.Mesh(this.mag.geometry, this.mag.material) : new THREE.Mesh(new THREE.BoxGeometry(0.03, this.kind === "pistol" ? 0.11 : 0.19, this.kind === "pistol" ? 0.03 : 0.07), new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.55, metalness: 0.4 }));
    if (this.mag) { this.handMag.scale.copy(this.mag.scale); this.magHome = this.mag.position.clone(); }
    this.handMag.visible = false; this.handMag.castShadow = true; this.parent.add(this.handMag);
    this.rl = null;
    const gl = glovesFor(key);
    for (const sd of ["R", "L"]) { if (this.gloves[sd]) this.gloves[sd].parent && this.gloves[sd].parent.remove(this.gloves[sd]); const g = gl[sd].clone(true); this.parent.add(g); this.gloves[sd] = g; single(g, "glove:" + key + sd, SIMPLE ? MeshoptSimplifier : null); }
    return info;
  }
  // the reload, played over `dur` seconds: the gun canted, the left hand off the handguard to strip the magazine, down
  // to the pouch on his vest for a full one, back to seat it, then to the charging handle; then back to the handguard
  reload(dur) { this.rl = { t: 0, dur }; }
  // a grenade thrown: the left hand off the handguard with it, back up beside his helmet, over and out, then back
  throwArm(dur = 0.62) { this.tw = { t: 0, dur }; }
  reloadPose(dt) {
    const R = this.rl; if (!R) return 0;
    R.t += dt; const p = R.t / R.dur;
    if (p >= 1) { this.rl = null; if (this.mag) { this.mag.visible = true; this.mag.position.copy(this.magHome); } this.handMag.visible = false; return 0; }
    return p;
  }
  // the left wrist's place during a reload (world), the weight of it against the normal hold, and whether the hand has a magazine
  reloadHand(p) {
    const toW = v => new THREE.Vector3(...v).applyMatrix4(this.gun.matrixWorld);
    const well = toW(MAGWELL[this.key]), below = well.clone().addScaledVector(UP, -0.18);
    const fw = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), left = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const ch = this.bones.chest.getWorldPosition(new THREE.Vector3()); const pouch = ch.addScaledVector(fw, 0.2).addScaledVector(left, 0.07).addScaledVector(UP, -0.1);
    const cr = CHARGE[this.key] ? toW(CHARGE[this.key]) : null;
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // (keys: [p, point, carrying a magazine, the magazine in the gun])
    const K = [[0, null, false, true], [0.12, well, false, true], [0.2, below, true, false], [0.34, pouch, false, false], [0.46, pouch, true, false],
      [0.62, below, true, false], [0.7, well, true, false], [0.74, well, false, true], cr ? [0.84, cr, false, true] : [0.84, well, false, true], [0.9, cr || well, false, true], [1, null, false, true]];
    let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], t = ss(a[0], b[0], p);
    const home = this._lHome; const A = a[1] || home, Bp = b[1] || home;
    // (after the magazine comes out, it falls; the full one rides in the hand)
    const W = A.clone().lerp(Bp, t);
    const hasMag = p > 0.12 && p < 0.72 && !(p > 0.2 && p < 0.38);
    return { W, inGun: p < 0.15 || p > 0.71, hasMag };
  }
  // a gun he's carrying but not holding: slung across his back, muzzle up over his left shoulder
  sling() {
    const g = this.slung; if (!g) return;
    const ch = this.bones.chest; ch.getWorldPosition(_v);
    const fw = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), left = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    g.position.copy(_v).addScaledVector(fw, -0.3).addScaledVector(UP, 0.02);
    const z = UP.clone().multiplyScalar(0.75).addScaledVector(left, 0.66).normalize(), y = fw.clone().negate(), x = new THREE.Vector3().crossVectors(y, z);
    _m.makeBasis(x, y, z); g.quaternion.setFromRotationMatrix(_m); g.updateMatrixWorld(true);
  }
  // through his own eyes, nothing of his body nearer the eye than a hand's breadth is drawn: crouched and looking down,
  // the top of his vest and its straps came up to the eye and filled the view from the inside. (His gun and gloves are
  // their own pieces, kept.) cam: the camera, or null to draw all of him again. The plane stays on his materials from the
  // first frame, parked far off when it isn't wanted: putting it on and taking it off changed their shaders, rebuilt
  // mid-zoom (a third of a second's freeze going into first person and out again)
  fpClip(cam) {
    if (!cam && this._clipOn === false) return;
    if (!this._clip) { this._clip = new THREE.Plane(); this._clipMats = [];
      this.root.traverse(m => { if (!m.isMesh || m.name === "manshade") return;
        m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone();
        for (const x of Array.isArray(m.material) ? m.material : [m.material]) { x.clippingPlanes = [this._clip]; x.needsUpdate = true; this._clipMats.push(x); } }); }
    const on = !!cam; this._clipOn = on;
    if (on) { cam.updateMatrixWorld(); const n = cam.getWorldDirection(new THREE.Vector3()); this._clip.set(n, -(n.dot(cam.position) + 0.14)); }
    else this._clip.set(UP, 1e6);
  }
  set position(v) { this.root.position.copy(v); }
  get position() { return this.root.position; }
  // which clip plays (blended over a fifth of a second), and how fast
  play(name, speed = 1) { this.want = name; if (this.acts[name]) this.acts[name].timeScale = speed; }
  // where the muzzle is and which way it points (for shots and flashes)
  muzzle(out = new THREE.Vector3()) { return out.copy(this.info.muzzle).applyMatrix4(this.gun.matrixWorld); }
  aimDir(out = new THREE.Vector3()) { return out.set(0, 0, 1).transformDirection(this.gun.matrixWorld); }
  head(out = new THREE.Vector3()) { return this.bones.head.getWorldPosition(out); }
  // how much of him is drawn, by how far he is from the camera (d, in metres): band 0 (all of him) and 1 (no lashes), his
  // own pieces; 2, the far copy of him with a fifth of the triangles, and one piece for his gun and each glove; 3, a
  // twentieth. His shadow, always from its own plain shape, only out to GFX.manShadow. Nothing bigger than an eyelash is ever
  // left out: through a scope a man without his helmet shows. A couple of metres' give at each edge, so a man walking along
  // one doesn't flicker between the two
  lod(d) {
    const b = this.lodBand ?? -1, T = LODS; let band = 0; for (let i = 0; i < 3; i++) if (d > T[i] - (b > i ? 2 : 0)) band = i + 1;
    const sh = d < GFX.manShadow; if (band === b && sh === this.lodShadow) return; this.lodBand = band; this.lodShadow = sh;
    const far = band >= 2;
    for (const m of this.one.full) m.visible = !far && band < m.near;
    for (const m of this.one.far) { m.visible = far; m.geometry = band === 3 ? m.low : m.mid; }
    this.one.shade.visible = sh;
    singleLod(this.gun, far, sh); singleLod(this.slung, far, sh); for (const k in this.gloves) singleLod(this.gloves[k], far, sh);
  }
  update(dt) {
    const k = Math.min(1, dt * 6);
    for (const n in this.acts) { const goal = n === this.want ? 1 : 0; this.weights[n] += (goal - this.weights[n]) * k; this.acts[n].setEffectiveWeight(this.weights[n]); }
    if (this.dead) return this.fall(dt);
    for (const [b, q] of this.rest) b.quaternion.copy(q);
    this.mixer.update(dt);
    this.root.rotation.y = this.yaw;
    // (lying down: the whole body tipped face-down about the feet, slid back so it lies over where he is)
    this.proneK = (this.proneK || 0) + ((this.prone ? 1 : 0) - (this.proneK || 0)) * Math.min(1, dt * 4);
    if (this.proneK > 1e-3 || this.model.rotation.x) { const p = this.proneK < 1e-3 ? 0 : this.proneK; this.model.rotation.x = p * Math.PI / 2; this.model.position.set(0, p * 0.16, -p * 0.82); }
    if (this.bones.head) this.bones.head.scale.setScalar(this.hideHead ? 1e-3 : HEAD_SCALE);
    // (and the neck with it, through his own eyes: crouched over his rifle the neck is ahead of his eye, not behind it)
    if (this.bones.neck) this.bones.neck.scale.setScalar(this.hideHead ? 1e-3 : 1);
    this.root.updateMatrixWorld(true);
    // (a footfall: a foot coming down onto the ground, from the clip itself, so the sound lands with the foot)
    { const ry = this.root.position.y;
      for (const sd of ["L", "R"]) { const f = this.bones["foot" + sd]; if (!f) continue; const fy = f.getWorldPosition(_v).y - ry;
        if (this.footRest === undefined) this.footRest = fy;
        this["_fy" + sd] = fy;
        // (lifted clear first, then down: once a stride, not on every wobble of a planted foot)
        if (fy > this.footRest + 0.11) this["_up" + sd] = true;
        else if (this["_up" + sd] && fy <= this.footRest + 0.05) { this["_up" + sd] = false; this.footfall = (this.footfall || 0) + 1; } } }
    this.lean();
    this.kickPose(dt);
    this.reloadPose(dt);
    if (this.tw && (this.tw.t += dt) >= this.tw.dur) this.tw = null;
    this.shoulder(dt);
    this.arms();
    this.sling();
  }
  // the chest and neck bent with the aim, so the head and the gun look up and down together — and, with a rifle, the
  // shoulders turned a third of the way to his right (the bladed stance: the left shoulder forward, so the left arm
  // reaches the handguard with its elbow bent), the neck and head turned back to look down the sights
  lean() {
    const p = this.pitch * (1 - this.lower), tw = (this.twist ?? 0.5) * (1 - this.lower * 0.6);
    _a.set(1, 0, 0).applyQuaternion(this.root.quaternion);   // his left-right axis, in the world
    // (leaning round a corner: the spine and chest rolled about the way he faces; tilt -1 left … 1 right)
    const roll = (this.tilt || 0) * 0.3, fwdAx = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // (prone, the neck and head lifted to look ahead along the ground, not into it)
    const lift = { neck: 0.75, head: 0.55, chest: 0.12 }, pk = this.proneK || 0;
    // (crouched, the back straightened out of the clip's hunch and the head up behind the sights: a tactical crouch,
    // the weight low on the legs, not folded over the knees)
    const W = this.weights || {}, ck = Math.min(1, (W.Crouch || 0) + (W.CrouchWalk || 0)) * (1 - pk), cl = { spine: 0.42, chest: 0.22, neck: 0.02, head: 0.1 };
    // (through his own eyes, crouched: the chest and neck drawn back further still, so his head is behind the
    //  sights where the eye is — leaned over them, the camera was inside his neck. Turning about the chest moves the head,
    //  not the shoulder the rifle sits in, so the sights stay where they were)
    const fk = this.fpView ? ck : 0, fb = { spine: 0, chest: 0.3, neck: 0.2, head: 0 };
    for (const [b, f, t] of [["spine", 0.25, 0.45], ["chest", 0.3, 0.55], ["neck", 0.25, -0.55], ["head", 0, -0.45]]) { const bn = this.bones[b]; if (!bn) continue;
      bn.updateWorldMatrix(true, false); bn.getWorldQuaternion(_q);
      _q2.setFromAxisAngle(_a, -p * f - (lift[b] || 0) * pk - cl[b] * ck - fb[b] * fk).multiply(_q); _q2.premultiply(_qT.setFromAxisAngle(UP, -tw * t));
      if (roll && (b === "spine" || b === "chest")) _q2.premultiply(_qT.setFromAxisAngle(fwdAx, roll * (b === "spine" ? 0.55 : 0.45)));
      bn.parent.getWorldQuaternion(_q); bn.quaternion.copy(_q.invert().multiply(_q2)); bn.updateWorldMatrix(false, true); }
  }
  // a door kicked: the right knee drawn up (chambered), the heel driven out flat at the lock, the leg brought back down;
  // his back leans away from it as the leg goes up. kickT: seconds since it started (kick(), from doors.js)
  bootKick() { this.kickT = 0; }
  kickPose(dt) {
    if (this.kickT == null) return; this.kickT += dt; const t = this.kickT;
    if (t > KICK_DUR) { this.kickT = null; return; }
    const th = kcurve(KICK_TH, t), kn = kcurve(KICK_KN, t), bk = th / 1.55 * 0.28;
    _a.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    const rot = (name, ang) => { const bn = this.bones[name]; if (!bn) return; bn.updateWorldMatrix(true, false); bn.getWorldQuaternion(_q);
      _q2.setFromAxisAngle(_a, ang).multiply(_q); bn.parent.getWorldQuaternion(_q); bn.quaternion.copy(_q.invert().multiply(_q2)); bn.updateWorldMatrix(false, true); };
    this.lower = Math.max(this.lower, Math.sin(Math.PI * Math.min(1, t / KICK_DUR)) * 0.85);   // (the rifle let down out of the way)
    rot("spine", KICK_SG * bk); rot("thighR", KICK_SG * th); rot("shinR", -KICK_SG * kn); rot("footR", KICK_SG * kn * 0.3);
  }
  // the gun along the aim (or lowered, running): a rifle's stock in the pocket of his right shoulder, its grip a stock's
  // length ahead and the sights at his cheek; a pistol out in both hands at arm's length, in front of his chest
  shoulder(dt) {
    // (first aid: the rifle let down and in, the right forearm across his front for the left hand to work on)
    const lowWas = this.lower, hk = this.hl ? Math.min(1, this.hl.p / 0.12) * Math.min(1, (1 - this.hl.p) / 0.12) : 0;
    if (hk) this.lower = Math.max(this.lower, hk * 0.5);
    // (through his eyes, running or lowered: his eye stays where it is when he aims — only the gun comes down)
    let eye = null;
    if (this.fpView && this.lower > 0.01) { const l = this.lower; this.lower = 0; this._shoulder(0); eye = [this.eyeW.clone(), this.eyeF.clone(), this.eyeU.clone(), this.eyeR.clone()]; this.lower = l; }
    this._shoulder(dt);
    if (eye) { this.eyeW.copy(eye[0]); this.eyeF = eye[1]; this.eyeU = eye[2]; this.eyeR = eye[3]; }
    this.lower = lowWas;
  }
  _shoulder(dt) {
    const ch = this.bones.chest; ch.updateWorldMatrix(true, false); ch.getWorldPosition(_v);
    const pitch = this.fpView ? this.pitch - this.lower * 0.3 : this.pitch * (1 - this.lower) - this.lower * 0.55;
    const fwd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), up = new THREE.Vector3().crossVectors(fwd, right).multiplyScalar(-1);
    this.kick = Math.max(0, this.kick - dt * 9);
    let at;
    if (this.kind === "pistol") {
      at = _v.clone().addScaledVector(UP, 0.2 - this.lower * 0.25).addScaledVector(right, 0.05).addScaledVector(fwd, 0.44 - this.lower * 0.2 - this.kick * 0.03);
      // (through his own eyes: brought up to eye height at arm's length, so his eye is at his face down the sights, not
      //  sunk to the gun's height in his chest rig)
      if (this.fpView) { const hd = this.bones.head.getWorldPosition(new THREE.Vector3());
        at = hd.addScaledVector(UP, -0.01 - this.lower * 0.08).addScaledVector(right, 0.02).addScaledVector(fwd, 0.5 - this.lower * 0.15 - this.kick * 0.03); }
    } else {
      // (the butt in the pocket 11 cm ahead of the shoulder joint; the iron sights' line 9 cm over it, at his eye)
      const sh = this.bones.upper_armR.getWorldPosition(new THREE.Vector3()), w = this.w;
      at = sh.addScaledVector(fwd, 0.112 - w.butt - this.kick * 0.035 * w.recoil - this.lower * 0.05).addScaledVector(right, -0.075 - this.lower * 0.06).addScaledVector(up, 0.093 - w.sight[0] - this.lower * 0.06);
      // (through his own eyes, the rifle and the eye behind it never inside him: crouched, the clip hunches his chest and
      //  neck forward over the stock, and the eye sat in his collar, looking at the inside of his vest. The gun is brought
      //  forward until his neck is back where it is standing, a quarter metre behind it. The shoulder it leaves is behind the eye)
      if (this.fpView && this.bones.neck) { const ahead = Math.max(0, this.bones.neck.getWorldPosition(new THREE.Vector3()).sub(at).dot(fwd) + 0.25);
        this.fpPush = dt ? (this.fpPush || 0) + (ahead - (this.fpPush || 0)) * Math.min(1, dt * 12) : this.fpPush || 0; at.addScaledVector(fwd, this.fpPush); }
      else this.fpPush = 0;
    }
    // where his eye is, looking down the sights (as if the gun weren't kicking or lowered): for the first-person view
    {
      const f0 = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), u0 = new THREE.Vector3().crossVectors(f0, right).multiplyScalar(-1);
      const a0 = at.clone().addScaledVector(fwd, this.kind === "pistol" ? 0 : this.kick * 0.035 * this.w.recoil);
      if (this.lower) a0.addScaledVector(fwd, this.lower * 0.05).addScaledVector(right, this.lower * 0.06).addScaledVector(up, this.lower * 0.06);
      // (the gun tipped nose-down by the sights' own climb, so their line, not the bore's, runs along the look)
      const al = this.alt || 0, C = this.info.cant, e = C && al > 0.001 ? this.info.eye.clone().lerp(C.eye, al) : this.info.eye, ro = C ? C.roll * al : 0;
      if (ro) { const x = e.x * Math.cos(ro) - e.y * Math.sin(ro); e.y = e.x * Math.sin(ro) + e.y * Math.cos(ro); e.x = x; }
      const t = (this.info.tilt || 0) * (C ? 1 - al : 1), ey = e.y * Math.cos(t) - e.z * Math.sin(t), ez = e.y * Math.sin(t) + e.z * Math.cos(t);
      this.eyeW = (this.eyeW || new THREE.Vector3()).copy(a0).addScaledVector(right, -e.x).addScaledVector(u0, ey).addScaledVector(f0, ez);
      if (this.kind === "pistol" && this.fpView) this.eyeW.addScaledVector(f0, -0.18);   // (his eye at his face, the pistol out at arm's length)
      this.eyeF = f0; this.eyeU = u0; this.eyeR = right;
    }
    this.gun.position.copy(at);
    const x = right.clone().negate(); _m.makeBasis(x, up, fwd); this.gun.quaternion.setFromRotationMatrix(_m);
    if (this.info.tilt) this.gun.rotateX(this.info.tilt * (1 - this.lower));
    // (onto the canted sight: the gun rolled over until the small dot stands upright; a magnifier folded off its mount;
    //  a bipod's legs dropped when he's down behind it)
    if (this.info.cant && this.alt) this.gun.rotateZ(this.info.cant.roll * this.alt * (1 - this.lower));
    if (this.info.flip) this.info.flip.rotation.z = 1.65 * (this.alt || 0);
    { const L = this.legs === undefined ? (this.legs = this.gun.getObjectByName("bipodLegs") || null) : this.legs; if (L) L.rotation.x += ((this.braced ? -0.12 : -1.5) - L.rotation.x) * 0.2; }
    if (this.lower) this.gun.rotateZ(this.lower * (this.kind === "pistol" ? 0.2 : 0.5));
    if (this.kick) this.gun.rotateX(-this.kick * (this.kind === "pistol" ? 0.16 : 0.06));
    if (this.tilt) this.gun.rotateZ(this.tilt * 0.22);
    // (reloading: the gun canted over and dipped, brought in a little toward him so he can see the magazine well)
    if (this.rl) { const p = this.rl.t / this.rl.dur, k = Math.min(1, p / 0.1) * Math.min(1, (1 - p) / 0.1);
      this.gun.position.addScaledVector(fwd, -0.06 * k).addScaledVector(up, -0.04 * k);
      this.gun.rotateZ(k * (this.kind === "pistol" ? 0.25 : 0.55)); this.gun.rotateX(k * 0.18);
      // (in first person: brought up and across into the middle of the view, so the change is seen, not done off-screen)
      if (this.fpView) { this.gun.position.addScaledVector(right, -0.085 * k).addScaledVector(up, 0.075 * k).addScaledVector(fwd, 0.035 * k); this.gun.rotateY(-0.25 * k); } }
    this.gun.updateMatrixWorld(true);
  }
  arms() {
    const toW = v => v.clone().applyMatrix4(this.gun.matrixWorld), dirW = v => v.clone().transformDirection(this.gun.matrixWorld);
    const p = this.rl ? this.rl.t / this.rl.dur : 0;
    for (const sd of ["R", "L"]) {
      const h = this.hold[sd], f = handFrame(h);
      const pole = sd === "R" ? new THREE.Vector3(-0.6, -0.4, -0.5) : new THREE.Vector3(0.5, -1, 0.2);
      pole.applyAxisAngle(UP, this.yaw);
      let W = toW(f.wrist);
      // (the support hand where his arm can close on the handguard: a long gun's spot past his reach, slid back along
      //  the handguard until it isn't — it hung in the air short of the gun before)
      if (sd === "L" && !this.rl) { const sh = this.bones.upper_armL.getWorldPosition(new THREE.Vector3()), reach = this._reachL ||= this.armLen("L"), fw = dirW(new THREE.Vector3(0, 0, 1));
        // (slid back exactly as far as it must, not in 15 mm steps: the steps made the left hand hop as he moved)
        const R = reach * 0.96, d = W.clone().sub(sh), df = d.dot(fw), disc = df * df - d.lengthSq() + R * R;
        if (d.length() > R) W.addScaledVector(fw, -Math.min(0.3, Math.max(0, disc >= 0 ? df - Math.sqrt(disc) : df))); }
      if (sd === "L" && this.hl && !this.rl) W = this.healHand(W);
      if (sd === "L" && this.tw && !this.rl && !this.hl) W = this.throwHand(W);
      if (sd === "L" && this.rl) {
        this._lHome = W; const r = this.reloadHand(p); W = r.W;
        if (this.mag) this.mag.visible = this.kind === "launcher" ? p > 0.71 : r.inGun;   // (a fired launcher is empty till the new rocket goes in)
        this._hasMag = r.hasMag;
      }
      // (no rifle in them: his wrists tied behind his back, or loose, as the walk swings them)
      if (this.bare === "tied") { const bk = new THREE.Vector3(0, 0, -1).applyAxisAngle(UP, this.yaw), rt = new THREE.Vector3(-1, 0, 0).applyAxisAngle(UP, this.yaw), s = sd === "R" ? 1 : -1;
        const at = this.bones.upper_armL.getWorldPosition(new THREE.Vector3()).lerp(this.bones.upper_armR.getWorldPosition(new THREE.Vector3()), 0.5).addScaledVector(UP, -0.43).addScaledVector(bk, 0.2).addScaledVector(rt, 0.05 * s);
        this.ik(sd, at, bk.clone().multiplyScalar(0.7).addScaledVector(rt, 0.9 * s), new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(0, -0.75, 0).addScaledVector(rt, -0.6 * s).normalize())); }
      else if (!this.bare) this.ik(sd, W, pole, this.gun.quaternion.clone().multiply(f.q));   // (its own: aim() below uses _q)
      // (the glove, closed already, on the hand)
      const ha = this.bones["hand" + sd]; ha.updateWorldMatrix(true, false); ha.matrixWorld.decompose(this.gloves[sd].position, this.gloves[sd].quaternion, _s);
      this.gloves[sd].updateMatrixWorld(true);
    }
    // the magazine in his left hand
    const hm = this.handMag;
    if (this.rl && this._hasMag) { hm.visible = true; const g = this.gloves.L; hm.position.copy(g.position).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion), 0.08);
      hm.quaternion.copy(this.gun.quaternion); if (this.mag) hm.position.sub(this.mag.position.clone().applyQuaternion(this.gun.quaternion).multiplyScalar(0)); hm.updateMatrixWorld(true); }
    else hm.visible = false;
    this.healKitPose();
    if (this.twBall) { const on = !!this.tw && this.tw.t / this.tw.dur < 0.52 && !this.rl; this.twBall.visible = on;
      if (on) { const g = this.gloves.L; this.twBall.position.copy(g.position).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion), 0.08); this.twBall.updateMatrixWorld(true); } }
  }
  throwHand(home) {
    const p = this.tw.t / this.tw.dur, sh = this.bones.upper_armL.getWorldPosition(new THREE.Vector3());
    const fw = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), rt = new THREE.Vector3(-fw.z, 0, fw.x);
    const back = sh.clone().addScaledVector(UP, 0.2).addScaledVector(fw, -0.2).addScaledVector(rt, 0.06), out = sh.clone().addScaledVector(UP, 0.12).addScaledVector(fw, 0.5).addScaledVector(rt, -0.12);
    const s = x => x * x * (3 - 2 * x), k = p < 0.4 ? 0 : s(Math.min(1, (p - 0.4) / 0.18));
    const w = p < 0.14 ? s(p / 0.14) : p > 0.7 ? s(Math.max(0, (1 - p) / 0.3)) : 1;
    if (!this.twBall) { this.twBall = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 9), new THREE.MeshStandardMaterial({ color: 0x4a5236, roughness: 0.62, metalness: 0.15 }));
      this.twBall.scale.set(1, 1.25, 1); this.twBall.castShadow = true; this.twBall.visible = false; this.parent.add(this.twBall); }
    return home.clone().lerp(back.lerp(out, k), w);
  }
  // first aid: the left wrist's place. A field dressing first torn out of its packet in front of his chest; then round
  // and round the right forearm, the bandage roll in the hand, the wrapping growing on the arm as it goes
  healHand(home) {
    const H = this.hl, p = H.p, hk = Math.min(1, p / 0.12) * Math.min(1, (1 - p) / 0.12);
    const fo = this.bones.forearmR.getWorldPosition(new THREE.Vector3()), ha = this.bones.handR.getWorldPosition(new THREE.Vector3());
    const A = ha.clone().sub(fo).normalize(), C = fo.clone().lerp(ha, 0.5);
    const u1 = new THREE.Vector3().crossVectors(A, UP).normalize(), u2 = new THREE.Vector3().crossVectors(A, u1).normalize();
    const open = H.kind === "dressing" ? 0.3 : 0.08, wrap = Math.max(0, (p - open) / (0.92 - open));
    let W;
    if (p < open) { const ch = this.bones.chest.getWorldPosition(new THREE.Vector3()), fw = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      W = ch.addScaledVector(fw, 0.32).addScaledVector(UP, -0.06 + Math.sin(p * 60) * 0.012); }
    else { const th = H.t * Math.PI * 2 * 1.4; W = C.clone().addScaledVector(A, (wrap - 0.5) * 0.08).addScaledVector(u1, Math.cos(th) * 0.085).addScaledVector(u2, Math.sin(th) * 0.085); }
    // (the things: the packet or the roll in the hand, the wrapping on the arm)
    if (!this.healKit) {
      const white = new THREE.MeshStandardMaterial({ color: 0xe9e5d8, roughness: 0.95 }), olive = new THREE.MeshStandardMaterial({ color: 0x5b6045, roughness: 0.8 });
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.055, 14), white), pack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.025), olive);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.044, 1, 16, 1, true), white); band.material = white.clone(); band.material.side = THREE.DoubleSide;
      for (const m of [roll, pack, band]) { m.castShadow = true; m.visible = false; this.parent.add(m); }
      this.healKit = { roll, pack, band };
    }
    this._healC = C; this._healA = A; this._healWrap = wrap; this._healOpen = p < open;
    return home.clone().lerp(W, hk);
  }
  healKitPose() {
    const K = this.healKit; if (!K) return;
    const on = !!this.hl; K.roll.visible = on && !this._healOpen; K.pack.visible = on && this._healOpen && this.hl.kind === "dressing"; K.band.visible = on && this._healWrap > 0.02;
    if (!on) return;
    const g = this.gloves.L, gu = new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
    for (const m of [K.roll, K.pack]) { m.position.copy(g.position).addScaledVector(gu, 0.085); m.quaternion.copy(g.quaternion); m.updateMatrixWorld(true); }
    if (K.band.visible) { const L = 0.02 + this._healWrap * 0.09; K.band.scale.set(1, L, 1); K.band.position.copy(this._healC); K.band.quaternion.setFromUnitVectors(UP, this._healA); K.band.updateMatrixWorld(true); }
  }
  armLen(sd) { const up = this.bones["upper_arm" + sd], fo = this.bones["forearm" + sd], ha = this.bones["hand" + sd]; up.updateWorldMatrix(true, true);
    const S0 = up.getWorldPosition(new THREE.Vector3()), E0 = fo.getWorldPosition(new THREE.Vector3()), H0 = ha.getWorldPosition(new THREE.Vector3()); return S0.distanceTo(E0) + E0.distanceTo(H0); }
  // two-bone IK: the wrist to `W`, the elbow toward `pole`, the hand turned to `q` (all in the world)
  ik(sd, W, pole, q) {
    const up = this.bones["upper_arm" + sd], fo = this.bones["forearm" + sd], ha = this.bones["hand" + sd];
    up.updateWorldMatrix(true, true);
    const S0 = up.getWorldPosition(new THREE.Vector3()), E0 = fo.getWorldPosition(new THREE.Vector3()), H0 = ha.getWorldPosition(new THREE.Vector3());
    const a = S0.distanceTo(E0), b = E0.distanceTo(H0), d = Math.min(W.distanceTo(S0), (a + b) * 0.999), dir = W.clone().sub(S0).normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d), h = a * Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const mid = S0.clone().addScaledVector(dir, a * cosA), pl = pole.clone(); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
    const E = mid.addScaledVector(pl, h), T = S0.clone().addScaledVector(dir, d);
    // (the arm turned to the hand from its resting pose, not from wherever this frame's clip left it: from the clip — a
    //  walk swings the arms a long way — the twist of the upper arm and forearm came out one way or another frame by
    //  frame, and the arm and sleeve flicked between them: the twitch)
    const rq = this._rq ||= new Map(this.rest);
    up.quaternion.copy(rq.get(up)); up.updateWorldMatrix(false, false);
    aim(up, E.clone().sub(S0)); fo.quaternion.copy(rq.get(fo)); fo.updateWorldMatrix(true, false);
    aim(fo, T.clone().sub(fo.getWorldPosition(new THREE.Vector3())));
    ha.updateWorldMatrix(true, false); ha.parent.getWorldQuaternion(_q2);
    ha.quaternion.copy(_q2.invert().multiply(q)); ha.updateWorldMatrix(false, true);
  }
  // shot dead: a ragdoll. His joints become weighted points held at their bones' lengths (the trunk braced stiff,
  // knees and elbows kept from folding flat), pushed by the round that killed him (or the blast), falling under gravity
  // onto the ground and sliding to rest there; each frame the bones are laid along the points. The rifle drops.
  die(from, hit) {
    if (this.dead) return; this.dead = 1e-3;
    for (const sd in this.gloves) this.bones["hand" + sd].attach(this.gloves[sd]);
    this.gunV = new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6);
    this.root.updateMatrixWorld(true);
    const B = this.bones, P = {}, W = n => B[n].getWorldPosition(new THREE.Vector3());
    for (const n of RAG) P[n] = W(n);
    const fw = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    P.headTop = P.head.clone().add(P.head.clone().sub(P.neck).normalize().multiplyScalar(0.2));
    for (const sd of ["L", "R"]) { P["tip" + sd] = P["hand" + sd].clone().add(P["hand" + sd].clone().sub(P["forearm" + sd]).normalize().multiplyScalar(0.1));
      P["toe" + sd] = P["foot" + sd].clone().addScaledVector(fw, 0.16); P["toe" + sd].y = Math.min(P["toe" + sd].y, P["foot" + sd].y); }
    // (the push: along the round's line, most where it struck, a little through all of him; a blast throws him up and out)
    let dir = hit && hit.dir ? hit.dir.clone() : from ? P.chest.clone().sub(from).setY(0).normalize() : fw.clone().negate();
    const k = hit && hit.k || 1, at = hit && hit.at || P.chest, blast = k > 2;
    const R = this.rag = { P: {}, L: [], t: 0, still: 0, blast };
    for (const n in P) {
      const w = 0.35 + Math.exp(-P[n].distanceTo(at) / 0.3) * 1.2;
      const v = dir.clone().multiplyScalar((blast ? 2.2 : 1.6) * k * w).add(new THREE.Vector3(0, blast ? 3 * k * 0.4 : 0, 0));
      if (/thigh|shin|foot|toe/.test(n)) v.addScaledVector(fw, 0.5).y -= 0.4;   // (the legs go from under him)
      R.P[n] = { p: P[n].clone(), o: P[n].clone().addScaledVector(v, -1 / 60), r: /hips|spine|chest|head(?!Top)/.test(n) ? 0.13 : 0.06 };
    }
    const link = (a, b, min = 1, max = 1) => { const d = P[a].distanceTo(P[b]); R.L.push([R.P[a], R.P[b], d * min, d * max]); };
    for (const [a, b] of [["hips", "spine"], ["spine", "chest"], ["chest", "neck"], ["neck", "head"], ["head", "headTop"],
      ["hips", "chest"], ["hips", "neck"], ["spine", "neck"], ["chest", "head", 0.92, 1]]) link(a, b, b === "head" && a === "chest" ? 0.92 : 1, 1);
    for (const sd of ["L", "R"]) {
      for (const [a, b] of [["chest", "shoulder"], ["shoulder", "upper_arm"], ["upper_arm", "forearm"], ["forearm", "hand"], ["hand", "tip"],
        ["hips", "thigh"], ["thigh", "shin"], ["shin", "foot"], ["foot", "toe"]]) link(a === "chest" || a === "hips" ? a : a + sd, b + sd);
      link("neck", "upper_arm" + sd); link("spine", "upper_arm" + sd); link("spine", "thigh" + sd); link("chest", "thigh" + sd); link("shin" + sd, "toe" + sd);
      link("forearm" + sd, "tip" + sd);
      // (joints: a knee and an elbow bend but don't fold shut; the thigh and the arm swing, not off the body)
      const lim = (a, b, mn, mx) => { const d = P[a].distanceTo(P[b]); R.L.push([R.P[a], R.P[b], d * mn, d * mx, true]); };
      lim("thigh" + sd, "foot" + sd, 0.72, 1.02); lim("upper_arm" + sd, "hand" + sd, 0.4, 1.02);
      lim("chest", "shin" + sd, 0.85, 1.15); lim("chest", "foot" + sd, 0.85, 1.12); lim("spine", "foot" + sd, 0.82, 1.12); lim("headTop", "foot" + sd, 0.88, 1.1); lim("neck", "forearm" + sd, 0.25, 1.6);
    }
    link("shoulderL", "shoulderR"); link("upper_armL", "upper_armR"); link("thighL", "thighR");
    // (each bone's line to the next point, in its own frame; the hips and chest by two lines, so they turn whole)
    const q = new THREE.Quaternion();
    R.aim = AIM.map(([b, c]) => { B[b].getWorldQuaternion(q); return [B[b], c, P[c].clone().sub(P[b]).normalize().applyQuaternion(q.clone().invert())]; });
    R.frame = [["hips", "spine", "thighL", "thighR"], ["chest", "neck", "upper_armL", "upper_armR"]].map(([b, u, l, r]) => {
      const q0 = B[b].getWorldQuaternion(new THREE.Quaternion()); return { bone: B[b], u, l, r, inv: frameQ(P[u].clone().sub(P[b]), P[r].clone().sub(P[l])).invert(), q0 }; });
  }
  fall(dt) {
    this.dead = Math.min(1, this.dead + dt * 1.6);
    if (this.gun.position.y > this.ground + 0.05) { this.gunV.y -= 9.8 * dt; this.gun.position.addScaledVector(this.gunV, dt); this.gun.rotateZ(dt * 3); }
    const R = this.rag; if (!R) return;
    if (!R.asleep) {
      const h = Math.min(dt, 1 / 30) / 2, gnd = this.groundAt || (() => this.ground);
      for (let sub = 0; sub < 2; sub++) {
        let move = 0;
        for (const n in R.P) { const q = R.P[n], vx = (q.p.x - q.o.x) * 0.995, vy = (q.p.y - q.o.y) * 0.995, vz = (q.p.z - q.o.z) * 0.995; q.o.copy(q.p); q.p.x += vx; q.p.y += vy - 9.8 * h * h; q.p.z += vz; move += Math.abs(vx) + Math.abs(vy) + Math.abs(vz); }
        for (let it = 0; it < 8; it++) {
          for (const [a, b, mn, mx] of R.L) { _a.subVectors(b.p, a.p); const d = _a.length() || 1e-6; const want = d < mn ? mn : d > mx ? mx : d; if (want === d) continue; _a.multiplyScalar((d - want) / d * 0.5); a.p.add(_a); b.p.sub(_a); }
          for (const n in R.P) { const q = R.P[n], g = gnd(q.p.x, q.p.z) + q.r; if (q.p.y < g) { q.p.y = g; q.o.x = q.p.x - (q.p.x - q.o.x) * 0.55; q.o.z = q.p.z - (q.p.z - q.o.z) * 0.55; if (q.o.y < q.p.y) q.o.y = q.p.y; } }
        }
        R.still = move < 0.004 * Object.keys(R.P).length * h * 60 ? R.still + h : 0;
      }
      R.t += dt; if ((R.still > 0.8 && R.t > 1.2) || R.t > 14) R.asleep = true;
    }
    // (a pool under him, from the trunk, once he's down)
    R.t2 = (R.t2 || 0) + dt; if (!R.pooled && R.t2 > 1.5) { R.pooled = true; if (this.onRest) this.onRest(R.P.chest.p.clone().lerp(R.P.hips.p, 0.4)); }
    // the bones laid along the points: hips and chest turned whole by their two lines, the rest aimed down their limb
    const pq = new THREE.Quaternion();
    const place = (bone, wq) => { bone.parent.updateWorldMatrix(true, false); bone.parent.getWorldQuaternion(pq); bone.quaternion.copy(pq.invert().multiply(wq)); bone.updateWorldMatrix(false, false); };
    { const H = this.bones.hips; H.parent.updateWorldMatrix(true, false); H.position.copy(H.parent.worldToLocal(R.P.hips.p.clone())); }
    const f0 = R.frame[0]; place(f0.bone, frameQ(R.P[f0.u].p.clone().sub(R.P.hips.p), R.P[f0.r].p.clone().sub(R.P[f0.l].p)).multiply(f0.inv).multiply(f0.q0));
    for (const [bone, c, loc] of R.aim) {
      if (bone === this.bones.chest) { const f = R.frame[1]; place(f.bone, frameQ(R.P[f.u].p.clone().sub(R.P.chest.p), R.P[f.r].p.clone().sub(R.P[f.l].p)).multiply(f.inv).multiply(f.q0)); continue; }
      bone.parent.updateWorldMatrix(true, false); bone.updateWorldMatrix(false, false); bone.getWorldQuaternion(pq);
      const cur = loc.clone().applyQuaternion(pq), want = R.P[c].p.clone().sub(bone.getWorldPosition(_v)).normalize();
      place(bone, _q2.setFromUnitVectors(cur, want).multiply(pq.clone()));
    }
    this.root.updateMatrixWorld(true);
  }
}
// (the ragdoll's points: the joints, and the ends past the last bones)
// (the kick's timing: thigh lift and knee bend, radians, at seconds — up and chambered by 0.16 s, the heel out by
//  0.25 s as the door takes it, down again by 0.6 s)
const KICK_DUR = 0.6, KICK_SG = -1;
const KICK_TH = [[0, 0], [0.16, 1.35], [0.25, 1.55], [0.32, 1.4], [0.6, 0]], KICK_KN = [[0, 0], [0.16, 1.6], [0.25, 0.1], [0.4, 0.55], [0.6, 0]];
function kcurve(P, t) { for (let i = 1; i < P.length; i++) if (t <= P[i][0]) { const [t0, a] = P[i - 1], [t1, b] = P[i], k = (t - t0) / (t1 - t0); return a + (b - a) * k * k * (3 - 2 * k); } return P[P.length - 1][1]; }
const RAG = ["hips", "spine", "chest", "neck", "head", "shoulderL", "upper_armL", "forearmL", "handL", "shoulderR", "upper_armR", "forearmR", "handR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"];
const AIM = [["spine", "chest"], ["chest", "neck"], ["neck", "head"], ["head", "headTop"],
  ...["L", "R"].flatMap(s => [["shoulder" + s, "upper_arm" + s], ["upper_arm" + s, "forearm" + s], ["forearm" + s, "hand" + s], ["hand" + s, "tip" + s], ["thigh" + s, "shin" + s], ["shin" + s, "foot" + s], ["foot" + s, "toe" + s]])];
// (a frame from an up line and a side line, as a rotation)
function frameQ(up, side) {
  const y = up.clone().normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
function aim(bone, dir) {
  bone.updateWorldMatrix(true, false);
  const cur = _a.set(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(_q)).normalize();
  _q2.setFromUnitVectors(cur, dir.clone().normalize());
  const world = _q2.multiply(_q), parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parentQ.invert().multiply(world)); bone.updateWorldMatrix(false, false);
}
// (tests: the gloves for a gun closed again, the support thumb set as given, put on a man's hands)
if (typeof window !== "undefined") window.__refit = (op, thumb) => { if (thumb) Object.assign(SUPPORT_THUMB, thumb); const k = op.key || op.gunKey; delete A.gloves[k]; const gl = glovesFor(k);
  for (const sd of ["R", "L"]) { const o = op.gloves[sd]; o.parent && o.parent.remove(o); const g = gl[sd].clone(true); op.parent.add(g); op.gloves[sd] = g; } return k; };
