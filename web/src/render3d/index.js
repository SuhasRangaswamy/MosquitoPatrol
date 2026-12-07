// 3D renderer. Same interface a 2D renderer would have: resize(), draw(), dispose().
// Throws if WebGL2 is unavailable, so the caller can fall back to 2D.
import { createScene } from './scene.js';
import { createRoom } from './room3d.js';
import { createPlane } from './plane3d.js';
import { createMosquito } from './mosquito3d.js';
import { createBullets } from './bullets3d.js';

export function createRenderer3d(canvas, { onContextLost } = {}) {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2 is not available');
  const { renderer, scene, camera } = createScene(canvas);

  scene.add(createRoom());
  const plane = createPlane();
  const bullets = createBullets();
  scene.add(plane, bullets);

  const mosquitoGroups = new Map(); // game Mosquito -> THREE.Group

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (onContextLost) onContextLost();
  });

  return {
    resize(cssW, cssH, dpr) {
      renderer.setPixelRatio(Math.min(dpr, 2));
      renderer.setSize(cssW, cssH, false);
    },

    draw(game, dt) {
      plane.userData.update(game.player, dt, game.playing);
      bullets.userData.update(game.bullets);

      const live = new Set(game.mosquitoes);
      for (const [m, g] of mosquitoGroups) {
        if (!live.has(m)) { scene.remove(g); mosquitoGroups.delete(m); }
      }
      for (const m of game.mosquitoes) {
        let g = mosquitoGroups.get(m);
        if (!g) { g = createMosquito(); mosquitoGroups.set(m, g); scene.add(g); }
        g.userData.update(m);
      }
      renderer.render(scene, camera);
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
