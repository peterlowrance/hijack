import { TRAIN } from '../../../game/content/sprints/skycity.express';
import { grey } from '../../kits/atlas';
import type { SprintSet } from '../set';
import { ExpressBeats, loose, sideOf } from './beats';
import { gateLights } from './cars';
import { city, FRONT, hall, LOOP, skyline, terminus } from './line';

/** All of both trains can leave the rails, so none of it is drawn by the arena. */
const nothing = (): void => {};

export const EXPRESS: SprintSet = {
  dressing: () => ({
    paintGround: (g, { size: { x, z } }) => { g.fillStyle = grey(0); g.fillRect(-x / 2 - 6, -z / 2 - 6, x + 12, z + 12); },
    *backdrop() {},
  }),
  looks: { wagon: nothing, load: nothing, billboard: nothing, ramp: nothing, express: nothing },
  pieces: {},
  lights: (pen, plan) => gateLights(pen, sideOf(plan) * TRAIN.track),
  loose,
  travels: { outside: hall, meets: city, loop: LOOP, end: terminus, front: FRONT, far: skyline, shore: -Infinity },
  beats: (on) => new ExpressBeats(on),
};
