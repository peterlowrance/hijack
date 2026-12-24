// What is left of a boss: boxes to climb, with its parts glowing on top.
import { ticks } from '../core/tuning';
import { copy, vec } from '../core/vec';
import type { Actor } from '../core/types';
import type { World } from '../core/world';
import { endFortress } from './colossus';
import { styleOf } from './style';
import { dress, worldOf } from './weak';

/** Metres under the floor it fought on at which a falling wreck counts as lost. */
const LOST = 8;
/** Whoever killed it by tearing off a part is flung up right over it: ticks they get before there are boxes to hit. */
const FLUNG = ticks(0.5);

/** Every tick after its death, until it lies still. The titan module lets the body fall. */
export function stepWreck(w: World, a: Actor): void {
  const rig = a.boss;
  if (rig.fortress) { endFortress(w, a); return; }
  if (rig.wreck) return;
  if (a.pos.y < rig.floor - LOST) backToSolidGround(w, a);
  if (!a.grounded || a.vel.x || a.vel.z || (a.lastBlow?.source === 'tear' && w.tick - a.hurtAt < FLUNG)) return;

  const { boxes, parts } = styleOf(a).wreck;
  // Whoever stood underneath is thrown clear before the boxes are there. Not any lower than they are flying already.
  for (const t of w.actors) {
    if (t === a || !t.alive || t.seat) continue;
    const x = t.pos.x - a.pos.x, z = t.pos.z - a.pos.z, d = Math.hypot(x, z);
    if (d > 7 || t.pos.y - a.pos.y > 5) continue;
    t.vel = vec(((d ? x / d : 1) * 12), Math.max(8, t.vel.y), (d ? z / d : 0) * 12);
    t.grounded = false;
  }
  w.solids.add(boxes.map((b) => ({ ...b, c: worldOf(a, b.c), yaw: a.yaw })));
  const seen = { arm: 0, core: 0, legs: 0 };
  rig.wreck = rig.parts.map(({ id, slot }) => ({ part: id, slot, at: worldOf(a, parts[slot][seen[slot]++ % parts[slot].length]) }));
  for (const p of rig.weak) p.open = false;
  dress(a);
}

/** Shot down over a drop: the nearest titan spawn is always solid ground. */
function backToSolidGround(w: World, a: Actor): void {
  const spots = w.arena?.spawns.titan ?? [];
  let best = w.player.pilot.pos, near = Infinity;
  for (const s of spots) {
    const d = Math.hypot(s.x - a.pos.x, s.z - a.pos.z);
    if (d < near) { near = d; best = s; }
  }
  a.pos = copy(best); a.prev = copy(best);
  a.pos.y += 12; a.prev.y += 12;
  a.vel = vec(0, -5);
  a.boss.floor = best.y;
}
