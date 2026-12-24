// The password on an elite titan's hatch: four or five arrows, typed while it
// fights to throw you off. Ordinary titans have none. A loose part of a boss
// comes off with the same kind of code, see tear.ts. How it struggles is up to
// whoever draws it: everything there is to know is in `Lock`.
import type { Actor, UpgradeDef } from '../core/types';
import { glue, per } from '../core/define';
import { own } from '../core/triggers';
import { out, type World } from '../core/world';
import type { CodeKey, InputFrame } from '../input';
import { PILOT as P } from './tuning';

/** One try at a password. It is the same on every try at the same titan. */
export interface Lock {
  readonly code: string;
  typed: number;
  /** The clock runs from here to there, whatever is typed. Before `from` there is only something to read. */
  readonly from: number; readonly until: number;
  lockedUntil: number;
  /** Ticks of the last right key and of the last wrong one, or -Infinity. */
  hitAt: number; missedAt: number;
  /** Tick the whole password was in, or null. From then on it is a hatch like any other. */
  openAt: number | null;
}

const KEYS: readonly CodeKey[] = ['W', 'A', 'S', 'D'];
/** Made up the first time somebody asks. */
export function passwordOf(w: World, t: Actor): string {
  const rig = t.titan;
  if (rig.password !== null) return rig.password;
  return (rig.password = newCode(w, (w.fight?.spec.stage ?? 0) >= P.lockLongFrom ? 5 : 4));
}
/** Never the same arrow three times running: nobody can count those in a hurry. */
export function newCode(w: World, long: number): string {
  let code = '';
  while (code.length < long) {
    const last = code.at(-1), free = last && code.at(-2) === last ? KEYS.filter((k) => k !== last) : KEYS;
    code += w.rng.password.pick(free);
  }
  return code;
}

export function newLock(w: World, code: string, time: number): Lock {
  const from = w.tick + P.lockReads;
  return { code, typed: 0, from, until: from + time, lockedUntil: 0, hitAt: -Infinity, missedAt: -Infinity, openAt: null };
}
export function startLock(w: World, t: Actor): Lock {
  const lock = newLock(w, passwordOf(w, t), P.lockTicks);
  out(w, { t: 'password', titan: t.id, stage: 'asks', typed: 0, key: null });
  return lock;
}

/** Share of the time that is left, 1 to 0. `ahead` is how far past the last tick the picture is. */
export const timeLeft = (l: Readonly<Lock>, tick: number, ahead = 0): number => Math.min(1, Math.max(0, (l.until - tick - ahead) / (l.until - l.from)));

/**
 * One tick of typing at any code. After a wrong key the keyboard is dead for a moment, and what was right so far is lost
 * unless it `keeps`. That kind also takes a right key before the clock runs: somebody was quick.
 */
export function typeKeys(w: World, f: InputFrame, l: Lock, keeps: boolean, say: (stage: 'key' | 'wrong' | 'open' | 'late', key: CodeKey | null) => void): 'typing' | 'open' | 'late' {
  const now = w.tick;
  for (const key of f.keys) {
    if (now < l.lockedUntil) break;
    // A key still on its way down from the grapple is no guess.
    if (now < l.from && !(keeps && key === l.code[l.typed])) continue;
    if (key !== l.code[l.typed]) {
      if (!keeps) l.typed = 0;
      l.missedAt = now; l.lockedUntil = now + P.codeLock;
      say('wrong', key);
      break;
    }
    l.typed++; l.hitAt = now;
    const done = l.typed === l.code.length;
    say(done ? 'open' : 'key', key);
    if (done) { l.openAt = now; return 'open'; }
  }
  if (now < l.until) return 'typing';
  say('late', null);
  return 'late';
}

/** The same on an elite's hatch. While it lasts nothing can happen to either of you, and the titan stays down for exactly as long as you type. */
export function typeLock(w: World, f: InputFrame, t: Actor, l: Lock): 'typing' | 'open' | 'late' {
  const { pilot } = w.player, hold = w.tick + 2;
  pilot.safeUntil = Math.max(pilot.safeUntil, hold);
  t.safeUntil = Math.max(t.safeUntil, hold);
  t.kneelUntil = Math.max(t.kneelUntil, hold);
  if (t.doomAt !== null) t.doomAt = Math.max(t.doomAt, hold);
  return typeKeys(w, f, l, false, (stage, key) => out(w, { t: 'password', titan: t.id, stage, typed: l.typed, key }));
}

/** Worn like an upgrade by the titan itself, so it ends the moment you leave the seat. */
const UNLOCKED: UpgradeDef = Object.assign(glue({
  name: 'Unlocked', text: 'This titan does {more%} more damage.',
  values: { more: per(P.lockDamage) },
  change: { hit(c, hit) { hit.mul *= 1 + c.v.more; } },
}), { id: 'unlocked' });

/** What a right password is worth: its power at once, and harder hits until you leave it. */
export function reward(w: World, t: Actor): void {
  t.titan.powerReadyAt = Math.min(t.titan.powerReadyAt, w.tick);
  t.fitted.push(own(UNLOCKED));
}
