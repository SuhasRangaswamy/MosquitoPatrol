// HTML heads-up display: speed, throttle, stall warning, score, the aim circle and nose cross
// and the nearest-mosquito marker (projected from 3D each frame), and the debug text.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const tmp = new THREE.Vector3();

export class Hud {
  constructor() {
    this.speed = $('hud-speed');
    this.throttle = $('hud-throttle');
    this.stall = $('hud-stall');
    this.score = $('hud-score');
    this.best = $('hud-best');
    this.targetEl = $('target');
    this.targetDist = $('target-dist');
    this.targetArrow = $('target-arrow');
    this.aim = $('aim');
    this.nose = $('nose');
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

  update({ speed, throttle, stalled, taking, assist, score, best, target, ground, camera, aimPoint, nosePoint, showMarkers, mouseAim }) {
    this.set('speed', this.speed, speed.toFixed(1));
    this.set('throttle', this.throttle, Math.round(throttle * 100), (el, v) => { el.style.width = `${v}%`; });
    // One status line: stall warning in the air; landing help on the ground.
    const status = stalled ? 'STALL'
      : ground && taking ? 'TAKING OFF\u2026'
      : ground && assist ? 'ON THE GROUND \u00b7 press TAKE OFF'
      : ground === 'slow' ? 'ON THE GROUND \u00b7 add throttle to roll, then pull up to take off'
      : ground === 'ready' ? 'ON THE GROUND \u00b7 pull up to take off' : '';
    this.set('stall', this.stall, status, (el, v) => {
      el.textContent = v;
      el.classList.toggle('on', v !== '');
      el.classList.toggle('ground', v.startsWith('ON THE GROUND') || v.startsWith('TAKING'));
    });
    this.set('score', this.score, String(score));
    this.set('best', this.best, String(best));
    const w = window.innerWidth, h = window.innerHeight;
    if (showMarkers) {
      this.place(this.nose, nosePoint, camera, w, h);
      if (mouseAim) this.place(this.aim, aimPoint, camera, w, h); else this.aim.classList.add('hidden');
      this.placeTarget(target, camera, w, h);
    } else {
      this.nose.classList.add('hidden');
      this.aim.classList.add('hidden');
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
