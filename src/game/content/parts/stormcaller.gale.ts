import { part, per } from '../../core/define';
import { add, scale, vec } from '../../core/vec';
import { weight } from './stormcaller.skyfall';

/** Half the width of the gust, in radians. */
const WIDE = 0.5;
/** How long the wind turns shots round. */
const TURNS = 0.6;
const THROW = 24;
const LIFT = 12;
/** Metres per second the gust adds to a titan it hits, before its weight counts. */
const SHOVE = 480;
/** The same wind pushes back on whoever blows it. */
const KICK = 720;

export default part({
  boss: 'stormcaller', slot: 'arm',
  name: 'Gale Cannon',
  text: 'Every titan you steal can blast wind {range} metres ahead. It hurls soldiers away and blows rockets back where you aim. Fire at the ground to throw your titan into the air.',
  values: { range: per(24, 5, 44), damage: per(25, 10), returned: per(80, 30) },
  weapon: {
    trigger: 'auto', rate: 0.5, damage: 25, proc: 1,
    fire({ do: act, body, muzzle, aim, v, proc }) {
      act.deflect({
        seconds: TURNS,
        land(target, at, weak) { if (target) act.hit(target, v.returned * weight(target), { proc: 0.5, at, weak }); },
      });
      for (const t of act.cone(muzzle, aim, { range: v.range, angle: WIDE, amount: v.damage, proc })) {
        if (weight(t) > 1) act.hit(t, v.damage * (weight(t) - 1), { proc: 0, push: scale(aim, SHOVE) });
        else act.launch(t, add(scale(aim, THROW), vec(0, LIFT, 0)));
      }
      const up = (-aim.y * KICK) / body.mass;
      if (up > 4) act.launch(body, vec(body.vel.x, Math.max(body.vel.y, up), body.vel.z));
    },
  },
  ai: { range: [0, 24], warn: 0.8, cooldown: 7 },
});
