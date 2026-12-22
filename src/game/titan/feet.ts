// Everything a titan does with its feet: footfalls, crushing, stomps, ramming.
import type { Solid } from '../collision/solids';
import { hurtSolid, strike } from '../core/damage';
import { foes } from '../core/holder';
import { tell } from '../core/triggers';
import type { Actor } from '../core/types';
import { copy, forward, turn, vec, type Vec } from '../core/vec';
import { Verbs } from '../core/verbs';
import { out, type World } from '../core/world';
import { frameOf } from './frames';

/** Nothing on foot survives being stood on, except the player, who is knocked aside. */
const CRUSH = 400;
const HURT = {
  step: 18, ram: 25, ramTitan: 60,
  stomp: 90, stompPilot: 40, stompClimber: 45,
};
/** A pilot this far off the ground is clear of a stomp. Jumping is the answer to one. */
const JUMPED = 0.9;
/** Order a four-legged titan moves its feet in. */
const CRAWL = [[-1, -1], [1, 1], [1, -1], [-1, 1]];
const boxes: Solid[] = [];

function footAt(t: Actor, n: number): Vec {
  const f = frameOf(t);
  const [side, end] = f.quad ? CRAWL[n % 4] : [n % 2 ? 1 : -1, 0];
  return addTo(turn(vec(side * f.spread, 0, f.quad ? end * f.spread : -0.8), t.titan.legYaw), t.pos);
}
const addTo = (a: Vec, b: Vec): Vec => { a.x += b.x; a.y += b.y; a.z += b.z; return a; };

/** Count the ground covered. Every stride puts a foot down, and every 1.5 m is a `step`. */
export function walk(w: World, t: Actor, metres: number): void {
  if (metres < 1e-4) return;
  const r = t.titan, f = frameOf(t), was = r.stride;
  r.stride += metres;
  if (Math.floor(was / 1.5) !== Math.floor(r.stride / 1.5)) tell(w, t.holder, 'step', { at: copy(t.pos), mode: w.tick < r.dashUntil ? 'dash' : 'run' });
  const n = Math.floor(r.stride / f.stride);
  if (n === Math.floor(was / f.stride)) return;
  const at = footAt(t, n), pace = Math.min(1.4, Math.hypot(t.vel.x, t.vel.z) / 7);
  out(w, { t: 'footstep', who: t.id, at, weight: f.weight * (0.6 + 0.4 * pace) });
  crush(w, t, at, f.foot, f.stride);
}

/** Whoever is under something this heavy. `swing` is how far the foot came to get here: it goes through people on the way. */
export function crush(w: World, t: Actor, at: Vec, radius: number, swing = 0): void {
  const bx = Math.sin(t.titan.legYaw), bz = Math.cos(t.titan.legYaw);
  for (const a of w.actors) {
    if (!a.alive || a.seat || a.team === t.team || (a.size !== 'infantry' && a.size !== 'pilot')) continue;
    let x = a.pos.x - at.x, z = a.pos.z - at.z;
    const reach = radius + a.radius * 0.5, up = a.pos.y - at.y, along = a.size === 'infantry' ? Math.min(swing, Math.max(0, x * bx + z * bz)) : 0;
    x -= bx * along; z -= bz * along;
    if (x * x + z * z > reach * reach || up > 1.2 || up < -1.5 || a.troop?.clingTo === t.id) continue;
    if (a.size === 'infantry') strike(w, t.holder, a, CRUSH, { action: 'stomp', proc: 0 });
    else strike(w, t.holder, a, HURT.step, { action: 'stomp', proc: 0, push: aside(x, z, 7, 3) });
  }
  if (!t.grounded) return;
  const reach = vec(radius, 0, radius);
  w.solids.query({ x: at.x - reach.x, y: at.y - 0.5, z: at.z - reach.z }, { x: at.x + reach.x, y: at.y + 1, z: at.z + reach.z }, boxes);
  // Barrels, barriers and car bonnets go flat; anything taller has to be shouldered through.
  for (const s of boxes) if (s.hp !== undefined && s.max.y - t.pos.y < 2.2) hurtSolid(w, s.id, Infinity, vec(0, -1, 0));
}

const aside = (x: number, z: number, flat: number, up: number): Vec => {
  const l = Math.hypot(x, z);
  return l < 0.01 ? vec(flat, up, 0) : vec((x / l) * flat, up, (z / l) * flat);
};

/** Dashing, lunging or charging into things. Each one is struck once per charge. */
export function ram(w: World, t: Actor): void {
  const { passed } = t.titan, { mode, pilot } = w.player, rider = mode.k === 'latched' && mode.titan === t ? pilot : null;
  for (const a of w.actors) {
    // Nobody hanging on to it is in its way.
    if (!a.alive || a.seat || a === t || a === rider || a.team === t.team || a.troop?.clingTo === t.id) continue;
    const x = a.pos.x - t.pos.x, z = a.pos.z - t.pos.z, reach = t.radius + a.radius + 0.5;
    if (x * x + z * z > reach * reach || a.pos.y > t.pos.y + (a.titan ? t.height : 3) || a.pos.y + a.height < t.pos.y || passed.includes(a)) continue;
    passed.push(a);
    if (a.size === 'infantry') strike(w, t.holder, a, CRUSH, { action: 'stomp', how: 'blast', proc: 0, push: aside(x, z, 12, 5) });
    else if (a.size === 'pilot') strike(w, t.holder, a, HURT.ram, { action: 'stomp', proc: 0, push: aside(x, z, 10, 6) });
    else strike(w, t.holder, a, HURT.ramTitan, { action: 'stomp', proc: 0, push: aside(x, z, 8 * Math.min(t.mass, 60), 0) });
  }
}

/** The foot comes down. Hits everything standing on the ground nearby. */
export function stomp(w: World, t: Actor): void {
  const r = t.titan, h = t.holder, f = frameOf(t), radius = f.stomp * (r.slam ? 1.4 : 1);
  const at = addTo(forward(r.torsoYaw), t.pos);
  r.slam = false;
  const pilots: Actor[] = [], clear: Actor[] = [];
  for (const a of foes(w, h, at, radius)) {
    if (a.troop?.clingTo === t.id) clear.push(a);
    else if (a.size === 'pilot') { clear.push(a); if (a.pos.y - at.y < JUMPED) pilots.push(a); }
    else if (a.size === 'infantry' && a.pos.y - at.y > 2) clear.push(a);
  }
  const act = new Verbs(w, h, { cause: null, action: 'stomp', element: null, source: 'stomp', wreck: HURT.stomp });
  const struck = act.burst(at, radius, HURT.stomp, { proc: 1, push: 9, not: clear });
  for (const p of pilots) {
    act.hit(p, HURT.stompPilot, { push: aside(p.pos.x - at.x, p.pos.z - at.z, 8, 7) });
    struck.push(p);
  }
  shakeOff(w, t, HURT.stompClimber);
  out(w, { t: 'stomp', who: t.id, at: copy(at), radius });
  tell(w, h, 'stomp', { at: copy(at), radius, struck });
}

/** Everything hanging on is thrown clear. */
export function shakeOff(w: World, t: Actor, damage: number): void {
  for (const a of w.actors) {
    if (!a.alive || a.troop?.clingTo !== t.id) continue;
    a.troop.clingTo = null;
    a.vel = addTo(aside(a.pos.x - t.pos.x, a.pos.z - t.pos.z, 9, 6), t.vel);
    a.grounded = false;
    if (damage) strike(w, t.holder, a, damage, { action: 'stomp', how: 'blast', proc: 0 });
  }
}

/** Metres between the outsides of two bodies, seen from above. */
export const apart = (a: Actor, b: Actor): number => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) - a.radius - b.radius;
