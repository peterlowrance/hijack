// What the bot has seen, as opposed to what is true: only bodies in view, and
// only as they were a moment ago.
import type { SimEvent } from '../core/events';
import type { Actor, Kind } from '../core/types';
import { ticks } from '../core/tuning';
import type { World } from '../core/world';
import { canSteal } from '../player/steal';
import { wrap } from './hands';
import type { Skill } from './skills';

/** One enemy as the bot remembers it. */
export interface Seen {
  id: number; kind: Kind; def: string;
  /** Feet, where the bot believes it is now. */
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; height: number;
  /** In view at the moment, as far as the bot knows. */
  inView: boolean;
  /** Stunned, so it can be stolen. */
  kneeling: boolean; doomed: boolean; elite: boolean;
  /** Flashing: open to a glory kill. */
  dazed: boolean;
  /** Straight-line metres from the bot's own body. */
  range: number;
}
/** An attack that showed itself coming. */
export interface Danger { x: number; y: number; z: number; radius: number; who: number; at: number; used: boolean }

const LOOK_EVERY = 3, KEEP = 12, FORGET = ticks(5), FIELD_OF_VIEW = 1.0, FAR_SIGHT = 130, EARSHOT = 9;

/** The last few glances at one body. */
class Track {
  readonly tick = new Int32Array(KEEP).fill(-1);
  readonly at = new Float64Array(KEEP * 7);
  readonly flags = new Uint8Array(KEEP);
  n = 0; firstAt = 0; lastAt = -1; clear = false;
  constructor(readonly body: Actor) {}
}

export class Eyes {
  readonly seen: Seen[] = [];
  readonly dangers: Danger[] = [];
  private readonly tracks = new Map<number, Track>();
  private readonly pool = new Map<number, Seen>();
  private readonly from = { x: 0, y: 0, z: 0 };
  private readonly to = { x: 0, y: 0, z: 0 };
  /** Nothing has been in view since this tick. */
  private emptySince = 0;

  constructor(private readonly skill: Skill) {}

  forget(): void {
    this.tracks.clear(); this.pool.clear();
    this.seen.length = 0; this.dangers.length = 0; this.emptySince = 0;
  }

  /** Call every tick. */
  watch(w: World, events: readonly SimEvent[], yaw: number): void {
    const me = w.player.holder.body, delay = ticks(this.skill.reaction);
    for (const ev of events) if (ev.t === 'warn' || ev.t === 'pod') this.fear(ev.at, ev.radius, ev.t === 'warn' ? ev.who : 0, w.tick + delay);
    for (const m of w.marks) if (m.owner.team === 'enemy' && m.from === w.tick) this.fear(m.at, m.radius, 0, w.tick + delay);
    if (w.tick % LOOK_EVERY) return;
    this.from.x = me.pos.x; this.from.y = me.pos.y + me.eye; this.from.z = me.pos.z;
    for (const a of w.actors) {
      if (!a.alive || a.team !== 'enemy') continue;
      let t = this.tracks.get(a.id);
      // The costly question, whether a wall is in the way, is asked of a third of them at a time.
      if (t && (w.tick / LOOK_EVERY + a.id) % 3) { if (t.clear) this.glance(t, w); continue; }
      if (!t) this.tracks.set(a.id, t = new Track(a));
      const clear = this.canSee(w, a, yaw);
      if (clear && (t.lastAt < 0 || w.tick - t.lastAt > FORGET)) t.firstAt = w.tick;
      t.clear = clear;
      if (clear) this.glance(t, w);
    }
    this.recall(w, delay, me);
  }

  private fear(at: { x: number; y: number; z: number }, radius: number, who: number, when: number): void {
    if (this.dangers.length > 8) this.dangers.shift();
    this.dangers.push({ x: at.x, y: at.y, z: at.z, radius, who, at: when, used: false });
  }

  private canSee(w: World, a: Actor, yaw: number): boolean {
    const { from, to } = this, dx = a.pos.x - from.x, dz = a.pos.z - from.z, d = Math.hypot(dx, dz);
    if (d > FAR_SIGHT) return false;
    // Behind you is out of view, unless it is close enough to hear, or big enough to feel.
    if (d > EARSHOT * (a.boss ? 6 : a.titan ? 3 : 1) && Math.abs(wrap(Math.atan2(-dx, -dz) - yaw)) > FIELD_OF_VIEW) return false;
    // Nothing in any arena hides something that size.
    if (a.boss) return true;
    to.x = a.pos.x; to.y = a.pos.y + a.height * 0.8; to.z = a.pos.z;
    return w.solids.clear(from, to);
  }

  private glance(t: Track, w: World): void {
    const { body: a } = t, i = t.n++ % KEEP, at = t.at, o = i * 7;
    t.tick[i] = w.tick; t.lastAt = w.tick;
    at[o] = a.pos.x; at[o + 1] = a.pos.y; at[o + 2] = a.pos.z;
    at[o + 3] = a.vel.x; at[o + 4] = a.vel.y; at[o + 5] = a.vel.z; at[o + 6] = a.yaw;
    t.flags[i] = (a.kind === 'titan' && canSteal(w, a) ? 1 : 0) | (a.doomAt !== null ? 2 : 0) | (a.titan && a.fitted.length ? 4 : 0) | (w.tick < a.dazedUntil ? 8 : 0);
  }

  /** Rebuild `seen` from glances old enough to have sunk in. */
  private recall(w: World, delay: number, me: Actor): void {
    this.seen.length = 0;
    for (const [id, t] of this.tracks) {
      const a = t.body;
      if (!a.alive || a.team !== 'enemy' || w.tick - t.lastAt > FORGET + delay) { this.tracks.delete(id); this.pool.delete(id); continue; }
      if (w.tick - t.firstAt < delay) continue;
      let best = -1;
      for (let i = 0; i < KEEP; i++) if (t.tick[i] >= 0 && t.tick[i] <= w.tick - delay && (best < 0 || t.tick[i] > t.tick[best])) best = i;
      if (best < 0) continue;
      let s = this.pool.get(id);
      if (!s) this.pool.set(id, s = { id, kind: a.kind, def: a.def, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, height: a.height, inView: false, kneeling: false, doomed: false, elite: false, dazed: false, range: 0 });
      const o = best * 7, { at } = t, age = Math.min(w.tick - t.tick[best], delay + 20) / 60;
      // People do lead a target, up to a point.
      s.vx = at[o + 3]; s.vy = at[o + 4]; s.vz = at[o + 5];
      s.x = at[o] + s.vx * age; s.y = at[o + 1] + (a.kind === 'drone' || a.troop?.jet.lit ? s.vy * age : 0); s.z = at[o + 2] + s.vz * age;
      s.yaw = at[o + 6];
      s.inView = t.clear;
      s.kneeling = !!(t.flags[best] & 1); s.doomed = !!(t.flags[best] & 2); s.elite = !!(t.flags[best] & 4); s.dazed = !!(t.flags[best] & 8);
      s.range = Math.hypot(s.x - me.pos.x, s.y - me.pos.y, s.z - me.pos.z);
      this.seen.push(s);
    }
    if (this.seen.length) this.emptySince = w.tick;
    else if (w.tick - this.emptySince > 120) this.ask(w, me);
  }

  /** With nobody in sight for two seconds the screen marks whoever is left, and so does this. */
  private ask(w: World, me: Actor): void {
    let near: Actor | null = null, best = Infinity;
    for (const a of w.actors) {
      if (!a.alive || a.team !== 'enemy') continue;
      const d = Math.hypot(a.pos.x - me.pos.x, a.pos.z - me.pos.z);
      if (d < best) { best = d; near = a; }
    }
    if (!near) return;
    this.seen.push({
      id: near.id, kind: near.kind, def: near.def, x: near.pos.x, y: near.pos.y, z: near.pos.z, vx: 0, vy: 0, vz: 0, yaw: near.yaw, height: near.height,
      inView: false, kneeling: false, doomed: false, elite: false, dazed: false, range: best,
    });
  }
}
