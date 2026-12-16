// PEACEKEEPER — the battle's keys as you've set them (js/keys.js), heard before the battle's own: loaded first
import { install, ACTIONS, bound, label } from "../keys.js";
const B = install();
// (and wherever the battle names a key — the pause screen's list, the prompts, the radio, the wheel — it names yours.
//  Each word that's one of the game's keys you've moved is swapped for the key it's on now, once for each new element)
if (Object.keys(B).length) {
  const TOK = {};
  for (const [d] of ACTIONS) { const a = label(d), b = label(bound(B, d)); if (a !== b && !/^\d$/.test(a)) TOK[a] = b; }
  const wasd = ["KeyW", "KeyA", "KeyS", "KeyD"].map(d => label(bound(B, d)));
  if (wasd.join("") !== "WASD") TOK.WASD = wasd.every(k => k.length === 1) ? wasd.join("") : wasd.join(" ");
  const done = new WeakSet(), SEL = "#pauseKeys b, #prompt b, #bleeding b, #radio b, #med b, #radioKeys b, .wh-keys i, #hud b";
  const fix = el => { if (done.has(el)) return; done.add(el); const t = el.textContent, n = t.split(/(\s+|·)/).map(w => TOK[w] ?? w).join(""); if (n !== t) el.textContent = n; };
  const scan = () => document.querySelectorAll(SEL).forEach(fix);
  addEventListener("DOMContentLoaded", () => { scan(); new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }); });
}
