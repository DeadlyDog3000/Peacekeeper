// Puts up a new Peacekeeper app — the app itself, not a game update — for every installed app to replace itself with:
//   node publish-app.js            (after a change to main.js, update.js, the window's rules, or Electron)
// builds the app at package.json's version (pack.js, PK_NOINSTALL), zips it, writes app.json (its version, the zip and
// the zip's SHA-256, signed with the update key in ~/.config/deadlydog/peacekeeper-update.pem), and puts both on the
// studio's server as the alpha download, where installed apps find it (alpha.cjs: /alpha/app.json, the zip only with a
// tester's code).
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { execFileSync } = require("child_process");
const UP = require("./update.js");
const HERE = __dirname, v = JSON.parse(fs.readFileSync(path.join(HERE, "package.json"), "utf8")).version;
const key = crypto.createPrivateKey(fs.readFileSync(path.join(os.homedir(), ".config", "deadlydog", "peacekeeper-update.pem")));
execFileSync("node", ["pack.js"], { cwd: HERE, stdio: "inherit", env: { ...process.env, PK_NOINSTALL: "1" } });
const out = path.join(HERE, "dist", "app-" + v), zip = path.join(out, `Peacekeeper-mac-${v}.zip`);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", path.join(HERE, "dist", "Peacekeeper-darwin-arm64", "Peacekeeper.app"), zip]);
const m = { app: true, version: v, file: `Peacekeeper-mac-${v}.zip`, sha256: UP.sha(fs.readFileSync(zip)), date: new Date().toISOString() };
m.sig = crypto.sign(null, UP.signed(m), key).toString("base64");
if (!UP.appManifestOk(m)) throw new Error("app.json doesn't check against the app's key");
fs.writeFileSync(path.join(out, "app.json"), JSON.stringify(m));
if (process.argv.includes("--dry")) { console.log("built", out); process.exit(0); }
// (onto the studio's server, as the alpha download: the zip first, then the note that points at it, so an app never
//  finds a note naming a zip that isn't there yet)
const HOST = "root@45.76.245.44", DIR = "/home/forester/world-data/alpha/peacekeeper";
execFileSync("scp", ["-q", zip, `${HOST}:${DIR}/.Peacekeeper-mac.zip.new`], { stdio: "inherit" });
execFileSync("ssh", [HOST, `cd ${DIR} && chown forester: .Peacekeeper-mac.zip.new && mv .Peacekeeper-mac.zip.new Peacekeeper-mac.zip && echo ${v} > version.txt && chown forester: version.txt`], { stdio: "inherit" });
execFileSync("scp", ["-q", path.join(out, "app.json"), `${HOST}:${DIR}/.app.json.new`], { stdio: "inherit" });
execFileSync("ssh", [HOST, `cd ${DIR} && chown forester: .app.json.new && mv .app.json.new app.json`], { stdio: "inherit" });
console.log("published app", v, zip);
