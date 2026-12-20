// Start / pause menu: Play (Resume), Settings, Controls. Built from the markup in index.html (#menu);
// the Settings and Controls pages are filled in here so they stay in step with settings.js.
import { settings, set, onSettingsChange } from './settings.js';

const $ = (id) => document.getElementById(id);

const SCHEME_INFO = {
  keyboard: {
    title: 'Keyboard & mouse',
    blurb: 'Move the mouse to steer: the plane flies toward the circle. Keys for throttle and direct control.',
    keys: [['Mouse', 'steer (the plane flies toward the circle)'], ['W / S', 'throttle up / down'],
      ['A / D or ← / →', 'roll'], ['↓ / ↑', 'nose up / nose down (flight-stick style)'], ['Q / E', 'rudder'],
      ['V', 'change view'], ['R', 'back to the floor'], ['Esc', 'pause']],
  },
  joystick: {
    title: 'Joystick',
    blurb: 'A gamepad, or the on-screen joystick (drag it with a finger or the mouse). The stick banks and climbs the plane; let go and it flies level.',
    keys: [['Left stick', 'bank (left / right) and climb (pull back) or dive (push forward)'],
      ['RT / LT or D-pad ↑ / ↓', 'throttle'], ['LB / RB', 'rudder'], ['Y / △', 'change view'],
      ['Back / Select', 'back to the floor'], ['Start', 'pause'],
      ['On screen', 'joystick on the left, throttle slider on the right']],
  },
  motion: {
    title: 'Phone motion',
    blurb: 'Hold your phone in landscape like a steering wheel. Tilt left / right to bank, tilt the top edge toward you to climb. The throttle is the slider on the right.',
    keys: [['Tilt left / right', 'bank and turn'], ['Top edge toward you', 'nose up'], ['Top edge away', 'nose down'],
      ['Slider', 'throttle'], ['Calibrate', 'makes the way you hold the phone now the neutral pose'],
      ['Keys', 'still work (W / S throttle, arrows)']],
  },
};

export class Menu {
  // hooks: { play(), restart(), motion, pad }
  constructor(hooks) {
    this.hooks = hooks;
    this.el = $('menu');
    this.paused = false;
    this.screens = { main: $('menu-main'), settings: $('menu-settings'), controls: $('menu-controls') };
    this.playBtn = $('menu-play');
    this.subtitle = $('menu-sub');

    this.playBtn.addEventListener('click', () => hooks.play());
    $('menu-restart').addEventListener('click', () => hooks.restart());
    $('menu-open-settings').addEventListener('click', () => this.go('settings'));
    $('menu-open-controls').addEventListener('click', () => this.go('controls'));
    for (const b of document.querySelectorAll('.menu-back')) b.addEventListener('click', () => this.go('main'));

    this.buildSettings();
    this.buildControls();
    onSettingsChange(() => this.sync());
    hooks.motion.onChange = () => this.syncStatus();
    setInterval(() => { if (this.visible && this.current === 'controls') this.syncStatus(); }, 700);   // gamepad plugged in later
    this.go('main');
  }

  get visible() { return !this.el.classList.contains('hidden'); }

  show(paused) {
    this.paused = paused;
    this.playBtn.textContent = paused ? 'Resume' : 'Play';
    $('menu-restart').classList.toggle('hidden', !paused);
    this.subtitle.textContent = paused
      ? 'Paused. Your plane is waiting where you left it.'
      : 'Your plane is parked on the living-room floor. Build up speed, then pull up to take off.';
    this.el.classList.remove('hidden');
    this.go('main');
  }

  hide() { this.el.classList.add('hidden'); }

  go(name) {
    this.current = name;
    for (const [k, el] of Object.entries(this.screens)) el.classList.toggle('hidden', k !== name);
    $('menu-title').classList.toggle('small', name !== 'main');
    this.el.classList.toggle('home', name === 'main');
    this.sync();
  }

  // ---- Settings page ----
  buildSettings() {
    const seg = (id, key, options) => {
      const box = $(id);
      options.forEach(([value, label]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label; b.dataset.value = value;
        b.addEventListener('click', () => set(key, value));
        box.appendChild(b);
      });
    };
    seg('set-view', 'view', [['chase', 'Behind the plane'], ['fpv', 'First person']]);
    $('set-pull').addEventListener('change', (e) => set('pullBack', e.target.checked));
    $('set-help').addEventListener('change', (e) => set('showHelp', e.target.checked));
    $('set-mouse').addEventListener('input', (e) => set('mouseSens', +e.target.value));
    $('set-tilt').addEventListener('input', (e) => set('tiltSens', +e.target.value));
  }

  // ---- Controls page ----
  buildControls() {
    const box = $('scheme-cards');
    for (const key of Object.keys(SCHEME_INFO)) {
      const info = SCHEME_INFO[key];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset.scheme = key;
      card.innerHTML = `<b>${info.title}</b><span>${info.blurb}</span>`;
      card.addEventListener('click', () => {
        set('scheme', key);
        if (key === 'motion') this.hooks.motion.enable();     // a click is needed for the iOS permission prompt
      });
      box.appendChild(card);
    }
    $('btn-enable-motion').addEventListener('click', () => this.hooks.motion.enable());
  }

  sync() {
    for (const b of document.querySelectorAll('#set-view button')) b.classList.toggle('on', b.dataset.value === settings.view);
    $('set-pull').checked = settings.pullBack;
    $('set-help').checked = settings.showHelp;
    $('set-mouse').value = settings.mouseSens;
    $('set-tilt').value = settings.tiltSens;
    for (const c of document.querySelectorAll('#scheme-cards .card')) c.classList.toggle('on', c.dataset.scheme === settings.scheme);
    const info = SCHEME_INFO[settings.scheme];
    $('scheme-keys').innerHTML = `<h3>${info.title}</h3>` + info.keys.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('');
    this.syncStatus();
  }

  syncStatus() {
    const s = settings.scheme, el = $('scheme-status');
    const motionBtn = $('btn-enable-motion');
    motionBtn.classList.toggle('hidden', s !== 'motion');
    if (s === 'motion') el.textContent = this.hooks.motion.label();
    else if (s === 'joystick') {
      const pad = this.hooks.pad.poll();
      el.textContent = pad.connected ? `Gamepad found: ${pad.name}` : 'No gamepad found (press a button on it). The on-screen joystick works without one.';
    } else el.textContent = '';
  }
}
