// Dying, getting back up, and falling off the edge of the world.
import { moveCapsule, teleport } from '../collision/capsule';
import { landed } from '../core/holder';
import { clearStatus } from '../core/status';
import { heal } from '../core/damage';
import { stat } from '../core/stats';
import { DT, TICK_RATE, ticks, TUNING } from '../core/tuning';
import { copy, vec } from '../core/vec';
import { out, type World } from '../core/world';
import { blastOf, hurtPilot } from './exit';
import { endSlow, refill, setMode, stopMoves, toFoot } from './mode';
import { offTheWall } from './steal';
import { comeClear } from './tear';
import { PILOT as P } from './tuning';

export function die(w: World): void {
  const { pilot, holder, mode: m } = w.player;
  if (m.k === 'latched') { offTheWall(w, m.titan); m.titan.titan.hatch = 'closed'; }
  if (m.k === 'ripPart' && m.point) comeClear(w, m);
  setMode(w, { k: 'dead', since: w.tick });
  endSlow(w);
  for (const id of [...pilot.status.keys()]) clearStatus(w, pilot, id);
  pilot.tow = null;
  if (holder.chain) landed(w, copy(pilot.pos));
}

/** The body drops where it was. With a revive left it gets back up; without one the run is over and the app takes it from here. */
export function stepDead(w: World): void {
  const { player: p } = w, { pilot: b } = p, m = p.mode;
  if (m.k !== 'dead') return;
  if (b.pos.y > P.pit) {
    b.vel.y = Math.max(-P.maxFall, b.vel.y - P.gravity * DT);
    if (b.grounded) { b.vel.x *= 0.85; b.vel.z *= 0.85; }
    moveCapsule(w.solids, b);
  }
  if (!p.revives || w.tick - m.since < P.reviveAfter) return;
  p.revives--;
  if (b.pos.y <= P.pit) teleport(b, p.own.firm);
  b.alive = true;
  b.hp = Math.ceil(b.maxHp * P.reviveShare);
  b.safeUntil = w.tick + P.reviveSafe;
  b.vel = vec(0, 5);
  refill(w);
  toFoot(w);
  out(w, { t: 'revived', at: copy(b.pos) });
  blastOf(w, 'revive', null).burst(copy(b.pos), P.reviveRadius, 10, { push: P.revivePush, proc: 0 });
}

/** Health that comes back by itself: only with an upgrade for it, and only once you have been left alone for a while. */
export function mend(w: World): void {
  const { pilot, holder } = w.player;
  if (w.tick % EVERY || !pilot.alive || pilot.hp >= pilot.maxHp || w.tick - pilot.hurtAt < ticks(TUNING.regenAfter)) return;
  const more = stat(holder, 'health.regen', 0);
  if (more) heal(w, holder, (more * EVERY) / TICK_RATE, 'regen');
}
const EVERY = ticks(0.5);

/** Sky City has edges. Falling off costs health, not the run: your crew winches you back up, whatever you were in the middle of. */
export function stepPit(w: World): void {
  const { player: p } = w, { pilot: b } = p;
  if (b.seat || b.pos.y >= P.pit) return;
  teleport(b, p.own.firm);
  b.vel = vec();
  b.tow = null;
  stopMoves(w);
  toFoot(w);
  hurtPilot(w, P.pitHurt);
  p.own.safeNext = P.climbSafe;
}
