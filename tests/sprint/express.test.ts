// What only The Express promises: two trains, and never a moment in which the one you see is not the one you can stand on.
import { describe, expect, it } from 'vitest';
import { layoutSprint } from '../../src/game/arena/layout';
import { CARS, OTHERS, TRAIN } from '../../src/game/content/sprints/skycity.express';
import { Content } from '../../src/game/core/registry';
import { set, vec } from '../../src/game/core/vec';
import { BIOMES } from '../../src/game/core/vocab';
import { NO_INPUT } from '../../src/game/input';
import { PILOT } from '../../src/game/player/tuning';
import { Rng } from '../../src/game/random';
import { PER_BIOME } from '../../src/game/run/rooms';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

const id = 'skycity.express', SEEDS = [1, 2, 3, 4, 5, 6];
const planOf = (seed: number) => layoutSprint(Content.sprints.get(id), new Rng(seed, 'plan'));
const start = (seed: number) => {
  const game = new Session(newSave());
  game.save.opened = 5;
  game.begin({ seed, mode: 0, opening: false, from: { sprint: id, room: BIOMES.indexOf('skycity') * PER_BIOME + PER_BIOME - 1 } });
  return game;
};

describe('The Express', () => {
  it('has a second train that nobody can hook before it has caught up', () => {
    for (const seed of SEEDS) {
      const { arena, ways, cameos } = planOf(seed), top = cameos[1].on, rear = Math.min(...arena.solids.filter((_, i) => arena.looks[i] === 'express').map((s) => s.c.x - s.h.x));
      expect(rear).toBe(OTHERS[0][0]);
      // It starts to catch up once somebody is near enough to `top`.
      expect(rear - (ways[top].at.x - 5)).toBeGreaterThan(PILOT.hookRange - 0.5);
    }
  });

  it('keeps the Stormcaller on the other side from the second track, and off the train you are on', () => {
    for (const seed of SEEDS) {
      const { cameos, ways } = planOf(seed), across = ways.findIndex((w) => w.hook), side = Math.sign(ways[across].at.z);
      for (const c of cameos) {
        const mine = c.on >= across ? ways[across].at.z : 0;
        expect(Math.sign(c.to.z - mine)).toBe(-side);
        if (c.does.k === 'beside') expect(Math.abs(c.to.z - mine)).toBeGreaterThan(TRAIN.half + 8);
      }
    }
  });

  /** With nobody on guard, on way point `i`. */
  const at = (session: Session, i: number): void => {
    const { sprint: s, player: { pilot: me }, actors } = session.world;
    for (const a of actors) if (a.troop) a.alive = false;
    s.reached = i; set(me.pos, s.ways[i].at); set(me.prev, me.pos); me.vel = vec(); me.hp = me.maxHp;
  };
  const wait = (session: Session, seconds: number) => Array.from({ length: seconds * 60 }, () => session.step({ ...NO_INPUT, yaw: session.world.player.pilot.yaw })).flat();
  /** The carriages that are still there, by where they end. */
  const left = ({ world: { arena, solids } }: Session): number[] => arena.solids.flatMap((s, i) => (arena.looks[i] === 'wagon' || arena.looks[i] === 'express') && s.c.y - s.h.y <= TRAIN.foot && solids.solids[i].alive ? [s.c.x + s.h.x] : []);

  it('is blown up behind you, carriage by carriage, and never the one you would come back to', () => {
    for (const seed of [1, 2, 3]) {
      const session = start(seed), { sprint: s } = session.world;
      let was = left(session).length;
      s.ways.forEach((way, i) => {
        if (!way.firm || i < 2 || s.doneAt !== null) return;
        at(session, i); wait(session, 5);
        const now = left(session);
        expect(now.length, `way ${i}`).toBeLessThanOrEqual(was);
        expect(session.world.player.pilot.pos.y, `way ${i}`).toBeCloseTo(way.at.y, 1);
        was = now.length;
      });
      expect(s.falls).toBe(0);
      // Of the whole first train nothing, of the second the engine with the gate.
      expect(left(session)).toEqual([OTHERS[OTHERS.length - 1][1]]);
    }
  });

  it('leaves the first train alone while the bridge falls, and gives you time to see the train go', () => {
    const session = start(1), { sprint: s } = session.world, across = s.ways.findIndex((x) => x.hook), stings = (seconds: number): number => wait(session, seconds).filter((e) => e.t === 'chase' && e.stage === 'bites').length;
    at(session, across - 1);
    expect(stings(6)).toBe(0);
    expect(Math.min(...left(session))).toBe(CARS.steps[1]);
    at(session, across);
    expect(stings(3.5)).toBe(0);
    expect(Math.min(...left(session))).toBe(OTHERS[0][1]);
    expect(stings(6)).toBeGreaterThan(0);
  });

  it('cannot be run along without a jump', () => {
    const ends = [...Object.values(CARS), ...OTHERS];
    // The first gap is a little one, and the last ones of the first train are taken at the speed of a slide or on a wall.
    for (const i of [1, 3, 4, 11, 12, 13]) expect(ends[i + 1][0] - ends[i][1], `gap ${i}`).toBeGreaterThanOrEqual(5.5);
  });
});
