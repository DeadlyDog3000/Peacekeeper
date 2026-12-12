// PEACEKEEPER — the Mac app: a window onto the game, served from inside the app at app://peacekeeper/ (as Forester:
// Reckoning's is), so its ES modules load as they do from a web server. `--mute` starts it silent.
const { app, BrowserWindow, protocol, net, Menu, shell } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");

const ROOT = path.join(__dirname, "game");
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-src 'none'; form-action 'none'";

function serve() {
  protocol.handle("app", req => {
    const { pathname } = new URL(req.url);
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
}

app.whenReady().then(() => { serve(); menu(); open(); });
app.on("window-all-closed", () => app.quit());
