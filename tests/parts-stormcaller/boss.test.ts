import { describe, expect, it } from 'vitest';
import { wakeBoss } from '../../src/game/boss';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { own } from '../../src/game/core/triggers';
import { vec } from '../../src/game/core/vec';
import { drain, spawn } from '../../src/game/core/world';
import { NO_INPUT } from '../../src/game/input';
import { scene } from './kit';

/** Forty-five seconds with Stormcaller, carrying one part, against a pilot who stands still or runs in circles. */
function fight(id: string, runs: boolean) {
  const { w, pilot } = scene(), def = Content.bosses.get('stormcaller');
  pilot.hp = pilot.maxHp = 1e6;
  // Walls, or a boss that likes its distance drifts off for good.
  w.solids.add([[36, 0], [-36, 0], [0, 36], [0, -36]].map(([x, z]) => ({ c: vec(x, 12, z), h: vec(x ? 1 : 36, 12, z ? 1 : 36), tag: 'wall' as const })));
  const boss = spawn(w, { kind: 'boss', def: def.id, team: 'enemy', at: vec(0, 0, -20), yaw: Math.PI, hp: def.hp, volumes: def.volumes, fitted: [own(Content.parts.get(id))] });
  wakeBoss(w, boss);
  let used = 0, hurt = 0, tick = 0, worst = 0, now = 0;
  for (let i = 0; i < 60 * 45; i++) {
    stepWorld(w, runs ? { ...NO_INPUT, moveZ: 1, yaw: i / 90 } : NO_INPUT);
    for (const e of drain(w)) {
      if (!('source' in e) || e.source !== id || e.by !== boss.id) continue;
      used++;
      if (e.t === 'hit' && e.target === pilot.id) { hurt += e.amount; if (tick !== w.tick) now = 0; tick = w.tick; worst = Math.max(worst, now += e.amount); }
    }
  }
  return { used, hurt, worst, boss };
}

describe('on Stormcaller itself', () => {
  for (const { id } of Content.parts.all.filter((p) => p.boss === 'stormcaller')) {
    it(`${id} is used, and never kills a healthy pilot in one blow`, () => {
      const stood = fight(id, false), ran = fight(id, true);
      expect(stood.used + ran.used).toBeGreaterThan(0);
      expect(Math.max(stood.worst, ran.worst)).toBeLessThan(100);
      expect(Number.isFinite(stood.boss.pos.x + stood.boss.pos.y + stood.boss.pos.z)).toBe(true);
    });
  }
});
