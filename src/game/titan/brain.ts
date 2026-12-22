// The pilot inside an enemy titan. It fills in the same `intent` a player does
// and knows nothing the player could not see. The rules it plays by:
//  - it warns before every attack, and a heavy one stops tracking just before it goes off
//  - its aim swings on to you, so standing still is what gets you killed
//  - after a few attacks, and after every power, it stops to vent: that is the time to grapple it
import { gapTo, middle } from '../collision/capsule';
import { aimOf } from '../core/holder';
import { Content } from '../core/registry';
import { DT, ticks } from '../core/tuning';
import type { Actor, TitanDef } from '../core/types';
import { copy, forward, pitchOf, set, vec, yawOf, type Vec } from '../core/vec';
import { eyeOf, out, type World } from '../core/world';
import { callOff, helpless, STOMP_WINDUP, uncharge, wake, wrap } from './body';
import { apart } from './feet';
import { frameOf, POWER } from './frames';
import { navOf, type Nav } from './nav';
import type { Phase, TitanMind } from './rig';
import { crew, isElite } from './spawn';

/** Ordinary pilots, and the ones in elites. */
const SKILL = {
  normal: { react: ticks(0.28), warn: 1, miss: 1, lead: 0.8, dodge: 0.45, dodgeRest: ticks(5), stompRest: ticks(4), power: 1.7, attacks: 3, vent: ticks(2.2), aim: 1 },
  elite: { react: ticks(0.18), warn: 0.85, miss: 0.75, lead: 0.95, dodge: 0.8, dodgeRest: ticks(3), stompRest: ticks(2.8), power: 1.1, attacks: 4, vent: ticks(1.7), aim: 1.25 },
};
type Skill = typeof SKILL.normal;

/** Seconds of warning: a stream of small shots, something heavy, a stomp. A weapon that charges adds its charge to that. */
const WARN = { light: 0.55, heavy: 0.95, stomp: 0.6 };
/** A heavy shot is aimed for good this long before it goes. */
const LOCK = ticks(0.28), COMMIT = 0.36;
/** A shot this strong gets the long warning. */
const HEAVY = 60;
/** Titans attacking at once. The others move and wait. */
const TURNS = 2;
const GRACE = ticks(1.5), HATCH = ticks(4), SPOTS = 10;
/** What someone on the hatch needs between the hull and a wall. */
const ELBOW_ROOM = 1.6;
const scratch = vec();

interface Scene {
  w: World; nav: Nav; target: Actor; hold: boolean; attacking: number;
}

/** Fills in `intent` for every enemy titan. Runs with the other brains, before anything moves. */
export function thinkTitans(w: World): void {
  if (!w.actors.some((a) => a.titan)) return;
  const { pilot, mode, holder } = w.player;
  const target = pilot.seat ?? pilot, nav = navOf(w);
  nav.build();
  let any = false, attacking = 0;
  for (const t of w.actors) {
    if (!thinks(w, t)) continue;
    any = true;
    const { phase } = t.titan.mind;
    if (phase === 'warn' || phase === 'burst' || phase === 'power') attacking++;
  }
  if (!any) return;
  const riding = mode.k === 'latched' || mode.k === 'boarding' ? mode.titan : null;
  // Nobody shoots a pilot who is busy with a hatch: they could neither see it nor dodge it. Dawdling there is another matter.
  const m = riding?.titan.mind, busy = !!riding && (m?.phase !== 'ridden' || w.tick - m.since < HATCH);
  const s: Scene = { w, nav, target, hold: busy || mode.k === 'dead' || !holder.body.alive, attacking };
  for (const t of w.actors) if (thinks(w, t)) think(s, t, riding === t);
}

function thinks(w: World, t: Actor): boolean {
  if (t.kind !== 'titan' || !t.alive || t.team !== 'enemy') return false;
  if (!t.titan.mind && w.arena) crew(t);
  return !!t.titan.mind;
}

function think(s: Scene, t: Actor, ridden: boolean): void {
  const { w, target } = s, i = t.intent, m = t.titan.mind, elite = isElite(t), skill = elite ? SKILL.elite : SKILL.normal;
  const def = Content.titans.get(t.def);
  if (!m.born) begin(w, t, m, skill);
  i.moveX = i.moveZ = 0; i.fire = false; i.arms = 0; i.dash = i.stomp = i.power = i.jump = i.slide = false;
  if (helpless(w, t)) { enter(w, m, 'rest', ticks(0.4)); return; }

  if (t.hp < m.hp) m.hurtAt = w.tick;
  m.hp = t.hp;
  const chest = middle(target), sees = w.solids.clear(eyeOf(t), chest);
  look(w, m, target, chest, sees);
  watchOwnShots(w, t, m);
  if (ridden) return buck(w, t, m);
  if (m.phase === 'ridden') enter(w, m, 'rest', ticks(0.5));
  if (t.doomAt !== null) return stagger(s, t, m);

  const range = Math.hypot(chest.x - t.pos.x, chest.z - t.pos.z), heavy = isHeavy(def);
  decide(s, t, m, def, skill, { range, sees, heavy });
  steerAim(w, t, m, def, skill, target, heavy);
  walkAbout(s, t, m, def, range, sees);
  dodge(s, t, m, skill, elite);
}

function begin(w: World, t: Actor, m: TitanMind, skill: Skill): void {
  const { ai } = w.rng;
  wake(t);
  t.intent.yaw = t.yaw;
  m.born = w.tick; m.hp = t.hp;
  m.until = w.tick + GRACE + ai.int(ticks(1));
  m.strafe = ai.next() < 0.5 ? -1 : 1;
  m.nextPower = w.tick + ticks(ai.range(4, 8) * skill.power * 0.6);
  m.nextStomp = w.tick + GRACE;
  set(m.go, t.pos);
}

function enter(w: World, m: TitanMind, phase: Phase, length: number): void {
  if (m.phase !== phase) m.goUntil = Math.min(m.goUntil, w.tick + ticks(0.2));
  m.phase = phase; m.since = w.tick; m.until = w.tick + length;
}

const isHeavy = (def: TitanDef): boolean => def.weapon.trigger === 'charge' || def.weapon.damage >= HEAVY;

// ---------- senses ----------

/** It follows what it sees a moment late, so a change of direction leaves its shots behind. */
function look(w: World, m: TitanMind, target: Actor, chest: Vec, sees: boolean): void {
  if (m.target !== target.id) {
    m.target = target.id;
    if (!m.seenAt) set(m.seen, chest);
    set(m.seenVel, vec());
  }
  if (!sees && m.seenAt) return;
  m.seenAt = w.tick;
  const near = 1 - Math.exp(-DT / 0.09), slow = 1 - Math.exp(-DT / 0.35);
  m.seen.x += (chest.x - m.seen.x) * near; m.seen.y += (chest.y - m.seen.y) * near; m.seen.z += (chest.z - m.seen.z) * near;
  m.pace += (Math.hypot(target.vel.x, target.vel.z) - m.pace) * slow;
  m.seenVel.x += (target.vel.x - m.seenVel.x) * slow; m.seenVel.y += (target.vel.y * 0.5 - m.seenVel.y) * slow; m.seenVel.z += (target.vel.z - m.seenVel.z) * slow;
}

/** The first shot of a new weapon tells it how fast they fly and how much they drop, like anyone finding their range. */
function watchOwnShots(w: World, t: Actor, m: TitanMind): void {
  const { readyAt } = t.titan.weapon;
  if (m.shotSeen === readyAt) return;
  m.shotSeen = readyAt;
  for (let n = w.shots.length - 1; n >= 0; n--) {
    const s = w.shots[n];
    if (s.owner !== t.holder || s.look !== t.def) continue;
    m.shotSpeed = Math.hypot(s.vel.x, s.vel.y, s.vel.z); m.shotGravity = s.gravity;
    return;
  }
}

// ---------- what to do ----------

function decide(s: Scene, t: Actor, m: TitanMind, def: TitanDef, skill: Skill, o: { range: number; sees: boolean; heavy: boolean }): void {
  const { w, target } = s, i = t.intent, weapon = t.titan.weapon, over = w.tick >= m.until, age = w.tick - m.since;
  const reach = def.ai.prefer[1] * 1.25;
  switch (m.phase) {
    case 'hunt': case 'rest': {
      // Nor does it start on someone who cannot be hurt.
      if (s.hold || w.tick < target.safeUntil) return;
      if (tooClose(t, target)) m.close++; else m.close = 0;
      if (m.close > ticks(0.35) && w.tick >= m.nextStomp && t.grounded) return startStomp(w, t, m, skill);
      if (!over || !o.sees || w.tick - m.born < GRACE || s.attacking >= TURNS) return;
      if (Math.abs(wrap(yawOf({ x: m.seen.x - t.pos.x, y: 0, z: m.seen.z - t.pos.z }) - t.titan.torsoYaw)) > 0.3) return;
      const tactic = POWER[def.id];
      if (w.tick >= m.nextPower && w.tick >= t.titan.powerReadyAt && o.range >= tactic.range[0] && o.range <= tactic.range[1]) {
        s.attacking++;
        m.nextPower = w.tick + ticks(def.power.cooldown * skill.power);
        m.swing = o.heavy ? w.rng.ai.range(-1, 1) : 0;
        warn(w, t, m, 'power', tactic.warn * skill.warn, tactic.radius);
        return;
      }
      const length = (o.heavy && def.weapon.trigger !== 'charge' ? WARN.heavy : WARN.light) * skill.warn;
      if (o.range > reach || w.tick + ticks(length) < Math.max(weapon.readyAt, weapon.reloadUntil) || weapon.heat > 0.4) return;
      s.attacking++;
      m.swing = o.heavy ? w.rng.ai.range(-1, 1) : w.rng.ai.next() < 0.5 ? Math.PI : 0;
      warn(w, t, m, 'warn', length, 0);
      return;
    }
    case 'warn':
      // Losing sight of you calls it off, unless it is already committed.
      if (!o.sees && !o.heavy && age > 10) return enter(w, m, 'rest', ticks(0.4));
      if (over) enter(w, m, 'burst', burstLength(def));
      return;
    case 'burst':
      if (s.hold) uncharge(t);
      if (s.hold || (weapon.reloadUntil > w.tick && age > 1)) return finish(w, t, m, def, skill);
      if (def.weapon.trigger === 'charge') {
        // Hold until full, then let go: that is the shot.
        i.fire = weapon.charge < 1;
        if (!i.fire) finish(w, t, m, def, skill);
        return;
      }
      i.fire = true;
      if (over) { i.fire = false; finish(w, t, m, def, skill); }
      return;
    case 'power': {
      if (s.hold) return enter(w, m, 'rest', ticks(0.4));
      if (!over) return;
      i.power = true;
      if (POWER[def.id].then === 'burst') enter(w, m, 'burst', burstLength(def) * 2); else vent(w, t, m, skill);
      return;
    }
    case 'stomp':
      if (!over) return;
      i.stomp = true;
      enter(w, m, 'rest', ticks(0.9));
      return;
    case 'vent':
      if (over) { m.attacks = 0; enter(w, m, 'hunt', 0); }
      return;
    case 'ridden': return;
  }
}

const burstLength = (def: TitanDef): number => Math.max(ticks(def.ai.burst), def.weapon.trigger === 'charge' ? ticks(1 / def.weapon.rate) + 2 : 4);

function finish(w: World, t: Actor, m: TitanMind, def: TitanDef, skill: Skill): void {
  if (++m.attacks >= skill.attacks || t.titan.weapon.reloadUntil > w.tick + ticks(1)) vent(w, t, m, skill);
  else enter(w, m, 'rest', ticks(def.ai.rest * w.rng.ai.range(0.85, 1.25)));
}

/** Stops dead with its vents open. No stomp, no dash, hardly turning: come and get it. */
function vent(w: World, t: Actor, m: TitanMind, skill: Skill): void {
  enter(w, m, 'vent', skill.vent);
  t.act = { id: 'vent', at: w.tick, ticks: skill.vent };
}

function warn(w: World, t: Actor, m: TitanMind, phase: Phase, seconds: number, radius: number): void {
  enter(w, m, phase, ticks(seconds));
  t.act = { id: phase === 'stomp' ? 'stomp' : 'aim', at: w.tick, ticks: ticks(seconds) + (phase === 'stomp' ? STOMP_WINDUP : 0) };
  out(w, { t: 'warn', who: t.id, seconds, at: radius ? copy(t.pos) : eyeOf(t), aim: aimOf(t), radius });
}

const tooClose = (t: Actor, target: Actor): boolean => {
  const gap = apart(t, target), up = target.pos.y - t.pos.y;
  return gap < frameOf(t).stomp - t.radius && up < 3 && up > -2;
};
function startStomp(w: World, t: Actor, m: TitanMind, skill: Skill): void {
  m.close = 0;
  m.nextStomp = w.tick + skill.stompRest;
  warn(w, t, m, 'stomp', WARN.stomp, frameOf(t).stomp);
}

// ---------- aiming ----------

function steerAim(w: World, t: Actor, m: TitanMind, def: TitanDef, skill: Skill, target: Actor, heavy: boolean): void {
  const i = t.intent, left = m.until - w.tick;
  if (m.phase === 'warn' || m.phase === 'power' ? (heavy || m.phase === 'power') && left <= LOCK : m.phase === 'burst' && heavy && def.weapon.trigger !== 'charge') return;
  // The charge itself is the warning, so its last moments are the ones that hold still.
  if (m.phase === 'burst' && def.weapon.trigger === 'charge' && t.titan.weapon.charge > 0.8) return;

  const eye = eyeOf(t), { seen, seenVel } = m;
  const flat = Math.hypot(seen.x - eye.x, seen.z - eye.z) || 1;
  // A heavy shot is settled before it goes, so it is aimed at where you will be if you change nothing.
  const lead = ((m.shotSpeed === Infinity ? 0 : Math.min(1.6, flat / m.shotSpeed)) + (heavy ? COMMIT : 0)) * skill.lead;
  const x = seen.x + seenVel.x * lead - eye.x, z = seen.z + seenVel.z * lead - eye.z;
  // Bombs and rockets land where it looks, so it looks at your feet.
  const y = seen.y + (target.grounded ? 0 : seenVel.y * lead) - (m.shotGravity > 0 ? target.height / 2 : 0) - eye.y;
  const far = Math.hypot(x, z) || 1;

  let off: number;
  if (heavy) off = (0.45 + m.pace * 0.28) * m.swing;
  else {
    // Metres off to one side: wide at first, closing in for as long as it keeps shooting, and worse the faster you move.
    const closing = m.phase === 'burst' ? Math.min(1, (w.tick - m.since) / ticks(1.6)) : 0;
    if (m.phase === 'burst') m.swing += DT * 3.4;
    off = (target.titan ? 2.6 - 1.2 * closing : (1.4 + m.pace * 0.38) * (1 - 0.5 * closing)) * Math.cos(m.swing);
  }
  off *= skill.miss * Math.min(1, far / 9);

  const { aim, sweep } = frameOf(t), speed = aim * skill.aim * (m.phase === 'burst' ? sweep : m.phase === 'vent' ? 0.35 : m.phase === 'rest' ? 0.8 : 1) * DT;
  const yaw = yawOf({ x, y: 0, z }) + Math.atan2(off, far);
  const pitch = Math.atan2(y, far);
  i.yaw += Math.max(-speed, Math.min(speed, wrap(yaw - i.yaw)));
  i.pitch += Math.max(-speed, Math.min(speed, Math.max(-1.2, Math.min(1.2, pitch)) - i.pitch));
}

// ---------- moving ----------

const PACE: Record<Phase, number> = { hunt: 1, warn: 0.45, burst: 0.5, rest: 0.85, vent: 0, power: 0, stomp: 0, ridden: 0.6 };

function walkAbout(s: Scene, t: Actor, m: TitanMind, def: TitanDef, range: number, sees: boolean): void {
  const pace = PACE[m.phase], { w, nav } = s, i = t.intent;
  if (!pace) { m.stuck = 0; return; }
  // Up on a roof after a leap: come down before anything else, by whichever edge is nearest.
  if (t.grounded && nav.stranded(t.pos)) {
    if (m.goUntil !== Infinity && nav.wayDown(t.pos, scratch)) { set(m.go, scratch); m.goUntil = Infinity; }
  } else if (m.goUntil === Infinity) m.goUntil = 0;
  // Too far, or no idea where you went: go and look, around whatever is in the way.
  if (m.goUntil !== Infinity && (m.phase === 'hunt' || m.phase === 'rest') && (range > def.ai.prefer[1] * 1.15 || (!sees && w.tick - m.seenAt > ticks(1.2) && !hiding(w, t, m)))) {
    // With no way round, off a roof it leapt on to for one, it goes straight at you.
    nav.toward(t.pos, s.target.pos, scratch);
    i.moveX = scratch.x * pace; i.moveZ = scratch.z * pace;
    m.goUntil = 0;
    return;
  }
  const x = m.go.x - t.pos.x, z = m.go.z - t.pos.z, left = Math.hypot(x, z);
  if (w.tick >= m.goUntil || m.stuck > ticks(0.5) || (left < 1.2 && m.goUntil === Infinity)) return pickSpot(s, t, m, def);
  if (left < 1.2) return;
  i.moveX = (x / left) * pace; i.moveZ = (z / left) * pace;
  m.stuck = Math.hypot(t.vel.x, t.vel.z) < 0.6 ? m.stuck + 1 : 0;
}

/** Worn down and between attacks, so it would rather have something in the way. */
const hiding = (w: World, t: Actor, m: TitanMind): boolean =>
  m.phase === 'rest' && w.tick - m.hurtAt < ticks(2.5) && (t.hp < t.maxHp * 0.45 || t.titan.weapon.reloadUntil > w.tick || !!w.player.pilot.seat);

/** Look at a ring of places nearby and take the best one. */
function pickSpot(s: Scene, t: Actor, m: TitanMind, def: TitanDef): void {
  const { w, nav, target } = s, { ai } = w.rng, hide = hiding(w, t, m), [near, far] = def.ai.prefer;
  const turn = ai.next() * Math.PI * 2, eye = middle(target);
  if (ai.next() < 0.25) m.strafe = -m.strafe;
  let best = -Infinity;
  set(m.go, t.pos);
  for (let n = 0; n < SPOTS; n++) {
    const a = turn + (n * 2 * Math.PI) / SPOTS, dx = Math.sin(a), dz = Math.cos(a), reach = n % 2 ? 6 : 10;
    const x = t.pos.x + dx * reach, z = t.pos.z + dz * reach;
    if (!nav.open(t.pos, x, z)) continue;
    const tx = target.pos.x - x, tz = target.pos.z - z, d = Math.hypot(tx, tz) || 1;
    let score = ai.next() * 2 - Math.max(0, near - d, d - far) * 0.8;
    const sees = w.solids.clear({ x, y: nav.height(x, z, t.pos.y) + t.eye, z }, eye);
    score += sees === hide ? -5 : 0;
    // Circle rather than run straight in or out.
    score += ((dx * tz - dz * tx) / d) * m.strafe * 2.5;
    let buddy = Infinity;
    for (const o of w.actors) {
      if (o === t || o.kind !== 'titan' || !o.alive || o.team !== t.team) continue;
      const gap = Math.hypot(o.pos.x - x, o.pos.z - z);
      buddy = Math.min(buddy, gap);
      if (gap < 11) score -= (11 - gap) * 0.7;
    }
    // Stay where an ejecting pilot can reach the next titan.
    if (buddy < Infinity && buddy > 40) score -= (buddy - 40) * 0.4;
    for (const zone of w.zones) if (zone.owner.team !== t.team && Math.hypot(zone.at.x - x, zone.at.z - z) < zone.radius + t.radius) score -= 8;
    if (score > best) { best = score; m.go.x = x; m.go.z = z; }
  }
  m.stuck = 0;
  m.goUntil = w.tick + ticks(ai.range(0.9, 1.7));
}

// ---------- getting out of the way ----------

function dodge(s: Scene, t: Actor, m: TitanMind, skill: Skill, elite: boolean): void {
  const { w } = s, i = t.intent;
  // Never out of a warning or a vent: those are promises.
  if (m.phase !== 'hunt' && m.phase !== 'rest' && m.phase !== 'burst') { m.dodgeAt = 0; return; }
  if (m.dodgeAt) {
    if (w.tick < m.dodgeAt) return;
    m.dodgeAt = 0;
    m.nextDodge = w.tick + skill.dodgeRest;
    i.moveX = m.dodge.x; i.moveZ = m.dodge.z; i.dash = true;
    return;
  }
  if (w.tick < m.nextDodge || w.tick < t.titan.dashReadyAt || !t.grounded || (w.tick + t.id) % 3) return;
  const threat = threatTo(w, t, m.dodge, elite);
  if (threat && threat !== m.threat) {
    m.threat = threat;
    if (w.rng.ai.next() < skill.dodge) { clearSide(s, t, m); m.dodgeAt = w.tick + skill.react; }
    else m.nextDodge = w.tick + ticks(0.8);
    return;
  }
  // Blades and flames are useless from afar, so their pilots close the gap with a dash.
  const [, far] = Content.titans.get(t.def).ai.prefer, gap = Math.hypot(s.target.pos.x - t.pos.x, s.target.pos.z - t.pos.z);
  if (far > 14 || m.phase !== 'hunt' || gap < far + 4 || gap > 34 || w.rng.ai.next() > 0.04) return;
  s.nav.toward(t.pos, s.target.pos, m.dodge);
  m.dodgeAt = w.tick + 1;
}

/** Something on its way that is worth a dash. Writes which way to go; returns a number that stays the same for the same threat. */
function threatTo(w: World, t: Actor, away: Vec, elite: boolean): number {
  const x0 = t.pos.x, y0 = t.pos.y + t.height / 2, z0 = t.pos.z;
  for (const s of w.shots) {
    // Small arms are not worth it.
    if (s.owner.team === t.team || (s.radius < 0.35 && !s.owner.body.titan)) continue;
    const x = x0 - s.pos.x, y = y0 - s.pos.y, z = z0 - s.pos.z, v2 = s.vel.x ** 2 + s.vel.y ** 2 + s.vel.z ** 2;
    const when = (x * s.vel.x + y * s.vel.y + z * s.vel.z) / (v2 || 1);
    if (when < 0 || when > 1.1) continue;
    const mx = x - s.vel.x * when, my = y - s.vel.y * when, mz = z - s.vel.z * when;
    if (Math.hypot(mx, mz) > t.radius + s.radius + 1.2 || Math.abs(my) > t.height / 2 + 2) continue;
    const l = Math.hypot(s.vel.x, s.vel.z) || 1, side = s.vel.z * mx - s.vel.x * mz < 0 ? -1 : 1;
    away.x = (s.vel.z / l) * side; away.z = (-s.vel.x / l) * side;
    return s.id;
  }
  for (const list of [w.marks, w.zones]) for (const z of list) {
    if (z.owner.team === t.team || gapTo(t, z.at) > z.radius) continue;
    if (outward(t, z.at, away)) return z.id;
  }
  const foe = w.player.pilot.seat;
  if (!foe || foe === t) return 0;
  const reach = Math.hypot(foe.pos.x - x0, foe.pos.z - z0);
  if (foe.ultAt !== null && reach < Content.titans.get(foe.def).ult.radius + 4 && outward(t, foe.pos, away)) return -foe.ultAt;
  // It can see a charged weapon pointing at it as well as you can.
  const weapon = foe.titan.weapon;
  if (weapon.charge > (elite ? 0.4 : 0.6)) {
    const aim = forward(foe.intent.yaw), x = x0 - foe.pos.x, z = z0 - foe.pos.z;
    const off = aim.x * z - aim.z * x;
    if (aim.x * x + aim.z * z > 0 && Math.abs(off) < t.radius + 1) {
      const side = off < 0 ? -1 : 1;
      away.x = -aim.z * side; away.z = aim.x * side;
      return -1e6 - Math.floor(weapon.readyAt);
    }
  }
  return 0;
}
function outward(t: Actor, from: Vec, away: Vec): boolean {
  const x = t.pos.x - from.x, z = t.pos.z - from.z, l = Math.hypot(x, z);
  if (l < 0.01) { away.x = 1; away.z = 0; } else { away.x = x / l; away.z = z / l; }
  return true;
}
/** Dash the other way if this one ends in a wall. */
function clearSide(s: Scene, t: Actor, m: TitanMind): void {
  const { x, z } = t.pos, d = m.dodge;
  if (s.nav.open(t.pos, x + d.x * 6, z + d.z * 6) || !s.nav.open(t.pos, x - d.x * 6, z - d.z * 6)) return;
  d.x = -d.x; d.z = -d.z;
}

// ---------- in trouble ----------

/** Someone is on the hatch. It thrashes about, and `hard` is an elite's one real go at throwing them off its back. */
function buck(w: World, t: Actor, m: TitanMind): void {
  const r = t.titan, i = t.intent, hard = w.tick < w.player.buckUntil;
  if (m.phase !== 'ridden') {
    enter(w, m, 'ridden', 0);
    m.strafe = -m.strafe;
    // The rest of a power, a leap or a charge would go off with you on the hatch, where nobody could dodge it.
    callOff(t);
    w.timers = w.timers.filter((o) => o.owner !== t.holder);
    t.tow = null;
  }
  if (hard && t.act.id !== 'shake') t.act = { id: 'shake', at: w.tick, ticks: w.player.buckUntil - w.tick };
  const age = (w.tick - m.since) * DT, way = r.legYaw + Math.sin(age * 2.1) * 1.2;
  i.yaw += Math.cos(age * (hard ? 9 : 5)) * (hard ? 3.4 : 1.4) * DT;
  i.pitch *= 0.95;
  i.moveX = -Math.sin(way) * PACE.ridden; i.moveZ = -Math.cos(way) * PACE.ridden;
  // With its face to a wall it backs away, or you would be ripping the hatch from inside the wall.
  const ahead = forward(t.yaw);
  if (w.solids.ray(middle(t), ahead, t.radius + ELBOW_ROOM)) { i.moveX = -ahead.x; i.moveZ = -ahead.z; }
}

/** No hull left. It reels towards you, firing at nothing in particular, and never dodges: last chance to take it. */
function stagger(s: Scene, t: Actor, m: TitanMind): void {
  const { w, target, nav } = s, i = t.intent, age = (w.tick - m.since) * DT;
  if (m.phase !== 'vent') { enter(w, m, 'vent', 0); uncharge(t); t.act = { id: 'reel', at: w.tick, ticks: Math.max(1, t.doomAt - w.tick) }; }
  if (Math.hypot(target.pos.x - t.pos.x, target.pos.z - t.pos.z) > 9) {
    nav.toward(t.pos, target.pos, scratch);
    const sway = Math.sin(age * 2.6) * 0.7, c = Math.cos(sway), n = Math.sin(sway);
    i.moveX = (scratch.x * c - scratch.z * n) * 0.45; i.moveZ = (scratch.z * c + scratch.x * n) * 0.45;
  }
  const want = yawOf({ x: m.seen.x - t.pos.x, y: 0, z: m.seen.z - t.pos.z }) + Math.sin(age * 3.1) * 0.35;
  i.yaw += Math.max(-1, Math.min(1, wrap(want - i.yaw) * 6)) * DT;
  i.pitch += (pitchOf({ x: 1, y: -0.1, z: 0 }) - i.pitch) * 0.05;
}
