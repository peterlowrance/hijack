import type { Pen } from '../../kits/pen';
import { slope } from '../../kits/refinery/plant';
import { arrows } from '../../kits/industrial';
import { ceiling, roadPipe, runMark, tideline } from '../../kits/refinery/torn';
import type { Look } from '../../kits/types';
import { createSeededRandom } from '../../../game/random';
import type { Item } from '../../sprint/stage';
import { changeLook, flat, posed } from '../look';

/** Half the pit, how deep it is, and where the vats stand in it. */
const EDGE = 27, PIT = -7, VAT = 17, WIDE = 4;
/** Half of the underside of the causeway: how high, its middle, and how much of it is lit. */
const CEILING = { y: -2.33, mid: 13.5, wide: 7, long: 25 };
/** Seconds after the siren at which something gives way down there. */
const GULPS = [0.3, 1.2, 2, 2.6];
/** Seconds after it begins at which each causeway hits the acid. */
const FALLS = [1.7, 2.5];
const ACID = 0xc8ff2e, UP = { x: 0, y: 1, z: 0 };
const p = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 1, z: 0 };

/** It has just come up out of the acid as well, and drips all along both edges. */
const causeway: Look = (pen, box) => {
  slope(pen, box);
  arrows(pen, box.w * 0.62, box.d, box.h + 0.02);
  for (const s of [1, -1]) pen.at((s * box.w) / 2, 0, 0, () => tideline(pen, box.d, box.h * 0.9, 1.1, box.rnd), (s * Math.PI) / 2);
};

export default changeLook({
  draw: { 'ramp 1': causeway, 'ramp -1': causeway, 'pipe 1': flat(roadPipe, 1), 'pipe -1': flat(roadPipe, 1) },
  hidden: ['ramp 1', 'ramp -1', ...[1, -1].flatMap((s) => [0, 1, 2].map((i) => `fill ${s} ${i}`))],
  lands: Object.fromEntries([1, -1].flatMap((s) => [0, 1, 2].map((i) => [`fill ${s} ${i}`, 'quiet' as const]))),
  // It lies there all the time: the acid hides it.
  extras(_, { look }) {
    const first = Math.sign(look.z), items: Item[] = [], rnd = createSeededRandom(17);
    for (let side = 0; side < 4; side++) {
      const turn = (side * Math.PI) / 2, x = -Math.sin(turn) * EDGE, z = -Math.cos(turn) * EDGE;
      items.push({ key: `tide${side % 2}`, at: posed({ x, y: 0, z }, turn).clone(), draw: (pen: Pen) => tideline(pen, EDGE * 2 - 0.1, -0.35, 2.4, rnd) });
    }
    for (const sx of [1, -1]) for (const sz of [1, -1]) for (let side = 0; side < 4; side++) {
      const turn = (side * Math.PI) / 2;
      items.push({ key: `vat${side}`, at: posed({ x: sx * VAT + Math.sin(turn) * WIDE, y: 0, z: sz * VAT + Math.cos(turn) * WIDE }, turn).clone(), draw: (pen: Pen) => tideline(pen, WIDE * 2 - 1, -0.35, 3.4, rnd) });
    }
    // The walls of the pit are there to run on, wherever no pipe is in the way.
    const mark = (pen: Pen): void => runMark(pen, 13, PIT + 1, PIT + 4.6, rnd);
    for (const s of [1, -1]) {
      for (const sx of [1, -1]) items.push({ key: 'mark', at: posed({ x: sx * 14.4, y: 0, z: s * EDGE }, s > 0 ? Math.PI : 0).clone(), draw: mark });
      items.push({ key: 'mark', at: posed({ x: s * EDGE, y: 0, z: -s * first * 16.5 }, (-s * Math.PI) / 2).clone(), draw: mark });
    }
    // Lights under the causeway that stays, with arrows to the steps at both ends of it.
    for (const s of [1, -1]) items.push({ key: 'lights', at: posed({ x: s * CEILING.mid, y: CEILING.y, z: 0 }, (s * Math.PI) / 2).clone(), draw: (pen: Pen) => ceiling(pen, CEILING.wide, CEILING.long) });
    return items;
  },
  beats({ extras, change, fx, quake, pool, level }) {
    const n = 4 + 16 + 6 + 2;
    let gulps = 0, falls = 0, boilsAt = 0, wound = 0, shown = false, over = false;
    const first = Math.sign(change.plan.look.z);
    return {
      sync(f, warned, moved) {
        if (warned < 0 || over) return;
        if (!shown) { shown = true; for (let i = 0; i < n; i++) extras.show(i, true); }
        if (moved > 4.5) { pool.swirl(0, 0, 0); over = true; return; }
        // Four whirlpools, one round each vat, faster and faster.
        wound += f.gameDt * (moved < 0 ? 0.5 + warned * warned * 0.5 : 6 + moved * 3);
        pool.swirl(VAT, VAT, wound);
        if (gulps < GULPS.length && warned >= GULPS[gulps]) {
          gulps++;
          for (const sx of [1, -1]) for (const sz of [1, -1]) { p.x = sx * 11; p.y = -0.3; p.z = sz * 11; fx.spray(p, UP, 0.6 + gulps * 0.25, 5, 6 + gulps * 2.5, 0.25, ACID); pool.ring(p.x, p.z, 2 + gulps * 1.4, f.time); }
          p.x = 0; p.y = 0; p.z = first * 16;
          quake(p, 0.2 + gulps * 0.12, 90);
        }
        // Where a causeway comes down, what is left in the pit goes up as high as a house.
        if (falls < 2 && moved >= FALLS[falls]) {
          const z = (falls++ ? -1 : 1) * first * 16;
          for (const s of [1, -1]) for (let k = 0; k < 3; k++) { p.x = s * 6.5; p.y = -2; p.z = z + (k - 1) * 6.5; way.x = s * 0.35; way.y = 1; way.z = 0; fx.spray(p, way, 2.4, 7, 21, 0.16, ACID); }
          p.x = 0; p.y = 0; p.z = z; fx.flash(p, ACID, 260, 40, 0.9);
        }
        if (f.time < boilsAt) return;
        boilsAt = f.time + (moved < 0 ? 0.09 : 0.04);
        // It boils near the vats, and is sucked down along them.
        const k = Math.floor(f.time * 25), a = k * 2.4, r = moved < 0 ? 5.5 + (k % 5) : 5;
        p.x = (k % 2 ? 1 : -1) * VAT + Math.cos(a) * r; p.y = moved < 0 ? -0.4 : level(); p.z = (k % 4 < 2 ? 1 : -1) * VAT + Math.sin(a) * r;
        if (Math.abs(p.x) < 6 || Math.abs(p.z) < 6 || Math.abs(p.x) > 26 || Math.abs(p.z) > 26) return;
        fx.spray(p, UP, moved < 0 ? 0.3 + warned * 0.12 : 0.9, 2, moved < 0 ? 2 + warned : 5, 0.3, ACID);
        pool.ring(p.x, p.z, 1.6, f.time);
      },
    };
  },
});
