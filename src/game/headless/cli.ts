/**
 * Plays the game without a screen, on every core.
 *
 *   npx vite build --config src/game/headless/vite.config.ts
 *   node node_modules/.cache/sim/cli.js runs --bot idle,novice,average,expert --n 40
 *   node node_modules/.cache/sim/cli.js builds --bot expert --n 2000
 *   node node_modules/.cache/sim/cli.js sprints --bot novice,average,expert --n 20 --builds
 *   node node_modules/.cache/sim/cli.js fights --arena shipyard.stacks --change --bot average --n 20
 *   node node_modules/.cache/sim/cli.js replay --kind run --bot average --seed 12
 *
 * Also: --order skycity,shipyard,refinery,graveyard (else what the seed gives), --no-sprints, --mode 0..5, --seed first seed, --veteran everything unlocked, --room n,
 * --change every arena changes before its last wave, --arena id for fights,
 * --sprint id (else the first there is), --builds random upgrades in a sprint, --workers n, --json file. Exits with 1 when a rule was broken or an idle player won.
 */
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { BOTS, type BotKind } from '../bot';
import { play, type Job, type Report } from './play';
import type { BiomeId } from '../core/vocab';
import { summary } from './summary';

declare const process: { argv: string[]; exitCode: number };

type Answer = { report: Report } | { failed: Job; error: string };
const now = (): number => performance.now();

function work(job: Job): Answer {
  try { return { report: play(job, now) }; } catch (e) { return { failed: job, error: (e as Error).stack ?? String(e) }; }
}

function jobs(what: string, flag: (name: string, or: string) => string, has: (name: string) => boolean): Job[] {
  const list = flag('bot', what === 'runs' ? BOTS.join(',') : 'expert').split(',') as BotKind[], first = +flag('seed', '1');
  for (const b of list) if (!BOTS.includes(b)) throw new Error(`no bot called "${b}": use ${BOTS.join(', ')}`);
  const kind = what === 'replay' ? (flag('kind', 'run') as Job['kind']) : what === 'builds' ? 'build' : what === 'sprints' ? 'sprint' : what === 'fights' ? 'fight' : 'run', n = what === 'replay' ? 1 : +flag('n', '20');
  if (kind === 'fight' && !has('arena')) throw new Error('fights need an --arena');
  const base = { kind, mode: +flag('mode', '0'), veteran: has('veteran') || what === 'builds' || has('builds'), builds: has('builds'), ...(has('sprint') ? { sprint: flag('sprint', '') } : {}), ...(has('order') ? { order: flag('order', '').split(',') as BiomeId[] } : {}), noSprints: has('no-sprints'), change: has('change'), ...(has('arena') ? { arena: flag('arena', '') } : {}), ...(has('room') ? { room: +flag('room', '0') } : {}) };
  return list.flatMap((bot) => Array.from({ length: n }, (_, i): Job => ({ ...base, bot, seed: first + i })));
}

async function main(): Promise<void> {
  const [what = 'runs', ...rest] = process.argv.slice(2);
  if (!['runs', 'builds', 'sprints', 'fights', 'replay'].includes(what)) throw new Error(`unknown command "${what}": use runs, builds, sprints, fights or replay`);
  const has = (name: string): boolean => rest.includes(`--${name}`), flag = (name: string, or: string): string => (has(name) ? rest[rest.indexOf(`--${name}`) + 1] : or);
  const todo = jobs(what, flag, has), total = todo.length, reports: Report[] = [], failed: Extract<Answer, { failed: Job }>[] = [], began = now();
  const take = (a: Answer): void => { if ('report' in a) reports.push(a.report); else failed.push(a); };

  if (what === 'replay') take(work(todo[0]));
  else {
    // Longest first would be better, but nobody knows which those are.
    const crew = Math.min(total, +flag('workers', String(Math.max(1, availableParallelism() - 2))));
    await Promise.all(Array.from({ length: crew }, () => new Promise<void>((done, fail) => {
      const worker = new Worker(new URL(import.meta.url));
      const next = (): void => { const job = todo.shift(); if (job) worker.postMessage(job); else void worker.terminate().then(() => done()); };
      worker.on('message', (a: Answer) => { take(a); next(); });
      worker.on('error', fail);
      next();
    })));
  }
  // Workers finish in any order; the page should not depend on it.
  reports.sort((a, b) => BOTS.indexOf(a.job.bot) - BOTS.indexOf(b.job.bot) || a.job.seed - b.job.seed);
  if (reports.length) console.log(summary(reports));
  if (what === 'replay' && reports.length) console.log(JSON.stringify(reports[0], null, 1));
  const crashes = new Map<string, { n: number; job: Job }>();
  for (const f of failed) { const had = crashes.get(f.error); if (had) had.n++; else crashes.set(f.error, { n: 1, job: f.failed }); }
  for (const [error, { n, job }] of crashes) console.log(`\n== crashed x${n}, for example --kind ${job.kind} --bot ${job.bot} --seed ${job.seed} --mode ${job.mode}${job.veteran ? ' --veteran' : ''}\n${error}`);
  const idleWins = reports.filter((r) => r.job.bot === 'idle' && r.rooms > 0).length;
  if (idleWins) console.log(`\n== doing nothing cleared a room in ${idleWins} runs. It must always lose.`);
  console.log(`\n${total} played in ${((now() - began) / 1000).toFixed(0)} s`);
  if (has('json')) writeFileSync(flag('json', 'sim.json'), JSON.stringify(reports));
  process.exitCode = failed.length || idleWins || reports.some((r) => r.broken.length) ? 1 : 0;
}

if (isMainThread) await main();
else parentPort.on('message', (job: Job) => parentPort.postMessage(work(job)));
