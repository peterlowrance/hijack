import { grey } from '../atlas';
import {
  WINTER, barrier, bulkhead, deck, industrialBreakables, masonry, paintIndustrial, pillar, ramp,
} from '../industrial';
import { drift, strokes } from '../shapes';
import { createSeededRandom } from '../../../game/random';
import type { ArenaPlan, Kit, Look } from '../types';
import { DOOR_TRAVEL, backdrop, doorFrame, doorLeaf, doorLight, doorSign } from './backdrop';
import { runway, wallrun } from './run';
import { deckhouse, hull } from './ships';
import { anchor, bollard, cableReel, cables, chains, crane, floodlight, gantry, ice, icicleRow, keelblock, paintIce, propeller, snowdrift } from './yard';

const floor: Look = (pen, { w, h, d }) => {
  pen.ink('ground');
  pen.as(1, () => pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]));
  pen.ink('main', -0.1);
  pen.box(w, h, d, 0, 0, 0, { skip: 'Yy' });
};

/** A ship's rail: posts and wires on a low kerb. What passes outside has to show between them. */
const rail: Look = (pen, { w, h, d }) => {
  const long = Math.max(w, d), n = Math.max(1, Math.round(long / 2.25));
  pen.at(0, 0, 0, () => {
    pen.ink('main', -0.26);
    for (let i = 0; i <= n; i++) pen.box(0.12, h, 0.16, -long / 2 + 0.06 + ((long - 0.12) * i) / n, 0, 0, { skip: 'y' });
    for (const [y, t] of [[h - 0.1, 0.13], [h * 0.7, 0.05], [h * 0.45, 0.05]]) pen.box(long, t, t, 0, y, 0);
    pen.ink('main', 0.3);
    pen.box(long, 0.22, 0.42, 0, 0, 0, { skip: 'y' });
  }, w >= d ? 0 : Math.PI / 2);
};

/** Snow gathered against anything heavy that stands on the ground. */
const settled = (look: Look): Look => (pen, box) => {
  look(pen, box);
  const { w, d, rnd } = box;
  pen.ink('ground', 0.1);
  for (const [l, x, z] of [[w, 0, d / 2], [w, 0, -d / 2], [d, w / 2, 0], [d, -w / 2, 0]]) {
    for (let at = -l / 2 + 1; at < l / 2 - 1; at += 4 + rnd() * 7) {
      const s = 2 + rnd() * 3.2, px = x || at, pz = x ? at : z;
      if (rnd() < 0.3 || !box.occupied(px * 1.02, -0.3, pz * 1.02)) continue;
      pen.at(px, 0, pz, () => drift(pen, x ? 1.8 : s, x ? s : 1.8, 0.25 + rnd() * 0.35, rnd, 9));
    }
  }
};

/** Pale ice with wind-blown snow, slab joints, old paint and tyre marks. */
function paintGround(g: CanvasRenderingContext2D, plan: ArenaPlan, rnd: () => number): void {
  const w = plan.size.x, d = plan.size.z, R = (a: number, b: number) => a + rnd() * (b - a);
  g.fillStyle = grey(-0.18);
  g.fillRect(-w / 2 - 4, -d / 2 - 4, w + 8, d + 8);
  // One wind for the whole place: long sweeps with torn, dry-brushed ends
  const sweep = (x: number, z: number, l: number, t: number, value: number, turn = 0) => {
    g.save();
    g.translate(x, z);
    g.rotate(-0.32 + turn + R(-0.12, 0.12));
    g.fillStyle = grey(value);
    g.beginPath();
    const n = Math.max(5, Math.round(t / 0.28));
    g.moveTo(-l / 2, -t / 2);
    for (let i = 0; i <= n; i++) g.lineTo(l / 2 + R(-0.3, 0.12) * l * (i % 2 ? 1 : 0.35), -t / 2 + (t * i) / n);
    for (let i = n; i >= 0; i--) g.lineTo(-l / 2 + R(-0.12, 0.3) * l * (i % 2 ? 1 : 0.35), -t / 2 + (t * i) / n);
    g.fill();
    for (let i = 0; i < 4; i++) g.fillRect(l * R(-0.6, 0.45), t * R(-0.75, 0.75), l * R(0.08, 0.2), 0.08);
    g.restore();
  };
  const area = (w * d) / 1000;
  for (let i = 0; i < area * 3; i++) sweep(R(-w / 2, w / 2), R(-d / 2, d / 2), R(8, 26), R(1.5, 6), R(-0.02, 0.06));
  for (let i = 0; i < area * 4; i++) sweep(R(-w / 2, w / 2), R(-d / 2, d / 2), R(8, 24), R(1, 4.5), -0.2);
  for (let i = 0; i < area * 1.1; i++) sweep(R(-w / 2, w / 2), R(-d / 2, d / 2), R(3, 9), R(0.5, 1.4), -0.38);
  // Slab joints, broken where snow covers them
  g.fillStyle = grey(-0.42);
  for (const [len, across, flip] of [[w, d, false], [d, w, true]] as const) {
    for (let a = -across / 2 + 5; a < across / 2; a += 10) {
      for (let b = -len / 2; b < len / 2; b += R(2, 9)) {
        const l = R(1, 6);
        if (flip) g.fillRect(a, b, 0.09, l); else g.fillRect(b, a, l, 0.09);
      }
    }
  }
  // Tyre marks: tread bars in two lanes
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(R(-w * 0.35, w * 0.35), R(-d * 0.3, d * 0.3));
    g.rotate(R(-0.5, 0.5) + (i % 2) * 1.3);
    g.fillStyle = grey(-0.36);
    for (const lane of [-1.1, 1.1]) for (let x = -14; x < 14; x += 0.42) if (rnd() < 0.72) g.fillRect(x, lane - 0.28 + Math.sin(x * 0.15) * 1.2, 0.18, 0.56);
    g.restore();
  }
  // Worn paint: a lane edge along the long axis and a box before each exit
  g.fillStyle = grey(0.12);
  for (const s of [-1, 1]) for (let x = -w * 0.46; x < w * 0.46; x += 3) if (rnd() < 0.75) g.fillRect(x, s * d * 0.16, 2, 0.22);
  for (const door of plan.doors) {
    g.save();
    g.translate(door.at.x, door.at.z);
    g.rotate(-door.yaw);
    for (let i = 0; i < 7; i++) { g.fillStyle = grey(i % 2 ? 0.14 : -0.42); g.fillRect(-2.6 + i * 0.75, -3.4, 0.75, 0.6); }
    g.restore();
  }
  // Snow banked against whatever stands on the floor
  plan.solids.forEach((s, i) => {
    if (plan.looks[i] === 'floor' || s.c.y - s.h.y > 0.4 || s.pitch) return;
    g.save();
    g.translate(s.c.x, s.c.z);
    g.rotate(-(s.yaw ?? 0));
    g.fillStyle = grey(0.06);
    g.beginPath();
    const a = s.h.x + 0.25, b = s.h.z + 0.25;
    for (const [x0, z0, x1, z1] of [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]) {
      const n = Math.max(3, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.7)), nx = Math.sign(z0 === z1 ? 0 : x0), nz = Math.sign(z0 === z1 ? z0 : 0);
      for (let k = 0; k < n; k++) { const o = k % 2 ? R(0.2, 1.1) : R(-0.1, 0.25); g.lineTo(x0 + ((x1 - x0) * k) / n + nx * o, z0 + ((z1 - z0) * k) / n + nz * o); }
    }
    g.fill();
    g.restore();
  });
  g.fillStyle = grey(-0.3);
  for (let i = 0; i < area * 1.5; i++) strokes(g, R(-w / 2, w / 2), R(-d / 2, d / 2), 7, 2.4, 0.3, 0.6, 0.12, rnd);
}

export const SHIPYARD: Kit = {
  biome: 'shipyard',
  // Runs start in the west: this lights the sides of the ships you meet first. Off both axes, so no two walls print alike.
  sun: [-0.5, 0.72, 0.42],
  lamp: 0xf4fbe6,
  paintAtlas: (atlas) => { paintIndustrial(atlas, createSeededRandom(31)); paintIce(atlas, createSeededRandom(32)); },
  paintGround,
  solids: {
    floor, ramp, wallrun, runway, pillar, ice, deckhouse, rail,
    footing: bulkhead(WINTER),
    block: settled(bulkhead(WINTER)),
    bulkhead: settled(bulkhead(WINTER)),
    quay: settled(masonry(WINTER)),
    hull: settled(hull),
    keelblock: settled(keelblock),
    icewall: settled(ice),
    walkway: deck(WINTER, true),
    platform: deck(WINTER, false),
    barrier,
    // Drawn at their own size, for boxes of 0.9 x 10 x 0.9 and 0.9 x 1 x 0.9
    floodlight, bollard,
  },
  breakables: {
    ...industrialBreakables(WINTER),
    ice: { draw: ice, chunks: 12, bits: 'ice' },
  },
  props: {
    gantry, chain: chains, anchor, propeller, snowdrift, cables,
    reel: cableReel, icicles: icicleRow,
    crane: (pen) => crane(pen, 14, 22, 15, 9),
  },
  door: {
    frame: doorFrame, leaf: doorLeaf, sign: doorSign, light: doorLight, travel: DOOR_TRAVEL,
    // Green is nobody's: not an element, an enemy, a rip target or the ice.
    colors: { shut: 0x12303f, open: 0x2dff7c, light: 0xd9ffd0 },
  },
  backdrop,
};
