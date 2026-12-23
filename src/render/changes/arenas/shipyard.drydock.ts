import type { Pen } from '../../kits/pen';
import { crackAlong, berg, floe, rimOf } from '../../kits/shipyard/floes';
import type { Look } from '../../kits/types';
import { createSeededRandom } from '../../../game/random';
import { breakGate } from '../gate';
import { changeLook, indexOf, posed } from '../look';

/** Between the outer edges of the two leaves that fall, and how much sea there is to see outside. */
const OPEN = 17.5, OUTSIDE = 46;
/** Seconds after the siren at which the sea throws itself against the gate, and after the change begins until the middle of it is gone. */
const KNOCKS = [0.35, 1.3, 2.15], GIVES = 0.35;
/** The wave: when it starts at the gate, metres a second, and how high it stands. It is gone again at the far end. */
const WAVE = { from: 0.45, runs: 50, high: 2.6 };
/** Over the ice that lies on the floor. */
const FLOOR = 0.085;
/** Where the hulls and the walls stand in its way, and it leaps up: x, z, and how wide. */
const HITS = [[-36, -24, 9], [-14, 24, 9], [-46, 14, 3], [-18, 3, 4], [10, -4, 4], [54, 0, 24]] as const;
const p = { x: 0, y: 0, z: 0 }, INTO = { x: 0.9, y: 0.35, z: 0 }, UP = { x: 0.35, y: 1, z: 0 };

/** One leaf of the gate: ribs and a brace towards the dock, a plated back that is a floor once it lies down. */
const leaf: Look = (pen: Pen, { w, h, d, rnd }) => {
  const plate = (): readonly [number, number, number, number] => pen.atlas.cell(`plate${Math.floor(rnd() * 6)}`);
  pen.ink('main', -0.3);
  pen.box(w, h, d * 0.7, 0, 0, 0, { skip: 'zZ' });
  for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => pen.tiled([-w / 2, 0, d * 0.35], [w / 2, 0, d * 0.35], [w / 2, h, d * 0.35], [-w / 2, h, d * 0.35], 2.5, plate, rnd), s);
  pen.ink('main', -0.14);
  for (let i = 0; i <= 4; i++) pen.box(0.42, h, d * 0.15, -w / 2 + 0.21 + ((w - 0.42) * i) / 4, 0, d * 0.42, { skip: 'zyY' });
  for (const y of [0, h * 0.5 - 0.25, h - 0.5]) pen.box(w, 0.5, d * 0.15, 0, y, d * 0.425, { skip: 'z' });
  // The back: cleats to run on, and a striped edge all the way round.
  pen.at(0, 0, 0, () => {
    pen.ink('main', 0.14);
    for (let y = 1; y < h - 0.8; y += 1.1) pen.box(w - 1.6, 0.14, d * 0.15, 0, y, d * 0.425, { skip: 'z' });
    pen.ink('main', -0.1);
    const stripes = pen.atlas.cell('hazard'), z = d / 2;
    for (const y of [0, h - 0.6]) pen.box(w, 0.6, d * 0.15, 0, y, z - d * 0.075, { skip: 'z', cell: stripes });
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) pen.box(0.4, h - 1.2, d * 0.15, x, 0.6, z - d * 0.075, { skip: 'zyY' });
  }, Math.PI);
};

export default changeLook({
  draw: { bulkhead: leaf, ice: (pen, box) => (box.h < 1.2 ? floe : berg)(pen, box) },
  pool: ({ x, z }) => ({ x: -OUTSIDE / 2, z: 0, w: x + OUTSIDE, d: z }),
  // The floor cracks where each sheet will come loose, so that everybody sees it coming, and where to stand.
  extras: (_, { pieces }) => pieces.flatMap(({ id, size, to }, i) => (id.startsWith('sheet') ? [{
    key: id, at: posed({ x: to.at.x, y: FLOOR, z: to.at.z }, to.yaw).clone(),
    draw: (pen: Pen) => { const rnd = createSeededRandom(91 + i * 7919); crackAlong(pen, rimOf(size.x, size.z, rnd), 0, 0.17, rnd); },
  }] : [])),
  beats(show) {
    const { pieces, change, fx, quake, pool } = show, sheets = change.pieces.filter((q) => q.def.id.startsWith('sheet')).map((q) => ({ x: q.def.to.at.x, z: q.def.to.at.z, w: q.def.size.x, d: q.def.size.z, share: (q.def.to.at.x + 58) / 116, cracked: false }));
    const gates = ['gate.north', 'gate.south'].map((id) => ({ i: indexOf(show, id), def: change.pieces[indexOf(show, id)].def }));
    let knocks = 0, broken = false, hits = 0, leaksAt = 0, foamAt = 0, lean = 0, over = false;
    return {
      sync(f, warned, moved) {
        if (warned < 0 || over) return;
        if (moved < 0) {
          // A blow, and the whole gate leans in and swings back; every time a little less far back.
          lean = 0;
          for (let k = 0; k < KNOCKS.length; k++) { const t = warned - KNOCKS[k]; if (t > 0) lean += 0.022 + 0.09 * Math.exp(-t * 5) * Math.abs(Math.cos(t * 9)); }
          for (const { i, def: { from } } of gates) pieces.put(i, posed(from.at, from.yaw, lean));
          for (let k = 0; k < sheets.length; k++) {
            const s = sheets[k];
            if (s.cracked || warned < 0.35 + s.share * 2.3) continue;
            s.cracked = true;
            show.extras.show(k, true);
            p.x = s.x + s.w * 0.3; p.y = 0.1; p.z = s.z + s.d * 0.4;
            fx.splinters(p, 3, 0.45, 5);
          }
          if (knocks < KNOCKS.length && warned >= KNOCKS[knocks]) {
            knocks++;
            p.x = -57; p.y = 4; p.z = 0;
            quake(p, 0.25 + knocks * 0.12, 90);
            for (let k = 0; k < 6; k++) { p.y = 7.6; p.z = -OPEN + (k + 0.5) * OPEN / 3; fx.spray(p, UP, 1 + knocks * 0.3, 4, 7 + knocks * 2); }
          }
          // Jets through every seam, more of them with every blow.
          if (knocks && f.time > leaksAt) {
            leaksAt = f.time + 0.05;
            for (let k = 0; k < knocks; k++) { const n = Math.floor(f.time * 20 + k * 5) % 8; p.x = -56.6; p.y = 1 + ((n * 5) % 7) * 0.9; p.z = -OPEN + n * OPEN / 4; fx.spray(p, INTO, 0.3 + knocks * 0.08, 2, 9 + knocks * 2, 0.12); }
          }
          return;
        }
        // From where the last blow left them they go all the way down.
        for (const { i, def: { from, to, seconds } } of gates) if (moved < seconds) pieces.put(i, posed(from.at, from.yaw, lean + (to.pitch - lean) * (moved / seconds) ** 2));
        if (moved >= GIVES && !broken) { broken = true; breakGate(show, -OPEN, OPEN); }
        const x = -58 + (moved - WAVE.from) * WAVE.runs, high = WAVE.high * Math.min(1, Math.max(0, (moved - WAVE.from + 0.5) * 2)) * Math.min(1, Math.max(0, (78 - x) / 60));
        pool.wave(x, high);
        for (let k = 0; k < sheets.length; k++) if (x > sheets[k].x) show.extras.show(k, false);
        if (high <= 0 && moved > 1) { over = true; return; }
        while (hits < HITS.length && x > HITS[hits][0]) {
          const [hx, hz, wide] = HITS[hits++];
          for (let k = 0; k < 4; k++) { p.x = hx - 0.5; p.y = 1.2; p.z = hz + (k / 3 - 0.5) * wide; fx.spray(p, UP, 1.3, 5, 13); }
        }
        if (x > -58 && x < 58 && f.time > foamAt) {
          foamAt = f.time + 0.04;
          p.x = x; p.y = high * 0.9; p.z = (((f.time * 7.3) % 1) - 0.5) * 80;
          fx.spray(p, UP, 1, 3, 7);
        }
      },
    };
  },
});
