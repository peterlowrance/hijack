// What is open to a career, and what a run has just opened.
import { Content, unlocked } from '../core/registry';
import type { Unlock } from '../core/types';
import { BOOSTS } from './modes';
import { shuffles } from './rooms';
import type { Career } from './state';

/** Unlocked content. If a condition would leave nothing at all, everything is open: a run must always have a gun and a titan. */
export function open<T extends { unlock?: Unlock }>(defs: readonly T[], career: Career): T[] {
  const some = unlocked(defs, career);
  return some.length ? some : [...defs];
}

export interface Lockable { kind: 'route' | 'upgrade' | 'weapon' | 'titan' | 'boost'; id: string; name: string; text: string; how: string; open: boolean }

/** Everything that has to be earned, for the unlocks screen. */
export function lockables(career: Career): Lockable[] {
  const of = (kind: Lockable['kind'], defs: readonly { id: string; name: string; text?: string; unlock?: Unlock }[]): Lockable[] =>
    defs.filter((d) => d.unlock).map((d) => ({ kind, id: d.id, name: d.name, text: d.text ?? '', how: d.unlock.how, open: d.unlock.when(career) }));
  return [
    { kind: 'route', id: 'shuffle', name: 'New routes', text: 'The first three places now come in a different order every run.', how: 'Destroy the Icebreaker', open: shuffles(career) },
    ...of('titan', Content.titans.all), ...of('weapon', Content.weapons.all), ...of('upgrade', Content.upgrades.all),
    ...BOOSTS.map((b) => ({ kind: 'boost' as const, id: b.id, name: b.name, text: b.text, how: b.how, open: b.when(career) })),
  ];
}

export function newlyOpen(before: Career, after: Career): Lockable[] {
  const had = new Set(lockables(before).filter((l) => l.open).map((l) => l.kind + l.id));
  return lockables(after).filter((l) => l.open && !had.has(l.kind + l.id));
}
