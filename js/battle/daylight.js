// PEACEKEEPER — the day turning over the battle: a long day, a short dusk, about two minutes of night, and dawn. The
// clock is the world's own (the time of day by the computer's clock, round every DAY seconds), so everyone in a battle
// has the same light without a word sent. By night the sky is dark and starred, a low blue moonlight falls where the sun
// did, the haze goes dark, and nobody sees as far (night(), read by the men's eyes in battle.js).
//   ?clock=0.5  holds it at one hour (0 to 1; the middle of the night is 0.9)
import * as THREE from "three";
import { TH } from "./theatre.js";
import { giBounceScale } from "./light.js";

const DAY = 900, DUSK = 45, NIGHT = 120;   // seconds: the whole round; each twilight; the dark between them
const Q = new URLSearchParams(location.search), HELD = Q.has("clock") ? +Q.get("clock") : null;
const START = DAY * 0.9 - NIGHT / 2 - DUSK;
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
let N = 0, D = null, said = null;
export const night = () => N;
// how dark it is at a time on the clock (0 day, 1 night), and whether the light's going or coming
function darkAt(t) { const s = t - START; return s < 0 ? 0 : s < DUSK ? ease(s / DUSK) : s < DUSK + NIGHT ? 1 : s < DUSK * 2 + NIGHT ? 1 - ease((s - DUSK - NIGHT) / DUSK) : 0; }

export function initDaylight({ scene, sun, post, renderer, toast }) {
  const hz = scene.getObjectByName("haze"), hemi = scene.children.find(o => o.isHemisphereLight), lamp = []; scene.traverse(o => { if (o.material && o.material.name === "camplamp" && !lamp.includes(o.material)) lamp.push(o.material); });
  D = { scene, sun, post, hemi, lamp, toast, u: hz.material.uniforms, t: 0, last: -1,
    bg: scene.backgroundIntensity, env: scene.environmentIntensity, hemiI: hemi.intensity, hemiC: hemi.color.clone(), sunI: sun.intensity, sunC: sun.color.clone(), fog: scene.fog.color.clone(), dome: hz.material.uniforms.dome.value.clone(), domeK: hz.material.uniforms.domeK.value,
    NF: new THREE.Color(0x111a2a), ND: new THREE.Color(0x060b16), DF: new THREE.Color(0x8a5a48), DS: new THREE.Color(0xff9a58), MC: new THREE.Color(0x7fa2ea) };
  // the stars: a few hundred points on the sky, none near the horizon; and the moon, where the light comes from
  const n = 700, p = new Float32Array(n * 3), c = new Float32Array(n * 3); let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const a = r() * 6.283, e = 0.16 + r() * r() * 1.35, b = 0.25 + Math.pow(r(), 4) * 1.2; p.set([Math.cos(a) * Math.cos(e) * 840, Math.sin(e) * 840, Math.sin(a) * Math.cos(e) * 840], i * 3); c.set([b, b * (0.92 + r() * 0.08), b * (0.9 + r() * 0.2)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  D.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6 * renderer.getPixelRatio(), sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d");
  const hg = x.createRadialGradient(64, 64, 18, 64, 64, 64); hg.addColorStop(0, "rgba(190,205,235,.35)"); hg.addColorStop(1, "rgba(190,205,235,0)"); x.fillStyle = hg; x.fillRect(0, 0, 128, 128);
  x.fillStyle = "#eef1f6"; x.beginPath(); x.arc(64, 64, 19, 0, 7); x.fill(); x.fillStyle = "rgba(120,130,150,.35)"; for (const [a, b, q] of [[58, 58, 6], [70, 66, 5], [62, 73, 4], [72, 56, 3]]) { x.beginPath(); x.arc(a, b, q, 0, 7); x.fill(); }
  const mt = new THREE.CanvasTexture(cv); mt.colorSpace = THREE.SRGBColorSpace;
  D.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); D.moon.scale.setScalar(90); D.moonAt = new THREE.Vector3(-60, 90, -50).normalize().multiplyScalar(830);
  for (const o of [D.stars, D.moon]) { o.renderOrder = -0.5; o.frustumCulled = false; scene.add(o); }
  updateDaylight(1, true);
}

export function updateDaylight(dt, force) {
  if (!D) return; const cam = D.cam; if (cam) { D.stars.position.copy(cam.position); D.moon.position.copy(cam.position).add(D.moonAt); }
  D.t -= dt; if (D.t > 0 && !force) return; D.t = 0.25;
  const t = HELD !== null ? HELD * DAY : (Date.now() / 1000) % DAY, n = darkAt(t), going = t < START + DUSK + NIGHT / 2; N = n;
  if (said !== null) { if (n > 0.02 && said === 0) { said = 1; D.toast(going ? "NIGHT IS FALLING · THEY SEE LESS IN THE DARK, AND SO DO YOU" : "FIRST LIGHT"); } else if (said === 1 && !going && n < 0.98 && n > 0) { said = 2; D.toast("FIRST LIGHT"); } else if (n === 0) said = 0; } else said = n > 0.02 ? (going ? 1 : 2) : 0;
  if (Math.abs(n - D.last) < 0.0005) return; D.last = n;
  const w = 4 * n * (1 - n), mix = (a, b) => a + (b - a) * n, S = D.scene;   // (w: how much it's twilight)
  S.backgroundIntensity = D.bg * Math.pow(0.02, n); S.environmentIntensity = D.env * Math.pow(0.22, n);
  D.hemi.intensity = mix(D.hemiI, 0.62); D.hemi.color.copy(D.hemiC).lerp(D.MC, n);
  D.sun.intensity = mix(D.sunI, 0.95); D.sun.color.copy(D.sunC).lerp(D.MC, n).lerp(D.DS, w * 0.6);
  S.fog.color.copy(D.fog).lerp(D.NF, Math.sqrt(n)).lerp(D.DF, w * 0.3);
  D.u.c.value.copy(S.fog.color); D.u.dome.value.copy(D.dome).lerp(D.ND, Math.sqrt(n)); D.u.domeK.value = mix(D.domeK, 0.75);
  D.post.sunI = mix(D.sunI, 0.12);
  D.stars.material.opacity = ease((n - 0.55) / 0.45) * 0.9; D.moon.material.opacity = ease((n - 0.5) / 0.5); D.stars.visible = D.moon.visible = n > 0.5;
  for (const m of D.lamp) m.emissiveIntensity = 0.6 + n * 5;
  giBounceScale(1 - 0.85 * n);
}
export const daylightCamera = c => { if (D) D.cam = c; };
