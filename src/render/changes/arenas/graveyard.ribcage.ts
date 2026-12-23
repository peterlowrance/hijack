import * as THREE from 'three';
import { RIB, WIDE } from '../../../game/content/arenas/graveyard.ribcage';
import { lane } from '../../kits/graveyard/changed';
import { fallenRib, ribTip } from '../../kits/graveyard/wrecks';
import { sunk } from '../../kits/graveyard/steel';
import type { Pen } from '../../kits/pen';
import { clamp01 } from '../../part';
import { strained } from '../lean';
import { changeLook } from '../look';

/** At most this many ribs fall. Each has a curved end for either side of the body. */
const MOST = 5;
const STRAIN = 0.045, DEEP = 2.6, UP = { x: 0, y: 1, z: 0 };
const m = new THREE.Matrix4(), lifts = new THREE.Matrix4(), p = new THREE.Vector3(), v = new THREE.Vector3(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
/** Up to where the bone is curved, seen from its foot: from there the end that snaps off turns and falls. */
const BREAK = RIB + 3;

export default changeLook({
  draw: { rib: sunk(fallenRib, 0.8) },
  // Their ends, and what lights up on the back of each once it lies: until then nobody needs to know.
  extras: (rnd) => [...[1, -1].flatMap((s) => Array.from({ length: MOST }, () => ({ key: `tip${s}`, draw: (pen: Pen) => pen.at(0, -BREAK, 0, () => ribTip(pen, { w: WIDE, h: RIB, d: DEEP, rnd }, s)), at: new THREE.Matrix4() }))),
    ...Array.from({ length: MOST }, () => ({ key: 'lane', draw: (pen: Pen) => lane(pen, WIDE - 0.7, RIB - 1.2), at: new THREE.Matrix4() }))],
  beats({ change, pieces, extras, fx, quake }) {
    const ribs = change.pieces.flatMap((piece, i) => (piece.def.look === 'rib' ? [{ i, piece }] : [])).map((r, n) => ({
      ...r, tip: n + (r.piece.def.from.at.z < 0 ? 0 : MOST), snapped: false, gone: false, at: new THREE.Vector3(), vel: new THREE.Vector3(), way: new THREE.Quaternion(), spin: Math.sign(r.piece.def.to.pitch),
    }));
    let shown = false, shedAt = 0;
    return {
      event(ev) {
        if (ev.t === 'change' && ev.stage === 'warn') for (const { piece: { def: { from } } } of ribs) { fx.groundCrack(p.set(from.at.x, 0.06, from.at.z), 6, 12, 8); fx.dust(p, 1.6, 7); }
        if (ev.t !== 'piece') return;
        const r = ribs.find((q) => q.piece.def.id === ev.id);
        if (!r) { if (ev.stage === 'moves') { const { at } = change.pieces.find((q) => q.def.id === ev.id).def.to; fx.heave(p.set(at.x, 0, at.z), 0, 0.5, 5, 1.4); fx.heave(p, Math.PI, 0.5, 5, 1.4); } return; }
        if (ev.stage === 'moves') { fx.dust(p.set(r.piece.def.from.at.x, 0.1, r.piece.def.from.at.z), 2.6, 9); return; }
        const { def } = r.piece, s = Math.sin(def.to.pitch);
        p.set(def.to.at.x, def.to.at.y + Math.cos(def.to.pitch) * RIB, def.to.at.z + s * RIB);
        fx.sparks(p, UP, 18, 0xffc93a, 13);
        fx.debris(p, UP, 10, 0.35, 8, 0);
        quake(p, 0.8, 90);
        // The curved end does not stop: it snaps off and goes on.
        r.snapped = true;
        r.at.set(0, BREAK, 0).applyMatrix4(strained(r.piece, r.piece.restsAt, 1, m));
        r.way.setFromRotationMatrix(m);
        r.vel.set(0, -5, Math.sign(s) * 7);
        // Its back is the side it did not fall on.
        const up = -Math.sign(s), k = 2 * MOST + ribs.indexOf(r);
        extras.show(k, true);
        extras.put(k, m.multiply(lifts.makeBasis(v.set(up, 0, 0), new THREE.Vector3(0, 0, up), new THREE.Vector3(0, -1, 0)).setPosition(0, RIB / 2, (up * DEEP) / 2 + 0.02)));
      },
      sync(f, warned, moved) {
        if (!shown) { shown = true; for (const r of ribs) extras.show(r.tip, true); }
        const now = f.w.tick + f.alpha, grows = warned < 0 ? 0 : clamp01(warned / change.def.warn), shed = grows > 0 && f.time >= shedAt;
        if (shed) shedAt = f.time + 0.1;
        for (const r of ribs) {
          const { piece } = r;
          if (r.gone) continue;
          if (r.snapped) {
            r.vel.y -= 24 * f.gameDt;
            r.at.addScaledVector(r.vel, f.gameDt);
            r.way.premultiply(turn.setFromAxisAngle(v.set(1, 0, 0), r.spin * 3.4 * f.gameDt));
            extras.put(r.tip, m.compose(r.at, r.way, one));
            if (r.at.y > 0.8) continue;
            r.gone = true;
            extras.show(r.tip, false);
            fx.debris(p.copy(r.at).setY(0.8), UP, 16, 0.6, 10, 0);
            fx.dust(p, 2.6, 10);
            quake(p, 0.4, 45);
            continue;
          }
          // They sway wider and wider before the first one goes, and the others wait their turn that way.
          strained(piece, now, Math.max(0, grows * STRAIN * (0.6 + 0.5 * Math.sin(f.time * 5 + r.i * 1.9))), m);
          if (warned >= 0) pieces.put(r.i, m);
          p.set(0, RIB * (0.4 + ((f.time * 3.7 + r.i * 0.37) % 1) * 0.6), 0).applyMatrix4(m);
          if (shed) fx.shed(p, moved > piece.def.wait ? 1.5 : 0.9);
          extras.put(r.tip, m.multiply(lifts.makeTranslation(0, BREAK, 0)));
        }
      },
    };
  },
});
