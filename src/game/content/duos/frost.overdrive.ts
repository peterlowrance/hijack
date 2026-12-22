import { duo, per } from '../../core/define';

export default duo('frost', 'overdrive', {
  name: 'Cold Streak',
  text: 'Kill {kills} enemies within {window} seconds and everything within {radius} metres of you freezes. You get your dash back and run faster. Works once every {rest} seconds.',
  values: { kills: per(5, -1, 3), window: per(4, 0.5, 6), radius: per(10, 3, 22), rest: per(8, -1, 4) },
  gives: ['frozen', 'hasted'],
  /** When each kill of the streak happened, and when it may work again. */
  state: () => ({ streak: [] as number[], ready: 0 }),
  meter: (c) => c.state.streak.filter((t) => c.now - t < c.v.window).length / c.v.kills,
  on: {
    kill(c) {
      const { state } = c;
      // Without a rest, the frozen would die fast enough to freeze the next lot for ever.
      if (c.now < state.ready) return;
      state.streak = state.streak.filter((t) => c.now - t < c.v.window);
      state.streak.push(c.now);
      if (state.streak.length < c.v.kills) return;
      state.streak.length = 0;
      state.ready = c.now + c.v.rest;
      // Acts once; it stays a moment longer so the ring of frost can be seen.
      c.do.zone(c.body.pos, { radius: c.v.radius, seconds: 0.4, every: 1, inside: (them) => c.do.apply(them, 'frozen') });
      c.do.refillDash();
      for (let i = 0; i < 3; i++) c.do.apply(c.body, 'hasted');
    },
  },
});
