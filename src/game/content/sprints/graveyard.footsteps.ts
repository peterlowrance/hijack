// Footsteps: across a battlefield after the Colossus. It walks along the horizon, closer with every leg, and its shells come after you,
// close behind whoever runs and right on whoever stops: over the trenches, through a dead titan from its jaws to its hips, up a gun, along a hull. Then its foot comes down on the road.
// Everything lies along x. `s` mirrors all of it: which side the Colossus comes from. The wall is always on the other one, so nothing ever hides it.
import { sprint } from '../../core/define';
import type { SprintBuilder } from '../../core/types';
import { vec, type Vec } from '../../core/vec';
import type { EnemyId } from '../../core/vocab';
import { doors, EAST, slope } from '../../director/build';
import { tips } from '../../sprint/build';

/** Half the width of the open ground, and of the road at its end. */
const HALF = 17, ROAD = 11.5;
/** For whoever draws it: where the ground is open and how deep, along x. */
export const FIELD = {
  half: HALF, start: -192, trenches: [[-151, -145], [-133, -126.5]], deep: 1.8, out: 4,
  ravines: [[-76, -45], [-29, 27], [40, 59]],
  /** The skull: from its teeth to its neck, half its width, half of the way through it, its roof and its crown. */
  skull: { x: [-108, -94], half: 6.5, gap: 3.4, roof: 5.5, high: 12 },
  wide: 5.4,
  /** The high ground: its height, the island the gun stands on, and the two banks. */
  high: 9, turret: [-9, -1], banks: [[27, 40], [59, 74]], bank: 8,
} as const;
/** The place where the foot comes down: the edge that breaks, how wide that is, how deep, where the foot is, how low its sole hangs, and the end of the valley behind it. */
export const STAMPED = { edge: 112, ends: 134, wide: 9, deep: 4, foot: 128.5, sole: 1.4, long: 5, gate: 162 } as const;
/** What is left of the back: from, to, the height of its upper side, and how far it lies to one side. Too far apart to run across. One of them is there. */
const BACKS = [
  [[-83, -73, 3, 0], [-66.5, -57.5, 3.8, 0], [-51, -43, 4.2, 0]],
  [[-83, -73.5, 3, 0], [-67, -58, 4.2, 2.4], [-51.5, -43, 3.4, 0]],
  [[-83, -74, 3, 0], [-68, -62, 3.6, -2], [-56, -43, 4.4, 1]],
] as const;
/** Seconds from the far bank until it stands, and how long it falls. */
export const COMES_DOWN = { after: 3.5, falls: 0.85 } as const;

/** The beam to grapple, from the bank up: its lower side, how tall it is, and the middle of the ring on it. */
export const GIRDER = { low: 4.9, tall: 1.7, ring: 5.9 } as const;

export default sprint({
  biome: 'graveyard', name: 'Footsteps', goal: 'Catch the Colossus', size: vec(388, 90, 116),
  build(b, rng) {
    const s = rng.next() < 0.5 ? 1 : -1, at: Place = (x, y, z) => vec(x, y, s * z);
    b.spawn('pilot', at(-184, 4, 0));
    b.way(at(-184, 4, 0), 'run');
    const off = trenches(b, at);
    skeleton(b, at, rng.pick(BACKS));
    gun(b, at);
    const far = heights(b, at, rng.next() < 0.5 ? 1 : -1);
    const under = road(b, at, far);
    const shell = { look: 'shell', warn: 1.15, radius: 3, hurts: 8 };
    b.strikes({ ...shell, on: off, until: far, wait: 0.2, every: 0.75, spots: { ahead: [13, 24], aside: 10 } });
    // None until the foot is down, and fewer after that: it is what everybody should look at. They still find whoever stands about in front of it.
    b.strikes({ ...shell, on: far, until: under, wait: COMES_DOWN.after, every: 1.5, spots: { ahead: [14, 22], aside: 10 } });
    b.chase({ way: 'along', holds: true, on: off + 1, wait: 0, from: -196, to: STAMPED.edge - 4, speed: 8.6, half: HALF - 5, shout: 'It is shooting at you!', advice: 'Keep running. The shells are right behind you' });

    // A few at a time, dug in where they would be, and none where they could shoot somebody off the wall or the line.
    const y = FIELD.high, low = -STAMPED.deep;
    const crews: readonly Partial<Record<EnemyId, Vec[]>>[] = [
      { grunt: [at(-149, -1.8, 5), at(-148, -1.8, -4), at(-116, 0, 5), at(-37, 0, -7), at(36, y, 5), at(148, low, -5)], shield: [at(-117, 0, -4), at(149, low, 1)] },
      { grunt: [at(-131, -1.8, -5), at(-130, -1.8, 4), at(-116, 0, 0), at(36, y, 5), at(37, y, -5), at(149, low, 5)], shield: [at(149, low, -2)] },
      { grunt: [at(-149, -1.8, 0), at(-37, 0, 7), at(-36, 0, -7), at(37, y, -5), at(149, low, -5)], shield: [at(-37, 0, 4)], climber: [at(-117, 0, -4), at(-117, 0, 4), at(-115, 0, 0)] },
    ];
    for (const [id, places] of Object.entries(rng.pick(crews)) as [EnemyId, Vec[]][]) for (const p of places) b.guard(id, p);
  },
});

type Place = (x: number, y: number, z: number) => Vec;

/** Open sand, and what nobody sees that keeps people on it. Half as wide as `half`. */
function sand(b: SprintBuilder, at: Place, x0: number, x1: number, y = 0, half = HALF): void {
  b.floor(at((x0 + x1) / 2, y, 0), vec(x1 - x0, 2, half * 2));
}
function edges(b: SprintBuilder, at: Place, x0: number, x1: number, half = HALF): void {
  for (const k of [1, -1]) b.block(at((x0 + x1) / 2, -4, k * (half + 0.5)), vec(x1 - x0, 20, 1), 'edge');
}
/** Solid under a slope of sand from its foot to its top, or people would run in there and be stuck. */
function filled(b: SprintBuilder, foot: number, top: Vec, width: number): void {
  const run = foot - top.x;
  slope(b, vec(foot, 0, top.z), top, width, 1);
  for (let tall = 0.7; tall < top.y - 1.1; tall++) {
    const from = foot - (run * (tall + 1.1)) / top.y;
    b.block(vec((from + top.x) / 2, 0, top.z), vec(Math.abs(from - top.x), tall, width - 0.4), 'footing');
  }
}

/** From the crest of a dune with all of it in view, down into the fire and over two trenches. */
function trenches(b: SprintBuilder, at: Place): number {
  const [[a0, a1], [b0, b1]] = FIELD.trenches, top = 4;
  b.block(at(-184, 0, 0), vec(16, top, HALF * 2), 'crest');
  b.block(at(-192.5, 0, 0), vec(1, 16, HALF * 2), 'edge');
  filled(b, -160, vec(-176, top, 0), HALF * 2);
  edges(b, at, -192, FIELD.ravines[0][0]);
  sand(b, at, -176, a0); sand(b, at, a1, b0); sand(b, at, b1, FIELD.ravines[0][0]);
  for (const [x0, x1] of FIELD.trenches) {
    sand(b, at, x0 - 0.5, x1 + 0.5, -FIELD.deep);
    // Whoever does not jump runs down into it and up on the other side.
    slope(b, at(x1 - FIELD.out, -FIELD.deep, 0), at(x1, 0, 0), HALF * 2, 1);
  }
  const off = b.way(at(-172, 3, 0), 'run', false);
  b.way(at(-156, 0, 0), 'run');
  b.way(at(-139, 0, 0), 'jump');
  b.way(at(-120, 0, 0), 'jump');
  return off;
}

/** In between its teeth, up its throat, and along its back over the first ravine, from bone to bone. */
function skeleton(b: SprintBuilder, at: Place, spine: (typeof BACKS)[number]): void {
  const { skull: { x: [x0, x1], half, gap, roof, high }, wide } = FIELD, mid = (x0 + x1) / 2, long = x1 - x0;
  b.block(at(mid, roof, 0), vec(long, high - roof, gap * 2), 'skull');
  for (const k of [1, -1]) {
    b.block(at(mid, 0, k * (gap + half) / 2), vec(long, high, half - gap), 'jaw');
    // Buried to its ears: the only way on is through it.
    b.block(at(mid + 1.5, 0, k * (half + HALF) / 2), vec(8, 6, HALF - half), 'drift');
  }
  b.way(at(x0 - 3, 0, 0), 'run');
  slope(b, at(-93.5, 0, 0), at(spine[0][0], spine[0][2], 0), wide, 0.8);
  b.block(at(-85.5, 0, 0), vec(5, 1.2, wide - 0.4), 'footing');
  spine.forEach(([from, to, y, z], i) => {
    b.block(at((from + to) / 2, y - 2.4, z), vec(to - from, 2.4, wide), 'spine');
    // Near its end where you land: whoever falls has all of it to run up on.
    b.way(at(from + (i ? 2.4 : 4), y, z), i ? 'jump' : 'run');
  });
  sand(b, at, FIELD.ravines[0][1], FIELD.ravines[1][0]);
  edges(b, at, FIELD.ravines[0][1], FIELD.ravines[1][0]);
}

/** Up the barrel of a siege gun that hangs out over the canyon, and from there along the hull of a ship half in the rock. */
function gun(b: SprintBuilder, at: Place): void {
  const { high: y, turret: [t0, t1], banks: [[bank]] } = FIELD, foot = -34;
  b.way(at(foot - 3, 0, 0), 'run');
  slope(b, at(foot, 0, 0), at(t0, y, 0), 3.4, 0.7);
  b.block(at((t0 + t1) / 2, -20, -1), vec(t1 - t0, 20 + y, 8), 'turret');
  b.way(at(t0 + 3, y, -0.5), 'run');
  // Beside the way from a few metres before the edge, and long enough for a whole run along it.
  b.block(at(12, -8, 7.2), vec(43, 23.5, 8), 'hull');
  b.wallrun(at(t1 - 7, y - 2, 2.8), at(bank + 7, y - 2, 2.8), 9);
  b.way(at(t1 + 14, y + 2, 1.9), 'wallrun', false);
}

/** Two banks high over the plain, and nothing between them but a hand that still holds on to something. */
function heights(b: SprintBuilder, at: Place, k: number): number {
  const { high: y, banks: [[a0, a1], [b0, b1]], bank } = FIELD, free = k * 2.5, beam = b0 + 5;
  for (const [x0, x1] of [[a0, a1], [b0, b1]]) b.block(at((x0 + x1) / 2, -20, 0), vec(x1 - x0, 20 + y, bank * 2), 'bank');
  b.way(at(a1 - 5, y, 0), 'wallrun');
  b.health(at(a0 + 8, y, -4), 30);
  // High enough to run under, and its top always within reach of whoever hangs at the ring: up they go, and there is the foot.
  b.block(at(beam, y + GIRDER.low, 0), vec(1.8, GIRDER.tall, bank * 2 - 1), 'girder');
  for (const e of [1, -1]) b.block(at(beam, y, e * (bank - 1.5)), vec(1.8, GIRDER.low, 2), 'grip');
  const far = b.way(at(beam + 3, y, free), 'grapple', true, at(beam - 0.9, y + GIRDER.ring, free));
  b.way(at(b1 - 2, y, 0), 'run');
  filled(b, 100, vec(b1, y, 0), bank * 2 + 4);
  return far;
}

/** Down on to the road, and there it is. The road breaks under its weight, and the only way on goes through beneath its sole. */
function road(b: SprintBuilder, at: Place, far: number): number {
  const { edge, ends, wide, deep, foot, sole, long, gate } = STAMPED, { after, falls } = COMES_DOWN, low = -deep;
  sand(b, at, FIELD.ravines[2][1], edge);
  // From the foot of the bank on, or whoever jumps off its side ends up beside the road.
  edges(b, at, FIELD.ravines[2][1], ends, ROAD);
  b.way(at(102, 0, 0), 'slide');
  // In the middle of the pit, so that there is time to read what to press.
  b.way(at(edge + 9, -2.5, 0), 'under', false);
  // Ground that stays, on both sides of what goes.
  for (const k of [1, -1]) b.block(at((edge + ends + 1) / 2, low, k * (wide / 2 + ROAD) / 2), vec(ends + 1 - edge, deep, ROAD - wide / 2), 'side');
  b.block(at(edge - 1, low - 1, 0), vec(2, deep - 1, wide), 'side');
  b.floor(at((edge + gate + 4) / 2, low - 0.8, 0), vec(gate + 4 - edge, 1, 24));
  const end = tips(b, { id: 'slab.0', look: 'slab', edge: at(edge, 0, 0), yaw: EAST, long: 13, wide, thick: 0.8, drop: deep, on: far, wait: after });
  for (const i of [1, 2]) {
    const from = { at: at(end.x + 1 + 5 * (i - 0.5), -0.8, 0), yaw: 0, pitch: 0, roll: 0 };
    b.piece({ id: `slab.${i}`, look: 'slab', size: vec(5, 0.8, wide), from, to: { ...from, at: at(from.at.x - 1, low - 0.8, 0) }, on: far, wait: after, seconds: 0.75, curve: 'tip', solid: 'both' });
  }
  // Nothing is hollow under it until it is about to go.
  const fill = { at: at((edge + ends) / 2, low - 0.8, 0), yaw: 0, pitch: 0, roll: 0 };
  b.piece({ id: 'fill', look: 'fill', size: vec(ends - edge, deep, wide), from: fill, to: { ...fill, at: at(fill.at.x, low - 9, 0) }, on: far, wait: 0, seconds: after, curve: 'fall', solid: 'before' });
  const down = { at: at(foot, low + sole, 0), yaw: 0, pitch: 0, roll: 0 };
  b.piece({ id: 'foot', look: 'foot', size: vec(long, 13, ROAD * 2 - 1), from: { ...down, at: at(foot, 46, 0) }, to: down, on: far, wait: after - falls, seconds: falls, curve: 'fall', solid: 'after' });
  // On both sides of the pit slabs shoot up out of the ground. They lead to the one way through.
  for (const k of [1, -1]) {
    const up = { at: at(edge + 4.3, -1, k * 8.1), yaw: (k * at(0, 0, 1).z * Math.PI) / 4, pitch: 0, roll: 0 };
    b.piece({ id: `heap.${k}`, look: 'heap', size: vec(9.6, 4.6, 1), from: { ...up, at: at(edge + 4.3, -5.8, k * 8.1) }, to: up, on: far, wait: after, seconds: 0.3, curve: 'slide', solid: 'after' });
  }
  const under = b.way(at(foot + 9.5, low, 0), 'under');
  b.cameo({ on: far, wait: 0, rises: after, from: at(foot + 24, low, -40), to: at(foot + 24, low, -40), yaw: 0, past: under, advice: 'Slide under its foot', does: { k: 'steps', at: at(foot, 0, 0), radius: 8 } });
  // The valley of the last arena.
  b.floor(at((ends + gate + 4) / 2, low, 0), vec(gate + 4 - ends, 0.8, 18));
  for (const k of [1, -1]) {
    b.block(at((ends + gate + 5) / 2, low, k * 13), vec(gate + 5 - ends - 1, 6.4, 8), 'cliff');
    b.health(at(144, low, k * 1.2), 30);
    b.block(at(gate - 2, low, k * 6), vec(4, 9, 6), 'cliff');
  }
  b.block(at(gate + 2, low, 0), vec(2, 9, 18), 'cliff');
  b.way(at(gate - 6, low, 0), 'run');
  doors(b, EAST, [[gate - 0.5 + 1, 0, low]]);
  return under;
}
