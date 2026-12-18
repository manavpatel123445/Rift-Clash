"""Quick Workbench preview renders (front / side / back / 3-quarter) for review."""
import bpy, math
from mathutils import Vector


def _camera(name, loc, target, ortho):
    cam = bpy.data.objects.get(name)
    if not cam:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = ortho
    return cam


def setup(res=(900, 1200), color="MATERIAL"):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = False
    sh = sc.display.shading
    sh.light = "STUDIO"
    sh.color_type = color
    sh.show_cavity = True
    sh.cavity_type = "BOTH"
    sc.display.shading.show_object_outline = True if hasattr(sh, "show_object_outline") else False
    sh.show_shadows = False
    sc.world = sc.world or bpy.data.worlds.new("W")
    sc.display.shading.background_type = "VIEWPORT"
    sc.display.shading.background_color = (0.62, 0.62, 0.66)


def shoot(path, view="front", height=1.8, ortho=2.0, center_z=None, dist=6.0):
    cz = center_z if center_z is not None else height / 2
    d = {"front": (0, -dist, cz), "back": (0, dist, cz), "left": (dist, 0, cz), "right": (-dist, 0, cz),
         "three": (dist * 0.6, -dist * 0.8, cz)}[view]
    cam = _camera("CF_cam", d, (0, 0, cz), ortho)
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def setup_eevee(res=(800, 800)):
    """Soft studio look that respects alpha cards (eyeliner, lashes, brows)."""
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE_NEXT"
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = "Standard"
    w = sc.world or bpy.data.worlds.new("W"); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.62, 0.62, 0.66, 1); bg.inputs[1].default_value = 1.0
    if not bpy.data.objects.get("CF_key"):
        for name, rot, e in (("CF_key", (0.9, 0.2, -0.5), 3.0), ("CF_fill", (1.1, -0.2, 2.4), 1.2)):
            l = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
            l.data.energy = e; l.rotation_euler = rot
            sc.collection.objects.link(l)
