import { boon, per } from '../../core/define';

/** Seconds the drag takes, and the shortest fuse that lets you see it finish. */
const DRAG = 0.7;
const FUSE = 0.9;

export default boon('eject', 'magnet', {
  name: 'Group Hug',
  text: 'Ejecting drags every soldier within {radius} metres into your titan just before it blows up.',
  values: { radius: per(16, 4, 32) },
  gives: ['pulled'],
  change: {
    eject(_, eject) { eject.fuse = Math.max(eject.fuse, FUSE); },
  },
  on: {
    eject(c, ev) { c.do.pull(ev.at, { radius: c.v.radius, speed: c.v.radius / DRAG }); },
  },
});
