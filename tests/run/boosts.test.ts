import { describe, expect, it } from 'vitest';
import { destroy, settle, strike } from '../../src/game/core/damage';
import { Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import { stepWorld } from '../../src/game/core/step';
import { NO_INPUT } from '../../src/game/input';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import { newCareer, type RunState } from '../../src/game/run/state';

const career = { ...newCareer(), runs: 9, kills: 999, bestChain: 5, deepest: 9, stolen: { minigun: 99 }, bossKills: { icebreaker: 1 } };
function start(boosts: string[], from: Partial<RunState> = {}): Session {
  const g = new Session({ ...newSave(), career });
  g.begin({ seed: 3, boosts, opening: false, from });
  g.world.player.pilot.safeUntil = Infinity;
  return g;
}
const wait = (g: Session, seconds: number): void => { for (let i = 0; i < seconds * 60; i++) stepWorld(g.world, NO_INPUT); };

describe('boosts and health', () => {
  it('Field Kit starts you with more health, full, and keeps it in the next room', () => {
    const g = start(['field-kit']);
    expect(g.world.player.pilot).toMatchObject({ hp: 125, maxHp: 125 });
    expect(g.run.maxHp).toBe(125);
    g.run.room = 1; g.run.hp = 60;
    (g as unknown as { enter(): void }).enter();
    expect(g.world.player.pilot).toMatchObject({ hp: 60, maxHp: 125 });
  });
  it('Leech heals a little with every kill', () => {
    const g = start(['leech']), w = g.world, { pilot, holder } = w.player;
    pilot.hp = 50;
    const foes = w.actors.filter((a) => a.team === 'enemy' && a.size === 'infantry').slice(0, 3);
    for (const f of foes) destroy(w, f, holder);
    settle(w);
    expect(pilot.hp).toBe(50 + 2 * foes.length);
  });
  it('Thick Plating follows you into titans, and Head Start brings one passive', () => {
    expect(stat(start(['thick-plating']).world.player.holder, 'titan.armour')).toBeCloseTo(1.25);
    const { run } = start(['head-start']);
    expect(run.upgrades).toHaveLength(1);
    expect(Content.upgrades.get(run.upgrades[0].id).kind).toBe('glue');
  });
  it('Bigger Battery raises the most and fills it, level by level', () => {
    const g = start([], { upgrades: [{ id: 'bigger-battery', level: 2 }], hp: 70 });
    expect(g.world.player.pilot).toMatchObject({ hp: 110, maxHp: 140 });
  });
  it('Trickle Charge heals only once you have been left alone, and stops when you are hurt', () => {
    const g = start([], { upgrades: [{ id: 'trickle-charge', level: 1 }] }), w = g.world, { pilot } = w.player;
    for (const a of w.actors) if (a !== pilot) a.alive = false;
    const nature = w.fight.hazards.nature;
    pilot.safeUntil = 0;
    strike(w, nature, pilot, 100); settle(w);
    pilot.safeUntil = Infinity;
    const low = pilot.hp;
    expect(low).toBeLessThan(100);
    wait(g, 3.4);
    expect(pilot.hp).toBe(low);
    wait(g, 4);
    expect(pilot.hp).toBeGreaterThan(low + 4);
    expect(pilot.hp).toBeLessThan(low + 10);
  });
});
