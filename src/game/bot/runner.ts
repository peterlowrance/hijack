// How a bot gets through the stretch before a boss: from way point to way point, with the move each one asks for.
import { PILOT } from '../player/tuning';
import { eyeOf, type World } from '../core/world';
import { ticks } from '../core/tuning';
import { vec, type Vec } from '../core/vec';
import type { Rng } from '../random';
import type { WayPoint } from '../sprint/state';
import { wrap, type Want } from './hands';
import type { Skill } from './skills';

const DOWN = vec(0, -1, 0);
/** The next way point. Whoever fell off a wall after reaching the point halfway along it needs that one again. */
function ahead(ways: readonly WayPoint[], reached: number, pos: Vec): WayPoint {
  const next = ways[Math.min(reached + 1, ways.length - 1)], here = ways[reached];
  const before = (next.at.x - here.at.x) * (here.at.x - pos.x) + (next.at.z - here.at.z) * (here.at.z - pos.z) > 0;
  return here.how === 'wallrun' && !here.firm && before ? here : next;
}
/** Ways round something, in radians off the straight line, nearest first. */
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
/** It reaches a wall within this many metres: sooner while it still has a floor to turn on. */
const LEAN = { floor: 3, air: 7 } as const;
/** Metres it looks ahead for something in the way, and back for something it is still under. */
const SIGHT = 4, UNDER = 1.5;

export class Runner {
  /** The jump key is down until this tick, and up again until the other. */
  private hold = 0; private rest = 0;
  /** How early it takes off from this edge, in metres. */
  private margin = 0.5; private deep = 1.6; private leg = -1;
  private aimedAt = -1;
  private readonly from = vec(); private readonly dir = vec();

  constructor(private readonly skill: Skill, private readonly rng: Rng) {}

  arrive(): void { this.hold = this.rest = 0; this.leg = -1; this.aimedAt = -1; }

  /** Fills in where to go and where to look. True while its eyes and its trigger are free for somebody else. */
  run(w: World, want: Want, yaw: number, pitch: number): boolean {
    const { player: p } = w, { pilot: b } = p, { ways, reached, doneAt } = w.sprint, { pos, vel } = b, next = ahead(ways, reached, pos);
    if (doneAt !== null) return false;
    if (this.leg !== reached) { this.leg = reached; this.margin = this.rng.range(0.3, 0.5 + this.skill.reaction * 4); this.aimedAt = -1; }
    let x = next.at.x - pos.x, z = next.at.z - pos.z;
    const flat = Math.hypot(x, z) || 1;
    x /= flat; z /= flat;
    want.jump = w.tick < this.hold;
    want.pitch = 0;

    if (p.mode.k === 'hooked') { want.x = x; want.z = z; this.look(want, x, z); return false; }
    if (p.wall) {
      const { normal: n, since } = p.wall, into = x * n.x + z * n.z;
      x -= n.x * into; z -= n.z * into;
      const l = Math.hypot(x, z) || 1;
      this.go(want, x / l, z / l);
      // Off it before it lets go by itself.
      if (w.tick - since > PILOT.wallTicks * 0.8 && !this.floor(w, x * 3, z * 3, 4)) this.leap(w, want);
      return false;
    }
    if (next.how === 'grapple' && this.hook(w, want, next, yaw, pitch)) return false;
    // On to the wall, not just past it. Walls run along x or z.
    if (next.how === 'wallrun' && !next.firm && flat > LEAN.air) {
      const lean = b.grounded ? LEAN.floor : LEAN.air, alongX = Math.abs(x) > Math.abs(z), toX = alongX ? x * lean : next.at.x - pos.x, toZ = alongX ? next.at.z - pos.z : z * lean, k = Math.hypot(toX, toZ);
      x = toX / k; z = toZ / k;
    }
    this.go(want, x, z);
    if (!b.grounded) {
      // Nothing to come down on: jump again.
      if (vel.y < 0.5 && p.jumps < PILOT.airJumps && !this.floor(w, vel.x * 0.35, vel.z * 0.35, 5)) this.leap(w, want);
      else if (vel.y < 1 && b.wall && next.at.y > pos.y - 1 && p.jumps < PILOT.airJumps && !p.mantle) this.leap(w, want);
      return false;
    }
    // From up on something, down is a way too.
    this.deep = Math.max(1.6, pos.y - next.at.y + 1);
    const step = this.margin + Math.hypot(vel.x, vel.z) * 0.07;
    const low = next.how === 'slide' || next.how === 'under';
    if (!low && !this.floor(w, x * step, z * step, this.deep)) { this.leap(w, want); return false; }
    // Down a slope, or under something too low to run under.
    want.slide = low && (b.groundNormal.y < 0.99 && z * b.groundNormal.z + x * b.groundNormal.x > 0 || this.low(w, x, z));
    if (want.slide) return false;
    const open = this.steer(w, want, x, z);
    if (open && flat > 12 && next.how === 'run' && this.rng.next() < 0.02 + this.skill.dodges * 0.06 && this.floor(w, x * 9, z * 9, this.deep)) want.dash = true;
    return open && next.how === 'run' && flat > 6;
  }

  private go(want: Want, x: number, z: number): void { want.x = x; want.z = z; this.look(want, x, z); }
  private look(want: Want, x: number, z: number): void { want.yaw = Math.atan2(-x, -z); }

  private leap(w: World, want: Want): void {
    if (w.tick < this.hold || w.tick < this.rest) return;
    this.hold = w.tick + 20; this.rest = this.hold + 5;
    want.jump = true;
  }

  /** Is there something to stand on that far away, no more than `drop` below? */
  private floor(w: World, x: number, z: number, drop: number): boolean {
    const { pos } = w.player.pilot, { from } = this;
    from.x = pos.x + x; from.y = pos.y + 0.6; from.z = pos.z + z;
    const hit = w.solids.ray(from, DOWN, drop + 0.6);
    return hit !== null && hit.normal.y > 0.7;
  }

  /** Is there something ahead at the height of a head and nothing at the height of the knees? */
  private low(w: World, x: number, z: number): boolean {
    const { pos } = w.player.pilot, { from, dir } = this;
    dir.x = x; dir.y = 0; dir.z = z;
    from.x = pos.x - x * UNDER; from.z = pos.z - z * UNDER; from.y = pos.y + 1.5;
    if (!w.solids.ray(from, dir, SIGHT + UNDER)) return false;
    from.y = pos.y + 0.5;
    return !w.solids.ray(from, dir, SIGHT + UNDER);
  }

  /** Over it if it is low, or if the way leads up; round it otherwise. True with nothing in the way. */
  private steer(w: World, want: Want, x: number, z: number): boolean {
    const next = w.sprint.ways[w.sprint.reached + 1];
    for (const turn of TURNS) {
      const c = Math.cos(turn), s = Math.sin(turn), dx = x * c - z * s, dz = x * s + z * c, hit = this.ahead(w, dx, dz);
      if (hit && (!turn || hit.gap < 1)) {
        // Not over the side of the ship.
        const over = !turn && (next.how === 'jump' || (hit.high < PILOT.tall && this.floor(w, x * (hit.gap + 2.5), z * (hit.gap + 2.5), 3)));
        if (!over) continue;
        if (hit.gap < 1.6) this.leap(w, want);
        return false;
      }
      if (hit || !this.floor(w, dx * 1.5, dz * 1.5, this.deep)) continue;
      if (turn) this.go(want, dx, dz);
      return !turn;
    }
    return false;
  }
  /** What stands in front of either shoulder: metres to it, and how high it is above the feet. */
  private ahead(w: World, x: number, z: number): { gap: number; high: number } | null {
    const { pos } = w.player.pilot, { from, dir } = this;
    dir.x = x; dir.y = 0; dir.z = z;
    let gap = Infinity, high = 0;
    for (const side of [-0.45, 0.45]) {
      from.x = pos.x - z * side; from.y = pos.y + 0.6; from.z = pos.z + x * side;
      const hit = w.solids.ray(from, dir, SIGHT);
      // A ramp is no wall.
      if (!hit || hit.normal.y > 0.7 || hit.dist > gap) continue;
      gap = hit.dist; high = w.solids.solids[hit.solid].max.y - pos.y;
    }
    return gap < Infinity ? { gap, high } : null;
  }

  /** Walk up to the edge, look at the big thing on the other side, and pull. False while it is still out of reach. */
  private hook(w: World, want: Want, next: WayPoint, yaw: number, pitch: number): boolean {
    const { player: p } = w, { pilot: b } = p, eye = eyeOf(b), to: Vec = next.hook ?? next.at;
    const x = to.x - eye.x, y = to.y - eye.y, z = to.z - eye.z, d = Math.hypot(x, y, z);
    if (d > PILOT.hookRange - 1.5 || d < 4) return false;
    if (this.aimedAt < 0) this.aimedAt = w.tick;
    const flat = Math.hypot(x, z), brink = b.grounded && !this.floor(w, (x / flat) * 2.5, (z / flat) * 2.5, this.deep);
    this.go(want, x / flat, z / flat);
    if (brink) want.x = want.z = 0;
    want.pitch = Math.atan2(y, flat);
    const off = Math.hypot(wrap(want.yaw - yaw), want.pitch - pitch);
    if (off < 1.4 / d + 0.02 && w.tick >= p.hookReadyAt && w.tick - this.aimedAt > ticks(this.skill.reaction)) want.grapple = true;
    return true;
  }
}
