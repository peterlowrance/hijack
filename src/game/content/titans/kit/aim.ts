// Where a titan's shot, leap or blast should go. Only asks questions; changes nothing.
import { middle } from '../../../collision/capsule';
import type { Find } from '../../../core/find';
import type { Actor } from '../../../core/types';
import { add, copy, dot, forward, len, norm, sub, vec, type Vec } from '../../../core/vec';

export const flat = (dir: Vec): Vec => norm(vec(dir.x, 0, dir.z));
export const eye = (body: Actor): Vec => vec(body.pos.x, body.pos.y + body.eye, body.pos.z);
/** Where the driver is looking right now, for things that go off a moment after the button. */
export const looking = (body: Actor): Vec => forward(body.intent.yaw, body.intent.pitch);

/** How far to one side of the crosshair an enemy still sets the range. */
const COLUMN = 2.5;
/** This close to the crosshair, an enemy is what you meant and not the floor behind them. */
const ON_TARGET = Math.cos(0.12);
/**
 * The spot a lobbed shot should come down on: whatever the crosshair touches.
 * Looking over an enemy's head at the sky or a high wall means that enemy, so
 * nobody has to guess how high to aim. It only ever changes the distance, never
 * the direction: missing and leading stay possible.
 */
export function aimPoint(find: Find, from: Vec, aim: Vec, range: number): Vec {
  const dir = norm(aim), along = flat(aim), solid = find.reach(from, dir, range);
  const touched = solid < range ? from.y + dir.y * solid : Infinity, limit = solid * Math.hypot(dir.x, dir.z) + 2;
  let far = limit - 2, y = touched, best = -1;
  for (const t of find.near(from, range)) {
    const m = middle(t), to = sub(m, from), ahead = dot(to, along);
    if (ahead < 2 || ahead > limit || Math.abs(to.x * along.z - to.z * along.x) > t.radius + COLUMN) continue;
    const match = dot(norm(to), dir);
    const over = touched > t.pos.y + t.height + 1;
    if (match <= best || (match < ON_TARGET && !over)) continue;
    best = match; far = ahead; y = t.pos.y + t.height * 0.4;
  }
  const at = add(from, along, far);
  at.y = y < Infinity ? y : find.floor(vec(at.x, from.y + 3, at.z), 30)?.y ?? from.y - 5;
  return at;
}

/** The velocity that carries a shot between two points in this many seconds. */
export function lob(from: Vec, to: Vec, gravity: number, seconds: number): Vec {
  const v = sub(to, from);
  return vec(v.x / seconds, v.y / seconds + (gravity * seconds) / 2, v.z / seconds);
}

/** Further down than this is a pit, even from the top of a leap. */
const DEEP = 60;
/** Floor to land on, near where the driver is aiming. Backs off from pits and walls; its own feet if nothing else will do. */
export function landing(find: Find, body: Actor, aim: Vec, range: number): Vec {
  const from = eye(body), way = flat(aim), aimed = aimPoint(find, from, aim, range);
  const top = Math.max(from.y, aimed.y + 2) + 6, over = vec(from.x, top, from.z);
  for (let far = Math.min(range, len(sub(vec(aimed.x, 0, aimed.z), vec(from.x, 0, from.z)))); far > 2; far -= 2.5) {
    const at = add(over, way, far), floor = find.floor(at, DEEP);
    // Close to a wall the body would come down on its edge.
    if (floor && find.sees(over, vec(at.x, floor.y + 1.5, at.z)) && find.sees(over, add(at, way, body.radius))) return floor;
  }
  return find.floor(from, DEEP) ?? copy(body.pos);
}
