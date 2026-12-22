// The Distiller itself, with its own brain, against someone who only stands there.
import { describe, expect, it } from 'vitest';
import { wakeBoss } from '../../src/game/boss';
import { Content } from '../../src/game/core/registry';
import { vec } from '../../src/game/core/vec';
import { strike } from '../../src/game/core/damage';
import { own } from '../../src/game/core/triggers';
import { drain, spawn } from '../../src/game/core/world';
import { play, scene } from './kit';

const mine = Content.parts.all.filter((p) => p.boss === 'distiller');

describe('the Distiller fights with every part', () => {
  it('has ten: four arms, three cores, three legs, and never fewer than three to roll', () => {
    const count = (slot: string) => mine.filter((p) => p.slot === slot).length;
    expect([count('arm'), count('core'), count('legs')]).toEqual([4, 3, 3]);
    expect(mine.filter((p) => !p.unlock).length).toBeGreaterThanOrEqual(6);
  });
  for (const p of mine) {
    it(p.name, () => {
      const { w, pilot } = scene();
      pilot.maxHp = pilot.hp = 1e9;
      const def = Content.bosses.get('distiller');
      const boss = spawn(w, { kind: 'boss', def: def.id, team: 'enemy', at: vec(0, 0, -24), hp: def.hp, volumes: def.volumes, fitted: [own(p)] });
      wakeBoss(w, boss);
      const seen = new Set<string>();
      let warned = 0, zones = 0;
      for (let s = 0; s < 60 && !seen.has(p.id); s++) {
        play(w, 1, { each: () => { zones = Math.max(zones, w.zones.length); } });
        for (const e of drain(w)) {
          if (e.t === 'warn' && e.who === boss.id) warned++;
          if (e.t === 'hit' && e.target === pilot.id && (e.source === p.id)) seen.add(p.id);
        }
        // Nobody fights it without hurting it, and its ult should not take all minute.
        if (s === 5) strike(w, pilot.holder, boss, 1500);
        if (s % 8 === 7) boss.boss.ultReadyAt = Math.min(boss.boss.ultReadyAt, w.tick);
      }
      expect(warned).toBeGreaterThan(0);
      expect([...seen]).toEqual([p.id]);
      expect(zones).toBeLessThan(30);
    });
  }
});
