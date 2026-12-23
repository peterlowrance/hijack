// Moves infantry, climbers and drones by their `intent`, and steps their weapons.
import { moveCapsule } from '../collision/capsule';
import type { Solid } from '../collision/solids';
import { strike } from '../core/damage';
import { stepWeapon } from '../core/firing';
import { stat } from '../core/stats';
import { DT } from '../core/tuning';
import type { Actor, EnemyDef } from '../core/types';
import { set, vec } from '../core/vec';
import type { World } from '../core/world';
import { hordeOf, insideSolid, type Horde } from './horde';
import { light, turnTo, wrap } from './mind';
import { awake, defOf, enter } from './think';

const GRAVITY = 24;
/** How quickly feet, and someone in the air, reach the speed they want. */
const GRIP = 45, AIR = 10, SKID = 13;
const TURN = 11;
const LUNGE = 11;
const CLIMB = 6.5;
const DIVE = 25, DRONE_ACCEL = 22;
/** A jetpack: slower than you run, and slow to turn, so you can see where he is going. Limp in it, he only sinks. */
const JET = 7.5, THRUST = 22, LIMP = 0.4;
/** Falling, or being thrown into a wall, hurts above this speed: so much per m/s over it. */
const HARD = 11, BRUISE = 3.5;
/** Turning faster than this in a titan, in radians a second, starts to throw climbers off. A quick shake left and right does it. */
const SHAKE_FROM = 4, SHAKE = 0.35, REGRIP = 0.25;

/** Where everybody is, five numbers each: x, y, z, how much room they need and their id. Filled once a tick, because bodies compare themselves with every other. */
let crowd = new Float32Array(5 * 256), crowded = 0;
const X = 0, Y = 1, Z = 2, ROOM = 3, ID = 4, EACH = 5;
const near: Solid[] = [], low = vec(), high = vec();
const DOWN = vec(0, -1, 0);
/** With no floor for this far down, there is none. */
const ABYSS = 40;

/** How fast the player is swinging the titan about, measured from the aim. */
interface Swing { yaw: number; rate: number; titan: number }
const swings = new WeakMap<World, Swing>();

export function move(w: World): void {
  let swing: Swing | null = null, horde: Horde | null = null;
  for (const a of w.actors) {
    if (!a.troop || !a.alive || a.seat || a.tow) continue;
    if (!awake(a)) { drift(w, a, a.kind !== 'drone'); continue; }
    if (!horde) { horde = hordeOf(w); gather(w); }
    swing ??= swinging(w);
    const { troop: rig } = a, def = defOf(a), frozen = a.status.has('frozen');
    if (rig.clingTo !== null) hang(w, a, swing);
    else {
      if (!frozen && (w.tick + a.id) % 4 === 0) keepApart(a, def, horde);
      if (rig.jet.lit) burn(w, a);
      else if (def.kind === 'drone' && !frozen && rig.state !== 'hit') fly(w, a, def, horde);
      else walk(w, a, def, frozen, horde);
    }
    // None of their weapons heat up, charge or reload, so there is nothing to step in between.
    if (rig.weapon && !frozen && a.intent.fire) stepWeapon(w, a, rig.weapon, def.weapon, a.intent.fire);
  }
}

function swinging(w: World): Swing {
  let s = swings.get(w);
  if (!s) swings.set(w, s = { yaw: 0, rate: 0, titan: -1 });
  const { body } = w.player.holder;
  s.rate = s.titan === body.id ? Math.abs(wrap(body.intent.yaw - s.yaw)) / DT : 0;
  s.titan = body.id; s.yaw = body.intent.yaw;
  return s;
}

/** Only gravity and whatever pushed it. */
function drift(w: World, a: Actor, falls: boolean): void {
  a.vel.y = falls ? a.vel.y - GRAVITY * w.gravity * DT : a.vel.y * 0.9;
  if (a.grounded || !falls) {
    const v = Math.hypot(a.vel.x, a.vel.z), k = v > SKID * DT ? 1 - (SKID * DT) / v : 0;
    a.vel.x *= k; a.vel.z *= k;
  }
  moveCapsule(w.solids, a);
}

/** Most of them have nothing that changes their speed. */
const quickness = (a: Actor): number =>
  a.status.size || a.fitted.length || a.holder.owned.length || a.holder.buffs.length ? stat(a.holder, 'move.speed') : 1;

function walk(w: World, a: Actor, def: EnemyDef, frozen: boolean, horde: Horde): void {
  const { intent, troop: rig, vel } = a, thrown = rig.state === 'thrown';
  if (frozen || thrown || rig.state === 'getup' || def.kind === 'drone') {
    const fall = vel.y, fast = Math.hypot(vel.x, vel.z);
    drift(w, a, true);
    // Thrown into a wall, or down from a height. Whoever threw it gets the credit.
    const hard = Math.max(a.grounded ? -fall : 0, a.wall ? fast - Math.hypot(vel.x, vel.z) : 0) - HARD;
    if (hard > 0) strike(w, w.player.holder, a, hard * BRUISE, { proc: 0, how: 'fall', cause: a.lastBlow?.cause ?? null });
    return;
  }
  a.yaw = turnTo(a.yaw, intent.yaw, TURN * DT);
  if (intent.dash) {
    // Never over an edge, however much it wants whoever just went that way.
    const x = -Math.sin(a.yaw), z = -Math.cos(a.yaw), { nav } = horde.map, fast = nav.count && nav.open(a.pos.x, a.pos.y, a.pos.z, x, z, 1.5) < 1 ? 0 : LUNGE;
    vel.x = x * fast; vel.z = z * fast;
  } else if (rig.state !== 'leap') {
    const speed = def.speed * rig.pace * quickness(a);
    let x = intent.moveX * speed + rig.apartX, z = intent.moveZ * speed + rig.apartZ;
    if (w.tick < rig.detourUntil) {
      const c = Math.cos(rig.detour), s = Math.sin(rig.detour);
      [x, z] = [x * c + z * s, z * c - x * s];
    } else if ((w.tick + a.id) % 40 === 0) unstick(w, a, Math.hypot(x, z) > 2);
    if (a.grounded && !x && !z && Math.abs(vel.x) + Math.abs(vel.z) < 0.01 && a.groundTicks > 20 && (w.tick + a.id) % 8) return;
    const dx = x - vel.x, dz = z - vel.z, d = Math.hypot(dx, dz), most = (a.grounded || a.wall ? GRIP : AIR) * DT, k = d > most ? most / d : 1;
    vel.x += dx * k; vel.z += dz * k;
    if (def.kind === 'swarm' && a.wall && intent.moveX * a.wall.normal.x + intent.moveZ * a.wall.normal.z < -0.2 && landsBehind(w, a)) {
      // Straight up it, leaning in so as not to lose touch.
      vel.y = CLIMB + GRAVITY * w.gravity * DT;
      vel.x -= a.wall.normal.x * 2; vel.z -= a.wall.normal.z * 2;
    } else if (a.grounded) mindTheEdge(w, a, horde);
  }
  vel.y -= GRAVITY * w.gravity * DT;
  moveCapsule(w.solids, a);
}

/** Is there anything under this step at all? */
const footing = (w: World, a: Actor, x: number, z: number): boolean => {
  const v = Math.hypot(x, z);
  if (v < 0.01) return true;
  const reach = 0.3 + v * 2 * DT;
  low.x = a.pos.x + (x / v) * reach; low.y = a.pos.y + a.step + 0.1; low.z = a.pos.z + (z / v) * reach;
  return w.solids.ray(low, DOWN, ABYSS) !== null;
};
/** Nobody walks off the world by themselves, whatever they wanted there. Someone thrown is out of luck. */
function mindTheEdge(w: World, a: Actor, horde: Horde): void {
  const { pos, vel } = a, { nav } = horde.map, n = nav.count ? nav.node(pos.x, pos.y, pos.z) : 0;
  if (!nav.count || (n >= 0 && !nav.rim[n]) || footing(w, a, vel.x, vel.z)) return;
  if (footing(w, a, vel.x, 0)) vel.z = 0;
  else if (footing(w, a, 0, vel.z)) vel.x = 0;
  else vel.x = vel.z = 0;
}

/** A climber goes over anything, except the railing with nothing on the other side. */
function landsBehind(w: World, a: Actor): boolean {
  low.x = a.pos.x - a.wall.normal.x * 2; low.y = a.pos.y + ABYSS; low.z = a.pos.z - a.wall.normal.z * 2;
  return w.solids.ray(low, DOWN, ABYSS * 2) !== null;
}

/** Pushing against something and getting nowhere: go sideways for a moment. */
function unstick(w: World, a: Actor, trying: boolean): void {
  const { troop: rig, pos } = a;
  if (trying && Math.hypot(pos.x - rig.stuckX, pos.z - rig.stuckZ) < 0.4 && a.vel.y <= 0.5) {
    rig.detourUntil = w.tick + 24;
    rig.detour = (w.rng.ai.next() < 0.5 ? -1 : 1) * 1.3;
  }
  rig.stuckX = pos.x; rig.stuckZ = pos.z;
}

const ROOMS = { trooper: 1.5, swarm: 0.85, drone: 3 } as const;
function gather(w: World): void {
  if (crowd.length < w.actors.length * EACH) crowd = new Float32Array(w.actors.length * EACH * 2);
  crowded = 0;
  for (const o of w.actors) {
    if (!o.alive || o.seat || (o.troop && o.troop.clingTo !== null)) continue;
    const i = crowded++ * EACH;
    crowd[i + X] = o.pos.x; crowd[i + Y] = o.pos.y; crowd[i + Z] = o.pos.z; crowd[i + ID] = o.id;
    // Big things are negative: everyone keeps out from under their feet, whatever the height.
    crowd[i + ROOM] = o.titan ? -o.radius : o.troop ? 0 : 0.9;
  }
}
/** Soldiers give each other room, and stay out from under a titan's feet if they can. */
function keepApart(a: Actor, def: EnemyDef, horde: Horde): void {
  const { troop: rig, pos } = a, room = ROOMS[def.kind], shy = a.radius + (def.kind === 'swarm' ? 0 : 0.8);
  let x = 0, z = 0;
  for (let i = 0; i < crowded * EACH; i += EACH) {
    const dx = pos.x - crowd[i + X], dz = pos.z - crowd[i + Z], needs = crowd[i + ROOM], big = needs < 0 ? shy - needs : needs || room;
    const q = dx * dx + dz * dz;
    if (q >= big * big || crowd[i + ID] === a.id || Math.abs(pos.y - crowd[i + Y]) > (needs < 0 ? 6 : 1.5)) continue;
    const d = Math.sqrt(q), push = (1 - d / big) * (needs < 0 ? 9 : 4);
    if (d > 0.02) { x += (dx / d) * push; z += (dz / d) * push; }
    // Exactly on top of each other: part by id, so both do not go the same way.
    else x += a.id < crowd[i + ID] ? push : -push;
  }
  const l = Math.hypot(x, z);
  let k = l > 5 ? 5 / l : l < 0.12 ? 0 : 1;
  // Not over an edge.
  if (k && a.grounded && horde.map?.nav.count && horde.map.nav.open(pos.x, pos.y, pos.z, x / l, z / l, 1.2) < 1) k = 0;
  rig.apartX = x * k; rig.apartZ = z * k;
}

function fly(w: World, a: Actor, def: EnemyDef, horde: Horde): void {
  const { intent, troop: rig, vel, pos } = a;
  a.yaw = turnTo(a.yaw, intent.yaw, TURN * DT);
  if (intent.dash) {
    const c = Math.cos(intent.pitch);
    vel.x = -Math.sin(intent.yaw) * c * DIVE; vel.y = Math.sin(intent.pitch) * DIVE; vel.z = -Math.cos(intent.yaw) * c * DIVE;
  } else {
    const speed = def.speed * rig.pace * quickness(a), floor = horde.target?.pos.y ?? pos.y - rig.height;
    // Something in the way: go over it.
    const up = a.wall ? 5 : Math.max(-4, Math.min(4, (floor + rig.height - pos.y) * 2.5));
    const dx = intent.moveX * speed + rig.apartX - vel.x, dy = up - vel.y, dz = intent.moveZ * speed + rig.apartZ - vel.z;
    const d = Math.hypot(dx, dy, dz), k = d > DRONE_ACCEL * DT ? (DRONE_ACCEL * DT) / d : 1;
    vel.x += dx * k; vel.y += dy * k; vel.z += dz * k;
  }
  moveCapsule(w.solids, a);
}

/** A jetpack carries him in a straight line and brakes in time. Dazed, he hangs in the straps while it lets him down. */
function burn(w: World, a: Actor): void {
  const { intent, troop: rig, vel, pos } = a, { jet } = rig, limp = rig.state === 'dazed', to = limp ? jet.land : jet.to;
  if (!limp) a.yaw = turnTo(a.yaw, intent.yaw, TURN * DT);
  const x = to.x - pos.x, y = to.y - (limp ? 0.8 : 0) - pos.y, z = to.z - pos.z, far = Math.hypot(x, y, z) || 1;
  const fast = Math.min(JET * Math.min(1, quickness(a)) * (limp ? LIMP : 1), far * 3);
  const dx = (x / far) * fast - vel.x, dy = (y / far) * fast - vel.y, dz = (z / far) * fast - vel.z, d = Math.hypot(dx, dy, dz), k = d > THRUST * DT ? (THRUST * DT) / d : 1;
  vel.x += dx * k; vel.y += dy * k; vel.z += dz * k;
  moveCapsule(w.solids, a);
  if (limp && a.grounded) light(w, a, false);
}

/** A climber on the player's titan. It crawls up to where it wants to chew, unless it is shaken, scraped or dashed off. */
function hang(w: World, a: Actor, swing: Swing): void {
  const { troop: rig } = a, t = w.player.holder.body, wall = (w.tick + a.id) % 5 === 0;
  if (t.id !== rig.clingTo || !t.titan) return letGo(w, a, 3);
  const angle = rig.clingAngle - t.yaw, ox = Math.sin(angle), oz = -Math.cos(angle), out = t.radius + 0.2;
  rig.clingHeight += Math.sign(rig.height - rig.clingHeight) * Math.min(2.5 * DT, Math.abs(rig.height - rig.clingHeight));
  a.pos.x = t.pos.x + ox * out; a.pos.y = t.pos.y + rig.clingHeight; a.pos.z = t.pos.z + oz * out;
  set(a.vel, t.vel);
  a.grounded = false; a.wall = null;
  a.yaw = a.intent.yaw = Math.atan2(ox, oz);
  a.intent.pitch = 0;
  rig.grip = Math.min(1.15, rig.grip + REGRIP * DT) - Math.max(0, swing.rate - SHAKE_FROM) * SHAKE * DT - (w.tick < t.titan.dashUntil ? 0.14 : 0);
  if (rig.grip <= 0) return letGo(w, a, 9);
  if (!wall) return;
  low.x = a.pos.x - 0.3; low.y = a.pos.y + 0.1; low.z = a.pos.z - 0.3;
  high.x = a.pos.x + 0.3; high.y = a.pos.y + 0.7; high.z = a.pos.z + 0.3;
  if (!insideSolid(w.solids.query(low, high, near), a.pos.x, a.pos.y + 0.4, a.pos.z, a.radius)) return;
  // Squashed between the hull and a wall.
  strike(w, w.player.holder, a, a.maxHp, { proc: 0, how: 'stomp' });
}
function letGo(w: World, a: Actor, speed: number): void {
  const { troop: rig, vel } = a;
  rig.clingTo = null;
  rig.token = null;
  enter(w, a, 'thrown');
  vel.x += Math.sin(a.yaw) * speed; vel.y = speed * 0.5; vel.z += Math.cos(a.yaw) * speed;
  // Clear of the hull, so it is not pushed through a wall behind it.
  moveCapsule(w.solids, a);
}
