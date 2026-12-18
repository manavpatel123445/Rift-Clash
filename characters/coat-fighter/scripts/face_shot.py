"""Close-up renders of the head (textured) for face work."""
import bpy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C, render as R
a = sys.argv[sys.argv.index("--") + 1:]
blend, tag = a[0], a[1]
bpy.ops.wm.open_mainfile(filepath=os.path.join(C.ROOT, "work", blend))
R.setup_eevee()
for v in ("front", "three", "left"):
    R.shoot(os.path.join(C.ROOT, "renders", f"{tag}-head-{v}.png"), v, ortho=0.42, center_z=1.62)
