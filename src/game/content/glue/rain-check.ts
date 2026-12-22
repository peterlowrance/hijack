import { glue, per } from '../../core/define';

export default glue({
  name: 'Rain Check',
  text: 'After you eject from a titan, landing does not end your steal chain. Free landings each time: {landings}.',
  values: { landings: per(1, 1, 3) },
  state: () => ({ left: 0, ground: 0, sparing: false }),
  on: {
    eject(c) {
      c.state.left = c.v.landings;
      c.state.sparing = false;
    },
    steal(c) {
      c.state.left = 0;
      c.state.sparing = false;
    },
  },
  change: {
    touch(c, touch) {
      // May be asked again while you stay on your feet: that is still the same landing.
      const s = c.state, ground = c.body.groundTicks, same = s.sparing && ground > s.ground;
      s.ground = ground;
      if (!touch.breaksChain) return;
      if (!same) {
        s.sparing = s.left > 0;
        if (s.sparing) s.left--;
      }
      if (s.sparing) touch.breaksChain = false;
    },
  },
});
