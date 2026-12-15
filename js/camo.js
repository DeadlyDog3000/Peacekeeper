// PEACEKEEPER — camouflage cloth, painted once on a canvas: digital woodland, multi-terrain, ranger green, winter.
import * as THREE from "three";

export const CAMOS = {
  marpat:  { name: "DIGITAL WOODLAND", base: "#5f5f45", spots: ["#3d4a2c", "#2b2a20", "#6f5a3f", "#7d7a5a"], kind: "pixel" },
  multi:   { name: "MULTI-TERRAIN",    base: "#8a7c5e", spots: ["#5d6a45", "#6f5a40", "#b4a581", "#3f3a2a", "#a39674"], kind: "blob" },
  ranger:  { name: "RANGER GREEN",     base: "#4b5140", spots: [], kind: "plain" },
  winter:  { name: "WINTER",           base: "#cfd2d4", spots: ["#9ea4a8", "#7b8287", "#e9eaeb"], kind: "pixel" },
  flecktarn: { name: "FLECK",          base: "#7a7a57", spots: ["#4a5530", "#2a2a1e", "#6d4d32", "#5d6b3c"], kind: "fleck" },
  // (the newer fronts' cloth: the IDF's plain olive, the old woodland four-colour and the desert three-colour the Gulf's
  //  armies and Yemen's wear, and the plain olive and khaki of irregulars)
  woodland: { name: "WOODLAND",          base: "#6f6b4b", spots: ["#3f4a2c", "#2a2620", "#6b5034"], kind: "blob" },
  desert:   { name: "DESERT",            base: "#c4ab80", spots: ["#9e8160", "#b39a72", "#d8c6a2"], kind: "blob" },
  olive:    { name: "OLIVE DRAB",        base: "#55553d", spots: [], kind: "plain" },
  khaki:    { name: "KHAKI",             base: "#8f8160", spots: [], kind: "plain" },
  // (the Russian army's digital flora: their cloth and helmet covers; not one of ours)
  emr:      { name: "DIGITAL FLORA",     base: "#929a7d", spots: ["#6b7a4e", "#47543a", "#6a5a40", "#2e3226"], kind: "pixel", enemy: true },
};

function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// the cloth's weave under every pattern: fine threads both ways
function weave(c, S, R) {
  const img = c.getImageData(0, 0, S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, w = ((x + (y >> 1)) % 3 === 0 ? -9 : 0) + ((y + (x >> 1)) % 3 === 0 ? -6 : 0) + (R() - 0.5) * 14;
    d[i] += w; d[i + 1] += w; d[i + 2] += w;
  }
  c.putImageData(img, 0, 0);
}

export function camoCanvas(key, S = 512) {
  const k = CAMOS[key] || CAMOS.marpat, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const c = cv.getContext("2d"), R = rnd(key.length * 7919 + 17);
  c.fillStyle = k.base; c.fillRect(0, 0, S, S);
  const wrap = (fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) fn(dx, dy); };
  if (k.kind === "pixel") {
    // digital: clusters of square pixels, each colour its own walk so the blots read as shapes, not noise
    const P = S / 96;
    k.spots.forEach((col, ci) => {
      c.fillStyle = col;
      for (let n = 0; n < 34 - ci * 4; n++) {
        let x = Math.floor(R() * 96), y = Math.floor(R() * 96);
        for (let m = 0; m < 70; m++) {
          wrap((dx, dy) => c.fillRect(((x + 96) % 96) * P + dx, ((y + 96) % 96) * P + dy, P * 2, P * 2));
          x += Math.floor(R() * 3) - 1; y += Math.floor(R() * 3) - 1;
        }
      }
    });
  } else if (k.kind === "blob") {
    k.spots.forEach((col, ci) => {
      c.fillStyle = col;
      for (let n = 0; n < 16; n++) {
        const x = R() * S, y = R() * S, r = S * (0.03 + R() * 0.07);
        wrap((dx, dy) => { c.beginPath(); for (let a = 0; a <= 12; a++) { const t = a / 12 * Math.PI * 2, rr = r * (0.6 + R() * 0.7); c.lineTo(x + dx + Math.cos(t) * rr * 1.6, y + dy + Math.sin(t) * rr); } c.fill(); });
      }
    });
    c.filter = "blur(2px)"; c.drawImage(cv, 0, 0); c.filter = "none";
  } else if (k.kind === "fleck") {
    k.spots.forEach((col) => { c.fillStyle = col; for (let n = 0; n < 900; n++) { const x = R() * S, y = R() * S, r = 2 + R() * 6; wrap((dx, dy) => { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fill(); }); } });
  }
  weave(c, S, R);
  return cv;
}

const _tex = {};
export function camoTexture(key, repeat = 3) {
  const id = key + ":" + repeat;
  if (_tex[id]) return _tex[id];
  const t = new THREE.CanvasTexture(camoCanvas(key));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (_tex[id] = t);
}
