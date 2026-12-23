// 全部声音由 WebAudio 实时合成：音效、推进器循环声、随评分加层的配乐。
import { clamp, rand } from './util.js';
import { settings } from './config.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const BPM = 116, S16 = 60 / BPM / 4;
// D 小调，八小节循环：根音与和弦
const CH = [[38, [62, 65, 69]], [38, [62, 65, 70]], [34, [58, 62, 65]], [36, [60, 64, 67]], [38, [62, 65, 69]], [41, [60, 65, 69]], [31, [58, 62, 67]], [33, [57, 61, 64]]];
// 旋律：[音高, 拍数]
const LEAD = [[74, 3], [77, 1], [76, 2], [74, 2], [70, 3], [72, 1], [74, 4], [74, 3], [77, 1], [81, 2], [79, 2], [79, 3], [77, 1], [76, 4]];
const TAIKO = [1, 0, 0, 0.6, 0, 0, 0.8, 0, 0.5, 0, 0, 0.7, 0, 0, 0.9, 0.5];

export class AudioEngine {
  constructor() { this.ok = false; this.rank = 0; this.recent = 0; this.L = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }; }
  init() {
    if (this.ok) { this.c.resume(); return; }
    const C = this.c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const G = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const lim = C.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16; lim.knee.value = 8; const sc = C.createWaveShaper(), sv = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = (i / 1024 - 1) * 2; sv[i] = Math.tanh(x * 0.95); } sc.curve = sv; const pre = G(0.5, sc); lim.connect(pre); sc.connect(C.destination); // 末级软削波，保证不爆音
    this.master = G(settings.master, lim); this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.connect(this.master); this.duck = G(1, this.lp); this.sfx = G(0.85, this.duck); this.mus = G(settings.music * 1.15, this.duck);
    const N = C.sampleRate * 2; this.white = C.createBuffer(1, N, C.sampleRate); this.brown = C.createBuffer(1, N, C.sampleRate); const w = this.white.getChannelData(0), b = this.brown.getChannelData(0); let l = 0; for (let i = 0; i < N; i++) { w[i] = Math.random() * 2 - 1; l = (l + 0.03 * w[i]) / 1.03; b[i] = l * 5; }
    const ir = C.createBuffer(2, C.sampleRate * 2.6, C.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); } }
    this.rev = C.createConvolver(); this.rev.buffer = ir; this.rev.connect(G(0.42, this.duck));
    const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 3.2); } this.curve = cv;
    // 循环声：推进器低频轰鸣 + 高频喷流 + 风
    const loop = (buf, type, f, q) => { const s = C.createBufferSource(); s.buffer = buf; s.loop = true; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = G(0, this.sfx); s.connect(fl).connect(g); s.start(); return { f: fl.frequency, g: g.gain }; };
    this.thr = loop(this.brown, 'lowpass', 220, 1.2); this.jet = loop(this.white, 'bandpass', 900, 0.7); this.wind = loop(this.white, 'bandpass', 420, 0.5);
    this.layers = ['pad', 'pulse', 'taiko', 'tick', 'brass', 'lead'].reduce((o, k) => { o[k] = G(0, this.mus); return o; }, {}); for (const k of ['pad', 'lead', 'taiko', 'brass']) this.layers[k].connect(this.rev);
    this.step = 0; this.next = C.currentTime + 0.1; this.ok = true; this.leadT = []; let acc = 0; for (const [n, d] of LEAD) { this.leadT[acc * 4] = [n, d]; acc += d; }
    this.city = loop(this.brown, 'bandpass', 210, 0.4);
    this.vol();
  }
  vol() { if (!this.ok) return; this.master.gain.setTargetAtTime(settings.master, this.c.currentTime, 0.05); this.mus.gain.setTargetAtTime(settings.music * 1.15, this.c.currentTime, 0.05); }
  pause(p) { if (this.ok) p ? this.c.suspend() : this.c.resume(); }

  // ---------- 基础发声 ----------
  out(p, gain) {
    const C = this.c, g = C.createGain(); let d = 0, pan = 0;
    if (p) { const dx = p.x - this.L.x, dy = p.y - this.L.y, dz = p.z - this.L.z; d = Math.hypot(dx, dy, dz); pan = clamp((dx * this.L.rx + dz * this.L.rz) / (d + 30), -0.8, 0.8); }
    g.gain.value = gain / (1 + Math.max(0, d - 70) / 340); const pn = C.createStereoPanner(); pn.pan.value = pan; let n = g;
    if (d > 200) { const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = clamp(9000 * Math.exp(-(d - 200) / 520), 320, 9000); g.connect(f); n = f; }
    n.connect(pn); pn.connect(this.sfx); return { in: g, pn, rev: (v) => { const r = C.createGain(); r.gain.value = v; pn.connect(r).connect(this.rev); } };
  }
  noise(o, { buf = this.white, type = 'lowpass', f0 = 1000, f1 = f0, q = 0.7, a = 0.002, d = 0.3, g = 1, at = 0, dist = false }) {
    const C = this.c, t = C.currentTime + at, s = C.createBufferSource(), f = C.createBiquadFilter(), e = C.createGain(); s.buffer = buf; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    if (dist) { const w = C.createWaveShaper(); w.curve = this.curve; s.connect(f).connect(w).connect(e); } else s.connect(f).connect(e); e.connect(o.in ?? o); s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
  }
  tone(o, { type = 'sine', f0 = 440, f1 = f0, a = 0.003, d = 0.3, g = 0.5, at = 0, det = 0, dist = false }) {
    const C = this.c, t = C.currentTime + at, s = C.createOscillator(), e = C.createGain(); s.type = type; s.detune.value = det; s.frequency.setValueAtTime(Math.max(16, f0), t); s.frequency.exponentialRampToValueAtTime(Math.max(16, f1), t + d);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0008, t + a + d); if (dist) { const w = C.createWaveShaper(); w.curve = this.curve; s.connect(w).connect(e); } else s.connect(e); e.connect(o.in ?? o); s.start(t); s.stop(t + a + d + 0.05);
  }

  explosion(p, s) {
    if (!this.ok || this.recent > 7) return; this.recent += s > 18 ? 0.6 : 1; const k = clamp(s / 40, 0.1, 1.2), o = this.out(p, 0.42 + k * 0.5), r = rand(0.85, 1.15); if (s > 9) o.rev(0.35 + k * 0.4);
    this.noise(o, { f0: (3800 - k * 1500) * r, f1: 90, d: 0.35 + k * 1.5, g: 0.75, dist: true, buf: this.brown }); this.noise(o, { type: 'highpass', f0: 2600, f1: 900, d: 0.06 + k * 0.1, g: 0.5 }); this.tone(o, { f0: 130 * r, f1: 26, d: 0.3 + k * 1.1, g: 0.85 });
    if (s > 15) { this.noise(o, { buf: this.brown, f0: 420, f1: 46, d: 2.8 * k + 0.9, a: 0.09, g: 0.9, at: 0.07 }); this.tone(o, { f0: 62, f1: 19, d: 1.1 + k, g: 0.8, at: 0.02 }); }
  }
  collapse(p, k) { if (!this.ok || this.recent > 9) return; this.recent += 1; const o = this.out(p, 0.5 + 0.45 * k); o.rev(0.5); this.noise(o, { buf: this.brown, f0: 900, f1: 70, a: 0.03, d: 1.4 + k * 1.3, g: 1, dist: true }); this.tone(o, { f0: 70, f1: 22, d: 1.1, g: 0.9 }); for (let i = 0; i < 6; i++) this.noise(o, { type: 'bandpass', f0: rand(300, 1600), q: 3, d: rand(0.05, 0.16), g: 0.5, at: rand(0.02, 0.9) }); }
  crunch(p, k) { if (!this.ok || this.recent > 6) return; this.recent += 0.7; const o = this.out(p, 0.4 * k + 0.14); this.noise(o, { buf: this.brown, f0: rand(700, 1500), f1: 120, d: 0.35, g: 0.9, dist: true }); this.noise(o, { type: 'bandpass', f0: rand(600, 2400), q: 2, d: 0.1, g: 0.4, at: rand(0.05) }); }

  play(n, p = null, k = 1, dur = 1) {
    if (!this.ok) return; const now = this.c.currentTime; this.last ??= {}; const gap = { lock: 0.028, launch: 0.03, crumble: 0.09, cut: 0.08, step: 0.1, feather: 0.03, stick: 0.05, ray: 0.035, lance: 0.04, needle: 0.05 }[n]; if (gap && now - (this.last[n] || 0) < gap) return; this.last[n] = now;
    const o = this.out(p && ['launch', 'crumble', 'cut', 'stick', 'ray', 'lance'].includes(n) ? p : null, 1), N = (x) => this.noise(o, x), T = (x) => this.tone(o, x), B = this.brown;
    switch (n) {
      case 'step': N({ buf: B, f0: 420, f1: 70, d: 0.2, g: 0.8 }); T({ f0: 78, f1: 34, d: 0.16, g: 0.6 }); N({ type: 'bandpass', f0: 1900, q: 5, d: 0.05, g: 0.12, at: 0.03 }); break;
      case 'jump': N({ f0: 600, f1: 3200, a: 0.02, d: 0.5, g: 0.45, type: 'bandpass' }); T({ f0: 60, f1: 120, d: 0.3, g: 0.5 }); break;
      case 'land': o.rev(0.3); N({ buf: B, f0: 1200, f1: 60, d: 0.4 + k * 0.4, g: 0.8 * k, dist: true }); T({ f0: 90, f1: 26, d: 0.45, g: 0.7 * k }); break;
      case 'dash': o.rev(0.3); N({ type: 'bandpass', f0: 380, f1: 4200, a: 0.015, d: 0.34, g: 0.95, q: 0.8 }); N({ buf: B, f0: 2600, f1: 140, d: 0.6, g: 0.8, dist: true }); T({ f0: 190, f1: 48, d: 0.3, g: 0.6 }); break;
      case 'bolt': N({ type: 'bandpass', f0: 3800 * k, f1: 620, d: 0.11, g: 0.55, q: 1.1 }); T({ type: 'sawtooth', f0: 1500 * k, f1: 160, d: 0.13, g: 0.13, dist: true }); T({ f0: 190, f1: 50, d: 0.12, g: 0.5 }); break;
      case 'bolt2': N({ type: 'bandpass', f0: 5200 * k, f1: 1100, d: 0.08, g: 0.28, q: 1.4 }); T({ type: 'sawtooth', f0: 2100 * k, f1: 320, d: 0.09, g: 0.06 }); break;
      case 'wave': o.rev(0.8); N({ type: 'bandpass', f0: 6500 * k, f1: 240, a: 0.006, d: 0.95, g: 1.1, q: 0.8 }); N({ buf: B, f0: 3200, f1: 50, d: 1.7, g: 1.1, dist: true }); T({ f0: 150 * k, f1: 20, d: 1.4, g: 1 }); for (const f of [220, 331, 442]) T({ type: 'sawtooth', f0: f * k, f1: f * 0.5, d: 1.1, g: 0.05 }); break;
      case 'cut': N({ type: 'bandpass', f0: 3600, f1: 700, d: 0.4, g: 0.7, q: 1.6 }); N({ buf: B, f0: 1100, f1: 60, d: 0.9, g: 1, dist: true }); T({ f0: 90, f1: 28, d: 0.6, g: 0.7 }); break;
      case 'shell': o.rev(0.6); N({ type: 'highpass', f0: 1500, f1: 500, d: 0.09, g: 0.9 }); N({ buf: B, f0: 3600, f1: 60, d: 1.0, g: 1.3, dist: true }); T({ f0: 170, f1: 24, d: 0.8, g: 1.2 }); T({ type: 'sawtooth', f0: 520, f1: 90, a: 0.05, d: 1.2, g: 0.06 }); break;
      case 'sonic': o.rev(1); N({ type: 'highpass', f0: 900, f1: 300, d: 0.07, g: 1.1 }); N({ buf: B, f0: 2600, f1: 36, d: 1.9, g: 1.5, dist: true }); T({ f0: 100, f1: 18, d: 1.3, g: 1.2 }); N({ buf: B, f0: 1600, f1: 40, d: 1.5, g: 0.9, at: 0.11, dist: true }); break;
      case 'lockStart': T({ type: 'square', f0: 660, d: 0.05, g: 0.06 }); break;
      case 'lock': T({ type: 'square', f0: 1320 * k, d: 0.045, g: 0.05 }); break;
      case 'launch': N({ type: 'bandpass', f0: 900 * k, f1: 3600 * k, a: 0.01, d: 0.4, g: 0.42 }); N({ buf: B, f0: 1500, f1: 200, d: 0.25, g: 0.4 }); break;
      case 'gunUp': for (const [f, a] of [[240, 0], [180, 0.09], [310, 0.17]]) { T({ type: 'square', f0: f, f1: f * 0.7, d: 0.05, g: 0.1, at: a }); N({ type: 'bandpass', f0: 2400, q: 4, d: 0.04, g: 0.3, at: a }); } break;
      case 'ready': T({ type: 'triangle', f0: 1760, d: 0.5, g: 0.2 }); T({ type: 'triangle', f0: 2637, d: 0.7, g: 0.13, at: 0.05 }); o.rev(0.5); break;
      case 'beam': case 'beamBig': case 'ultBeam': {
        const big = n === 'ultBeam' ? 1.5 : n === 'beamBig' ? 1.1 : 0.75; o.rev(0.5); N({ buf: B, f0: 5200, f1: 700, a: 0.01, d: dur + 0.5, g: 1.05 * big, dist: true }); N({ type: 'bandpass', f0: 2400, f1: 1500, a: 0.02, d: dur + 0.2, g: 0.45 * big, q: 1.3 });
        for (const d of [-14, 0, 12]) T({ type: 'sawtooth', f0: 74 * (n === 'ultBeam' ? 0.75 : 1), f1: 55, a: 0.02, d: dur + 0.3, g: 0.2 * big, det: d, dist: true }); T({ type: 'sawtooth', f0: 880, f1: 590, d: dur, g: 0.05 * big }); T({ f0: 200, f1: 24, d: 0.9, g: 1.1 * big }); break;
      }
      case 'vent': N({ type: 'highpass', f0: 5000, f1: 1800, a: 0.02, d: 0.7, g: 0.22 }); break;
      case 'crumble': N({ buf: B, f0: rand(800, 1700), f1: 100, d: 0.4, g: 0.6, dist: true }); break;
      case 'meteor': o.rev(0.9); N({ type: 'highpass', f0: 1800, f1: 500, d: 0.12, g: 1 }); N({ buf: B, f0: 4200, f1: 40, d: 2.4, g: 1.5, dist: true }); T({ f0: 150, f1: 18, d: 1.9, g: 1.3 }); N({ buf: B, f0: 600, f1: 50, a: 0.12, d: 2.8, g: 1, at: 0.1 }); break;
      case 'ultStart': o.rev(1); T({ type: 'sawtooth', f0: 55, f1: 440, a: 1, d: 1.7, g: 0.18 }); T({ type: 'sawtooth', f0: 55.6, f1: 443, a: 1, d: 1.7, g: 0.18 }); N({ type: 'bandpass', f0: 200, f1: 6000, a: 1.4, d: 1.3, g: 0.55 }); for (const f of [293.7, 440, 587.3, 880]) T({ type: 'triangle', f0: f, d: 2.2, g: 0.09, a: 0.3 }); T({ f0: 110, f1: 30, d: 1, g: 0.8 }); break;
      case 'bits': o.rev(0.6); for (let i = 0; i < 6; i++) { T({ type: 'triangle', f0: 900 + i * 210, f1: 1500 + i * 260, d: 0.22, g: 0.12, at: i * 0.045 }); N({ type: 'bandpass', f0: 3000 + i * 500, q: 4, d: 0.07, g: 0.35, at: i * 0.045 }); } break;
      case 'nova': o.rev(1.2); N({ buf: B, f0: 6000, f1: 36, d: 4.6, g: 1.7, dist: true }); T({ f0: 120, f1: 16, d: 3.6, g: 1.5 }); N({ buf: B, f0: 420, f1: 40, a: 0.5, d: 4.5, g: 1.2, at: 0.2 }); N({ type: 'highpass', f0: 1200, f1: 3000, d: 0.5, g: 0.8 }); break;
      case 'rank': T({ type: 'square', f0: midi(74 + k * 2), d: 0.12, g: 0.06 }); T({ type: 'square', f0: midi(81 + k * 2), d: 0.3, g: 0.07, at: 0.08 }); o.rev(0.4); break;
      case 'rebuild': o.rev(0.8); for (let i = 0; i < 8; i++) T({ type: 'triangle', f0: midi([62, 65, 69, 74, 77, 81, 86, 89][i]), d: 0.7, g: 0.1, at: i * 0.07 }); N({ type: 'bandpass', f0: 300, f1: 4000, a: 0.5, d: 1.2, g: 0.35 }); break;
      case 'feather': N({ type: 'bandpass', f0: 5200 * k, f1: 1500, a: 0.004, d: 0.13, g: 0.42, q: 1.8 }); T({ type: 'triangle', f0: 1900 * k, f1: 620, d: 0.08, g: 0.07 }); T({ f0: 150, f1: 60, d: 0.09, g: 0.35 }); break;
      case 'stick': N({ type: 'bandpass', f0: 3400, q: 6, d: 0.06, g: 0.5 }); T({ type: 'triangle', f0: 1250, f1: 1180, d: 0.22, g: 0.10 }); break;
      case 'fanOpen': for (let i = 0; i < 9; i++) N({ type: 'bandpass', f0: 1500 + i * 260, q: 5, d: 0.035, g: 0.34, at: i * 0.019 }); N({ type: 'bandpass', f0: 700, f1: 3200, a: 0.03, d: 0.3, g: 0.4 }); break;
      case 'fanShut': for (let i = 0; i < 7; i++) N({ type: 'bandpass', f0: 3600 - i * 280, q: 5, d: 0.03, g: 0.36, at: i * 0.014 }); N({ type: 'bandpass', f0: 1900, q: 2.4, d: 0.09, g: 1, at: 0.11 }); T({ type: 'square', f0: 420, f1: 210, d: 0.06, g: 0.12, at: 0.11 }); break;
      case 'fanBig': o.rev(0.8); for (let i = 0; i < 12; i++) N({ buf: B, f0: 900 + i * 150, f1: 240, d: 0.12, g: 0.8, at: i * 0.036, dist: true }); N({ type: 'bandpass', f0: 180, f1: 1500, a: 0.5, d: 0.6, g: 0.9 }); T({ type: 'sawtooth', f0: 62, f1: 48, a: 0.2, d: 0.9, g: 0.16 }); break;
      case 'gust': o.rev(0.6); N({ type: 'bandpass', f0: 260, f1: 1500, a: 0.12, d: 1.5, g: 1.1, q: 0.8 }); N({ buf: B, f0: 1800, f1: 120, a: 0.05, d: 2.4, g: 1.1, dist: true }); T({ f0: 90, f1: 34, d: 1.2, g: 0.9 }); break;
      case 'bird': o.rev(1); T({ type: 'sawtooth', f0: 1350, f1: 2300, a: 0.05, d: 0.34, g: 0.09 }); T({ type: 'sawtooth', f0: 2300, f1: 760, a: 0.02, d: 0.9, g: 0.10, at: 0.26 }); T({ type: 'triangle', f0: 1160, f1: 390, a: 0.02, d: 1.0, g: 0.16, at: 0.28 }); N({ buf: B, f0: 3800, f1: 120, d: 1.8, g: 1.2, dist: true }); N({ type: 'bandpass', f0: 900, f1: 260, a: 0.1, d: 1.6, g: 0.7 }); break;
      case 'needle': for (let i = 0; i < 3; i++) { T({ type: 'triangle', f0: (2300 + i * 420) * k, f1: 900 + i * 150, d: 0.12, g: 0.09, at: i * 0.016 }); N({ type: 'bandpass', f0: 6200, f1: 2600, d: 0.06, g: 0.2, q: 2, at: i * 0.016 }); } T({ f0: 210, f1: 70, d: 0.1, g: 0.35 }); break;
      case 'ray': T({ type: 'sawtooth', f0: 2600 * k, f1: 420, d: 0.16, g: 0.10, dist: true }); N({ type: 'bandpass', f0: 4800, f1: 900, d: 0.14, g: 0.4, q: 1.2 }); T({ f0: 160, f1: 44, d: 0.16, g: 0.6 }); break;
      case 'shatter': o.rev(0.7); for (let i = 0; i < 10; i++) T({ type: 'triangle', f0: rand(1800, 5200), d: rand(0.15, 0.5), g: 0.06, at: i * 0.012 }); N({ type: 'highpass', f0: 4200, f1: 7000, d: 0.4, g: 0.35 }); break;
      case 'rain': o.rev(0.8); N({ type: 'bandpass', f0: 5200, f1: 1800, a: 0.2, d: dur, g: 0.42, q: 0.7 }); for (const f of [587, 880, 1175]) T({ type: 'triangle', f0: f, f1: f * 0.5, a: 0.05, d: dur, g: 0.06 }); break;
      case 'lance': T({ type: 'sawtooth', f0: 3000 * k, f1: 260, d: 0.2, g: 0.07 }); N({ type: 'bandpass', f0: 5600, f1: 700, d: 0.18, g: 0.35 }); break;
      case 'well': o.rev(1); T({ f0: 36, f1: 78, a: 1.2, d: 2.0, g: 1.1 }); T({ type: 'sawtooth', f0: 48, f1: 190, a: 1.5, d: 1.9, g: 0.14 }); N({ buf: B, f0: 160, f1: 2600, a: 1.7, d: 1.9, g: 1.1, dist: true }); N({ type: 'bandpass', f0: 300, f1: 5200, a: 1.8, d: 1.9, g: 0.35 }); break;
      case 'sun': o.rev(0.8); N({ buf: B, f0: 420, f1: 3800, a: dur * 0.9, d: dur, g: 1.4, dist: true }); T({ type: 'sawtooth', f0: 44, f1: 92, a: dur * 0.8, d: dur, g: 0.24, dist: true }); T({ f0: 120, f1: 30, d: 1.0, g: 1 }); break;
      case 'swap': o.rev(0.5); N({ type: 'bandpass', f0: 600, f1: 5200, a: 0.05, d: 0.26, g: 0.6 }); for (const [f, a] of [[392, 0], [587, 0.06], [880, 0.12]]) T({ type: 'triangle', f0: f, d: 0.35, g: 0.12, at: a }); T({ f0: 130, f1: 40, d: 0.3, g: 0.7, at: 0.1 }); break;
      case 'ui': T({ type: 'triangle', f0: 880, f1: 1320, d: 0.12, g: 0.12 }); break;
    }
  }
  loop(n) {
    if (!this.ok || n !== 'charge') return null; const C = this.c, g = C.createGain(), a = C.createOscillator(), b = C.createOscillator(), f = C.createBiquadFilter(); g.gain.value = 0; a.type = b.type = 'sawtooth'; f.type = 'lowpass'; f.Q.value = 6; a.connect(f); b.connect(f); f.connect(g).connect(this.sfx); a.start(); b.start();
    return { set: (k) => { const t = C.currentTime; g.gain.setTargetAtTime(0.05 + k * 0.13, t, 0.05); a.frequency.setTargetAtTime(70 + k * k * 260, t, 0.04); b.frequency.setTargetAtTime(71.5 + k * k * 264, t, 0.04); f.frequency.setTargetAtTime(300 + k * 3600, t, 0.04); }, stop: () => { const t = C.currentTime; g.gain.setTargetAtTime(0, t, 0.03); a.stop(t + 0.3); b.stop(t + 0.3); } };
  }
  under(on) { if (!this.ok || on === this.uw) return; this.uw = on; this.lp.frequency.setTargetAtTime(on ? 420 : 20000, this.c.currentTime, on ? 0.05 : 0.09); }
  hush(t) { if (!this.ok) return; const g = this.duck.gain, n = this.c.currentTime; g.cancelScheduledValues(n); g.setTargetAtTime(0.0, n, 0.025); g.setValueAtTime(1, n + t); }

  // ---------- 每帧 ----------
  update(dt, rig, pl, rank, ult) {
    if (!this.ok) return; const t = this.c.currentTime, c = rig.cam.position; this.L.x = c.x; this.L.y = c.y; this.L.z = c.z; this.L.rx = -Math.cos(rig.yaw); this.L.rz = Math.sin(rig.yaw); this.recent = Math.max(0, this.recent - dt * 26);
    const v = pl.vel.length(), th = pl.thrust; this.thr.g.setTargetAtTime(0.17 * Math.min(th, 1) + 0.34 * pl.boostK, t, 0.06); this.thr.f.setTargetAtTime(140 + th * 130 + pl.boostK * 420, t, 0.06); this.jet.g.setTargetAtTime(0.03 * Math.min(th, 1) + 0.085 * pl.boostK, t, 0.06); this.jet.f.setTargetAtTime(700 + v * 5, t, 0.08); this.wind.g.setTargetAtTime(clamp(v / 420, 0, 1) * 0.16, t, 0.1); this.wind.f.setTargetAtTime(260 + v * 3, t, 0.1);
    const h = Math.max(0, pl.pos.y); this.city.g.setTargetAtTime(0.16 * Math.exp(-h / 260), t, 0.4); const R = ult ? 6 : rank, L = { pad: 0.9, pulse: R >= 2 ? 0.62 : R >= 1 ? 0.42 : 0.20, taiko: R >= 1 ? Math.min(1, 0.45 + R * 0.12) : 0, tick: R >= 2 ? 0.16 : 0, brass: R >= 3 ? 0.55 : 0, lead: R >= 4 ? 0.36 : 0 };
    for (const k in L) this.layers[k].gain.setTargetAtTime(L[k], t, L[k] > this.layers[k].gain.value ? 0.12 : 0.9);
    if (this.next < t - 0.5) this.next = t + 0.05;
    while (this.next < t + 0.14) { this.seq(this.step, this.next); this.step = (this.step + 1) % 128; this.next += S16; }
  }
  seq(s, t) {
    const at = t - this.c.currentTime, bar = s >> 4, q = s & 15, [root, tri] = CH[bar], L = this.layers;
    if (q === 0) { for (const n of tri) for (const d of [-9, 8]) this.voice(L.pad, midi(n - 12), t, S16 * 16.5, { det: d, a: 0.35, g: 0.07, f0: 380, f1: 900 }); this.voice(L.pad, midi(root - 12), t, S16 * 16.5, { type: 'triangle', a: 0.1, g: 0.22, f0: 300, f1: 300 }); }
    const ac = q % 4 === 0 ? 1 : q % 2 === 0 ? 0.66 : 0.42; this.voice(L.pulse, midi(root + (q === 7 || q === 15 ? 12 : q === 11 ? 7 : 0)), t, S16 * 0.9, { a: 0.004, g: 0.30 * ac, f0: 260 + 700 * ac, f1: 180, q: 3 });
    const k = TAIKO[q] * (bar === 7 && q > 10 ? 1.2 : 1); if (k) { this.tone(L.taiko, { f0: 118, f1: 41, d: 0.34, g: 0.95 * k, at }); this.noise(L.taiko, { buf: this.brown, f0: 900, f1: 120, d: 0.13, g: 0.7 * k, at }); }
    this.noise(L.tick, { type: 'bandpass', f0: 6200, q: 2.5, d: 0.025, g: q % 4 === 2 ? 1 : 0.4, at });
    if (q === 0 || q === 10) for (const n of tri) for (const d of [-7, 7]) this.voice(L.brass, midi(n - 12), t, S16 * (q ? 3 : 7), { det: d, a: 0.05, g: 0.10, f0: 300, f1: 1700, q: 1.2 });
    const ld = this.leadT[s]; if (ld) for (const [d, g] of [[-6, 0.17], [6, 0.17], [1200, 0.05]]) this.voice(L.lead, midi(ld[0]), t, ld[1] * S16 * 4.2, { det: d, a: 0.10, g, f0: 900, f1: 2300, q: 0.7 });
  }
  // 带滤波包络的一个声部
  voice(to, f, t, d, { type = 'sawtooth', det = 0, a = 0.01, g = 0.1, f0 = 400, f1 = 800, q = 0.8 } = {}) { const C = this.c, o = C.createOscillator(), fl = C.createBiquadFilter(), e = C.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.linearRampToValueAtTime(f1, t + d * 0.5); fl.frequency.linearRampToValueAtTime(f0, t + d); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, t + Math.max(a, d * 0.7)); e.gain.linearRampToValueAtTime(0.0001, t + d + 0.06); o.connect(fl).connect(e).connect(to); o.start(t); o.stop(t + d + 0.1); }
}
