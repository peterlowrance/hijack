import { part, per } from '../../core/define';
import { copy } from '../../core/vec';
import { bolt } from './stormcaller.skyfall';

/** Shortest time between two bolts, so one shotgun blast does not use them all up. */
const GAP = 0.15;
const RADIUS = 3;
/** Long enough to run out from under it. */
const WAIT = 0.45;

export default part({
  boss: 'stormcaller', slot: 'core',
  name: 'Lightning Rod Core',
  text: 'After your ult, your next {bolts} hits each call a lightning bolt onto the enemy, whatever weapon you use. Triple damage to titans.',
  values: { bolts: per(8, 4, 24), damage: per(60, 15) },
  gives: ['shocked'],
  unlock: { how: 'Destroy Stormcaller three times.', when: (career) => (career.bossKills.stormcaller ?? 0) >= 3 },
  state: () => ({ bolts: 0, ready: 0 }),
  meter: (c) => c.state.bolts / c.v.bolts,
  on: {
    ultStrike(c) { c.state.bolts = c.v.bolts; },
    hit(c, ev) {
      const s = c.state;
      if (s.bolts <= 0 || c.now < s.ready || ev.action === 'ult') return;
      s.bolts--;
      s.ready = c.now + GAP;
      bolt(c.do, c.find, copy(ev.target.pos), { radius: RADIUS, damage: c.v.damage, wait: WAIT });
    },
  },
});
