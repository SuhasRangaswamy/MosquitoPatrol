"""Reduces the triangle count of the downloaded Poly Haven models and packs each into one .glb.

    blender --background --python web3d/assets/src/decimate_realistic.py -- <folder with <id>/<id>_1k.gltf> <output folder>

The photo-scanned models are far too dense for a phone (the bed alone is 50,000 triangles). Each model is
collapsed (Decimate modifier) to its target below; textures are kept as they are.
"""
import os
import sys

import bpy

SRC, DST = sys.argv[sys.argv.index('--') + 1:][:2]
TARGETS = {   # triangles wanted (models already below their target are left alone)
    'Sofa_01': 4200, 'ArmChair_01': 5700, 'ClassicNightstand_01': 2100, 'CoffeeTable_01': 3000, 'dining_chair_02': 3500,
    'dining_table': 1100, 'metal_office_desk': 4000, 'modern_wooden_cabinet': 4000, 'old_bed_frame': 6000,
    'side_table_01': 2800, 'vintage_cabinet_01': 8000, 'wooden_bookshelf_worn': 4000,
}
os.makedirs(DST, exist_ok=True)
for name, target in TARGETS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, f'{name}_1k.gltf'))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    total = sum(len(o.data.polygons) for o in meshes)   # imported meshes are triangulated
    ratio = min(1.0, target / max(total, 1))
    if ratio < 1.0:
        for o in meshes:
            bpy.context.view_layer.objects.active = o
            m = o.modifiers.new('decimate', 'DECIMATE')
            m.ratio = ratio
            bpy.ops.object.modifier_apply(modifier=m.name)
    after = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=os.path.join(DST, f'{name}.glb'), export_format='GLB', export_apply=True,
                              export_cameras=False, export_lights=False)
    print(f'{name}: {total} -> {after} triangles')
