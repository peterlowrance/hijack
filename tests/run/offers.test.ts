import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import type { UpgradeDef } from '../../src/game/core/types';
import { BIOMES, BOSSES, ELEMENTS } from '../../src/game/core/vocab';
import { MODES, rulesOf } from '../../src/game/run/modes';
import { deal, dealDoors, doorText, elementsOf, fits, levelOf, maxed, rollParts, take, markOf } from '../../src/game/run/offers';
import { biomeOf, isBossRoom, ROOMS, roomSpec, roll } from '../../src/game/run/rooms';
import { newCareer, type RunState } from '../../src/game/run/state';

const career = newCareer();
const start = (o: Partial<RunState> = {}): RunState => ({
  seed: 1, mode: 0, room: 0, cleared: 0, arena: Content.arenas.all[0].id, reward: { kind: 'heal' }, elite: false, hp: 100, maxHp: 100,
  order: [...BIOMES], sprint: null, guns: [{ id: 'machinegun', mark: 1 }], hand: 0, upgrades: [], seenArenas: [], bossParts: rollParts({ seed: 1, mode: 0 }, career), boosts: [], rerolls: 1, revives: 0, bestChain: 0, ...o,
});
const all = Content.upgrades.all, boons = all.filter((d) => d.kind === 'boon');
/** Plays the choices of a whole run without the fights. `pick` chooses from what is on offer. */
function through(seed: number, pick: (run: RunState, ids: string[]) => number, each: (run: RunState, d: { doors: ReturnType<typeof dealDoors>; cards: ReturnType<typeof deal> }) => void = () => {}): RunState {
  const run = start({ seed, reward: { kind: 'boon', element: ELEMENTS[seed % 5] } });
  for (; run.room < ROOMS; run.room++) {
    const cards = isBossRoom(run.room) ? [] : deal(run, career, run.reward, roll(run, `c${run.room}`));
    const doors = run.room < ROOMS - 1 ? dealDoors(run, career) : [];
    each(run, { doors, cards });
    if (cards.length) { const c = cards[pick(run, cards.map((x) => x.id))]; c.kind === 'gun' ? run.guns.splice(run.guns.length > 1 ? 0 : 1, 1, { id: c.id, mark: c.level }) : take(run, c.id); }
    if (doors.length) { const d = doors[Math.floor(roll(run, `d${run.room}`).next() * doors.length)]; run.reward = d.reward; run.elite = d.elite; }
  }
  return run;
}

describe('doors', () => {
  it('offer three different promises, always one boon, and the boss has a door to itself', () => {
    for (let seed = 0; seed < 150; seed++) through(seed, () => 0, (run, { doors }) => {
      if (run.room === ROOMS - 1) return;
      if (isBossRoom(run.room + 1) || isBossRoom(run.room)) { expect(doors).toHaveLength(1); return; }
      expect(doors).toHaveLength(3);
      expect(new Set(doors.map((d) => JSON.stringify(d.reward))).size).toBe(doors.length);
      expect(doors.some((d) => d.reward.kind === 'boon')).toBe(true);
      for (const d of doors) { const { title, text } = doorText(run, d); expect(title && text).toBeTruthy(); expect(text.split(' ').length, text).toBeLessThanOrEqual(d.reward.kind === 'gamble' ? 21 : 13); }
    });
  });
  it('lead to the right biome', () => {
    for (let room = 0; room < ROOMS - 1; room++) for (const d of dealDoors(start({ room }), career)) {
      const here = Content.arenas.all.some((a) => a.biome === biomeOf(start({}), room + 1));
      if (here) expect(Content.arenas.get(d.arena).biome).toBe(biomeOf(start({}), room + 1));
    }
  });
  it('keep offering a gun until you carry two', () => {
    if (Content.weapons.all.length < 2) return;
    for (let seed = 0; seed < 50; seed++) {
      expect(dealDoors(start({ seed }), career).some((d) => d.reward.kind === 'gun')).toBe(true);
    }
  });
  it('never offer healing at full health, and always when limping', () => {
    let hurt = 0;
    for (let seed = 0; seed < 100; seed++) {
      expect(dealDoors(start({ seed, room: 4 }), career).some((d) => d.reward.kind === 'heal')).toBe(false);
      if (dealDoors(start({ seed, room: 4, hp: 25 }), career).some((d) => d.reward.kind === 'heal')) hurt++;
    }
    expect(hurt).toBe(100);
  });
  it('lean towards elements you already have', () => {
    const count = (run: Partial<RunState>): number => {
      let n = 0;
      for (let seed = 0; seed < 400; seed++) n += dealDoors(start({ seed, room: 4, ...run }), career).filter((d) => d.reward.kind === 'boon' && d.reward.element === 'fire').length;
      return n;
    };
    expect(count({ upgrades: [{ id: 'gun.fire', level: 1 }] })).toBeGreaterThan(count({}) * 1.15);
  });
});

describe('guns', () => {
  it('found later hit harder, and a better one takes the place of the one you know', () => {
    const run = start({ seed: 3, room: 9, reward: { kind: 'gun' }, guns: [{ id: 'machinegun', mark: 1 }, { id: 'shotgun', mark: 3 }] }), seen = new Set<string>();
    for (let i = 0; i < 40; i++) for (const c of deal(run, career, run.reward, roll(run, `g${i}`))) {
      seen.add(c.id);
      expect([c.name.endsWith(' Mk 3'), c.level]).toEqual([true, 3]);
      if (c.id === 'machinegun') expect(c.replaces).toBe('Machine Gun');
    }
    expect([seen.has('machinegun'), seen.has('shotgun')]).toEqual([true, false]);
  });
});

describe('cards', () => {
  it('are never dead: what a card needs, the build can already do', () => {
    for (let seed = 0; seed < 150; seed++) through(seed, () => 0, (run, { cards }) => {
      for (const c of cards) {
        if (c.kind === 'gun') { expect(run.guns.some((g) => g.id === c.id && g.mark >= c.level)).toBe(false); expect(c.level).toBe(markOf(run)); continue; }
        const def = Content.upgrades.get(c.id);
        expect(fits(run, def), `${c.id} for ${JSON.stringify(run.upgrades)}`).toBe(true);
        expect(c.text).not.toMatch(/[{}]|NaN/);
      }
      expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    });
  });
  it('always have exactly one that simply makes you stronger, the last of the three', () => {
    for (let seed = 0; seed < 150; seed++) through(seed, (run, ids) => ids.length - 1, (run, { cards }) => {
      if (!cards.length || cards[0].kind === 'gun' || cards[0].kind === 'gamble') return;
      expect(cards, JSON.stringify(run.reward)).toHaveLength(3);
      expect(cards.map((c) => !!Content.upgrades.get(c.id).plain)).toEqual([false, false, true]);
    });
  });
  it('hold a duo back until both of its elements are there, then offer it often', () => {
    const duo = all.find((d) => d.kind === 'duo') as UpgradeDef, [a, b] = duo.elements;
    const one = boons.filter((d) => d.elements[0] === a).map((d) => ({ id: d.id, level: 1 }));
    const two = boons.filter((d) => d.elements[0] === b).map((d) => ({ id: d.id, level: 1 }));
    expect(fits(start({ upgrades: one }), duo)).toBe(false);
    let seen = 0;
    for (let seed = 0; seed < 100; seed++) {
      const run = start({ seed, upgrades: [...one.slice(0, 3), ...two.slice(0, 3)] });
      const reward = { kind: 'boon', element: a } as const;
      expect(deal(start({ seed, upgrades: one }), career, reward, roll(run, 'x')).some((c) => c.id === duo.id)).toBe(false);
      if (deal(run, career, reward, roll(run, 'x')).some((c) => c.kind === 'duo')) seen++;
    }
    if (duo.needs.every((t) => [...one.slice(0, 3), ...two.slice(0, 3)].some((u) => Content.upgrades.get(u.id).gives?.includes(t)))) expect(seen).toBeGreaterThan(50);
  });
  it('a repeat levels up the one you have, and stops being offered once it cannot grow', () => {
    const run = start();
    take(run, 'gun.shock'); take(run, 'gun.shock');
    expect(run.upgrades).toEqual([{ id: 'gun.shock', level: 2 }]);
    for (let i = 0; i < 40; i++) take(run, 'gun.shock');
    expect(maxed(run, Content.upgrades.get('gun.shock'))).toBe(true);
    for (let seed = 0; seed < 40; seed++) {
      expect(deal(run, career, { kind: 'boon', element: 'shock' }, roll({ seed }, 'x')).some((c) => c.id === 'gun.shock')).toBe(false);
    }
  });
  it('show what a repeat changes from and to', () => {
    const run = start({ upgrades: boons.filter((d) => d.elements[0] === 'fire').map((d) => ({ id: d.id, level: 1 })) });
    for (const c of deal(run, career, { kind: 'boon', element: 'fire' }, roll(run, 'x'))) if (c.kind === 'boon') {
      expect(c.level).toBe(2);
      expect(c.now).not.toBe(c.text);
    }
  });
  it('are the same for the same seed', () => {
    expect(through(9, () => 0).upgrades).toEqual(through(9, () => 0).upgrades);
    expect(through(9, () => 0).upgrades).not.toEqual(through(10, () => 0).upgrades);
  });
});

describe('modes', () => {
  it('each harder mode keeps every rule of the ones before', () => {
    const [easy, hard] = [rulesOf(0), rulesOf(MODES.length - 1)];
    expect(easy).toMatchObject({ budget: 1, healing: 1, extraParts: 0 });
    expect(hard.budget).toBeGreaterThan(1); expect(hard.taken).toBeGreaterThan(easy.taken);
    expect(hard.healing).toBeLessThan(1); expect(hard.elitesFrom).toBeLessThan(ROOMS); expect(hard.extraParts).toBe(1);
  });
  it('bosses roll parts of their own, never all of one kind when there is a choice', () => {
    for (let seed = 0; seed < 60; seed++) {
      const parts = rollParts({ seed, mode: 0 }, career);
      for (const b of BOSSES) {
        const own = Content.parts.all.filter((p) => p.boss === b), slots = new Set(own.map((p) => p.slot)), defs = parts[b].map((id) => Content.parts.get(id));
        expect(defs.every((p) => p.boss === b)).toBe(true);
        expect(new Set(parts[b]).size).toBe(parts[b].length);
        if (slots.size > 1 && defs.length > 1) expect(new Set(defs.map((p) => p.slot)).size).toBeGreaterThan(1);
      }
    }
  });
  it('fights grow towards the end of a run', () => {
    const spec = (room: number) => roomSpec(start({ room }), career);
    expect(spec(14).budget).toBeGreaterThan(spec(0).budget);
    expect(spec(14).hull).toBeGreaterThan(spec(0).hull);
  });
});

it('a build finds things that work together: most finished runs hold a duo or a passive that needs something', () => {
  let together = 0;
  const n = 100;
  for (let seed = 0; seed < n; seed++) {
    const run = through(seed, (r, ids) => {
      const i = ids.findIndex((id) => Content.upgrades.has(id) && Content.upgrades.get(id).kind === 'duo');
      return i < 0 ? 0 : i;
    });
    expect(elementsOf(run).size).toBeGreaterThan(0);
    if (run.upgrades.some((u) => { const d = Content.upgrades.get(u.id); return d.kind === 'duo' || (d.kind === 'glue' && d.needs?.length); })) together++;
    expect(run.upgrades.every((u) => levelOf(run, u.id) > 0)).toBe(true);
  }
  expect(together / n).toBeGreaterThan(0.6);
});
