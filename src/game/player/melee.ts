// F on foot. An enemy worn down by your guns staggers and flashes: press it
// close by and you leap in and finish them, which is how you heal. On anybody
// else it is a punch, which wears them down too.
import { gapTo, middle, moveCapsule } from '../collision/capsule';
import { heal, strike } from '../core/damage';
import { stat } from '../core/stats';
import { DT, TUNING } from '../core/tuning';
import type { Actor } from '../core/types';
import { add, dot, forward, len, scale, sub, vec } from '../core/vec';
import type { Finisher } from '../core/vocab';
import { eyeOf, out, type World } from '../core/world';
import { Btn } from '../input';
import { endSlow, refill, show, toFoot } from './mode';
import { forget, pressed } from './press';
import { PILOT as P } from './tuning';

export const dazed = (w: World, a: Actor): boolean => a.alive && w.tick < a.dazedUntil;

/** Who F would hit right now: anybody staggered in reach first, then whoever is nearest to the crosshair. */
export function findMelee(w: World): Actor | null {
  const { pilot } = w.player, eye = eyeOf(pilot), aim = forward(pilot.yaw, pilot.pitch);
  let best: Actor | null = null, least = Infinity;
  for (const a of w.actors) {
    if (!a.alive || a.size !== 'infantry' || a.team === pilot.team || a.kind === 'pilot') continue;
    const down = dazed(w, a), gap = gapTo(a, middle(pilot));
    if (gap > (down ? P.gloryReach * stat(w.player.holder, 'glory.reach') : P.punchReach)) continue;
    const at = middle(a), line = sub(at, eye), off = Math.acos(Math.max(-1, Math.min(1, dot(line, aim) / (len(line) || 1))));
    // Right on top of somebody, the angle to their middle says little.
    if (off > P.meleeCone && gap > 0.6) continue;
    const cost = off + gap * 0.1 + (down ? 0 : 10);
    if (cost < least && w.solids.clear(eye, at)) { best = a; least = cost; }
  }
  return best;
}

/** On foot or on the end of the grapple. */
export function startMelee(w: World): void {
  const { player: p } = w, { pilot, mode } = p;
  // Pressed on the way to somebody staggered, it waits until you get there.
  const flying = mode.k === 'hooked' && 'holder' in mode.to && dazed(w, mode.to);
  if (!pressed(w, Btn.melee, flying ? P.meleeKeep : P.buffer) || w.tick < p.meleeAt || pilot.tow || pilot.status.has('frozen')) return;
  const target = findMelee(w);
  if (flying && !(target && dazed(w, target))) return;
  forget(w, Btn.melee);
  p.meleeAt = w.tick + P.punchRest;
  if (target && dazed(w, target)) {
    endSlow(w);
    p.gravity = P.gravity;
    const move = finisher(w, target);
    if (mode.k === 'hooked') toFoot(w);
    p.glory = { target, since: w.tick, move };
    p.swapUntil = Math.max(p.swapUntil, w.tick + P.gloryTicks);
    // Nobody shoots you, or takes them from you, in the middle of it.
    pilot.safeUntil = Math.max(pilot.safeUntil, w.tick + P.gloryTicks + P.glorySafe);
    target.dazedUntil = Math.max(target.dazedUntil, w.tick + P.gloryTicks);
    show(w, 'glory', P.gloryTicks);
    out(w, { t: 'melee', who: pilot.id, glory: move });
    return;
  }
  p.swapUntil = Math.max(p.swapUntil, w.tick + P.punchTicks);
  show(w, 'punch', P.punchTicks);
  out(w, { t: 'melee', who: pilot.id, glory: null });
  if (target) strike(w, p.holder, target, P.punch, { action: 'melee', source: 'punch', at: middle(target), push: scale(forward(pilot.yaw), P.punchPush * target.mass) });
}

const TURNS = ['punch', 'jack', 'uppercut', 'slam', 'throw', 'combo', 'backhand'] as const, SMALL = ['slam', 'backhand'] as const;
/** A wall this close behind him, in metres, is where he goes. */
const WALL = 2.6;
function finisher(w: World, t: Actor): Finisher {
  const { player: p } = w, { pilot } = p, n = p.finished++;
  if (t.kind === 'drone') return 'tear';
  if (!pilot.grounded && pilot.pos.y > t.pos.y + 1.4) return 'stomp';
  if (t.kind === 'swarm') return SMALL[n % SMALL.length];
  const line = sub(t.pos, pilot.pos), flat = Math.hypot(line.x, line.z) || 1, on = vec(line.x / flat, 0, line.z / flat);
  if (dot(forward(t.yaw), on) > 0.5) return 'snap';
  // Not twice in a row, or a fight along a wall is all the same.
  if (n % 2 && w.solids.ray(middle(t), on, WALL)) return 'wall';
  return TURNS[n % TURNS.length];
}

/** One tick of a glory kill: in, the blow, and free again with every move ready. */
export function stepGlory(w: World): void {
  const { player: p } = w, { pilot: b, glory: g } = p;
  if (!g) return;
  const { target: t } = g, age = w.tick - g.since;
  if (b.tow || b.status.has('frozen') || (!t.alive && age < P.gloryHit)) { p.glory = null; return; }
  // On to their shoulders and through them, or face to face.
  const above = g.move === 'stomp' && age < P.gloryHit ? t.height * 0.75 : 0;
  const line = sub(add(t.pos, vec(0, above)), b.pos), flat = Math.hypot(line.x, line.z) || 1, near = g.move === 'stomp' ? 0.35 : t.radius + P.gloryGap, left = P.gloryLunge - age;
  if (left > 0) b.vel = vec((line.x / flat) * Math.max(0, flat - near) / (left * DT), line.y / (left * DT), (line.z / flat) * Math.max(0, flat - near) / (left * DT));
  else b.vel = vec();
  moveCapsule(w.solids, b);
  if (age === P.gloryHit) {
    strike(w, p.holder, t, t.maxHp * 100, { action: 'melee', source: 'glory', how: g.move === 'stomp' || g.move === 'slam' ? 'stomp' : 'shot', at: middle(t), push: scale(forward(b.yaw), P.punchPush * t.mass) });
    heal(w, p.holder, TUNING.gloryHeal, 'glory');
  }
  if (age < P.gloryTicks) return;
  p.glory = null;
  refill(w);
  b.vel = vec(-Math.sin(b.yaw) * 3, P.gloryHop, -Math.cos(b.yaw) * 3);
  p.meleeAt = w.tick;
}
