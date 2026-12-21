// Graphics quality. "auto" watches the frame rate while flying and steps down when it stays low: first a
// smaller render size, then no shadows, then smaller again. It never steps back up, so the picture does
// not flip between levels. "high" and "low" pick a level and keep it.
//   0 full size (device pixel ratio up to 2) and shadows
//   1 up to 1.25 and shadows
//   2 ratio 1, no shadows
//   3 ratio 0.75, no shadows
import { settings } from './settings.js';

const LEVELS = [
  { ratio: 2, shadows: true }, { ratio: 1.25, shadows: true }, { ratio: 1, shadows: false }, { ratio: 0.75, shadows: false },
];
const LOW_FPS = 42, WINDOW = 2.0, STRIKES = 2;

export class Quality {
  constructor(apply) {
    this.apply = apply;          // (level settings, level number, pixel ratio) => void
    this.level = 0;
    this.time = 0; this.frames = 0; this.strikes = 0;
    this.sync();
  }

  get ratio() { return Math.min(window.devicePixelRatio || 1, LEVELS[this.level].ratio); }

  // Called when the quality setting changes.
  sync() {
    if (settings.quality === 'high') this.level = 0;
    else if (settings.quality === 'low') this.level = 2;
    else if (this.level < 0) this.level = 0;
    this.time = this.frames = this.strikes = 0;
    this.apply(LEVELS[this.level], this.level, this.ratio);
  }

  // Call once per rendered frame while flying (not while the menu is open).
  frame(dt) {
    if (settings.quality !== 'auto' || this.level >= LEVELS.length - 1) return;
    this.time += dt; this.frames++;
    if (this.time < WINDOW) return;
    const fps = this.frames / this.time;
    this.time = this.frames = 0;
    this.strikes = fps < LOW_FPS ? this.strikes + 1 : 0;
    if (this.strikes >= STRIKES) {
      this.strikes = 0;
      this.level++;
      this.apply(LEVELS[this.level], this.level, this.ratio);
    }
  }
}
