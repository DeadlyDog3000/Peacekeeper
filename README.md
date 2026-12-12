# Peacekeeper

A modern war game on the eastern front, by DeadlyDog Productions. Plain HTML + three.js, no build step.

- `index.html`, `style.css` — the main menu (glass-black UI: War Map, Loadout, Options; squad slots; level and EXP)
- `js/soldier.js` — the soldier in the middle: Reckoning's MakeHuman rig (`models/soldier_base.glb`, from the musketeer)
  re-dressed in code — camouflage, helmet and headset, plate carrier, belt, knee pads, an AR-15 carbine held by two-bone IK
- `js/camo.js` — camouflage patterns painted on canvas
- `js/city.js` — the night city behind the roof
- `js/warmap.js` — the War Map (mini card and full screen): sides, front line, held ground, sectors, units
- `data/europe.js` — country outlines from Natural Earth (public domain); rebuild with `node tools/geo.mjs`

- `battle.html`, `battle.css`, `js/battle/` — a battle (DEPLOY on the War Map): your squad of four takes a village from
  AI hostiles. `world.js` the land, village, props, trees and grass; `battle.js` the player, squad and hostile AI,
  bullets and HUD; `fx.js` flashes, tracers, impacts and the synthesised sound
- `js/operator.js` — battle soldiers: the menu's operator built once per side, kit merged per material, cloned per man,
  rifle shouldered along the aim with IK arms and gloves pre-closed on the gun
- `js/rk/` — Forester: Reckoning's shaders (`post.js` finishing pass, `aaa.js` soft shadows), with a small `core.js` shim
- `models/props/`, `models/tex/` — Poly Haven props, textures and the overcast sky (all CC0); props cut down by
  `tools/blender/props.py`
- `js/campaign.js` — the save: money, pay, guns and attachments, gear (helmets, armour, packs, radios), squad orders,
  loadouts and their packs. `js/gunsmith.js` the gunsmith (parts on the gun, the optic slid along its rail, the cart,
  the damage graph); `js/gearui.js` equipment and radio; `js/armouryui.js` the armoury (the base's, and the menu's)
- `js/arms.js` — the guns and their attachments; `js/battle/trees.js` — Forester: Reckoning's trees
- `app/` — the Mac app (Electron, as Reckoning's): `cd app && node pack.js` builds it and installs
  `/Applications/Peacekeeper.app`

Run: serve the folder (e.g. `python3 -m http.server`) and open it. Drag the soldier to turn him; scroll to zoom in.
In battle: WASD, Shift run, C crouch (hold C to go prone), mouse aim, left button fire, right button sights, R reload,
Q / E shoulder (lean while aiming), U fly an FPV drone (one must be in the pack, $250 at the armoury), K the squad clears
the village house by house, F at the armoury (the pack only: guns and kit are chosen before you deploy), M the war map,
N the recon drone, Esc pause. Every house and the barn can be entered.

Vehicles: hold F at the helipad or the motor pool for the vehicle request tablet. ORDER buys one (once: the Humvee
$3,500, the armoured Humvee $5,500, the Little Bird $7,000, the Black Hawk $18,000, the tank $30,000; lost, bought again),
CALL IN sends one you own. Flying is assisted: mouse turns, W/S forward and back, A/D sideways, Space up, Ctrl down; J
flying puts the squad out (fast-rope under 35 m in a hover, parachutes over 110 m; then they clear the village). In a
Humvee the nearest man takes the roof .50 and fires on what he sees; G swaps you between the wheel and the gun.

The squad: each man's rifles are his own, bought for him in the barracks (SQUAD tab, the WEAPON button on his row); the
M4 is issued free.

The war map is shared: `server/pkserver.cjs` (on the game server, behind Caddy at `/pk/*`) keeps each sector's hold,
moved by every battle's result, and the count of who's in the theatre. Co-op: HOST CO-OP on the war map gives a
five-letter code; friends JOIN with it and follow you into your battle (`js/battle/coop.js`: the host's battle is the
real one, ten snapshots a second). Test with a local server: `?pkserver=http://127.0.0.1:47820`.

Contracts are never quite what they say. Each comes with intel — good, fair or poor — that estimates the hostiles and
reports some of what's waiting: drones (a spotter, then FPVs diving on the squad), armour, a troop helicopter landing a squad,
snipers, mortars, an ambush, minefields, reinforcements. Some are reported and aren't there; some are there and weren't
reported. Each one met pays extra. New recruits are green, steady or veterans, and you don't know which until they've
been under fire.
Test flags: `?mute`, `?god`, `?noai`, `?nopost`, `?fp`, `?kind=secure|raid|hvt|defend`, `?motor=tank,heli`, `?threat=…` (test runs never post to the war).

Updates: `cd app && node publish.js` puts the game up as a signed GitHub release (DeadlyDog3000/Peacekeeper); the app
fetches it at its next start and offers a restart. The update key's private half lives in
`~/.config/deadlydog/peacekeeper-update.pem` and never goes in the repo. Rebuild the app itself with `node pack.js`.
Credits: `CREDITS.md`.
