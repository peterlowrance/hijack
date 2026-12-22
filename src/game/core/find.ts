import { foes } from './holder';
import { LIMITS } from './tuning';
import type { Actor, Holder } from './types';
import { add, len, vec, type Vec } from './vec';
import type { StatusId } from './vocab';
import type { World } from './world';

const DOWN = vec(0, -1, 0);

/** Questions about the world, from one side's point of view. "Near" always means enemies of whoever is asking. */
export class Find {
  constructor(private readonly w: World, private readonly h: Holder) {}

  near(at: Vec, radius: number, max: number = LIMITS.targets, not: readonly Actor[] = []): Actor[] {
    return foes(this.w, this.h, at, radius).filter((a) => !not.includes(a)).slice(0, max);
  }
  with(status: StatusId, at: Vec, radius: number, max: number = LIMITS.targets): Actor[] {
    return foes(this.w, this.h, at, radius).filter((a) => a.status.has(status)).slice(0, max);
  }
  has(a: Actor | null, status: StatusId): boolean {
    return !!a?.status.has(status);
  }
  /** Metres per second of the body doing the asking. */
  speed(): number {
    return len(this.h.body.vel);
  }
  /** Nothing solid in the way. */
  sees(from: Vec, to: Vec): boolean {
    return this.w.solids.clear(from, to);
  }
  /** Clear metres in a direction of length 1, up to `max`. */
  reach(from: Vec, dir: Vec, max: number): number {
    return this.w.solids.ray(from, dir, max)?.dist ?? max;
  }
  /** The first floor under a point, or null when there is none within `depth` metres. */
  floor(at: Vec, depth = 40): Vec | null {
    const hit = this.w.solids.ray(at, DOWN, depth);
    return hit && add(at, DOWN, hit.dist);
  }
}
