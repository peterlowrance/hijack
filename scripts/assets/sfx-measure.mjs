// Measures the shipped bank. Each file is decoded to WAV, then checked for peak,
// loudness, length, spectrum and loop seam; every pair is compared so that no two
// gameplay-critical sounds are near-identical. Also draws a spectrogram sheet.
//   node scripts/assets/sfx-measure.mjs [wavDir=shots/spikes/sfx-wav]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { SR, decodeFile, loudness, peakOf, write } from './sfx-dsp.mjs';

const DIR = 'public/audio/sfx';
const wavDir = process.argv[2] ?? 'shots/spikes/sfx-wav';
mkdirSync(wavDir, { recursive: true });
const bank = JSON.parse(readFileSync(`${DIR}/bank.json`, 'utf8'));

const N = 2048, HOP = 480, BANDS = 32, FLOOR = -50;
const mel = (f) => 2595 * Math.log10(1 + f / 700);
const imel = (m) => 700 * (10 ** (m / 2595) - 1);
const edges = Array.from({ length: BANDS + 1 }, (_, i) => imel(mel(50) + ((mel(16000) - mel(50)) * i) / BANDS));

function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const a = (-2 * Math.PI) / size;
    for (let s = 0; s < N; s += size) {
      for (let k = 0; k < size / 2; k++) {
        const c = Math.cos(a * k), d = Math.sin(a * k), p = s + k, q = p + size / 2;
        const tr = re[q] * c - im[q] * d, ti = re[q] * d + im[q] * c;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
      }
    }
  }
}

function analyse(x) {
  const frames = [];
  let sum = 0, weighted = 0, low = 0, high = 0;
  for (let o = -N / 2; o < x.length - N / 4; o += HOP) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[o + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    fft(re, im);
    const bands = new Float64Array(BANDS);
    for (let k = 1; k < N / 2; k++) {
      const f = (k * SR) / N, p = re[k] * re[k] + im[k] * im[k];
      sum += p; weighted += p * f;
      if (f < 200) low += p;
      if (f > 4000) high += p;
      let b = 0;
      while (b < BANDS && f >= edges[b + 1]) b++;
      // Low mel bands are narrower than a bin, so spread into neighbours.
      if (b < BANDS && f >= edges[0]) bands[b] += p;
    }
    frames.push(bands);
  }
  let top = 1e-12;
  for (const f of frames) for (const v of f) top = Math.max(top, v);
  return {
    mel: frames.map((f) => Array.from(f, (v) => Math.max(FLOOR, 10 * Math.log10(v / top + 1e-12)))),
    centroid: weighted / (sum || 1),
    low: low / (sum || 1),
    high: high / (sum || 1),
  };
}

/** Mean dB difference between two spectrograms where either one is audible, at the best small time shift. */
function distance(a, b) {
  let best = Infinity;
  for (let lag = -8; lag <= 8; lag += 2) {
    let d = 0, n = 0;
    const end = Math.max(a.length, b.length + lag);
    for (let t = Math.min(0, lag); t < end; t++) {
      const x = a[t], y = b[t - lag];
      for (let k = 0; k < BANDS; k++) {
        const p = x ? x[k] : FLOOR, q = y ? y[k] : FLOOR;
        if (p <= FLOOR + 10 && q <= FLOOR + 10) continue;
        d += Math.abs(p - q); n++;
      }
    }
    best = Math.min(best, d / (n || 1));
  }
  return best;
}

/** Milliseconds before a sound may be heard late: these grow on purpose. */
const SWELLS = new Set(['t_rail_charge', 'bow_draw', 'el_magnet']);
const LATE_MS = 40;

const info = {};
const problems = [];
for (const [id, e] of Object.entries(bank)) {
  const x = decodeFile(`${DIR}/${e.file}`);
  write(`${wavDir}/${id}.wav`, x, 'wav');
  const peak = 20 * Math.log10(peakOf(x) + 1e-12);
  const a = { ...analyse(x), peak, lufs: loudness(x), seconds: x.length / SR };
  info[id] = a;
  if (peak > -0.3) problems.push(`${id}: peak ${peak.toFixed(2)} dBFS`);
  if (peak < -30) problems.push(`${id}: nearly silent`);
  // When it becomes audible: the first sample over 5% of the peak.
  a.onset = (x.findIndex((v) => Math.abs(v) >= 0.05 * 10 ** (peak / 20)) / SR) * 1000;
  if (!e.loop && !SWELLS.has(id) && a.onset > LATE_MS) problems.push(`${id}: audible only after ${a.onset.toFixed(0)} ms`);
  if (a.seconds < 0.03 || a.seconds > 6) problems.push(`${id}: length ${a.seconds.toFixed(2)} s`);
  if (e.loop) {
    // The jump across the seam must be no bigger than the jumps inside the loop.
    const steps = [];
    for (let i = 1; i < x.length; i++) steps.push(Math.abs(x[i] - x[i - 1]));
    steps.sort((p, q) => p - q);
    a.seam = Math.abs(x[0] - x[x.length - 1]) / (steps[Math.floor(steps.length * 0.999)] || 1);
    if (a.seam > 1.2) problems.push(`${id}: loop seam jump ${a.seam.toFixed(2)}x the loop's 99.9th percentile step`);
  } else if (Math.abs(x[x.length - 1]) > 0.02) problems.push(`${id}: ends on a click`);
}

console.log('id                  sec   peak   loud  centroid  <200Hz  >4kHz  seam');
for (const [id, a] of Object.entries(info)) {
  console.log(
    `${id.padEnd(18)} ${a.seconds.toFixed(2).padStart(5)} ${a.peak.toFixed(1).padStart(6)} ${a.lufs.toFixed(1).padStart(6)} ${a.centroid.toFixed(0).padStart(8)}  ${(a.low * 100).toFixed(0).padStart(5)}% ${(a.high * 100).toFixed(0).padStart(5)}%  ${a.seam === undefined ? '' : a.seam.toFixed(2)}`,
  );
}

// Everything the player has to react to or tell apart by ear.
const CRITICAL = Object.keys(bank).filter((id) => !/^(step_foot|menu_|radio_|servo|titan_hum|fire_ground|wind)/.test(id));
const variantOf = (id) => id.replace(/_\d$/, '');
const pairs = [];
for (let i = 0; i < CRITICAL.length; i++) {
  for (let j = i + 1; j < CRITICAL.length; j++) {
    const p = CRITICAL[i], q = CRITICAL[j];
    if (variantOf(p) === variantOf(q)) continue;
    pairs.push([distance(info[p].mel, info[q].mel), p, q]);
  }
}
pairs.sort((a, b) => a[0] - b[0]);
const variants = ['step_foot_1/step_foot_2', 'step_foot_2/step_foot_3', 'step_titan_1/step_titan_2'];
console.log('\ncalibration, variants that should sound alike:');
for (const v of variants) { const [p, q] = v.split('/'); console.log(`  ${distance(info[p].mel, info[q].mel).toFixed(1).padStart(5)}  ${p} / ${q}`); }
console.log(`\nclosest of ${pairs.length} critical pairs (mean dB spectrogram difference; fail under 6):`);
for (const [d, p, q] of pairs.slice(0, 15)) console.log(`  ${d.toFixed(1).padStart(5)}  ${p} / ${q}`);
for (const [d, p, q] of pairs) if (d < 6) problems.push(`${p} / ${q}: near-identical (${d.toFixed(1)} dB)`);

// Spectrogram sheet: one tile per sound, 0-2 s wide, low frequencies at the bottom.
const ids = Object.keys(bank), COLS = 8, TW = 200, TH = 64, PAD = 14;
const W = COLS * (TW + 4), H = Math.ceil(ids.length / COLS) * (TH + PAD);
const img = Buffer.alloc(W * H * 3, 24);
ids.forEach((id, n) => {
  const ox = (n % COLS) * (TW + 4), oy = Math.floor(n / COLS) * (TH + PAD) + PAD;
  const m = info[id].mel;
  for (let x = 0; x < TW; x++) {
    const f = m[x];
    for (let y = 0; y < TH; y++) {
      const v = f ? (f[BANDS - 1 - Math.floor((y * BANDS) / TH)] - FLOOR) / -FLOOR : 0;
      const o = ((oy + y) * W + ox + x) * 3;
      img[o] = 255 * Math.min(1, v * 1.6); img[o + 1] = 255 * v * v; img[o + 2] = 60 + 120 * Math.max(0, 0.6 - v);
    }
  }
});
const sheet = `${wavDir}/sheet.png`;
// Labels come from ffmpeg's drawtext, one filter per tile.
const labels = ids.map((id, n) => `drawtext=text='${id}':x=${(n % COLS) * (TW + 4) + 2}:y=${Math.floor(n / COLS) * (TH + PAD) + 2}:fontsize=11:fontcolor=white`).join(',');
writeFileSync(`${wavDir}/sheet.filter`, labels);
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-filter_script:v', `${wavDir}/sheet.filter`, '-frames:v', '1', sheet], { input: img });
if (r.status !== 0) console.log('sheet failed:', r.stderr.toString().slice(0, 300));
console.log(`\nWAVs and ${sheet} written. ${problems.length} problem(s).`);
for (const p of problems) console.log('  ' + p);
process.exitCode = problems.length ? 1 : 0;
