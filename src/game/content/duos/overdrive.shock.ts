import { duo, per } from '../../core/define';

/** Metres between two `step` facts. */
const STRIDE = 1.5;

export default duo('overdrive', 'shock', {
  name: 'Static Cling',
  text: 'Every {metres} metres you run charges a lightning bolt. You can hold {bolts}. Each hit releases one: {damage} damage, jumping to {jumps} more enemies.',
  values: { metres: per(24, -3, 12), bolts: per(1, 1, 5), jumps: per(3, 1, 8), damage: per(35, 10, 85) },
  gives: ['shocked', 'arc'],
  state: () => ({ run: 0 }),
  meter: (c) => c.state.run / (c.v.metres * c.v.bolts),
  on: {
    step(c) { c.state.run = Math.min(c.v.metres * c.v.bolts, c.state.run + STRIDE); },
    hit(c, ev) {
      if (c.state.run < c.v.metres) return;
      c.state.run -= c.v.metres;
      c.do.hit(ev.target, c.v.damage, { at: ev.at });
      c.do.apply(ev.target, 'shocked');
      c.do.arc(ev.target, { jumps: c.v.jumps, range: 10, amount: c.v.damage });
    },
  },
});
