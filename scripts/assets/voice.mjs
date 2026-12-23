// Renders everything the crew says (src/voice/lines.ts and talks.ts) into public/voice. Run from the repo root,
// with the media server's address in MEDIA_SERVER, or several with commas between them (or node --env-file=private/media.env):
//
//   node scripts/assets/voice.mjs                    every line that has no clip with its present words
//   node scripts/assets/voice.mjs --limit 6          only the first 6 lines of the list
//   node scripts/assets/voice.mjs --only steal-static,eject-redline     these again, whatever is there
//   node scripts/assets/voice.mjs --recast redline   a new voice for one specialist, and drop all clips in the old one
//
// Stop it whenever you like and start it again: finished clips are kept, and a render
// that was under way on a server is picked up instead of being ordered twice. One
// job at a time on each server, because they are shared.
//
// How a voice stays the same: every clip gets the specialist's portrait and the same
// short recording, public/voice/ref/<speaker>.mp3.
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { runnerImport } from 'vite';
import { CAST, framePrompt, refsPrompt } from './voice-cast.mjs';
import { compress, dataUri, download, ffmpeg, finish, lookUp, portrait, probe, Refused, SERVERS, speech, submit } from './voice-lib.mjs';
import { likeness, listener } from './voice-listen.mjs';

const OUT = 'public/voice', REF = `${OUT}/ref`, MANIFEST = `${OUT}/manifest.json`;
/** Clips as they came from the server, and what is under way. Safe to delete. */
const WORK = process.env.VOICE_WORK ?? `${homedir()}/.cache/hijack-voice`, STATE = `${WORK}/state.json`, LOCK = `${WORK}/lock`;
const FORMAT = { size: '416x416', quality: 'fast', seconds: 5 };
const TRIES = 3;
/** How well the words must match, and how badly the best of all tries may still match to be kept. */
const GOOD = 0.92, USABLE = 0.8;
/** Semitones a line may sit above or below the reference voice. People do raise their voice. */
const DRIFT = 5;

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1] ?? ''; };
const read = (file, empty) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : empty);
/** Written beside and moved into place, so a crash never leaves half a file. */
const write = (file, data) => { writeFileSync(`${file}.new`, JSON.stringify(data, null, 1)); renameSync(`${file}.new`, file); };
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

mkdirSync(REF, { recursive: true });
mkdirSync(WORK, { recursive: true });
lock();

const { module: { spoken } } = await runnerImport(`${process.cwd()}/src/voice/spoken.ts`, { configFile: false, logLevel: 'error' });
const LINES = spoken();
const manifest = read(MANIFEST, { clips: {} }), state = read(STATE, { jobs: {} });
const ear = await listener();
if (!ear) console.log('No speech recogniser on this machine: the words in the clips are UNCHECKED.');

const recast = option('recast');
try {
  if (recast !== null) await castAgain(recast);
  else await renderAll();
} finally {
  ear?.close();
  rmSync(LOCK, { force: true });
}

async function renderAll() {
  const known = new Set(LINES.map((l) => l.id)), only = option('only')?.split(',');
  for (const id of only ?? []) if (!known.has(id)) throw new Error(`there is no line called ${id}`);
  for (const id of Object.keys(manifest.clips)) if (!known.has(id)) forget(id);
  for (const id of only ?? []) forget(id);

  const list = only ? LINES.filter((l) => only.includes(l.id)) : LINES.slice(0, Number(option('limit') ?? LINES.length));
  const todo = list.filter((l) => !done(l)), missing = [], doubtful = [], began = Date.now();
  console.log(`${list.length - todo.length} of ${list.length} clips are there, ${todo.length} to render.`);
  const waiting = [...todo];
  /** The next line for a server. What is under way on another server is left to that one. */
  const take = (server) => {
    const i = waiting.findIndex((l) => (state.jobs[l.id]?.server ?? server) === server || !SERVERS.includes(state.jobs[l.id].server));
    return i < 0 ? null : waiting.splice(i, 1)[0];
  };
  let rendered = 0;
  await Promise.all(SERVERS.map((server) => work(server)));

  async function work(server) {
    let unlucky = 0;
    for (let line = take(server); line; line = take(server)) {
      const best = await render(server, line).catch((e) => { console.log(`  ${line.id}: ${e.message}`); return null; });
      if (!best) {
        missing.push(line.id);
        if (++unlucky >= 4) { console.log(`Four lines in a row failed, so something is wrong with server ${SERVERS.indexOf(server) + 1}. Start again later.`); break; }
        continue;
      }
      unlucky = 0;
      keep(line, best);
      if (best.problem) doubtful.push(`${line.id}: ${best.problem}`);
      const left = (todo.length - ++rendered) * (Date.now() - began) / rendered / 60000;
      console.log(`${line.id}  ${manifest.clips[line.id].seconds} s, ${Math.round(manifest.clips[line.id].bytes / 1024)} KB, ${best.report}  [${rendered}/${todo.length}, server ${SERVERS.indexOf(server) + 1}, about ${Math.ceil(left)} min left]`);
    }
  }
  const clips = Object.values(manifest.clips), mb = clips.reduce((n, c) => n + c.bytes, 0) / 1e6;
  console.log(`\n${clips.length} of ${LINES.length} lines have a clip, ${mb.toFixed(1)} MB.`);
  if (doubtful.length) console.log(`Listen to these, they were the best of ${TRIES} tries:\n  ${doubtful.join('\n  ')}`);
  if (missing.length) { console.log(`Failed, run this again to retry: ${missing.join(', ')}`); process.exitCode = 1; }
}

function done(line) {
  const clip = manifest.clips[line.id], file = `${OUT}/${line.id}.mp4`;
  return clip?.text === line.text && existsSync(file) && statSync(file).size === clip.bytes;
}
function forget(id) {
  delete manifest.clips[id];
  delete state.jobs[id];
  write(MANIFEST, manifest);
  write(STATE, state);
  rmSync(`${OUT}/${id}.mp4`, { force: true });
}

/** The same seed gives the same clip, so another try needs another one. */
function anySeed() { return randomInt(1, 2 ** 31 - 1); }

/** Renders until a clip passes every check, or returns the best that is good enough to use. */
async function render(server, line) {
  const voice = `${REF}/${line.speaker}.mp3`;
  if (!existsSync(voice)) throw new Error(`${voice} is missing: --recast ${line.speaker}`);
  const low = await pitchOf(line.speaker), body = {
    ...FORMAT, prompt: refsPrompt(line.speaker, line.text), ref_images: [face(line.speaker)], ref_audios: [dataUri(voice, 'audio/mpeg')],
  };
  // Stopped in the middle? The job on the server is still the one to wait for.
  const under = state.jobs[line.id];
  let best = null, seed = under?.text === line.text ? under.seed : option('only') ? anySeed() : CAST[line.speaker].seed;
  for (let i = 0; i < TRIES; i++, seed = anySeed()) {
    const file = `${WORK}/${line.id}.${i}.mp4`;
    await order(server, line.id, line.text, '/generate_video_from_refs', { ...body, seed }, file);
    const take = await inspect(file, line.text, low);
    if (take.usable && (!best || take.score > best.score)) best = take;
    if (take.usable && !take.problem) break;
    console.log(`  ${line.id}, try ${i + 1}: ${take.problem}`);
  }
  return best;
}
function face(speaker) { return portrait(CAST[speaker].portrait, CAST[speaker].crop, `${WORK}/${speaker}.jpg`); }

/** One finished file from the server. Remembers the job, so stopping in the middle costs nothing. */
async function order(server, id, text, path, body, file) {
  for (let i = 0; ; i++) {
    try {
      let known = state.jobs[id];
      const again = known?.server === server && known.text === text && known.seed === body.seed;
      if (!again) known = state.jobs[id] = { server, text, seed: body.seed, job: null };
      // The server takes up to 30 s to name a new job. If we were stopped in that time, it is there without us knowing.
      if (!known.job && again) known.job = await lookUp(server, body.prompt, body.seed);
      if (!known.job) { write(STATE, state); known.job = await submit(server, path, body); }
      write(STATE, state);
      await download(await finish(server, known.job), file);
      return;
    } catch (e) {
      // Failed for good: order it afresh. Without a name it may still exist, so that is looked up first.
      if (state.jobs[id]?.job) delete state.jobs[id];
      write(STATE, state);
      if (e instanceof Refused || i >= 3) throw e;
      console.log(`  ${id}: ${e.message}. Trying again in ${30 * (i + 1)} s.`);
      await sleep(30 * (i + 1));
    }
  }
}

/** Is somebody talking, are these the words, and is it still the same voice? */
async function inspect(file, text, low) {
  const { sound, width } = probe(file), s = sound ? speech(file) : null;
  const take = { file, start: s?.start ?? 0, end: s?.end ?? 0, usable: false, score: 0, problem: null, report: 'words unchecked' };
  if (!s || !width) return { ...take, problem: 'the clip has no sound or no picture' };
  if (s.level < -40 || s.range < 15) return { ...take, problem: `hardly any sound (${s.level.toFixed(0)} dB)` };
  if (s.spoken < 1.2) return { ...take, problem: `only ${s.spoken.toFixed(1)} s of speech` };
  take.usable = true;
  const heard = await ear?.hear(file);
  if (!heard) return take;
  const said = heard.words.map((w) => w.word).join(' ');
  take.score = likeness(text, said);
  take.usable = take.score >= USABLE;
  take.report = `words ${Math.round(take.score * 100)}%`;
  if (take.score < GOOD) take.problem = `heard "${said}"`;
  if (heard.words.length) {
    // Cut to the words: a line has to start the moment it is needed.
    take.start = Math.max(0, heard.words[0].start - 0.1, s.start - 0.06);
    take.end = Math.min(s.seconds, heard.words.at(-1).end + 0.35);
  }
  if (heard.pitch && low) {
    const off = 12 * Math.log2(heard.pitch / low);
    take.report += `, voice ${off >= 0 ? '+' : ''}${off.toFixed(1)} semitones`;
    if (Math.abs(off) > DRIFT) { take.problem ??= `the voice is ${off.toFixed(1)} semitones off`; take.score -= 0.1; }
  }
  return take;
}
async function pitchOf(speaker) {
  return (pitchOf[speaker] ??= ear?.hear(`${REF}/${speaker}.mp3`).then((h) => h?.pitch ?? null) ?? null);
}

function keep(line, take) {
  const file = `${OUT}/${line.id}.mp4`;
  compress(take.file, `${WORK}/small.mp4`, take.start, take.end);
  writeFileSync(`${file}.new`, readFileSync(`${WORK}/small.mp4`));
  renameSync(`${file}.new`, file);
  const { seconds, bytes } = probe(file);
  manifest.clips[line.id] = { text: line.text, seconds: +seconds.toFixed(2), bytes };
  delete state.jobs[line.id];
  write(MANIFEST, manifest);
  write(STATE, state);
}

/** Finds a voice from the description alone, and records it as the one to imitate from now on. */
async function castAgain(speaker) {
  const c = CAST[speaker];
  if (!c) throw new Error(`nobody is called ${speaker}: ${Object.keys(CAST).join(', ')}`);
  const file = `${WORK}/ref-${speaker}.mp4`;
  await order(SERVERS[0], `ref-${speaker}`, c.sample, '/generate_video', { ...FORMAT, prompt: framePrompt(speaker, c.sample), start_frame_image: face(speaker), seed: anySeed() }, file);
  delete state.jobs[`ref-${speaker}`];
  const take = await inspect(file, c.sample, null);
  if (!take.usable) throw new Error(`that did not work, run it again: ${take.problem}`);
  reference(file, take.start, take.end, speaker);
  for (const l of LINES) if (l.speaker === speaker) forget(l.id);
  console.log(`New voice for ${speaker}: listen to ${REF}/${speaker}.mp3 (${take.report}). Then run this script without --recast.`);
}
function reference(from, start, end, speaker) {
  ffmpeg('-ss', start.toFixed(3), '-to', end.toFixed(3), '-i', from, '-vn', '-ac', '1', '-ar', '32000', '-b:a', '128k', '-map_metadata', '-1', `${REF}/${speaker}.mp3`);
}

/** Two copies of this script would mean two jobs at once. */
function lock() {
  const pid = existsSync(LOCK) ? Number(readFileSync(LOCK, 'utf8')) : 0;
  if (pid) {
    try { process.kill(pid, 0); console.log(`Already running as process ${pid}.`); process.exit(1); } catch (e) { if (e.code === 'EPERM') throw e; }
  }
  writeFileSync(LOCK, String(process.pid));
}
