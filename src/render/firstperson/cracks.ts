import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';

type P = [number, number];

/** What never breaks, because the player looks and aims through it: this share of the pane's own shape, and of the box around it. */
const CLEAR = 0.66, CLEAR_BOX = 0.62;

/** How far out a point lies in a convex, counter-clockwise pane: 0 in the middle, 1 on the edge. */
function reach(pane: readonly P[], c: P, q: P): number {
  let far = 0;
  for (let i = 0; i < pane.length; i++) {
    const [ax, ay] = pane[i], [bx, by] = pane[(i + 1) % pane.length], nx = by - ay, ny = ax - bx;
    const edge = nx * (ax - c[0]) + ny * (ay - c[1]);
    if (edge > 1e-6) far = Math.max(far, (nx * (q[0] - c[0]) + ny * (q[1] - c[1])) / edge);
  }
  return far;
}

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** `n` points at even distances along the outline. */
function walk(pane: readonly P[], n: number): P[] {
  const lengths = pane.map((a, i) => { const b = pane[(i + 1) % pane.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const step = lengths.reduce((s, l) => s + l, 0) / n, out: P[] = [];
  let i = 0, past = 0;
  for (let k = 0; k < n; k++) {
    while (k * step - past > lengths[i]) past += lengths[i++];
    out.push(mix(pane[i], pane[(i + 1) % pane.length], (k * step - past) / lengths[i]));
  }
  return out;
}

/**
 * The broken state of one pane, all of it at once. Each vertex stores in uv.x the damage at
 * which it breaks, so the shader can grow the cracks without touching the geometry, and in
 * uv.y how densely it is dotted (1 = a solid line). Damage piles up in the rim: cracks run
 * along the frame and stop short of the middle, however bad it gets.
 */
export function crackPane(pane: readonly P[], impacts: number, seed: number, z: number): { p: number[]; uv: number[] } {
  const rnd = createSeededRandom(seed);
  const p: number[] = [], uv: number[] = [];
  const side = (axis: 0 | 1, pick: (...n: number[]) => number) => pick(...pane.map((q) => q[axis]));
  const c: P = [(side(0, Math.min) + side(0, Math.max)) / 2, (side(1, Math.min) + side(1, Math.max)) / 2];
  const half: P = [side(0, Math.max) - c[0], side(1, Math.max) - c[1]];
  /** Under 1 in the part that stays clear. */
  const depth = (q: P): number => Math.min(reach(pane, c, q) / CLEAR, Math.max(Math.abs(q[0] - c[0]) / half[0], Math.abs(q[1] - c[1]) / half[1]) / CLEAR_BOX);
  const vert = (q: P, at: number, cover: number) => { p.push(q[0], q[1], z); uv.push(at, cover); };
  const strip = (a: P, b: P, wa: number, wb: number, ta: number, tb: number) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const a0: P = [a[0] + nx * wa, a[1] + ny * wa], a1: P = [a[0] - nx * wa, a[1] - ny * wa], b0: P = [b[0] + nx * wb, b[1] + ny * wb], b1: P = [b[0] - nx * wb, b[1] - ny * wb];
    vert(a0, ta, 1); vert(a1, ta, 1); vert(b1, tb, 1);
    vert(a0, ta, 1); vert(b1, tb, 1); vert(b0, tb, 1);
  };
  /** Where a crack from `a` to `b` has to stop. */
  const stop = (a: P, b: P, limit: number): P => {
    if (depth(b) >= limit) return b;
    let lo = 0, hi = 1;
    for (let i = 0; i < 6; i++) { const t = (lo + hi) / 2; if (depth(mix(a, b, t)) >= limit) lo = t; else hi = t; }
    return mix(a, b, lo);
  };

  // Dots creep in from the frame, and slivers of white glass stay stuck in it
  const rim = walk(pane, 44), n = rim.length;
  const inner = rim.map((q) => mix(c, q, Math.min(0.97, (1 + rnd() * 0.18) / depth(q))));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    vert(rim[i], 0.03, 0.62); vert(rim[j], 0.03, 0.62); vert(inner[j], 0.86, 0.06);
    vert(rim[i], 0.03, 0.62); vert(inner[j], 0.86, 0.06); vert(inner[i], 0.86, 0.06);
    const t = 0.3 + rnd() * 0.62, root = mix(rim[i], rim[j], rnd()), tip = mix(root, c, (0.15 + rnd() * rnd() * 0.75) * (1 - 1 / depth(root)));
    vert(rim[i], t, 1); vert(mix(rim[i], rim[j], 0.5 + rnd() * 0.7), t, 1); vert(tip, t + 0.05, 1);
    if (i % 2) continue;
    // The last ones go when the hull does. The shader prints fresh breaks white, so a doomed titan looks out through white teeth
    const last = 0.96 + rnd() * 0.03;
    vert(rim[i], last, 1); vert(rim[j], last, 1); vert(mix(rim[i], c, (0.45 + rnd() * 0.5) * (1 - 1 / depth(rim[i]))), last, 1);
  }

  for (let i = 0; i < impacts; i++) {
    const t0 = 0.08 + (i / impacts) * 0.74;
    const hub = mix(rim[Math.floor(((i * 0.618 + rnd() * 0.12) % 1) * n)], c, 0.05 + rnd() * 0.15);
    const rays = 9 + Math.floor(rnd() * 5), rings: P[][] = [];
    for (let r = 0; r < rays; r++) {
      let a = (r / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const length = 1.3 + rnd() * 2.8 + (rnd() < 0.3 ? 2.2 : 0), limit = 1 + rnd() * 0.15;
      const steps = 3 + Math.floor(rnd() * 3);
      let from = hub, walked = 0;
      const nodes: P[] = [];
      for (let k = 0; k < steps; k++) {
        const l = length / steps;
        a += (rnd() - 0.5) * 0.42;
        const aim: P = [from[0] + Math.cos(a) * l, from[1] + Math.sin(a) * l], to = stop(from, aim, limit), cut = to !== aim;
        const w = (q: number) => 0.05 * (1 - q / length) + 0.014;
        strip(from, to, w(walked), cut ? 0.004 : w(walked + l), t0 + walked * 0.035, t0 + (walked + l) * 0.035);
        nodes.push(to);
        walked += l;
        if (cut || reach(pane, c, to) > 1) break;
        if (rnd() < 0.4) {
          const b = a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.5), s = l * (0.5 + rnd() * 0.7);
          strip(to, stop(to, [to[0] + Math.cos(b) * s, to[1] + Math.sin(b) * s], limit), 0.024, 0.008, t0 + walked * 0.035 + 0.05, t0 + walked * 0.035 + 0.12);
        }
        from = to;
      }
      rings.push(nodes);
    }
    // Shards: webs between neighbouring rays, and crushed white glass at the hub
    for (let r = 0; r < rays; r++) {
      const a = rings[r], b = rings[(r + 1) % rays];
      for (let k = 0; k < Math.min(a.length, b.length, 2); k++) if (rnd() < 0.7) strip(a[k], b[k], 0.016, 0.016, t0 + 0.06 + k * 0.05, t0 + 0.08 + k * 0.05);
      if (rnd() < 0.6) {
        const s = 0.3 + rnd() * 0.3;
        vert(hub, t0, 1); vert(mix(hub, a[0], s), t0 + 0.02, 1); vert(mix(hub, b[0], s), t0 + 0.02, 1);
      }
      vert(hub, t0 + 0.02, 0.55); vert(a[0], t0 + 0.1, 0.15); vert(b[0], t0 + 0.1, 0.15);
    }
  }
  return { p, uv };
}

/** Joins panes, each already turned into place, into one mesh's geometry. */
export function crackGeometry(panes: { p: number[]; uv: number[]; place: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const p: number[] = [], uv: number[] = [], v = new THREE.Vector3();
  for (const pane of panes) {
    for (let i = 0; i < pane.p.length; i += 3) {
      v.set(pane.p[i], pane.p[i + 1], pane.p[i + 2]).applyMatrix4(pane.place);
      p.push(v.x, v.y, v.z);
    }
    for (const q of pane.uv) uv.push(q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const n = new Float32Array(p.length);
  for (let i = 2; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}
