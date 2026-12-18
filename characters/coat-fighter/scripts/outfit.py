"""Step 4: Coat Fighter outfit from the sheet.

- black shirt / trousers / shoes: the VRoid base garments recoloured, tie removed
- black leather belt with a steel buckle
- long light-grey trench coat, fitted from the body's convex cross-sections:
  open front, A-line skirt to mid-calf, lapels, popped collar, set-in sleeves
  with buckled cuff straps, epaulettes, back half-belt, double-breasted buttons
- six coat-tail bone chains (front/side/back, left/right) under the pelvis;
  the skirt is weighted to them so its swing can be baked into every clip
Reads work/cf_hair.blend, writes work/cf_outfit.blend.
"""
import bpy, bmesh, os, sys, math
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_hair.blend"))
rig = bpy.data.objects["CF_Rig"]
body = bpy.data.objects["CF_Body"]
bm_ = body.data
TAU = 2 * math.pi

def mat(name, rgb, rough=0.7, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m
M_COAT = mat("CF Coat | light warm grey", (0.60, 0.585, 0.57), 0.8)
M_COAT_IN = mat("CF Coat lining | grey", (0.42, 0.41, 0.41), 0.8)
M_LEATHER = mat("CF Belt | black leather", (0.018, 0.017, 0.02), 0.45)
M_STEEL = mat("CF Buckle | brushed steel", (0.45, 0.45, 0.47), 0.35, 1.0)
M_BUTTON = mat("CF Button | dark horn", (0.03, 0.028, 0.03), 0.4)

# ---- 0. base garments ---------------------------------------------------------------
def images_of(part):
    for m in bm_.materials:
        if part in m.name:
            for nd in m.node_tree.nodes:
                if nd.type == "TEX_IMAGE" and nd.image:
                    yield nd.image
def blacken(part, lo, hi):
    for img in images_of(part):
        px = np.array(img.pixels[:], np.float32).reshape(-1, 4)
        l = np.clip(px[:, :3] @ np.array([0.299, 0.587, 0.114], np.float32), 0, 1)[:, None]
        px[:, :3] = np.array(lo, np.float32) + (np.array(hi, np.float32) - np.array(lo, np.float32)) * l ** 1.4
        img.pixels.foreach_set(px.ravel()); img.update(); img.pack()
blacken("Tops", (0.012, 0.012, 0.014), (0.09, 0.09, 0.10))       # black shirt
blacken("Bottoms", (0.010, 0.010, 0.012), (0.08, 0.08, 0.085))   # black trousers
blacken("Shoes", (0.008, 0.008, 0.009), (0.16, 0.16, 0.17))      # black leather shoes
tie = [i for i, m in enumerate(bm_.materials) if "Tie" in m.name][0]
bm = bmesh.new(); bm.from_mesh(bm_)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == tie], context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bm.to_mesh(bm_); bm.free()

# ---- 1. body cross-sections (torso + legs only) ----------------------------------------
ARM = ("clavicle", "upper_arm", "forearm", "hand", "thumb", "index", "middle", "ring", "pinky")
gname = {g.index: g.name for g in body.vertex_groups}
co = np.array([v.co for v in bm_.vertices])
body_w = [{gname[g.group]: g.weight for g in v.groups} for v in bm_.vertices]   # snapshot before any edits
dom = []
for v in bm_.vertices:
    g = max(v.groups, key=lambda g: g.weight, default=None)
    dom.append(gname[g.group] if g else "")
is_arm = np.array([d.split(".")[0] in ARM for d in dom])
trunk = co[~is_arm]
is_shoulder = np.array([d.split(".")[0] in ("clavicle", "upper_arm") for d in dom]) & (np.abs(co[:, 0]) < 0.185)
shoulder_pts = co[is_shoulder]
armpts = {s: co[np.array([d.split(".")[0] in ARM[1:] and d.endswith("." + s) for d in dom])] for s in "LR"}

def hull(pts):
    pts = sorted(set(map(tuple, np.round(pts, 5))))
    if len(pts) < 3: return pts
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0: hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]

def radial(poly, c, th):
    """distance from c to convex polygon along direction (sin th, -cos th)"""
    d = np.array([math.sin(th), -math.cos(th)])
    best = 0.0
    for i in range(len(poly)):
        a, b = np.array(poly[i]) - c, np.array(poly[(i + 1) % len(poly)]) - c
        e = b - a
        den = d[0] * (-e[1]) - d[1] * (-e[0])
        if abs(den) < 1e-9: continue
        t = (a[0] * (-e[1]) - a[1] * (-e[0])) / den
        u = (d[0] * a[1] - d[1] * a[0]) / den
        if t > 0 and -1e-6 <= u <= 1 + 1e-6: best = max(best, t)
    return best

Z_TOP, Z_HEM, HIP = 1.452, 0.30, 0.955
ZS = np.linspace(Z_TOP, Z_HEM, 58)
NA = 96
slices = []
for z in ZS:
    band = trunk[np.abs(trunk[:, 2] - min(z, 1.45)) < 0.018]
    if z > 1.31:                              # structured shoulders: include the shoulder caps
        cap = shoulder_pts[np.abs(shoulder_pts[:, 2] - min(z, 1.45)) < 0.018]
        band = np.vstack([band, cap]) if len(cap) else band
    if z < HIP - 0.05:                       # below the hips: hull of the hip slice, carried down
        band = trunk[np.abs(trunk[:, 2] - (HIP - 0.04)) < 0.03]
    poly = hull(band[:, :2])
    c = np.array([0.0, (min(p[1] for p in poly) + max(p[1] for p in poly)) / 2])
    slices.append((poly, c))

def ease(z):
    return np.interp(z, [Z_HEM, 0.8, HIP, 1.1, 1.3, Z_TOP], [0.030, 0.028, 0.026, 0.026, 0.020, 0.010])
def gap_x(z):    # half-width of the open front
    return np.interp(z, [Z_HEM, 0.6, 1.05, 1.2, 1.38, Z_TOP], [0.105, 0.085, 0.060, 0.070, 0.068, 0.050])
FLARE = 0.16      # metres of extra radius per metre below the hips (A-line)

th = np.linspace(0, TAU, NA, endpoint=False)
RS = []
prev_r = None
for k, (z, (poly, c)) in enumerate(zip(ZS, slices)):
    r = np.array([radial(poly, c, t) for t in th]) + ease(z)
    if z < HIP:
        r = r + FLARE * (HIP - z) * (1 - 0.35 * np.cos(th) ** 2)
    if prev_r is not None and z < HIP:
        r = np.maximum(r, prev_r)          # never narrower than the ring above
    prev_r = r
    RS.append(r)
RS = np.array(RS)
# smooth away the body's wrinkles: round the ring (circular) and down the coat (vertical)
for _ in range(3):
    RS = (np.roll(RS, 1, 1) + 2 * RS + np.roll(RS, -1, 1)) / 4
    RS[1:-1] = (RS[:-2] + 2 * RS[1:-1] + RS[2:]) / 4
# soft vertical folds in the skirt, deepening toward the hem
for k, z in enumerate(ZS):
    if z < HIP:
        amp = 0.013 * ((HIP - z) / (HIP - Z_HEM)) ** 0.8
        RS[k] += amp * (np.sin(7 * th + 0.6) + 0.45 * np.sin(12 * th + 2.1)) * (0.4 + 0.6 * np.abs(np.sin(th / 2)))

grid = []        # rings of (x, y, z), front panels from left edge round the back to right edge
for k, (z, (poly, c)) in enumerate(zip(ZS, slices)):
    rr = np.concatenate([RS[k], RS[k][:1]])
    R = lambda t: np.interp(t % TAU, np.append(th, TAU), rr)
    a0 = math.asin(min(0.95, gap_x(z) / max(R(0.0), 0.05)))
    ts = np.linspace(a0, TAU - a0, 81)
    grid.append([(c[0] + R(t) * math.sin(t), c[1] - R(t) * math.cos(t), z) for t in ts])

def grid_mesh(name, rows, closed_u=False):
    me = bpy.data.meshes.new(name)
    vs = [v for row in rows for v in row]
    nu = len(rows[0])
    fs = []
    for i in range(len(rows) - 1):
        for j in range(nu - (0 if closed_u else 1)):
            j2 = (j + 1) % nu
            fs.append((i * nu + j, i * nu + j2, (i + 1) * nu + j2, (i + 1) * nu + j))
    me.from_pydata(vs, [], fs); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    return ob

parts = []
coat = grid_mesh("CF_Coat", grid); parts.append(coat)

# lapels: a layer folded back over each front edge, widest at the chest, notched near the collar
lap_rows = []
for s in (1, -1):
    rows = []
    for z in np.linspace(1.43, 1.12, 14):
        k = int(np.argmin(np.abs(ZS - z)))
        row = grid[k] if s == 1 else grid[k][::-1]
        w = np.interp(z, [1.12, 1.24, 1.34, 1.37, 1.39, 1.43], [0, 7, 10, 6, 8, 7])
        pts = row[: int(w) + 2]
        e = Vector(row[0])
        strip = []
        for i in range(8):
            p = Vector(pts[min(int(i / 7 * (len(pts) - 1)), len(pts) - 1)])
            n = Vector((p.x, p.y - slices[k][1][1], 0)).normalized()
            strip.append(tuple(p + n * 0.008))
        rows.append(strip)
    lap_rows.append(rows)
for i, rows in enumerate(lap_rows):
    parts.append(grid_mesh(f"CF_Lapel_{'LR'[i]}", rows))

# popped collar: stands up round the back and sides of the neck, flaring out
neck = trunk[np.abs(trunk[:, 2] - 1.44) < 0.015]
nc = np.array([0.0, neck[:, 1].mean() + 0.008])
nrad = np.percentile(np.hypot(neck[:, 0] - nc[0], neck[:, 1] - nc[1]), 95)
crow = []
for h, flare in ((-0.03, 0.032), (0.03, 0.036), (0.072, 0.052)):
    row = []
    for t in np.linspace(math.radians(58), math.radians(302), 41):
        r = nrad + flare
        row.append((nc[0] + r * math.sin(t), nc[1] - r * math.cos(t) + 0.004 * h / 0.1, 1.405 + h))
    crow.append(row)
parts.append(grid_mesh("CF_Collar", crow))

# sleeves along each arm chain
eb = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
for s in "LR":
    sh, el, wr = eb[f"upper_arm.{s}"][0], eb[f"forearm.{s}"][0], eb[f"hand.{s}"][0]
    inward = Vector((-1 if s == "L" else 1, 0, 0))
    p0 = sh - inward * 0.010 + Vector((0, 0, -0.014))
    p3 = wr + (wr - el).normalized() * 0.012
    path = [p0.lerp(el, t) for t in np.linspace(0, 1, 10)] + [el.lerp(p3, t) for t in np.linspace(0, 1, 11)[1:]]
    ap = armpts[s]
    rows, centres = [], []
    for i, p in enumerate(path):
        tng = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        ref = Vector((0, 1, 0)) if abs(tng.y) < 0.9 else Vector((1, 0, 0))
        nx = tng.cross(ref).normalized(); ny = tng.cross(nx).normalized()
        T = np.array(tng)
        rel = ap - np.array(p)
        near = rel[np.abs(rel @ T) < 0.025]
        f = i / (len(path) - 1)
        if len(near) > 8:
            perp = near - np.outer(near @ T, T)
            off = perp.mean(axis=0) * float(np.clip(f / 0.2, 0, 1))      # ease onto the arm centre, not the bone
            rad = np.percentile(np.linalg.norm(perp - off, axis=1), 92)
        else:
            off, rad = np.zeros(3), 0.042
        cen = Vector(np.array(p) + off)
        rad = min(rad + 0.012, np.interp(f, [0, 0.45, 1], [0.058, 0.055, 0.050]))
        rad = max(rad, 0.045 if f > 0.85 else 0.0) + (0.007 if f > 0.9 else 0.0) + 0.005 * max(0.0, 1 - f / 0.15)
        centres.append(cen)
        rows.append([tuple(cen + (nx * math.cos(a) + ny * math.sin(a)) * rad) for a in np.linspace(0, TAU, 20, endpoint=False)])
    # keep the ring centres smooth along the sleeve
    path = centres
    sl = grid_mesh(f"CF_Sleeve_{s}", rows, closed_u=True); parts.append(sl)
    # buckled cuff strap
    cuff = [[tuple(Vector(path[-3]).lerp(Vector(path[-1]), 0.15) + (Vector(rows[-3][j]) - Vector(path[-3])) * 1.12 + Vector((0, 0, dz)))
             for j in range(20)] for dz in (0.0, -0.022)]
    strap = grid_mesh(f"CF_CuffStrap_{s}", cuff, closed_u=True); strap.data.materials.append(M_COAT); parts.append(strap)
    bpy.ops.mesh.primitive_cube_add(size=1, location=Vector(cuff[0][5]) + Vector((0, 0, -0.011)))
    bk = bpy.context.object; bk.name = f"CF_CuffBuckle_{s}"; bk.scale = (0.006, 0.02, 0.016)
    bk.data.materials.append(M_STEEL); parts.append(bk)
    # epaulette from the collar to the shoulder point
    a, b = Vector((0.07 * (1 if s == "L" else -1), nc[1] + 0.01, 1.448)), sh + Vector((0, 0, 0.040)) + inward * 0.018
    bpy.ops.mesh.primitive_cube_add(size=1, location=(a + b) / 2)
    ep = bpy.context.object; ep.name = f"CF_Epaulette_{s}"
    ep.scale = ((b - a).length / 2 + 0.008, 0.022, 0.005)
    ep.rotation_euler = (0, math.atan2(a.z - b.z, abs(b.x - a.x)) * (1 if s == "L" else -1), 0)
    ep.data.materials.append(M_COAT); parts.append(ep)

# back yoke: a second layer over the shoulder blades, pointed at the centre back
def ring_at(z, i):
    k = int(np.clip(np.searchsorted(-ZS, -z), 1, len(ZS) - 1))
    g = (ZS[k - 1] - z) / (ZS[k - 1] - ZS[k])
    return Vector(grid[k - 1][i]).lerp(Vector(grid[k][i]), g), k
yoke = []
for v in np.linspace(0, 1, 7):
    row = []
    for i in range(20, 61):
        u = (i - 20) / 40
        zb = 1.30 - 0.035 * (1 - abs(u - 0.5) * 2)
        z = 1.445 + (zb - 1.445) * v
        p, k = ring_at(z, i)
        n = Vector((p.x, p.y - slices[k][1][1], 0)).normalized()
        row.append(tuple(p + n * 0.007))
    yoke.append(row)
parts.append(grid_mesh("CF_Yoke", yoke))

# buttons (double-breasted) and the back half-belt with buckles
def ring_point(z, t):
    k = int(np.argmin(np.abs(ZS - z))); row = grid[k]
    return Vector(row[int(t * (len(row) - 1))])
for z in (1.14, 1.04, 0.94):
    for t in (0.035, 0.12, 0.88, 0.965):
        p = ring_point(z, t)
        n = Vector((p.x, p.y - slices[int(np.argmin(np.abs(ZS - z)))][1][1], 0)).normalized()
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.011, depth=0.006, location=p + n * 0.004)
        bt = bpy.context.object; bt.name = "CF_Button"
        bt.rotation_euler = Vector((0, 0, -1)).rotation_difference(n).to_euler()
        bt.rotation_euler = n.to_track_quat("Z", "Y").to_euler()
        bt.data.materials.append(M_BUTTON); parts.append(bt)
belt_rows = []
for dz in (0.026, -0.026):
    z = 1.05 + dz; k = int(np.argmin(np.abs(ZS - 1.05))); row = grid[k]
    belt_rows.append([tuple(Vector(p) + Vector((p[0], p[1] - slices[k][1][1], 0)).normalized() * 0.011 + Vector((0, 0, dz)))
                      for p in row[25:57]])
hb = grid_mesh("CF_BackBelt", belt_rows); hb.data.materials.append(M_COAT); parts.append(hb)
for t in (0.3, 0.7):
    p = Vector(belt_rows[0][int(t * 31)]).lerp(Vector(belt_rows[1][int(t * 31)]), 0.5)
    bpy.ops.mesh.primitive_cube_add(size=1, location=p + Vector((0, 0.006, 0)))
    bk = bpy.context.object; bk.name = "CF_BeltBuckle"; bk.scale = (0.03, 0.006, 0.044)
    bk.data.materials.append(M_STEEL); parts.append(bk)

# trouser belt with a front buckle
k = int(np.argmin(np.abs(ZS - 1.0)))
poly, c = slices[k]
tb = []
for dz in (0.018, -0.018):
    tb.append([(c[0] + (radial(poly, c, t) + 0.004) * math.sin(t), c[1] - (radial(poly, c, t) + 0.004) * math.cos(t), 0.995 + dz)
               for t in np.linspace(0, TAU, 64, endpoint=False)])
tbelt = grid_mesh("CF_TrouserBelt", tb, closed_u=True); tbelt.data.materials.append(M_LEATHER); parts.append(tbelt)
fp = Vector(tb[0][0]).lerp(Vector(tb[1][0]), 0.5)
bpy.ops.mesh.primitive_cube_add(size=1, location=fp + Vector((0, -0.006, 0)))
bk = bpy.context.object; bk.name = "CF_TrouserBuckle"; bk.scale = (0.05, 0.008, 0.04)
bk.data.materials.append(M_STEEL); parts.append(bk)

# ---- 1b. delete body geometry the coat sleeves always hide (arm skin, short shirt sleeves) ----
HIDDEN = ("upper_arm", "forearm")
hide = set(i for i, d in enumerate(dom) if d.split(".")[0] in HIDDEN)
bm = bmesh.new(); bm.from_mesh(bm_); bm.verts.ensure_lookup_table()
kill = [f for f in bm.faces if all(v.index in hide for v in f.verts)
        and min(v.co.z for v in f.verts) > (eb["hand.L"][0].z + 0.03)]
bmesh.ops.delete(bm, geom=kill, context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bm.to_mesh(bm_); bm.free()
print("hidden faces removed:", len(kill))

# ---- 2. thickness + materials ------------------------------------------------------------
for ob in parts:
    if ob.name.startswith(("CF_Coat", "CF_Sleeve", "CF_Lapel", "CF_Collar", "CF_Yoke")):
        ob.data.materials.append(M_COAT); ob.data.materials.append(M_COAT_IN)
        sd = ob.modifiers.new("Solidify", "SOLIDIFY"); sd.thickness = 0.0055; sd.offset = -1
        sd.use_rim = True; sd.material_offset = 1; sd.material_offset_rim = 0
    if ob.name.startswith(("CF_CuffStrap", "CF_BackBelt", "CF_TrouserBelt")):
        sd = ob.modifiers.new("Solidify", "SOLIDIFY"); sd.thickness = 0.004; sd.offset = 1
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        with bpy.context.temp_override(object=ob):
            bpy.ops.object.modifier_apply(modifier=m.name)

# ---- 3. coat-tail bones ----------------------------------------------------------------------
TAILS = {"front": 0.30, "fside": 0.85, "side": 1.45, "bside": 2.0, "back": 2.6}     # angle from the front (radians), mirrored
C.set_mode(rig, "EDIT")
ebs = rig.data.edit_bones
inv = rig.matrix_world.inverted()
chain_angles = {}
for s, sg in (("L", 1), ("R", -1)):
    for nm, ang in TAILS.items():
        th = ang if sg == 1 else TAU - ang
        pts = []
        for z in (HIP + 0.005, 0.74, 0.52, Z_HEM):
            k = int(np.argmin(np.abs(ZS - z))); poly, c = slices[k]
            r = radial(poly, c, th) + ease(z) + (FLARE * (HIP - z) if z < HIP else 0) - 0.01
            pts.append(Vector((c[0] + r * math.sin(th), c[1] - r * math.cos(th), z)))
        parent = ebs["pelvis"]
        for i in range(3):
            b = ebs.new(f"coat_{nm}.0{i + 1}.{s}")
            b.head, b.tail = inv @ pts[i], inv @ pts[i + 1]
            b.roll = 0; b.parent = parent; b.use_connect = i > 0
            b.use_deform = True
            parent = b
        chain_angles[(nm, s)] = th
C.set_mode(rig, "OBJECT")

# ---- 4. skin weights -------------------------------------------------------------------------
def transfer(dst, src_mask):
    """copy weights from the nearest body vertices (restricted by mask)"""
    src_co = co[src_mask]
    src_w = []
    names = [g.name for g in body.vertex_groups]
    for vi in np.nonzero(src_mask)[0]:
        src_w.append(body_w[int(vi)])
    from mathutils.kdtree import KDTree
    kd = KDTree(len(src_co))
    for i, p in enumerate(src_co): kd.insert(p, i)
    kd.balance()
    out = []
    for v in dst.data.vertices:
        hits = kd.find_n(dst.matrix_world @ v.co, 6)
        acc = {}
        tot = 0.0
        for _, idx, d in hits:
            w = 1.0 / (d + 1e-3); tot += w
            for g, gw in src_w[idx].items(): acc[g] = acc.get(g, 0) + gw * w
        out.append({g: x / tot for g, x in acc.items() if x / tot > 0.01})
    return out

def apply_weights(ob, weights):
    for vi, ws in enumerate(weights):
        s = sum(ws.values()) or 1.0
        for g, w in ws.items():
            vg = ob.vertex_groups.get(g) or ob.vertex_groups.new(name=g)
            vg.add([vi], w / s, "REPLACE")

def tail_weights(p):
    """skirt: blend pelvis -> two nearest tail chains by angle, down the chain by height"""
    x, y, z = p
    th = math.atan2(x, -y) % TAU
    angs = sorted(chain_angles.items(), key=lambda kv: kv[1])
    for i in range(len(angs)):
        (n0, a0), (n1, a1) = angs[i], angs[(i + 1) % len(angs)]
        span = (a1 - a0) % TAU
        if (th - a0) % TAU <= span:
            f = ((th - a0) % TAU) / span; break
    # the open front edges belong to the front chains on their own side
    zz = np.interp(z, [Z_HEM, 0.52, 0.74, HIP], [3.0, 2.0, 1.0, 0.0])
    seg = min(int(zz), 2); g = zz - seg
    def chain(n, w):
        out = {}
        nm, s = n
        out[f"coat_{nm}.0{seg + 1}.{s}"] = w * (1 - 0.5 * g) if seg < 2 else w
        if seg < 2: out[f"coat_{nm}.0{seg + 2}.{s}"] = w * 0.5 * g
        return out
    ws = {}
    for n, w in ((n0, 1 - f), (n1, f)):
        if n[1] != ("L" if x > 0 else "R") and abs(x) > 0.04 and n[0] != "back":
            w *= 0.2
        for k_, v in chain(n, w).items(): ws[k_] = ws.get(k_, 0) + v
    fade = np.interp(z, [HIP - 0.12, HIP + 0.02], [0.0, 1.0])
    ws = {k_: v * (1 - fade) for k_, v in ws.items()}
    ws["pelvis"] = ws.get("pelvis", 0) + fade
    return ws

trunk_mask = ~is_arm
for ob in parts:
    ob.parent = rig
    ob.matrix_parent_inverse = rig.matrix_world.inverted()
    if ob.name.startswith("CF_Sleeve") or ob.name.startswith(("CF_Cuff")):
        s = ob.name[-1]
        mask = np.array([d.split(".")[0] in ARM and d.endswith("." + s) for d in dom])
        apply_weights(ob, transfer(ob, mask))
    else:
        w = transfer(ob, trunk_mask)
        for i, v in enumerate(ob.data.vertices):
            p = ob.matrix_world @ v.co
            if p.z < HIP + 0.02 and ob.name.startswith(("CF_Coat", "CF_Button")):
                body_part = {k_: x for k_, x in w[i].items() if k_ in ("pelvis", "spine.001")}
                fade = np.interp(p.z, [HIP - 0.12, HIP + 0.02], [0.0, 1.0])
                tw = tail_weights(p)
                w[i] = {k_: x for k_, x in tw.items()}
        apply_weights(ob, w)
    ob.modifiers.new("Armature", "ARMATURE").object = rig

# merge the coat pieces into one object (one draw call in game)
belt = [o for o in parts if o.name.startswith(("CF_TrouserBelt", "CF_TrouserBuckle"))]
coat_pieces = [o for o in parts if o.name.startswith(("CF_Coat", "CF_Sleeve", "CF_Lapel", "CF_Collar", "CF_Yoke", "CF_Cuff",
                                                         "CF_Epaulette", "CF_BackBelt", "CF_BeltBuckle", "CF_Button"))]
bpy.ops.object.select_all(action="DESELECT")
for o in coat_pieces: o.select_set(True)
bpy.context.view_layer.objects.active = coat
bpy.ops.object.join()
coat.name = "CF_Coat"
bpy.ops.object.select_all(action="DESELECT")
for o in belt: o.select_set(True)
bpy.context.view_layer.objects.active = tbelt
bpy.ops.object.join()
tbelt.name = "CF_Belt"

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_outfit.blend"))
print("OUTFIT OK coat verts", len(coat.data.vertices), "bones", len(rig.data.bones))
