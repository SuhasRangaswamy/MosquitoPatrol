"""Builds the toy helicopter gunship in Blender and exports assets/models/heli.glb.

    blender --background --python web3d/assets/src/build_heli.py -- web3d/assets/models/heli.glb

Axes in Blender: +X forward, +Z up, +Y left. The glTF exporter turns that into the game's frame
(+x forward, +y up, +z right). Units are metres: the fuselage is about 0.14 m long, the rotor 0.16 m
across (the game's HELI constants). The origin is the middle of the helicopter (centre of the
collision sphere). Two nodes are named so the game can spin them: "main_rotor" (origin on the rotor
hub, spins about up) and "tail_rotor" (origin on the tail hub, spins about the sideways axis).
Everything else is the "body" mesh group. All colours are plain Principled materials (no textures).
"""
import math
import sys

import bpy
import bmesh
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'heli.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}


def mat(name, color, rough=0.5, metal=0.0, alpha=1.0, emit=None):
    if name in mats:
        return mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    c = tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1,)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
    if emit:
        b.inputs['Emission Color'].default_value = tuple(int(emit[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1,)
        b.inputs['Emission Strength'].default_value = 1.5
    mats[name] = m
    return m


OLIVE = mat('olive', '#5f7040', 0.6)
DARK = mat('dark_olive', '#3a4527', 0.65)
METAL = mat('metal', '#44484c', 0.35, 0.6)
YELLOW = mat('yellow', '#e0b84a', 0.5)
BLACK = mat('rotor_black', '#2b2b2b', 0.5)
CREAM = mat('cream', '#ece4cc', 0.6)
RED = mat('red', '#d94b4b', 0.5)
GLASS = mat('glass', '#9fd8ff', 0.08, 0.0, 0.7)
GREEN_L = mat('green_light', '#35c46a', 0.4, 0, 1, '#35c46a')
RED_L = mat('red_light', '#e04040', 0.4, 0, 1, '#e04040')

parts = []   # objects that make the body


def finish(obj, material, smooth=True, bevel=0.0, subsurf=0):
    obj.data.materials.append(material)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if bevel:
        m = obj.modifiers.new('bevel', 'BEVEL'); m.width = bevel; m.segments = 2
    if subsurf:
        m = obj.modifiers.new('sub', 'SUBSURF'); m.levels = subsurf; m.render_levels = subsurf
    return obj


def ellipsoid(name, loc, scale, material, seg=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = scale
    finish(o, material)
    parts.append(o)
    return o


def box(name, loc, size, material, rot=(0, 0, 0), bevel=0.0008):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = size
    finish(o, material, smooth=False, bevel=bevel)
    parts.append(o)
    return o


def cylinder(name, a, b, r1, r2, material, seg=16):
    """Cylinder / cone from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2)
    o = bpy.context.active_object; o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    finish(o, material)
    parts.append(o)
    return o


# ---- fuselage: egg, belly, nose, canopy, engine hump, intake, exhaust ----
ellipsoid('fuselage', (0.004, 0, -0.008), (0.066, 0.034, 0.034), OLIVE, 32, 20)
ellipsoid('belly', (0.004, 0, -0.026), (0.058, 0.026, 0.014), DARK)
ellipsoid('nose', (0.062, 0, -0.012), (0.014, 0.018, 0.016), DARK)
ellipsoid('canopy', (0.04, 0, 0.008), (0.032, 0.027, 0.026), GLASS, 32, 20)
ellipsoid('engine', (-0.018, 0, 0.028), (0.03, 0.022, 0.017), DARK)
for y in (-0.012, 0.012):
    cylinder('intake', (-0.004, y, 0.036), (0.012, y, 0.034), 0.006, 0.0045, METAL)
cylinder('exhaust', (-0.046, 0, 0.026), (-0.056, 0, 0.026), 0.007, 0.0055, METAL)
# cockpit seats seen through the glass
box('seat', (0.032, 0, 0.003), (0.012, 0.016, 0.012), METAL)

# ---- tail: tapered boom, fin, stabiliser, nav light ----
cylinder('boom', (-0.045, 0, 0.002), (-0.165, 0, 0.012), 0.0115, 0.006, OLIVE)
box('fin', (-0.16, 0, 0.032), (0.032, 0.0055, 0.046), OLIVE, rot=(0, math.radians(-20), 0))
box('stabiliser', (-0.14, 0, 0.013), (0.02, 0.05, 0.003), DARK)
ellipsoid('tail_light', (-0.17, 0, 0.056), (0.0035, 0.0035, 0.0035), RED_L, 8, 6)

# ---- skids ----
for y, light in ((-0.032, GREEN_L), (0.032, RED_L)):
    cylinder('skid', (-0.06, y, -0.072), (0.06, y, -0.072), 0.0034, 0.0034, METAL, 10)
    ellipsoid('skid_toe', (0.062, y, -0.071), (0.005, 0.0034, 0.0034), METAL, 8, 6)
    cylinder('strut', (0.045, y, -0.072), (0.035, y * 0.7, -0.03), 0.0028, 0.0028, METAL, 8)
    cylinder('strut', (-0.04, y, -0.072), (-0.03, y * 0.7, -0.03), 0.0028, 0.0028, METAL, 8)
    ellipsoid('nav_light', (0.0, y * 1.7, -0.014), (0.0035, 0.0035, 0.0035), light, 8, 6)

# ---- stub wings with rocket pods (white-nosed rockets) ----
box('wing', (-0.004, 0, -0.014), (0.03, 0.13, 0.005), DARK)
for y in (-0.052, 0.052):
    cylinder('pod', (-0.014, y, -0.026), (0.026, y, -0.026), 0.0095, 0.0095, OLIVE, 16)
    cylinder('pod_cap', (0.026, y, -0.026), (0.03, y, -0.026), 0.0095, 0.0075, DARK, 16)
    for dz in (0.003, -0.003):
        for dy in (0.003, -0.003):
            cylinder('rocket', (0.02, y + dy, -0.026 + dz), (0.034, y + dy, -0.026 + dz), 0.0022, 0.0022, CREAM, 8)
            cylinder('rocket_nose', (0.034, y + dy, -0.026 + dz), (0.039, y + dy, -0.026 + dz), 0.0022, 0.0, RED, 8)

# ---- chin gun: turret ball and a three-barrel cluster ----
ellipsoid('turret', (0.05, 0, -0.027), (0.011, 0.009, 0.009), METAL, 16, 10)
for ay in (-0.0025, 0.0025):
    cylinder('barrel', (0.056, ay, -0.0285), (0.08, ay, -0.0285), 0.0017, 0.0017, METAL, 8)
cylinder('barrel', (0.056, 0, -0.0255), (0.08, 0, -0.0255), 0.0017, 0.0017, METAL, 8)
cylinder('barrel_clamp', (0.07, 0, -0.027), (0.072, 0, -0.027), 0.0045, 0.0045, DARK, 10)

# ---- mast ----
cylinder('mast', (0, 0, 0.04), (0, 0, 0.058), 0.005, 0.0042, METAL, 12)

# join the body parts
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')          # apply modifiers
bpy.ops.object.join()
body = bpy.context.active_object
body.name = 'body'
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')    # cursor is at the world origin

# ---- main rotor: hub + four blades, origin on the hub (0, 0, 0.06) ----
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 0.06))
main = bpy.context.active_object; main.name = 'main_rotor'
rotor_parts = []
bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.007, depth=0.01, location=(0, 0, 0.06))
hub = bpy.context.active_object; hub.name = 'hub'; finish(hub, YELLOW); rotor_parts.append(hub)
for i in range(4):
    a = i * math.pi / 2
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.043 * math.cos(a), 0.043 * math.sin(a), 0.06), rotation=(0, 0, a))
    bl = bpy.context.active_object; bl.name = 'blade'; bl.scale = (0.078, 0.011, 0.0016)
    finish(bl, BLACK, smooth=False, bevel=0.0004); rotor_parts.append(bl)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.082 * math.cos(a), 0.082 * math.sin(a), 0.06), rotation=(0, 0, a))
    tip = bpy.context.active_object; tip.name = 'blade_tip'; tip.scale = (0.012, 0.0112, 0.0018)
    finish(tip, YELLOW, smooth=False); rotor_parts.append(tip)
for o in rotor_parts:
    o.parent = main
    o.matrix_parent_inverse = main.matrix_world.inverted()

# ---- tail rotor: origin on the tail hub (-0.168, 0.012, 0.02); spins about the Y axis ----
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(-0.168, 0.012, 0.02))
tail = bpy.context.active_object; tail.name = 'tail_rotor'
tail_parts = []
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.003, depth=0.008, location=(-0.168, 0.012, 0.02), rotation=(math.pi / 2, 0, 0))
th = bpy.context.active_object; th.name = 'tail_hub'; finish(th, YELLOW); tail_parts.append(th)
for i in range(2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.168, 0.014, 0.02), rotation=(0, i * math.pi / 2, 0))
    tb = bpy.context.active_object; tb.name = 'tail_blade'; tb.scale = (0.0016, 0.0015, 0.034)
    finish(tb, BLACK, smooth=False); tail_parts.append(tb)
for o in tail_parts:
    o.parent = tail
    o.matrix_parent_inverse = tail.matrix_world.inverted()

# ---- export ----
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_cameras=False, export_lights=False, export_materials='EXPORT')
print('exported', OUT)
