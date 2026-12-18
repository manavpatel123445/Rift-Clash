"""Shared helpers for the Coat Fighter build scripts (run inside Blender 5.x)."""
import bpy, os, math, shutil
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(os.path.dirname(ROOT))
TMP = os.environ.get("CF_TMP", bpy.app.tempdir or "/tmp")
GAME_PARTS = os.path.join(REPO, "ultimate-demo", "viewer", "assets")

# VRoid humanoid bone -> Rift Clash game bone (character left = .L)
VROID_TO_GAME = {
    "J_Bip_C_Hips": "pelvis", "J_Bip_C_Spine": "spine.001", "J_Bip_C_Chest": "spine.002",
    "J_Bip_C_UpperChest": "chest", "J_Bip_C_Neck": "neck", "J_Bip_C_Head": "head",
}
for s in "LR":
    VROID_TO_GAME.update({
        f"J_Bip_{s}_Shoulder": f"clavicle.{s}", f"J_Bip_{s}_UpperArm": f"upper_arm.{s}",
        f"J_Bip_{s}_LowerArm": f"forearm.{s}", f"J_Bip_{s}_Hand": f"hand.{s}",
        f"J_Bip_{s}_UpperLeg": f"thigh.{s}", f"J_Bip_{s}_LowerLeg": f"shin.{s}",
        f"J_Bip_{s}_Foot": f"foot.{s}", f"J_Bip_{s}_ToeBase": f"toe.{s}",
    })
    for vf, gf in (("Thumb", "thumb"), ("Index", "index"), ("Middle", "middle"), ("Ring", "ring"), ("Little", "pinky")):
        for i in (1, 2, 3):
            VROID_TO_GAME[f"J_Bip_{s}_{vf}{i}"] = f"{gf}.0{i}.{s}"


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path, tag):
    before = set(bpy.data.objects)
    if path.lower().endswith(".vrm"):
        tmp = os.path.join(TMP, os.path.basename(path) + ".glb")
        shutil.copy(path, tmp)
        path = tmp
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        o["cf_src"] = tag
    # drop glTF importer bone-shape helpers
    for o in [o for o in new if o.type == "MESH" and o.name.startswith("Icosphere")]:
        bpy.data.objects.remove(o)
    return [o for o in bpy.data.objects if o.get("cf_src") == tag]


def game_high_glb():
    out = os.path.join(TMP, "High.glb")
    if not os.path.exists(out):
        with open(out, "wb") as f:
            for i in range(6):
                with open(os.path.join(GAME_PARTS, f"High.glb.part{i}"), "rb") as p:
                    f.write(p.read())
    return out


def armature_of(objs):
    return next(o for o in objs if o.type == "ARMATURE")


def set_mode(obj, mode):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    if bpy.context.object.mode != mode:
        bpy.ops.object.mode_set(mode=mode)
