// keeping it smooth on a slow machine: when the frames stay slow, the picture is drawn at fewer pixels, and the sun's
// shadows every other frame; if that didn't make it faster (it's the processor, not the graphics card, that's behind, or
// the screen itself runs at 30), it's put back. A while later, full size is tried again, less and less often.
const STEPS = [1, 0.84, 0.7, 0.58], SLOW = 22, SPAN = 80;
export const EASE = { at: 0, med: 0, off: false };
let R = null, full = 1, apply = null, last = 0, dts = [], skip = 0, odd = false, before = 0, stuck = 0, tryUp = 60, upT = 0, tried = false, base = 0, wait = 90000;
export function initEase(renderer, resize) { R = renderer; full = renderer.getPixelRatio(); apply = resize; }
function go(k, now) { EASE.at = k; R.setPixelRatio(full * STEPS[k]); apply(); R.shadowMap.autoUpdate = true; dts = []; skip = 12; upT = now; }
export function easeFrame(now) {
  if (!R || EASE.off) return;
  // (the shadows every other frame once it's two steps down)
  if (EASE.at >= 2) { odd = !odd; R.shadowMap.autoUpdate = false; if (odd) R.shadowMap.needsUpdate = true; }
  const dt = now - last; last = now;
  if (dt > 400 || dt <= 0) { dts = []; before = 0; skip = 12; return; }   // (the page was away, or something loaded)
  if (skip > 0) { skip--; return; }
  dts.push(dt); if (dts.length < SPAN) return;
  const med = EASE.med = dts.sort((a, b) => a - b)[SPAN >> 1]; dts = [];
  // (no faster for it: a step or two more, as a screen shows frames only at its own beat and a small gain doesn't tell; if
  //  that does nothing either, back to where it was, and left alone for a good while)
  if (before) { if (med <= before * 0.93) { before = 0; wait = 90000; }
    else if (EASE.at - base < 3 && EASE.at < STEPS.length - 1) return go(EASE.at + 1, now);
    else { before = 0; stuck = now; wait = Math.min(1200000, wait * 2); return go(base, now); } }
  if (med > SLOW && EASE.at < STEPS.length - 1 && (!stuck || now - stuck > wait)) {
    if (tried) tryUp = Math.min(600, tryUp * 2); tried = false;
    before = med; base = EASE.at; return go(EASE.at + 1, now);
  }
  if (EASE.at > 0 && med < 17.5 && now - upT > tryUp * 1000) { tried = true; go(EASE.at - 1, now); }
}
