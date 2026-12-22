import { part, per } from '../../core/define';
import { add, forward, vec } from '../../core/vec';

const EVERY = 0.15;
/** Two gusts freeze a soldier. A titan has to stay in it for nine, about 1.4 seconds. */
const CHILL = 0.7;

export default part({
  boss: 'icebreaker', slot: 'arm',
  name: 'Blizzard Cannon',
  text: 'Every titan you steal can blow a {seconds}-second blizzard {range} metres ahead. Soldiers freeze at once. Titans freeze if you keep it on them.',
  values: { seconds: per(1.5, 0.3, 2.7), range: per(18, 3, 30), damage: per(8, 3) },
  gives: ['frozen'],
  unlock: { how: 'Destroy Icebreaker once.', when: (career) => (career.bossKills.icebreaker ?? 0) >= 1 },
  weapon: {
    trigger: 'auto', rate: 0.25, damage: 8, proc: 0.25,
    fire({ do: act, body, v, proc }) {
      const driver = body.holder;
      // One press is the whole blizzard. It follows the aim, so you sweep it, and you can walk out of one.
      for (let i = 0; i < Math.round(v.seconds / EVERY); i++) {
        act.after(i * EVERY, () => {
          if (!body.alive || body.holder !== driver) return;
          const from = add(body.pos, vec(0, body.eye, 0)), aim = forward(body.intent.yaw, body.intent.pitch);
          act.apply(act.cone(from, aim, { range: v.range, angle: 0.42, amount: v.damage, proc }), 'frozen', { buildup: CHILL });
        });
      }
    },
  },
  ai: { range: [0, 20], warn: 0.8, cooldown: 9 },
});
