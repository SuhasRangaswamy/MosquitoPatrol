// Gamepad / joystick through the browser Gamepad API (standard mapping: Xbox, PlayStation, most USB
// pads). Poll once per frame with poll(); buttons report edges through pressed().
//
//   Left stick   pitch and roll          LB / RB   rudder          LT / RT or D-pad up/down   throttle
//   A / X (cross, square) fire            Y / triangle camera view             Start     pause           Back / Select              reset to the floor
const DEADZONE = 0.12;

const dz = (v) => {
  const a = Math.abs(v);
  return a < DEADZONE ? 0 : Math.sign(v) * ((a - DEADZONE) / (1 - DEADZONE));
};

export class Pad {
  constructor() {
    this.connected = false;
    this.name = '';
    this.x = 0; this.y = 0;          // left stick, y + is down
    this.yaw = 0;                    // bumpers
    this.throttleRate = 0;           // -1..1
    this.prev = [];
    this.now = [];
    window.addEventListener('gamepadconnected', () => this.poll());
    window.addEventListener('gamepaddisconnected', () => this.poll());
  }

  poll() {
    const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
    let pad = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }
    this.connected = !!pad;
    this.prev = this.now;
    if (!pad) { this.name = ''; this.x = this.y = this.yaw = this.throttleRate = 0; this.now = []; return this; }
    this.name = pad.id.replace(/\s*\(.*$/, '').slice(0, 40);
    this.x = dz(pad.axes[0] || 0);
    this.y = dz(pad.axes[1] || 0);
    const b = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0);
    this.yaw = b(5) - b(4);
    this.throttleRate = Math.max(-1, Math.min(1, b(7) - b(6) + b(12) - b(13)));
    this.now = pad.buttons.map((x) => !!(x && x.pressed));
    return this;
  }

  held(i) { return !!this.now[i]; }

  // True once when the button goes down (0 A, 3 Y, 8 Back, 9 Start).
  pressed(i) { return !!this.now[i] && !this.prev[i]; }
}
