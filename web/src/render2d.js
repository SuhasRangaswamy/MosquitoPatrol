// Canvas 2D renderer: room, entities and HUD. Port of the _draw() functions in the Godot scripts.
import { SCREEN, FLOOR_Y, PLAYER, BULLET, MOSQUITO } from './config.js';

function rect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function line(ctx, x0, y0, x1, y1, w, color) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}
function poly(ctx, pts, color) {
  ctx.fillStyle = color; ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}

export function drawRoom(ctx) {
  rect(ctx, 0, 0, SCREEN.w, SCREEN.h, '#e8d9b5');                     // wall
  rect(ctx, 0, FLOOR_Y, SCREEN.w, SCREEN.h - FLOOR_Y, '#8b5a2b');   // floor
  rect(ctx, 0, FLOOR_Y - 8, SCREEN.w, 8, '#5c3a1a');                 // skirting
  rect(ctx, 820, 110, 260, 220, '#6b4a2b');                          // window frame
  rect(ctx, 832, 122, 236, 196, '#9fd3f0');                          // window glass
  line(ctx, 950, 122, 950, 318, 8, '#6b4a2b');
  line(ctx, 832, 220, 1068, 220, 8, '#6b4a2b');
  rect(ctx, 360, 120, 180, 120, '#b04a4a');                          // picture
  rect(ctx, 370, 130, 160, 100, '#e6c35c');
  rect(ctx, 60, 520, 300, 100, '#4a6fa5');                           // sofa
  rect(ctx, 60, 470, 300, 60, '#3b5987');
}

function drawPlane(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  poly(ctx, [[50, 0], [10, -14], [-40, -14], [-50, -4], [-40, 14], [10, 14]], '#d94b4b'); // body
  poly(ctx, [[0, 0], [-25, -40], [-10, -40], [20, 0]], '#b53a3a');                       // wing
  poly(ctx, [[-40, -14], [-52, -34], [-42, -34], [-28, -14]], '#b53a3a');                 // tail
  circle(ctx, 25, -6, 6, '#bfe6ff');                                                      // cockpit
  line(ctx, 54, -14, 54, 14, 4, '#333333');                                               // propeller
  ctx.restore();
}

function drawMosquito(ctx, m) {
  const flap = Math.floor(m.t * 2) % 2 === 0 ? 14 : 8;
  ctx.save();
  ctx.translate(m.x, m.y);
  circle(ctx, 0, 0, 12, '#2b2b2b');                    // body
  circle(ctx, -14, 0, 7, '#2b2b2b');                   // head
  line(ctx, -20, 3, -32, 8, 2, '#2b2b2b');             // proboscis
  line(ctx, 0, -8, 6, -8 - flap, 5, '#ffffff');        // wing
  line(ctx, -4, 12, -8, 24, 2, '#2b2b2b');             // legs
  line(ctx, 4, 12, 8, 24, 2, '#2b2b2b');
  ctx.restore();
}

function text(ctx, str, x, y, size, align) {
  ctx.font = `bold ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#000';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = '#fff';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, g) {
  text(ctx, `Score: ${g.score}`, 24, 37, 36, 'left');
  text(ctx, `Lives: ${'♥'.repeat(Math.max(g.lives, 0))}`, SCREEN.w - 24, 37, 36, 'right');
  if (!g.playing) {
    const cy = SCREEN.h / 2;
    text(ctx, 'GAME OVER', SCREEN.w / 2, cy - 70, 56, 'center');
    text(ctx, `Score: ${g.score}   Best: ${g.highScore}`, SCREEN.w / 2, cy, 56, 'center');
    text(ctx, 'Tap to play again', SCREEN.w / 2, cy + 110, 56, 'center');
  }
}

export function drawDebug(ctx, g, fps, extra = '') {
  ctx.lineWidth = 2; ctx.strokeStyle = '#0f0';
  const ring = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); };
  ring(g.player.x, g.player.y, PLAYER.radius);
  g.bullets.forEach((b) => ring(b.x, b.y, BULLET.radius));
  g.mosquitoes.forEach((m) => ring(m.x, m.y, MOSQUITO.radius));
  ctx.font = '20px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000';
  ctx.fillText(`${fps.toFixed(0)} fps  t=${g.elapsed.toFixed(1)}s ${extra}`, 24, 80);
}

// Full flat scene (the 2D renderer).
export function render(ctx, g, debug, fps) {
  drawRoom(ctx);
  for (const b of g.bullets) circle(ctx, b.x, b.y, BULLET.radius, '#ffd84a');
  drawPlane(ctx, g.player);
  for (const m of g.mosquitoes) drawMosquito(ctx, m);
  drawHud(ctx, g);
  if (debug) drawDebug(ctx, g, fps);
}

// Overlay only (used on top of the 3D view): HUD and debug circles on a transparent canvas.
export function renderOverlay(ctx, g, debug, fps, extra = '') {
  ctx.clearRect(0, 0, SCREEN.w, SCREEN.h);
  drawHud(ctx, g);
  if (debug) drawDebug(ctx, g, fps, extra);
}
