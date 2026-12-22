import * as THREE from 'three';
import type { Bucket, Pen } from './pen';
import type { Surface } from './types';

/** One piece of a broken prop: its triangles per surface, around its own centre. */
export interface Chunk { surfaces: Map<Surface, Bucket>; centre: THREE.Vector3; radius: number }

interface Plane { n: THREE.Vector3; d: number }
/** x, y, z, nx, ny, nz, u, v */
type Corner = number[];

/** Keeps the part of a polygon where n.p <= d. */
function clip(poly: Corner[], { n, d }: Plane): Corner[] {
  let over = false;
  for (const c of poly) if (c[0] * n.x + c[1] * n.y + c[2] * n.z > d) { over = true; break; }
  if (!over) return poly;
  const out: Corner[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = a[0] * n.x + a[1] * n.y + a[2] * n.z - d, db = b[0] * n.x + b[1] * n.y + b[2] * n.z - d;
    if (da <= 0) out.push(a);
    if (da < 0 !== db < 0 && Math.abs(da - db) > 1e-9) {
      const t = da / (da - db);
      out.push(a.map((v, k) => v + (b[k] - v) * t));
    }
  }
  return out;
}

function push(b: Bucket, poly: Corner[], part: number, centre: THREE.Vector3): void {
  if (poly.length < 3) return;
  const first = b.part.length;
  for (const c of poly) {
    b.p.push(c[0] - centre.x, c[1] - centre.y, c[2] - centre.z);
    b.n.push(c[3], c[4], c[5]);
    b.uv.push(c[6], c[7]);
    b.part.push(part);
  }
  for (let i = 1; i + 1 < poly.length; i++) b.index.push(first, first + i, first + i + 1);
}

/**
 * Breaks a drawn box into convex-cornered chunks. Space is split between
 * scattered seed points; each chunk takes the drawn triangles on its side of
 * every split, plus flat faces where the inside was torn open.
 */
export function fracture(pen: Pen, w: number, h: number, d: number, count: number, rnd: () => number, inside: { surface: Surface; value: number }): Chunk[] {
  // Seeds on a jittered grid whose cells are as cubic as the box allows.
  const side = Math.cbrt((w * h * d) / count);
  const nx = Math.max(1, Math.round(w / side)), ny = Math.max(1, Math.round(h / side)), nz = Math.max(1, Math.round(count / (nx * ny)));
  const seeds: THREE.Vector3[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (seeds.length >= 16) break;
    const jit = () => (rnd() - 0.5) * 0.75;
    seeds.push(new THREE.Vector3(((i + 0.5 + jit()) / nx - 0.5) * w, ((j + 0.5 + jit()) / ny) * h, ((k + 0.5 + jit()) / nz - 0.5) * d));
  }
  const [iu, iv] = pen.atlas.flat(inside.value);

  // Squared distance from every corner to every seed. A corner belongs to its nearest one.
  const n = seeds.length, reach = new Map<Bucket, Float32Array>();
  for (const b of pen.buckets.values()) {
    const far = new Float32Array(b.part.length * n);
    for (let v = 0; v < b.part.length; v++) for (let j = 0; j < n; j++) {
      const x = b.p[v * 3] - seeds[j].x, y = b.p[v * 3 + 1] - seeds[j].y, z = b.p[v * 3 + 2] - seeds[j].z;
      far[v * n + j] = x * x + y * y + z * z;
    }
    reach.set(b, far);
  }

  return seeds.map((s, i) => {
    const planes: Plane[] = [];
    seeds.forEach((o, j) => {
      if (i === j) return;
      const n = o.clone().sub(s).normalize();
      planes.push({ n, d: n.dot(o.clone().add(s).multiplyScalar(0.5)) });
    });
    const surfaces = new Map<Surface, Bucket>(), cuts: number[] = [];
    const bucket = (k: Surface): Bucket => {
      if (!surfaces.has(k)) surfaces.set(k, { p: [], n: [], uv: [], part: [], index: [] });
      return surfaces.get(k);
    };
    for (const [surface, b] of pen.buckets) {
      const far = reach.get(b);
      for (let t = 0; t < b.index.length; t += 3) {
        const v0 = b.index[t], v1 = b.index[t + 1], v2 = b.index[t + 2];
        // Most triangles lie wholly in one piece. Only those across a split need cutting.
        let away = false;
        cuts.length = 0;
        for (let j = 0; j < seeds.length && !away; j++) {
          const d0 = far[v0 * n + i] - far[v0 * n + j], d1 = far[v1 * n + i] - far[v1 * n + j], d2 = far[v2 * n + i] - far[v2 * n + j];
          if (d0 > 0 && d1 > 0 && d2 > 0) away = true;
          else if (d0 > 0 || d1 > 0 || d2 > 0) cuts.push(j < i ? j : j - 1);
        }
        if (away) continue;
        let poly: Corner[] = [v0, v1, v2].map((v) => [b.p[v * 3], b.p[v * 3 + 1], b.p[v * 3 + 2], b.n[v * 3], b.n[v * 3 + 1], b.n[v * 3 + 2], b.uv[v * 2], b.uv[v * 2 + 1]]);
        for (const j of cuts) if ((poly = clip(poly, planes[j])).length < 3) break;
        if (poly.length >= 3) push(bucket(surface), poly, b.part[v0], s);
      }
    }
    // Torn faces: a big square on each split, cut down by the box and the other splits.
    // They sit 6 cm in, so drawn details always win where the two meet.
    const box: Plane[] = [
      { n: new THREE.Vector3(1, 0, 0), d: w / 2 - 0.06 }, { n: new THREE.Vector3(-1, 0, 0), d: w / 2 - 0.06 }, { n: new THREE.Vector3(0, 1, 0), d: h - 0.06 },
      { n: new THREE.Vector3(0, -1, 0), d: -0.02 }, { n: new THREE.Vector3(0, 0, 1), d: d / 2 - 0.06 }, { n: new THREE.Vector3(0, 0, -1), d: d / 2 - 0.06 },
    ];
    planes.forEach((pl, k) => {
      const big = w + h + d, c = pl.n.clone().multiplyScalar(pl.d);
      const u = new THREE.Vector3().crossVectors(Math.abs(pl.n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), pl.n).normalize(), v = new THREE.Vector3().crossVectors(pl.n, u);
      let poly: Corner[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
        const p = c.clone().addScaledVector(u, a * big).addScaledVector(v, b * big);
        return [p.x, p.y, p.z, pl.n.x, pl.n.y, pl.n.z, iu, iv];
      });
      for (const o of [...box, ...planes.filter((_, j) => j !== k)]) if ((poly = clip(poly, o)).length < 3) return;
      push(bucket(inside.surface), poly, 200 + k, s);
    });
    let radius = 0;
    for (const b of surfaces.values()) for (let k = 0; k < b.p.length; k += 3) radius = Math.max(radius, Math.hypot(b.p[k], b.p[k + 1], b.p[k + 2]));
    return { surfaces, centre: s, radius };
  }).filter((c) => c.surfaces.size > 0);
}
