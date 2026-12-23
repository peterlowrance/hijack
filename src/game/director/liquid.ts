// Water or acid that rises or falls once. Pure sums, so that the rules, the paths, the bots and the picture agree.
import type { LiquidDef } from '../core/types';
import type { Vec } from '../core/vec';
import type { World } from '../core/world';

/** Moves from its first height to its last between two ticks. Both are null until the change begins, and until then it is not there. */
export interface Liquid { readonly def: LiquidDef; from: number | null; until: number | null }

/** Feet this far under the surface are in it. */
const DEEP = 0.1;

/** Height of the surface on a tick, which may lie between two. */
export function levelOf({ def, from, until }: Liquid, tick: number): number {
  const t = Math.min(1, Math.max(0, (tick - from) / Math.max(1, until - from)));
  return def.from + (def.to - def.from) * t * t * (3 - 2 * t);
}
export const covers = ({ area }: LiquidDef, x: number, z: number): boolean => !area || (Math.abs(x - area.x) < area.w / 2 && Math.abs(z - area.z) < area.d / 2);

/** What somebody with their feet here is standing in right now. */
export function wadingIn(w: World, { x, y, z }: Vec): LiquidDef['look'] | null {
  const l = w.fight?.change?.liquid;
  return l && l.from !== null && w.tick >= l.from && covers(l.def, x, z) && y < levelOf(l, w.tick) - DEEP ? l.def.look : null;
}
/** The same for where it will be once it has stopped, so that everybody is on the way out in time. */
export function floods(w: World, { x, y, z }: Vec, look?: LiquidDef['look']): boolean {
  const l = w.fight?.change?.liquid;
  return !!l && l.from !== null && (!look || l.def.look === look) && covers(l.def, x, z) && y < l.def.to - DEEP;
}
