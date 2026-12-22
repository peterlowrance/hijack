import { part, per } from '../../core/define';

export default part({
  boss: 'icebreaker', slot: 'core',
  name: 'Second Heart',
  text: 'Every ult strikes twice.',
  values: { extra: per(1) },
  gives: ['extraUlt'],
  change: { ult(c, ult) { ult.strikes += c.v.extra; } },
});
