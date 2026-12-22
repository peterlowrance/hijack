import { part, per } from '../../core/define';
import { add, forward, scale, vec } from '../../core/vec';
import { isMachine } from './distiller.kit/kit';

const PULSES = 4;
const EVERY = 0.2;
const WIDE = 0.6;

export default part({
  boss: 'distiller', slot: 'arm',
  name: 'Pressure Valve',
  text: 'Every titan you steal can blast scalding steam {range} metres ahead, hurling soldiers away. While it blows, bullets bounce off you and rockets fly back where you aim.',
  values: { range: per(17, 3, 29), damage: per(14, 6), returned: per(60, 30) },
  weapon: {
    trigger: 'auto', rate: 0.33, damage: 14, proc: 0.5,
    fire({ do: act, body, v, proc }) {
      const driver = body.holder, thrown = new Set<number>();
      act.deflect({ seconds: PULSES * EVERY, land(target, at) { if (target) act.hit(target, v.returned, { proc, at }); } });
      for (let i = 0; i < PULSES; i++) {
        act.after(i * EVERY, () => {
          if (!body.alive || body.holder !== driver) return;
          const aim = forward(body.intent.yaw, body.intent.pitch);
          for (const t of act.cone(add(body.pos, vec(0, body.eye, 0)), aim, { range: v.range, angle: WIDE, amount: v.damage, proc })) {
            if (isMachine(t)) act.hit(t, v.damage * 2, { proc: 0 });
            else if (!thrown.has(t.id)) {
              thrown.add(t.id);
              act.launch(t, add(scale(forward(body.intent.yaw), 16), vec(0, 9, 0)));
            }
          }
        });
      }
    },
  },
  ai: { range: [0, 15], warn: 0.9, cooldown: 8 },
});
