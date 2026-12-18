"""Step 5: bake coat-tail swing into every fight clip.

For each action, the six coat-tail chains (3 bones each) are simulated as
damped particle chains hanging from the pelvis: gravity + inertia, a spring
back toward the coat's A-line rest shape, fixed segment lengths, and collision
against capsules around both thighs and shins (so kicks flare the coat instead
of passing through it). The result is written as quaternion keys on the tail
bones, the same way the game's headband tails are keyed.
Reads work/cf_outfit.blend, writes work/cf_baked.blend.
"""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_outfit.blend"))
rig = bpy.data.objects["CF_Rig"]
sc = bpy.context.scene
FPS = sc.render.fps / sc.render.fps_base
SUB = 8
GRAV = Vector((0, 0, -9.81))
CHAINS = sorted({b.name.rsplit(".", 2)[0] + "." + b.name[-1] for b in rig.data.bones if b.name.startswith("coat_")})
CHAINS = [(c.split(".")[0], c[-1]) for c in CHAINS]          # ("coat_front", "L") ...
LEGS = [("thigh.L", "shin.L", 0.092), ("shin.L", "foot.L", 0.062), ("thigh.R", "shin.R", 0.092), ("shin.R", "foot.R", 0.062)]
COAT_CLEAR = 0.05

rest = {b.name: b.matrix_local.copy() for b in rig.data.bones}
for b in rig.pose.bones:
    if b.name.startswith("coat_"):
        b.rotation_mode = "QUATERNION"
        b.rotation_quaternion = (1, 0, 0, 0)


def chain_bones(ch):
    return [f"{ch[0]}.0{i}.{ch[1]}" for i in (1, 2, 3)]


def slot_for(act):
    return next((s for s in act.slots if s.target_id_type == "OBJECT"), None) if hasattr(act, "slots") else None


def capsule_push(p, a, b, r, rot, mem, key):
    """push p out of the capsule; once touching, keep it on the same side of the
    leg in the leg's own frame so cloth rides over a rising knee"""
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    q = a + ab * t
    d = p - q
    if d.length < r:
        if key in mem:
            n = rot @ mem[key]
            n = (n - ab.normalized() * n.dot(ab.normalized())).normalized()
        else:
            n = d.normalized() if d.length > 1e-6 else Vector((0, -1, 0))
        mem[key] = rot.transposed() @ n
        return q + n * r
    if d.length > r * 1.35:
        mem.pop(key, None)
    return p


def channelbag(act, slot):
    from bpy_extras import anim_utils
    return anim_utils.action_ensure_channelbag_for_slot(act, slot)


acts = [a for a in bpy.data.actions if a.name.startswith("S9D")]
rig.animation_data_create()
for act in acts:
    slot = slot_for(act)
    cb = channelbag(act, slot)
    # drop old coat keys, if any
    for fc in [fc for fc in cb.fcurves if '"coat_' in fc.data_path]:
        cb.fcurves.remove(fc)
    rig.animation_data.action = act
    if slot:
        rig.animation_data.action_slot = slot
    f0, f1 = int(math.floor(act.frame_range[0])), int(math.ceil(act.frame_range[1]))
    frames = list(range(f0, f1 + 1))

    # pass 1: pelvis and leg capsules per frame (tail bones at rest)
    pel, caps = [], []
    for f in frames:
        sc.frame_set(f)
        pel.append(rig.pose.bones["pelvis"].matrix.copy())
        caps.append([(rig.pose.bones[a].head.copy(), rig.pose.bones[b].head.copy(), r + COAT_CLEAR,
                      rig.pose.bones[a].matrix.to_3x3().normalized()) for a, b, r in LEGS])

    keys = {}
    for ch in CHAINS:
        names = chain_bones(ch)
        rest_pts = [rest[names[0]].translation] + [rest[n].to_translation() + rest[n].to_3x3() @ Vector((0, rig.data.bones[n].length, 0)) for n in names]
        lens = [(rest_pts[i + 1] - rest_pts[i]).length for i in range(3)]
        pinv = rest["pelvis"].inverted()
        targets = [[pel[k] @ pinv @ p for p in rest_pts] for k in range(len(frames))]
        mem = {}
        P = [Vector(p) for p in targets[0]]
        Pp = [Vector(p) for p in targets[0]]
        stiff = (0.0, 0.14, 0.07, 0.05)
        sim = []
        dt = 1.0 / (FPS * SUB)
        for k in [0] * 25 + list(range(len(frames))):        # settle first, then run the clip
            for s in range(SUB):
                a = (s + 1) / SUB
                kk = max(k - 1, 0)
                tg = [targets[kk][i].lerp(targets[k][i], a) for i in range(4)]
                cp = [(caps[kk][j][0].lerp(caps[k][j][0], a), caps[kk][j][1].lerp(caps[k][j][1], a), caps[k][j][2],
                       caps[kk][j][3].to_quaternion().slerp(caps[k][j][3].to_quaternion(), a).to_matrix()) for j in range(4)]
                P[0] = tg[0]
                for i in (1, 2, 3):
                    v = (P[i] - Pp[i]) * 0.90
                    Pp[i] = P[i].copy()
                    P[i] = P[i] + v + GRAV * dt * dt + (tg[i] - P[i]) * stiff[i]
                for _ in range(3):
                    for i in (1, 2, 3):
                        d = P[i] - P[i - 1]
                        P[i] = P[i - 1] + d.normalized() * lens[i - 1]
                        for j, (ca, cb_, r, rot) in enumerate(cp):
                            P[i] = capsule_push(P[i], ca, cb_, r, rot, mem, (i, j))
                    # keep the segment midpoints out of the legs too
                    for i in (1, 2, 3):
                        m = (P[i] + P[i - 1]) / 2
                        for j, (ca, cb_, r, rot) in enumerate(cp):
                            m2 = capsule_push(m, ca, cb_, r, rot, mem, (i + 10, j))
                            P[i] += (m2 - m) * 1.6
            sim.append([p.copy() for p in P])
        sim = sim[25:]

        # convert joint positions to local quaternions, parent first
        qs = {n: [] for n in names}
        for k in range(len(frames)):
            parent_pose = pel[k]
            parent_rest = rest["pelvis"]
            for i, n in enumerate(names):
                base = parent_pose @ parent_rest.inverted() @ rest[n]
                ydir = base.to_3x3() @ Vector((0, 1, 0))
                want = sim[k][i + 1] - sim[k][i]
                rd = ydir.rotation_difference(want)
                br = base.to_quaternion()
                q = br.inverted() @ rd @ br
                qs[n].append(q)
                parent_pose = base @ q.to_matrix().to_4x4()
                parent_rest = rest[n]
        keys.update(qs)

    for n, ql in keys.items():
        path = f'pose.bones["{n}"].rotation_quaternion'
        for idx in range(4):
            fc = cb.fcurves.new(path, index=idx, group_name=n) if not cb.fcurves.find(path, index=idx) else cb.fcurves.find(path, index=idx)
            fc.keyframe_points.add(len(frames))
            co = np.empty(len(frames) * 2, np.float32)
            co[0::2] = frames
            co[1::2] = [q[idx] for q in ql]
            fc.keyframe_points.foreach_set("co", co)
            fc.update()
    print("baked", act.name, len(frames), "frames")

rig.animation_data.action = None
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_baked.blend"))
print("BAKE OK", len(acts), "clips")
