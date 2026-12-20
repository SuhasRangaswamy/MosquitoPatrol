// Start / pause menu: Play (Resume), Settings, Controls. Built from the markup in index.html (#menu);
// the Settings and Controls pages are filled in here so they stay in step with settings.js.
import { settings, set, onSettingsChange } from './settings.js';

const MODE_INFO = {
  beginner: {
    title: 'Beginner',
    blurb: 'Assisted. One button takes off. Constant speed, no stalling, no throttle to manage. Roll is limited to 90°, pitch is free, the rudder is automatic and the wings level themselves. You steer on the ground.',
  },
  advanced: {
    title: 'Advanced',
    blurb: 'Full control of roll, pitch and yaw, each on its own, with no limits and no self-levelling. Loops, barrel rolls and inverted flight are possible.',
  },
};

const $ = (id) => document.getElementById(id);

const SCHEME_INFO = {
  keyboard: {
    title: 'Keyboard & mouse',
    blurb: {
      beginner: 'Move the mouse to steer: the plane flies toward the circle. Press T to take off. Space or click fires.',
      advanced: 'Keys for roll, pitch and yaw. The mouse is a spring-loaded stick for roll and pitch.',
    },
    keys: {
      beginner: [['T', 'take off (one button: roll, lift off and climb)'], ['Mouse', 'steer (the plane flies toward the circle); on the ground it steers the wheels'],
        ['A / D or ← / →', 'roll (and steer on the ground)'], ['↓ / ↑', 'nose up / nose down (flight-stick style)'],
        ['Space or left click', 'fire (hold for rapid fire)'], ['V', 'change view'], ['R', 'back to the floor'], ['Esc', 'pause'], ['Rudder', 'automatic']],
      advanced: [['A / D or ← / →', 'roll left / right (and steer on the ground)'], ['↓ / ↑', 'pitch: ↓ pulls the nose up'],
        ['Q / E', 'yaw (rudder) left / right (and steer on the ground)'], ['W / S', 'throttle up / down'],
        ['Mouse', 'roll (left / right) and pitch (down = pull back), springs back to centre'],
        ['Space or left click', 'fire (hold for rapid fire)'], ['V', 'change view'], ['R', 'back to the floor'], ['Esc', 'pause']],
    },
  },
  joystick: {
    title: 'Joystick',
    blurb: {
      beginner: 'A gamepad, or the on-screen joystick. The stick banks and climbs the plane; let go and it flies level.',
      advanced: 'A gamepad, or the on-screen stick and rudder slider. The stick moves roll and pitch directly; nothing levels the plane.',
    },
    keys: {
      beginner: [['Left stick', 'bank (left / right) and climb (pull back) or dive (push forward)'],
        ['B / ○', 'take off'], ['A / X', 'fire'], ['Y / △', 'change view'], ['Back / Select', 'back to the floor'], ['Start', 'pause'],
        ['On screen', 'joystick on the left, TAKE OFF in the middle, FIRE on the right'], ['Speed', 'constant'], ['Rudder', 'automatic']],
      advanced: [['Left stick', 'roll (left / right) and pitch (pull back = nose up)'], ['LB / RB', 'yaw (rudder)'],
        ['RT / LT or D-pad ↑ / ↓', 'throttle'], ['A / X', 'fire'], ['Y / △', 'change view'], ['Back / Select', 'back to the floor'], ['Start', 'pause'],
        ['On screen', 'stick on the left, throttle and FIRE on the right, rudder slider at the bottom']],
    },
  },
  motion: {
    title: 'Phone motion',
    blurb: {
      beginner: 'Hold your phone in landscape like a steering wheel. Tilt left / right to bank, tilt the top edge toward you to climb. Tap TAKE OFF to start.',
      advanced: 'Tilt for roll and pitch, rudder slider for yaw, throttle slider. Nothing levels the plane.',
    },
    keys: {
      beginner: [['Tilt left / right', 'bank and turn'], ['Top edge toward you', 'nose up'], ['Top edge away', 'nose down'],
        ['FIRE button', 'shoot'], ['TAKE OFF button', 'roll, lift off and climb'], ['Calibrate', 'makes the way you hold the phone now the neutral pose'], ['Speed', 'constant'], ['Rudder', 'automatic']],
      advanced: [['Tilt left / right', 'roll'], ['Top edge toward you / away', 'pitch up / down'], ['Rudder slider', 'yaw'],
        ['FIRE button', 'shoot'], ['Slider', 'throttle'], ['Calibrate', 'makes the way you hold the phone now the neutral pose']],
    },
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
      : 'Mosquitoes have got into the house! Your plane is parked on the living-room floor: build up speed, take off and shoot them.';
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
    $('set-auto').addEventListener('change', (e) => set('autoFire', e.target.checked));
    $('set-help').addEventListener('change', (e) => set('showHelp', e.target.checked));
    $('set-mouse').addEventListener('input', (e) => set('mouseSens', +e.target.value));
    $('set-tilt').addEventListener('input', (e) => set('tiltSens', +e.target.value));
  }

  // ---- Controls page ----
  buildControls() {
    const modes = $('mode-cards');
    for (const key of Object.keys(MODE_INFO)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset.mode = key;
      card.innerHTML = `<b>${MODE_INFO[key].title}</b><span>${MODE_INFO[key].blurb}</span>`;
      card.addEventListener('click', () => set('flightMode', key));
      modes.appendChild(card);
    }
    const box = $('scheme-cards');
    for (const key of Object.keys(SCHEME_INFO)) {
      const info = SCHEME_INFO[key];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset.scheme = key;
      card.innerHTML = `<b>${info.title}</b><span></span>`;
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
    $('set-auto').checked = settings.autoFire;
    $('set-mouse').value = settings.mouseSens;
    $('set-tilt').value = settings.tiltSens;
    for (const c of document.querySelectorAll('#scheme-cards .card')) c.classList.toggle('on', c.dataset.scheme === settings.scheme);
    for (const c of document.querySelectorAll('#mode-cards .card')) c.classList.toggle('on', c.dataset.mode === settings.flightMode);
    for (const c of document.querySelectorAll('#scheme-cards .card')) c.querySelector('span').textContent = SCHEME_INFO[c.dataset.scheme].blurb[settings.flightMode];
    const info = SCHEME_INFO[settings.scheme];
    $('scheme-keys').innerHTML = `<h3>${info.title} · ${MODE_INFO[settings.flightMode].title}</h3>` + info.keys[settings.flightMode].map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('');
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
