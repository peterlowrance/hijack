// Where infantry can walk. Every walkable surface of the arena's boxes becomes
// nodes on a coarse grid, several high where there is something to walk under.
// One spreading search from the target then tells everybody which way to go, so
// forty soldiers cost no more than one.
import type { Solid, SolidGrid } from '../collision/solids';
import type { Vec } from '../core/vec';

/** Fits a soldier: tallest step, headroom, and the furthest it will jump down. */
const STEP = 0.45, HEAD = 1.7, DROP = 16;
/** Big arenas get wider cells instead of more of them. */
const MOST_CELLS = 16_000;
/** E, N, W, S, then the diagonals between them. The opposite of d is d ^ 2 within its group. */
const DI = [1, 0, -1, 0, 1, -1, -1, 1], DK = [0, 1, 0, -1, 1, 1, -1, -1];
const OPPOSITE = [2, 3, 0, 1, 6, 7, 4, 5];
/** Search distances are whole quarter metres. */
const UNIT = 0.25;
/** How far away being looked at still matters to someone sneaking round. */
const WATCHED = 24;
export const FAR = 0x3fffffff;

export class Nav {
  count = 0;
  x = new Float32Array(0); y = new Float32Array(0); z = new Float32Array(0);
  /** Nodes of cell c are first[c] up to first[c + 1]. */
  first = new Int32Array(1);
  /** Eight ways out of each node, and eight ways into it. -1 is no way. They differ where you can only jump down. */
  out = new Int32Array(0); into = new Int32Array(0); cost = new Uint8Array(0);
  /** 1 beside something tall enough to hide a crouching soldier. */
  hides = new Uint8Array(0);
  /** 1 beside a drop with nothing at the bottom. */
  rim = new Uint8Array(0);
  /** 1 if it is connected both ways with most of the arena. */
  main = new Uint8Array(0);
  /** Scratch for searches outward from one soldier. */
  seen = new Int32Array(0); from = new Int32Array(0); list = new Int32Array(0);
  stamp = 0;

  constructor(readonly cell: number, readonly i0: number, readonly k0: number, readonly w: number, readonly d: number) {}

  private at(x: number, z: number): number {
    const i = Math.floor(x / this.cell) - this.i0, k = Math.floor(z / this.cell) - this.k0;
    return i < 0 || k < 0 || i >= this.w || k >= this.d ? -1 : k * this.w + i;
  }
  /** The floor a body at this height stands on or falls towards, or -1. */
  node(x: number, y: number, z: number): number {
    const c = this.at(x, z);
    if (c < 0) return -1;
    let best = -1;
    for (let n = this.first[c]; n < this.first[c + 1]; n++) {
      if (this.y[n] <= y + 0.8 && (best < 0 || this.y[n] > this.y[best])) best = n;
    }
    return best;
  }
  /** Same, looking further out if there is no floor right here. */
  nearest(x: number, y: number, z: number, metres: number, mainOnly = false): number {
    const ok = (n: number): boolean => n >= 0 && (!mainOnly || this.main[n] === 1);
    const own = this.node(x, y, z);
    if (ok(own)) return own;
    const rings = Math.ceil(metres / this.cell);
    for (let r = 1; r <= rings; r++) {
      let best = -1, near = Infinity;
      for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k += Math.abs(i) === r ? 1 : 2 * r) {
        const n = this.node(x + i * this.cell, y, z + k * this.cell);
        if (!ok(n)) continue;
        const dx = this.x[n] - x, dy = this.y[n] - y, dz = this.z[n] - z, d = dx * dx + dz * dz + dy * dy * 0.25;
        if (d < near) { near = d; best = n; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  /** From n over `next` to `past` in one straight line: the way round the other side of the corner has to be open as well. */
  straight(n: number, next: number, past: number): boolean {
    const { out } = this;
    let a = 0, b = 0;
    while (a < 8 && out[n * 8 + a] !== next) a++;
    while (b < 8 && out[next * 8 + b] !== past) b++;
    if (a === b || a > 7 || b > 7) return a === b;
    const other = out[n * 8 + b];
    return other >= 0 && out[other * 8 + a] === past;
  }
  /** Metres that can be walked in a straight line, up to `max`. */
  open(x: number, y: number, z: number, dx: number, dz: number, max: number): number {
    let n = this.nearest(x, y, z, 1);
    if (n < 0) return max;
    for (let m = this.cell; m <= max; m += this.cell) {
      const next = this.node(x + dx * m, this.y[n] + 0.2, z + dz * m);
      if (next < 0 || this.y[n] - this.y[next] > 1.5) return m - this.cell;
      n = next;
    }
    return max;
  }

  /**
   * Search outward from a node, nearest first, for one that `accept` likes.
   * Writes the way there as x, z pairs and returns how many points, 0 if none.
   */
  seek(start: number, most: number, accept: (n: number, from: number) => boolean, route: Float32Array): number {
    if (start < 0) return 0;
    const { seen, from, list } = this, stamp = ++this.stamp;
    let head = 0, tail = 0;
    seen[start] = stamp; from[start] = -1; list[tail++] = start;
    while (head < tail && head < most) {
      const n = list[head++];
      if (n !== start && accept(n, start)) return this.trace(n, route);
      for (let d = 0; d < 8; d++) {
        const m = this.out[n * 8 + d];
        if (m < 0 || seen[m] === stamp) continue;
        seen[m] = stamp; from[m] = n; list[tail++] = m;
      }
    }
    return 0;
  }
  private trace(end: number, route: Float32Array): number {
    let long = 0;
    for (let n = end; this.from[n] >= 0; n = this.from[n]) long++;
    if (long * 2 > route.length) return 0;
    let i = long;
    for (let n = end; this.from[n] >= 0; n = this.from[n]) { i--; route[i * 2] = this.x[n]; route[i * 2 + 1] = this.z[n]; }
    return long;
  }
}

/** Which way everyone goes to reach one place. Worked out a little per tick; the last finished answer stays in use meanwhile. */
export class Field {
  /** Quarter metres left to walk, FAR where there is no way, and the next node on it. */
  dist = new Int32Array(0); via = new Int32Array(0);
  ready = false; running = false;
  /** Somebody stands further out than the last search went. Set by whoever finds out; the next search goes all the way. */
  short = false;
  goal = -1; lookX = 0; lookZ = 0;
  private nextDist = new Int32Array(0); private nextVia = new Int32Array(0);
  private readonly heads = new Int32Array(256).fill(-1);
  private after = new Int32Array(0); private before = new Int32Array(0);
  private bucket = 0; private limit = FAR; private queued = 0; private around = false;

  constructor(readonly nav: Nav) {
    const n = nav.count;
    this.dist = new Int32Array(n).fill(FAR); this.via = new Int32Array(n).fill(-1);
    this.nextDist = new Int32Array(n); this.nextVia = new Int32Array(n);
    this.after = new Int32Array(n); this.before = new Int32Array(n);
  }

  /** `look` is where the target faces: walking there, close in, costs four times as much, so the way found comes in from the side or behind. Stops `limit` quarter metres out. */
  begin(goal: number, look: { x: number; z: number } | null, limit: number): void {
    this.goal = goal; this.running = true; this.short = false; this.around = !!look;
    this.lookX = look?.x ?? 0; this.lookZ = look?.z ?? 0;
    this.nextDist.fill(FAR); this.nextVia.fill(-1);
    this.heads.fill(-1); this.bucket = 0; this.queued = 0; this.limit = limit;
    this.offer(goal, 0, -1);
    // Up where nobody can follow: gather below.
    if (!this.nav.main[goal]) {
      const { nav } = this, below = nav.nearest(nav.x[goal], nav.y[goal], nav.z[goal], 40, true);
      if (below >= 0) this.offer(below, 32, -1);
    }
  }

  /** Settle up to `n` nodes. */
  advance(n: number): void {
    const { nav, nextDist } = this;
    while (n-- > 0 && this.queued && this.bucket <= this.limit) {
      while (this.heads[this.bucket & 255] < 0) this.bucket++;
      const u = this.heads[this.bucket & 255], du = nextDist[u];
      this.unlink(u, this.bucket & 255);
      for (let d = 0; d < 8; d++) {
        const m = nav.into[u * 8 + d];
        if (m < 0) continue;
        const cost = nav.cost[u * 8 + d] * (this.around && this.watched(m) ? 4 : 1);
        if (du + cost < nextDist[m]) this.offer(m, du + cost, u);
      }
    }
    if (this.queued && this.bucket <= this.limit) return;
    [this.dist, this.nextDist] = [this.nextDist, this.dist];
    [this.via, this.nextVia] = [this.nextVia, this.via];
    this.ready = true; this.running = false;
  }
  /** The whole answer at once. */
  finish(): void { while (this.running) this.advance(FAR); }

  private watched(n: number): boolean {
    const { nav, goal } = this, x = nav.x[n] - nav.x[goal], z = nav.z[n] - nav.z[goal], ahead = x * this.lookX + z * this.lookZ, q = x * x + z * z;
    return ahead > 0 && q < WATCHED * WATCHED && ahead * ahead > 0.3 * q;
  }
  private offer(n: number, dist: number, via: number): void {
    if (this.nextDist[n] !== FAR) this.unlink(n, this.nextDist[n] & 255);
    this.nextDist[n] = dist; this.nextVia[n] = via;
    const b = dist & 255, head = this.heads[b];
    this.after[n] = head; this.before[n] = -1;
    if (head >= 0) this.before[head] = n;
    this.heads[b] = n;
    this.queued++;
  }
  private unlink(n: number, b: number): void {
    const a = this.after[n], p = this.before[n];
    if (p >= 0) this.after[p] = a; else this.heads[b] = a;
    if (a >= 0) this.before[a] = p;
    this.queued--;
  }
}

// ---------- reading the boxes ----------

let low = 0, high = 0, up = 1;
/** Where the upright line at (x, z) is inside a box, made `grow` wider. Writes low, high and how level its top is. */
function column(s: Solid, x: number, z: number, grow: number): boolean {
  const rx = x - s.c.x, rz = z - s.c.z;
  low = -1e9; high = 1e9; up = 1;
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? s.ax : i === 1 ? s.ay : s.az, h = i === 0 ? s.h.x + grow : i === 1 ? s.h.y : s.h.z + grow;
    const p = a.x * rx + a.z * rz, q = a.y;
    if (Math.abs(q) < 1e-6) {
      if (Math.abs(p) > h) return false;
      continue;
    }
    const t1 = (-h - p) / q, t2 = (h - p) / q;
    low = Math.max(low, Math.min(t1, t2));
    const far = Math.max(t1, t2);
    if (far < high) { high = far; up = Math.abs(q); }
    if (low > high) return false;
  }
  low += s.c.y; high += s.c.y;
  return true;
}

/** Stretches of solid above each cell, as linked lists in plain arrays. */
class Columns {
  readonly head: Int32Array;
  readonly next: number[] = []; readonly low: number[] = []; readonly high: number[] = []; readonly up: number[] = []; readonly solid: number[] = [];
  constructor(cells: number) { this.head = new Int32Array(cells).fill(-1); }
  add(c: number, id: number): void {
    this.next.push(this.head[c]);
    this.head[c] = this.next.length - 1;
    this.low.push(low); this.high.push(high); this.up.push(up); this.solid.push(id);
  }
  /** Something solid between two heights. */
  between(c: number, from: number, to: number): boolean {
    for (let i = this.head[c]; i >= 0; i = this.next[i]) if (this.high[i] > from && this.low[i] < to) return true;
    return false;
  }
}

/**
 * Builds the map. Stops for breath often, so a wall breaking mid-fight never
 * costs a frame. `nasty` names places nobody would choose to walk: a box, like acid, or a floor under water.
 */
export function* survey(g: SolidGrid, nasty: (solid: number, at: Vec) => boolean = () => false): Generator<void, Nav> {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const s of g.solids) {
    if (s.tag !== 'ground' || !s.alive) continue;
    x0 = Math.min(x0, s.min.x); z0 = Math.min(z0, s.min.z); x1 = Math.max(x1, s.max.x); z1 = Math.max(z1, s.max.z);
  }
  if (!(x1 > x0)) return new Nav(1, 0, 0, 0, 0);
  const cell = Math.max(1, Math.sqrt(((x1 - x0) * (z1 - z0)) / MOST_CELLS)), grow = Math.max(0.42, cell * 0.45);
  const i0 = Math.floor(x0 / cell), k0 = Math.floor(z0 / cell), w = Math.ceil(x1 / cell) - i0, d = Math.ceil(z1 / cell) - k0;
  const nav = new Nav(cell, i0, k0, w, d), solid = new Columns(w * d), blocked = new Columns(w * d);
  let work = 0;

  for (const s of g.solids) {
    if (!s.alive) continue;
    const ia = Math.max(0, Math.floor((s.min.x - grow) / cell) - i0), ib = Math.min(w - 1, Math.floor((s.max.x + grow) / cell) - i0);
    const ka = Math.max(0, Math.floor((s.min.z - grow) / cell) - k0), kb = Math.min(d - 1, Math.floor((s.max.z + grow) / cell) - k0);
    for (let k = ka; k <= kb; k++) {
      for (let i = ia; i <= ib; i++) {
        const x = (i + i0 + 0.5) * cell, z = (k + k0 + 0.5) * cell, c = k * w + i;
        if (column(s, x, z, 0)) solid.add(c, s.id);
        if (column(s, x, z, grow)) blocked.add(c, s.id);
      }
      if ((work += ib - ia + 1) > 700) { work = 0; yield; }
    }
  }

  const x: number[] = [], y: number[] = [], z: number[] = [], on: Solid[] = [], avoid: boolean[] = [], first = new Int32Array(w * d + 1);
  for (let c = 0; c < w * d; c++) {
    first[c] = x.length;
    for (let i = solid.head[c]; i >= 0; i = solid.next[i]) {
      const top = solid.high[i];
      if (solid.up[i] < 0.7 || solid.between(c, top + 0.05, top + HEAD) || blocked.between(c, top + STEP, top + HEAD)) continue;
      let twice = false;
      for (let n = first[c]; n < x.length; n++) twice ||= Math.abs(y[n] - top) < 0.05;
      if (twice) continue;
      x.push(((c % w) + i0 + 0.5) * cell); y.push(top); z.push((Math.floor(c / w) + k0 + 0.5) * cell); on.push(g.solids[solid.solid[i]]);
      avoid.push(nasty(solid.solid[i], { x: x[x.length - 1], y: top, z: z[z.length - 1] }));
    }
    if (c % 1500 === 1499) yield;
  }
  const count = first[w * d] = x.length;
  Object.assign(nav, {
    count, first, x: Float32Array.from(x), y: Float32Array.from(y), z: Float32Array.from(z),
    out: new Int32Array(count * 8).fill(-1), into: new Int32Array(count * 8).fill(-1), cost: new Uint8Array(count * 8),
    hides: new Uint8Array(count), rim: new Uint8Array(count), main: new Uint8Array(count),
    seen: new Int32Array(count), from: new Int32Array(count), list: new Int32Array(count),
  });
  yield;

  for (let c = 0; c < w * d; c++) {
    const i = c % w, k = (c - i) / w;
    for (let n = first[c]; n < first[c + 1]; n++) {
      for (let e = 0; e < 8; e++) {
        const ni = i + DI[e], nk = k + DK[e];
        if (ni < 0 || nk < 0 || ni >= w || nk >= d) continue;
        const beside = nk * w + ni;
        if (solid.head[beside] < 0) nav.rim[n] = 1;
        // Never cut a corner: both sides of a diagonal must be open too.
        if (e > 3 && (nav.out[n * 8 + e - 4] < 0 || nav.out[n * 8 + ((e - 3) & 3)] < 0)) continue;
        let m = reach(first, x, y, z, on, n, beside, STEP);
        if (m < 0 && e < 4) {
          if (blocked.between(beside, y[n] + STEP, y[n] + 1.2)) { nav.hides[n] = 1; continue; }
          // The cell along the foot of a ledge has no room to stand: look past it for the way down.
          const pi = ni + DI[e], pk = nk + DK[e];
          if (first[beside] === first[beside + 1] && pi >= 0 && pk >= 0 && pi < w && pk < d) m = reach(first, x, y, z, on, n, pk * w + pi, -STEP);
        }
        if (m >= 0) nav.out[n * 8 + e] = m;
      }
    }
    if (c % 700 === 699) yield;
  }
  for (let n = 0; n < count; n++) {
    let tight = 0;
    const bad = avoid[n] ? 40 : 0;
    for (let e = 0; e < 8; e++) if (nav.out[n * 8 + e] < 0) tight = 2;
    for (let e = 0; e < 8; e++) {
      const m = nav.out[n * 8 + e], at = m * 8 + OPPOSITE[e];
      if (m < 0) continue;
      const down = y[n] - y[m];
      if (nav.into[at] >= 0 && y[nav.into[at]] <= y[n]) continue;
      nav.into[at] = n;
      nav.cost[at] = Math.min(60, Math.round(Math.hypot(x[n] - x[m], z[n] - z[m]) / UNIT) + tight + bad + (down > 1 ? 6 + down * 2 : 0));
    }
    if (n % 1500 === 1499) yield;
  }
  markMain(nav);
  return nav;
}

/** Height of the top of a box above a point, as if it went on for ever. */
const topOf = (s: Solid, x: number, z: number): number => s.c.y + (s.h.y - s.ay.x * (x - s.c.x) - s.ay.z * (z - s.c.z)) / s.ay.y;
function covers(s: Solid, x: number, z: number): boolean {
  const dx = x - s.c.x, dz = z - s.c.z, dy = topOf(s, x, z) - s.c.y;
  return Math.abs(s.ax.x * dx + s.ax.y * dy + s.ax.z * dz) <= s.h.x && Math.abs(s.az.x * dx + s.az.y * dy + s.az.z * dz) <= s.h.z;
}
/** How high the ledge is where one box's top begins, walking there from another's. A ramp is walked on to at its foot, not up its side. */
function ledge(from: Solid, to: Solid, ax: number, az: number, bx: number, bz: number): number {
  let x = bx, z = bz;
  for (let k = 7; k >= 0; k--) {
    const px = ax + ((bx - ax) * k) / 8, pz = az + ((bz - az) * k) / 8;
    if (!covers(to, px, pz)) break;
    x = px; z = pz;
  }
  return topOf(to, x, z) - topOf(from, x, z);
}

/** The floor in a cell you can walk or jump down to from node n, stepping up `most` at the edge between them. */
function reach(first: Int32Array, x: number[], y: number[], z: number[], on: Solid[], n: number, c: number, most: number): number {
  let best = -1;
  for (let m = first[c]; m < first[c + 1]; m++) {
    const rise = y[m] - y[n], ramp = most > 0 && (on[m].pitch || on[n].pitch);
    if (rise < -DROP || (ramp ? on[m] !== on[n] && ledge(on[n], on[m], x[n], z[n], x[m], z[m]) : rise) > most) continue;
    if (best < 0 || Math.abs(rise) < Math.abs(y[best] - y[n])) best = m;
  }
  return best;
}

/** Finds the largest stretch connected both ways. */
function markMain(nav: Nav): void {
  const group = new Int32Array(nav.count);
  let groups = 0, best = 0, most = 0;
  for (let s = 0; s < nav.count; s++) {
    if (group[s]) continue;
    let head = 0, tail = 0;
    group[s] = ++groups; nav.list[tail++] = s;
    while (head < tail) {
      const n = nav.list[head++];
      for (let e = 0; e < 8; e++) {
        const m = nav.out[n * 8 + e];
        if (m < 0 || group[m] || nav.out[m * 8 + OPPOSITE[e]] !== n) continue;
        group[m] = groups; nav.list[tail++] = m;
      }
    }
    if (tail > most) { most = tail; best = groups; }
  }
  for (let n = 0; n < nav.count; n++) nav.main[n] = group[n] === best ? 1 : 0;
}
