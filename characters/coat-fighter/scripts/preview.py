"""Render review images of a work .blend: rest views plus a few fight-clip frames."""
import bpy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C, render as R
blend, tag = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", blend))
out = os.path.join(C.ROOT, "renders")
R.setup() if "--eevee" not in sys.argv else R.setup_eevee((900, 1200))
views = ("front", "left", "back", "three") if "--rest" in sys.argv or "--all" in sys.argv else ()
for v in views:
    R.shoot(os.path.join(out, f"{tag}-{v}.png"), v, ortho=2.0, center_z=0.9)
G = bpy.data.objects["CF_Rig"]
G.animation_data_create()
for clip, frame in (("S9D Combo A", 18), ("S9D Roundhouse Kick", 20), ("S9D Run", 8)):
    act = bpy.data.actions.get(clip)
    if not act:
        continue
    G.animation_data.action = act
    if hasattr(act, "slots"):
        slot = next((sl for sl in act.slots if sl.target_id_type == "OBJECT"), None)
        if slot:
            G.animation_data.action_slot = slot
    bpy.context.scene.frame_set(frame)
    R.shoot(os.path.join(out, f"{tag}-{clip.split()[-2].lower()}-{clip.split()[-1].lower()}.png"), "three", ortho=2.4, center_z=0.95)
