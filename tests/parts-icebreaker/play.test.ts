// The parts inside the real game: the player's own keys, and Icebreaker's own brain.
import { describe, expect, it } from 'vitest';
import { wakeBoss } from '../../src/game/boss';
import { settle } from '../../src/game/core/damage';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import { give, own } from '../../src/game/core/triggers';
import { vec } from '../../src/game/core/vec';
import { spawn } from '../../src/game/core/world';
import { crewed, play, trooper, type Pad } from '../player/pad';

const equip = (p: Pad, id: string): void => { give(p.p.holder, Content.upgrades.get(`icebreaker.${id}`)); };

describe('with the player at the keys', () => {
  it('Dead Weight: jump, press slide in the air, and the slam throws you back up with the chain alive', () => {
    const p = play([], vec()), mob = trooper(p, vec(2, 0, -2));
    equip(p, 'dead-weight');
    p.p.holder.chain = 3;
    p.down('jump').tick(20).up('jump').down('slide');
    p.until(() => p.saw('burst').length > 0, 2);
    expect(mob.alive).toBe(false);
    p.tick(20);
    expect(p.me.pos.y).toBeGreaterThan(3);
    expect(p.p.holder.chain).toBe(3);
  });
  it('Bladed Feet: a slide on level ground goes on for as long as you hold it', () => {
    const slide = (id?: string) => {
      const p = play();
      if (id) equip(p, id);
      p.go(0, 1).tick(40).down('slide').tick(150);
      return p.speed;
    };
    expect(slide('skates')).toBeGreaterThan(12);
    expect(slide()).toBeLessThan(11);
  });
  it('Ice Road: running down it after a dash is faster', () => {
    const p = play();
    equip(p, 'ice-road');
    p.go(0, 1).tick(20).tap('dash').tick(40);
    expect(stat(p.p.holder, 'move.speed')).toBeCloseTo(1.4);
    expect(p.speed).toBeGreaterThan(12);
  });
});

describe('with Icebreaker at the controls', () => {
  /** A pilot who just stands there until the part has done its work, or a minute has gone by. */
  const fight = (id: string, done: (p: Pad, hurt: number) => boolean) => {
    const p = play([], vec()), source = `icebreaker.${id}`, def = Content.bosses.get('icebreaker');
    wakeBoss(p.w, spawn(p.w, { kind: 'boss', def: 'icebreaker', team: 'enemy', at: vec(0, 0, -18), hp: def.hp, volumes: def.volumes, fitted: [own(Content.parts.get(source))] }));
    let hurt = 0;
    for (let i = 0; i < 3600 && !done(p, hurt); i++) {
      p.me.hp = p.me.maxHp;
      p.events.length = i % 60 ? p.events.length : 0;
      const seen = p.events.length;
      p.tick();
      for (const e of p.events.slice(seen)) if (e.t === 'hit' && e.target === p.me.id && e.source === source) hurt += e.amount;
    }
    return hurt;
  };
  it.each(['broadside', 'anchor', 'harpoon', 'blizzard', 'ghost-ship', 'skates', 'dead-weight'])('%s reaches a pilot who stands still, and never kills at one blow', (id) => {
    const hurt = fight(id, (_, sum) => sum > 0);
    expect(hurt).toBeGreaterThan(0);
    expect(hurt).toBeLessThan(80);
  });
  it.each(['permafrost', 'ice-road', 'blizzard'])('%s freezes a pilot who stands still', (id) => {
    let frozen = false;
    fight(id, (p) => (frozen ||= p.me.status.has('frozen')));
    expect(frozen).toBe(true);
  });
});

it('a stolen titan leaps while stomp is held, and slams down', () => {
  const p = play(), t = crewed(p, vec(0, 0, -10));
  equip(p, 'dead-weight');
  takeTitan(p.w, t); settle(p.w);
  p.p.mode = { k: 'titan', titan: t, code: null };
  let top = 0;
  p.tick(5).down('jump').tick(120, () => { top = Math.max(top, t.pos.y); });
  expect(top).toBeGreaterThan(4);
  expect(p.saw('burst').some((e) => e.source === 'icebreaker.dead-weight')).toBe(true);
});
