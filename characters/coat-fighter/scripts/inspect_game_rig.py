import bpy, os, json
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(os.environ["CF_TMP"], "High.glb"))
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
out={"arm":arm.name,"arm_matrix":[list(map(lambda x:round(x,4),r)) for r in arm.matrix_world],
 "bones":{b.name:{"h":[round(v,4) for v in arm.matrix_world@b.head_local],"t":[round(v,4) for v in arm.matrix_world@b.tail_local],"p":b.parent.name if b.parent else None,"roll_y":[round(v,3) for v in (arm.matrix_world.to_3x3()@b.matrix_local.to_3x3()).col[2]]} for b in arm.data.bones}}
meshes=[o for o in bpy.data.objects if o.type=='MESH']
pts=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
out["bbox"]=[[round(min(p[i] for p in pts),3) for i in range(3)],[round(max(p[i] for p in pts),3) for i in range(3)]]
out["n_actions"]=len(bpy.data.actions); out["actions"]=[a.name for a in bpy.data.actions][:5]
out["mesh_parents"]={o.name:(o.parent.name if o.parent else None, [m.type for m in o.modifiers]) for o in meshes[:6]}
print("JSON"+json.dumps(out))
