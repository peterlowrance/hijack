// Leaving a titan: fired out by its ult, climbing out, or thrown from a dying one.
import { destroy, strike } from '../core/damage';
import { leaveTitan, newHolder } from '../core/holder';
import { stat } from '../core/stats';
import { plan, tell } from '../core/triggers';
import { stun } from '../core/stun';
import { ticks, TUNING } from '../core/tuning';
import type { Actor } from '../core/types';
import { copy, dist, vec, type Vec } from '../core/vec';
import { Verbs } from '../core/verbs';
import { out, type World } from '../core/world';
import type { BlowAction } from '../core/vocab';
import { refill, setMode, show, slowDown, toFoot } from './mode';
import { PILOT as P } from './tuning';

/** A blast that belongs to the player, with whatever build they have. */
export const blastOf = (w: World, source: string, action: BlowAction | null): Verbs =>
  new Verbs(w, w.player.holder, { cause: null, action, element: null, source, wreck: 200 });

/** The ult went off: out of the roof in a long, slow arc with every move ready, while the wreck counts down. */
export function eject(w: World, t: Actor): void {
  const { holder, pilot } = w.player, e = plan(w, holder, 'eject', { height: P.launchHeight, slowmo: 0, fuse: P.fuse });
  const height = e.height * stat(holder, 'launch.height'), at = copy(t.pos), act = blastOf(w, 'crash', 'eject');
  leave(w, t);
  launch(w, height, P.launchForward, P.launchGravity);
  pilot.safeUntil = w.tick + P.launchSafe;
  slowDown(w, e.slowmo);
  show(w, 'eject', P.launchSafe);
  out(w, { t: 'eject', at: copy(pilot.pos), vel: copy(pilot.vel) });
  tell(w, holder, 'eject', { at, fuse: e.fuse });
  // The shock of it brings the next one to its knees while you are in the air.
  for (const a of w.actors) if (a.kind === 'titan' && a.alive && a.team !== pilot.team && a !== t && dist(a.pos, at) <= P.ejectStun) stun(w, a, w.tick + ticks(stat(holder, 'stun.seconds', TUNING.kneelSeconds)));
  // Nothing may take the wreck away before its own explosion.
  t.doomAt = null;
  t.safeUntil = w.tick + ticks(e.fuse) + 1;
  act.after(e.fuse, () => {
    destroy(w, t, holder);
    const spot = copy(t.pos), struck = act.burst(spot, P.crashRadius, P.crashDamage, { push: 12, proc: 0.5 });
    tell(w, holder, 'crash', { at: spot, radius: P.crashRadius, struck });
  });
}

/** Out by hand: a small hop, and the empty titan blows up without the ult or anything an eject would set off. */
export function climbedOut(w: World, t: Actor): void {
  const { holder, pilot } = w.player;
  leave(w, t);
  pilot.vel = vec(t.vel.x - Math.sin(pilot.yaw) * P.climbForward, P.climbHop, t.vel.z - Math.cos(pilot.yaw) * P.climbForward);
  pilot.safeUntil = w.tick + P.climbSafe;
  t.doomAt = null;
  t.safeUntil = w.tick + ticks(P.climbFuse) + 1;
  blastOf(w, 'crash', null).after(P.climbFuse, () => {
    destroy(w, t, holder);
    smallBlast(w, t.pos);
  });
}

/** The titan died with us inside. */
export function thrownOut(w: World, t: Actor): void {
  const { pilot, own } = w.player;
  leave(w, t);
  launch(w, P.launchHeight * P.thrownLaunch * stat(w.player.holder, 'launch.height'), P.launchForward * P.thrownLaunch, P.launchGravity);
  smallBlast(w, t.pos);
  hurtPilot(w, P.thrownHurt);
  own.safeNext = P.launchSafe;
  show(w, 'thrown', P.launchSafe);
}

function leave(w: World, t: Actor): void {
  t.titan.braced = false;
  t.titan.hatch = 'open';
  leaveTitan(w, t);
  toFoot(w);
  refill(w);
}
function launch(w: World, height: number, forward: number, gravity: number): void {
  const { player: p } = w, { pilot } = p;
  p.gravity = gravity;
  pilot.vel = vec(-Math.sin(pilot.yaw) * forward, Math.sqrt(2 * gravity * w.gravity * height), -Math.cos(pilot.yaw) * forward);
}
const smallBlast = (w: World, at: Vec): void => {
  blastOf(w, 'crash', null).burst(copy(at), P.wreckRadius, P.wreckDamage, { push: 8, proc: 0 });
};

/** Hurt by the world, not by anyone. Never the last bit of health. */
export function hurtPilot(w: World, amount: number): void {
  const { pilot, holder } = w.player, most = Math.max(0, pilot.hp - 1) / (stat(holder, 'taken') * stat(holder, 'pilot.taken'));
  if (most <= 0) return;
  strike(w, { ...newHolder(pilot, false), team: 'enemy' }, pilot, Math.min(amount, most), { proc: 0 });
}

/** Something else took the titan from us. Used when the mode and the seat disagree. */
export function resync(w: World): void {
  const { player: p } = w, m = p.mode, { seat } = p.pilot;
  if (seat && !('titan' in m && m.k !== 'latched' && m.titan === seat)) setMode(w, { k: 'titan', titan: seat, code: null });
  else if (!seat && 'titan' in m && m.k !== 'latched') toFoot(w);
}
