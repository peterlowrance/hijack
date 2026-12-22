import { glue, per } from '../../core/define';

export default glue({
  name: 'Scrap Plating',
  text: 'Every enemy your titan\'s stomp hits adds a plate of armour worth {gain%} for {seconds} seconds, up to {max} plates.',
  values: { gain: per(0.08, 0.04, 0.16), max: per(5, 2, 9), seconds: per(8) },
  /** The plates on the titan now, for the bar. The armour itself is a buff. */
  state: () => ({ plates: 0, until: 0 }),
  meter: (c) => (c.now < c.state.until ? c.state.plates / c.v.max : 0),
  on: {
    stomp(c, ev) {
      const { state } = c, more = Math.min(ev.struck.length, c.v.max);
      if (!more) return;
      state.plates = Math.min(c.v.max, (c.now < state.until ? state.plates : 0) + more);
      state.until = c.now + c.v.seconds;
      for (let i = more; i > 0; i--) c.do.buff('titan.armour', { add: c.v.gain, seconds: c.v.seconds, max: c.v.max });
    },
  },
});
