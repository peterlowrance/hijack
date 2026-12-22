import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import type { Facts } from '../../src/game/core/types';
import { castUlt } from '../../src/game/core/use';
import { vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import { drain, eyeOf } from '../../src/game/core/world';
import { add, lost, row, scene, settle } from '../game/scene';
import { board, flow, say } from './scene';

describe.each([{ level: 1, strikes: 2 }, { level: 3, strikes: 4 }])('Swan Song, level $level', ({ level, strikes }) => {
  const ult = (doomed: boolean) => {
    const { w } = scene(['swan-song', level]);
    const titan = board(w);
    if (doomed) titan.doomAt = w.tick + 300;
    castUlt(w, titan, Content.titans.get('minigun').ult, () => {});
    flow(w, 4);
    return drain(w).filter((e) => e.t === 'ult').length;
  };
  it(`strikes ${strikes} times from a titan with no hull left, once from a healthy one`, () => {
    expect(ult(true)).toBe(strikes);
    expect(ult(false)).toBe(1);
  });
});

describe.each([{ level: 1, seconds: 1.2, damage: 60 }, { level: 3, seconds: 2, damage: 140 }])('Do Not Disturb, level $level', ({ level, seconds, damage }) => {
  const hitWhile = (braced: boolean) => {
    const { w, me } = scene(['do-not-disturb', level]);
    const titan = board(w), foe = add(w, 'titan', vec(30), 900);
    titan.titan.braced = braced;
    say(w, me, 'hurt', { dealt: 10, from: foe.holder } as Facts['hurt']);
    return { w, titan, foe };
  };
  it(`turns a rocket back for ${damage}, for ${seconds} seconds`, () => {
    const { w, titan, foe } = hitWhile(true);
    expect(titan.deflect.until - w.tick).toBe(Math.round(seconds * 60));
    // Looking along +x, at the one who fired.
    titan.intent.yaw = -Math.PI / 2;
    new Verbs(w, foe.holder, { cause: null, action: 'titan', element: null, source: 'rocket' })
      .shoot(eyeOf(foe), vec(-1), { speed: 60, land: (t) => t && strike(w, foe.holder, t, 100) });
    flow(w, 1.5);
    expect(lost(titan)).toBe(0);
    // Plus the 10% for the one titan in the steal chain.
    expect(lost(foe)).toBeCloseTo(damage * 1.1);
  });
  it('does nothing unless a code is being typed', () => {
    expect(hitWhile(false).titan.deflect).toBe(null);
  });
  it('leaves you open most of the time if you just sit behind the code pad', () => {
    const { w, me } = scene(['do-not-disturb', level]);
    const titan = board(w), foe = add(w, 'titan', vec(30), 900);
    titan.titan.braced = true;
    let covered = 0;
    for (let i = 0; i < 24; i++) {
      say(w, me, 'hurt', { dealt: 10, from: foe.holder } as Facts['hurt']);
      if (w.tick < titan.deflect.until) covered++;
      flow(w, 0.5);
    }
    expect(covered / 24).toBeLessThan(0.45);
  });
});

describe.each([{ level: 1, gain: 0.08, max: 5 }, { level: 3, gain: 0.16, max: 9 }])('Scrap Plating, level $level', ({ level, gain, max }) => {
  const stomp = (struck: number) => {
    const { w, me } = scene(['scrap-plating', level]);
    board(w);
    say(w, me, 'stomp', { at: vec(), radius: 8, struck: row(w, struck) });
    return { w, me };
  };
  it(`adds a plate per enemy stomped, up to ${max}, and they wear off`, () => {
    expect(stat(stomp(2).me, 'titan.armour')).toBeCloseTo(1 + 2 * gain);
    const { w, me } = stomp(12);
    expect(stat(me, 'titan.armour')).toBeCloseTo(1 + max * gain);
    flow(w, 8.1);
    expect(stat(me, 'titan.armour')).toBe(1);
  });
});

describe.each([{ level: 1, doom: 6, far: false }, { level: 3, doom: 8, far: true }])('Siren Song, level $level', ({ level, doom, far }) => {
  it('drags enemies in once, when the hull runs out, and holds together longer', () => {
    const { w, me } = scene(['siren-song', level]);
    const titan = board(w), foe = add(w, 'titan', vec(0, 0, -60), 900);
    const near = add(w, 'trooper', vec(10)), distant = add(w, 'trooper', vec(-18));
    strike(w, foe.holder, titan, 500);
    settle(w);
    expect(near.status.has('pulled')).toBe(false);
    strike(w, foe.holder, titan, 500);
    settle(w);
    expect(titan.doomAt - w.tick).toBe(doom * 60);
    expect([near.status.has('pulled'), distant.status.has('pulled')]).toEqual([true, far]);
    flow(w, 1);
    expect(near.pos.x).toBeLessThan(6);
    drain(w);
    strike(w, foe.holder, titan, 50);
    settle(w);
    expect(drain(w).filter((e) => e.t === 'pull')).toHaveLength(0);
    expect(stat(me, 'titan.doomTime')).toBeCloseTo(doom / 5);
  });
});
