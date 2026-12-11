# Peacekeeper

A modern war game on the eastern front, by DeadlyDog Productions. Plain HTML + three.js, no build step.

- `index.html`, `style.css` — the main menu (glass-black UI: War Map, Loadout, Options; squad slots; level and EXP)
- `js/soldier.js` — the soldier in the middle: Reckoning's MakeHuman rig (`models/soldier_base.glb`, from the musketeer)
  re-dressed in code — camouflage, helmet and headset, plate carrier, belt, knee pads, an AR-15 carbine held by two-bone IK
- `js/camo.js` — camouflage patterns painted on canvas
- `js/city.js` — the night city behind the roof
- `js/warmap.js` — the War Map (mini card and full screen): sides, front line, held ground, sectors, units
- `data/europe.js` — country outlines from Natural Earth (public domain); rebuild with `node tools/geo.mjs`

Run: serve the folder (e.g. `python3 -m http.server`) and open it. Drag the soldier to turn him.
