// The boxes of the way that are drawn here and not by the arena, because they go: they tip over into the sea behind the player, or melt.
import * as THREE from 'three';
import type { Sprint } from '../../game/sprint';
import { createSeededRandom } from '../../game/random';
import type { ArenaView, KitAssets } from '../kits';
import type { ArenaPlan } from '../kits/types';
import type { SprintSet } from './set';
import { Stage, type Item } from './stage';

/** What falls away: how hard it tips and drops, and seconds until it is under water. */
const TIPS = 1.1, DROPS = 17;
export const SINKS = 1.7;
/** What melts: how far it leans over, and how deep it has sunk by then. */
const SAGS = 0.22, MELTS = 6;
const m = new THREE.Matrix4(), step = new THREE.Matrix4(), turn = new THREE.Euler();

/** Which boxes those are: what the chase takes, and all that the set draws in its own way. */
export function looseIn(s: Sprint, plan: ArenaPlan, set: SprintSet): Set<number> {
  const loose = new Set<number>();
  for (const g of s.chase?.goes ?? []) if (!g.breaks) loose.add(g.solid);
  plan.looks.forEach((look, i) => { if (set.looks?.[look]) loose.add(i); });
  return loose;
}

/** Puts something in its place `t` seconds after it went. `end`: the far edge that it tips over. `n` makes no two alike. */
export function going(at: THREE.Matrix4, way: 'along' | 'below', end: number, t: number, n: number): THREE.Matrix4 {
  if (way === 'along') return at.premultiply(step.makeTranslation(-end, 0, 0)).premultiply(step.makeRotationZ(Math.min(1.3, TIPS * t * t))).premultiply(step.makeTranslation(end, -DROPS * Math.max(0, t - 0.25) ** 2, 0));
  const { 12: x, 13: y, 14: z } = at.elements, k = (t / SINKS) ** 2;
  return at.setPosition(0, 0, 0).premultiply(step.makeRotationFromEuler(turn.set(Math.sin(n * 2.4) * SAGS * k, 0, Math.cos(n * 2.4) * SAGS * k))).setPosition(x, y - MELTS * k, z);
}

export class Crumble {
  private readonly down: boolean[];
  private readonly stands: { name: string; end: number }[];
  private constructor(readonly stage: Stage, private readonly s: Sprint, private readonly items: readonly Item[], private readonly at: ReadonlyMap<number, number>, private readonly arena: ArenaView, set: SprintSet) {
    this.down = (s.chase?.goes ?? []).map(() => false);
    this.stands = [...(set.stands ?? [])];
  }

  static *build(s: Sprint, set: SprintSet, assets: KitAssets, arena: ArenaView): Generator<void, Crumble> {
    const { plan } = arena, ids = [...looseIn(s, plan, set)], { atlas } = assets;
    const items = ids.map((i): Item => {
      const look = set.looks?.[plan.looks[i]], { h } = plan.solids[i];
      return { key: `box${i}`, at: arena.placeOf(i), draw: look ? (pen) => look(pen, { w: h.x * 2, h: h.y * 2, d: h.z * 2, rnd: createSeededRandom(i * 7919 + 1), atlas, occupied: () => false }) : arena.sketch(i) };
    });
    return new Crumble(yield* Stage.build(items, assets, set.winds ? 'taken' : true, undefined, arena.floor), s, items, new Map(ids.map((id, n) => [id, n])), arena, set);
  }

  sync(now: number): void {
    const { chase } = this.s, { stands, down, stage, items } = this;
    if (!chase) return;
    for (let i = stands.length - 1; i >= 0; i--) if (stands[i].end <= chase.at) this.arena.showEdge(stands.splice(i, 1)[0].name, false);
    chase.goes.forEach(({ solid, end, goneAt }, i) => {
      const n = this.at.get(solid);
      if (goneAt === null || down[i] || n === undefined) return;
      const t = (now - goneAt) / 60;
      if (t > SINKS) { down[i] = true; stage.show(n, false); return; }
      stage.put(n, going(m.copy(items[n].at), chase.def.way, end, t, i));
    });
  }
}
