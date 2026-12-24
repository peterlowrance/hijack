/**
 * Bosses and the hardware torn off them. Files are found by name: there is no
 * list to edit, and a file's name is the id the simulation uses for the same thing.
 *
 * ADD A BOSS: `bosses/<id>.ts`, default export `bossLook({ recipe })`.
 *  1. Work in titan units: 6 tall, front +z, feet at y 0. A boss is drawn at `height / 6`,
 *     so divide the metres in `src/game/content/bosses/<id>.ts` by `height / 6` and flip x and z.
 *  2. The recipe is a titan recipe. Give `torso`, `legs` or an arm a `custom` drawing where the
 *     kit's own will not do. Custom legs push a `LegDef`; the animator does the rest.
 *  3. Claim the seats with `b.seat(...)` in the custom torso and legs, so that a part's glow sits
 *     in the middle of the glowing volume it stands for: arm0-2, core0-2, shinL0 and shinR0.
 *     An empty seat stays in view, so give it a plain mounting plate.
 *  4. No 'signal' on the body: all the magenta belongs to the parts.
 *  5. Dead, it topples onto its back and is climbed. `anim.lay` always brings it to the same pose, so measure
 *     the boxes from the drawing: `heights` in spikes/boss.ts prints how high it is, and `wreck` with `boxes`
 *     says how well they fit. Something has to be under 1.9 m, for the first jump. Hang the loose parts clear of the hull.
 *
 * ADD A PART: `parts/<boss>.<name>.ts`, default export `partLook({ slot, draw })`.
 *  1. Draw it once, about 1 to 2.5 units long, on the node you are handed. It works at every size.
 *     Arms stand on y 0 and fire along +z. Cores and leg pieces grow along +z from z 0.
 *     Legs are drawn once per leg, plus a piece on the sole. Always draw the left one, passing
 *     `mirror` to `b.pen.on`.
 *  2. Start with `coupling()`: the ring and the two handles the player pulls. Use 'signal' for it and
 *     for one large shape that can be read from 60 m. It is magenta only while the part can be
 *     ripped, and red once it is yours. 'armourDark' turns to shaded
 *     magenta as well while the part lies loose.
 *  3. The outline has to say what the part does. Moving pieces get a node and a `move`.
 *
 * SHOW THEM: `prepareModels` while loading, then
 *   on a boss      createBoss(id, partIds); a part's `state` is 'gone' once it is torn off; `hang` while it is loose
 *   on a titan     bolt(titan, partIds)
 *   on the wreck   new PartModel(id, 'loose'), with `root` placed there at a scale of 1.3
 *   being torn off new PartModel(id, 'loose', 'hero').inHands(), in place of the hatch
 *   in the cockpit new PartModel(id, 'bolted', 'hero'), then mounts[part.atWindow(n)].add(part.root)
 * Call `update(dt)` each frame and `fire(metres)` when it is used. Look at all of it on `spikes/boss.html`.
 */
import { register, type BossLook, type PartLook } from './define';

export { bossLook, partLook, type BossLook, type PartLook, type PartMotion } from './define';
export { PartModel, type PartState } from './part';
export { bolt, createBoss, prepareModels, type BossModel } from './boss';

const bosses = register<BossLook>('boss', import.meta.glob('./bosses/*.ts', { eager: true }));
const parts = register<PartLook>('part', import.meta.glob('./parts/*.ts', { eager: true }));

/** The looks that exist so far. `get` throws and names the file that is missing. */
export const Looks = { bosses, parts };
