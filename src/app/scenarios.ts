// Ready-made situations, opened with ?scenario=<name>. They use the same doors
// into the game as a player does, plus the simulation's own spawn functions.
import { looseParts } from '../game/boss/loose';
import { teleport } from '../game/collision/capsule';
import { destroy } from '../game/core/damage';
import { applyStatus } from '../game/core/status';
import { takeTitan } from '../game/core/holder';
import { Content } from '../game/core/registry';
import { own } from '../game/core/triggers';
import { CAPS } from '../game/core/tuning';
import type { Actor } from '../game/core/types';
import { add, forward, scale, sub, vec, yawOf, type Vec } from '../game/core/vec';
import { Verbs } from '../game/core/verbs';
import { BOTS, type BotKind } from '../game/bot';
import { BIOMES, BOSSES, ELEMENTS, type BiomeId, type BossId, type EnemyId, type TitanId } from '../game/core/vocab';
import { hasRoom, spawn, type World } from '../game/core/world';
import { changeNow } from '../game/director';
import { specialsOf } from '../game/director/arrivals';
import { standing } from '../game/director/places';
import { setMode } from '../game/player/mode';
import { PER_BIOME } from '../game/run/rooms';
import type { Session, Start } from '../game/run/session';
import type { RunState } from '../game/run/state';

export const SCENARIOS = ['title', 'first', 'leap', 'arena', 'titan', 'cockpit', 'sprint', 'boss', 'loose', 'clear', 'stress'] as const;
export type ScenarioId = (typeof SCENARIOS)[number];
export const isScenario = (id: string | null): id is ScenarioId => (SCENARIOS as readonly string[]).includes(id);

/**
 * What the address asks for. `clear` wins every fight by itself a moment after it starts,
 * to get at what comes after: cards, doors, a boss's wreck (room=3) or the end of a run (room=15).
 *   scenario  one of SCENARIOS. `first` is the start of a player's very first run. `leap`: in a titan with
 *             another in front of you; eject, and the picture stops to explain the jump. `loose`: on foot in
 *             front of a boss with a part hanging loose, and the next one breaks as soon as none is. You cannot die
 *   seed      number
 *   arena     arena id, e.g. shipyard.drydock
 *   room      0 to 15. 3, 7, 11 and 15 are the bosses
 *   order     the places in this order: skycity,shipyard,refinery. The Graveyard is always last
 *   change    1: every arena changes before its last wave. now: this one does, three seconds into the fight
 *   sprint    sprint id, for scenario=sprint. Leave out for the first there is
 *   titan     titan id, for titan and cockpit
 *   elite     1: that titan is an elite, with a password on its hatch: ?scenario=titan&titan=furnace&elite=1
 *   boss      boss id, optionally with its parts: icebreaker:icebreaker.harpoon,icebreaker.encore. They break in this order
 *   gun       up to two weapon ids, with commas
 *   give      upgrades and levels: gun.shock:3,steal.fire
 *   bot       novice, average, expert, foot, titan or idle plays by itself, run after run
 */
export interface Ask { scenario: ScenarioId | null; seed: number | null; arena: string | null; sprint: string | null; order: BiomeId[] | null; room: number | null; titan: string | null; elite: boolean; boss: string | null; gun: string | null; give: string | null; bot: BotKind | null; change: 'always' | 'now' | null }
export function readAsk(query: string): Ask {
  const q = new URLSearchParams(query), number = (k: string) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Math.trunc(Number(q.get(k))) : null);
  const scenario = q.get('scenario'), bot = q.get('bot') as BotKind;
  return {
    scenario: isScenario(scenario) ? scenario : null, seed: number('seed'), room: number('room'),
    arena: q.get('arena'), sprint: q.get('sprint'), order: orderOf(q.get('order')), titan: q.get('titan'), elite: q.has('elite'), boss: q.get('boss'), gun: q.get('gun'), give: q.get('give'),
    bot: BOTS.includes(bot) ? bot : null, change: q.get('change') === 'now' ? 'now' : q.has('change') ? 'always' : null,
  };
}

/** Whoever is left out comes after those that are named. */
function orderOf(text: string | null): BiomeId[] | null {
  if (!text) return null;
  const last = BIOMES[BIOMES.length - 1], named = text.split(',').filter((b): b is BiomeId => (BIOMES as readonly string[]).includes(b) && b !== last);
  return [...new Set([...named, ...BIOMES])].sort((a, b) => Number(a === last) - Number(b === last));
}

/** Opened to look at something, not to play: the save is neither read nor written. */
export const isShow = (ask: Ask): boolean => ask.scenario !== null || ask.bot !== null;

/** How a run has to begin for this situation. Ids that do not exist throw an error that says so. */
export function startOf(ask: Ask, seed: number): Start {
  const from: Partial<RunState> = {}, order = ask.order ?? [...BIOMES], roomIn = (b: BiomeId, n: number): number => order.indexOf(b) * PER_BIOME + n;
  if (ask.order || ask.arena || ask.scenario === 'sprint' || ask.scenario === 'boss' || ask.scenario === 'loose') from.order = order;
  if (ask.room !== null) from.room = Math.max(0, Math.min(15, ask.room));
  if (ask.arena) {
    const def = Content.arenas.get(ask.arena);
    from.arena = def.id;
    from.room ??= roomIn(def.biome, 0);
  }
  if (ask.scenario === 'sprint') {
    const def = ask.sprint ? Content.sprints.get(ask.sprint) : Content.sprints.all[0];
    from.sprint = def.id;
    from.room = roomIn(def.biome, PER_BIOME - 1);
  }
  if (ask.scenario === 'boss' || ask.scenario === 'loose') {
    const [id, parts] = (ask.boss ?? 'icebreaker').split(':'), at = Math.max(0, BOSSES.indexOf(id as BossId));
    from.room = roomIn(BIOMES[at], PER_BIOME - 1);
    if (parts) from.reward = { kind: 'part', boss: BOSSES[at], parts: parts.split(',').map((p) => Content.parts.get(p).id) };
    if (parts) from.bossParts = { ...Object.fromEntries(BOSSES.map((b) => [b, []])), [BOSSES[at]]: parts.split(',') } as RunState['bossParts'];
  }
  if (ask.gun) from.guns = ask.gun.split(',').slice(0, 2).map((g) => { const [id, mark = '1'] = g.split(':'); return { id: Content.weapons.get(id).id, mark: +mark || 1 }; });
  if (ask.give) from.upgrades = ask.give.split(',').map((u) => { const [id, level] = u.split(':'); return { id: Content.upgrades.get(id).id, level: Math.max(1, Number(level) || 1) }; });
  return { seed, from, changes: ask.change !== null, opening: ask.scenario === 'first' || (isShow(ask) || ask.change || Object.keys(from).length ? false : undefined) };
}

/** Ticks into a fight at which `change=now` sets it off. */
const SOON = 180;

/** Changes a freshly entered room into the situation. Returns what has to happen every tick, if anything. */
export function stage(ask: Ask, game: Session): ((w: World) => void) | null {
  const w = game.world, { pilot } = w.player;
  if (ask.scenario === 'titan') {
    const facing = yawOf(scale(forward(pilot.yaw), -1)), t = titanAt(w, ask.titan, ahead(w, 13), facing, ask.elite);
    if (t) t.kneelUntil = Infinity;
  } else if (ask.scenario === 'cockpit') {
    const t = titanAt(w, ask.titan, pilot.pos, pilot.yaw, ask.elite);
    if (t) { takeTitan(w, t); setMode(w, { k: 'titan', titan: t, code: null }); }
  } else if (ask.scenario === 'leap') {
    const t = titanAt(w, ask.titan, pilot.pos, pilot.yaw), next = titanAt(w, 'bulwark', ahead(w, 24), pilot.yaw + Math.PI);
    if (t) { takeTitan(w, t); setMode(w, { k: 'titan', titan: t, code: null }); }
    if (next) next.kneelUntil = Infinity;
  } else if (ask.scenario === 'loose') return loosen(w);
  else if (ask.scenario === 'stress') return stress(w);
  else if (ask.scenario === 'clear') return (now) => { if (now.tick > 60 && game.phase === 'fight') win(now); };
  return ask.change === 'now' ? (now) => { if (now.tick === SOON) changeNow(now); } : null;
}

/** Past its entrance, face to face with it, and always something hanging off it until it has nothing left to lose. */
function loosen(w: World): ((w: World) => void) | null {
  const { pilot } = w.player, boss = w.actors.find((a) => a.boss);
  if (!boss) return null;
  const { home } = boss.boss.arrival, way = yawOf(sub(pilot.pos, home));
  boss.boss.arrival = null;
  teleport(boss, home);
  boss.safeUntil = 0;
  // Towards where the player came in, or the nearest way round from there with a floor and a clear view.
  for (let n = 0; n < 24; n++) {
    const at = add(home, forward(way + Math.ceil(n / 2) * (n % 2 ? 0.26 : -0.26)), 18), spot = standing(w.solids, at, 0.5, 2, 3);
    if (!spot || !w.solids.clear(add(spot, vec(0, 1.6)), add(home, vec(0, 7)))) continue;
    teleport(pilot, spot);
    break;
  }
  pilot.yaw = pilot.intent.yaw = yawOf(sub(home, pilot.pos));
  boss.yaw = boss.intent.yaw = yawOf(sub(pilot.pos, home));
  return (now) => {
    pilot.hp = pilot.maxHp;
    if (!boss.alive || !boss.boss.awake || looseParts(now).length) return;
    const { weak, parts } = boss.boss, next = parts.map((p) => weak.find((x) => x.part === p.id)).find((x) => x && !x.brokenUntil);
    if (next) next.hp = 0;
  };
}

/** Everyone falls over, and nobody else is coming. */
function win(w: World): void {
  const f = w.fight;
  Object.assign(f, { wave: Math.max(0, f.waves.length - 1), purse: 0, owed: 0, eliteDue: false });
  f.pods.length = 0;
  for (const a of [...w.actors]) if (a.alive && a.team === 'enemy') destroy(w, a, w.player.holder);
}

const ahead = (w: World, metres: number): Vec => add(w.player.pilot.pos, forward(w.player.pilot.yaw), metres);

function titanAt(w: World, id: string | null, at: Vec, yaw: number, elite = false): Actor | null {
  if (!hasRoom(w, 'titan')) return null;
  const def = Content.titans.get(id ?? Content.titans.all[0].id);
  const t = spawn(w, { kind: 'titan', def: def.id, team: 'enemy', at, yaw, hp: def.hp, volumes: def.volumes, fitted: elite ? [own(specialsOf(def.id as TitanId)[0])] : [] });
  t.intent.yaw = t.yaw = yaw;
  t.titan.legYaw = t.titan.torsoYaw = yaw;
  return t;
}

/** Every cap full, everything burning, and an explosion twice a second. The worst the game can ever ask of a computer. */
function stress(w: World): (w: World) => void {
  const { pilot, holder } = w.player, middle = ahead(w, 26);
  const ring = (i: number, n: number, r: number): Vec => {
    // A golden-angle disc: even, and the same every time.
    const k = Math.sqrt((i + 0.5) / n) * r, a = i * 2.39996;
    return vec(middle.x + Math.cos(a) * k, 0.2, middle.z + Math.sin(a) * k);
  };
  const fill = (kind: 'trooper' | 'swarm' | 'drone', ids: EnemyId[], r: number) => {
    const known = ids.filter((id) => Content.enemies.has(id));
    for (let i = 0; hasRoom(w, kind); i++) {
      const id = known.length ? known[i % known.length] : ids[i % ids.length], def = known.length ? Content.enemies.get(id) : null, at = ring(i, CAPS[kind], r);
      if (kind === 'drone') at.y = 5 + (i % 4);
      spawn(w, { kind, def: id, team: 'enemy', at, hp: def?.hp ?? 30, volumes: def?.volumes, start: def?.start, yaw: i });
    }
  };
  fill('trooper', ['grunt', 'shield', 'rocket', 'sniper', 'engineer', 'harpooner', 'jetpack'], 24);
  fill('swarm', ['climber'], 20);
  fill('drone', ['drone'], 22);
  for (let i = 0; hasRoom(w, 'titan'); i++) titanAt(w, Content.titans.all[i % Content.titans.all.length].id, ring(i * 3 + 2, 18, 26), i);
  if (hasRoom(w, 'boss')) {
    const def = Content.bosses.all[0];
    spawn(w, { kind: 'boss', def: def.id, team: 'enemy', at: ahead(w, 44), hp: def.hp, volumes: def.volumes, yaw: pilot.yaw + Math.PI });
  }
  const cover = w.solids.solids.filter((s) => s.hp !== undefined);
  return (now) => {
    pilot.safeUntil = now.tick + 10;
    for (const a of now.actors) if (a !== pilot && a.alive) { a.hp = a.maxHp; a.doomAt = null; }
    if (now.tick % 30) return;
    const n = now.tick / 30, element = ELEMENTS[n % ELEMENTS.length], at = ring(n * 7, 40, 24);
    const act = new Verbs(now, holder, { cause: null, action: 'ult', element, source: null, wreck: n % 4 ? 0 : 1e4 });
    act.burst(at, n % 4 ? 6 : 14, 1);
    act.zone(at, { radius: 4, seconds: 6, inside: () => {} });
    for (const a of now.actors) if (a.team === 'enemy' && (a.id + n) % 6 === 0) applyStatus(now, holder, a, element === 'fire' ? 'burning' : element === 'frost' ? 'frozen' : 'shocked', { seconds: 1 });
    if (cover.length && n % 4 === 1) act.burst(cover[n % cover.length].c, 3, 1);
  };
}
