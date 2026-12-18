import bpy, sys, os, json, mathutils
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, "source", "Base_Male.vrm")
tmp = os.path.join(os.environ.get("CF_TMP", "/tmp"), "base.glb")
import shutil; shutil.copy(src, tmp)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=tmp)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
out = {"bones": {b.name: [round(v,4) for v in (arm.matrix_world @ b.head_local)] for b in arm.data.bones}}
meshes = [o for o in bpy.data.objects if o.type=='MESH']
pts=[o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
out["bbox_min"]=[round(min(p[i] for p in pts),4) for i in range(3)]
out["bbox_max"]=[round(max(p[i] for p in pts),4) for i in range(3)]
out["meshes"]={o.name:(len(o.data.vertices), [m.name for m in o.data.materials], list(o.data.shape_keys.key_blocks.keys())[:8] if o.data.shape_keys else []) for o in meshes}
print("JSON"+json.dumps(out))
