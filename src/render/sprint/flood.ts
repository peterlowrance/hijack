// What rises below the player: the same acid as in an arena that floods. First it pours out of one place, then it climbs.
import type { Sprint } from '../../game/sprint';
import { Pool } from '../changes/pool';
import type { KitAssets } from '../kits';
import type { ArenaPlan } from '../kits/types';
import { clamp01 } from '../part';
import type { Flood } from './set';

/** How fast its front runs when it pours out, in metres a second, and how high that stands. How hard it heaves while it rises: about a metre up and down. */
const RUNS = 34, SWELL = 3, HEAVES = 2.8;

export class FloodView {
  /** Made once for the whole game, like every shader. */
  readonly pool = new Pool();
  private set: Flood | null = null;
  private from = { x: 0, z: 0 };

  *build(set: Flood, { chase }: Sprint, plan: ArenaPlan, assets: KitAssets): Generator<void> {
    const { from, to } = chase.def;
    yield* this.pool.lay({ look: 'acid', from, to, seconds: 1, area: set.area }, set.area, assets.kit.lamp, plan.solids.filter((_, i) => set.round.includes(plan.looks[i])), []);
    this.set = set; this.from = set.from(plan);
  }

  sync({ chase }: Sprint, now: number, time: number): void {
    const { set, pool } = this;
    if (!set || chase.from === null || now < chase.from) return;
    const level = chase.at + chase.surge, out = 6 + ((now - chase.from) / 60) * RUNS, far = Math.hypot(set.area.w, set.area.d);
    // Over a floor it lies flatter: it must not get over anybody's eyes.
    pool.flow(level, (chase.at < chase.def.to ? HEAVES : HEAVES * 0.7) * (1 - 0.75 * clamp01(chase.surge / 3)), 1, time);
    pool.spill(this.from.x, this.from.z, out < far ? out : 0, SWELL * clamp01(1 - out / far));
    // The pool thinks that every floor is at 0.
    pool.mesh.position.y = level;
  }

  strike(): void { this.set = null; this.pool.hide(); }
  dispose(): void { this.pool.dispose(); }
}
