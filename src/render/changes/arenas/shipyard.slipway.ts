import type { Pen } from '../../kits/pen';
import { shoved } from '../../kits/shipyard/icebreaker';
import { shore, slipship } from '../../kits/shipyard/slipship';
import { changeLook, indexOf, posed } from '../look';

/** The timbers along the hull, from the high end down: they go one by one while the siren sounds, and then nothing holds it. */
const SHORES = [-3, -14, -21, -28, -35, -42], SHORE = { z: -16.8, long: 6.9, lean: -0.47 };
const FIRST = 0.3, EVERY = 0.46, DROPS = 0.55;
/** Ice pushed up along both sides of where it stops, by how far along the ship. */
const RIDGE = { from: -58.5, long: 7, count: 6 };
const p = { x: 0, y: 0, z: 0 }, AHEAD = { x: -0.8, y: 0.8, z: 0 }, foot = { x: 0, y: 0, z: 0 };

export default changeLook({
  draw: { ship: slipship },
  extras(rnd, { pieces }) {
    const { to } = pieces.find((q) => q.id === 'ship'), swing = to.yaw - Math.PI / 2;
    return [
      ...SHORES.map((x, i) => ({ key: 'shore', at: posed({ x, y: 0, z: SHORE.z }).clone(), draw: (pen: Pen) => shore(pen, SHORE.long) })),
      ...Array.from({ length: RIDGE.count }, (_, i) => {
        const x = RIDGE.from + (i + 0.5) * RIDGE.long;
        // Its middle line, at this x.
        return { key: `ridge${i}`, at: posed({ x, y: 0, z: to.at.z + (x - to.at.x) / Math.tan(to.yaw) }, swing).clone(), draw: (pen: Pen) => shoved(pen, RIDGE.long, 5, rnd) };
      }),
    ];
  },
  beats(show) {
    const { change, pieces, extras, fx, quake } = show, i = indexOf(show, 'ship'), { def } = change.pieces[i], { from, to } = def;
    let gone = 0, shown = false, landed = false, digsAt = 0;
    return {
      sync(f, warned, moved) {
        if (!shown) { shown = true; for (let k = 0; k < SHORES.length; k++) extras.put(k, posed(shoreAt(k), 0, SHORE.lean)), extras.show(k, true); }
        if (warned < 0 || landed) return;
        for (let k = 0; k < SHORES.length; k++) {
          const t = warned - FIRST - k * EVERY;
          if (t < 0 || t > DROPS + 0.2) continue;
          if (k === gone) {
            gone++;
            p.x = SHORES[k]; p.y = 5.6; p.z = -19.6;
            fx.debris(p, AHEAD, 6, 0.2, 7, 0);
            fx.dust(p, 1.1, 6);
            p.y = 14; fx.shed(p, 1.6); p.x += 3; fx.shed(p, 1.2);
            quake(p, 0.2 + k * 0.05, 60);
          }
          // It is flung aside and lies on the ground.
          const fell = Math.min(1, t / DROPS);
          extras.put(k, posed(shoreAt(k), (k % 2 ? 0.5 : -0.4) * fell, SHORE.lean + (Math.PI / 2 - 0.02 - SHORE.lean) * fell * fell));
        }
        if (moved < 0) {
          // It shivers with every timber that goes, and settles a little less each time.
          const t = warned - FIRST - (gone - 1) * EVERY, shake = gone ? (0.004 + gone * 0.0016) * Math.exp(-t * 3) : 0;
          pieces.put(i, posed(from.at, from.yaw, shake * 0.4 * Math.sin(t * 40), shake * Math.sin(t * 34)));
          return;
        }
        const t = Math.min(1, moved / def.seconds), k = t * t * (3 - 2 * t), nose = Math.max(-59, -45 - 18 * k);
        for (let n = 0; n < RIDGE.count; n++) extras.show(SHORES.length + n, k > 0.45 + n * 0.09);
        if (f.time > digsAt && t < 0.96) {
          // The bow ploughs through the ice, the keel grinds on the blocks.
          digsAt = f.time + 0.045;
          for (const s of [-1, 1]) { p.x = nose; p.y = 0.3; p.z = to.at.z + (from.at.z - to.at.z) * (1 - k) + s * 4; fx.spray(p, AHEAD, 1.4, 2, 10); fx.splinters(p, 2, 1.2, 9); }
          p.x = -10 - 30 * ((f.time * 3.7) % 1); p.y = 0.4; p.z = -19.8;
          fx.sparks(p, AHEAD, 5, 0xffc93a, 12);
        }
        if (t < 1) return;
        landed = true;
        p.x = -57; p.y = 0.2; p.z = to.at.z;
        quake(p, 1, 130);
        fx.splinters(p, 14, 1.8, 13);
        fx.dustWall(p, 5, 24, 3, 18, -Math.PI / 2, 1.5);
      },
    };
  },
});
const shoreAt = (k: number): typeof foot => { foot.x = SHORES[k]; foot.z = SHORE.z; return foot; };
