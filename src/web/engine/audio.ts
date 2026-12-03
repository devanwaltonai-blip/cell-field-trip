// All sound is made here with a tiny built-in synth: no audio files, nothing to download.
// (The effect recipes started life as the stand-in synth in Ember Grove rev2.)

type Synth = (c: AudioContext, out: AudioNode, t: number, o: {volume: number; rate: number}) => void;

const tone = (c: AudioContext, out: AudioNode, t: number, freq: number, dur: number, vol: number, type: OscillatorType = 'triangle', slideTo?: number) => {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
};
let noiseBuffer: AudioBuffer | null = null;
const noise = (c: AudioContext) => {
  if (!noiseBuffer) { noiseBuffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const a = noiseBuffer.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  return noiseBuffer;
};
const hiss = (c: AudioContext, out: AudioNode, t: number, dur: number, vol: number, from: number, to: number, q = 0.7, type: BiquadFilterType = 'bandpass') => {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise(c); s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
};

const SYNTH: Record<string, Synth> = {
  click: (c, o, t, {volume: v}) => tone(c, o, t, 660, 0.05, 0.12 * v, 'square'),
  tick: (c, o, t, {volume: v}) => tone(c, o, t, 1200, 0.03, 0.06 * v, 'square'),
  pop: (c, o, t, {volume: v, rate: r}) => tone(c, o, t, 420 * r, 0.11, 0.2 * v, 'sine', 880 * r),
  chime: (c, o, t, {volume: v}) => [660, 880, 1320].forEach((f, i) => tone(c, o, t + i * 0.07, f, 0.32, 0.13 * v, 'sine')),
  success: (c, o, t, {volume: v}) => [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.09, f, 0.4, 0.14 * v, 'triangle')),
  fanfare: (c, o, t, {volume: v}) => [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.13, f, i === 6 ? 0.9 : 0.22, 0.14 * v, 'square')),
  fail: (c, o, t, {volume: v}) => { tone(c, o, t, 220, 0.2, 0.14 * v, 'sawtooth', 150); tone(c, o, t + 0.16, 160, 0.3, 0.14 * v, 'sawtooth', 100); },
  error: (c, o, t, {volume: v}) => tone(c, o, t, 150, 0.12, 0.16 * v, 'square'),
  // a camera: mirror slap, then the film winding on
  shutter: (c, o, t, {volume: v}) => { hiss(c, o, t, 0.05, 0.5 * v, 5200, 1400, 0.5, 'highpass'); tone(c, o, t, 180, 0.05, 0.25 * v, 'square', 90); hiss(c, o, t + 0.07, 0.05, 0.35 * v, 3800, 900, 0.6); for (let i = 0; i < 7; i++) tone(c, o, t + 0.16 + i * 0.035, 900 + (i % 2) * 180, 0.02, 0.05 * v, 'square'); },
  empty: (c, o, t, {volume: v}) => { tone(c, o, t, 190, 0.05, 0.14 * v, 'square'); tone(c, o, t + 0.08, 150, 0.07, 0.14 * v, 'square'); },
  scan: (c, o, t, {volume: v}) => { tone(c, o, t, 1400, 0.06, 0.05 * v, 'square'); tone(c, o, t + 0.07, 1750, 0.09, 0.05 * v, 'square'); },
  whoosh: (c, o, t, {volume: v}) => hiss(c, o, t, 0.5, 0.22 * v, 300, 2400, 0.8),
  dive: (c, o, t, {volume: v}) => { hiss(c, o, t, 1.2, 0.3 * v, 2600, 200, 0.6); tone(c, o, t, 500, 1.1, 0.1 * v, 'sine', 90); },
  coin: (c, o, t, {volume: v}) => { tone(c, o, t, 988, 0.07, 0.1 * v, 'square'); tone(c, o, t + 0.07, 1319, 0.22, 0.1 * v, 'square'); },
  star: (c, o, t, {volume: v, rate: r}) => { tone(c, o, t, 880 * r, 0.1, 0.12 * v, 'triangle'); tone(c, o, t + 0.08, 1320 * r, 0.3, 0.12 * v, 'triangle'); },
  // the robot's voice: one blip per few letters
  blip: (c, o, t, {volume: v, rate: r}) => tone(c, o, t, 520 * r, 0.05, 0.07 * v, 'square', 600 * r),
  gulp: (c, o, t, {volume: v, rate: r}) => { tone(c, o, t, 300 * r, 0.09, 0.18 * v, 'sine', 140 * r); tone(c, o, t + 0.1, 700 * r, 0.08, 0.1 * v, 'triangle', 1100 * r); },
  think: (c, o, t, {volume: v}) => { for (let i = 0; i < 5; i++) tone(c, o, t + i * 0.06, 500 + ((i * 37) % 5) * 140, 0.045, 0.05 * v, 'square'); },
  right: (c, o, t, {volume: v}) => { tone(c, o, t, 784, 0.1, 0.14 * v, 'triangle'); tone(c, o, t + 0.09, 1175, 0.28, 0.14 * v, 'triangle'); },
  wrong: (c, o, t, {volume: v}) => { tone(c, o, t, 300, 0.14, 0.12 * v, 'sawtooth', 240); tone(c, o, t + 0.13, 220, 0.24, 0.12 * v, 'sawtooth', 170); },
  bubble: (c, o, t, {volume: v, rate: r}) => tone(c, o, t, 300 * r, 0.09, 0.07 * v, 'sine', 900 * r),
  page: (c, o, t, {volume: v}) => hiss(c, o, t, 0.2, 0.14 * v, 2600, 5200, 0.6),
  toss: (c, o, t, {volume: v}) => hiss(c, o, t, 0.16, 0.14 * v, 3000, 700, 0.8),
  sonar: (c, o, t, {volume: v}) => { tone(c, o, t, 1560, 0.5, 0.16 * v, 'sine', 1500); tone(c, o, t + 0.22, 1560, 0.9, 0.07 * v, 'sine', 1480); tone(c, o, t + 0.5, 1560, 1.2, 0.03 * v, 'sine', 1470); },
  zap: (c, o, t, {volume: v, rate: r}) => { for (let i = 0; i < 6; i++) tone(c, o, t + i * 0.035, (500 + i * 190) * r, 0.05, 0.07 * v, 'square'); tone(c, o, t + 0.2, 1760 * r, 0.3, 0.08 * v, 'sine'); },
  zoom: (c, o, t, {volume: v, rate: r}) => tone(c, o, t, 900 * r, 0.03, 0.03 * v, 'square'),
};
/** Filter settings for loops: [type, frequency, Q, gain]. */
const LOOPS: Record<string, [BiquadFilterType, number, number, number]> = {
  engine: ['lowpass', 150, 0.8, 0.5], deep: ['lowpass', 420, 0.2, 0.16], brake: ['bandpass', 900, 1.4, 0.2],
};

// Music: a slow generated tune in a pentatonic scale, different every bar, never ending.
const MOODS: Record<string, {root: number; scale: number[]; beat: number; lead: OscillatorType; padVol: number}> = {
  ride: {root: 196, scale: [0, 2, 4, 7, 9, 12, 14, 16], beat: 0.42, lead: 'triangle', padVol: 0.035},
  lab: {root: 220, scale: [0, 3, 5, 7, 10, 12, 15, 17], beat: 0.3, lead: 'square', padVol: 0.02},
  title: {root: 174.6, scale: [0, 2, 4, 7, 9, 12, 14, 16], beat: 0.5, lead: 'sine', padVol: 0.04},
};

export class Sound {
  ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private musicOut: GainNode | null = null;
  enabled = true;
  private loops = new Map<string, {gain: GainNode; target: number; source: AudioScheduledSourceNode}>();
  private mood: string | null = null;
  private nextBeat = 0; private beat = 0; private walk = 3;
  constructor() {
    try { this.enabled = localStorage.getItem('cft-sound') !== 'off'; } catch { /* first visit */ }
    if (new URLSearchParams(location.search).has('mute')) this.enabled = false;
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend().catch(() => {}); else void this.ctx?.resume().catch(() => {}); });
  }
  /** Call from a click or key press: browsers only allow sound after one. */
  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); this.out.gain.value = this.enabled ? 1 : 0;
        this.musicOut = this.ctx.createGain(); this.musicOut.gain.value = 0.9;
        // a little echo makes the tune feel like it is under water
        const delay = this.ctx.createDelay(1), feedback = this.ctx.createGain(), wet = this.ctx.createGain();
        delay.delayTime.value = 0.33; feedback.gain.value = 0.35; wet.gain.value = 0.4;
        this.musicOut.connect(this.out); this.musicOut.connect(delay); delay.connect(feedback).connect(delay); delay.connect(wet).connect(this.out);
      } catch { return; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.03);
    try { localStorage.setItem('cft-sound', on ? 'on' : 'off'); } catch { /* private mode */ }
  }
  sfx(id: string, o: {volume?: number; rate?: number; jitter?: number} = {}): void {
    if (!this.enabled || !this.ctx || !this.out) return;
    const rate = (o.rate ?? 1) * (1 + (Math.random() - 0.5) * (o.jitter ?? 0.06));
    SYNTH[id]?.(this.ctx, this.out, this.ctx.currentTime, {volume: (o.volume ?? 1) * 0.85, rate});
  }
  /** Keep a looping sound at `volume` (0 stops it). Call every frame or whenever it changes. */
  loop(id: string, volume: number): void {
    if (!this.ctx || !this.out) return;
    const c = this.ctx;
    let l = this.loops.get(id);
    if (!l) {
      if (volume <= 0.001) return;
      const [type, freq, q, level] = LOOPS[id] ?? ['bandpass', 800, 0.5, 0.15];
      const gain = c.createGain(), source = c.createBufferSource(), filter = c.createBiquadFilter(), trim = c.createGain();
      gain.gain.value = 0; source.buffer = noise(c); source.loop = true; filter.type = type; filter.frequency.value = freq; filter.Q.value = q; trim.gain.value = level;
      source.connect(filter).connect(trim).connect(gain).connect(this.out); source.start(0, Math.random());
      l = {gain, target: 0, source}; this.loops.set(id, l);
    }
    const target = Math.max(0, volume);
    if (Math.abs(target - l.target) > 0.004) { l.target = target; l.gain.gain.setTargetAtTime(target, c.currentTime, 0.12); }
  }
  stopLoops(): void { for (const [id, l] of this.loops) { try { l.source.stop(); } catch { /* already stopped */ } l.gain.disconnect(); this.loops.delete(id); } }
  /** Change the generated tune ('ride', 'lab', 'title') or stop it (null). */
  music(mood: string | null): void { if (mood !== this.mood) { this.mood = mood; this.beat = 0; this.nextBeat = 0; } }
  /** Schedules the next few notes; call every frame. */
  update(): void {
    const c = this.ctx, m = this.mood ? MOODS[this.mood] : null;
    if (!c || !m || !this.musicOut || !this.enabled || c.state !== 'running') return;
    if (this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.25) {
      const t = this.nextBeat, b = this.beat++, hz = (step: number) => m.root * Math.pow(2, m.scale[Math.max(0, Math.min(m.scale.length - 1, step))] / 12);
      if (b % 16 === 0) {
        // a soft chord held under the tune
        const base = [0, 2, 4][Math.floor(b / 16) % 3];
        for (const s of [base, base + 2, base + 4]) tone(c, this.musicOut, t, hz(s) / 2, m.beat * 15, m.padVol, 'sine');
      }
      if (b % 2 === 0 && Math.random() < 0.74) {
        this.walk = Math.max(0, Math.min(m.scale.length - 1, this.walk + Math.round((Math.random() - 0.5) * 4)));
        tone(c, this.musicOut, t, hz(this.walk) * 2, m.beat * (Math.random() < 0.3 ? 3 : 1.6), 0.045, m.lead);
      }
      if (b % 8 === 0) tone(c, this.musicOut, t, hz(0) / 4, m.beat * 3, 0.07, 'sine');
      this.nextBeat += m.beat;
    }
  }
}
