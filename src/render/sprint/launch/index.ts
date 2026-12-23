import type { SprintSet } from '../set';
import { LaunchBeats } from './beats';
import { berth, dockside, farShore, FRONT, iceBlocks, iceField, LOOP, SHORE } from './dock';
import { gateLights, hull, paintDeck, STANDS } from './hull';
import { DRAWN, stump } from './pieces';

export const LAUNCH: SprintSet = {
  dressing: (plan) => ({ paintGround: paintDeck, backdrop: hull(plan) }),
  stands: STANDS,
  pieces: DRAWN, stump,
  lights: gateLights,
  loose: iceBlocks,
  travels: { outside: dockside, meets: iceField, loop: LOOP, end: berth, front: FRONT, far: farShore, shore: SHORE, sea: { bow: 152 } },
  beats: ({ s, near, loose, fx, quake }) => new LaunchBeats(s, near, loose, fx, quake),
};
