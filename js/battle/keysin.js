// PEACEKEEPER — the battle's keys as you've set them (js/keys.js), heard before the battle's own: loaded first
import { install, load, bound, label } from "../keys.js";
const B = install();
// (and the pause screen's list of keys shows yours)
addEventListener("DOMContentLoaded", () => {
  if (!Object.keys(B).length) return;
  const one = d => label(bound(B, d));
  const wasd = ["KeyW", "KeyA", "KeyS", "KeyD"].map(one), whole = wasd.every(k => k.length === 1) ? wasd.join("") : wasd.join(" ");
  const swap = { WASD: whole, SHIFT: one("ShiftLeft"), C: one("KeyC"), X: one("KeyX"), TAB: one("Tab"), R: one("KeyR"), F: one("KeyF"), G: one("KeyG"),
    Q: one("KeyQ"), E: one("KeyE"), V: one("KeyV"), B: one("KeyB"), Z: one("KeyZ"), L: one("KeyL"), M: one("KeyM"), N: one("KeyN"), K: one("KeyK"),
    U: one("KeyU"), J: one("KeyJ"), T: one("KeyT"), SPACE: one("Space"), "1": one("Digit1"), "2": one("Digit2"), "3": one("Digit3") };
  for (const b of document.querySelectorAll("#pauseKeys b")) { const t = b.textContent.trim(); if (swap[t] && swap[t] !== t) b.textContent = swap[t]; }
});
