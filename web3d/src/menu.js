// Start / pause menu: Play (Resume), Settings, Controls. Built from the markup in index.html (#menu);
// the Settings and Controls pages are filled in here so they stay in step with settings.js.
import { settings, set, onSettingsChange, HELI_TYPES } from './settings.js';
import { HELIS } from './config.js';

const MODE_INFO = {
  beginner: {
    title: 'Beginner',
    blurb: 'Assisted. The sticks command a speed: let go and the helicopter stops and hovers by itself. Steering turns the helicopter, the machine gun bends slightly toward a mosquito close to the crosshair (rockets fly straight).',
  },
  advanced: {
    title: 'Advanced',
    blurb: 'Full helicopter handling. Tilting the body makes it drift and you brake by tilting back; climb and yaw are separate controls. No aim assist.',
  },
};

const $ = (id) => document.getElementById(id);

const SCHEME_INFO = {
  keyboard: {
    title: 'Keyboard & mouse',
    blurb: {
      beginner: 'W / S fly, A / D strafe, Q / E turn. The guns and rockets fire straight ahead, so turn and climb to line up a mosquito. Click to shoot, right-click for a rocket.',
      advanced: 'W / S and A / D tilt the helicopter, so it drifts. Q / E yaw, Space and C climb and descend. The guns fire straight ahead.',
    },
    keys: {
      beginner: [['W / S or ↑ / ↓', 'forward / back'], ['A / D', 'strafe left / right'], ['Q / E or ← / →', 'turn left / right'],
        ['Space / C', 'climb / descend (the helicopter starts on the floor: climb to take off)'], ['Mouse', 'not used for aiming: the guns are fixed to the nose, so turn and climb to aim'],
        ['Left click or F', 'machine gun (hold for rapid fire)'], ['Right click or G', 'rocket'], ['V', 'change view'], ['R', 'back to the floor'], ['Esc', 'pause']],
      advanced: [['W / S or ↑ / ↓', 'tilt forward / back (accelerate / brake)'], ['A / D', 'tilt left / right (drift sideways)'], ['Q / E or ← / →', 'yaw left / right'],
        ['Space / C', 'climb / descend'], ['Mouse', 'not used for aiming: the guns fire straight ahead'],
        ['Left click or F', 'machine gun'], ['Right click or G', 'rocket'], ['V', 'change view'], ['R', 'back to the floor'], ['Esc', 'pause']],
    },
  },
  joystick: {
    title: 'Joystick',
    blurb: {
      beginner: 'A gamepad, or the on-screen stick and lift lever. The stick flies and turns; let go and it hovers.',
      advanced: 'A gamepad, or the on-screen stick, lift lever and rudder slider. The stick tilts the helicopter, so it drifts.',
    },
    keys: {
      beginner: [['Left stick', 'forward / back, and turn left / right'], ['Right stick', 'turn left / right (the guns fire straight ahead)'], ['RT / LT or D-pad ↑ / ↓', 'climb / descend'],
        ['LB / RB', 'strafe'], ['A / X', 'machine gun'], ['B / ○', 'rocket'], ['Y / △', 'change view'], ['Back / Select', 'back to the floor'], ['Start', 'pause'],
        ['On screen', 'stick on the left, lift lever, GUN and ROCKET on the right']],
      advanced: [['Left stick', 'tilt: forward / back, sideways'], ['Right stick', 'turn left / right (the guns fire straight ahead)'], ['RT / LT or D-pad ↑ / ↓', 'climb / descend'],
        ['LB / RB', 'yaw'], ['A / X', 'machine gun'], ['B / ○', 'rocket'], ['Y / △', 'change view'], ['Back / Select', 'back to the floor'], ['Start', 'pause'],
        ['On screen', 'stick on the left, lift lever, GUN and ROCKET on the right, rudder slider at the bottom']],
    },
  },
  motion: {
    title: 'Phone motion',
    blurb: {
      beginner: 'Hold your phone in landscape like a steering wheel. Tilt the top edge away to fly forward, tilt left / right to turn. Use the lever to climb.',
      advanced: 'Tilt to tilt the helicopter (it drifts), rudder slider to yaw, lever to climb.',
    },
    keys: {
      beginner: [['Top edge away / toward you', 'fly forward / back'], ['Tilt left / right', 'turn'], ['Lever', 'climb / descend (springs back to hover)'],
        ['GUN button', 'machine gun'], ['ROCKET button', 'rocket'], ['Calibrate', 'makes the way you hold the phone now the neutral pose']],
      advanced: [['Top edge away / toward you', 'tilt forward / back'], ['Tilt left / right', 'tilt sideways (drift)'], ['Rudder slider', 'yaw'], ['Lever', 'climb / descend'],
        ['GUN button', 'machine gun'], ['ROCKET button', 'rocket'], ['Calibrate', 'makes the way you hold the phone now the neutral pose']],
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
      ? 'Paused. Your helicopter is waiting where you left it.'
      : 'Mosquitoes have got into the house! Your gunship is parked on the living-room floor: climb, then shoot them with the gun and rockets.';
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
    seg('set-heli', 'heli', HELI_TYPES.map((k) => [k, HELIS[k].label]));
    seg('set-view', 'view', [['chase', 'Behind the helicopter'], ['fpv', 'First person']]);
    seg('set-quality', 'quality', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low (faster)']]);
    $('set-sound').addEventListener('change', (e) => set('sound', e.target.checked));
    $('set-help').addEventListener('change', (e) => set('showHelp', e.target.checked));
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
    for (const b of document.querySelectorAll('#set-heli button')) {
      b.classList.toggle('on', b.dataset.value === settings.heli);
      b.setAttribute('aria-pressed', b.dataset.value === settings.heli);
    }
    for (const b of document.querySelectorAll('#set-view button')) b.classList.toggle('on', b.dataset.value === settings.view);
    for (const b of document.querySelectorAll('#set-quality button')) b.classList.toggle('on', b.dataset.value === settings.quality);
    $('set-sound').checked = settings.sound;
    $('set-help').checked = settings.showHelp;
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
