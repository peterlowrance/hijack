// Makes you look up. Kneels while his pack spits, burns up off the ground, hangs
// there firing bursts, and comes down on some other roof, where he stands and
// pants. Slow and in plain sight all the way: shoot him down, or grapple to him.
// With nowhere to fly he stays on his feet and is one more rifleman.
import { enemy } from '../../core/define';
import type { Actor } from '../../core/types';
import { copy, set, type Vec } from '../../core/vec';
import { out } from '../../core/world';
import { light, type Mind } from '../../enemies/mind';

const SPEED = 50;
/** Seconds: kneeling before he goes, hanging in the air, and getting his breath back. */
const KNEEL = 0.8, HANG = 2.4, REST = 1.8;
/** Highest and lowest he flies, in metres above where he started. */
const TALLEST = 13, LOWEST = 3;
/** How far a flight goes, and how near and far from you it ends. */
const SHORT = 8, LONG = 21, NEAR = 8, FAR = 27;
/** Furthest he hangs from you, well inside the reach of a grapple. */
const SIGHT = 28;
/** Places he considers each time he looks for one. */
const LOOKS = 20;
const UP = { x: 0, y: 1, z: 0 }, DOWN = { x: 0, y: -1, z: 0 };
/** Where a line along his way starts, from his middle: sideways and up. Head, feet and both shoulders have to fit. */
const EDGES = [[0, 0.2], [0, 2.3], [0.7, 1], [-0.7, 1]] as const;

const from = { x: 0, y: 0, z: 0 }, to = { x: 0, y: 0, z: 0 }, spot = { x: 0, y: 0, z: 0 }, hang = { x: 0, y: 0, z: 0 };

/** Room for all of him, all the way. */
function open(b: Mind, a: Vec, c: Vec): boolean {
  const x = c.x - a.x, z = c.z - a.z, l = Math.hypot(x, z) || 1;
  return EDGES.every(([side, up]) => {
    from.x = a.x - (z / l) * side; from.y = a.y + up; from.z = a.z + (x / l) * side;
    to.x = c.x - (z / l) * side; to.y = c.y + up; to.z = c.z + (x / l) * side;
    return b.w.solids.clear(from, to);
  });
}
/** Somebody stands there, or another one is about to land there. */
const taken = (b: Mind, at: Vec): boolean => b.w.actors.some((o) => {
  if (o === b.body || !o.alive || o.seat) return false;
  const room = o.radius + 1.2, jet = o.troop?.jet;
  return (Math.hypot(o.pos.x - at.x, o.pos.z - at.z) < room && Math.abs(o.pos.y - at.y) < 3) || (!!jet?.lit && Math.hypot(jet.land.x - at.x, jet.land.z - at.z) < room);
});
/** Level floor with more of it on every side, and nothing that burns. */
function firm(b: Mind, n: number): boolean {
  const { nav } = b.horde.map;
  if (nav.rim[n]) return false;
  for (let e = 0; e < 4; e++) { const m = nav.out[n * 8 + e]; if (m < 0 || Math.abs(nav.y[m] - nav.y[n]) > 0.5) return false; }
  from.x = nav.x[n]; from.y = nav.y[n] + 0.5; from.z = nav.z[n];
  const under = b.w.solids.ray(from, DOWN, 1);
  return !!under && b.w.arena?.looks[under.solid] !== 'acid';
}

/** Choose where to land and where to hang on the way there. False when there is no good place, and he stays on the ground. */
function plan(b: Mind): boolean {
  const { body: { pos, height }, target, rig: { jet }, w, horde } = b, { nav } = horde.map;
  if (horde.searchedAt === w.tick || !nav.count) return false;
  horde.searchedAt = w.tick;
  from.x = pos.x; from.y = pos.y + 1; from.z = pos.z;
  const roof = w.solids.ray(from, UP, TALLEST + height)?.dist ?? Infinity, top = pos.y + Math.min(TALLEST, roof + 0.6 - height);
  if (top < pos.y + LOWEST) return false;
  const eye = { x: target.pos.x, y: target.pos.y + target.eye, z: target.pos.z }, off = Math.hypot(pos.x - eye.x, pos.z - eye.z);
  let most = -Infinity;
  for (let i = 0; i < LOOKS; i++) {
    const a = b.random() * Math.PI * 2, r = SHORT + b.random() * (LONG - SHORT), n = nav.node(pos.x + Math.cos(a) * r, top - 1.8, pos.z + Math.sin(a) * r);
    if (n < 0) continue;
    spot.x = nav.x[n]; spot.y = nav.y[n]; spot.z = nav.z[n];
    const away = Math.hypot(spot.x - eye.x, spot.z - eye.z);
    // Far from you, anywhere that gets him nearer will do.
    if (away < NEAR || away > Math.max(FAR, off - 6)) continue;
    // Going up is worth more than going down, and either is worth more than along.
    const rise = spot.y - pos.y, score = Math.min(10, rise > 0 ? rise * 1.5 : -rise) - Math.abs(away - 16) * 0.25 + b.random() * 5;
    if (score <= most) continue;
    hang.x = pos.x + (spot.x - pos.x) * 0.45; hang.z = pos.z + (spot.z - pos.z) * 0.45;
    hang.y = Math.min(top, Math.max(pos.y + 6, spot.y + 3, target.pos.y + target.height + 3));
    // He only ever hangs where you can see him and shoot him.
    if (away <= FAR && Math.hypot(hang.x - eye.x, hang.y - eye.y, hang.z - eye.z) > SIGHT) continue;
    if (!firm(b, n) || taken(b, spot) || (away <= FAR && !w.solids.clear(eye, { x: hang.x, y: hang.y + 1, z: hang.z })) || !open(b, pos, hang) || !open(b, hang, spot)) continue;
    most = score;
    set(jet.land, spot); set(jet.hover, hang);
    jet.until = away <= FAR ? 1 : 0;
  }
  return most > -Infinity;
}

/** One at a time, so that you can follow each of them. */
const leaving = (o: Actor): boolean => o.def === 'jetpack' && o.troop.state === 'kneel';

/** On your line he can go nowhere, and drops his shot. */
function hooked(b: Mind): boolean {
  const { mode } = b.w.player;
  if (mode.k !== 'hooked' || mode.to !== b.body) return false;
  set(b.rig.jet.to, b.body.pos);
  b.done();
  return true;
}

export default enemy({
  name: 'Jetpack Trooper', kind: 'trooper', hp: 45, speed: 5, cost: 3, from: 'skycity', veteran: true,
  weapon: {
    trigger: 'auto', rate: 8, damage: 9, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      // Rounds made for armour: a whole burst hurts a titan as much as one rocket.
      act.shoot(muzzle, aim, { speed: SPEED, seconds: 1.6, land(target, at) { if (target) act.hit(target, target.titan ? damage * 2 : damage, { proc, at }); } });
    },
  },
  start: 'watch',
  brain: {
    watch(b: Mind) {
      const { body, rig, target, w } = b;
      if (rig.jet.lit) return 'down';
      if (!body.grounded) return;
      if (target.titan && b.range < 9) b.flee(target.pos, 1.2);
      else if (!b.seesTarget || b.range > FAR) b.walk();
      else { b.shuffle(b.range < NEAR ? -1 : 0, rig.side * 0.6, 0.6); b.face(); b.show('aim'); }
      // A search of the map, so not every tick.
      if (b.time > 0.5 && w.tick - rig.born > 50 && (w.tick + body.id) % 20 < 2 && !b.horde.troops.some(leaving) && plan(b)) return 'kneel';
      if (b.time > 2.5 && b.seesTarget && b.range < FAR && b.mayAttack('gun', 1.8)) return 'aim';
    },
    kneel(b: Mind) {
      if (b.time < 0.05) out(b.w, { t: 'jet', who: b.body.id, stage: 'light' });
      b.done();
      b.face();
      b.show('kneel', KNEEL);
      if (b.time < KNEEL) return;
      set(b.rig.jet.to, b.rig.jet.hover);
      light(b.w, b.body, true);
      return 'rise';
    },
    rise(b: Mind) {
      const { rig: { jet }, body: { pos }, w } = b;
      if (hooked(b)) return 'caught';
      b.face();
      b.show('fly');
      if (Math.hypot(jet.hover.x - pos.x, jet.hover.y - pos.y, jet.hover.z - pos.z) > 0.9 && b.time < 3.5) return;
      if (!jet.until) return 'down';
      jet.until = w.tick + HANG * 60;
      return 'hang';
    },
    hang(b: Mind) {
      const { rig: { jet }, body, w } = b;
      if (hooked(b)) return 'caught';
      jet.to.y = jet.hover.y + Math.sin(w.tick * 0.07 + body.id) * 0.35;
      b.face();
      b.show('fly');
      if (w.tick >= jet.until) return 'down';
      if (b.seesTarget && jet.until - w.tick > 30 && b.mayAttack('gun', 1.8)) return 'aim';
    },
    aim(b: Mind) {
      if (b.rig.jet.lit && hooked(b)) return 'caught';
      if (b.time < 0.05) b.wobble(0.035, 1);
      b.sight(SPEED, b.rig.lead);
      b.track(8);
      b.show('aim');
      b.warn(0.6);
      if (b.time > 0.6) return 'fire';
    },
    fire(b: Mind) {
      if (b.rig.jet.lit && hooked(b)) return 'caught';
      // Follows slowly, so running sideways gets you out from in front of it.
      b.sight(SPEED, b.rig.lead);
      b.track(1.2);
      b.show('fire', 0.6);
      b.intent.fire = true;
      if (b.time < 0.6) return;
      b.done();
      return b.rig.jet.lit ? 'hang' : 'watch';
    },
    down(b: Mind) {
      const { rig: { jet }, body, w } = b, { land, to: goal } = jet;
      if (hooked(b)) return 'caught';
      if (b.time < 0.05 && taken(b, land)) stepAside(b);
      const off = Math.hypot(land.x - body.pos.x, land.z - body.pos.z);
      // Over the spot first, then straight down. Aiming a little under the floor, or he would never quite touch it.
      set(goal, land); goal.y += off > 0.5 ? 0.6 : -0.8;
      b.face();
      b.show('fly');
      if (body.grounded && off < 0.8) { light(w, body, false); return 'rest'; }
      // What he meant to land on is gone, or something is in the way.
      if (body.pos.y < land.y - 0.4 || b.time > 6) { light(w, body, false); return 'watch'; }
    },
    /** On the end of your grapple. Hangs there a moment longer once you let go. */
    caught(b: Mind) {
      if (hooked(b)) b.rig.since = b.w.tick;
      b.show('hit', 0.9);
      if (b.time > 0.8) return 'down';
    },
    rest(b: Mind) {
      b.show('reload', REST);
      if (b.time > REST) return 'watch';
    },
  },
});

/** Somebody walked on to his landing place meanwhile: the floor next to it, then. */
function stepAside(b: Mind): void {
  const { land } = b.rig.jet, { nav } = b.horde.map, n = nav.node(land.x, land.y, land.z);
  for (let e = 0; n >= 0 && e < 8; e++) {
    const m = nav.out[n * 8 + e], next = m < 0 ? m : nav.out[m * 8 + e];
    if (next < 0 || !firm(b, next)) continue;
    const at = copy(land);
    at.x = nav.x[next]; at.y = nav.y[next]; at.z = nav.z[next];
    if (!taken(b, at)) { set(land, at); return; }
  }
}
