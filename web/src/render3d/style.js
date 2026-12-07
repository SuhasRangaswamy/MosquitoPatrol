// Shared palette and material helper for the stylised toy look (decision D9).
// Base colors come from the Godot version (docs/06-assets-and-rendering.md).
import * as THREE from 'three';

export const PALETTE = {
  planeRed: '#d94b4b',
  planeDarkRed: '#b53a3a',
  cream: '#f2e6c8',
  charcoal: '#2b2b2b',
  metal: '#9aa0a8',
  glass: '#bfe6ff',
  skin: '#f1c9a0',
  leather: '#7a4a2a',
};

const cache = new Map();

// Cached MeshStandardMaterial so models that share a color share a material.
export function toyMat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...extra });
    cache.set(key, m);
  }
  return m;
}
