# Models

- **soldier_base.glb** — Forester: Reckoning's MakeHuman rig (CC0 base mesh), DeadlyDog Productions' own.
- **soldier_head.glb** — a MakeHuman head built with MPFB in Blender (tools/blender/mpfb_head.py soldier): MakeHuman's base
  mesh, skin (jartur69's middle-aged Slavic male), eyes, brows and lashes, teeth, and the ARKit face units and visemes, all CC0.
- **face_skin_nrm.jpg** — Mindfront's MakeHuman skin normal map (CC0), as Reckoning uses it.
- **m4a1.glb** — "M4A1 Assault Rifle", public domain (CC0), from 3dmodelscc0.com via OpenGameArt
  (https://opengameart.org/content/m4a1-assault-rifle); cut down by tools/blender/guns.py (1K WebP maps, parts joined).
- **akm.glb** — "AKM" (low-poly weathered AKM with PBR textures), CC0, OpenGameArt (https://opengameart.org/content/akm);
  maps brought down to 1K by tools/blender/guns.py.
- **g3.glb, l85.glb, svd.glb** — from "Various Small Arms (assault rifles, sniper, pistol)", public domain, OpenGameArt
  (https://opengameart.org/content/various-small-arms-assault-rifles-sniper-pistol); untextured, given steel, wood and
  polymer materials by tools/blender/arms.py.
- **mosin.glb** — the Mosin-Nagant from the same "Various Small Arms" pack (public domain), materials by tools/blender/arms.py.
- **ak12.glb, vityaz.glb, mp133.glb, saiga.glb** — from "CC0 Flat Guns East" by Pichuliru, CC0, OpenGameArt
  (https://opengameart.org/sites/default/files/flat_guns_east.zip).
- **rpg7.glb** — "low poly rpg7" by Lucian Pavel, CC0, OpenGameArt (https://opengameart.org/content/low-poly-rpg7).
- **pistol.glb** — "Pistol" by Loafbrr (https://loafbrr.itch.io/), OpenGameArt (https://opengameart.org/content/pistol-5),
  credited by name as its page asks; its maps repainted by tools/pistolpaint.py.
- **makarov.glb, grach.glb** — the two pistols of "CC0 Flat Guns East" by Pichuliru, CC0, OpenGameArt (as above).
- **glock.glb, deagle.glb** — DeadlyDog Productions' own, modelled to their real dimensions by tools/blender/arms.py.
- **heads/** — MakeHuman heads built with MPFB (tools/blender/mpfb_head.py), MakeHuman assets CC0.
- **vehicles/t80u.glb** — "Tank T-80U" by javanilga (https://sketchfab.com/3d-models/tank-t-80u-ebf4b55eeabb421cbf2758a2ec948439),
  licensed under CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Unmodified; split into hull, turret and gun at load
  (js/battle/vehicles.js).
- **vehicles/fpv.glb** — "Combat FPV drone" by Amaranthus_retroflexus
  (https://sketchfab.com/3d-models/combat-fpv-drone-df640a20c2af49a6af7c371b2d49d51f), licensed under CC BY 4.0
  (http://creativecommons.org/licenses/by/4.0/). Decimated and its textures brought down to 512 px by tools/blender/fpv.py.
- **vehicles/mh6.glb** — the MH-6 Little Bird, DeadlyDog Productions' own, modelled to its real dimensions by
  tools/blender/mh6.py.
- **vehicles/uh60.glb** — the UH-60 Black Hawk, DeadlyDog Productions' own, modelled to its real dimensions by
  tools/blender/uh60.py.
- **vehicles/humvee_kit.glb** — the M1151 Humvee with every fitting the garage sells (the roof .50, the Mk 19, the
  gunner's shield, up-armour, the heavy kit, the slat cage, the brush guard, smoke dischargers, stowage), DeadlyDog
  Productions' own, modelled to its real dimensions by tools/blender/humvee.py.
- **vehicles/pickup.glb** — a double-cab pickup of no maker in particular, with a gun pedestal in its bed and its
  fittings, DeadlyDog Productions' own (tools/blender/pickup.py, with tools/blender/kitlib.py).
- **vehicles/m113.glb** — the M113 armoured personnel carrier with its fittings, DeadlyDog Productions' own, modelled to
  its real dimensions by tools/blender/m113.py.
- **vehicles/mi8.glb** (the enemy's helicopter) — "Russian Transport Heli" (a Mil Mi-8T) by Mateusz Woliński, jeandiz on Sketchfab
  (https://sketchfab.com/3d-models/russian-transport-heli-ab981d28f7124a489cd1b1992b2e467b), licensed under CC BY 4.0
  (http://creativecommons.org/licenses/by/4.0/). Repainted from its airline silver to olive drab and its textures brought
  down by tools/blender/mi8.py.

# Sounds

- **sounds/guns/** — the gunshots are from "The Free Firearm Sound Library" (CC0), OpenGameArt
  (https://opengameart.org/content/the-free-firearm-sound-library): each gun its own takes, near and mid-distance (the L85
  from its AR-15, the AK-12 from its AK-47 pitched a touch higher, the Saiga from its Winchester Model 12, the Mosin, the
  Mossberg 500 and Benelli Nova, the Carl Gustav M/45), cut and levelled with ffmpeg.
- **sounds/guns/rpg_near_*.ogg** — the RPG's launch, cut from "U.S. Paratroopers Fire Polish RPGs", US Army, public domain,
  Wikimedia Commons (https://commons.wikimedia.org/wiki/File:U.S._Paratroopers_Fire_Polish_RPGs.ogv).
