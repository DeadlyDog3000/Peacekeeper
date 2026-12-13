// PEACEKEEPER — the app (Mac, Windows, Linux): a window onto the game, served from inside the app at app://peacekeeper/ (as Forester:
// Reckoning's is), so its ES modules load as they do from a web server. `--mute` starts it silent.
const { app, BrowserWindow, protocol, net, Menu, shell, dialog } = require("electron");
const UP = require("./update.js");
const path = require("path");
const { pathToFileURL } = require("url");

// (tests: their own folder for what the app keeps, never the player's — --user-data-dir=<folder>)
{ const ud = process.argv.find(a => a.startsWith("--user-data-dir=")); if (ud) app.setPath("userData", ud.slice(16)); }
const fs = require("fs");
// (the game page's own errors, the last few, kept to go in the crash log if the page dies)
const LASTERR = [];
function crashLog(what) {
  try { const f = path.join(app.getPath("userData"), "crash-log.txt");
    fs.appendFileSync(f, `${new Date().toISOString()} · game ${GAME.version} · app ${app.getVersion()} · ${process.platform} · ${what}\n` + LASTERR.map(l => "    " + l + "\n").join("") + "\n");
    // (no more than the last hundred kilobytes of it)
    const st = fs.statSync(f); if (st.size > 200000) fs.writeFileSync(f, fs.readFileSync(f, "utf8").slice(-100000)); } catch {}
}
// (the game: the newest good update that has come down, or the copy installed with the app)
const BUNDLED = path.join(__dirname, "game");
let ROOT = BUNDLED, GAME = { version: app.getVersion(), update: false };
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);
// (the game's own files, and its one server: the war map, the deploys and the co-op rooms)
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' data: blob: https://45-76-245-44.sslip.io wss://45-76-245-44.sslip.io; object-src 'none'; base-uri 'self'; frame-src 'none'; form-action 'none'";

// ---- the app's own updates (update.js): a newer app comes down by itself, and the game offers the restart
const APPU = { version: null, busy: false, error: "" };
let WIN = null;
const SITE = "https://deadlydog3000.github.io/deadlydog-productions/peacekeeper.html#play";
// (Windows and Linux: an app that's running can't be swapped for another there, so a new one is told of, once a
//  version, and its download page opened if wanted; the game's own updates still come down by themselves)
async function appNotice(win) {
  const ud = app.getPath("userData"), note = await UP.appNote(app.getVersion(), (u, o) => net.fetch(u, o)); if (!note || win.isDestroyed()) return;
  const seen = path.join(ud, "app-notice.json"); let told = ""; try { told = JSON.parse(require("fs").readFileSync(seen, "utf8")).v; } catch (e) {}
  if (told === note.version) return;
  try { require("fs").writeFileSync(seen, JSON.stringify({ v: note.version })); } catch (e) {}
  const r = await dialog.showMessageBox(win, { type: "info", message: `A new Peacekeeper app (${note.version}) is out`, detail: "Download it from the game's page, and put it in place of this one. Your game, squad and settings stay.", buttons: ["Open the download page", "Later"], defaultId: 0, cancelId: 1 });
  if (r.response === 0) shell.openExternal(SITE);
}
async function appUpdate(win) {
  const ud = app.getPath("userData"), b = UP.bundle(process.execPath);
  if (app.isPackaged && process.platform !== "darwin") { appNotice(win); return false; }
  if (!app.isPackaged || !UP.canReplace(b) || APPU.busy) return false;
  const note = await UP.appNote(app.getVersion(), (u, o) => net.fetch(u, o)); if (!note) return false;
  APPU.version = note.version;
  APPU.busy = true; APPU.error = "";
  const a = await UP.appCheck(ud, app.getVersion(), (u, o) => net.fetch(u, o));
  APPU.busy = false;
  if (!a) { APPU.error = "THE DOWNLOAD DIDN'T FINISH · IT WILL TRY AGAIN NEXT TIME"; return false; }
  if (win.isDestroyed()) return true;
  const r = await dialog.showMessageBox(win, { type: "info", message: `A new Peacekeeper app (${a.version}) is ready`, detail: "Restart now to install it. It takes a few seconds.", buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1 });
  if (r.response === 0) { try { UP.appInstall(ud, b, a.app); app.relaunch(); app.exit(0); } catch (e) { dialog.showMessageBox(win, { type: "warning", message: "The update couldn't be installed", detail: String(e && e.message || e) }); } }
  return true;
}
async function appRoute(req, pathname) {
  const json = o => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
  if (pathname === "/__app/status") return json({ version: APPU.version, needCode: false, busy: APPU.busy, error: APPU.error, app: app.getVersion() });
  return new Response("Not found", { status: 404 });
}

function serve() {
  protocol.handle("app", req => {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith("/__app/")) return appRoute(req, pathname);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    // (nothing from outside the game's own folder)
    if (!file.startsWith(ROOT + path.sep)) return new Response("Not found", { status: 404 });
    if (!/\.html?$/i.test(file)) return net.fetch(pathToFileURL(file).toString());
    return net.fetch(pathToFileURL(file).toString()).then(r => { const h = new Headers(r.headers); h.set("Content-Security-Policy", CSP); return new Response(r.body, { status: r.status, headers: h }); });
  });
}

function menu() {
  // (Windows and Linux: no menu bar over the game; F11 for full screen, below)
  if (process.platform !== "darwin") { Menu.setApplicationMenu(null); return; }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] },
    { label: "View", submenu: [{ role: "togglefullscreen" }, ...(app.isPackaged ? [] : [{ type: "separator" }, { role: "reload" }, { role: "toggleDevTools" }])] },
    { role: "windowMenu" },
  ]));
}

function open() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 640,
    backgroundColor: "#050506", title: "Peacekeeper", show: false,
    webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true },
  });
  win.once("ready-to-show", () => win.show());
  // (full screen: F11 on Windows and Linux, as their games have it; the Mac's own green button and its menu there.
  //  Development builds keep the reload and the tools on F5 and F12)
  if (process.platform !== "darwin") win.webContents.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    if (i.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (!app.isPackaged && i.key === "F5") { win.webContents.reload(); e.preventDefault(); }
    else if (!app.isPackaged && i.key === "F12") { win.webContents.toggleDevTools(); e.preventDefault(); } });
  // (links out of the game open in the browser, never in its window)
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://peacekeeper/")) e.preventDefault(); });
  // (tests may add to the address, --query=a&b: a scratch server, say, never the live one)
  const extra = (process.argv.find(a => a.startsWith("--query=")) || "").slice(8), start = "app://peacekeeper/index.html";
  const startURL = start + ((process.argv.includes("--mute") ? "?mute" : "") + (extra ? "&" + extra : "")).replace(/^&/, "?");
  // (the page's errors noted as they come, for the log)
  win.webContents.on("console-message", (e, ...a) => { const lv = e.level ?? a[0], msg = e.message ?? a[1], src = e.sourceId ?? a[3], ln = e.lineNumber ?? a[2];
    if (lv === "error" || lv === 3) { LASTERR.push(`${String(msg).slice(0, 300)} (${String(src || "").replace("app://peacekeeper/", "")}:${ln})`); if (LASTERR.length > 12) LASTERR.shift(); } });
  // (the game's page gone — out of memory, a crash: written down, and the player back at the menu, not left at a dead window)
  let gone = 0;
  win.webContents.on("render-process-gone", (e, d) => {
    crashLog(`the game page stopped: ${d.reason} (exit ${d.exitCode})`);
    if (d.reason === "clean-exit" || win.isDestroyed()) return;
    if (++gone > 3) { dialog.showMessageBox(win, { type: "error", message: "Peacekeeper keeps stopping", detail: "It has stopped several times. Please restart it." }); return; }
    win.loadURL(startURL);
    dialog.showMessageBox(win, { type: "warning", message: "The game stopped", detail: `It ran into a problem (${d.reason}) and has gone back to the menu. What happened is noted in crash-log.txt.`, buttons: ["OK"] });
  });
  // (stuck a while: noted too — a big battle loading can hold it, so nothing is asked)
  win.webContents.on("unresponsive", () => crashLog("the game page stopped responding"));
  win.webContents.on("responsive", () => crashLog("the game page is responding again"));
  win.loadURL(startURL);
  return win;
}

if (process.platform === "win32") app.setAppUserModelId("com.deadlydogproductions.peacekeeper");
app.whenReady().then(() => {
  const ud = app.getPath("userData");
  if (!process.argv.includes("--no-updates")) { GAME = UP.pick(ud, BUNDLED, app.getVersion()); ROOT = GAME.root; }
  app.setAboutPanelOptions({ applicationName: "Peacekeeper", applicationVersion: GAME.version, version: GAME.update ? `app ${app.getVersion()}` : "" });
  serve(); menu(); const win = open(); WIN = win;
  // (the menu came up: the update it's from is good)
  win.webContents.on("did-finish-load", () => { if (/index\.html/.test(win.webContents.getURL())) UP.loaded(ud); });
  // (and a newer one looked for, a little after the start; offered when it has come down)
  if (!process.argv.includes("--no-updates")) setTimeout(async () => {
    // (the app itself first: a new one replaces this one whole, and brings the newest game with it)
    UP.appTidy(ud, app.getVersion());
    if (await appUpdate(win)) return;
    const v = await UP.check(ud, GAME.version, (u, o) => net.fetch(u, o));
    if (!v || win.isDestroyed()) return;
    const r = await dialog.showMessageBox(win, { type: "info", message: `Peacekeeper ${v} is ready`, detail: "Restart now to play it, or it will be there the next time you open the game.", buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1 });
    if (r.response === 0) { app.relaunch(); app.exit(0); }
  }, 6000);
});
app.on("window-all-closed", () => app.quit());
