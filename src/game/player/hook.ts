// The grapple: a pull, never a swing, because it has to work on titans every time.
import { moveCapsule, middle } from '../collision/capsule';
import { cast } from '../collision/cast';
import { stat } from '../core/stats';
import { tell } from '../core/triggers';
import { DT, ticks } from '../core/tuning';
import type { Actor } from '../core/types';
import { add, copy, dot, forward, len, scale, sub, vec, type Vec } from '../core/vec';
import { eyeOf, out, type World } from '../core/world';
import { Btn, type InputFrame } from '../input';
import { endSlow, setMode, show, toFoot } from './mode';
import { forget, pressed, take } from './press';
import { grip, hangOnPart, hatchOf, latch } from './steal';
import { PILOT as P } from './tuning';

export const isBody = (to: Vec | Actor): to is Actor => 'holder' in to;

/** What the grapple would catch right now, for firing it and for the crosshair. Titans come first, then soldiers, then scenery. */
export function findHook(w: World): Vec | Actor | null {
  const { player: p } = w, { pilot } = p, range = P.hookRange * stat(p.holder, 'grapple.range'), eye = eyeOf(pilot), aim = forward(pilot.yaw, pilot.pitch);
  const [hit] = cast(w, eye, add(eye, aim, range), { team: pilot.team }), direct = hit?.target ?? hit?.shield ?? null;
  if (direct?.size === 'titan') return direct;
  let best: Vec | Actor | null = null, bestOff = Infinity;
  const consider = (to: Vec | Actor, at: Vec, size: number, rank: number): void => {
    const line = sub(at, eye), d = len(line);
    if (d > range || d < 0.5) return;
    const off = Math.acos(Math.min(1, dot(line, aim) / d));
    if (off > P.hookCone + size / d || rank + off >= bestOff) return;
    if (!w.solids.clear(eye, at) && !(isBody(to) && w.solids.clear(eye, middle(to)))) return;
    best = to; bestOff = rank + off;
  };
  for (const a of w.actors) {
    if (a.boss?.wreck) for (const part of a.boss.wreck) consider(part.at, part.at, 0.8, 0);
    if (!a.alive || a.team === pilot.team) continue;
    if (a.size === 'titan') consider(a, hatchOf(a), 1.2, 0);
    else if (a !== direct) consider(a, middle(a), a.radius, 10);
  }
  if (best && bestOff < 10) return best;               // a hatch or a boss part near the crosshair beats whatever is under it
  if (direct) return direct;
  if (best) return best;
  return hit?.solid != null && hit.dist > 3 ? add(hit.at, hit.normal, 0.4) : null;
}

/** On foot: fire it if asked. Holding the button catches the first titan to come into reach. */
export function startHook(w: World, f: InputFrame): boolean {
  const { player: p } = w, { pilot } = p, asked = pressed(w, Btn.alt, P.buffer);
  // Searching costs a little, so a held button only looks every third tick.
  if ((!asked && (!(f.held & Btn.alt) || w.tick % 3)) || w.tick < p.hookReadyAt || pilot.tow || pilot.status.has('frozen')) return false;
  const to = findHook(w);
  if (!asked && !(to && isBody(to) && to.size === 'titan')) return false;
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
  setMode(w, { k: 'hooked', to, since: w.tick, blocked: 0 });
  show(w, 'hook', P.hookTravel);
  out(w, { t: 'grapple', at: copy(isBody(to) ? goalOf(w, to) : to), target: isBody(to) ? to.id : null });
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

export function stepHook(w: World): void {
  const { player: p } = w, { pilot: b } = p, m = p.mode;
  if (m.k !== 'hooked') return;
  const body = isBody(m.to) ? m.to : null, age = w.tick - m.since;
  if ((body && (!body.alive || body.team === b.team)) || b.tow || b.status.has('frozen')) return letGo(w, P.hookRestBody);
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
  const line = sub(goalOf(w, m.to), b.pos), gap = len(line), titan = body?.size === 'titan', drift = body?.vel ?? vec();
  const near = titan ? P.latchAt : body ? body.radius + 1.2 : 1.2;
  if (gap <= near && (!titan || len(sub(grip(body), b.pos)) <= near)) return arrive(w, body);
  const speed = Math.min(P.hookSpeed, gap / DT), way = scale(line, 1 / gap), x = b.pos.x, y = b.pos.y, z = b.pos.z;
  // The target's own speed is added, so running away never helps it.
  b.vel = add(drift, way, speed);
  moveCapsule(w.solids, b);
  const made = (b.pos.x - x - drift.x * DT) * way.x + (b.pos.y - y - drift.y * DT) * way.y + (b.pos.z - z - drift.z * DT) * way.z;
  m.blocked = made < speed * DT * 0.3 ? m.blocked + 1 : 0;
  if (m.blocked > P.hookGiveUp || age > ticks(4)) letGo(w, P.hookRestPoint);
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
