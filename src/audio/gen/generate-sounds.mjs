#!/usr/bin/env node
// Procedural sound-effect generator for the arcade ice-hockey game.
// Pure Node.js, no dependencies. Every sound is synthesized from scratch
// (oscillators, filtered noise, modal resonators, envelopes, reverb), so the
// output is original and released under CC0 1.0.
//
// Usage (from _ui_audio_fx):  node src/audio/gen/generate-sounds.mjs
// Output: public/sounds/synth/*.wav  (16-bit PCM mono, 22050 Hz)
// Deterministic: each sound uses its own PRNG seeded from its file name.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 22050;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../../../public/sounds/synth');
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- PRNG
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
let rnd = mulberry32(1);
const R = (a = 0, b = 1) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

// ---------------------------------------------------------------- basics
const len = (d) => Math.max(1, Math.ceil(d * SR));
const buf = (d) => new Float32Array(len(d));
function noise(d) { const o = buf(d); for (let i = 0; i < o.length; i++) o[i] = rnd() * 2 - 1; return o; }
function mixInto(dst, src, gain = 1, offsetSec = 0) {
  const off = Math.round(offsetSec * SR);
  for (let i = 0; i < src.length; i++) { const j = i + off; if (j >= 0 && j < dst.length) dst[j] += src[i] * gain; }
  return dst;
}
function mulEnv(x, fn) { for (let i = 0; i < x.length; i++) x[i] *= fn(i / SR); return x; }
function scale(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
// attack (linear) then exponential decay
const expEnv = (tau, attack = 0.001) => (t) => (t < attack ? t / attack : Math.exp(-(t - attack) / tau));
// attack / hold / exponential release
const ahr = (a, h, tau) => (t) => (t < a ? t / a : t < a + h ? 1 : Math.exp(-(t - a - h) / tau));
const smooth = (x) => x * x * (3 - 2 * x);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------- biquad (RBJ cookbook)
function coeffs(type, f, Q, g) {
  f = clamp(f, 10, SR * 0.45);
  const w = (2 * Math.PI * f) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Q);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lp': b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'hp': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'peak': {
      const A = 10 ** (g / 40);
      b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; break;
    }
    default: throw new Error('filter ' + type);
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
// f may be a number, a function of time (s), or a Float32Array (per sample)
function biquad(x, type, f, Q = 0.707, g = 0) {
  const out = new Float32Array(x.length);
  const isFn = typeof f === 'function', isArr = f instanceof Float32Array;
  const fAt = (i) => (isFn ? f(i / SR) : isArr ? f[Math.min(i, f.length - 1)] : f);
  let k = coeffs(type, fAt(0), Q, g);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    if ((isFn || isArr) && (i & 15) === 0) k = coeffs(type, fAt(i), Q, g);
    const xi = x[i];
    const y = k[0] * xi + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = y; out[i] = y;
  }
  return out;
}
function onePoleLP(x, fc) {
  const a = Math.exp((-2 * Math.PI * fc) / SR); let y = 0; const o = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; o[i] = y; }
  return o;
}

// ---------------------------------------------------------------- oscillators
function polyblep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
function osc(d, freq, shape = 'sine') {
  const o = buf(d); let ph = 0;
  const isFn = typeof freq === 'function', isArr = freq instanceof Float32Array;
  for (let i = 0; i < o.length; i++) {
    const f = isFn ? freq(i / SR) : isArr ? freq[i] : freq;
    const dt = f / SR;
    let v;
    switch (shape) {
      case 'sine': v = Math.sin(2 * Math.PI * ph); break;
      case 'tri': v = 1 - 4 * Math.abs(ph - 0.5); break;
      case 'saw': v = 2 * ph - 1 - polyblep(ph, dt); break;
      case 'square': v = (ph < 0.5 ? 1 : -1) + polyblep(ph, dt) - polyblep((ph + 0.5) % 1, dt); break;
    }
    o[i] = v;
    ph += dt; ph -= Math.floor(ph);
  }
  return o;
}
// sum of exponentially decaying sines (modal synthesis): {f, a, d}
function modal(d, modes) {
  const o = buf(d);
  for (const m of modes) {
    if (m.f >= SR * 0.47) continue;
    const w = (2 * Math.PI * m.f) / SR, dec = Math.exp(-1 / (m.d * SR));
    let amp = m.a;
    for (let i = 0; i < o.length; i++) { o[i] += amp * Math.sin(w * i); amp *= dec; }
  }
  return o;
}

// ---------------------------------------------------------------- effects
function saturate(x, drive = 2) { const n = Math.tanh(drive); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / n; return x; }
// Freeverb-style Schroeder reverb (combs with damping + allpasses)
function reverb(x, { room = 0.84, damp = 0.3, wet = 0.3, dry = 1, tail = 0 } = {}) {
  const n = x.length + len(tail);
  const combs = [558, 594, 638, 678, 712, 750].map((d) => ({ d, b: new Float32Array(d), i: 0, f: 0 }));
  const aps = [278, 112, 85].map((d) => ({ d, b: new Float32Array(d), i: 0 }));
  const out = new Float32Array(n);
  for (let s = 0; s < n; s++) {
    const xin = s < x.length ? x[s] : 0;
    const v = xin * 0.15;
    let acc = 0;
    for (const c of combs) {
      const y = c.b[c.i];
      c.f = y * (1 - damp) + c.f * damp;
      c.b[c.i] = v + c.f * room;
      c.i = (c.i + 1) % c.d; acc += y;
    }
    for (const a of aps) {
      const bo = a.b[a.i]; const y = -acc + bo;
      a.b[a.i] = acc + bo * 0.5; a.i = (a.i + 1) % a.d; acc = y;
    }
    out[s] = xin * dry + acc * wet;
  }
  return out;
}
function echo(x, delay, fb, mix, tail = 0) {
  const n = x.length + len(tail), D = Math.round(delay * SR), o = new Float32Array(n), line = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const xin = i < x.length ? x[i] : 0;
    const dl = i >= D ? line[i - D] : 0;
    line[i] = xin + dl * fb; o[i] = xin + dl * mix;
  }
  return o;
}
function fitLength(x, d) { const o = buf(d); o.set(x.subarray(0, Math.min(x.length, o.length))); return o; }

// sparse click train ringing through resonant band-passes: glass/board rattle
function rattle(d, { count = 10, start = 0.01, tau = 0.08, freqs = [2300, 3600, 4800], q = 9, amp = 1 }) {
  const imp = buf(d);
  for (let k = 0; k < count; k++) {
    const t = start + -Math.log(1 - rnd() * 0.97) * tau;
    const i = Math.round(t * SR);
    if (i >= imp.length - 2) continue;
    const a = Math.exp(-(t - start) / (tau * 1.4)) * R(0.4, 1) * (rnd() < 0.5 ? -1 : 1);
    imp[i] += a; imp[i + 1] -= a * 0.5;
  }
  const o = buf(d);
  for (const f of freqs) mixInto(o, biquad(imp, 'bp', f * R(0.93, 1.07), q), 1);
  mixInto(o, biquad(imp, 'hp', 3000), 0.3);
  return scale(o, amp);
}

// ---------------------------------------------------------------- voices (crowd)
const VOWELS = {
  a: [730, 1090, 2440], ae: [660, 1720, 2410], e: [530, 1840, 2480], i: [300, 2200, 2900],
  o: [570, 840, 2410], u: [300, 870, 2240], uh: [520, 1190, 2390], oh: [450, 800, 2500],
};
// One formant-filtered "voice". f0Arr, F (3 formant arrays) and ampArr are per-sample arrays.
function formantVoice(n, f0Arr, F, ampArr, breath = 0.3, brightness = 1) {
  const src = osc(n / SR, f0Arr, 'saw');
  for (let i = 0; i < n; i++) src[i] = src[i] * 0.7 + (rnd() * 2 - 1) * breath;
  const o = new Float32Array(n);
  mixInto(o, biquad(src, 'bp', F[0], 5), 1.0);
  mixInto(o, biquad(src, 'bp', F[1], 7), 0.55 * brightness);
  mixInto(o, biquad(src, 'bp', F[2], 9), 0.25 * brightness);
  for (let i = 0; i < n; i++) o[i] *= ampArr[i];
  return o;
}
// babbling voice: random syllables with vowels, pauses, intonation
function babbleVoice(d, { f0 = 150, sylMin = 0.1, sylMax = 0.28, pause = 0.25, vowels = Object.keys(VOWELS), breath = 0.3, globalEnv = null, pitchEnv = null, brightness = 1 }) {
  const n = len(d);
  const F = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const amp = new Float32Array(n), pitch = new Float32Array(n);
  let i = 0, cf = VOWELS[pick(vowels)].slice(), ca = 0, cp = f0;
  const sm = 1 - Math.exp(-1 / (0.03 * SR));
  while (i < n) {
    const segLen = Math.round(R(sylMin, sylMax) * SR);
    const tv = VOWELS[pick(vowels)];
    const ta = rnd() < pause ? 0 : R(0.45, 1);
    const tp = f0 * R(0.88, 1.15);
    for (let k = 0; k < segLen && i < n; k++, i++) {
      for (let j = 0; j < 3; j++) { cf[j] += (tv[j] - cf[j]) * sm; F[j][i] = cf[j]; }
      // syllable shape: rise then fall inside each segment
      const shape = Math.sin(Math.PI * Math.min(1, (k + 1) / segLen)) ** 0.5;
      ca += (ta * shape - ca) * sm; amp[i] = ca * (globalEnv ? globalEnv(i / SR) : 1);
      cp += (tp - cp) * sm * 0.5; pitch[i] = cp * (pitchEnv ? pitchEnv(i / SR) : 1) * (1 + 0.01 * Math.sin(i * 0.002));
    }
  }
  return formantVoice(n, pitch, F, amp, breath, brightness);
}

// ---------------------------------------------------------------- sound recipes
const SOUNDS = [];
const def = (name, fn, opts = {}) => SOUNDS.push({ name, fn, opts });

// --- stick / puck ---
function crack({ hpF = 1800, peakF = 3000, tau = 0.005, d = 0.06 }) {
  let c = noise(d); mulEnv(c, expEnv(tau, 0.0004));
  c = biquad(c, 'hp', hpF, 0.7); c = biquad(c, 'peak', peakF, 2, 9);
  return c;
}
function woodModes(f0, decay = 0.018, d = 0.12) {
  return modal(d, [
    { f: f0, a: 0.5, d: decay }, { f: f0 * R(1.55, 1.7), a: 0.4, d: decay * 0.66 },
    { f: f0 * R(2.4, 2.7), a: 0.3, d: decay * 0.45 }, { f: f0 * R(3.6, 4.1), a: 0.2, d: decay * 0.28 },
  ]);
}
function thump(d, fEnd, fStart, sweepTau, tau) {
  const t = osc(d, (x) => fEnd + (fStart - fEnd) * Math.exp(-x / sweepTau), 'sine');
  return mulEnv(t, expEnv(tau, 0.001));
}

function shot(big) {
  const D = big ? 0.5 : 0.25, o = buf(D), hit = big ? 0.015 : 0.01;
  // blade scraping the ice just before contact
  let sc = noise(0.15); sc = biquad(sc, 'bp', R(3500, 5000), 1.2); mulEnv(sc, expEnv(big ? 0.05 : 0.035, 0.004));
  mixInto(o, sc, big ? 0.22 : 0.15);
  mixInto(o, crack({ peakF: R(2600, 3400), tau: R(0.004, 0.007) }), big ? 1.3 : 1.0, hit);
  mixInto(o, woodModes(R(900, 1200), big ? 0.024 : 0.018), 0.9, hit);
  mixInto(o, thump(0.25, 55, 170, 0.025, big ? 0.08 : 0.045), big ? 1.1 : 0.7, hit);
  if (big) {
    // whoosh tail of the puck flying away
    let w = noise(0.48);
    w = biquad(w, 'bp', (t) => 700 + 2300 * Math.sin(Math.PI * Math.min(t / 0.42, 1)), 1.4);
    mulEnv(w, (t) => (t < 0.07 ? t / 0.07 : Math.exp(-(t - 0.07) / 0.12)));
    mixInto(o, w, 0.55, 0.02);
    saturate(o, 1.6);
    return fitLength(reverb(o, { room: 0.7, wet: 0.18 }), D);
  }
  return saturate(o, 1.8);
}
for (const v of [1, 2, 3]) def(`shot_${v}`, () => shot(false));
def('shot_charged', () => shot(true));

for (const v of [1, 2]) def(`pass_${v}`, () => {
  const o = buf(0.12);
  mixInto(o, crack({ hpF: 1500, peakF: R(2000, 2500), tau: 0.0022, d: 0.03 }), 0.6);
  mixInto(o, woodModes(R(1300, 1600), 0.011, 0.1), 0.8);
  mixInto(o, thump(0.1, 80, 150, 0.015, 0.025), 0.45);
  return o;
});

for (const v of [1, 2]) def(`stick_${v}`, () => {
  const o = buf(0.15);
  const clack = (f0) => {
    const x = modal(0.13, [
      { f: f0, a: 0.6, d: 0.035 }, { f: f0 * R(2.2, 2.4), a: 0.45, d: 0.02 },
      { f: f0 * R(3.8, 4.1), a: 0.3, d: 0.012 }, { f: f0 * R(5.1, 5.5), a: 0.15, d: 0.006 },
    ]);
    let c = noise(0.02); mulEnv(c, expEnv(0.003)); c = biquad(c, 'bp', 2000, 1.2);
    return mixInto(x, c, 0.7);
  };
  mixInto(o, clack(R(650, 850)), 1);
  mixInto(o, clack(R(700, 950)), R(0.35, 0.5), R(0.025, 0.04));
  return o;
});

for (const v of [1, 2]) def(`post_${v}`, () => {
  const f0 = v === 1 ? 523 : 612, D = 0.85, o = buf(D);
  mixInto(o, modal(D, [
    { f: f0, a: 0.6, d: 0.22 }, { f: f0 * 1.004, a: 0.3, d: 0.2 },
    { f: f0 * 2.76, a: 0.5, d: 0.18 }, { f: f0 * 5.4, a: 0.35, d: 0.12 },
    { f: f0 * 8.93, a: 0.25, d: 0.07 }, { f: f0 * 13.34, a: 0.15, d: 0.04 },
  ]), 1);
  let c = noise(0.02); mulEnv(c, expEnv(0.002)); c = biquad(c, 'hp', 3000);
  mixInto(o, c, 0.6);
  mixInto(o, thump(0.06, 150, 260, 0.01, 0.02), 0.4);
  saturate(o, 1.3);
  return fitLength(reverb(o, { room: 0.75, wet: 0.15 }), D);
});

for (const v of [1, 2, 3]) def(`board_${v}`, () => {
  const D = 0.35, o = buf(D);
  mixInto(o, modal(D, [
    { f: R(80, 100), a: 1, d: 0.07 }, { f: R(140, 170), a: 0.6, d: 0.05 }, { f: R(230, 280), a: 0.4, d: 0.03 },
  ]), 1);
  let n = noise(0.08); mulEnv(n, expEnv(0.015)); n = biquad(n, 'lp', 900);
  mixInto(o, n, 0.9);
  mixInto(o, modal(0.06, [{ f: R(600, 750), a: 0.3, d: 0.012 }, { f: R(1000, 1200), a: 0.2, d: 0.008 }]), 0.8);
  mixInto(o, rattle(D, { count: Math.round(R(8, 14)), start: 0.015, tau: 0.07, amp: 0.35 }), 1);
  return o;
});

for (const v of [1, 2]) def(`check_${v}`, () => {
  const D = 0.6, o = buf(D);
  mixInto(o, modal(D, [
    { f: R(50, 60), a: 1, d: 0.15 }, { f: R(90, 105), a: 0.7, d: 0.1 }, { f: R(145, 165), a: 0.45, d: 0.06 },
  ]), 1);
  let body = noise(0.3); mulEnv(body, expEnv(0.09, 0.003)); body = biquad(body, 'lp', 250, 0.9);
  mixInto(o, body, 2.2);
  mixInto(o, modal(0.08, [{ f: R(550, 700), a: 0.3, d: 0.015 }, { f: R(950, 1150), a: 0.2, d: 0.01 }]), 0.8);
  mixInto(o, rattle(D, { count: Math.round(R(22, 30)), start: 0.012, tau: 0.15, amp: 0.5 }), 1);
  saturate(o, 1.5);
  return fitLength(reverb(o, { room: 0.7, wet: 0.12 }), D);
});

def('check_light', () => {
  const o = buf(0.25);
  let n = noise(0.2); mulEnv(n, expEnv(0.05, 0.004)); n = biquad(n, 'lp', 450, 0.8);
  mixInto(o, n, 1.6);
  mixInto(o, thump(0.2, 70, 120, 0.02, 0.06), 0.7);
  let cl = noise(0.15); mulEnv(cl, expEnv(0.06, 0.01)); cl = biquad(cl, 'bp', 1800, 0.8);
  mixInto(o, cl, 0.15);
  return o;
});

// --- skating ---
function grain(d, rate, depth) {
  const g = onePoleLP(noise(d), rate);
  let m = 0; for (const v of g) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < g.length; i++) g[i] = 1 - depth + depth * Math.abs(g[i] / m);
  return g;
}
for (const v of [1, 2, 3]) def(`skate_${v}`, () => {
  const D = 0.3, f0 = R(2200, 3000), sweep = R(1.5, 2.0), att = R(0.03, 0.06);
  const env = (t) => (t < att ? smooth(t / att) : Math.exp(-(t - att) / 0.07));
  const g = grain(D, 80, 0.5);
  let a = biquad(noise(D), 'bp', (t) => f0 * (1 + (sweep - 1) * (t / D)), 1.5);
  let b = biquad(noise(D), 'hp', 6000);
  const o = buf(D);
  mixInto(o, a, 1); mixInto(o, b, 0.3);
  for (let i = 0; i < o.length; i++) o[i] *= env(i / SR) * g[i];
  return o;
}, { peakDb: -3 });

def('skate_stop', () => {
  const D = 0.6, o = buf(D);
  mixInto(o, biquad(noise(D), 'bp', (t) => 6000 - 3500 * (t / D), 0.9), 1);
  mixInto(o, biquad(noise(D), 'hp', 4000), 0.6);
  mixInto(o, biquad(noise(D), 'bp', 1200, 1.2), 0.3);
  const g = grain(D, 150, 0.6);
  const env = (t) => (t < 0.015 ? t / 0.015 : t < 0.25 ? 1 - 0.4 * ((t - 0.015) / 0.235) : 0.6 * Math.exp(-(t - 0.25) / 0.1));
  for (let i = 0; i < o.length; i++) o[i] *= env(i / SR) * g[i];
  return o;
});

def('puck_ice', () => {
  const D = 0.3, o = buf(D);
  mixInto(o, modal(0.1, [{ f: 180, a: 0.6, d: 0.02 }, { f: 320, a: 0.35, d: 0.015 }]), 1);
  let c = noise(0.01); mulEnv(c, expEnv(0.0015)); c = biquad(c, 'hp', 2500);
  mixInto(o, c, 0.3);
  let s = biquad(noise(D), 'bp', (t) => 1800 - 600 * (t / D), 1);
  const g = grain(D, 60, 0.5);
  for (let i = 0; i < s.length; i++) s[i] *= expEnv(0.09, 0.01)(i / SR) * g[i];
  mixInto(o, s, 0.35);
  return o;
}, { peakDb: -4 });

def('faceoff_drop', () => {
  const D = 0.25, o = buf(D);
  const hit = (g, off) => {
    let c = noise(0.01); mulEnv(c, expEnv(0.0015)); c = biquad(c, 'hp', 2500);
    mixInto(o, c, 0.5 * g, off);
    mixInto(o, modal(0.12, [{ f: 200, a: 0.8, d: 0.03 }, { f: 380, a: 0.5, d: 0.02 },
      { f: 1500, a: 0.2, d: 0.015 }, { f: 2600, a: 0.12, d: 0.01 }]), g, off);
  };
  hit(1, 0); hit(0.4, 0.07); hit(0.15, 0.11);
  return o;
});

// --- crowd ---
function crowd({ d, voices, f0Lo, f0Hi, vowels, sylMin, sylMax, pause, breath, env, pitchEnv, bed = 0.5, bedLP = 700, roomWet = 0.5, brightness = 1 }) {
  const o = buf(d);
  for (let k = 0; k < voices; k++) {
    let v = babbleVoice(d, { f0: R(f0Lo, f0Hi), sylMin, sylMax, pause, vowels, breath, globalEnv: env, pitchEnv, brightness });
    v = biquad(v, 'lp', R(1500, 3500)); // distance
    mixInto(o, v, R(0.3, 1) / Math.sqrt(voices));
  }
  // diffuse low-mid bed with slow amplitude modulation
  const am = onePoleLP(noise(d), 0.4);
  let m = 0; for (const v of am) m = Math.max(m, Math.abs(v));
  let b = biquad(noise(d), 'lp', bedLP, 0.6); b = biquad(b, 'peak', 400, 1, 4);
  for (let i = 0; i < b.length; i++) b[i] *= (0.7 + 0.3 * am[i] / m) * (env ? env(i / SR) : 1);
  mixInto(o, b, bed);
  let r = reverb(o, { room: 0.88, damp: 0.4, wet: roomWet });
  r = biquad(r, 'hp', 60); r = biquad(r, 'lp', 4500);
  return r;
}

def('crowd_loop', () => {
  const L = 8, X = 1, PRE = 1; // loop length, crossfade, reverb warm-up
  const y = crowd({ d: PRE + L + X, voices: 30, f0Lo: 90, f0Hi: 240, vowels: Object.keys(VOWELS),
    sylMin: 0.1, sylMax: 0.28, pause: 0.3, breath: 0.35, bed: 0.6 });
  const s = y.subarray(len(PRE));
  const N = len(L), XN = len(X), o = new Float32Array(N);
  for (let i = 0; i < N; i++) o[i] = s[i];
  for (let i = 0; i < XN; i++) { // equal-power crossfade of the tail onto the head
    const p = (i / XN) * Math.PI * 0.5;
    o[i] = s[N + i] * Math.cos(p) + s[i] * Math.sin(p);
  }
  return o;
}, { peakDb: -3, loop: true });

def('crowd_cheer', () => {
  const D = 4;
  const env = (t) => (t < 0.7 ? 0.15 + 0.85 * smooth(t / 0.7) : t < 1.9 ? 1 : Math.max(0, Math.exp(-(t - 1.9) / 0.7) * (1 - smooth(clamp((t - 3.6) / 0.4, 0, 1)))));
  const o = crowd({ d: D, voices: 40, f0Lo: 160, f0Hi: 380, vowels: ['a', 'ae', 'o', 'e', 'oh'],
    sylMin: 0.3, sylMax: 0.8, pause: 0.08, breath: 0.6, env, pitchEnv: (t) => 1 + 0.15 * env(t), bed: 0.3, bedLP: 2200, roomWet: 0.4, brightness: 1.3 });
  // roar of noise
  let roar = biquad(noise(D), 'bp', 900, 0.5); roar = biquad(roar, 'lp', 2500);
  mulEnv(roar, env); mixInto(o, roar, 0.35);
  // claps, density following the envelope
  const claps = buf(D);
  for (let i = 0; i < claps.length; i++) if (rnd() < 0.004 * env(i / SR)) claps[i] = R(-1, 1);
  let cl = biquad(claps, 'bp', 1500, 1.2); cl = reverb(cl, { room: 0.7, wet: 0.3 });
  mixInto(o, cl, 0.8);
  // a few fan whistles
  for (let k = 0; k < 3; k++) {
    const st = R(0.5, 1.8), f = R(1900, 2800), wd = R(0.25, 0.45);
    const w = osc(wd, (t) => f * (1 + 0.04 * Math.sin(2 * Math.PI * 6 * t) + 0.08 * t), 'sine');
    mulEnv(w, (t) => Math.sin(Math.PI * t / wd));
    mixInto(o, w, 0.06, st);
  }
  return fitLength(saturate(o, 1.5), D);
});

def('crowd_ooh', () => {
  const D = 1.5, n = len(D), o = buf(D);
  for (let k = 0; k < 35; k++) {
    const st = R(0, 0.12), f0 = R(130, 260);
    const F = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const f0a = new Float32Array(n), amp = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR, u = clamp((t - st) / 1.1, 0, 1);
      // vowel sweep: "oo" -> "oh" -> "uh"
      const v1 = VOWELS.u, v2 = VOWELS.oh, v3 = VOWELS.uh;
      for (let j = 0; j < 3; j++) F[j][i] = u < 0.5 ? v1[j] + (v2[j] - v1[j]) * smooth(u * 2) : v2[j] + (v3[j] - v2[j]) * smooth(u * 2 - 1);
      f0a[i] = f0 * (1 + 0.28 * Math.sin(Math.PI * clamp((t - st) / 1.0, 0, 1)) - 0.12 * clamp((t - st - 0.8) / 0.6, 0, 1)) * (1 + 0.006 * Math.sin(2 * Math.PI * 5 * t + k));
      const tt = t - st;
      amp[i] = tt < 0 ? 0 : tt < 0.18 ? smooth(tt / 0.18) : tt < 0.65 ? 1 : Math.exp(-(tt - 0.65) / 0.25);
    }
    let v = formantVoice(n, f0a, F, amp, 0.25, 0.8);
    v = biquad(v, 'lp', R(1500, 3000));
    mixInto(o, v, R(0.4, 1) / Math.sqrt(35));
  }
  let b = biquad(noise(D), 'bp', 450, 0.8); mulEnv(b, ahr(0.15, 0.5, 0.3)); mixInto(o, b, 0.08);
  let r = reverb(o, { room: 0.86, damp: 0.4, wet: 0.45 }); r = biquad(r, 'hp', 70);
  return fitLength(r, D);
});

// --- arena / referee ---
def('goal_horn', () => {
  const D = 3.0, NOTE = 2.5, o = buf(D);
  const notes = [110, 164.81, 220, 277.18];
  for (const nf of notes) {
    for (const cents of [-7, 0, 7]) {
      const det = 2 ** (cents / 1200), vph = R(0, 6.28);
      const f = (t) => nf * det * (1 - 0.03 * Math.exp(-t / 0.02)) * (1 + 0.004 * smooth(clamp(t / 0.4, 0, 1)) * Math.sin(2 * Math.PI * 5.2 * t + vph));
      mixInto(o, osc(NOTE + 0.5, f, 'saw'), nf < 150 ? 0.4 : 0.28);
    }
    mixInto(o, osc(NOTE + 0.5, (t) => nf * (1 + 0.003 * Math.sin(2 * Math.PI * 5.2 * t)), 'square'), 0.12);
  }
  mulEnv(o, (t) => (t < 0.05 ? smooth(t / 0.05) : t < NOTE ? 1 - 0.08 * (t / NOTE) : 0.92 * Math.exp(-(t - NOTE) / 0.08)));
  let x = biquad(o, 'lp', 2200, 0.7);
  x = biquad(x, 'peak', 450, 1.2, 6);
  x = biquad(x, 'peak', 1100, 1.5, 4);
  saturate(scale(x, 0.5), 2);
  return fitLength(reverb(x, { room: 0.87, damp: 0.35, wet: 0.35 }), D);
}, { fadeOut: 0.15 });

def('whistle', () => {
  const D = 0.6, o = buf(D);
  // irregular pea trill ~28 Hz
  const trill = onePoleLP(noise(D), 6); const tr = new Float32Array(trill.length);
  let ph = 0;
  for (let i = 0; i < tr.length; i++) { ph += (28 + 40 * trill[i]) / SR; tr[i] = Math.sin(2 * Math.PI * ph); }
  const f = new Float32Array(tr.length);
  for (let i = 0; i < f.length; i++) f[i] = 2800 + 110 * tr[i];
  const t1 = osc(D, f, 'sine');
  const f2 = f.map((v) => v * 2); const t2 = osc(D, f2, 'sine');
  for (let i = 0; i < o.length; i++) o[i] = (t1[i] + 0.15 * t2[i]) * (0.6 + 0.4 * tr[i]);
  mixInto(o, biquad(noise(D), 'bp', 2800, 2), 0.25);
  mixInto(o, biquad(noise(D), 'hp', 5000), 0.05);
  mulEnv(o, (t) => (t < 0.02 ? smooth(t / 0.02) : t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.09)));
  return o;
});

def('buzzer_end', () => {
  const D = 1.5, o = buf(D);
  mixInto(o, osc(D, 196, 'square'), 0.5);
  mixInto(o, osc(D, 207.6, 'square'), 0.4);
  mixInto(o, osc(D, 98, 'saw'), 0.4);
  saturate(o, 3);
  let x = biquad(o, 'lp', 3500, 0.7);
  mulEnv(x, (t) => (t < 0.005 ? t / 0.005 : t < 1.42 ? 1 : Math.max(0, 1 - (t - 1.42) / 0.07)));
  return x;
});

def('countdown_beep', () => {
  const D = 0.12, o = buf(D);
  mixInto(o, osc(D, 1000, 'sine'), 1);
  mixInto(o, osc(D, 2000, 'sine'), 0.15);
  mixInto(o, osc(D, 1000, 'tri'), 0.2);
  return mulEnv(o, (t) => (t < 0.003 ? t / 0.003 : t < 0.085 ? 1 : Math.max(0, 1 - (t - 0.085) / 0.03)));
}, { peakDb: -3 });

// --- UI ---
function blip(d, freq, tau, att = 0.002) {
  const o = buf(d);
  mixInto(o, osc(d, freq, 'tri'), 0.6);
  mixInto(o, osc(d, typeof freq === 'function' ? (t) => 2 * freq(t) : 2 * freq, 'sine'), 0.15);
  mixInto(o, osc(d, freq, 'sine'), 0.6);
  return mulEnv(o, expEnv(tau, att));
}
def('ui_move', () => blip(0.08, (t) => 900 + 300 * Math.min(1, t / 0.03), 0.022), { peakDb: -6 });
def('ui_select', () => {
  const o = buf(0.2);
  mixInto(o, blip(0.08, 660, 0.03), 0.8);
  mixInto(o, blip(0.14, 990, 0.045), 1, 0.06);
  return o;
}, { peakDb: -5 });
def('ui_back', () => biquad(blip(0.14, (t) => 420 + 280 * Math.exp(-t / 0.04), 0.045), 'lp', 3000), { peakDb: -6 });

def('powerup', () => {
  const D = 0.5, o = buf(D);
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
  notes.forEach((f, k) => {
    const n = buf(0.3);
    mixInto(n, osc(0.3, f, 'square'), 0.35);
    mixInto(n, osc(0.3, f, 'tri'), 0.6);
    mulEnv(n, expEnv(0.08, 0.003));
    mixInto(o, biquad(n, 'lp', 4500), 1, k * 0.05);
  });
  const sh = osc(0.4, (t) => 1500 + 1800 * (t / 0.4), 'sine'); mulEnv(sh, (t) => Math.sin(Math.PI * t / 0.4));
  mixInto(o, sh, 0.08, 0.05);
  return fitLength(echo(o, 0.09, 0.3, 0.35), D);
}, { peakDb: -2 });

// ---------------------------------------------------------------- output
function writeWav(file, x) {
  const n = x.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(clamp(x[i], -1, 1) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
  return b.length;
}
function finalize(x, { peakDb = -1, fadeIn = 0.001, fadeOut = 0.012, loop = false }) {
  if (!loop) {
    x = biquad(x, 'hp', 25); // remove DC / sub rumble
    const fi = len(fadeIn), fo = len(fadeOut);
    for (let i = 0; i < fi && i < x.length; i++) x[i] *= i / fi;
    for (let i = 0; i < fo && i < x.length; i++) x[x.length - 1 - i] *= i / fo;
  }
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
  const g = pk > 0 ? 10 ** (peakDb / 20) / pk : 1;
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');

let total = 0;
console.log('file'.padEnd(20), 'dur(s)'.padStart(7), 'size(KB)'.padStart(9), 'peak(dB)'.padStart(9), 'rms(dB)'.padStart(8));
for (const s of SOUNDS) {
  rnd = mulberry32(hashStr(s.name));
  const x = finalize(s.fn(), s.opts);
  let pk = 0, ss = 0; for (const v of x) { pk = Math.max(pk, Math.abs(v)); ss += v * v; }
  if (!Number.isFinite(ss)) throw new Error('NaN in ' + s.name);
  const bytes = writeWav(path.join(OUT, s.name + '.wav'), x);
  total += bytes;
  console.log((s.name + '.wav').padEnd(20), (x.length / SR).toFixed(3).padStart(7), (bytes / 1024).toFixed(1).padStart(9),
    db(pk).padStart(9), db(Math.sqrt(ss / x.length)).padStart(8));
}
console.log(`\n${SOUNDS.length} files, total ${(total / 1024 / 1024).toFixed(2)} MB -> ${OUT}`);
