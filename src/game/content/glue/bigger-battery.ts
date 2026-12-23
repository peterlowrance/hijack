import { glue, per } from '../../core/define';

export default glue({
  name: 'Bigger Battery', plain: true,
  text: '+{more} maximum health.',
  values: { more: per(20, 20, 60) },
  stats: (v) => ({ 'health.most': { add: v.more } }),
});
