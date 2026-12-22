import { TICK_RATE } from './tuning';
import type { Actor } from './types';
import { out, type World } from './world';

/**
 * Brings an enemy titan to its knees until this tick. The one state in which it can
 * be stolen: a full stun bar, being frozen and having no hull left all end up here.
 */
export function stun(w: World, t: Actor, until: number): void {
  if (t.size !== 'titan' || t.holder.isPlayer || until <= t.kneelUntil) return;
  const down = w.tick < t.kneelUntil;
  t.kneelUntil = until;
  t.stagger = 0;
  if (!down) out(w, { t: 'kneel', titan: t.id, seconds: (until - w.tick) / TICK_RATE });
}
