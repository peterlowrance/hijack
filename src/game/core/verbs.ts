// Everything an upgrade, weapon or ult can do. Each verb already knows what
// caused it, and tells the view what to draw.
import { strain } from './guard';
import { middle } from '../collision/capsule';
import { cast, shielded, type Hit } from '../collision/cast';
import { heal, hurtSolid, strike } from './damage';
import { magOf } from './firing';
import { foes } from './holder';
import { stat } from './stats';
import { applyStatus, clearStatus } from './status';
import { Content } from './registry';
import { plan, tell } from './triggers';
import { DT, LIMITS, ticks } from './tuning';
import type { Actor, Cause, Holder, How, Land } from './types';
import { add, copy, dist, dot, norm, scale, sub, turn, vec, type Vec } from './vec';
import type { BlowAction, Element, StatId, StatusId } from './vocab';
import { out, type World, type Zone } from './world';

export interface Made {
  cause: Cause;
  action: BlowAction | null;
  element: Element | null;
  /** Upgrade or weapon id, for the view. */
  source: string | null;
  /** What a missed shot does to breakable scenery. */
  wreck?: number;
  lastInMag?: boolean;
}

export interface ShootOptions {
  speed: number; seconds?: number; radius?: number; gravity?: number; bounces?: number;
  /** How many bodies it goes through before stopping. */
  pierce?: number;
  /** Target is null when it met a wall or a shield, or ran out. */
  land: Land;
}

export class Verbs {
  /** Inside the `land` of one of its own shots. */
  private landing = false;
  constructor(private readonly w: World, private readonly h: Holder, private readonly made: Made) {}

  private get tag() {
    return { by: this.h.body.id, source: this.made.source, element: this.made.element };
  }

  // ---------- damage ----------

  /**
   * Hurt one enemy. `proc` is 1 unless you say otherwise; 0 is a copy or damage
   * over time, which sets off no `hit`. Each link in a chain of upgrades halves it.
   */
  hit(target: Actor, amount: number, o: { proc?: number; spread?: number; at?: Vec; weak?: boolean; push?: Vec; how?: How } = {}): void {
    const { cause, action, element, source, lastInMag } = this.made;
    const depth = cause?.depth ?? 0, proc = (o.proc ?? 1) * 0.5 ** depth;
    strike(this.w, this.h, target, amount, { action, element, source, lastInMag, ...o, proc: depth && proc < LIMITS.leastProc ? 0 : proc, cause });
  }

  /** A blast. Goes round cover, breaks scenery, and returns who it struck. */
  burst(at: Vec, size: number, amount: number, o: { proc?: number; push?: number; not?: Actor[] } = {}): Actor[] {
    const radius = size * stat(this.h, 'blast.radius');
    const struck = foes(this.w, this.h, at, radius).filter((a) => !o.not?.includes(a)).slice(0, LIMITS.targets);
    for (const t of struck) {
      const push = o.push ? scale(norm(sub(middle(t), at)), o.push) : undefined;
      this.hit(t, amount, { proc: o.proc ?? 0, spread: struck.length, push, how: 'blast' });
    }
    const reach = vec(radius, radius, radius);
    for (const s of this.w.solids.query(sub(at, reach), add(at, reach))) {
      if (s.hp !== undefined) hurtSolid(this.w, s.id, amount, sub(s.c, at));
    }
    out(this.w, { t: 'burst', at: copy(at), radius, ...this.tag });
    return struck;
  }

  /** Everything in front, up to `angle` radians off the aim. Flames and blades. Stopped by walls and shields. */
  cone(at: Vec, aim: Vec, o: { range: number; angle: number; amount: number; proc?: number }): Actor[] {
    const dir = norm(aim), reached = foes(this.w, this.h, at, o.range)
      .filter((a) => dot(norm(sub(middle(a), at)), dir) >= Math.cos(o.angle) && this.w.solids.clear(at, middle(a)));
    const struck = reached.filter((a) => !shielded(this.w, a, at));
    for (const t of reached) if (!struck.includes(t)) { out(this.w, { t: 'blocked', who: t.id, at: middle(t), deflected: false }); if (this.h.isPlayer) strain(this.w, t, o.amount, at); }
    for (const t of struck) this.hit(t, o.amount, { proc: o.proc, spread: struck.length });
    out(this.w, { t: 'cone', at: copy(at), aim: dir, range: o.range, angle: o.angle, ...this.tag });
    return struck;
  }

  // ---------- shots ----------

  /**
   * An instant shot. Returns everything it met; a wall or shield comes last, with no target. Does no damage by itself.
   * With `breach`, a shield is only a part of whoever holds it: the shot counts as a hit on them, and `pierce` takes it further.
   */
  ray(from: Vec, aim: Vec, o: { range: number; radius?: number; pierce?: number; breach?: boolean }): Hit[] {
    const p = plan(this.w, this.h, 'shot', { action: this.made.action, homing: 0, count: 1, pierce: o.pierce ?? 0, speed: Infinity }, this.made.cause);
    return fan(aim, p.count).flatMap((dir) => {
      // An instant shot cannot bend, so homing makes it more forgiving instead.
      const hits = cast(this.w, from, add(from, dir, o.range), { team: this.h.team, radius: (o.radius ?? 0) + p.homing * 0.15, pierce: p.pierce, breach: o.breach });
      const last = hits[hits.length - 1];
      if (last?.solid != null) hurtSolid(this.w, last.solid, this.made.wreck ?? 0, dir);
      if (last?.shield) { out(this.w, { t: 'blocked', who: last.shield.id, at: last.at, deflected: false }); if (this.h.isPlayer) strain(this.w, last.shield, this.made.wreck ?? 0, from); }
      out(this.w, { t: 'tracer', from: copy(from), to: last?.at ?? add(from, dir, o.range), ...this.tag });
      return hits;
    });
  }

  /** Another round of the same pull leaves the gun: heard, seen and felt like the first, but it costs nothing and upgrades do not count it as a shot. */
  fired(at: Vec, aim: Vec, nth: number): void {
    out(this.w, { t: 'fired', weapon: this.made.source ?? '', at: copy(at), aim: copy(aim), lastInMag: false, nth, by: this.h.body.id, source: null, element: null });
  }

  /** A projectile. */
  shoot(from: Vec, aim: Vec, o: ShootOptions): void {
    const p = plan(this.w, this.h, 'shot', { action: this.made.action, homing: 0, count: 1, pierce: o.pierce ?? 0, speed: o.speed }, this.made.cause);
    // Upgrades that split a shot do not split what it throws out where it lands as well.
    for (const dir of fan(aim, this.landing ? 1 : p.count)) {
      if (this.w.shots.length >= LIMITS.shots) this.w.shots.shift();
      this.w.shots.push({
        id: this.w.nextId++, look: this.made.source ?? '', element: this.made.element,
        pos: copy(from), prev: copy(from), vel: scale(dir, p.speed), until: this.w.tick + ticks(o.seconds ?? 3), owner: this.h,
        radius: o.radius ?? 0.2, gravity: o.gravity ?? 0, homing: p.homing, pierce: p.pierce, bounces: o.bounces ?? 0, struck: new Set(), weight: this.made.wreck ?? 0,
        land: this.onLanding(o.land),
      });
    }
  }
  /** For a moment every shot that meets your body is stopped, and projectiles fly back where you are looking, now yours. */
  deflect(o: { seconds: number; land: Land }): void {
    this.h.body.deflect = { until: this.w.tick + ticks(o.seconds), element: this.made.element, land: this.onLanding(o.land) };
  }
  private onLanding(land: Land): Land {
    return (target, at, weak, part) => {
      if (!target) this.wreckNear(at);
      this.landing = true;
      land(target, at, weak, part);
      this.landing = false;
    };
  }
  private wreckNear(at: Vec): void {
    const r = vec(0.1, 0.1, 0.1);
    for (const s of this.w.solids.query(sub(at, r), add(at, r))) hurtSolid(this.w, s.id, this.made.wreck ?? 0);
  }

  // ---------- elements ----------

  /** Lightning from one enemy to the next, never the same one twice. Each one is hit, with `proc` 1 unless you say otherwise, and shocked. */
  arc(from: Actor, o: { jumps: number; range: number; amount: number; proc?: number }): Actor[] {
    const p = plan(this.w, this.h, 'arc', { jumps: o.jumps, range: o.range }, this.made.cause), seen = [from];
    for (let i = 0; i < Math.min(p.jumps, LIMITS.arcJumps); i++) {
      const last = seen[seen.length - 1], next = foes(this.w, this.h, middle(last), p.range).find((a) => !seen.includes(a));
      if (!next) break;
      out(this.w, { t: 'arc', from: middle(last), to: middle(next), ...this.tag });
      this.hit(next, o.amount, { proc: o.proc });
      this.apply(next, 'shocked');
      seen.push(next);
    }
    return seen.slice(1);
  }

  /** Give a status. With `buildup` it takes several goes; 1 is one clean hit's worth. */
  apply(target: Actor | readonly Actor[], id: StatusId, o: { seconds?: number; buildup?: number } = {}): void {
    for (const t of [target].flat() as Actor[]) applyStatus(this.w, this.h, t, id, o, this.made);
  }

  /** Break frozen enemies. Anything not frozen is left alone. */
  shatter(targets: readonly Actor[], amount: number): void {
    for (const t of targets) {
      if (!clearStatus(this.w, t, 'frozen')) continue;
      tell(this.w, this.h, 'shatter', { target: t, at: copy(t.pos) }, this.made.cause);
      out(this.w, { t: 'shatter', target: t.id, at: copy(t.pos), ...this.tag });
      this.hit(t, amount, { proc: 0 });
    }
  }

  /** Mark enemies as pulled and drag the small ones to a point. */
  pull(at: Vec, o: { radius: number; speed?: number; only?: readonly Actor[] }): Actor[] {
    const p = plan(this.w, this.h, 'pull', { radius: o.radius, speed: o.speed ?? 14 }, this.made.cause);
    const got = (o.only ?? foes(this.w, this.h, at, p.radius)).filter((t) => t.alive).slice(0, LIMITS.targets);
    for (const t of got) {
      this.apply(t, 'pulled');
      if (t.size === 'infantry' || t.size === 'pilot') t.tow = { to: copy(at), speed: p.speed, stopAt: 1.2, until: this.w.tick + ticks(0.8) };
    }
    out(this.w, { t: 'pull', at: copy(at), radius: p.radius, ...this.tag });
    if (got.length) tell(this.w, this.h, 'pull', { targets: got, at: copy(at) }, this.made.cause);
    return got;
  }

  /** Winch two bodies together. The lighter one moves, whoever fired. */
  reel(a: Actor, b: Actor, o: { speed: number; stopAt: number; seconds: number }): void {
    const [light, heavy] = a.mass <= b.mass ? [a, b] : [b, a];
    light.tow = { to: heavy, speed: o.speed, stopAt: o.stopAt, until: this.w.tick + ticks(o.seconds) };
    out(this.w, { t: 'tether', a: a.id, b: b.id, seconds: o.seconds, ...this.tag });
  }

  /**
   * An area, on the ground or following a body, that acts on enemies inside it.
   * Give it a `drift` in metres per second to make it wander, and steer it by changing `drift` on what comes back.
   */
  zone(at: Vec | Actor, o: { radius: number; seconds: number; every?: number; drift?: Vec; inside: (them: Actor[]) => void }): Zone {
    if (this.w.zones.length >= LIMITS.zones) this.w.zones.shift();
    const follow = 'holder' in at ? at : null;
    const zone: Zone = {
      id: this.w.nextId++, look: this.made.source ?? '', element: this.made.element, at: copy(follow ? follow.pos : (at as Vec)), follow, drift: o.drift ? copy(o.drift) : null,
      radius: o.radius, until: this.w.tick + ticks(o.seconds), every: Math.max(1, ticks(o.every ?? 0.5)), nextAt: this.w.tick, owner: this.h, inside: o.inside,
    };
    this.w.zones.push(zone);
    return zone;
  }

  /** Show that something is about to happen here: a circle on the ground, or round a body. It does nothing by itself. */
  mark(at: Vec | Actor, radius: number, seconds: number): void {
    const { w, made } = this, follow = 'holder' in at ? at : null;
    if (w.marks.length >= LIMITS.marks) w.marks.shift();
    w.marks.push({
      id: w.nextId++, look: made.source ?? '', element: made.element, at: copy(follow ? follow.pos : (at as Vec)), follow,
      radius, from: w.tick, until: w.tick + ticks(seconds), owner: this.h,
    });
  }

  // ---------- yourself ----------

  /** A timed change to one of your own numbers. Each call adds a stack, up to `max`. Upgrades only. */
  buff(id: StatId, o: { mul?: number; add?: number; seconds: number; max?: number }): void {
    const from = this.made.cause?.up;
    if (!from) throw new Error('buff() needs an upgrade: a weapon cannot change stats');
    const had = this.h.buffs.find((b) => b.from === from && b.stat === id), until = this.w.tick + ticks(o.seconds);
    if (had) { had.stacks = Math.min(o.max ?? 1, had.stacks + 1); had.until = until; }
    else this.h.buffs.push({ from, stat: id, mul: o.mul ?? 1, add: o.add ?? 0, stacks: 1, until });
  }
  heal(amount: number): void {
    heal(this.w, this.h, amount, this.made.source);
  }
  /** Every gun you carry is full again. */
  reload(): void {
    if (!this.h.isPlayer) return;
    for (const g of this.w.player.guns) { g.ammo = magOf(this.h, Content.weapons.get(g.id)); g.reloadUntil = 0; }
  }
  /** Dash again at once, on foot or in a titan. */
  refillDash(): void {
    const { titan } = this.h.body;
    if (titan) titan.dashReadyAt = this.w.tick;
    else if (this.h.isPlayer) this.w.player.dashes = 0;
  }
  /** What your body is seen doing for a while, such as winding up. Only the view cares. */
  pose(id: string, seconds: number): void {
    this.h.body.act = { id, at: this.w.tick, ticks: ticks(seconds) };
  }
  launch(target: Actor, velocity: Vec): void {
    target.vel = copy(velocity);
    target.grounded = false;
  }
  after(seconds: number, run: () => void): void {
    this.w.timers.push({ at: this.w.tick + ticks(seconds), owner: this.h, source: this.made.source ?? null, run });
  }
}

/** One direction, or several spread three degrees apart. */
function fan(aim: Vec, count: number): Vec[] {
  const dir = norm(aim);
  return Array.from({ length: count }, (_, i) => turn(dir, (i - (count - 1) / 2) * 0.052));
}

/** Turn a shot towards the nearest enemy roughly ahead of it. */
export function steer(w: World, s: World['shots'][number]): void {
  const speed = Math.sqrt(dot(s.vel, s.vel)), dir = scale(s.vel, 1 / speed);
  let best: Vec | null = null, near = 40;
  for (const a of w.actors) {
    if (!a.alive || a.seat || a.team === s.owner.team || s.struck.has(a.id)) continue;
    const to = middle(a), d = dist(s.pos, to);
    if (d < near && dot(norm(sub(to, s.pos)), dir) > 0.5) { near = d; best = to; }
  }
  if (!best) return;
  const want = norm(sub(best, s.pos)), angle = Math.acos(Math.min(1, dot(dir, want)));
  if (angle > 1e-4) s.vel = scale(norm(add(dir, sub(want, dir), Math.min(1, (s.homing * DT) / angle))), speed);
}
