import { boon, per } from '../../core/define';

export default boon('steal', 'shock', {
  name: 'Rude Awakening',
  text: 'Ripping a hatch off sets off a shock blast that zaps every enemy within {radius} metres.',
  values: { radius: per(10, 3, 22), damage: per(70, 35, 210) },
  gives: ['shocked'],
  on: {
    steal(c, ev) {
      c.do.apply(c.do.burst(ev.at, c.v.radius, c.v.damage), 'shocked');
    },
  },
});
