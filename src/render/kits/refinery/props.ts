import type { Breakable, Look, Prop, V3 } from '../types';
import { sides } from '../shapes';
import { Brush, between, blades, cap, clump, crawl, curve, frond, hoop, limb, onPipe, onShell, onWall, palm, section, shell, strands, taper } from './growth';

// Things that burst, and scenery you can run through.
// Everything breakable is painted cream over dark green. Nothing fixed is, so it reads as "shoot this".

/** Pressure tank. Lies along its longer side, or stands if it is taller than it is wide. */
const tank: Look = (pen, { w, h, d, rnd }) => {
  const brush = new Brush(pen), sign = pen.atlas.cell('acid'), hazard = pen.atlas.cell('hazard');
  if (h > Math.max(w, d)) {
    const s = section(w / 2 - 0.06, d / 2 - 0.06, 24, 3.6);
    shell(brush, s, [[0, 0.4], [0, h * 0.5]], { surface: 'accent', cell: () => 'tank1', tu: 6, value: 0 });
    shell(brush, s, [[0, h * 0.5], [0, h - 0.55]], { surface: 'accent', cell: () => 'tank3', tu: 6, value: 0 });
    shell(brush, s, [[0, h - 0.55], [0.25, h - 0.2], [0.8, h]], { surface: 'accent', value: 0.06 });
    pen.ink('accent', 0.1);
    cap(brush, s, h, 0.8);
    hoop(brush, s, 0, 0.42, 0.06, -0.36);
    hoop(brush, s, h * 0.5 - 0.1, 0.24, 0.07, -0.3);
    hoop(brush, s, h - 0.72, 0.18, 0.06, -0.3);
    sides(pen, w, d, () => {
      const y = h * 0.62, a = 0.62;
      pen.quad([-a, y, 0.02], [a, y, 0.02], [a, y + a * 2, 0.02], [-a, y + a * 2, 0.02], sign);
      pen.quad([-w * 0.3, h * 0.3, 0.02], [w * 0.3, h * 0.3, 0.02], [w * 0.3, h * 0.3 + 0.5, 0.02], [-w * 0.3, h * 0.3 + 0.5, 0.02], hazard);
      pen.ink('main', -0.3);
      for (const x of [-0.78, 0.78]) pen.box(0.16, h - 0.5, 0.1, (x * w) / 2, 0.2, -0.02, { skip: 'zyY' });
    });
    for (let i = 0; i < 4; i++) clump(brush, onShell(w / 2, d / 2, h - 0.4, 3.6), between(rnd, -5, 5), i < 2 ? h - 0.5 : 0.7, 0.9, 0.6, rnd, 1.7);
    return;
  }
  const long = w >= d, L = long ? w : d, W = long ? d : w, base = brush.at(0, 0, 0, long ? 0 : Math.PI / 2), lying = base.along(-L / 2, h / 2, 0), s = section(W / 2 - 0.05, h / 2 - 0.05, 22, 3);
  shell(lying, s, [[0.5, 0], [0.16, 0.14], [0, 0.42]], { surface: 'accent', value: -0.24 });
  shell(lying, s, [[0, 0.42], [0, L / 2]], { surface: 'accent', cell: () => 'tank0', tu: 6, value: 0.02 });
  shell(lying, s, [[0, L / 2], [0, L - 0.42]], { surface: 'accent', cell: () => 'tank2', tu: 6, value: 0.02 });
  shell(lying, s, [[0, L - 0.42], [0.16, L - 0.14], [0.5, L]], { surface: 'accent', value: -0.24 });
  pen.ink('accent', -0.36);
  cap(lying, s, 0, 0.5, true);
  pen.ink('accent', -0.36);
  cap(lying, s, L, 0.5);
  for (const y of [0.5, L - 0.72]) hoop(lying, s, y, 0.22, 0.05, -0.34);
  base.draw((p) => {
    // Cradles fill the corners a round tank leaves at the ground
    p.ink('main', -0.34);
    for (const x of [-1, 1]) p.box(0.7, h * 0.26, W, x * (L / 2 - 0.8), 0, 0, { bevel: 0.05, skip: 'y' });
    p.box(L - 1.2, 0.16, 0.24, 0, 0, W / 2 - 0.14, { skip: 'y' });
    p.box(L - 1.2, 0.16, 0.24, 0, 0, -W / 2 + 0.14, { skip: 'y' });
    p.ink('main', -0.26);
    p.cyl(0.42, 0.1, 0, h - 0.05, 0, 12);
    for (const turn of [0, Math.PI]) p.at(0, 0, 0, () => {
      const y = h * 0.5 - 0.5;
      p.quad([-0.5, y, W / 2 - 0.02], [0.5, y, W / 2 - 0.02], [0.5, y + 1, W / 2 - 0.02], [-0.5, y + 1, W / 2 - 0.02], sign);
      // Spokes on the dished end
      p.ink('accent', 0.3);
      p.at(L / 2 + 0.01, h / 2, 0, () => { for (let i = 0; i < 6; i++) p.at(0, 0, 0, () => p.box(0.05, h * 0.27, 0.01, 0, 0.12, 0, { skip: 'zyY' }), 0, 0, (i / 6) * Math.PI * 2); }, Math.PI / 2);
    }, turn);
  });
  if (rnd() < 0.75) clump(base, onPipe(L, h, W, 3), between(rnd, -1.4, 1.4), between(rnd, -0.8, 0.8), 1.1, 0.6, rnd, 1.6);
};

/** Drums of the stuff in the pools. */
const drums: Look = (pen, { w, h, d, rnd }) => {
  const nx = Math.max(1, Math.round(w / 0.95)), nz = Math.max(1, Math.round(d / 0.95)), r = Math.min(w / nx, d / nz) / 2 - 0.01, sign = pen.atlas.cell('acid');
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = (i + 0.5) * (w / nx) - w / 2, z = (k + 0.5) * (d / nz) - d / 2, tone = between(rnd, -0.05, 0.08);
    pen.at(x, 0, z, () => {
      pen.ink('accent', 0.08 + tone);
      pen.lathe([[r * 0.96, 0.03], [r * 0.96, h * 0.97]], 10, false);
      pen.ink('accent', -0.28);
      for (const y of [0, h * 0.32, h * 0.64]) pen.lathe([[r, y], [r, y + h * 0.07]], 10, false);
      pen.lathe([[r, h * 0.93], [r, h]], 10, false);
      pen.fan(Array.from({ length: 10 }, (_, j): V3 => [Math.sin((j / 10) * Math.PI * 2) * r, h, Math.cos((j / 10) * Math.PI * 2) * r]));
      pen.ink('main', -0.4);
      pen.cyl(0.07, 0.03, r * 0.45, h, 0.05, 7);
      for (const t of [0, 1, 2, 3]) pen.at(0, 0, 0, () => pen.quad([-0.17, h * 0.4, r + 0.004], [0.17, h * 0.4, r + 0.004], [0.17, h * 0.4 + 0.32, r + 0.004], [-0.17, h * 0.4 + 0.32, r + 0.004], sign), t * (Math.PI / 2));
    }, between(rnd, -0.3, 0.3));
  }
};

/** Barricade: two lengths of main stacked between posts. */
const barrier: Look = (pen, { w, h, d, rnd }) => {
  const long = w >= d, L = long ? w : d, W = long ? d : w, base = new Brush(pen).at(0, 0, 0, long ? 0 : Math.PI / 2), each = (h - 0.08) / 2, hazard = pen.atlas.cell('hazard');
  for (const k of [0, 1]) {
    const s = section(W / 2 - 0.05, each / 2, 16, 3.2), lying = base.along(-L / 2 + 0.03, 0.06 + each * (k + 0.5), 0);
    shell(lying, s, [[0, 0], [0, L - 0.06]], { surface: 'accent', value: k ? 0.12 : 0 });
    pen.ink('main', -0.5);
    cap(lying, s, 0, 0, true); pen.ink('main', -0.5); cap(lying, s, L - 0.06);
    for (const y of [L * 0.32, L * 0.62]) hoop(lying, s, y, 0.14, 0.03, -0.3);
  }
  base.draw((p) => {
    p.ink('main', -0.3);
    for (const x of [-1, 1]) p.box(0.26, h, W, x * (L / 2 - 0.32), 0, 0, { bevel: 0.04, skip: 'y' });
    for (const t of [0, Math.PI]) p.at(0, 0, 0, () => p.quad([-L * 0.3, h * 0.6, W / 2 - 0.03], [L * 0.3, h * 0.6, W / 2 - 0.03], [L * 0.3, h * 0.6 + 0.3, W / 2 - 0.03], [-L * 0.3, h * 0.6 + 0.3, W / 2 - 0.03], hazard), t);
  });
  if (rnd() < 0.6) clump(base, onPipe(L, h, W, 4), between(rnd, -1, 1), 0, 0.6, 0.45, rnd, 1.4);
};

/** Wooden crate with a cream lid, in case an arena wants one. */
const crate: Look = (pen, { w, h, d }) => {
  const t = Math.min(w, h, d) * 0.14;
  pen.ink('accent', -0.12);
  pen.box(w - 0.08, h - 0.04, d - 0.08, 0, 0.02, 0, { skip: 'y' });
  pen.ink('accent', 0.14);
  sides(pen, w, d, (l) => {
    for (const y of [0, h - t]) pen.box(l, t, 0.08, 0, y, -0.03, { skip: 'z' });
    for (const x of [-1, 1]) pen.box(t, h - t * 2, 0.08, x * (l / 2 - t / 2), t, -0.03, { skip: 'zyY' });
    pen.bar([-l / 2 + t, t, -0.04], [l / 2 - t, h - t, -0.04], t * 0.8, 0.06);
  });
};

export const breakables: Record<string, Breakable> = {
  tank: { draw: tank, chunks: 13, bits: 'metal' },
  drums: { draw: drums, chunks: 9, bits: 'metal' },
  barrier: { draw: barrier, chunks: 8, bits: 'metal' },
  crate: { draw: crate, chunks: 8, bits: 'concrete' },
};

/** A curtain hung over an edge. Drawn on both sides of it, because the wall hides whichever half is inside. */
const vines: Prop = (pen, { rnd }) => {
  const brush = new Brush(pen);
  for (const turn of [0, Math.PI]) {
    const b = brush.at(0, 0, 0, turn);
    // Leaves sit a hand further out than the walls' own, or the two would flicker
    for (let i = 0; i < 5; i++) clump(b.at(0, 0, 0.16), onWall(4, 0.05), -2.6 + i * 1.3 + between(rnd, -0.3, 0.3), between(rnd, -0.6, 0) + 0.01, between(rnd, 0.9, 1.3), between(rnd, 0.5, 0.8), rnd, 1.6);
    strands(b, -3.2, 3.2, 0, 0.3, 4.6, rnd, 0.45);
    for (const x of [-1.8, 0.4, 2.3]) limb(b, curve([[x, 0.1, -0.5], [x + 0.1, 0.05, 0.2], [x + between(rnd, -0.5, 0.5), -2, 0.26], [x + between(rnd, -0.9, 0.9), -4.4, 0.22]], 8), taper(0.15, 0.05), { seg: 5, value: -0.02 });
  }
};

/** Sprawling roots, shin-high: nothing here has collision, so nothing may look as if it does. */
const roots: Prop = (pen, { rnd }) => {
  const brush = new Brush(pen);
  // A run of them all heading the same way, crossing, instead of a star
  for (let i = 0; i < 6; i++) crawl(brush.at(between(rnd, -2.6, -1), 0, -1.6 + i * 0.65, between(rnd, -0.5, 0.5)), between(rnd, 4, 7), between(rnd, 0.17, 0.32), rnd, 2, between(rnd, -0.12, 0.06));
    for (let i = 0; i < 4; i++) { const a = rnd() * 6.3, r = between(rnd, 1, 2.6); blades(brush.at(Math.cos(a) * r, 0, Math.sin(a) * r), 7, between(rnd, 0.8, 1.5), rnd); }
};

const ferns: Prop = (pen, { rnd }) => {
  const brush = new Brush(pen);
  palm(brush, 9, 2.4, rnd, 0.14);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + rnd(), r = between(rnd, 1.4, 2.8), b = brush.at(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (i % 2) palm(b, 7, between(rnd, 1.2, 1.9), rnd, 0.1); else blades(b, 9, between(rnd, 1, 1.7), rnd);
  }
};

/** Hand wheel on a thin riser. */
const valve: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.36);
  pen.cyl(0.42, 0.08, 0, 0, 0, 12);
  pen.lathe([[0.12, 0], [0.12, 0.62], [0.2, 0.66], [0.2, 0.84], [0.08, 0.9], [0.08, 1.1]], 9);
  pen.at(0, 1.12, 0, () => {
    pen.ink('accent', 0.2);
    pen.one(() => {
      const at = (i: number): V3 => [Math.cos((i / 12) * Math.PI * 2) * 0.46, 0, Math.sin((i / 12) * Math.PI * 2) * 0.46];
      for (let i = 0; i < 12; i++) pen.bar(at(i), at(i + 1), 0.08);
      for (let i = 0; i < 3; i++) pen.bar(at(i * 2), at(i * 2 + 6), 0.06);
    });
  }, 0, 0.18);
  const b = new Brush(pen);
  limb(b, [[0.5, 0, 0.1], [0.14, 0.25, 0.12], [-0.12, 0.45, 0.1], [-0.1, 0.65, -0.14], [0.14, 0.8, -0.1]], taper(0.05, 0.02), { seg: 4, cell: null, value: -0.1 });
  for (let i = 0; i < 3; i++) frond(b.at(0.3, 0, 0, i * 2 + rnd()), 0.7, 0.04, 0.9, rnd, -0.1, true);
};

export const props: Record<string, Prop> = { vines, roots, ferns, valve };
