// A broken part of a living boss hangs loose until it recovers. Somebody on foot
// can grab it and tear it off: player/tear.ts. This is where the grapple, E, the
// HUD and the view all ask which parts those are, and where.
import { copy, turn, vec, type Vec } from '../core/vec';
import type { Actor, PartSlot } from '../core/types';
import type { World } from '../core/world';
import { blocked } from '../director/places';
import { PILOT as P } from '../player/tuning';
import type { WeakPoint } from './rig';
import { centreOf } from './weak';

export interface LoosePart {
  boss: Actor; point: WeakPoint;
  /** Which of `point.at` this is: legs hang loose at both knees, and either will do. */
  spot: number;
  part: string; slot: PartSlot;
  /** Its middle, in the world. */
  at: Vec;
}

/** Never on the Colossus: its guns come back by themselves. */
export const isLoose = (w: World, a: Actor, p: WeakPoint): boolean =>
  a.alive && a.boss.awake && !a.boss.arrival && !a.boss.fortress && p.kind === 'part' && p.open && p.brokenUntil > w.tick && p.brokenUntil < Infinity;

/** Everything that can be torn off a living boss right now. A legs part is in it once for each knee. */
export function looseParts(w: World): LoosePart[] {
  const found: LoosePart[] = [];
  for (const boss of w.actors) {
    if (!boss.boss) continue;
    for (const point of boss.boss.weak) {
      if (isLoose(w, boss, point)) point.at.forEach((v, spot) => found.push({ boss, point, spot, part: point.part, slot: point.slot, at: centreOf(boss, v) }));
    }
  }
  return found;
}

type Hold = Pick<LoosePart, 'boss' | 'spot'> & { point: WeakPoint };
/** Where it is now that the boss has moved. */
export const placeOf = (h: Hold): Vec => centreOf(h.boss, h.point.at[h.spot]);

/** The ways to hang round a part, for when a wall is in the way: 0 is straight out from the boss. */
const ROUND = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1];
/** The side of it somebody comes from, so that they need not turn round to see it. Never so far round that the boss is in the way, or a gun's muzzle in their face. */
export function sideOf(h: Hold, from: Vec): number {
  const v = h.point.at[h.spot], at = placeOf(h), x = from.x - at.x, z = from.z - at.z, out = turn(vec(v.a.x, 0, v.a.z), h.boss.yaw);
  return Math.max(-0.8, Math.min(0.8, Math.atan2(out.z * x - out.x * z, out.x * x + out.z * z)));
}

/**
 * Where the pilot's feet are while hanging on to it: level with it, outside the boss, and never in a wall or under the
 * floor. `round` is the way they hang already, or would like to. Without room anywhere it stays that way, and `room` is false.
 */
export function gripOn(w: World, h: Hold, round = 0): { feet: Vec; turn: number; room: boolean } {
  for (const turn of [round, ...[...ROUND].sort((a, b) => Math.abs(a - round) - Math.abs(b - round))]) {
    const feet = gripAt(w, h, turn);
    if (roomAt(w, h, feet)) return { feet, turn, room: true };
  }
  return { feet: gripAt(w, h, round), turn: round, room: false };
}

function gripAt(w: World, h: Hold, round: number): Vec {
  const { boss } = h, v = h.point.at[h.spot], at = placeOf(h), l = Math.hypot(v.a.x, v.a.z) || 1, way = turn(vec(v.a.x / l, 0, v.a.z / l), boss.yaw + round);
  const feet = vec(at.x + way.x * (v.r + P.tearGap), at.y - P.eyeTall, at.z + way.z * (v.r + P.tearGap));
  // Not in its belly, when you hang beside a part that sits close to it.
  const x = feet.x - boss.pos.x, z = feet.z - boss.pos.z, d = Math.hypot(x, z), least = boss.radius + 0.6;
  if (d < least) { feet.x = boss.pos.x + (x / d) * least; feet.z = boss.pos.z + (z / d) * least; }
  const floor = w.solids.ray(vec(feet.x, at.y + 0.3, feet.z), DOWN, P.eyeTall + 0.3);
  if (floor) feet.y = at.y + 0.3 - floor.dist + 0.01;
  return feet;
}
const DOWN = vec(0, -1, 0);

/** Can somebody be there, on the same side of every wall as the boss? */
export function roomAt(w: World, h: Hold, feet: Vec): boolean {
  const from = copy(h.boss.pos);
  from.y = Math.max(placeOf(h).y, from.y + 1);
  return !blocked(w.solids, feet, 0.4, P.tall) && w.solids.clear(from, vec(feet.x, feet.y + P.tall / 2, feet.z));
}
