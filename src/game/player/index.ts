import { type World } from '../core/world';
import { Btn, type InputFrame } from '../input';
import { aimMove, drive, idle, stepClimbOut } from './drive';
import { resync, thrownOut } from './exit';
import { stepFoot } from './foot';
import { startHook, stepHook } from './hook';
import { stepGuns } from './guns';
import { die, mend, stepDead, stepPit } from './life';
import { startMelee, stepGlory } from './melee';
import { endSlow } from './mode';
import { remember } from './press';
import { sit, startRip, stepBoarding, stepLatched, stepRipPart } from './steal';

export { codeOf } from '../titan/spawn';
export { giveGun, gunName } from './guns';
export { findHook, isBody } from './hook';
export { pressed, take } from './press';
export { dazed, findMelee } from './melee';
export { canSteal, hatchOf, inReach } from './steal';

/** Turns this tick's input into `intent` for the body the player drives. Runs before titans move. */
export function drivePlayer(w: World, f: InputFrame): void {
  const { player: p } = w, { pilot, own } = p;
  remember(w, f);
  pilot.yaw = f.yaw; pilot.pitch = f.pitch;
  if (own.safeNext) { pilot.safeUntil = Math.max(pilot.safeUntil, w.tick + own.safeNext); own.safeNext = 0; }
  if (own.slowUntil && w.tick >= own.slowUntil) endSlow(w);
  if (!pilot.alive) {
    p.glory = null;
    if (p.mode.k !== 'dead') die(w);
  } else if (pilot.seat && !pilot.seat.alive) thrownOut(w, pilot.seat);
  resync(w);

  const m = p.mode;
  idle(pilot);
  pilot.intent.yaw = f.yaw; pilot.intent.pitch = f.pitch;
  if (m.k === 'foot') {
    aimMove(w, f, pilot);
    pilot.intent.jump = (f.held & Btn.jump) !== 0;
    pilot.intent.slide = (f.held & Btn.slide) !== 0;
    pilot.intent.dash = (f.pressed & Btn.dash) !== 0;
    pilot.intent.fire = (f.held & Btn.fire) !== 0;
  } else if (m.k === 'titan' || m.k === 'climbout') drive(w, f);
  else if (m.k === 'boarding' || m.k === 'ult') {
    m.titan.intent.yaw = f.yaw; m.titan.intent.pitch = f.pitch;
    if (m.k === 'boarding' && f.held & Btn.code) own.early.push(...f.keys);
  }
}

/** Runs the current mode. Runs after titans move, so hanging on to one is never a tick late. */
export function stepPlayer(w: World, f: InputFrame): void {
  const { player: p } = w;
  if (p.glory) stepGlory(w);
  else {
    if (p.mode.k === 'foot' || p.mode.k === 'hooked') startMelee(w);
    if (!p.glory && p.mode.k === 'foot' && !startRip(w)) startHook(w, f);
    if (!p.glory) stepMode(w, f);
  }
  const k = p.mode.k;
  if (k === 'titan' || k === 'climbout' || k === 'ult') sit(w, p.pilot.seat);
  if (k !== 'dead') {
    mend(w);
    stepPit(w);
    stepGuns(w, f, !p.glory && (k === 'foot' || k === 'hooked'));
  }
}

function stepMode(w: World, f: InputFrame): void {
  switch (w.player.mode.k) {
    case 'foot': stepFoot(w); break;
    case 'hooked': stepHook(w); break;
    case 'latched': stepLatched(w, f); break;
    case 'boarding': stepBoarding(w); break;
    case 'ripPart': stepRipPart(w, f); break;
    case 'dead': stepDead(w); break;
    default: stepClimbOut(w);
  }
}
