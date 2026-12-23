import * as THREE from 'three';
import type { Pen } from '../../kits/pen';
import { gangway } from '../../kits/shipyard/cargo';
import { crackAlong } from '../../kits/shipyard/floes';
import { bridge, heaved, icebreaker, prow, shoved } from '../../kits/shipyard/icebreaker';
import type { V2 } from '../../kits/types';
import { breakGate } from '../gate';
import { changeLook, flat, indexOf, posed } from '../look';

/** Everything that is one ship, and what it is wide. */
const SHIP = ['ship', 'bow', 'bridge', 'step', 'plate'], HALF = 5.5;
/** It does not wait outside: from the siren on it comes at this many metres a second, and the ice stops it within about `soft` seconds. */
const SPEED = 21, SOFT = 0.3;
const left = (seconds: number): number => (seconds <= 0 ? 0 : SPEED * (seconds - SOFT * (1 - Math.exp(-seconds / SOFT))));
/** How far the bow rides up on the ice before it sinks back, in radians. */
const CLIMBS = 0.035;
/** Pieces of the way along x: cracks in front of it, open water behind it, ice pushed aside. */
const LANE = { from: -62, long: 11, count: 6 }, WAKE = { from: -128, long: 11, count: 6 }, SIDE = { from: -62, long: 7.4, count: 6 };
const p = { x: 0, y: 0, z: 0 }, UP = { x: 0, y: 1, z: 0 }, tip = new THREE.Matrix4(), shift = new THREE.Vector3();

export default changeLook({
  // The gangway hangs from its foot, which is up on the deck: its arrows have to point back there.
  draw: { ship: icebreaker, bow: prow, bridge, ice: flat(heaved, 1), gangway: (pen, box) => pen.at(0, box.h, 0, () => gangway(pen, box), 0, 0, Math.PI) },
  hidden: ['gangway'],
  // It is one ship: only the hull says where it comes, and what lands is told below.
  lands: { bow: 'quiet', bridge: 'quiet', step: 'quiet', plate: 'quiet', wallrun: 'quiet' },
  extras(rnd, { pieces }) {
    const { z } = pieces.find((q) => q.id === 'ship').to.at, spot = (from: number, long: number, i: number, y: number): THREE.Matrix4 => posed({ x: from + (i + 0.5) * long, y, z }).clone();
    const each = (name: string, { from, long, count }: typeof LANE, y: number, draw: (pen: Pen, i: number) => void) => Array.from({ length: count }, (_, i) => ({ key: `${name}${i}`, at: spot(from, long, i, y), draw: (pen: Pen) => draw(pen, i) }));
    return [
      ...each('lane', LANE, 0.09, (pen, i) => {
        // Two long cracks as far apart as the hull is wide, and others across.
        for (const s of [-1, 1]) crackAlong(pen, Array.from({ length: 8 }, (_, k): V2 => [LANE.long * (k / 7 - 0.5), s * (HALF - 0.4 * i / LANE.count + (k % 7 ? (rnd() - 0.5) * 1.1 : 0))]), 0, 0.26, rnd, false);
        for (let k = 0; k < 2; k++) { const x = (rnd() - 0.5) * LANE.long * 0.8; crackAlong(pen, Array.from({ length: 6 }, (_, n): V2 => [x + (rnd() - 0.5) * 1.6, HALF * (n / 2.5 - 1)]), 0, 0.13, rnd, false); }
      }),
      ...each('wake', WAKE, -0.31, (pen) => {
        const edge = (s: number): V2[] => Array.from({ length: 7 }, (_, k): V2 => [WAKE.long * (k / 6 - 0.5), s * (HALF + 0.6 + (k % 6 ? rnd() * 1.3 : 0.5))]), a = edge(1), b = edge(-1);
        pen.ink('main', -0.42);
        pen.one(() => { for (let k = 0; k < 6; k++) pen.quad([a[k][0], 0, a[k][1]], [a[k + 1][0], 0, a[k + 1][1]], [b[k + 1][0], 0, b[k + 1][1]], [b[k][0], 0, b[k][1]]); });
        pen.ink('main', 0.36);
        for (let k = 0; k < 9; k++) pen.at((rnd() - 0.5) * WAKE.long, 0, (rnd() - 0.5) * HALF * 2, () => pen.box(0.8 + rnd() * 1.6, 0.14, 0.6 + rnd(), 0, 0, 0, { skip: 'y' }), rnd() * 3);
      }),
      ...each('side', SIDE, 0, (pen) => shoved(pen, SIDE.long, HALF, rnd)),
    ];
  },
  beats(show) {
    const { change, pieces, extras, fx, quake } = show, parts = SHIP.map((id) => ({ i: indexOf(show, id), def: change.pieces[indexOf(show, id)].def })), hull = parts[0].def, { z } = hull.to.at, ends = hull.wait + hull.seconds;
    /** Where the very tip of the bow stops. */
    const nose = parts[1].def.to.at.x + HALF, cracked = LANE.count + 1;
    let placed = false, broken = false, stopped = false, cracks = 0, iceAt = 0, smokeAt = 0;
    const funnel = (x: number, every: number, time: number): void => {
      if (time < smokeAt) return;
      smokeAt = time + every;
      p.x = x; p.y = 16.6; p.z = z;
      fx.smoke(p, 1.5, 1, 2.6, 0x0b2233);
    };
    return {
      sync(f, warned, moved) {
        if (warned < 0 && placed) return;
        placed = true;
        const away = left(ends - (warned < 0 ? -change.def.warn : moved)), bow = nose - away, u = ends - moved;
        if (stopped) { if (f.gameDt > 0) funnel(parts[2].def.to.at.x - 1.6, 0.5, f.time); return; }
        // Behind it the water is open; along it the ice stands on edge.
        for (let i = 0; i < WAKE.count; i++) extras.show(LANE.count + i, bow > WAKE.from + i * WAKE.long + 4);
        for (let i = 0; i < SIDE.count; i++) extras.show(LANE.count + WAKE.count + i, bow > SIDE.from + (i + 1) * SIDE.long);
        // It climbs on the ice at the end, and drops back with all its weight.
        const climbs = moved > 0 && u < 0.7 ? CLIMBS * Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - u / 0.7))) : 0;
        if (u > 0) {
          tip.makeRotationZ(climbs);
          shift.set(hull.from.at.x + 60, 0, 0).applyMatrix4(tip);
          tip.setPosition(hull.from.at.x + 60 - shift.x, 0, 0);
          for (const { i, def: { to } } of parts) { p.x = to.at.x - away; p.y = to.at.y; p.z = to.at.z; pieces.put(i, posed(p, to.yaw).premultiply(tip)); }
        }
        if (warned < 0) return;
        if (f.gameDt > 0) funnel(parts[2].def.to.at.x - 1.6 - away, 0.09, f.time);
        // The floor cracks towards you, ahead of the ship.
        while (cracks < LANE.count && warned > 0.25 + (cracks * change.def.warn) / cracked) {
          extras.show(cracks, true);
          for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { p.x = LANE.from + (cracks + (k + 0.5) / 3) * LANE.long; p.y = 0.1; p.z = z + s * HALF; fx.splinters(p, 3, 0.6, 6); }
          p.x = LANE.from + (cracks + 1) * LANE.long; p.z = z;
          quake(p, 0.22, 45);
          cracks++;
        }
        if (!broken && bow > LANE.from) { broken = true; breakGate(show, z - HALF - 1, z + HALF + 1); }
        if (f.time > iceAt && u > 0) {
          // A bow wave of ice and snow.
          iceAt = f.time + 0.045;
          for (const s of [-1, 1]) { p.x = bow - 2.5; p.y = 0.3; p.z = z + s * 3.6; UP.z = s * 0.7; fx.spray(p, UP, 1.1, 2, 9); if (broken) fx.splinters(p, 2, 1.1, 10); }
          UP.z = 0;
        }
        if (u > 0) return;
        stopped = true;
        for (let i = 0; i < LANE.count; i++) extras.show(i, i === LANE.count - 1);
        p.x = nose; p.y = 0.2; p.z = z;
        quake(p, 1, 130);
        fx.dustWall(p, 5, 26, 3, 20, -Math.PI / 2, 1.3);
        fx.splinters(p, 16, 1.8, 14);
        fx.groundCrack(p, 11, 25, 9);
      },
    };
  },
});
