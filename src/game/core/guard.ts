// Shields wear out. Enough of the player's shots into one knock it aside, and
// whoever holds it back a step: for a moment they are open from the front.
import { TUNING, ticks } from './tuning';
import type { Actor } from './types';
import { copy, type Vec } from './vec';
import { out, type World } from './world';

export interface Guard { worn: number; struckAt: number; /** The shield is down until this tick. */ downUntil: number }
export const newGuard = (): Guard => ({ worn: 0, struckAt: 0, downUntil: 0 });
export const guardDown = (w: Pick<World, 'tick'>, a: Actor): boolean => w.tick < a.guard.downUntil;

/** A shot worth `amount` was stopped by the shield of `a`, coming from `from`. */
export function strain(w: World, a: Actor, amount: number, from: Vec): void {
  const g = a.guard, { hold, rests, down } = TUNING.guard, big = a.titan !== null;
  if (a.boss || a.holder.isPlayer || guardDown(w, a)) return;
  if (w.tick - g.struckAt > ticks(rests)) g.worn = 0;
  g.struckAt = w.tick;
  g.worn += amount;
  if (g.worn < (big ? hold.titan : hold.soldier)) return;
  g.worn = 0;
  g.downUntil = w.tick + ticks(big ? down.titan : down.soldier);
  const x = a.pos.x - from.x, z = a.pos.z - from.z, l = Math.hypot(x, z) || 1, back = big ? 9 : 10;
  a.vel.x = (x / l) * back; a.vel.z = (z / l) * back;
  // Never the last bit: that takes a shot that lands.
  if (big) a.stagger = Math.min(a.maxHp * TUNING.staggerShare * 0.95, a.stagger + a.maxHp * TUNING.staggerShare * TUNING.guard.stuns);
  else { a.vel.y = 2.5; a.grounded = false; }
  out(w, { t: 'guardBroken', who: a.id, at: copy(a.pos), titan: big });
}
