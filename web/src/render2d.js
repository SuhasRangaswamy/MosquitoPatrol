// Canvas 2D renderer: room, entities and HUD. Port of the _draw() functions in the Godot scripts.
import { SCREEN, DESIGN_W, FLOOR_Y, PLAYER, BULLET, MOSQUITO, MISSILE, STREAK } from './config.js';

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
  ctx.save();
  ctx.translate((SCREEN.w - DESIGN_W) / 2, 0);                       // furniture stays centred as the view widens
  rect(ctx, 820, 110, 260, 220, '#6b4a2b');                          // window frame
  rect(ctx, 832, 122, 236, 196, '#9fd3f0');                          // window glass
  line(ctx, 950, 122, 950, 318, 8, '#6b4a2b');
  line(ctx, 832, 220, 1068, 220, 8, '#6b4a2b');
  rect(ctx, 360, 120, 180, 120, '#b04a4a');                          // picture
  rect(ctx, 370, 130, 160, 100, '#e6c35c');
  rect(ctx, 60, 520, 300, 100, '#4a6fa5');                           // sofa
  rect(ctx, 60, 470, 300, 60, '#3b5987');
  ctx.restore();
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
  ctx.scale(0.5, 0.5);                                                                      // half size
  ctx.fillStyle = '#3a3430';
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 7, 0, 0, Math.PI * 2); ctx.fill();                  // thorax
  ctx.beginPath(); ctx.ellipse(20, 3, 20, 4, 0.12, 0, Math.PI * 2); ctx.fill();             // long thin abdomen
  circle(ctx, -12, 0, 5, '#2b2b2b');                                                        // head
  line(ctx, -16, 1, -36, 6, 1.5, '#2b2b2b');                                                // long proboscis
  line(ctx, 0, -5, 26, -5 - flap, 4, 'rgba(235,242,250,0.8)');                              // slim wing
  for (const [x, k, f] of [[-4, -8, -14], [2, 0, 6], [8, 12, 26]]) {                        // long legs
    line(ctx, x, 5, x + k, 14, 1.2, '#2b2b2b'); line(ctx, x + k, 14, x + f, 30, 1, '#2b2b2b');
  }
  ctx.restore();
}

function drawMissile(ctx, ms) {
  ctx.save();
  ctx.translate(ms.x, ms.y);
  ctx.rotate(ms.a);
  if (ms.ignited) {                                    // flame
    poly(ctx, [[-14, -3], [-30 - Math.random() * 8, 0], [-14, 3]], '#ffb030');
  }
  poly(ctx, [[-14, -4], [10, -4], [18, 0], [10, 4], [-14, 4]], '#f2f2f2');           // body
  poly(ctx, [[10, -4], [18, 0], [10, 4]], '#d94b4b');                                // nose
  poly(ctx, [[-14, -4], [-20, -9], [-8, -4]], '#d94b4b');                            // fins
  poly(ctx, [[-14, 4], [-20, 9], [-8, 4]], '#d94b4b');
  ctx.restore();
}

// Blast rings for the flat renderer only (the 3D renderer has its own effects).
const blasts2d = [];
function noteBlasts(g) {
  for (const e of g.events) if (e.type === 'blast') blasts2d.push({ x: e.x, y: e.y, r: e.r, t0: performance.now() });
}
function drawBlasts(ctx) {
  const now = performance.now();
  for (let i = blasts2d.length - 1; i >= 0; i--) {
    const b = blasts2d[i], k = (now - b.t0) / 350;
    if (k >= 1) { blasts2d.splice(i, 1); continue; }
    ctx.globalAlpha = 1 - k;
    circle(ctx, b.x, b.y, b.r * (0.3 + 0.7 * k), '#ffb030');
    ctx.globalAlpha = 1;
  }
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

// Under the score: kill-streak pips while on the gun, a draining timer while on missiles.
function drawWeaponHud(ctx, g) {
  ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (g.weapon === 'missile') {
    const left = Math.max(0, g.weaponTime) / STREAK.missileTime;
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 120);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(24, 68, 190, 18);
    ctx.fillStyle = `rgba(255,${Math.round(150 + 80 * pulse)},60,1)`; ctx.fillRect(26, 70, 186 * left, 14);
    ctx.fillStyle = '#fff'; ctx.fillText(`MISSILES  ${Math.max(0, g.weaponTime).toFixed(1)}s`, 224, 78);
  } else {
    for (let i = 0; i < STREAK.kills; i++) {
      ctx.fillStyle = i < g.streak ? '#ffd84a' : 'rgba(0,0,0,0.55)';
      ctx.fillRect(24 + i * 34, 68, 28, 14);
    }
    ctx.fillStyle = '#fff'; ctx.fillText(g.streak ? `${g.streak} IN A ROW` : 'MISSILES AT ' + STREAK.kills, 24 + STREAK.kills * 34 + 6, 75);
  }
}

export function drawHud(ctx, g) {
  text(ctx, `Score: ${g.score}`, 24, 37, 36, 'left');
  text(ctx, `Lives: ${'♥'.repeat(Math.max(g.lives, 0))}`, SCREEN.w - 24, 37, 36, 'right');
  if (g.playing) drawWeaponHud(ctx, g);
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
  g.missiles.forEach((ms) => ring(ms.x, ms.y, MISSILE.radius));
  ctx.font = '20px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000';
  ctx.fillText(`${fps.toFixed(0)} fps  t=${g.elapsed.toFixed(1)}s ${extra}`, 24, 112);
}

// Full flat scene (the 2D renderer).
export function render(ctx, g, debug, fps) {
  drawRoom(ctx);
  for (const b of g.bullets) circle(ctx, b.x, b.y, BULLET.radius, '#ffd84a');
  for (const ms of g.missiles) drawMissile(ctx, ms);
  drawPlane(ctx, g.player);
  for (const m of g.mosquitoes) drawMosquito(ctx, m);
  noteBlasts(g);
  drawBlasts(ctx);
  drawHud(ctx, g);
  if (debug) drawDebug(ctx, g, fps);
}

// Overlay only (used on top of the 3D view): HUD and debug circles on a transparent canvas.
export function renderOverlay(ctx, g, debug, fps, extra = '') {
  ctx.clearRect(0, 0, SCREEN.w, SCREEN.h);
  drawHud(ctx, g);
  if (debug) drawDebug(ctx, g, fps, extra);
}
