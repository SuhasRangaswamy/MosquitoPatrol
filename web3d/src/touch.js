// On-screen controls for touch (and mouse): a joystick on the left, a spring-loaded lift lever, a rudder slider (advanced mode),
// FIRE and ROCKET buttons and small buttons. Markup is in index.html (#touch). Shown only for the joystick and motion schemes.
const $ = (id) => document.getElementById(id);

export class TouchUI {
  constructor({ onView, onCalibrate, onReset, onPause }) {
    this.root = $('touch');
    this.stickEl = $('stick');
    this.knob = $('stick-knob');
    this.lever = $('lift');
    this.x = 0; this.y = 0;            // stick, -1..1, y + is down
    this.yaw = 0;                      // rudder slider, -1..1, springs back to 0
    this.rudderEl = $('rudder');
    this.calBtn = $('btn-cal');

    this.bindStick();
    this.bindLever();
    this.lift = 0;                     // lift lever, -1 (down) .. 1 (up), springs back to 0
    this.bindRudder();
    this.firing = false;
    this.fireBtn = $('btn-fire');
    const fire = (on) => (e) => { this.firing = on; this.fireBtn.classList.toggle('down', on); if (on) this.fireBtn.setPointerCapture(e.pointerId); e.preventDefault(); };
    this.fireBtn.addEventListener('pointerdown', fire(true));
    this.fireBtn.addEventListener('pointerup', fire(false));
    this.fireBtn.addEventListener('pointercancel', fire(false));
    $('btn-view').addEventListener('click', onView);
    this.rocket = false;
    this.rocketBtn = $('btn-rocket');
    const rocket = (on) => (e) => { this.rocket = on; this.rocketBtn.classList.toggle('down', on); if (on) this.rocketBtn.setPointerCapture(e.pointerId); e.preventDefault(); };
    this.rocketBtn.addEventListener('pointerdown', rocket(true));
    this.rocketBtn.addEventListener('pointerup', rocket(false));
    this.rocketBtn.addEventListener('pointercancel', rocket(false));
    $('btn-reset').addEventListener('click', onReset);
    $('btn-pause').addEventListener('click', onPause);
    this.calBtn.addEventListener('click', onCalibrate);
  }

  // scheme: 'joystick' shows the stick, 'motion' shows the Calibrate button instead; keyboard hides it all.
  // The rudder slider only appears in advanced mode (beginner mode turns with the stick).
  show(scheme, mode) {
    this.rudderEl.classList.toggle('hidden', scheme === 'keyboard' || mode !== 'advanced');
    this.fireBtn.classList.toggle('hidden', scheme === 'keyboard');
    this.rocketBtn.classList.toggle('hidden', scheme === 'keyboard');
    this.lever.classList.toggle('hidden', scheme === 'keyboard');
    this.mode = mode; this.scheme = scheme;
    if (scheme === 'keyboard') { this.firing = false; this.rocket = false; this.setLift(0); }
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

  setLift(v) {
    this.lift = v;
    document.getElementById('lift-knob').style.transform = `translateY(${-v * this.leverTravel()}px)`;
  }

  leverTravel() { return Math.max(10, this.lever.getBoundingClientRect().height / 2 - 20); }

  bindLever() {
    const set = (e) => {
      const r = this.lever.getBoundingClientRect();
      this.setLift(Math.max(-1, Math.min(1, -((e.clientY - r.top) / r.height - 0.5) * 2.3)));
    };
    this.lever.addEventListener('pointerdown', (e) => {
      this.lever.setPointerCapture(e.pointerId);
      this.leverPointer = e.pointerId;
      set(e);
      e.preventDefault();
    });
    this.lever.addEventListener('pointermove', (e) => { if (this.leverPointer === e.pointerId) set(e); });
    const end = (e) => { if (this.leverPointer === e.pointerId) { this.leverPointer = null; this.setLift(0); } };
    this.lever.addEventListener('pointerup', end);
    this.lever.addEventListener('pointercancel', end);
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
}
