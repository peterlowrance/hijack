import { part, per } from '../../core/define';
import type { Actor, Ctx } from '../../core/types';
import { add, norm, scale, sub, vec, type Vec } from '../../core/vec';

function cut(c: Ctx<unknown, unknown>, them: readonly Actor[], from: Vec, damage: number, throwBy: number): void {
  for (const t of them) c.do.hit(t, damage, { proc: 0.5, push: add(scale(norm(sub(t.pos, from)), throwBy), vec(0, throwBy / 2, 0)) });
}

export default part({
  boss: 'icebreaker', slot: 'legs',
  name: 'Bladed Feet',
  text: 'Slides never slow down, and blades cut everyone within {reach} metres of you. Titans skate for {seconds} seconds after a dash, nearly twice as fast, and cut the same way.',
  values: { reach: per(2.2, 0.6, 4.6), damage: per(15, 6), seconds: per(1.5, 0.5, 3) },
  stats: () => ({ 'slide.friction': { mul: 0 } }),
  on: {
    step(c, ev) {
      if (ev.mode === 'slide') cut(c, c.find.near(ev.at, c.v.reach), ev.at, c.v.damage, 5);
    },
    dash(c) {
      const { body } = c;
      if (body.size === 'pilot') return;
      c.do.buff('move.speed', { mul: 1.8, seconds: c.v.seconds });
      c.do.zone(body, {
        radius: body.radius + c.v.reach, seconds: c.v.seconds, every: 0.2,
        inside(them) { cut(c, them, body.pos, c.v.damage, 10); },
      });
    },
  },
  ai: { range: [6, 36], warn: 0.7, cooldown: 8 },
});
