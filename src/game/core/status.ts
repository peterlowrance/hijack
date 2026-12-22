import { strike } from './damage';
import { plan, tell } from './triggers';
import { DT, ticks } from './tuning';
import type { Actor, Cause, Holder, Mods, Size } from './types';
import { stun } from './stun';
import type { BlowAction, Element, StatusId } from './vocab';
import { out, type World } from './world';

type BySize = Record<Size, number>;
interface StatusDef {
  element: Element | null;
  seconds: number;
  maxStacks: number;
  /** Build-up needed before it takes hold, in "clean hits on a soldier". */
  need: BySize;
  /** Multiplies how long it lasts. */
  lasts: BySize;
  /** Seconds it cannot be applied again after wearing off. */
  rest: BySize;
  stats?: Mods;
  /** Damage per second per stack. */
  dps?: number;
}
const all = (n: number): BySize => ({ pilot: n, infantry: n, titan: n, boss: n });

/** The shared conditions. A new one needs a look, a sound and an answer for every size, so only the core owner adds them. */
export const STATUS: Record<StatusId, StatusDef> = {
  shocked: { element: 'shock', seconds: 3, maxStacks: 1, need: all(0), lasts: all(1), rest: all(0) },
  burning: { element: 'fire', seconds: 4, maxStacks: 5, need: all(0), lasts: all(1), rest: all(0), dps: 6 },
  // Big things need more cold, thaw sooner and cannot be frozen again at once. No build can lock a boss, or be locked by one.
  frozen: {
    element: 'frost', seconds: 3, maxStacks: 1, stats: { 'move.speed': { mul: 0 } },
    need: { pilot: 1, infantry: 1, titan: 6, boss: 14 },
    lasts: { pilot: 0.3, infantry: 1, titan: 0.6, boss: 0.25 },
    rest: { pilot: 4, infantry: 0, titan: 3, boss: 6 },
  },
  pulled: { element: 'magnet', seconds: 3, maxStacks: 1, need: all(0), lasts: all(1), rest: all(0) },
  hasted: { element: 'overdrive', seconds: 4, maxStacks: 5, need: all(0), lasts: all(1), rest: all(0), stats: { 'move.speed': { mul: 1.08 } } },
  melted: { element: null, seconds: 6, maxStacks: 3, need: all(0), lasts: all(1), rest: all(0), stats: { taken: { mul: 1.25 } } },
};
const DOT_EVERY = ticks(0.5);
/** A dose that did not take hold stays this long, then wears off at one clean hit's worth a second. */
const LINGERS = ticks(2);

/** What gives a status. Its damage over time counts as the same thing. */
export interface Giver { cause: Cause; action: BlowAction | null; source: string | null }
const NOTHING: Giver = { cause: null, action: null, source: null };

/** Put a status on a body. Without `buildup` it takes hold at once. */
export function applyStatus(
  w: World, from: Holder, target: Actor, id: StatusId, o: { seconds?: number; buildup?: number } = {}, { cause, action, source }: Giver = NOTHING,
): void {
  if (!target.alive || target.seat || w.tick < (target.resist[id] ?? 0)) return;
  const def = STATUS[id];
  const p = plan(w, from, 'status', { target, status: id, buildup: o.buildup ?? Infinity, seconds: (o.seconds ?? def.seconds) * def.lasts[target.size] }, cause);
  const amount = (target.buildup[id]?.amount ?? 0) + p.buildup;
  if (amount < def.need[target.size]) {
    target.buildup[id] = { amount, at: w.tick };
    return;
  }
  delete target.buildup[id];
  const had = target.status.get(id);
  // Something that needs a rest cannot be topped up either, or a steady trickle would lock it for good.
  if (had && def.rest[target.size]) return;
  const until = w.tick + ticks(p.seconds);
  target.status.set(id, {
    until: Math.max(until, had?.until ?? 0), stacks: Math.min(def.maxStacks, (had?.stacks ?? 0) + 1),
    by: from, cause, action, source, nextAt: had?.nextAt ?? w.tick + DOT_EVERY,
  });
  if (id === 'frozen') stun(w, target, target.status.get(id).until);
  if (had) return;
  out(w, { t: 'status', target: target.id, status: id, on: true });
  tell(w, from, 'status', { target, status: id }, cause);
}

/** Ends a status early or on time. Returns false if it was not there. */
export function clearStatus(w: World, target: Actor, id: StatusId): boolean {
  if (!target.status.delete(id)) return false;
  target.resist[id] = w.tick + ticks(STATUS[id].rest[target.size]);
  out(w, { t: 'status', target: target.id, status: id, on: false });
  return true;
}

export function stepStatuses(w: World): void {
  for (const a of w.actors) {
    if (!a.alive) continue;
    for (const id in a.buildup) {
      const dose = a.buildup[id as StatusId];
      if (w.tick - dose.at > LINGERS && (dose.amount -= DT) <= 0) delete a.buildup[id as StatusId];
    }
    if (a.status.size) for (const [id, s] of a.status) {
      const { dps, element } = STATUS[id];
      if (dps && w.tick >= s.nextAt) {
        s.nextAt += DOT_EVERY;
        strike(w, s.by, a, (dps * s.stacks) / 2, { proc: 0, element, action: s.action, source: s.source, cause: s.cause });
      }
      if (w.tick >= s.until) clearStatus(w, a, id);
    }
  }
}
