// PEACEKEEPER — the Mac app: a window onto the game, served from inside the app at app://peacekeeper/ (as Forester:
// Reckoning's is), so its ES modules load as they do from a web server. `--mute` starts it silent.
const { app, BrowserWindow, protocol, net, Menu, shell, dialog } = require("electron");
const UP = require("./update.js");
const path = require("path");
const { pathToFileURL } = require("url");

// (the game: the newest good update that has come down, or the copy installed with the app)
const BUNDLED = path.join(__dirname, "game");
let ROOT = BUNDLED, GAME = { version: app.getVersion(), update: false };
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);
// (the game's own files, and its one server: the war map, the deploys and the co-op rooms)
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' data: blob: https://45-76-245-44.sslip.io wss://45-76-245-44.sslip.io; object-src 'none'; base-uri 'self'; frame-src 'none'; form-action 'none'";

// ---- the app's own updates (update.js). When a newer app is up but this tester's alpha code isn't known yet, the game
// asks for it (js/main.js: app://peacekeeper/__app/status, and the code POSTed to __app/code); with it, the new app
// comes down, and the game offers the restart.
const APPU = { version: null, needCode: false, busy: false, error: "" };
let WIN = null;
async function appUpdate(win) {
  const ud = app.getPath("userData"), b = UP.bundle(process.execPath);
  if (!app.isPackaged || !UP.canReplace(b) || APPU.busy) return false;
  const note = await UP.appNote(app.getVersion(), (u, o) => net.fetch(u, o)); if (!note) return false;
  APPU.version = note.version;
  const code = UP.getCode(ud); if (!code) { APPU.needCode = true; return true; }
  APPU.busy = true; APPU.needCode = false; APPU.error = "";
  const a = await UP.appCheck(ud, app.getVersion(), (u, o) => net.fetch(u, o), code);
  APPU.busy = false;
  if (a && a.badCode) { UP.setCode(ud, null); APPU.needCode = true; APPU.error = "THAT CODE WAS TAKEN BACK · ENTER ANOTHER"; return true; }
  if (!a) { APPU.error = "THE DOWNLOAD DIDN'T FINISH · IT WILL TRY AGAIN NEXT TIME"; return false; }
  if (win.isDestroyed()) return true;
  const r = await dialog.showMessageBox(win, { type: "info", message: `A new Peacekeeper app (${a.version}) is ready`, detail: "Restart now to install it. It takes a few seconds.", buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1 });
  if (r.response === 0) { try { UP.appInstall(ud, b, a.app); app.relaunch(); app.exit(0); } catch (e) { dialog.showMessageBox(win, { type: "warning", message: "The update couldn't be installed", detail: String(e && e.message || e) }); } }
  return true;
}
async function appRoute(req, pathname) {
  const json = o => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
  if (pathname === "/__app/status") return json({ version: APPU.version, needCode: APPU.needCode, busy: APPU.busy, error: APPU.error, app: app.getVersion() });
  if (pathname === "/__app/code" && req.method === "POST") {
    let code = ""; try { code = String((await req.json()).code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20); } catch (e) {}
    const ok = code && await UP.codeOk(code, (u, o) => net.fetch(u, o));
    if (ok === null) return json({ ok: false, error: "THE SERVER CAN'T BE REACHED" });
    if (!ok) return json({ ok: false, error: "THAT CODE ISN'T RIGHT" });
    UP.setCode(app.getPath("userData"), code); APPU.needCode = false; APPU.error = "";
    if (WIN) appUpdate(WIN);
    return json({ ok: true });
  }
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
  // (links out of the game open in the browser, never in its window)
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://peacekeeper/")) e.preventDefault(); });
  win.loadURL("app://peacekeeper/index.html" + (process.argv.includes("--mute") ? "?mute" : ""));
  return win;
}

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
    if (await appUpdate(win) && !APPU.needCode) return;
    const v = await UP.check(ud, GAME.version, (u, o) => net.fetch(u, o));
    if (!v || win.isDestroyed()) return;
    const r = await dialog.showMessageBox(win, { type: "info", message: `Peacekeeper ${v} is ready`, detail: "Restart now to play it, or it will be there the next time you open the game.", buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1 });
    if (r.response === 0) { app.relaunch(); app.exit(0); }
  }, 6000);
});
app.on("window-all-closed", () => app.quit());
