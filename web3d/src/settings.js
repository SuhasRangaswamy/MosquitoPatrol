// Player settings, saved in localStorage (key mosquitoPatrol3d.settings). Read them from `settings`;
// change them with set(), which saves and tells every listener.
const KEY = 'mosquitoPatrol3d.settings';

// A touch screen without a mouse defaults to the on-screen joystick, anything else to the keyboard.
const touchOnly = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches &&
  !matchMedia('(any-pointer: fine)').matches;

export const SCHEMES = ['keyboard', 'joystick', 'motion'];
export const VIEWS = ['chase', 'fpv'];
export const MODES = ['beginner', 'advanced'];

const DEFAULTS = {
  scheme: touchOnly ? 'joystick' : 'keyboard',
  flightMode: 'beginner',   // beginner (assisted: 90 degree roll limit, auto yaw) | advanced (roll, pitch, yaw all manual)
  view: 'chase',            // chase (behind the plane) | fpv (from the cockpit)
  pullBack: true,           // pull back (down arrow / stick down) = nose up, like a real flight stick
  mouseSens: 1,             // multiplier for mouse-aim
  tiltSens: 1,              // multiplier for phone motion (higher = less tilt needed)
  autoFire: touchOnly,      // the gun fires by itself (default on a touch-only device, where holding a button is awkward)
  showHelp: true,           // the key reminder line at the bottom
};

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out = {};
    for (const k of Object.keys(DEFAULTS)) if (typeof raw[k] === typeof DEFAULTS[k]) out[k] = raw[k];
    if (!SCHEMES.includes(out.scheme)) delete out.scheme;
    if (!VIEWS.includes(out.view)) delete out.view;
    if (!MODES.includes(out.flightMode)) delete out.flightMode;
    return out;
  } catch { return {}; }   // storage blocked or corrupt: use the defaults
}

export const settings = { ...DEFAULTS, ...load() };

const listeners = [];
export const onSettingsChange = (fn) => listeners.push(fn);

export function set(key, value) {
  if (settings[key] === value) return;
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not saved, still applied */ }
  for (const fn of listeners) fn(key, value);
}
