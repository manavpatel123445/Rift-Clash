"""Step 6: export Coat Fighter as one GLB (mesh, 54 face shape keys, game rig,
59 fight clips with baked coat-tail swing). Writes export/CoatFighter.glb."""
import bpy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", "cf_baked.blend"))
rig = bpy.data.objects["CF_Rig"]
keep = {"CF_Rig", "CF_Body", "CF_Face", "CF_Hair", "CF_Coat", "CF_Belt"}
for o in list(bpy.data.objects):
    if o.name not in keep:
        bpy.data.objects.remove(o)
bpy.ops.object.select_all(action="DESELECT")
for o in bpy.data.objects:
    o.select_set(True)
rig.animation_data.action = None
for a in bpy.data.actions:
    a.use_fake_user = True
out = os.path.join(C.ROOT, "export")
os.makedirs(out, exist_ok=True)
path = os.path.join(out, "CoatFighter.glb")
bpy.ops.export_scene.gltf(
    filepath=path, export_format="GLB", use_selection=True,
    export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
    export_skins=True, export_morph=True, export_morph_normal=False,
    export_yup=True, export_apply=False, export_image_format="AUTO",
    export_def_bones=False, export_optimize_animation_size=True)
print("EXPORT OK", path, os.path.getsize(path))
