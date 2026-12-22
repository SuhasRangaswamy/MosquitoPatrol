// Player settings, saved in localStorage (key mosquitoPatrol3d.settings). Read them from `settings`;
// change them with set(), which saves and tells every listener.
const KEY = 'mosquitoPatrol3d.settings';

// A touch screen without a mouse defaults to the on-screen joystick, anything else to the keyboard.
const touchOnly = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches &&
  !matchMedia('(any-pointer: fine)').matches;

export const SCHEMES = ['keyboard', 'joystick', 'motion'];
export const VIEWS = ['chase', 'fpv'];
export const MODES = ['beginner', 'advanced'];
export const QUALITIES = ['auto', 'high', 'low'];
export const HELI_TYPES = ['huey', 'viper'];

const DEFAULTS = {
  heli: 'viper',            // which helicopter (see HELIS in config.js)
  scheme: touchOnly ? 'joystick' : 'keyboard',
  flightMode: 'beginner',   // beginner (velocity sticks, hovers by itself, aim assist) | advanced (tilt and drift)
  view: 'chase',            // chase (behind the helicopter) | fpv (from the cockpit)
  tiltSens: 1,              // multiplier for phone motion (higher = less tilt needed)
  sound: true,              // effects and rotor noise
  quality: 'auto',          // auto | high | low (see quality.js)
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
    if (!QUALITIES.includes(out.quality)) delete out.quality;
    if (!HELI_TYPES.includes(out.heli)) delete out.heli;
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
