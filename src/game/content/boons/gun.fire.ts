import { boon, per } from '../../core/define';

export default boon('gun', 'fire', {
  name: 'Pilot Light',
  text: 'Shots set enemies on fire. Each hit adds {stacks} flames, up to 5.',
  values: { stacks: per(1, 1, 5) },
  gives: ['burning'],
  on: {
    // A lightning arc from Party Line is a gun hit too, so it also ignites. Neither file knows the other exists.
    hit(c, ev) {
      if (ev.action === 'gun') for (let i = 0; i < c.v.stacks; i++) c.do.apply(ev.target, 'burning');
    },
  },
});
