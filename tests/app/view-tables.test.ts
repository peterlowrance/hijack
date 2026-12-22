import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import { BOSSES, ENEMIES, GUNS, TITANS } from '../../src/game/core/vocab';
import { COCKPITS, GUN_IDS } from '../../src/render/firstperson';
import { INFANTRY_KINDS } from '../../src/render/infantry';
import { bolt, Looks, PartModel } from '../../src/render/models';
import { blueprintFor, Titan, TITAN_RECIPES, titanMaterials, type TitanRecipe } from '../../src/render/titan';

// Things the simulation can put in front of the player that the view has to know how to draw.
describe('everything in the game has a look', () => {
  it.each(TITANS)('titan %s has a body and a cockpit', (id) => {
    expect(TITAN_RECIPES).toHaveProperty(id);
    expect(COCKPITS).toHaveProperty(id);
  });
  it.each(ENEMIES)('enemy %s', (id) => expect(INFANTRY_KINDS).toContain(id));
  it.each(GUNS)('gun %s', (id) => expect(GUN_IDS).toContain(id));
  it.each(BOSSES)('boss %s wears every part it can roll, and each can lie on its wreck', (id) => {
    const { recipe } = Looks.bosses.get(id), all = Content.parts.all.filter((p) => p.boss === id);
    for (let i = 0; i < all.length; i++) {
      const carried = [0, 1, 2].map((k) => all[(i + k) % all.length].id), hung = bolt(new Titan(recipe, titanMaterials(recipe)), carried, 'live');
      expect([...hung.keys()]).toEqual(carried);
      for (const p of hung.values()) { p.state = 'dead'; p.update(1 / 60); p.fire(20); p.flash(1); p.dispose(); }
      const loose = new PartModel(all[i].id, 'loose', 'hero').inHands();
      expect(loose.meshes.length).toBeGreaterThan(0);
      loose.dispose();
      if (all[i].slot === 'arm') expect([0, 1, 2].map((n) => new PartModel(all[i].id, 'bolted', 'hero').atWindow(n))).toEqual(['R', 'L', 'R']);
    }
    // Three pairs of legs at once: every seat has to exist.
    const legs = all.filter((p) => p.slot === 'legs').map((p) => p.id);
    expect(bolt(new Titan(recipe, titanMaterials(recipe)), legs, 'live').size).toBe(legs.length);
  });
  it.each(TITANS)('every boss part fits on the %s', (id) => {
    const recipe = TITAN_RECIPES[id] as TitanRecipe, titan = new Titan(recipe, titanMaterials(recipe));
    expect(titan.sockets.has('back')).toBe(true);
    for (const p of Content.parts.all) for (const m of bolt(titan, [p.id]).values()) m.dispose();
  });

  it.each(Content.titans.all.map((t) => t.id))('the glowing hatch of the %s is where the simulation lets you rip it', (id) => {
    const recipe = TITAN_RECIPES[id] as TitanRecipe, model = new Titan(recipe, titanMaterials(recipe)), { hatch } = Content.titans.get(id);
    for (let i = 0; i < 30; i++) model.anim.update(1 / 60);
    // The models face +z and the simulation faces -z.
    const at = model.weakPointPosition('hatch');
    expect(Math.hypot(at.x + hatch.x, at.y - hatch.y, at.z + hatch.z)).toBeLessThan(1);
  });
});
