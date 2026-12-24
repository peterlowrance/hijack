import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';

type Vec = { x: number; y: number; z: number };
type Died = Extract<SimEvent, { t: 'died' }>;

/** The player's own doing: from foot, from the seat, or from the titan they just left. */
const byMe = (by: number, w: WorldView): boolean => by === w.player.holder.body.id || by === w.player.pilot.id;
/** Their boss is dead and everybody else drops with it: nobody's deed, and no reason to stop the picture. */
const over = (w: WorldView): boolean => w.actors.some((a) => a.boss && !a.alive);
const small = (ev: Died): boolean => ev.kind === 'trooper' || ev.kind === 'swarm' || ev.kind === 'drone';

/** From so many killed at one blow, the picture stops for so long. */
const CROWD = [[10, 0.1], [6, 0.08], [3, 0.055]] as const;

/**
 * How long one tick freezes the picture, in real seconds. Only for what the
 * player does or suffers, and only the heavy things: a minigun must not stutter.
 */
export function freezeFor(events: readonly SimEvent[], w: WorldView): number {
  let most = 0, killed = 0;
  const swept = over(w);
  for (const ev of events) {
    if (swept && ev.t === 'died' && ev.kind !== 'boss') continue;
    most = Math.max(most, freezeOf(ev, w));
    if (ev.t === 'died' && small(ev) && byMe(ev.by, w)) killed++;
  }
  return Math.max(most, CROWD.find(([n]) => killed >= n)?.[1] ?? 0);
}

function freezeOf(ev: SimEvent, w: WorldView): number {
  const { pilot, holder } = w.player, me = holder.body.id;
  switch (ev.t) {
    case 'stomp': return ev.who === me ? 0.05 : 0;
    case 'hatch': return ev.stage === 'open' ? 0.08 : 0;
    case 'partRipped': return 0.12;
    case 'tear': return ev.stage === 'torn' ? 0.15 : 0;
    case 'ult': return ev.strike === 0 && (ev.titan === me || w.player.mode.k === 'ult') ? 0.12 : 0;
    case 'eject': return 0.06;
    case 'died': return ev.source === 'glory' ? 0.09 : ev.kind === 'boss' ? 0.16 : ev.kind === 'titan' && ev.by === me ? 0.08 : 0;
    case 'hit': return (ev.target === me && !ev.dot && ev.amount >= (pilot.seat ? 90 : 25)) || (ev.weak && ev.by === me && ev.amount >= 80) ? 0.045 : 0;
    default: return 0;
  }
}

/** What the player just pulled off, in a word. */
export interface Call {
  /** The same one again counts up instead of starting over. */
  id: string;
  word: string;
  /** Shown as "x7", unless the word says it already. */
  count: number | null;
  /** 1 a nice touch, 4 the best thing in this fight. */
  size: 1 | 2 | 3 | 4;
  /** About a hatch, so it wears the colour of things to rip. */
  rip: boolean;
}
export interface Feats {
  calls: Call[];
  /** Health won from a glory kill or picked up: where, and how much. */
  gifts: { at: Vec; amount: number }[];
}

/** `least` kills before it is worth a word, each at most `gap` seconds after the last. */
interface Way { word: string; least: number; gap: number }
const WAYS = {
  stomp: { word: 'Stomp', least: 1, gap: 0.1 },
  crush: { word: 'Crushed', least: 2, gap: 1.2 },
  ram: { word: 'Run over', least: 1, gap: 0.8 },
  ult: { word: 'Ult', least: 1, gap: 2.5 },
  crash: { word: 'Eject blast', least: 1, gap: 0.4 },
  rail: { word: 'One shot', least: 2, gap: 0.1 },
  blade: { word: 'Sliced', least: 2, gap: 0.8 },
  fire: { word: 'Burned', least: 3, gap: 1.2 },
  shatter: { word: 'Shattered', least: 2, gap: 1.2 },
  blast: { word: 'Blown up', least: 2, gap: 0.5 },
  titan: { word: 'Mowed down', least: 4, gap: 1 },
  glory: { word: 'Finished', least: 1, gap: 4 },
  gun: { word: 'Multi kill', least: 2, gap: 1.6 },
  wreck: { word: 'Titan destroyed', least: 1, gap: 2 },
} satisfies Record<string, Way>;
type WayId = keyof typeof WAYS;

const TITAN_WAY: Record<string, WayId> = { railgun: 'rail', duelist: 'blade', furnace: 'fire', artillery: 'blast', bomber: 'blast' };

/** How it died, in the terms the player saw it happen. */
export function wayOf(ev: Died): WayId {
  if (ev.kind === 'titan') return 'wreck';
  if (ev.source === 'glory') return 'glory';
  if (ev.frozen) return 'shatter';
  if (ev.action === 'ult') return 'ult';
  if (ev.action === 'eject' || ev.source === 'crash') return 'crash';
  if (ev.action === 'stomp') return ev.source === 'stomp' ? 'stomp' : ev.how === 'blast' ? 'ram' : 'crush';
  if (ev.element === 'fire') return 'fire';
  if (ev.action === 'titan') return TITAN_WAY[ev.source?.split('.')[0]] ?? 'titan';
  return ev.how === 'blast' ? 'blast' : 'gun';
}

const sizeOf = (n: number): Call['size'] => (n >= 9 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : 1);

/** Counts what the player does and says when it is worth a word. */
export class FeatReader {
  private world: WorldView | null = null;
  private readonly runs = new Map<WayId, { count: number; at: number }>();
  /** Titans the player has driven: blowing up your own is not a feat. */
  private readonly mine = new Set<number>();
  private readonly seen: Feats = { calls: [], gifts: [] };

  /** Everything since the last frame. The same object comes back every time. */
  read(events: readonly SimEvent[], w: WorldView): Feats {
    const { calls, gifts } = this.seen;
    calls.length = gifts.length = 0;
    if (w !== this.world) { this.world = w; this.runs.clear(); this.mine.clear(); }
    const grown = new Set<WayId>(), swept = over(w);
    for (const ev of events) {
      if (ev.t === 'stolen') this.mine.add(ev.titan);
      else if (ev.t === 'hatch' && ev.stage === 'thrown') calls.push({ id: 'thrown', word: 'Pilot thrown out', count: null, size: 2, rip: true });
      else if (ev.t === 'kneel') calls.push({ id: 'kneel', word: 'Titan stunned', count: null, size: 2, rip: true });
      // A chain only lives as long as you stay off the ground.
      else if (ev.t === 'mode' && ev.to === 'latched' && w.player.holder.chain > 0) calls.push({ id: 'catch', word: 'Mid-air catch', count: null, size: 3, rip: true });
      else if (ev.t === 'heal') { if (ev.source === 'glory') gifts.push({ at: w.player.glory?.target.pos ?? w.player.pilot.pos, amount: ev.amount }); }
      else if (ev.t === 'pickup') gifts.push({ at: ev.at, amount: ev.amount });
      else if (ev.t === 'died' && !swept && ev.kind !== 'boss' && ev.kind !== 'pilot' && byMe(ev.by, w) && !this.mine.has(ev.target)) {
        const way = wayOf(ev), run = this.runs.get(way);
        if (run && w.tick - run.at <= WAYS[way].gap * 60) { run.count++; run.at = w.tick; } else this.runs.set(way, { count: 1, at: w.tick });
        grown.add(way);
      }
    }
    for (const way of grown) {
      const { count } = this.runs.get(way), { word, least } = WAYS[way];
      if (count < least) continue;
      if (way === 'wreck') calls.push({ id: way, word, count: count > 1 ? count : null, size: 4, rip: false });
      else if (way === 'gun' && count < 4) calls.push({ id: way, word: count === 2 ? 'Double kill' : 'Triple kill', count: null, size: 2, rip: false });
      else calls.push({ id: way, word, count: count > 1 ? count : null, size: sizeOf(count), rip: false });
    }
    // The biggest comes last, so it is the one left standing.
    calls.sort((a, b) => a.size - b.size);
    return this.seen;
  }
}
