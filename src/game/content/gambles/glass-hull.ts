import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Glass Hull',
  text: 'Your hits do {damage} times the damage. Titans you drive take {hurt} times the damage.',
  values: { damage: per(2, 0.5, 3), hurt: per(2, 0.5, 3) },
  stats: (v) => ({ 'titan.armour': { mul: 1 / v.hurt } }),
  change: { hit(c, hit) { hit.mul *= c.v.damage; } },
});
