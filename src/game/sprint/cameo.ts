// The boss shows itself on the way: the real body with this run's parts on it, but its own brain is not at home.
// It counts as a friend and has nothing that could be hit, so no shot, hook or shove ever finds it.
import { setAct } from '../boss/brain';
import { equip } from '../boss/wake';
import { Content } from '../core/registry';
import { own } from '../core/triggers';
import { TICK_RATE, ticks } from '../core/tuning';
import type { Actor, CameoDef, PartDef } from '../core/types';
import { Verbs } from '../core/verbs';
import { copy, set, sub, yawOf } from '../core/vec';
import type { BossId } from '../core/vocab';
import { out, spawn, type World } from '../core/world';
import type { Cameo, Sprint } from './state';

export const CAMEO = {
  /** Seconds from the circle until its fists come down, how wide that is, what it costs, and how long before the next. */
  warn: 1.2, radius: 4.5, hurts: 10, rest: 2.6,
  /** Seconds it leaves a newcomer alone. */
  grace: 3.4,
  /** It lets go of you, and is under water again. */
  lingers: 0.9, sinks: 1.4,
} as const;
/** The moments the blow lands in 'pound' and in 'swing', as shares of the whole act. */
const LANDS = 0.6, SWING = 0.75;
/** Radians a second it turns to keep its eyes on you. */
const TURNS = 2.4;

export function newCameo(w: World, def: CameoDef, id: BossId, parts: readonly string[]): Cameo {
  const { hp } = Content.bosses.get(id);
  const a = spawn(w, { kind: 'boss', def: id, team: 'player', at: def.from, hp, volumes: [], yaw: def.yaw, fitted: parts.map((p) => own(Content.upgrades.get(p) as PartDef)) });
  equip(w, a);
  a.safeUntil = Infinity;
  a.titan.legYaw = a.titan.torsoYaw = a.intent.yaw = def.yaw;
  return { def, who: a.id, line: { to: copy(def.from), speed: 0, stopAt: Infinity, until: 0 }, from: null, until: null, over: false, slam: copy(def.to), slamAt: null, readyAt: Infinity, swung: false };
}

/** `sting` takes health from the player, but never the last of it. */
export function stepCameo(w: World, s: Sprint, c: Cameo, sting: (amount: number) => void): void {
  const a = w.actors.find((x) => x.id === c.who), { def } = c;
  if (!a) return;
  a.vel.x = a.vel.y = a.vel.z = 0;
  a.grounded = true;
  // Whoever moves titans leaves a body on a line alone.
  c.line.until = w.tick + 1;
  a.tow = c.line;
  if (c.over || (c.from === null && s.reached < def.on)) return;
  if (c.from === null) { c.from = w.tick + ticks(def.wait); c.readyAt = c.from + ticks(CAMEO.grace); }
  if (w.tick < c.from) return;
  if (w.tick === c.from) {
    // Up it comes, and both fists go into the edge of the deck.
    c.slam.x = def.edge - 2.5; c.slam.y = 0; c.slam.z = def.to.z;
    strike(w, a, c, def.rises + 0.6);
    out(w, { t: 'cameo', who: a.id, stage: 'enters', at: copy(def.to) });
  }
  if (c.until === null && s.reached >= def.past) c.until = w.tick + ticks(CAMEO.lingers);
  watch(a, w);
  fight(w, s, a, c, sting);

  const up = Math.min(1, (w.tick - c.from) / ticks(def.rises)), down = c.until === null ? 0 : Math.max(0, (w.tick - c.until) / ticks(CAMEO.sinks));
  if (w.tick === c.until) out(w, { t: 'cameo', who: a.id, stage: 'leaves', at: copy(def.to) });
  const k = Math.max(0, 1 - (1 - up) ** 2 - down * down);
  a.pos.x = def.from.x + (def.to.x - def.from.x) * k;
  a.pos.y = def.from.y + (def.to.y - def.from.y) * k;
  a.pos.z = def.from.z + (def.to.z - def.from.z) * k;
  if (down < 1) return;
  c.over = true;
  set(a.pos, def.from);
}

function watch(a: Actor, w: World): void {
  const want = yawOf(sub(w.player.pilot.pos, a.pos)), off = Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)), most = TURNS / TICK_RATE;
  a.yaw += Math.max(-most, Math.min(most, off));
  a.titan.legYaw = a.titan.torsoYaw = a.intent.yaw = a.yaw;
}

function strike(w: World, a: Actor, c: Cameo, seconds: number): void {
  c.slamAt = w.tick + ticks(seconds);
  setAct(w, a, 'pound', seconds / LANDS);
}

function fight(w: World, s: Sprint, a: Actor, c: Cameo, sting: (amount: number) => void): void {
  const { def, slam } = c, { pilot, mode } = w.player, { pos } = pilot, short = def.edge - pos.x;
  if (w.tick === c.slamAt) {
    c.slamAt = null;
    out(w, { t: 'cameo', who: a.id, stage: 'slams', at: copy(slam) });
    if (pilot.alive && pilot.grounded && Math.hypot(pos.x - slam.x, pos.z - slam.z) < CAMEO.radius) sting(CAMEO.hurts);
  }
  if (c.until !== null || !pilot.alive) return;
  if (pilot.grounded) c.swung = false;
  // Past its chest on the line: it swings, and it is always just too late.
  if (!c.swung && !pilot.grounded && (short < 0 || (mode.k === 'hooked' && short < def.reach))) {
    c.swung = true; c.slamAt = null;
    setAct(w, a, 'swing', SWING);
    out(w, { t: 'cameo', who: a.id, stage: 'swings', at: copy(a.pos) });
    return;
  }
  if (c.slamAt !== null || w.tick < c.readyAt || !pilot.grounded || short < 0 || short > def.reach) return;
  c.readyAt = w.tick + ticks(CAMEO.warn + CAMEO.rest);
  slam.x = Math.min(pos.x, def.edge - 1.5); slam.y = pos.y; slam.z = pos.z;
  strike(w, a, c, CAMEO.warn);
  new Verbs(w, s.hazards.nature, { cause: null, action: null, element: null, source: 'cameo' }).mark(slam, CAMEO.radius, CAMEO.warn);
  out(w, { t: 'cameo', who: a.id, stage: 'aims', at: copy(slam) });
}
