import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';

type P = [number, number];

function inside(poly: readonly P[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * The broken state of one pane, all of it at once. Each vertex stores in uv.x the damage at
 * which it breaks, so the shader can grow the cracks without touching the geometry, and in
 * uv.y how densely it is dotted (1 = a solid line). Impacts sit near the rim: the middle,
 * where the player aims, only gives way at the very end.
 */
export function crackPane(pane: readonly P[], impacts: number, seed: number, z: number): { p: number[]; uv: number[] } {
  const rnd = createSeededRandom(seed);
  const p: number[] = [], uv: number[] = [];
  const cx = pane.reduce((s, q) => s + q[0], 0) / pane.length, cy = pane.reduce((s, q) => s + q[1], 0) / pane.length;
  const vert = (x: number, y: number, at: number, cover: number) => { p.push(x, y, z); uv.push(at, cover); };
  const strip = (a: P, b: P, wa: number, wb: number, ta: number, tb: number) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    vert(a[0] + nx * wa, a[1] + ny * wa, ta, 1); vert(a[0] - nx * wa, a[1] - ny * wa, ta, 1); vert(b[0] - nx * wb, b[1] - ny * wb, tb, 1);
    vert(a[0] + nx * wa, a[1] + ny * wa, ta, 1); vert(b[0] - nx * wb, b[1] - ny * wb, tb, 1); vert(b[0] + nx * wb, b[1] + ny * wb, tb, 1);
  };

  // Dust and dots creeping in from the rim
  const n = pane.length;
  for (let i = 0; i < n; i++) {
    const a = pane[i], b = pane[(i + 1) % n];
    const cornerness = (q: P) => Math.min(1, (Math.hypot(q[0] - cx, q[1] - cy) / 6.5) ** 3);
    const depth = 0.34, ka = cornerness(a), kb = cornerness(b);
    const ia: P = [a[0] + (cx - a[0]) * depth * ka, a[1] + (cy - a[1]) * depth * ka], ib: P = [b[0] + (cx - b[0]) * depth * kb, b[1] + (cy - b[1]) * depth * kb];
    const ta = -0.05 + 0.25 * (1 - ka), tb = -0.05 + 0.25 * (1 - kb);
    vert(a[0], a[1], ta, 0.5); vert(b[0], b[1], tb, 0.5); vert(ib[0], ib[1], 0.75, 0.02);
    vert(a[0], a[1], ta, 0.5); vert(ib[0], ib[1], 0.75, 0.02); vert(ia[0], ia[1], 0.75, 0.02);
  }

  const order = Array.from({ length: impacts }, (_, i) => Math.floor(((i * 0.618 + rnd() * 0.12) % 1) * n));
  order.forEach((rim, i) => {
    const t0 = 0.1 + (i / impacts) * 0.72;
    const pull = 0.1 + rnd() * 0.24;
    const hub: P = [pane[rim][0] + (cx - pane[rim][0]) * pull, pane[rim][1] + (cy - pane[rim][1]) * pull];
    const rays = 8 + Math.floor(rnd() * 5), rings: P[][] = [];
    for (let r = 0; r < rays; r++) {
      let a = (r / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const toCentre = Math.cos(a - Math.atan2(cy - hub[1], cx - hub[0]));
      const length = (1.1 + rnd() * 2.6 + (rnd() < 0.3 ? 2.2 : 0)) * (toCentre > 0.6 ? 0.75 : 1);
      const steps = 3 + Math.floor(rnd() * 3);
      let from = hub, walked = 0;
      const nodes: P[] = [];
      for (let k = 0; k < steps; k++) {
        const l = length / steps;
        a += (rnd() - 0.5) * 0.42;
        const to: P = [from[0] + Math.cos(a) * l, from[1] + Math.sin(a) * l];
        const w = (q: number) => 0.045 * (1 - q / length) + 0.012;
        strip(from, to, w(walked), w(walked + l), t0 + walked * 0.035, t0 + (walked + l) * 0.035);
        nodes.push(to);
        walked += l;
        if (!inside(pane, to[0], to[1])) break;
        if (rnd() < 0.35) {
          const b = a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.5), s = l * (0.5 + rnd() * 0.7);
          strip(to, [to[0] + Math.cos(b) * s, to[1] + Math.sin(b) * s], 0.022, 0.008, t0 + walked * 0.035 + 0.05, t0 + walked * 0.035 + 0.12);
        }
        from = to;
      }
      rings.push(nodes);
    }
    // Shards: webs between neighbouring rays, and crushed white glass at the hub
    for (let r = 0; r < rays; r++) {
      const a = rings[r], b = rings[(r + 1) % rays];
      for (let k = 0; k < Math.min(a.length, b.length, 2); k++) if (rnd() < 0.7) strip(a[k], b[k], 0.016, 0.016, t0 + 0.06 + k * 0.05, t0 + 0.08 + k * 0.05);
      if (a.length && b.length && rnd() < 0.55) {
        const s = 0.25 + rnd() * 0.2;
        vert(hub[0], hub[1], t0, 1);
        vert(hub[0] + (a[0][0] - hub[0]) * s, hub[1] + (a[0][1] - hub[1]) * s, t0 + 0.02, 1);
        vert(hub[0] + (b[0][0] - hub[0]) * s, hub[1] + (b[0][1] - hub[1]) * s, t0 + 0.02, 1);
      }
      if (a.length && b.length) {
        vert(hub[0], hub[1], t0 + 0.02, 0.5); vert(a[0][0], a[0][1], t0 + 0.1, 0.12); vert(b[0][0], b[0][1], t0 + 0.1, 0.12);
      }
    }
  });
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
