import { describe, expect, it } from 'vitest';
import { backdropOf, Poster, sitterOf } from '../../src/app/poster';
import { layoutArena } from '../../src/game/arena/layout';
import { middle } from '../../src/game/collision/capsule';
import { Content } from '../../src/game/core/registry';
import { dist } from '../../src/game/core/vec';
import { eyeOf } from '../../src/game/core/world';

describe('the title', () => {
  it('has a clear view of a titan facing you in every arena, and Play has it throw you up out of there', () => {
    for (const a of Content.arenas.all) {
      const p = new Poster(layoutArena(a), { id: 'minigun', name: '', stolen: 0 }), { world: w } = p, t = w.actors.find((x) => x.titan), { pilot } = w.player;
      expect(w.solids.clear(eyeOf(pilot), middle(t)), a.id).toBe(true);
      const away = dist(pilot.pos, t.pos);
      expect(-Math.sin(t.yaw) * (pilot.pos.x - t.pos.x) - Math.cos(t.yaw) * (pilot.pos.z - t.pos.z), a.id).toBeGreaterThan(away * 0.6);
      const said: string[] = [];
      p.frame(1 / 60);
      const from = eyeOf(pilot);
      p.toss(() => said.push('thrown'), () => said.push('then'));
      let look = { yaw: 0, pitch: 0 };
      for (let i = 0; i < 90; i++) look = p.frame(1 / 60);
      expect(said).toEqual(['thrown', 'then']);
      // Under a roof it cannot throw you far. Anywhere else you end up looking down at it.
      const high = pilot.pos.y - t.pos.y;
      expect(high, a.id).toBeGreaterThan(3);
      if (high > 12) expect(look.pitch, a.id).toBeLessThan(-0.3);
      expect(w.solids.clear(from, eyeOf(pilot)), a.id).toBe(true);
    }
  });
  it('uses the place the run ended in, and the boss arena ahead when that was a sprint', () => {
    const own = layoutArena(Content.arenas.all[0]), boss = Content.arenas.all.find((a) => !a.waves.length);
    expect(backdropOf({ arena: own, sprint: null }, { arena: boss.id })).toBe(own);
    expect(backdropOf({ arena: own, sprint: {} as never }, { arena: boss.id }).id).toBe(boss.id);
  });
  it('shows a titan you steal a lot, or the first one', () => {
    expect(sitterOf({ stolen: {} }, 0.9)).toMatchObject({ id: 'minigun', stolen: 0 });
    const stolen = { minigun: 1, tesla: 9, furnace: 4, bomber: 7 };
    expect([0, 0.4, 0.99].map((x) => sitterOf({ stolen }, x).id)).toEqual(['tesla', 'bomber', 'furnace']);
  });
});
