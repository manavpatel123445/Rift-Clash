"""Step 3: messy black hair from the sheet, as ~130 tapered clumps.

Each clump is a closed, diamond-section blade grown from a root on the scalp,
draped over a head-shaped collision ellipsoid, bent by gravity and a per-region
flow (long fringe over the eyes, swept sides over the ears, layered nape, a few
loose crown tufts). Weighted 100% to the head bone. Reads work/cf_face.blend,
writes work/cf_hair.blend.
"""
import bpy, os, sys, math, random
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_face.blend"))
rig = bpy.data.objects["CF_Rig"]
rnd = random.Random(7)

# head collision ellipsoid from the scalp cap + face skin
body = bpy.data.objects["CF_Body"]
cap_i = [i for i, m in enumerate(body.data.materials) if "HairBack" in m.name][0]
pts = [body.data.vertices[v].co for p in body.data.polygons if p.material_index == cap_i for v in p.vertices]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
CEN = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2 - 0.004, hi.z - 0.118))
RAD = Vector(((hi.x - lo.x) / 2 + 0.006, (hi.y - lo.y) / 2 + 0.010, 0.125))


def surf(az, el, lift=1.0):
    """Point on the ellipsoid; az 0 = face front (-Y), + toward character left (+X)."""
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    return CEN + Vector((d.x * RAD.x, d.y * RAD.y, d.z * RAD.z)) * lift


FACE_C, FACE_R = CEN + Vector((0, -0.022, -0.022)), Vector((RAD.x * 0.92, RAD.y + 0.006, 0.112))


def push_out(p, margin):
    for cen, rad in ((CEN, RAD), (FACE_C, FACE_R)):
        q = p - cen
        k = math.sqrt((q.x / rad.x) ** 2 + (q.y / rad.y) ** 2 + (q.z / rad.z) ** 2)
        lim = 1.0 + margin
        if k < lim:
            p = cen + q * (lim / k)
    return p


def grow(root, flow, length, segs=11, gravity=0.55, curl=0.0, margin=0.05, wander=0.25):
    path, p = [root], root.copy()
    t = flow.normalized()
    ds = length / segs
    side = (t.cross(root - CEN)).normalized()
    for i in range(segs):
        f = (i + 1) / segs
        t = (t + Vector((0, 0, -1)) * gravity * ds * 9 + side * curl * f * ds * 9
             + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * wander * ds * 4).normalized()
        p = push_out(p + t * ds, margin * (1 - 0.4 * f))
        path.append(p.copy())
    return path


verts, faces = [], []
def blade(path, width, thick):
    """Diamond cross-section, tapering to a point; outward ridge faces away from the head."""
    n0 = len(verts)
    for i, p in enumerate(path):
        f = i / (len(path) - 1)
        tng = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        out = (p - CEN).normalized()
        side = tng.cross(out).normalized()
        out = side.cross(tng).normalized()
        w = width * (1 - f) ** 0.75 * (0.85 + 0.15 * math.sin(f * math.pi))
        th = thick * (1 - f) ** 0.6
        for v in (p + side * w, p + out * th, p - side * w, p - out * th * 0.5):
            verts.append(v)
    for i in range(len(path) - 1):
        a, b = n0 + i * 4, n0 + (i + 1) * 4
        for k in range(4):
            faces.append((a + k, a + (k + 1) % 4, b + (k + 1) % 4, b + k))
    faces.append(tuple(n0 + k for k in (3, 2, 1, 0)))


def jitter(x, s):
    return x + rnd.uniform(-s, s)

# 0. inner volume layer: broad, short clumps that hug the scalp (no see-through gaps)
for i in range(70):
    az = rnd.uniform(-180, 180); el = rnd.uniform(-5, 85)
    if abs(az) < 60 and el < 40:
        continue                                   # leave the face open
    root = surf(az, el, 1.0)
    flow = Vector((math.sin(math.radians(az)) * 0.3, 0.1 if abs(az) > 100 else -0.45, -1))
    blade(grow(root, flow, rnd.uniform(0.07, 0.1), segs=8, gravity=0.6, margin=0.018, wander=0.1),
          jitter(0.046, 0.006), 0.012)

# 1. fringe: forward then down over the forehead, tips at / just below the brows
for i in range(28):
    az = -60 + 120 * (i + rnd.random() * 0.6) / 28
    root = surf(az * 0.85, jitter(56, 5), 1.01)
    flow = Vector((math.sin(math.radians(az)) * 0.45, -0.85, -0.7))
    L = 0.125 + 0.03 * math.cos(math.radians(az * 1.4)) + rnd.uniform(-0.012, 0.018)
    blade(grow(root, flow, L, gravity=0.75, curl=rnd.uniform(-0.25, 0.25), margin=0.03, wander=0.18),
          jitter(0.028, 0.004), 0.010)
for az in (-7, 8):                                 # long locks that fall between the eyes
    blade(grow(surf(az, 60, 1.01), Vector((az * 0.01, -0.8, -0.7)), 0.175, gravity=0.8, margin=0.028), 0.018, 0.008)

# 2. top: swept forward/outward from a whorl at the back of the crown, then falling
WHORL = (180, 70)
for i in range(46):
    az = rnd.uniform(-180, 180); el = rnd.uniform(58, 88)
    root = surf(az, el, 1.012)
    away = (root - surf(*WHORL)).normalized()
    blade(grow(root, away, rnd.uniform(0.10, 0.15), gravity=0.7, curl=rnd.uniform(-0.3, 0.3), margin=0.04, wander=0.2),
          jitter(0.034, 0.006), 0.012)
for i in range(7):                                 # a few loose tips for the messy silhouette
    az = rnd.uniform(-150, 150); el = rnd.uniform(66, 84)
    root = surf(az, el, 1.03)
    flow = (root - surf(*WHORL)).normalized() + Vector((0, 0, 0.35))
    blade(grow(root, flow, rnd.uniform(0.04, 0.055), segs=6, gravity=0.35, curl=rnd.uniform(-0.5, 0.5), margin=0.07, wander=0.35),
          jitter(0.018, 0.003), 0.008)

# 3. sides: down and slightly forward, covering the top of the ears
for s_ in (1, -1):
    for i in range(18):
        az = s_ * rnd.uniform(55, 125); el = rnd.uniform(15, 55)
        root = surf(az, el, 1.012)
        flow = Vector((s_ * 0.12, -0.3 if abs(az) < 95 else 0.05, -1))
        blade(grow(root, flow, rnd.uniform(0.10, 0.14), gravity=0.75, curl=s_ * rnd.uniform(-0.15, 0.3), margin=0.035, wander=0.18),
              jitter(0.032, 0.005), 0.011)

# 4. back and nape: layered, falling straight, ending around the top of the neck
for i in range(40):
    az = rnd.uniform(122, 238); el = rnd.uniform(-10, 55)
    root = surf(az, el, 1.012)
    flow = Vector((math.sin(math.radians(az)) * 0.12, 0.04, -1))
    blade(grow(root, flow, rnd.uniform(0.09, 0.13), gravity=0.8, curl=rnd.uniform(-0.25, 0.25), margin=0.03, wander=0.15),
          jitter(0.036, 0.006), 0.012)

me = bpy.data.meshes.new("CF_Hair")
me.from_pydata([tuple(v) for v in verts], [], faces)
me.update()
for p in me.polygons:
    p.use_smooth = True
hair = bpy.data.objects.new("CF_Hair", me)
bpy.context.scene.collection.objects.link(hair)
mat = bpy.data.materials.new("CF Hair | blue-black")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.012, 0.012, 0.016, 1)
bsdf.inputs["Roughness"].default_value = 0.62
if "Specular IOR Level" in bsdf.inputs:
    bsdf.inputs["Specular IOR Level"].default_value = 0.25
me.materials.append(mat)
vg = hair.vertex_groups.new(name="head")
vg.add(list(range(len(verts))), 1.0, "REPLACE")
hair.parent = rig
hair.modifiers.new("Armature", "ARMATURE").object = rig
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_hair.blend"))
print("HAIR OK", len(verts), "verts", len(faces), "faces", "centre", tuple(round(x, 3) for x in CEN), "radii", tuple(round(x, 3) for x in RAD))
