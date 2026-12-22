// The bodies you shoot at have to be where the models are drawn.
import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { cast } from '../../src/game/collision/cast';
import { Content } from '../../src/game/core/registry';
import { add, dist, vec, type Vec } from '../../src/game/core/vec';
import { TITANS } from '../../src/game/core/vocab';
import { Titan, TITAN_RECIPES, type TitanId } from '../../src/render/titan';
import { drive, dummy } from './rig';

/** Weak points of the standing model, turned round into body space. */
function modelled(id: TitanId): (name: string) => Vec {
  const t = new Titan(TITAN_RECIPES[id], () => new MeshBasicMaterial());
  t.anim.block = id === 'bulwark';
  t.anim.settle();
  for (let i = 0; i < 240; i++) t.anim.update(1 / 60);
  t.root.updateMatrixWorld(true);
  return (name) => { const p = t.weakPointPosition(name); return vec(-p.x, p.y, -p.z); };
}

it('all eight are here', () => {
  expect(Content.titans.all.map((t) => t.id).sort()).toEqual([...TITANS].sort());
});

describe.each([...TITANS])('%s', (id) => {
  const def = Content.titans.get(id), at = modelled(id);
  it('the hatch you grab is the hatch you see', () => {
    expect(dist(def.hatch, at('hatch'))).toBeLessThan(0.3);
    expect(dist(def.seat, def.hatch)).toBeLessThan(1.6);
  });
  it('shots at the hatch and at the weak spots on its back land there', () => {
    const { w } = drive('minigun'), foe = dummy(w, vec(0, 0, -40), { id, yaw: 0 });
    const from = (spot: Vec, dir: Vec) => cast(w, add(add(foe.pos, spot), dir, 8), add(add(foe.pos, spot), dir, -8), { team: 'player' })[0];
    // The bulwark's hatch is behind its shield from the front, so that one comes from its open side.
    expect(from(def.hatch, id === 'bulwark' ? vec(1, 0, 0) : vec(0, 0, -1)).part).toBe('hatch');
    const weak = { furnace: 'tankL', bomber: 'jetR', artillery: 'rackL' }[id as string] ?? 'reactor';
    expect(from(at(weak), vec(0, 0, 1))).toMatchObject({ target: foe, weak: true });
  });
});
