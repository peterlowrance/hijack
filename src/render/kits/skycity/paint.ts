import { grey, type Atlas } from '../atlas';
import { stencil, strokes } from '../shapes';
import type { ArenaPlan, PlanSolid } from '../types';

type Rnd = () => number;

/** What the billboards sell. Spelt with the letters `stencil` has. */
export const WORDS = ['CAFE', 'FUEL', 'PLU5'] as const;

/** Cells only Sky City prints. The industrial ones come on top of these. */
export function paintCity(atlas: Atlas, rnd: Rnd): void {
  const line = (g: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], width: number) => {
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  // A torn slab from the side: layers, voids and pale fresh breaks.
  const torn = (i: number) => {
    atlas.paint(`torn${i}`, 244, 128, -0.3, (g, w, h) => {
      for (const [y, t, v] of [[0.06, 0.12, -0.05], [0.34, 0.08, -0.12], [0.66, 0.1, -0.02]]) {
        g.fillStyle = grey(v);
        for (let x = 0; x < w; x += 18 + rnd() * 20) { g.beginPath(); g.moveTo(x, h * y); g.lineTo(x + 14 + rnd() * 16, h * (y - 0.03)); g.lineTo(x + 10 + rnd() * 8, h * (y + t * rnd() + 0.04)); g.fill(); }
      }
      g.fillStyle = grey(-0.37);
      for (let k = 0; k < 7; k++) g.fillRect(rnd() * w, h * (0.45 + rnd() * 0.1), 8 + rnd() * 22, 7);
    });
  };
  torn(0); // fills the end of a row the industrial cells left open
  // Cladding, about 4 m of it: rain hatching from the top edge, one stepped seam, a small hatch.
  for (let i = 0; i < 4; i++) {
    const base = [0.1, 0.06, 0.13, 0.03][i];
    atlas.paint(`wall${i}`, 232, 200, base, (g, w, h) => {
      g.fillStyle = grey(base - 0.36);
      strokes(g, w * (0.08 + rnd() * 0.5), 0, 6 + Math.floor(rnd() * 5), h * 0.42, 7, 0.02, 3, rnd);
      if (i % 2) strokes(g, w * (0.5 + rnd() * 0.2), h * 0.62, 5, h * 0.24, 6, 0.3, 2.5, rnd);
      g.strokeStyle = grey(base - 0.3);
      const y = h * (0.35 + rnd() * 0.3), x = w * (0.3 + rnd() * 0.4);
      if (i !== 1) line(g, [[0, y], [x, y], [x + 24, y + 26], [w, y + 26]], 2.4);
      if (i === 2) g.strokeRect(w * 0.12, h * 0.66, 52, 34);
    });
  }
  // The same for gold cladding, with less going on.
  for (let i = 0; i < 2; i++) {
    atlas.paint(`gold${i}`, 188, 200, -0.21, (g, w, h) => {
      g.fillStyle = grey(-0.46);
      strokes(g, w * (0.1 + rnd() * 0.5), 0, 9, h * 0.36, 6, 0.02, 2.6, rnd);
      g.fillStyle = grey(0.02);
      strokes(g, w * (0.2 + rnd() * 0.4), h * 0.5, 4, h * 0.4, 12, 0.3, 5, rnd);
    });
  }
  // Facade of a tower far away, 12 m of it: ribs, broken rows of windows.
  for (let i = 0; i < 3; i++) {
    atlas.paint(`facade${i}`, 180, 200, 0.04, (g, w, h) => {
      g.fillStyle = grey(-0.38);
      for (let x = 10; x < w - 8; x += 26) {
        let y = rnd() * 40;
        while (y < h - 10) { const l = 6 + rnd() * rnd() * 70; if (rnd() < 0.55) g.fillRect(x, y, 5, l); y += l + 8 + rnd() * 26; }
      }
      g.strokeStyle = grey(-0.3);
      const x = w * (0.3 + rnd() * 0.4), y = h * rnd() * 0.6;
      line(g, [[x, 0], [x, y], [x + 26, y + 26], [x + 26, h]], 3);
    });
  }
  torn(1);
  atlas.paint('leaf', 256, 112, -0.08, (g, w, h) => {
    // Clumps of short curved blades, dark below and lit above
    for (let i = 0; i < 150; i++) {
      const x = rnd() * w, y = rnd() * h, s = 5 + rnd() * 8;
      g.fillStyle = grey(rnd() < 0.55 ? -0.36 : 0.12);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.4, y - s, x + s, y - s * 0.7); g.quadraticCurveTo(x + s * 0.6, y - s * 0.3, x, y); g.fill();
    }
  });
  // Steel deck plate seen from above, 3 m of it: scuffs in clumps, bolts, now and then a stepped seam.
  for (let i = 0; i < 3; i++) {
    atlas.paint(`deck${i}`, 176, 176, [0.06, 0.02, 0.06][i], (g, w, h) => {
      g.fillStyle = grey(-0.22);
      for (let k = 0; k < 3 + i; k++) { const x = rnd() * w * 0.7, y = rnd() * h * 0.8; for (let n = 0; n < 6; n++) g.fillRect(x + rnd() * 8, y + n * 4, 14 + rnd() * 46, 1.8); }
      g.fillStyle = grey(-0.44);
      strokes(g, w * (0.15 + rnd() * 0.6), h * (0.2 + rnd() * 0.5), 5, 16, 5, 0.5, 2, rnd);
      for (const [x, y] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
      if (i !== 1) return;
      g.strokeStyle = grey(-0.44);
      line(g, [[w * 0.4, 0], [w * 0.4, h * 0.5], [w * 0.62, h * 0.68], [w * 0.62, h]], 2.4);
    });
  }
  atlas.paint('fan', 176, 176, -0.44, (g, w) => {
    const c = w / 2;
    g.translate(c, c);
    g.fillStyle = grey(-0.12);
    for (let i = 0; i < 7; i++) { g.rotate((Math.PI * 2) / 7); g.beginPath(); g.moveTo(8, -6); g.lineTo(c - 12, -26); g.lineTo(c - 8, 6); g.lineTo(10, 6); g.fill(); }
    g.strokeStyle = grey(0.24);
    for (const r of [c - 5, c * 0.58]) { g.lineWidth = 6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.beginPath(); g.fillStyle = grey(0.24); g.arc(0, 0, 14, 0, 7); g.fill();
  });
  atlas.paint('glazing', 192, 96, -0.44, (g, w, h) => {
    g.fillStyle = grey(0.12);
    for (const x of [0.12, 0.26, 0.7]) { g.beginPath(); g.moveTo(w * x, h); g.lineTo(w * x + (x < 0.2 ? 18 : 8), h); g.lineTo(w * x + (x < 0.2 ? 66 : 56), 0); g.lineTo(w * x + 48, 0); g.fill(); }
  });
  // Words for the billboards, white on black
  for (const word of WORDS) atlas.paint(word, 172, 58, -0.44, (g, _w, h) => { g.fillStyle = grey(0.4); stencil(g, word, 6, 7, h - 14); });
}

/** Where a deck's plates meet along one side, ends included: about every 6 m. */
export const joints = (l: number): number[] => { const n = Math.max(1, Math.round(l / 6)); return Array.from({ length: n + 1 }, (_, i) => (i / n - 0.5) * l); };

/** Is this spot on the box, seen from above? */
function covers(s: PlanSolid, x: number, z: number, slack = 0): boolean {
  const dx = x - s.c.x, dz = z - s.c.z, c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0);
  return Math.abs(dx * c - dz * n) <= s.h.x + slack && Math.abs(dx * n + dz * c) <= s.h.z * Math.cos(s.pitch ?? 0) + slack;
}

/** Pale deck plates, lane paint, and cracks running in from every broken edge. */
export function paintDecks(g: CanvasRenderingContext2D, plan: ArenaPlan, rnd: Rnd): void {
  const w = plan.size.x, d = plan.size.z, R = (a: number, b: number) => a + rnd() * (b - a);
  g.fillStyle = grey(0.02);
  g.fillRect(-w / 2 - 6, -d / 2 - 6, w + 12, d + 12);
  // Some plates were replaced, some patched. The joints between them are drawn by the floor itself.
  plan.solids.forEach((f, i) => {
    if (plan.looks[i] !== 'floor') return;
    const xs = joints(f.h.x * 2), zs = joints(f.h.z * 2);
    for (let a = 0; a + 1 < xs.length; a++) for (let b = 0; b + 1 < zs.length; b++) {
      const pick = rnd(), x = f.c.x + xs[a], z = f.c.z + zs[b], pw = xs[a + 1] - xs[a], pd = zs[b + 1] - zs[b];
      if (pick < 0.38) { g.fillStyle = grey(pick < 0.28 ? -0.19 : -0.26); g.fillRect(x, z, pw, pd); }
      if (rnd() < 0.12) { g.fillStyle = grey(-0.24); g.fillRect(x + pw * R(0.1, 0.5), z + pd * R(0.1, 0.5), pw * 0.4, pd * 0.35); }
    }
  });
  // Rain runs off along the wind: thin dry-brushed streaks
  const area = (w * d) / 1000;
  for (let i = 0; i < area * 5; i++) {
    g.save();
    g.translate(R(-w / 2, w / 2), R(-d / 2, d / 2));
    g.rotate(-0.25 + R(-0.06, 0.06));
    g.fillStyle = grey(rnd() < 0.6 ? -0.2 : 0.06);
    for (let k = 0; k < 7; k++) g.fillRect(R(-3, 1), k * 0.24, R(1.5, 6), R(0.06, 0.16));
    g.restore();
  }
  // Lanes: a broken line down the long way, arrows, and a landing circle in the middle
  g.fillStyle = g.strokeStyle = grey(-0.36);
  const along = w >= d;
  for (let a = -Math.max(w, d) / 2; a < Math.max(w, d) / 2; a += 5) if (rnd() < 0.85) g.fillRect(along ? a : -0.14, along ? -0.14 : a, along ? 2.6 : 0.28, along ? 0.28 : 2.6);
  g.lineWidth = 0.3;
  for (const r of [5.4, 6.2]) { g.beginPath(); for (let t = 0; t < 6.2; t += 0.36) { g.moveTo(Math.cos(t) * r, Math.sin(t) * r); g.arc(0, 0, r, t, t + (rnd() < 0.85 ? 0.3 : 0.1)); } g.stroke(); }
  for (const door of plan.doors) {
    g.save();
    g.translate(door.at.x, door.at.z);
    g.rotate(-door.yaw);
    for (let i = 0; i < 7; i++) { g.fillStyle = grey(i % 2 ? 0.14 : -0.46); g.fillRect(-2.6 + i * 0.75, -3.2, 0.75, 0.6); }
    g.restore();
  }
  // Soot under whatever stands on a deck
  plan.solids.forEach((s, i) => {
    if (plan.looks[i] === 'floor' || plan.looks[i] === 'ramp' || plan.looks[i] === 'walkway' || s.pitch) return;
    g.save();
    g.translate(s.c.x, s.c.z);
    g.rotate(-(s.yaw ?? 0));
    g.fillStyle = grey(-0.42);
    for (let k = 0; k < (s.h.x + s.h.z) * 1.2; k++) {
      const side = rnd() < s.h.x / (s.h.x + s.h.z), at = R(-1, 1), out = rnd() < 0.5 ? -1 : 1;
      if (side) g.fillRect(at * s.h.x, out > 0 ? s.h.z : -s.h.z - 0.5, 0.09, 0.5 * rnd()); else g.fillRect(out > 0 ? s.h.x : -s.h.x - 0.5, at * s.h.z, 0.5 * rnd(), 0.09);
    }
    g.restore();
  });
  // Broken edges
  const floors = plan.solids.filter((_, i) => plan.looks[i] === 'floor'), rails = plan.solids.filter((_, i) => plan.looks[i] === 'parapet');
  const footing = plan.solids.filter((_, i) => plan.looks[i] === 'floor' || plan.looks[i] === 'ramp');
  for (const f of floors) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const half = nx ? f.h.z : f.h.x, ex = f.c.x + nx * f.h.x, ez = f.c.z + nz * f.h.z;
    for (let a = -half; a < half; a += 0.6) {
      const x = ex + (nx ? 0 : a), z = ez + (nx ? a : 0);
      if (footing.some((s) => s !== f && covers(s, x + nx * 0.3, z + nz * 0.3)) || rails.some((s) => covers(s, x - nx * 0.3, z - nz * 0.3, 0.15))) continue;
      // A black bite out of the paint, and now and then a crack that wanders off
      g.fillStyle = grey(-0.5);
      const deep = 0.62 + rnd() * rnd() * 0.9;
      g.beginPath();
      if (nx) { g.moveTo(x, z - 0.1); g.lineTo(x - nx * deep, z + R(0, 0.5)); g.lineTo(x, z + 0.8); } else { g.moveTo(x - 0.1, z); g.lineTo(x + R(0, 0.5), z - nz * deep); g.lineTo(x + 0.8, z); }
      g.fill();
      if (rnd() > 0.2) continue;
      let px = x, pz = z, turn = Math.atan2(-nz, -nx) + R(-0.5, 0.5);
      for (let k = 0, n = 3 + Math.floor(rnd() * 5); k < n; k++) {
        const l = R(0.5, 1.5), qx = px + Math.cos(turn) * l, qz = pz + Math.sin(turn) * l;
        g.strokeStyle = grey(-0.5);
        g.lineWidth = 0.24 * (1 - k / n) + 0.05;
        g.beginPath(); g.moveTo(px, pz); g.lineTo(qx, qz); g.stroke();
        px = qx; pz = qz; turn += R(-0.8, 0.8);
      }
    }
  }
}
