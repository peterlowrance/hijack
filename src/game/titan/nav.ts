// Where something titan-sized can walk. A coarse height map of the arena, built
// a few cells a tick, plus walking distances from wherever everyone is going.
// Cover that breaks is ignored: a titan goes through it.
import type { World } from '../core/world';
import type { Solid, SolidGrid } from '../collision/solids';
import { vec, type Vec } from '../core/vec';

/** STEP: the tallest ledge every titan walks up. */
const PER_TICK = 160, BIGGEST = 4000, CLEARANCE = 6.2, HALF = 1.4, STEP = 1.2, FIELDS = 3, ROOF = 0.2;
const DOWN = vec(0, -1, 0), UP = vec(0, 1, 0);
const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
const near: Solid[] = [];

/** Standing at a point, a ramp close by is a wall: its surface there is too high to step on to. */
function rampBeside(s: Solid, x: number, y: number, z: number): boolean {
  for (let n = 0; n < 8; n++) {
    const dx = x + Math.sin((n * Math.PI) / 4) * HALF - s.c.x, dz = z + Math.cos((n * Math.PI) / 4) * HALF - s.c.z;
    const dy = (s.h.y - s.ay.x * dx - s.ay.z * dz) / s.ay.y;
    if (s.c.y + dy < y + STEP || s.c.y + dy > y + CLEARANCE + 1) continue;
    if (Math.abs(s.ax.x * dx + s.ax.y * dy + s.ax.z * dz) < s.h.x && Math.abs(s.az.x * dx + s.az.y * dy + s.az.z * dz) < s.h.z) return true;
  }
  return false;
}

interface Field { goal: number; used: number; far: Int32Array }

export class Nav {
  readonly size: number; readonly nx: number; readonly nz: number;
  private readonly x0: number; private readonly z0: number; private readonly top: number;
  /** Floor height of each cell; NaN where a titan cannot stand. */
  private readonly high: Float32Array;
  /** Bit per direction in DX/DZ. */
  private readonly ways: Uint8Array;
  /** Cells with the same number can reach each other. 0 = nowhere. */
  private readonly part: Int32Array;
  /** The floor here is a ramp. */
  private readonly tilted: Uint8Array;
  /** Cells in each region. The biggest is the ground everyone fights on. */
  private readonly room: number[] = [0];
  private readonly line: Int32Array;
  private readonly fields: Field[] = [];
  private built = 0;
  private main = 0;
  ready = false;

  constructor(private readonly g: SolidGrid) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = 0;
    for (const s of g.solids) {
      top = Math.max(top, s.max.y);
      if (s.tag !== 'ground' || !s.alive) continue;
      x0 = Math.min(x0, s.min.x); z0 = Math.min(z0, s.min.z); x1 = Math.max(x1, s.max.x); z1 = Math.max(z1, s.max.z);
    }
    if (x0 > x1) x0 = z0 = x1 = z1 = 0;
    this.size = Math.max(2.4, Math.sqrt(((x1 - x0) * (z1 - z0)) / BIGGEST));
    this.x0 = x0; this.z0 = z0; this.top = top + 1;
    this.nx = Math.max(1, Math.ceil((x1 - x0) / this.size)); this.nz = Math.max(1, Math.ceil((z1 - z0) / this.size));
    const n = this.nx * this.nz;
    this.high = new Float32Array(n).fill(NaN);
    this.tilted = new Uint8Array(n); this.ways = new Uint8Array(n); this.part = new Int32Array(n); this.line = new Int32Array(n);
  }

  /** Do a little more of the map. */
  build(): void {
    if (this.ready) return;
    const end = Math.min(this.high.length, this.built + PER_TICK);
    for (; this.built < end; this.built++) this.high[this.built] = this.floor(this.built);
    if (this.built < this.high.length) return;
    this.connect();
    this.ready = true;
  }

  private cx(i: number): number { return this.x0 + ((i % this.nx) + 0.5) * this.size; }
  private cz(i: number): number { return this.z0 + (Math.floor(i / this.nx) + 0.5) * this.size; }
  private index(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.size), k = Math.floor((z - this.z0) / this.size);
    return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? -1 : k * this.nx + i;
  }

  /** The lowest floor here with headroom for a titan. A ramp comes first, or the gap under its high end would cut it off. */
  private floor(i: number): number {
    const x = this.cx(i), z = this.cz(i);
    let y = this.top, found = NaN;
    for (let n = 0; n < 8; n++) {
      const hit = this.g.ray({ x, y, z }, DOWN, 200);
      if (!hit) break;
      y -= hit.dist;
      const s = this.g.solids[hit.solid];
      if (s.hp === undefined && hit.normal.y > 0.7 && this.stands(x, y, z)) {
        found = y;
        this.tilted[i] = s.pitch ? 1 : 0;
        if (s.tag === 'ground' && s.pitch) break;
      }
      y -= 0.01;
    }
    return found;
  }
  private stands(x: number, y: number, z: number): boolean {
    const up = this.g.ray({ x, y: y + 0.05, z }, UP, CLEARANCE);
    if (up && this.g.solids[up.solid].hp === undefined) return false;
    this.g.query({ x: x - HALF, y: y + STEP, z: z - HALF }, { x: x + HALF, y: y + CLEARANCE, z: z + HALF }, near);
    for (const s of near) {
      if (s.hp !== undefined) continue;
      if (s.tag === 'ground' && s.pitch) {
        if (rampBeside(s, x, y, z)) return false;
        continue;
      }
      const dx = x - s.c.x, dz = z - s.c.z;
      if (Math.abs(s.ax.x * dx + s.ax.z * dz) < s.h.x + HALF && Math.abs(s.az.x * dx + s.az.z * dz) < s.h.z + HALF) return false;
    }
    return true;
  }

  private connect(): void {
    const { high, ways, nx, nz } = this;
    for (let i = 0; i < high.length; i++) {
      if (Number.isNaN(high[i])) continue;
      for (let d = 0; d < 4; d++) {
        const a = (i % nx) + DX[d], b = Math.floor(i / nx) + DZ[d];
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const j = b * nx + a, rise = Math.abs(high[j] - high[i]);
        // Two floors this close in height are one, unless one is a ramp met from the side.
        if (rise <= (this.tilted[i] || this.tilted[j] ? 0.5 : STEP) || (rise <= this.size * 0.9 && this.ramp(i, j))) ways[i] |= 1 << d;
      }
    }
    let label = 0;
    for (let i = 0; i < high.length; i++) {
      if (this.part[i] || Number.isNaN(high[i])) continue;
      label++;
      let head = 0, tail = 0;
      this.line[tail++] = i; this.part[i] = label;
      while (head < tail) {
        const c = this.line[head++];
        for (let d = 0; d < 4; d++) {
          if (!(ways[c] & (1 << d))) continue;
          const j = c + DX[d] + DZ[d] * nx;
          if (!this.part[j]) { this.part[j] = label; this.line[tail++] = j; }
        }
      }
      this.room.push(tail);
      this.main = Math.max(this.main, tail);
    }
  }
  /** Climbs evenly all the way across, without a ledge. */
  private ramp(i: number, j: number): boolean {
    const from = Math.max(this.high[i], this.high[j]) + 0.6, n = Math.ceil(this.size / 0.5);
    let last = this.high[i];
    for (let s = 1; s <= n; s++) {
      const x = this.cx(i) + ((this.cx(j) - this.cx(i)) * s) / n, z = this.cz(i) + ((this.cz(j) - this.cz(i)) * s) / n;
      const hit = this.g.ray({ x, y: from, z }, DOWN, 8), y = hit ? from - hit.dist : NaN;
      if (!(Math.abs(y - last) < 0.5)) return false;
      last = y;
    }
    return true;
  }

  /** Floor height, or NaN where a titan cannot stand. Until the map is finished, everywhere is flat. */
  height(x: number, z: number, y: number): number {
    if (!this.ready) return y;
    const i = this.index(x, z);
    return i < 0 ? NaN : this.high[i];
  }
  /** This cell's floor is one that a titan standing at `y` could be on, or drop to. Beside a wall, the only floor a cell knows may be the top of it. */
  private reachable(i: number, y: number): boolean {
    return !Number.isNaN(this.high[i]) && this.high[i] <= y + STEP * 1.5;
  }
  /** A straight walk that never leaves the floor or meets anything solid. */
  open(from: Vec, bx: number, bz: number): boolean {
    if (!this.ready) return true;
    const { x: ax, z: az } = from, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (this.size * 0.5)));
    const own = this.index(ax, az), odd = own >= 0 && !this.reachable(own, from.y);
    let last = -1;
    for (let s = 1; s <= n; s++) {
      const i = this.index(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n);
      if (odd && i === own) continue;                  // it is standing here, whatever the map says
      if (i < 0 || Number.isNaN(this.high[i])) return false;
      if (last >= 0 && i !== last && !this.joined(last, i)) return false;
      last = i;
    }
    return true;
  }

  /** You can walk from one of these neighbours to the other. Corner to corner, both ways round have to be open. */
  private joined(a: number, b: number): boolean {
    const di = (b % this.nx) - (a % this.nx), dk = Math.floor(b / this.nx) - Math.floor(a / this.nx);
    const e = di > 0 ? 0 : 2, s = dk > 0 ? 1 : 3, ways = this.ways[a];
    if (!dk) return !!(ways & (1 << e));
    if (!di) return !!(ways & (1 << s));
    return !!(ways & (1 << e)) && !!(ways & (1 << s)) && !!(this.ways[a + di] & (1 << s)) && !!(this.ways[a + dk * this.nx] & (1 << e));
  }

  /** Which way to walk from one place to another, around everything solid. False when there is no way, and `out` points straight there. */
  toward(from: Vec, to: Vec, out: Vec): boolean {
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    out.x = dx / l; out.y = 0; out.z = dz / l;
    if (!this.ready || this.open(from, to.x, to.z)) return true;
    const at = this.nearest(from, 0, from.y), goal = at < 0 ? -1 : this.nearest(to, this.part[at]);
    if (goal < 0) return false;
    const { far } = this.field(goal);
    let best = at, less = far[at];
    if (less < 0) return false;
    for (let d = 0; d < 4; d++) {
      if (!(this.ways[at] & (1 << d))) continue;
      const j = at + DX[d] + DZ[d] * this.nx;
      if (far[j] >= 0 && far[j] < less) { less = far[j]; best = j; }
      // Cut the corner when both ways round it are open.
      const e = (d + 1) % 4;
      if (!(this.ways[j] & (1 << e)) || !(this.ways[at] & (1 << e))) continue;
      const k = j + DX[e] + DZ[e] * this.nx;
      if (far[k] >= 0 && far[k] < less) { less = far[k]; best = k; }
    }
    // In a cell that is not its own, it has to get to the middle of the nearest good one first.
    if (this.index(from.x, from.z) !== at) best = at;
    const x = this.cx(best) - from.x, z = this.cz(best) - from.z, m = Math.hypot(x, z);
    if (m > 0.05) { out.x = x / m; out.z = z / m; }
    return true;
  }

  /** Stuck on top of something it leapt on to: above the floor this map knows, or on a region too small to fight on. */
  stranded(p: Vec): boolean {
    if (!this.ready) return false;
    const i = this.index(p.x, p.z);
    return i >= 0 && this.reachable(i, p.y) && (p.y - this.high[i] > 1.5 || (this.part[i] > 0 && this.room[this.part[i]] < this.main * ROOF));
  }
  /** The nearest place to step off and land on that floor again. Written to `out`; false when there is none within 30 m. */
  wayDown(p: Vec, out: Vec): boolean {
    for (let r = 2; r <= 30; r += 2) {
      for (let n = 0; n < 12; n++) {
        const x = p.x + Math.sin((n * Math.PI) / 6) * r, z = p.z + Math.cos((n * Math.PI) / 6) * r, y = this.height(x, z, p.y);
        if (Number.isNaN(y) || p.y - y < 1.5) continue;
        const from = { x, y: p.y + 1.5, z }, hit = this.g.ray(from, DOWN, 60);
        // Straight down to the floor, with nothing tall between here and there.
        if (!hit || from.y - hit.dist - y > 0.5 || !this.g.clear({ x: p.x, y: p.y + 1.5, z: p.z }, from)) continue;
        out.x = x; out.y = y; out.z = z;
        return true;
      }
    }
    return false;
  }

  /** The closest cell a titan can stand in; `part` 0 accepts any region, and `y` leaves out floors too high to step on to from there. */
  private nearest(p: Vec, part: number, y = Infinity): number {
    const i0 = Math.floor((p.x - this.x0) / this.size), k0 = Math.floor((p.z - this.z0) / this.size);
    let best = -1, gap = Infinity;
    for (let r = 0; r <= 10 && best < 0; r++) {
      for (let k = k0 - r; k <= k0 + r; k++) {
        for (let i = i0 - r; i <= i0 + r; i++) {
          if (Math.max(Math.abs(i - i0), Math.abs(k - k0)) !== r || i < 0 || k < 0 || i >= this.nx || k >= this.nz) continue;
          const c = k * this.nx + i, d = (i - i0) ** 2 + (k - k0) ** 2;
          if (this.part[c] && (!part || this.part[c] === part) && d < gap && this.reachable(c, y)) { gap = d; best = c; }
        }
      }
    }
    return best;
  }

  private clock = 0;
  private field(goal: number): Field {
    this.clock++;
    let f = this.fields.find((o) => o.goal === goal);
    if (!f) {
      if (this.fields.length < FIELDS) this.fields.push(f = { goal, used: 0, far: new Int32Array(this.high.length) });
      else f = this.fields.reduce((a, b) => (a.used <= b.used ? a : b));
      f.goal = goal;
      f.far.fill(-1);
      let head = 0, tail = 0;
      this.line[tail++] = goal; f.far[goal] = 0;
      while (head < tail) {
        const c = this.line[head++];
        for (let d = 0; d < 4; d++) {
          if (!(this.ways[c] & (1 << d))) continue;
          const j = c + DX[d] + DZ[d] * this.nx;
          if (f.far[j] < 0) { f.far[j] = f.far[c] + 1; this.line[tail++] = j; }
        }
      }
    }
    f.used = this.clock;
    return f;
  }
}

// One map per set of boxes. Breaking cover never makes a new one: a titan goes through it anyway.
interface Maps { shape: number; nav: Nav; /** Being drawn, while the old one stays in use. */ next: Nav | null }
const maps = new WeakMap<SolidGrid, Maps>();
export function navOf(w: World): Nav {
  const { solids } = w;
  let m = maps.get(solids);
  if (!m) maps.set(solids, (m = { shape: solids.shape, nav: new Nav(solids), next: null }));
  else if (m.shape !== solids.shape) { m.shape = solids.shape; m.next = new Nav(solids); }
  return m.nav;
}
/** Draw a little more of it, once a tick. */
export function buildNav(w: World): void {
  const nav = navOf(w), m = maps.get(w.solids);
  nav.build();
  m.next?.build();
  if (m.next?.ready) { m.nav = m.next; m.next = null; }
}
