"""Step 1: fit the CC0 VRoid male base onto a Coat Fighter skeleton.

The skeleton is the Rift Clash game rig (same bone names, hierarchy and bone
orientations, so the game's 59 rotation-based fight clips still apply) with
segment lengths stretched to the VRoid body's taller adult proportions.
Writes work/cf_fit.blend.
"""
import bpy, os, sys, math, json
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

C.reset()
game = C.import_glb(C.game_high_glb(), "game")
G = C.armature_of(game)
for o in game:
    if o is not G:
        bpy.data.objects.remove(o)
G.name = "CF_Rig"
G.data.name = "CF_Rig"

vr = C.import_glb(os.path.join(C.ROOT, "source", "Base_Male.vrm"), "vroid")
V = C.armature_of(vr)
V.rotation_mode = "XYZ"
V.rotation_euler = (0, 0, math.pi)          # VRoid faces +Y; the game faces -Y
bpy.context.view_layer.update()


def vhead(n, posed=False):
    b = V.pose.bones[n] if posed else V.data.bones[n]
    return V.matrix_world @ (b.head if posed else b.head_local)


def ghead(n):
    return G.matrix_world @ G.data.bones[n].head_local


def gtail(n):
    return G.matrix_world @ G.data.bones[n].tail_local


def L(a, b):
    return (a - b).length

# ---- 1. per-segment length ratios VRoid / game ---------------------------------
ratio = {}
for s in "LR":
    ratio[f"thigh.{s}"] = L(vhead(f"J_Bip_{s}_LowerLeg"), vhead(f"J_Bip_{s}_UpperLeg")) / L(ghead(f"shin.{s}"), ghead(f"thigh.{s}"))
    ratio[f"thigh_twist.{s}"] = ratio[f"thigh.{s}"]
    ratio[f"shin.{s}"] = L(vhead(f"J_Bip_{s}_Foot"), vhead(f"J_Bip_{s}_LowerLeg")) / L(ghead(f"foot.{s}"), ghead(f"shin.{s}"))
    ratio[f"shin_twist.{s}"] = ratio[f"shin.{s}"]
    ratio[f"foot.{s}"] = L(vhead(f"J_Bip_{s}_ToeBase"), vhead(f"J_Bip_{s}_Foot")) / L(ghead(f"toe.{s}"), ghead(f"foot.{s}"))
    ratio[f"toe.{s}"] = L(vhead(f"J_Bip_{s}_ToeBase_end"), vhead(f"J_Bip_{s}_ToeBase")) / L(gtail(f"toe.{s}"), ghead(f"toe.{s}"))
    ratio[f"clavicle.{s}"] = L(vhead(f"J_Bip_{s}_UpperArm"), vhead(f"J_Bip_{s}_Shoulder")) / L(ghead(f"upper_arm.{s}"), ghead(f"clavicle.{s}"))
    ratio[f"upper_arm.{s}"] = L(vhead(f"J_Bip_{s}_LowerArm"), vhead(f"J_Bip_{s}_UpperArm")) / L(ghead(f"forearm.{s}"), ghead(f"upper_arm.{s}"))
    ratio[f"upper_arm_twist.{s}"] = ratio[f"upper_arm.{s}"]
    ratio[f"forearm.{s}"] = L(vhead(f"J_Bip_{s}_Hand"), vhead(f"J_Bip_{s}_LowerArm")) / L(ghead(f"hand.{s}"), ghead(f"forearm.{s}"))
    ratio[f"forearm_twist.{s}"] = ratio[f"forearm.{s}"]
    ratio[f"hand.{s}"] = L(vhead(f"J_Bip_{s}_Middle1"), vhead(f"J_Bip_{s}_Hand")) / L(ghead(f"middle.01.{s}"), ghead(f"hand.{s}"))
    for vf, gf in (("Thumb", "thumb"), ("Index", "index"), ("Middle", "middle"), ("Ring", "ring"), ("Little", "pinky")):
        for i in (1, 2, 3):
            vn = f"J_Bip_{s}_{vf}{i + 1}" if i < 3 else f"J_Bip_{s}_{vf}3_end"
            gn_end = ghead(f"{gf}.0{i + 1}.{s}") if i < 3 else gtail(f"{gf}.03.{s}")
            ratio[f"{gf}.0{i}.{s}"] = L(vhead(vn), vhead(f"J_Bip_{s}_{vf}{i}")) / L(gn_end, ghead(f"{gf}.0{i}.{s}"))
# chosen so that, once the rig is lifted to the VRoid hip joints, the neck lands on the VRoid neck
_vt = (vhead("J_Bip_L_UpperLeg") + vhead("J_Bip_R_UpperLeg")) / 2
_gt = (ghead("thigh.L") + ghead("thigh.R")) / 2
r_spine = (vhead("J_Bip_C_Neck").z - _vt.z) / (ghead("neck").z - _gt.z)
for n in ("pelvis", "spine.001", "spine.002", "chest"):
    ratio[n] = r_spine
ratio["neck"] = L(vhead("J_Bip_C_Head"), vhead("J_Bip_C_Neck")) / L(ghead("head"), ghead("neck"))
ratio["head"] = 1.0
hip_w = L(vhead("J_Bip_L_UpperLeg"), vhead("J_Bip_R_UpperLeg")) / L(ghead("thigh.L"), ghead("thigh.R"))

# ---- 2. stretch the game rig in pose space, then apply as its new rest pose -------
C.set_mode(G, "EDIT")
inherit = {}
for eb in G.data.edit_bones:
    inherit[eb.name] = eb.inherit_scale
    eb.inherit_scale = "NONE"
C.set_mode(G, "POSE")
if G.animation_data:
    G.animation_data.action = None
    for t in G.animation_data.nla_tracks:
        t.mute = True
for a in bpy.data.actions:
    a.use_fake_user = True
for pb in G.pose.bones:
    pb.rotation_mode = "QUATERNION"
    pb.location = (0, 0, 0)
    pb.rotation_quaternion = (1, 0, 0, 0)
    r = ratio.get(pb.name, 1.0)
    pb.scale = (hip_w if pb.name == "pelvis" else 1.0, r, 1.0)
bpy.context.view_layer.update()
bpy.ops.pose.armature_apply(selected=False)
C.set_mode(G, "EDIT")
for eb in G.data.edit_bones:
    eb.inherit_scale = inherit[eb.name]
# lift the whole rig so the hip joints line up with the VRoid body
gl = (G.data.edit_bones["thigh.L"].head + G.data.edit_bones["thigh.R"].head) / 2
vl = G.matrix_world.inverted() @ ((vhead("J_Bip_L_UpperLeg") + vhead("J_Bip_R_UpperLeg")) / 2)
delta = Vector((0, vl.y - gl.y, vl.z - gl.z))
for eb in G.data.edit_bones:
    eb.head += delta
    eb.tail += delta
C.set_mode(G, "POSE")
for pb in G.pose.bones:
    pb.scale = (1, 1, 1)
bpy.context.view_layer.update()

# ---- 3. pose the VRoid skeleton so every segment points like the game bone ----------
NEXT = {"J_Bip_C_Hips": "J_Bip_C_Spine", "J_Bip_C_Spine": "J_Bip_C_Chest", "J_Bip_C_Chest": "J_Bip_C_UpperChest",
        "J_Bip_C_UpperChest": "J_Bip_C_Neck", "J_Bip_C_Neck": "J_Bip_C_Head"}
for s in "LR":
    NEXT.update({f"J_Bip_{s}_Shoulder": f"J_Bip_{s}_UpperArm", f"J_Bip_{s}_UpperArm": f"J_Bip_{s}_LowerArm",
                 f"J_Bip_{s}_LowerArm": f"J_Bip_{s}_Hand", f"J_Bip_{s}_Hand": f"J_Bip_{s}_Middle1",
                 f"J_Bip_{s}_UpperLeg": f"J_Bip_{s}_LowerLeg", f"J_Bip_{s}_LowerLeg": f"J_Bip_{s}_Foot",
                 f"J_Bip_{s}_Foot": f"J_Bip_{s}_ToeBase", f"J_Bip_{s}_ToeBase": f"J_Bip_{s}_ToeBase_end"})
    for vf in ("Thumb", "Index", "Middle", "Ring", "Little"):
        NEXT[f"J_Bip_{s}_{vf}1"] = f"J_Bip_{s}_{vf}2"
        NEXT[f"J_Bip_{s}_{vf}2"] = f"J_Bip_{s}_{vf}3"
        NEXT[f"J_Bip_{s}_{vf}3"] = f"J_Bip_{s}_{vf}3_end"


def game_target(vn):
    gn = C.VROID_TO_GAME[vn]
    nxt = NEXT[vn]
    if nxt.endswith("_end"):
        return gtail(C.VROID_TO_GAME[nxt[:-4]]) - ghead(gn)
    return ghead(C.VROID_TO_GAME[nxt]) - ghead(gn)


C.set_mode(V, "POSE")
order = sorted(NEXT, key=lambda n: len(V.data.bones[n].parent_recursive))
for vn in order:
    pb = V.pose.bones[vn]
    cur = vhead(NEXT[vn], True) - vhead(vn, True)
    rot = cur.rotation_difference(game_target(vn)).to_matrix().to_4x4()
    h = vhead(vn, True)
    world = V.matrix_world @ pb.matrix
    world = Matrix.Translation(h) @ rot @ Matrix.Translation(-h) @ world
    pb.matrix = V.matrix_world.inverted() @ world
    bpy.context.view_layer.update()

# ---- 4. bake the posed body into world space and move it onto the Coat Fighter rig -----
dg = bpy.context.evaluated_depsgraph_get()
C.set_mode(G, "OBJECT")
baked = []
for o in [o for o in vr if o.type == "MESH"]:
    if o.data.shape_keys:
        # face: rigid with the head bone, keep expression shape keys
        hb = V.pose.bones["J_Bip_C_Head"]
        m = V.matrix_world @ hb.matrix @ V.data.bones["J_Bip_C_Head"].matrix_local.inverted() @ V.matrix_world.inverted() @ o.matrix_world
        me = o.data.copy()
        me.transform(m)
        for kb in me.shape_keys.key_blocks:
            for p in kb.data:
                p.co = m @ p.co
        new = bpy.data.objects.new("CF_" + o.name, me)
        for vg in o.vertex_groups:
            new.vertex_groups.new(name=vg.name)
    else:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        new = bpy.data.objects.new("CF_" + o.name, me)
        for vg in o.vertex_groups:
            new.vertex_groups.new(name=vg.name)
    bpy.context.scene.collection.objects.link(new)
    baked.append((o, new))

# weights: copy, rename VRoid joints to game bones, fold the rest into their mapped ancestor
def mapped_ancestor(name):
    b = V.data.bones.get(name)
    while b is not None:
        if b.name in C.VROID_TO_GAME:
            return C.VROID_TO_GAME[b.name]
        b = b.parent
    return "head"

for src, new in baked:
    idx = {vg.index: vg.name for vg in src.vertex_groups}
    groups = {}
    for v in src.data.vertices:
        for g in v.groups:
            tgt = mapped_ancestor(idx[g.group])
            groups.setdefault(tgt, {}).setdefault(v.index, 0.0)
            groups[tgt][v.index] += g.weight
    for vg in list(new.vertex_groups):
        new.vertex_groups.remove(vg)
    for tgt, ws in groups.items():
        vg = new.vertex_groups.new(name=tgt)
        for vi, w in ws.items():
            vg.add([vi], min(w, 1.0), "REPLACE")
    new.parent = G
    mod = new.modifiers.new("Armature", "ARMATURE")
    mod.object = G

for o in vr:
    bpy.data.objects.remove(o)

os.makedirs(os.path.join(C.ROOT, "work"), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_fit.blend"))
report = {"ratios": {k: round(v, 3) for k, v in ratio.items() if "." not in k or k.split(".")[0] in ("thigh", "shin", "foot", "upper_arm", "forearm", "clavicle", "hand") and k.endswith(".L")},
          "hip_w": round(hip_w, 3), "spine": round(r_spine, 3),
          "check": {n: [round(x, 3) for x in ghead(n)] for n in ("pelvis", "thigh.L", "shin.L", "foot.L", "upper_arm.L", "forearm.L", "hand.L", "neck", "head")},
          "vroid": {n: [round(x, 3) for x in vhead(n)] for n in ()}}
print("REPORT" + json.dumps(report))
