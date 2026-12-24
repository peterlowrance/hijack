import { blueprintFor, Titan, titanMaterials } from '../titan';
import { Looks } from './index';
import { PartModel, prepareParts, type PartState } from './part';

/** Call behind the loading screen, next to the titans' own: a boss built mid-fight would stutter. */
export function prepareModels(): void {
  for (const id of Looks.bosses.ids) blueprintFor(Looks.bosses.get(id).recipe);
  prepareParts();
}

export interface BossModel {
  titan: Titan;
  /** By part id. Call `hang` while one is loose, and set `state` to 'live' or 'gone' afterwards. */
  parts: ReadonlyMap<string, PartModel>;
  /** Once a frame, after moving `titan.root`. */
  update(dt: number): void;
  flash(amount: number): void;
  dispose(): void;
}

/**
 * Bolts parts onto a body, in the order the simulation carries them: the first arm on the
 * right shoulder, then the left, then on top. A boss with two legs parts wears one on each leg.
 */
export function bolt(titan: Titan, ids: readonly string[], state: PartState = 'bolted', family: 'enemy' | 'hero' = 'enemy'): Map<string, PartModel> {
  const seen = { arm: 0, core: 0, legs: 0 }, out = new Map<string, PartModel>();
  const pair = state === 'live' && ids.filter((id) => Looks.parts.get(id).slot === 'legs').length > 1;
  for (const id of ids) {
    const part = new PartModel(id, state, family), { slot } = part.look, n = seen[slot]++;
    // A third one takes the next seat up on the right leg.
    if (slot === 'legs' && pair) part.mount(titan, Math.floor(n / 2), n % 2 ? 'L' : 'R');
    else part.mount(titan, n);
    out.set(id, part);
  }
  return out;
}

/** The whole boss with the parts it rolled. `height` in metres, as in the simulation. */
export function createBoss(id: string, partIds: readonly string[], height = 11): BossModel {
  const { recipe, move } = Looks.bosses.get(id), titan = new Titan(recipe, titanMaterials(recipe));
  titan.root.scale.setScalar(height / 6);
  const parts = bolt(titan, partIds, 'live');
  let time = 0;
  return {
    titan, parts,
    update(dt) {
      titan.anim.update(dt);
      move?.((name) => titan.node(name), (time += dt));
      for (const p of parts.values()) p.update(dt);
    },
    flash(amount) {
      titan.flash(amount);
      for (const p of parts.values()) p.flash(amount);
    },
    dispose() {
      for (const p of parts.values()) p.dispose();
      titan.dispose();
    },
  };
}
