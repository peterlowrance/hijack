import type { SprintSet } from '../set';
import { LaunchBeats } from './beats';
import { berth, dockside, farShore, FRONT, iceBlocks, iceField, LOOP, SHORE } from './dock';
import { gateLights, hull, paintDeck, STANDS } from './hull';

export const LAUNCH: SprintSet = {
  dressing: (plan) => ({ paintGround: paintDeck, backdrop: hull(plan) }),
  stands: STANDS,
  outside: dockside, meets: iceField, loop: LOOP, end: berth, front: FRONT,
  far: farShore,
  lights: gateLights,
  shore: SHORE, bow: 152,
  loose: iceBlocks,
  beats: (s, near, loose, fx, quake) => new LaunchBeats(s, near, loose, fx, quake),
};
