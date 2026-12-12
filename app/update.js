// PEACEKEEPER — the app's updates. Each one is the game's files, zipped, put up as a GitHub release with a manifest
// (update.json) signed with the studio's Peacekeeper update key: Ed25519, the private half kept on the maker's own
// computer in ~/.config/deadlydog/peacekeeper-update.pem, never on GitHub. The manifest gives the zip's SHA-256 and that
// of every page, script and stylesheet in it. The app checks the signature and the zip before it unpacks a download, and
// checks the files against the manifest again every time before it serves them, so neither a changed release nor
// anything written into the app's data folder gets its own code into the game's window.
// On each start the app serves the newest good update it has (newer than the one it was installed with), and looks in
// the background for a newer one; when one has come down it offers to restart into it.
const crypto = require("crypto"), fs = require("fs"), path = require("path"), zlib = require("zlib"), { execFileSync } = require("child_process");

// which build this is: mac (Apple silicon, the first; its notes and zips keep their old names), mac-x64, win-x64, linux-x64
const PLAT = (() => { const a = process.arch === "arm64" ? "arm64" : "x64";
  if (process.platform === "darwin") return a === "arm64" ? "mac" : "mac-x64";
  return (process.platform === "win32" ? "win-" : "linux-") + a; })();
const PLATS = ["mac", "mac-x64", "win-x64", "linux-x64"];
const noteName = p => p === "mac" ? "app.json" : `app-${p}.json`;
const zipName = (p, v) => `Peacekeeper-${p}-${v}.zip`;

// a zip unpacked, on any system (no ditto, no unzip): its entries read from the central directory, stored or deflated;
// nothing written outside dest (no absolute paths, no "..", no links). Unix modes kept where the zip has them (the Linux
// and Mac apps' executables)
function unzip(buf, dest) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error("not a zip");
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  fs.mkdirSync(dest, { recursive: true }); const root = path.resolve(dest);
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip directory");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const made = buf[p + 5], ext = buf.readUInt32LE(p + 38), loc = buf.readUInt32LE(p + 42), name = buf.toString("utf8", p + 46, p + 46 + nl);
    p += 46 + nl + xl + cl;
    if (name.startsWith("__MACOSX/") || /(^|\/)\._/.test(name)) continue;
    const mode = made === 3 ? (ext >>> 16) & 0xffff : 0;
    if ((mode & 0xf000) === 0xa000) throw new Error("a link in the zip");
    const out = path.resolve(root, name); if (out !== root && !out.startsWith(root + path.sep)) throw new Error("a path out of the zip");
    if (name.endsWith("/")) { fs.mkdirSync(out, { recursive: true }); continue; }
    const ln = buf.readUInt16LE(loc + 26), lx = buf.readUInt16LE(loc + 28), at = loc + 30 + ln + lx, raw = buf.subarray(at, at + csize);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null; if (!data) throw new Error("a zip method this can't read");
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, data);
    if (mode & 0o111 && process.platform !== "win32") fs.chmodSync(out, mode & 0o777);
  }
}

// the public half of the update key
const PUB = crypto.createPublicKey({ key: Buffer.from("MCowBQYDK2VwAyEA3baX3iK5/j2EF71WXOFDmYxJaX1/itVFfrSA4hdjznc=", "base64"), format: "der", type: "spki" });
const REPO = "DeadlyDog3000/Peacekeeper";
const FEED = process.env.PK_UPDATE_FEED || `https://github.com/${REPO}/releases/latest/download/`;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,6}$/;
const CODE = rel => /\.(html?|m?js|css|json)$/i.test(rel);

const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const signed = m => { const { sig, ...rest } = m; return Buffer.from(JSON.stringify(rest)); };
const sha = buf => crypto.createHash("sha256").update(buf).digest("hex");

function manifestOk(m) {
  try {
    if (!m || typeof m !== "object" || typeof m.sig !== "string") return false;
    if (!VERSION.test(m.version || "") || m.file !== `game-${m.version}.zip` || !/^[0-9a-f]{64}$/.test(m.sha256 || "")) return false;
    if (!m.files || typeof m.files !== "object" || Object.keys(m.files).some(k => !/^[\w./ -]+$/.test(k) || k.includes("..") || k.startsWith("/"))) return false;
    return crypto.verify(null, signed(m), PUB, Buffer.from(m.sig, "base64"));
  } catch (e) { return false; }
}
// an unpacked update whose signed manifest checks, every page and script in it exactly the ones listed, none added
function dirOk(dir) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, "update.json"), "utf8"));
    if (!manifestOk(m) || path.basename(dir) !== m.version) return false;
    const seen = new Set();
    for (const f of fs.readdirSync(dir, { recursive: true })) {
      const full = path.join(dir, f), rel = f.split(path.sep).join("/"), st = fs.lstatSync(full);
      if (st.isSymbolicLink()) return false;
      if (st.isDirectory() || rel === "update.json" || !CODE(rel)) continue;
      if (m.files[rel] !== sha(fs.readFileSync(full))) return false;
      seen.add(rel);
    }
    return Object.keys(m.files).every(k => seen.has(k));
  } catch (e) { return false; }
}
// the files to list in a manifest (for publish.js)
function listFiles(gameDir) {
  const out = {};
  for (const f of fs.readdirSync(gameDir, { recursive: true })) {
    const full = path.join(gameDir, f), rel = f.split(path.sep).join("/");
    if (fs.statSync(full).isDirectory() || !CODE(rel)) continue;
    out[rel] = sha(fs.readFileSync(full));
  }
  return out;
}

const dirs = userData => path.join(userData, "game-updates");
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return d; } };

// which game to serve: the newest good update newer than the installed one, unless it was found not to load
function pick(userData, bundledRoot, bundledVersion) {
  const D = dirs(userData), bad = readJSON(path.join(D, "bad.json"), []), pending = readJSON(path.join(D, "pending.json"), null);
  // (the last update tried never got the menu on the screen: never again)
  if (pending && pending.version) { bad.push(pending.version); try { fs.writeFileSync(path.join(D, "bad.json"), JSON.stringify([...new Set(bad)])); fs.rmSync(path.join(D, "pending.json"), { force: true }); } catch (e) {} }
  let list = [];
  try { list = fs.readdirSync(D).filter(v => VERSION.test(v) && newer(v, bundledVersion) && !bad.includes(v)).sort((a, b) => newer(a, b) ? -1 : 1); } catch (e) {}
  for (const v of list) if (dirOk(path.join(D, v))) {
    try { fs.writeFileSync(path.join(D, "pending.json"), JSON.stringify({ version: v })); } catch (e) {}
    return { root: path.join(D, v), version: v, update: true };
  }
  return { root: bundledRoot, version: bundledVersion, update: false };
}
// the game got its menu up: the update it came from is good
function loaded(userData) { try { fs.rmSync(path.join(dirs(userData), "pending.json"), { force: true }); } catch (e) {} }

// a newer release, fetched, checked and unpacked beside the others; resolves to its version, or null
async function check(userData, current, fetch) {
  try {
    const r = await fetch(FEED + "update.json", { cache: "no-store" }); if (!r.ok) return null;
    const m = await r.json();
    if (!manifestOk(m) || !newer(m.version, current)) return null;
    const D = dirs(userData), dest = path.join(D, m.version);
    if (readJSON(path.join(D, "bad.json"), []).includes(m.version)) return null;
    if (fs.existsSync(dest) && dirOk(dest)) return m.version;
    fs.mkdirSync(D, { recursive: true });
    const z = await fetch(FEED + m.file); if (!z.ok) return null;
    const buf = Buffer.from(await z.arrayBuffer());
    if (sha(buf) !== m.sha256) return null;
    const zip = path.join(D, ".download.zip"), tmp = path.join(D, ".unpack");
    fs.rmSync(tmp, { recursive: true, force: true }); fs.writeFileSync(zip, buf);
    unzip(buf, tmp); fs.rmSync(zip, { force: true });
    fs.writeFileSync(path.join(tmp, "update.json"), JSON.stringify(m));
    fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(tmp, dest);
    if (!dirOk(dest)) { fs.rmSync(dest, { recursive: true, force: true }); return null; }
    // (the older updates, but the one in use, cleared away)
    for (const v of fs.readdirSync(D)) if (VERSION.test(v) && v !== m.version && v !== current) fs.rmSync(path.join(D, v), { recursive: true, force: true });
    return m.version;
  } catch (e) { return null; }
}

// ---- the app itself. The game's updates above change only the game's files; the app around them (this code, Electron,
// what the window may reach) is replaced whole, from the studio's alpha server: app.json there, signed with the same
// key, gives the new app's version and its zip's SHA-256; the zip itself only with the tester's alpha code (asked once,
// in the game, and kept in the app's data folder). Checked as the game's are before anything is unpacked; the new
// Peacekeeper.app put in place of this one, this one kept aside until the next start, and the app restarted.
const ALPHA = process.env.PK_APP_FEED || "https://45-76-245-44.sslip.io/alpha/";
// (each build has its own note: app.json for the Apple silicon Mac's, app-<build>.json for the others; a note names its
//  build's zip, so one can't be passed off as another)
function appManifestOk(m, plat = PLAT) {
  try {
    if (!m || typeof m !== "object" || m.app !== true || typeof m.sig !== "string") return false;
    if (!VERSION.test(m.version || "") || m.file !== zipName(plat, m.version) || !/^[0-9a-f]{64}$/.test(m.sha256 || "")) return false;
    return crypto.verify(null, signed(m), PUB, Buffer.from(m.sig, "base64"));
  } catch (e) { return false; }
}
// is there a newer app? resolves to its signed note, or null
async function appNote(current, fetch) {
  try { const r = await fetch(ALPHA + noteName(PLAT), { cache: "no-store" }); if (!r.ok) return null; const m = await r.json();
    return appManifestOk(m) && newer(m.version, current) ? m : null; } catch (e) { return null; }
}
// the tester's alpha code, kept for the app's updates
const codeFile = userData => path.join(userData, "alpha-code.json");
const getCode = userData => readJSON(codeFile(userData), {}).code || null;
function setCode(userData, code) { try { if (code) fs.writeFileSync(codeFile(userData), JSON.stringify({ code })); else fs.rmSync(codeFile(userData), { force: true }); } catch (e) {} }
async function codeOk(code, fetch) {
  try { const r = await fetch(ALPHA + "check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }); return r.ok; } catch (e) { return null; } }
// a newer app, fetched with the code and checked and unpacked, ready to go in: resolves to { version, app } (the unpacked
// bundle); { badCode: true } if the server turned the code away; or null
async function appCheck(userData, current, fetch, code) {
  try {
    const r = await fetch(ALPHA + noteName(PLAT), { cache: "no-store" }); if (!r.ok) return null;
    const m = await r.json();
    if (!appManifestOk(m) || !newer(m.version, current)) return null;
    const W = path.join(userData, "app-update"), un = path.join(W, m.version), ready = path.join(un, "Peacekeeper.app");
    if (fs.existsSync(path.join(un, ".ok")) && fs.existsSync(ready)) return { version: m.version, app: ready };
    fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true });
    const z = await fetch(ALPHA + "download?code=" + encodeURIComponent(code || "") + (PLAT === "mac" ? "" : "&os=" + PLAT)); if (z.status === 404) return { badCode: true }; if (!z.ok) return null;
    const buf = Buffer.from(await z.arrayBuffer());
    if (sha(buf) !== m.sha256) return null;
    const zip = path.join(W, ".download.zip"); fs.writeFileSync(zip, buf);
    execFileSync("ditto", ["-x", "-k", zip, un]); fs.rmSync(zip, { force: true });
    const plist = fs.readFileSync(path.join(ready, "Contents", "Info.plist"), "utf8");
    if (!plist.includes("<string>com.deadlydogproductions.peacekeeper</string>")) { fs.rmSync(un, { recursive: true, force: true }); return null; }
    try { execFileSync("xattr", ["-dr", "com.apple.quarantine", ready]); } catch (e) {}
    fs.writeFileSync(path.join(un, ".ok"), m.version);
    return { version: m.version, app: ready };
  } catch (e) { return null; }
}
// this app's bundle (…/Peacekeeper.app), and whether it can be replaced where it is
function bundle(execPath) { const b = path.resolve(path.dirname(execPath), "..", ".."); return /\.app$/.test(b) ? b : null; }
function canReplace(b) { try { if (!b || /AppTranslocation/.test(b)) return false; fs.accessSync(path.dirname(b), fs.constants.W_OK); return true; } catch (e) { return false; } }
// the new app in place of this one: this one moved aside (into the app's data folder), the new one moved in
function appInstall(userData, b, ready) {
  const old = path.join(userData, "app-update", "previous.app");
  fs.rmSync(old, { recursive: true, force: true });
  try { fs.renameSync(b, old); } catch (e) { execFileSync("ditto", [b, old]); fs.rmSync(b, { recursive: true, force: true }); }
  try { fs.renameSync(ready, b); } catch (e) {
    try { execFileSync("ditto", [ready, b]); } catch (e2) { fs.rmSync(b, { recursive: true, force: true }); execFileSync("ditto", [old, b]); throw e2; } }
}
// (the app that was replaced, and the unpacked download, cleared away once the new one is running)
function appTidy(userData, current) { try { const W = path.join(userData, "app-update"); for (const f of fs.readdirSync(W)) if (f === "previous.app" || !newer(f, current)) fs.rmSync(path.join(W, f), { recursive: true, force: true }); } catch (e) {} }

module.exports = { PLAT, PLATS, noteName, zipName, unzip, pick, loaded, check, listFiles, manifestOk, dirOk, signed, sha, newer, REPO, appManifestOk, appNote, appCheck, appInstall, appTidy, bundle, canReplace, getCode, setCode, codeOk };
