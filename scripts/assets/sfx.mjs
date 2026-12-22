// Builds the sound bank into public/audio/sfx. Run from the repo root:
//   node scripts/assets/sfx.mjs              everything
//   node scripts/assets/sfx.mjs kill hit     only these, the rest stays
// One-shots are Ogg Vorbis; loops are WAV so the seam survives encoding.
import { mkdirSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { db, decodeFile, gain, len, master, peakOf, write } from './sfx-dsp.mjs';
import { SOUNDS } from './sfx-recipes.mjs';

const OUT = 'public/audio/sfx';
const only = process.argv.slice(2);
if (!only.length) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const bank = only.length ? JSON.parse(readFileSync(`${OUT}/bank.json`, 'utf8')) : {};
let bytes = 0;
for (const [id, [target, make, kind]] of Object.entries(SOUNDS)) {
  if (only.length && !only.includes(id)) continue;
  // Vorbis overshoots by up to 2 dB, so one-shots are limited lower than loops.
  let x = master(make(), target, kind ? db(-1.5) : db(-3.3));
  if (!x.every(Number.isFinite)) throw new Error(`${id}: non-finite samples`);
  const looped = kind === 'loop' || kind === 'periodic';
  if (!looped) {
    // Trim dead air at the end and close with a 4 ms fade.
    let end = x.length;
    while (end > 1 && Math.abs(x[end - 1]) < 0.001) end--;
    x = x.slice(0, Math.min(x.length, end + len(0.01)));
    const f = len(0.02);
    for (let i = 0; i < f && i < x.length; i++) x[x.length - 1 - i] *= i / f;
  }
  const file = `${id}.${looped ? 'wav' : 'ogg'}`;
  write(`${OUT}/${file}`, x, looped ? 'wav' : 'ogg');
  // The codec can overshoot a transient by a couple of dB: turn down until the decoded file has headroom.
  for (let g = 1, i = 0; !looped && i < 4; i++) {
    const over = peakOf(decodeFile(`${OUT}/${file}`, true)) / db(-0.7);
    if (over <= 1) break;
    g /= over * 1.03;
    write(`${OUT}/${file}`, gain(x, g), 'ogg');
  }
  bytes += statSync(`${OUT}/${file}`).size;
  bank[id] = { file, loop: looped, seconds: +(x.length / 48000).toFixed(3) };
}
writeFileSync(`${OUT}/bank.json`, JSON.stringify(bank, null, 1));
console.log(`${Object.keys(bank).length} sounds, ${(bytes / 1e6).toFixed(2)} MB`);
