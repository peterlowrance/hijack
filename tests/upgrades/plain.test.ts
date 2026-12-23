// The cards that simply make you stronger do exactly what they say, and every card can be read at a glance.
import { describe, expect, it } from 'vitest';
import { settle, strike } from '../../src/game/core/damage';
import { magOf } from '../../src/game/core/firing';
import { takeTitan } from '../../src/game/core/holder';
import { cardText, Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import { own } from '../../src/game/core/triggers';
import { vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import { drain } from '../../src/game/core/world';
import { Btn } from '../../src/game/input';
import { give } from '../../src/game/core/triggers';
import { play } from '../player/pad';
import { add, lost, scene } from '../game/scene';

/** What 100 damage of this kind does to that kind of body. */
function dealt(id: string, action: 'gun' | 'titan', kind: 'trooper' | 'boss', level = 1): number {
  const { w, me } = scene([id, level]), t = add(w, kind, vec(20), 1e5);
  strike(w, me, t, 100, { action });
  settle(w);
  return lost(t);
}
describe('plain upgrades', () => {
  it('more damage, for exactly what the card names', () => {
    expect([dealt('heavy-rounds', 'gun', 'trooper'), dealt('heavy-rounds', 'gun', 'trooper', 2), dealt('heavy-rounds', 'titan', 'trooper')]).toEqual([125, 150, 100]);
    expect([dealt('titan-firepower', 'titan', 'trooper'), dealt('titan-firepower', 'gun', 'trooper')]).toEqual([125, 100]);
    expect([dealt('boss-killer', 'gun', 'boss'), dealt('boss-killer', 'gun', 'trooper')]).toEqual([130, 100]);
  });
  it('bigger magazines, and quicker hands', () => {
    const { me } = scene('big-magazines', 'fast-reload', 'fast-trigger');
    expect(magOf(me, Content.weapons.get('burst'))).toBe(15);
    expect([stat(me, 'gun.reload'), stat(me, 'gun.fireRate')].map((n) => +n.toFixed(3))).toEqual([0.7, 1.2]);
  });
  it('bigger explosions reach who was just out of them', () => {
    const reach = (...ups: string[]) => { const { w, me } = scene(...ups), t = add(w, 'trooper', vec(5.6)); new Verbs(w, me, { cause: null, action: 'gun', element: null, source: null }).burst(vec(), 4.5, 10); settle(w); const e = drain(w).find((x) => x.t === 'burst'); return [lost(t) > 0, e?.t === 'burst' && e.radius]; };
    expect([reach(), reach('big-explosions')]).toEqual([[false, 4.5], [true, 5.625]]);
  });
  it('tougher titans, and a power that is back sooner', () => {
    const { w, me } = scene('tough-titans', 'quick-recharge'), t = add(w, 'titan', vec(), 900), foe = add(w, 'titan', vec(30), 900);
    takeTitan(w, t);
    strike(w, foe.holder, t, 100);
    settle(w);
    expect(lost(t)).toBeCloseTo(80);
    expect(stat(me, 'titan.recharge')).toBe(0.75);
  });
  it('health for every kill, and faster feet', () => {
    const { w, me, pilot } = scene('life-steal', 'fast-feet'), t = add(w, 'trooper', vec(5), 10);
    pilot.hp = 50;
    strike(w, me, t, 100, { action: 'gun' });
    settle(w);
    expect([pilot.hp, stat(me, 'move.speed')]).toEqual([52, 1.15]);
  });
  it('a third jump, and not a fourth', () => {
    const jumps = (up: boolean) => {
      const p = play();
      if (up) give(p.p.holder, Content.upgrades.get('triple-jump'));
      for (let i = 0; i < 4; i++) { p.down('jump').tick(9); p.up('jump').tick(2); }
      return p.saw('move').filter((e) => e.what === 'double').length;
    };
    expect(Btn.jump).toBeGreaterThan(0);
    expect([jumps(false), jumps(true)]).toEqual([1, 2]);
  });
});

describe('every card', () => {
  it('can be read at a glance', () => {
    const wordy = [...Content.upgrades.all.map((d) => [d.id, cardText(d, own(d).v)]), ...Content.weapons.all.map((g) => [g.id, g.text])].filter(([, text]) => text.split(' ').length > 17);
    expect(wordy).toEqual([]);
  });
});
