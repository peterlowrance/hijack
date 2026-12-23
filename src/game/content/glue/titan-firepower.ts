import { glue, per } from '../../core/define';

export default glue({
  name: 'Titan Firepower', plain: true,
  text: '+{more%} titan weapon damage.',
  values: { more: per(0.25, 0.25, 1) },
  change: { hit(c, hit) { if (hit.action === 'titan') hit.mul *= 1 + c.v.more; } },
});
