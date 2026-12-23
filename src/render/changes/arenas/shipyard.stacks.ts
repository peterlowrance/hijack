import * as THREE from 'three';
import { poseOf, newPose } from '../../../game/sprint';
import type { Pen } from '../../kits/pen';
import { bundle, gangway, slings, tower } from '../../kits/shipyard/cargo';
import { crane } from '../../kits/shipyard/yard';
import { changeLook, indexOf, posed } from '../look';

/** The crane stands on its foot in the middle: how high that is, its own height to the cab, and how much higher the tip of the jib and the hook are. */
const CRANE = { foot: 9, base: 14, rise: 17 }, HOOK = 36;
/** Seconds after the siren at which a sling snaps. The last two let go together. */
const SNAPS = [1, 2], SWINGS = 2.3;
/** Seconds of the fall in which what hung askew gets straight. */
const STRAIGHT = 0.7;
const p = { x: 0, y: 0, z: 0 }, UP = { x: 0, y: 1, z: 0 }, sway = new THREE.Matrix4(), to = new THREE.Vector3(), pose = newPose();

export default changeLook({
  draw: { load: bundle, beam: gangway, tower, second: tower },
  extras(_, { pieces }) {
    const { at } = pieces.find((q) => q.id === 'load').to, beam = pieces.find((q) => q.id === 'beam'), turn = at.z < 0 ? 0 : Math.PI / 2, half = beam.size.y / 2 - 0.6, low = HOOK - beam.from.at.y - 1.6;
    return [
      // The kit's crane points anywhere; this one holds the load.
      { key: 'crane', at: posed({ x: 0, y: CRANE.foot, z: 0 }, Math.atan2(-at.z, at.x)).clone(), draw: (pen: Pen) => crane(pen, CRANE.base, Math.hypot(at.x, at.z), CRANE.rise, HOOK - CRANE.foot) },
      ...[4, 3, 2, 0].map((count) => ({ key: `slings${count}`, at: posed({ x: at.x, y: HOOK, z: at.z }, turn).clone(), draw: (pen: Pen) => slings(pen, half, low, count) })),
    ];
  },
  beats(show) {
    const { change, pieces, extras, fx, quake, arena } = show, [load, beam, near, far] = ['load', 'beam', 'tower', 'second'].map((id) => { const i = indexOf(show, id); return { i, q: change.pieces[i] }; });
    const at = load.q.def.to.at, north = at.z < 0, half = beam.q.def.size.y / 2;
    // The beam hangs across the top of the load, not beside it: this much further out, until it falls.
    const out = (north ? at.x - beam.q.def.from.at.x : at.z - beam.q.def.from.at.z) + half, up = 1.4;
    let shown = false, snapped = 0, fell = false, done = false, creaksAt = 0;
    /** Swings about the hook by `a`, and hangs `tilt` to one side. */
    const swing = (a: number, tilt: number): void => {
      if (north) sway.makeRotationZ(a + tilt); else sway.makeRotationX(-a - tilt);
      to.set(at.x, HOOK, at.z).applyMatrix4(sway);
      sway.setPosition(at.x - to.x, HOOK - to.y, at.z - to.z);
    };
    const hang = (c: typeof load, now: number, k: number, along: number, high: number): void => {
      poseOf(c.q, now, pose);
      p.x = pose.at.x + (north ? along * k : 0); p.y = pose.at.y + high * k; p.z = pose.at.z + (north ? 0 : along * k);
      pieces.put(c.i, posed(p, pose.yaw, pose.pitch).premultiply(sway));
    };
    return {
      sync(f, warned, moved) {
        if (done || (shown && warned < 0)) return;
        const now = f.w.tick + f.alpha;
        if (!shown) { shown = true; arena.showProps('crane', false); extras.show(0, true); extras.show(1, true); }
        const grows = Math.min(1, Math.max(0, warned / change.def.warn)), k = moved < 0 ? 1 : Math.max(0, 1 - moved / STRAIGHT);
        const a = (0.01 + 0.075 * grows) * Math.sin((change.def.warn - warned) * SWINGS * 1.4) * (moved < 0 ? 1 : 0), tilt = [0, 0.05, 0.13][snapped] * k;
        swing(a, tilt);
        hang(load, now, k, 0, 0);
        hang(beam, now, Math.max(0, moved < beam.q.def.wait ? 1 : 1 - (moved - beam.q.def.wait) / STRAIGHT), out, up);
        if (moved < 0) {
          for (let s = 0; s < 3; s++) if (s === snapped) extras.put(1 + s, sway.multiply(posed({ x: at.x, y: HOOK, z: at.z }, north ? 0 : Math.PI / 2)));
          if (snapped < SNAPS.length && warned >= SNAPS[snapped]) {
            extras.show(1 + snapped, false);
            extras.show(1 + ++snapped, true);
            p.x = at.x; p.y = HOOK - 3; p.z = at.z;
            fx.sparks(p, UP, 22, 0xffc93a, 14);
            quake(p, 0.3, 70);
            for (let n = 0; n < 6; n++) { p.x = at.x + (n % 3 - 1) * 3; p.y = 25; p.z = at.z + (n % 2 ? 2 : -2); fx.shed(p, 1.4); }
          }
          // The towers feel it coming: they creak from side to side and shed their snow.
          if (warned > 0) for (const c of [near, far]) { const { from } = c.q.def; pieces.put(c.i, posed(from.at, from.yaw, 0.022 * grows * Math.sin(warned * 9 + c.i), 0.014 * grows * Math.sin(warned * 7))); }
          if (warned > 0.5 && f.time > creaksAt) {
            creaksAt = f.time + 0.16;
            const c = Math.floor(f.time * 9) % 2 ? near : far, { from, size } = c.q.def;
            p.x = from.at.x; p.y = size.y * (0.4 + 0.6 * ((f.time * 5.3) % 1)); p.z = from.at.z;
            fx.shed(p, 1.3);
          }
          return;
        }
        if (!fell) {
          fell = true;
          extras.show(1 + snapped, false); extras.show(4, true);
          p.x = at.x; p.y = HOOK - 2; p.z = at.z;
          fx.sparks(p, UP, 30, 0xffc93a, 16);
          quake(p, 0.45, 90);
        }
        // Empty, the hook jumps.
        p.x = at.x; p.y = HOOK + 1.5 * Math.exp(-moved * 1.6) * Math.abs(Math.sin(moved * 5)); p.z = at.z;
        extras.put(4, posed(p, north ? 0 : Math.PI / 2, 0, 0.12 * Math.exp(-moved) * Math.sin(moved * 6)));
        if (moved > 4) done = true;
      },
    };
  },
});
