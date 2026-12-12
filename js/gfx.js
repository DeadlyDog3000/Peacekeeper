// the graphics settings a battle is drawn with, read once as it loads (the menu keeps them: js/main.js)
//   CINEMATIC   the baked light, the sun's shafts and glow in the haze, the eye's adjustment
//   STANDARD    the plain light
//   PERFORMANCE the plain light, a smaller shadow map, the screen drawn at its own size (not sharpened past it), fewer
//               tufts of grass and bushes, and the men's shadows only near you: for slower machines
// and SHADOWS (HIGH, LOW, OFF): how fine the sun's shadows are, or none
const Q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const level = ["cinematic", "standard", "performance"].includes(Q.get("gfx")) ? Q.get("gfx") : ["standard", "performance"].includes(get("peacekeeper.gfx")) ? get("peacekeeper.gfx") : "cinematic";
const sh = Q.has("shadows") ? +Q.get("shadows") : get("peacekeeper.shadows") === null ? 2 : +get("peacekeeper.shadows");
const low = level === "performance";
export const GFX = {
  level, cine: level === "cinematic", low,
  shadows: sh > 0, shadowMap: sh <= 0 ? 0 : low || sh === 1 ? 2048 : 4096,
  pixelRatio: low ? 1 : 1.5,
  thin: low ? 0.45 : 1,
  // (how far a man still throws a shadow, in metres)
  manShadow: low ? 20 : 45,
};
