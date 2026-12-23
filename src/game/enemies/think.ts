// Runs every brain, and the things that happen to all of them whatever their
// brain wanted: flinching, being thrown, panicking at a titan, freezing.
import { newWeapon } from '../core/firing';
import { Content } from '../core/registry';
import type { Actor, EnemyDef, HitVolume } from '../core/types';
import { set } from '../core/vec';
import type { World } from '../core/world';
import { hordeOf, type Horde } from './horde';
import { light, Mind, show } from './mind';

/** How close the player's titan may come before each of them runs, in metres. Climbers and drones never do, and a jetpack has its own way out. */
const NERVE: Record<string, number> = { grunt: 13, shield: 8, rocket: 7, sniper: 10, engineer: 9, harpooner: 7 };
/** A stomp frightens people this much further away. */
const STOMP_FRIGHT = 7;
/** Seconds of courage after a panic, so soldiers near a titan still fight it. */
const CALM = 4.5;
/** Share of its health a blow must take to make somebody flinch, and seconds until it can happen again. */
const FLINCH = 0.12, FLINCH_AGAIN = 0.8;
/** Pushed faster than this, a body is off its feet. */
const THROWN = 6.5;

/** States in which going fast is the plan. */
const LUNGES: ReadonlySet<string> = new Set(['crouch', 'bash', 'leap', 'dive']);

export function defOf(a: Actor): EnemyDef | null {
  const { troop: rig } = a;
  if (rig.def === undefined) rig.def = Content.enemies.has(a.def) ? Content.enemies.get(a.def) : null;
  return rig.def;
}

type State = (b: Mind) => string | void;
/** Seconds from a pod's landing until whoever came in it is out. The doors go a little before: see render/pods.ts. */
const POD_OPENS = 0.5;
/** States everyone has. A brain may bring its own version. */
const SHARED: Record<string, State> = {
  hit(b) { if (b.time > 0.35) return b.def.start; },
  thrown(b) {
    b.show('thrown');
    if (b.body.grounded && b.time > 0.15 && Math.hypot(b.body.vel.x, b.body.vel.z) < 2) return 'getup';
  },
  /** In a drop pod until its doors are open. */
  landed(b) {
    b.show('kneel');
    if (b.time > POD_OPENS) return b.def.start;
  },
  getup(b) {
    b.show('hit', 0.5);
    if (b.time > 0.5) return b.def.start;
  },
  /** Worn down: it sways where it is, and does nothing until it gets its wits back or you get to it. */
  dazed(b) {
    // Reeling, over and over.
    show(b.w, b.body, 'hit', 0.55, b.w.tick - b.body.act.at >= 33);
    b.shown = true;
    if (b.w.tick >= b.body.dazedUntil) return b.def.start;
  },
  panic(b) {
    b.flee(b.target.pos, 1.3);
    b.show('run');
    if (b.time < 1.3 || (b.time < 3 && b.range < (NERVE[b.def.id] ?? 0) + 3)) return;
    b.rig.braveUntil = b.w.tick + CALM * 60;
    return b.def.start;
  },
};
export const stateOf = (def: EnemyDef | null, name: string): State | undefined => def && ((def.brain[name] as State) ?? SHARED[name]);
/** Dummies stand still: a body whose state no brain knows, such as the 'idle' of a bare `spawn`. */
export const awake = (a: Actor): boolean => a.alive && !!a.troop && !!stateOf(defOf(a), a.troop.state);

export function enter(w: World, a: Actor, state: string): void {
  const { troop: rig } = a;
  rig.state = state; rig.since = w.tick;
  rig.charge = 0;
}
/** What is left of a body's targets once its shield is down. */
const bare = new Map<string, readonly HitVolume[]>();
/** Whatever it was about to do is off, and its shield drops until its brain raises it again. */
export function interrupt(w: World, a: Actor, state: string): void {
  const { troop: rig } = a, volumes = defOf(a).volumes;
  if (volumes) {
    if (!bare.has(a.def)) bare.set(a.def, volumes.filter((v) => v.part !== 'shield'));
    a.volumes = bare.get(a.def);
  }
  rig.token = rig.wants = null;
  rig.errorYaw = rig.errorPitch = 0;
  rig.warnUntil = 0; rig.routeLength = 0;
  a.intent.fire = a.intent.dash = false;
  if (state === 'thrown') light(w, a, false);
  enter(w, a, state);
}

const minds = new WeakMap<World, Mind>();
const troops: Actor[] = [];

export function think(w: World): void {
  troops.length = 0;
  for (const a of w.actors) if (a.team === 'enemy' && awake(a)) troops.push(a);
  if (!troops.length) return;
  const horde = hordeOf(w);
  horde.update(troops);
  let mind = minds.get(w);
  if (!mind) minds.set(w, mind = new Mind(w, horde));
  for (const a of troops) {
    if (!horde.target) stand(w, a);
    else decide(w, horde, mind, a);
  }
}

/** Nobody left to fight. */
function stand(w: World, a: Actor): void {
  const { intent, troop: rig } = a, def = defOf(a);
  intent.moveX = intent.moveZ = 0;
  if (rig.token || intent.fire || rig.charge || (rig.jet.lit && rig.state !== def.start)) interrupt(w, a, def.start);
  if (rig.jet.lit) { set(rig.jet.to, rig.jet.land); rig.jet.to.y -= 0.8; if (a.grounded) light(w, a, false); }
  rig.clingTo = null;
  show(w, a, 'idle');
}

function decide(w: World, horde: Horde, mind: Mind, a: Actor): void {
  const { intent, troop: rig } = a, def = rig.def;
  // Whoever is only walking or waiting thinks every other tick; attacks need every one.
  const calm = !rig.token && rig.clingTo === null && !LUNGES.has(rig.state);
  if (calm && rig.born && (w.tick + a.id) & 1) return;
  if (!rig.born) {
    rig.born = rig.since = w.tick;
    rig.weapon ??= def.weapon ? newWeapon(def.id, def.weapon.mag) : null;
    rig.side = w.rng.ai.next() < 0.5 ? -1 : 1;
    rig.hpBefore = a.hp;
    intent.yaw = a.yaw;
    if (def.kind === 'trooper') rig.squad = horde.enlist(a);
  }
  const lost = rig.hpBefore - a.hp;
  rig.hpBefore = a.hp;
  intent.moveX = intent.moveZ = 0;
  intent.fire = intent.dash = false;
  rig.pace = 1;

  if (a.status.has('frozen') || a.tow) {
    if (rig.state !== 'hit') interrupt(w, a, 'hit');
    rig.clingTo = null;
    light(w, a, false);
    rig.since = w.tick;                                // it shakes itself off once it is free
    show(w, a, a.tow ? 'thrown' : 'hit');
    return;
  }
  if (rig.token && w.tick >= rig.tokenUntil) rig.token = null;

  if (w.tick < a.dazedUntil && rig.state !== 'dazed') { interrupt(w, a, 'dazed'); rig.clingTo = null; }
  const off = rig.state === 'dazed' || rig.state === 'thrown' || rig.state === 'getup';
  const knocked = !off && !LUNGES.has(rig.state) && rig.clingTo === null && Math.hypot(a.vel.x, a.vel.z) > THROWN + def.speed * 0.5;
  if (knocked && def.kind !== 'drone') interrupt(w, a, 'thrown');
  else if (def.kind === 'trooper' && !off) {
    if (lost >= a.maxHp * FLINCH && w.tick >= rig.flinchAfter) {
      rig.flinchAfter = w.tick + FLINCH_AGAIN * 60;
      interrupt(w, a, 'hit');
      show(w, a, 'hit', 0.35, true);
    } else if (frightened(w, horde, a, def)) interrupt(w, a, 'panic');
  } else if (lost > 0 && !off && rig.clingTo === null && w.tick >= rig.flinchAfter && stateOf(def, 'hit') !== SHARED.hit) {
    rig.flinchAfter = w.tick + FLINCH_AGAIN * 60;
    interrupt(w, a, 'hit');
    show(w, a, 'hit', 0.35, true);
  }

  const b = mind.as(a, def, calm ? 2 / 60 : 1 / 60), was = rig.state, next = stateOf(def, was)(b);
  if (next) {
    if (!stateOf(def, next)) throw new Error(`${def.id}: "${was}" goes to "${next}", which does not exist`);
    enter(w, a, next);
    // A lunge ends in a stumble, not a slide across the arena.
    if (LUNGES.has(was) && !LUNGES.has(next)) { intent.dash = false; a.vel.x *= 0.25; a.vel.z *= 0.25; }
  } else if (!b.shown && w.tick >= a.act.at + a.act.ticks) b.show(intent.moveX || intent.moveZ ? 'run' : 'idle');
  if (rig.warnUntil && w.tick >= rig.warnUntil) rig.warnUntil = 0;
}

function frightened(w: World, horde: Horde, a: Actor, def: EnemyDef): boolean {
  const { target } = horde, { troop: rig } = a, nerve = NERVE[def.id];
  if (!target.titan || !nerve || rig.state === 'panic' || w.tick < rig.braveUntil) return false;
  const reach = nerve + (w.tick < horde.shakenUntil ? STOMP_FRIGHT : 0), x = a.pos.x - target.pos.x, z = a.pos.z - target.pos.z;
  return x * x + z * z < reach * reach && Math.abs(a.pos.y - target.pos.y) < 8;
}
