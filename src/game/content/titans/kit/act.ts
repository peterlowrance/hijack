// What several titans do with their bodies: charge, leap, plant their feet, blow things up.
import type { Find } from '../../../core/find';
import type { Actor, Tow } from '../../../core/types';
import { add, copy, dist, dot, scale, sub, vec, type Vec } from '../../../core/vec';
import type { Verbs } from '../../../core/verbs';
import { flat } from './aim';

export interface Doing { do: Verbs; find: Find; body: Actor }

const TICK = 1 / 60;
export const big = (t: Actor): boolean => t.size === 'titan' || t.size === 'boss';

/** What a hit here is worth. The numbers that wreck a titan would erase a person, so a pilot caught on foot takes their own amount. */
export const against = (find: Find, at: Vec, radius: number, damage: number, pilot: number): number =>
  find.near(at, radius, 1)[0]?.size === 'pilot' ? pilot : damage;

export function blast(u: Pick<Doing, 'do' | 'find'>, at: Vec, radius: number, damage: number, pilot: number, o: { proc?: number; push?: number; not?: Actor[] } = {}): Actor[] {
  return u.do.burst(at, radius, against(u.find, at, radius, damage, pilot), o);
}

/** Flames stack on machines. A person only ever burns once at a time. */
export function ignite(u: Pick<Doing, 'do' | 'find'>, them: readonly Actor[]): void {
  for (const t of them) if (t.size !== 'pilot' || !u.find.has(t, 'burning')) u.do.apply(t, 'burning');
}

/** True for as long as whoever started this is still driving. */
export function sameDriver(body: Actor): () => boolean {
  const { holder } = body;
  return () => body.alive && body.holder === holder && holder.body === body;
}

/** Carry the body to a point, past its own walking. Lasts until it arrives, `stopTow`, or somebody's harpoon takes over. */
function tow(body: Actor, to: Vec, speed: number): Tow {
  return (body.tow = { to, speed, stopAt: 0.1, until: Infinity });
}
function stopTow(body: Actor, mine: Tow): void {
  if (body.tow !== mine) return;
  body.tow = null;
  body.vel = scale(body.vel, 0.25);
}

/** Feet dug in, leaning back a hand's width. */
export function plant({ do: act, body }: Doing, seconds: number): void {
  const mine = sameDriver(body);
  const held = tow(body, add(body.pos, vec(Math.sin(body.yaw), 0, Math.cos(body.yaw)), 2), 0.3);
  act.after(seconds, () => { if (mine()) stopTow(body, held); });
}

/** How far it can run before the floor ends, and where that is. */
function track(find: Find, from: Vec, dir: Vec, length: number): Vec {
  let at = copy(from);
  for (let far = 2; far < length + 2; far += 2) {
    const next = add(from, dir, Math.min(far, length));
    const floor = find.floor(vec(next.x, at.y + 2.6, next.z), 6);
    if (!floor) break;
    at = floor;
  }
  return at;
}

/** Breaking through something costs it this many seconds at most. */
const LATE = 0.35;

export interface Charge {
  length: number; speed: number;
  /** How close something has to be to get hit on the way past. */
  swath: number;
  /** Everyone it meets, once each. */
  each(t: Actor, dir: Vec): void;
  /** Damage to whatever scenery is in the way. */
  smash: number;
  end?(dir: Vec): void;
}
/** Run flat out in a straight line, pulling up in front of the first titan. Never off a ledge. Returns the seconds it takes. */
export function charge({ do: act, find, body }: Doing, aim: Vec, o: Charge): number {
  const dir = flat(aim), mine = sameDriver(body), met: Actor[] = [];
  let length = o.length, stuck = 0, over = false;
  for (const t of find.near(body.pos, o.length)) {
    if (!big(t)) continue;
    const to = sub(t.pos, body.pos), ahead = dot(to, dir);
    if (ahead > 0 && Math.abs(to.x * dir.z - to.z * dir.x) < t.radius + body.radius) length = Math.min(length, Math.max(0, ahead - t.radius - body.radius - 1));
  }
  const to = track(find, body.pos, dir, length), seconds = Math.max(dist(body.pos, to) / o.speed, TICK * 2);
  const finish = (): void => {
    if (over) return;
    over = true;
    if (!mine()) return;
    stopTow(body, run);
    o.end?.(dir);
  };
  const run = tow(body, to, o.speed);
  for (let t = 0; t <= seconds + LATE; t += TICK * 2) {
    act.after(t, () => {
      if (over || !mine()) return;
      for (const them of find.near(add(body.pos, vec(0, 1.5, 0)), o.swath, undefined, met)) { met.push(them); o.each(them, dir); }
      if (body.tow !== run) return finish();
      if (!body.wall) { stuck = 0; return; }
      if (stuck === 0) {
        // Whoever stands there has been run over already: this is for the wall.
        const at = add(add(body.pos, dir, body.radius + 0.8), vec(0, 2, 0));
        act.burst(at, 2.6, o.smash, { not: find.near(at, 2.6) });
      }
      // Whatever it is did not give way.
      if (++stuck > 3) finish();
    });
  }
  act.after(seconds + LATE, finish);
  return seconds;
}

export interface Leap {
  height: number;
  /** Seconds going up, hanging, and coming down. */
  up: number; hang: number; down: number;
  /** Asked at the top, so there is time to look. */
  land(): Vec;
  /** How much of the way across is covered going up, for a spot that is already known. */
  toward?: Vec;
  end?(): void;
}
/** Up on the jets and down like a hammer. Returns the seconds it takes. */
export function leap({ do: act, body }: Doing, o: Leap): number {
  const mine = sameDriver(body), top = o.toward ? add(body.pos, sub(o.toward, body.pos), 0.5) : copy(body.pos);
  top.y = Math.max(body.pos.y, o.toward?.y ?? body.pos.y) + o.height;
  let held = tow(body, top, dist(top, body.pos) / o.up);
  act.after(o.up, () => { if (mine()) held = tow(body, add(body.pos, vec(0, 6, 0)), 1.2); });
  act.after(o.up + o.hang, () => {
    if (!mine()) return;
    const to = o.land();
    held = tow(body, to, Math.max(20, dist(to, body.pos) / o.down));
  });
  act.after(o.up + o.hang + o.down, () => {
    if (!mine()) return;
    stopTow(body, held);
    o.end?.();
  });
  return o.up + o.hang + o.down;
}
