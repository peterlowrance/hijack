import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import { ELEMENT_COLORS, SIGNAL_COLOR } from '../../src/render/ink/palettes';
import { changes, CREW, ELEMENT, RIP, upgradeFace } from '../../src/ui/look';
import { story } from '../../src/ui/screens/results';
import { neighbour } from '../../src/ui/screens/stack';
import { DEFAULT_KEYS, defaultSettings, readSettings, rebind, refuseKey } from '../../src/ui/settings';

describe('looks', () => {
  it('uses the ink the renderer prints each element in, except violet, which is lighter so it reads as text', () => {
    const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
    for (const e of ['shock', 'fire', 'frost', 'overdrive'] as const) expect(ELEMENT[e].colour).toBe(hex(ELEMENT_COLORS[e]));
    expect(RIP).toBe(hex(SIGNAL_COLOR));
  });
  it('gives every upgrade a face, and magenta only to boss parts', () => {
    for (const u of Content.upgrades.all) {
      const face = upgradeFace({ ...u, slot: Content.parts.has(u.id) ? Content.parts.get(u.id).slot : undefined });
      expect(face.what, u.id).not.toBe('');
      expect(face.colours.includes(RIP), u.id).toBe(u.kind === 'part');
    }
  });
  it('matches every crew member to the element they own', () => {
    for (const [id, c] of Object.entries(CREW)) expect(ELEMENT[c.element].crew).toBe(id);
  });
});

describe('repeat cards', () => {
  it('shows only the numbers that change, next to the old ones', () => {
    expect(changes({ now: 'Hits jump to 1 enemy, for 40% damage.', text: 'Hits jump to 2 enemy, for 50% damage.' })).toEqual([
      { text: 'Hits jump to', was: null, tail: '' }, { text: '2', was: '1', tail: '' }, { text: 'enemy, for', was: null, tail: '' },
      { text: '50%', was: '40%', tail: '' }, { text: 'damage.', was: null, tail: '' },
    ]);
  });
  it('leaves the comma out of the number', () => {
    expect(changes({ now: 'Up to 1, then stop.', text: 'Up to 2, then stop.' })[1]).toEqual({ text: '2', was: '1', tail: ',' });
  });
  it('prints a new card plainly', () => {
    expect(changes({ now: null, text: 'Your ults strike twice.' })).toEqual([{ text: 'Your ults strike twice.', was: null, tail: '' }]);
  });
});

describe('settings', () => {
  it('swaps keys instead of leaving something without one', () => {
    const r = rebind(DEFAULT_KEYS, 'reload', DEFAULT_KEYS.melee);
    expect(r.swapped).toBe('melee');
    expect(r.keys).toMatchObject({ reload: 'KeyF', melee: 'KeyR' });
  });
  it('refuses keys that would close the tab', () => {
    expect(refuseKey('ControlLeft')).toMatch(/browser/);
    expect(refuseKey('KeyX')).toBeNull();
  });
  it('starts from the defaults, survives a save, and repairs a broken one', () => {
    expect(readSettings({})).toEqual(defaultSettings());
    const mine = { ...defaultSettings(), fov: 110, flashes: 'reduced' as const, keys: { ...DEFAULT_KEYS, slide: 'KeyX' } };
    expect(readSettings(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
    expect(readSettings({ fov: 9000, sensitivity: 'fast', keys: { fire: 'KeyW' } })).toEqual({ ...defaultSettings(), fov: 120 });
  });
});

describe('moving through a menu with the arrow keys', () => {
  // Two columns: 0 over 1 on the left, 2 on the right.
  const boxes = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 300, y: 10 }];
  it('goes to the nearest button that way and stops at the end', () => {
    expect(neighbour(boxes, 0, 0, 1)).toBe(1);
    expect(neighbour(boxes, 0, 1, 0)).toBe(2);
    expect(neighbour(boxes, 2, -1, 0)).toBe(0);
    expect(neighbour(boxes, 1, 0, 1)).toBe(-1);
  });
});

describe('how a run ended, in one sentence', () => {
  const ended = (killedBy: string | null): string => story({ won: false, quit: false, biome: 'refinery', killedBy } as never);
  it('knows a soldier from the one and only boss, and from a pool of acid', () => {
    expect(ended('Artillery')).toBe('An Artillery got you in the Overgrown Refinery.');
    expect(ended('Distiller')).toBe('The Distiller got you in the Overgrown Refinery.');
    expect(ended('The Colossus')).toBe('The Colossus got you in the Overgrown Refinery.');
    expect(ended('Acid')).toBe('Acid got you in the Overgrown Refinery.');
  });
});
