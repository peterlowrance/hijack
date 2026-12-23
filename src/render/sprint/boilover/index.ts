import type { SprintSet } from '../set';
import { BoiloverBeats } from './beats';
import { TOWER } from '../../../game/content/sprints/refinery.boilover';
import { AREA, paintDeck, pit, sideOf, skyline } from './pit';
import { loose } from './loose';
import { catwalk, climb, gateLights, handrail, main, melting, runway, vessel } from './tower';

export const BOILOVER: SprintSet = {
  dressing: (plan) => ({ paintGround: paintDeck, backdrop: pit(plan) }),
  // The shell is drawn with everything round it: it is round, and its boxes are not.
  looks: { walkway: catwalk, ramp: climb, rail: handrail, main, vessel, wallrun: runway, shell: () => {} }, winds: true,
  // The head is moved by the beats: it leans, tears off and sinks, and only its fall is the simulation's.
  pieces: { head: () => {}, melts: melting },
  lights: (pen, plan) => gateLights(pen, sideOf(plan)),
  loose, skyline,
  flood: { area: AREA, from: (plan) => ({ x: TOWER.tank.x, z: sideOf(plan) * (TOWER.tank.z + TOWER.tank.r) }), round: ['shell', 'vessel'] },
  beats: (on) => new BoiloverBeats(on),
};
