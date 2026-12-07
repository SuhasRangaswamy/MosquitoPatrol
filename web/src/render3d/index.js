// 3D renderer. Same interface a 2D renderer would have: resize(), draw(), dispose().
// Rejects if WebGL2 is unavailable, so the caller can fall back to 2D.
import { createScene } from './scene.js';
import { createRoom } from './room3d.js';
import { createPlane } from './plane3d.js';
import { createMosquitoes } from './mosquito3d.js';
import { createBullets } from './bullets3d.js';
import { createEffects } from './effects3d.js';

// Quality levels: 0 = full, 1 = no shadows, 2 = no shadows and pixel ratio 1.
const QUALITY = [
  { shadows: true, maxDpr: 2 },
  { shadows: false, maxDpr: 1.5 },
  { shadows: false, maxDpr: 1 },
];

const yieldToBrowser = () => new Promise((r) => setTimeout(r, 0)); // not rAF: it stops in hidden tabs

export async function createRenderer3d(canvas, { onContextLost, onContextRestored, onProgress = () => {} } = {}) {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2 is not available');
  const step = async (p) => { onProgress(p); await yieldToBrowser(); };

  await step(0.05);
  const { renderer, scene, camera, sun } = createScene(canvas);
  await step(0.2);
  scene.add(createRoom());
  await step(0.5);
  const plane = createPlane();
  scene.add(plane);
  await step(0.65);
  const bullets = createBullets();
  const mosquitoes = createMosquitoes();
  const effects = createEffects(camera);
  scene.add(bullets, mosquitoes, effects.object);
  await step(0.8);

  let size = { w: 1280, h: 720, dpr: 1 };
  let quality = 0;
  let lost = false;

  function applyQuality(q) {
    quality = q;
    const cfg = QUALITY[q];
    sun.castShadow = cfg.shadows;
    renderer.shadowMap.enabled = cfg.shadows;
    scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => { m.needsUpdate = true; });
    });
    renderer.setPixelRatio(Math.min(size.dpr, cfg.maxDpr));
    renderer.setSize(size.w, size.h, false);
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();               // lets the browser try to restore the context
    lost = true;
    if (onContextLost) onContextLost();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;                     // three.js re-creates its GPU resources on the next render
    if (onContextRestored) onContextRestored();
  });

  // Compile every shader now so the first frames do not stutter.
  renderer.compile(scene, camera);
  await step(1);

  return {
    get quality() { return quality; },
    setQuality: applyQuality,

    resize(cssW, cssH, dpr) {
      size = { w: cssW, h: cssH, dpr };
      renderer.setPixelRatio(Math.min(dpr, QUALITY[quality].maxDpr));
      renderer.setSize(cssW, cssH, false);
    },

    draw(game, dt) {
      if (lost) return;
      for (const e of game.events) {
        effects.burst(e.type, e.x, e.y);
        if (e.type === 'hit') effects.shake(16, 0.4);
      }
      plane.userData.update(game.player, dt, game.playing);
      bullets.userData.update(game.bullets);
      mosquitoes.userData.update(game.mosquitoes);
      effects.update(dt);
      renderer.render(scene, camera);
    },

    stats() {
      const i = renderer.info;
      return { calls: i.render.calls, triangles: i.render.triangles,
        geometries: i.memory.geometries, textures: i.memory.textures };
    },

    dispose() {
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((mt) => { if (mt.map) mt.map.dispose(); mt.dispose(); });
        }
      });
      renderer.dispose();
    },
  };
}
