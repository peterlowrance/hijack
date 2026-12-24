// The pilot moving under their own power: running, sliding, jumping, dashing,
// wall-running and climbing ledges. One rule ties the moves together: speed
// above a run is momentum, which fades slowly on the ground and never in the air.
import { moveCapsule } from '../collision/capsule';
import type { SolidHit } from '../collision/solids';
import { landed } from '../core/holder';
import { stat } from '../core/stats';
import { tell } from '../core/triggers';
import { DT } from '../core/tuning';
import type { HitVolume } from '../core/types';
import { copy, set, vec } from '../core/vec';
import { out, type World } from '../core/world';
import { blocked } from '../director/places';
import { Btn } from '../input';
import { endSlow, finishDash, jumped } from './mode';
import { forget, pressed, take } from './press';
import { bumpTitan } from './steal';
import { PILOT as P } from './tuning';

const from = vec(), dir = vec(), low = vec();
const DOWN = vec(0, -1, 0);
const upright = (height: number): readonly HitVolume[] => [{ part: 'body', a: vec(0, 0.4), b: vec(0, height - 0.4), r: 0.4 }];
const STANDING = upright(P.tall), SLIDING = upright(P.low);

const flat = (w: World): number => Math.hypot(w.player.pilot.vel.x, w.player.pilot.vel.z);

export function stepFoot(w: World): void {
  const { player: p } = w, { pilot: b, own: o } = p;
  if (b.tow) {                                         // something is dragging us; it moves the body
    if (p.dashUntil) finishDash(w);
    p.sliding = 0; p.wall = null; p.mantle = null;
    shape(w);
    return;
  }
  const speed = P.run * stat(p.holder, 'move.speed');
  if (b.grounded && w.tick - o.dashedAt >= P.dashRest) p.dashes = 0;
  if (speed <= 0) freeze(w);
  else if (p.mantle) climb(w);
  else {
    startDash(w);
    jump(w, speed);
    if (p.dashUntil) dash(w, speed);
    else {
      slide(w);
      if (!runWall(w, speed) && !grabLedge(w)) steer(w, speed);
    }
  }
  shape(w);
  move(w);
  bodies(w);
}

/** Frozen: no control, but still falling. */
function freeze(w: World): void {
  const { player: p } = w, { vel } = p.pilot;
  if (p.dashUntil) finishDash(w);
  p.sliding = 0; p.wall = null; p.mantle = null;
  if (p.pilot.grounded) { vel.x = 0; vel.z = 0; }
  fall(w);
}

function fall(w: World): void {
  const { player: p } = w, { vel } = p.pilot, { own: o } = p;
  if (o.rising && vel.y <= 0) o.rising = false;
  // Letting go of Space early makes a smaller jump.
  if (o.rising && !p.pilot.intent.jump && w.tick - o.jumpedAt > 3) { vel.y *= 0.5; o.rising = false; }
  vel.y = Math.max(-P.maxFall, vel.y - p.gravity * w.gravity * DT);
}

// ---------- running ----------

function steer(w: World, speed: number): void {
  const { player: p } = w, { pilot: b, own: o } = p, { vel, intent } = b;
  const x = intent.moveX, z = intent.moveZ, wish = Math.hypot(x, z), now = flat(w), ahead = vel.x * x + vel.z * z;
  if (p.sliding) { /* sliding steers itself */ }
  else if (b.grounded) {
    const run = o.wading ? speed * P.wading : speed;
    const goal = now > run && ahead > 0 ? Math.max(run, now - P.momentumFade * DT) : run;
    towards(vel, x * goal, z * goal, P.groundAccel * DT);
  } else if (wish > 0.01) {
    const goal = Math.max(speed, now);
    towards(vel, x * goal, z * goal, P.airAccel * DT);
    // Turning in the air costs no speed. Pulling back does, so you can still stop short.
    const after = flat(w);
    if (after < now && after > 0.01 && ahead > -0.3 * now * wish) { vel.x *= now / after; vel.z *= now / after; }
  }
  const total = flat(w);
  if (total > P.maxFlat) { vel.x *= P.maxFlat / total; vel.z *= P.maxFlat / total; }
  fall(w);
}

function towards(vel: { x: number; z: number }, x: number, z: number, step: number): void {
  const dx = x - vel.x, dz = z - vel.z, d = Math.hypot(dx, dz);
  if (d <= step) { vel.x = x; vel.z = z; return; }
  vel.x += (dx / d) * step; vel.z += (dz / d) * step;
}

// ---------- jumping ----------

function jump(w: World, speed: number): void {
  const { player: p } = w, { pilot: b, own: o } = p, { vel, intent } = b;
  if (!pressed(w, Btn.jump, P.jumpBuffer)) return;
  if (p.wall || w.tick - o.wallLeftAt <= P.coyote) {
    kickOff(w, p.wall?.normal ?? o.wallNormal, p.wall?.solid ?? o.lastWall);
  } else if (b.grounded || (b.airTicks <= P.coyote && w.tick - o.jumpedAt > b.airTicks + 1)) {
    if (p.sliding && !headroom(w)) return;
    vel.y = P.jump;
    o.rising = true;
    jumped(w, 'jump');
  } else if (b.wall && b.wall.solid !== o.lastWall && w.solids.solids[b.wall.solid].tag !== 'ground') {
    kickOff(w, b.wall.normal, b.wall.solid);
  } else if (p.jumps < stat(p.holder, 'jump.air', P.airJumps)) {
    p.jumps++;
    vel.y = Math.max(vel.y, P.doubleJump);
    o.rising = true;
    const wish = Math.hypot(intent.moveX, intent.moveZ);
    if (wish > 0.1) {
      const now = Math.max(flat(w), speed * 0.8), x = vel.x + (intent.moveX / wish * now - vel.x) * P.redirect, z = vel.z + (intent.moveZ / wish * now - vel.z) * P.redirect;
      const l = Math.hypot(x, z) || 1;
      vel.x = (x / l) * now; vel.z = (z / l) * now;
    }
    jumped(w, 'double');
  } else return;                                       // keep the press: we may land in time
  forget(w, Btn.jump);
  o.jumpedAt = w.tick;
  b.grounded = false;
  if (p.dashUntil) finishDash(w);
  p.sliding = 0;
}

function kickOff(w: World, normal: { x: number; z: number }, solid: number): void {
  const { player: p } = w, { pilot: b, own: o } = p, { vel } = b;
  const into = vel.x * normal.x + vel.z * normal.z;
  vel.x += normal.x * (P.wallKick - into); vel.z += normal.z * (P.wallKick - into);
  vel.y = P.wallJump;
  p.wall = null; p.jumps = 0;
  o.lastWall = solid; o.wallLeftAt = -999; o.rising = false;
  jumped(w, 'wall');
}

// ---------- sliding ----------

function slide(w: World): void {
  const { player: p } = w, { pilot: b, own: o } = p, { vel, intent, groundNormal: n } = b, now = flat(w);
  if (!p.sliding) {
    if (!b.grounded || !intent.slide) return;
    // Up against something too low to run under, from a standstill: C still gets you under it.
    const ducks = now < P.slideMin && lowAhead(w);
    // Holding C through a landing slides out of it.
    if ((now < P.slideMin && !ducks) || !(ducks || b.groundTicks <= 2 || pressed(w, Btn.slide, P.jumpBuffer))) return;
    forget(w, Btn.slide);
    p.sliding = w.tick;
    if (ducks) { const wish = Math.hypot(intent.moveX, intent.moveZ), push = P.slideMin + P.slideBoost; vel.x = (intent.moveX / wish) * push; vel.z = (intent.moveZ / wish) * push; return; }
    if (now < P.slideBoostUpTo && w.tick - o.slideBoostAt > P.slideBoostRest) {
      o.slideBoostAt = w.tick;
      vel.x *= (now + P.slideBoost) / now; vel.z *= (now + P.slideBoost) / now;
    }
    out(w, { t: 'move', who: b.id, what: 'slide', speed: flat(w) });
  }
  const over = !b.grounded || now < P.slideMin || (!intent.slide && w.tick - p.sliding >= P.slideLeast);
  if (over && headroom(w)) { p.sliding = 0; return; }
  if (over) {                                          // under something low: crawl out
    towards(vel, intent.moveX * P.crawl, intent.moveZ * P.crawl, P.groundAccel * DT);
    return;
  }
  // Steer by turning, never by slowing down.
  if (intent.moveX || intent.moveZ) {
    const side = Math.atan2(vel.x * intent.moveZ - vel.z * intent.moveX, vel.x * intent.moveX + vel.z * intent.moveZ);
    const by = Math.max(-P.slideTurn * DT, Math.min(P.slideTurn * DT, side)), c = Math.cos(by), s = Math.sin(by), { x, z } = vel;
    vel.x = x * c - z * s; vel.z = x * s + z * c;
  }
  const slower = Math.max(0, 1 - (P.slideFriction * stat(p.holder, 'slide.friction') * DT) / now);
  vel.x = vel.x * slower + P.slopePull * w.gravity * n.y * n.x * DT;
  vel.z = vel.z * slower + P.slopePull * w.gravity * n.y * n.z * DT;
}

export function shape(w: World): void {
  const { sliding, pilot: b } = w.player, eye = sliding ? P.eyeLow : P.eyeTall;
  b.height = sliding ? P.low : P.tall;
  b.volumes = sliding ? SLIDING : STANDING;
  b.eye += Math.max(-0.12, Math.min(0.12, eye - b.eye));
}

/** Is there room ahead for somebody low, and none for somebody tall? */
function lowAhead(w: World): boolean {
  const { pos, intent: { moveX, moveZ } } = w.player.pilot, wish = Math.hypot(moveX, moveZ);
  if (wish < 0.1) return false;
  const x = pos.x + (moveX / wish) * 0.6, z = pos.z + (moveZ / wish) * 0.6;
  return empty(w, x, pos.y + 0.1, z, P.low) && !empty(w, x, pos.y + 0.1, z, P.tall);
}
/** Room to stand up. */
const headroom = (w: World): boolean => empty(w, w.player.pilot.pos.x, w.player.pilot.pos.y + P.low, w.player.pilot.pos.z, P.tall - P.low);
function empty(w: World, x: number, y: number, z: number, height: number): boolean {
  low.x = x; low.y = y; low.z = z;
  // By its real shape: the upright box round a long slope reaches far over the head of whoever slides down it.
  return !blocked(w.solids, low, 0.3, height);
}

// ---------- dashing ----------

function startDash(w: World): void {
  const { player: p } = w, { pilot: b, own: o } = p, { vel, intent } = b;
  if (p.dashUntil || p.dashes >= stat(p.holder, 'dash.charges', 1) || !take(w, Btn.dash, P.buffer)) return;
  const wish = Math.hypot(intent.moveX, intent.moveZ), now = flat(w);
  p.dashes++;
  p.dashUntil = w.tick + P.dashTicks;
  p.gravity = P.gravity;
  p.wall = null; p.sliding = 0;
  o.dashedAt = w.tick; o.rising = false;
  set(o.dashFrom, b.pos);
  o.dashDir.x = wish > 0.1 ? intent.moveX / wish : -Math.sin(b.yaw);
  o.dashDir.z = wish > 0.1 ? intent.moveZ / wish : -Math.cos(b.yaw);
  o.dashSpeed = Math.max(P.dash, now);
  o.dashAfter = now;
  vel.x = o.dashDir.x * o.dashSpeed; vel.z = o.dashDir.z * o.dashSpeed;
  endSlow(w);
  out(w, { t: 'move', who: b.id, what: 'dash', speed: o.dashSpeed });
}

function dash(w: World, speed: number): void {
  const { player: p } = w, { vel } = p.pilot, { own: o } = p;
  if (w.tick < p.dashUntil) {
    vel.x = o.dashDir.x * o.dashSpeed; vel.y = 0; vel.z = o.dashDir.z * o.dashSpeed;
    return;
  }
  finishDash(w);
  const now = flat(w), after = Math.min(now, Math.max(o.dashAfter, speed * P.dashKeep));
  if (now > 0.01) { vel.x *= after / now; vel.z *= after / now; }
  steer(w, speed);
}

// ---------- walls ----------

/** A wall this side that can be run along. */
function wallAt(w: World, x: number, z: number, reach: number): SolidHit | null {
  const { pos } = w.player.pilot;
  from.x = pos.x; from.y = pos.y + 1; from.z = pos.z;
  dir.x = x; dir.y = 0; dir.z = z;
  const hit = w.solids.ray(from, dir, reach);
  if (!hit || Math.abs(hit.normal.y) > 0.3) return null;
  const s = w.solids.solids[hit.solid];
  return s.tag !== 'ground' && s.max.y - s.min.y >= P.wallTall && s.max.y > pos.y + 1 ? hit : null;
}

/** Returns true while a wall is doing the steering. */
function runWall(w: World, speed: number): boolean {
  const { player: p } = w, { pilot: b, own: o } = p, { vel, intent } = b;
  if (!p.wall) {
    const now = flat(w);
    if (b.grounded || b.airTicks < 5 || now < P.wallMinSpeed || vel.y < -16 || intent.slide) return false;
    const x = vel.x / now, z = vel.z / now;
    const hit = (b.wall && wallAt(w, -b.wall.normal.x, -b.wall.normal.z, P.wallReach)) ?? wallAt(w, -z, x, P.wallReach) ?? wallAt(w, z, -x, P.wallReach);
    if (!hit || hit.solid === o.lastWall) return false;
    const n = hit.normal, into = vel.x * n.x + vel.z * n.z, ax = vel.x - n.x * into, az = vel.z - n.z * into, along = Math.hypot(ax, az);
    if (into > 1.5 || along < P.wallMinSpeed || (intent.moveX * ax + intent.moveZ * az) / along < 0.3) return false;
    p.wall = { normal: copy(n), solid: hit.solid, since: w.tick };
    p.jumps = 0; p.dashes = 0;
    o.rising = false;
    vel.y = Math.min(5, Math.max(P.wallLift, vel.y));
    out(w, { t: 'move', who: b.id, what: 'wallrun', speed: along });
  }
  const { normal } = p.wall, hit = wallAt(w, -normal.x, -normal.z, P.wallReach + 0.3);
  const n = hit?.normal ?? normal, into = vel.x * n.x + vel.z * n.z, ax = vel.x - n.x * into, az = vel.z - n.z * into, along = Math.hypot(ax, az) || 1;
  if (!hit || b.grounded || intent.slide || w.tick - p.wall.since > P.wallTicks || along < P.wallMinSpeed * 0.7 || (intent.moveX * ax + intent.moveZ * az) / along < 0.1) {
    o.lastWall = p.wall.solid; o.wallLeftAt = w.tick;
    set(o.wallNormal, normal);
    p.wall = null;
    return false;
  }
  set(normal, n);
  p.wall.solid = hit.solid;
  const goal = (P.wallSpeed / P.run) * speed, next = along < goal ? Math.min(goal, along + 20 * DT) : along, press = hit.dist > b.radius + 0.05 ? 4 : 1;
  vel.x = (ax / along) * next - n.x * press;
  vel.z = (az / along) * next - n.z * press;
  vel.y -= P.wallGravity * DT;
  return true;
}

/** Pushing into a wall whose top is within reach: pull up onto it. */
function grabLedge(w: World): boolean {
  const { player: p } = w, { pilot: b, own: o } = p, { pos, vel, intent } = b;
  if (b.grounded || !b.wall || vel.y > 5) return false;
  const l = Math.hypot(b.wall.normal.x, b.wall.normal.z) || 1, x = -b.wall.normal.x / l, z = -b.wall.normal.z / l;
  if (intent.moveX * x + intent.moveZ * z < 0.5) return false;
  from.x = pos.x; from.y = pos.y + P.mantleHigh; from.z = pos.z;
  dir.x = x; dir.y = 0; dir.z = z;
  if (w.solids.ray(from, dir, 0.9)) return false;      // the wall goes on up
  from.x += x * 0.75; from.z += z * 0.75;
  const hit = w.solids.ray(from, DOWN, P.mantleHigh - 0.4);
  if (!hit || hit.normal.y < 0.7) return false;
  const top = from.y - hit.dist;
  if (!empty(w, from.x, top + 0.05, from.z, P.tall)) return false;
  p.mantle = { top, x, z, speed: Math.min(14, Math.max(P.mantleSpeed, o.carry)), until: w.tick + P.mantleTicks };
  o.rising = false;
  out(w, { t: 'move', who: b.id, what: 'mantle', speed: flat(w) });
  climb(w);
  return true;
}

function climb(w: World): void {
  const { player: p } = w, { pos, vel } = p.pilot, m = p.mantle;
  if (pos.y < m.top + 0.03 && w.tick < m.until) {
    vel.x = m.x; vel.y = P.mantleRise; vel.z = m.z;
    return;
  }
  vel.x = m.x * m.speed; vel.y = 0; vel.z = m.z * m.speed;
  p.mantle = null;
}

// ---------- moving, landing, footsteps ----------

function move(w: World): void {
  const { player: p } = w, { pilot: b, own: o } = p, wasGrounded = b.grounded, aloft = b.airTicks, speed = -b.vel.y;
  const x = b.pos.x, z = b.pos.z;
  o.carry = flat(w);
  moveCapsule(w.solids, b);
  if (b.grounded) {
    if (!wasGrounded) {
      p.jumps = 0; p.gravity = P.gravity;
      o.lastWall = -1; o.rising = false;
      endSlow(w);
      if (aloft > 6 || speed > 4) {
        out(w, { t: 'move', who: b.id, what: 'land', speed });
        tell(w, p.holder, 'land', { at: copy(b.pos), speed });
      }
    }
    if (b.groundTicks >= P.landTicks && b.groundTicks % P.landTicks === 0) {
      set(o.firm, b.pos);
      // Asked again while standing, so an upgrade that spares the chain while you
      // do something stops sparing it when you stop doing it.
      landed(w, copy(b.pos));
    }
  }
  if (!b.grounded && !p.wall && !p.dashUntil) return;
  o.stride += Math.hypot(b.pos.x - x, b.pos.z - z);
  if (o.stride < 1.5) return;
  o.stride %= 1.5;
  const mode = p.dashUntil ? 'dash' : p.wall ? 'wallrun' : p.sliding ? 'slide' : 'run';
  tell(w, p.holder, 'step', { at: copy(b.pos), mode });
  o.left = !o.left;
  if (o.left && (mode === 'run' || mode === 'wallrun')) out(w, { t: 'footstep', who: b.id, at: copy(b.pos), weight: 1 });
}

/** Soldiers slow you down but never block you, so a crowd cannot trap you. Titans push you aside, or get grabbed. */
function bodies(w: World): void {
  const { player: p } = w, { pilot: b, own: o } = p;
  o.wading = false;
  for (const a of w.actors) {
    // You run under the Colossus and climb on it: its boxes are what is solid.
    if (!a.alive || a === b || a.team === b.team || a.boss?.fortress) continue;
    const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, reach = a.radius + b.radius, d2 = x * x + z * z;
    if (d2 >= reach * reach || b.pos.y >= a.pos.y + a.height || b.pos.y + b.height <= a.pos.y) continue;
    if (a.size === 'infantry') { o.wading ||= a.kind !== 'drone'; continue; }
    if (bumpTitan(w, a)) return;
    // A little at a time, so a titan cannot squeeze you through a wall.
    const d = Math.sqrt(d2), by = Math.min(0.35, reach - d);
    b.pos.x += d > 0.01 ? (x / d) * by : by;
    b.pos.z += d > 0.01 ? (z / d) * by : 0;
  }
}
