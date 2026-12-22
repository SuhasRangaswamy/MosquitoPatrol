// Loads the Kenney furniture models (assets/models/furniture/*.glb, CC0) and hands out copies that
// fit a wanted size. Every model is re-centred so its origin is the middle of its base, and every
// model shares one material per colour, so the house can merge them cheaply.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';

const DIR = new URL('../assets/models/furniture/', import.meta.url).href;

// Names of the models the house uses.
export const FURNITURE = [
  'loungeSofa', 'loungeChair', 'tableCoffee', 'cabinetTelevision', 'cabinetTelevisionDoors', 'televisionModern',
  'bookcaseOpen', 'bookcaseClosedDoors', 'pottedPlant', 'table', 'chair', 'sideTable',
  'kitchenCabinet', 'kitchenSink', 'kitchenStove', 'kitchenCabinetUpper', 'kitchenFridge', 'stoolBar',
  'bedDouble', 'cabinetBedDrawer', 'lampRoundTable', 'desk', 'chairDesk', 'computerScreen', 'computerKeyboard',
];

// The helicopter model, or null if the file is missing or broken (the code-built helicopter is used then).
export async function loadHeliModel() {
  try {
    const gltf = await new GLTFLoader().loadAsync(new URL('../assets/models/heli.glb', import.meta.url).href);
    return gltf.scene;
  } catch { return null; }
}

export class Furniture {
  constructor() {
    this.models = new Map();      // name -> { object, size: Vector3 }
    this.materials = new Map();   // colour -> shared material
  }

  has(name) { return this.models.has(name); }

  // Load every model. onProgress(done, total). A model that fails to load is simply missing: the house
  // falls back to its code-built piece.
  async load(names = FURNITURE, onProgress = () => {}) {
    const loader = new GLTFLoader();
    let done = 0;
    await Promise.all(names.map(async (name) => {
      try {
        const gltf = await loader.loadAsync(`${DIR}${name}.glb`);
        this.add(name, gltf.scene);
      } catch (e) { console.warn('furniture model missing:', name, e); }
      onProgress(++done, names.length);
    }));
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
    return out;
  }
}
