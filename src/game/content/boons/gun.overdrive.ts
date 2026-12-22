import { boon, per } from '../../core/define';

export default boon('gun', 'overdrive', {
  name: 'Hot Streak',
  text: 'Every kill on foot makes your guns fire {boost%} faster and makes you run faster for {seconds} seconds. Keep killing to stack it {stacks} times.',
  values: { boost: per(0.12, 0.04, 0.24), stacks: per(4, 1, 7), seconds: per(3, 0.75, 6) },
  gives: ['hasted'],
  on: {
    // Any kill on foot, so a burn or a dash zap keeps the streak going too.
    kill(c) {
      if (c.body.kind !== 'pilot') return;
      c.do.buff('gun.fireRate', { mul: 1 + c.v.boost, seconds: c.v.seconds, max: c.v.stacks });
      c.do.apply(c.body, 'hasted', { seconds: c.v.seconds });
    },
  },
});
