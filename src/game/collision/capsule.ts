// Moving an upright capsule through the boxes. The only code that changes a
// body's position because of its velocity.
import { DT } from '../core/tuning';
import type { Capsule } from '../core/types';
import { copy, set, vec, type Vec } from '../core/vec';
import type { Solid, SolidGrid } from './solids';

/** Contacts steeper than this are walls, not floor. */
const FLOOR = 0.7;
const DOWN = vec(0, -1, 0);
/** A ledge is felt for this far in front of the body. */
const TOE = 0.05;
const near: Solid[] = [];
const push = vec();

const clampGap = (n: number, h: number): number => (n > h ? n - h : n < -h ? n + h : 0);
const along = (a: Vec, x: number, y: number, z: number): number => a.x * x + a.y * y + a.z * z;

/** How deep a capsule standing at `pos` is inside a box. Writes the way out to `push`. 0 = not touching. */
function depth(pos: Vec, r: number, height: number, s: Solid): number {
  const L = height - 2 * r, ox = pos.x - s.c.x, oy = pos.y + r - s.c.y, oz = pos.z - s.c.z;
  const p0 = along(s.ax, ox, oy, oz), p1 = along(s.ay, ox, oy, oz), p2 = along(s.az, ox, oy, oz);
  const d0 = s.ax.y * L, d1 = s.ay.y * L, d2 = s.az.y * L, { x: h0, y: h1, z: h2 } = s.h;
  // Closest point between the capsule's core line and the box: the distance is convex, so bisect its slope.
  const slope = (t: number): number =>
    clampGap(p0 + d0 * t, h0) * d0 + clampGap(p1 + d1 * t, h1) * d1 + clampGap(p2 + d2 * t, h2) * d2;
  let t = 0;
  if (slope(0) < 0) {
    if (slope(1) <= 0) t = 1;
    else {
      let lo = 0, hi = 1;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (slope(m) < 0) lo = m; else hi = m; }
      t = (lo + hi) / 2;
    }
  }
  const a = clampGap(p0 + d0 * t, h0), b = clampGap(p1 + d1 * t, h1), c = clampGap(p2 + d2 * t, h2), q = a * a + b * b + c * c;
  if (q >= r * r) return 0;
  if (q > 1e-12) {
    const l = Math.sqrt(q);
    push.x = (s.ax.x * a + s.ay.x * b + s.az.x * c) / l;
    push.y = (s.ax.y * a + s.ay.y * b + s.az.y * c) / l;
    push.z = (s.ax.z * a + s.ay.z * b + s.az.z * c) / l;
    return r - l;
  }
  // The core itself is inside: leave by the nearest face.
  let best = Infinity;
  const out = (axis: Vec, far: number, sign: number): void => {
    if (far >= best) return;
    best = far;
    push.x = axis.x * sign; push.y = axis.y * sign; push.z = axis.z * sign;
  };
  const face = (axis: Vec, h: number, p: number, d: number): void => {
    out(axis, h - (Math.min(p, p + d) - r), 1);
    out(axis, Math.max(p, p + d) + r + h, -1);
  };
  face(s.ax, h0, p0, d0); face(s.ay, h1, p1, d1); face(s.az, h2, p2, d2);
  return best;
}

/**
 * Push out of the deepest box first, which is what stops bodies catching on
 * seams. `walking` treats the edge of a step as a wall: glancing off it would
 * throw a running body into the air on every stair.
 */
function settle(g: SolidGrid, b: Capsule, walking: boolean): void {
  for (let n = 0; n < 6; n++) {
    const { pos, radius: r } = b;
    g.query({ x: pos.x - r, y: pos.y, z: pos.z - r }, { x: pos.x + r, y: pos.y + b.height, z: pos.z + r }, near);
    let deep = 1e-5, x = 0, y = 0, z = 0, id = -1;
    for (const s of near) {
      const d = depth(pos, r, b.height, s);
      if (d > deep) { deep = d; x = push.x; y = push.y; z = push.z; id = s.id; }
    }
    if (id < 0) return;
    if (y > FLOOR) {
      pos.y += deep / y;                               // straight up, so nobody creeps down a ramp
      b.grounded = true;
      set(b.groundNormal, { x, y, z });
      if (b.vel.y < 0) b.vel.y = 0;
      continue;
    }
    const flat = Math.hypot(x, z);
    if (walking && y > 0 && flat > 1e-6) { deep /= flat; x /= flat; y = 0; z /= flat; }
    pos.x += x * deep; pos.y += y * deep; pos.z += z * deep;
    if (Math.abs(y) < 0.3) b.wall = { normal: { x, y, z }, solid: id };
    const into = b.vel.x * x + b.vel.y * y + b.vel.z * z;
    if (into < 0) { b.vel.x -= into * x; b.vel.y -= into * y; b.vel.z -= into * z; }
  }
}

/** The wall it ran into is a low ledge: stand it on top. From there `lip` holds it up until its middle is over the edge. */
function stepUp(g: SolidGrid, b: Capsule, from: Vec, vel: Vec, h: number): void {
  const { normal } = b.wall, l = Math.hypot(normal.x, normal.z), dx = -normal.x / l, dz = -normal.z / l;
  if (l < 1e-6 || vel.x * dx + vel.z * dz < 0.2) return;
  const pos = copy(b.pos), speed = copy(b.vel), wall = b.wall, grounded = b.grounded;
  const x = from.x + vel.x * h, z = from.z + vel.z * h, top = from.y + b.step + 0.05, far = b.radius + TOE;
  const hit = g.ray({ x: x + dx * far, y: top, z: z + dz * far }, DOWN, b.step + 0.05);
  if (hit && hit.dist < b.step + 0.04 && hit.normal.y > FLOOR) {
    set(b.pos, { x, y: top - hit.dist + 0.02, z });
    b.vel.x = vel.x; b.vel.z = vel.z; b.wall = null;
    settle(g, b, true);
    if (!b.wall) { b.grounded = true; b.vel.y = Math.max(0, b.vel.y); b.lip = { x: dx, y: 0, z: dz }; return; }
  }
  set(b.pos, pos); set(b.vel, speed); b.wall = wall; b.grounded = grounded;
}

/** Stay on the floor when walking off a small drop or down a ramp, and on a ledge with only the front of the feet on it. */
function holdFloor(g: SolidGrid, b: Capsule): void {
  const from = { x: b.pos.x, y: b.pos.y + b.radius, z: b.pos.z };
  if (b.lip) {
    const far = b.radius + TOE, ledge = g.ray({ x: from.x + b.lip.x * far, y: from.y, z: from.z + b.lip.z * far }, DOWN, b.radius + 0.1);
    if (ledge && ledge.normal.y > FLOOR && ledge.dist > b.radius - 0.1) { stand(g, b, ledge.dist); return; }
    b.lip = null;
  }
  const hit = g.ray(from, DOWN, b.radius + b.step);
  if (hit && hit.normal.y > FLOOR) stand(g, b, hit.dist);
}
function stand(g: SolidGrid, b: Capsule, down: number): void {
  b.pos.y -= down - b.radius - 0.001;
  settle(g, b, true);
  b.grounded = true; b.vel.y = 0;
}

/** Move one tick by its velocity. Gravity is the caller's job. Updates grounded, wall and the tick counters. */
export function moveCapsule(g: SolidGrid, b: Capsule): void {
  const was = b.grounded, n = Math.max(1, Math.ceil((Math.hypot(b.vel.x, b.vel.y, b.vel.z) * DT) / (b.radius * 0.5)));
  b.grounded = false; b.wall = null;
  for (let i = 0; i < n; i++) {
    const h = DT / n, from = copy(b.pos), vel = copy(b.vel);
    b.pos.x += vel.x * h; b.pos.y += vel.y * h; b.pos.z += vel.z * h;
    settle(g, b, was);
    if (b.wall && (was || b.grounded) && b.step > 0) stepUp(g, b, from, vel, h);
  }
  if (was && !b.grounded && b.vel.y <= 0.01) holdFloor(g, b);
  if (b.grounded) { b.groundTicks++; b.airTicks = 0; } else { b.airTicks++; b.groundTicks = 0; b.lip = null; }
}

/** Put a body somewhere at once, without the view smearing it across the gap. */
export function teleport(b: Capsule, to: Vec): void {
  set(b.pos, to); set(b.prev, to);
}

/** Metres from a point to a body's surface. 0 when inside. */
export function gapTo(b: Capsule, at: Vec): number {
  const y = Math.min(Math.max(at.y, b.pos.y + b.radius), b.pos.y + b.height - b.radius);
  return Math.max(0, Math.hypot(at.x - b.pos.x, at.y - y, at.z - b.pos.z) - b.radius);
}
export const middle = (b: Capsule): Vec => ({ x: b.pos.x, y: b.pos.y + b.height / 2, z: b.pos.z });
