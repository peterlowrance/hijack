import { describe, expect, it } from 'vitest';
import { leaveTitan, takeTitan } from '../../src/game/core/holder';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { cardText, Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import { own } from '../../src/game/core/triggers';
import type { WeaponDef } from '../../src/game/core/types';
import { castUlt } from '../../src/game/core/use';
import { vec } from '../../src/game/core/vec';
import type { World } from '../../src/game/core/world';
import { add, advance, aim, lost, scene, settle, strike, verbs } from './scene';

const GAMBLES = [
  'all-or-nothing', 'big-red-button', 'cold-blooded', 'death-rattle', 'glass-hull',
  'hair-trigger', 'last-word', 'pyromaniac', 'slingshot', 'thin-skin',
];

/** Hit a fresh soldier for 10 and say how much it lost. */
function punch(w: World, prepare: 'burning' | 'frozen' | null = null): number {
  const t = add(w, 'trooper', vec(20, 0, 20), 1000);
  if (prepare) verbs(w).apply(t, prepare);
  strike(w, w.player.holder, t, 10, { action: 'gun' });
  settle(w);
  return lost(t);
}
/** What an enemy's blow of 10 takes off the player's body. */
function punched(w: World): number {
  const body = w.player.holder.body, foe = add(w, 'trooper', vec(-20, 0, -20)), before = body.hp;
  strike(w, foe.holder, body, 10);
  settle(w);
  return +(before - body.hp).toFixed(6);
}
function mount(w: World, hp = 900) {
  const titan = add(w, 'titan', vec(0, 0, 0), hp);
  takeTitan(w, titan);
  settle(w);
  return titan;
}

it('all ten are there, and every card prints', () => {
  for (const id of GAMBLES) {
    const def = Content.upgrades.get(id);
    expect(def.kind, id).toBe('gamble');
    for (const level of [1, 3]) expect(cardText(def, own(def, level).v), id).not.toMatch(/[{}]|NaN/);
  }
});

describe.each([1, 3])('at level %i', (level) => {
  const first = level === 1;

  it('Glass Hull: hits multiply, and so does what your titan takes', () => {
    const { w, pilot } = scene(['glass-hull', level]), x = first ? 2 : 3;
    expect(punch(w)).toBeCloseTo(10 * x);
    expect(punched(w)).toBeCloseTo(10);
    mount(w);
    expect(punched(w)).toBeCloseTo(10 * x);
    expect(pilot.seat).toBeTruthy();
  });

  it('Thin Skin: faster with more dashes; only the pilot takes extra damage', () => {
    const { w, me } = scene(['thin-skin', level]);
    expect(stat(me, 'move.speed')).toBeCloseTo(first ? 1.25 : 1.45);
    expect(stat(me, 'dash.charges', 1)).toBe(first ? 2 : 4);
    expect(punched(w)).toBeCloseTo(first ? 20 : 30);
    mount(w);
    expect(punched(w)).toBeCloseTo(10);
  });

  it('Hair Trigger: more shots per second, longer reloads', () => {
    const { w, pilot } = scene(['hair-trigger', level]);
    const gun: WeaponDef = { trigger: 'auto', rate: 5, damage: 1, proc: 1, mag: 100, reload: 1, fire() {} };
    const s = newWeapon('g', 100);
    for (let i = 0; i < 600; i++) { w.tick++; stepWeapon(w, pilot, s, gun, true); }
    expect((100 - s.ammo) / 10).toBeCloseTo(first ? 7 : 9, 0);
    const from = w.tick;
    stepWeapon(w, pilot, s, gun, false, { reload: true });
    expect((s.reloadUntil - from) / 60).toBeCloseTo(first ? 1.6 : 2.2, 1);
  });

  it('Last Word: only the last shot of a magazine explodes, once, and guns are slower', () => {
    const { w, me, pilot } = scene(['last-word', level]);
    const near = add(w, 'trooper', vec(0, 0, -10), 5000), beside = add(w, 'trooper', vec(3, 0, -10), 5000);
    const wide = add(w, 'trooper', vec(6, 0, -10), 5000);
    // Eight pellets, two in the magazine.
    const gun: WeaponDef = {
      trigger: 'auto', rate: 5, damage: 1, proc: 1, mag: 2, reload: 5,
      fire({ do: act, muzzle, aim: at }) {
        for (let i = 0; i < 8; i++) for (const h of act.ray(muzzle, at, { range: 60 })) if (h.target) act.hit(h.target, 1, { at: h.at });
      },
    };
    const s = newWeapon('g', 2);
    aim(pilot, vec(0, 1, -10));
    w.tick++; stepWeapon(w, pilot, s, gun, true); settle(w);
    expect(lost(beside)).toBe(0);
    w.tick += 60; stepWeapon(w, pilot, s, gun, true); settle(w);
    expect(lost(beside)).toBeCloseTo(first ? 90 : 180);
    expect(lost(wide)).toBeCloseTo(first ? 0 : 180);
    expect(lost(near)).toBeCloseTo(16 + (first ? 90 : 180));
    expect(stat(me, 'gun.fireRate')).toBeCloseTo(first ? 0.75 : 0.65);
  });

  it('All or Nothing: weak with no chain, stronger with each titan in it', () => {
    const { w, me } = scene(['all-or-nothing', level]), bonus = first ? 0.25 : 0.45;
    expect(punch(w)).toBeCloseTo(10 * (1 - bonus));
    me.chain = 2;
    // The game's own 10% a link still applies on top.
    expect(punch(w)).toBeCloseTo(10 * (1 + bonus * 2) * 1.2);
  });

  it('Slingshot Rig: longer grapple and higher ejects, slower rips', () => {
    const { me } = scene(['slingshot', level]);
    expect(stat(me, 'grapple.range')).toBeCloseTo(first ? 1.6 : 2.2);
    expect(stat(me, 'launch.height')).toBeCloseTo(first ? 1.25 : 1.55);
    expect(stat(me, 'rip.time')).toBeCloseTo(first ? 1.6 : 2.2);
  });

  it('Big Red Button: ults repeat and reach farther, ejects are half as high', () => {
    const { w, me } = scene(['big-red-button', level]), titan = mount(w), struck: number[] = [];
    castUlt(w, titan, { radius: 10, strike(u) { struck.push(u.radius); } }, () => {});
    advance(w, 4);
    expect(struck.length).toBe(first ? 2 : 4);
    expect(struck[0]).toBeCloseTo(first ? 12.5 : 15.5);
    expect(stat(me, 'launch.height')).toBeCloseTo(0.5);
  });

  it('Death Rattle: a hull-less titan fires faster, blows sooner, and none of it follows you out', () => {
    const { w, me } = scene(['death-rattle', level]), titan = mount(w, 100);
    expect(stat(me, 'titan.fireRate')).toBe(1);
    const foe = add(w, 'trooper', vec(-20, 0, -20));
    strike(w, foe.holder, titan, 500);
    settle(w);
    expect((titan.doomAt - w.tick) / 60).toBeCloseTo(2.5);
    advance(w, 1.5);
    expect(stat(me, 'titan.fireRate')).toBeCloseTo(first ? 2 : 3);
    leaveTitan(w, titan);
    advance(w, 0.5);
    expect(stat(me, 'titan.fireRate')).toBe(1);
  });

  it('Pyromaniac: burning enemies burn longer and hurt more; the rest less', () => {
    const { w } = scene(['pyromaniac', level]);
    expect(punch(w)).toBeCloseTo(first ? 7 : 6);
    expect(punch(w, 'burning')).toBeCloseTo(first ? 16 : 22);
    const t = add(w, 'trooper', vec(30, 0, 30), 1000);
    verbs(w).apply(t, 'burning');
    expect((t.status.get('burning').until - w.tick) / 60).toBeCloseTo(4 * (first ? 1.5 : 2.5));
  });

  it('Cold Blooded: longer freezes and harder hits on the frozen, slower weapons', () => {
    const { w, me } = scene(['cold-blooded', level]);
    expect(punch(w)).toBeCloseTo(10);
    expect(punch(w, 'frozen')).toBeCloseTo(first ? 20 : 30);
    const t = add(w, 'trooper', vec(30, 0, 30), 1000);
    verbs(w).apply(t, 'frozen');
    expect((t.status.get('frozen').until - w.tick) / 60).toBeCloseTo(3 * (first ? 2 : 3));
    expect(stat(me, 'gun.fireRate')).toBeCloseTo(first ? 0.85 : 0.75);
    expect(stat(me, 'titan.fireRate')).toBeCloseTo(first ? 0.85 : 0.75);
  });
});
