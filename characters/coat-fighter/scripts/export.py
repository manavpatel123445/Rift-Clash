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
# anime-style shading normals: bend face and hair normals toward a sphere round the
# head, so cel shading falls as clean shapes instead of following every bump
import numpy as np
def sphere_normals(ob, cen, k):
    me = ob.data
    n_ = len(me.vertices)
    co = np.empty(n_ * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    vn = np.empty(n_ * 3, np.float32); me.vertices.foreach_get("normal", vn); vn = vn.reshape(-1, 3)
    w = (ob.matrix_world @ ob.data.vertices[0].co) - ob.data.vertices[0].co      # objects sit at the rig origin
    sph = co + np.array(w, np.float32) - np.array(cen, np.float32)
    sph /= np.linalg.norm(sph, axis=1, keepdims=True)
    n = (1 - k) * vn + k * sph
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    me.normals_split_custom_set_from_vertices([tuple(x) for x in n])
sphere_normals(bpy.data.objects["CF_Face"], (0.0, 0.035, 1.60), 0.8)
sphere_normals(bpy.data.objects["CF_Hair"], (0.0, 0.0, 1.62), 0.55)

# material names follow the game's shader roles (ultimate-demo/viewer/shaders.js roleFor):
# "body skin" = warm three-tone skin, "S8 ..." = cloth, "... trim" = leather/edges,
# "... hardware/stud" = metal. Eye, brow and mouth layers keep their names (unlit, transparent).
RENAME = [("Face_00_SKIN", "CF body skin | face"), ("Body_00_SKIN", "CF body skin | hands and neck"),
          ("Tops_01_CLOTH", "S8 CF shirt | black"), ("Bottoms_01_CLOTH", "S8 CF trousers | black"),
          ("Shoes_01_CLOTH", "S8 CF shoes trim | black leather"), ("HairBack_00_HAIR", "S8 CF scalp | black"),
          ("CF Coat lining", "S8 CF coat lining | grey"), ("CF Coat |", "S8 CF coat | light warm grey"),
          ("CF Buckle", "S8 CF buckle hardware | steel"), ("CF Button", "S8 CF button stud | horn"),
          ("CF Belt", "S8 CF belt trim | black leather"), ("CF Hair", "S8 CF hair | black")]
for m in bpy.data.materials:
    for key, new in RENAME:
        if key in m.name:
            m.name = new; break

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
# ship a copy to the game's asset folder and record its checksum in the asset manifest
import shutil, hashlib, json
game_assets = os.path.join(C.REPO, "ultimate-demo", "viewer", "assets")
shutil.copyfile(path, os.path.join(game_assets, "CoatFighter.glb"))
man_path = os.path.join(game_assets, "stage9d-manifest.json")
man = json.load(open(man_path))
man["sha256"]["CoatFighter.glb"] = hashlib.sha256(open(path, "rb").read()).hexdigest()
open(man_path, "w").write(json.dumps(man, indent=2) + "\n")
print("EXPORT OK", path, os.path.getsize(path), "sha256", man["sha256"]["CoatFighter.glb"][:12])
