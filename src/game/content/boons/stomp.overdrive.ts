import { boon, per } from '../../core/define';

export default boon('stomp', 'overdrive', {
  name: 'Quick Step',
  text: 'Stomps refill your titan\'s dash and speed it up for {seconds} seconds. Speed boosts per stomp: {stacks}, up to 5.',
  values: { stacks: per(1, 1, 5), seconds: per(4, 1, 8) },
  gives: ['hasted'],
  on: {
    stomp(c) {
      c.do.refillDash();
      for (let i = 0; i < c.v.stacks; i++) c.do.apply(c.body, 'hasted', { seconds: c.v.seconds });
    },
  },
});
