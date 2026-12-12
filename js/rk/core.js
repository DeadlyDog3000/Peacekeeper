// PEACEKEEPER — the little of Forester: Reckoning's core.js that its shaders (post.js, aaa.js, copied here unchanged
// but for the lines marked PK) lean on: three itself, the renderer they draw with (set once it's made), and the
// material hooks (several shader edits on one material, each kept once, compiled together).
import * as THREE from "three";
export { THREE };
export let renderer = null;
export function setRenderer(r) { renderer = r; }

const HOOKS = new WeakMap(), HOOKED = new WeakSet();
function runHooks(m, sh, r) { const L = HOOKS.get(m); if (L) for (const [f] of L) f(sh, r); }
function hookKey(m) { const L = HOOKS.get(m); return L ? L.map(h => h[1]).join("") : ""; }
export function addHook(m, fn, key) {
  if (!m) return m;
  let L = HOOKS.get(m); if (!L) HOOKS.set(m, (L = []));
  if (key && L.some(h => h[1] === key)) return m;
  L.push([fn, key || ""]);
  if (!HOOKED.has(m)) {
    HOOKED.add(m);
    // PK: the key the material had before: its own customProgramCacheKey if it set one, else its own onBeforeCompile's
    //  source (three's default key). Calling the default after the swap read the wrapper below, the same for every
    //  hooked material: a camo pack and the ground drew with one shader, whichever compiled first.
    const prev = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey") ? m.customProgramCacheKey : null;
    const prevKey = prev ? prev.toString() : "";
    m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); runHooks(m, sh, r); };
    m.customProgramCacheKey = () => (own ? own.call(m) : prevKey) + hookKey(m);
  }
  m.needsUpdate = true;
  return m;
}
export function inheritHooks(from, to) {
  const L = HOOKS.get(from); if (!L || from === to) return to;
  for (const [f, k] of L) addHook(to, f, k);
  return to;
}
