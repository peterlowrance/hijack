import { part, per } from '../../core/define';
import { add, dist, len, scale, sub, vec } from '../../core/vec';
import { blast, scald, sighted, wading } from './distiller.kit/kit';

const RANGE = 55;
/** Metres a second over the ground. Slow enough to see it coming and walk out. */
const SPEED = 28;
const GRAVITY = 26;
const SPLASH = 4;
/** Metres from the first shell to each extra one. */
const APART = 5.5;
/** Pools this mortar may keep at once. Past that, shells still burst. */
const POOLS = 9;

export default part({
  boss: 'distiller', slot: 'arm',
  name: 'Acid Mortar',
  text: 'Every titan you steal lobs acid. Shells per shot: {shells}. Each leaves a pool for {seconds} seconds that melts armour, so enemies in it take up to 95% more damage from everything.',
  values: { shells: per(1, 1, 5), seconds: per(5, 1, 9), damage: per(35, 10) },
  gives: ['melted', 'zone'],
  state: () => ({ pools: 0 }),
  weapon: {
    trigger: 'auto', rate: 0.4, damage: 35, proc: 0.7,
    fire({ do: act, find, muzzle, aim, v, state, proc }) {
      const away = sighted(find, muzzle, aim, RANGE), mouth = add(muzzle, aim, away);
      for (let i = 0; i < v.shells; i++) {
        const turn = i * 1.9, to = i ? add(mouth, vec(Math.sin(turn), 0, Math.cos(turn)), APART) : mouth;
        // A lob that comes down exactly on the crosshair.
        const line = sub(to, muzzle), time = Math.max(0.4, dist(to, muzzle) / SPEED);
        const throwAt = scale(line, 1 / time);
        throwAt.y += (GRAVITY * time) / 2;
        const under = away < RANGE && find.floor(add(to, aim, -0.6));
        if (under) act.mark(under, SPLASH, time);
        act.shoot(muzzle, throwAt, {
          speed: len(throwAt), gravity: GRAVITY, radius: 0.5, seconds: 5,
          land(target, at) {
            const struck = blast(act, at, SPLASH, v.damage, { proc, push: 5 });
            act.apply(struck, 'melted');
            const pool = find.floor(target ? add(target.pos, vec(0, 0.5, 0)) : add(at, aim, -0.6));
            if (!pool || state.pools >= POOLS) return;
            state.pools++;
            act.after(v.seconds, () => { state.pools--; });
            act.zone(pool, {
              radius: SPLASH, seconds: v.seconds,
              inside(them) {
                const got = wading(them, pool);
                act.apply(got, 'melted');
                for (const t of got) scald(act, t, v.damage / 5, { proc: 0 });
              },
            });
          },
        });
      }
    },
  },
  ai: { range: [12, 50], warn: 0.7, cooldown: 5 },
});
