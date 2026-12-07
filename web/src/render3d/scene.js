// Renderer, camera and lights. World units = logical pixels; the play plane is z = 0
// and a logical point (x, y) sits at world (x, -y, 0).
import * as THREE from 'three';
import { SCREEN } from '../config.js';

export const FOV = 22;                      // degrees, vertical
// Distance at which the z = 0 plane exactly fills the 1280x720 view.
export const CAMERA_DISTANCE = (SCREEN.h / 2) / Math.tan((FOV / 2) * Math.PI / 180);
export const ROOM_DEPTH = 300;              // how far the back wall is behind the play plane

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x1a1a1a);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(FOV, SCREEN.w / SCREEN.h, 100, 6000);
  camera.position.set(SCREEN.w / 2, -SCREEN.h / 2, CAMERA_DISTANCE);
  camera.lookAt(SCREEN.w / 2, -SCREEN.h / 2, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 1.9));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sun.position.set(300, 200, 900);
  sun.target.position.set(SCREEN.w / 2, -SCREEN.h / 2, -150);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -900; c.right = 900; c.top = 700; c.bottom = -700; c.near = 100; c.far = 2500;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 1.5;
  scene.add(sun, sun.target);

  return { renderer, scene, camera, sun };
}
