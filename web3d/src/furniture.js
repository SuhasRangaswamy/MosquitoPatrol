// Loads the Kenney furniture models (assets/models/furniture/*.glb, CC0) and hands out copies that
// fit a wanted size. Every model is re-centred so its origin is the middle of its base, and every
// model shares one material per colour, so the house can merge them cheaply.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';

const DIR = new URL('../assets/models/furniture/', import.meta.url).href;

// Names of the models the house uses.
// Realistic models (Poly Haven, CC0): real-scale with photo textures. Each lives in
// assets/models/realistic/<id>.glb (decimated by assets/src/decimate_realistic.py) and keeps its own materials.
export const REALISTIC = [
  'Sofa_01', 'CoffeeTable_01', 'ArmChair_01', 'wooden_bookshelf_worn', 'dining_table', 'dining_chair_02',
  'modern_wooden_cabinet', 'old_bed_frame', 'ClassicNightstand_01', 'vintage_cabinet_01', 'metal_office_desk', 'side_table_01',
];
const REAL_DIR = new URL('../assets/models/realistic/', import.meta.url).href;
const TEX_DIR = new URL('../assets/textures/', import.meta.url).href;

export const FURNITURE = [
  'loungeSofa', 'loungeChair', 'tableCoffee', 'cabinetTelevision', 'cabinetTelevisionDoors', 'televisionModern',
  'bookcaseOpen', 'bookcaseClosedDoors', 'pottedPlant', 'table', 'chair', 'sideTable',
  'kitchenCabinet', 'kitchenSink', 'kitchenStove', 'kitchenCabinetUpper', 'kitchenFridge', 'stoolBar',
  'bedDouble', 'cabinetBedDrawer', 'lampRoundTable', 'desk', 'chairDesk', 'computerScreen', 'computerKeyboard',
];

// A helicopter model, or null if the file is missing or broken (the code-built helicopter is used then).
export async function loadHeliModel(file) {
  try {
    const gltf = await new GLTFLoader().loadAsync(new URL('../assets/models/' + file, import.meta.url).href);
    return gltf.scene;
  } catch { return null; }
}

export class Furniture {
  constructor() {
    this.models = new Map();      // name -> { object, size: Vector3 }
    this.materials = new Map();   // colour -> shared material
    this.textures = null;         // { floor, wall }: { map, normalMap, roughnessMap } photo textures, or null
  }

  has(name) { return this.models.has(name); }

  // Load every model. onProgress(done, total). A model that fails to load is simply missing: the house
  // falls back to its code-built piece.
  async load(names = FURNITURE, onProgress = () => {}) {
    const loader = new GLTFLoader();
    let done = 0;
    const total = names.length + REALISTIC.length + 1;
    const tick = () => onProgress(++done, total);
    await Promise.all([
      ...names.map(async (name) => {
        try { this.add(name, (await loader.loadAsync(`${DIR}${name}.glb`)).scene); }
        catch (e) { console.warn('furniture model missing:', name, e); }
        tick();
      }),
      ...REALISTIC.map(async (name) => {
        try { this.addReal(name, (await loader.loadAsync(`${REAL_DIR}${name}.glb`)).scene); }
        catch (e) { console.warn('realistic model missing:', name, e); }
        tick();
      }),
      this.loadSurfaces().then(tick),
    ]);
  }

  // Photo textures for the floors and walls (Poly Haven laminate_floor and beige_wall_001).
  async loadSurfaces() {
    const loader = new THREE.TextureLoader();
    const get = async (file, srgb) => {
      const t = await loader.loadAsync(TEX_DIR + file);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    try {
      const set = async (id) => ({
        map: await get(`${id}_Diffuse.jpg`, true), normalMap: await get(`${id}_nor_gl.jpg`, false), roughnessMap: await get(`${id}_Rough.jpg`, false),
      });
      this.textures = { floor: await set('laminate_floor'), wall: await set('beige_wall_001') };
    } catch (e) { console.warn('surface textures missing', e); this.textures = null; }
  }

  // A material for a surface of w x h metres, one texture tile every `tile` metres. null without textures.
  surface(kind, w, h, tile = 1.2, extra = {}) {
    if (!this.textures) return null;
    const src = this.textures[kind];
    const part = (t) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(w / tile, h / tile); return c; };
    // a little self-light from the photo itself, so the rooms are not dull (the house has no bounced light)
    const map = part(src.map);
    return new THREE.MeshStandardMaterial({
      map, normalMap: part(src.normalMap), roughnessMap: part(src.roughnessMap), roughness: 1,
      emissive: '#ffffff', emissiveMap: map, emissiveIntensity: kind === 'wall' ? 0.45 : 0.15, ...extra,
    });
  }

  // A realistic model: keeps its own materials (shared by all copies), re-centred like the others.
  addReal(name, scene) {
    scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 4; } });
    this.finish(name, scene);
  }

  add(name, scene) {
    scene.updateMatrixWorld(true);
    // The kit paints with plain material colours: share one material per colour (and flatness), so the
    // house can merge the pieces into a few meshes.
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      const key = `${m.color.getHexString()}|${m.metalness > 0.3 ? 'm' : 'p'}|${m.transparent ? 't' : 'o'}`;
      if (!this.materials.has(key)) {
        this.materials.set(key, new THREE.MeshStandardMaterial({
          color: m.color, roughness: Math.max(0.55, m.roughness ?? 0.8), metalness: m.metalness > 0.3 ? 0.4 : 0,
          transparent: m.transparent, opacity: m.opacity, side: THREE.DoubleSide,
        }));
      }
      o.material = this.materials.get(key);
      o.castShadow = o.receiveShadow = true;
    });
    this.finish(name, scene);
  }

  finish(name, scene) {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const holder = new THREE.Group();
    scene.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    holder.add(scene);
    this.models.set(name, { object: holder, size });
  }

  // A copy scaled to `fit` = { w, h, d } (metres). Left out dimensions follow the average scale of those given.
  // `turn` = quarter-turns, for models whose front is not on +z. Returns a Group (origin = middle of the base).
  make(name, fit, turn = 0) {
    const m = this.models.get(name);
    if (!m) return null;
    const sx = fit.w ? fit.w / m.size.x : null, sy = fit.h ? fit.h / m.size.y : null, sz = fit.d ? fit.d / m.size.z : null;
    const given = [sx, sy, sz].filter((v) => v);
    const avg = given.reduce((a, b) => a + b, 0) / given.length;
    const g = new THREE.Group();
    const inner = m.object.clone();
    inner.scale.set(sx ?? avg, sy ?? avg, sz ?? avg);
    g.add(inner);
    g.rotation.y = (turn * Math.PI) / 2;
    const out = new THREE.Group();
    out.add(g);
    // the size it ended up with, in the output frame (width along x, depth along z)
    const size = new THREE.Vector3(m.size.x * (sx ?? avg), m.size.y * (sy ?? avg), m.size.z * (sz ?? avg));
    if (turn % 2) [size.x, size.z] = [size.z, size.x];
    out.userData.size = size;
    return out;
  }
}
