import { boon, per } from '../../core/define';

export default boon('gun', 'fire', {
  name: 'Pilot Light',
  text: 'Your gun hits set enemies on fire (flames per hit: {stacks}, up to 5). Shoot a burning enemy dead and it bursts, setting everyone within {radius} metres on fire.',
  values: { stacks: per(1, 1, 5), radius: per(3.5, 1, 7), damage: per(10, 6, 34) },
  gives: ['burning'],
  on: {
    // A lightning arc from Party Line is a gun hit too, so it also ignites. Neither file knows the other exists.
    hit(c, ev) {
      if (ev.action === 'gun') for (let i = 0; i < c.v.stacks; i++) c.do.apply(ev.target, 'burning');
    },
    // Fires this upgrade lit cannot set it off again, so only a shot makes the next one burst.
    kill(c, ev) {
      if (ev.action === 'gun' && ev.had.includes('burning')) c.do.apply(c.do.burst(ev.target.pos, c.v.radius, c.v.damage), 'burning');
    },
  },
});
