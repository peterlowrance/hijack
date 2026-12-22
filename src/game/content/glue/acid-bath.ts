import { glue, per } from '../../core/define';

export default glue({
  name: 'Acid Bath',
  text: 'An enemy with melted armour leaves a pool of acid {radius} metres wide when it dies. For {seconds} seconds it hurts enemies standing in it and melts their armour.',
  values: { radius: per(3.5, 0.75, 6), seconds: per(4, 1.5, 8), damage: per(10, 5, 30) },
  needs: ['melted'], gives: ['zone'],
  on: {
    kill(c, ev) {
      if (!ev.had.includes('melted')) return;
      c.do.zone(ev.target.pos, {
        radius: c.v.radius, seconds: c.v.seconds, every: 0.5,
        inside(them) {
          for (const t of them) {
            c.do.apply(t, 'melted');
            c.do.hit(t, c.v.damage, { proc: 0 });
          }
        },
      });
    },
  },
});
