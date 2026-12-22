// How upgrades hear about things, and the rule that stops them looping.
import { Find } from './find';
import { LIMITS } from './tuning';
import type { Cause, Facts, Holder, Look, Owned, Plans, Scale, UpgradeDef } from './types';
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

export const look = (w: World, me: Holder, up: Owned): Look<any, any> =>
  ({ v: up.v, state: up.state, level: up.level, me, body: me.body, find: new Find(w, me) });

/** Something happened. Queued, so a handler always finishes before its consequences begin. */
export function tell<K extends keyof Facts>(w: World, me: Holder, name: K, ev: Facts[K], cause: Cause = null): void {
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
