import { createSeededRandom } from '../../../game/random';
import { grey, type Atlas } from '../atlas';
import { strokes } from '../shapes';
import type { ArenaPlan } from '../types';

type G = CanvasRenderingContext2D;
type Rnd = () => number;

/** Leaf-edged blob on a canvas: the same silhouette the modelled leaves have. */
function blob(g: G, x: number, y: number, rx: number, ry: number, leaf: number, rnd: Rnd): void {
  const n = Math.max(6, Math.round((Math.PI * (rx + ry)) / leaf)), turn = rnd() * 6;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const step = (Math.PI * 2) / n, t = turn + i * step, tip = 1 + rnd() * (leaf / Math.max(rx, ry)) * 1.1;
    for (const [a, r] of [[0, 0.86], [0.25, 1], [0.6, tip], [0.85, 0.96]]) g.lineTo(x + Math.cos(t + a * step) * rx * r, y + Math.sin(t + a * step) * ry * r);
  }
  g.fill();
}

/** Skull-free warning everybody knows: something dripping on a flat hand's worth of ground. */
function dripSign(g: G, x: number, y: number, s: number): void {
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.16, y + s * 0.3); g.arc(x, y + s * 0.34, s * 0.17, 0, Math.PI); g.fill();
  for (const [dx, h] of [[-0.42, 0.13], [-0.16, 0.05], [0.12, 0.05], [0.38, 0.13]]) g.fillRect(x + (dx - 0.06) * s, y + (0.72 - h) * s, s * 0.17, s * (0.12 + h));
  g.fillRect(x - s * 0.5, y + s * 0.84, s, s * 0.1);
}

export function paintPlant(atlas: Atlas): void {
  const rnd = createSeededRandom(41);
  for (let i = 0; i < 4; i++) {
    const base = [-0.03, 0.02, -0.07, 0][i];
    atlas.paint(`tank${i}`, 288, 192, base, (g, w, h) => {
      // Rain has run down from the hoop above; the foot is green.
      g.fillStyle = grey(base - 0.2);
      strokes(g, w * rnd() * 0.3, 0, 7 + Math.floor(rnd() * 5), h * 0.6, 11, 0.02, 7, rnd);
      strokes(g, w * (0.5 + rnd() * 0.2), 0, 8, h * 0.4, 9, 0.02, 5, rnd);
      g.fillStyle = grey(base + 0.17);
      strokes(g, w * (0.2 + rnd() * 0.4), h * 0.12, 6, h * 0.5, 13, 0.03, 7, rnd);
      g.fillStyle = grey(base - 0.27);
      for (let k = 0; k < 5; k++) blob(g, w * rnd(), h * (0.96 + rnd() * 0.06), 22 + rnd() * 40, 12 + rnd() * 26, 11, rnd);
      if (i % 2) { g.fillStyle = grey(base + 0.09); g.fillRect(w * 0.58, h * 0.3, 78, 62); g.fillStyle = grey(base - 0.3); for (let k = 0; k < 5; k++) for (const y of [0.3, 0.56]) g.fillRect(w * 0.6 + k * 16, h * y + 3, 4, 4); }
      g.fillStyle = grey(base - 0.3);
      g.fillRect(w * 0.5, 0, 2.5, h);
    });
  }
  atlas.paint('bark', 176, 192, -0.2, (g, w, h) => {
    g.fillStyle = grey(-0.5);
    for (let k = 0; k < 5; k++) strokes(g, w * (k / 5) + rnd() * 10, h * (rnd() * 0.6), 4, h * 0.6, 9, 0.1 - rnd() * 0.2, 7, rnd);
    g.fillStyle = grey(0);
    for (let k = 0; k < 3; k++) strokes(g, w * rnd() * 0.8, h * rnd() * 0.5, 2, h * 0.5, 15, 0.08, 11, rnd);
  });
  atlas.paint('rings', 148, 148, 0.12, (g, w, h) => {
    g.strokeStyle = grey(-0.3);
    for (let r = 8; r < 82; r += 9 + rnd() * 4) { g.lineWidth = 2 + rnd() * 3; g.beginPath(); g.ellipse(w / 2 + 6, h / 2, r, r * 0.94, 0, rnd() * 6, rnd() * 6 + 4.6); g.stroke(); }
    g.fillStyle = grey(-0.4);
    for (let k = 0; k < 7; k++) { const a = rnd() * 6.3; g.beginPath(); g.moveTo(w / 2 + 6, h / 2); g.lineTo(w / 2 + Math.cos(a) * 80, h / 2 + Math.sin(a) * 80); g.lineTo(w / 2 + Math.cos(a + 0.07) * 80, h / 2 + Math.sin(a + 0.07) * 80); g.fill(); }
  });
  atlas.paint('acid', 116, 116, 0.36, (g, w, h) => {
    g.strokeStyle = g.fillStyle = grey(-0.44);
    g.lineWidth = 9;
    g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w - 9, h - 14); g.lineTo(9, h - 14); g.closePath(); g.stroke();
    dripSign(g, w / 2, h * 0.36, 46);
  });
  // Blockwork, about 4.4 by 2.1 metres of it
  for (let i = 0; i < 3; i++) {
    atlas.paint(`brick${i}`, 288, 136, -0.06, (g, w, h) => {
      const rows = 7, bh = h / rows, bw = w / 7;
      for (let r = 0; r < rows; r++) for (let c = -1; c < 7; c++) {
        const v = rnd();
        g.fillStyle = grey(v < 0.12 ? -0.26 : v < 0.24 ? 0.14 : v < 0.6 ? 0.07 : 0.01);
        g.fillRect((c + (r % 2) * 0.5) * bw + 1.6, r * bh + 1.6, bw - 3.2, bh - 3.2);
      }
      g.fillStyle = grey(-0.4);
      for (let r = 0; r < rows; r++) if (rnd() < 0.7) g.fillRect(w * rnd() * 0.7, r * bh - 1, w * (0.15 + rnd() * 0.3), 2.4);
    });
  }
  // Board-marked concrete with tie holes and a leak
  for (let i = 0; i < 3; i++) {
    atlas.paint(`conc${i}`, 288, 136, [0.1, 0.07, 0.13][i], (g, w, h) => {
      const base = [0.1, 0.07, 0.13][i];
      g.fillStyle = grey(base - 0.1);
      for (let y = 0; y < h; y += 17) if (rnd() < 0.8) g.fillRect(w * rnd() * 0.4, y, w * (0.3 + rnd() * 0.6), 1.8);
      g.fillStyle = grey(base - 0.3);
      for (const x of [0.13, 0.5, 0.87]) for (const y of [0.24, 0.76]) { g.beginPath(); g.arc(w * x, h * y, 3.4, 0, 7); g.fill(); }
      strokes(g, w * rnd() * 0.7, 0, 6 + i * 3, h * 0.8, 9, 0.03, 5, rnd);
      g.fillStyle = grey(base + 0.16);
      strokes(g, w * (0.3 + rnd() * 0.4), 4, 4, h * 0.6, 10, 0.05, 5, rnd);
    });
  }
  // Leaves for the inside of a clump: dark ones behind, mid ones, sunlit ones. All droop, with a vein and a shadow.
  ([[-0.34, -0.5, -0.24], [-0.09, -0.36, 0.02], [0.14, -0.2, 0.26]] as const).forEach(([base, line, light], i) => {
    atlas.paint(`leaf${i}`, 270, 136, base, (g, w, h) => {
      for (let k = 0; k < 46; k++) {
        const s = 15 + rnd() * 9;
        g.save();
        g.translate(rnd() * w, -8 + ((k + rnd()) / 46) * (h + 12));
        g.rotate((rnd() - 0.5) * 1.7);
        const leaf = (r: number) => { g.beginPath(); g.moveTo(0, -s * r); g.quadraticCurveTo(s * 0.72 * r, -s * 0.1, 0, s * 1.15 * r); g.quadraticCurveTo(-s * 0.72 * r, -s * 0.1, 0, -s * r); g.fill(); };
        g.fillStyle = grey(line); leaf(1.16);
        g.fillStyle = grey(rnd() < 0.3 ? light : base); leaf(0.95);
        g.fillStyle = grey(line); g.fillRect(-0.7, -s * 0.7, 1.5, s * 1.4);
        g.restore();
      }
    });
  });
}

/** Jungle floor: dark moss closing in on sunlit clearings, old concrete, and burnt rims round the acid. */
export function paintGround(g: G, plan: ArenaPlan, rnd: Rnd): void {
  const w = plan.size.x, d = plan.size.z, R = (a: number, b: number) => a + rnd() * (b - a), area = (w * d) / 1000;
  const pools = plan.solids.filter((_, i) => plan.looks[i] === 'acid');
  g.fillStyle = grey(-0.23);
  g.fillRect(-w / 2 - 4, -d / 2 - 4, w + 8, d + 8);
  // Clearings: old concrete the sun still reaches. Pale, so a fight stands out on it.
  for (let i = 0; i < area * 1.5; i++) {
    const x = R(-w * 0.42, w * 0.42), z = R(-d * 0.42, d * 0.42), rx = R(3, 8), rz = R(2, 5);
    g.fillStyle = grey(-0.05);
    blob(g, x, z, rx, rz, 1.3, rnd);
    g.fillStyle = grey(0.04);
    blob(g, x + 0.4, z - 0.3, rx * 0.6, rz * 0.6, 1.1, rnd);
  }
  // Slab joints, crooked with age
  g.fillStyle = grey(-0.44);
  for (const [len, across, flip] of [[w, d, false], [d, w, true]] as const) for (let a = -across / 2 + 6; a < across / 2; a += 9) {
    for (let b = -len / 2; b < len / 2; b += R(3, 10)) { const l = R(1.5, 6), o = a + R(-0.12, 0.12); if (flip) g.fillRect(o, b, 0.1, l); else g.fillRect(b, o, l, 0.1); }
  }
  // Moss, darkest at the edges of the arena
  for (let i = 0; i < area * 20; i++) {
    const out = i % 4 === 0, a = rnd() * Math.PI * 2;
    const x = out ? Math.max(-w / 2, Math.min(w / 2, Math.cos(a) * w * 0.75)) : R(-w / 2, w / 2), z = out ? Math.max(-d / 2, Math.min(d / 2, Math.sin(a) * d * 0.75)) : R(-d / 2, d / 2);
    const s = out ? R(2, 6) : R(0.7, 3.4) * (0.5 + rnd());
    g.fillStyle = grey(-0.4);
    blob(g, x, z, s * R(1, 1.9), s, 0.75, rnd);
    if (rnd() < 0.35) { g.fillStyle = grey(-0.2); blob(g, x + s * 0.2, z + s * 0.25, s * 0.55, s * 0.4, 0.6, rnd); }
  }
  // Roots under the surface: long tapering strokes that fork
  const vein = (x: number, z: number, turn: number, long: number, wide: number, forks: number): void => {
    const left: [number, number][] = [], right: [number, number][] = [], n = Math.ceil(long / 1.2);
    for (let i = 0; i <= n; i++) {
      const t = i / n, r = (wide * (1 - t)) / 2;
      left.push([x - Math.sin(turn) * r, z + Math.cos(turn) * r]); right.unshift([x + Math.sin(turn) * r, z - Math.cos(turn) * r]);
      if (forks && i === Math.floor(n * 0.45)) vein(x, z, turn + (rnd() < 0.5 ? 0.7 : -0.7), long * 0.55, wide * 0.6, forks - 1);
      x += Math.cos(turn) * 1.2; z += Math.sin(turn) * 1.2; turn += R(-0.3, 0.3);
    }
    g.beginPath();
    for (const [a, b] of [...left, ...right]) g.lineTo(a, b);
    g.fill();
  };
  for (let i = 0; i < area * 1.6; i++) {
    const side = Math.floor(rnd() * 4), x = side < 2 ? (side ? w / 2 : -w / 2) : R(-w / 2, w / 2), z = side < 2 ? R(-d / 2, d / 2) : side === 2 ? -d / 2 : d / 2;
    g.fillStyle = grey(-0.48);
    vein(x, z, Math.atan2(-z, -x) + R(-0.6, 0.6), R(8, 24), R(0.35, 0.8), 2);
  }
  // Fallen leaves
  for (let i = 0; i < area * 26; i++) {
    g.save(); g.translate(R(-w / 2, w / 2), R(-d / 2, d / 2)); g.rotate(rnd() * 6);
    g.fillStyle = grey(rnd() < 0.55 ? -0.46 : 0.12);
    const l = R(0.14, 0.34);
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, l * 0.75, l, 0); g.quadraticCurveTo(0, -l * 0.75, -l, 0); g.fill();
    g.restore();
  }
  // Whatever stands on the floor wears a collar of moss
  plan.solids.forEach((s, i) => {
    if (plan.looks[i] === 'floor' || plan.looks[i] === 'acid' || s.c.y - s.h.y > 0.4 || s.c.y + s.h.y < 0.2 || s.pitch) return;
    g.save(); g.translate(s.c.x, s.c.z); g.rotate(-(s.yaw ?? 0));
    for (const [v, grow, leaf] of [[-0.43, 0.75, 0.6], [-0.5, 0.3, 0.4]] as const) {
      g.fillStyle = grey(v);
      for (const [l, x, z] of [[s.h.x, 0, s.h.z], [s.h.x, 0, -s.h.z], [s.h.z, s.h.x, 0], [s.h.z, -s.h.x, 0]] as const) {
        for (let a = -l; a <= l; a += 0.9) blob(g, x || a, x ? a : z, R(0.5, 1.1) * (grow + 0.25), R(0.5, 1.1) * (grow + 0.25), leaf, rnd);
      }
    }
    g.restore();
  });
  // The acid has bleached and burnt its banks, and somebody once painted a warning round them
  for (const p of pools) {
    g.save(); g.translate(p.c.x, p.c.z);
    const a = p.h.x, b = p.h.z;
    const ring = (out: number, ragged: number, step: number, value: number) => {
      g.fillStyle = grey(value);
      g.beginPath();
      for (const [x0, z0, x1, z1] of [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]) {
        const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(4, Math.round(l / step)), nx = z0 === z1 ? 0 : Math.sign(x0), nz = z0 === z1 ? Math.sign(z0) : 0;
        g.lineTo(x0 + Math.sign(x0) * out, z0 + Math.sign(z0) * out);
        for (let k = 1; k < n; k++) { const o = out + (k % 2 ? ragged * rnd() : -ragged * 0.35 * rnd()); g.lineTo(x0 + ((x1 - x0) * k) / n + nx * o, z0 + ((z1 - z0) * k) / n + nz * o); }
      }
      g.fill();
    };
    ring(1.75, 0.9, 0.7, -0.5);
    ring(1.25, 0.25, 0.8, 0.12);
    // Stripes: worn through in places
    for (const [l, x, z] of [[a, 0, b], [a, 0, -b], [b, a, 0], [b, -a, 0]] as const) {
      g.save(); g.translate(x, z); if (x) g.rotate(Math.PI / 2);
      const s = x ? -Math.sign(x) : Math.sign(z);
      g.fillStyle = grey(-0.5);
      for (let k = -l - 0.6; k < l + 0.6; k += 1.3) {
        if (rnd() < 0.14) continue;
        g.beginPath(); g.moveTo(k, s * 0.42); g.lineTo(k + 0.62, s * 0.42); g.lineTo(k + 1.2, s * 1.12); g.lineTo(k + 0.58, s * 1.12); g.fill();
      }
      g.restore();
    }
    ring(0.3, 0.3, 0.45, -0.5);
    g.restore();
  }
  for (const door of plan.doors) {
    g.save(); g.translate(door.at.x, door.at.z); g.rotate(-door.yaw);
    g.fillStyle = grey(0.1);
    blob(g, 0, -4.4, 3.4, 3.6, 1, rnd);
    for (let i = 0; i < 7; i++) { g.fillStyle = grey(i % 2 ? 0.16 : -0.5); g.fillRect(-2.6 + i * 0.75, -3.2, 0.75, 0.55); }
    g.restore();
  }
}
