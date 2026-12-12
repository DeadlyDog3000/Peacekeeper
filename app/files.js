// what of ~/Peacemaker is the game (the app's copy, and each update): the pages, their scripts, styles and assets — not
// the tools, the lab or the app itself
const fs = require("fs"), path = require("path");
const GAME_FILES = ["index.html", "battle.html", "style.css", "battle.css", "armoury.css", "smith.css", "js", "lib", "models", "fonts", "data", "sounds", "art"];
function copyGame(src, dest) {
  fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
  for (const f of GAME_FILES) fs.cpSync(path.join(src, f), path.join(dest, f), { recursive: true, filter: s => !s.endsWith(".DS_Store") });
}
module.exports = { GAME_FILES, copyGame };
