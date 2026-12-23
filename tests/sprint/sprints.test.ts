// Rules every stretch before a boss has to keep, in every version of it. A new file in content/sprints is checked by itself.
import { describe, expect, it } from 'vitest';
import { layoutSprint } from '../../src/game/arena/layout';
import { Content } from '../../src/game/core/registry';
import type { EnemyId } from '../../src/game/core/vocab';
import { copy, dist, lerp, pitchOf, set, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { eyeOf, type World } from '../../src/game/core/world';
import { blocked, standing } from '../../src/game/director/places';
import { play } from '../../src/game/headless/play';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';
import { PILOT } from '../../src/game/player/tuning';
import { Rng } from '../../src/game/random';
import { BIOMES } from '../../src/game/core/vocab';
import { PER_BIOME, roll } from '../../src/game/run/rooms';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import { SPRINT, newRide, rideAt } from '../../src/game/sprint';
import { CAMEO } from '../../src/game/sprint/cameo';
import { CHASE } from '../../src/game/sprint/chase';
import { boxOf, solidAfter, solidBefore } from '../../src/game/sprint/pieces';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1), DOWN = vec(0, -1, 0);
const planOf = (id: string, seed: number) => layoutSprint(Content.sprints.get(id), roll({ seed }, 'plan.3'));
/** What makes two runs through it different. */
const version = (id: string, seed: number): string => { const { ways, pieces, guards } = planOf(id, seed); return JSON.stringify({ ways, pieces, guards }); };

class Runner {
  readonly game = new Session(newSave());
  readonly w: World;
  constructor(readonly id: string, readonly seed: number, mode = 0) {
    this.game.save.opened = 5;
    const { biome } = Content.sprints.get(id);
    this.game.begin({ seed, mode, opening: false, from: { sprint: id, room: BIOMES.indexOf(biome) * PER_BIOME + 3 } });
    this.w = this.game.world;
  }
  get me() { return this.w.player.pilot; }
  get s() { return this.w.sprint; }
  step(o: Partial<InputFrame> = {}) { return this.game.step({ ...NO_INPUT, yaw: this.me.yaw, ...o }); }
  /** Guards are for other tests. */
  alone(): this { for (const a of this.w.actors) if (a.troop) a.alive = false; return this; }
  /** Nothing comes apart behind them: that is for other tests too. */
  calm(): this { (this.s as { chase: unknown }).chase = null; return this; }
  /** Everything that falls has fallen, and the player stands on way point `i`. */
  settled(i: number): this {
    this.calm();
    this.s.reached = this.s.ways.length - 2;
    for (let n = 0; n < 60 * 8; n++) this.step();
    this.s.reached = i;
    this.put(this.s.ways[i].at);
    return this;
  }
  put(at: Vec): void { set(this.me.pos, at); set(this.me.prev, at); this.me.vel = vec(); this.step(); this.step(); }
}

describe.each(Content.sprints.all.map((d) => d.id))('%s', (id) => {
  it('is the same for the same seed, and has at least three versions', () => {
    for (const seed of SEEDS) expect(version(id, seed)).toBe(version(id, seed));
    expect(new Set(SEEDS.map((s) => version(id, s))).size).toBeGreaterThanOrEqual(3);
    expect(layoutSprint(Content.sprints.get(id), new Rng(1, 'any')).ways.length).toBeGreaterThan(5);
  });

  it.each(SEEDS)('version %i: starts at the start, ends at the gate, and has room to stand at every firm way point', (seed) => {
    const { arena, ways, pieces, health } = planOf(id, seed), last = ways[ways.length - 1], r = new Runner(id, seed).alone();
    expect(arena.spawns.pilot[0]).toEqual(ways[0].at);
    expect(arena.doors).toHaveLength(1);
    expect(dist(arena.doors[0].at, last.at)).toBeLessThan(8);
    expect(last.firm).toBe(true);
    expect(Math.max(...ways.map((p) => dist(p.at, ways[0].at)))).toBe(dist(last.at, ways[0].at));
    const firm = (when: string): void => ways.forEach((p, i) => { if (p.firm) expect(standing(r.w.solids, p.at, 0.8, 2), `way ${i} ${when}`).not.toBeNull(); });
    firm('at the start');
    r.settled(0);
    firm('at the end');
    for (const h of health) expect(standing(r.w.solids, h.at, 0.6, 1.9), 'health').not.toBeNull();
    for (const p of pieces) {
      expect(p.on).toBeGreaterThan(0);
      expect(p.on).toBeLessThan(ways.length);
      if (solidBefore(p)) expect(p.from.roll, p.id).toBe(0);
      if (solidAfter(p)) expect(p.to.roll, p.id).toBe(0);
      // Nobody can be on it when the ground goes away, however fast they are.
      if (p.solid === 'before') expect(Math.hypot(boxOf(p, p.from).c.x - ways[p.on].at.x, boxOf(p, p.from).c.z - ways[p.on].at.z) - Math.hypot(p.size.x, p.size.z) / 2, p.id).toBeGreaterThan(SPRINT.near + p.wait * PILOT.maxFlat);
    }
  }, 30_000);

  it.each(SEEDS.slice(0, 8))('version %i: every leg can be done with the obvious move', (seed) => {
    const legs = planOf(id, seed).ways;
    for (let i = 0; i + 1 < legs.length; i++) {
      if (!legs[i].firm) continue;
      const r = new Runner(id, seed).alone().settled(i), { w, me, s } = r, falls = s.falls;
      // As far as the next firm ground: over a wall that takes more than one leg.
      const goal = legs.findIndex((p, n) => n > i && p.firm);
      let hop = 0, hooked = false;
      for (let n = 0; n < 60 * 9 && s.reached < goal && s.falls === falls; n++) {
        const next = s.ways[s.reached + 1], to = next.how === 'wallrun' && !next.firm ? vec(Math.min(next.at.x, me.pos.x + 7), 0, next.at.z) : next.at, wall = w.player.wall;
        let way = sub(to, me.pos), pressed = 0;
        if (wall) way = vec(-wall.normal.z * Math.sign(-wall.normal.z * way.x + wall.normal.x * way.z), 0, wall.normal.x * Math.sign(-wall.normal.z * way.x + wall.normal.x * way.z));
        const l = Math.hypot(way.x, way.z) || 1, ahead = vec(me.pos.x + (way.x / l) * 0.6, me.pos.y + 0.5, me.pos.z + (way.z / l) * 0.6);
        let yaw = yawOf(way), pitch = 0, moveZ = 1;
        if (next.how === 'grapple' && !hooked) {
          const look = sub(next.hook, eyeOf(me));
          expect(dist(next.hook, eyeOf(me)), 'hook in reach').toBeLessThan(PILOT.hookRange - 2);
          yaw = yawOf(look); pitch = pitchOf(look); moveZ = 0;
          if (n > 5) { pressed = Btn.alt; hooked = true; }
        } else if (me.grounded && next.how !== 'grapple' && (!w.solids.ray(ahead, DOWN, 1.6) || me.wall)) { pressed = Btn.jump; hop = 25; }
        // Off the wall a moment before it lets go.
        else if (wall && w.tick - wall.since > PILOT.wallTicks - 12 && !w.solids.ray(ahead, DOWN, 6)) { pressed = Btn.jump; hop = 25; }
        r.step({ yaw, pitch, moveZ, pressed, held: hop-- > 0 ? Btn.jump : 0 });
      }
      expect(s.falls - falls, `leg ${i} to ${goal}`).toBe(0);
      expect(s.reached, `leg ${i} to ${goal} by ${legs[goal].how}`).toBeGreaterThanOrEqual(goal);
    }
  }, 60_000);

  it.each(SEEDS.slice(0, 6))('version %i: whoever stands where a piece lands is pushed clear, and it is solid afterwards', (seed) => {
    planOf(id, seed).pieces.forEach((def, i) => {
      if (!solidAfter(def)) return;
      const r = new Runner(id, seed).alone(), { w, s, me } = r, piece = s.pieces[i], { c } = boxOf(def, def.to), foot = def.to.at, k = [0, 0.35, 0.7][seed % 3], at = standing(w.solids, vec(c.x + (c.x - foot.x) * k, c.y, c.z + (c.z - foot.z) * k), 0.4, 1.8, 6);
      expect(at, `${def.id} comes down on something`).not.toBeNull();
      s.reached = def.on;
      for (let n = 0; n < 60 * 12 && piece.solid === null || w.tick <= piece.restsAt; n++) {
        if (piece.restsAt === null || w.tick < piece.restsAt) { set(me.pos, at); me.vel = vec(); }
        r.step();
      }
      expect(piece.solid, def.id).not.toBeNull();
      expect(w.tick - piece.restsAt, `${def.id} is solid soon`).toBeLessThan(90);
      expect(blocked(w.solids, me.pos, me.radius, me.height), def.id).toBe(false);
      expect(me.alive).toBe(true);
      expect(s.falls).toBe(0);
    });
  }, 60_000);

  it('has a few guards of the simplest kinds, on firm ground, and not many who could shoot you on a wall or a line', () => {
    for (const seed of SEEDS) {
      const { guards, ways } = planOf(id, seed), { w } = new Runner(id, seed);
      expect(guards.length).toBeLessThanOrEqual(12);
      const simple: EnemyId[] = ['grunt', 'shield', 'climber'];
      for (const g of guards) {
        expect(simple).toContain(g.id);
        expect(standing(w.solids, g.at, 0.4, 1.8), `seed ${seed}`).not.toBeNull();
      }
      for (let i = 1; i < ways.length; i++) {
        if (ways[i].how !== 'wallrun' && ways[i].how !== 'grapple') continue;
        const near = guards.filter((g) => g.id !== 'climber' && [0.2, 0.5, 0.8].some((k) => dist(g.at, lerp(ways[i - 1].at, ways[i].at, k)) < 24));
        expect(near.length, `seed ${seed}, way ${i}`).toBeLessThanOrEqual(3);
      }
    }
  });

  it.each(SEEDS.slice(0, 8))('version %i: nowhere on the way is there a place to run into and not get out of', (seed) => {
    const { solids } = new Runner(id, seed).w, { arena } = planOf(id, seed);
    // Under every ramp there is less room than somebody crouching needs, or a wall.
    arena.looks.forEach((look, i) => {
      if (look !== 'ramp') return;
      const { c, h, yaw, pitch } = arena.solids[i];
      for (let k = -0.9; k <= 0.9; k += 0.1) for (const side of [-0.8, 0, 0.8]) {
        const l = k * h.z, x = c.x - Math.sin(yaw) * -l * Math.cos(pitch) + Math.cos(yaw) * side * h.x, z = c.z - Math.cos(yaw) * -l * Math.cos(pitch) - Math.sin(yaw) * side * h.x;
        const top = 20 - solids.ray(vec(x, 20, z), DOWN, 40).dist, floor = c.y - Math.sin(Math.abs(pitch)) * h.z - 1;
        for (let y = Math.max(0, floor); y < top - 1.4; y += 0.1) expect(blocked(solids, vec(x, y, z), 0.4, PILOT.low + 0.35), `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`).toBe(true);
      }
    });
  });

  it('is got through by every kind of player, with nothing broken', () => {
    for (const bot of ['novice', 'average', 'expert'] as const) for (const seed of [1, 2, 3]) {
      const { sprints: [run], broken } = play({ kind: 'sprint', sprint: id, bot, seed, mode: 0, veteran: false });
      expect(broken, `${bot} ${seed}`).toEqual([]);
      expect(run.done, `${bot} ${seed}`).toBe(true);
      expect(run.seconds).toBeGreaterThan(15);
      expect(run.seconds).toBeLessThan(75);
    }
  }, 60_000);

  it('plays out the same twice', () => {
    const job = { kind: 'sprint', sprint: id, bot: 'average', seed: 7, mode: 0, veteran: true, builds: true } as const;
    expect(play(job).hash).toBe(play(job).hash);
  }, 30_000);

  it('travels without a jerk, and gets there exactly when it says', () => {
    const { ride: def } = planOf(id, 1);
    if (!def) return;
    for (const lastFrom of [200, 900, 2400, 9000]) {
      const ride = { def, from: 60, lastFrom, hitsAt: lastFrom + def.last.seconds * 60 }, now = newRide();
      expect(rideAt({ ...ride, from: null }, 500, now)).toMatchObject({ gone: 0, offset: 0, speed: 0, shake: 0 });
      let was = 0, sailed = 0, fast = 0;
      for (let t = 60; t < ride.hitsAt + 300; t++) {
        const { gone, offset, speed, shake } = rideAt(ride, t, now);
        expect(offset).toBeGreaterThanOrEqual(was - 1e-9);
        expect(offset - was, `tick ${t}`).toBeLessThan(Math.max(fast, speed) / 60 + 0.05);
        // What goes past goes at the speed it says, and it never dawdles before it hits.
        expect(gone - sailed, `tick ${t}`).toBeGreaterThan(Math.min(fast, speed) / 60 - 0.05);
        expect(gone - sailed, `tick ${t}`).toBeLessThan(Math.max(fast, speed) / 60 + 0.05);
        if (t > 60 + def.slide.seconds * 60 && t < ride.hitsAt) expect(speed, `tick ${t}`).toBeGreaterThan(def.cruise * 0.7);
        expect(shake).toBeLessThanOrEqual(1);
        was = offset; sailed = gone; fast = speed;
        if (t === ride.hitsAt) expect(offset).toBeCloseTo(def.metres, 5);
      }
      expect(now.speed).toBeLessThan(0.5);
    }
  });
});

describe('a sprint', () => {
  const id = Content.sprints.all[0].id;
  const fall = (r: Runner): number => { const { falls } = r.s; set(r.me.pos, vec(r.me.pos.x, -4, 40)); r.me.vel = vec(); let n = 0; for (; n < 300 && r.s.falls === falls; n++) r.step(); return n; };

  it('puts you back on the last firm way point within a second, for 10 health, whatever the mode', () => {
    for (const mode of [0, 5]) {
      const r = new Runner(id, 3, mode).alone();
      r.s.reached = 3; r.put(r.s.ways[3].at);
      const { hp } = r.me;
      expect(fall(r)).toBeLessThan(60);
      expect(dist(r.me.pos, r.s.ways[3].at)).toBeLessThan(0.5);
      expect(r.me.hp).toBeCloseTo(hp - SPRINT.fallHurts, 3);
      expect(r.game.phase).toBe('sprint');
    }
  });

  it('never takes the last of your health', () => {
    const r = new Runner(id, 3).alone();
    r.me.hp = 14; fall(r);
    expect(r.me.hp).toBeCloseTo(SPRINT.leaves, 3);
    for (let n = 0; n < 5; n++) fall(r);
    expect(r.me.hp).toBeCloseTo(SPRINT.leaves, 3);
    r.me.hp = 4; fall(r);
    expect(r.me.hp).toBe(4);
    expect(r.me.alive).toBe(true);
  });

  it('sets you down on the far side after three falls at one spot', () => {
    const r = new Runner(id, 3).alone(), air = r.s.ways.findIndex((p) => !p.firm);
    r.s.reached = air - 1; r.put(r.s.ways[air - 1].at);
    fall(r); fall(r);
    expect(r.s.reached).toBe(air - 1);
    fall(r);
    expect(r.s.reached).toBe(air + 1);
    expect(dist(r.me.pos, r.s.ways[air + 1].at)).toBeLessThan(0.5);
  });

  it('counts a later way point, and its progress never goes down', () => {
    const r = new Runner(id, 3).alone();
    r.put(r.s.ways[4].at);
    expect(r.s.reached).toBe(4);
    const { progress } = r.s;
    r.put(r.s.ways[1].at);
    expect(r.s.reached).toBe(4);
    expect(r.s.progress).toBe(progress);
    expect(progress).toBeGreaterThan(0.1);
  });

  it('gives health once, to whoever is hurt', () => {
    const r = new Runner(id, 3).alone(), [h] = r.s.health;
    r.put(h.at);
    expect(h.taken).toBe(false);
    r.me.hp = 50; r.step();
    expect(h.taken).toBe(true);
    expect(r.me.hp).toBe(50 + h.amount);
    r.step();
    expect(r.me.hp).toBe(50 + h.amount);
  });

  it('shows a boss that can be neither hurt nor hooked, and that stays until you are past it', () => {
    const r = new Runner(id, 3).alone(), { w, s, me } = r, [c] = s.cameos, boss = w.actors.find((a) => a.id === c.who), { hp } = boss;
    expect(boss.def).toBe(s.boss);
    s.reached = c.def.on; r.put(s.ways[c.def.on].at);
    for (let n = 0; n < 60 * 12; n++) {
      const look = sub(vec(boss.pos.x, boss.pos.y + 6, boss.pos.z), eyeOf(me));
      const events = r.step({ yaw: yawOf(look), pitch: pitchOf(look), held: Btn.fire, pressed: Btn.fire });
      expect(events.some((e) => e.t === 'hit' && e.target === boss.id)).toBe(false);
    }
    expect(boss.pos.y).toBeCloseTo(c.def.to.y, 3);
    r.put(s.ways[c.def.past].at);
    for (let n = 0; n < 60 * 4; n++) r.step();
    expect(copy(boss.pos)).toEqual(c.def.from);
    expect(c.over).toBe(true);
    expect(boss.hp).toBe(hp);
  });

  it('has the boss hit whoever stands about in front of it, with a circle first, and never anybody who gets out of it', () => {
    for (const dodges of [true, false]) {
      const r = new Runner(id, 3).alone(), { w, s, me } = r, [c] = s.cameos, wait = c.def.past - 1;
      r.calm();
      s.reached = c.def.on; r.put(s.ways[c.def.on].at);
      const at = { ...s.ways[wait].at, x: c.def.edge - 3 };
      r.put(at);
      let slams = 0;
      for (let n = 0; n < 60 * 12; n++) {
        const stages = r.step().flatMap((e) => (e.t === 'cameo' ? [e.stage] : []));
        if (stages.includes('aims')) { expect(w.marks.some((k) => k.owner.team === 'enemy')).toBe(true); if (dodges) r.put(vec(at.x - CAMEO.radius - 1, at.y, at.z)); }
        if (stages.includes('slams')) { slams++; r.put(at); }
      }
      expect(slams).toBeGreaterThan(2);
      if (dodges) expect(me.hp).toBe(me.maxHp); else expect(me.hp).toBeLessThan(me.maxHp - CAMEO.hurts);
      expect(me.hp).toBeGreaterThanOrEqual(SPRINT.leaves);
    }
  });

  it('comes apart behind you, but never where you would be put back, and stings only those who wait for it', () => {
    const r = new Runner(id, 3).alone(), { w, s, me } = r, { chase: c } = s, { version } = w.solids;
    for (let n = 0; n < 120; n++) r.step();
    expect(c.from).toBeNull();
    for (let i = c.def.on; i < s.ways.length; i++) {
      if (!s.ways[i].firm) continue;
      r.put(s.ways[i].at);
      me.hp = me.maxHp;
      let bites = 0;
      for (let n = 0; n < 60 * 6; n++) {
        bites += r.step().filter((e) => e.t === 'chase' && e.stage === 'bites').length;
        expect(c.at).toBeLessThanOrEqual(Math.max(c.def.from, s.ways[s.reached].at.x - CHASE.short));
      }
      expect(standing(w.solids, s.ways[i].at, 0.8, 2), `way ${i}`).not.toBeNull();
      if (s.ways[i].at.x - CHASE.short < c.def.to && s.doneAt === null) expect(bites, `way ${i}`).toBeGreaterThan(0);
      expect(me.alive).toBe(true);
    }
    expect(w.solids.version).toBeGreaterThan(version);
    expect(c.at).toBe(c.def.to);
    expect(c.goes.every((g) => g.goneAt !== null && !w.solids.solids[g.solid].alive)).toBe(true);
    // Nobody is left hanging in the air.
    expect(s.guards.every(({ who }) => !who.alive || who.pos.x >= c.at)).toBe(true);
  });

  it('wakes a guard who is near, and has them let you go once you are past', () => {
    const r = new Runner(id, 3), { s } = r, [g] = s.guards;
    for (let i = 0; i < 60; i++) r.step();
    expect(s.guards.every((x) => !x.awake && x.who.troop.state === 'idle')).toBe(true);
    r.put(vec(g.who.pos.x - 12, 0, g.who.pos.z));
    expect(g.awake).toBe(true);
    expect(g.who.troop.state).not.toBe('idle');
    r.put(s.ways[g.post + 3].at);
    expect(s.reached).toBeGreaterThan(g.post + 1);
    for (let i = 0; i < 60; i++) r.step();
    expect(g.who.troop.state).toBe('idle');
    expect(g.who.intent.fire).toBe(false);
  });

  it('leads to the boss through the gate, and dying on the way is the usual death', () => {
    const r = new Runner(id, 3).alone();
    r.put(r.s.ways[r.s.ways.length - 1].at);
    expect(r.s.doneAt).not.toBeNull();
    for (let n = 0; n < 90; n++) r.step();
    expect(r.game.phase).toBe('fight');
    expect(r.game.world.fight.spec.boss.id).toBe(r.s.boss);

    const d = new Runner(id, 3).alone();
    d.me.hp = 0; d.me.alive = false;
    for (let n = 0; n < 200; n++) d.step();
    expect(d.game.results?.won).toBe(false);
  });
});
