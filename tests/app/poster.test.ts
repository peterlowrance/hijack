import { describe, expect, it } from 'vitest';
import { Poster, sitterOf } from '../../src/app/poster';
import { layoutArena } from '../../src/game/arena/layout';
import { middle } from '../../src/game/collision/capsule';
import { Content } from '../../src/game/core/registry';
import { dist } from '../../src/game/core/vec';
import { eyeOf } from '../../src/game/core/world';
import { hatchOf } from '../../src/game/player';

describe('the title', () => {
  it('has a clear view of a titan facing you in every arena, and Play ends at its hatch', () => {
    for (const a of Content.arenas.all) {
      const p = new Poster(layoutArena(a), { id: 'minigun', name: '', stolen: 0 }), { world: w } = p, t = w.actors.find((x) => x.titan), { pilot } = w.player;
      expect(w.solids.clear(eyeOf(pilot), middle(t)), a.id).toBe(true);
      const away = dist(pilot.pos, t.pos);
      expect(-Math.sin(t.yaw) * (pilot.pos.x - t.pos.x) - Math.cos(t.yaw) * (pilot.pos.z - t.pos.z), a.id).toBeGreaterThan(away * 0.6);
      let begun = 0;
      p.frame(1 / 60);
      p.leap(() => begun++);
      for (let i = 0; i < 60; i++) p.frame(1 / 60);
      expect(begun).toBe(1);
      expect(dist(eyeOf(pilot), hatchOf(t))).toBeLessThan(1.7);
      expect(dist(eyeOf(pilot), hatchOf(t))).toBeGreaterThan(1.3);
    }
  });
  it('shows a titan you steal a lot, or the first one', () => {
    expect(sitterOf({ stolen: {} }, 0.9)).toMatchObject({ id: 'minigun', stolen: 0 });
    const stolen = { minigun: 1, tesla: 9, furnace: 4, bomber: 7 };
    expect([0, 0.4, 0.99].map((x) => sitterOf({ stolen }, x).id)).toEqual(['tesla', 'bomber', 'furnace']);
  });
});
