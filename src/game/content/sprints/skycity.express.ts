// The Express: along the roof of a train at full speed above the clouds, with the Stormcaller flying beside it and blowing off one carriage
// after another behind you. From the last one to the engine, on to a second train once the bridge ahead is gone, and with that one into the station.
// Neither train moves here: `b.ride` makes the world go past. Everything lies along x, the engine at the far end, roofs at 0.
// `s` is the side of the second track; the Stormcaller keeps to the other one.
import { sprint } from '../../core/define';
import type { SprintBuilder } from '../../core/types';
import { vec, type Vec } from '../../core/vec';
import type { EnemyId } from '../../core/vocab';
import { doors, EAST, slope } from '../../director/build';

/** Half the width of a carriage, how low its body reaches, the roof of a low one and of a high one, and how far away the second track is. */
export const TRAIN = { half: 4.5, foot: -6, low: -3, high: 5, track: 16 } as const;
/** Each carriage from its rear end to its front end. Whoever draws them goes by the same numbers. */
export const CARS = {
  tail: [-190, -165], boxes: [-160.5, -139], ducts: [-133, -106], flat: [-101, -84.5], glass: [-78.5, -56], tank: [-50, -26], frame: [-26, -4], steps: [-4, 22], stack: [28, 60], engine: [64, 80],
} as const;
export const OTHERS = [[61, 83], [89, 122], [128.5, 150], [156.5, 180], [186.5, 212]] as const;
/** Along x: the ramp on the tanks, on the steps and on the stack, the wall over the open carriage, the loads and the ducts on the roofs, the beam to hook and the net behind it, the duct on the second train, and the gate. */
export const MARKS = { tank: [-46, -39], steps: [5, 19], stack: [57, 42], wall: [-33, 2], loads: [[-154.9, -150.5], [-144.9, -140.5]], ducts: [-120, -111], beam: 98.7, net: [93, 119], pipe: 169, gate: 208 } as const;
const { half: HALF, foot: FOOT, low: LOW, high: HIGH, track: TRACK } = TRAIN;

export default sprint({
  biome: 'skycity', name: 'The Express', goal: 'Get to the front of the train', size: vec(436, 44, 72),
  build(b, rng) {
    const side = (): number => (rng.next() < 0.5 ? 1 : -1), s = side(), z = s * TRACK, far = -s * 17;
    b.spawn('pilot', vec(-186));
    b.way(vec(-186), 'run');
    const seen = rear(b, side()), tanks = low(b);
    const lands = wall(b, s), top = up(b);
    // The near end of the beam: the more it lies straight ahead, the more of what follows is in view.
    const over = b.way(vec(103, 0, z), 'grapple', true, vec(MARKS.beam - 0.7, 5.8, s * (TRACK - 2.5)));
    const last = other(b, z, s);
    b.ride({ on: 0, wait: 0, slide: null, cruise: 45, end: { metres: 900, last: { on: over, metres: 360, seconds: 9 } } });

    // Beside you all the way, a leap ahead in one bolt of lightning to break the bridge, and then where your train was.
    b.cameo({ on: seen, wait: 0, rises: 1.3, from: vec(-203, -14, far), to: vec(0, -0.5, far), yaw: s > 0 ? Math.PI : 0, past: top, advice: 'It is blowing up the train behind you. Run!', does: { k: 'beside', ahead: 25 } });
    // Nothing is printed over any of this: it is there to be seen, and the ring says what to do.
    const ahead = vec(96, 4, -s * 7), bridge = vec(138);
    b.cameo({ on: top, wait: 0.25, rises: 0, from: vec(96, -14, -s * 7), to: ahead, yaw: -EAST, past: over, advice: null, does: { k: 'works', at: bridge, blows: [{ on: top, wait: 1.25 }] } });
    b.cameo({ on: over, wait: 3, rises: 1.2, from: vec(-203, -14, z - s * 17), to: vec(0, -0.5, z - s * 17), yaw: s > 0 ? Math.PI : 0, past: last - 1, advice: null, does: { k: 'beside', ahead: 25 } });
    const bolt = { look: 'bolt', warn: 1.1, radius: 2.2, hurts: 6 };
    b.strikes({ ...bolt, on: seen, until: tanks, wait: 1.6, every: 1.05, spots: { ahead: [8, 20], aside: 3 } });
    b.strikes({ ...bolt, on: lands, until: top, wait: 0.4, every: 1, spots: { ahead: [7, 16], aside: 3 } });
    b.strikes({ ...bolt, on: over, until: last, wait: 3.6, every: 0.9, spots: { ahead: [8, 18], aside: 3 } });
    // Carriage by carriage from behind, so that nobody stays anywhere. It waits while there is something to look at: from the wall to the engine, and while your train goes down.
    b.chase({ way: 'along', on: seen, wait: 0.9, from: -204, to: OTHERS[3][1], speed: 9, half: HALF, stops: [{ at: CARS.frame[1] - 1, until: over, wait: 0 }, { at: OTHERS[0][1] - 1, until: over, wait: 4 }], shout: null, advice: null });

    // A few on the flat roofs, none where they could shoot somebody off the wall or the line.
    const crews: readonly Partial<Record<EnemyId, Vec[]>>[] = [
      { grunt: [vec(-91, LOW, 2.5), vec(-88, LOW, -2.5), vec(36, HIGH, -s * 2.5), vec(140, 0, z + 2), vec(142, 0, z - 2)], shield: [vec(-66, LOW, 0)], climber: [vec(146, 0, z)] },
      { grunt: [vec(-89, LOW, 0), vec(-64, LOW, 2), vec(-62, LOW, -2), vec(141, 0, z)], shield: [vec(36, HIGH, 0), vec(146, 0, z + 2)] },
      { grunt: [vec(-64, LOW, 0), vec(36, HIGH, 2), vec(37, HIGH, -2), vec(146, 0, z - 2)], shield: [vec(-90, LOW, 0)], climber: [vec(140, 0, z + 2), vec(141, 0, z - 2)] },
    ];
    for (const [id, places] of Object.entries(rng.pick(crews)) as [EnemyId, Vec[]][]) for (const at of places) b.guard(id, at);
  },
});

/** A body as wide as the train, with a handrail along both sides. Everything on it goes when it goes: see `FALLS`. */
function car(b: SprintBuilder, [from, to]: readonly [number, number], top: number, z = 0, look = 'wagon', rails = true): void {
  b.block(vec((from + to) / 2, FOOT, z), vec(to - from, top - FOOT, HALF * 2), look);
  if (rails) for (const k of [1, -1]) rail(b, from, to, top, z + k * (HALF - 0.12), look);
}
/** Too high to run off by mistake, and low enough to see over. */
function rail(b: SprintBuilder, from: number, to: number, y: number, z: number, look = 'wagon'): void {
  b.block(vec((from + to) / 2, y, z), vec(to - from, 0.9, 0.24), look);
}
/** A slope from `low` up to `high`, solid below, or people would run in under it and be stuck. */
function ramp(b: SprintBuilder, low: number, y0: number, high: number, y1: number, width: number): void {
  const steps = 5, way = Math.sign(high - low), rise = (y1 - y0) / Math.abs(high - low);
  slope(b, vec(low, y0), vec(high, y1), width, 1);
  for (let i = 1; i <= steps; i++) {
    const tall = ((y1 - y0) * i) / (steps + 1) - 0.3, from = low + (way * (tall + 1.1)) / rise;
    if (tall > 0 && (high - from) * way > 0) b.block(vec((from + high) / 2, y0), vec(Math.abs(high - from), tall, width - 0.4), 'wagon');
  }
}

/** Three carriages to find your feet on: a flat roof, a jump, a bend left and right between two boxes, and two ducts to slide under. `k` is which comes first. */
function rear(b: SprintBuilder, k: number): number {
  car(b, CARS.tail, 0);
  b.block(vec(CARS.tail[0] + 0.3), vec(0.5, 1.6, HALF * 2), 'wagon');
  const seen = b.way(vec(-178), 'run');
  car(b, CARS.boxes, 0);
  b.way(vec(-156.5), 'jump');
  MARKS.loads.forEach(([from, to], i) => {
    const aside = (i ? -1 : 1) * k;
    b.block(vec((from + to) / 2, 0, aside * 2.35), vec(to - from, 2.7, 4.3), 'load');
    b.way(vec((from + to) / 2, 0, -aside * 2.2), 'run', !i);
  });
  car(b, CARS.ducts, 0);
  b.way(vec(-129), 'jump');
  // Just enough room under each of them. Whoever falls comes back well before an edge, never at it.
  for (const x of MARKS.ducts) { b.block(vec(x, 1.25), vec(1.7, 1.7, HALF * 2), 'load'); b.way(vec(x + 4), 'under', x === MARKS.ducts[0]); }
  return seen;
}

/** Down on to an open wagon, through a carriage of glass, and up on to the tanks. */
function low(b: SprintBuilder): number {
  car(b, CARS.flat, LOW);
  b.way(vec(-97, LOW), 'jump');
  const [from, to] = CARS.glass, mid = (from + to) / 2;
  car(b, CARS.glass, LOW, 0, 'wagon', false);
  for (const k of [1, -1]) b.block(vec(mid, LOW, k * (HALF - 0.2)), vec(to - from, 4.7, 0.4), 'wagon');
  b.block(vec(mid, LOW + 4.7), vec(to - from, 0.3, HALF * 2), 'wagon');
  b.way(vec(-75, LOW), 'jump');
  b.health(vec(-60, LOW), 25);
  b.way(vec(-60, LOW), 'run', false);
  car(b, [CARS.tank[0], MARKS.tank[1]], LOW);
  const tanks = b.way(vec(-48, LOW), 'jump');
  ramp(b, MARKS.tank[0], LOW, MARKS.tank[1], 0, HALF * 2 - 0.8);
  car(b, [MARKS.tank[1], CARS.tank[1]], 0);
  b.way(vec(-36), 'run');
  return tanks;
}

/** A carriage with no roof and no floor. What is left of it is the billboard along one side: run along that. */
function wall(b: SprintBuilder, s: number): number {
  const [from, to] = MARKS.wall, z = s * 2.6;
  b.way(vec(-29, 0, s * 1.2), 'run', false);
  b.wallrun(vec(from, -2, z), vec(to, -2, z), 9, 'billboard');
  b.way(vec(-14, 2, s * 1.8), 'wallrun', false);
  car(b, CARS.steps, 0);
  return b.way(vec(2), 'wallrun');
}

/** Up on to the highest boxes, where all of the way ahead is in view, and down a long slide to the engine. */
function up(b: SprintBuilder): number {
  const width = HALF * 2 - 0.8, [low, head] = MARKS.steps, [down, brink] = MARKS.stack;
  ramp(b, low, 0, head, HIGH, width);
  b.block(vec((head + CARS.steps[1]) / 2), vec(CARS.steps[1] - head, HIGH, HALF * 2), 'wagon');
  b.way(vec(20.4, HIGH), 'run', false);
  car(b, [CARS.stack[0], brink], HIGH);
  const top = b.way(vec(33, HIGH), 'jump');
  car(b, [brink, CARS.stack[1]], 0);
  ramp(b, down, 0, brink, HIGH, width);
  b.way(vec(58.7), 'slide');
  car(b, CARS.engine, 0);
  // Nobody runs off the nose of it while they look for a way over.
  b.block(vec(CARS.engine[1] - 0.12), vec(0.24, 0.9, HALF * 2), 'wagon');
  b.way(vec(72), 'jump');
  return top;
}

/** The second train: a beam across its roof to hook, three gaps, one more duct, and the gate behind its engine. */
function other(b: SprintBuilder, z: number, s: number): number {
  for (const at of OTHERS) car(b, at, 0, z, 'express');
  const { beam, net: [near, end], pipe, gate } = MARKS;
  b.block(vec(beam, 4.3, z), vec(1.4, 2.2, HALF * 2), 'express');
  for (const k of [1, -1]) b.block(vec(beam, 0, z + k * (HALF - 0.6)), vec(1.2, 4.3, 1.2), 'express');
  // Low enough to be carried over it, high enough to run under. Whoever comes flying over the beam is stopped by this, and sees through it.
  b.wallrun(vec(near, 0, z + s * 4.2), vec(end, 0, z + s * 4.2), 10, 'express');
  b.way(vec(132, 0, z), 'jump');
  b.way(vec(160, 0, z), 'jump');
  b.block(vec(pipe, 1.25, z), vec(1.7, 1.7, HALF * 2), 'express');
  b.way(vec(pipe + 4, 0, z), 'under', false);
  b.way(vec(190, 0, z), 'jump');
  // Side by side on the straight line, so that running through picks up both.
  for (const k of [1, -1]) b.health(vec(196, 0, z + k * 1.2), 30);
  for (const k of [1, -1]) b.block(vec(gate, 0, z + k * 3.75), vec(3, 8, 1.5), 'express');
  b.block(vec(gate + 3, 0, z), vec(2, 8, HALF * 2), 'express');
  doors(b, EAST, [[gate + 1.5, z]]);
  return b.way(vec(gate - 4, 0, z), 'run');
}
