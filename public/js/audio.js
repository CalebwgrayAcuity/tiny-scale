// Tiny synthesized sound effects (no audio files needed).
export class Sfx {
  constructor() { this.ctx = null; this.master = null; this.noiseBuf = null; this.muted = false; }

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.45;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    } catch { return false; }
  }

  tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.1, vol = 0.3, delay = 0 }) {
    if (!this.ctx || this.muted || vol <= 0.0005) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise({ dur = 0.1, vol = 0.2, freq = 1200, q = 1, delay = 0, type = 'bandpass' }) {
    if (!this.ctx || this.muted || vol <= 0.0005) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  twang() { this.tone({ type: 'triangle', f0: 340, f1: 70, dur: 0.2, vol: 0.35 }); this.noise({ dur: 0.05, vol: 0.12, freq: 2500 }); }
  click() { this.tone({ type: 'square', f0: 1500, f1: 600, dur: 0.035, vol: 0.1 }); this.noise({ dur: 0.03, vol: 0.1, freq: 4200 }); }
  empty() { this.tone({ type: 'square', f0: 220, f1: 200, dur: 0.05, vol: 0.08 }); }
  reload() { this.noise({ dur: 0.05, vol: 0.2, freq: 1800 }); this.noise({ dur: 0.05, vol: 0.2, freq: 2600, delay: 0.25 }); }
  hit() { this.tone({ type: 'sine', f0: 950, f1: 520, dur: 0.07, vol: 0.2 }); }
  breakToy() { this.tone({ type: 'square', f0: 420, f1: 60, dur: 0.35, vol: 0.16 }); this.noise({ dur: 0.3, vol: 0.25, freq: 1800 }); }
  hurt() { this.tone({ type: 'sawtooth', f0: 190, f1: 90, dur: 0.22, vol: 0.25 }); }
  dart(v = 1) { this.noise({ dur: 0.07, vol: 0.12 * v, freq: 900 }); this.tone({ type: 'sine', f0: 260, f1: 440, dur: 0.08, vol: 0.06 * v }); }
  pickup() { this.tone({ type: 'sine', f0: 520, f1: 1040, dur: 0.14, vol: 0.22 }); this.tone({ type: 'sine', f0: 780, f1: 1560, dur: 0.14, vol: 0.16, delay: 0.07 }); }
  jump() { this.tone({ type: 'sine', f0: 300, f1: 480, dur: 0.08, vol: 0.05 }); }
  windup(v = 1) { for (let i = 0; i < 5; i++) this.noise({ dur: 0.02, vol: 0.08 * v, freq: 3200, q: 4, delay: i * 0.05 }); }
  wave() { [523, 659, 784].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.18, vol: 0.18, delay: i * 0.1 })); }
  over() { [392, 330, 262].forEach((f, i) => this.tone({ type: 'triangle', f0: f, f1: f * 0.97, dur: 0.3, vol: 0.2, delay: i * 0.22 })); }
}
