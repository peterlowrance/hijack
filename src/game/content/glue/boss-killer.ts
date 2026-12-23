import { glue, per } from '../../core/define';

export default glue({
  name: 'Boss Killer', plain: true,
  text: '+{more%} damage to bosses.',
  values: { more: per(0.3, 0.3, 1.2) },
  change: { hit(c, hit) { if (hit.target.size === 'boss') hit.mul *= 1 + c.v.more; } },
});
