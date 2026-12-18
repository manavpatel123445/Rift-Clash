# Coat Fighter

Original Rift Clash character: black messy hair, tired grey eyes, long light-grey
trench coat, black shirt, trousers and shoes. Concept: `reference/`.

## Method A — VRoid base, reshaped and refitted to the game rig

1. `scripts/fit_base.py` – takes the CC0 VRoid male base, builds a Coat Fighter
   skeleton from the Rift Clash game rig (same 66 bone names, hierarchy and bone
   orientations, so the game's 59 fight clips play on it) stretched to the base's
   taller adult proportions, poses the base onto it and moves the skin weights over.
   Output: `work/cf_fit.blend` (not committed; rebuild it with the script).
2. `scripts/face.py` – names the 54 VRoid face shape keys, bakes the sheet's tired
   half-lidded eyes and calm brows into the neutral face (every expression still
   reaches its full pose), slims the jaw, greys the irises, blackens brows and hair.
3. `scripts/hair.py` – ~230 tapered hair clumps grown over a head collision shape:
   inner volume layer, long fringe over the eyes, swept sides, layered nape, a few
   loose crown tips. Seeded, so every run gives the same hair.
4. `scripts/outfit.py` – black shirt/trousers/shoes (base garments recoloured, tie
   removed), leather belt, and the long trench coat fitted from the body's convex
   cross-sections: open front, A-line skirt with soft folds, lapels, popped collar,
   sleeves centred on the arms with buckled cuff straps, epaulettes, back half-belt,
   double-breasted buttons. Adds six coat-tail bone chains under the pelvis and
   weights the skirt to them. Deletes arm skin hidden under the sleeves.
5. `scripts/bake_coat.py` – for each of the 59 clips, simulates the ten coat-tail
   chains (gravity, inertia, spring back to the A-line, leg collision that keeps
   cloth on the same side of a rising knee) and keys the result on the tail bones.
6. `scripts/export.py` – writes `export/CoatFighter.glb`: game rig + coat tails,
   54 face shape keys, 59 clips. Check it at `viewer.html` (served from the repo
   root, e.g. http://localhost:8000/characters/coat-fighter/viewer.html).
7. `scripts/preview.py <file.blend> <tag> [--all]` – review renders in `renders/`.

Run with Blender 5.x (`CF_TMP` = a scratch folder for unpacked files):

```sh
export CF_TMP=/tmp/cf; mkdir -p $CF_TMP
blender -b --factory-startup -P scripts/fit_base.py
blender -b -P scripts/face.py
blender -b -P scripts/hair.py
blender -b -P scripts/outfit.py
blender -b -P scripts/bake_coat.py
blender -b -P scripts/export.py
blender -b -P scripts/preview.py -- cf_fit.blend fit --all
blender -b -P scripts/face_shot.py -- cf_hair.blend hair2
```

## Sources and licences

- `source/Base_Male.vrm`, `source/HairSample_Male.vrm` — VRoid Project sample
  models, released as CC0 (licence embedded in each file's VRM metadata).
  Downloaded from https://opengameart.org/content/vroid-studio-cc0-models ; see
  https://vroid.pixiv.help/hc/en-us/articles/4402614652569
- Game rig and fight clips — from this repository (`ultimate-demo/viewer/assets/High.glb`).

## Checking against the sheet

`viewer.html?compare=reference/concept-sheet.webp&view=face` (or `full-body.webp`
with `view=front|three|side|back`) puts the sheet beside the model, drawn with
anime three-tone shading (warm skin, black hair with a shine ring, cool cloth
shadows), ink outlines and the fringe's cast shadow on the face. `clip=` picks
an animation, `toon=0` shows plain shading.

Anime-style shading normals: `export.py` bends the face and hair normals toward
a sphere round the head, so cel shadows fall as clean shapes.


## In the game (Stage 11)

`scripts/export.py` also copies the GLB to `ultimate-demo/viewer/assets/CoatFighter.glb`
and writes its sha256 into `stage9d-manifest.json`, so the game's integrity check accepts it.
Material names are mapped to the game's shading roles there (skin, cloth, trim, hardware).

Pick him on Stage 11 → Character Select. The choice travels as `?fighter=coat`
(game.js → lab.js → viewer.js). In viewer.js he replaces only the player (actor 0); the
rival stays the same. At load the viewer tags his hand and shoe meshes so punches and kicks
register, and copies Naruto's `RasenganEnergySocket` palm track into his clips so Rasengan
charges in his hands.
