// The big things that move once: cranes, masts, plates of the hull. Solid only while they stand still.
import { SolidGrid, type SolidDef } from '../collision/solids';
import { ticks } from '../core/tuning';
import type { Actor, PieceDef, Pose } from '../core/types';
import { copy, vec, type Vec } from '../core/vec';
import { out, type World } from '../core/world';
import { blocked, standing } from '../director/places';
import type { Piece } from './state';

/** Metres a burst piece is thrown up, on top of the straight line between its two places. */
const THROW = 10;
/** Metres a tick that somebody in the way of a landed piece is pushed, and how far out there has to be room for them. */
const SHOVE = 0.3, SEARCH = 0.5, FARTHEST = 14;

/** Shares of its time at which a stamp is down, and leaves again. */
export const STAMP = { down: 0.25, up: 0.5 } as const;
const ease = (t: number): number => t * t * (3 - 2 * t);
const stamp = (t: number): number => (t < STAMP.down ? (t / STAMP.down) ** 2 : t < STAMP.up ? 1 : 1 - ease((t - STAMP.up) / (1 - STAMP.up)));

export const newPose = (): Pose => ({ at: vec(), yaw: 0, pitch: 0, roll: 0 });

/** Where a piece is on a tick, which may lie between two. Writes to `o`. */
export function poseOf({ def: { from, to, curve }, movesAt, restsAt }: Pick<Piece, 'def' | 'movesAt' | 'restsAt'>, tick: number, o: Pose): Pose {
  const t = movesAt === null ? 0 : Math.min(1, Math.max(0, (tick - movesAt) / Math.max(1, restsAt - movesAt)));
  const k = curve === 'fall' || curve === 'tip' ? t * t : curve === 'slide' ? ease(t) : curve === 'stamp' ? stamp(t) : t;
  o.at.x = from.at.x + (to.at.x - from.at.x) * k;
  o.at.y = from.at.y + (to.at.y - from.at.y) * k + (curve === 'burst' ? THROW * 4 * t * (1 - t) : 0);
  o.at.z = from.at.z + (to.at.z - from.at.z) * k;
  o.yaw = from.yaw + (to.yaw - from.yaw) * k;
  o.pitch = from.pitch + (to.pitch - from.pitch) * k;
  o.roll = from.roll + (to.roll - from.roll) * k;
  return o;
}

/** The box it is while it stands in one of its two places. */
export function boxOf({ size }: PieceDef, { at, yaw, pitch }: Pose): SolidDef {
  const up = size.y / 2, s = Math.sin(pitch);
  return {
    c: vec(at.x + Math.sin(yaw) * s * up, at.y + Math.cos(pitch) * up, at.z + Math.cos(yaw) * s * up),
    h: vec(size.x / 2, up, size.z / 2), yaw, pitch, tag: size.y < 1 ? 'ground' : 'wall',
  };
}

export const solidBefore = (d: PieceDef): boolean => d.solid === 'before' || d.solid === 'both';
export const solidAfter = (d: PieceDef): boolean => d.solid === 'after' || d.solid === 'both';

export function newPiece<D extends PieceDef>(w: World, def: D): Piece<D> {
  return {
    def, movesAt: null, restsAt: null, solid: solidBefore(def) ? w.solids.add([boxOf(def, def.from)])[0] : null,
    end: solidAfter(def) ? new SolidGrid([boxOf(def, def.to)]) : null, goneAt: null,
  };
}

/** One tick of it. `due`: whatever sets it off has happened. Whoever is under it is pushed towards `ahead` if they can be. */
export function stepPiece(w: World, p: Piece, due: boolean, ahead: Vec, struck: () => void = () => {}): void {
  const { def } = p;
  if (p.movesAt === null) {
    if (!due) return;
    p.movesAt = w.tick + ticks(def.wait);
    p.restsAt = p.movesAt + ticks(def.seconds);
  }
  if (w.tick === p.movesAt) {
    if (p.solid !== null) { w.solids.remove(p.solid); p.solid = null; }
    out(w, { t: 'piece', id: def.id, look: def.look, stage: 'moves', at: copy(def.from.at) });
  }
  if (def.curve === 'tip' && w.tick >= p.movesAt && w.tick <= p.restsAt) for (const a of w.actors) if (!a.seat && !a.boss) lower(w, p, a);
  if (w.tick < p.restsAt) return;
  if (w.tick === p.restsAt) out(w, { t: 'piece', id: def.id, look: def.look, stage: 'rests', at: middleOf(p) });
  if (!p.end || p.solid !== null || p.goneAt !== null) return;
  // Nobody is ever inside it: it waits until they have been pushed out. Somebody dead may get up again, if it is the player.
  let free = true;
  for (const a of w.actors) {
    if ((!a.alive && a !== w.player.pilot) || a.seat || a.boss || !blocked(p.end, a.pos, a.radius, a.height)) continue;
    free = false;
    if (w.tick === p.restsAt && a === w.player.pilot && def.curve === 'fall') struck();
    shove(w, p.end, a, ahead);
  }
  if (free) p.solid = w.solids.add([boxOf(def, def.to)])[0];
}

const middleOf = ({ def }: Piece): Vec => boxOf(def, def.to).c;

/** Height of the upper side of a floor that is tipping, over a spot seen from above. Null beside it. */
function surface({ size }: PieceDef, { at, yaw, pitch }: Pose, x: number, z: number): number | null {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), dx = x - at.x, dz = z - at.z;
  if (Math.abs(dx * cy - dz * sy) > size.x / 2 || Math.abs(dx * sy + dz * cy) > (size.z / 2) * cp) return null;
  return at.y + (size.y - (dx * sy + dz * cy) * sp) / cp;
}
const tipped = newPose();
/** It goes down under whoever stands on it and never through them. `least` metres below it, somebody is under it and not on it. */
function lower(w: World, p: Piece, a: Actor, least = 1.5): void {
  const y = surface(p.def, poseOf(p, w.tick, tipped), a.pos.x, a.pos.z);
  if (y === null) return;
  // On a slope the round foot of a body touches a little uphill of its middle.
  const on = y + a.radius * (1 / Math.cos(tipped.pitch) - 1) + 0.01;
  if (a.pos.y > on || a.pos.y < on - least) return;
  a.pos.y = on;
  a.vel.y = Math.max(a.vel.y, 0);
}

/** Out by the nearest side with a floor to stand on, or on top if there is none. */
function shove(w: World, box: SolidGrid, a: Actor, ahead: Vec): void {
  const { ax, ay, az } = box.solids[0], sides = [ax, ay, az].filter((n) => Math.abs(n.y) < 0.7);
  let best = Infinity, x = 0, z = 0;
  for (const n of sides) for (const s of [1, -1]) {
    const l = Math.hypot(n.x, n.z) * s, dx = n.x / l, dz = n.z / l;
    for (let d = SEARCH; d < FARTHEST; d += SEARCH) {
      const at = vec(a.pos.x + dx * d, a.pos.y, a.pos.z + dz * d);
      if (blocked(box, at, a.radius, a.height)) continue;
      const cost = d - (dx * ahead.x + dz * ahead.z > 0 ? 1 : 0);
      if (cost < best && standing(w.solids, at, a.radius, a.height, 3)) { best = cost; x = dx; z = dz; }
      break;
    }
  }
  if (best < Infinity) { a.pos.x += x * SHOVE; a.pos.z += z * SHOVE; a.vel.x = x * 6; a.vel.z = z * 6; }
  else { a.pos.y += SHOVE; a.vel.y = Math.max(a.vel.y, 4); }
}
