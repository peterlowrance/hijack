import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Slingshot Rig',
  text: 'Your grapple reaches {range%} farther and ejecting throws you {height%} higher. Ripping a titan open takes {rip%} longer.',
  values: { range: per(0.6, 0.3, 1.2), height: per(0.25, 0.15, 0.55), rip: per(0.6, 0.3, 1.2) },
  stats: (v) => ({
    'grapple.range': { mul: 1 + v.range }, 'launch.height': { mul: 1 + v.height }, 'rip.time': { mul: 1 + v.rip },
  }),
});
