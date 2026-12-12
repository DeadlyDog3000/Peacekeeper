// PEACEKEEPER — played in a web browser rather than the downloaded app: if the computer can't keep it smooth (a
// software renderer, or under about 24 frames a second for a while once it's going), a card says so, once a session,
// with a link to download the game (which runs better: its own GPU settings, no browser overhead) and, if it's not
// already on, a way to try PERFORMANCE graphics first. In the app this does nothing.
const IN_APP = location.protocol === "app:" || /Electron/i.test(navigator.userAgent);

// QUIT GAME, in the menu and the pause screen: the app closes (a browser's tab is the player's to close, so it isn't
// shown there). A second click to be sure
export function quitButton() {
  const b = document.getElementById("quitGame"); if (!b || !IN_APP) return; document.documentElement.classList.add("inapp"); let t = 0;
  b.addEventListener("click", () => { if (b.classList.contains("sure")) { window.close(); return; } b.classList.add("sure"); b.textContent = "SURE? CLICK AGAIN"; clearTimeout(t); t = setTimeout(() => { b.classList.remove("sure"); b.textContent = "QUIT GAME"; }, 3000); });
}
quitButton();
const GET = "https://deadlydog3000.github.io/deadlydog-productions/peacekeeper.html";
const SEEN = "peacekeeper.slowSeen";
export const inBrowser = !IN_APP;
function card(why) {
  try { if (sessionStorage.getItem(SEEN)) return; sessionStorage.setItem(SEEN, "1"); } catch {}
  let gfx = "cinematic"; try { gfx = localStorage.getItem("peacekeeper.gfx") || "cinematic"; } catch {}
  const b = document.createElement("div"); b.id = "slowCard";
  b.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:9998;max-width:360px;background:rgba(10,11,13,.94);border:1px solid rgba(240,242,246,.35);color:#f4f5f7;font:500 12px/1.55 'Oswald',sans-serif;letter-spacing:.08em;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.5)";
  b.innerHTML = `<b style="display:block;font-size:14px;letter-spacing:.14em;margin-bottom:6px">RUNNING SLOWLY IN YOUR BROWSER</b><span>${why} For a better experience, download the real game: it runs much smoother than the browser version.</span>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><a href="${GET}" target="_blank" rel="noopener" style="background:#f4f5f7;color:#0a0b0d;padding:6px 12px;text-decoration:none;letter-spacing:.14em;font-weight:600">DOWNLOAD THE GAME</a>
    ${gfx !== "performance" ? `<button data-perf style="background:none;border:1px solid rgba(240,242,246,.45);color:#f4f5f7;font:inherit;padding:6px 10px;cursor:pointer">TRY PERFORMANCE GRAPHICS</button>` : ""}
    <button data-x style="background:none;border:0;color:rgba(240,242,246,.55);font:inherit;padding:6px 4px;cursor:pointer;margin-left:auto">KEEP PLAYING</button></div>`;
  b.querySelector("[data-x]").onclick = () => b.remove();
  const p = b.querySelector("[data-perf]"); if (p) p.onclick = () => { try { localStorage.setItem("peacekeeper.gfx", "performance"); localStorage.setItem("peacekeeper.shadows", "1"); } catch {} location.reload(); };
  document.body.appendChild(b);
}
export function watchSpeed(renderer, { wait = 6000, span = 8000 } = {}) {
  if (IN_APP || /[?&]noslow/.test(location.search)) return;
  // (a software renderer: no real GPU to draw with)
  try { const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "";
    if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(r)) return card("Your browser is drawing the game without the graphics card."); } catch {}
  // (frames timed while the page is in front; the slow ones counted after it's settled in)
  const t0 = performance.now(); let last = 0; const dts = [];
  const tick = now => {
    if (document.hidden) { last = 0; return requestAnimationFrame(tick); }
    if (last && now - t0 > wait) dts.push(now - last); last = now;
    if (now - t0 < wait + span) return requestAnimationFrame(tick);
    if (dts.length < 20) return;
    const s = dts.slice().sort((a, b) => a - b), med = s[Math.floor(s.length / 2)];
    if (med > 42) card(`It's managing about ${Math.round(1000 / med)} frames a second on this computer.`);
  };
  requestAnimationFrame(tick);
}
