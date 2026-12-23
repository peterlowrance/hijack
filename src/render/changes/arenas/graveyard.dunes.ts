import * as THREE from 'three';
import { DUNE } from '../../../game/content/arenas/graveyard.dunes';
import { CHEST } from '../../../game/content/changes/graveyard.dunes';
import { banks, chest, curtain, funnel, limbRamp, shoulder } from '../../kits/graveyard/changed';
import type { Pen } from '../../kits/pen';
import { dune, slope } from '../../kits/graveyard/sand';
import { clamp01, smooth } from '../../part';
import { strained } from '../lean';
import { changeLook } from '../look';

/** Seconds in which the dune runs away, and how much wider it gets meanwhile. */
const DRAINS = 1.3, SPREADS = 0.16;
/** Holes in the sand, on either face: metres along the crest, share of the way up, and radius. */
const FUNNELS = [[-9, 0.55, 3.4], [6, 0.35, 2.8], [15, 0.6, 2.4]] as const;
/** When the sand on its chest has run off, from and to. */
const POURS = [1.7, 3.6] as const;
const m = new THREE.Matrix4(), flat = new THREE.Matrix4(), p = new THREE.Vector3(), UP = { x: 0, y: 1, z: 0 };
const EDGES = [[0, 1], [1, 1], [0, -1], [1, -1]].map(([across, s]) => across
  ? new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).setPosition((s * CHEST.x) / 2 + s * 0.1, CHEST.y, 0)
  : new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(0, CHEST.y, (s * CHEST.z) / 2 + s * 0.1));

const NOTHING = (): void => {}, HILL = ['drop.0', 'drop.1', 'drop.2'];

export default changeLook({
  // The dune is among the extras, drawn where it lies: its sand has to be one with the sand around it until it goes.
  draw: { 'drop.0': NOTHING, 'drop.1': NOTHING, 'drop.2': NOTHING, 'drop.3': NOTHING, chest, leg: limbRamp(3, CHEST.y), arm: limbRamp(5, CHEST.y), other: limbRamp(5, CHEST.y), limb: shoulder },
  lands: { chest: 'quiet', leg: 'quiet', arm: 'quiet', other: 'quiet', 'shoulder.1': 'quiet', 'shoulder.-1': 'quiet' },
  extras: (rnd, plan) => [
    ...EDGES.map((_, i) => ({ key: `falls${i}`, draw: (pen: Pen) => curtain(pen, i % 2 ? CHEST.z - 1 : CHEST.x - 1, CHEST.y, rnd), at: new THREE.Matrix4() })),
    { key: 'banks', draw: (pen: Pen) => { const { at, yaw } = plan.pieces.find((q) => q.id === 'chest').to; pen.at(at.x, 0, at.z, () => banks(CHEST.x, CHEST.y, CHEST.z, 1, rnd)(pen), yaw); }, at: new THREE.Matrix4() },
    ...[1, -1].flatMap(() => FUNNELS.map(([, , r], i) => ({ key: `funnel${i}`, draw: (pen: Pen) => funnel(pen, r, rnd), at: new THREE.Matrix4() }))),
    ...HILL.map((id) => ({ key: id, draw: (pen: Pen) => {
      const { look, size: { x, y, z }, from: { at, yaw, pitch } } = plan.pieces.find((q) => q.id === id);
      pen.at(at.x, at.y, at.z, () => (look === 'dune' ? dune : slope)(pen, { w: x, h: y, d: z, rnd, atlas: pen.atlas, occupied: () => false }), yaw, pitch);
    }, at: new THREE.Matrix4() })),
  ],
  beats({ change, extras, fx, quake }) {
    const at = (id: string): number => change.pieces.findIndex((q) => q.def.id === id), body = at('chest'), { to } = change.pieces[body].def;
    const slopes = change.pieces.filter((q) => q.def.look === 'ramp' && q.def.id.startsWith('drop'));
    const holes = slopes.flatMap((q) => FUNNELS.map(([along, up]) => strained(q, -1, 0, m).clone().multiply(new THREE.Matrix4().makeTranslation(along, q.def.size.y + 0.06, q.def.size.z * (0.5 - up)))));
    const FALLS = 0, BANKS = EDGES.length, HOLES = BANKS + 1, SAND = HOLES + 2 * FUNNELS.length;
    let gone = false, shown = false, shedAt = 0, sparkAt = 0;
    return {
      event(ev) {
        if (ev.t === 'change' && ev.stage === 'moves') { quake(DUNE.at, 0.7, 110); for (const h of holes) fx.dust(p.setFromMatrixPosition(h), 2.4, 8); }
        if (ev.t !== 'piece' || ev.stage !== 'rests' || ev.id !== 'chest') return;
        fx.dustWall(p.set(to.at.x, 0.1, to.at.z), 9, 26, 2.8, 26);
        quake(p, 0.9, 120);
      },
      sync(f, warned, moved) {
        if (!shown) { shown = true; HILL.forEach((_, i) => extras.show(SAND + i, true)); }
        if (warned < 0 || moved > 8) return;
        const grows = clamp01(warned / change.def.warn), t = clamp01(moved / DRAINS), left = (1 - 0.05 * grows) * (1 - t * t);
        if (!gone) {
          const wide = 1 + SPREADS * (1 - left);
          flat.makeScale(wide, Math.max(0.001, left), wide).setPosition(DUNE.at.x * (1 - wide), 0, DUNE.at.z * (1 - wide));
          gone = t >= 1;
          for (let i = 0; i < HILL.length; i++) { extras.put(SAND + i, flat); extras.show(SAND + i, !gone); }
          for (let i = 0; i < holes.length; i++) {
            const h = holes[i], k = smooth(clamp01(grows * 1.6 - (i % 3) * 0.25)) * (1 + 0.6 * t);
            extras.show(HOLES + i, k > 0.02 && !gone);
            if (k > 0.02) extras.put(HOLES + i, m.makeRotationY(f.time * 0.9).scale(p.set(k, 1, k)).premultiply(h).premultiply(flat));
          }
        }
        if (f.time >= shedAt) {
          shedAt = f.time + (moved < 0 ? 0.09 : 0.03);
          const h = holes[Math.floor(f.time * 37) % holes.length];
          if (!gone) fx.shed(p.setFromMatrixPosition(h).applyMatrix4(flat), 1.4);
          else if (moved < POURS[1]) { const a = f.time * 41; fx.dust(p.set(to.at.x + Math.cos(a) * 9.5, 0.1, to.at.z + Math.sin(a) * 10.5), 1.8, 3); }
        }
        if (moved < 0) return;
        // What lay on its chest runs off over the edges, and gathers round it.
        strained(change.pieces[body], f.w.tick + f.alpha, 0, flat);
        const pours = clamp01((moved - POURS[0]) / (POURS[1] - POURS[0])), high = flat.elements[13] + CHEST.y;
        for (let i = 0; i < EDGES.length; i++) {
          extras.show(FALLS + i, pours < 1 && high > 0.3);
          if (pours < 1) extras.put(FALLS + i, m.makeScale(1, 1 - pours, 1).setPosition(0, -CHEST.y * pours * pours, 0).premultiply(EDGES[i]).premultiply(flat));
        }
        const heaps = smooth(clamp01((moved - 1.4) / 2.2));
        extras.show(BANKS, heaps > 0);
        extras.put(BANKS, m.makeScale(1, Math.max(0.01, heaps), 1));
        // Something in there is not quite dead.
        if (moved > 2.4 && moved < 6 && f.time > sparkAt) { sparkAt = f.time + 0.45; fx.sparks(p.set(0, CHEST.y + 0.2, -CHEST.z * 0.22).applyMatrix4(flat), UP, 9, 0xffc93a, 9); }
      },
    };
  },
});
