import { part, per } from '../../core/define';
import type { Actor } from '../../core/types';
import { add, dist, forward, vec, yawOf } from '../../core/vec';
import { blast, isMachine } from './distiller.kit/kit';

/** Metres between two bursts of roots, how wide one is, and seconds between them. */
const STRIDE = 3;
const REACH = 2.2;
const STEP = 0.07;
/** Radians between two rows. */
const SPREAD = 0.24;
/** Roots look for the floor from this high, so they climb kerbs but not walls. */
const HIGH = 1.8;
/** Where the catch ends up, in front of the feet and inside a stomp. */
const PILE = 2.5;
const DRAG = 0.6;

export default part({
  boss: 'distiller', slot: 'arm',
  name: 'Strangler Roots',
  text: 'Every titan you steal sends roots racing {metres} metres along the ground. They drag every soldier they catch back to its feet, ready to stomp. Rows of roots: {rows}.',
  values: { rows: per(1, 2, 5), metres: per(27, 6, 45), damage: per(30, 10) },
  gives: ['pulled'],
  weapon: {
    trigger: 'auto', rate: 0.4, damage: 30, proc: 0.6,
    fire({ do: act, find, body, aim, v, proc }) {
      const driver = body.holder, caught: Actor[] = [], ahead = yawOf(aim);
      for (let row = 0; row < v.rows; row++) {
        const way = forward(ahead + (row - (v.rows - 1) / 2) * SPREAD);
        let at = find.floor(add(body.pos, vec(0, HIGH, 0))), gone = body.radius;
        if (!at) continue;
        const grow = (): void => {
          const from = add(at, vec(0, HIGH, 0)), next = add(from, way, STRIDE);
          at = find.sees(from, next) ? find.floor(next) : null;
          if (!at) return;                                  // a wall or a drop ends the row
          const got = blast(act, at, REACH, v.damage, { proc, not: caught });
          caught.push(...got);
          const small = got.filter((t) => !isMachine(t));
          if (small.length && body.alive && body.holder === driver) {
            const pile = add(body.pos, way, body.radius + PILE);
            act.pull(pile, { radius: REACH, only: small, speed: Math.max(12, dist(at, pile) / DRAG) });
          }
          if ((gone += STRIDE) < v.metres) act.after(STEP, grow);
        };
        act.after(STEP, grow);
      }
    },
  },
  ai: { range: [6, 28], warn: 0.9, cooldown: 7 },
});
