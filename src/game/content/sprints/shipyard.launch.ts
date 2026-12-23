// The Launch: from the stern of a warship to its bow while it slides into the sea and the deck behind you goes
// down after it. Run between falling cranes, run along the wall over the open hold, then grapple past the boss.
// Everything lies along x, the bow at the far end. `side` flips each part by itself, so no two runs match.
import { sprint } from '../../core/define';
import type { Pose, SprintBuilder } from '../../core/types';
import { vec, type Vec } from '../../core/vec';
import type { EnemyId } from '../../core/vocab';
import { containers, doors, EAST, rail, slope } from '../../director/build';

/** Half the width of the deck, how thick it is, and how much of it falls at a time. */
const HALF = 11, THICK = 3, SECTION = 9;
const FACING_YOU = Math.PI / 2;

export default sprint({
  biome: 'shipyard', name: 'The Launch', goal: 'Get to the front of the ship', size: vec(304, 44, 64),
  build(b, rng) {
    const side = (): number => (rng.next() < 0.5 ? 1 : -1);
    b.spawn('pilot', vec(-146, 0, 0));
    b.way(vec(-146, 0, 0), 'run');
    const off = b.way(vec(-137, 0, 0), 'run');
    const first = stern(b, off, side()), wall = side();
    hold(b, wall);
    const top = bridge(b, side());
    const across = hole(b, top, side());
    bow(b, across, side());
    b.ride({ on: off, wait: 0, slide: { seconds: 6, metres: 90 }, cruise: 21, end: { metres: 460, last: { on: across, metres: 110, seconds: 4.3 } } });
    b.chase({ way: 'along', on: first, wait: 0, from: -156, to: 40, speed: 9, half: HALF, shout: 'The deck is falling!', advice: 'Keep running. It is right behind you' });

    // A few at a time all the way: some where you land after the wall, some on the bridge, some at the gate.
    const crews: readonly Partial<Record<EnemyId, Vec[]>>[] = [
      { grunt: [vec(-110, 0, -3), vec(-108, 0, 4), vec(-31, 0, -wall * 8), vec(-30, 0, -wall * 4), vec(3, 6, 7), vec(3, 6, -7)], shield: [vec(114, 0, 0)], climber: [vec(90, 0, -4), vec(92, 0, 4), vec(94, 0, 0)] },
      { grunt: [vec(-108, 0, 0), vec(-32, 0, -wall * 8), vec(-30, 0, -wall * 5), vec(-30, 0, 0), vec(118, 0, -4), vec(118, 0, 4)], shield: [vec(-90, 0, 0), vec(3, 6, 0)] },
      { grunt: [vec(-106, 0, 5), vec(-31, 0, -wall * 6), vec(3, 6, 6), vec(3, 6, -6), vec(114, 0, 4), vec(114, 0, -4)], climber: [vec(-94, 0, -4), vec(-94, 0, 4), vec(-92, 0, 0)] },
    ];
    for (const [id, places] of Object.entries(rng.pick(crews)) as [EnemyId, Vec[]][]) for (const at of places) b.guard(id, at);
  },
});

/** A stretch of deck in short sections, with a railing along both edges. */
function deck(b: SprintBuilder, from: number, to: number, half = HALF): void {
  const n = Math.round((to - from) / SECTION), long = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const x = from + long * i;
    b.floor(vec(x + long / 2), vec(long, THICK, half * 2));
    for (const s of [1, -1]) rail(b, vec(x, 0, s * (half - 0.3)), vec(x + long, 0, s * (half - 0.3)), [], 'rail');
  }
}

/** Fills what is left under a slope, or people would run in there and be stuck. */
function underpin(b: SprintBuilder, low: number, high: Vec, width: number): void {
  const run = high.x - low, steps = 4;
  for (let i = 1; i <= steps; i++) {
    const tall = (high.y * i) / (steps + 1) - 0.3, from = low + (run * (tall + 1.1)) / high.y;
    b.block(vec((from + high.x) / 2, 0, high.z), vec(Math.abs(high.x - from), tall, width - 0.4), 'footing');
  }
}

/** Stands at the edge on one side and falls straight across the deck. Leaves six metres free at its far end. */
function falls(b: SprintBuilder, o: { id: string; look: string; x: number; y?: number; side: number; on: number; wait: number; tall?: number; thick?: number }): void {
  const { id, look, x, y = 0, side, on, wait, tall = 14.5, thick = 1.7 } = o;
  const up: Pose = { at: vec(x, y, side * 9.5), yaw: 0, pitch: 0, roll: 0 };
  b.piece({ id, look, size: vec(thick, tall, thick), from: up, to: { ...up, at: vec(x, y + thick / 2, side * 9.5), pitch: (-side * Math.PI) / 2 }, on, wait, seconds: 1.5, curve: 'fall', solid: 'both' });
}

/** Two cranes come down in turn, one from each side: a bend left, a bend right, and a small gap to jump. */
function stern(b: SprintBuilder, off: number, s: number): number {
  deck(b, -152, -84);
  rail(b, vec(-151.7, 0, -HALF), vec(-151.7, 0, HALF), [], 'barrier');
  falls(b, { id: 'crane.1', look: 'crane', x: -120, side: s, on: off, wait: 0.1 });
  const first = b.way(vec(-120, 0, -s * 7.5), 'run');
  falls(b, { id: 'crane.2', look: 'crane', x: -98, side: -s, on: first, wait: 0.6 });
  b.way(vec(-98, 0, s * 7.5), 'run');
  b.way(vec(-88), 'run');
  containers(b, [[-134, s * 7.5, 2], [-104, -s * 8, 1]]);
  b.prop('chain', vec(-146, 0, 7), 0.4);
  return first;
}

/** The hold stands open. The way over it is the wall beside it; a ledge further down is slower and has health on it. */
function hold(b: SprintBuilder, s: number): void {
  const { edge, far } = { edge: -62, far: -40 };
  deck(b, -79, edge);
  b.way(vec(-74), 'jump');
  b.block(vec(-52, 0, s * 7), vec(36, 9, 8), 'deckhouse');
  b.wallrun(vec(-69, -2, s * 2.6), vec(-34, -2, s * 2.6), 9, 'runway');
  b.way(vec(-65, 0, s * 1.2), 'run');
  b.way(vec(-50, 2, s * 1.8), 'wallrun', false);
  b.floor(vec((edge + far) / 2, -3, -s * 8.5), vec(far - edge, 1, 5));
  b.health(vec(-51, -3, -s * 8.5), 30);
  b.way(vec(-34), 'wallrun');
}

/** Up a ramp on to the bridge, and down the long slope behind it with the whole bow in view. */
function bridge(b: SprintBuilder, s: number): number {
  // Wide, and always in the middle: whoever runs straight on runs up it.
  const z = s * 2, width = 14;
  deck(b, -40, 50);
  b.block(vec(-3), vec(18, 6, HALF * 2), 'bulkhead');
  b.way(vec(-29, 0, z), 'run');
  slope(b, vec(-28, 0, z), vec(-12, 6, z), width, 1);
  underpin(b, -28, vec(-12, 6, z), width);
  const up = b.way(vec(-8, 6, z), 'run');
  falls(b, { id: 'funnel', look: 'funnel', x: -5, y: 6, side: -s, on: up, wait: 0.4, tall: 11, thick: 2.4 });
  const top = b.way(vec(3, 6, 0), 'run');
  slope(b, vec(28), vec(6, 6, 0), width, 1);
  underpin(b, 28, vec(6, 6, 0), width);
  b.way(vec(31), 'slide');
  return top;
}

/** It bursts up through the deck, takes the deck with it, and stands there on one side. The way past it is on the other. */
function hole(b: SprintBuilder, top: number, s: number): number {
  const from = 50, to = 69, mid = (from + to) / 2, wait = 0.4, free = -s * 4.5;
  b.way(vec(45), 'run');
  b.cameo({ on: top, wait, rises: 0.8, from: vec(mid + 1, -14, s * 5), to: vec(mid + 1, -2.5, s * 5), yaw: FACING_YOU, past: top + 3, advice: 'Grapple past it', does: { k: 'blocks', edge: from, reach: 9 } });
  const long = (to - from) / 2, wide = (HALF * 2) / 3;
  for (const i of [0, 1]) for (const k of [-1, 0, 1]) {
    const x = from + long * (i + 0.5), out = k || (i ? 1 : -1);
    b.piece({
      id: `plate.${i}${k + 1}`, look: 'plate', size: vec(long, 0.8, wide), on: top, wait, seconds: 1.7 + i * 0.3, curve: 'burst', solid: 'before',
      from: { at: vec(x, -0.8, k * wide), yaw: 0, pitch: 0, roll: 0 },
      to: { at: vec(x + (i ? 9 : -5), -16, out * (22 + i * 6)), yaw: out * 1.2, pitch: out * 4, roll: (i ? 1 : -1) * 3 },
    });
  }
  // A crossbeam as wide as the ship, too big to miss. Low enough to be carried over it, high enough to run under.
  b.block(vec(74, 4, 0), vec(1.8, 3.2, HALF * 2), 'bulkhead');
  for (const k of [1, -1]) b.block(vec(74, 0, k * (HALF - 1)), vec(1.8, 4, 2), 'pillar');
  return b.way(vec(77, 0, free), 'grapple', true, vec(73.1, 6, free));
}

/** One last mast, something to patch yourself up with, and then nothing between you and the gate. */
function bow(b: SprintBuilder, across: number, s: number): void {
  deck(b, 69, 124);
  deck(b, 124, 152, 8);
  falls(b, { id: 'mast', look: 'mast', x: 101, side: s, on: across, wait: 0.5, thick: 1.4 });
  b.way(vec(101, 0, -s * 7.5), 'run');
  b.way(vec(122), 'run');
  containers(b, [[84, s * 8, 2], [110, s * 8, 1]]);
  // Side by side on the straight line, so that running through picks up both: nobody meets the boss half dead.
  for (const k of [1, -1]) b.health(vec(135, 0, k * 1.2), 30);
  for (const k of [1, -1]) b.block(vec(147, 0, k * 6), vec(4, 9, 4), 'icewall');
  b.block(vec(151, 0, 0), vec(2, 9, 16), 'icewall');
  b.way(vec(145), 'run');
  doors(b, EAST, [[149.5, 0]]);
}
