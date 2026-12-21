// HTML heads-up display: speed, altitude, rockets, score, the crosshair
// and the nearest-mosquito marker (projected from 3D each frame), and the debug text.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const tmp = new THREE.Vector3();

export class Hud {
  constructor() {
    this.speed = $('hud-speed');
    this.alt = $('hud-alt');
    this.rockets = $('hud-rockets');
    this.status = $('hud-status');
    this.score = $('hud-score');
    this.best = $('hud-best');
    this.targetEl = $('target');
    this.targetDist = $('target-dist');
    this.targetArrow = $('target-arrow');
    this.cross = $('nose');
    this.flashEl = $('flash');
    this.debugText = $('debug-text');
    this.help = $('help');
    this.last = {};
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyH') this.help.classList.toggle('hidden'); });
  }

  // Write text only when it changes (cheap DOM updates).
  set(key, el, value, apply) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply ? apply(el, value) : (el.textContent = value);
  }

  // Place a marker at the screen position of a world point; hide it if the point is behind the camera.
  place(el, point, camera, w, h) {
    tmp.copy(point).project(camera);
    if (tmp.z > 1 || tmp.z < -1) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)`;
  }

  update({ speed, altitude, rockets, maxRockets, onGround, score, best, target, camera, aimPoint, showMarkers }) {
    this.set('speed', this.speed, speed.toFixed(1));
    this.set('alt', this.alt, Math.max(0, altitude).toFixed(1));
    this.set('rockets', this.rockets, rockets, (el, v) => { el.textContent = '\u25B0'.repeat(v) + '\u25B1'.repeat(maxRockets - v); });
    const status = onGround ? 'ON THE FLOOR \u00b7 climb to take off' : '';
    this.set('status', this.status, status, (el, v) => { el.textContent = v; el.classList.toggle('on', v !== ''); });
    this.set('score', this.score, String(score));
    this.set('best', this.best, String(best));
    const w = window.innerWidth, h = window.innerHeight;
    if (showMarkers) {
      this.place(this.cross, aimPoint, camera, w, h);
      this.placeTarget(target, camera, w, h);
    } else {
      this.cross.classList.add('hidden');
      this.targetEl.classList.add('hidden');
    }
  }

  // A red ring on the nearest mosquito, or an arrow at the screen edge pointing toward it.
  placeTarget(point, camera, w, h) {
    if (!point) { this.targetEl.classList.add('hidden'); return; }
    tmp.copy(point).project(camera);
    const behind = tmp.z > 1;
    let x = tmp.x, y = tmp.y;
    if (behind) { x = -x; y = -y; }
    const onScreen = !behind && Math.abs(x) < 0.94 && Math.abs(y) < 0.9;
    this.targetEl.classList.remove('hidden');
    this.targetEl.classList.toggle('on-screen', onScreen);
    if (!onScreen) {
      const k = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.72, 1e-4);   // pull to the edge of the screen
      x = (x / k); y = (y / k);
      this.targetArrow.style.transform = `rotate(${Math.atan2(-y, x)}rad)`;
    }
    this.targetEl.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px)`;
    this.set('dist', this.targetDist, `${camera.position.distanceTo(point).toFixed(1)} m`);
  }

  flash() {
    this.flashEl.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => this.flashEl.classList.remove('on')));
  }

  // The key reminder line at the bottom (html), hidden when `show` is false.
  setHelp(html, show) {
    this.help.innerHTML = html;
    this.help.classList.toggle('hidden', !show);
  }

  debug(text) { this.debugText.textContent = text; }
}
