// How a boss picks and telegraphs its attacks. It knows its own weapon, its ult
// and whatever three parts it rolled, and it uses all of them: the one it has
// not used for longest goes next, so you always see a part before you choose it.
import { hurtSolid } from '../core/damage';
import { Content } from '../core/registry';
import { DT, ticks } from '../core/tuning';
import type { Actor, AttackAi, BossDef, PartDef, WeaponDef } from '../core/types';
import { arms, castUlt } from '../core/use';
import { copy, dist, forward, pitchOf, sub, vec, yawOf, type Vec } from '../core/vec';
import { eyeOf, out, type World } from '../core/world';
import type { Solid } from '../collision/solids';
import { navOf } from '../titan/nav';
import { callOff } from '../titan/body';
import type { BossMove, WeakPoint } from './rig';
import { styleOf, type Style } from './style';
import { broken, stepWeak } from './weak';

/** Its aim stops following you this long before a single shot, so a late dash dodges it. */
const LOCK = ticks(0.2);
/** What legs do when their file does not say. */
const LEGS: AttackAi = { range: [0, 40], warn: 0.7, cooldown: 9 };
const STOMP = { warn: 0.6, cooldown: 5, radius: 9, windup: 10 };
/** Seconds in the air, speed upwards, and how wide a slam from the air hits. */
const LEAP = { seconds: 1.05, up: 15.5, radius: 12.6 };
/** Legs that work from mid-air take it higher and put it above you at the top, where it hangs for as long as they can. */
const HANG = { seconds: 0.75, up: 22.5, hold: 1.5 };
/** A run at you in a nearly straight line, `turn` radians a second, that ends in a dash. A dash that ends in the air starts further out. */
const CHARGE = { seconds: 2.2, speed: 21, turn: 0.9, dash: 8, fly: 24, after: 1.2 };
/** How high one that floats comes in when it charges. */
const SWOOP = 1.5;
const FLINCH_SECONDS = 1, ROAR_SECONDS = 1.6;
/** After this long without seeing you it shoots at your cover. */
const BLIND = ticks(4);
const DOWN = vec(0, -1, 0);
const near: Solid[] = [];

export const wrap = (n: number): number => n - 2 * Math.PI * Math.floor((n + Math.PI) / (2 * Math.PI));
const clamp = (n: number, m: number): number => (n > m ? m : n < -m ? -m : n);
const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Let go of everything. */
export function idle(a: Actor): void {
  const i = a.intent;
  i.moveX = i.moveZ = 0; i.arms = 0;
  i.fire = i.power = i.dash = i.stomp = i.jump = i.slide = false;
}
export function setAct(w: World, a: Actor, id: string, seconds: number): void {
  a.act = { id, at: w.tick, ticks: ticks(seconds) };
}
/** Stop what it was doing and do nothing for a moment. */
export function interrupt(w: World, a: Actor, act: string, seconds: number): void {
  rest(w, a, seconds);
  a.ultAt = null;
  setAct(w, a, act, seconds);
}
function rest(w: World, a: Actor, seconds: number): void {
  begin(w, a, 'rest', 'rest', seconds);
}
function begin(w: World, a: Actor, k: BossMove['k'], stage: BossMove['stage'], seconds: number): void {
  const m = a.boss.move;
  m.k = k; m.stage = stage; m.since = w.tick; m.until = w.tick + ticks(seconds);
  if (k === 'rest') { m.arms = 0; m.fire = false; m.part = null; }
}

// ---------- the three ordinary bosses ----------

export function stepBrawler(w: World, a: Actor): void {
  const def = Content.bosses.get(a.def), rig = a.boss, style = styleOf(a), target = w.player.holder.body;
  idle(a);
  const held = heldOn(w, a);
  if (held) keepLoose(w, a, held);
  const broke = stepWeak(w, a);
  if (broke.length) {
    if (style.hover) rig.sinkUntil = broke[0].brokenUntil;
    // An ult already under way survives losing a claw, but not losing a core.
    if (!held && (rig.move.k !== 'ult' || broke.some((p) => p.slot === 'core'))) interrupt(w, a, 'flinch', FLINCH_SECONDS);
  }
  if (held) {                                          // it only thrashes about: no attack, no step, and no new phase before they are off
    rig.move.until = w.tick + 2;
    a.vel.x = a.vel.z = 0;
    hover(w, a, style); keepIn(w, a);
    return;
  }
  if (a.status.has('frozen')) { rig.move.until++; hover(w, a, style); return; }
  const next = def.phases[rig.phase + 1];
  if (next && a.hp / a.maxHp < next.below) {
    rig.phase++;
    interrupt(w, a, 'roar', ROAR_SECONDS);
    a.safeUntil = Math.max(a.safeUntil, w.tick + ticks(ROAR_SECONDS / 2));
    rig.ultReadyAt = Math.min(rig.ultReadyAt, w.tick + ticks(ROAR_SECONDS + 2));
  }
  if (target.alive) {
    stepAttacks(w, a, def, target);
    const reeling = a.act.id === 'reel' && w.tick < a.act.at + a.act.ticks;
    if (!reeling && (w.tick >= a.safeUntil || rig.phase)) travel(w, a, def, style, target);
  }
  hover(w, a, style);
  keepIn(w, a);
}

/** The part of it that somebody is hanging on to and tearing at, if any. */
function heldOn(w: World, a: Actor): WeakPoint | null {
  const { mode } = w.player;
  return mode.k === 'ripPart' && mode.boss === a ? mode.point : null;
}
/** A part cannot come back while somebody has hands on it, and one that flies stays down for as long. */
function keepLoose(w: World, a: Actor, p: WeakPoint): void {
  p.brokenUntil = Math.max(p.brokenUntil, w.tick + 2);
  if (styleOf(a).hover) a.boss.sinkUntil = Math.max(a.boss.sinkUntil, p.brokenUntil);
}
/** Somebody has just caught hold of a loose part: whatever it was doing is off, and it tries to shake them off for this long. */
export function grabbed(w: World, a: Actor, p: WeakPoint, seconds: number): void {
  interrupt(w, a, 'thrash', seconds);
  callOff(a);
  // Nor does the rest of an attack it had already begun go off. Legs only tidy up after themselves that way.
  const legs = new Set<string | null>(a.boss.parts.filter((x) => x.slot === 'legs').map((x) => x.id));
  w.timers = w.timers.filter((t) => t.owner !== a.holder || legs.has(t.source));
  w.marks = w.marks.filter((m) => m.owner !== a.holder);
  a.vel.x = a.vel.z = 0;
  keepLoose(w, a, p);
}

/** Distance inside the walls of the arena; below zero is outside. */
function inside(w: World, at: Vec): number {
  return w.arena ? Math.min(w.arena.size.x / 2 - Math.abs(at.x), w.arena.size.z / 2 - Math.abs(at.z)) : Infinity;
}
/** A shove, a leap or a broken wing must never carry it off the edge. */
function keepIn(w: World, a: Actor): void {
  const rig = a.boss;
  if (a.pos.y < rig.safe.y - 4) {
    a.pos = copy(rig.safe); a.prev = copy(rig.safe); a.vel = vec();
    return;
  }
  if (inside(w, a.pos) < a.radius) {
    const d = flat(a.pos, rig.safe) || 1;
    a.vel.x = ((rig.safe.x - a.pos.x) / d) * 9; a.vel.z = ((rig.safe.z - a.pos.z) / d) * 9;
  } else if (w.tick % 20 === 0 && a.pos.y - rig.floor < 0.3 + styleOf(a).hover && overFloor(w, a.pos)) rig.safe = vec(a.pos.x, rig.floor, a.pos.z);
}
const overFloor = (w: World, at: Vec): boolean => !!w.solids.ray({ x: at.x, y: at.y + 1, z: at.z }, DOWN, 14);

/** Floats above the floor, or comes down hard once something broke. */
function hover(w: World, a: Actor, style: Style): void {
  const rig = a.boss;
  if (!style.hover) return;
  // Nothing slows it down in the air, so it does that itself.
  if (rig.move.k !== 'charge') { a.vel.x *= 0.985; a.vel.z *= 0.985; }
  if (w.tick % 6 === 0) {
    const hit = w.solids.ray({ x: a.pos.x, y: a.pos.y + 1, z: a.pos.z }, DOWN, 40);
    if (hit) rig.floor = a.pos.y + 1 - hit.dist;
  }
  if (w.tick < rig.sinkUntil || rig.move.k === 'leap' || rig.move.k === 'stomp' || a.titan.stompAt !== null) return;
  // The half metre a second is what gravity takes back this tick.
  a.vel.y = clamp((rig.floor + (rig.move.k === 'charge' ? SWOOP : style.hover) - a.pos.y) * 2.5, 6) + 0.5;
}

// ---------- attacks ----------

/** One tick of choosing, warning, attacking and resting. The Colossus uses it for its guns. */
export function stepAttacks(w: World, a: Actor, def: BossDef, target: Actor): void {
  const { move: m } = a.boss, style = styleOf(a), at = aimPoint(a, target);
  if (w.tick % 6 === 0 && w.solids.clear(eyeOf(a), at)) a.boss.seenAt = w.tick;
  if (m.stage === 'rest') {
    follow(a, at, style.track);
    if (w.tick >= m.until) choose(w, a, def, target);
    return;
  }
  if (m.k === 'weapon' || m.k === 'arm') shooting(w, a, def, at, style);
  else if (m.k === 'leap' || m.k === 'charge') pouncing(w, a, def, target);
  else if (m.k === 'stomp') { if (m.stage === 'act') a.intent.stomp = true; }
  // The ult runs by itself. castUlt clears ultAt as the first strike lands.
  else if (a.ultAt === null) { rest(w, a, resting(a, def)); return; }
  else return;
  if (w.tick < m.until) return;
  if (m.stage === 'warn') { begin(w, a, m.k, 'act', lasts(a, def, style, m)); if (m.k === 'leap') jump(w, a, target); }
  else rest(w, a, resting(a, def));
}
const resting = (a: Actor, def: BossDef): number => def.phases[a.boss.phase].rest;

/** The middle of the target, a little ahead of where it is going. */
function aimPoint(a: Actor, target: Actor): Vec {
  const lead = Math.min(0.3, dist(a.pos, target.pos) / 120);
  return vec(target.pos.x + target.vel.x * lead, target.pos.y + target.height * 0.55, target.pos.z + target.vel.z * lead);
}
function follow(a: Actor, at: Vec, rate: number): void {
  const to = sub(at, eyeOf(a)), i = a.intent, step = rate * DT;
  i.yaw = wrap(i.yaw + clamp(wrap(yawOf(to) - i.yaw), step));
  i.pitch += clamp(pitchOf(to) - i.pitch, step);
}

const single = (d: WeaponDef): boolean => d.trigger === 'charge' || d.rate < 2;

function lasts(a: Actor, def: BossDef, style: Style, m: BossMove): number {
  if (m.k === 'stomp') return 0.1;
  if (m.k === 'leap') return 2.6;
  if (m.k === 'charge') return CHARGE.seconds;
  let longest = m.fire ? style.burst : 0.12;
  arms(a).forEach((up, n) => { if (m.arms & (1 << n) && !single((up.def as PartDef).weapon)) longest = Math.max(longest, 1.3); });
  return longest;
}

function shooting(w: World, a: Actor, def: BossDef, at: Vec, style: Style): void {
  const { move: m } = a.boss, left = m.until - w.tick, warn = m.stage === 'warn';
  if (warn ? left > LOCK : m.until - m.since > ticks(0.3)) follow(a, at, warn ? style.track : style.track * 0.5);
  if (!warn) { a.intent.fire = m.fire; }
  if (!m.arms) return;
  const list = arms(a);
  for (let n = 0; n < list.length; n++) {
    if (!(m.arms & (1 << n))) continue;
    const { weapon } = list[n].def as PartDef;
    // Charged arms are held through the warning and let go at the end of it.
    const down = weapon.trigger === 'charge' ? warn && left <= ticks(1 / weapon.rate) + 2 : !warn && (!single(weapon) || w.tick - m.since < 6);
    if (down) a.intent.arms |= 1 << n;
  }
}

const legsOf = (id: string): PartDef => Content.parts.get(id);

/** Up and down on top of you, or straight through you. */
function pouncing(w: World, a: Actor, def: BossDef, target: Actor): void {
  const { move: m } = a.boss;
  if (m.stage === 'warn') { spot(w, a, target); follow(a, m.at, 3); }
  else if (m.k === 'charge') charge(w, a, target);
  else leap(w, a, def);
}

function leap(w: World, a: Actor, def: BossDef): void {
  const { move: m } = a.boss, i = a.intent, since = w.tick - m.since, d = flat(m.at, a.pos) || 1, hangs = legsOf(m.part).holdsJump;
  i.moveX = (m.at.x - a.pos.x) / d; i.moveZ = (m.at.z - a.pos.z) / d;
  if (d > 2) i.yaw = yawOf(vec(i.moveX, 0, i.moveZ));
  i.jump = since < ticks(hangs ? HANG.hold : 0.6) && !a.grounded;
  i.stomp = !i.jump && !a.grounded;
  if (hangs && d < 4) { a.vel.x *= 0.8; a.vel.z *= 0.8; }
  if (since > ticks(0.7) && a.grounded) rest(w, a, resting(a, def));
}
/** Where you are now is where it comes down, so the circle shows from here on. */
function jump(w: World, a: Actor, target: Actor): void {
  spot(w, a, target);
  const { at, part } = a.boss.move, d = flat(at, a.pos) || 1, { seconds, up } = legsOf(part).holdsJump ? HANG : LEAP;
  a.vel = vec((at.x - a.pos.x) / seconds, up, (at.z - a.pos.z) / seconds);
  a.grounded = false;
  a.intent.jump = true;
  if (d > 1) a.intent.yaw = yawOf(sub(at, a.pos));
  warn(w, a, seconds, copy(at), DOWN, LEAP.radius);
}

function charge(w: World, a: Actor, target: Actor): void {
  const { move: m, go } = a.boss, i = a.intent, d = flat(target.pos, a.pos) || 1, x = (target.pos.x - a.pos.x) / d, z = (target.pos.z - a.pos.z) / d;
  i.slide = true;
  // The dash is spent: after you on whatever its legs are doing now.
  if (a.titan.dashReadyAt > w.tick) { i.moveX = x; i.moveZ = z; i.yaw = yawOf(vec(x, 0, z)); return; }
  const now = Math.atan2(go.z, go.x), way = now + clamp(wrap(Math.atan2(z, x) - now), CHARGE.turn * DT);
  go.x = i.moveX = Math.cos(way); go.z = i.moveZ = Math.sin(way);
  i.yaw = yawOf(go);
  const { on } = legsOf(m.part), near = on?.dash && on.land ? CHARGE.fly : CHARGE.dash;
  if (d < near || m.until - w.tick < ticks(CHARGE.after) || !passable(w, a, go.x, go.z)) {
    i.dash = true;
    m.until = w.tick + ticks(CHARGE.after);
    return;
  }
  const speed = CHARGE.speed * Math.min(1, (w.tick - m.since + 1) / 12);
  a.vel.x = go.x * speed; a.vel.z = go.z * speed;
  if (w.tick % 4 === 0) trample(w, a);
}

/** The longest unused attack that is ready and would reach. */
function choose(w: World, a: Actor, def: BossDef, target: Actor): void {
  const rig = a.boss, style = styleOf(a), d = flat(a.pos, target.pos), blind = w.tick - rig.seenAt;
  // It would rather have you inside the blast. Kept waiting, it settles for what flies out of it.
  const reach = def.ult.radius * (w.tick - rig.ultReadyAt > ticks(5) ? 2.4 : 0.95);
  if (w.tick >= rig.ultReadyAt && d < reach) { ult(w, a, def); return; }

  let best = '', oldest = Infinity, ai: AttackAi | null = null, index = -1;
  const list = arms(a), offer = (id: string, how: AttackAi, n: number): void => {
    if (w.tick < (rig.readyAt[id] ?? 0) || d < how.range[0] || d > how.range[1]) return;
    // Never used: before everything else, its parts before its own weapon.
    const used = rig.usedAt[id] ?? -1000 * (id === 'weapon' ? 1 : 2) - w.rng.ai.next() * 100;
    if (used < oldest) { oldest = used; best = id; ai = how; index = n; }
  };
  // Your cover is worth shooting at. Its own deck, once it lies down, is not: there is steam for whoever hides on it.
  if (blind < ticks(0.6) || (blind > BLIND && !rig.fortress?.hull.length)) {
    offer('weapon', def.ai, -1);
    list.forEach((up, n) => { if (!broken(a, up.def.id)) offer(up.def.id, (up.def as PartDef).ai, n); });
  }
  if (style.stomp) {
    for (const p of rig.parts) if (p.slot === 'legs' && !broken(a, p.id)) offer(p.id, (p.up.def as PartDef).ai ?? LEGS, -2);
    if (d < style.stomp) offer('stomp', { range: [0, style.stomp], warn: STOMP.warn, cooldown: STOMP.cooldown }, -3);
  }
  if (!ai) { rest(w, a, 0.15); return; }

  const how = ai as AttackAi, m = rig.move;
  used(w, a, best, how);
  if (index === -3) {
    begin(w, a, 'stomp', 'warn', how.warn);
    warn(w, a, how.warn + STOMP.windup * DT, vec(a.pos.x, rig.floor, a.pos.z), DOWN, a.grounded ? STOMP.radius : LEAP.radius);
    setAct(w, a, 'raise', how.warn);
    return;
  }
  if (index === -2) { pounce(w, a, best, how, target); return; }

  m.arms = index >= 0 ? 1 << index : 0;
  m.fire = index < 0;
  m.part = index >= 0 ? best : null;
  let wait = Math.max(how.warn, index >= 0 ? charging(list[index].def as PartDef) : 0);
  // From the second phase its own weapon fires along with an arm. In the last, a second arm does too.
  if (index >= 0 && rig.phase >= 1 && w.tick >= (rig.readyAt.weapon ?? 0)) { m.fire = true; used(w, a, 'weapon', def.ai); }
  if (index >= 0 && rig.phase >= 2) {
    const n = list.findIndex((up, j) => {
      const { range } = (up.def as PartDef).ai;
      return j !== index && !broken(a, up.def.id) && w.tick >= (rig.readyAt[up.def.id] ?? 0) && d >= range[0] && d <= range[1];
    });
    if (n >= 0) {
      const other = list[n].def as PartDef;
      m.arms |= 1 << n;
      wait = Math.max(wait, other.ai.warn, charging(other));
      used(w, a, other.id, other.ai);
    }
  }
  begin(w, a, index >= 0 ? 'arm' : 'weapon', 'warn', wait);
  warn(w, a, wait, eyeOf(a), forward(a.intent.yaw, a.intent.pitch), 0);
  setAct(w, a, index >= 0 ? `aim.${best}` : 'aim', wait);
}
const charging = (p: PartDef): number => (p.weapon.trigger === 'charge' ? 1 / p.weapon.rate : 0);

function used(w: World, a: Actor, id: string, ai: AttackAi): void {
  a.boss.usedAt[id] = w.tick;
  a.boss.readyAt[id] = w.tick + ticks(ai.warn + ai.cooldown);
}
/** `radius` 0 is a line along `aim`; anything else is a circle on the ground. */
export function warn(w: World, a: Actor, seconds: number, at: Vec, aim: Vec, radius: number): void {
  out(w, { t: 'warn', who: a.id, seconds, at, aim, radius });
}

/** Legs that listen for a dash or a step run at you; those that work in the air or on landing jump. The rest take turns. */
function pounce(w: World, a: Actor, id: string, ai: AttackAi, target: Actor): void {
  const { move: m, usedAt, go } = a.boss, { on, holdsJump } = legsOf(id);
  const turns = !(usedAt.pounces = (usedAt.pounces ?? 1) ^ 1), leaps = !(on?.dash || on?.step) && (holdsJump || !!on?.land || turns);
  begin(w, a, leaps ? 'leap' : 'charge', 'warn', ai.warn);
  m.part = id;
  spot(w, a, target);
  const way = sub(m.at, a.pos), l = Math.hypot(way.x, way.z) || 1;
  go.x = way.x / l; go.z = way.z / l;
  warn(w, a, ai.warn, eyeOf(a), forward(yawOf(way)), 0);
  setAct(w, a, leaps ? 'crouch' : 'brace', ai.warn);
}
/** Marks the ground under its target, or as far that way as it can jump. */
function spot(w: World, a: Actor, target: Actor): void {
  const { move: m, floor, safe } = a.boss, d = flat(a.pos, target.pos) || 1, k = Math.min(d, 26) / d;
  m.at.x = a.pos.x + (target.pos.x - a.pos.x) * k; m.at.y = target.grounded ? target.pos.y : floor; m.at.z = a.pos.z + (target.pos.z - a.pos.z) * k;
  if (inside(w, m.at) < a.radius + 1 || !overFloor(w, m.at)) m.at = copy(safe);
}

function ult(w: World, a: Actor, def: BossDef): void {
  const rig = a.boss;
  begin(w, a, 'ult', 'act', 0);
  rig.ultReadyAt = w.tick + ticks(def.ultCooldown);
  castUlt(w, a, def.ult, () => setAct(w, a, 'ult', 0.8));
  const seconds = ((a.ultAt ?? w.tick) - w.tick) * DT;
  warn(w, a, seconds, copy(a.pos), DOWN, def.ult.radius);
  setAct(w, a, 'charge', seconds);
}

// ---------- walking ----------

function travel(w: World, a: Actor, def: BossDef, style: Style, target: Actor): void {
  const { move: m } = a.boss, rig = a.boss;
  if (m.k === 'leap' || m.k === 'charge' || m.k === 'stomp' || m.k === 'ult') return;
  if (w.tick >= rig.turnAt) { rig.turnAt = w.tick + 10; steer(w, a, def, style, target); }
  const pace = m.stage === 'rest' ? 1 : 0.55;
  a.intent.moveX = rig.go.x * pace; a.intent.moveZ = rig.go.z * pace;
}

function steer(w: World, a: Actor, def: BossDef, style: Style, target: Actor): void {
  const rig = a.boss, d = flat(a.pos, target.pos) || 1, x = (target.pos.x - a.pos.x) / d, z = (target.pos.z - a.pos.z) / d;
  // With its ult ready it comes in close enough to land it.
  const ready = w.tick >= rig.ultReadyAt, shy = unshown(a);
  const far = Math.min(style.prefer[1], ready ? def.ult.radius * 0.7 : Infinity, shy * 0.8), close = ready || shy < style.prefer[0] ? 0 : style.prefer[0];
  if (w.tick - rig.wasAt > 120) {
    // Going nowhere, or simply due for a change.
    if (flat(a.pos, rig.was) < 2 || w.rng.ai.next() < 0.35) rig.side = -rig.side;
    rig.was = copy(a.pos); rig.wasAt = w.tick;
  }
  const { go } = rig;
  if (d > far || w.tick - rig.seenAt > 60) navOf(w).toward(a.pos, target.pos, go);
  else if (d < close) { go.x = -x + z * rig.side * 0.5; go.z = -z - x * rig.side * 0.5; }
  else { go.x = z * rig.side * style.circle; go.z = -x * rig.side * style.circle; }
  const l = Math.hypot(go.x, go.z);
  if (l < 0.05) return;
  const pace = Math.min(1, l), yaw = Math.atan2(go.z, go.x);
  for (const off of TRY) {
    const dx = Math.cos(yaw + off * rig.side), dz = Math.sin(yaw + off * rig.side);
    if (!passable(w, a, dx, dz)) continue;
    go.x = dx * pace; go.z = dz * pace;
    trample(w, a);
    return;
  }
  go.x = go.z = 0;
}
/** You have to have seen a part before you choose it: how close it must come for an arm it has not used yet. */
function unshown(a: Actor): number {
  let reach = Infinity;
  for (const { def } of arms(a)) if (a.boss.usedAt[def.id] === undefined && !broken(a, def.id)) reach = Math.min(reach, (def as PartDef).ai.range[1]);
  return reach;
}
const TRY = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4];

/** No wall that will not break, and a floor to stand on, for the next few metres. */
function passable(w: World, a: Actor, x: number, z: number): boolean {
  const ahead = a.radius + 3.5;
  if (inside(w, { x: a.pos.x + x * ahead, y: 0, z: a.pos.z + z * ahead }) < 1) return false;
  const hit = w.solids.ray({ x: a.pos.x, y: a.pos.y + 2.2, z: a.pos.z }, { x, y: 0, z }, ahead);
  if (hit && w.solids.solids[hit.solid].hp === undefined && hit.normal.y < 0.7) return false;
  return !!w.solids.ray({ x: a.pos.x + x * ahead, y: a.pos.y + 2.2, z: a.pos.z + z * ahead }, DOWN, 12 + styleOf(a).hover);
}
/** Nothing that can break slows it down. */
function trample(w: World, a: Actor): void {
  const r = a.radius + 0.4, { pos: p } = a;
  w.solids.query({ x: p.x - r, y: p.y + 0.3, z: p.z - r }, { x: p.x + r, y: p.y + 6, z: p.z + r }, near);
  for (const s of near) if (s.hp !== undefined) hurtSolid(w, s.id, Infinity, sub(s.c, p));
}
