// Builds the Peacekeeper app: copies the game in (the page, its scripts, models, fonts, data — not the tools), packages
// it with Electron for each system, and (on this Mac) signs the Mac builds ad hoc so they run.
//   node pack.js                 the Apple silicon Mac's, put in /Applications (PK_NOINSTALL=1: built only)
//   node pack.js win-x64         one build: mac, mac-x64, win-x64 or linux-x64
//   node pack.js all             all four (publish-app.js)
// Electron's own builds are taken from dist/electron-zip (the Apple silicon one zipped from Reckoning's copy; the others
// downloaded once from Electron's releases and checked against its SHASUMS256.txt), never fetched by the packager.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const HERE = __dirname, SRC = path.join(HERE, ".."), GAME = path.join(HERE, "game");
const REQ = (m) => require(require.resolve(m, { paths: [HERE, path.join(process.env.HOME, "reckoning-app")] }));
const ELECTRON = "44.4.5", zipDir = path.join(HERE, "dist", "electron-zip");
// (each build: Electron's platform and arch, and its icon; the packager makes dist/Peacekeeper-<platform>-<arch>)
const TARGETS = {
  "mac": { platform: "darwin", arch: "arm64", icon: "icon.icns" },
  "mac-x64": { platform: "darwin", arch: "x64", icon: "icon.icns" },
  "win-x64": { platform: "win32", arch: "x64", icon: "icon.ico" },
  "linux-x64": { platform: "linux", arch: "x64", icon: "icon.png" },
};

// (Linux: a launcher beside the game, for the systems whose kernel won't give Chromium its sandbox without the helper
//  installed as root — Ubuntu 24.04 and later among them; there it starts the game without it, and says so)
const LINUX_START = `#!/bin/sh
# Starts Peacekeeper. Chromium's sandbox needs unprivileged user namespaces, or chrome-sandbox owned by root with the
# setuid bit; where neither is there (Ubuntu 24.04+ restricts the first), the game starts without it.
D="$(cd "$(dirname "$0")" && pwd)"
ok=1
[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = "1" ] && ok=0
[ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null)" = "0" ] && ok=0
[ "$(stat -c %u:%a "$D/chrome-sandbox" 2>/dev/null)" = "0:4755" ] && ok=1
if [ $ok = 0 ]; then echo "Peacekeeper: starting without Chromium's sandbox (this system doesn't allow it)" >&2; exec "$D/Peacekeeper" --no-sandbox "$@"; fi
exec "$D/Peacekeeper" "$@"
`;

async function build(t) {
  const T = TARGETS[t]; if (!T) throw new Error("no build " + t);
  if (!fs.existsSync(path.join(zipDir, `electron-v${ELECTRON}-${T.platform}-${T.arch}.zip`))) throw new Error(`Electron ${ELECTRON} for ${T.platform}-${T.arch} isn't in dist/electron-zip`);
  const { packager } = REQ("@electron/packager");
  const [out] = await packager({
    dir: HERE, out: path.join(HERE, "dist"), overwrite: true, electronVersion: ELECTRON, electronZipDir: zipDir,
    name: "Peacekeeper", executableName: "Peacekeeper", platform: T.platform, arch: T.arch,
    icon: path.join(HERE, "build", T.icon),
    appBundleId: "com.deadlydogproductions.peacekeeper", appCategoryType: "public.app-category.action-games",
    appCopyright: "© 2026 Roan Fraese / DeadlyDog Productions",
    win32metadata: { CompanyName: "DeadlyDog Productions", FileDescription: "Peacekeeper", ProductName: "Peacekeeper", InternalName: "Peacekeeper", OriginalFilename: "Peacekeeper.exe" },
    asar: true, prune: true,
    ignore: [/^\/(build|dist|pack\.js|publish\.js|publish-app\.js)(\/|$)/, /\.DS_Store$/],
  });
  if (T.platform === "darwin") execFileSync("codesign", ["--force", "--deep", "--sign", "-", path.join(out, "Peacekeeper.app")], { stdio: "inherit" });
  if (T.platform === "linux") {
    fs.writeFileSync(path.join(out, "start-peacekeeper.sh"), LINUX_START, { mode: 0o755 });
    fs.copyFileSync(path.join(HERE, "build", "icon.png"), path.join(out, "peacekeeper.png"));
  }
  console.log("built", t, out);
}

// the game, fresh
require("./files.js").copyGame(SRC, GAME);
(async () => {
  const arg = process.argv[2] || "mac", list = arg === "all" ? Object.keys(TARGETS) : [arg];
  for (const t of list) await build(t);
  // (the Apple silicon build put in /Applications, unless only built — PK_NOINSTALL=1, or another build or several)
  if (process.env.PK_NOINSTALL || list.length !== 1 || list[0] !== "mac") return;
  const dest = "/Applications/Peacekeeper.app";
  fs.rmSync(dest, { recursive: true, force: true });
  execFileSync("ditto", [path.join(HERE, "dist", "Peacekeeper-darwin-arm64", "Peacekeeper.app"), dest]);
  console.log("installed", dest);
})().catch(e => { console.error(e); process.exit(1); });
