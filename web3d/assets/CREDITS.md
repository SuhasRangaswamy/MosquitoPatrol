# Asset credits

| Asset | Source | License | Used for |
|---|---|---|---|
| `models/furniture/*.glb` (25 models from Furniture Kit 2.0) | Kenney, https://kenney.nl/assets/furniture-kit (downloaded 2026-12-22, 5.1 MB zip, glTF files used) | CC0 (see `KENNEY-FURNITURE-LICENSE.txt`) | sofa, tables, chairs, TV, shelves, kitchen units, fridge, bed, wardrobe, desk, plants |
| `vendor/three/examples/jsm/loaders/GLTFLoader.js` and `utils/BufferGeometryUtils.js`, `SkeletonUtils.js` | three.js 0.187.0 (same version as the engine), from cdn.jsdelivr.net/npm/three@0.187.0 | MIT (`vendor/three/LICENSE`) | loading `.glb` files |
| `models/realistic/*.glb` (12 models) | Poly Haven, https://polyhaven.com/models, downloaded 2026-12-22 as glTF 1K (20.6 MB), textures re-saved as JPEG q80, meshes reduced by `src/decimate_realistic.py` (9.4 MB as .glb). Authors: authors listed below | CC0 | sofa, coffee table, armchair, bookshelf, dining table and chairs, sideboard, bed frame, nightstands, wardrobe, desk, side table |
| `textures/laminate_floor_*`, `textures/beige_wall_001_*` | Poly Haven, https://polyhaven.com/textures (1K diffuse, normal, roughness; 1.7 MB, re-saved q80) | CC0 | floors and walls |
| `models/viper.glb` | Bell AH-1Z Viper, built in Blender by `src/viper/` (our own work): `viper_texture.py` paints the skin, `build_viper.py` builds the full model `viper.blend`, `export_game.py` makes the light game version. Proportions from published AH-1Z dimensions, a Wikimedia Commons line drawing and viewed photos (no image or model data used) | ours | the AH-1Z Viper |
| `models/huey.glb` | Bell UH-1H Huey, built in Blender by `src/build_huey.py` (our own work), proportions from the published UH-1H dimensions and viewed photos (no image or model data used) | ours | the UH-1 Huey |

Everything else in the game (house shell, stairs, lamps, windows, textures, mosquito, effects, sounds) is generated in code.

Poly Haven model authors (CC0 needs no credit; listed anyway): Sofa_01, ArmChair_01, ClassicNightstand_01 (Kirill Sannikov); CoffeeTable_01 (Fernando Quinn); wooden_bookshelf_worn and metal_office_desk (Ulan Cabanilla); dining_table (Aron Łyczek); dining_chair_02 (James Ray Cock); side_table_01 (James Ray Cock); modern_wooden_cabinet (Patrik Pangerl); old_bed_frame (Luca B); vintage_cabinet_01 (Rico Cilliers).
