// Puts up a new Peacekeeper app — the app itself, not a game update — for every system:
//   node publish-app.js [--dry]    (after a change to main.js, update.js, the window's rules, or Electron)
// builds the app at package.json's version for each system (pack.js all), zips each, writes each one's note (its
// version, its zip and the zip's SHA-256, signed with the update key in ~/.config/deadlydog/peacekeeper-update.pem), and
// puts them on the studio's server as the alpha downloads (alpha.cjs: /alpha/app.json and /alpha/app-<build>.json, the
// zips only with a tester's code). The Macs' apps replace themselves from them; Windows and Linux tell the player a new
// one is out (main.js), and the website's alpha form downloads each system's own.
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { execFileSync } = require("child_process");
const UP = require("./update.js");
const HERE = __dirname, v = JSON.parse(fs.readFileSync(path.join(HERE, "package.json"), "utf8")).version;
const key = crypto.createPrivateKey(fs.readFileSync(path.join(os.homedir(), ".config", "deadlydog", "peacekeeper-update.pem")));
// (each build: the packager's folder, what goes in the zip, and the file the server keeps it as)
const BUILDS = {
  "mac": { dir: "Peacekeeper-darwin-arm64", put: "Peacekeeper.app", serve: "Peacekeeper-mac.zip" },
  "mac-x64": { dir: "Peacekeeper-darwin-x64", put: "Peacekeeper.app", serve: "Peacekeeper-mac-x64.zip" },
  "win-x64": { dir: "Peacekeeper-win32-x64", put: ".", serve: "Peacekeeper-win-x64.zip" },
  "linux-x64": { dir: "Peacekeeper-linux-x64", put: ".", serve: "Peacekeeper-linux-x64.zip" },
};
execFileSync("node", ["pack.js", "all"], { cwd: HERE, stdio: "inherit", env: { ...process.env, PK_NOINSTALL: "1" } });
const out = path.join(HERE, "dist", "app-" + v);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const made = [];
for (const [p, B] of Object.entries(BUILDS)) {
  const zip = path.join(out, UP.zipName(p, v)), src = path.join(HERE, "dist", B.dir, B.put);
  // (the Macs' bundle as itself; Windows and Linux in a folder called Peacekeeper, as the player unzips it)
  if (B.put === ".") { const stage = path.join(out, ".stage-" + p, "Peacekeeper"); fs.mkdirSync(path.dirname(stage), { recursive: true }); execFileSync("ditto", [src, stage]);
    execFileSync("ditto", ["-c", "-k", "--norsrc", "--keepParent", stage, zip]); fs.rmSync(path.dirname(stage), { recursive: true, force: true }); }
  else execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", src, zip]);
  const m = { app: true, version: v, file: UP.zipName(p, v), sha256: UP.sha(fs.readFileSync(zip)), date: new Date().toISOString() };
  m.sig = crypto.sign(null, UP.signed(m), key).toString("base64");
  if (!UP.appManifestOk(m, p)) throw new Error(`${UP.noteName(p)} doesn't check against the app's key`);
  fs.writeFileSync(path.join(out, UP.noteName(p)), JSON.stringify(m));
  made.push({ p, zip, note: path.join(out, UP.noteName(p)), serve: B.serve });
  console.log("zipped", p, (fs.statSync(zip).size / 1e6).toFixed(0) + " MB");
}
if (process.argv.includes("--dry")) { console.log("built", out); process.exit(0); }
// (onto the studio's server, as the alpha downloads: every zip first, then the notes that point at them, so an app
//  never finds a note naming a zip that isn't there yet)
const HOST = "root@45.76.245.44", DIR = "/home/forester/world-data/alpha/peacekeeper";
for (const b of made) execFileSync("scp", ["-q", b.zip, `${HOST}:${DIR}/.${b.serve}.new`], { stdio: "inherit" });
execFileSync("ssh", [HOST, `cd ${DIR} && ` + made.map(b => `chown forester: .${b.serve}.new && mv .${b.serve}.new ${b.serve}`).join(" && ") + ` && echo ${v} > version.txt && chown forester: version.txt`], { stdio: "inherit" });
for (const b of made) execFileSync("scp", ["-q", b.note, `${HOST}:${DIR}/.${path.basename(b.note)}.new`], { stdio: "inherit" });
execFileSync("ssh", [HOST, `cd ${DIR} && ` + made.map(b => { const n = path.basename(b.note); return `chown forester: .${n}.new && mv .${n}.new ${n}`; }).join(" && ")], { stdio: "inherit" });
console.log("published app", v, made.map(b => b.p).join(", "));
