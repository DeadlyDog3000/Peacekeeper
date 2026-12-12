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
- **pistol.glb** — "Pistol" by Loafbrr (https://loafbrr.itch.io/), OpenGameArt (https://opengameart.org/content/pistol-5),
  credited by name as its page asks; its maps repainted by tools/pistolpaint.py.
- **heads/** — MakeHuman heads built with MPFB (tools/blender/mpfb_head.py), MakeHuman assets CC0.
- **vehicles/t80u.glb** — "Tank T-80U" by javanilga (https://sketchfab.com/3d-models/tank-t-80u-ebf4b55eeabb421cbf2758a2ec948439),
  licensed under CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Unmodified; split into hull, turret and gun at load
  (js/battle/vehicles.js).
- **vehicles/fpv.glb** — "Combat FPV drone" by Amaranthus_retroflexus
  (https://sketchfab.com/3d-models/combat-fpv-drone-df640a20c2af49a6af7c371b2d49d51f), licensed under CC BY 4.0
  (http://creativecommons.org/licenses/by/4.0/). Decimated and its textures brought down to 512 px by tools/blender/fpv.py.
- **vehicles/mi8.glb** — "Russian Transport Heli" (a Mil Mi-8T) by Mateusz Woliński, jeandiz on Sketchfab
  (https://sketchfab.com/3d-models/russian-transport-heli-ab981d28f7124a489cd1b1992b2e467b), licensed under CC BY 4.0
  (http://creativecommons.org/licenses/by/4.0/). Repainted from its airline silver to olive drab and its textures brought
  down by tools/blender/mi8.py.
