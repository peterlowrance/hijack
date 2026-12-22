import { active } from './triggers';
import { STATUS } from './status';
import type { Holder, Mods } from './types';
import { STATS, type StatId } from './vocab';

/** One number after upgrades, buffs and the body's own statuses: (base + adds) x multipliers, kept inside its range. */
export function stat(h: Holder, id: StatId, base = 1): number {
  let sum = base, mul = 1;
  const take = (m: Mods | undefined, stacks = 1): void => {
    const s = m?.[id];
    if (!s) return;
    sum += (s.add ?? 0) * stacks;
    mul *= (s.mul ?? 1) ** stacks;
  };
  for (const up of active(h)) take(up.mods);
  for (const b of h.buffs) if (b.stat === id) { sum += b.add * b.stacks; mul *= b.mul ** b.stacks; }
  for (const [s, a] of h.body.status) take(STATUS[s].stats, a.stacks);
  return Math.min(STATS[id].max, Math.max(STATS[id].min, sum * mul));
}
