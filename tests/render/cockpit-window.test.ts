import { describe, expect, it } from 'vitest';
import { COCKPITS, windowShape, type CockpitId } from '../../src/render/firstperson/cockpit-styles';
import { crackPane } from '../../src/render/firstperson/cracks';

const middle = (n: number[]) => (Math.min(...n) + Math.max(...n)) / 2, half = (n: number[]) => (Math.max(...n) - Math.min(...n)) / 2;

describe.each(Object.keys(COCKPITS) as CockpitId[])('the windscreen of %s', (id) => {
  const pane = windowShape(COCKPITS[id].window), xs = pane.map((p) => p[0]), ys = pane.map((p) => p[1]);

  it('never breaks in its middle, however bad the damage', () => {
    const { p } = crackPane(pane, 11, 11 + id.length * 7, 0), a = half(xs) * 0.58, b = half(ys) * 0.58, cx = middle(xs), cy = middle(ys);
    let inside = 0;
    for (let i = 0; i < p.length; i += 9) for (let k = 0; k <= 12; k++) for (let j = 0; j + k <= 12; j++) {
      const u = k / 12, v = j / 12, w = 1 - u - v;
      const x = p[i] * u + p[i + 3] * v + p[i + 6] * w, y = p[i + 1] * u + p[i + 4] * v + p[i + 7] * w;
      if (Math.abs(x - cx) < a && Math.abs(y - cy) < b) inside++;
    }
    expect(inside).toBe(0);
  });

  it('breaks more and more, right up to the end', () => {
    const { uv } = crackPane(pane, 11, 11 + id.length * 7, 0), broken = (damage: number) => uv.filter((t, i) => i % 2 === 0 && t < damage).length;
    expect(broken(0)).toBe(0);
    for (const d of [0.3, 0.5, 0.7, 0.9]) expect(broken(d + 0.1)).toBeGreaterThan(broken(d));
  });
});
