import { glue, per } from '../../core/define';

export default glue({
  name: 'Swan Song',
  text: 'Enter the self-destruct code after your titan has no hull left, and its final attack strikes again. Extra strikes: {extra}.',
  values: { extra: per(1, 1, 3) },
  gives: ['extraUlt'],
  change: {
    ult(c, ult) {
      if (c.body.doomAt !== null) ult.strikes += c.v.extra;
    },
  },
});
