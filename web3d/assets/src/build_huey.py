"""Builds a toy UH-1 "Huey" gunship in Blender and exports assets/models/heli.glb.

    blender --background --python web3d/assets/src/build_huey.py -- web3d/assets/models/heli.glb

Axes in Blender: +X forward, +Z up, +Y left. The glTF exporter turns that into the game's frame
(+x forward, +y up, +z right). Units are metres: the fuselage is about 0.14 m long, the rotor 0.17 m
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
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)   # so the bevel width is in metres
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


# ---- cabin: rounded box, bulbous nose, windshield, side windows, sliding doors ----
def rbox(name, loc, size, material, bevel=0.006, rot=(0, 0, 0)):
    o = box(name, loc, size, material, rot, bevel)
    o.modifiers['bevel'].segments = 4
    for p in o.data.polygons:
        p.use_smooth = True
    return o

rbox('cabin', (-0.005, 0, -0.002), (0.082, 0.056, 0.062), OLIVE, 0.011)
ellipsoid('nose', (0.044, 0, -0.004), (0.036, 0.028, 0.03), OLIVE, 32, 20)
ellipsoid('windshield', (0.05, 0, 0.007), (0.03, 0.0255, 0.021), GLASS, 32, 20)
for y in (-1, 1):
    box('windshield_pillar', (0.044, y * 0.0125, 0.012), (0.004, 0.0015, 0.03), DARK, rot=(0, 0, y * 0.5), bevel=0.0003)
    box('side_window', (0.02, y * 0.0283, 0.01), (0.026, 0.0016, 0.02), GLASS, bevel=0.0004)
    box('door', (-0.027, y * 0.0287, -0.002), (0.034, 0.0016, 0.05), DARK, bevel=0.0006)
    box('door_window', (-0.031, y * 0.0291, 0.006), (0.02, 0.0012, 0.02), GLASS, bevel=0.0003)
    box('door_rail', (-0.027, y * 0.0293, -0.028), (0.044, 0.0016, 0.003), METAL, bevel=0.0003)
box('floor', (0.0, 0, -0.034), (0.09, 0.05, 0.004), DARK)
ellipsoid('chin', (0.04, 0, -0.026), (0.03, 0.022, 0.012), DARK, 16, 8)
box('landing_light', (0.07, 0, -0.012), (0.004, 0.006, 0.004), CREAM)

# ---- roof: transmission, intake, engine cowl, exhaust ----
rbox('transmission', (-0.005, 0, 0.037), (0.05, 0.036, 0.018), OLIVE, 0.006)
cylinder('intake', (0.026, 0, 0.038), (0.033, 0, 0.038), 0.0095, 0.0095, METAL, 20)
rbox('engine_cowl', (-0.04, 0, 0.034), (0.042, 0.03, 0.014), OLIVE, 0.005)
cylinder('exhaust', (-0.061, 0, 0.036), (-0.072, 0, 0.037), 0.0075, 0.0058, METAL, 16)
for x in (-0.03, -0.045):
    box('vent', (x, 0, 0.0415), (0.006, 0.02, 0.0012), DARK, bevel=0.0002)

# ---- tail: tapered boom, swept fin, stabiliser, tail skid, beacon ----
cylinder('boom', (-0.05, 0, 0.012), (-0.172, 0, 0.02), 0.0135, 0.0055, OLIVE, 20)
box('fin', (-0.168, 0, 0.037), (0.034, 0.0055, 0.048), OLIVE, rot=(0, math.radians(-22), 0), bevel=0.0006)
box('fin_cap', (-0.176, 0, 0.058), (0.01, 0.006, 0.004), DARK, rot=(0, math.radians(-22), 0), bevel=0.0003)
box('stabiliser', (-0.142, 0, 0.016), (0.018, 0.052, 0.003), DARK, bevel=0.0006)
cylinder('tail_skid', (-0.158, 0, 0.018), (-0.17, 0, 0.0), 0.0016, 0.0016, METAL, 8)
ellipsoid('beacon', (-0.176, 0, 0.062), (0.0035, 0.0035, 0.0035), RED_L, 8, 6)

# ---- skids: tall tubes with upturned toes, cross tubes ----
for y, light in ((-0.038, GREEN_L), (0.038, RED_L)):
    cylinder('skid', (-0.05, y, -0.072), (0.052, y, -0.072), 0.0032, 0.0032, METAL, 10)
    cylinder('skid_toe', (0.052, y, -0.072), (0.066, y, -0.062), 0.0032, 0.0032, METAL, 10)
    for x in (0.03, -0.03):
        cylinder('strut', (x, y, -0.072), (x, y * 0.72, -0.034), 0.0026, 0.0026, METAL, 8)
    ellipsoid('nav_light', (0.04, y * 0.78, -0.03), (0.003, 0.003, 0.003), light, 8, 6)
for x in (0.03, -0.03):
    cylinder('cross_tube', (x, -0.0275, -0.034), (x, 0.0275, -0.034), 0.0026, 0.0026, METAL, 8)

# ---- rocket pods on outriggers (7 tubes each, red noses) ----
for y in (-0.052, 0.052):
    cylinder('pylon', (0.0, y * 0.58, -0.022), (0.004, y, -0.026), 0.003, 0.003, DARK, 8)
    cylinder('pod', (-0.014, y, -0.026), (0.026, y, -0.026), 0.0095, 0.0095, OLIVE, 16)
    cylinder('pod_cap', (0.026, y, -0.026), (0.03, y, -0.026), 0.0095, 0.0075, DARK, 16)
    for k in range(7):
        a = k * math.pi / 3
        oy, oz = (0, 0) if k == 6 else (0.0036 * math.cos(a), 0.0036 * math.sin(a))
        cylinder('rocket', (0.02, y + oy, -0.026 + oz), (0.034, y + oy, -0.026 + oz), 0.0017, 0.0017, CREAM, 8)
        cylinder('rocket_nose', (0.034, y + oy, -0.026 + oz), (0.039, y + oy, -0.026 + oz), 0.0017, 0.0, RED, 8)

# ---- nose turret: ball and twin barrels ----
ellipsoid('turret', (0.056, 0, -0.026), (0.011, 0.009, 0.009), METAL, 16, 10)
for ay in (-0.0028, 0.0028):
    cylinder('barrel', (0.062, ay, -0.0275), (0.088, ay, -0.0275), 0.0017, 0.0017, METAL, 8)
cylinder('barrel_clamp', (0.076, 0, -0.0275), (0.078, 0, -0.0275), 0.005, 0.005, DARK, 10)

# ---- mast ----
cylinder('mast', (0, 0, 0.044), (0, 0, 0.058), 0.0048, 0.004, METAL, 12)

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

# ---- main rotor: two wide blades, yoke, Bell stabiliser bar with paddles; origin on the hub (0, 0, 0.06) ----
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 0.06))
main = bpy.context.active_object; main.name = 'main_rotor'
rotor_parts = []
bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0065, depth=0.008, location=(0, 0, 0.06))
hub = bpy.context.active_object; hub.name = 'hub'; finish(hub, METAL); rotor_parts.append(hub)
for sx in (-1, 1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(sx * 0.047, 0, 0.0615))
    bl = bpy.context.active_object; bl.name = 'blade'; bl.scale = (0.088, 0.0125, 0.0016)
    finish(bl, BLACK, smooth=False, bevel=0.0004); rotor_parts.append(bl)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(sx * 0.0845, 0, 0.0615))
    tip = bpy.context.active_object; tip.name = 'blade_tip'; tip.scale = (0.009, 0.0127, 0.0018)
    finish(tip, YELLOW, smooth=False); rotor_parts.append(tip)
    # stabiliser bar and paddle
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, sx * 0.0225, 0.0675))
    fb = bpy.context.active_object; fb.name = 'flybar'; fb.scale = (0.0018, 0.045, 0.0018)
    finish(fb, METAL, smooth=False); rotor_parts.append(fb)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, sx * 0.047, 0.0675))
    pd = bpy.context.active_object; pd.name = 'paddle'; pd.scale = (0.009, 0.012, 0.0014)
    finish(pd, CREAM, smooth=False, bevel=0.0003); rotor_parts.append(pd)
for o in rotor_parts:
    o.parent = main
    o.matrix_parent_inverse = main.matrix_world.inverted()

# ---- tail rotor (two blades, on the left of the fin): origin on its hub; spins about the sideways axis ----
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(-0.176, 0.0105, 0.04))
tail = bpy.context.active_object; tail.name = 'tail_rotor'
tail_parts = []
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0028, depth=0.007, location=(-0.176, 0.0105, 0.04), rotation=(math.pi / 2, 0, 0))
th = bpy.context.active_object; th.name = 'tail_hub'; finish(th, YELLOW); tail_parts.append(th)
bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.176, 0.0125, 0.04), rotation=(0, math.radians(20), 0))
tb = bpy.context.active_object; tb.name = 'tail_blade'; tb.scale = (0.006, 0.0014, 0.04)
finish(tb, BLACK, smooth=False, bevel=0.0003); tail_parts.append(tb)
for o in tail_parts:
    o.parent = tail
    o.matrix_parent_inverse = tail.matrix_world.inverted()

# ---- export ----
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_cameras=False, export_lights=False, export_materials='EXPORT')
print('exported', OUT)
