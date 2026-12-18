"""Step 2: reshape the VRoid face toward the Coat Fighter sheet.

- names the 54 face shape keys after their VRoid morphs
- slimmer, slightly longer adult lower face
- tired half-lidded eyes, low calm brows baked into the neutral face
  (every expression shape key still reaches the same final pose)
- grey irises, black brows/hair, pale neutral skin
Reads work/cf_fit.blend, writes work/cf_face.blend.
"""
import bpy, os, sys, json, struct
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

TUNE = {"lid": 0.47, "eye_angry": 0.18, "brow_angry": 0.22, "mouth_down": 0.12, "jaw_narrow": 0.12, "chin_drop": 0.014}
bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_fit.blend"))
face = bpy.data.objects["CF_Face"]
me = face.data
keys = me.shape_keys.key_blocks

# ---- names --------------------------------------------------------------------
raw = open(os.path.join(C.ROOT, "source", "Base_Male.vrm"), "rb").read()
j = json.loads(raw[20:20 + struct.unpack("<I", raw[12:16])[0]])
m0 = j["meshes"][0]; names = (m0.get("extras") or m0["primitives"][0]["extras"])["targetNames"]
for i, n in enumerate(names):
    kb = keys.get(f"target_{i}")
    if kb:
        kb.name = n.split("Fcl_", 1)[1]          # e.g. EYE_Close, MTH_A, ALL_Joy

n = len(me.vertices)
def get(kb):
    a = np.empty(n * 3, dtype=np.float32); kb.data.foreach_get("co", a); return a.reshape(n, 3)
def put(kb, a):
    kb.data.foreach_set("co", a.astype(np.float32).ravel())

basis = get(keys["Basis"])
delta = lambda name: get(keys[name]) - basis

# ---- 1. bake the resting expression -----------------------------------------------
# half-lidded, sharper almond eyes (a touch of EYE_Angry), low calm brows, flat mouth
parts = {"EYE_Close": TUNE["lid"], "EYE_Angry": TUNE["eye_angry"], "BRW_Angry": TUNE["brow_angry"], "MTH_Down": TUNE["mouth_down"]}
D = {k: delta(k) for k in parts}
def rest_without(*skip):
    return sum((w * D[k] for k, w in parts.items() if k not in skip), np.zeros_like(basis))
eye_closers = {"EYE_Close", "EYE_Close_L", "EYE_Close_R"}
abs_keys = {kb.name: get(kb) for kb in keys}
for kb in keys:
    if kb.name in eye_closers:      # keep the fully closed pose exactly where it was
        put(kb, abs_keys[kb.name] + rest_without("EYE_Close", "EYE_Angry"))
    elif kb.name.startswith("BRW_"):
        put(kb, abs_keys[kb.name] + rest_without("BRW_Angry"))
    elif kb.name == "EYE_Angry":
        put(kb, abs_keys[kb.name] + rest_without("EYE_Angry"))
    else:
        put(kb, abs_keys[kb.name] + rest_without())

# ---- 2. adult lower face: slimmer jaw and cheeks, slightly longer chin ----------------
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
def reshape(a):
    a = a.copy()
    w = smooth(1.600, 1.545, a[:, 2]) * smooth(-0.015, -0.060, a[:, 1])
    a[:, 0] *= 1 - TUNE["jaw_narrow"] * w
    a[:, 2] -= TUNE["chin_drop"] * w * smooth(-0.04, -0.10, a[:, 1])
    return a
for kb in keys:
    put(kb, reshape(get(kb)))
me.update()

# ---- 3. colours ------------------------------------------------------------------
def img_of(mat_part):
    for m in bpy.data.materials:
        if mat_part in m.name and m.use_nodes:
            for nd in m.node_tree.nodes:
                if nd.type == "TEX_IMAGE" and nd.image:
                    return nd.image
def recolor(img, fn):
    px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)
    px[:, :3] = fn(px[:, :3])
    img.pixels.foreach_set(px.ravel()); img.update(); img.pack()
lum = lambda c: (c @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[:, None]
def ramp(dark, light, gamma=1.0):
    d, l = np.array(dark, np.float32), np.array(light, np.float32)
    return lambda c: d + (l - d) * np.clip(lum(c), 0, 1) ** gamma

def iris(c):                                                                           # mid-grey iris, dark rim + pupil
    l = lum(c); ref = max(float(np.percentile(l[l < 0.9], 97)), 1e-3) if (l < 0.9).any() else 1.0
    t = np.clip(l / ref, 0, 1) ** 0.7
    return np.array((0.05, 0.05, 0.06), np.float32) + (np.array((0.62, 0.62, 0.66), np.float32) - 0.05) * t
recolor(img_of("EyeIris"), iris)
for part in ("EyeHighlight", "EyeExtra"):                                              # no orange glints
    recolor(img_of(part), lambda c: np.repeat(lum(c), 3, axis=1))
recolor(img_of("FaceBrow"), ramp((0.025, 0.022, 0.028), (0.10, 0.09, 0.10)))           # black brows
recolor(img_of("HairBack"), ramp((0.018, 0.017, 0.022), (0.16, 0.16, 0.19), 1.6))      # black hair cap
def skin(c):                       # pale neutral skin; halve the saturation so the pink under-eye blush goes
    c = lum(c) + 0.45 * (c - lum(c))
    return np.clip(c * np.array([1.04, 1.0, 0.99], np.float32) + np.array([0.04, 0.03, 0.03], np.float32), 0, 1)
for part in ("Face_00_SKIN", "Body_00_SKIN"):
    recolor(img_of(part), skin)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_face.blend"))
print("FACE OK", TUNE)
