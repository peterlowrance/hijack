import { part, per } from '../../core/define';
import { len, scale, sub, vec } from '../../core/vec';
import { weight } from './stormcaller.skyfall';

/** Seconds between two looks round for somebody new. */
const STEP = 0.25;
/** Metres per second. A running pilot is faster; a walking titan is not. */
const SPEED = 8;
const SIGHT = 45;
/** Seconds before it can grab the same body again. */
const REGRAB = 1.25;
const LIFT = 17;
const SPIN = 7;

export default part({
  boss: 'stormcaller', slot: 'core',
  name: 'Twister Core',
  text: 'Your ults leave a tornado that hunts enemies for {seconds} seconds and throws soldiers into the sky. It is {width} metres wide.',
  values: { seconds: per(7, 2, 15), width: per(9, 2, 17), damage: per(40, 12) },
  gives: ['zone'],
  on: {
    ultStrike(c, ev) {
      const grabbed = new Map<number, number>(), free = (id: number): boolean => c.now >= (grabbed.get(id) ?? 0), over = c.now + c.v.seconds;
      const funnel = c.do.zone(ev.at, {
        radius: c.v.width / 2, seconds: c.v.seconds, every: STEP, drift: vec(),
        inside(them) {
          for (const t of them) {
            if (!free(t.id)) continue;
            grabbed.set(t.id, c.now + REGRAB);
            c.do.hit(t, c.v.damage * weight(t), { proc: 0.5 });
            if (weight(t) > 1) continue;
            // Round and up, like anything a tornado picks up.
            const x = t.pos.x - funnel.at.x, z = t.pos.z - funnel.at.z, l = Math.hypot(x, z) || 1;
            c.do.launch(t, vec((-z / l) * SPIN, LIFT, (x / l) * SPIN));
          }
        },
      });
      const hunt = (): void => {
        // Somebody new first. Whoever it just threw is out of its mind until they are back on the ground.
        const near = c.find.near(funnel.at, SIGHT).filter((t) => t.grounded && free(t.id)), prey = near.find((t) => !grabbed.has(t.id)) ?? near[0];
        const way = prey ? sub(prey.pos, funnel.at) : vec(), far = len(way);
        funnel.drift = scale(way, Math.min(SPEED, far / STEP) / (far || 1));
        if (c.now < over) c.do.after(STEP, hunt);
      };
      hunt();
    },
  },
});
