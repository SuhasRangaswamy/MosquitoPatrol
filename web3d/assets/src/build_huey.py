"""Builds a toy Bell UH-1H Iroquois ("Huey") in Blender and exports assets/models/heli.glb.

    blender --background --python web3d/assets/src/build_huey.py -- web3d/assets/models/heli.glb

The model is laid out in REAL metres, from the published UH-1H dimensions and a reference photo
(fuselage 12.8 m, main rotor 14.6 m across, tail rotor 2.6 m, height about 4.4 m, skid gauge about 2.9 m),
then every coordinate is multiplied by SC to toy size. Real frame: +x forward from the rotor mast,
+y left, +z up from the bottom of the skids. In the model the origin is the game's collision-sphere
centre: the skid bottoms sit at z = -0.072 and the rotor disc at about z = 0.
Blender (+X forward, +Z up, +Y left) becomes the game's frame (+x forward, +y up, +z right) on export.

Nodes the game spins: "main_rotor" (origin on the hub, spins about up) and "tail_rotor" (origin on its hub,
spins about the sideways axis). Everything else is the mesh "body". Plain Principled materials only.
"""
import math
import sys

import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'heli.glb'
SC = 0.0165          # model metres per real metre
OZ = 4.36            # real height that becomes model z = 0 (so the skids end at -0.072)


def P(x, y, z):
    """Real-world point to model coordinates."""
    return (x * SC, y * SC, (z - OZ) * SC)


bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}


def mat(name, color, rough=0.5, metal=0.0, alpha=1.0, emit=None):
    if name in mats:
        return mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    c = tuple(lin(int(color[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
    b.inputs['Base Color'].default_value = c
    m.diffuse_color = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
    if emit:
        b.inputs['Emission Color'].default_value = tuple(lin(int(emit[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
        b.inputs['Emission Strength'].default_value = 1.5
    mats[name] = m
    return m


OLIVE = mat('olive', '#4f5d3b', 0.65)
DARK = mat('dark_olive', '#2e3724', 0.7)
PANEL = mat('door_panel', '#566542', 0.6)
METAL = mat('metal', '#3c4044', 0.35, 0.6)
BLACK = mat('rotor_black', '#222222', 0.5)
YELLOW = mat('yellow', '#e0b84a', 0.5)
WHITE = mat('white', '#e9e6dc', 0.6)
RED = mat('red', '#c93a3a', 0.5)
GLASS = mat('glass', '#7fa6b8', 0.05, 0.0, 0.62)
GREEN_L = mat('green_light', '#35c46a', 0.4, 0, 1, '#35c46a')
RED_L = mat('red_light', '#e04040', 0.4, 0, 1, '#e04040')

parts = []


def finish(obj, material, smooth=True, bevel=0.0):
    obj.data.materials.append(material)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    if bevel:
        m = obj.modifiers.new('bevel', 'BEVEL')
        m.width = bevel * SC
        m.segments = 4
    parts.append(obj)
    return obj


def ellipsoid(name, c, r, material, seg=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=P(*c))
    o = bpy.context.active_object
    o.name = name
    o.scale = (r[0] * SC, r[1] * SC, r[2] * SC)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, material)


def box(name, c, size, material, rot=(0, 0, 0), bevel=0.0, smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=P(*c), rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0] * SC, size[1] * SC, size[2] * SC)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, material, smooth=smooth, bevel=bevel)


def cyl(name, a, b, r1, r2, material, seg=16):
    """Tube / cone from real point a to real point b."""
    va, vb = Vector(P(*a)), Vector(P(*b))
    d = vb - va
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1 * SC, radius2=r2 * SC, depth=d.length, location=(va + vb) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return finish(o, material)


def loft(name, sections, material, n=20):
    """Smooth skin through oval cross-sections (x, zc, half_width, half_height) along the model's length."""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for x, zc, hw, hh in sections:
        rings.append([bm.verts.new(P(x, hw * math.cos(2 * math.pi * k / n), zc + hh * math.sin(2 * math.pi * k / n))) for k in range(n)])
    for i in range(len(rings) - 1):
        for k in range(n):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    return finish(o, material)


# ---------------------------------------------------------------- hull
# cabin: a tall rounded block; the belly is as deep as the cabin
box('cabin', (-0.55, 0, 1.85), (4.1, 2.3, 1.85), OLIVE, bevel=0.42, smooth=True)
box('belly', (0.3, 0, 1.15), (4.6, 1.8, 0.7), OLIVE, bevel=0.3, smooth=True)
# nose (UH-1H photo): a big drooping bulb of a nose cone well ahead of and below the windshield,
# with the dark glazed chin window on its front, and a low sloping cockpit shell above it
box('nose', (1.6, 0, 1.95), (2.5, 2.05, 1.9), OLIVE, bevel=0.6, smooth=True)
ellipsoid('nose_cone', (2.65, 0, 1.45), (1.0, 0.98, 0.78), OLIVE, 32, 20)
ellipsoid('chin_window', (3.25, 0, 1.2), (0.5, 0.6, 0.38), GLASS, 20, 12)
box('windshield', (2.5, 0, 2.5), (0.85, 2.06, 0.8), GLASS, rot=(0, -0.2, 0), bevel=0.32, smooth=True)
box('windshield_header', (1.35, 0, 2.97), (0.3, 1.9, 0.12), DARK, bevel=0.04)
ellipsoid('chin_turret', (2.5, 0, 0.8), (0.34, 0.34, 0.34), METAL, 16, 10)
cyl('pitot', (3.3, 0.5, 1.85), (4.0, 0.5, 1.85), 0.04, 0.025, METAL, 8)
for s in (-1, 1):
    box('cockpit_window', (1.55, s * 1.12, 2.15), (1.5, 0.06, 0.62), GLASS, rot=(0, 0, s * 0.18), bevel=0.05)
    box('cockpit_door', (0.95, s * 1.16, 1.65), (1.5, 0.06, 1.25), PANEL, bevel=0.05)
    box('door_frame', (0.95, s * 1.165, 2.32), (1.6, 0.05, 0.09), DARK)
    # sliding cabin door with two windows and the rail above and below
    box('sliding_door', (-1.15, s * 1.16, 1.75), (2.3, 0.06, 1.5), PANEL, bevel=0.05)
    box('door_window', (-0.55, s * 1.2, 2.15), (0.95, 0.05, 0.7), GLASS, bevel=0.04)
    box('rear_window', (-2.0, s * 1.2, 2.15), (0.5, 0.05, 0.5), GLASS, bevel=0.04)
    box('door_rail', (-1.15, s * 1.2, 1.0), (2.5, 0.06, 0.1), METAL)
    box('door_rail', (-1.15, s * 1.2, 2.6), (2.5, 0.06, 0.1), METAL)
    box('door_handle', (-0.25, s * 1.21, 1.75), (0.12, 0.05, 0.3), METAL)
box('floor_plate', (0.3, 0, 0.82), (4.4, 1.6, 0.12), DARK)

# roof: transmission fairing with the intake grill, engine deck, exhaust, antenna, beacon
box('transmission', (-0.2, 0, 3.05), (3.0, 1.55, 0.75), OLIVE, bevel=0.3, smooth=True)
cyl('intake', (1.2, 0, 3.0), (1.45, 0, 3.0), 0.5, 0.5, METAL, 20)
box('engine_deck', (-2.0, 0, 2.95), (2.4, 1.35, 0.5), OLIVE, bevel=0.25, smooth=True)
cyl('engine', (-0.8, 0, 3.1), (-3.3, 0, 3.2), 0.55, 0.55, OLIVE, 28)
ellipsoid('engine_dome', (-3.3, 0, 3.2), (0.5, 0.55, 0.55), OLIVE, 24, 12)
for s_ in (-1, 1):
    box('eyebrow_window', (1.35, s_ * 0.55, 2.98), (1.3, 0.55, 0.05), GLASS, rot=(0, 0.28, 0), bevel=0.02)
cyl('exhaust', (-3.7, 0, 3.22), (-4.5, 0, 3.3), 0.28, 0.2, METAL, 16)
box('antenna', (0.9, 0, 3.55), (0.3, 0.06, 0.6), BLACK, rot=(0, -0.3, 0))
ellipsoid('beacon', (-1.0, 0, 3.52), (0.16, 0.16, 0.12), RED_L, 8, 6)
box('vent', (-1.2, 0, 3.32), (0.5, 0.9, 0.05), DARK)

# ---------------------------------------------------------------- tail
# deep, slab-sided boom: flat top, belly rising, tapering to the pylon (UH-1H photo)
loft('boom', [(-2.3, 1.95, 0.9, 0.92), (-3.6, 2.12, 0.74, 0.76), (-5.3, 2.32, 0.52, 0.55), (-6.6, 2.46, 0.38, 0.4), (-7.6, 2.56, 0.27, 0.3)], OLIVE)
box('pylon', (-8.3, 0, 3.7), (1.05, 0.22, 2.6), OLIVE, rot=(0, math.radians(-30), 0), bevel=0.1, smooth=True)
box('pylon_spine', (-8.6, 0, 3.8), (0.14, 0.12, 2.5), DARK, rot=(0, math.radians(-30), 0))
ellipsoid('tail_gearbox', (-9.0, 0.1, 4.75), (0.32, 0.24, 0.3), OLIVE, 12, 8)
for s_ in (-1, 1):
    # all-moving tailplanes, low on the aft boom, swept back
    box('stabiliser', (-6.4, s_ * 0.8, 2.22), (0.7, 1.7, 0.07), DARK, rot=(0, 0, s_ * 0.38), bevel=0.02)
    box('stab_tip', (-6.9, s_ * 1.6, 2.22), (0.5, 0.35, 0.09), RED, rot=(0, 0, s_ * 0.38))
cyl('tail_skid', (-7.4, 0, 2.3), (-8.1, 0, 1.45), 0.07, 0.07, METAL, 8)
ellipsoid('tail_light', (-9.3, 0, 5.0), (0.1, 0.1, 0.1), RED_L, 8, 6)
for s_ in (-1, 1):
    box('boom_stripe', (-4.6, s_ * 0.6, 2.35), (1.6, 0.02, 0.5), DARK)

# ---------------------------------------------------------------- skids
for s, light in ((-1, GREEN_L), (1, RED_L)):
    y = s * 1.4
    cyl('skid', (-2.3, y, 0.1), (1.9, y, 0.1), 0.075, 0.075, METAL, 10)
    cyl('skid_toe', (1.9, y, 0.1), (2.7, y, 0.55), 0.075, 0.075, METAL, 10)
    cyl('skid_heel', (-2.3, y, 0.1), (-2.7, y, 0.35), 0.075, 0.075, METAL, 10)
    for x, lean in ((1.2, 0.3), (-1.3, -0.15)):
        cyl('leg', (x, y, 0.1), (x + lean, s * 1.0, 1.0), 0.07, 0.07, METAL, 8)
    ellipsoid('nav_light', (1.8, s * 1.22, 1.0), (0.1, 0.1, 0.1), light, 8, 6)
for x, lean in ((1.2, 0.3), (-1.3, -0.15)):
    cyl('cross_tube', (x + lean, -1.0, 1.0), (x + lean, 1.0, 1.0), 0.07, 0.07, METAL, 8)

# ---------------------------------------------------------------- weapons: rocket pods and nose guns
for s in (-1, 1):
    cyl('pylon', (0.1, s * 1.1, 1.55), (0.1, s * 2.0, 1.55), 0.08, 0.08, DARK, 8)
    cyl('pod', (-0.65, s * 2.0, 1.45), (0.95, s * 2.0, 1.45), 0.36, 0.36, OLIVE, 20)
    cyl('pod_cap', (0.95, s * 2.0, 1.45), (1.12, s * 2.0, 1.45), 0.36, 0.3, DARK, 20)
    for k in range(7):
        a = k * math.pi / 3
        oy, oz = (0, 0) if k == 6 else (0.19 * math.cos(a), 0.19 * math.sin(a))
        cyl('rocket', (0.8, s * 2.0 + oy, 1.45 + oz), (1.3, s * 2.0 + oy, 1.45 + oz), 0.085, 0.085, WHITE, 8)
        cyl('rocket_nose', (1.3, s * 2.0 + oy, 1.45 + oz), (1.55, s * 2.0 + oy, 1.45 + oz), 0.085, 0.0, RED, 8)
for s in (-1, 1):
    cyl('nose_gun', (3.0, s * 0.75, 0.95), (4.5, s * 0.75, 0.95), 0.06, 0.06, METAL, 8)
    cyl('nose_gun_mount', (2.7, s * 0.75, 1.05), (3.1, s * 0.75, 0.93), 0.14, 0.12, DARK, 10)

# ---------------------------------------------------------------- mast, linkages
cyl('mast', (0, 0, 3.4), (0, 0, 4.55), 0.17, 0.14, METAL, 16)
cyl('swashplate', (0, 0, 3.8), (0, 0, 3.95), 0.4, 0.4, DARK, 16)
for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
    cyl('control_rod', (0.38 * math.cos(a), 0.38 * math.sin(a), 3.9), (0.3 * math.cos(a), 0.3 * math.sin(a), 4.45), 0.03, 0.03, METAL, 6)

# join the body
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')          # apply the bevel modifiers
bpy.ops.object.join()
body = bpy.context.active_object
body.name = 'body'
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

# ---------------------------------------------------------------- main rotor: two blades, hub, Bell stabiliser bar
bpy.ops.object.empty_add(type='PLAIN_AXES', location=P(0, 0, 4.65))
main = bpy.context.active_object
main.name = 'main_rotor'
rparts = []


def child(parent, plist, obj):
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()


def rotor_box(name, c, size, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=P(*c))
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0] * SC, size[1] * SC, size[2] * SC)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    if bevel:
        m = o.modifiers.new('bevel', 'BEVEL'); m.width = bevel * SC; m.segments = 2
    rparts.append(o)
    return o


rotor_box('hub', (0, 0, 4.65), (0.55, 0.5, 0.3), METAL, 0.06)
for s in (-1, 1):
    rotor_box('blade', (s * 3.95, 0, 4.7), (6.9, 0.53, 0.05), BLACK, 0.01)
    rotor_box('blade_tip', (s * 7.0, 0, 4.7), (0.6, 0.54, 0.055), YELLOW)
    rotor_box('flybar', (0, s * 1.15, 5.02), (0.1, 2.3, 0.1), METAL)
    rotor_box('paddle', (0, s * 2.45, 5.02), (0.3, 0.85, 0.06), WHITE, 0.02)
rotor_box('flybar_post', (0, 0, 4.85), (0.14, 0.14, 0.4), METAL)
for o in rparts:
    child(main, None, o)

# ---------------------------------------------------------------- tail rotor: two blades on the left of the fin
HUBP = (-9.0, 0.42, 4.75)
bpy.ops.object.empty_add(type='PLAIN_AXES', location=P(*HUBP))
tail = bpy.context.active_object
tail.name = 'tail_rotor'
tparts = []
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.14 * SC, depth=0.3 * SC, location=P(*HUBP), rotation=(math.pi / 2, 0, 0))
th = bpy.context.active_object
th.name = 'tail_hub'
th.data.materials.append(METAL)
tparts.append(th)
for sgn in (-1, 1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=P(HUBP[0], HUBP[1] + 0.08, HUBP[2] + sgn * 0.62), rotation=(0, math.radians(12) * sgn, 0))
    tb = bpy.context.active_object
    tb.name = 'tail_blade'
    tb.scale = (0.25 * SC, 0.05 * SC, 1.15 * SC)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    tb.data.materials.append(BLACK)
    tparts.append(tb)
for o in tparts:
    child(tail, None, o)

# ---------------------------------------------------------------- export
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_cameras=False, export_lights=False, export_materials='EXPORT')
print('exported', OUT)


# ---------------------------------------------------------------- optional preview renders (Workbench) for checking the shape
if '--render' in sys.argv:
    outdir = sys.argv[sys.argv.index('--render') + 1]
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.render.resolution_x, sc.render.resolution_y = 1000, 700
    sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_object_outline = True
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.62, 0.7, 0.85)
    target = bpy.data.objects.new('t', None); sc.collection.objects.link(target)
    target.location = P(-1.0, 0, 2.4)
    cam_data = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cam_data); sc.collection.objects.link(cam)
    sc.camera = cam
    tc = cam.constraints.new('TRACK_TO'); tc.target = target; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    views = {'side': ((0, -40, 2.4), 'ORTHO', 15.5), 'persp': ((12, -14, 10), 'PERSP', 0), 'top': ((-1, 0, 40), 'ORTHO', 15.5), 'front': ((30, -4, 4), 'PERSP', 0)}
    for name, (loc, kind, osc) in views.items():
        cam.location = P(*loc)
        cam_data.type = kind
        if kind == 'ORTHO':
            cam_data.ortho_scale = 22 * SC
        else:
            cam_data.lens = 40
        sc.render.filepath = outdir + '/' + name + '.png'
        bpy.ops.render.render(write_still=True)
