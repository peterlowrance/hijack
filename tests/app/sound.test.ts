import { describe, expect, it } from 'vitest';
import { swell } from '../../src/app/sound';

describe('the music of a sprint', () => {
  it('builds up from calm to all out, and is silent when it hits', () => {
    const at = (progress: number, boss: number | null = null, doneAt: number | null = null) => ({ progress, doneAt, cameos: [{ from: boss, over: false }] as never, chase: null });
    expect(swell('still', at(0))).toBe('explore');
    expect(swell('slides', at(0.05))).toBe('fight');
    expect(swell('drifts', at(0.4))).toBe('fight');
    expect(swell('drifts', at(0.5, 900))).toBe('rampage');
    expect(swell('last', at(0.8))).toBe('rampage');
    expect(swell('hit', at(0.95))).toBeNull();
    expect(swell('last', at(1, 900, 2000))).toBeNull();
    // One without anything that travels rises all the same.
    expect([0, 0.3, 0.7].map((p) => swell('still', at(p)))).toEqual(['explore', 'fight', 'rampage']);
  });
});
