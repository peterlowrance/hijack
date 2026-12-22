import * as THREE from 'three';
import { type Weather, deck, ramp, wallrun as runPanel } from '../industrial';
import { Pen } from '../pen';
import { plating, sides, spans } from '../shapes';
import type { Look, LookContext, V2, V3 } from '../types';
import {
  Brush, type Rnd, type Section, between, blades, cap, clump, crawl, curve, hoop, limb, onPipe, onShell, onWall, overgrow, palm, puff, section, sectionAt, shell, strands, taper, wallRoots,
} from './growth';

// What the refinery is made of. Every look fills its collision box; what sticks out is leaves, rails and rootlets.

const pick = (name: string, n: number, rnd: Rnd) => (): string => `${name}${Math.floor(rnd() * n)}`;

/** Runs `draw` on the four walls of a box, each facing +z with its top edge known. */
function walls(brush: Brush, w: number, d: number, draw: (b: Brush, l: number, side: number) => void): void {
  draw(brush.at(0, 0, d / 2), w, 0);
  draw(brush.at(w / 2, 0, 0, Math.PI / 2), d, 1);
  draw(brush.at(0, 0, -d / 2, Math.PI), w, 2);
  draw(brush.at(-w / 2, 0, 0, -Math.PI / 2), d, 3);
}

/** A band of moss along the rim of a flat roof, thin enough to stand on. */
function mossRim(brush: Brush, w: number, d: number, h: number, rnd: Rnd, cover = 0.7): void {
  walls(brush, w, d, (b, l) => {
    for (let x = -l / 2; x < l / 2 - 0.8; ) {
      const s = Math.min(l / 2 - x, between(rnd, 1.2, 3.6)), deep = Math.min(0.9, (d + w) * 0.06);
      if (rnd() < cover) {
        const edge: V2[] = [[x, 0.05], [x + s, 0.05]], n = Math.max(3, Math.round(s / 0.4));
        for (let i = n; i >= 0; i--) edge.push([x + (s * i) / n, i % n ? -deep * between(rnd, 0.35, 1) : -0.05]);
        b.draw((pen) => { pen.ink('main', between(rnd, -0.3, 0.06)); pen.at(0, h, 0, () => pen.slab(edge.map(([p, q]) => [p, -q] as V2), 0, 0.07), 0, -Math.PI / 2); });
      }
      x += s + between(rnd, 0, 1.2);
    }
  });
}

/** Weather for the shared steel looks: leaves instead of snow. */
export const JUNGLE: Weather = {
  top: (pen, w, d, y, rnd) => {
    const b = new Brush(pen);
    mossRim(b, w, d, y, rnd, 0.8);
    walls(b, w, d, (side, l) => { if (l > 1.6) overgrow(side, onWall(l / 2, y), -l / 2, l / 2, y, Math.min(0.9, y * 0.35), rnd, 0.45); });
  },
  under: (pen, x0, x1, y, z, rnd) => {
    // The shared deck draws inside its own turn, so stick to the pen here.
    pen.ink('main', -0.38);
    for (let x = x0 + rnd() * 4; x < x1; x += between(rnd, 0.4, 5)) {
      const l = between(rnd, 0.5, 2.2), s = between(rnd, -0.2, 0.2);
      pen.tube([[x, y, z], [x + s * 0.4, y - l * 0.6, z], [x + s, y - l, z]], 0.035, 3);
      for (let k = 0.4; k < 1; k += 0.3) pen.fan([[x + s * k, y - l * k, z + 0.03], [x + s * k + 0.05, y - l * k - 0.26, z + 0.03], [x + s * k + 0.2, y - l * k - 0.16, z + 0.03]]);
    }
  },
  foot: (pen, w, h, rnd) => { void pen; void w; void h; void rnd; },
};

/** Anything heavy on the ground has rootlets and ferns round its foot. */
export const rooted = (look: Look): Look => (pen, box) => {
  look(pen, box);
  const { w, h, d, rnd } = box, brush = new Brush(pen);
  if (h < 1.5) return;
  walls(brush, w, d, (b, l, side) => {
    const [ox, oz] = [[0, d / 2 + 0.5], [w / 2 + 0.5, 0], [0, -d / 2 - 0.5], [-w / 2 - 0.5, 0]][side];
    for (let x = -l / 2 + rnd() * 3; x < l / 2; x += between(rnd, 3, 7.5)) {
      const px = side % 2 ? ox : side ? -x : x, pz = side % 2 ? (side === 1 ? -x : x) : oz;
      if (!box.occupied(px, -0.2, pz) || box.occupied(px, 0.5, pz)) continue;
      const kind = rnd();
      if (kind < 0.4) blades(b.at(x, 0, 0.12), 6, between(rnd, 0.7, 1.3), rnd);
      else if (kind < 0.6) palm(b.at(x, 0, 0.1), 6, between(rnd, 0.9, 1.6), rnd);
      else {
        crawl(b.at(x, 0, -0.2, -Math.PI / 2 + between(rnd, -0.7, 0.7)), between(rnd, 2, 4), between(rnd, 0.14, 0.24), rnd, 1);
      }
    }
  });
};

/** Over acid the pool lies 0.4 m below the box, so carry it on down. */
const footing = (pen: Pen, { w, d, occupied }: LookContext, value = -0.36): void => {
  if (occupied(0, -0.3, 0) || !occupied(0, -0.7, 0)) return;
  pen.ink('main', value);
  pen.box(w - 0.06, 0.6, d - 0.06, 0, -0.6, 0, { skip: 'yY' });
};

/** A handrail that follows a tank's rim and stops where something joins it. */
function rimRail(brush: Brush, sect: readonly Section[], h: number, box: LookContext, high = 1.05): void {
  const n = sect.length - 1, open = sect.map((s) => !box.occupied(s.x * 1.04 + s.lx * 0.5, h - 0.1, s.z * 1.04 + s.lz * 0.5) && !box.occupied(s.x + s.lx * 0.4, h + 0.7, s.z + s.lz * 0.4));
  brush.draw((pen) => {
    pen.ink('main', -0.4);
    pen.one(() => {
      const at = (i: number, y: number): V3 => [sect[i].x - sect[i].lx * 0.08, y, sect[i].z - sect[i].lz * 0.08];
      for (let i = 0; i < n; i++) {
        if (!open[i] || !open[i + 1]) continue;
        for (const y of [high, high * 0.52]) pen.bar(at(i, h + y), at(i + 1, h + y), 0.07);
        if (i % 2 === 0) pen.bar(at(i, h), at(i, h + high), 0.06);
      }
    });
  });
}

/** Something thick up every corner of a round thing in a square box: that is where its box would otherwise be empty air. */
function corners(brush: Brush, a: number, b: number, h: number, ex: number, rnd: Rnd, roots: number, value = 0): void {
  const notch = 1 - Math.pow(2, -1 / ex);
  for (let i = 0; i < 4; i++) {
    const sx = i % 3 ? -1 : 1, sz = i < 2 ? 1 : -1, r = notch * Math.min(a, b) * 0.86, x = sx * (a - r * 0.92), z = sz * (b - r * 0.92);
    if (rnd() < roots) {
      const wob = () => between(rnd, -0.16, 0.16) * r, up = h * between(rnd, 0.72, 1);
      const top: V3 = up > h * 0.9 ? [x - sx * r * 1.4, h + 0.02, z - sz * r * 1.4] : [x - sx * r * 1.5, up, z - sz * r * 1.5];
      limb(brush, curve([[x, -0.3, z], [x + wob(), h * 0.25, z + wob()], [x + wob(), h * 0.55, z + wob()], [x, up * 0.94, z], top], Math.max(7, Math.round(h * 0.7))), (t) => r * (1.12 - 0.45 * t), { seg: 8, value: value + between(rnd, -0.06, 0.06), lumps: 0.18 });
      // A thinner one winds round it
      const turn = rnd() * 6, k = r * 0.72;
      limb(brush, Array.from({ length: 11 }, (_, j): V3 => { const t = j / 10, q = turn + t * 5; return [x + Math.cos(q) * k * (1.05 - t * 0.4), t * up * 0.9, z + Math.sin(q) * k * (1.05 - t * 0.4)]; }), taper(r * 0.36, r * 0.16), { seg: 5, value: value + 0.1 });
    } else {
      brush.at(x, 0, z).draw((pen) => {
        pen.ink('main', -0.22);
        pen.lathe([[r * 0.8, 0], [r * 0.8, h - 0.1]], 10, true);
        pen.ink('main', -0.34);
        for (let y = 0.3; y < h - 0.6; y += 3.1) pen.lathe([[r * 0.99, y], [r * 0.99, y + 0.28]], 10);
      });
    }
  }
}

/** Storage tank: round to the eye, square to the touch. */
export const vat: Look = (pen, box) => {
  const { w, h, d, rnd } = box, brush = new Brush(pen), a = w / 2, b = d / 2, s = section(a - 0.08, b - 0.08, 24);
  const tiers = Math.max(2, Math.round(h / 3.4)), each = h / tiers, tone = between(rnd, -0.04, 0.05);
  for (let i = 0; i < tiers; i++) shell(brush, s, [[0, i * each], [0, (i + 1) * each]], { cell: pick('tank', 4, rnd), tu: 7, value: tone });
  hoop(brush, s, 0, 0.45, 0.14, -0.36);
  for (let i = 1; i < tiers; i++) hoop(brush, s, i * each - 0.12, 0.26, 0.12, -0.24);
  hoop(brush, s, h - 0.5, 0.5, 0.12, -0.12);
  pen.ink('main', -0.08);
  cap(brush, s, h - 0.004);
  corners(brush, a, b, h, 4, rnd, 0.6);
  // Hatch and a spoke pattern on the roof, flat enough to run over
  pen.ink('main', -0.26);
  for (let i = 0; i < 6; i++) pen.at(0, h, 0, () => pen.box(0.16, 0.04, Math.min(a, b) - 1.2, 0, 0, (Math.min(a, b) + 0.8) / 2, { skip: 'y' }), (i / 6) * Math.PI * 2);
  pen.cyl(1, 0.09, 0, h, 0, 14);
  rimRail(brush, s, h, box);
  // Service stair: a stringer with treads, climbing round one face
  if (w > 9) {
    const face = Math.floor(rnd() * 4), l = w * 0.62;
    brush.at(0, 0, 0, (face * Math.PI) / 2).at(0, 0, b).draw((p) => {
      p.ink('main', -0.42);
      p.bar([-l / 2, 0.4, 0.06], [l / 2, h - 0.8, 0.06], 0.34, 0.16);
      for (let i = 1; i < 14; i++) p.box(0.5, 0.07, 0.3, -l / 2 + (l * i) / 14, 0.4 + ((h - 0.8) * i) / 14 + 0.2, 0.1, {});
      p.ink('main', -0.42);
      p.bar([-l / 2, 1.5, 0.24], [l / 2, h - 0.3, 0.24], 0.07);
    });
  }
  const wrap = onShell(a - 0.02, b - 0.02, h), round = a + b;
  overgrow(brush, wrap, -round * 1.5, round * 1.5, h, Math.min(2.4, h * 0.26), rnd, 0.5);
  overgrow(brush, wrap, -round * 1.5, round * 1.5, 1, Math.min(1.7, h * 0.2), rnd, 0.45, 1);
  mossRim(brush, w * 0.8, d * 0.8, h, rnd, 0.3);
};

/** Fractionating column: tiers with gangways, lit slots, and roots up its corners. */
export const column: Look = (pen, box) => {
  const { w, h, d, rnd } = box, brush = new Brush(pen), a = w / 2, b = d / 2, ex = w > 10 ? 3.4 : 4, big = w > 7;
  const s = section(a - 0.1, b - 0.1, big ? 24 : 16, ex), tiers = Math.max(2, Math.round(h / (big ? 4.4 : 3.2))), each = h / tiers;
  for (let i = 0; i < tiers; i++) shell(brush, s, [[0, i * each], [0, (i + 1) * each]], { cell: pick('tank', 4, rnd), tu: big ? 4 : 5, value: i % 2 ? -0.05 : 0.02 });
  hoop(brush, s, 0, 0.7, 0.15, -0.36);
  for (let i = 1; i < tiers; i++) { hoop(brush, s, i * each - 0.3, 0.2, 0.15, -0.4); hoop(brush, s, i * each + 0.1, 0.16, 0.12, -0.2); }
  hoop(brush, s, h - 0.6, 0.6, 0.15, -0.14);
  pen.ink('main', -0.04);
  cap(brush, s, h - 0.004);
  pen.ink('main', -0.28);
  pen.cyl(a * 0.45, 0.06, 0, h, 0, 18);
  corners(brush, a, b, h, ex, rnd, 0.85, 0.02);
  rimRail(brush, s, h, box);
  for (let face = 0; face < 4; face++) {
    const f = brush.at(0, 0, 0, (face * Math.PI) / 2).at(0, 0, face % 2 ? a : b), half = face % 2 ? b : a;
    f.draw((p) => {
      // Risers strapped to the wall
      p.ink('main', -0.26);
      const x = between(rnd, -0.35, 0.35) * half;
      for (const o of big ? [0, 0.75] : [0]) p.at(x + o, 0, -0.12, () => {
        p.lathe([[0.26, 0], [0.26, h - 0.3]], 8, false);
        for (let y = each; y < h; y += each) p.lathe([[0.32, y - 0.32], [0.32, y - 0.02]], 8, false);
      });
      if (!big) return;
      // Lit slots tell you how big it is
      for (let i = 1; i < tiers; i++) {
        const cx = -x * 0.8 - Math.sign(x) * 0.6, y = i * each + each * 0.42;
        p.ink('main', -0.46);
        p.box(2.1, 0.95, 0.08, cx, y, 0, { skip: 'z' });
        p.ink('lamp');
        for (const k of [-0.62, 0, 0.62]) if (rnd() < 0.7) p.quad([cx + k - 0.22, y + 0.2, 0.055], [cx + k + 0.22, y + 0.2, 0.055], [cx + k + 0.22, y + 0.72, 0.055], [cx + k - 0.22, y + 0.72, 0.055]);
      }
    });
    if (big) wallRoots(f.at(0, 0, 0.02), between(rnd, -0.4, 0.4) * half, h * between(rnd, 0.35, 0.75), half * 0.45, 0.42, rnd, 0.2);
  }
  const wrap = onShell(a - 0.02, b - 0.02, h, ex), round = a + b;
  // A few great curtains rather than leaves everywhere: the steel between them has to stay readable
  overgrow(brush, wrap, -round * 1.5, round * 1.5, h, Math.min(3.4, w * 0.3), rnd, 0.6, 1.5);
  if (big) for (let i = 0; i < 3; i++) {
    const x = between(rnd, -1.5, 1.5) * round;
    for (let y = h * 0.93, s = w * 0.2; y > h * 0.4; y -= s * 0.95, s *= 0.86) clump(brush, wrap, x + between(rnd, -0.5, 0.5) * s, y, s, s * 0.8, rnd, 1.4);
  }
  overgrow(brush, wrap, -round * 1.5, round * 1.5, 1.2, Math.min(2, w * 0.2), rnd, 0.5, 1);
  if (h > 18) for (let i = 0; i < 7; i++) { const t = rnd() * 6.3; palm(brush.at(Math.sin(t) * a * 0.72, h, Math.cos(t) * b * 0.72), 7, between(rnd, 1.4, 2.6), rnd); }
};

/** Main as thick as a house, lying along its longer side. */
export const pipe: Look = (pen, { w, h, d, rnd, occupied }) => {
  const long = w >= d, L = long ? w : d, W = long ? d : w, base = new Brush(pen).at(0, 0, 0, long ? 0 : -Math.PI / 2), ex = 3.6;
  const lying = base.along(-L / 2, h / 2, 0), s = section(W / 2 - 0.05, h / 2 - 0.02, 24, ex);
  const n = Math.max(1, Math.round(L / 6.5)), each = L / n;
  for (let i = 0; i < n; i++) shell(lying, s, [[0, i * each], [0, (i + 1) * each]], { cell: pick('tank', 4, rnd), tu: 7, value: between(rnd, -0.03, 0.04) });
  for (let i = 0; i <= n; i++) {
    const end = i === 0 || i === n, y = Math.max(0, Math.min(L - 0.55, i * each - 0.28));
    hoop(lying, section(W / 2, h / 2, 24, 6), y, 0.55, 0.11, end ? -0.1 : -0.2);
    // Bolts, and a cradle under the joint
    base.draw((p) => { p.ink('main', -0.38); p.box(1, 0.8, W, -L / 2 + y + 0.28, 0, 0, { skip: 'yY' }); });
  }
  // Ends: torn open, packed solid with roots, and still leaking
  for (const e of [-1, 1]) {
    const at = base.at((e * L) / 2, 0, 0, (e * Math.PI) / 2), mouth = !occupied(long ? e * (L / 2 + 0.6) : 0, h * 0.5, long ? 0 : -e * (L / 2 + 0.6));
    at.at(0, h / 2, -0.12).draw((p) => { p.ink('main', -0.5); p.fan(section(W / 2 - 0.02, h / 2 - 0.02, 26, ex).slice(0, -1).map((q): V3 => [q.x, q.z, 0]).reverse()); });
    if (!mouth) continue;
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * Math.PI * 2 + rnd() * 0.4, q = sectionAt(W / 2 - 0.25, h / 2 - 0.25, t, ex), u = t + between(rnd, 2.2, 4), v = sectionAt(W / 2 - 0.3, h / 2 - 0.3, u, ex);
      limb(at.at(0, h / 2, -0.05), curve([[q.x, q.z, 0], [q.x * 0.4 + v.x * 0.1, q.z * 0.4 + v.z * 0.1, between(rnd, 0, 0.1)], [v.x, v.z, 0]], 7), () => between(rnd, 0.24, 0.3), { seg: 5, squash: [1, 1, 0.45], value: between(rnd, -0.2, 0.08), lumps: 0.1 });
    }
    at.draw((p) => {
      // Teeth of torn plate round the rim
      p.ink('main', 0.02);
      const rim = section(W / 2, h / 2, 26, ex);
      p.one(() => { for (let i = 0; i < 26; i++) { const g = rim[i], k = rim[i + 1], m = between(rnd, 0.72, 0.9); p.fan([[g.x, h / 2 + g.z, 0.09], [((g.x + k.x) / 2) * m, h / 2 + ((g.z + k.z) / 2) * m, 0.12], [k.x, h / 2 + k.z, 0.09]]); } });
      // What still dribbles out dries up on the plate. Glow on the ground means burning, so none may reach it.
      p.ink('lamp');
      const x = between(rnd, -0.7, 0.7), top = h * between(rnd, 0.42, 0.54), bend = between(rnd, -0.25, 0.25);
      const stream = (cx: number, from: number, to: number, r: number): void => {
        const l: V2[] = [], q: V2[] = [];
        for (let i = 0; i <= 9; i++) {
          const t = i / 9, mid = cx + Math.sin(t * 4 + cx) * bend, half = r * (i === 9 ? 0.4 : 0.3 + 0.65 * t * t);
          l.push([mid - half, from + (to - from) * t]); q.unshift([mid + half, from + (to - from) * t]);
        }
        p.shape([...l, ...q], 0.14);
      };
      stream(x, top, h * 0.2, 0.24);
      stream(x + 0.85, top * 0.8, h * 0.24, 0.13);
      stream(x - 0.7, top * 1.12, h * 0.32, 0.1);
    });
    clump(at, onWall(W / 2, h), between(rnd, -1, 1), h - 0.3, 1.5, 0.8, rnd, 1.6);
  }
  // Tread plates bolted along the crown: this is a road for pilots
  base.draw((p) => {
    const cell = p.atlas.cell('grate');
    for (let x = -L / 2 + 0.6; x < L / 2 - 1.6; x += 2.1) {
      if (rnd() < 0.12) continue;
      p.quad([x, h + 0.03, 0.7], [x + 2, h + 0.03, 0.7], [x + 2, h + 0.03, -0.7], [x, h + 0.03, -0.7], cell);
    }
    p.ink('main', 0.22);
    for (const z of [-0.76, 0.76]) p.box(L - 1, 0.06, 0.1, 0, h, z, { skip: 'y' });
  });
  const wrap = onPipe(L, h, W, ex);
  for (const turn of [0, Math.PI]) {
    const b = base.at(0, 0, 0, turn);
    for (let x = -L / 2 + rnd() * 4; x < L / 2 - 1; x += between(rnd, 3, 7)) {
      const r = between(rnd, 1, 2.1);
      clump(b, wrap, x, -W * between(rnd, 0.42, 0.56), r, r * between(rnd, 0.55, 0.9), rnd, between(rnd, 1.3, 2.2));
    }
    // Roots thrown over it like rope
    for (let x = -L / 2 + between(rnd, 2, 8); x < L / 2 - 3; x += between(rnd, 8, 15)) {
      const r = between(rnd, 0.18, 0.4), slope = between(rnd, -0.5, 0.5);
      const pts = Array.from({ length: 8 }, (_, i): V3 => { const c = wrap(x + slope * i * 0.6, -0.9 - (i / 7) * (W * 0.5 + h * 0.55), 0); return [c.p[0], Math.max(0, c.p[1]), c.p[2]]; });
      limb(b, pts, (t) => r * (0.5 + 0.7 * t), { seg: 5, value: 0.04, squash: [1, 1, 0.5] });
      const foot = pts[7];
      limb(b, curve([[foot[0], 0.5, foot[2] - 0.1], [foot[0] + slope, 0.1, foot[2] + 0.7], [foot[0] + slope * 3, -0.15, foot[2] + 1.8]], 4), taper(r, 0.08), { seg: 5 });
    }
  }
};

/** Fallen root, thick enough to hide behind, sawn off at both ends. */
export const root: Look = (pen, { w, h, d, rnd }) => {
  const long = d >= w, L = long ? d : w, W = long ? w : d, base = new Brush(pen).at(0, 0, 0, long ? -Math.PI / 2 : 0), lying = base.along(-L / 2, h / 2, 0);
  const n = Math.max(4, Math.round(L / 1.4)), phase = rnd() * 6, sect = section(W / 2, h / 2, 20, 3.6);
  const rings = Array.from({ length: n + 1 }, (_, j) => sect.map(({ x, z, lx, lz }, i) => {
    const t = Math.atan2(lx, lz), wave = -0.1 + 0.12 * Math.sin(4 * t + j * 0.55 + phase) + (i % 20 ? 0 : 0);
    return { p: [x + lx * wave, (j / n) * L, z + lz * wave] as V3, n: [lx + 0.35 * Math.sin(4 * t + j * 0.55 + phase + 1.5), 0, lz] as V3 };
  }));
  lying.skin(rings, { cell: () => 'bark', tu: 4, tv: 3, value: 0.02 });
  for (const e of [-1, 1]) {
    base.at((e * L) / 2, h / 2, 0, (e * Math.PI) / 2).draw((p) => {
      const c = p.atlas.cell('rings'), a = W / 2 - 0.02, b = h / 2 - 0.02, k = 0.72;
      p.ink('main', 0.1);
      p.at(0, 0, 0.005, () => p.fan(section(a, b, 20, 3.6).slice(0, -1).map((q): V3 => [q.x, q.z, 0]).reverse()));
      p.quad([-a * k, -b * k, 0.02], [a * k, -b * k, 0.02], [a * k, b * k, 0.02], [-a * k, b * k, 0.02], c);
    });
  }
  // Younger roots grip it and let go into the ground
  for (let i = 0; i < L / 3.2; i++) {
    const x = -L / 2 + 1.2 + rnd() * (L - 2.6), side = i % 2 ? 1 : -1, r = between(rnd, 0.13, 0.26), run = between(rnd, -1.6, 1.6);
    limb(base, curve([[x - run, 0.1, (-side * W) / 2], [x - run * 0.5, h * 0.8, -side * W * 0.44], [x, h + 0.02, 0], [x + run * 0.5, h * 0.75, side * W * 0.46], [x + run, 0.2, side * (W / 2 + 0.1)], [x + run * 1.6, -0.1, side * (W / 2 + 1.5)]], 12), taper(r, r * 0.5), { seg: 5, value: 0.08 });
  }
  const wrap = onPipe(L, h, W, 3.6);
  for (const turn of [0, Math.PI]) {
    const b = base.at(0, 0, 0, turn);
    for (let x = -L / 2 + 1 + rnd() * 2; x < L / 2 - 0.8; x += between(rnd, 1.4, 4)) if (rnd() < 0.7) clump(b, wrap, x, -W * between(rnd, 0.2, 0.42), between(rnd, 0.6, 1.2), between(rnd, 0.4, 0.8), rnd, 1.4);
  }
};

/** Cast retaining wall with drains, and forest floor on top. */
export const terrace: Look = (pen, { w, h, d, rnd }) => {
  const brush = new Brush(pen);
  pen.ink('ground');
  pen.as(1, () => pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]));
  sides(pen, w, d, (l) => plating(pen, l, h - 0.5, Array(9).fill(2.1), pick('conc', 3, rnd), rnd, 4.4, 5));
  pen.ink('main', -0.02);
  sides(pen, w, d, (l) => pen.box(l + 0.1, 0.5, 0.22, 0, h - 0.5, -0.04, { skip: 'zxX', bevel: 0.04 }));
  walls(brush, w, d, (b, l) => {
    b.draw((p) => {
      p.ink('main', -0.2);
      const n = Math.max(1, Math.round(l / 7));
      for (let i = 0; i <= n; i++) p.box(0.7, h - 0.5, 0.14, -l / 2 + 0.36 + ((l - 0.72) * i) / n, 0, 0.05, { skip: 'zyY' });
      // Storm drains, each with a grid, so nobody tries to walk in
      for (let i = 0; i < n; i++) {
        if (h < 6 || rnd() < 0.45) continue;
        const x = -l / 2 + (l * (i + 0.5)) / n, y = between(rnd, 0.3, 0.6) * h, r = 1.1;
        p.at(x, y, 0, () => {
          const ring = (q: number, z: number): V3[] => Array.from({ length: 16 }, (_, k) => [Math.cos((k / 16) * Math.PI * 2) * q, Math.sin((k / 16) * Math.PI * 2) * q, z]);
          p.ink('main', -0.1); p.fan(ring(r + 0.3, 0.06));
          p.ink('main', -0.5); p.fan(ring(r, 0.075));
          p.ink('main', -0.14);
          for (const k of [-0.55, 0, 0.55]) p.box(0.12, 2 * Math.sqrt(r * r - k * k), 0.06, k, -Math.sqrt(r * r - k * k), 0.1, { skip: 'yY' });
          p.ink('main', -0.42);
          p.shape([[-0.7, -r - 0.2], [0.75, -r - 0.2], [0.5, -y * 0.8], [0.2, -y * 0.6], [0, -y + 0.05], [-0.3, -y * 0.7]], 0.02);
        });
      }
    });
    for (let x = -l / 2 + between(rnd, 2, 7); x < l / 2 - 2; x += between(rnd, 6, 12)) wallRoots(b.at(0, 0, 0.02), x, h - 0.05, Math.min(2.6, l * 0.15), between(rnd, 0.28, 0.5), rnd, 0.24, 0.04);
    const wrap = onWall(l / 2, h);
    overgrow(b, wrap, -l / 2, l / 2, h, Math.min(2.2, h * 0.3), rnd, 0.7, 1.7);
    overgrow(b, wrap, -l / 2, l / 2, 0.8, Math.min(1.6, h * 0.2), rnd, 0.35, 1);
    if (h > 5) strands(b, -l / 2 + 0.5, l / 2 - 0.5, h - 0.4, 0.2, Math.min(5, h * 0.5), rnd, 3.4);
  });
};

/** Blockwork pump house. */
export const brick: Look = (pen, box) => {
  const { w, h, d, rnd } = box, brush = new Brush(pen), foot = 0.6, lip = 0.55;
  pen.at(0, foot, 0, () => sides(pen, w, d, (l) => plating(pen, l, h - foot - lip, Array(6).fill(2.1), pick('brick', 3, rnd), rnd, 4.4, 1)));
  pen.ink('main', -0.34);
  pen.box(w, foot, d, 0, 0, 0, { skip: 'yY' });
  pen.ink('main', 0.02);
  pen.box(w + 0.2, lip * 0.6, d + 0.2, 0, h - lip * 0.6, 0, { bevel: 0.06 });
  pen.ink('main', -0.24);
  pen.box(w + 0.08, lip * 0.4, d + 0.08, 0, h - lip, 0, { skip: 'yY' });
  pen.ink('main', -0.02);
  pen.quad([-w / 2, h + 0.004, d / 2], [w / 2, h + 0.004, d / 2], [w / 2, h + 0.004, -d / 2], [-w / 2, h + 0.004, -d / 2]);
  const shutter = Math.floor(rnd() * 4);
  walls(brush, w, d, (b, l, side) => {
    const n = Math.max(1, Math.floor(l / 3.1)), step = l / n;
    b.draw((p) => {
      p.ink('main', -0.27);
      for (let i = 0; i <= n; i++) p.box(0.5, h - foot - lip, 0.13, Math.max(-l / 2 + 0.25, Math.min(l / 2 - 0.25, -l / 2 + i * step)), foot, 0.05, { skip: 'zyY' });
      for (let i = 0; i < n; i++) {
        const x = -l / 2 + (i + 0.5) * step, ww = Math.min(1.5, step * 0.5), top = h - lip - 0.9, low = Math.max(foot + 1.6, top - 3);
        if (side === shutter && i === Math.floor(n / 2)) {
          p.ink('main', -0.12);
          p.box(ww + 0.9, 3.1, 0.06, x, foot, 0.02, { skip: 'zy' });
          p.ink('main', -0.42);
          for (let y = foot + 0.3; y < foot + 2.9; y += 0.42) p.box(ww + 0.86, 0.07, 0.08, x, y, 0.03, { skip: 'z' });
          continue;
        }
        const arch = (r: number, up: number): V2[] => [[x + r, low - up], [x + r, top - r * 0.5], ...[0.8, 0.5, 0.2, -0.2, -0.5, -0.8].map((k): V2 => [x + k * r, top - r * 0.5 + Math.sqrt(1 - k * k) * r * 0.72 + up * 0.5]), [x - r, top - r * 0.5], [x - r, low - up]];
        p.ink('main', 0.05); p.shape(arch(ww / 2 + 0.2, 0.2), 0.03);
        p.ink('main', -0.5); p.shape(arch(ww / 2, 0), 0.045);
        const lit = rnd() < 0.35;
        for (let r = 0; r < 4; r++) for (const c of [-1, 1]) {
          if (rnd() < 0.3) continue;
          const y = low + 0.14 + r * 0.52, g = ww * 0.2;
          if (y > top - 0.7) continue;
          p.ink(lit ? 'lamp' : 'main', lit ? 0 : -0.24);
          p.quad([x + c * ww * 0.24 - g, y, 0.06], [x + c * ww * 0.24 + g, y, 0.06], [x + c * ww * 0.24 + g, y + 0.4, 0.06], [x + c * ww * 0.24 - g, y + 0.4, 0.06]);
        }
      }
    });
    if (rnd() < 0.75) wallRoots(b.at(0, 0, 0.04), between(rnd, -0.35, 0.35) * l, h - 0.02, l * 0.2, 0.34, rnd, 0.2, 0.04);
    overgrow(b, onWall(l / 2, h), -l / 2, l / 2, h, 1.9, rnd, 0.65, 1.8);
    overgrow(b, onWall(l / 2, h), -l / 2, l / 2, 1, 1.4, rnd, 0.5, 1);
  });
  mossRim(brush, w, d, h, rnd, 0.6);
};

/** Block to climb on: a clad pump bed with a pale lip that says "up here". */
export const platform: Look = (pen, box) => {
  const { w, h, d, rnd } = box, brush = new Brush(pen), lip = Math.min(0.24, h * 0.3);
  footing(pen, box);
  const cell = pen.atlas.cell('grate'), nx = Math.max(1, Math.round(w / 2)), nz = Math.max(1, Math.round(d / 2));
  pen.one(() => { for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const x = -w / 2 + (w * i) / nx, z = d / 2 - (d * k) / nz, a = w / nx, b = d / nz; pen.quad([x, h, z], [x + a, h, z], [x + a, h, z - b], [x, h, z - b], cell); } });
  sides(pen, w, d, (l) => plating(pen, l, h - lip, Array(6).fill(2.4), pick('tank', 4, rnd), rnd, 3.4, 4));
  // The lip prints in cream wherever the sun reaches it
  pen.ink('accent', 0.2);
  sides(pen, w, d, (l) => pen.box(l + 0.16, lip, 0.16, 0, h - lip, 0, { skip: 'z', bevel: 0.03 }));
  if (h > 1.4) {
    pen.ink('main', -0.34);
    for (const x of [-1, 1]) for (const z of [-1, 1]) pen.box(0.3, h - lip, 0.3, x * (w / 2 - 0.11), 0, z * (d / 2 - 0.11), { skip: 'yY' });
    pen.box(w + 0.1, 0.3, d + 0.1, 0, 0, 0, { skip: 'y' });
    // Mains laid round it in bends
    for (let y = 1; y < h - 0.7; y += 1.9) {
      const s = section(w / 2 - 0.02, d / 2 - 0.02, 16, 9);
      hoop(brush, s, y, 0.3, 0.12, rnd() < 0.5 ? -0.05 : -0.26);
    }
  }
  const pads = h > 1.4 ? 0.4 : 0.2;
  walls(brush, w, d, (b, l) => overgrow(b, onWall(l / 2, h), -l / 2, l / 2, h - lip, Math.min(1.1, h * 0.34), rnd, pads, 1.8));
};

/** Pipe column holding a walkway up, with a creeper round it. */
export const pillar: Look = (pen, { w, h, d, rnd }) => {
  const brush = new Brush(pen), s = section(w / 2, d / 2, 12, 5);
  shell(brush, s, [[0.06, 0], [0.06, h]], { value: -0.2 });
  pen.ink('main', -0.3);
  cap(brush, s, h);
  for (const y of [0, h - 0.4]) hoop(brush, s, y, 0.4, 0.04, -0.36);
  for (let y = 2.4; y < h - 1; y += 2.3) hoop(brush, s, y, 0.18, 0.04, -0.3);
  const turn = rnd() * 6, r = Math.max(w, d) * 0.54;
  limb(brush, Array.from({ length: 16 }, (_, i): V3 => { const t = i / 15, q = turn + t * h * 1.05; return [Math.cos(q) * r, t * h * 0.96, Math.sin(q) * r]; }), taper(0.13, 0.05), { seg: 4, value: 0.02 });
  for (let i = 0; i < h / 2; i++) clump(brush, onShell(w / 2, d / 2, h, 5), between(rnd, -1.5, 1.5), between(rnd, 0.1, 0.95) * h, 0.4, 0.42, rnd, 1.3);
};

const steelWalk = deck(JUNGLE, true);
/** Pipe bridge: grating on top, a truss and two mains slung below. */
export const walkway: Look = (pen, box) => {
  steelWalk(pen, box);
  const { w, h, d, rnd } = box, long = w >= d, L = long ? w : d, W = long ? d : w, brush = new Brush(pen).at(0, 0, 0, long ? 0 : Math.PI / 2);
  const n = Math.max(2, Math.round(L / 2.2)), low = -0.75;
  brush.draw((p) => {
    p.ink('main', -0.34);
    for (const z of [-W / 2 + 0.12, W / 2 - 0.12]) p.one(() => {
      p.box(L - 0.4, 0.14, 0.14, 0, low, z, {});
      for (let i = 0; i < n; i++) { const x0 = -L / 2 + 0.2 + ((L - 0.4) * i) / n, x1 = x0 + (L - 0.4) / n; p.bar(i % 2 ? [x0, low + 0.07, z] : [x0, h - 0.4, z], i % 2 ? [x1, h - 0.4, z] : [x1, low + 0.07, z], 0.09); }
    });
    p.ink('main', -0.12);
    p.tube([[-L / 2, -0.32, 0.55], [L / 2, -0.32, 0.55]], 0.26, 7);
    p.ink('main', -0.24);
    p.tube([[-L / 2, -0.24, -0.5], [L / 2, -0.24, -0.5]], 0.17, 6);
  });
  for (const turn of [0, Math.PI]) overgrow(brush.at(0, 0, 0, turn).at(0, -0.75, W / 2 + 0.06), onWall(L / 2, 0.75 + h), -L / 2, L / 2, 1.05 + h * 0.5, 0.9, rnd, 0.3, 1.5);
};

/** The same promise in every biome, printed in cream here so it never sinks into the leaves. */
export const wallrun: Look = (pen, box) => {
  const { w, h, d, rnd, occupied } = box, own = new Pen(pen.atlas);
  runPanel(own, box);
  own.buckets.set('accent', own.buckets.get('main'));
  own.buckets.delete('main');
  pen.stamp(own, new THREE.Matrix4());
  footing(pen, box, -0.44);
  // A lit vein in every arrow. Half these walls stand in shade, where cream and black print the same.
  sides(pen, w, d, (l) => {
    if (l < 2) return;
    const n = Math.max(1, Math.round(l / 7)), step = l / n, s = Math.min(1.1, h * 0.16);
    pen.ink('lamp');
    for (let i = 0; i < n; i++) for (const k of [-0.75, 0.75]) {
      // Same sum as the panel's own arrows, or rounding turns the middle one round
      const x = -l / 2 + i * step + step / 2, a = (x < 0 ? -1 : 1) * s, cx = x + k * s * 1.15, cy = h * 0.5;
      const v: V2[] = [[cx - a * 0.4, cy + s * 0.8], [cx - a * 0.28, cy + s * 0.8], [cx + a * 0.46, cy], [cx - a * 0.28, cy - s * 0.8], [cx - a * 0.4, cy - s * 0.8], [cx + a * 0.34, cy]];
      pen.shape(v, 0.032);
    }
  });
  const brush = new Brush(pen);
  // Green only outside the panel: over the ends of the top rail, and trailing from one that hangs free
  for (const [turn, end] of [[Math.PI / 2, 1], [Math.PI / 2, -1], [-Math.PI / 2, 1], [-Math.PI / 2, -1]] as const) {
    if (rnd() < 0.6) clump(brush.at(0, 0, 0, turn).at(0, 0, w / 2 + 0.05), onWall(d / 2, h), end * (d / 2 - 0.5), h + 0.1, 0.8, 0.45, rnd, 1.5);
  }
  if (!occupied(0, -0.3, 0) && !occupied(0, -0.7, 0)) {
    for (const turn of [Math.PI / 2, -Math.PI / 2]) strands(brush.at(0, 0, 0, turn), -d / 2, d / 2, 0.05, w / 2 - 0.1, 1.8, rnd, 1.5);
  }
};

/** Narrow slopes are steel; wide ones are poured, with the forest floor on them. */
export const slope: Look = (pen, box) => {
  const { w, h, d, rnd } = box, brush = new Brush(pen);
  if (w < 6) {
    ramp(pen, box);
    for (const s of [Math.PI / 2, -Math.PI / 2]) overgrow(brush.at(0, 0, 0, s).at(0, 0, w / 2), onWall(d / 2, h), -d / 2, d / 2, h, 0.6, rnd, 0.35, 2);
    return;
  }
  pen.ink('ground');
  pen.as(1, () => pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]));
  pen.ink('main', -0.14);
  pen.box(w, h, d, 0, 0, 0, { skip: 'Y' });
  pen.ink('main', -0.02);
  for (const s of [-1, 1]) pen.box(0.5, h + 0.12, d, s * (w / 2 - 0.25), 0, 0, { skip: 'y', bevel: 0.06 });
  pen.ink('main', -0.3);
  for (const z of spans(d, 3.2, rnd).slice(1, -1)) pen.box(w - 1.1, 0.05, 0.16, 0, h, z, { skip: 'y' });
  for (const s of [Math.PI / 2, -Math.PI / 2]) overgrow(brush.at(0, 0, 0, s).at(0, 0, w / 2), onWall(d / 2, h), -d / 2, d / 2, h + 0.1, 0.85, rnd, 0.32, 1.1);
};

/** Fallback for anything a new arena asks for. */
export const block: Look = (pen, box) => (box.h > 5 ? brick : platform)(pen, box);

export const floor: Look = (pen, { w, h, d }) => {
  // Floors are cut round the pools, so neighbours meet at T-joints. A finger of overlap hides the cracks.
  const a = w / 2 + 0.02, b = d / 2 + 0.02;
  pen.ink('ground');
  pen.as(1, () => pen.quad([-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]));
  // Only pool walls and the arena's rim ever show these
  pen.ink('main', -0.42);
  pen.box(w, h - 0.04, d, 0, 0, 0, { skip: 'Yy' });
};

/** A pool. The liquid itself is the one thing here that gives off light. */
export const acid: Look = (pen, { w, h, d, rnd, occupied }) => {
  const brush = new Brush(pen), up = -Math.PI / 2, R = (a: number, b: number) => between(rnd, a, b);
  pen.ink('lamp');
  pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
  const flat = (x: number, z: number, y: number, turn: number, draw: () => void) => pen.at(x, h + y, z, draw, turn, up);
  const free = (x: number, z: number, r: number) => ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => occupied(x + a, h + 0.3, z + b));
  // Flecks of scum against the bank, small and with gaps: the whole box burns, so it has to glow right up to its edge
  for (const [l, x, z, turn] of [[w, 0, d / 2, 0], [d, w / 2, 0, Math.PI / 2], [w, 0, -d / 2, Math.PI], [d, -w / 2, 0, -Math.PI / 2]] as const) {
    pen.ink('main', -0.5);
    flat(x, z, 0.012, turn, () => pen.one(() => {
      for (let a = -l / 2 + R(0, 1.5); a < l / 2 - 0.5; a += R(0.5, 2.4)) {
        const s = Math.min(l / 2 - a, R(0.7, 2.6)), r = R(0.14, 0.34);
        pen.shape([[a, 0], [a + s, 0], [a + s * 0.82, r * 0.6], [a + s * 0.55, r], [a + s * 0.36, r * 0.55], [a + s * 0.2, r * 0.8]]);
        a += s;
      }
    }));
  }
  // Slow ripples round a few boiling spots. They are wide, because the glow eats anything thin.
  const eyes = Math.max(2, Math.round((w * d) / 130)), long = w > d;
  for (let i = 0; i < eyes; i++) {
    const t = ((i + 0.5) / eyes - 0.5) * 0.84, x = long ? t * w : R(-0.16, 0.16) * w, z = long ? R(-0.16, 0.16) * d : t * d, most = Math.min(w, d) * 0.4, turn = R(-0.4, 0.4), lobes = R(0, 6);
    let k = 0;
    for (let q = most; q > 0.6; q -= R(0.95, 1.4), k++) {
      const a0 = rnd() * 6, a1 = a0 + R(2.6, 5.2), n = Math.round(9 + q * 1.4), o: V2[] = [], u: V2[] = [];
      for (let j = 0; j <= n; j++) {
        const a = a0 + ((a1 - a0) * j) / n, e = Math.sin((j / n) * Math.PI) * (k % 3 === 1 ? 0.34 : 0.2), wave = q * (1 + 0.1 * Math.sin(a * 3 + lobes + k * 0.4));
        o.push([Math.cos(a) * (wave + e), Math.sin(a) * (wave + e) * 0.72]); u.unshift([Math.cos(a) * (wave - e), Math.sin(a) * (wave - e) * 0.72]);
      }
      pen.ink(k % 3 === 1 ? 'accent' : 'main', k % 3 === 1 ? 0.5 : -0.34);
      flat(x, z, 0.02 + k * 0.003 + i * 0.0004, turn, () => pen.shape([...o, ...u]));
    }
  }
  // Warning boards on the bank, thin enough to run through
  for (const [sx, sz] of [[1, 1], [-1, -1], ...(w * d > 250 ? [[1, -1], [-1, 1]] : [])]) {
    const x = sx * (w / 2 + 0.55), z = sz * (d / 2 + 0.55);
    if (!occupied(x, h + 0.2, z) || occupied(x, h + 1.2, z)) continue;
    pen.at(x, h + 0.4, z, () => {
      pen.ink('main', -0.4);
      pen.box(0.09, 2.2, 0.09, 0, 0, 0, { skip: 'y' });
      for (const t of [0, Math.PI]) pen.at(0, 1.45, 0, () => pen.quad([-0.44, 0, 0.06], [0.44, 0, 0.06], [0.44, 0.88, 0.06], [-0.44, 0.88, 0.06], pen.atlas.cell('acid')), t);
    }, Math.atan2(sx, sz) + R(-0.25, 0.25), 0, R(-0.12, 0.12));
  }
  // Boiling: rings of froth and fat bubbles, never taller than a shin
  for (let i = 0; i < (w * d) / 25; i++) {
    const x = R(-w / 2 + 1.2, w / 2 - 1.2), z = R(-d / 2 + 1.2, d / 2 - 1.2), r = R(0.2, 0.62);
    if (!free(x, z, 0.5)) continue;
    pen.ink('main', -0.46);
    flat(x, z, 0.03, 0, () => pen.shape(Array.from({ length: 9 }, (_, k): V2 => [Math.cos((k / 9) * Math.PI * 2) * r * 1.35, Math.sin((k / 9) * Math.PI * 2) * r * 1.35])));
    if (rnd() < 0.4) continue;
    pen.ink('accent', 0.34);
    pen.at(x, h, z, () => pen.lathe([[r, 0], [r * 0.88, r * 0.48], [r * 0.5, r * 0.87], [0.01, r]], 13, false));
  }
  // Islands of dead leaves
  for (let i = 0; i < (w * d) / 60; i++) {
    const x = R(-w / 2 + 1.5, w / 2 - 1.5), z = R(-d / 2 + 1.5, d / 2 - 1.5);
    if (free(x, z, 1)) puff(brush.at(x, h - 0.05, z, rnd() * 6), R(0.5, 1.3), 0.12, R(0.4, 0.9), rnd, -0.3, 0.45);
  }
};

