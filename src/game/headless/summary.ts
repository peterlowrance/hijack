// Many reports as a page somebody can read.
import { Content } from '../core/registry';
import { BIOMES } from '../core/vocab';
import { ROOMS } from '../run/rooms';
import type { Report } from './play';

const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const at = (xs: number[], share: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * share))] ?? 0;
const total = (r: Record<string, number>): number => Object.values(r).reduce((a, b) => a + b, 0);
const percent = (n: number): string => `${Math.round(n * 100)}%`;
const name = (id: string): string => {
  if (id.startsWith('ult ')) return `${name(id.slice(4))} ult`;
  for (const shelf of [Content.upgrades, Content.weapons, Content.titans, Content.enemies, Content.bosses]) if (shelf.has(id)) return shelf.get(id).name;
  return id;
};
function shares(from: Record<string, number>[], n: number): string {
  const sum: Record<string, number> = {};
  for (const r of from) for (const [k, v] of Object.entries(r)) if (Number.isFinite(v)) sum[k] = (sum[k] ?? 0) + v;
  const all = Object.values(sum).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${name(k)} ${percent(v / all)}`).join(', ') || 'none';
}
export const replayArgs = ({ job: j }: Report): string =>
  `replay --kind ${j.kind} --bot ${j.bot} --seed ${j.seed} --mode ${j.mode}${j.veteran ? ' --veteran' : ''}${j.room === undefined ? '' : ` --room ${j.room}`}${j.sprint ? ` --sprint ${j.sprint}` : ''}${j.builds ? ' --builds' : ''}${j.arena ? ` --arena ${j.arena}` : ''}${j.change ? ' --change' : ''}${j.order ? ` --order ${j.order.join(',')}` : ''}${j.noSprints ? ' --no-sprints' : ''}`;

export function summary(all: readonly Report[]): string {
  const lines: string[] = [], groups = new Map<string, Report[]>();
  for (const r of all) { const k = `${r.job.bot}, mode ${r.job.mode}${r.job.kind === 'build' ? ', random builds' : r.job.kind === 'fight' ? `, ${r.job.arena} only, ${mean(all.filter((o) => o.job.bot === r.job.bot).map((o) => o.rows[0].fight)).toFixed(0)} s a fight` : r.job.kind === 'sprint' ? `, sprints only${r.job.builds ? ' with random builds' : ''}` : ''}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  for (const [who, rs] of groups) {
    const wins = rs.filter((r) => r.won), fights = rs.flatMap((r) => r.rows);
    lines.push(`\n== ${who}: ${rs.length} played, ${wins.length} won (${percent(wins.length / rs.length)})`);
    lines.push(`   length: ${time(mean(rs.map((r) => r.seconds)))} on average${wins.length ? `, a win takes ${time(mean(wins.map((r) => r.seconds)))} (${time(at(wins.map((r) => r.seconds), 0.05))} to ${time(at(wins.map((r) => r.seconds), 0.95))})` : ''}`);
    if (rs[0].job.kind === 'run') {
      const reached = Array.from({ length: ROOMS + 1 }, (_, n) => rs.filter((r) => r.rooms >= n).length / rs.length);
      lines.push(`   still alive after: ${BIOMES.map((_, i) => `place ${i + 1} ${percent(reached[(i + 1) * 4])}`).join(', ')}`);
      lines.push(`   fight seconds by room: ${Array.from({ length: ROOMS }, (_, n) => { const s = fights.filter((f) => f.room === n).map((f) => f.fight); return s.length ? Math.round(mean(s)) : '-'; }).join(' ')}`);
    }
    lines.push(...sprints(rs), ...bosses(rs));
    if (rs[0].job.kind === 'sprint') continue;
    lines.push(`   per run: ${mean(rs.map((r) => r.stolen)).toFixed(1)} titans, ${mean(rs.map((r) => r.ults)).toFixed(1)} ults, ${mean(rs.map((r) => r.kills)).toFixed(0)} kills, best chain ${mean(rs.map((r) => r.chain)).toFixed(1)}, ${percent(mean(rs.map((r) => r.seated)))} of the time in a titan`);
    lines.push(`   damage by: ${shares(rs.map((r) => r.dealt), 12)}`);
    lines.push(`   pilot hurt by: ${shares(rs.map((r) => r.taken), 8)}`, `   titans hurt by: ${shares(rs.map((r) => r.hull), 8)}`);
    lines.push(`   health lost: ${(mean(rs.map((r) => total(r.taken) / Math.max(1, r.seconds * (1 - r.seated)))) ).toFixed(1)} a second on foot; hull ${(mean(rs.map((r) => total(r.hull) / Math.max(1, r.seconds * r.seated)))).toFixed(0)} a second in a titan`);
    const ends: Record<string, number> = {};
    for (const r of rs) if (!r.won) ends[r.endedIn] = (ends[r.endedIn] ?? 0) + 1;
    lines.push(`   lost in: ${Object.entries(ends).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${name(k)} ${n}`).join(', ') || 'nowhere'}`);
    lines.push(`   a tick: ${mean(rs.map((r) => r.tickMs)).toFixed(3)} ms on average, 99th worst ${at(rs.map((r) => r.worstMs), 0.99).toFixed(1)} ms; queue peak ${Math.max(...rs.map((r) => r.peak))}, answers dropped in ${rs.filter((r) => r.muted).length} runs`);
  }

  const builds = all.filter((r) => r.job.kind === 'build');
  if (builds.length > 40) lines.push(...swings(builds));

  const broken = new Map<string, { n: number; first: Report; detail: string }>();
  for (const r of all) for (const b of r.broken) {
    const had = broken.get(b.what);
    if (had) had.n++; else broken.set(b.what, { n: 1, first: r, detail: `room ${b.room}, tick ${b.tick}: ${b.detail}` });
  }
  lines.push(`\n== broken: ${broken.size ? '' : 'nothing'}`);
  for (const [what, b] of [...broken].sort((x, y) => y[1].n - x[1].n)) lines.push(`   ${what} x${b.n}. ${b.detail}\n     ${replayArgs(b.first)}`);
  return lines.join('\n');
}

/** How long each stretch before a boss takes, and how often somebody falls off it. */
function sprints(rs: readonly Report[]): string[] {
  const by = new Map<string, Report['sprints']>();
  for (const s of rs.flatMap((r) => r.sprints)) by.set(s.id, [...(by.get(s.id) ?? []), s]);
  return [...by].map(([id, all]) => {
    const done = all.filter((s) => s.done), secs = done.map((s) => s.seconds), falls = all.map((s) => s.falls);
    return `   ${id}: ${done.length} of ${all.length} got through in ${mean(secs).toFixed(1)} s (${at(secs, 0.05).toFixed(1)} to ${at(secs, 0.95).toFixed(1)}), ${mean(falls).toFixed(2)} falls (most ${Math.max(...falls)}), ${mean(done.map((s) => s.hp)).toFixed(0)} health left`;
  });
}

/** How long each boss takes to beat, and what became of its parts. */
function bosses(rs: readonly Report[]): string[] {
  const all = rs.flatMap((r) => r.rows).filter((f) => f.boss), ids = Content.bosses.all.map((b) => b.id);
  return ids.filter((id) => all.some((f) => f.boss.id === id)).map((id) => {
    const met = all.filter((f) => f.boss.id === id), secs = met.filter((f) => f.boss.dead).map((f) => f.fight), each = (k: 'broken' | 'torn' | 'failed'): string => mean(met.map((f) => f.boss[k])).toFixed(2);
    return `   ${name(id)}: beaten ${secs.length} of ${met.length}, half of them within ${at(secs, 0.5).toFixed(0)} s (${at(secs, 0.05).toFixed(0)} to ${at(secs, 0.95).toFixed(0)}); parts a fight: ${each('broken')} broken, ${each('torn')} torn off, ${each('failed')} tries failed`;
  });
}

/** Which upgrades change most how long a fight takes, compared with builds of the same depth. */
function swings(rs: readonly Report[]): string[] {
  const usual = Array.from({ length: ROOMS }, (_, n) => mean(rs.filter((r) => r.rows[0].room === n).map((r) => r.rows[0].fight)));
  const by = new Map<string, number[]>(), lost = new Map<string, number>();
  for (const r of rs) for (const u of r.upgrades) {
    by.set(u.id, [...(by.get(u.id) ?? []), r.rows[0].fight / (usual[r.rows[0].room] || 1)]);
    if (!r.won) lost.set(u.id, (lost.get(u.id) ?? 0) + 1);
  }
  const rank = [...by].filter(([, xs]) => xs.length >= 8).map(([id, xs]) => ({ id, pace: mean(xs), lost: (lost.get(id) ?? 0) / xs.length })).sort((a, b) => a.pace - b.pace);
  const show = (x: (typeof rank)[number]): string => `${name(x.id)} ${percent(x.pace)} (loses ${percent(x.lost)})`;
  return ['\n== fight length with an upgrade, 100% is usual', `   fastest: ${rank.slice(0, 8).map(show).join(', ')}`, `   slowest: ${rank.slice(-8).reverse().map(show).join(', ')}`];
}
