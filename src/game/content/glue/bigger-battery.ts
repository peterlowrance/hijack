import { glue, per } from '../../core/define';

export default glue({
  name: 'Bigger Battery',
  text: 'Your maximum health goes up by {more}, and you get that much health at once.',
  values: { more: per(20, 20, 60) },
  stats: (v) => ({ 'health.most': { add: v.more } }),
});
