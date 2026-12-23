// The bot's own sense of the way round. It uses the same maps the enemies do,
// but its own copies, so watching a fight through a bot never changes it.
import type { Solid } from '../collision/solids';
import type { Vec } from '../core/vec';
import type { World } from '../core/world';
import { floods, wadingIn } from '../director/liquid';
import { FAR, Field, survey, type Nav } from '../enemies/nav';
import { Nav as TitanNav } from '../titan/nav';

const REFRESH = 45;
/** Metres up that take a jump. */
const LEDGE = 0.5;

export class Paths {
  private nav: Nav;
  private field: Field;
  private big: TitanNav;
  private shape = -1;
  /** Pools nobody would choose to stand in. */
  private acid: Solid[] = [];
  private goalX = Infinity; private goalZ = Infinity; private since = -Infinity;

  constructor(private readonly w: World) { this.look(); }

  /** Breaking cover only opens ways. A new shape, like a boss lying down or a ship in the yard, needs a fresh look. */
  private look(): void {
    const { solids } = this.w;
    if (solids.shape === this.shape) return;
    this.shape = solids.shape;
    const { arena } = this.w;
    this.acid = solids.solids.filter((s) => s.alive && arena?.looks[s.id] === 'acid');
    const steps = survey(solids, (id, at) => arena?.looks[id] === 'acid' || floods(this.w, at));
    let done = steps.next();
    while (!done.done) done = steps.next();
    this.nav = done.value as Nav;
    this.field = new Field(this.nav);
    this.goalX = this.goalZ = Infinity;
    this.big = new TitanNav(solids);
    while (!this.big.ready) this.big.build();
  }

  /** Writes a flat direction of length 1 from here towards there, around walls. `out.y` is 1 where the way goes up something too high to walk on to. */
  way(from: Vec, to: Vec, inTitan: boolean, out: Vec): void {
    this.look();
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1;
    out.x = dx / d; out.y = 0; out.z = dz / d;
    if (inTitan) {
      this.big.toward(from, to, out);
      const l = Math.hypot(out.x, out.z) || 1;
      out.x /= l; out.y = 0; out.z /= l;
      return;
    }
    const { nav, field, w } = this;
    if (!nav.count || (Math.abs(to.y - from.y) < 1 && nav.open(from.x, from.y, from.z, out.x, out.z, Math.min(d, 60)) >= Math.min(d, 60) - 1.5 && this.dry(from, out.x, out.z, d) >= d)) return;
    if (Math.hypot(to.x - this.goalX, to.z - this.goalZ) > 3 && w.tick - this.since > REFRESH) {
      const goal = nav.nearest(to.x, to.y, to.z, 8);
      if (goal < 0) return;
      this.goalX = to.x; this.goalZ = to.z; this.since = w.tick;
      field.begin(goal, null, FAR);
      field.advance(Infinity);
    }
    let n = field.ready ? nav.nearest(from.x, from.y, from.z, 3) : -1;
    // Look a few steps ahead, so it walks a line and not a staircase, but not across a corner with a drop in it.
    for (let i = 0; i < 3 && n >= 0 && field.via[n] >= 0; i++) {
      const far = field.via[n], x = nav.x[far] - from.x, z = nav.z[far] - from.z, l = Math.hypot(x, z) || 1;
      if (i && nav.open(from.x, from.y, from.z, x / l, z / l, l + nav.cell) < l) break;
      n = far;
    }
    if (n < 0) return;
    const nx = nav.x[n] - from.x, nz = nav.z[n] - from.z, l = Math.hypot(nx, nz);
    if (l > 0.3) { out.x = nx / l; out.z = nz / l; }
    // Steeper than any ramp
    if (nav.y[n] - from.y > Math.max(LEDGE, l * 0.7)) out.y = 1;
  }

  /** Metres of good floor in a direction before a wall, a drop or acid. */
  room(from: Vec, x: number, z: number, most: number): number {
    return this.dry(from, x, z, this.nav.count ? this.nav.open(from.x, from.y, from.z, x, z, most) : most);
  }
  private dry(from: Vec, x: number, z: number, most: number): number {
    if (this.acid.length || this.w.fight?.change?.liquid) for (let m = 1; m <= most; m++) if (this.wet(from.x + x * m, from.y, from.z + z * m)) return m - 1;
    return most;
  }
  wet(x: number, y: number, z: number): boolean {
    for (const s of this.acid) if (x > s.min.x && x < s.max.x && z > s.min.z && z < s.max.z && Math.abs(y - s.max.y) < 1.5) return true;
    return wadingIn(this.w, { x, y, z }) === 'acid';
  }
}
