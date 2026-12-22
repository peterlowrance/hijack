import { boon, per } from '../../core/define';

export default boon('eject', 'overdrive', {
  name: 'Big Air',
  text: 'Ejecting throws you {higher%} higher, with {slowmo} seconds of slow motion to pick your next titan.',
  values: { higher: per(0.3, 0.2, 0.9), slowmo: per(1.2, 0.4, 2.4) },
  change: {
    eject(c, eject) {
      eject.height *= 1 + c.v.higher;
      eject.slowmo += c.v.slowmo;
    },
  },
});
