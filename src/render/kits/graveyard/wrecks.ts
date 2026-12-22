import type { Pen } from '../pen';
import { sides } from '../shapes';
import type { Look, LookContext, V2, V3 } from '../types';
import { along, bellows, between, boss, dusting, plated, slots, socket, type Rnd } from './steel';

// Dead titans as buildings. Holes are in the accent ink, whose darkest tone stays black in full sun.
// Every one fills its collision box: only edges are
// cut, and everything round or deep is drawn on the surface.

/** Bolted-on armour with a slanted edge, on a wall that faces +z. */
function patch(pen: Pen, x0: number, x1: number, y0: number, y1: number, slant: number, value: number, out = 0.12): void {
  pen.ink('main', value);
  pen.slab([[x0, y0], [x1, y0], [x1 + slant, y1], [x0 + slant, y1]], -0.02, out);
}

/** Where a limb was torn off, on a wall that faces +z: black, ragged, wires hanging out. */
function hole(pen: Pen, x: number, y: number, r: number, rnd: Rnd): void {
  socket(pen, x, y, r, rnd, 5);
  pen.ink('main', -0.02);
  const bone: V2[] = [];
  for (let i = 0; i < 9; i++) { const g = (i / 9) * 6.283, k = r * (i % 2 ? 0.2 : between(rnd, 0.28, 0.4)); bone.push([x + Math.cos(g) * k, y + Math.sin(g) * k]); }
  pen.slab(bone, 0, 0.12);
}

/** Chest and back plates, face down in the sand. An empty shoulder at either end. */
export const torso: Look = (pen, { w, h, d, rnd }) => {
  const bevel = Math.min(1.25, h * 0.17);
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel: 0.7, crown: bevel, rooted: true });
  along(pen, w, d, (l, wide) => sides(pen, l, wide, (len, side) => {
    const a = len / 2 - 0.7, top = h - bevel;
    if (side % 2) {
      // The shoulder: arm gone, cables torn, one plate still arching over the hole
      const r = Math.min(h * 0.29, a * 0.62), y = h * 0.42, out = Math.min(r * 1.5, a), arch: V2[] = [];
      for (let k = 0; k <= 8; k++) { const g = -0.45 + (k / 8) * (Math.PI + 0.9); arch.push([Math.cos(g) * out, y + Math.sin(g) * out]); }
      for (let k = 8; k >= 0; k--) { const g = -0.45 + (k / 8) * (Math.PI + 0.9); arch.push([Math.cos(g) * r * 1.12, y + Math.sin(g) * r * 1.12]); }
      pen.ink('main', -0.08);
      pen.slab(arch, -0.02, 0.12);
      hole(pen, 0, y, r, rnd);
      for (const s of [-1, 1]) boss(pen, s * out * 0.82, y + out * 0.5, 0.16, 0.12, 0.18);
      return;
    }
    // A carapace of curved bands, black between them. One has been torn away.
    const n = Math.max(4, Math.round(len / 1.9)), s = (a * 2) / n, open = 1 + Math.floor(rnd() * (n - 2)), waist = h * between(rnd, 0.36, 0.44);
    pen.ink('accent', -0.5);
    pen.quad([-a, 0, 0.012], [a, 0, 0.012], [a, top, 0.012], [-a, top, 0.012]);
    const band = (x0: number, x1: number, y0: number, y1: number, v: number) => {
      const bow = (x: number, y: number) => x * (0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, (y / top) * 0.9 + 0.1))), out: V2[] = [];
      for (let k = 0; k <= 4; k++) out.push([bow(x1, y0 + ((y1 - y0) * k) / 4), y0 + ((y1 - y0) * k) / 4]);
      for (let k = 4; k >= 0; k--) out.push([bow(x0, y0 + ((y1 - y0) * k) / 4), y0 + ((y1 - y0) * k) / 4]);
      pen.ink('main', v);
      pen.slab(out, 0, 0.13);
    };
    for (let i = 0; i < n; i++) {
      const x0 = -a + i * s + 0.13, x1 = x0 + s - 0.26;
      if (i === open) { for (let k = 0; k < 4; k++) { pen.ink('main', -0.04); pen.bar([x0 * 0.97 - 0.2, h * (0.16 + k * 0.15), 0.05], [x1 * 0.97 + 0.2, h * (0.2 + k * 0.15), 0.05], 0.17, 0.1, true); } continue; }
      band(x0, x1, waist + 0.12, top, i % 2 ? -0.1 : -0.2);
      band(x0, x1, 0, waist - 0.12, i % 2 ? -0.24 : -0.16);
      if (i % 2) boss(pen, (x0 + x1) * 0.49, top - 0.5, 0.13, 0.12, 0.18);
    }
  }));
  // The spine shows along the top. Low enough to run over.
  along(pen, w, d, (l) => {
    for (let x = -l / 2 + bevel + 0.6; x < l / 2 - bevel - 0.4; x += 1.5) { pen.ink('main', -0.02); pen.box(1.05, 0.13, 1.5, x, h, 0, { bevel: 0.1, skip: 'y' }); }
  });
  dusting(pen, w - bevel * 2, d - bevel * 2, h, rnd, 1.2);
};

/** A titan's head. The face looks along -x, which is where players come from. */
export const skull: Look = (pen, { w, h, d, rnd }) => {
  const bevel = Math.min(1, w * 0.13), crown = Math.min(1.25, h * 0.17);
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel, crown, rooted: true });
  sides(pen, w, d, (len, side) => {
    const a = len / 2 - bevel * 0.9, u = Math.min(len, h);
    if (side === 3) {
      // Goggles under one heavy brow, over a grille with teeth
      const r = u * 0.2, ex = Math.min(a - r * 0.9, len * 0.25), ey = h * 0.55;
      pen.ink('main', -0.4);
      pen.shape([[-a, ey - r * 1.15], [a, ey - r * 1.15], [a, ey + r * 1.1], [-a, ey + r * 1.1]], 0.02);
      for (const s of [-1, 1]) {
        pen.at(s * ex, ey, 0.02, () => {
          pen.ink('main', 0.02);
          pen.lathe([[r, -0.02], [r, 0.08], [r * 0.9, 0.14], [r * 0.74, 0.14], [r * 0.7, 0.03]], 18, false);
          pen.ink('accent', -0.5);
          pen.lathe([[r * 0.72, 0.02], [r * 0.7, 0.03]], 18);
        }, 0, Math.PI / 2);
        // A crack of light on dead glass
        pen.ink('main', 0.16);
        pen.shape([[s * ex - r * 0.42, ey + r * 0.1], [s * ex - r * 0.2, ey + r * 0.44], [s * ex - r * 0.02, ey + r * 0.5], [s * ex - r * 0.3, ey]], 0.07);
        // Cheeks
        pen.ink('main', -0.18);
        pen.slab([[s * a, h * 0.06], [s * a, ey - r * 1.1], [s * u * 0.2, ey - r * 1.5], [s * u * 0.24, h * 0.06]], -0.02, 0.1);
      }
      pen.ink('main', -0.04);
      pen.slab([[-a - 0.1, ey + r * 1.05], [0, ey + r * 0.62], [a + 0.1, ey + r * 1.05], [a + 0.1, ey + r * 1.75], [0, ey + r * 1.45], [-a - 0.1, ey + r * 1.75]], -0.02, 0.16);
      const mw = u * 0.36, my = h * 0.05, mh = ey - r * 1.1 - my;
      pen.ink('main', -0.12);
      pen.slab([[-mw / 2, my], [mw / 2, my], [mw * 0.62, my + mh * 0.55], [mw * 0.34, my + mh + r * 0.7], [-mw * 0.34, my + mh + r * 0.7], [-mw * 0.62, my + mh * 0.55]], -0.02, 0.15);
      pen.ink('accent', -0.5);
      pen.one(() => { for (let i = 0; i < 5; i++) { const x = ((i - 2) * mw) / 5.4; pen.quad([x - mw * 0.055, my + mh * 0.12, 0.165], [x + mw * 0.055, my + mh * 0.12, 0.165], [x + mw * 0.055, my + mh * 0.72, 0.165], [x - mw * 0.055, my + mh * 0.72, 0.165]); } });
      return;
    }
    if (side === 1) {
      // Where the neck came out
      socket(pen, 0, h * 0.36, Math.min(a, h * 0.36) * 0.8, rnd, 5);
      slots(pen, 0, h * 0.7, a, h * 0.08, 3);
      return;
    }
    // Profile: ear, jaw hinge, cheek guard. `f` points at the face.
    const f = side ? 1 : -1;
    socket(pen, f * -len * 0.06, h * 0.55, u * 0.2, rnd);
    pen.ink('main', -0.12);
    pen.slab([[f * a, h * 0.08], [f * a, h * 0.42], [f * len * 0.14, h * 0.36], [f * -len * 0.02, h * 0.24], [f * -len * 0.02, h * 0.08]], -0.02, 0.12);
    pen.slab([[f * a, h * 0.7], [f * a, h * 0.8], [f * -a * 0.7, h * 0.8], [f * -a * 0.7, h * 0.75]], -0.02, 0.1);
    boss(pen, f * len * 0.06, h * 0.17, u * 0.05, 0.08, 0.16);
    slots(pen, f * -a * 0.72, h * 0.16, len * 0.16, h * 0.2, 4);
  });
  // A crest from brow to neck
  pen.ink('main', 0.02);
  pen.box(w - crown * 2, 0.14, d * 0.16, 0, h, 0, { bevel: 0.1, skip: 'y' });
  for (const s of [-1, 1]) { pen.ink('main', -0.1); pen.box(w * 0.5, 0.1, d * 0.12, w * 0.05, h, s * d * 0.26, { bevel: 0.08, skip: 'y' }); }
  dusting(pen, w - crown * 2, d - crown * 2, h + 0.02, rnd);
};

/** Half of a limb's cross-section, foot to crown, as shares of its half width and height. */
const ARCH: readonly V2[] = [[0.92, 0], [1, 0.3], [1, 0.58], [0.94, 0.79], [0.79, 0.93], [0.5, 1]];
const OVER: readonly V2[] = [...ARCH, ...[...ARCH].reverse().map(([x, y]): V2 => [-x, y])];
/** The section at x, seen along the limb. `out` grows it on every side. */
const hoop = (x: number, w: number, h: number, out = 0): V3[] => OVER.map(([k, y]) => [x, y * h + (y > 0.5 ? out : 0), -k * (w / 2 + out)]);

/** A closed shape along x. Each station is [x, width, height]. */
function bone(pen: Pen, stations: readonly V3[], value: number): void {
  const rings = stations.map(([x, w, h]) => hoop(x, w, h));
  pen.one(() => {
    pen.ink('main', value);
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i + 1 < OVER.length; i++) pen.quad(rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i]);
    pen.fan([...rings[0]].reverse());
    pen.fan(rings[rings.length - 1]);
  });
}

/**
 * A plate bent over a limb along x, its lower edge hanging low at the joints and arching up between them.
 * Each station is [x, width, height, how high the lower edge is as a share of the height].
 */
function shell(pen: Pen, stations: readonly (readonly [number, number, number, number])[], rnd: Rnd, value = -0.14): void {
  const rings = stations.map(([x, w, h, edge]) => {
    const half: V2[] = [[1, edge], [0.99, Math.max(edge + 0.06, 0.62)], ...ARCH.slice(3)];
    return [...half, ...[...half].reverse().map(([k, y]): V2 => [-k, y])].map(([k, y]): V3 => [x, y * h, (-k * w) / 2]);
  });
  const n = rings[0].length;
  pen.one(() => {
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i + 1 < n; i++) {
      const [p, q] = [rings[k], rings[k + 1]], flat = i === 0 || i === n - 2 || i === (n - 2) / 2;
      pen.ink('main', value + (i === 2 || i === n - 4 ? 0.07 : 0));
      pen.quad(p[i], p[i + 1], q[i + 1], q[i], flat ? pen.atlas.cell(`rust${Math.floor(rnd() * 6)}`) : undefined);
    }
    // Its thickness: along the lower edges, and at both ends
    pen.ink('main', -0.42);
    const tuck = ([x, y, z]: V3, t: number): V3 => [x, y - (y > stations[0][2] * 0.7 ? t : 0), z - Math.sign(z) * t];
    for (let k = 0; k + 1 < rings.length; k++) { const [p, q] = [rings[k], rings[k + 1]]; pen.quad(tuck(p[0], 0.4), p[0], q[0], tuck(q[0], 0.4)); pen.quad(tuck(q[n - 1], 0.4), q[n - 1], p[n - 1], tuck(p[n - 1], 0.4)); }
    for (let i = 0; i + 1 < n; i++) { const p = rings[0], q = rings[rings.length - 1]; pen.quad(p[i + 1], p[i], tuck(p[i], 0.4), tuck(p[i + 1], 0.4)); pen.quad(q[i], q[i + 1], tuck(q[i + 1], 0.4), tuck(q[i], 0.4)); }
  });
}

/** The ribbed tendon inside a limb, seen under its armour and bare at the joints. */
function gristle(pen: Pen, x0: number, x1: number, w: number, h: number, inset = 0.16): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.5)), s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const k = i % 2 ? inset : inset + 0.18, a = hoop(x0 + i * s, w - k * 2, h - k), b = hoop(x0 + (i + 1) * s, w - k * 2, h - k);
    pen.ink('accent', i % 2 ? -0.24 : -0.36);
    pen.one(() => {
      for (let j = 0; j + 1 < OVER.length; j++) pen.quad(a[j], a[j + 1], b[j + 1], b[j]);
      if (i % 2 || !i) pen.fan([...a].reverse());
      if (i % 2 || i === n - 1) pen.fan(b);
    });
  }
}

/** Knuckle guard: a shield bent over a joint at x, reaching `back` and `on` metres along the limb and tapering down both sides. */
function hood(pen: Pen, x: number, back: number, on: number, w: number, h: number, value = 0.02): void {
  const pts = [[1, 0.22] as V2, ...OVER.slice(2, -2), [-1, 0.22] as V2], mid = (pts.length - 1) / 2;
  const at = (i: number, along: number, out: number): V3 => {
    const [k, y] = pts[i], t = Math.abs(i - mid) / mid, far = Math.sqrt(1 - t * t * 0.86);
    return [x + along * far, y * h + (y > 0.5 ? out : 0), -k * (w / 2 + out)];
  };
  const rows: [number, number][] = [[-back, 0.02], [-back * 0.55, 0.13], [on * 0.45, 0.15], [on, 0.12], [on, -0.55]];
  pen.one(() => {
    for (let r = 0; r + 1 < rows.length; r++) {
      pen.ink('main', r === 3 ? -0.45 : value - (r === 0 ? 0.1 : 0));
      for (let i = 0; i + 1 < pts.length; i++) pen.quad(at(i, ...rows[r]), at(i + 1, ...rows[r]), at(i + 1, ...rows[r + 1]), at(i, ...rows[r + 1]));
    }
    // The cut edge along the bottom of each side
    pen.ink('main', -0.45);
    for (const i of [0, pts.length - 1]) { const p = at(i, -back, 0.12), q = at(i, on, 0.12), p1 = at(i, -back, -0.05), q1 = at(i, on, -0.05); if (i) pen.quad(q1, p1, p, q); else pen.quad(p1, q1, q, p); }
  });
}

/** The last bone of a finger: it bends down into the sand and ends in a pale thimble with a nail. */
function fingertip(pen: Pen, x0: number, x1: number, w: number, h: number, rnd: Rnd): void {
  const cap = Math.min(3.8, (x1 - x0) * 0.7), c = x1 - cap;
  gristle(pen, x0, c, w * 0.92, h);
  shell(pen, [[x0 + 0.3, w * 0.96, h, 0.26], [c - 0.45, w * 0.9, h, 0.2]], rnd);
  // Rounded off like the end of an egg, down to a blunt point
  const round = (t: number, low: number) => low + (1 - low) * Math.pow(1 - t * t * t, 0.6);
  const tip = [0, 0.3, 0.5, 0.66, 0.79, 0.89, 0.96, 1].map((t): V3 => [c + cap * t, w * 0.93 * round(t, 0.2), h * round(t, 0.2)]);
  bone(pen, tip, 0.06);
  // The nail follows the bend, so it shows from the front as well as from above
  const nail = tip.slice(1, 6).map(([x, , y], i): V3 => [x + (i ? 0.05 : -0.2), y + 0.06, w * [0.19, 0.23, 0.23, 0.2, 0.13][i]]);
  pen.one(() => {
    for (let i = 0; i + 1 < nail.length; i++) {
      const [xa, ya, a] = nail[i], [xb, yb, b] = nail[i + 1];
      pen.ink('main', -0.34);
      pen.quad([xa, ya, a], [xb, yb, b], [xb, yb, -b], [xa, ya, -a]);
      for (const s of [1, -1]) { const e = [[xa, ya - 0.14, s * a], [xb, yb - 0.14, s * b], [xb, yb, s * b], [xa, ya, s * a]] as V3[]; pen.fan(s > 0 ? e : e.reverse()); }
    }
  });
}

/**
 * One piece of a giant's finger lying along x with its tip at +x: ribbed tendon under a waisted plate,
 * and at its end either half of the next knuckle or, on the last piece, a joint and the fingertip.
 */
function finger(pen: Pen, l: number, w: number, h: number, last: boolean, rnd: Rnd): void {
  const a = -l / 2, b = l / 2, root = a + 1.3, end = last ? a + l * 0.48 : b - 2.6, stop = last ? end + 2 : b, at = (t: number) => root + (end - root) * t;
  gristle(pen, a, stop, w * 0.9, h * 0.95);
  shell(pen, [[root, w * 0.99, h, 0.24], [at(0.14), w * 0.96, h * 0.99, 0.36], [at(0.32), w * 0.91, h * 0.965, 0.5], [at(0.55), w * 0.89, h * 0.95, 0.54], [at(0.78), w * 0.91, h * 0.965, 0.44], [end, w * 0.98, h * 0.99, 0.22]], rnd);
  hood(pen, a + 1.2, 1.15, 1.9, w * 0.99, h);
  if (last) { fingertip(pen, stop, b, w * 0.98, h, rnd); hood(pen, end + 1, 2, 1.6, w * 0.97, h); }
  else hood(pen, b - 1.6, 2.4, 1.55, w * 0.99, h);
  // Torn joints at the ends you can walk up to
  for (const turn of last ? [-1] : [1, -1]) pen.at(turn * (l / 2 - 0.02), 0, 0, () => stump(pen, h * 0.96, w * 0.96, rnd), turn * (Math.PI / 2));
}

/** Which way a lying finger points: along local +z or -z, and whether another piece follows. The palm or the piece before lies at its root. */
function pointing(l: number, occupied: LookContext['occupied']): { tip: 1 | -1; last: boolean } {
  const near = (s: number) => [1, 2.5, 4, 6.9].some((gap) => occupied(0, 1, s * (l / 2 + gap)));
  const [behind, ahead] = [near(1), near(-1)];
  return { tip: ahead && !behind ? 1 : -1, last: !(ahead && behind) };
}

/** Where a limb was torn through, on a wall that faces +z: hollow armour, a splintered bone, wires. The shape is the limb's own, because anything round here reads as a wheel. */
function stump(pen: Pen, h: number, w: number, rnd: Rnd): void {
  if (h < 1.8) return slots(pen, 0, h * 0.3, w * 0.6, h * 0.35, 2);
  const outline = (k: number): V2[] => OVER.map(([x, y]) => [(x * w * k) / 2, y * h * k]);
  pen.ink('accent', -0.5);
  pen.shape(outline(0.84), 0.012);
  // Splinters of the shell still stand round the edge
  pen.ink('main', -0.2);
  const rim = outline(0.86), inner = outline(0.68);
  pen.one(() => { for (let i = 1; i + 2 < rim.length; i++) if (rnd() < 0.7) pen.shape([rim[i], rim[i + 1], inner[rnd() < 0.5 ? i : i + 1]], 0.05); });
  const bone: V2[] = [[-w * 0.17, 0], [w * 0.15, 0]];
  for (let i = 0; i <= 6; i++) bone.push([w * (0.17 - i * 0.056), h * (i % 2 ? between(rnd, 0.24, 0.34) : between(rnd, 0.42, 0.56))]);
  pen.ink('main', -0.02);
  pen.slab(bone, 0, 0.12);
  pen.ink('accent', -0.05);
  for (let i = 0; i < 5; i++) { const x = (rnd() - 0.5) * w * 0.56, y = h * between(rnd, 0.5, 0.74), l = y * between(rnd, 0.4, 0.8); pen.tube([[x, y, 0], [x + 0.1, y - l * 0.3, 0.3], [x + (rnd() - 0.5) * 0.7, y - l * 0.75, 0.32], [x + (rnd() - 0.5), y - l, 0.2]], 0.07, 4); }
}

/** An arm raised out of the sand, fist closed. The knuckles face -x. */
function fist(pen: Pen, w: number, h: number, d: number, rnd: Rnd): void {
  const top = Math.min(3.6, h * 0.38), wrist = 0.7, fore = h - top - wrist, a = w / 2;
  plated(pen, w, fore, d, 0, 0, 0, rnd, { bevel: 0.5, rooted: true });
  sides(pen, w, d, (l) => {
    // A long guard up each side of the forearm, held by two straps
    pen.ink('main', -0.1);
    pen.slab([[-l * 0.3, 0], [l * 0.3, 0], [l * 0.36, fore * 0.62], [0, fore * 0.94], [-l * 0.36, fore * 0.62]], -0.02, 0.1);
    pen.ink('main', -0.27);
    pen.slab([[-l * 0.16, 0], [l * 0.16, 0], [l * 0.2, fore * 0.56], [0, fore * 0.76], [-l * 0.2, fore * 0.56]], 0.08, 0.13);
    patch(pen, -l / 2 + 0.4, l / 2 - 0.4, fore * 0.2, fore * 0.2 + 0.5, 0, -0.02, 0.15);
  });
  for (let i = 0; i < 4; i++) { pen.ink('accent', i % 2 ? 0.05 : -0.25); const k = i % 2 ? 0.3 : 0.6; pen.box(w - k, wrist / 4, d - k, 0, fore + (i * wrist) / 4, 0, { skip: 'yY' }); }
  // Back of the hand, then four fingers folded over the front: knuckle, middle joint, and tips tucked under the thumb
  const y = h - top, deep = Math.min(1.7, w * 0.42), each = d / 4;
  plated(pen, w - deep, top, d, deep / 2, y, 0, rnd, { bevel: 0.5, edge: -0.08 });
  for (let f = 0; f < 4; f++) {
    const z = -d / 2 + (f + 0.5) * each, wide = each - 0.12, x = -a + deep / 2, low = top * 0.4;
    plated(pen, deep, top - low - 0.06, wide, x, y + low + 0.06, z, rnd, { bevel: 0.32, edge: 0.06 });
    plated(pen, deep - 0.1, low, wide, x + 0.05, y, z, rnd, { bevel: 0.24, edge: -0.12 });
  }
  pen.at(-a, 0, 0, () => {
    pen.ink('main', 0);
    pen.slab([[-d * 0.47, y + 0.1], [-d * 0.47, y + top * 0.42], [d * 0.05, y + top * 0.52], [d * 0.24, y + top * 0.42], [d * 0.24, y + top * 0.2], [d * 0.02, y + top * 0.08]], -0.1, 0.14);
    pen.ink('main', -0.3);
    pen.quad([-d * 0.12, y + top * 0.12, 0.146], [-d * 0.08, y + top * 0.12, 0.146], [-d * 0.08, y + top * 0.48, 0.146], [-d * 0.12, y + top * 0.48, 0.146]);
  }, -Math.PI / 2);
  pen.at(a, 0, 0, () => { for (let f = 0; f < 4; f++) boss(pen, (f - 1.5) * each, h - 0.85, 0.3, -0.05, 0.12); patch(pen, -d * 0.36, d * 0.36, y + top * 0.12, y + top * 0.6, 0, -0.12); }, Math.PI / 2);
}

/** One armoured sleeve of an arm, x0 to x1: thick at the elbow, narrow in the middle, with one long guard on top. */
function sleeve(pen: Pen, x0: number, x1: number, h: number, w: number, rnd: Rnd): void {
  const l = x1 - x0;
  if (h < 2) { plated(pen, l, h, w, (x0 + x1) / 2, 0, 0, rnd, { bevel: Math.min(0.5, l * 0.2), crown: Math.min(h * 0.27, w * 0.24) }); return; }
  gristle(pen, x0, x1, w * 0.93, h * 0.98);
  shell(pen, [[x0, w * 0.99, h, 0.16], [x0 + l * 0.2, w * 0.96, h * 0.99, 0.32], [x0 + l * 0.5, w * 0.91, h * 0.97, 0.42], [x0 + l * 0.8, w * 0.95, h * 0.985, 0.32], [x1, w * 0.99, h, 0.16]], rnd);
  if (l < 3) return;
  pen.ink('main', -0.02);
  const a = w * 0.2, m0 = x0 + l * 0.2, m1 = x0 + l * 0.8;
  pen.at(0, h, 0, () => pen.slab([[m0, -a], [m1 - a, -a * 0.8], [m1, 0], [m1 - a, a * 0.8], [m0, a]], -0.08, 0.1), 0, -Math.PI / 2);
}

/** An arm, a leg or a finger. Upright ones are raised fists, long ones lie where they fell. */
export const limb: Look = (pen, { w, h, d, rnd, occupied }) => {
  if (h > Math.max(w, d) * 1.5) return fist(pen, w, h, d, rnd);
  if (h > 4 && d > w && d > 12 && d < 22) {
    const { tip, last } = pointing(d, occupied);
    pen.at(0, 0, 0, () => finger(pen, d, w, h, last, rnd), (tip * -Math.PI) / 2);
    dusting(pen, w * 0.4, d - 5, h + 0.02, rnd, 0.6);
    return;
  }
  along(pen, w, d, (l, wide) => {
    const rooted = h > 2, gap = Math.min(2, h * 0.4, l * 0.24);
    const n = Math.max(1, Math.round((l + gap) / (rooted ? 15 : 9)));
    // Short pieces keep half a joint at one end, long ones a whole one between sleeves
    const each = n === 1 ? l - gap : (l - gap * (n - 1)) / n;
    for (let i = 0, x = -l / 2; i < n; i++, x += each + gap) {
      sleeve(pen, x, x + each, h, wide, rnd);
      if (i === n - 1 && n > 1) continue;
      if (!rooted) { bellows(pen, x + each, x + each + gap, h, wide, Math.min(0.2, h * 0.08), false); continue; }
      gristle(pen, x + each, x + each + gap, wide, h);
      if (n > 1) hood(pen, x + each + gap / 2, gap * 1.1, gap * 1.1, wide * 0.99, h);
      else hood(pen, x + each, Math.min(each * 0.4, 1.6), gap * 0.8, wide * 0.99, h);
    }
    for (const turn of n === 1 ? [-1] : [1, -1]) pen.at(turn * l * 0.5, 0, 0, () => stump(pen, h, wide, rnd), turn * (Math.PI / 2));
  });
  const c = Math.min(1.25, h * 0.27, Math.min(w, d) * 0.24) * 2;
  dusting(pen, w - c, d - c, h + 0.02, rnd, h > 2 ? 1 : 0.6);
};

/** A hand lying flat, fingers along +x. */
export const hand: Look = (pen, { w, h, d, rnd }) => {
  const back = w * 0.46, cuff = w * 0.12;
  bellows(pen, -w / 2, -w / 2 + cuff, h, d * 0.86, 0.2);
  plated(pen, back - cuff, h, d, -w / 2 + (back + cuff) / 2, 0, 0, rnd, { bevel: 0.55, crown: 0.7, rooted: true });
  pen.at(-w / 2 + (back + cuff) / 2, h, 0, () => { pen.ink('main', -0.02); pen.box((back - cuff) * 0.6, 0.12, d * 0.5, 0, 0, 0, { bevel: 0.09, skip: 'y' }); });
  const each = d / 4, x0 = -w / 2 + back, l = w - back;
  for (let f = 0; f < 4; f++) {
    const z = -d / 2 + (f + 0.5) * each, wide = each - 0.26, reach = f === 0 || f === 3 ? 0.14 : 0;
    const a = l * 0.46, c = 0.4;
    pen.at(x0, 0, z, () => {
      bellows(pen, 0, c, h, wide, 0.12);
      plated(pen, a - c, h, wide, (a + c) / 2, 0, 0, rnd, { bevel: 0.3, rooted: true });
      bellows(pen, a, a + c, h, wide, 0.12);
      plated(pen, l - a - c - reach, h - 0.05, wide, (a + c + l - reach) / 2, 0, 0, rnd, { bevel: 0.42, crown: 0.75, rooted: true, edge: 0.04 });
    });
  }
  dusting(pen, w * 0.5, d - 1.5, h + 0.02, rnd, 0.6);
};

/** A pad of the palm: a plate cut to an outline seen from above, x along the hand and z across it. */
function pad(pen: Pen, h: number, outline: readonly V2[], value: number, rnd: Rnd): void {
  pen.at(0, h, 0, () => {
    const out = outline.map(([x, z]): V2 => [x, -z]);
    pen.ink('main', value);
    pen.slab(out, -0.05, 0.13);
    // Wear, in the dry strokes everything here is worn with
    const xs = outline.map((p) => p[0]), zs = outline.map((p) => -p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, rx = (Math.max(...xs) - Math.min(...xs)) * 0.3, rz = (Math.max(...zs) - Math.min(...zs)) * 0.3;
    pen.ink('main', -0.45);
    pen.one(() => { for (let i = 0; i < 9; i++) { const x = cx + between(rnd, -rx, rx), z = cz + between(rnd, -rz, rz), l = between(rnd, 1.2, 3.2), t = between(rnd, 0.03, 0.07); pen.shape([[x, z], [x + l, z + l * 0.25 - t], [x + l * 0.7, z + l * 0.25 + t]], 0.135); } });
  }, 0, -Math.PI / 2);
}
/** An outline with its corners rounded off by `r`. */
function rounded(points: readonly V2[], r: number): V2[] {
  return points.flatMap((p, i) => {
    const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
    const toward = (q: V2): V2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l * 0.45) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    const s = toward(a), e = toward(b);
    return [0, 0.25, 0.5, 0.75, 1].map((t): V2 => [0, 1].map((n) => (1 - t) * (1 - t) * s[n] + 2 * t * (1 - t) * p[n] + t * t * e[n]) as unknown as V2);
  });
}

/** The giant's open palm: the ball of the thumb, the heel, and a pad at the root of each finger, with the wrist torn off at -x. */
export const palm: Look = (pen, { w, h, d, rnd }) => {
  const a = w / 2, b = d / 2;
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel: 1.3, crown: 1, rooted: true, edge: -0.08 });
  pen.ink('accent', -0.5);
  pen.quad([-a + 1, h + 0.01, b - 1], [a - 1, h + 0.01, b - 1], [a - 1, h + 0.01, -b + 1], [-a + 1, h + 0.01, -b + 1]);
  // Outlines as shares of the hand. The gaps between them are the lines a fortune teller reads.
  const cut = (value: number, r: number, ...p: V2[]) => pad(pen, h, rounded(p.map(([x, z]): V2 => [x * (a - 0.9), z * (b - 0.9)]), r), value, rnd);
  cut(-0.02, 5, [-1, 0.12], [-0.45, 0.1], [0.12, 0.42], [0.34, 0.8], [0.34, 1], [-1, 1]);
  cut(-0.12, 5, [-1, 0.07], [-0.5, 0.05], [-0.02, -0.2], [0.3, -0.5], [0.3, -1], [-1, -1]);
  cut(-0.18, 2.5, [-0.38, 0.05], [0.04, -0.17], [0.34, -0.47], [0.5, -0.48], [0.5, 0.46], [0.34, 0.74], [0.17, 0.4]);
  for (let f = 0; f < 4; f++) { const z = (f - 1.5) / 2; cut(f % 2 ? -0.04 : 0.04, 2.2, [0.54, z - 0.225], [1, z - 0.24], [1, z + 0.24], [0.54, z + 0.225]); }
  sides(pen, w, d, (l, side) => {
    if (side === 1) return; // the fingers grow here
    // Flesh of the hand: long plates that overlap like the segments of a grub
    const n = side === 3 ? 6 : 4, s = (l - 3) / n;
    for (let i = 0; i < n; i++) {
      const x0 = -l / 2 + 1.5 + i * s, bow = (t: number) => h * (0.62 + 0.2 * Math.sin(Math.PI * t)), out: V2[] = [[x0 + 0.1, 0], [x0 + s - 0.25, 0]];
      for (let k = 5; k >= 0; k--) out.push([x0 + 0.1 + ((s - 0.35) * k) / 5 + 0.4 * Math.sin((Math.PI * k) / 5), bow(k / 5)]);
      pen.ink('main', i % 2 ? -0.1 : -0.2);
      pen.slab(out, -0.02, 0.13);
    }
    // Where the forearm came off: torn open either side of the way up
    if (side === 3) for (const x of [-l * 0.33, l * 0.33]) pen.at(x, 0, 0.13, () => stump(pen, h * 0.74, l * 0.17, rnd));
  });
  // Knuckles at the finger roots, bent over the front edge
  for (let f = 0; f < 4; f++) pen.at(a, 0, ((f - 1.5) / 2) * (b - 0.9), () => hood(pen, -1.3, 1.6, 1.38, d / 4 - 1.2, h, 0.04));
  dusting(pen, w - 2, d - 2, h + 0.14, rnd, 0.8);
};

/** Vertebrae in a row. */
export const spine: Look = (pen, { w, h, d, rnd }) => {
  along(pen, w, d, (l, wide) => {
    const n = Math.max(2, Math.round(l / 2.2)), s = l / n, rooted = h > 2;
    for (let i = 0; i < n; i++) {
      const x = -l / 2 + (i + 0.5) * s;
      plated(pen, s - 0.4, h, wide, x, 0, 0, rnd, { bevel: Math.min(0.45, h * 0.24), rooted, edge: 0 });
      pen.ink('accent', -0.25);
      if (i < n - 1) pen.box(0.44, h - 0.35, wide - 0.6, x + s / 2, rooted ? 0 : 0.2, 0, { skip: 'xX' });
      // A fin along the top and a stub of rib on each side
      pen.ink('main', 0.04);
      pen.box(s * 0.5, 0.14, wide * 0.24, x, h, 0, { bevel: 0.1, skip: 'y' });
      if (h > 2) for (const turn of [0, Math.PI]) pen.at(x, 0, 0, () => pen.at(0, 0, wide / 2, () => { pen.ink('main', -0.04); pen.slab([[-s * 0.26, h * 0.34], [s * 0.26, h * 0.34], [s * 0.16, h * 0.74], [-s * 0.16, h * 0.74]], -0.02, 0.14); boss(pen, 0, h * 0.5, 0.2, -0.45, 0.15); }), turn);
    }
    // The disc it turned on, and the hole the nerve ran through
    if (h > 2) for (const turn of [1, -1]) pen.at((turn * l) / 2 - turn * 0.2, 0, 0, () => {
      const r = h * 0.3, wing = wide / 2 - 0.35;
      pen.ink('main', -0.1);
      pen.slab([[-wing, h * 0.5], [-r, h * 0.3], [r, h * 0.3], [wing, h * 0.5], [wing, h * 0.72], [r * 0.7, h * 0.66], [-r * 0.7, h * 0.66], [-wing, h * 0.72]], 0, 0.14);
      pen.at(0, h * 0.34, 0, () => { pen.ink('accent', 0.02); pen.lathe([[r * 1.05, 0], [r * 1.05, 0.17], [r * 0.9, 0.21]], 14); }, 0, Math.PI / 2);
      pen.ink('accent', -0.5);
      pen.shape([[-r * 0.55, h * 0.64], [r * 0.55, h * 0.64], [0, h * 0.87]], 0.215);
    }, (turn * Math.PI) / 2);
  });
};

/** Armour that slid off and piled up. Always a step on the way to somewhere, so its top is pale. */
export const plate: Look = (pen, { w, h, d, rnd }) => {
  let y = 0;
  for (let i = 0; y < h - 0.05; i++) {
    const t = h - y < 1.25 ? h - y : between(rnd, 0.55, 0.85), last = y + t >= h - 0.05;
    const cut = last ? 0 : between(rnd, 0, 0.16);
    plated(pen, w - cut * 2, t - (last ? 0 : 0.07), d - cut * 2, 0, y, 0, rnd, { bevel: Math.min(0.2, t * 0.3), rooted: i === 0, edge: last ? 0.1 : i % 2 ? -0.12 : -0.02, size: 2.6 });
    if (!last) { pen.ink('accent', -0.5); pen.box(w - 0.5, 0.1, d - 0.5, 0, y + t - 0.08, 0, { skip: 'yY' }); }
    y += t;
  }
  pen.ink('main', 0.12);
  for (const x of [-1, 1]) for (const z of [-1, 1]) pen.box(0.3, 0.07, 0.3, x * (w / 2 - 0.5), h, z * (d / 2 - 0.5), { skip: 'y', bevel: 0.04 });
  for (let i = -1; i <= 1; i++) pen.box(w * 0.5, 0.05, 0.16, 0, h, i * d * 0.16, { skip: 'y' });
};

/** Which side of a rib the body was on: where, across the hollow, another tall thing stands. */
const inward = (h: number, occupied: LookContext['occupied']): number => {
  for (let far = 8; far <= 40; far += 1) for (const s of [1, -1]) if (occupied(0, h * 0.8, s * far)) return s;
  return 0;
};

/**
 * A rib as tall as a house. The part inside the box is upright, because that is what you run into.
 * Above it, where nobody walks, the bone goes on in a curve over the hollow and ends in a point or a break.
 */
export const rib: Look = (pen, { w, h, d, rnd, occupied }) => {
  const lean = inward(h, occupied), n = Math.max(2, Math.round(h / 4.4)), short = rnd() < 0.24, over = lean ? (short ? 0.45 : 1) : 0, steps = Math.round(7 * over);
  /** Flat at the back, a blunt ridge at the front, like a bone. `size` 1 fills the box. */
  const ring = (y: number, z: number, size: number, turn: number, tilt: number): V3[] => {
    const a = (w / 2) * size, b = (d / 2) * size, c = Math.cos(turn), s = Math.sin(turn);
    return ([[-0.62, 1], [0.62, 1], [1, 0.55], [1, -0.55], [0.62, -1], [-0.62, -1], [-1, -0.55], [-1, 0.55]] as const).map(([px, pz]) => {
      const q = pz * b, up = -pz * lean * tilt; // joints run aslant, lower on the inside
      return [px * a, y + up * c - q * s * (lean || 1), z + q * c + up * s * lean];
    });
  };
  // Centre line: straight up to the top of the box, then a quarter turn over the hollow
  const reach = h * 0.62, arc = (t: number) => { const g = t * 1.25; return { y: h + Math.sin(g) * reach * 0.78, z: lean * (1 - Math.cos(g)) * reach * 1.15, turn: g * 0.92 }; };
  const wrap = (low: V3[], high: V3[], value: number) => pen.one(() => {
    for (let k = 0; k < 8; k++) {
      pen.ink('main', value + (k % 2 ? 0.07 : 0));
      pen.quad(low[k], low[(k + 1) % 8], high[(k + 1) % 8], high[k], k % 2 ? undefined : pen.atlas.cell(`rust${Math.floor(rnd() * 6)}`));
    }
    pen.ink('main', 0.06);
    pen.fan(high);
  });
  const cuts = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? i / n : (i + between(rnd, -0.14, 0.14)) / n) * h);
  for (let i = 0; i < n; i++) wrap(ring(cuts[i], 0, 1, 0, i ? 0.5 : 0), ring(cuts[i + 1], 0, 0.965, 0, i === n - 1 && !steps ? 0 : 0.5), i % 2 ? -0.1 : -0.17);
  const size = (t: number) => 0.95 * Math.pow(1 - t, 0.72) + 0.07;
  let end = ring(h, 0, 0.965, 0, steps ? 0.5 : 0);
  for (let i = 0; i < steps; i++) {
    const p = arc(i / 7), q = arc((i + 1) / 7);
    end = ring(q.y, q.z, size((i + 1) / 7), q.turn, 0.5);
    wrap(i ? ring(p.y, p.z, size(i / 7) * 1.05, p.turn, 0.5) : ring(h, 0, 0.965, 0, 0.5), end, i % 2 ? -0.08 : -0.18);
  }
  if (over === 1) return;
  // Snapped: marrow in a ragged pale edge
  const mid = [0, 1, 2].map((k) => end.reduce((m, p) => m + p[k], 0) / 8), way = steps ? arc(steps / 7).turn : 0, up: V3 = [0, Math.cos(way), Math.sin(way) * lean];
  end.forEach((p, i) => {
    const q = end[(i + 1) % 8], t = between(rnd, 0.3, 1.1), m = p.map((v, k) => (v + q[k]) / 2 * 0.94 + mid[k] * 0.06 + up[k] * t) as unknown as V3;
    pen.ink('main', 0.08); pen.fan([p, q, m]); pen.fan([q, p, m]);
  });
  pen.ink('accent', -0.5);
  pen.fan(end.map((p) => p.map((v, k) => mid[k] + (v - mid[k]) * 0.72 + up[k] * 0.03) as unknown as V3));
};

/** The grip and pommel of that sword, for a box of 1.2 x 6 x 1.2 standing on it. */
export const grip: Look = (pen) => {
  for (let i = 0; i < 9; i++) { pen.ink('accent', i % 2 ? 0.05 : -0.2); pen.cyl(i % 2 ? 0.62 : 0.54, 0.5, 0, i * 0.5, 0, 10); }
  pen.ink('main', 0.02);
  pen.at(0, 4.5, 0, () => pen.lathe([[0.5, 0], [1, 0.45], [1, 1], [0.45, 1.5]], 10));
};

/** A sword the size of a mast, point down in the sand. Put a `grip` on top of it. */
export const blade: Look = (pen, { w, h, d, rnd }) => {
  along(pen, w, d, (l, t) => {
    const guard = h - 1.7, a = l / 2 - 0.12, b = t / 2 - 0.1, edge = 0.42, flat = a * 0.5;
    const plan: V2[] = [[-flat, b], [flat, b], [a, edge], [a, -edge], [flat, -b], [-flat, -b], [-a, -edge], [-a, edge]];
    const cuts = [0, 3.4, 6.6, 9.8, 12.6, guard];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const [y0, y1] = [cuts[k], cuts[k + 1]];
      if (y1 <= y0) continue;
      plan.forEach(([x, z], i) => {
        const [x1, z1] = plan[(i + 1) % 8], cell = i % 4 === 0 ? pen.atlas.cell(`rust${Math.floor(rnd() * 6)}`) : undefined;
        pen.ink('main', i % 2 ? 0.14 : 0.2);
        // The facets line up all the way, so the blade reads as one piece of steel
        pen.as(8100 + i, () => pen.quad([x, y0, z], [x1, y0, z1], [x1, y1, z1], [x, y1, z], cell));
      });
    }
    for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, b, () => {
      // Fuller, and chips out of the edge
      pen.ink('accent', -0.5);
      pen.shape([[-0.28, 0], [0.28, 0], [0.22, guard - 1.6], [0, guard - 0.7], [-0.22, guard - 1.6]], 0.03);
      for (const y of [4.6, 7.4, 11.2]) { const s = rnd() < 0.5 ? -1 : 1; pen.at(s * flat, y + rnd(), 0.02, () => pen.shape([[0, -0.4], [s * 0.45, -0.1], [s * 0.1, 0.5]])); }
    }), turn);
    plated(pen, l + 0.24, 1.7, t + 0.2, 0, guard, 0, rnd, { bevel: 0.4, edge: 0.08 });
    for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, t / 2 + 0.1, () => { boss(pen, 0, guard + 0.85, 0.62, -0.02, 0.14); boss(pen, 0, guard + 0.85, 0.34, -0.5, 0.15); }), turn);
  });
};

/** Anything else that has to be solid: a bulkhead somebody dragged here. */
export const block: Look = (pen, { w, h, d, rnd }) => {
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel: Math.min(0.4, h * 0.15), rooted: true });
  sides(pen, w, d, (l) => {
    const n = Math.max(1, Math.round(l / 4)), s = (l - 0.8) / n;
    if (h > 1.4) for (let i = 0; i < n; i++) patch(pen, -l / 2 + 0.4 + i * s + 0.15, -l / 2 + 0.4 + (i + 1) * s - 0.15, h * 0.2, h * 0.84, 0, i % 2 ? -0.13 : -0.24, 0.08);
  });
  dusting(pen, w - 0.8, d - 0.8, h + 0.02, rnd);
};

/** Wreckage pressed into a bale and strapped. The pale straps say it will burst. */
export const scrap: Look = (pen, { w, h, d, rnd }) => {
  pen.ink('accent', -0.25);
  pen.box(w - 0.4, h - 0.3, d - 0.4, 0, 0, 0, { skip: 'y' });
  // Crushed plates and girders, no two the same, packed until they fill the block
  for (let x = -w / 2; x < w / 2 - 0.05; ) {
    const l = w / 2 - x < 1.3 ? w / 2 - x : between(rnd, 0.55, 1.5), split = between(rnd, 0.3, 0.7);
    for (const [z0, z1] of [[0, split], [split, 1]]) {
      for (let y = 0; y < h - 0.05; ) {
        const t = h - y < 0.75 ? h - y : between(rnd, 0.28, 1.1), dark = rnd() < 0.4, inset = rnd() * 0.09, wide = (z1 - z0) * d;
        pen.ink(dark ? 'accent' : 'main', dark ? between(rnd, -0.05, 0.1) : between(rnd, -0.36, -0.16));
        pen.box(l - 0.05, t - 0.04, wide - 0.04 - inset, x + l / 2, y, ((z0 + z1) / 2 - 0.5) * d + (z0 ? -inset : inset) / 2, { bevel: rnd() < 0.5 ? 0.06 : 0.16, skip: y ? '' : 'y' });
        y += t;
      }
    }
    x += l;
  }
  // A girder and a bent plate on each long side, across the grain
  for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, d / 2, () => {
    const s = rnd() < 0.5 ? 1 : -1, y = h * between(rnd, 0.3, 0.6);
    pen.ink('main', -0.12);
    pen.bar([-s * w * 0.44, y - 0.4, 0], [s * w * 0.3, y + h * 0.3, 0], 0.24, 0.2, true);
    pen.ink('main', -0.28);
    pen.slab([[s * w * 0.1, 0.1], [s * w * 0.46, 0.05], [s * w * 0.4, h * 0.44], [s * w * 0.2, h * 0.52]], -0.03, 0.09);
  }), turn);
  // Gears and pipe ends squeezed into the sides
  for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, d / 2 - 0.03, () => {
    const x = (rnd() - 0.5) * w * 0.4;
    socket(pen, x, h * 0.5, h * 0.21, rnd);
    boss(pen, x + w * 0.26, h * 0.7, 0.2, -0.45);
  }), turn);
  pen.ink('main', 0.22);
  for (const x of [-w * 0.34, w * 0.34]) {
    for (const s of [-1, 1]) pen.box(0.2, h, 0.06, x, 0, s * (d / 2 + 0.02), { skip: 'y' });
    pen.box(0.2, 0.06, d + 0.1, x, h - 0.01, 0, { skip: 'y' });
  }
};

/** A curved piece of armour on two struts: low cover, striped like everything that is meant to hide behind. */
export const plating: Look = (pen, { w, h, d, rnd }) => {
  const long = Math.max(w, d), t = Math.min(w, d);
  along(pen, w, d, () => {
    const a = t / 2, top = a - Math.min(0.12, t * 0.16);
    const side: V2[] = [[-a, 0], [a, 0], [a, h * 0.4], [top, h], [-top, h], [-a, h * 0.4]];
    pen.ink('main', -0.16);
    pen.at(0, 0, 0, () => pen.slab(side, -long / 2, long / 2, true), Math.PI / 2);
    for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => {
      pen.quad([-long / 2 + 0.12, h * 0.52, a - 0.02], [long / 2 - 0.12, h * 0.52, a - 0.02], [long / 2 - 0.12, h * 0.88, top + 0.035], [-long / 2 + 0.12, h * 0.88, top + 0.035], pen.atlas.cell('hazard'));
      pen.ink('main', -0.02);
      for (const x of [-long / 2 + 0.16, 0, long / 2 - 0.16]) pen.bar([x, 0, a + 0.02], [x, h, top + 0.05], 0.2, 0.1, true);
      pen.ink('accent', -0.5);
      for (let i = 0; i < 3; i++) { const x = (rnd() - 0.5) * long * 0.8, y = h * between(rnd, 0.12, 0.36), r = 0.09; pen.shape([[x - r, y], [x - r * 0.3, y - r], [x + r, y - r * 0.4], [x + r * 0.7, y + r], [x - r * 0.4, y + r * 0.8]], a + 0.015); }
    }, turn);
    pen.ink('main', 0.1);
    pen.box(long, 0.05, top * 2, 0, h - 0.03, 0, { skip: 'y' });
  });
};

/** A titan that died on its knees, head down. Rust and black all over, so nobody mistakes it for one to steal. */
export const wreck: Look = (pen, { w, h, d, rnd }) => {
  const legs = h * 0.36, waist = h * 0.44, arm = d * 0.2;
  // Knees forward (-x), shins folded under, skirt between
  for (const s of [-1, 1]) {
    plated(pen, w * 0.94, legs, d * 0.3, -w * 0.02, 0, s * d * 0.17, rnd, { bevel: 0.3, rooted: true, size: 2 });
    pen.at(-w / 2 + 0.02, legs * 0.55, s * d * 0.17, () => socket(pen, 0, 0, d * 0.11, rnd), -Math.PI / 2);
  }
  bellows(pen, -w * 0.36, w * 0.36, waist, d * 0.6, 0);
  plated(pen, w, h - waist, d - arm * 2 - 0.1, 0, waist, 0, rnd, { bevel: 0.5, size: 2 });
  // Arms hang to the ground on both sides
  for (const s of [-1, 1]) {
    const z = s * (d / 2 - arm / 2);
    plated(pen, w * 0.98, h * 0.34, arm, 0, h * 0.66, z, rnd, { bevel: 0.32, edge: 0.03, size: 2 });
    plated(pen, w * 0.62, h * 0.26, arm * 0.9, -w * 0.05, h * 0.38, z, rnd, { bevel: 0.2, size: 2 });
    plated(pen, w * 0.76, h * 0.37, arm, -w * 0.08, 0, z, rnd, { bevel: 0.25, rooted: true, size: 2 });
  }
  // The head hangs on the chest; the seat behind it is empty
  pen.at(-w / 2, 0, 0, () => {
    pen.ink('main', -0.02);
    pen.slab([[-0.8, waist + 0.25], [0.8, waist + 0.25], [1, waist + 1.3], [0.6, waist + 1.9], [-0.6, waist + 1.9], [-1, waist + 1.3]], -0.05, 0.14);
    pen.ink('accent', -0.5);
    pen.shape([[-0.72, waist + 0.95], [0.72, waist + 0.95], [0.8, waist + 1.28], [-0.8, waist + 1.28]], 0.15);
    slots(pen, 0, h * 0.86, d * 0.3, h * 0.07, 2);
  }, -Math.PI / 2);
  pen.at(w / 2, 0, 0, () => { socket(pen, 0, h * 0.7, d * 0.17, rnd, 4); slots(pen, 0, h * 0.47, d * 0.3, h * 0.08, 3); }, Math.PI / 2);
};
