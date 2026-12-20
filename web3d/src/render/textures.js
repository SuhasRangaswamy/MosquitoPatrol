// Textures painted on canvases at start-up (no image files). Adapted from web/src/render3d/room3d.js.
import * as THREE from 'three';

export function canvasTex(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 8;
  return t;
}

// Wood floor: 8 planks per tile. One tile covers 1.6 m x 1.6 m (planks 20 cm wide).
export const plankTexture = () => canvasTex(512, 512, (g) => {
  const shades = ['#8b5a2b', '#85552a', '#936133', '#8e5d2e', '#87582c'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = shades[i % shades.length];
    g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let k = 0; k < 6; k++) g.fillRect(0, i * 64 + 8 + k * 9, 512, 1);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, i * 64, 512, 2);
    const off = (i * 157) % 256 + 30;
    g.fillRect(off, i * 64, 2, 64);
    g.fillRect((off + 256) % 512, i * 64, 2, 64);
  }
}, { repeat: [1, 1] });

// Striped wallpaper. One tile is 0.64 m wide (repeat set by the wall size).
export const wallpaperTexture = (base = '#e8d9b5') => canvasTex(256, 64, (g) => {
  g.fillStyle = base; g.fillRect(0, 0, 256, 64);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(120,80,30,0.08)';
  g.fillRect(126, 0, 4, 64);
}, { repeat: [1, 1] });

export const glowTexture = () => canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,140,0.55)'); gr.addColorStop(1, 'rgba(255,214,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

// What you see through the window: sky, sun, clouds, hills and a tree.
export const viewTexture = () => canvasTex(512, 384, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#6fb6e8'); sky.addColorStop(1, '#d6eefc');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const sun = g.createRadialGradient(380, 80, 6, 380, 80, 80);
  sun.addColorStop(0, '#fffbe0'); sun.addColorStop(0.35, 'rgba(255,244,190,0.9)'); sun.addColorStop(1, 'rgba(255,244,190,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [x, y, r] of [[120, 90, 30], [156, 82, 38], [196, 94, 26], [300, 160, 22], [332, 156, 30]]) {
    g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.8, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#86b98a';
  g.beginPath(); g.moveTo(0, 270); g.quadraticCurveTo(140, 200, 280, 270); g.quadraticCurveTo(400, 215, 512, 262); g.lineTo(512, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#5da15f';
  g.beginPath(); g.moveTo(0, 314); g.quadraticCurveTo(220, 250, 512, 320); g.lineTo(512, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#6b4a2b'; g.fillRect(104, 214, 16, 96);
  g.fillStyle = '#3f8a43'; g.beginPath(); g.arc(112, 192, 48, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4fa354'; g.beginPath(); g.arc(92, 204, 26, 0, Math.PI * 2); g.fill();
});

export const rugTexture = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#2f6f73'; g.fillRect(0, 0, 256, 256);
  const rings = [[124, '#c9553f'], [112, '#f2e6c8'], [96, '#2f6f73'], [64, '#f2e6c8'], [54, '#c9553f'], [30, '#2f6f73']];
  for (const [r, col] of rings) { g.fillStyle = col; g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.fill(); }
});

// A simple painting: hills under a sun.
export const paintingTexture = () => canvasTex(256, 192, (g, w, h) => {
  g.fillStyle = '#e6c35c'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9604a'; g.beginPath(); g.arc(180, 60, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8fb878'; g.beginPath(); g.moveTo(0, 130); g.quadraticCurveTo(110, 70, 256, 140); g.lineTo(256, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#6a9c5a'; g.beginPath(); g.moveTo(0, 165); g.quadraticCurveTo(150, 120, 256, 170); g.lineTo(256, h); g.lineTo(0, h); g.fill();
});

// TV screen with a soft picture (so the TV is not a black hole).
export const screenTexture = () => canvasTex(256, 144, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, '#1c2a44'); gr.addColorStop(1, '#3b5f8a');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(90, 0); g.lineTo(30, h); g.lineTo(0, h); g.fill();
});
