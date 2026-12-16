// PEACEKEEPER — the FACE screen: a soldier's own face, skin tone and facial hair, seen as he'll be in the field
// (his own look: look.js; worn in battle, and shown to the others in co-op)
import * as THREE from "three";
import { loadOperatorAssets, operatorTemplate } from "./operator.js";
import { FACES, TONES, BEARDS, BEARD_COLS, BEARD_COL_NAMES, myLook, saveLook, lookKey } from "./look.js";

export function openLook(root, { camo = null, onBack = () => {} } = {}) {
  let L = myLook(); const was = lookKey(L); let alive = true, T = null, build = 0, yaw = 0.35, drag = null;
  root.innerHTML = `<div class="lk">
    <div class="lk-head"><button class="gs-back" aria-label="Back">&#8592;</button><b>FACE</b><em>HOW YOU LOOK IN THE FIELD · THE OTHERS IN CO-OP SEE IT TOO</em></div>
    <div class="lk-body">
      <div class="lk-view"><canvas></canvas><i class="lk-wait">DRESSING…</i><span>DRAG TO TURN HIM</span></div>
      <div class="lk-side">
        <h4>FACE</h4><div class="lk-row" data-k="face">${FACES.map((f, i) => `<button data-v="${f}">${i + 1}</button>`).join("")}</div>
        <h4>SKIN TONE</h4><div class="lk-row" data-k="tone"><button data-v="-1" class="lk-nat">THE FACE'S OWN</button>${TONES.map((c, i) => `<button data-v="${i}" class="lk-sw" style="background:${c}" title="Tone ${i + 1}"></button>`).join("")}</div>
        <h4>FACIAL HAIR</h4><div class="lk-row" data-k="beard">${BEARDS.map(([k, n]) => `<button data-v="${k}">${n}</button>`).join("")}</div>
        <h4>ITS COLOUR</h4><div class="lk-row" data-k="hair">${BEARD_COLS.map((c, i) => `<button data-v="${i}" class="lk-sw" style="background:${c}" title="${BEARD_COL_NAMES[i]}"></button>`).join("")}</div>
        <button class="lk-rand">RANDOM</button>
      </div></div></div>`;
  const $ = s => root.querySelector(s), cv = $(".lk-view canvas"), wait = $(".lk-wait");
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
  R.setPixelRatio(Math.min(2, devicePixelRatio));
  const cam = new THREE.PerspectiveCamera(20, 1, 0.01, 30);
  const mark = () => { for (const row of root.querySelectorAll(".lk-row")) { const k = row.dataset.k; for (const b of row.children) b.classList.toggle("on", String(L[k]) === b.dataset.v); }
    root.querySelector('[data-k="hair"]').classList.toggle("off", L.beard === "none"); };
  async function dress() {
    const n = ++build; wait.hidden = false;
    try { await loadOperatorAssets(); const t = await operatorTemplate("blue", { head: L.face, look: L, gun: "m4", camo });
      if (n !== build || !alive) return;
      if (!t.scene.userData.lk) { t.scene.userData.lk = true; t.scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x4a4030, 1.5)); const s = new THREE.DirectionalLight(0xfff2dd, 2.6); s.position.set(1.5, 3, 4); t.scene.add(s); t.model.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); }); }
      T = t; } catch (e) { console.warn("look", e); }
    if (n === build) wait.hidden = true;
  }
  const set = (k, v) => { L = { ...L, [k]: k === "face" || k === "beard" ? v : +v }; saveLook(L); mark(); dress(); };
  for (const row of root.querySelectorAll(".lk-row")) row.onclick = e => { const b = e.target.closest("button"); if (b) set(row.dataset.k, b.dataset.v); };
  $(".lk-rand").onclick = () => { const r = a => a[Math.floor(Math.random() * a.length)];
    L = { face: r(FACES), tone: Math.floor(Math.random() * TONES.length), beard: r(BEARDS)[0], hair: Math.floor(Math.random() * BEARD_COLS.length) }; saveLook(L); mark(); dress(); };
  const view = $(".lk-view");
  view.onpointerdown = e => { drag = [e.clientX, yaw]; view.setPointerCapture(e.pointerId); };
  view.onpointermove = e => { if (drag) yaw = drag[1] + (e.clientX - drag[0]) * 0.012; };
  view.onpointerup = view.onpointercancel = () => drag = null;
  // (back with a new look: the menu made again, the soldier on it in his new face — a face can't be changed on him in place)
  $(".gs-back").onclick = () => { alive = false; R.dispose(); if (lookKey(myLook()) !== was && /index\.html|\/$/.test(location.pathname)) { root.innerHTML = '<div class="lk"><div class="lk-head"><b>FACE</b><em>DRESSING YOUR SOLDIER…</em></div></div>'; location.reload(); } else onBack(); };
  (function loop() { if (!alive) return; requestAnimationFrame(loop);
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; if (cv.width !== Math.round(w * R.getPixelRatio())) R.setSize(w, h, false);
    if (!T) return; const nb = T.bones.neck || T.bones.head; nb.updateWorldMatrix(true, false); const p = nb.getWorldPosition(new THREE.Vector3());
    cam.aspect = w / h; cam.updateProjectionMatrix();
    cam.position.set(p.x + Math.sin(yaw) * 1.7, p.y + 0.06, p.z + Math.cos(yaw) * 1.7); cam.lookAt(p.x, p.y - 0.02, p.z);
    R.render(T.scene, cam); })();
  mark(); dress();
}
