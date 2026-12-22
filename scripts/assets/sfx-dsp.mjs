// Small offline DSP kit for the sound bank: mono Float32Array at 48 kHz.
// Deterministic: every noise source takes a seed.
import { spawnSync } from 'node:child_process';

export const SR = 48000;
export const KENNEY = 'assets-src/kenney-sci-fi-sounds/Audio';

export const len = (sec) => Math.max(1, Math.round(sec * SR));
export const silence = (sec) => new Float32Array(len(sec));
export const db = (d) => 10 ** (d / 20);

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A constant, or a function of time in seconds. */
const at = (v, t) => (typeof v === 'function' ? v(t) : v);

/** Exponential glide from a to b over `sec`, holding b after. */
export const glide = (a, b, sec) => (t) => (t >= sec ? b : a * (b / a) ** (t / sec));
/** Linear attack then exponential decay. */
export const ad = (attack, tau) => (t) => (t < attack ? t / attack : Math.exp(-(t - attack) / tau));
/** Linear attack, hold, linear release. */
export const ahr = (a, h, r) => (t) =>
  t < a ? t / a : t < a + h ? 1 : t < a + h + r ? 1 - (t - a - h) / r : 0;

const WAVES = {
  sine: (p) => Math.sin(2 * Math.PI * p),
  square: (p) => (p < 0.5 ? 1 : -1),
  saw: (p) => 2 * p - 1,
  tri: (p) => 1 - 4 * Math.abs(p - 0.5),
};

export function tone(sec, f, { wave = 'sine', amp = 1, phase = 0 } = {}) {
  const out = silence(sec);
  const w = WAVES[wave];
  let p = phase;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    out[i] = w(p - Math.floor(p)) * at(amp, t);
    p += at(f, t) / SR;
  }
  return out;
}

export function noise(sec, seed, amp = 1) {
  const out = silence(sec);
  const r = rng(seed);
  for (let i = 0; i < out.length; i++) out[i] = (r() * 2 - 1) * at(amp, i / SR);
  return out;
}

/** RBJ biquad. `f` may move; coefficients refresh every 32 samples. */
export function filter(x, type, f, q = 0.707) {
  const out = new Float32Array(x.length);
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 32 === 0) {
      const w = (2 * Math.PI * Math.min(SR * 0.45, Math.max(10, at(f, i / SR)))) / SR;
      const c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
      else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
      else { b0 = al; b1 = 0; b2 = -al; }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
    }
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

export const lp = (x, f, q) => filter(x, 'lp', f, q);
export const hp = (x, f, q) => filter(x, 'hp', f, q);
export const bp = (x, f, q) => filter(x, 'bp', f, q);

export function peakOf(x) {
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  return p;
}
export const unit = (x, g = 1) => {
  const p = peakOf(x) || 1;
  return x.map((v) => (v / p) * g);
};
export const gain = (x, g) => x.map((v) => v * g);
export const shape = (x, fn) => x.map((v, i) => v * fn(i / SR));
/** Saturate: normalises first so `k` means the same thing for every input. */
export const drive = (x, k) => unit(x).map((v) => Math.tanh(v * k) / Math.tanh(k));

export function crush(x, bits, hold) {
  const out = new Float32Array(x.length), q = 2 ** (bits - 1);
  let v = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % hold === 0) v = Math.round(x[i] * q) / q;
    out[i] = v;
  }
  return out;
}

/** Sum layers: each is [samples, gain, startSeconds]. Every layer is peak-normalised first. */
export function mix(...layers) {
  let n = 0;
  for (const [x, , t = 0] of layers) n = Math.max(n, Math.round(t * SR) + x.length);
  const out = new Float32Array(n);
  for (const [x, g = 1, t = 0] of layers) {
    const u = unit(x, g), o = Math.round(t * SR);
    for (let i = 0; i < u.length; i++) out[o + i] += u[i];
  }
  return out;
}

const decoded = new Map();
function decode(path, fresh = false) {
  if (fresh || !decoded.has(path)) {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`cannot decode ${path}: ${r.stderr}`);
    const b = r.stdout;
    decoded.set(path, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))));
  }
  return decoded.get(path);
}
export const decodeFile = decode;

/** A Kenney sample, repitched by `rate`, cut to `dur` seconds from `from`, with short fades. */
export function sample(name, { rate = 1, from = 0, dur, fadeIn = 0.002, fadeOut = 0.03 } = {}) {
  const src = decode(`${KENNEY}/${name}.ogg`);
  const start = from * SR;
  const max = Math.floor((src.length - 1 - start) / rate);
  const n = Math.max(1, Math.min(max, dur ? len(dur) : max));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = start + i * rate, j = Math.floor(p), k = p - j;
    const env = Math.min(1, i / (fadeIn * SR), (n - i) / (fadeOut * SR));
    out[i] = (src[j] * (1 - k) + src[Math.min(src.length - 1, j + 1)] * k) * env;
  }
  return out;
}

/** Cheap room: four damped combs into two allpasses. Appends a tail. */
export function reverb(x, { size = 1, decay = 0.7, wet = 0.25, tail = 0.6, damp = 0.35 } = {}) {
  const n = x.length + len(tail);
  const sum = new Float32Array(n);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const d = Math.round((ms * size * SR) / 1000), buf = new Float32Array(d);
    let k = 0, low = 0;
    for (let i = 0; i < n; i++) {
      const y = buf[k];
      low = y * (1 - damp) + low * damp;
      buf[k] = (i < x.length ? x[i] : 0) + low * decay;
      k = (k + 1) % d;
      sum[i] += y * 0.25;
    }
  }
  for (const ms of [5, 1.7]) {
    const d = Math.round((ms * SR) / 1000), buf = new Float32Array(d);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const b = buf[k], v = sum[i] + b * 0.5;
      buf[k] = v;
      sum[i] = b - v * 0.5;
      k = (k + 1) % d;
    }
  }
  for (let i = 0; i < n; i++) sum[i] = (i < x.length ? x[i] : 0) + sum[i] * wet;
  // The tail has to reach silence by the end.
  const fade = Math.min(n, len(tail * 0.5));
  for (let i = 0; i < fade; i++) sum[n - 1 - i] *= i / fade;
  return sum;
}

/** Plucked string (Karplus-Strong). */
export function pluck(sec, f, seed, damp = 0.996) {
  const out = silence(sec), d = Math.round(SR / f), buf = new Float32Array(d), r = rng(seed);
  for (let i = 0; i < d; i++) buf[i] = r() * 2 - 1;
  for (let i = 0, k = 0; i < out.length; i++, k = (k + 1) % d) {
    out[i] = buf[k];
    buf[k] = (buf[k] + buf[(k + 1) % d]) * 0.5 * damp;
  }
  return out;
}

/** Make a seamless loop of `sec` seconds: the overrun is crossfaded into the head. */
export function loop(x, sec, xf = 0.08) {
  const n = len(sec), f = len(xf);
  if (x.length < n + f) throw new Error(`loop source too short: ${x.length / SR} < ${sec + xf}`);
  const out = x.slice(0, n);
  for (let i = 0; i < f; i++) {
    const k = i / f;
    out[i] = x[i] * Math.sin((k * Math.PI) / 2) + x[n + i] * Math.cos((k * Math.PI) / 2);
  }
  return out;
}

// --- loudness ----------------------------------------------------------------
function biquadRaw(x, b0, b1, b2, a1, a2) {
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

/** K-weighted level of the loudest 200 ms, in LUFS-like dB. Short sounds are padded with silence. */
export function loudness(x) {
  let k = biquadRaw(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585);
  k = biquadRaw(k, 1, -2, 1, -1.99004745483398, 0.99007225036621);
  const win = len(0.2);
  let sum = 0, best = 0;
  for (let i = 0; i < k.length; i++) {
    sum += k[i] * k[i];
    if (i >= win) sum -= k[i - win] * k[i - win];
    best = Math.max(best, sum);
  }
  return -0.691 + 10 * Math.log10(best / win + 1e-12);
}

/** Soft limiter: untouched below the knee, never above the ceiling. */
function soften(x, ceil) {
  const knee = ceil * 0.6;
  return x.map((v) => {
    const a = Math.abs(v);
    return a <= knee ? v : Math.sign(v) * (knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee)));
  });
}

/** Bring a sound to its target loudness, limiting peaks rather than losing level. */
export function master(x, target, ceil = db(-1.5)) {
  let g = db(target - loudness(x));
  let y = soften(gain(x, g), ceil);
  for (let i = 0; i < 3; i++) {
    g *= db(Math.min(6, target - loudness(y)));
    y = soften(gain(x, g), ceil);
  }
  return y;
}

export function write(path, x, codec) {
  const args = codec === 'wav' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libvorbis', '-q:a', '5'];
  const r = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', ...args, '-fflags', '+bitexact', '-flags:a', '+bitexact', path],
    { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 28 },
  );
  if (r.status !== 0) throw new Error(`cannot write ${path}: ${r.stderr}`);
}
