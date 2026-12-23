// Uphill. You come in at the waterline and the exits are on the quay eight
// metres up. Titans hold the ramp; the ice at the bottom pays for sliding down it.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, rail, slope, spawns, walkway } from '../../director/build';

export default arena({
  biome: 'shipyard', name: 'The Slipway', size: vec(124, 44, 84),
  build(b) {
    b.floor(vec(), vec(124, 2, 84));
    b.block(vec(42, 0, 0), vec(40, 8, 84), 'quay');
    slope(b, vec(-18, 0, 0), vec(22, 8, 0), 20, 1);
    slope(b, vec(-4, 0, 35), vec(22, 8, 35), 9, 1);
    slope(b, vec(2, 0, -37.5), vec(22, 8, -37.5), 7, 1);

    // One ship beside the ramp, a harbour office on the other side, a bridge over the top.
    // Turned, so that it can tip when it slides (changes/shipyard.slipway.ts).
    b.block(vec(-16, 0, -25), vec(10, 14, 56), 'hull', Math.PI / 2);
    // What it stands on: hidden inside it but for the top end, until it goes.
    slope(b, vec(-8, 0, -25), vec(22, 8, -25), 9.4, 1);
    b.block(vec(17, 0, -25), vec(10, 5, 9), 'quay');
    b.wallrun(vec(-14, 0, -29.4), vec(11.6, 0, -29.4), 13);
    b.block(vec(6, 0, -20.6), vec(0.8, 13.5, 0.8), 'pillar');
    b.block(vec(6, 0, 22), vec(12, 14, 9), 'deckhouse');
    walkway(b, vec(6, 14, -20), vec(6, 14, 17.5));
    b.breakable(vec(27, 8, -31.6), vec(6, 2.7, 2.6), 80, 'container');
    b.block(vec(17, 0, -31.7), vec(10, 11, 3), 'keelblock');

    b.wallrun(vec(-40, 0, 13), vec(-20, 0, 13), 7);
    b.wallrun(vec(-12, 3, 11.5), vec(15, 3, 11.5), 7.5);
    b.wallrun(vec(-34, 0, -13), vec(-14, 0, -13), 7);
    b.wallrun(vec(-6, 3, -11.5), vec(14, 3, -11.5), 8);
    b.wallrun(vec(28, 8, 11), vec(46, 8, 11), 6.5);

    // The edge of the quay: cover for whoever holds it, with gaps to drop through.
    rail(b, vec(22, 8, 10.6), vec(22, 8, 30), [[8, 11]], 'barrier');
    rail(b, vec(22, 8, -33.5), vec(22, 8, -10.6), [[3.6, 17]], 'barrier');

    b.block(vec(48, 8, -20), vec(9, 6.5, 9), 'bulkhead');
    b.block(vec(48, 8, 24), vec(9, 6.5, 7), 'bulkhead');
    b.block(vec(41.8, 8, -20), vec(3, 3.2, 4), 'platform');
    b.block(vec(48, 8, 18.8), vec(4, 3.2, 3), 'platform');
    b.block(vec(-49, 0, -16), vec(6, 7, 7), 'keelblock');
    b.block(vec(-38, 0, 30), vec(9, 7, 6), 'keelblock');
    containers(b, [[-26, 24, 2, true], [-23, 24, 1, true], [-46, 14, 1], [-50, -30, 2], [-12, 24, 1, true]]);
    for (const [x, z, yaw] of [[34, -4, 1.4], [33, 24, 0.3], [38, -30, 0.1], [54, 2, 1.5]]) b.breakable(vec(x, 8, z), vec(3.4, 1.15, 0.8), 40, 'barrier', yaw);
    b.breakable(vec(40, 8, 32), vec(5, 3, 3.4), 90, 'cabin', 0.1);
    b.breakable(vec(36, 8, -13), vec(1.9, 1.05, 1.9), 20, 'drums');
    b.block(vec(-34, 0, 0), vec(30, 0.06, 20), 'ice');

    b.block(vec(26, 8, 14), vec(0.9, 10, 0.9), 'floodlight', 1.4);
    b.prop('chain', vec(6, 13.5, 4), 0.4);
    b.prop('anchor', vec(-56, 0, 24), 0.8);
    b.prop('snowdrift', vec(-52, 0, -18), 0.2);
    b.prop('propeller', vec(-46, 0, -25), 1.57);

    b.spawn('pilot', vec(-57, 0, 4));
    spawns(b, 'titan', [[2, 0, 4], [34, 4, 8], [36, -22, 8], [38, 18, 8], [-28, 3], [-8, 30], [-32, -34], [48, 6, 8], [-10, -16]]);
    spawns(b, 'infantry', [
      [-22, 20], [-38, -16], [-10, -16], [-44, 36], [-50, -37], [14, 14],
      [30, -36, 8], [54, -8, 8], [54, 12, 8], [30, 38, 8], [56, -34, 8], [56, 36, 8],
      [-20, -25, 14], [4, -25, 14], [6, 22, 14], [6, -2, 14], [48, -20, 14.5], [48, 24, 14.5],
    ]);
    spawns(b, 'air', [[-20, -36, 18], [48, -34, 20], [48, 36, 20], [-30, 36, 14]]);
    doors(b, EAST, [[61, -12, 8], [61, 2, 8], [61, 16, 8]]);
  },
  waves: [{ budget: 11, titans: 1, when: 'start' }, { budget: 18, titans: 1, when: 'half' }, { budget: 21, titans: 2, when: 'half' }],
});
