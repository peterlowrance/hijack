// Blows are queued during the tick and settled together at the end of it, so
// results never depend on who was updated first. Nothing else may lower hp.
import { endWork } from './effects';
import { stat } from './stats';
import { stun } from './stun';
import { ctx, extend, plan, tell } from './triggers';
import { LIMITS, ticks, TUNING } from './tuning';
import type { Actor, BlowOptions, Facts, Holder, Settled } from './types';
import { add, copy, vec, type Vec } from './vec';
import { Verbs } from './verbs';
import { out, type Queued, type World } from './world';

/** Hurt something. It lands when this tick is settled. */
export function strike(w: World, from: Holder, target: Actor, amount: number, o: BlowOptions = {}): void {
  w.queue.push({ k: 'blow', from, target, amount, o });
}

/**
 * Settle every blow and fact, first come first served, including the ones they
 * set off. Every blow lands. In an overloaded tick, effects of effects stop
 * being answered, which is what ends it; what you did yourself always is.
 */
export function settle(w: World): void {
  for (let n = 0; n < w.queue.length; n++) {
    const q = w.queue[n];
    if (q.k === 'blow') land(w, q);
    else if (q.cause && w.answers >= LIMITS.answers) w.muted++;
    else { w.answers += q.ups.length; answer(w, q); }
  }
  w.answers = 0;
  w.peak = Math.max(w.peak, w.queue.length);
  w.queue.length = 0;
}

function answer(w: World, q: Extract<Queued, { k: 'fact' }>): void {
  for (const up of q.ups) {
    const run = up.def.on[q.name] as (c: unknown, ev: Facts[keyof Facts]) => void;
    const act = new Verbs(w, q.me, { cause: extend(q.cause, up), action: up.def.action ?? q.ev.action ?? null, element: up.def.elements[0] ?? null, source: up.def.id });
    run(ctx(w, q.me, up, act), q.ev);
  }
}

function land(w: World, { from, target: t, amount, o }: Extract<Queued, { k: 'blow' }>): void {
  if (!t.alive || t.seat || t.team === from.team || w.tick < t.safeUntil) return;
  const cause = o.cause ?? null, action = o.action ?? null, element = o.element ?? null, weak = o.weak ?? false, at = o.at ?? copy(t.pos);
  const p = plan(w, from, 'hit', { target: t, action, weak, base: amount, add: 0, mul: 1 }, cause);
  let dealt = o.exact ? amount : (p.base + p.add) * p.mul * (1 + TUNING.chainBonus * from.chain) * (weak ? TUNING.weakPoint : 1) * stat(t.holder, 'taken');
  if (t.size === 'titan') dealt /= stat(t.holder, 'titan.armour');
  if (t.titan?.braced) dealt *= TUNING.braced;
  if (t.kind === 'pilot') dealt *= stat(t.holder, 'pilot.taken');
  if (w.sprint && t.kind === 'pilot') dealt = Math.max(0, Math.min(dealt, t.hp - TUNING.leaves));
  const softened = t.size === 'infantry' && t.kind !== 'swarm' && from.isPlayer && from.body.kind === 'pilot' && (action === 'gun' || action === 'move');
  if (softened && spared(w, t, o)) dealt = Math.min(dealt, Math.max(0, t.hp - 1));

  const blow: Settled = {
    target: t, base: amount, dealt, at, action, element, weak, proc: o.proc ?? 1, spread: o.spread ?? 1, lastInMag: o.lastInMag ?? false,
    how: o.how ?? (action === 'stomp' ? 'stomp' : 'shot'), source: o.source ?? null, from, cause,
  };
  t.hp -= soften(w, blow);
  t.lastBlow = blow;
  if (dealt > 0) t.hurtAt = w.tick;
  if (o.push) t.vel = add(t.vel, o.push, 1 / t.mass);
  out(w, { t: 'hit', target: t.id, at, amount: dealt, weak, dot: blow.proc === 0, action, by: from.body.id, source: blow.source, element });
  if (blow.proc > 0) tell(w, from, 'hit', blow, cause);
  tell(w, from, 'damaged', blow, cause);
  tell(w, t.holder, 'hurt', blow);

  if (t.hp > 0) {
    if ((softened || blow.source === 'punch') && t.kind !== 'swarm' && w.tick >= t.dazedUntil && t.hp <= t.maxHp * TUNING.dazedShare) {
      t.dazedUntil = w.tick + ticks(TUNING.dazedSeconds);
      out(w, { t: 'dazed', who: t.id, seconds: TUNING.dazedSeconds });
    }
    return;
  }
  t.hp = 0;
  if (t.size !== 'titan') kill(w, blow);
  else if (t.doomAt !== null) hurry(w, blow);
  else if (t.doomAt === null) {
    const seconds = TUNING.doomSeconds * stat(t.holder, 'titan.doomTime');
    t.doomAt = w.tick + ticks(seconds);
    out(w, { t: 'doomed', titan: t.id, seconds });
    stun(w, t, t.doomAt);
  }
}

/** What the player does to an enemy titan that is about to blow up brings that forward. Not what burns by itself, and not while they are on its hatch. */
function hurry(w: World, { target: t, from, dealt, proc }: Settled): void {
  const { mode } = w.player;
  if (!from.isPlayer || proc === 0 || t.holder.isPlayer || ('titan' in mode && mode.titan === t)) return;
  const sooner = Math.round((ticks(TUNING.doomSeconds) * dealt) / (t.maxHp * TUNING.doomShare));
  t.doomAt = t.kneelUntil = Math.max(w.tick + 1, t.doomAt - sooner);
}

/** The rest of a burst, or a fire, must not take a glory kill away the moment it is offered. A big enough single blow still kills outright. */
function spared(w: World, t: Actor, o: BlowOptions): boolean {
  const since = w.tick - (t.dazedUntil - ticks(TUNING.dazedSeconds));
  return w.tick < t.dazedUntil && o.how !== 'fall' && since > 0 && since <= ticks(o.proc === 0 ? TUNING.dazedBurn : TUNING.dazedGrace);
}

/**
 * What a pilot does on foot mostly pushes an enemy titan towards kneeling, so it
 * does not wreck the prize. In a titan, the same moves hit the hull in full and
 * push it just as far, so the next one can be made ready from this one's seat.
 * Returns what is left for the hull.
 */
function soften(w: World, b: Settled): number {
  const t = b.target, onFoot = b.action === 'gun' || (b.action === 'move' && b.from.body.kind === 'pilot');
  if (t.size !== 'titan' || !b.from.isPlayer) return b.dealt;
  if (w.tick >= t.kneelUntil) {
    t.stagger += b.action === 'ult' ? t.maxHp : b.dealt * stat(b.from, 'stun.power');
    if (t.stagger >= t.maxHp * TUNING.staggerShare) stun(w, t, w.tick + ticks(stat(b.from, 'stun.seconds', TUNING.kneelSeconds)));
  }
  return onFoot ? b.dealt * TUNING.pilotVsHull : b.dealt;
}

function kill(w: World, blow: Settled): void {
  const { target: t, from, cause } = blow;
  if (!t.alive) return;
  t.alive = false;
  const had = [...t.status.keys()], frozen = t.status.has('frozen'), { action, how, source, element } = blow;
  out(w, { t: 'died', target: t.id, kind: t.kind, def: t.def, at: copy(t.pos), vel: copy(t.vel), frozen, action, how, by: from.body.id, source, element });
  if (t.boss) endWork(w, t.holder);                  // a wreck does not finish its attack
  if (t.team === from.team) return;                  // blowing up your own titan is not a kill
  tell(w, from, 'kill', { ...blow, had }, cause);
  if (frozen) tell(w, from, 'shatter', { target: t, at: copy(t.pos) }, cause);
}

/**
 * A moment of an engineer's beam on a titan: hull back, and a stun that wears off twice as fast. Not on one whose
 * hatch is already coming off, and never on the player's.
 */
export function repair(w: World, by: Actor, t: Actor, hull: number, seconds: number): void {
  const m = w.player.mode;
  if (!t.alive || t.team !== by.team || t.doomAt !== null || (m.k === 'latched' && m.titan === t)) return;
  t.hp = Math.min(t.maxHp, t.hp + hull);
  if (t.kneelUntil > w.tick) t.kneelUntil -= ticks(seconds);
}

/** Heals a person. Nothing the player has repairs a titan; inside one, this heals the pilot. */
export function heal(w: World, h: Holder, amount: number, source: string | null = null): void {
  const who = h.isPlayer ? w.player.pilot : h.body;
  if (!who.alive || who.titan) return;
  const got = Math.min(amount, who.maxHp - who.hp);
  if (got <= 0) return;
  who.hp += got;
  out(w, { t: 'heal', amount: got, by: who.id, source, element: null });
}

/** The titan is gone, whatever its hull. Used by ults and by climbing out. */
export function destroy(w: World, t: Actor, by: Holder): void {
  kill(w, t.lastBlow?.from === by ? t.lastBlow : {
    target: t, base: 0, dealt: 0, at: copy(t.pos), action: null, element: null, proc: 0, spread: 1, weak: false, lastInMag: false, how: 'blast', source: null, from: by, cause: null,
  });
}

/** Titans whose time is up go off, credited to whoever broke them. One winding up its ult gets to fire it first. */
export function stepDoomed(w: World): void {
  for (const a of w.actors) if (a.alive && a.doomAt !== null && a.ultAt === null && w.tick >= a.doomAt) kill(w, a.lastBlow);
}

/** Damage scenery. Boxes without hp never break. */
export function hurtSolid(w: World, id: number, amount: number, push: Vec = vec()): void {
  const s = w.solids.solids[id];
  if (!s.alive || s.hp === undefined || (s.hp -= amount) > 0) return;
  w.solids.remove(id);
  out(w, { t: 'propBroken', solid: id, at: copy(s.c), push });
}
