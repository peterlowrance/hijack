// How long it takes to bring a titan to its knees, standing in front of it with the first gun.
import { expect, it } from 'vitest';
import { newWeapon } from '../../src/game/core/firing';
import { vec } from '../../src/game/core/vec';
import { spawnTitan } from '../../src/game/titan/spawn';
import { play } from './pad';

function seconds(id: 'minigun' | 'bulwark', seed: number): number {
  const p = play([], vec(seed, 0, 0)), t = spawnTitan(p.w, id, vec(0, 0, -16), { yaw: Math.PI });
  p.p.guns = [newWeapon('burst', 10)];
  let n = 0;
  for (; n < 60 * 40 && t.kneelUntil <= p.w.tick; n++) {
    p.me.hp = p.me.maxHp;
    p.look({ x: t.pos.x, y: t.pos.y + 4, z: t.pos.z }).down('fire');
    if (!p.p.guns[0].ammo) p.tap('reload');
    p.tick(1);
  }
  return n / 60;
}
it('a Bulwark takes longer to stun than the others, but not for ever', () => {
  const of = (id: 'minigun' | 'bulwark') => [0, 3, -4].map((s) => seconds(id, s)).sort((a, b) => a - b)[1], usual = of('minigun'), wall = of('bulwark');
  expect(wall).toBeGreaterThan(usual);
  expect(wall).toBeLessThan(usual * 2.5);
});
