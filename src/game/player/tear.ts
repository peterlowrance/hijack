// Tearing a loose part off a living boss. You hang on to it while the boss
// thrashes about, type four arrows, and it is off for good.
import { interrupt, grabbed } from '../boss/brain';
import { gripOn, placeOf, roomAt, sideOf, type LoosePart } from '../boss/loose';
import { tearOff } from '../boss/weak';
import { middle } from '../collision/capsule';
import { strike } from '../core/damage';
import { DT, ticks, TICK_RATE } from '../core/tuning';
import { add, copy, scale, set, sub, turn, vec } from '../core/vec';
import { out, type World } from '../core/world';
import { Btn, type InputFrame } from '../input';
import { shape } from './foot';
import { newCode, newLock, typeKeys } from './lock';
import { endSlow, jumped, refill, setMode, show, toFoot } from './mode';
import { forget, take } from './press';
import type { PlayerMode } from './state';
import { PILOT as P } from './tuning';

type Tear = Extract<PlayerMode, { k: 'ripPart' }>;

export function grabLoose(w: World, l: LoosePart): void {
  const { player: p } = w, { boss, point, spot } = l, grip = gripOn(w, l, sideOf(l, p.pilot.pos));
  forget(w, Btn.jump); forget(w, Btn.use);             // letting go takes a new press
  endSlow(w);
  p.gravity = P.gravity; p.jumps = 0; p.dashes = 0;
  p.own.slack = sub(p.pilot.pos, grip.feet);
  const lock = newLock(w, (point.code ??= newCode(w, P.tearArrows)), P.tearTicks);
  setMode(w, { k: 'ripPart', boss, part: l.part, at: copy(l.at), rip: 0, need: 0, point, spot, turn: grip.turn, lock });
  p.pilot.safeUntil = Math.max(p.pilot.safeUntil, w.tick + 2);
  grabbed(w, boss, point, (lock.until - w.tick) * DT);
  tell(w, 'grab', null);
}

function tell(w: World, stage: 'grab' | 'key' | 'wrong' | 'late' | 'torn', key: InputFrame['keys'][number] | null): void {
  const m = w.player.mode as Tear;
  out(w, { t: 'tear', boss: m.boss.id, part: m.part, slot: m.point.slot, stage, typed: m.lock.typed, key, at: copy(m.at) });
}

/** One tick of hanging on. Nobody can hurt you, and the boss does nothing but thrash: see `held` in boss/brain.ts. */
export function stepTear(w: World, f: InputFrame, m: Tear): void {
  const { player: p } = w, { pilot: b, own } = p, { boss, point } = m;
  b.tow = null;                                        // both hands are on it
  set(m.at, placeOf(m));
  if (!boss.alive) { leap(w, m, 4, 6); return; }
  b.safeUntil = Math.max(b.safeUntil, w.tick + 2);
  const grip = gripOn(w, m, m.turn);
  if (grip.turn !== m.turn) { m.turn = grip.turn; own.slack = sub(b.pos, grip.feet); }
  own.slack = scale(own.slack, 0.7);
  set(b.pos, add(grip.feet, own.slack));
  set(b.vel, boss.vel);
  shape(w);                                            // you may have come out of a slide

  if (take(w, Btn.jump, P.buffer)) {
    leap(w, m, 6, P.jump);
    jumped(w, 'jump');
    interrupt(w, boss, 'idle', 0.4);
    rest(w, m);
    return;
  }
  const done = typeKeys(w, f, m.lock, true, (stage, key) => tell(w, stage === 'open' ? 'torn' : stage, key));
  if (done === 'late') {
    leap(w, m, P.tearLateOut, P.tearLateUp);
    interrupt(w, boss, 'shake', 0.8);
    rest(w, m);
    show(w, 'tossed', P.tossTicks);
  } else if (done === 'open') {
    tearOff(boss, point);
    interrupt(w, boss, 'reel', P.tearReel);
    // Not even while it roars: this blow always lands. No `weak`, or it would wear down the next part as well.
    boss.safeUntil = Math.min(boss.safeUntil, w.tick);
    strike(w, p.holder, boss, boss.maxHp * P.tearShare, { exact: true, proc: 0, source: 'tear', at: copy(m.at) });
    p.gravity = P.launchGravity;
    leap(w, m, P.tearOut, Math.sqrt(2 * P.launchGravity * w.gravity * P.tearHigh));
    refill(w);
    b.safeUntil = w.tick + P.tearSafe;
    show(w, 'torn', P.tearSafe);
  }
}

/** A moment to get clear, and no grabbing it again straight away. */
function rest(w: World, m: Tear): void {
  const { pilot, own } = w.player;
  pilot.safeUntil = w.tick + P.climbSafe;
  own.avoid = m.boss; own.avoidUntil = w.tick + P.buckRest;
}

/** Back in the open: where you hang, or on top of the boss if a wall has got in between. */
export function comeClear(w: World, m: Tear): void {
  const { pilot: b } = w.player, { boss } = m, h = m;
  if (roomAt(w, h, b.pos)) return;
  const { feet, room } = gripOn(w, h, m.turn), top = add(boss.pos, vec(0, boss.height + 0.1));
  set(b.pos, room ? feet : w.solids.clear(add(boss.pos, vec(0, boss.height / 2)), add(top, vec(0, P.tall))) ? top : add(boss.pos, vec(0, boss.height * 0.7)));
}

/** Which way off, in radians from straight out. */
const WAYS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI];
/** Off it, away from the boss and not where you happen to look. Turned aside, or shorter, where a wall is that way or no floor. */
function leap(w: World, m: Tear, away: number, up: number): void {
  const { player: p } = w, { pilot: b } = p, { boss } = m, g = p.gravity * w.gravity;
  comeClear(w, m);
  const x = b.pos.x - boss.pos.x, z = b.pos.z - boss.pos.z, l = Math.hypot(x, z), out = l > 0.1 ? vec(x / l, 0, z / l) : vec(-Math.sin(boss.yaw), 0, -Math.cos(boss.yaw));
  const high = Math.max(0, b.pos.y - boss.boss.floor), seconds = (up + Math.sqrt(up * up + 2 * g * high)) / g, eye = middle(b);
  let way = scale(sub(boss.boss.safe, b.pos), 1 / (Math.hypot(boss.boss.safe.x - b.pos.x, boss.boss.safe.z - b.pos.z) || 1)), speed = away * 0.3;
  search: for (const share of [1, 0.6, 0.3]) for (const round of WAYS) {
    const dir = turn(out, round), far = away * share * seconds;
    if (w.solids.ray(eye, dir, Math.min(far, 8))) continue;
    if (![0.5, 0.8, 1, 1.2].every((k) => w.solids.ray(vec(b.pos.x + dir.x * far * k, eye.y, b.pos.z + dir.z * far * k), vec(0, -1, 0), high + 8))) continue;
    way = dir; speed = away * share;
    break search;
  }
  b.vel = vec(way.x * speed, up, way.z * speed);
  toFoot(w);
}
