import * as THREE from 'three';
import type { Pen } from '../../kits/pen';
import { launchPad, riser, roadPipe } from '../../kits/refinery/torn';
import { changeLook, flat, indexOf, posed } from '../look';

const STEAM = 0xf4f7f2, UP = { x: 0, y: 1, z: 0 };
/** Seconds after the siren at which the pressure hammers through the mains. */
const KNOCKS = [0.2, 0.75, 1.25, 1.7, 2.1, 2.45, 2.75];
/** Rings of arrows that climb the steam over every pad, all the time: how many, how often each goes up a second, and how much of the throw that is. */
const RISERS = 2, RISES = 0.42, TALL = 0.72;
const p = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 }, size = new THREE.Vector3();

export default changeLook({
  draw: { main: flat(roadPipe, 1), high: flat(roadPipe, 1) },
  // Both are still part of the mains.
  hidden: ['main', 'high'],
  extras: (_, { vents }) => [
    ...vents.map((v) => ({ key: `pad${v.radius}`, at: posed(v.at).clone(), draw: (pen: Pen) => launchPad(pen, v.radius) })),
    ...vents.flatMap((v) => Array.from({ length: RISERS }, () => ({ key: 'riser', at: posed(v.at).clone(), draw: riser }))),
  ],
  beats(show) {
    const { arena, change, goes, extras, fx, quake } = show, { vents } = change.plan, g = change.plan.goes.findIndex((x) => arena.plan.looks[x.solid] === 'pipe');
    const box = arena.plan.solids[change.plan.goes[g].solid], long = Math.max(box.h.x, box.h.z), flying = ['main', 'high'].map((id) => change.pieces[indexOf(show, id)]);
    let knocks = 0, leaksAt = 0, burst = false, fired = false;
    const climb = (time: number): void => {
      for (let v = 0; v < vents.length; v++) for (let k = 0; k < RISERS; k++) {
        const { at, high, radius } = vents[v], t = (time * RISES + k / RISERS + v * 0.37) % 1;
        p.x = at.x; p.y = at.y + 0.3 + t * high * TALL; p.z = at.z;
        extras.put(vents.length + v * RISERS + k, posed(p, time * 0.8).scale(size.setScalar(Math.max(0.001, radius * 0.62 * Math.min(1, t * 6, (1 - t) * 6)))));
      }
    };
    return {
      sync(f, warned, moved) {
        if (warned < 0) return;
        if (moved >= 0) climb(f.time);
        if (moved < 0) {
          // The main jumps on its cradles with every blow, higher every time.
          let up = 0;
          for (let k = 0; k < knocks; k++) { const t = warned - KNOCKS[k]; up += (0.1 + 0.05 * k) * Math.exp(-t * 8) * Math.abs(Math.sin(t * 16)); }
          p.x = box.c.x; p.y = box.c.y - box.h.y + up; p.z = box.c.z;
          goes.put(g, posed(p, 0, 0, up * 0.05 * Math.sin(warned * 40)));
          if (knocks < KNOCKS.length && warned >= KNOCKS[knocks]) {
            knocks++;
            quake(box.c, 0.14 + knocks * 0.06, 80);
            for (let k = 0; k < 4; k++) { p.x = box.c.x + (k / 1.5 - 1) * long; p.y = 0.2; fx.dust(p, 0.9, 5); }
          }
          // Steam finds every joint of it, and every place where it will come out later.
          if (f.time < leaksAt) return;
          leaksAt = f.time + 0.05;
          const n = Math.floor(f.time * 20), s = n % 2 ? 1 : -1;
          p.x = box.c.x + (((n * 3) % 7) / 3 - 1) * long * 0.94; p.y = 2.5 + (n % 3) * 0.9; p.z = box.c.z + s * box.h.z;
          way.x = 0; way.y = 0.5; way.z = s;
          fx.spray(p, way, 0.5 + warned * 0.24, 3, 5 + warned * 2.5, 0.15, STEAM);
          const v = vents[n % vents.length];
          p.x = v.at.x; p.y = v.at.y + 0.2; p.z = v.at.z;
          fx.spray(p, UP, 0.3 + warned * 0.12, 1, 2 + warned * 1.5, 0.3, STEAM);
          return;
        }
        if (!burst) {
          burst = true;
          for (let k = 0; k < vents.length * (1 + RISERS); k++) extras.show(k, true);
          for (let k = 0; k < 5; k++) { p.x = box.c.x + (k / 2 - 1) * long * 0.9; p.y = 0.4; p.z = box.c.z; fx.spray(p, UP, 2.6, 7, 19, 0.22, STEAM); }
          p.x = box.c.x; p.y = 0.1; fx.shockwave(p, 30, STEAM, 0.7); fx.dustWall(p, 6, 26, 2, 16); fx.groundCrack(p, 9, 60);
          quake(p, 1, 120);
        }
        if (moved > 3 || f.time < leaksAt) return;
        leaksAt = f.time + 0.03;
        // Steam drives them: it roars out of the lower end for as long as they fly, and out of the ground they left.
        for (let k = 0; k < 2; k++) {
          const { def, movesAt, restsAt } = flying[k], t = movesAt === null ? -1 : (f.w.tick - movesAt) / (restsAt - movesAt);
          if (t < 0 || t > 1) continue;
          if (k && !fired) { fired = true; quake(def.from.at, 0.8, 90); p.x = def.from.at.x; p.y = 5; p.z = def.from.at.z; fx.spray(p, UP, 2, 12, 16, 0.4, STEAM); }
          const { from: { at: a }, to: { at: b } } = def;
          p.x = a.x + (b.x - a.x) * t; p.y = a.y + (b.y - a.y) * t + 40 * t * (1 - t) - 1; p.z = a.z + (b.z - a.z) * t;
          way.x = (a.x - b.x) * 0.05; way.y = -1; way.z = (a.z - b.z) * 0.05;
          fx.spray(p, way, 1.7, 2, 13, 0.25, STEAM);
        }
        if (moved < 1.6) { p.x = box.c.x + (((f.time * 37) % 1) * 2 - 1) * long * 0.8; p.y = 0.3; p.z = box.c.z; fx.spray(p, UP, 1.5, 1, 12, 0.2, STEAM); }
      },
    };
  },
});
