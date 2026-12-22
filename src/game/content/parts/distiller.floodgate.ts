import { part, per } from '../../core/define';
import { add, vec } from '../../core/vec';
import { scald, wading } from './distiller.kit/kit';

export default part({
  boss: 'distiller', slot: 'core',
  name: 'Acid Flood',
  text: 'Your ults flood the ground with acid, {radius} metres in every direction, for {seconds} seconds. It eats soldiers and melts armour: titans in it take up to 95% more damage from everything.',
  values: { radius: per(15, 3, 27), seconds: per(8, 2, 16), damage: per(9, 3) },
  gives: ['melted', 'zone'],
  unlock: { how: 'Destroy Distiller three times.', when: (career) => (career.bossKills.distiller ?? 0) >= 3 },
  on: {
    ultStrike(c, ev) {
      // Later strikes land in the same flood.
      if (ev.index) return;
      // Some titans go off in mid-air; acid does not stay up there.
      const at = c.find.floor(add(ev.at, vec(0, 0.5, 0))) ?? ev.at;
      c.do.zone(at, {
        radius: c.v.radius, seconds: c.v.seconds,
        inside(them) {
          for (const t of wading(them, at)) {
            // The first splash only clings. Stay in, and it burns.
            if (c.find.has(t, 'melted')) scald(c.do, t, c.v.damage, { proc: 0 });
            c.do.apply(t, 'melted');
          }
        },
      });
    },
  },
});
