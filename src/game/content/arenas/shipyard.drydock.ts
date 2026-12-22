import { arena } from '../../core/define';
import { vec } from '../../core/vec';

export default arena({
  biome: 'shipyard', name: 'Dry Dock', size: vec(110, 40, 80),
  build(b) {
    b.floor(vec(0, 0, 0), vec(110, 2, 80));
    b.block(vec(0, 0, -30), vec(60, 14, 10), 'hull');
    b.wallrun(vec(-30, 0, -24), vec(30, 0, -24), 9);
    for (const x of [-32, -10, 14, 36]) b.breakable(vec(x, 0, 8), vec(6, 3, 2.5), 80, 'container');
    b.prop('gantry', vec(20, 0, 24), Math.PI / 2);
    b.spawn('pilot', vec(-48, 0, 30));
    b.spawn('titan', vec(0, 0, -8));
    b.spawn('titan', vec(38, 0, -10));
    for (const x of [-20, 0, 20]) b.spawn('infantry', vec(x, 0, 30));
    for (const z of [-8, 8, 24]) b.door(vec(54, 0, z), Math.PI / 2);
  },
  waves: [{ budget: 10, titans: 1, when: 'start' }, { budget: 14, titans: 1, when: 'half' }],
});
