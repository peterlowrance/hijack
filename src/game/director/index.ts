// Runs a fight of about 80 seconds: who comes, when, from where, and when the
// doors open. `startFight` once per room; `stepWorld` does the rest.
import { destroy } from '../core/damage';
import { Content } from '../core/registry';
import { own, resetBuild, tell } from '../core/triggers';
import { CAPS, ticks } from '../core/tuning';
import type { Actor, PartDef } from '../core/types';
import { sub, vec, yawOf, type Vec } from '../core/vec';
import { BIOMES, type BiomeId, type EnemyId, type TitanId } from '../core/vocab';
import { out, spawn, type World } from '../core/world';
import { enterBoss } from '../boss/arrive';
import type { RoomSpec } from '../run/state';
import { addTitan, addTrooper, bringArrivals, callPod, landPods, specialsOf, waiting } from './arrivals';
import { progress, type Arrival, type Fight, type Wave } from './fight';
import { newHazards, stepHazards } from './hazards';
import { beginOpening, lighter, stepOpening } from './opening';
import { clearOfTitans, formation, inSight, standing } from './places';
import { cheapest, introduced, muster, type Muster } from './squads';

export { progress, type Fight, type Pod } from './fight';

/** Numbers that set the rhythm. Seconds and metres. */
export const PACE = {
  /** Infantry worth of soldiers allowed at once, before the room's multiplier. Starts low and ends high. */
  crowd: [6, 11],
  /** Between squads, at the start and end of a fight. */
  squadGap: [3.4, 1.7],
  /** Nobody new comes for this long before a 'clear' wave, and before a 'half' one. */
  breath: 4, halfBreath: 2,
  /** A wave gives way to the next after this long, beaten or not. */
  longestWave: 24,
  /** Shortest time between two titans, and the same when there is none left to steal. */
  titanGap: 6, titanRush: 1,
  /** How far away a titan may be and still count as the next one to steal. */
  steal: 50,
  /** Nobody appears closer to the player than this. */
  person: 15, titan: 13,
  /** Most enemy titans at once, by biome. */
  titans: [2, 2, 3, 3],
  /** The fight stops sending replacement titans this long after its last wave began. */
  lastTitan: 14,
  /** The last few soldiers slip away when unseen for this long, and give up after longer. */
  stragglers: 3, slipAway: 8, giveUp: 25,
} as const;

/** Fewest kinds of titan a biome sends. While most of its own are still locked, others fill in. */
const KINDS = 3;
/** Who drives titans in each biome. */
const TITANS_IN: Record<BiomeId, readonly TitanId[]> = {
  shipyard: ['minigun', 'bulwark', 'artillery', 'railgun'],
  refinery: ['furnace', 'minigun', 'bulwark', 'duelist', 'artillery'],
  skycity: ['tesla', 'bomber', 'railgun', 'duelist', 'minigun'],
  graveyard: ['minigun', 'railgun', 'furnace', 'artillery', 'duelist', 'bulwark', 'tesla', 'bomber'],
};
/** For an ordinary fight in an arena that brings no waves of its own. */
const WAVES: readonly Wave[] = [
  { budget: 9, titans: 1, when: 'start' }, { budget: 12, titans: 1, when: 'half' }, { budget: 14, titans: 1, when: 'clear' },
];
/** Beside a boss: a small squad now and then, so there is always somebody to get health from. */
const BESIDE_BOSS = { crowd: 5, gap: 9, squad: 4 } as const;

const mix = (r: readonly [number, number], t: number): number => r[0] + (r[1] - r[0]) * t;

// ---------- starting ----------

/** Fills the arena. Call once, after the player's build is in place and before the first tick. */
export function startFight(w: World, spec: RoomSpec): Fight {
  const { pilot, holder } = w.player, authored = Content.arenas.has(w.arena.id) ? Content.arenas.get(w.arena.id).waves : [];
  const usual = spec.boss ? [] : (authored.length ? authored : WAVES).map((v) => ({ ...v, budget: Math.round(v.budget * spec.budget) })), waves = spec.opening ? lighter(usual) : usual;
  const f: Fight = {
    spec, stage: 'fight', startedAt: w.tick, clearedAt: null, waves, wave: 0, waveAt: w.tick, calmUntil: 0,
    purse: waves[0]?.budget ?? 0, spent: 0, owed: waves[0]?.titans ?? 0, eliteDue: spec.elite, nextSquadAt: w.tick + ticks(2), nextTitanAt: 0,
    arrivals: [], pods: [], recent: [], usedAt: w.arena.spawns.infantry.map(() => -Infinity), intensity: 0.2, quietSince: null,
    bossId: null, bossPhase: 0, hazards: newHazards(w), opening: null,
  };
  w.fight = f;
  resetBuild(holder);
  pilot.yaw = pilot.intent.yaw = yawOf(sub(vec(), pilot.pos));
  // Nobody else is there while a boss makes its entrance.
  if (spec.boss) { const boss = placeBoss(w, f); f.bossId = boss.id; enterBoss(w, boss); }
  else if (spec.opening) f.opening = beginOpening(w); else standingThere(w, f);
  out(w, { t: 'arena', stage: 'start' });
  tell(w, holder, 'arenaStart', {});
  return f;
}

/** A boss stands on the first titan spawn of its arena. */
function placeBoss(w: World, f: Fight): Actor {
  const { id, parts } = f.spec.boss, def = Content.bosses.get(id), at = w.arena.spawns.titan[0];
  return spawn(w, {
    kind: 'boss', def: id, team: 'enemy', at, hp: def.hp, volumes: def.volumes,
    yaw: yawOf(sub(w.player.pilot.pos, at)), fitted: parts.map((p) => own(Content.upgrades.get(p) as PartDef)),
  });
}

/** Everyone already standing there when the doors shut behind you. */
function standingThere(w: World, f: Fight): void {
  if (f.owed) {
    const at = titanSpot(w, 24, 60);
    if (at) { addTitan(w, f, pickTitan(w, f), at, false); f.owed--; }
  }
  const crowd = ceiling(f);
  for (let n = 0; n < 4; n++) {
    const squad = pickSquad(w, f, Math.min(f.purse, crowd - live(w, f).cost));
    if (!squad) return;
    const spot = squadSpot(w, f, squad, 24);
    if (!spot) return;
    for (const who of line(w, squad, spot.at)) addTrooper(w, who);
    pay(f, squad);
  }
}

// ---------- every tick ----------

/** Reused, because it is filled in several times a second. */
const count = { cost: 0, heads: 0, titans: 0, near: 0 };
/** Who is out there or on the way. Pods count, or the director would order twice. */
function live(w: World, f: Fight): typeof count {
  const at = w.player.holder.body.pos;
  count.cost = 0; count.heads = 0; count.titans = 0; count.near = 0;
  const soldier = (id: string): void => { count.cost += Content.enemies.get(id).cost; count.heads++; };
  const titan = (x: number, z: number, able: boolean): void => {
    count.titans++;
    if (able && Math.hypot(x - at.x, z - at.z) <= PACE.steal) count.near++;
  };
  for (const a of w.actors) {
    if (!a.alive || a.team !== 'enemy') continue;
    if (a.size === 'infantry') soldier(a.def);
    else if (a.size === 'titan') titan(a.pos.x, a.pos.z, a.doomAt === null);
  }
  for (const a of f.arrivals) soldier(a.def);
  for (const p of f.pods) if (p.titan) titan(p.at.x, p.at.z, true); else for (const a of p.squad) soldier(a.def);
  return count;
}

export function stepDirector(w: World): void {
  const f = w.fight;
  if (!f) return;
  stepHazards(w, f.hazards);
  if (f.stage === 'clear') { if (f.bossId !== null) sweep(w, f); return; }
  landPods(w, f);
  bringArrivals(w, f);
  if (f.opening) { stepOpening(w, f); return; }
  if (w.tick % 6 || !w.player.pilot.alive) return;

  const boss = f.bossId === null ? null : w.actors.find((a) => a.id === f.bossId);
  const now = live(w, f), t = progress(f);
  f.intensity += (mood(f, now, boss) - f.intensity) * 0.06;
  if (boss) {
    if (!boss.alive) { clear(w, f); return; }
    besideBoss(w, f, boss, now);
    return;
  }

  nextWave(w, f, now);
  const lastWave = f.wave === f.waves.length - 1;
  if (w.tick >= f.calmUntil && w.tick >= f.nextSquadAt && f.purse > 0) {
    const squad = pickSquad(w, f, Math.min(f.purse, ceiling(f) - now.cost));
    f.nextSquadAt = w.tick + 20;
    if (squad && send(w, f, squad)) {
      // A pause to recover when the player is in trouble on foot. Nothing else reacts to how well they do.
      const hurt = !w.player.pilot.seat && w.player.pilot.hp < w.player.pilot.maxHp * 0.3 ? 1.6 : 1;
      f.nextSquadAt = w.tick + ticks((mix(PACE.squadGap, t) / f.spec.budget) * w.rng.spawn.range(0.8, 1.2) * hurt);
    }
  }
  // While soldiers are still coming there is always another titan to take, and for a moment after that.
  const wantsOne = !lastWave || f.purse > 0 || (now.heads > PACE.stragglers && w.tick - f.waveAt < ticks(PACE.lastTitan + PACE.longestWave));
  titans(w, f, now, wantsOne);

  if (lastWave && f.purse <= 0 && !f.owed && !f.eliteDue) finish(w, f, now);
}

/** The next wave comes when this one is beaten, or after a while whatever happens. */
function nextWave(w: World, f: Fight, now: typeof count): void {
  const next = f.waves[f.wave + 1];
  if (!next || f.purse > 0 || f.owed) return;
  const left = now.cost / f.waves[f.wave].budget, late = w.tick - f.waveAt > ticks(PACE.longestWave);
  if (left > (next.when === 'half' ? 0.5 : 0.1) && !late) return;
  f.wave++;
  f.waveAt = w.tick;
  f.purse += next.budget;
  f.owed += next.titans;
  f.calmUntil = w.tick + ticks(next.when === 'clear' ? PACE.breath : PACE.halfBreath);
}

/** Orders titans the wave owes, the elite, and a replacement whenever nothing is left to steal nearby. */
function titans(w: World, f: Fight, now: typeof count, wantsOne: boolean): void {
  const rush = wantsOne && !now.near;
  // One over the usual number if the rest are all at the far end or about to blow.
  const most = Math.min(PACE.titans[BIOMES.indexOf(w.arena.biome)] + (rush ? 1 : 0), CAPS.titan - (w.player.pilot.seat ? 1 : 0));
  const elite = f.eliteDue && (f.wave > 0 || f.waves.length < 2);
  if (now.titans >= most || !(rush || (w.tick >= f.calmUntil && (f.owed > 0 || elite)))) return;
  if (w.tick < f.nextTitanAt - (rush ? ticks(PACE.titanGap - PACE.titanRush) : 0)) return;
  const at = titanSpot(w, PACE.titan, PACE.steal - 4) ?? (rush ? null : titanSpot(w, PACE.titan, Infinity));
  if (!at) return;
  callPod(w, f, at, { titan: { def: pickTitan(w, f, elite), elite }, squad: [] });
  if (elite) f.eliteDue = false;
  else if (f.owed) f.owed--;
  f.nextTitanAt = w.tick + ticks(PACE.titanGap);
}

function besideBoss(w: World, f: Fight, boss: Actor, now: typeof count): void {
  // The first squad and the first titan follow it in.
  if (boss.boss.arrival) { f.nextSquadAt = f.nextTitanAt = w.tick + ticks(1); return; }
  titans(w, f, now, true);
  while (f.bossPhase < boss.boss.phase) {
    const more = Content.bosses.get(boss.def).phases[++f.bossPhase]?.reinforce ?? {};
    const who = Object.entries(more).flatMap(([id, n]) => (Content.enemies.has(id) ? Array<EnemyId>(n).fill(id as EnemyId) : []));
    for (let i = 0; i < who.length; i += 6) send(w, f, { who: who.slice(i, i + 6), cost: 0, where: 'ground' });
  }
  if (w.tick < f.nextSquadAt || now.cost >= BESIDE_BOSS.crowd) return;
  const squad = pickSquad(w, f, BESIDE_BOSS.squad);
  if (squad) send(w, f, squad);
  f.nextSquadAt = w.tick + ticks(BESIDE_BOSS.gap);
}

function mood(f: Fight, now: typeof count, boss: Actor | null): number {
  if (boss) return 1 - 0.4 * (boss.hp / boss.maxHp);
  return Math.min(1, 0.45 * (now.cost / ceiling(f)) + 0.15 * now.titans + 0.3 * progress(f));
}

// ---------- ending ----------

/** Once the last wave is beaten the doors open. A soldier stuck out of sight cannot hold them shut. */
function finish(w: World, f: Fight, now: typeof count): void {
  if (!now.heads && !now.titans) { clear(w, f); return; }
  if (now.titans || now.heads > PACE.stragglers || f.arrivals.length || f.pods.length) { f.quietSince = null; return; }
  f.quietSince ??= w.tick;
  const waited = w.tick - f.quietSince;
  if (waited < ticks(PACE.slipAway)) return;
  for (const a of w.actors) {
    if (!a.alive || a.team !== 'enemy') continue;
    if (waited > ticks(PACE.giveUp)) destroy(w, a, w.player.holder);
    else if (!inSight(w, a.pos, a.height)) a.alive = false;
  }
}

function clear(w: World, f: Fight): void {
  f.stage = 'clear';
  f.clearedAt = w.tick;
  f.arrivals.length = 0; f.pods.length = 0;
  f.intensity = 0;
  // Nothing still in the air may hurt somebody who has already won.
  w.shots = w.shots.filter((s) => s.owner.team !== 'enemy');
  w.zones = w.zones.filter((z) => z.owner.team !== 'enemy');
  w.marks = w.marks.filter((m) => m.owner.team !== 'enemy');
  out(w, { t: 'arena', stage: 'clear' });
  tell(w, w.player.holder, 'arenaClear', {});
}

/** With their boss dead the rest go down one after another, leaving you alone with the wreck. */
function sweep(w: World, f: Fight): void {
  if ((w.tick - f.clearedAt) % 8) return;
  const next = w.actors.find((a) => a.alive && a.team === 'enemy' && a.kind !== 'boss');
  if (next) destroy(w, next, w.player.holder);
}

// ---------- who and where ----------

const known = Object.fromEntries(BIOMES.map((b) => [b, introduced(b)])) as Record<BiomeId, ReturnType<typeof introduced>>;
const smallest = Object.fromEntries(BIOMES.map((b) => [b, cheapest(known[b])])) as Record<BiomeId, number>;

const ceiling = (f: Fight): number => Math.min(36, mix(PACE.crowd, progress(f)) * f.spec.budget);

function pickSquad(w: World, f: Fight, money: number): Muster | null {
  const biome = w.arena.biome, who = known[biome];
  if (f.purse > 0 && f.purse < smallest[biome]) { f.spent += f.purse; f.purse = 0; }
  if (money <= 0) return null;
  return muster(w.rng.spawn, biome, who, money, (id) => {
    let n = waiting(f, id);
    for (const a of w.actors) if (a.alive && a.def === id) n++;
    return n;
  });
}

function pay(f: Fight, squad: Muster): void {
  f.purse = Math.max(0, f.purse - squad.cost);
  f.spent += squad.cost;
}

/** Give each member a place round the point. On a narrow ledge the rest go without one and share the leader's. */
function line(w: World, squad: Muster, at: Vec): Arrival[] {
  const places = squad.where === 'air' ? squad.who.map((_, i) => vec(at.x + (i % 3) * 1.6 - 1.6, at.y + Math.floor(i / 3) * 1.4, at.z)) : formation(w.solids, at, squad.who.length);
  return squad.who.map((def, i) => ({ def, at: places[i] ?? at }));
}

/** Out of sight if there is anywhere, otherwise by pod. */
function send(w: World, f: Fight, squad: Muster): boolean {
  const spot = squadSpot(w, f, squad, PACE.person);
  if (!spot) return false;
  const who = line(w, squad, spot.at);
  if (spot.hidden) f.arrivals.push(...who);
  else callPod(w, f, spot.at, { titan: null, squad: who });
  pay(f, squad);
  return true;
}

/** Best spawn point for a squad: the right height, a fair distance away, not just used, hidden if possible. */
function squadSpot(w: World, f: Fight, squad: Muster, nearest: number): { at: Vec; hidden: boolean } | null {
  const { infantry, air } = w.arena.spawns, from = squad.where === 'air' && air.length ? air : infantry, me = w.player.holder.body.pos;
  let best = -1, score = -Infinity, hidden = false;
  for (let i = 0; i < from.length; i++) {
    const at = from[i], away = Math.hypot(at.x - me.x, at.y - me.y, at.z - me.z);
    if (away < nearest) continue;
    const high = at.y >= 3, seen = inSight(w, at, 1.8);
    let s = -Math.abs(away - 30) / 12 + w.rng.spawn.next() * 1.5 - (seen ? 2.5 : 0);
    if (squad.where === 'perch') s += high ? 4 + at.y * 0.1 : 0;
    else if (high) s -= squad.where === 'ground' ? 6 : squad.who.length > 3 ? 3 : 0;
    if (from === infantry && w.tick - f.usedAt[i] < ticks(6)) s -= 4;
    if (s > score) { score = s; best = i; hidden = !seen; }
  }
  if (best < 0) return null;
  if (from === infantry) f.usedAt[best] = w.tick;
  return { at: from[best], hidden };
}

/** A free titan spawn between two distances from the player, the nearer to 30 m the better. */
function titanSpot(w: World, nearest: number, farthest: number): Vec | null {
  const me = w.player.holder.body.pos, f = w.fight;
  let best: Vec | null = null, score = -Infinity;
  w.arena.spawns.titan.forEach((at, i) => {
    const away = Math.hypot(at.x - me.x, at.z - me.z);
    if (away < nearest || away > farthest || !clearOfTitans(w, at, 6) || f.pods.some((p) => p.titan && Math.hypot(p.at.x - at.x, p.at.z - at.z) < 8)) return;
    // Something was thrown there and blocks it, such as the wreck of a boss.
    if (!standing(w.solids, at, 1.6, 6)) return;
    const s = -Math.abs(away - 30) / 10 + w.rng.spawn.next() * 2;
    if (s > score) { score = s; best = at; }
  });
  return best;
}

/** Whoever has not been seen for longest, so a steal is nearly always a change of weapon. */
function pickTitan(w: World, f: Fight, elite = false): TitanId {
  const native = TITANS_IN[w.arena.biome].filter((id) => f.spec.titans.includes(id)), here = native.length < KINDS ? f.spec.titans : native;
  const able = elite ? here.filter((id) => specialsOf(id).length) : here;
  const from = able.length ? able : here, mine = w.player.pilot.seat?.def;
  const [id] = w.rng.spawn.sample(from, 1, (t) => {
    const ago = f.recent.indexOf(t);
    return (ago < 0 ? 6 : ago === 0 ? 0.3 : 1 + ago * 0.5) * (t === mine ? 0.3 : 1) * (w.actors.some((a) => a.alive && a.def === t) ? 0.5 : 1);
  });
  f.recent.unshift(id);
  if (f.recent.length > 4) f.recent.pop();
  return id;
}
