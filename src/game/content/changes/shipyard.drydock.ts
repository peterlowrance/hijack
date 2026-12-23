// The dock gates burst and the sea comes in, waist deep. A berg ploughs in with it, and the ice that lay on the
// floor floats up in sheets: dry stepping stones from end to end, and a stair up the berg to the high road.
import { change } from '../../core/define';
import { vec, type Vec } from '../../core/vec';

/** The water, and the top of the ice in it: a hop for a pilot, one step for a titan. */
const WATER = 0.75, ICE = 1.1;
/** One wave runs from the gate to the exits in this many seconds, and a sheet takes this long to come up behind it. */
const RUNS = 2.3, RISES = 1.7;
const FLAT = { yaw: 0, pitch: 0, roll: 0 };

/** Sheets of ice: middle x and z, how long and how deep. Never more than a jump from one to the next, whatever else has been shot to pieces. */
const SHEETS: readonly (readonly [number, number, number, number])[] = [
  // The lane, along the four walls and across from one to the next
  [-45, 2.5, 13, 10], [-42, -11.5, 10, 7], [-26, -13.5, 10, 6], [-27, 8, 12, 8], [-11.5, -9, 12, 9], [-7.5, 10, 11, 8], [4, -2, 9, 9], [8, -13, 9, 6],
  [8, 12.5, 10, 7], [19.5, 3.5, 12, 9], [24, 13.5, 9, 6], [22, -10.5, 10, 7], [35, 2, 10, 9], [34.5, -9.5, 6, 6], [36, 13, 8, 6], [51, 4, 7, 22], [52, -17, 7, 7],
  // Round the ship on the south side
  [-46, 19.5, 7, 5], [-34, 23, 9, 7], [-21, 22, 8, 8], [-51, 31.5, 9, 9], [-34, 36, 11, 5], [-18, 35, 12, 5], [-2, 31.3, 13, 4], [11.5, 36, 8, 5], [25.5, 35, 10, 5], [41, 36, 9, 6], [51, 31, 8, 9],
  // Round the one on the north side
  [-50.5, -29.5, 9, 9], [-37, -34, 11, 6], [-19, -32, 16, 4], [0, -37, 11, 6], [16, -34, 12, 6], [33.5, -29.5, 13, 9], [50, -30, 10, 9],
];

export default change({
  name: 'Burst Gates', shout: 'The dock is flooding!', advice: 'Stay up: jump from ice to ice', warn: 3,
  build(b, rng) {
    // The gate itself: whoever has just come in stands right in front of it, looking the other way.
    b.look(vec(-60, 5, 0));
    b.way(vec(-45, ICE, 2.5), 'Onto the ice'); b.way(vec(19.5, ICE, 3.5), 'Onto the ice'); b.way(vec(-18, ICE, 35), 'Onto the ice'); b.way(vec(0, ICE, -37), 'Onto the ice');
    b.liquid({ look: 'water', from: -0.4, to: WATER, wait: 0.4, seconds: 2.8 });

    // Both halves of the gate fall flat into the dock.
    for (const z of [-13, 13]) b.piece({
      id: `gate.${z < 0 ? 'north' : 'south'}`, look: 'bulkhead', size: vec(9, 7.5, ICE), wait: 0, seconds: 1, curve: 'fall', solid: 'both',
      from: { ...FLAT, at: vec(-57.3, 0, z), yaw: Math.PI / 2 }, to: { at: vec(-57.3, ICE / 2, z), yaw: Math.PI / 2, pitch: Math.PI / 2, roll: 0 },
    });

    const ice = (id: string, at: Vec, size: Vec, from: Vec, wait: number, seconds: number): void =>
      b.piece({ id, look: 'ice', size, from: { ...FLAT, at: from }, to: { ...FLAT, at }, wait, seconds, curve: 'slide', solid: 'after' });
    // They come loose one after another, as the flood reaches them.
    SHEETS.forEach(([x, z, w, d], i) => ice(`sheet.${i}`, vec(x, 0, z), vec(w, ICE, d), vec(x, -1.25, z), 0.5 + (RUNS * (x + 58)) / 116, RISES));

    // The berg's peak is next to the high road, or next to the wall you can run along the top of, all the way to the bridge.
    const peak = rng.next() < 0.5 ? -7.4 : 1.4, berg = (id: string, x: number, z: number, size: Vec): void => ice(id, vec(x, 0, z), size, vec(x - 60, 0, z), 0.4, 3.4);
    berg('berg', -23, -3, vec(8, 4.4, 8));
    berg('peak', -23, peak, vec(6, 7.8, 4.4));
    berg('step', -29.4, -3, vec(4.8, 2.4, 5));

    for (const [x, z] of [[-12, -9.5], [-45, 4], [34, 1], [19, 3], [0, -37], [25.5, 35], [-34, 23]]) b.spawn('titan', vec(x, ICE, z));
    for (const at of [vec(-25, 4.4, -2), vec(20, ICE, 3), vec(-2, ICE, 31.3), vec(26, ICE, 35), vec(-37, ICE, -34), vec(33, ICE, -30), vec(-51, ICE, 32), vec(50, ICE, 31)]) b.spawn('infantry', at);
  },
});
