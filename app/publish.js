// Puts a new version of Peacekeeper up for the app to update itself to:
//   node publish.js [version]     (no version: the next patch after app/package.json's)
// copies the game, zips it, writes update.json (the zip's SHA-256 and every page and script's, signed with the update
// key in ~/.config/deadlydog/peacekeeper-update.pem), and makes the GitHub release v<version> with both on it. The
// version goes into package.json, so the next `node pack.js` builds the app at it.
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { execFileSync } = require("child_process");
const UP = require("./update.js"), { copyGame } = require("./files.js");
const HERE = __dirname, PKG = path.join(HERE, "package.json"), pkg = JSON.parse(fs.readFileSync(PKG, "utf8"));
const v = process.argv.slice(2).find(a => !a.startsWith("--")) || pkg.version.replace(/\d+$/, n => +n + 1);
if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error("bad version " + v);
const key = crypto.createPrivateKey(fs.readFileSync(path.join(os.homedir(), ".config", "deadlydog", "peacekeeper-update.pem")));
const out = path.join(HERE, "dist", "release-" + v), game = path.join(out, "game"), zip = path.join(out, `game-${v}.zip`);
copyGame(path.join(HERE, ".."), game);
fs.rmSync(zip, { force: true });
execFileSync("ditto", ["-c", "-k", "--norsrc", game, zip]);
const m = { version: v, file: `game-${v}.zip`, sha256: UP.sha(fs.readFileSync(zip)), files: UP.listFiles(game), date: new Date().toISOString() };
m.sig = crypto.sign(null, UP.signed(m), key).toString("base64");
if (!UP.manifestOk(m)) throw new Error("the manifest doesn't check against the app's key");
fs.writeFileSync(path.join(out, "update.json"), JSON.stringify(m));
if (process.argv.includes("--dry")) { console.log("built", out); process.exit(0); }
pkg.version = v; fs.writeFileSync(PKG, JSON.stringify(pkg, null, 2) + "\n");
execFileSync("gh", ["release", "create", "v" + v, zip, path.join(out, "update.json"), "--repo", UP.REPO, "--title", "Peacekeeper " + v, "--notes", "Game update " + v + ". The Mac app downloads it by itself."], { stdio: "inherit" });
console.log("published", v);
