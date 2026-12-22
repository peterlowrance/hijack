// Sitting in a titan: keys become its intent, and Q turns WASD into the code pad.
import { castUlt, arms } from '../core/use';
import { Content } from '../core/registry';
import { active } from '../core/triggers';
import { ticks } from '../core/tuning';
import type { Actor, PartDef } from '../core/types';
import { out, type World } from '../core/world';
import { Btn, type CodeKey, type InputFrame } from '../input';
import { codeOf } from '../titan/spawn';
import { climbedOut, eject } from './exit';
import { setMode, show } from './mode';
import { forget, pressed } from './press';
import type { CodeEntry } from './state';
import { PILOT as P } from './tuning';

/** Nothing but looking around: climbing in, or an ult already running. */
export function idle(t: Actor): void {
  const { intent: i } = t;
  i.moveX = 0; i.moveZ = 0; i.arms = 0;
  i.fire = i.power = i.dash = i.stomp = i.jump = i.slide = false;
}

export function drive(w: World, f: InputFrame): void {
  const { player: p } = w, m = p.mode;
  if (m.k !== 'titan' && m.k !== 'climbout') return;
  const t = m.titan, { intent: i, titan: rig } = t, { early } = p.own, typing = (f.held & Btn.code) !== 0 || early.length > 0;
  if (typing && m.k === 'climbout') setMode(w, { k: 'titan', titan: t, code: null });
  rig.braced = typing;
  aimMove(w, f, t);
  i.fire = ((f.held | f.pressed) & Btn.fire) !== 0;
  i.arms = (f.held | f.pressed) & Btn.melee ? (1 << arms(t).length) - 1 : 0;
  if (typing) {                                        // braced: aim and fire, nothing else
    i.moveX = 0; i.moveZ = 0;
    i.dash = i.stomp = i.jump = i.power = false;
    p.own.spaceDown = false;
  } else {
    i.jump = (f.held & Btn.jump) !== 0;
    i.dash = asks(w, Btn.dash, rig.dashReadyAt);
    i.power = asks(w, Btn.alt, rig.powerReadyAt);
    i.stomp = asksStomp(w, f, t);
  }
  if (p.mode.k === 'titan') typeCode(w, early.length ? early.concat(f.keys) : f.keys, t, typing);
  early.length = 0;
  if (p.mode.k === 'titan' && !typing && f.pressed & Btn.use) {
    forget(w, Btn.use);
    show(w, 'climbout', ticks(P.climbOut));
    setMode(w, { k: 'climbout', titan: t, since: w.tick });
  } else if (p.mode.k === 'climbout' && !(f.held & Btn.use)) setMode(w, { k: 'titan', titan: t, code: null });
}

/** WASD and the mouse, in world space. */
export function aimMove(w: World, f: InputFrame, body: Actor): void {
  const { intent: i } = body, s = Math.sin(f.yaw), c = Math.cos(f.yaw), l = Math.max(1, Math.hypot(f.moveX, f.moveZ));
  i.yaw = f.yaw; i.pitch = f.pitch;
  i.moveX = (f.moveX * c - f.moveZ * s) / l;
  i.moveZ = (-f.moveX * s - f.moveZ * c) / l;
}

/**
 * Keep asking for a move with a cooldown until the titan does it, so a press just
 * before it is ready counts. Its cooldown changing is how we know it was done.
 */
function asks(w: World, button: number, readyAt: number, within: number = P.jumpBuffer): boolean {
  const { asked } = w.player.own;
  if (!pressed(w, button, within)) { asked[button] = readyAt; return false; }
  if (asked[button] !== undefined && asked[button] !== readyAt) { forget(w, button); asked[button] = readyAt; return false; }
  asked[button] = readyAt;
  return true;
}

/** Some legs use Space while it is held, so the stomp moves to letting go. */
const holdsJump = (t: Actor): boolean => active(t.holder).some((up) => (up.def as PartDef).holdsJump);
function asksStomp(w: World, f: InputFrame, t: Actor): boolean {
  const { player: p } = w, { stompReadyAt } = t.titan;
  if (f.pressed & Btn.jump) p.own.spaceDown = true;
  if (!holdsJump(t)) return asks(w, Btn.jump, stompReadyAt);
  if (p.own.spaceDown && !(f.held & Btn.jump)) {
    p.own.spaceDown = false;
    p.pressedAt[Btn.jump] = w.tick;                    // counts from letting go
    p.own.asked[Btn.jump] = stompReadyAt;
  } else if (p.own.spaceDown) return false;
  // Coming down from a hover can take a while; the stomp waits for the ground.
  return asks(w, Btn.jump, stompReadyAt, t.grounded ? P.jumpBuffer : ticks(3));
}

function typeCode(w: World, keys: readonly CodeKey[], t: Actor, typing: boolean): void {
  const m = w.player.mode;
  if (m.k !== 'titan') return;
  if (!typing) {
    if (!m.code) return;
    if (m.code.open) { m.code.open = false; m.code.leftAt = w.tick; }
    if (w.tick - m.code.leftAt > P.codeKeep) m.code = null;
    return;
  }
  const c: CodeEntry = (m.code ??= { typed: 0, lockedUntil: 0, open: true, leftAt: 0 }), code = codeOf(t);
  c.open = true;
  for (const key of keys) {
    if (w.tick < c.lockedUntil) return;
    if (key !== code[c.typed]) {
      c.typed = 0; c.lockedUntil = w.tick + P.codeLock;
      out(w, { t: 'code', result: 'wrong', typed: 0 });
      return;
    }
    c.typed++;
    out(w, { t: 'code', result: c.typed < code.length ? 'key' : 'done', typed: c.typed });
    if (c.typed === code.length) return fireUlt(w, t);
  }
}

function fireUlt(w: World, t: Actor): void {
  setMode(w, { k: 'ult', titan: t, since: w.tick });
  idle(t);                                             // still braced: it has to live long enough to go off
  castUlt(w, t, Content.titans.get(t.def).ult, () => eject(w, t));
}

/** Runs after the titan has moved. */
export function stepClimbOut(w: World): void {
  const m = w.player.mode;
  if (m.k === 'climbout' && w.tick - m.since >= ticks(P.climbOut)) climbedOut(w, m.titan);
}
