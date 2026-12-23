// The media servers and ffmpeg, for voice.mjs. The servers are shared: every call
// here submits at most one job and waits for it. Nothing cancels anything.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

/** One address, or several with commas between them. */
export const SERVERS = (process.env.MEDIA_SERVER ?? '').split(',').map((s) => s.trim()).filter(Boolean);
if (!SERVERS.length) throw new Error('Set MEDIA_SERVER to the address of the media server, or run node --env-file=private/media.env');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Rejected by the server, so asking again with the same words is pointless. */
export class Refused extends Error {}

async function post(server, path, body) {
  const res = await fetch(server + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000),
  });
  if (res.status >= 400 && res.status < 500) throw new Refused(`${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

/** Starts a render and returns its job id. */
export async function submit(server, path, body) {
  const r = await post(server, path, body);
  if (!r.job_id) throw new Error(r.error ?? 'the server gave no job id');
  return r.job_id;
}

/** The id of a job with exactly this prompt and seed that is waiting, running or just finished, if there is one. */
export async function lookUp(server, prompt, seed) {
  const { running, completed } = await (await fetch(`${server}/index.json`, { signal: AbortSignal.timeout(30_000) })).json();
  const job = running.find((j) => j.prompt === prompt) ?? completed.find((j) => j.metadata?.prompt === prompt && j.metadata.seed === seed);
  return job ? job.job_id ?? job.view_url.split('/').pop() : null;
}

/** Waits for a job, through network trouble too. Resolves to the file's address, or throws if the job failed. */
export async function finish(server, job, { hours = 3 } = {}) {
  const until = Date.now() + hours * 3600_000;
  while (Date.now() < until) {
    let r;
    try { r = await post(server, '/wait_for_job', { job_id: job }); } catch (e) {
      if (e instanceof Refused) throw e;
      await sleep(15_000);
      continue;
    }
    if (r.url) return r.url;
    if (r.error) throw new Error(`job ${job}: ${r.error}`);
    await sleep(3000);
  }
  throw new Error(`job ${job} is still not done after ${hours} hours`);
}

export async function download(url, file) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (e) {
      if (i >= 4) throw e;
      await sleep(5000 * (i + 1));
    }
  }
}

function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 28, ...options });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd}: ${String(r.stderr).trim().split('\n').slice(-3).join(' | ')}`);
  return r;
}
export const ffmpeg = (...args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

export const dataUri = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

/** A square cut of a portrait, ready to send. `crop` is [side, x, y]. */
export function portrait(from, [side, x, y], to) {
  ffmpeg('-i', from, '-vf', `crop=${side}:${side}:${x}:${y},scale=416:416:flags=lanczos`, '-q:v', '2', to);
  return dataUri(to, 'image/jpeg');
}

const RATE = 16000, STEP = 0.02;
/** Loudness of the sound in 20 ms steps, in dB, between 150 and 4000 Hz where speech lives. */
function levels(file) {
  const { stdout } = run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-af', 'highpass=f=150,lowpass=f=4000', '-f', 'f32le', '-']);
  const x = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.byteLength - (stdout.byteLength % 4)));
  const n = Math.round(RATE * STEP), out = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let e = 0;
    for (let k = i; k < i + n; k++) e += x[k] * x[k];
    out.push(10 * Math.log10(e / n + 1e-10));
  }
  return out;
}

/**
 * Finds the talking in a clip. `level` is how loud its loud parts are, `range` how far
 * they stand out from the quiet parts, `spoken` the seconds above the threshold.
 */
export function speech(file) {
  const all = levels(file);
  if (!all.length) return { seconds: 0, level: -100, range: 0, spoken: 0, start: 0, end: 0 };
  const sorted = [...all].sort((a, b) => a - b), at = (q) => sorted[Math.floor(q * (sorted.length - 1))];
  const level = at(0.9), floor = at(0.05), gate = Math.max(level - 22, floor + 6, -55);
  const loud = all.map((v) => v > gate);
  // A click is not a word: only runs of 80 ms or more count.
  let first = -1, last = 0, spoken = 0;
  for (let i = 0; i < loud.length;) {
    let j = i;
    while (j < loud.length && loud[j] === loud[i]) j++;
    if (loud[i] && j - i >= 4) { if (first < 0) first = i; last = j; spoken += j - i; }
    i = j;
  }
  return { seconds: all.length * STEP, level, range: level - floor, spoken: spoken * STEP, start: Math.max(0, first) * STEP, end: last * STEP };
}

/** Size, length and which streams a file has. */
export function probe(file) {
  const r = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration,size', '-of', 'json', file]).stdout);
  const video = r.streams.find((s) => s.codec_type === 'video');
  return { seconds: Number(r.format.duration), bytes: Number(r.format.size), width: video?.width ?? 0, height: video?.height ?? 0, sound: r.streams.some((s) => s.codec_type === 'audio') };
}

/** Final form: 320x320, 15 fps, H.264 and mono AAC, cut to the talking and at an even loudness. */
export function compress(from, to, start, end) {
  ffmpeg('-ss', start.toFixed(3), '-to', end.toFixed(3), '-i', from,
    '-vf', 'scale=320:320:flags=lanczos,fps=15,format=yuv420p',
    '-af', `loudnorm=I=-18:TP=-2:LRA=11,aresample=32000,afade=t=in:d=0.03,afade=t=out:st=${Math.max(0, end - start - 0.12).toFixed(3)}:d=0.12`,
    '-c:v', 'libx264', '-profile:v', 'main', '-preset', 'veryslow', '-crf', '29', '-g', '45',
    '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4', to);
}
