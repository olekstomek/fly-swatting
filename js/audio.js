// Every sound is synthesised with Web Audio, so the game loads no audio files.
const BUZZ = {
  fly: { freq: 196, type: 'sawtooth', gain: 0.055, cut: 1500 },
  gold: { freq: 330, type: 'triangle', gain: 0.12, cut: 2600 },
  clock: { freq: 233, type: 'sawtooth', gain: 0.055, cut: 1600 },
  horsefly: { freq: 104, type: 'sawtooth', gain: 0.08, cut: 900 },
  queen: { freq: 74, type: 'sawtooth', gain: 0.14, cut: 700 },
  wasp: { freq: 148, type: 'sawtooth', gain: 0.06, cut: 1100 },
  bee: { freq: 112, type: 'triangle', gain: 0.13, cut: 800 },
  ladybug: { freq: 88, type: 'triangle', gain: 0.07, cut: 500 },
};

export class Sound {
  constructor() { this.muted = false; this.voices = {}; }

  /** Browsers only allow sound after a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, len);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      for (const [k, v] of Object.entries(BUZZ)) this.voices[k] = this.makeBuzz(v);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  makeBuzz({ freq, type, cut }) {
    const { ctx } = this;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cut;
    const oscs = [0, 7].map((detune) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune * 3;
      o.connect(filter);
      o.start();
      return o;
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 9;
    const depth = ctx.createGain();
    depth.gain.value = freq * 0.05;
    lfo.connect(depth);
    oscs.forEach((o) => depth.connect(o.frequency));
    lfo.start();
    filter.connect(gain).connect(pan).connect(this.master);
    return { gain, pan, oscs };
  }

  /** Flying bugs buzz: louder near the cursor, panned left to right. */
  buzz(bugs, pointer, width) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [type, voice] of Object.entries(this.voices)) {
      let level = 0;
      let px = 0;
      let speed = 0;
      for (const b of bugs) {
        if (b.type !== type || b.z < 0.3) continue;
        const d = Math.hypot(b.x - pointer.x, b.y - pointer.y) / width;
        const k = 1 / (1 + (d * 4.5) ** 2);
        level += k; px += k * b.x; speed += k * b.speed;
      }
      const g = level ? Math.min(1, Math.sqrt(level) * 0.75) * BUZZ[type].gain : 0;
      voice.gain.gain.setTargetAtTime(g, now, 0.06);
      if (!level) continue;
      voice.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, (px / level / width) * 2 - 1)), now, 0.05);
      const pitch = BUZZ[type].freq * (0.9 + Math.min(0.5, (speed / level / width) * 1.1));
      voice.oscs.forEach((o) => o.frequency.setTargetAtTime(pitch, now, 0.08));
    }
  }

  quiet() {
    for (const v of Object.values(this.voices)) v.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  tone(freq, { at = 0, dur = 0.15, type = 'square', gain = 0.12, to = freq } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss({ at = 0, dur = 0.1, gain = 0.5, freq = 1800, to = freq, q = 0.8, type = 'bandpass' } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  slap(inside) {
    const k = inside ? 0.6 : 1; // muffled when heard through the glass
    this.hiss({ dur: 0.028, gain: 1.1 * k, freq: 3400 * k, q: 0.5 });
    this.hiss({ at: 0.008, dur: 0.12, gain: 0.55, freq: 1100 * k, to: 350, q: 0.7 });
    this.tone(170 * k, { dur: 0.13, type: 'sine', gain: 0.55, to: 52 });
  }

  squish(n = 1) {
    for (let i = 0; i < Math.min(n, 4); i++) {
      this.hiss({ at: 0.03 + i * 0.045, dur: 0.11, gain: 0.5, freq: 500 + Math.random() * 300, to: 1700, q: 5 });
      this.tone(320, { at: 0.03 + i * 0.045, dur: 0.09, type: 'sine', gain: 0.16, to: 110 });
    }
  }

  whoosh() { this.hiss({ dur: 0.16, gain: 0.22, freq: 700, to: 2200, q: 1.2 }); }

  points(multiplier) {
    const scale = [523, 659, 784, 988, 1175];
    for (let i = 0; i < multiplier; i++) this.tone(scale[i], { at: 0.05 + i * 0.06, dur: 0.12, type: 'triangle', gain: 0.16 });
  }

  /** A special bug has just flown in. */
  arrival(type) {
    const tunes = { gold: [1319, 1568, 2093], clock: [1047, 1047, 1047], horsefly: [147, 131, 110], parcel: [784, 988, 1175] };
    tunes[type].forEach((f, i) => this.tone(f, { at: i * 0.09, dur: 0.12, type: 'triangle', gain: 0.13 }));
  }

  /** The queen is safe in her hideout. */
  muffled() {
    this.tone(150, { dur: 0.25, type: 'sine', gain: 0.3, to: 62 });
  }

  /** The horsefly took the first strike and is still alive, or the queen raised her shield. */
  clang() {
    for (const f of [620, 930, 1410]) this.tone(f, { dur: 0.28, type: 'triangle', gain: 0.12, to: f * 0.96 });
  }

  upgrade(type) {
    if (type === 'electric') {
      this.zap();
      this.tone(220, { dur: 0.45, type: 'sawtooth', gain: 0.1, to: 880 });
    } else if (type === 'spray') this.hiss({ dur: 0.9, gain: 0.35, freq: 5200, to: 3000, q: 0.5 });
    else [330, 262, 196].forEach((f, i) => this.tone(f, { at: i * 0.1, dur: 0.22, type: 'sine', gain: 0.25, to: f * 0.7 }));
  }

  zap() { this.hiss({ dur: 0.12, gain: 0.4, freq: 4200, to: 7000, q: 6 }); this.tone(98, { dur: 0.12, type: 'sawtooth', gain: 0.12 }); }

  queenHit() {
    this.tone(130, { dur: 0.35, type: 'sawtooth', gain: 0.2, to: 70 });
    this.hiss({ at: 0.02, dur: 0.18, gain: 0.5, freq: 420, to: 1300, q: 4 });
  }

  victory() {
    [523, 523, 523, 698, 880, 784, 698, 1047].forEach((f, i) => this.tone(f, { at: 0.15 + i * 0.13, dur: 0.24, type: 'square', gain: 0.1 }));
  }

  achievement() {
    [659, 784, 1047, 1319].forEach((f, i) => this.tone(f, { at: 0.35 + i * 0.1, dur: 0.3, type: 'triangle', gain: 0.17 }));
  }

  jackpot() {
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => this.tone(f, { at: 0.06 + i * 0.05, dur: 0.16, type: 'triangle', gain: 0.14 }));
  }

  bonusTime() {
    [784, 1047].forEach((f, i) => this.tone(f, { at: 0.1 + i * 0.12, dur: 0.18, type: 'square', gain: 0.08 }));
  }

  penalty() {
    this.tone(330, { at: 0.04, dur: 0.22, type: 'sawtooth', gain: 0.15, to: 220 });
    this.tone(233, { at: 0.24, dur: 0.38, type: 'sawtooth', gain: 0.15, to: 110 });
  }

  lostTime() {
    [392, 311, 233].forEach((f, i) => this.tone(f, { at: 0.08 + i * 0.13, dur: 0.18, type: 'square', gain: 0.09, to: f * 0.9 }));
  }

  combo() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      this.tone(f, { at: 0.1 + i * 0.085, dur: 0.2, type: 'square', gain: 0.09 }));
  }

  scatter() { this.hiss({ at: 0.04, dur: 0.3, gain: 0.12, freq: 260, to: 900, q: 3 }); }

  tick(last) { this.tone(last ? 1320 : 880, { dur: 0.06, type: 'square', gain: 0.07 }); }

  count(go) { this.tone(go ? 880 : 440, { dur: go ? 0.4 : 0.14, type: 'triangle', gain: 0.25 }); }

  gong() {
    [196, 294, 392].forEach((f) => this.tone(f, { dur: 1.3, type: 'triangle', gain: 0.16, to: f * 0.97 }));
  }
}
