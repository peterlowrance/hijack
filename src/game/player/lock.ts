// The password on an elite titan's hatch: four or five arrows, typed while it
// fights to throw you off. Ordinary titans have none. How it struggles is up to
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
/** Made up the first time somebody asks. Never the same arrow three times running: nobody can count those in a hurry. */
export function passwordOf(w: World, t: Actor): string {
  const rig = t.titan;
  if (rig.password !== null) return rig.password;
  const long = (w.fight?.spec.stage ?? 0) >= P.lockLongFrom ? 5 : 4;
  let code = '';
  while (code.length < long) {
    const last = code.at(-1), free = last && code.at(-2) === last ? KEYS.filter((k) => k !== last) : KEYS;
    code += w.rng.password.pick(free);
  }
  return (rig.password = code);
}

export function startLock(w: World, t: Actor): Lock {
  const from = w.tick + P.lockReads;
  const lock: Lock = { code: passwordOf(w, t), typed: 0, from, until: from + P.lockTicks, lockedUntil: 0, hitAt: -Infinity, missedAt: -Infinity, openAt: null };
  out(w, { t: 'password', titan: t.id, stage: 'asks', typed: 0, key: null });
  return lock;
}

/** Share of the time that is left, 1 to 0. `ahead` is how far past the last tick the picture is. */
export const timeLeft = (l: Readonly<Lock>, tick: number, ahead = 0): number => Math.min(1, Math.max(0, (l.until - tick - ahead) / (l.until - l.from)));

/** One tick of typing. While it lasts nothing can happen to either of you, and the titan stays down for exactly as long as you type. */
export function typeLock(w: World, f: InputFrame, t: Actor, l: Lock): 'typing' | 'open' | 'late' {
  const { pilot } = w.player, now = w.tick, hold = now + 2;
  pilot.safeUntil = Math.max(pilot.safeUntil, hold);
  t.safeUntil = Math.max(t.safeUntil, hold);
  t.kneelUntil = Math.max(t.kneelUntil, hold);
  if (t.doomAt !== null) t.doomAt = Math.max(t.doomAt, hold);
  // A key still on its way down from the grapple is no guess.
  if (now >= l.from) for (const key of f.keys) {
    if (now < l.lockedUntil) break;
    if (key !== l.code[l.typed]) {
      l.typed = 0; l.missedAt = now; l.lockedUntil = now + P.codeLock;
      out(w, { t: 'password', titan: t.id, stage: 'wrong', typed: 0, key });
      break;
    }
    l.typed++; l.hitAt = now;
    const done = l.typed === l.code.length;
    out(w, { t: 'password', titan: t.id, stage: done ? 'open' : 'key', typed: l.typed, key });
    if (done) { l.openAt = now; return 'open'; }
  }
  if (now < l.until) return 'typing';
  out(w, { t: 'password', titan: t.id, stage: 'late', typed: l.typed, key: null });
  return 'late';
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
