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
