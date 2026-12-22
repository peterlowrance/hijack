// How upgrades hear about things, and the rule that stops them looping.
import { Find } from './find';
import { DT, LIMITS } from './tuning';
import type { Actor, Cause, Ctx, Facts, Holder, Look, Owned, Plans, Scale, UpgradeDef } from './types';
import type { Verbs } from './verbs';
import type { World } from './world';

export const valueAt = (s: Scale, level: number): number => {
  const n = s.base + s.per * (level - 1);
  return s.per >= 0 ? Math.min(n, s.cap) : Math.max(n, s.cap);
};

function setLevel(up: Owned, level: number): void {
  up.level = level;
  up.v = Object.fromEntries(Object.entries(up.def.values).map(([k, s]) => [k, valueAt(s as Scale, level)]));
  up.mods = up.def.stats?.(up.v) ?? {};
}
/** A live copy of an upgrade, for a holder's build or bolted to a body. */
export function own(def: UpgradeDef, level = 1): Owned {
  const up: Owned = { def, level, v: {}, mods: {}, state: def.state?.() ?? null };
  setLevel(up, level);
  return up;
}
/** Add an upgrade. A repeat levels up the one already there, so anything it has in flight still counts as itself. */
export function give(h: Holder, def: UpgradeDef, levels = 1): Owned {
  const had = h.owned.find((o) => o.def === def);
  if (!had) {
    const up = own(def, levels);
    h.owned.push(up);
    return up;
  }
  setLevel(had, had.level + levels);
  return had;
}
/** Forget private memory, timed buffs and the chain a landing ended. Called at the start of every arena. */
export function resetBuild(h: Holder): void {
  h.buffs = [];
  h.lostChain = 0;
  for (const up of h.owned) up.state = up.def.state?.() ?? null;
}

/** Everything in force right now: the build, plus whatever is bolted to the current body. */
export const active = (h: Holder): readonly Owned[] => (h.body.fitted.length ? [...h.owned, ...h.body.fitted] : h.owned);

// ---------- loop protection ----------

export function causedBy(cause: Cause, up: Owned): boolean {
  for (let c = cause; c; c = c.parent) if (c.up === up) return true;
  return false;
}
export const extend = (cause: Cause, up: Owned): Cause => ({ up, parent: cause, depth: (cause?.depth ?? 0) + 1 });
/** An upgrade acting by itself, not answering anything: a boss arm you fire, legs you walk on. */
export const direct = (up: Owned): Cause => ({ up, parent: null, depth: 0 });
/** An upgrade never answers something it helped to cause, however indirectly or long ago. */
export const mayAnswer = (up: Owned, cause: Cause): boolean => !causedBy(cause, up) && (cause?.depth ?? 0) < LIMITS.depth;

// ---------- the two ways an upgrade is asked ----------

/** One upgrade's view of the moment. Made for every handler that runs, so it is kept cheap. */
class Moment implements Ctx<any, any> {
  readonly v: any; readonly state: any; readonly level: number;
  readonly body: Actor; readonly do: Verbs;
  constructor(private readonly w: World, readonly me: Holder, up: Owned, act: Verbs = null) {
    this.v = up.v; this.state = up.state; this.level = up.level; this.body = me.body; this.do = act;
  }
  get find(): Find { return new Find(this.w, this.me); }
  /** Read afresh each time, so it is right in a handler's timers and zones too. */
  get now(): number { return this.w.tick * DT; }
  random(): number { return this.w.rng.combat.next(); }
}
/** For a handler that may only look. */
export const look = (w: World, me: Holder, up: Owned): Look<any, any> => new Moment(w, me, up);
/** For one that may act. */
export const ctx = (w: World, me: Holder, up: Owned, act: Verbs): Ctx<any, any> => new Moment(w, me, up, act);
/** How full an upgrade's bar is, 0 to 1, or null when it has none. For the HUD. */
export const meterOf = (w: World, me: Holder, up: Owned): number | null =>
  up.def.meter ? Math.min(1, Math.max(0, up.def.meter(look(w, me, up)))) : null;

/** Something happened. Queued, so a handler always finishes before its consequences begin. */
export function tell<K extends keyof Facts>(w: World, me: Holder, name: K, ev: Facts[K], cause: Cause = null): void {
  // Too much is going on already to answer this, so do not even queue it.
  if (cause && w.answers >= LIMITS.answers) { w.muted++; return; }
  // Decide who hears it now: by the time it is settled the holder may have left this body.
  const ups = active(me).filter((up) => up.def.on?.[name] && mayAnswer(up, cause));
  if (ups.length) w.queue.push({ k: 'fact', me, ups, name, ev, cause });
}

/** Something is about to happen. Every upgrade may edit the numbers. */
export function plan<K extends keyof Plans>(w: World, me: Holder, name: K, p: Plans[K], cause: Cause = null): Plans[K] {
  for (const up of active(me)) {
    const edit = up.def.change?.[name];
    if (edit && mayAnswer(up, cause)) edit(look(w, me, up), p);
  }
  return p;
}
