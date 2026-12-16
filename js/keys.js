// PEACEKEEPER — your keys. Every action the battle has a key for, and the key you've put it on (OPTIONS · KEYS).
//   Kept as { the action's own key: the key you press for it }, only those you've moved. Put a key on an action and
//   whatever had that key takes the action's old one, so nothing's ever left with no key or two on one.
//   In the battle (install) a key you've moved is turned, as it's pressed, into the action's own: the game itself only
//   ever sees its own keys. A key of the game's you've taken off and not put on anything does nothing.
export const ACTIONS = [
  ["KeyW", "MOVE FORWARD"], ["KeyS", "MOVE BACK"], ["KeyA", "MOVE LEFT"], ["KeyD", "MOVE RIGHT"], ["ShiftLeft", "RUN"],
  ["KeyC", "CROUCH · HOLD TO LIE DOWN"], ["KeyX", "CRAWL"], ["Space", "VAULT · STAND UP"], ["KeyR", "RELOAD"],
  ["KeyF", "USE · OPEN · GET IN"], ["KeyG", "KICK A DOOR · CHANGE SEAT"], ["KeyQ", "LEAN LEFT"], ["KeyE", "LEAN RIGHT"],
  ["KeyV", "OTHER SHOULDER"], ["Digit1", "RIFLE"], ["Digit2", "PISTOL"], ["Digit3", "SPECIAL WEAPON"], ["Digit4", "THROW A GRENADE (HOLD TO THROW FURTHER)"], ["Digit5", "THROW SMOKE (HOLD TO THROW FURTHER)"], ["KeyB", "FIRE MODE"],
  ["KeyZ", "OTHER SIGHT"], ["KeyL", "WEAPON LIGHT"], ["Tab", "ORDERS · FIRST AID"], ["KeyM", "MAP"], ["KeyU", "FLY AN FPV"],
  ["KeyN", "RECON DRONE"], ["KeyK", "SQUAD'S DRONE AT WHAT YOU AIM AT"], ["KeyH", "MARK A SPOT"], ["KeyJ", "JUMP · FAST-ROPE FROM THE HELICOPTER"],
  ["KeyT", "TALK (CO-OP)"], ["BracketLeft", "RADIO ON / OFF (CO-OP)"],
];
// (keys never moved: Escape pauses and cancels, Enter's the chat, the system's own)
export const FIXED = new Set(["Escape", "Enter", "NumpadEnter", "MetaLeft", "MetaRight", "ContextMenu", "F5", "F11", "F12"]);
const STORE = "peacekeeper.keys";
export function load() { try { const b = JSON.parse(localStorage.getItem(STORE) || "{}"); return b && typeof b === "object" ? b : {}; } catch { return {}; } }
export function save(b) { try { if (Object.keys(b).length) localStorage.setItem(STORE, JSON.stringify(b)); else localStorage.removeItem(STORE); } catch {} }
export const bound = (b, def) => b[def] || def;
// put `code` on the action whose own key is `def`: whatever had it takes def's old key
export function assign(b, def, code) {
  const old = bound(b, def), other = ACTIONS.find(([d]) => d !== def && bound(b, d) === code);
  b[def] = code; if (other) b[other[0]] = old;
  for (const k of Object.keys(b)) if (b[k] === k) delete b[k];
  return b;
}
const NAMES = { ShiftLeft: "SHIFT", ShiftRight: "RIGHT SHIFT", ControlLeft: "CTRL", ControlRight: "RIGHT CTRL", AltLeft: "ALT", AltRight: "RIGHT ALT",
  Space: "SPACE", Tab: "TAB", CapsLock: "CAPS LOCK", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
  Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", IntlBackslash: "<", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  Backspace: "BACKSPACE", Delete: "DELETE", Insert: "INSERT", Home: "HOME", End: "END", PageUp: "PAGE UP", PageDown: "PAGE DOWN" };
export function label(c) {
  if (!c) return "—";
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^Numpad/.test(c)) return "NUM " + c.slice(6).toUpperCase();
  return NAMES[c] || c.toUpperCase();
}
// the battle: a moved key turned into its action's own, before anything else hears it
export function install(target = window) {
  const b = load(), map = {};
  for (const [d] of ACTIONS) if (!ACTIONS.some(([d2]) => bound(b, d2) === d)) map[d] = "Unbound";
  for (const [d] of ACTIONS) { const c = bound(b, d); if (c !== d) map[c] = d; }
  if (!Object.keys(map).length) return b;
  for (const t of ["keydown", "keyup"]) target.addEventListener(t, e => { const m = map[e.code]; if (m) Object.defineProperty(e, "code", { value: m, configurable: true }); }, true);
  return b;
}
