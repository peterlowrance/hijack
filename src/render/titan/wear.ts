import type * as THREE from 'three';
import type { TitanId } from './recipes';
import type { Titan } from './titan';

/** Shares of its hull below which a titan is scorched, has lost pieces, and smokes and limps. */
export const WEAR = { scorched: 0.66, broken: 0.33, dying: 0.12 } as const;
/** How burnt it is the moment it gets there, 0..1. From each to the next it only gets worse. */
const BURNT = { scorched: 0.56, broken: 0.76, gone: 1 };
/** Share of the hull that has to be put back before a piece is, so that one shot more or less cannot throw off a plate a second. */
const MENDED = 0.03;
/** How fast burns spread and pieces grow back, a second. */
const SPREAD = 7, GROW = 5;

/** What a titan loses, on the side its number picks ('*'); it smokes from where the first one was. Never its hatch, its weapon, or a weak point. */
const LOSES: Record<TitanId, readonly string[]> = {
  minigun: ['pauldron*', 'stack*'],
  railgun: ['pauldron*', 'chest*', 'mast'],
  furnace: ['tankTop*', 'chest*'],
  artillery: ['rackTop*', 'chest*', 'forePlate*'],
  duelist: ['pauldron*', 'fin*'],
  bulwark: ['pauldron*', 'stack*'],
  tesla: ['coil*', 'chest*'],
  bomber: ['pauldron*', 'wing*'],
};
/** A boss drops a plate at each of these. */
const BOSS_LOSES = [0.75, 0.5, 0.25];

interface Piece { node: string; below: number; grown: number }

function losses(model: Titan, id: number): Piece[] {
  const names = LOSES[model.recipe.id as TitanId], side = id % 2 ? 'L' : 'R';
  if (names) return names.map((n) => ({ node: n.replace('*', side), below: WEAR.broken, grown: 1 }));
  const left = [...model.blueprint.plates];
  return BOSS_LOSES.slice(0, left.length).map((below, i) => ({ node: left.splice((id * 5 + (i + 1) * 7) % left.length, 1)[0], below, grown: 1 }));
}

/** How burnt a titan with this share of its hull left is, 0..1. */
export function burntAt(hull: number): number {
  const between = (from: number, to: number, high: number, low: number) => from + (to - from) * ((high - Math.max(0, hull)) / (high - low));
  if (hull >= WEAR.scorched) return 0;
  return hull >= WEAR.broken ? between(BURNT.scorched, BURNT.broken, WEAR.scorched, WEAR.broken) : between(BURNT.broken, BURNT.gone, WEAR.broken, 0);
}

/**
 * How beaten up one titan looks. Follows its hull both ways: what is repaired looks repaired. Which pieces go
 * and where it burns depend on its number alone. Bosses lose plates but do not burn or limp.
 */
export class Wear {
  private readonly pieces: Piece[];
  private readonly titan: boolean;
  private burnt = -1;

  constructor(private readonly model: Titan, private readonly id: number) {
    this.pieces = losses(model, id);
    this.titan = model.recipe.id in LOSES;
  }

  /** `off` throws a piece away and takes it off the model. Left out, pieces are just gone. */
  sync(hull: number, dt: number, off?: (node: string) => void): void {
    const { model, pieces, id } = this, first = this.burnt < 0;
    for (const p of pieces) {
      const on = model.isAttached(p.node);
      if (on && hull < p.below) {
        if (off && !first) off(p.node); else model.remove(p.node);
        p.grown = 0;
      } else if (!on && !p.grown && hull >= p.below + MENDED) { model.restore(p.node); p.grown = first ? 1 : 0.01; }
      if (!p.grown || p.grown === 1 || !model.isAttached(p.node)) continue;
      p.grown = Math.min(1, p.grown + dt * GROW);
      model.node(p.node).scale.setScalar(p.grown);
    }
    if (!this.titan) return;
    const goal = burntAt(hull);
    if (this.burnt !== goal) {
      this.burnt = first ? goal : goal + (this.burnt - goal) * Math.exp(-SPREAD * dt);
      if (Math.abs(this.burnt - goal) < 0.004) this.burnt = goal;
      model.burn(this.burnt, (id * 17) % 89);
    }
    model.anim.lame = hull < WEAR.dying ? id % 2 : null;
  }

  /** Where smoke comes out: the hole the first piece left. False while it is whole. */
  hole(out: THREE.Vector3): boolean {
    const p = this.pieces.find(({ node }) => !this.model.isAttached(node));
    if (!p) return false;
    const { wounds, bounds } = this.model.blueprint, { min, max } = bounds.get(p.node);
    this.model.node(wounds.get(p.node) ?? p.node).localToWorld(out.set((min.x + max.x) / 2, min.y + (max.y - min.y) * 0.3, (min.z + max.z) / 2));
    return true;
  }
}
