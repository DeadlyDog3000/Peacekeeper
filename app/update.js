// PEACEKEEPER — the app's updates. Each one is the game's files, zipped, put up as a GitHub release with a manifest
// (update.json) signed with the studio's Peacekeeper update key: Ed25519, the private half kept on the maker's own
// computer in ~/.config/deadlydog/peacekeeper-update.pem, never on GitHub. The manifest gives the zip's SHA-256 and that
// of every page, script and stylesheet in it. The app checks the signature and the zip before it unpacks a download, and
// checks the files against the manifest again every time before it serves them, so neither a changed release nor
// anything written into the app's data folder gets its own code into the game's window.
// On each start the app serves the newest good update it has (newer than the one it was installed with), and looks in
// the background for a newer one; when one has come down it offers to restart into it.
const crypto = require("crypto"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");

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
    execFileSync("ditto", ["-x", "-k", zip, tmp]); fs.rmSync(zip, { force: true });
    fs.writeFileSync(path.join(tmp, "update.json"), JSON.stringify(m));
    fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(tmp, dest);
    if (!dirOk(dest)) { fs.rmSync(dest, { recursive: true, force: true }); return null; }
    // (the older updates, but the one in use, cleared away)
    for (const v of fs.readdirSync(D)) if (VERSION.test(v) && v !== m.version && v !== current) fs.rmSync(path.join(D, v), { recursive: true, force: true });
    return m.version;
  } catch (e) { return null; }
}

module.exports = { pick, loaded, check, listFiles, manifestOk, dirOk, signed, sha, newer, REPO };
