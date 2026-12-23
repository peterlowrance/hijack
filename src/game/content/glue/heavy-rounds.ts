import { glue, per } from '../../core/define';

export default glue({
  name: 'Heavy Rounds', plain: true,
  text: '+{more%} gun damage.',
  values: { more: per(0.25, 0.25, 1) },
  change: { hit(c, hit) { if (hit.action === 'gun') hit.mul *= 1 + c.v.more; } },
});
