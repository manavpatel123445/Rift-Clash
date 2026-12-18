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


RING_Z = CEN.z + RAD.z * 0.62
FACE_C, FACE_R = CEN + Vector((0, -0.022, -0.022)), Vector((RAD.x * 0.92, RAD.y + 0.006, 0.112))


def push_out(p, margin):
    for cen, rad in ((CEN, RAD), (FACE_C, FACE_R)):
        q = p - cen
        k = math.sqrt((q.x / rad.x) ** 2 + (q.y / rad.y) ** 2 + (q.z / rad.z) ** 2)
        lim = 1.0 + margin
        if k < lim:
            p = cen + q * (lim / k)
    return p


def grow(root, flow, length, segs=11, gravity=0.55, curl=0.0, margin=0.05, wander=0.25, flick=0.0):
    path, p = [root], root.copy()
    t = flow.normalized()
    ds = length / segs
    side = (t.cross(root - CEN)).normalized()
    for i in range(segs):
        f = (i + 1) / segs
        t = (t + Vector((0, 0, -1)) * gravity * ds * 9 + side * curl * f * ds * 9
             + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * wander * ds * 4
             + (p - CEN).normalized() * flick * f * f * ds * 9).normalized()       # tips kick outward
        p = push_out(p + t * ds, margin * (1 - 0.4 * f))
        path.append(p.copy())
    return path


verts, faces, uvs = [], [], []
def blade(path, width, thick, sheen=False):
    """Diamond cross-section, tapering to a point; outward ridge faces away from the head.
    UV v runs down the clump; on shiny clumps it is re-timed so the texture's shine band
    (v ~ 0.27) lands where the clump crosses the ring height: an anime 'angel ring'."""
    n0 = len(verts)
    fc = None
    if sheen:
        zs = [p.z for p in path]
        for i in range(len(zs) - 1):
            if zs[i] >= RING_Z > zs[i + 1]:
                fc = (i + (zs[i] - RING_Z) / max(zs[i] - zs[i + 1], 1e-6)) / (len(path) - 1); break
    def vmap(f):
        if fc is None: return 0.5 + 0.499 * f
        g = 0.27 * f / max(fc, 1e-3) if f < fc else 0.27 + 0.73 * (f - fc) / max(1 - fc, 1e-3)
        return 0.499 * min(g, 1.0)
    for i, p in enumerate(path):
        f = i / (len(path) - 1)
        tng = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        out = (p - CEN).normalized()
        side = tng.cross(out).normalized()
        out = side.cross(tng).normalized()
        w = width * (1 - f) ** 0.5 * (0.85 + 0.2 * math.sin(f * math.pi))      # chunky clump, pointed end
        th = thick * (1 - f) ** 0.6
        tv = vmap(f)
        for v, u in zip((p + side * w, p + out * th, p - side * w, p - out * th * 0.5), (0.0, 0.5, 1.0, 0.5)):
            verts.append(v); uvs.append((u, tv))
    for i in range(len(path) - 1):
        a, b = n0 + i * 4, n0 + (i + 1) * 4
        for k in range(4):
            faces.append((a + k, a + (k + 1) % 4, b + (k + 1) % 4, b + k))
    faces.append(tuple(n0 + k for k in (3, 2, 1, 0)))


def jitter(x, s):
    return x + rnd.uniform(-s, s)


def fork(path, width, thick, sheen, at=0.5):
    """a thinner split tip leaving the clump part-way down, diverging to one side"""
    k = int((len(path) - 1) * at); base = path[k]
    d = path[-1] - base
    sd = d.cross(base - CEN).normalized() * rnd.choice((-1, 1))
    blade(grow(base, d.normalized() + sd * rnd.uniform(0.25, 0.5), d.length * rnd.uniform(0.8, 1.05), segs=7,
               gravity=0.6, margin=0.02, wander=0.15), width * 0.5, thick * 0.7, sheen)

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
# the sheet's fringe is a row of chunky pointed locks of uneven length with gaps
# between them: each lock is 3-4 clumps from spread roots that converge to one tip
LOCKS = [(-56, 0.118), (-40, 0.150), (-24, 0.132), (-9, 0.168), (6, 0.140), (21, 0.160), (37, 0.128), (53, 0.112)]
for caz, L0 in LOCKS:
    n_cl = rnd.choice((3, 4))
    for c in range(n_cl):
        off = (c - (n_cl - 1) / 2) * 4.2
        az = caz + off
        root = surf(az * 0.88, jitter(57, 3), 1.01)
        flow = Vector((math.sin(math.radians(caz)) * 0.12 - off * 0.006, -0.75, -0.9))
        L = L0 * (1 - 0.12 * abs(off) / 8) + rnd.uniform(-0.006, 0.006)
        pth = grow(root, flow, L, gravity=0.8, curl=rnd.uniform(-0.12, 0.12), margin=0.026, wander=0.06)
        wd = jitter(0.030, 0.003)
        blade(pth, wd, 0.011, True)
        if rnd.random() < 0.35:
            fork(pth, wd, 0.011, True, rnd.uniform(0.5, 0.7))
for az in (-7, 8):                                 # long locks that fall between the eyes
    blade(grow(surf(az, 60, 1.01), Vector((az * 0.01, -0.8, -0.7)), 0.175, gravity=0.8, margin=0.028), 0.018, 0.008, True)

# 2. top: swept forward/outward from a whorl at the back of the crown, then falling
WHORL = (180, 70)
for i in range(46):
    az = rnd.uniform(-180, 180); el = rnd.uniform(58, 88)
    root = surf(az, el, 1.012)
    away = (root - surf(*WHORL)).normalized()
    nrm = (root - CEN).normalized()
    away = (away - nrm * away.dot(nrm) * 1.15).normalized()      # lie along the scalp, no sideways horns
    pth = grow(root, away, rnd.uniform(0.11, 0.15), gravity=0.85, curl=rnd.uniform(-0.2, 0.2), margin=0.028, wander=0.1)
    wd = jitter(0.042, 0.006)
    blade(pth, wd, 0.013, True)
    if rnd.random() < 0.5:
        fork(pth, wd, 0.013, True, rnd.uniform(0.5, 0.7))
for i in range(8):                                 # thin messy strands lifting off the crown
    az = rnd.uniform(-160, 160); el = rnd.uniform(62, 86)
    root = surf(az, el, 1.02)
    nrm = (root - CEN).normalized()
    fl = (root - surf(*WHORL)).normalized() + nrm * 0.35
    blade(grow(root, fl, rnd.uniform(0.04, 0.065), segs=7, gravity=0.45, curl=rnd.uniform(-0.6, 0.6), margin=0.05, wander=0.3),
          jitter(0.011, 0.003), 0.005, True)
for i in range(0):                                 # (old loose tips, unused) for the messy silhouette
    az = rnd.uniform(-150, 150); el = rnd.uniform(66, 84)
    root = surf(az, el, 1.03)
    flow = (root - surf(*WHORL)).normalized() + Vector((0, 0, 0.35))
    blade(grow(root, flow, rnd.uniform(0.04, 0.055), segs=6, gravity=0.35, curl=rnd.uniform(-0.5, 0.5), margin=0.07, wander=0.35),
          jitter(0.018, 0.003), 0.008)

# 2b. thin strands laid over the top and fringe: the layered look of the sheet
for i in range(60):
    az = rnd.uniform(-180, 180); el = rnd.uniform(50, 88)
    root = surf(az, el, 1.03)
    nrm = (root - CEN).normalized()
    if abs(az) < 65:
        fl = Vector((math.sin(math.radians(az)) * 0.12, -0.75, -0.9))
    else:
        fl = (root - surf(*WHORL)).normalized()
    fl = (fl - nrm * fl.dot(nrm) * 1.1).normalized()
    blade(grow(root, fl, rnd.uniform(0.09, 0.15), segs=10, gravity=0.85, curl=rnd.uniform(-0.3, 0.3), margin=0.034, wander=0.12),
          jitter(0.016, 0.004), 0.006, True)

# 2c. tufts that flick out: above the ears and round the back of the crown (sheet silhouette)
for s_ in (1, -1):
    for i in range(6):
        az = s_ * rnd.uniform(68, 112); el = rnd.uniform(28, 52)
        blade(grow(surf(az, el, 1.03), Vector((s_ * 0.25, -0.15, -1)), rnd.uniform(0.07, 0.10), segs=9, gravity=0.7,
                   curl=s_ * rnd.uniform(-0.2, 0.2), margin=0.03, wander=0.12, flick=rnd.uniform(0.5, 0.9)),
              jitter(0.026, 0.004), 0.009, True)
for i in range(8):
    az = rnd.uniform(140, 220); el = rnd.uniform(35, 68)
    root = surf(az, el, 1.03)
    blade(grow(root, (root - surf(*WHORL)).normalized() + Vector((0, 0, -0.6)), rnd.uniform(0.06, 0.09), segs=9, gravity=0.6,
               curl=rnd.uniform(-0.3, 0.3), margin=0.035, wander=0.15, flick=rnd.uniform(0.4, 0.8)),
          jitter(0.026, 0.004), 0.009, True)

# 3. sides: down and slightly forward, covering the top of the ears
for s_ in (1, -1):
    for i in range(18):
        az = s_ * rnd.uniform(55, 125); el = rnd.uniform(15, 55)
        root = surf(az, el, 1.012)
        flow = Vector((-s_ * 0.06, -0.3 if abs(az) < 95 else 0.05, -1))
        blade(grow(root, flow, rnd.uniform(0.08, 0.105), gravity=1.0, curl=-s_ * rnd.uniform(0.0, 0.2), margin=0.014, wander=0.08),
              jitter(0.038, 0.005), 0.011)

# 4. back and nape: layered, falling straight, ending around the top of the neck
for i in range(40):
    az = rnd.uniform(128, 232); el = rnd.uniform(-10, 55)
    root = surf(az, el, 1.012)
    flow = Vector((-math.sin(math.radians(az)) * 0.1, 0.04, -1))      # tips taper in toward the nape
    taper = 1 - 0.45 * abs(az - 180) / 52
    blade(grow(root, flow, rnd.uniform(0.075, 0.105) * taper, gravity=0.95, curl=rnd.uniform(-0.15, 0.15), margin=0.018, wander=0.08),
          jitter(0.040, 0.006), 0.012)

me = bpy.data.meshes.new("CF_Hair")
me.from_pydata([tuple(v) for v in verts], [], faces)
me.update()
# blades were wound inside-out: make every face point away from its clump's inside
import bmesh
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me); bm.free(); me.update()
_c = np.array(CEN)
_out = sum(1 for p in me.polygons if p.normal.dot(Vector(p.center) - CEN) > 0)
print("HAIR outward faces", _out, "of", len(me.polygons))
for p in me.polygons:
    p.use_smooth = True
uvl = me.uv_layers.new(name="UVMap")
lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", lv)
uvl.data.foreach_set("uv", np.array(uvs, np.float32)[lv].ravel())
hair = bpy.data.objects.new("CF_Hair", me)
bpy.context.scene.collection.objects.link(hair)
mat = bpy.data.materials.new("CF Hair | blue-black")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
# painted hair texture (sRGB values): near-black base, strand lines along each clump,
# dark clump edges, and on the crown/fringe half (v < 0.5) a jagged grey shine band
TW, TH = 256, 512
u = np.linspace(0, 1, TW)[None, :]
vv = (np.arange(TH)[:, None] + 0.5) / TH
f = (vv % 0.5) / 0.5
rs = np.random.RandomState(3)
st = np.zeros((1, TW))
for k in range(16):
    st += rs.uniform(0.3, 1) * np.cos(2 * np.pi * (rs.uniform(4, 14) * u + rs.rand()))
st /= np.abs(st).max()
edge = np.exp(-(u / 0.1) ** 2) + np.exp(-((1 - u) / 0.1) ** 2)
val = 0.15 * (1 + 0.45 * st) * (1 - 0.75 * edge) * (1 - 0.25 * f)
zig = 0.33 + 0.07 * np.abs((u * 4 % 1) - 0.5) * 2 + 0.03 * st
shine = (vv < 0.5) & (f > 0.21 - 0.03 * np.abs((u * 3 % 1) - 0.5) * 2) & (f < zig)
val = np.where(shine, val + 0.24 * (1 - 0.8 * edge) * (0.75 + 0.25 * st), val)
val = np.clip(val, 0, 1)
rgba = np.dstack([val * 0.97, val * 0.97, val * 1.04, np.ones_like(val)])
img = bpy.data.images.new("CF_Hair_tex", TW, TH)
img.pixels.foreach_set(rgba.astype(np.float32).ravel()); img.pack()
tex = mat.node_tree.nodes.new("ShaderNodeTexImage"); tex.image = img
mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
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
