# Coat Fighter

Original Rift Clash character: black messy hair, tired grey eyes, long light-grey
trench coat, black shirt, trousers and shoes. Concept: `reference/`.

## Method A — VRoid base, reshaped and refitted to the game rig

1. `scripts/fit_base.py` – takes the CC0 VRoid male base, builds a Coat Fighter
   skeleton from the Rift Clash game rig (same 66 bone names, hierarchy and bone
   orientations, so the game's 59 fight clips play on it) stretched to the base's
   taller adult proportions, poses the base onto it and moves the skin weights over.
   Output: `work/cf_fit.blend` (not committed; rebuild it with the script).
2. `scripts/preview.py <file.blend> <tag> [--all]` – review renders in `renders/`.

Run with Blender 5.x (`CF_TMP` = a scratch folder for unpacked files):

```sh
export CF_TMP=/tmp/cf; mkdir -p $CF_TMP
blender -b --factory-startup -P scripts/fit_base.py
blender -b -P scripts/preview.py -- cf_fit.blend fit --all
```

## Sources and licences

- `source/Base_Male.vrm`, `source/HairSample_Male.vrm` — VRoid Project sample
  models, released as CC0 (licence embedded in each file's VRM metadata).
  Downloaded from https://opengameart.org/content/vroid-studio-cc0-models ; see
  https://vroid.pixiv.help/hc/en-us/articles/4402614652569
- Game rig and fight clips — from this repository (`ultimate-demo/viewer/assets/High.glb`).
