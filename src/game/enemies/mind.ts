// What a brain in content/enemies can see and do. One Mind is reused for
// everybody, so a brain must not keep it. Nothing here moves a body: brains
// fill in `intent`, and move.ts acts on it.
import { gapTo } from '../collision/capsule';
import { Find } from '../core/find';
import { ticks } from '../core/tuning';
import type { Actor, EnemyDef, Intent } from '../core/types';
import { forward, vec, yawOf, type Vec } from '../core/vec';
import { eyeOf, out, type World } from '../core/world';
import type { Horde } from './horde';
import { FAR } from './nav';
import type { TokenKind, TroopRig } from './rig';

/** How many places somebody looking for cover considers, and how many of those it checks properly. */
const COVER_SEARCH = 280, COVER_LOOKS = 10, VIEW_SEARCH = 1600, VIEW_LOOKS = 14;

const FASTEST_LEAP = 16;

export const wrap = (a: number): number => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
/** Turn `from` towards `to` by at most `most` radians. */
export const turnTo = (from: number, to: number, most: number): number => {
  const d = wrap(to - from);
  return Math.abs(d) <= most ? to : wrap(from + Math.sign(d) * most);
};

/** Change what a body is visibly doing. `seconds` 0 means for as long as it lasts. */
export function show(w: World, a: Actor, id: string, seconds = 0, again = false): void {
  const { act } = a, long = ticks(seconds);
  if (!again && act.id === id && act.ticks === long) return;
  act.id = id; act.at = w.tick; act.ticks = long;
}

/** Start a jetpack, or put it out. Out in the air, he drops. */
export function light(w: World, a: Actor, lit: boolean): void {
  const { jet } = a.troop;
  if (jet.lit === lit) return;
  jet.lit = lit;
  out(w, { t: 'jet', who: a.id, stage: lit ? 'up' : 'out' });
}

export class Mind {
  body: Actor = null; target: Actor = null; intent: Intent = null; rig: TroopRig = null; def: EnemyDef = null;
  range = 0;
  /** This brain has said what the body is visibly doing. Otherwise it runs or stands. */
  shown = false;
  /** Seconds since this one last thought. */
  dt = 1 / 60;
  private readonly way = vec();

  constructor(readonly w: World, readonly horde: Horde) {}

  /** Look at the world through this body. */
  as(body: Actor, def: EnemyDef, dt: number): this {
    const { target } = this.horde, rig = body.troop;
    this.body = body; this.def = def; this.rig = rig; this.intent = body.intent; this.target = target;
    this.shown = false; this.dt = dt;
    this.range = Math.hypot(target.pos.x - body.pos.x, target.pos.y - body.pos.y, target.pos.z - body.pos.z);
    if (this.w.tick >= rig.lookAt) {
      // Spread out by id, so they do not all look on the same tick.
      rig.lookAt = this.w.tick + (rig.lookAt ? 7 : 1 + (body.id % 7));
      rig.sees = this.canSee(target);
      if (rig.sees) rig.seenAt = this.w.tick;
    }
    return this;
  }
  private canSee(target: Actor): boolean {
    const eye = eyeOf(this.body), { x, y, z } = target.pos;
    return this.w.solids.clear(eye, { x, y: y + target.eye, z }) || (!!target.titan && this.w.solids.clear(eye, { x, y: y + target.height * 0.45, z }));
  }

  get find(): Find { return new Find(this.w, this.body.holder); }
  /** Seconds in this state. */
  get time(): number { return (this.w.tick - this.rig.since) / 60; }
  get seesTarget(): boolean { return this.rig.sees; }
  /** Seconds since the target was last in sight. */
  get lostFor(): number { return this.rig.sees ? 0 : (this.w.tick - this.rig.seenAt) / 60; }
  random(): number { return this.w.rng.ai.next(); }

  // ---------- moving ----------

  /** Direction to walk to reach the target around walls. */
  get path(): Vec {
    const { rig, body, way, w } = this;
    if (w.tick >= rig.pathAt) { rig.pathAt = w.tick + 6; this.findPath(); }
    way.x = rig.pathX; way.z = rig.pathZ;
    return way;
  }
  private findPath(): void {
    const { rig, body, target, horde: { map } } = this, { nav } = map, field = rig.flanking && map.behind.ready ? map.behind : map.toward;
    let x = target.pos.x, z = target.pos.z, cut = false;
    if (field.ready) {
      const n = nav.nearest(body.pos.x, body.pos.y, body.pos.z, 2);
      if (n >= 0 && field.dist[n] < FAR && field.via[n] >= 0) {
        // Look one node past the next, unless that would cut a corner over an edge.
        const next = field.via[n], past = field.via[next], to = past >= 0 && nav.straight(n, next, past) ? past : next;
        x = nav.x[to]; z = nav.z[to];
      } else if (n >= 0 && field.dist[n] === 32 && !nav.main[field.goal]) { rig.pathX = rig.pathZ = 0; return; }
      else if (n >= 0 && field.dist[n] === FAR) {
        if (nav.main[n]) field.short = true;
        cut = true;
      }
    }
    const dx = x - body.pos.x, dz = z - body.pos.z, d = Math.hypot(dx, dz) || 1;
    // Right above the target, on top of something no map knows: any edge will do.
    if (d < 2 && body.pos.y - target.pos.y > 2.5) { rig.pathX = -Math.sin(body.yaw); rig.pathZ = -Math.cos(body.yaw); return; }
    rig.pathX = dx / d; rig.pathZ = dz / d;
    // No way there, such as from an island in the sky: as near as the floor goes, and shoot whoever comes past.
    if (cut && nav.open(body.pos.x, body.pos.y, body.pos.z, rig.pathX, rig.pathZ, 1.5) < 1) rig.pathX = rig.pathZ = 0;
  }
  /** Go towards the target around walls, or round behind it if that is this soldier's job. Faces where it goes. */
  walk(pace = 1): void {
    const p = this.path;
    this.go(p.x, p.z, pace);
    this.faceMove();
  }
  go(x: number, z: number, pace = 1): void {
    this.intent.moveX = x; this.intent.moveZ = z;
    this.rig.pace = pace;
  }
  faceMove(): void {
    const { intent } = this;
    if (intent.moveX || intent.moveZ) intent.yaw = Math.atan2(-intent.moveX, -intent.moveZ);
    intent.pitch = 0;
  }
  /** Straight towards the target (1), away (-1), or sideways, without falling off anything. */
  shuffle(ahead: number, side: number, pace = 1): void {
    const { body, target, horde: { map: { nav } } } = this;
    const dx = target.pos.x - body.pos.x, dz = target.pos.z - body.pos.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
    const x = fx * ahead - fz * side, z = fz * ahead + fx * side, l = Math.hypot(x, z);
    if (l < 0.01) return;
    if (nav.count && nav.open(body.pos.x, body.pos.y, body.pos.z, x / l, z / l, 1.5) < 1) { this.rig.side *= -1; return; }
    this.go(x / l, z / l, pace);
  }
  /** Run from something, whichever open way leads away best. */
  flee(from: Vec, pace: number): void {
    const { body, rig, w, horde: { map: { nav } } } = this;
    if (w.tick >= rig.pathAt) {
      rig.pathAt = w.tick + 9;
      const away = Math.atan2(body.pos.z - from.z, body.pos.x - from.x) + (this.random() - 0.5) * 1.6;
      let best = -Infinity;
      for (let i = 0; i < 8; i++) {
        const a = away + (i * Math.PI) / 4, x = Math.cos(a), z = Math.sin(a), open = nav.count ? nav.open(body.pos.x, body.pos.y, body.pos.z, x, z, 4) : 4;
        const score = Math.cos((i * Math.PI) / 4) * 4 + open;
        if (score > best) { best = score; rig.pathX = x; rig.pathZ = z; }
      }
    }
    this.go(rig.pathX, rig.pathZ, pace);
    this.faceMove();
  }

  /** Find the nearest spot the target cannot see. Then call `follow` until it says you are there. */
  takeCover(): boolean {
    const { horde, w, rig, body, target } = this;
    if (horde.searchedAt === w.tick || !horde.map.nav.count) return false;
    horde.searchedAt = w.tick;
    const { nav } = horde.map, eye = eyeOf(target);
    let looks = 0;
    const accept = (n: number, start: number): boolean => {
      if (!nav.hides[n] || looks >= COVER_LOOKS) return false;
      const x = nav.x[n], z = nav.z[n], d = Math.hypot(x - target.pos.x, z - target.pos.z);
      if (d < 7 || d > 34 || Math.hypot(x - nav.x[start], z - nav.z[start]) < 1.5 || this.claimed(x, z)) return false;
      looks++;
      return !w.solids.clear(eye, { x, y: nav.y[n] + 1.1, z });
    };
    rig.routeAt = 0;
    rig.routeLength = nav.seek(nav.nearest(body.pos.x, body.pos.y, body.pos.z, 2), COVER_SEARCH, accept, rig.route);
    return rig.routeLength > 0;
  }
  /** Find somewhere with a clear view of the target from at least `far` metres. */
  findView(far: number, most: number): boolean {
    const { horde, w, rig, body, target } = this;
    if (horde.searchedAt === w.tick || !horde.map.nav.count) return false;
    horde.searchedAt = w.tick;
    const { nav } = horde.map, at = { x: target.pos.x, y: target.pos.y + target.eye, z: target.pos.z };
    let looks = 0;
    const accept = (n: number, start: number): boolean => {
      const x = nav.x[n], z = nav.z[n], d = Math.hypot(x - at.x, z - at.z);
      // Every seventh node is plenty to choose from.
      if (n % 7 || d < far || d > most || looks >= VIEW_LOOKS || Math.hypot(x - nav.x[start], z - nav.z[start]) < 6 || this.claimed(x, z)) return false;
      looks++;
      return w.solids.clear(at, { x, y: nav.y[n] + 1.6, z });
    };
    rig.routeAt = 0;
    rig.routeLength = nav.seek(nav.nearest(body.pos.x, body.pos.y, body.pos.z, 2), VIEW_SEARCH, accept, rig.route);
    return rig.routeLength > 0;
  }
  /** Find somewhere within `reach` of a body with a clear line to its chest. Then call `follow`. */
  findNear(to: Actor, reach: number): boolean {
    const { horde, w, rig, body } = this;
    if (horde.searchedAt === w.tick || !horde.map.nav.count) return false;
    horde.searchedAt = w.tick;
    const { nav } = horde.map, chest = { x: to.pos.x, y: to.pos.y + to.height * 0.6, z: to.pos.z }, room = to.radius + 3;
    let looks = 0;
    const accept = (n: number): boolean => {
      const x = nav.x[n], z = nav.z[n], d = Math.hypot(x - chest.x, z - chest.z);
      if (d > reach || d < room || looks >= VIEW_LOOKS || this.claimed(x, z)) return false;
      looks++;
      return w.solids.clear(chest, { x, y: nav.y[n] + 1.5, z });
    };
    rig.routeAt = 0;
    rig.routeLength = nav.seek(nav.nearest(body.pos.x, body.pos.y, body.pos.z, 2), VIEW_SEARCH, accept, rig.route);
    return rig.routeLength > 0;
  }
  /** The nearest titan of ours within `far` metres that a repair would do any good; within beam range it must be in plain sight. */
  patient(far: number): Actor | null {
    const { w, body } = this, eye = eyeOf(body);
    let best: Actor | null = null, near = far;
    for (const t of w.actors) {
      if (t.kind !== 'titan' || !t.alive || t.team !== body.team || t.doomAt !== null || (t.hp > t.maxHp * 0.97 && w.tick >= t.kneelUntil) || t.act.id === 'drop') continue;
      const d = Math.hypot(t.pos.x - body.pos.x, t.pos.y - body.pos.y, t.pos.z - body.pos.z);
      if (d < near && (far === Infinity || w.solids.clear(eye, { x: t.pos.x, y: t.pos.y + t.height * 0.6, z: t.pos.z }))) { near = d; best = t; }
    }
    return best;
  }
  /** Turn to somebody other than the target. */
  lookAt(to: Actor, rate = 9): void {
    const { rig, body } = this;
    rig.aimX = to.pos.x - body.pos.x; rig.aimZ = to.pos.z - body.pos.z; rig.aimY = to.pos.y + to.height * 0.6 - body.pos.y - body.eye;
    this.track(rate);
  }
  private claimed(x: number, z: number): boolean {
    for (const o of this.horde.troops) {
      const { route, routeLength: n } = o.troop;
      if (n && o !== this.body && Math.hypot(route[n * 2 - 2] - x, route[n * 2 - 1] - z) < 1.4) return true;
    }
    return false;
  }
  /** Walk the route found by the two above. True once there. */
  follow(pace = 1): boolean {
    const { rig, body: { pos } } = this;
    const last = rig.routeLength - 1;
    while (rig.routeAt <= last && Math.hypot(rig.route[rig.routeAt * 2] - pos.x, rig.route[rig.routeAt * 2 + 1] - pos.z) < (rig.routeAt < last ? 0.7 : 0.3)) rig.routeAt++;
    if (rig.routeAt > last) return true;
    const dx = rig.route[rig.routeAt * 2] - pos.x, dz = rig.route[rig.routeAt * 2 + 1] - pos.z, d = Math.hypot(dx, dz);
    this.go(dx / d, dz / d, pace);
    this.faceMove();
    return false;
  }
  /** Give up the spot, so somebody else may have it. */
  leaveSpot(): void { this.rig.routeLength = 0; }

  // ---------- aiming ----------

  /**
   * Work out where to shoot. `lead` 1 aims where a moving target will be, 0 at
   * where it is. `feet` aims at the ground it stands on.
   */
  sight(speed: number, lead: number, feet = false): void {
    const { rig, body, target } = this, t = (Math.hypot(target.pos.x - body.pos.x, target.pos.z - body.pos.z) / speed) * lead;
    rig.aimX = target.pos.x + target.vel.x * t - body.pos.x;
    rig.aimZ = target.pos.z + target.vel.z * t - body.pos.z;
    rig.aimY = target.pos.y + (feet ? 0.1 : target.height * 0.55) - body.pos.y - body.eye;
  }
  /** Turn the aim towards where `sight` said, by at most `rate` radians a second. Returns how far off it still is. */
  track(rate = Infinity): number {
    const { rig, intent } = this;
    const yaw = Math.atan2(-rig.aimX, -rig.aimZ) + rig.errorYaw, pitch = Math.atan2(rig.aimY, Math.hypot(rig.aimX, rig.aimZ)) + rig.errorPitch;
    intent.yaw = turnTo(intent.yaw, yaw, rate * this.dt);
    intent.pitch = turnTo(intent.pitch, pitch, rate * this.dt);
    return Math.max(Math.abs(wrap(yaw - intent.yaw)), Math.abs(pitch - intent.pitch));
  }
  /** Look at the target. */
  face(rate = 12): number {
    this.sight(Infinity, 0);
    return this.track(rate);
  }
  /** Settle how badly the next shots miss, in radians, and how much of the target's movement they allow for. */
  wobble(most: number, lead = 0): void {
    const { rig } = this;
    rig.errorYaw = (this.random() * 2 - 1) * most;
    rig.errorPitch = (this.random() * 2 - 1) * most * 0.6;
    rig.lead = lead * this.random();
  }
  steady(): void { this.rig.errorYaw = this.rig.errorPitch = 0; }
  /** Metres between this body and the target's surface. */
  gap(): number {
    const { pos, height } = this.body;
    return gapTo(this.target, { x: pos.x, y: pos.y + height / 2, z: pos.z }) - this.body.radius;
  }

  // ---------- attacking ----------

  /** Ask for a turn to attack. Keep asking every tick; it is yours for `seconds` once this says yes. Give it back with `done`. */
  mayAttack(kind: TokenKind, seconds: number): boolean {
    const { rig, w, target } = this;
    if (rig.token === kind) return true;
    // Nobody shoots the moment they arrive, or at someone who cannot be hurt.
    if (w.tick - rig.born < 50 || w.tick < target.safeUntil) return false;
    if (rig.wants !== kind || rig.wantedAt < w.tick - 60) rig.askedAt = w.tick;
    rig.wants = kind; rig.wantsFor = seconds; rig.wantedAt = w.tick;
    return false;
  }
  done(): void {
    this.rig.token = this.rig.wants = null;
    this.steady();
  }
  /**
   * Show an attack coming, once per state. `radius` draws the danger on the
   * ground at `at`; leave both out for an attack straight along the aim.
   */
  warn(seconds: number, radius = 0, at?: Vec): void {
    const { rig, w, body, intent } = this;
    if (rig.warnedAt === rig.since) return;
    rig.warnedAt = rig.since;
    rig.warnUntil = w.tick + ticks(seconds);
    out(w, { t: 'warn', who: body.id, seconds, at: at ? { x: at.x, y: at.y, z: at.z } : eyeOf(body), aim: forward(intent.yaw, intent.pitch), radius });
  }
  show(id: string, seconds = 0): void { this.shown = true; show(this.w, this.body, id, seconds); }

  /** There is something to land on at the target's height or below. */
  floorAt(x: number, z: number): boolean {
    const { nav } = this.horde.map;
    return !nav.count || nav.nearest(x, this.target.pos.y + 1, z, 2) >= 0;
  }
  /** Throw the whole body at a point so that it lands there after about `seconds`. */
  spring(x: number, y: number, z: number, seconds: number, gravity: number): void {
    const { body: { pos, vel }, body } = this;
    vel.x = (x - pos.x) / seconds; vel.z = (z - pos.z) / seconds;
    const fast = Math.hypot(vel.x, vel.z) / FASTEST_LEAP;
    if (fast > 1) { vel.x /= fast; vel.z /= fast; }
    vel.y = (y - pos.y) / seconds + (gravity * this.w.gravity * seconds) / 2;
    body.grounded = false;
    this.intent.yaw = yawOf(vel);
  }
  /** Grab hold of the target's hull where it was touched. */
  cling(): void {
    const { body, target, rig } = this, dx = body.pos.x - target.pos.x, dz = body.pos.z - target.pos.z;
    rig.clingTo = target.id;
    // Body space: 0 is the front, and turning left makes the same spot on the hull a smaller angle.
    rig.clingAngle = wrap(Math.atan2(dx, -dz) + target.yaw + (this.random() - 0.5));
    rig.clingHeight = Math.min(target.height - 1, Math.max(0.6, body.pos.y - target.pos.y));
    rig.height = 2 + this.random() * 3;
    rig.grip = 0.75 + this.random() * 0.4;
  }
}
