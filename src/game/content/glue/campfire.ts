import { glue, per } from '../../core/define';
import { gapTo } from '../../collision/capsule';

export default glue({
  name: 'Campfire',
  text: 'Fight close to the flames on foot: each enemy burning within {radius} metres of you gives back {heal} health every half second.',
  values: { radius: per(6, 1.5, 10), heal: per(1, 0.5, 2) },
  needs: ['burning'],
  on: {
    damaged(c, ev) {
      // Burning is the only fire damage that is neither a hit nor a blast.
      const burns = ev.element === 'fire' && ev.proc === 0 && ev.how !== 'blast';
      if (burns && c.body.kind === 'pilot' && gapTo(ev.target, c.body.pos) <= c.v.radius) c.do.heal(c.v.heal);
    },
  },
});
