// What the Distiller's parts share. In a folder of its own, so the registry does not take it for a part.
import { middle } from '../../../collision/capsule';
import type { Find } from '../../../core/find';
import type { Actor } from '../../../core/types';
import { dot, len, scale, sub, type Vec } from '../../../core/vec';
import type { Verbs } from '../../../core/verbs';

export const isMachine = (a: Actor): boolean => a.size === 'titan' || a.size === 'boss';
/** Acid, steam and roots are made for eating machines: titans and bosses take this many times the damage. */
const AGAINST_MACHINES = 3;

export function scald(act: Verbs, t: Actor, damage: number, o: { proc?: number; at?: Vec; push?: Vec } = {}): void {
  act.hit(t, isMachine(t) ? damage * AGAINST_MACHINES : damage, o);
}
/** A burst that hurts machines more. Returns who it struck. */
export function blast(act: Verbs, at: Vec, radius: number, damage: number, o: { proc?: number; push?: number; not?: Actor[] } = {}): Actor[] {
  const struck = act.burst(at, radius, damage, o);
  for (const t of struck) if (isMachine(t)) act.hit(t, damage * (AGAINST_MACHINES - 1), { proc: 0 });
  return struck;
}

/** Flames pile up on soldiers and machines. A person burns once at a time, or one puddle of fire would be the end of them. */
export function ignite(act: Verbs, find: Find, them: readonly Actor[], times = 1): void {
  for (const t of them) for (let i = 0; i < times; i++) if (t.size !== 'pilot' || !find.has(t, 'burning')) act.apply(t, 'burning');
}

/** Those with their feet in it. A jump or a wall-run keeps you out of a pool; drones never touch one. */
export const wading = (them: readonly Actor[], at: Vec): Actor[] => them.filter((t) => t.pos.y - at.y < 1);

/** Metres to whatever is under the crosshair, enemy or wall, up to `most`. */
export function sighted(find: Find, from: Vec, aim: Vec, most: number): number {
  let near = find.reach(from, aim, most);
  for (const t of find.near(from, near)) {
    const to = sub(middle(t), from), along = dot(to, aim);
    if (along > 0 && along < near && len(sub(to, scale(aim, along))) < t.radius + 0.8) near = along;
  }
  return near;
}
