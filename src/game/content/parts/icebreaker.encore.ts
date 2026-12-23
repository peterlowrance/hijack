import { part, per } from '../../core/define';

export default part({
  boss: 'icebreaker', slot: 'core',
  name: 'Second Heart',
  text: 'Your ults hit the same spot again. Extra hits: {extra}.',
  values: { extra: per(1, 1, 3) },
  gives: ['extraUlt'],
  change: { ult(c, ult) { ult.strikes += c.v.extra; } },
});
