import { elite, per } from '../../core/define';

/** How long the crown stays lit after the titan last walked, fired or was hit. */
const LIT = 3;

export default elite({
  name: 'Storm Crown',
  text: 'While it moves or fights, this titan zaps the nearest enemy within {radius} metres every second. The bolt jumps to {jumps} more.',
  trick: 'It zaps you when you come close',
  values: { radius: per(12, 2, 16), jumps: per(3, 1, 5), damage: per(14, 4) },
  gives: ['shocked', 'arc'],
  /** Lit until then. */
  state: () => ({ until: 0 }),
  on: {
    shot(c) { wake(c); },
    step(c) { wake(c); },
    hurt(c) { wake(c); },
    steal(c) { c.state.until = 0; wake(c); },
  },
});

function wake(c: any): void {
  if (c.now < c.state.until) return;
  c.state.until = c.now + LIT;
  c.do.zone(c.body, {
    radius: c.v.radius, seconds: LIT, every: 1,
    inside: ([first]) => {
      c.do.hit(first, c.v.damage);
      c.do.apply(first, 'shocked');
      c.do.arc(first, { jumps: c.v.jumps, range: 9, amount: c.v.damage });
    },
  });
}
