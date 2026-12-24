// The grapple: a pull, never a swing, because it has to work on titans every time.
import { gripOn, isLoose, placeOf, sideOf, type LoosePart } from '../boss/loose';
import { moveCapsule, middle } from '../collision/capsule';
import { cast } from '../collision/cast';
import { stat } from '../core/stats';
import { tell } from '../core/triggers';
import { DT, ticks } from '../core/tuning';
import type { Actor } from '../core/types';
import { add, copy, dot, forward, len, scale, set, sub, turn, vec, type Vec } from '../core/vec';
import { eyeOf, out, type World } from '../core/world';
import { Btn, type InputFrame } from '../input';
import { endSlow, setMode, show, toFoot } from './mode';
import { forget, pressed, take } from './press';
import { grabbable, grip, hangOnPart, hatchOf, latch } from './steal';
import { grabLoose } from './tear';
import { PILOT as P } from './tuning';

/** What a grapple can catch: a point, a body, or a loose part of a living boss. */
export type Catch = Vec | Actor | LoosePart;
export const isBody = (to: Catch): to is Actor => 'holder' in to;
export const isPart = (to: Catch): to is LoosePart => 'point' in to;

/**
 * What the grapple would catch right now, for firing it and for the crosshair. Titans and loose boss parts come first, then
 * soldiers, then scenery. `held`: the button is only being held, so nothing is caught that is not right at the crosshair.
 */
export function findHook(w: World, held = false): Catch | null {
  const { player: p } = w, { pilot } = p, range = P.hookRange * stat(p.holder, 'grapple.range'), eye = eyeOf(pilot), aim = forward(pilot.yaw, pilot.pitch);
  const [hit] = cast(w, eye, add(eye, aim, range), { team: pilot.team }), direct = hit?.target ?? hit?.shield ?? null;
  if (direct?.size === 'titan') return direct;
  let best: Catch | null = null, bestOff = Infinity, on: LoosePart | null = null, onOff = Infinity;
  const consider = (to: Catch, at: Vec, size: number, rank: number): void => {
    const line = sub(at, eye), d = len(line);
    if (d > range || d < 0.5) return;
    const off = Math.acos(Math.min(1, dot(line, aim) / d));
    const near = off <= P.hookCone + size / d && rank + off < bestOff, aside = !held && isPart(to) && to.boss === direct && off < P.tearAside && rank + off < onOff;
    if (!near && !aside) return;
    const body = isPart(to) ? to.boss : isBody(to) ? to : null;
    if (!w.solids.clear(eye, at) && !(body && w.solids.clear(eye, middle(body)))) return;
    if (aside) { on = to; onOff = rank + off; }
    if (!near) return;
    best = to; bestOff = rank + off;
  };
  // One on the near side of the boss before one behind it.
  for (const l of grabbable(w)) consider(l, l.at, l.point.at[l.spot].r + 0.5, dot(sub(eye, l.at), sub(l.at, middle(l.boss))) > 0 ? 0 : 1);
  for (const a of w.actors) {
    if (a.boss?.wreck) for (const part of a.boss.wreck) consider(part.at, part.at, 0.8, 0);
    if (!a.alive || a.team === pilot.team) continue;
    if (a.size === 'titan') consider(a, hatchOf(a), 1.2, 0);
    else if (a !== direct) consider(a, middle(a), a.radius, 10);
  }
  if (best && bestOff < 10) return best;               // a hatch or a boss part near the crosshair beats whatever is under it
  if (direct) return on ?? direct;                     // whoever hits the boss beside something loose wants that
  if (best) return best;
  return hit?.solid != null && hit.dist > 3 ? add(hit.at, hit.normal, 0.4) : null;
}

/** On foot: fire it if asked. Holding the button catches the first titan or loose boss part to come into reach. */
export function startHook(w: World, f: InputFrame): boolean {
  const { player: p } = w, { pilot } = p, asked = pressed(w, Btn.alt, P.buffer);
  // Searching costs a little, so a held button only looks every third tick.
  if ((!asked && (!(f.held & Btn.alt) || w.tick % 3)) || w.tick < p.hookReadyAt || pilot.tow || pilot.status.has('frozen')) return false;
  const to = findHook(w, !asked);
  if (!asked && !(to && (isPart(to) || (isBody(to) && to.size === 'titan')))) return false;
  take(w, Btn.alt, P.buffer);
  if (!to) {
    p.hookReadyAt = w.tick + P.hookRestMiss;
    out(w, { t: 'grappleMiss', at: add(eyeOf(pilot), forward(pilot.yaw, pilot.pitch), P.hookRange * stat(p.holder, 'grapple.range')) });
    return false;
  }
  // Letting go takes a new press, not one left over from before.
  forget(w, Btn.jump); forget(w, Btn.dash);
  endSlow(w);
  p.gravity = P.gravity;
  const loose = isPart(to) ? to : null, end = isPart(to) ? to.at : to;
  setMode(w, { k: 'hooked', to: end, since: w.tick, blocked: 0, loose });
  show(w, 'hook', P.hookTravel);
  out(w, { t: 'grapple', at: copy(isBody(end) ? goalOf(w, end) : end), target: loose ? loose.boss.id : isBody(end) ? end.id : null });
  return true;
}

/** Where the pilot's feet should end up. */
function goalOf(w: World, to: Vec | Actor): Vec {
  if (!isBody(to)) return vec(to.x, to.y - 1.2, to.z);
  if (to.size === 'infantry') return to.pos;
  if (to.size === 'boss') return add(to.pos, vec(0, to.height * 0.6));
  // Coming from behind, go over the shoulders instead of through the chest.
  const { pos } = w.player.pilot, hatch = hatchOf(to), hx = hatch.x - to.pos.x, hz = hatch.z - to.pos.z, x = pos.x - to.pos.x, z = pos.z - to.pos.z;
  return x * hx + z * hz < 0 && Math.hypot(x, z) > 1.2 ? add(to.pos, vec(0, to.height + 0.4)) : grip(to);
}

const gripFor = (w: World, l: LoosePart) => gripOn(w, l, sideOf(l, w.player.pilot.pos));
/** To the grip on a loose part, and round the boss, not through it, when that is in between. */
function wayTo(w: World, l: LoosePart): Vec {
  const { feet } = gripFor(w, l), { pos, radius, height } = l.boss, from = sub(w.player.pilot.pos, pos), to = sub(feet, pos), line = sub(to, from);
  const t = -(from.x * line.x + from.z * line.z) / (line.x ** 2 + line.z ** 2 || 1);
  if (t <= 0 || t >= 1 || from.y > height || Math.hypot(from.x + line.x * t, from.z + line.z * t) > radius + 0.5) return feet;
  const l1 = Math.hypot(from.x, from.z) || 1, side = from.z * to.x - from.x * to.z < 0 ? -1 : 1;
  return add(pos, turn(vec((from.x / l1) * (radius + 1.3), to.y, (from.z / l1) * (radius + 1.3)), side * 0.9));
}

export function stepHook(w: World): void {
  const { player: p } = w, { pilot: b } = p, m = p.mode;
  if (m.k !== 'hooked') return;
  const part = m.loose ?? null, body = part ? part.boss : isBody(m.to) ? m.to : null, age = w.tick - m.since;
  if (part) set(part.at, placeOf(part));                // `to` is this very point
  if ((body && (!body.alive || body.team === b.team)) || (part && !isLoose(w, part.boss, part.point)) || b.tow || b.status.has('frozen')) return letGo(w, P.hookRestBody);
  if (take(w, Btn.jump, P.buffer)) { b.vel.y = Math.max(b.vel.y, 0) * 0.5 + P.hookHop; return letGo(w, P.hookRestPoint); }
  if (pressed(w, Btn.dash, P.buffer) && p.dashes < stat(p.holder, 'dash.charges', 1)) return letGo(w, P.hookRestPoint);
  if (age < P.hookTravel) {                            // the spike is still in the air
    b.vel.y -= p.gravity * w.gravity * DT;
    moveCapsule(w.solids, b);
    return;
  }
  if (age === P.hookTravel) {
    p.jumps = 0;
    tell(w, p.holder, 'grapple', { target: body, at: copy(body ? body.pos : (m.to as Vec)) });
  }
  // Straight up while an edge is in the way of the feet but not of the eyes.
  const line = part && m.blocked > 3 ? vec(0, 1) : sub(part ? wayTo(w, part) : goalOf(w, m.to), b.pos), gap = len(line), titan = body?.size === 'titan', drift = body?.vel ?? vec();
  if (part && len(sub(gripFor(w, part).feet, b.pos)) <= P.latchAt) return grabLoose(w, part);
  const near = part ? 0 : titan ? P.latchAt : body ? body.radius + 1.2 : 1.2;
  if (gap <= near && (!titan || len(sub(grip(body), b.pos)) <= near)) return arrive(w, body);
  const speed = Math.min(P.hookSpeed, gap / DT), way = scale(line, 1 / gap), x = b.pos.x, y = b.pos.y, z = b.pos.z;
  // The target's own speed is added, so running away never helps it.
  b.vel = add(drift, way, speed);
  moveCapsule(w.solids, b);
  const made = (b.pos.x - x - drift.x * DT) * way.x + (b.pos.y - y - drift.y * DT) * way.y + (b.pos.z - z - drift.z * DT) * way.z;
  m.blocked = made < speed * DT * 0.3 ? m.blocked + 1 : 0;
  if (m.blocked > P.hookGiveUp || age > ticks(part ? 2.5 : 4)) letGo(w, P.hookRestPoint);
}

function arrive(w: World, body: Actor | null): void {
  const { vel } = w.player.pilot;
  if (body?.size === 'titan') return latch(w, body);
  if (body?.size === 'infantry') { const [keep, hop] = body.grounded ? P.hookStop : P.hookStopAir; vel.x *= keep; vel.z *= keep; vel.y = hop; return letGo(w, P.hookRestBody); }
  if (!body && hangOnPart(w)) return;
  // A small hop carries you over the edge you aimed at.
  vel.y = Math.max(0, Math.min(vel.y, 14)) * 0.5 + P.hookHop;
  letGo(w, body ? P.hookRestBody : P.hookRestPoint);
}

/** Back to moving freely with most of the speed. Between two titans it is ready again at once: one wrong wall must not cost the jump. */
function letGo(w: World, rest: number): void {
  const { player: p } = w, { vel } = p.pilot, fast = Math.hypot(vel.x, vel.z);
  if (fast > P.hookKeep) { vel.x *= P.hookKeep / fast; vel.z *= P.hookKeep / fast; }
  p.hookReadyAt = w.tick + (p.holder.chain ? Math.min(rest, P.hookRestMiss) : rest);
  toFoot(w);
}
