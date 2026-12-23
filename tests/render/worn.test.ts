import { describe, expect, it } from 'vitest';
import type { Action, Element } from '../../src/game/core/vocab';
import { inTurn, wornOn } from '../../src/render/firstperson/worn';

const has = (action: Action | null, element: Element, level = 1) => ({ def: { action, elements: [element] }, level });
const names = (list: readonly { element: Element; level: number }[]) => list.map((w) => `${w.element} ${w.level}`);

describe('what a weapon wears', () => {
  it('is only what your upgrades give to that weapon', () => {
    const owned = [has('gun', 'fire', 3), has('titan', 'frost', 2), has('stomp', 'shock'), has(null, 'magnet')];
    expect(names(wornOn(owned, 'gun'))).toEqual(['fire 3']);
    expect(names(wornOn(owned, 'titan'))).toEqual(['frost 2']);
    expect(wornOn(owned, 'eject')).toHaveLength(0);
  });

  it('is two elements at most: the strongest, and of equals the newest', () => {
    expect(names(wornOn([has('gun', 'fire'), has('gun', 'shock', 3), has('gun', 'frost')], 'gun'))).toEqual(['shock 3', 'frost 1']);
    expect(names(wornOn([has('gun', 'fire'), has('gun', 'frost')], 'gun'))).toEqual(['frost 1', 'fire 1']);
  });

  it('comes off again', () => {
    wornOn([has('gun', 'fire'), has('gun', 'frost')], 'gun');
    expect(wornOn([], 'gun')).toHaveLength(0);
  });

  it('lets two elements take turns on the shots', () => {
    const worn = wornOn([has('gun', 'fire'), has('gun', 'frost')], 'gun'), seen = new Set(Array.from({ length: 60 }, (_, tick) => inTurn(worn, tick)));
    expect(seen).toEqual(new Set(['fire', 'frost']));
    expect(inTurn([], 5)).toBeNull();
  });
});
