// Each duo does what its card says, at level 1 and at level 3.
import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { takeTitan } from '../../src/game/core/holder';
import { cardText, Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { own, tell } from '../../src/game/core/triggers';
import type { Actor, BlowOptions, Holder } from '../../src/game/core/types';
import { dist, vec, type Vec } from '../../src/game/core/vec';
import { ELEMENTS, type StatusId } from '../../src/game/core/vocab';
import { Verbs } from '../../src/game/core/verbs';
import { drain, type World } from '../../src/game/core/world';
import { add, lost, run, scene, settle } from '../game/scene';

const LEVELS = [1, 3] as const;
const shoot = (w: World, me: Holder, t: Actor, amount = 10, o: BlowOptions = {}): void => {
  strike(w, me, t, amount, { action: 'gun', ...o });
  settle(w);
};
const give = (w: World, me: Holder, id: StatusId, them: Actor[], stacks = 1): void => {
  for (const t of them) for (let i = 0; i < stacks; i++) applyStatus(w, me, t, id);
};
const dash = (w: World, me: Holder, passed: Actor[]): void => {
  tell(w, me, 'dash', { from: vec(), to: vec(0, 0, -4), passed });
  settle(w);
};
const line = (w: World, at: Vec[], hp = 200): Actor[] => at.map((p) => add(w, 'trooper', p, hp));
const v = (me: Holder): Record<string, number> => me.owned[0].v;
const verbs = (w: World, me: Holder): Verbs => new Verbs(w, me, { cause: null, action: null, element: null, source: null });

describe('all ten', () => {
  it('one for every pair of elements', () => {
    const pairs = ELEMENTS.flatMap((a, i) => ELEMENTS.slice(i + 1).map((b) => [a, b].sort().join('.'))).sort();
    expect(Content.upgrades.all.filter((u) => u.kind === 'duo').map((u) => u.id).sort()).toEqual(pairs);
  });
  it('a repeat changes something other than damage, and the card shows it', () => {
    for (const d of Content.upgrades.all.filter((u) => u.kind === 'duo')) {
      const one = own(d, 1).v, three = own(d, 3).v;
      expect(Object.keys(one).some((k) => k !== 'damage' && k !== 'share' && one[k] !== three[k]), d.id).toBe(true);
      expect(cardText(d, one), d.id).not.toBe(cardText(d, three));
    }
  });
});

describe.each(LEVELS)('Steam Bath (fire.frost) at level %i', (level) => {
  it('a frozen enemy that dies scalds everyone near it, and nobody further out', () => {
    const { w, me } = scene(['fire.frost', level]), { radius, damage } = v(me);
    const [ice, near, far] = line(w, [vec(20), vec(20 + radius), vec(20 + radius + 2)]);
    give(w, me, 'frozen', [ice]);
    shoot(w, me, ice, 999);
    expect([lost(near), lost(far)]).toEqual([damage, 0]);
  });
  it('rolls from one frozen enemy to the next, each going off once', () => {
    const { w, me } = scene(['fire.frost', level]), { radius } = v(me);
    const ice = line(w, [0, 1, 2, 3].map((i) => vec(10 + i * (radius - 0.5))), 1000);
    give(w, me, 'frozen', ice);
    drain(w);
    shoot(w, me, ice[0], 2000);
    expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(1);
    run(w, 1);
    expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(3);
    expect(ice.slice(1).some((t) => t.status.has('frozen'))).toBe(false);
  });
});
it('Steam Bath does nothing for an enemy that was not frozen', () => {
  const { w, me } = scene('fire.frost'), [a, b] = line(w, [vec(10), vec(12)]);
  shoot(w, me, a, 999);
  expect(lost(b)).toBe(0);
});

describe.each(LEVELS)('Critical Mass (fire.magnet) at level %i', (level) => {
  const blast = (flames: number, enemies = 4) => {
    const { w, me } = scene(['fire.magnet', level]);
    const them = line(w, Array.from({ length: enemies }, (_, i) => vec(20 + i * 2, 0, 5)), 2000);
    give(w, me, 'burning', them, flames);
    drain(w);
    verbs(w, me).pull(vec(23, 0, 0), { radius: 12 });
    settle(w);
    run(w, 0.8);
    return { v: v(me), them, bursts: drain(w).filter((e) => e.t === 'burst') };
  };
  it('turns every flame into a bigger fireball, up to its limit', () => {
    const few = blast(1), many = blast(5, 10);
    expect(few.bursts).toMatchObject([{ radius: 4 }]);
    expect(lost(few.them[0])).toBeGreaterThanOrEqual(4 * few.v.damage);
    expect(many.bursts).toMatchObject([{ radius: 3 + many.v.flames * 0.25 }]);
    expect(lost(many.them[0])).toBeGreaterThanOrEqual(many.v.flames * many.v.damage);
  });
  it('needs flames', () => expect(blast(0).bursts).toEqual([]));
});
it('Critical Mass: pulling again and again at one spot makes one fireball at a time', () => {
  const { w, me } = scene('fire.magnet'), them = line(w, [vec(20), vec(22)], 2000);
  give(w, me, 'burning', them);
  drain(w);
  for (let i = 0; i < 6; i++) { verbs(w, me).pull(vec(21), { radius: 9 }); run(w, 0.1); }
  run(w, 0.3);
  expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(1);
});

describe.each(LEVELS)('Burning Rubber (fire.overdrive) at level %i', (level) => {
  it('dashing through a burning enemy blows it up, lights the neighbours and gives the dash back', () => {
    const { w, me } = scene(['fire.overdrive', level]), { radius, damage } = v(me);
    const [lit, near, far] = line(w, [vec(0, 0, -3), vec(radius, 0, -3), vec(radius + 2, 0, -3)]);
    give(w, me, 'burning', [lit]);
    w.player.dashes = 1;
    dash(w, me, [lit]);
    expect([lit, near, far].map(lost)).toEqual([damage, damage, 0]);
    expect([near, far].map((t) => t.status.has('burning'))).toEqual([true, false]);
    expect(w.player.dashes).toBe(0);
  });
});
it('Burning Rubber: a crowd is hit once per dash, and an unlit one gives nothing back', () => {
  const { w, me } = scene('fire.overdrive'), them = line(w, [vec(1), vec(2), vec(3)]);
  w.player.dashes = 1;
  dash(w, me, them);
  expect([w.player.dashes, ...them.map(lost)]).toEqual([1, 0, 0, 0]);
  give(w, me, 'burning', them);
  dash(w, me, them);
  expect(them.map(lost)).toEqual([45, 45, 45]);
});
it('Burning Rubber works from inside a titan', () => {
  const { w, me } = scene('fire.overdrive'), ride = add(w, 'titan', vec(0), 900), [lit] = line(w, [vec(3)]);
  takeTitan(w, ride);
  give(w, me, 'burning', [lit]);
  ride.titan.dashReadyAt = 999;
  dash(w, me, [lit]);
  expect(ride.titan.dashReadyAt).toBe(w.tick);
});

describe.each(LEVELS)('Hot Gossip (fire.shock) at level %i', (level) => {
  it('lightning carries all the flames of a dying enemy to the next ones', () => {
    const { w, me } = scene(['fire.shock', level]), { targets } = v(me);
    const them = line(w, Array.from({ length: 8 }, (_, i) => vec(10 + i * 3)));
    give(w, me, 'burning', [them[0]], 4);
    shoot(w, me, them[0], 999);
    const lit = them.slice(1).filter((t) => t.status.has('burning'));
    expect(lit).toHaveLength(targets);
    for (const t of lit) expect([t.status.get('burning').stacks, t.status.has('shocked')]).toEqual([4, true]);
  });
  it('goes on by itself when they burn to death, then stops', () => {
    const { w, me } = scene(['fire.shock', level]), { links } = v(me);
    // Far enough apart that lightning only ever reaches the next one.
    const them = line(w, Array.from({ length: 9 }, (_, i) => vec(-40 + i * 11)), 30);
    give(w, me, 'burning', [them[0]], 5);
    shoot(w, me, them[0], 999);
    run(w, 12);
    // Lightning also runs along the line, so count the bolts it took instead of the dead.
    const spreads = me.owned[0].state.told.size;
    expect(spreads).toBeGreaterThan(1);
    expect(them.filter((t) => !t.alive).length).toBeLessThanOrEqual(1 + v(me).targets * (links + 1));
    const dead = them.filter((t) => !t.alive).length;
    run(w, 6);
    expect(them.filter((t) => !t.alive)).toHaveLength(dead);
  });
});

describe.each(LEVELS)('Ten Pin (frost.magnet) at level %i', (level) => {
  it('sends a frozen soldier away from you, through the others, and shatters it', () => {
    const { w, me } = scene(['frost.magnet', level]), { metres, damage } = v(me);
    const [ball, pin, aside, beyond] = line(w, [vec(0, 0, -5), vec(0, 0, -14), vec(6, 0, -14), vec(0, 0, -5 - metres - 6)], 500);
    give(w, me, 'frozen', [ball]);
    drain(w);
    shoot(w, me, ball, 10);
    run(w, 1);
    expect(Math.abs(ball.pos.z + 5 + metres)).toBeLessThan(3);
    expect([ball, pin, aside, beyond].map(lost)).toEqual([10 + damage, damage, 0, 0]);
    expect(pin.status.has('frozen')).toBe(true);
    expect(ball.status.has('frozen')).toBe(false);
    expect(drain(w).filter((e) => e.t === 'shatter')).toHaveLength(1);
  });
  it('works when the shot kills it', () => {
    const { w, me } = scene(['frost.magnet', level]), [ball, pin] = line(w, [vec(0, 0, -5), vec(0, 0, -14)]);
    give(w, me, 'frozen', [ball]);
    shoot(w, me, ball, 999);
    run(w, 1);
    expect(lost(pin)).toBe(v(me).damage);
  });
});
it('Ten Pin: a burst of shots throws once, a titan stays put', () => {
  const { w, me } = scene('frost.magnet'), [ball] = line(w, [vec(0, 0, -5)], 900), titan = add(w, 'titan', vec(0, 0, -30), 900);
  give(w, me, 'frozen', [ball, titan]);
  for (let i = 0; i < 5; i++) strike(w, me, ball, 5, { action: 'gun' });
  shoot(w, me, titan);
  expect(w.shots).toHaveLength(1);
  expect(titan.tow).toBeNull();
});

describe.each(LEVELS)('Cold Streak (frost.overdrive) at level %i', (level) => {
  const prey = (w: World, n: number): Actor[] => line(w, Array.from({ length: n }, () => vec(60)), 1);
  it('enough quick kills freeze the area and give the dash back', () => {
    const { w, me } = scene(['frost.overdrive', level]), { kills, radius } = v(me);
    const [near, far] = line(w, [vec(radius), vec(radius + 3)]), food = prey(w, kills);
    w.player.dashes = 1;
    for (const t of food.slice(1)) shoot(w, me, t);
    run(w, 0.1);
    expect(near.status.has('frozen')).toBe(false);
    shoot(w, me, food[0]);
    run(w, 0.1);
    expect([near, far].map((t) => t.status.has('frozen'))).toEqual([true, false]);
    expect(w.player.dashes).toBe(0);
    expect(me.body.status.get('hasted').stacks).toBe(3);
  });
  it('rests before it can happen again', () => {
    const { w, me } = scene(['frost.overdrive', level]), { kills, rest } = v(me), [near] = line(w, [vec(5)]);
    const again = (): boolean => { for (const t of prey(w, kills)) shoot(w, me, t); run(w, 0.1); return near.status.has('frozen'); };
    expect(again()).toBe(true);
    run(w, 3.5);
    expect(again()).toBe(false);
    run(w, rest);
    expect(again()).toBe(true);
  });
  it('slow kills do not count', () => {
    const { w, me } = scene(['frost.overdrive', level]), { kills, window } = v(me), [near] = line(w, [vec(5)]);
    for (const t of prey(w, kills)) { shoot(w, me, t); run(w, window / (kills - 1) + 0.1); }
    expect(near.status.has('frozen')).toBe(false);
  });
});

describe.each(LEVELS)('Frozen Assets (frost.shock) at level %i', (level) => {
  it('a frozen enemy zaps the ones near it until it thaws', () => {
    const { w, me } = scene(['frost.shock', level]), { jumps, damage } = v(me);
    const [tower, ...near] = line(w, Array.from({ length: 7 }, (_, i) => vec(10 + i * 3)), 5000);
    give(w, me, 'frozen', [tower]);
    settle(w);
    run(w, 0.5);
    expect(near.map(lost)).toEqual(near.map((_, i) => (i < jumps ? damage : 0)));
    expect(lost(tower)).toBe(0);
    run(w, 3);
    const total = lost(near[0]);
    expect(total).toBe(damage * 6);
    run(w, 2);
    expect(lost(near[0])).toBe(total);
  });
  it('only so many at once', () => {
    const { w, me } = scene(['frost.shock', level]);
    const them = line(w, Array.from({ length: 10 }, (_, i) => vec(-90 + i * 20)));
    const beside = them.map((t) => add(w, 'trooper', vec(t.pos.x, 0, 3)));
    give(w, me, 'frozen', them);
    settle(w);
    run(w, 0.4);
    expect(beside.filter((t) => lost(t) > 0)).toHaveLength(v(me).towers);
  });
});

describe.each(LEVELS)('Return to Sender (magnet.overdrive) at level %i', (level) => {
  const bullet = (w: World, from: Actor): void =>
    new Verbs(w, from.holder, { cause: null, action: null, element: null, source: null })
      .shoot(vec(0, 1, -10), vec(0, 0, 1), { speed: 60, land: (t) => t && strike(w, from.holder, t, 20) });
  it('bullets after a dash fly back where you look and drag in the neighbours', () => {
    const { w, me, pilot } = scene(['magnet.overdrive', level]), { damage, radius } = v(me);
    const [shooter, beside] = line(w, [vec(0, 0, -12), vec(radius, 0, -12)]);
    dash(w, me, []);
    bullet(w, shooter);
    run(w, 0.5);
    expect([lost(pilot), lost(shooter), lost(beside)]).toEqual([0, damage, 0]);
    expect(beside.status.has('pulled')).toBe(true);
    expect(dist(beside.pos, shooter.pos)).toBeLessThan(radius);
  });
  it('wears off', () => {
    const { w, me, pilot } = scene(['magnet.overdrive', level]), [shooter] = line(w, [vec(0, 0, -12)]);
    dash(w, me, []);
    run(w, v(me).seconds);
    bullet(w, shooter);
    run(w, 0.5);
    expect(lost(pilot)).toBe(20);
  });
});

describe.each(LEVELS)('Live Wire (magnet.shock) at level %i', (level) => {
  it('hurting one hurts as many others as the card says', () => {
    const { w, me } = scene(['magnet.shock', level]), { links, share } = v(me);
    const them = line(w, Array.from({ length: 13 }, (_, i) => vec(10 + i)));
    give(w, me, 'pulled', them);
    shoot(w, me, them[3], 100);
    expect(them.filter((t, i) => i !== 3 && lost(t) === +(100 * share).toFixed(6))).toHaveLength(links);
    expect(lost(them[3])).toBe(100);
  });
});

describe.each(LEVELS)('Static Cling (overdrive.shock) at level %i', (level) => {
  const walk = (w: World, me: Holder, metres: number): void => {
    for (let i = 0; i < metres / 1.5; i++) tell(w, me, 'step', { at: vec(), mode: 'run' });
    settle(w);
  };
  it('running charges a bolt and the next hit lets it go', () => {
    const { w, me } = scene(['overdrive.shock', level]), { metres, jumps, damage } = v(me);
    const them = line(w, Array.from({ length: 9 }, (_, i) => vec(10 + i * 3)), 900);
    walk(w, me, metres - 1.5);
    shoot(w, me, them[0]);
    expect(them.map(lost)).toEqual([10, 0, 0, 0, 0, 0, 0, 0, 0]);
    walk(w, me, 1.5);
    shoot(w, me, them[0]);
    expect(them.map(lost)).toEqual(them.map((_, i) => (i ? 0 : 20) + (i <= jumps ? damage : 0)));
    shoot(w, me, them[0]);
    expect(lost(them[0])).toBe(30 + damage);
  });
  it('holds only so many', () => {
    const { w, me } = scene(['overdrive.shock', level]), { bolts, damage } = v(me), [t] = line(w, [vec(10)], 9000);
    walk(w, me, 500);
    for (let i = 0; i < 8; i++) shoot(w, me, t);
    expect(lost(t)).toBe(80 + bolts * damage);
  });
});

describe('together', () => {
  /** Ten seconds in a crowd that is topped up as fast as it dies, with the given upgrades at level 5. */
  const crowd = (kinds: string[]) => {
    const { w, me } = scene(...Content.upgrades.all.filter((u) => kinds.includes(u.kind)).map((u): [string, number] => [u.id, 5]));
    for (let i = 0; i < 600; i++) {
      while (w.actors.length < 41) add(w, 'trooper', vec(w.rng.spawn.next() * 40 - 20, 0, w.rng.spawn.next() * 40 - 20), 60);
      const foes = w.actors.filter((a) => a.team === 'enemy' && a.alive);
      if (i % 4 === 0) strike(w, me, foes[i % foes.length], 14, { action: 'gun' });
      if (i % 90 === 0) tell(w, me, 'dash', { from: vec(), to: vec(4), passed: foes.slice(0, 6) });
      if (i % 90 === 45) verbs(w, me).pull(vec(5), { radius: 12 });
      if (i % 10 === 0) tell(w, me, 'step', { at: vec(), mode: 'run' });
      give(w, me, i % 2 ? 'burning' : 'frozen', [foes[i % 7]]);
      run(w, 1 / 60);
      drain(w);
    }
    return w;
  };
  it('all ten at level 5 in an endless crowd never flood a tick', () => {
    const w = crowd(['duo']);
    expect([w.muted, w.peak < 500, w.timers.length < 150]).toEqual([0, true, true]);
    for (const a of w.actors) expect(Number.isFinite(a.hp + a.pos.x + a.pos.y + a.pos.z)).toBe(true);
  });
  it('and the same with every boon on top', () => {
    const w = crowd(['duo', 'boon']);
    expect(w.peak).toBeLessThan(1500);
  });
});
