import { SCREEN } from './config.js';

// Pointer Events -> logical 1280x720 coordinates. One path for mouse, pen and touch.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = false;
    this.x = 0;
    this.y = 0;
    this.onPress = null;   // (x, y) => void, on every pointerdown
    this.onMove = null;    // (x, y) => void, while pressed

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.down = true;
      this._update(e);
      if (this.onPress) this.onPress(this.x, this.y);
    });
    canvas.addEventListener('pointermove', (e) => {
      this._update(e);
      if (this.down && this.onMove) this.onMove(this.x, this.y);
    });
    const up = () => { this.down = false; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _update(e) {
    const r = this.canvas.getBoundingClientRect();
    this.x = ((e.clientX - r.left) / r.width) * SCREEN.w;
    this.y = ((e.clientY - r.top) / r.height) * SCREEN.h;
  }
}
