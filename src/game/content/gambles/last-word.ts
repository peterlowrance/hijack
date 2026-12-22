import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Last Word',
  text: 'The last shot in every gun magazine explodes {radius} metres wide. Your guns fire {slow%} slower.',
  values: { radius: per(4, 1.5, 8), damage: per(90, 45), slow: per(0.25, 0.05, 0.4) },
  // Armed by the shot and spent by its first blow, so a shotgun's pellets set off one blast, not eight.
  state: () => ({ armed: false }),
  stats: (v) => ({ 'gun.fireRate': { mul: 1 - v.slow } }),
  on: {
    shot(c, ev) {
      if (ev.action === 'gun' && ev.lastInMag) c.state.armed = true;
    },
    // `damaged`, not `hit`, so a grenade's blast counts too.
    damaged(c, ev) {
      if (!c.state.armed || ev.action !== 'gun' || !ev.lastInMag) return;
      c.state.armed = false;
      c.do.burst(ev.at, c.v.radius, c.v.damage, { push: 9 });
    },
  },
});
