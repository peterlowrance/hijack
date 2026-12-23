import * as THREE from 'three';
import type { Pen } from '../../kits/pen';
import { wallrun } from '../../kits/refinery/run';
import { lid, pour, roadPipe, seams, shellPlate, stump, tornTop } from '../../kits/refinery/torn';
import { createSeededRandom } from '../../../game/random';
import { changeLook, flat, posed } from '../look';

/** The tank: its middle, half its width, its height, and the height of what is left. */
const X = 0, Z = 12, R = 7, HIGH = 12, LEFT = 5;
/** Seconds after the siren at which it groans, and swells a little more. */
const GROANS = [0.3, 1.15, 1.9, 2.5];
/** The flood: when it leaves the tank, and metres a second. By the time it can hurt it is everywhere. */
const FLOOD = { from: 0.45, runs: 30, high: 1.5 };
const FOUNTAIN = { seconds: 3, speed: 22 }, SMOKE = 0x0c2618;
const ACID = 0xc8ff2e, UP = { x: 0, y: 1, z: 0 }, NORTH = { x: 0, y: 0.55, z: -1 };
const STEPS = 3, LID = 3, POUR = 4;
const p = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 }, m = new THREE.Matrix4(), swell = new THREE.Matrix4();

export default changeLook({
  draw: {
    stump, back: tornTop(wallrun), bridge: shellPlate(true), 'way up': shellPlate(true),
    'ford 1': shellPlate(false), 'ford -1': shellPlate(false), 'pipe 1': flat(roadPipe, 1), 'pipe -1': flat(roadPipe, 1),
  },
  // All of it is still inside the tank.
  hidden: ['stump', 'back', 'bridge', 'way up', 'ford 1', 'ford -1', 'pipe 1', 'pipe -1'],
  extras: (_, { pieces }) => [
    ...Array.from({ length: STEPS }, (_, i) => ({ key: `seams${i}`, at: posed({ x: X, y: 0, z: Z }).clone(), draw: (pen: Pen) => seams(pen, R * 2, HIGH, i + 1, createSeededRandom(12)) })),
    { key: 'lid', at: posed({ x: X, y: HIGH, z: Z }).clone(), draw: (pen: Pen) => lid(pen, R - 0.4) },
    // Beside the bridge
    { key: 'pour', at: posed({ x: X - Math.sign(pieces.find((q) => q.id === 'bridge').to.at.x) * 3, y: 0, z: Z - R }, Math.PI).clone(), draw: (pen: Pen) => pour(pen, 4.4, LEFT, createSeededRandom(6)) },
  ],
  beats({ arena, change, goes, extras, fx, quake, pool }) {
    const vat = change.plan.goes.findIndex((g) => arena.plan.looks[g.solid] === 'vat'), base = arena.placeOf(change.plan.goes[vat].solid);
    const pourX = X - Math.sign(change.pieces.find((q) => q.def.id === 'bridge').def.to.at.x) * 3;
    let groans = 0, leaksAt = 0, fountainAt = 0, splashAt = 0, burst = false, poured = false, over = false;
    return {
      sync(f, warned, moved) {
        if (warned < 0) return;
        if (moved < 0) {
          // It bulges with every groan, and never quite goes back.
          let fat = 0;
          for (let k = 0; k < GROANS.length; k++) { const t = warned - GROANS[k]; if (t > 0) fat += 0.012 + 0.05 * Math.exp(-t * 4.5) * Math.abs(Math.cos(t * 11)); }
          goes.put(vat, m.multiplyMatrices(base, swell.makeScale(1 + fat, 1 + fat * 0.35, 1 + fat)));
          const step = Math.min(STEPS, groans);
          for (let k = 0; k < STEPS; k++) { extras.show(k, k === step - 1); extras.put(k, m); }
          if (groans < GROANS.length && warned >= GROANS[groans]) {
            groans++;
            p.x = X; p.y = 5; p.z = Z;
            quake(p, 0.2 + groans * 0.12, 80);
            for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.28; p.x = X + Math.sin(a) * R; p.y = HIGH + 0.2; p.z = Z + Math.cos(a) * R; fx.dust(p, 0.8, 2); }
          }
          // Jets out of the cracks, more of them with every groan.
          if (groans && f.time > leaksAt) {
            leaksAt = f.time + 0.045;
            for (let k = 0; k < groans; k++) {
              const n = Math.floor(f.time * 22) + k * 3, side = n % 4, a = (side * Math.PI) / 2, off = (((n * 7) % 10) / 10 - 0.45) * R;
              way.x = Math.sin(a); way.y = 0.25; way.z = Math.cos(a);
              p.x = X + way.x * R + way.z * off; p.y = 3 + ((n * 5) % 7) * 0.8; p.z = Z + way.z * R - way.x * off;
              fx.spray(p, way, 0.28 + groans * 0.07, 2, 6 + groans * 2, 0.12, ACID);
            }
          }
          return;
        }
        if (!burst) {
          burst = true;
          for (let k = 0; k < STEPS; k++) extras.show(k, false);
          extras.show(LID, true);
          p.x = X; p.y = LEFT; p.z = Z;
          fx.spray(p, UP, 3.4, 26, 24, 0.35, ACID);
          fx.spray(p, NORTH, 2.6, 16, 17, 0.5, ACID);
          fx.flash(p, ACID, 240, 46, 1.2);
          fx.explosion(p, 9); p.y = HIGH + 4; fx.explosion(p, 7);
          p.y = 0.1; fx.shockwave(p, 34, ACID, 0.8); fx.dustWall(p, 8, 30, 2.2, 16);
          p.y = 8; quake(p, 1, 120);
        }
        // A fountain higher than every other tank, black smoke round it: whoever stands between them sees that as well.
        if (moved < FOUNTAIN.seconds && f.time > fountainAt) {
          fountainAt = f.time + 0.05;
          const k = 1 - moved / FOUNTAIN.seconds, n = Math.floor(f.time * 20);
          p.x = X; p.y = LEFT; p.z = Z;
          fx.spray(p, UP, 2.2 + k * 1.6, 3, 14 + k * FOUNTAIN.speed, 0.1, ACID);
          if (n % 2) { p.x = X + Math.sin(n * 2.4) * 5; p.y = HIGH + ((n * 7) % 10) * k; p.z = Z + Math.cos(n * 2.4) * 5; fx.smoke(p, 2.6 + k, 1, 2.2, SMOKE); }
        }
        // It never stops running out.
        if (poured && f.time > splashAt) { splashAt = f.time + 0.14; p.x = pourX + (((f.time * 41) % 1) - 0.5) * 5; p.y = 0.35; p.z = Z - R - 0.7; fx.spray(p, NORTH, 0.55, 1, 4, 0.5, ACID); pool.ring(p.x, p.z - 0.8, 2, f.time); }
        if (over) return;
        // The lid goes up like a coin and comes down somewhere in the jungle.
        const t = moved;
        if (t < 4.2) extras.put(LID, posed((p.x = X + t * 9, p.y = HIGH + t * 34 - t * t * 9, p.z = Z + t * 19, p), 0, t * 5.2, t * 0.8)); else { extras.show(LID, false); over = true; }
        const out = moved - FLOOD.from;
        if (out > 0 && !poured) { poured = true; extras.show(POUR, true); }
        if (out <= 0 || out > 2.6) { pool.spill(0, 0, out > 0 ? 0 : 0.01, 0); return; }
        const reach = 6 + out * FLOOD.runs;
        pool.spill(X, Z - R, reach, FLOOD.high * Math.max(0, 1 - out / 2.4));
        // Froth on both fronts as they race down the street.
        if (f.time > leaksAt && reach < 58) {
          leaksAt = f.time + 0.03;
          for (const s of [-1, 1]) { p.x = X + s * (reach - 1); p.y = 0.5; p.z = -9 + ((f.time * 53) % 1) * 12; way.x = s; way.y = 0.9; way.z = 0; fx.spray(p, way, 0.9, 2, 9, 0.4, ACID); }
        }
      },
    };
  },
});
