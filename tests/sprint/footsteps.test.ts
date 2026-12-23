// What only the Graveyard's run promises: the foot comes down in front of the player, takes the ground with it, and there is always a way through under it.
import { describe, expect, it } from 'vitest';
import { COMES_DOWN, STAMPED } from '../../src/game/content/sprints/graveyard.footsteps';
import { dist, pitchOf, set, sub, vec, yawOf } from '../../src/game/core/vec';
import { blocked } from '../../src/game/director/places';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';
import { eyeOf } from '../../src/game/core/world';
import { PILOT } from '../../src/game/player/tuning';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

const id = 'graveyard.footsteps', { edge, foot, long, deep, ends } = STAMPED;
function start(seed: number) {
  const game = new Session(newSave());
  game.save.opened = 5;
  game.begin({ seed, mode: 0, opening: false, from: { sprint: id, room: 15 } });
  const w = game.world, me = w.player.pilot, s = w.sprint, on = s.pieces.find((p) => p.def.id === 'foot').def.on;
  for (const a of w.actors) if (a.troop) a.alive = false;
  const step = (n: number, o: Partial<InputFrame> = {}) => { for (let i = 0; i < n; i++) game.step({ ...NO_INPUT, yaw: -Math.PI / 2, ...o }); };
  const put = (x: number, y: number, z = 0) => { set(me.pos, vec(x, y, z)); set(me.prev, me.pos); me.vel = vec(); };
  return { w, me, s, on, step, put };
}
/** It has come down, and somebody stands at `x` in the pit. */
function landed(x: number) {
  const r = start(1);
  r.s.reached = r.on; r.put(edge - 8, 0);
  r.step((COMES_DOWN.after + 1.5) * 60);
  r.put(x, -deep);
  return r;
}

describe('the foot of the Colossus', () => {
  it('waits for the player, and then lands ahead of whoever runs on without a break', () => {
    const { w, me, s, on, step, put } = start(2), piece = s.pieces.find((p) => p.def.id === 'foot');
    step(300);
    expect(piece.movesAt).toBeNull();
    s.reached = on; put(s.ways[on].at.x, s.ways[on].at.y, s.ways[on].at.z);
    step(1);
    while (w.tick < piece.restsAt) step(1, { moveZ: 1 });
    expect(foot - long / 2 - me.pos.x).toBeGreaterThan(8);
    expect(foot - me.pos.x).toBeLessThan(45);
  });

  it('takes whoever stands on the road down with the ground, unhurt but for its own blow', () => {
    const { me, s, on, step, put } = start(1);
    s.reached = on; put(edge + 5, 0);
    step((COMES_DOWN.after + 1.2) * 60);
    expect(me.pos.y).toBeLessThan(-0.5);
    expect(s.falls).toBe(0);
    expect(me.hp).toBeGreaterThanOrEqual(me.maxHp - 20);
  });

  it('leaves room to slide under and none to walk, from a run as well as from a standstill right in front of it', () => {
    const { w, me } = landed(foot);
    expect(blocked(w.solids, vec(foot, -deep, 0), me.radius, PILOT.tall)).toBe(true);
    expect(blocked(w.solids, vec(foot, -deep, 0), me.radius, PILOT.low)).toBe(false);
    const still = landed(foot - long / 2 - 0.5);
    still.step(40, { moveZ: 1 });
    expect(still.me.pos.x).toBeLessThan(foot - long / 2);
    still.step(1, { moveZ: 1, pressed: Btn.slide, held: Btn.slide });
    still.step(150, { moveZ: 1, held: Btn.slide });
    expect(still.me.pos.x).toBeGreaterThan(ends);
  });
});

describe('the way after the Colossus', () => {
  it('pulls whoever grapples up on to the beam or over it, with the foot in sight', () => {
    for (const seed of [1, 2, 3]) for (const jumps of [false, true]) for (const off of [-0.5, 0, 0.5]) for (const forward of [0, 1]) {
      const { w, me, s, on, step, put } = start(seed), { hook } = s.ways[on];
      s.reached = on - 1; put(35, s.ways[on - 1].at.y, off * 6);
      if (jumps) step(10, { pressed: Btn.jump, held: Btn.jump, moveZ: 1 });
      const look = sub(vec(hook.x, hook.y + off, hook.z + off), eyeOf(me)), aim = { yaw: yawOf(look), pitch: pitchOf(look), moveZ: forward };
      step(1, { ...aim, pressed: Btn.alt });
      expect(w.player.mode.k).toBe('hooked');
      while (w.player.mode.k === 'hooked') step(1, aim);
      let blind = 0;
      while (!w.solids.clear(eyeOf(me), vec(foot, 9, 0)) && blind < 120) { step(1, { moveZ: forward }); blind++; }
      expect(blind, `seed ${seed}, off ${off}, jumps ${jumps}, forward ${forward}`).toBeLessThan(forward ? 25 : 55);
    }
  });

  it('has shells find whoever stands about anywhere in the open, and never kills them', () => {
    for (const i of [2, 3, 4, 6, 7, 9, 12, 14]) {
      const { me, s, step, put } = start(1), { at } = s.ways[i];
      s.reached = i; put(at.x, at.y, at.z);
      step(60 * 20);
      expect(me.maxHp - me.hp, `way ${i}`).toBeGreaterThan(20);
      expect(me.alive).toBe(true);
    }
  });

  it('keeps the shelling behind the player, lets it catch up with nobody who runs, and takes no floor away', () => {
    const { w, me, s, step, put } = start(1), { version } = w.solids;
    expect(s.chase.from).toBeNull();
    put(s.ways[2].at.x, s.ways[2].at.y); step(1);
    for (let n = 0; n < 60 * 4; n++) { step(1, { moveZ: 1 }); if (n > 60) expect(me.pos.x - s.chase.at).toBeGreaterThan(9); }
    step(60 * 3);
    expect(me.pos.x - s.chase.at).toBeLessThan(6);
    expect(w.solids.version).toBe(version);
    // Put back after a fall, nobody stands in the middle of it.
    put(-90, 0); step(1);
    expect(s.chase.at).toBeLessThan(-94);
  });

  it('leads whoever runs on beside the road into the pit and out under the foot', () => {
    for (const z of [-10, -7, -5, 5, 7, 10]) {
      const { me, step, put, s, on } = start(1);
      s.reached = on; put(104, 0, z);
      step((COMES_DOWN.after + 0.6) * 60);
      put(104, 0, z);
      step(150, { moveZ: 1 });
      expect(Math.abs(me.pos.z), `from ${z}`).toBeLessThan(STAMPED.wide / 2);
      step(1, { moveZ: 1, pressed: Btn.slide, held: Btn.slide });
      step(150, { moveZ: 1, held: Btn.slide });
      expect(me.pos.x, `from ${z}`).toBeGreaterThan(ends);
      expect(dist(me.pos, s.ways[s.ways.length - 1].at)).toBeLessThan(30);
    }
  });
});
