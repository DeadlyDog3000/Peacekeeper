// Builds Peacekeeper.app: copies the game in (the page, its scripts, models, fonts, data — not the tools), packages it
// with Electron, signs it ad hoc so it runs on this Mac, and puts it in /Applications.
//   node pack.js            (needs @electron/packager; Electron itself is taken from the copy Reckoning's app has)
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const HERE = __dirname, SRC = path.join(HERE, ".."), GAME = path.join(HERE, "game");
const REQ = (m) => require(require.resolve(m, { paths: [HERE, path.join(process.env.HOME, "reckoning-app")] }));

// the game, fresh
fs.rmSync(GAME, { recursive: true, force: true }); fs.mkdirSync(GAME);
for (const f of ["index.html", "battle.html", "style.css", "battle.css", "js", "lib", "models", "fonts", "data"]) fs.cpSync(path.join(SRC, f), path.join(GAME, f), { recursive: true, filter: s => !s.endsWith(".DS_Store") });

(async () => {
  const { packager } = REQ("@electron/packager");
  // (Electron 44.4.5, zipped from Reckoning's own copy rather than fetched again)
  const ver = REQ("electron/package.json").version, zipDir = path.join(HERE, "dist", "electron-zip"), zip = path.join(zipDir, `electron-v${ver}-darwin-arm64.zip`);
  if (!fs.existsSync(zip)) { fs.mkdirSync(zipDir, { recursive: true }); execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", "Electron.app", zip], { cwd: path.dirname(require.resolve("electron/package.json", { paths: [path.join(process.env.HOME, "reckoning-app")] })) + "/dist" }); }
  const [out] = await packager({
    dir: HERE, out: path.join(HERE, "dist"), overwrite: true, electronVersion: ver, electronZipDir: zipDir,
    name: "Peacekeeper", executableName: "Peacekeeper", platform: "darwin", arch: "arm64",
    icon: path.join(HERE, "build", "icon.icns"),
    appBundleId: "com.deadlydogproductions.peacekeeper", appCategoryType: "public.app-category.action-games",
    appCopyright: "© 2026 Roan Fraese / DeadlyDog Productions",
    asar: true, prune: true,
    ignore: [/^\/(build|dist|pack\.js)(\/|$)/, /\.DS_Store$/],
  });
  const bundle = path.join(out, "Peacekeeper.app");
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", bundle], { stdio: "inherit" });
  const dest = "/Applications/Peacekeeper.app";
  fs.rmSync(dest, { recursive: true, force: true });
  execFileSync("ditto", [bundle, dest]);
  console.log("installed", dest);
})().catch(e => { console.error(e); process.exit(1); });
