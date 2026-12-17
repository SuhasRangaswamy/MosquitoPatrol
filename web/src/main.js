// Boot: loading screen, renderer choice, canvas scaling (fills the window; bars only at extreme shapes), game loop, input wiring.
//   ?renderer=2d   force the flat Canvas 2D version
//   ?quality=0|1|2 lock the 3D quality (0 full, 1 no shadows, 2 also pixel ratio 1); default is automatic
//   ?seed=123      repeatable spawns        ?debug   hit circles, FPS, draw calls
import { SCREEN, VIEW_W } from './config.js';
import { Game, makeRng } from './game.js';
import { Input } from './input.js';
import { render, renderOverlay } from './render2d.js';
import { initFullscreen } from './fullscreen.js';

const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? parseInt(params.get('seed'), 10) : null;
const debug = params.has('debug');
const lockedQuality = params.has('quality') ? Math.min(2, Math.max(0, parseInt(params.get('quality'), 10) || 0)) : null;

const canvas = document.getElementById('game');   // 2D canvas: whole scene in 2D mode, HUD overlay in 3D mode
const ctx = canvas.getContext('2d');
const game = new Game(makeRng(Number.isFinite(seed) ? seed : null));
const input = new Input(canvas);

input.onPress = (x, y) => {
  if (!game.playing) game.start();
  else game.player.setTarget(x, y);
};
input.onMove = (x, y) => { if (game.playing) game.player.setTarget(x, y); };

initFullscreen(document.getElementById('fullscreen'));

// ---- loading screen ----
const loadingEl = document.getElementById('loading');
const loadingFill = document.getElementById('loading-fill');
const loadingLabel = document.getElementById('loading-label');
const setProgress = (p, label) => {
  loadingFill.style.width = `${Math.round(p * 100)}%`;
  if (label) loadingLabel.textContent = label;
};
const hideLoading = () => loadingEl.remove();

// ---- renderer selection: 3D unless asked otherwise or unavailable ----
let r3d = null;
let glCanvas = null;
let lostTimer = 0;

function use2d(reason) {
  if (reason) console.warn('Using the 2D renderer:', reason);
  clearTimeout(lostTimer);
  if (r3d) { r3d.dispose(); r3d = null; }
  if (glCanvas) { glCanvas.remove(); glCanvas = null; }
  resize();
}

async function init3d() {
  if (params.get('renderer') === '2d') return;
  try {
    setProgress(0, 'Loading 3D…');
    const { createRenderer3d } = await import('./render3d/index.js');
    glCanvas = document.createElement('canvas');
    document.body.insertBefore(glCanvas, canvas);   // behind the overlay
    glCanvas.style.pointerEvents = 'none';
    r3d = await createRenderer3d(glCanvas, {
      onProgress: (p) => setProgress(0.15 + p * 0.85),
      onContextLost: () => {
        // The browser may restore the context; if it does not within 3 s, switch to 2D.
        lostTimer = setTimeout(() => use2d('WebGL context was lost and not restored'), 3000);
      },
      onContextRestored: () => clearTimeout(lostTimer),
    });
    if (lockedQuality !== null) r3d.setQuality(lockedQuality);
  } catch (err) {
    use2d(err && err.message ? err.message : String(err));
  }
}

function place(el, left, top, w, h) {
  el.style.width = `${w}px`; el.style.height = `${h}px`;
  el.style.left = `${left}px`; el.style.top = `${top}px`;
}

function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  // The view is always SCREEN.h tall; its width follows the window's shape (within VIEW_W), so the
  // game fills the available area. Only extreme shapes get bars.
  SCREEN.w = Math.round(Math.min(VIEW_W.max, Math.max(VIEW_W.min, (SCREEN.h * vw) / Math.max(vh, 1))));
  const scale = Math.min(vw / SCREEN.w, vh / SCREEN.h);
  const cssW = SCREEN.w * scale, cssH = SCREEN.h * scale;
  const left = (vw - cssW) / 2, top = (vh - cssH) / 2;
  const dpr = window.devicePixelRatio || 1;
  place(canvas, left, top, cssW, cssH);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  // Draw in logical 1280x720 coordinates regardless of the backing-store size.
  ctx.setTransform(canvas.width / SCREEN.w, 0, 0, canvas.height / SCREEN.h, 0, 0);
  if (glCanvas && r3d) { place(glCanvas, left, top, cssW, cssH); r3d.resize(cssW, cssH, dpr); }
}
window.addEventListener('resize', resize);

await init3d();
resize();
setProgress(1);
hideLoading();

// ---- game loop with automatic quality ----
let last = performance.now();
let fps = 60;
let paused = false;
let winTime = 0, winFrames = 0, slowWindows = 0;

document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  last = performance.now();                 // no jump when coming back
  winTime = winFrames = slowWindows = 0;
});

// Every 2 s of play, measure the average frame rate; two slow windows in a row lower the quality one step.
function watchFrameRate(rawDt) {
  if (!r3d || lockedQuality !== null || rawDt <= 0 || rawDt > 0.25) return;
  winTime += rawDt; winFrames++;
  if (winTime < 2) return;
  const avg = winFrames / winTime;
  slowWindows = avg < 45 ? slowWindows + 1 : 0;
  if (slowWindows >= 2 && r3d.quality < 2) {
    r3d.setQuality(r3d.quality + 1);
    console.info(`Average ${avg.toFixed(0)} fps: lowering 3D quality to ${r3d.quality}`);
    slowWindows = 0;
  }
  winTime = winFrames = 0;
}

let failures = 0;          // consecutive frames that threw
let lastError = '';

function frame(now) {
  requestAnimationFrame(frame);             // schedule first: an error can never stop the loop
  const rawDt = (now - last) / 1000;
  const dt = Math.max(0, Math.min(rawDt, 0.05)); // rAF time can precede `last` on the first frame
  last = now;
  if (dt > 0) fps += (1 / dt - fps) * 0.1;
  if (paused) return;
  try {
    watchFrameRate(rawDt);
    game.update(dt);
    if (r3d) {
      r3d.draw(game, dt);
      let extra = '';
      if (debug) { const s = r3d.stats(); extra = `q${r3d.quality} ${s.calls} calls ${s.triangles} tris`; }
      renderOverlay(ctx, game, debug, fps, extra);
    } else render(ctx, game, debug, fps);
    failures = 0;
  } catch (err) {
    const msg = err && err.stack ? err.stack : String(err);
    if (msg !== lastError) { console.error('Frame error:', err); lastError = msg; }
    // A broken 3D renderer must not freeze the game: after 3 bad frames in a row, switch to 2D.
    if (++failures >= 3 && r3d) { failures = 0; use2d('3D renderer failed: ' + (err && err.message ? err.message : err)); }
  } finally {
    game.events.length = 0;
  }
}
requestAnimationFrame(frame);

window.__game = game;                        // handy for DevTools and smoke tests
window.__renderer = () => (r3d ? '3d' : '2d');
window.__r3d = () => r3d;
