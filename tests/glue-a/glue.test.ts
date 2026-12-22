// Every glue passive from a to m does what its card says, at level 1 and level 3.
// Only the parts of a tick that carry effects on are stepped, so nothing else moves the targets.
import { describe, expect, it } from 'vitest';
import { settle, stepDoomed, strike } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { landed, takeTitan } from '../../src/game/core/holder';
import { applyStatus, stepStatuses } from '../../src/game/core/status';
import { tell } from '../../src/game/core/triggers';
import type { Actor, BlowOptions, Holder } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import type { StatusId } from '../../src/game/core/vocab';
import type { World } from '../../src/game/core/world';
import { add, lost, row, scene } from '../game/scene';

const tick = (w: World, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    stepEffects(w); stepStatuses(w); stepDoomed(w); settle(w);
  }
};
const shoot = (w: World, me: Holder, t: Actor, amount = 1, o: BlowOptions = {}): void => {
  strike(w, me, t, amount, { action: 'gun', ...o });
  settle(w);
};
const give = (w: World, me: Holder, t: Actor, ...ids: StatusId[]): void => {
  for (const id of ids) applyStatus(w, me, t, id);
  settle(w);
};
const at = (w: World, x: number, z = 0, hp = 200): Actor => add(w, 'trooper', vec(x, 0, z), hp);
const with_ = (actors: Actor[], id: StatusId): boolean[] => actors.map((a) => a.status.has(id));

describe.each([1, 3])('level %i', (level) => {
  const pick = <T>(first: T, third: T): T => (level === 1 ? first : third);
  const build = (id: string) => scene([id, level]);

  it('Campfire: enemies burning close by give health back, far ones do not', () => {
    const { w, me, pilot } = build('campfire');
    const near = at(w, 4), mid = at(w, 8), far = at(w, 30);
    pilot.hp = 50;
    give(w, me, far, 'burning');
    tick(w, 0.6);
    expect(pilot.hp).toBe(50);
    give(w, me, near, 'burning');
    give(w, me, mid, 'burning');
    tick(w, 0.6);
    // One fire tick each: the one at 8 m is only in reach once the fire is bigger.
    expect(pilot.hp).toBe(50 + pick(1, 4));
  });

  it('Cold Feet: landing near a frozen enemy keeps the chain, and a frozen titan always counts', () => {
    const { w, me } = build('cold-feet');
    give(w, me, at(w, 15), 'frozen');
    me.chain = 2;
    landed(w, vec(-1));
    expect(me.chain).toBe(pick(0, 2));
    me.chain = 0; me.lostChain = 3; me.lostUntil = Infinity;
    const titan = add(w, 'titan', vec(30), 900);
    give(w, me, titan, 'frozen', 'frozen', 'frozen', 'frozen', 'frozen', 'frozen');
    applyStatus(w, me, titan, 'frozen');
    takeTitan(w, titan);
    expect(me.chain).toBe(4);
  });

  it('Acid Bath: a melted enemy dies into a pool that burns and melts', () => {
    const { w, me } = build('acid-bath');
    const victim = at(w, 5), near = at(w, 7), far = at(w, 9.5);
    give(w, me, victim, 'melted');
    shoot(w, me, victim, 500);
    tick(w, 1);
    expect(with_([near, far], 'melted')).toEqual([true, pick(false, true)]);
    expect(lost(near)).toBeGreaterThan(0);
    tick(w, 4);
    expect(w.zones.length).toBe(pick(0, 1));
  });

  it('Air Mail: a kill from the air flies on into more enemies, a kill from the ground does not', () => {
    const { w, me, pilot } = build('air-mail');
    const mobs = row(w, 5);
    pilot.grounded = false;
    shoot(w, me, mobs[0], 200);
    expect(mobs.map(lost)).toEqual(pick([200, 200, 0, 0, 0], [200, 200, 200, 200, 0]));
    pilot.grounded = true;
    const next = [at(w, 5, 40), at(w, 9, 40)];
    shoot(w, me, next[0], 200);
    expect(lost(next[1])).toBe(0);
  });

  it('Avalanche: shattering freezes the enemies around', () => {
    const { w, me } = build('avalanche');
    const victim = at(w, 0, -20), others = [2, 3, 4, 5, 7.5].map((x) => at(w, x, -20));
    give(w, me, victim, 'frozen');
    shoot(w, me, victim, 500);
    expect(with_(others, 'frozen')).toEqual(pick([true, true, false, false, false], [true, true, true, true, false]));
  });

  it('Bulldozer: running past enemies while sped up hurts and throws them', () => {
    const { w, me, pilot } = build('bulldozer');
    const near = at(w, 0, 2), far = at(w, 0, -3.5);
    const step = () => { tell(w, me, 'step', { at: vec(), mode: 'run' }); settle(w); };
    step();
    expect(lost(near)).toBe(0);
    give(w, me, pilot, 'hasted');
    step(); step();
    expect([lost(near), lost(far)]).toEqual(pick([35, 0], [65, 65]));
    expect(near.vel.z).toBeGreaterThan(0);
  });

  it('Chisel: enough hits on one enemy melt its armour', () => {
    const { w, me } = build('chisel');
    const [a, b] = row(w, 2);
    const hits = pick(5, 3);
    for (let i = 1; i < hits; i++) { shoot(w, me, a, 4); shoot(w, me, b, 4); }
    expect(with_([a, b], 'melted')).toEqual([false, false]);
    shoot(w, me, a, 4);
    expect(with_([a, b], 'melted')).toEqual([true, false]);
    expect(a.status.get('melted').until - w.tick).toBe(pick(6, 9) * 60);
    const before = lost(a);
    shoot(w, me, a, 4);
    expect(lost(a) - before).toBe(5);
  });

  it('Crowd Crush: a pulled pile hurts itself, more the bigger it is', () => {
    const { w, me } = build('crowd-crush');
    const pull = (x: number) => {
      new Verbs(w, me, { cause: null, action: null, element: null, source: null }).pull(vec(x), { radius: 6 });
      settle(w);
      tick(w, 0.6);
    };
    const pair = [at(w, 8), at(w, 12)];
    pull(10);
    expect(pair.map(lost)).toEqual(pick([20, 20], [36, 36]));
    const six = [0, 1, 2, 3, 4, 5].map((i) => at(w, 40 + Math.cos(i) * 4, Math.sin(i) * 4, 500));
    pull(40);
    expect(six.map(lost)).toEqual(Array(6).fill(pick(80, 180)));
  });

  it('Curling: dashing into a frozen enemy smashes it and throws the ice on', () => {
    const { w, me } = build('curling');
    const frozen = at(w, 0, -4), ahead = at(w, 0, -10), aside = at(w, 1.5, -8), distant = at(w, 0, -20);
    give(w, me, frozen, 'frozen');
    tell(w, me, 'dash', { from: vec(), to: vec(0, 0, -5), passed: [frozen] });
    settle(w);
    tick(w, 1);
    const damage = pick(70, 130);
    expect(frozen.status.has('frozen')).toBe(false);
    expect([frozen, ahead, aside, distant].map(lost)).toEqual(pick([damage, damage, 0, 0], [damage, damage, damage, damage]));
  });

  it('Curling: sliding into a frozen enemy smashes it too', () => {
    const { w, me, pilot } = build('curling');
    const frozen = at(w, 0, -1), ahead = at(w, 0, -8);
    give(w, me, frozen, 'frozen');
    pilot.vel = vec(0, 0, -12);
    tell(w, me, 'step', { at: vec(), mode: 'slide' });
    settle(w);
    tick(w, 1);
    expect(lost(ahead)).toBe(pick(70, 130));
  });

  it('Dog Pile: every few kills the body drags the others onto it', () => {
    const { w, me } = build('dog-pile');
    const victims = [0, 1, 2, 3, 4].map((i) => at(w, i * 0.5, -40)), bystander = at(w, 12, -40);
    const kills = pick(5, 3);
    for (const v of victims.slice(0, kills - 1)) shoot(w, me, v, 500);
    expect(bystander.status.has('pulled')).toBe(false);
    const near = at(w, 6, -40);
    shoot(w, me, victims[kills - 1], 500);
    expect(near.status.has('pulled')).toBe(true);
    // The bystander is about 10 m from the last body.
    expect(bystander.status.has('pulled')).toBe(pick(false, true));
    tick(w, 0.5);
    expect(near.pos.x).toBeLessThan(4);
  });

  it('Dominoes: enough shocked enemies call a bolt down on the biggest one', () => {
    const { w, me } = build('dominoes');
    const titan = add(w, 'titan', vec(0, 0, -20), 900), beside = at(w, 4, -20, 500), mobs = row(w, 6);
    const count = pick(6, 4);
    for (const m of mobs.slice(0, count - 1)) give(w, me, m, 'shocked');
    expect(lost(titan)).toBe(0);
    give(w, me, mobs[count - 1], 'shocked');
    expect([lost(titan), lost(beside)]).toEqual(pick([120, 0], [240, 240]));
  });

  it('Electric Fence: whoever hurts you is zapped, and the lightning jumps on', () => {
    const { w, me, pilot } = build('electric-fence');
    const mobs = row(w, 5);
    const hurt = () => { strike(w, mobs[0].holder, pilot, 2); settle(w); };
    hurt(); hurt();
    expect(mobs.map(lost)).toEqual(pick([20, 20, 0, 0, 0], [40, 40, 40, 40, 0]));
    expect(mobs[0].status.has('shocked')).toBe(true);
    tick(w, 1);
    hurt();
    expect(lost(mobs[0])).toBe(pick(40, 80));
  });

  it('Flashpoint: piling up flames sets off a blast that spreads the fire', () => {
    const { w, me } = build('flashpoint');
    const target = at(w, 5), close = at(w, 8), wide = at(w, 10.2);
    const flames = pick(5, 3), damage = pick(50, 100);
    for (let i = 1; i < flames; i++) give(w, me, target, 'burning');
    shoot(w, me, target);
    expect(lost(close)).toBe(0);
    give(w, me, target, 'burning');
    shoot(w, me, target);
    shoot(w, me, target);
    expect([lost(close), lost(wide)]).toEqual(pick([damage, 0], [damage, damage]));
    expect(with_([close, wide], 'burning')).toEqual([true, pick(false, true)]);
  });

  it('Jump Start: killing a shocked enemy gives the dash back and speeds you up', () => {
    const { w, me, pilot } = build('jump-start');
    const [plain, shocked] = row(w, 2);
    give(w, me, shocked, 'shocked');
    w.player.dashes = 1;
    shoot(w, me, plain, 500);
    expect([w.player.dashes, pilot.status.has('hasted')]).toEqual([1, false]);
    shoot(w, me, shocked, 500);
    expect(w.player.dashes).toBe(0);
    const haste = pilot.status.get('hasted');
    expect([haste.stacks, haste.until - w.tick]).toEqual(pick([2, 180], [4, 360]));
  });

  it('Cold Goodbye: the last shot of a magazine freezes a group', () => {
    const { w, me } = build('cold-goodbye');
    const mobs = [5, 7, 8, 10].map((x) => at(w, x));
    shoot(w, me, mobs[0]);
    expect(with_(mobs, 'frozen')).toEqual([false, false, false, false]);
    shoot(w, me, mobs[0], 1, { lastInMag: true });
    expect(with_(mobs, 'frozen')).toEqual(pick([true, true, false, false], [true, true, true, true]));
  });

  it('Leftovers: what a dead enemy had goes to your next hits', () => {
    const { w, me } = build('leftovers');
    const [victim, ...rest] = row(w, 9);
    give(w, me, victim, 'burning', 'shocked');
    shoot(w, me, victim, 500);
    for (const m of rest) shoot(w, me, m);
    const carried = rest.map((_, i) => i < pick(2, 6));
    expect(with_(rest, 'burning')).toEqual(carried);
    expect(with_(rest, 'shocked')).toEqual(carried);
  });
});

describe('together', () => {
  it('Chisel melts a titan that Acid Bath then turns into a pool', () => {
    const { w, me } = scene('chisel', 'acid-bath');
    const titan = add(w, 'titan', vec(10), 50), beside = at(w, 13);
    for (let i = 0; i < 5; i++) shoot(w, me, titan, 4);
    shoot(w, me, titan, 500);
    tick(w, 6);
    expect(titan.alive).toBe(false);
    expect(beside.status.has('melted')).toBe(true);
  });

  it('Jump Start switches Bulldozer on', () => {
    const { w, me } = scene('jump-start', 'bulldozer');
    const victim = at(w, 10), inWay = at(w, 0, 1.5);
    give(w, me, victim, 'shocked');
    shoot(w, me, victim, 500);
    tell(w, me, 'step', { at: vec(), mode: 'run' });
    settle(w);
    expect(lost(inWay)).toBeGreaterThan(0);
  });
});
