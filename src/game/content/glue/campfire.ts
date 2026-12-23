import { glue, per } from '../../core/define';
import { gapTo } from '../../collision/capsule';

export default glue({
  name: 'Campfire',
  text: 'On foot, every enemy burning near you heals you {heal} health, twice a second.',
  values: { radius: per(6, 1.5, 9), heal: per(1, 0.5, 2) },
  needs: ['burning'],
  on: {
    damaged(c, ev) {
      // Burning is the only fire damage that is neither a hit nor a blast.
      const burns = ev.element === 'fire' && ev.proc === 0 && ev.how !== 'blast';
      if (burns && c.body.kind === 'pilot' && gapTo(ev.target, c.body.pos) <= c.v.radius) c.do.heal(c.v.heal);
    },
  },
});
