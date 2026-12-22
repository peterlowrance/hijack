// How beaten up a titan looks: only its hull and its number decide, in both directions.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Titan, TITAN_RECIPES, titanMaterials, Wear, WEAR, burntAt, type TitanId, type TitanRecipe } from '../../src/render/titan';

const IDS = Object.keys(TITAN_RECIPES) as TitanId[];
function make(def: TitanId, id: number) {
  const recipe = TITAN_RECIPES[def] as TitanRecipe, skins = titanMaterials(recipe), model = new Titan(recipe, skins), wear = new Wear(model, id), off: string[] = [];
  const at = (hull: number, seconds = 2) => { for (let i = 0; i < seconds * 60; i++) wear.sync(hull, 1 / 60, (n) => { off.push(n); model.detach(n).dispose(); }); };
  const burn = () => ((skins('armour') as THREE.ShaderMaterial).uniforms.uWear.value as THREE.Vector2).toArray();
  const lost = () => model.blueprint.plates.filter((p) => !model.isAttached(p)), wounds = () => [...model.blueprint.wounds].filter(([, w]) => model.node(w).scale.x > 0).map(([p]) => p);
  return { model, at, off, burn, lost, wounds };
}

describe('battle damage', () => {
  it.each(IDS)('%s gets worse in steps, and looks new again once repaired', (def) => {
    for (const id of [4, 5]) {
      const t = make(def, id);
      t.at(1);
      expect([t.burn()[0], t.lost(), t.wounds(), t.model.anim.lame]).toEqual([0, [], [], null]);
      t.at(WEAR.scorched - 0.01);
      const scorched = t.burn()[0];
      expect(scorched).toBeGreaterThan(0.4);
      expect(t.lost()).toEqual([]);
      t.at(WEAR.broken - 0.01);
      expect(t.burn()[0]).toBeGreaterThan(scorched);
      const lost = t.lost();
      expect(t.off.length).toBeGreaterThanOrEqual(2);
      expect(new Set(lost)).toEqual(new Set(t.off));
      expect(t.wounds()).toContain(t.off[0]);
      expect(t.model.anim.lame).toBeNull();
      t.at(WEAR.dying - 0.01);
      expect(t.model.anim.lame).toBe(id % 2);
      expect(t.lost()).toEqual(lost);
      t.at(0.5);
      expect([t.lost(), t.wounds(), t.model.anim.lame]).toEqual([[], [], null]);
      for (const p of lost) expect(t.model.node(p).scale.x).toBe(1);
      t.at(1);
      expect(t.burn()[0]).toBe(0);
    }
  });

  it.each(IDS)('%s keeps its hatch, pilot, weak points, muzzles and sockets on its last legs', (def) => {
    for (const id of [4, 5]) {
      const { model, at } = make(def, id), rip = model.weakPoints.length;
      at(0);
      model.root.updateMatrixWorld(true);
      for (const n of ['hatch', 'pilot', 'reactor']) expect(model.isAttached(n)).toBe(true);
      expect(model.weakPoints).toHaveLength(rip);
      for (const [name, s] of model.sockets) {
        // A shoulder's own socket goes with the shoulder; nothing is ever put there.
        if (name.startsWith('shoulder')) continue;
        expect(Math.abs(s.matrixWorld.determinant()), name).toBeGreaterThan(1e-3);
      }
      expect(model.detach('hatch')).not.toBeNull();
      expect(model.detach('pilot')).not.toBeNull();
    }
  });

  it('never burns the hatch or the pilot', () => {
    for (const def of IDS) {
      const { model } = make(def, 1), index = new Map(model.blueprint.nodes.map((n, i) => [i, n.name]));
      for (const g of model.blueprint.geometry.values()) {
        const { inkBurn, skinIndex } = g.attributes;
        let wrong = 0;
        for (let i = 0; i < inkBurn.count; i++) if ((inkBurn.getX(i) === 0) !== /^(hatch|pilot)/.test(index.get(skinIndex.getX(i)))) wrong++;
        expect(wrong).toBe(0);
      }
    }
  });

  it('is the same for the same titan at any frame rate, and differs between titans', () => {
    const run = (id: number, fps: number) => { const t = make('tesla', id); for (let i = 0; i <= fps * 3; i++) t.at(Math.max(0.2, 1 - i / fps), 1 / 60); t.at(0.2); return [t.lost(), t.burn()]; };
    expect(run(7, 30)).toEqual(run(7, 144));
    expect(run(7, 60)).not.toEqual(run(8, 60));
    expect(burntAt(0.2)).toBeGreaterThan(burntAt(0.5));
  });

  it('is already broken when first seen broken, with nothing flying off', () => {
    const t = make('duelist', 3);
    t.at(0.2);
    expect(t.off).toEqual([]);
    expect(t.lost().length).toBeGreaterThan(0);
  });
});

describe('a limp', () => {
  it.each(IDS)('%s dips on the bad leg while planted feet stay put', (def) => {
    const walk = (lame: number | null) => {
      const model = new Titan(TITAN_RECIPES[def] as TitanRecipe, titanMaterials(TITAN_RECIPES[def] as TitanRecipe)), feet = model.blueprint.legs.map((l) => model.node(l.foot)), sole = model.blueprint.legs.map((l) => l.ankle);
      const last = feet.map(() => new THREE.Vector3()), now = new THREE.Vector3(), seen = { low: 9, slid: 0, sunk: 0 };
      model.anim.lame = lame;
      for (let i = 0; i < 480; i++) {
        model.root.position.z += 3 / 60;
        model.anim.update(1 / 60);
        if (i > 120) seen.low = Math.min(seen.low, model.node('hips').position.y);
        feet.forEach((f, k) => {
          f.getWorldPosition(now);
          if (i > 120) {
            seen.sunk = Math.max(seen.sunk, sole[k] - now.y);
            if (now.y < sole[k] + 0.01 && last[k].y < sole[k] + 0.01) seen.slid = Math.max(seen.slid, now.distanceTo(last[k]));
          }
          last[k].copy(now);
        });
      }
      return seen;
    };
    const well = walk(null), hurt = [walk(0), walk(1)];
    for (const h of hurt) {
      expect(h.low).toBeLessThan(well.low - 0.03);
      expect(h.sunk).toBeLessThanOrEqual(well.sunk + 0.03);
      expect(h.slid).toBeLessThanOrEqual(well.slid + 0.02);
    }
    expect(hurt[0].sunk).toBeLessThan(0.1);
  });
});
