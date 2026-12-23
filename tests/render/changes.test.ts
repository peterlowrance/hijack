import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { SolidGrid } from '../../src/game/collision/solids';
import { Content } from '../../src/game/core/registry';
import { vec } from '../../src/game/core/vec';
import { planChange } from '../../src/game/director/change';
import { insideSolid } from '../../src/game/enemies/horde';
import '../../src/game/headless/play';
import { looks } from '../../src/render/changes';
import { CELL, FAR, fieldOf, shoreOf } from '../../src/render/changes/shore';
import { gateBetween } from '../../src/render/kits/shipyard/backdrop';

describe('what an arena that changes looks like', () => {
  it.each(looks.ids)('%s: dresses a change that exists, and only pieces that are in it', (id) => {
    const def = Content.changes.get(id), arena = layoutArena(Content.arenas.get(id)), { draw = {}, hidden = [], lands = {} } = looks.get(id);
    const names = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) for (const p of planChange(def, arena, seed).pieces) names.add(p.id).add(p.look);
    for (const name of [...Object.keys(draw), ...hidden, ...Object.keys(lands)]) expect(names, name).toContain(name);
  });

  it('foam starts at whatever sticks out of the water, whichever way it is turned', () => {
    const run = (solids: Parameters<typeof shoreOf>[1], level: number) => {
      const f = fieldOf(1, -2, 24, 18), steps = shoreOf(f, solids, level);
      let last = steps.next();
      while (!last.done) last = steps.next();
      const metres = last.value as Uint8Array;
      return (x: number, z: number): number => (metres[Math.floor((z - f.z) / CELL) * f.across + Math.floor((x - f.x) / CELL)] / 255) * FAR;
    };
    // Low enough to be covered, and a post further along.
    const at = run([{ c: vec(0, 0.2, 0), h: vec(9, 0.2, 9) }, { c: vec(4, 1, 0), h: vec(1, 1, 1) }], 0.75);
    expect(at(4, 0)).toBe(0);
    expect(at(7, 0)).toBeCloseTo(2, 0);
    expect(at(-8, 0)).toBeCloseTo(FAR);
    // The same boxes as the ones that people bump into.
    const ramp = { c: vec(1, 1, -2), h: vec(2, 0.3, 5), yaw: 0.7, pitch: 0.3 }, there = run([ramp], 0.75), { solids } = new SolidGrid([{ ...ramp, tag: 'wall' }]);
    let wet = 0;
    for (let x = -8; x < 10; x += 0.5) for (let z = -9; z < 5; z += 0.5) {
      const i = x + CELL / 2, j = z + CELL / 2, solid = insideSolid(solids, i, 0.75, j, 0);
      expect(there(i, j) === 0, `${i},${j}`).toBe(solid);
      if (solid) wet++;
    }
    expect(wet).toBeGreaterThan(5);
  });

  it('a dock gate opens only where something comes through', () => {
    const all = gateBetween({ z: 92 }, -99, 99), hole = gateBetween({ z: 92 }, -4, 4);
    expect(all.length).toBeGreaterThan(8);
    expect(hole.length).toBeGreaterThan(0);
    expect(hole.length).toBeLessThan(4);
    expect(gateBetween({ z: 92 }, 40, 47)[0]).toBe('gate.0');
  });
});
