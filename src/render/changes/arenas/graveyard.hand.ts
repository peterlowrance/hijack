import * as THREE from 'three';
import { FINGERS } from '../../../game/content/arenas/graveyard.hand';
import { banks, hinge, strip } from '../../kits/graveyard/changed';
import { fingertip } from '../../kits/graveyard/fingertip';
import { limb } from '../../kits/graveyard/wrecks';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth } from '../../part';
import { strained } from '../lean';
import { changeLook } from '../look';

/** Seconds in which the armour to run along comes out of a finger's sides, how high it is, and how deep it hides before. */
const OPENS = 0.7, HIGH = 3.5, DEEP = 0.7;
/** How far the fingers get before they really go, as a share of their way. */
const STRAIN = 0.05;
const UP = { x: 0, y: 1, z: 0 };
const m = new THREE.Matrix4(), side = new THREE.Matrix4(), p = new THREE.Vector3();

/** How long the strip on each part of a finger is: the bone, and every tip its own. */
const BONE = 'bone', LONG: Record<string, number> = { [BONE]: 12.6, thumb: 7, ...Object.fromEntries(FINGERS.map(([, , tall], i) => [`tip.${i}`, tall - 6.6])) };
const kindOf = (id: string): string => (id.startsWith(BONE) ? BONE : id);
const PARTS = Object.keys(LONG);
/** Two of each: as many bones as there can be. */
const SETS = PARTS.flatMap((kind) => Array.from({ length: kind === BONE ? 6 : 2 }, () => kind));

const HINGES = SETS.length, SAND = HINGES + 3;

export default changeLook({
  // Their sand stays behind when they lift.
  draw: { limb, fingertip },
  // Then the hinges, one at the end of each bone. Sand drawn where it lies, or a line would show round it.
  extras: (rnd) => [
    ...SETS.map((kind) => ({ key: kind, draw: (pen: Pen) => strip(pen, LONG[kind], HIGH, rnd), at: new THREE.Matrix4() })),
    ...Array.from({ length: 3 }, () => ({ key: 'hinge', draw: (pen: Pen) => hinge(pen, 6.7, 1.75), at: new THREE.Matrix4() })),
    ...[...FINGERS.map(([z, angle]) => ({ x: -10 + Math.cos(angle) * 28.5, z: z + Math.sin(angle) * 28.5, yaw: -Math.PI / 2 - angle })), { x: -22.6, z: 34.6, yaw: 0.35 }]
      .map(({ x, z, yaw }, i) => ({ key: `sand${i}`, draw: (pen: Pen) => pen.at(x, 0, z, () => banks(7.4, 14, 6, 1, rnd)(pen), yaw), at: new THREE.Matrix4() })),
  ],
  beats({ change, pieces, extras, fx, quake }) {
    const used = PARTS.map(() => 0);
    const fingers = change.pieces.flatMap((piece, i) => {
      const { def } = piece, kind = kindOf(def.id), n = PARTS.indexOf(kind);
      if (n < 0) return [];
      const first = SETS.indexOf(kind) + used[n], { x, y } = def.size;
      used[n] += 2;
      // A bone lies along its z, a tip stands: its strip goes up with it.
      const lies = kind === BONE, on = [1, -1].map((s) => lies
        ? new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).setPosition((s * x) / 2, (y - HIGH) / 2, 0)
        : new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, s), new THREE.Vector3(s, 0, 0)).setPosition((s * x) / 2, y * 0.44, (-s * HIGH) / 2));
      return [{ i, piece, lies, first, on, y, phase: i * 1.7 }];
    });
    let shown = false, shedAt = 0;
    return {
      event(ev) {
        if (ev.t === 'change') for (const { piece: { def }, lies } of fingers) if (!lies) {
          fx.dust(p.set(def.from.at.x, 0.1, def.from.at.z), 2.2, 9);
          if (ev.stage === 'warn') fx.groundCrack(p, 8, 14, 9); else quake(p, 0.5, 70);
        }
        if (ev.t !== 'piece' || ev.stage !== 'rests' || !(ev.id.startsWith('tip') || ev.id === 'thumb')) return;
        // Knuckle on knuckle: this is what the fist sounds like.
        const { def } = change.pieces.find((q) => q.def.id === ev.id), { at, yaw, pitch } = def.to, s = Math.sin(pitch) * def.size.y;
        p.set(at.x + Math.sin(yaw) * s, at.y + Math.cos(pitch) * def.size.y, at.z + Math.cos(yaw) * s);
        fx.sparks(p, UP, 26, 0xffc93a, 15);
        fx.dust(p, 2.4, 10);
        fx.debris(p, UP, 12, 0.3, 9, 0);
        fx.dustWall(p.set(at.x, 0.1, at.z), 3, 15, 2.2, 16);
        quake(p, 0.85, 90);
      },
      sync(f, warned, moved) {
        if (!shown) { shown = true; for (let i = 0; i <= FINGERS.length; i++) extras.show(SAND + i, true); }
        if (warned < 0 || moved > 7) return;
        const now = f.w.tick + f.alpha, grows = clamp01(warned / change.def.warn), shed = f.time >= shedAt && grows > 0.1;
        if (shed) shedAt = f.time + 0.05;
        for (const g of fingers) {
          const { piece, lies } = g, wait = moved - piece.def.wait, k = moved < 0 ? grows * STRAIN * (1 + (lies ? 0.1 : 0.22) * Math.sin(f.time * 11 + g.phase)) : STRAIN;
          strained(piece, now, k, m);
          pieces.put(g.i, m);
          const out = smooth(clamp01(wait / OPENS));
          for (let s = 0; s < 2; s++) {
            extras.show(g.first + s, out > 0);
            if (out > 0) extras.put(g.first + s, side.makeTranslation(0, 0, (out - 1) * DEEP).premultiply(g.on[s]).premultiply(m));
          }
          if (lies) {
            const n = HINGES + g.first / 2 - SETS.indexOf(BONE) / 2;
            extras.show(n, out > 0);
            if (out > 0) extras.put(n, side.makeTranslation(0, 3.2, -5.5 - 2 * out).premultiply(m));
          }
          // Sand that lay in the joints for years.
          if (shed && wait < piece.def.seconds) fx.shed(p.set(((f.time * 7.3 + g.phase) % 1) * 6 - 3, lies ? 0 : g.y * (0.3 + ((f.time * 3.1 + g.phase) % 1) * 0.5), lies ? -7 : 3).applyMatrix4(m), wait > 0 ? 2 : 1.2);
        }
      },
    };
  },
});
