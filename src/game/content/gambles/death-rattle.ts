import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Death Rattle',
  text: 'A titan of yours with no hull left fires {rate} times as fast until it explodes. It also explodes twice as soon.',
  values: { rate: per(2, 0.5, 3) },
  /** The titan already raging, so one timer runs per wreck. */
  state: () => ({ titan: 0 }),
  stats: () => ({ 'titan.doomTime': { mul: 0.5 } }),
  on: {
    hurt(c) {
      const body = c.body;
      if (body.kind !== 'titan' || body.doomAt === null || c.state.titan === body.id) return;
      c.state.titan = body.id;
      // Short buffs, renewed while you stay in the wreck, so none of it follows you out.
      const rage = (): void => {
        if (!body.alive || c.me.body !== body) return;
        c.do.buff('titan.fireRate', { mul: c.v.rate, seconds: 0.25 });
        c.do.after(0.2, rage);
      };
      rage();
    },
  },
});
