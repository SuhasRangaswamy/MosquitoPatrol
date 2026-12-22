"""Makes the light, toy-size Viper the game flies, from viper.blend.

    blender --background web3d/assets/src/viper/viper.blend --python web3d/assets/src/viper/export_game.py -- web3d/assets/models/viper.glb

Every part is reduced on its own, then parts are joined into three nodes: "body", "main_rotor" and "tail_rotor"
(origins on the hubs, the game spins them). Three materials: the painted skin (one 2048 px texture), glass, and
"parts", which takes its colours from vertex colours so all the dark fittings cost one draw call.
Size: 1:60 (SC), skids at -0.072 from the origin, which is the centre of the game's collision sphere.
"""
import math
import sys

import bpy
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1]
SC, OZ = .0165, 4.36
TEX_W = 2048
X0, X1, ZH, YH = -9.9, 5.1, 3.9, 2.4                 # the skin atlas, as in viper_texture.py
ATLAS_H = 2 * ZH + 2 * YH
DROP = ('skid_lug', 'sway_brace', 'pod_tube', 'rocket_nose', 'grille_bar', 'gun_bore', 'damper_bolt', 'latch',
        'tail_link', 'rail', 'step', 'aar47_lens', 'm299_lug', 'tr_link')
EXACT = {'fuselage': 5000, 'engine_L': 1100, 'engine_R': 1100, 'rotor_pylon': 800, 'tss_hood': 400, 'canopy_glass': 500}

scene = bpy.context.scene
view = bpy.data.collections['view']
for o in list(view.objects):
    bpy.data.objects.remove(o)
hubs = {n: bpy.data.objects[n].matrix_world.translation.copy() for n in ('main_rotor', 'tail_rotor')}
paint, glass = bpy.data.materials['paint'], bpy.data.materials['canopy_glass']

parts = bpy.data.materials.new('parts')
parts.use_nodes = True
b = parts.node_tree.nodes['Principled BSDF']
b.inputs['Roughness'].default_value = .5
vc = parts.node_tree.nodes.new('ShaderNodeVertexColor')
vc.layer_name = 'Col'
parts.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
# the game has no use for the panel-line bump map
nt = paint.node_tree
for n in [n for n in nt.nodes if n.type in ('BUMP',) or (n.type == 'TEX_IMAGE' and 'height' in n.image.name)]:
    nt.nodes.remove(n)
img = next(n.image for n in nt.nodes if n.type == 'TEX_IMAGE')
img.scale(TEX_W, round(TEX_W * ATLAS_H / (X1 - X0)))


def project_uv(me):
    """Same projection as build_viper.py, redone after the mesh was reduced."""
    lay = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        for li in p.loop_indices:
            x, y, z = me.vertices[me.loops[li].vertex_index].co
            if abs(n.z) > .80:
                u, v = X1 - x, 2 * ZH + YH - y
            elif n.y >= 0:
                u, v = X1 - x, ZH - z
            else:
                u, v = x - X0, 2 * ZH - z
            lay.data[li].uv = (u / (X1 - X0), 1 - v / ATLAS_H)


groups = {'body': [], 'main_rotor': [], 'tail_rotor': []}
for o in [o for o in scene.objects if o.type == 'MESH']:
    if o.name.startswith(DROP):
        continue
    node = o.parent.name if o.parent and o.parent.name in hubs else 'body'
    if o.data.shape_keys:
        o.shape_key_clear()
    M = o.matrix_world.copy()
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    size = max(o.dimensions)
    painted = o.data.materials[0] == paint
    target = EXACT.get(o.name, max(20, int(size * (130 if painted else 55) + (60 if painted else 16))))
    if tris > target:
        d = o.modifiers.new('d', 'DECIMATE')
        d.ratio = target / tris
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    me.transform(M)
    if painted:
        project_uv(me)
    elif not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    me.uv_layers[0].name = 'UVMap'
    # colours: white on skin and glass, the material's colour on everything else
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    old = list(me.materials)
    keep = {paint: 0, parts: 1, glass: 2}
    idx = []
    for p in me.polygons:
        m = old[p.material_index]
        c = (1, 1, 1, 1) if m in (paint, glass) else m.diffuse_color
        for li in p.loop_indices:
            col.data[li].color = c
        idx.append(keep.get(m, 1))
    me.materials.clear()
    for m in (paint, parts, glass):
        me.materials.append(m)
    me.polygons.foreach_set('material_index', idx)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(42))
    n = bpy.data.objects.new('part', me)
    scene.collection.objects.link(n)
    groups[node].append(n)

for o in [o for o in scene.objects if o.name != 'part' and not o.name.startswith('part.')]:
    bpy.data.objects.remove(o)
total = 0
for name, obs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    hub = hubs.get(name, Vector((0, 0, OZ)))
    o.data.transform(Matrix.Scale(SC, 4) @ Matrix.Translation(-hub))
    o.location = (hub - Vector((0, 0, OZ))) * SC
    bpy.ops.object.material_slot_remove_unused()
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    total += t
    print(name, t, 'triangles', len(o.data.materials), 'materials')
print('total triangles', total)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_cameras=False, export_lights=False,
                          export_image_format='JPEG', export_image_quality=82, export_animations=False,
                          export_vertex_color='MATERIAL')
