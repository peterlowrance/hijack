import { glue, per } from '../../core/define';

export default glue({
  name: 'Tin Opener',
  text: 'Shoot an enemy while you are in the air to melt its armour. Each layer makes it take 25% more damage for {seconds} seconds. Layers per hit: {stacks}, up to 3.',
  values: { stacks: per(1, 1, 3), seconds: per(4, 1.5, 8) },
  gives: ['melted'],
  on: {
    hit(c, ev) {
      if (ev.action !== 'gun' || c.body.kind !== 'pilot' || c.body.grounded) return;
      for (let i = 0; i < c.v.stacks; i++) c.do.apply(ev.target, 'melted', { seconds: c.v.seconds });
    },
  },
});
