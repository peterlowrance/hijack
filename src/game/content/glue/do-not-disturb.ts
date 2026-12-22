import { glue, per } from '../../core/define';

export default glue({
  name: 'Do Not Disturb',
  text: 'Get hit while typing a self-destruct code and for {seconds} seconds your titan stops bullets and throws rockets back where you aim, for {damage} damage. Works once every {rest} seconds.',
  values: { seconds: per(1.2, 0.4, 2.4), damage: per(60, 40, 180), rest: per(6) },
  // Without a rest, one hit a second would keep it up for as long as the code pad is open, and you can shoot from in there.
  state: () => ({ ready: 0 }),
  on: {
    hurt(c) {
      if (!c.body.titan?.braced || c.now < c.state.ready) return;
      c.state.ready = c.now + c.v.rest;
      c.do.deflect({
        seconds: c.v.seconds,
        land(target, at, weak) { if (target) c.do.hit(target, c.v.damage, { at, weak }); },
      });
    },
  },
});
