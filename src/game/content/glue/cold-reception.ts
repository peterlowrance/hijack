import { glue, per } from '../../core/define';

export default glue({
  name: 'Cold Reception',
  text: 'Finishers freeze soldiers within {radius} metres.',
  values: { radius: per(7, 2, 15), seconds: per(1.5, 0.5, 3.5) },
  gives: ['frozen'],
  on: {
    kill(c, ev) {
      if (ev.source !== 'glory') return;
      c.do.apply(c.find.near(ev.at, c.v.radius).filter((a) => a.size === 'infantry' && a !== ev.target), 'frozen', { seconds: c.v.seconds });
    },
  },
});
