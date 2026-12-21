// Sound, made on the fly with the Web Audio API (no files): rotor beat, mosquito buzz, gun, rocket,
// explosion, kill pop and a bump thud. The AudioContext can only start after a click or key press, so
// unlock() is called from Play. Nothing sounds while the menu is open or when the Sound setting is off.
import { settings } from './settings.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.listener = null;     // Vector3: sounds get quieter with distance from here
    this.active = false;      // true while flying
    this.rotorGain = null; this.buzzGain = null; this.buzzOsc = null; this.master = null;
  }

  unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    // one second of white noise, reused by every effect
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // rotor: low noise chopped by a 13 Hz blade beat
    const rn = ctx.createBufferSource(); rn.buffer = this.noise; rn.loop = true;
    const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 160; rf.Q.value = 0.8;
    const chop = ctx.createGain(); chop.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 13;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.5;
    lfo.connect(lfoAmt).connect(chop.gain);
    this.rotorGain = ctx.createGain(); this.rotorGain.gain.value = 0;
    rn.connect(rf).connect(chop).connect(this.rotorGain).connect(this.master);
    rn.start(); lfo.start();

    // mosquito buzz: a thin saw with a wobble, louder when one is close
    this.buzzOsc = ctx.createOscillator(); this.buzzOsc.type = 'sawtooth'; this.buzzOsc.frequency.value = 520;
    const wob = ctx.createOscillator(); wob.frequency.value = 7;
    const wobAmt = ctx.createGain(); wobAmt.gain.value = 18;
    wob.connect(wobAmt).connect(this.buzzOsc.frequency);
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 900; bf.Q.value = 2;
    this.buzzGain = ctx.createGain(); this.buzzGain.gain.value = 0;
    this.buzzOsc.connect(bf).connect(this.buzzGain).connect(this.master);
    this.buzzOsc.start(); wob.start();
  }

  // Per frame: spool 0..1 (rotor speed), nearest = distance to the nearest mosquito (m) or Infinity.
  update(spool, nearest) {
    if (!this.ctx) return;
    const on = this.active && settings.sound;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(on ? 0.6 : 0, t, 0.05);
    this.rotorGain.gain.setTargetAtTime(0.5 * spool, t, 0.1);
    this.buzzGain.gain.setTargetAtTime(nearest < 3 ? 0.05 * (1 - nearest / 3) ** 2 : 0, t, 0.1);
    this.buzzOsc.frequency.setTargetAtTime(500 + Math.min(nearest, 3) * 15, t, 0.1);
  }

  volume(pos) {
    if (!pos || !this.listener) return 1;
    return 1 / (1 + 0.7 * pos.distanceTo(this.listener));
  }

  // type: shot | rocket | boom | pop | bump. pos: where it happened (optional). strength 0..1 (bump only).
  play(type, pos, strength = 1) {
    if (!this.ctx || !this.active || !settings.sound) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const vol = this.volume(pos);
    const out = ctx.createGain();
    out.connect(this.master);
    const burst = (dur, filterType, f0, f1, level) => {
      const s = ctx.createBufferSource(); s.buffer = this.noise;
      s.loopStart = 0; s.playbackRate.value = 1;
      const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      s.connect(f).connect(out); s.start(t, Math.random() * 0.5, dur + 0.05);
      out.gain.setValueAtTime(level * vol, t);
      out.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    };
    const tone = (f0, f1, dur, level, wave = 'sine') => {
      const o = ctx.createOscillator(); o.type = wave;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(level * vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
    };
    switch (type) {
      case 'shot': burst(0.07, 'highpass', 1500, 600, 0.35); tone(420, 90, 0.07, 0.25, 'square'); break;
      case 'rocket': burst(0.7, 'bandpass', 300, 1800, 0.5); tone(160, 60, 0.4, 0.2, 'sawtooth'); break;
      case 'boom': burst(0.9, 'lowpass', 900, 70, 1.0); tone(90, 28, 0.7, 0.8); break;
      case 'pop': tone(1100, 280, 0.09, 0.35); break;
      case 'bump': burst(0.12, 'lowpass', 500, 80, 0.5 * Math.min(1, strength)); break;
      default: break;
    }
  }
}
