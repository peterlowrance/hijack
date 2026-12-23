import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Big Red Button',
  text: 'Your ults hit {strikes} times. You eject only half as high.',
  values: { strikes: per(2, 1, 4), reach: per(0.25, 0.15, 0.55) },
  gives: ['extraUlt'],
  stats: () => ({ 'launch.height': { mul: 0.5 } }),
  change: {
    ult(c, ult) {
      ult.strikes += c.v.strikes - 1;
      ult.radius *= 1 + c.v.reach;
    },
  },
});
