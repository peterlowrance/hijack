import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Thin Skin',
  text: 'Run {speed%} faster and dash {dashes} times. On foot you take {hurt} times the damage.',
  values: { speed: per(0.25, 0.1, 0.45), dashes: per(2, 1, 4), hurt: per(2, 0.5, 3) },
  // Armour only counts in titans, so it cancels the extra damage there and leaves it on the pilot.
  stats: (v) => ({
    'move.speed': { mul: 1 + v.speed }, 'dash.charges': { add: v.dashes - 1 },
    taken: { mul: v.hurt }, 'titan.armour': { mul: v.hurt },
  }),
});
