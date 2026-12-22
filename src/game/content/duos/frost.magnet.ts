import { middle } from '../../collision/capsule';
import { duo, per } from '../../core/define';
import { add, forward, norm, vec } from '../../core/vec';

/** Seconds a throw lasts. A pull lets go after 0.8, so body and ice stop together. */
const FLIGHT = 0.75;
/** Most in the air at once, so you can still follow them. */
const BALLS = 3;

export default duo('frost', 'magnet', {
  name: 'Ten Pin',
  text: 'Hit a frozen soldier and it flies {metres} metres like a bowling ball, dealing {damage} damage to everyone in the way and freezing them. Then it shatters.',
  values: { metres: per(16, 6, 40), damage: per(40, 20, 120), width: per(0.8, 0.3, 2) },
  needs: ['frozen'], gives: ['frozen', 'pulled', 'shatter'],
  state: () => ({ flying: new Set<number>() }),
  on: {
    hit(c, ev) {
      const ball = ev.target, { flying } = c.state;
      if (ball.size !== 'infantry' || !c.find.has(ball, 'frozen') || flying.size >= BALLS || flying.has(ball.id)) return;
      flying.add(ball.id);
      c.do.after(FLIGHT, () => flying.delete(ball.id));
      const away = vec(ball.pos.x - c.body.pos.x, 0, ball.pos.z - c.body.pos.z);
      const dir = away.x || away.z ? norm(away) : forward(c.body.intent.yaw), speed = c.v.metres / FLIGHT;
      // If the hit killed it there is no body left to drag, but the block of ice still goes.
      if (ball.alive) c.do.pull(add(ball.pos, dir, c.v.metres + 1.2), { radius: 0, speed, only: [ball] });
      c.do.shoot(middle(ball), dir, {
        speed, seconds: FLIGHT, radius: c.v.width, pierce: 99,
        land(pin, at) {
          if (pin === ball) return;
          if (pin) { c.do.hit(pin, c.v.damage, { at }); c.do.apply(pin, 'frozen'); return; }
          if (ball.alive) c.do.shatter([ball], c.v.damage);
        },
      });
    },
  },
});
