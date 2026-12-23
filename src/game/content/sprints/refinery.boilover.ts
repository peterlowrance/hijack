// The Boil-Over: up and round a cracking tower while acid rises inside and outside of it, then straight at its head just
// as the Distiller knocks that off, and down the side of it. Heights count from the foot of the tower, and `s` mirrors all of it.
//
// How to write another one:
//  1. Copy this file to content/sprints/<place>.<name>.ts. A sprint is a list of legs; give each leg one move and one clear view of
//     what comes next. Corners are where people look round, so nothing happens on them.
//  2. `b.way(...)` after every leg, in order. It returns its index, and that is what sets everything off: `on: corner`. Firm ones are where
//     a fall takes you back to, so they need floor and room; pass `false` in the air, on a wall or on a slope.
//  3. What a pilot can do: jump 1.9 m up or 8 m across, with the second jump 3.6 m or 14 m, run 21 m along a wall, hook 30 m far.
//     Stay well inside that: 1.5 m up, 5 m across. Build floors in short sections, each with a look from `FALLS` in sprint/chase.ts.
//  4. What drives them on: `b.chase`. What travels: `b.ride`. What hits the floor: `b.strikes`. The boss: `b.cameo`, once per scene.
//     Big things that move once: `b.piece`, or `topples` and `tips` in sprint/build.ts. All of them wait for a way point, never for a clock.
//  5. Leave a second and a half between setting a thing off and the player being there, and put it where they are looking already: the
//     biggest moment straight ahead at the end of a straight, never round a corner. Put a sign on every corner, or they face a wall there.
//  6. Different every run: a mirrored side, a few crews of soldiers, one or two parts that swap. Never different rules.
//  7. Its look: a folder in render/sprint/, a line in `SETS` there. Without one it runs, bare. Two lines each for the crew in voice/lines.ts.
//  8. `npx vitest run tests/sprint` checks every version of it. `?scenario=sprint&sprint=<id>&bot=expert` plays it: film that and look.
import { sprint } from '../../core/define';
import type { SprintBuilder } from '../../core/types';
import { vec, type Vec } from '../../core/vec';
import type { EnemyId } from '../../core/vocab';
import { doors, EAST, slope } from '../../director/build';
import { topples } from '../../sprint/build';

/** For whoever draws it: where the foot of the tower is, the floor of the pit and its rim, the main tank, and what the Distiller stands on at the top. Heights from the foot. */
export const TOWER = { foot: -18, floor: -7, rim: 21.5, tank: { x: -28, z: -28, r: 9, high: 19 }, perch: { x: 8, y: 40, z: -14.5 },
  /** Where the upper pipes burst: along the way, the height of the floor there, and how far to either side of its middle. */
  joints: { at: [[16.5, 30.6], [12, 31.5], [8, 32.4], [-5, 34]], aside: 1.7, middle: 17.25 },
  /** The middle of the walkway furthest out, and where the ramp to the top begins. From one to the other and up it the head is dead ahead: room enough to see all of it fall. */
  out: -38, ramp: -24,
  /** The chimney straight ahead on the upper way (no wider than 7: the kit never finishes the leaves on a wider one that is this tall), and where the Distiller hangs on it until you come close. */
  chimney: { x: -59, z: 17.25, r: 3.5, high: 66 }, hangs: { x: -50.5, y: 40.5, z: 17.25 } } as const;
/** Where the foot of the tower is, half of what is inside the walkways, and half of what is inside its shell. */
const FOOT = TOWER.foot, IN = 11.5, SHELL = 11;
/** The walkways: their middle, their outer edge, how wide, and how thick. The upper one runs further out on two sides. */
const MID = 15.25, OUT = 19, WIDE = 7.5, THICK = 0.8;
const EAST_MID = 23.25, NORTH_MID = TOWER.joints.middle;
/** Heights of the places on the way. */
export const DECK = { corner: 4.5, wall: 9, door: 13.5, balcony: 25.5, top: 41, gate: 21.5 } as const;
/** The head of the tower, that comes down. */
export const HEAD = { tall: 45, wide: 7, drop: 17.5 } as const;
/** Seconds from just before the last ramp to the last blow, and from there until it lies there: a little before somebody quick gets to its foot. */
const FALLS = { wait: 0.8, seconds: 1.9 } as const;

export default sprint({
  biome: 'refinery', name: 'The Boil-Over', goal: 'Outrun the acid', size: vec(206, 90, 96),
  build(b, rng) {
    const s = rng.next() < 0.5 ? 1 : -1, at: Place = (x, y, z) => vec(x, y + FOOT, s * z);
    b.spawn('pilot', at(-66, 0, 0));
    b.way(at(-66, 0, 0), 'run');
    const cracks = causeway(b, at);
    const wall = lower(b, at, rng.next() < 0.5);
    const shaft = middle(b, at);
    const { pipes, corner, turn } = upper(b, at, rng.next() < 0.5);
    const { goes, lands } = head(b, at);
    gate(b, at);
    shell(b, at);
    b.chase({ way: 'below', on: cracks, wait: 0.85, from: -6.4 + FOOT, to: 17 + FOOT, speed: 1.1, half: 9, shout: 'The acid is rising!', advice: 'Climb. It is right below you' });
    b.cameo({
      on: 0, wait: 0, rises: 0, from: at(-31, -13, -13), to: at(-31, -6, -13), yaw: 0, past: cracks + 2, advice: null,
      does: { k: 'works', at: at(-28, 2, -22), blows: [{ on: 0, wait: 1.5 }, { on: cracks, wait: 0.8 }] },
    });
    // It climbs the chimney ahead for as long as you run towards that, and drops into the acid when you are nearly there: next it comes up beside the head.
    const { hangs, chimney } = TOWER;
    b.cameo({
      on: pipes, wait: 0, rises: 3.2, quiet: true, from: at(hangs.x, -13, hangs.z), to: at(hangs.x, hangs.y, hangs.z), yaw: EAST, past: corner, advice: null,
      does: { k: 'works', at: at(chimney.x, hangs.y, chimney.z), blows: [{ on: pipes, wait: 1.5 }, { on: pipes, wait: 2.4 }, { on: pipes, wait: 3.3 }] },
    });
    b.cameo({
      on: turn, wait: 0.1, rises: 1.1, from: at(8, -13, -17), to: at(TOWER.perch.x, TOWER.perch.y, TOWER.perch.z), yaw: 0, past: lands, advice: 'It is knocking the tower over. Slide down it',
      does: { k: 'works', at: at(8, DECK.top + 2, 0), blows: [{ on: turn, wait: 1.6 }, { on: goes, wait: FALLS.wait }] },
    });

    // Few enough to run past, and none where they could shoot somebody off a wall or a line.
    const crews: readonly Partial<Record<EnemyId, Vec[]>>[] = [
      { grunt: [at(-24, 0, -3), at(-23, 0, 3), at(-17, DECK.door, -1), at(28, DECK.balcony, -4), at(88, DECK.gate, 5), at(88, DECK.gate, -5)], shield: [at(-14, 35.5, 18)], climber: [at(-7, DECK.door, -17), at(-39, 35.5, 9), at(-37, 35.5, 7)] },
      { grunt: [at(-24, 0, 0), at(-15, 35.5, 17), at(28, DECK.balcony, -4), at(27, DECK.balcony, -1), at(86, DECK.gate, 6)], shield: [at(88, DECK.gate, 0)], climber: [at(-15, 0, -4), at(-13, 0, -4), at(-17, DECK.door, -3), at(-14, DECK.door, -1)] },
      { grunt: [at(-22, 0, 3), at(-17, DECK.corner, 17), at(-17, DECK.door, 0), at(-16, 35.5, 19), at(-13, 35.5, 19), at(88, DECK.gate, -6)], shield: [at(-23, 0, 0)], climber: [at(84, DECK.gate, 4), at(84, DECK.gate, -4), at(86, DECK.gate, 2)] },
    ];
    for (const [id, places] of Object.entries(rng.pick(crews)) as [EnemyId, Vec[]][]) for (const p of places) b.guard(id, p);
  },
});

type Place = (x: number, y: number, z: number) => Vec;

/** A flat stretch of walkway between two corners seen from above, in sections of about six metres along its longer side. */
function walk(b: SprintBuilder, at: Place, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], y: number, look = 'walkway'): void {
  const long = Math.max(x1 - x0, z1 - z0), alongX = x1 - x0 === long, n = Math.max(1, Math.round(long / 6.5)), l = long / n;
  for (let i = 0; i < n; i++) {
    const x = alongX ? x0 + l * (i + 0.5) : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : z0 + l * (i + 0.5);
    b.block(at(x, y - THICK, z), vec(alongX ? l : x1 - x0, THICK, alongX ? z1 - z0 : l), look);
  }
}
/** Keeps people from running off an outer edge. Low enough to see and to jump over. */
function rail(b: SprintBuilder, at: Place, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], y: number): void {
  b.block(at((x0 + x1) / 2, y, (z0 + z1) / 2), vec(Math.max(0.24, x1 - x0), 1, Math.max(0.24, z1 - z0)), 'rail');
}

/** Straight at the tower with all of it in view. The Distiller breaks the main tank, and a piece of the way melts before your feet. */
function causeway(b: SprintBuilder, at: Place): number {
  const half = 4.5, gap = [-33.5, -28.5] as const;
  walk(b, at, [-71, gap[0]], [-half, half], 0);
  walk(b, at, [gap[1], -OUT], [-half, half], 0);
  for (const z of [-half + 0.2, half - 0.2]) { rail(b, at, [-71, gap[0]], [z, z], 0); rail(b, at, [gap[1], -OUT], [z, z], 0); }
  const cracks = b.way(at(-46, 0, 0), 'run');
  b.piece({ id: 'melts', look: 'melts', size: vec(gap[1] - gap[0], THICK, half * 2), from: { at: at(-31, -THICK, 0), yaw: 0, pitch: 0, roll: 0 }, to: { at: at(-31, -9, 0), yaw: 0, pitch: 0, roll: 0.5 }, on: cracks, wait: 0.1, seconds: 0.9, curve: 'fall', solid: 'before' });
  b.way(at(-36, 0, 0), 'run');
  b.way(at(-24.5, 0, 0), 'jump');
  return cracks;
}

/** Three sides of the tower and the way in: up slabs that are left of a walkway, along the wall, and under a burst main. */
function lower(b: SprintBuilder, at: Place, far: boolean): number {
  const { corner, wall, door } = DECK, FAR = 23.5;
  // West: round to the left and up.
  walk(b, at, [-OUT, -IN], [-6, 2], 0);
  rail(b, at, [-OUT, -IN], [-6, -6], 0);
  b.way(at(-MID, 0, 0.5), 'run');
  slope(b, at(-MID, 0, 2), at(-MID, corner, IN), WIDE, THICK);
  walk(b, at, [-OUT, -IN], [IN, OUT], corner);
  rail(b, at, [-OUT, -OUT], [IN, OUT], corner); rail(b, at, [-OUT, -IN], [OUT, OUT], corner);
  b.way(at(-MID, corner, MID), 'run');
  // North: two slabs left. Which half of the way they fill changes, the jumps do not.
  const z = far ? 1.2 : -1.2;
  for (const [x, y, side] of [[-5, 6, z], [4, 7.5, -z]] as const) { walk(b, at, [x - 2.7, x + 2.7], [MID + side - 2.6, MID + side + 2.6], y); b.way(at(x, y, MID + side), 'jump'); }
  walk(b, at, [IN - 2, OUT], [IN, OUT], wall);
  rail(b, at, [OUT, OUT], [IN, OUT], wall); rail(b, at, [IN - 2, OUT], [OUT, OUT], wall);
  const edge = b.way(at(15, wall, 15.5), 'jump');
  // East: nothing but the wall.
  b.wallrun(at(IN - 0.1, wall - 2, 11), at(IN - 0.1, wall - 2, -11.5), 9);
  // Its end is cut off at an angle: whoever jumps too close to the tower slides round on to it. Against a square end they would stop dead and fall.
  b.wallrun(at(11.52, wall - 2, 10.72), at(10.72, wall - 2, 11.52), 9);
  b.way(at(12.1, wall + 2, 2), 'wallrun', false);
  // Deep: whoever jumps off the wall late flies a long way.
  walk(b, at, [IN, OUT], [-FAR, -6.5], wall); walk(b, at, [IN - 3, IN], [-FAR, -OUT], wall);
  rail(b, at, [OUT, OUT], [-FAR, -6.5], wall); rail(b, at, [IN - 3, OUT], [-FAR, -FAR], wall);
  b.way(at(12.8, wall, -10.5), 'wallrun');
  b.way(at(14.6, wall, -16), 'run');
  // South: up, and under.
  slope(b, at(IN, wall, -(IN + FAR) / 2), at(2, door, -(IN + FAR) / 2), FAR - IN, THICK);
  walk(b, at, [-3, 2], [-FAR, -IN], door); walk(b, at, [-IN, -3], [-OUT, -IN], door);
  rail(b, at, [-3, 2], [-FAR, -FAR], door); rail(b, at, [-3, -3], [-FAR, -OUT], door); rail(b, at, [-IN, -3], [-OUT, -OUT], door);
  b.way(at(0.5, door, -MID), 'run');
  b.block(at(-5.5, door + 1.25, -MID), vec(1.9, 1.9, WIDE + 1), 'main');
  b.way(at(-10, door, -MID), 'under');
  walk(b, at, [-OUT, -IN], [-OUT, -IN], door);
  rail(b, at, [-OUT, -OUT], [-OUT, 4], door); rail(b, at, [-OUT, -IN], [-OUT, -OUT], door);
  b.way(at(-MID, door, -MID + 1), 'run');
  return edge;
}

/** In by the west door, up the middle on the line with the acid roaring below, and out into the light on the other side. */
function middle(b: SprintBuilder, at: Place): number {
  const { door, balcony } = DECK, lip = 3;
  walk(b, at, [-OUT, -IN], [-IN, 4], door);
  rail(b, at, [-OUT, -IN], [4, 4], door);
  b.way(at(-MID, door, -2), 'run');
  walk(b, at, [-IN, -5], [-8, 8], door);
  const shaft = b.way(at(-7.5, door, 0), 'run');
  // Solid all the way down: whoever hooks too low is still pulled up along it and climbs over the edge.
  b.block(at((lip + SHELL) / 2, -7, 0), vec(SHELL - lip, balcony + 7, 20), 'vessel');
  walk(b, at, [SHELL, IN], [-6, 4], balcony);
  walk(b, at, [IN, 31], [-6, 4], balcony);
  rail(b, at, [31, 31], [-6, 4], balcony); rail(b, at, [IN, 31], [-6, -6], balcony); rail(b, at, [27, 31], [4, 4], balcony);
  b.way(at(7, balcony, 0), 'grapple', true, at(lip - 0.1, balcony - 1, 0));
  return shaft;
}

/** High over the acid now: pipes burst one after another across the walkway, and there is a hole in it. */
function upper(b: SprintBuilder, at: Place, first: boolean): { pipes: number; corner: number; turn: number } {
  const { balcony } = DECK, { out, ramp } = TOWER, [z0, z1] = [13.5, 21], [low, high] = [30, 35.5], [x0, x1] = [EAST_MID - WIDE / 2, EAST_MID + WIDE / 2], [w0, w1] = [out - WIDE / 2, out + WIDE / 2];
  b.way(at(EAST_MID, balcony, 0), 'run');
  slope(b, at(EAST_MID, balcony, 4), at(EAST_MID, low, z0), WIDE, THICK);
  walk(b, at, [x0, x1], [z0, z1], low);
  rail(b, at, [x1, x1], [z0, z1], low); rail(b, at, [x0, x1], [z1, z1], low);
  const pipes = b.way(at(EAST_MID, low, NORTH_MID), 'run');
  slope(b, at(x0, low, NORTH_MID), at(5, 33, NORTH_MID), WIDE, THICK);
  b.way(at(8.5, 32.3, NORTH_MID), 'run', false);
  walk(b, at, [-1.5, 0.5], [z0, z1], 33.2);
  slope(b, at(-1.5, 33.2, NORTH_MID), at(-IN, high, NORTH_MID), WIDE, THICK);
  walk(b, at, [-21.5, -IN], [z0, z1], high);
  rail(b, at, [w0, w0], [-4.5, z1], high); rail(b, at, [-21.5, -IN], [z1, z1], high); rail(b, at, [-21.5, -IN], [z0, z0], high);
  const corner = b.way(at(-MID, high, NORTH_MID), 'jump');
  // Left, right, left: there is always half of the way free.
  const { joints } = TOWER, spots = joints.at.map(([x, y], i) => at(x, y, NORTH_MID + ((i % 2 === 0) === first ? 1 : -1) * joints.aside));
  b.strikes({ look: 'pipe', on: pipes - 1, until: corner, wait: 0.3, every: 0.45, warn: 1.1, radius: 1.9, hurts: 8, spots });
  // One more gap, a long way up. Then out and round, so that the ramp to the top runs straight at what stands on it.
  walk(b, at, [w0, -26.8], [z0, z1], high);
  rail(b, at, [w0, -26.8], [z1, z1], high); rail(b, at, [w1, -26.8], [z0, z0], high);
  b.way(at(-29.5, high, NORTH_MID), 'jump');
  b.way(at(out, high, NORTH_MID - 1), 'run');
  walk(b, at, [w0, w1], [-4.5, z0], high);
  walk(b, at, [w1, ramp], [-4.5, 4.5], high);
  rail(b, at, [w0, ramp], [-4.5, -4.5], high); rail(b, at, [w1, w1], [4.5, z0], high);
  return { pipes, corner, turn: b.way(at(out, high, 0), 'run') };
}

/** The top. The head of the tower stands right in front of you until the Distiller knocks it over: then it is the way down. */
function head(b: SprintBuilder, at: Place): { goes: number; lands: number } {
  const { top } = DECK, { tall, wide, drop } = HEAD;
  const goes = b.way(at(TOWER.ramp + 1, 35.8, 0), 'run', false);
  slope(b, at(TOWER.ramp, 35.5, 0), at(-SHELL, top, 0), 9, THICK);
  walk(b, at, [-SHELL, IN], [-SHELL, SHELL], top);
  const roof = b.way(at(-8, top, 0), 'run');
  // It goes once you are on dry land, when nobody is on it any more.
  const end = topples(b, { id: 'head', look: 'head', foot: at(IN - wide / 2, top, 0), edge: at(IN, top, 0), yaw: Math.PI / 2, tall, wide, thick: wide, drop, on: goes, wait: FALLS.wait, seconds: FALLS.seconds, until: roof + 2 });
  b.way(vec(end.x - 5, end.y + 2, 0), 'slide', false);
  return { goes, lands: b.way(at(66, DECK.gate, 0), 'jump') };
}

/** Dry land. */
function gate(b: SprintBuilder, at: Place): void {
  const y = DECK.gate, half = 9;
  walk(b, at, [59, 101], [-half, half], y);
  for (const k of [1, -1]) { rail(b, at, [59, 96], [k * half, k * half], y); b.health(at(82, y, k * 1.2), 30); b.block(at(97, y, k * 6), vec(4, 9, 6), 'brick'); }
  b.block(at(100, y, 0), vec(2, 9, 18), 'brick');
  b.way(at(80, y, 0), 'run');
  b.way(at(94, y, 0), 'run');
  doors(b, EAST, [[98.5, 0, y + FOOT]]);
}

/** The shell of the tower, hollow, with a door in two of its sides. */
function shell(b: SprintBuilder, at: Place): void {
  const { door, balcony, top } = DECK, low = -7, half = SHELL, t = 1;
  const wall = (x: number, z: number, w: number, d: number, from: number, to: number): void => b.block(at(x, from, z), vec(w, to - from, d), 'shell');
  for (const k of [1, -1]) wall(0, k * (half - t / 2), half * 2, t, low, top - THICK);
  for (const [k, sill, wide, high] of [[-1, door, 6, 5.5], [1, balcony, 10, 7]] as const) {
    const x = k * (half - t / 2), side = (half * 2 - wide) / 2;
    wall(x, 0, t, half * 2, low, sill - (k < 0 ? THICK : 2));
    for (const e of [1, -1]) wall(x, e * (wide / 2 + side / 2), t, side, sill - 2, sill + high);
    wall(x, 0, t, half * 2, sill + high, top - THICK);
  }
}
