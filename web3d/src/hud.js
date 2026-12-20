// HTML heads-up display: speed, throttle, stall warning, crash count, the aim circle and nose cross
// (projected from 3D each frame), the crash flash and the debug text.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const tmp = new THREE.Vector3();

export class Hud {
  constructor() {
    this.speed = $('hud-speed');
    this.throttle = $('hud-throttle');
    this.stall = $('hud-stall');
    this.crashes = $('hud-crashes');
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

  update({ speed, throttle, stalled, crashes, ground, camera, aimPoint, nosePoint, showMarkers, mouseAim }) {
    this.set('speed', this.speed, speed.toFixed(1));
    this.set('throttle', this.throttle, Math.round(throttle * 100), (el, v) => { el.style.width = `${v}%`; });
    // One status line: stall warning in the air; landing help on the ground.
    const status = stalled ? 'STALL'
      : ground === 'slow' ? 'ON THE GROUND \u00b7 add throttle to roll, then pull up to take off'
      : ground === 'ready' ? 'ON THE GROUND \u00b7 pull up to take off' : '';
    this.set('stall', this.stall, status, (el, v) => {
      el.textContent = v;
      el.classList.toggle('on', v !== '');
      el.classList.toggle('ground', v.startsWith('ON THE GROUND'));
    });
    this.set('crashes', this.crashes, String(crashes));
    const w = window.innerWidth, h = window.innerHeight;
    if (showMarkers) {
      this.place(this.nose, nosePoint, camera, w, h);
      if (mouseAim) this.place(this.aim, aimPoint, camera, w, h); else this.aim.classList.add('hidden');
    } else {
      this.nose.classList.add('hidden');
      this.aim.classList.add('hidden');
    }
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
