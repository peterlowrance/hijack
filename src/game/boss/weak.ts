// Weak points: what wears them down, what happens when one breaks, and when it comes back.
import { glue, per } from '../core/define';
import { own } from '../core/triggers';
import { ticks } from '../core/tuning';
import type { Actor, HitVolume, Owned } from '../core/types';
import { add, dist, dot, scale, sub, turn, type Vec } from '../core/vec';
import { out, type World } from '../core/world';
import type { WeakPoint } from './rig';

/** How long a broken part stays out of the fight. */
export const BROKEN_SECONDS = 10;
/** Each time a part comes back it takes this much more to break. */
const TOUGHER = 1.3;
/** Stomps, ults and crashes this close to a fortress leg count against it, though they aim at nothing. */
const LEG_REACH = 9;
const BLASTS: ReadonlySet<string | null> = new Set(['stomp', 'ult', 'eject']);

/**
 * Worn by every boss like an upgrade. Not a card. It feels each blow the moment
 * it settles. It also holds the boss's arms back: they are built to tear titans
 * apart in your hands, and would kill someone on foot in one hit.
 */
const NERVES = {
  ...glue({
    name: 'Nerves', text: 'Its weapons do {person%} damage to people and {titan%} to titans, its legs {legs%} and its ult {ult%} to people.',
    values: { person: per(0.28), titan: per(0.8), legs: per(0.6), ult: per(0.45) },
    change: {
      hit(c, hit) {
        const person = hit.target.size === 'pilot';
        if (hit.action === 'titan') hit.mul *= person ? c.v.person : c.v.titan;
        else if (person && hit.action === 'ult') hit.mul *= c.v.ult;
        else if (person && hit.action === 'move') hit.mul *= c.v.legs;
      },
    },
    on: {
      hurt(c, ev) {
        if (!c.body.boss) return;
        const point = ev.weak ? nearest(c.body, ev.at) : BLASTS.has(ev.action) ? nearest(c.body, ev.from.body.pos, 'leg', LEG_REACH) : null;
        if (point) point.hp -= ev.dealt;
      },
    },
  }),
  id: 'boss.nerves',
};
export const nerves = (): Owned => own(NERVES);

export const isUp = (p: WeakPoint): boolean => p.open && p.brokenUntil === 0;
export const worldOf = (a: Actor, at: Vec): Vec => add(a.pos, turn(at, a.yaw));
export const centreOf = (a: Actor, v: HitVolume): Vec => worldOf(a, scale(add(v.a, v.b), 0.5));

/** The point on a volume's core line nearest to a point in the world. */
function closest(a: Actor, v: HitVolume, at: Vec): Vec {
  const from = worldOf(a, v.a), core = sub(worldOf(a, v.b), from), l = dot(core, core);
  return add(from, core, l ? Math.min(1, Math.max(0, dot(sub(at, from), core) / l)) : 0);
}
/** Metres from a point to the outside of a volume. */
export const gapOf = (a: Actor, v: HitVolume, at: Vec): number => Math.max(0, dist(at, closest(a, v, at)) - v.r);

function nearest(a: Actor, at: Vec, kind?: WeakPoint['kind'], within = Infinity): WeakPoint | null {
  let best: WeakPoint | null = null, near = within;
  for (const p of a.boss.weak) {
    if (!isUp(p) || (kind && p.kind !== kind)) continue;
    for (const v of p.at) {
      // A blast on the ground is measured flat: a knee is seven metres up.
      const on = closest(a, v, at), gap = kind ? Math.hypot(at.x - on.x, at.z - on.z) : dist(at, on) - v.r;
      if (gap < near) { near = gap; best = p; }
    }
  }
  return best;
}

/** Give the body its targets: armour as it is, plus whatever glows right now. */
export function dress(a: Actor): void {
  const { armour, weak } = a.boss;
  a.volumes = [...armour, ...weak.flatMap((p) => (p.open ? p.at.map((v) => ({ ...v, weak: isUp(p) })) : []))];
}

const NOTHING: readonly WeakPoint[] = [];
const tellOf = (w: World, a: Actor, p: WeakPoint, stage: 'broken' | 'back', seconds: number): void =>
  out(w, { t: 'bossPart', boss: a.id, part: p.part, kind: p.kind, stage, at: centreOf(a, p.at[0]), seconds });

/** Break what has taken enough, mend what has rested enough. Returns what broke this tick: one blast can break several. */
export function stepWeak(w: World, a: Actor): readonly WeakPoint[] {
  const rig = a.boss;
  let broke = NOTHING, changed = false;
  for (const p of rig.weak) {
    if (p.brokenUntil && w.tick >= p.brokenUntil) {
      p.maxHp *= TOUGHER; p.hp = p.maxHp; p.brokenUntil = 0;
      tellOf(w, a, p, 'back', 0);
      changed = true;
    } else if (isUp(p) && p.hp <= 0) {
      p.hp = 0;
      p.brokenUntil = p.kind === 'part' ? w.tick + ticks(BROKEN_SECONDS) : Infinity;
      tellOf(w, a, p, 'broken', p.kind === 'part' ? BROKEN_SECONDS : Infinity);
      broke = [...broke, p]; changed = true;
    }
  }
  if (!changed) return broke;
  dress(a);
  // A broken core or pair of legs really is gone, whatever its file does. A broken arm stays
  // bolted on, so the others keep their place in `intent.arms`; the brain just does not fire it.
  a.fitted = rig.parts.filter((p) => p.slot === 'arm' || !broken(a, p.id)).map((p) => p.up);
  return broke;
}
/** Somebody tore it off: it never works again, and there is nothing left there to hit. It stays in `parts`, so the wreck still has it. */
export function tearOff(a: Actor, p: WeakPoint): void {
  p.brokenUntil = Infinity; p.open = false;
  dress(a);
}
/** Something it had lost for good works again. */
export function mend(w: World, a: Actor, p: WeakPoint, hp: number): void {
  p.brokenUntil = 0; p.hp = hp;
  tellOf(w, a, p, 'back', 0);
}
export const broken = (a: Actor, part: string): boolean => a.boss.weak.some((p) => p.part === part && p.brokenUntil > 0);
