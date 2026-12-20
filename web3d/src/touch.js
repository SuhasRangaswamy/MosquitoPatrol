// On-screen controls for touch (and mouse): a joystick on the left, a throttle slider on the right,
// and small buttons. Markup is in index.html (#touch). Shown only for the joystick and motion schemes.
const $ = (id) => document.getElementById(id);

export class TouchUI {
  constructor({ onThrottle, onTakeoff, onView, onCalibrate, onReset, onPause }) {
    this.root = $('touch');
    this.stickEl = $('stick');
    this.knob = $('stick-knob');
    this.slider = $('slider');
    this.fill = $('slider-fill');
    this.x = 0; this.y = 0;            // stick, -1..1, y + is down
    this.yaw = 0;                      // rudder slider, -1..1, springs back to 0
    this.rudderEl = $('rudder');
    this.calBtn = $('btn-cal');

    this.bindStick();
    this.bindSlider(onThrottle);
    this.bindRudder();
    this.firing = false;
    this.fireBtn = $('btn-fire');
    const fire = (on) => (e) => { this.firing = on; this.fireBtn.classList.toggle('down', on); if (on) this.fireBtn.setPointerCapture(e.pointerId); e.preventDefault(); };
    this.fireBtn.addEventListener('pointerdown', fire(true));
    this.fireBtn.addEventListener('pointerup', fire(false));
    this.fireBtn.addEventListener('pointercancel', fire(false));
    $('btn-view').addEventListener('click', onView);
    this.takeoffBtn = $('btn-takeoff');
    this.takeoffBtn.addEventListener('click', onTakeoff);
    $('btn-reset').addEventListener('click', onReset);
    $('btn-pause').addEventListener('click', onPause);
    this.calBtn.addEventListener('click', onCalibrate);
  }

  // scheme: 'joystick' shows the stick, 'motion' shows the Calibrate button instead; keyboard hides it all.
  // The rudder slider only appears in advanced mode (beginner mode steers the rudder itself).
  show(scheme, mode) {
    this.rudderEl.classList.toggle('hidden', scheme === 'keyboard' || mode !== 'advanced');
    this.fireBtn.classList.toggle('hidden', scheme === 'keyboard');
    // beginner mode has a constant speed: no throttle slider; advanced has no take-off button
    this.slider.classList.toggle('hidden', mode !== 'advanced');
    this.mode = mode; this.scheme = scheme;
    if (scheme === 'keyboard') this.firing = false;
    if (mode !== 'advanced') this.setYaw(0);
    this.root.classList.toggle('hidden', scheme === 'keyboard');
    this.stickEl.classList.toggle('hidden', scheme !== 'joystick');
    this.calBtn.classList.toggle('hidden', scheme !== 'motion');
    if (scheme !== 'joystick') this.release();
  }

  bindStick() {
    const R = 54;                      // knob travel in px
    const move = (e) => {
      const r = this.stickEl.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      this.x = dx / R; this.y = dy / R;
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    this.stickEl.addEventListener('pointerdown', (e) => {
      this.stickEl.setPointerCapture(e.pointerId);
      this.dragging = e.pointerId;
      move(e);
      e.preventDefault();
    });
    this.stickEl.addEventListener('pointermove', (e) => { if (this.dragging === e.pointerId) move(e); });
    const end = (e) => { if (this.dragging === e.pointerId) this.release(); };
    this.stickEl.addEventListener('pointerup', end);
    this.stickEl.addEventListener('pointercancel', end);
  }

  release() {
    this.dragging = null;
    this.x = this.y = 0;
    this.knob.style.transform = 'translate(0, 0)';
  }

  bindSlider(onThrottle) {
    const set = (e) => {
      const r = this.slider.getBoundingClientRect();
      onThrottle(Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)));
    };
    this.slider.addEventListener('pointerdown', (e) => {
      this.slider.setPointerCapture(e.pointerId);
      this.sliding = e.pointerId;
      set(e);
      e.preventDefault();
    });
    this.slider.addEventListener('pointermove', (e) => { if (this.sliding === e.pointerId) set(e); });
    const end = (e) => { if (this.sliding === e.pointerId) this.sliding = null; };
    this.slider.addEventListener('pointerup', end);
    this.slider.addEventListener('pointercancel', end);
  }

  setYaw(v) {
    this.yaw = v;
    document.getElementById('rudder-knob').style.transform = `translateX(${v * 92}px)`;
  }

  bindRudder() {
    const move = (e) => {
      const r = this.rudderEl.getBoundingClientRect();
      this.setYaw(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2.2)));
    };
    this.rudderEl.addEventListener('pointerdown', (e) => {
      this.rudderEl.setPointerCapture(e.pointerId);
      this.rudding = e.pointerId;
      move(e);
      e.preventDefault();
    });
    this.rudderEl.addEventListener('pointermove', (e) => { if (this.rudding === e.pointerId) move(e); });
    const end = (e) => { if (this.rudding === e.pointerId) { this.rudding = null; this.setYaw(0); } };
    this.rudderEl.addEventListener('pointerup', end);
    this.rudderEl.addEventListener('pointercancel', end);
  }

  // The TAKE OFF button shows only in beginner mode, on the ground (and on touch schemes; the keyboard uses T).
  setTakeoff(onGround) {
    this.takeoffBtn.classList.toggle('hidden', !(onGround && this.mode !== 'advanced' && this.scheme !== 'keyboard'));
  }

  setThrottle(t) { this.fill.style.height = `${Math.round(t * 100)}%`; }
}
