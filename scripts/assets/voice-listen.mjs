// Listens to a clip: which words were said and when, and how high the voice is.
// Uses faster-whisper from uv's own cache, with the network off, so nothing is
// installed. If this machine does not have it, `listener()` resolves to null and
// voice.mjs falls back to checking that there is speech at all.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline';

const PYTHON = String.raw`
import json, subprocess, sys
import numpy as np
from faster_whisper import WhisperModel
RATE = 16000
model = WhisperModel(sys.argv[1], device='cpu', compute_type='int8', cpu_threads=4)

def pitch(x):
    # Subharmonic summation on the loud frames: unlike autocorrelation alone it copes with a raspy voice.
    cand, w, out = np.arange(70, 450, 2.0), np.hanning(1024), []
    frames = [x[i:i + 1024] for i in range(0, len(x) - 1024, 160)]
    energy = np.array([v @ v for v in frames])
    for v, e in zip(frames, energy):
        if e < np.percentile(energy, 95) * 0.03: continue
        s = np.sqrt(np.abs(np.fft.rfft(v * w, 8192)))
        at = lambda hz: s[np.minimum((hz * 8192 / RATE).round().astype(int), 4096)]
        score = sum(0.84 ** (h - 1) * (at(cand * h) - 0.5 * at(cand * (h - 0.5))) for h in range(1, 13))
        hz = cand[score.argmax()]; lag = int(round(RATE / hz)); a, b = v[:-lag], v[lag:]
        if a @ b > 0.45 * np.sqrt((a @ a) * (b @ b) + 1e-12): out.append(hz)
    return float(np.median(out)) if len(out) > 20 else None

print(json.dumps('ready'), flush=True)
for path in sys.stdin:
    try:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path.strip(), '-vn', '-ac', '1', '-ar', str(RATE), '-af', 'highpass=f=60', '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout
        x = np.frombuffer(raw, np.float32)
        found, _ = model.transcribe(x, language='en', word_timestamps=True, beam_size=5)
        words = [{'word': w.word.strip(), 'start': float(w.start), 'end': float(w.end)} for part in found for w in part.words]
        print(json.dumps({'words': words, 'pitch': pitch(x)}), flush=True)
    except Exception as e:
        print(json.dumps({'error': str(e)}), flush=True)
`;

function model() {
  const base = `${homedir()}/.cache/huggingface/hub`;
  for (const size of ['small.en', 'medium.en']) {
    const dir = `${base}/models--Systran--faster-whisper-${size}/snapshots`;
    if (existsSync(dir)) return `${dir}/${readdirSync(dir)[0]}`;
  }
  return null;
}

/** A program that stays open, so the model is loaded once. */
export async function listener() {
  const path = model();
  if (!path) return null;
  const p = spawn('uv', ['run', '--quiet', '--offline', '--no-project', '--python', '3.12', '--with', 'faster-whisper', 'python', '-I', '-c', PYTHON, path], { stdio: ['pipe', 'pipe', 'ignore'] });
  const waiting = [];
  let gone = false;
  const lost = () => { gone = true; for (const f of waiting.splice(0)) f(null); };
  p.on('error', lost);
  p.on('exit', lost);
  p.stdin.on('error', lost);
  createInterface({ input: p.stdout }).on('line', (l) => waiting.shift()?.(JSON.parse(l)));
  const answer = () => new Promise((done) => { if (gone) done(null); else waiting.push(done); });
  if (!(await answer())) return null;
  return {
    /** Null if the clip could not be heard. */
    async hear(file) {
      const heard = answer();
      if (!gone) p.stdin.write(`${file}\n`);
      const r = await heard;
      return r?.words ? r : null;
    },
    close: () => p.stdin.end(),
  };
}

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** The recogniser writes 60 for sixty. */
const spell = (n) => (n < 20 ? SMALL[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? SMALL[n % 10] : '') : n < 1000 ? `${SMALL[Math.floor(n / 100)]}hundred${n % 100 ? spell(n % 100) : ''}` : n < 1e6 ? `${spell(Math.floor(n / 1000))}thousand${n % 1000 ? spell(n % 1000) : ''}` : String(n));
const letters = (text) => text.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/\d+/g, (n) => spell(+n)).replace(/\b(ha|heh|hah)+\b/g, '').replace(/[^a-z]/g, '');

/** 1 when the same letters were heard as were written, 0 when nothing fits. Spelling of names hardly matters this way. */
export function likeness(written, heard) {
  const a = letters(written), b = letters(heard);
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}
