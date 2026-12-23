// Turns one titan's or boss's `intent` into weight. Never asks who is driving.
import { guardDown } from '../core/guard';
import { moveCapsule } from '../collision/capsule';
import type { Solid, SolidHit } from '../collision/solids';
import { hurtSolid } from '../core/damage';
import { Find } from '../core/find';
import { stepWeapon, newWeapon } from '../core/firing';
import { aimOf } from '../core/holder';
import { Content } from '../core/registry';
import { stat } from '../core/stats';
import { tell } from '../core/triggers';
import { DT, ticks, TUNING } from '../core/tuning';
import type { Actor, BossDef, HitVolume, PartDef, TitanDef } from '../core/types';
import { copy, set, vec, yawOf } from '../core/vec';
import { Verbs } from '../core/verbs';
import { arms } from '../core/use';
import type { TitanId } from '../core/vocab';
import { eyeOf, out, type World } from '../core/world';
import { frameOf, POWER, type Frame } from './frames';
import { apart, crush, ram, shakeOff, stomp, walk } from './feet';

const GRAVITY = 30, AIR = 6, TERMINAL = 45;
const DASH_TICKS = 14, DASH_LOCK = ticks(0.35), BOSS_DASH_REST = 4;
export const STOMP_WINDUP = 10;
const STOMP_REST = 60, SLAM_SPEED = 34;
/** It can walk off a roof and shrug, but stops where there is nothing below it for this far. */
const LEDGE = 40;
/** Moving faster than this, whatever the reason, runs things over. */
const RAM_SPEED = 15;
/** Damage per second a titan does to cover by leaning on it. */
const SHOULDER = 150;
/** Stagger starts to wear off this long after the last hit, at this share of the hull per second. */
const STAGGER_HOLD = ticks(3), STAGGER_FADE = 0.06, FLINCH = ticks(0.45);
/** Further round than this and the legs walk backwards instead of turning. */
const TWIST = 1.8;
const DOWN = vec(0, -1, 0);
const beside: Solid[] = [];

export const wrap = (a: number): number => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
const clamp = (n: number, m: number): number => (n > m ? m : n < -m ? -m : n);

const defOf = (t: Actor): TitanDef | BossDef => (t.boss ? Content.bosses.get(t.def) : Content.titans.get(t.def));
function topSpeed(t: Actor, def: TitanDef | BossDef): number {
  return def.speed * (t.boss ? ((def as BossDef).phases[t.boss.phase]?.speed ?? 1) : 1);
}
function setAct(w: World, t: Actor, id: string, length: number): void {
  t.act = { id, at: w.tick, ticks: length };
}
/** It is on one knee, frozen solid, or otherwise unable to do anything. */
export const helpless = (w: World, t: Actor): boolean => w.tick < t.kneelUntil || t.status.has('frozen');

/** First tick alive: face the way it was placed, with a full magazine. */
export function wake(t: Actor): void {
  const r = t.titan;
  if (r.awake) return;
  r.awake = true;
  r.legYaw = r.torsoYaw = t.yaw;
  r.weapon.ammo = defOf(t).weapon.mag ?? 0;
  t.step = Math.max(t.step, frameOf(t).step);
  set(r.safe, t.pos);
}

export function stepBody(w: World, t: Actor): void {
  const r = t.titan, f = frameOf(t), def = defOf(t);
  wake(t);
  const still = helpless(w, t), winding = t.ultAt !== null;
  stepStagger(w, t);
  if (still) dropEverything(w, t);
  // A titan nobody is in keeps still until it blows.
  if (!still && (t.holder.isPlayer || t.team === 'enemy')) turnTorso(t, f);
  t.yaw = r.torsoYaw;
  t.pitch = t.intent.pitch;

  // The Colossus walks by itself, in boss/colossus.ts.
  if (!t.tow && !t.boss?.fortress) {
    if (!still && !winding) { startDash(w, t, f, def); startStomp(w, t); usePower(w, t, def); }
    move(w, t, f, topSpeed(t, def), still);
  }
  if (r.stompAt !== null && w.tick >= r.stompAt) {
    if (t.grounded) { r.stompAt = null; stomp(w, t); }
    else { r.slam = true; t.vel.y = Math.min(t.vel.y, -SLAM_SPEED); }
  }
  holdShield(w, t, def, still);
  fire(w, t, def, !still && !winding && w.tick >= r.flinchUntil);
}

/** Dead, and still here: a boss's wreck comes to rest. */
export function settleWreck(w: World, t: Actor): void {
  if (t.boss.wreck || t.boss.fortress || (t.grounded && !t.vel.x && !t.vel.z)) return;
  const drag = t.grounded ? 0.85 : 1;
  t.vel.x = Math.abs(t.vel.x) < 0.05 ? 0 : t.vel.x * drag; t.vel.z = Math.abs(t.vel.z) < 0.05 ? 0 : t.vel.z * drag;
  t.vel.y = Math.max(-TERMINAL, t.vel.y - GRAVITY * DT);
  moveCapsule(w.solids, t);
}

// ---------- being hurt ----------

function stepStagger(w: World, t: Actor): void {
  const r = t.titan, half = t.maxHp * 0.25;
  if (t.stagger > r.staggerSeen) {
    r.staggeredAt = w.tick;
    // Half way to its knees: the shot it was lining up goes with it.
    if (r.staggerSeen < half && t.stagger >= half) {
      r.flinchUntil = w.tick + FLINCH;
      r.weapon.charge = 0;
      setAct(w, t, 'flinch', FLINCH);
    }
  } else if (t.stagger > 0 && w.tick - r.staggeredAt > STAGGER_HOLD) t.stagger = Math.max(0, t.stagger - t.maxHp * STAGGER_FADE * DT);
  r.staggerSeen = t.stagger;
}

/** Lower the weapons without letting go of the trigger: that would fire a charged one. */
export function uncharge(t: Actor): void {
  t.titan.weapon.charge = 0;
  for (const a of t.titan.arms) a.charge = 0;
}
/** Whatever its driver was in the middle of is off: a raised foot, a dash, a charged shot. */
export function callOff(t: Actor): void {
  const r = t.titan;
  r.stompAt = null; r.slam = false; r.dashUntil = 0; r.flinchUntil = 0;
  uncharge(t);
}

function dropEverything(w: World, t: Actor): void {
  callOff(t);
  // Fresh from its pod it is on one knee too, but not stunned: nobody may hack it yet.
  const landing = t.act.id === 'drop' && w.tick < t.act.at + t.act.ticks;
  if (w.tick < t.kneelUntil && t.act.id !== 'kneel' && !landing) setAct(w, t, 'kneel', t.kneelUntil - w.tick);
}

// ---------- turning ----------

function turnTorso(t: Actor, f: Frame): void {
  const r = t.titan;
  r.torsoYaw += clamp(wrap(t.intent.yaw - r.torsoYaw) * Math.min(1, 14 * DT), f.torso * DT);
}

/** Returns true while walking backwards. */
function turnLegs(w: World, t: Actor, f: Frame, x: number, z: number, moving: boolean): boolean {
  const r = t.titan;
  let want = r.torsoYaw, back = false, rate = f.legs;
  if (moving && !f.quad) {
    want = yawOf({ x, y: 0, z });
    if (Math.abs(wrap(want - r.torsoYaw)) > TWIST) { want += Math.PI; back = true; }
  } else if (!moving) {
    // Standing: only shuffle round once the hips are wound up.
    const twist = Math.abs(wrap(r.torsoYaw - r.legYaw));
    if (twist > 0.9) r.shuffling = true; else if (twist < 0.12) r.shuffling = false;
    if (!r.shuffling) return false;
    rate *= 0.55;
  }
  const turned = clamp(wrap(want - r.legYaw), rate * DT);
  r.legYaw += turned;
  if (!moving) walk(w, t, Math.abs(turned) * f.spread * 1.4);
  return back;
}

// ---------- moving ----------

function startDash(w: World, t: Actor, f: Frame, def: TitanDef | BossDef): void {
  const r = t.titan, i = t.intent;
  if (r.dashes && w.tick >= r.dashReadyAt) r.dashes = 0;
  if (!i.dash || r.braced || r.stompAt !== null || r.dashes >= stat(t.holder, 'dash.charges') || w.tick < r.dashUntil + (r.dashes ? DASH_LOCK - DASH_TICKS : 0)) return;
  if (stat(t.holder, 'move.speed') <= 0) return;
  const l = Math.hypot(i.moveX, i.moveZ);
  if (l > 0.1) { r.dashDir.x = i.moveX / l; r.dashDir.z = i.moveZ / l; }
  else { r.dashDir.x = -Math.sin(r.torsoYaw); r.dashDir.z = -Math.cos(r.torsoYaw); }
  r.dashes++;
  r.dashUntil = w.tick + DASH_TICKS;
  r.dashReadyAt = w.tick + ticks('dashCooldown' in def ? def.dashCooldown : BOSS_DASH_REST);
  r.dashFrom = copy(t.pos);
  r.passed.length = 0;
  shakeOff(w, t, 0);
  setAct(w, t, 'dash', DASH_TICKS);
  out(w, { t: 'move', who: t.id, what: 'dash', speed: f.dash });
}

function endDash(w: World, t: Actor, top: number): void {
  const r = t.titan, l = Math.hypot(t.vel.x, t.vel.z), keep = l > top ? top / l : 1;
  r.dashUntil = 0;
  t.vel.x *= keep; t.vel.z *= keep;
  tell(w, t.holder, 'dash', { from: r.dashFrom, to: copy(t.pos), passed: [...r.passed] });
}

function startStomp(w: World, t: Actor): void {
  const r = t.titan;
  if (!t.intent.stomp || r.braced || r.stompAt !== null || w.tick < r.stompReadyAt || w.tick < r.dashUntil) return;
  r.stompAt = w.tick + STOMP_WINDUP;
  r.stompReadyAt = w.tick + STOMP_WINDUP + STOMP_REST;
  // An enemy raises its foot as a warning first; that is already the stomp.
  if (t.act.id !== 'stomp' || w.tick > t.act.at + t.act.ticks) setAct(w, t, 'stomp', STOMP_WINDUP);
}

function move(w: World, t: Actor, f: Frame, top: number, still: boolean): void {
  const r = t.titan, i = t.intent, dashing = r.dashUntil > 0, planted = still || r.braced || r.stompAt !== null || t.ultAt !== null;
  const wants = planted ? 0 : Math.min(1, Math.hypot(i.moveX, i.moveZ)), moving = wants > 0.05;
  const back = still ? false : turnLegs(w, t, f, i.moveX, i.moveZ, moving);
  let dx = 0, dz = 0;
  if (dashing) {
    ({ x: dx, z: dz } = r.dashDir);
    t.vel.x = dx * f.dash; t.vel.z = dz * f.dash;
  } else {
    const l = Math.hypot(i.moveX, i.moveZ) || 1;
    if (moving) { dx = i.moveX / l; dz = i.moveZ / l; }
    // It surges with each footfall and hangs a little between them.
    const surge = 0.9 + 0.1 * Math.abs(Math.sin((r.stride / f.stride) * Math.PI));
    const speed = top * stat(t.holder, 'move.speed') * wants * surge * (back ? 0.75 : 1);
    push(t, f, dx * speed, dz * speed, moving);
  }
  t.vel.y = Math.max(-TERMINAL, t.vel.y - GRAVITY * w.gravity * DT);
  shoveApart(w, t);
  if (t.grounded) guardLedge(w, t);

  const fast = dashing || Math.hypot(t.vel.x, t.vel.z) > RAM_SPEED;
  if (!fast) r.passed.length = 0;
  const { x, z } = t.pos, fall = -t.vel.y, was = t.grounded;
  moveCapsule(w.solids, t);
  if (fast) ram(w, t);
  if (t.wall) {
    lean(w, t, dx, dz, fast);
    if (moving && Math.hypot(t.pos.x - x, t.pos.z - z) < DT) wedged(w, t);
  }
  if (t.grounded) {
    if (!was) land(w, t, f, fall);
    walk(w, t, Math.hypot(t.pos.x - x, t.pos.z - z));
    if (w.tick % 16 === 0) set(r.safe, t.pos);
  } else if (t.pos.y < r.safe.y - 30) {
    // Nothing should get here, but a titan lost below the world would leave a fight that cannot end.
    set(t.pos, r.safe); set(t.prev, r.safe); set(t.vel, vec());
  }
  if (dashing && w.tick >= r.dashUntil) endDash(w, t, top);
}

/** Accelerate towards a velocity. Legs that point the wrong way push badly, so turning round takes time. */
function push(t: Actor, f: Frame, x: number, z: number, moving: boolean): void {
  if (!t.grounded && !moving) return;
  const ex = x - t.vel.x, ez = z - t.vel.z, need = Math.hypot(ex, ez);
  if (need < 1e-6) return;
  const slowing = t.vel.x * ex + t.vel.z * ez < 0, side = moving && !f.quad ? Math.abs(Math.sin(wrap(yawOf({ x, y: 0, z }) - t.titan.legYaw))) : 0;
  const power = t.grounded ? (slowing ? f.brake : f.accel * (1 - 0.6 * side)) : AIR, k = Math.min(1, (power * DT) / need);
  t.vel.x += ex * k; t.vel.z += ez * k;
}

/** Titans do not walk through each other. The lighter one gives way. */
function shoveApart(w: World, t: Actor): void {
  for (const o of w.actors) {
    if (o === t || !o.titan || !o.alive) continue;
    const inside = -apart(t, o);
    if (inside <= -0.3 || Math.abs(o.pos.y - t.pos.y) > Math.max(o.height, t.height)) continue;
    let x = t.pos.x - o.pos.x, z = t.pos.z - o.pos.z;
    const l = Math.hypot(x, z);
    if (l < 0.01) { x = t.id < o.id ? 1 : -1; z = 0; } else { x /= l; z /= l; }
    const share = o.mass / (o.mass + t.mass), into = t.vel.x * x + t.vel.z * z, away = Math.min(8, Math.max(0, inside) * 10) * share;
    if (into >= away) continue;
    t.vel.x += x * (away - into); t.vel.z += z * (away - into);
  }
}

/** Is there anything to stand on, a stride further on? */
function footing(w: World, t: Actor, x: number, z: number): boolean {
  const l = Math.hypot(x, z);
  if (l < 0.01) return true;
  const reach = t.radius * 0.5 + l * DT;
  const from = { x: t.pos.x + (x / l) * reach, y: t.pos.y + t.step, z: t.pos.z + (z / l) * reach };
  const hit: SolidHit | null = w.solids.ray(from, DOWN, t.step + LEDGE);
  return !!hit || !w.solids.ray({ x: t.pos.x, y: from.y, z: t.pos.z }, DOWN, t.step + LEDGE);
}
/** Slides along an edge instead of walking off it. */
function guardLedge(w: World, t: Actor): void {
  if (footing(w, t, t.vel.x, t.vel.z)) return;
  if (footing(w, t, t.vel.x, 0)) t.vel.z = 0;
  else if (footing(w, t, 0, t.vel.z)) t.vel.x = 0;
  else t.vel.x = t.vel.z = 0;
}

/** Leaning on cover breaks it; hitting it at a run breaks it at once. */
function lean(w: World, t: Actor, x: number, z: number, fast: boolean): void {
  const { normal, solid } = t.wall;
  if (x * normal.x + z * normal.z > -0.3) return;
  hurtSolid(w, solid, fast ? Infinity : SHOULDER * DT, vec(x * 6, 1, z * 6));
}

/** Getting nowhere with cover on one side and something solid on the other: shoulder the cover out of the way. */
function wedged(w: World, t: Actor): void {
  const r = t.radius + 0.1;
  for (const s of w.solids.query({ x: t.pos.x - r, y: t.pos.y + t.step, z: t.pos.z - r }, { x: t.pos.x + r, y: t.pos.y + t.height, z: t.pos.z + r }, beside)) {
    if (s.hp !== undefined) hurtSolid(w, s.id, SHOULDER * DT);
  }
}

function land(w: World, t: Actor, f: Frame, speed: number): void {
  if (speed < 3) return;
  out(w, { t: 'move', who: t.id, what: 'land', speed });
  tell(w, t.holder, 'land', { at: copy(t.pos), speed });
  if (speed > 12) crush(w, t, t.pos, t.radius + f.foot * 0.5);
}

// ---------- weapons ----------

/** The body without its shield, per titan type. */
const bare = new Map<string, readonly HitVolume[]>();
/** A shield comes down while its titan kneels or is frozen, for a moment when enough shots have knocked it aside, and when an enemy vents or has someone on its hatch. */
function holdShield(w: World, t: Actor, def: TitanDef | BossDef, still: boolean): void {
  if (t.boss) return;
  if (!bare.has(t.def)) bare.set(t.def, def.volumes.filter((v) => v.part !== 'shield'));
  const open = bare.get(t.def), mind = t.holder.isPlayer ? null : t.titan.mind;
  if (open.length === def.volumes.length) return;
  // A charge carries it the whole way, whatever comes after.
  t.volumes = still || guardDown(w, t) || (!t.tow && (mind?.phase === 'vent' || mind?.phase === 'ridden')) ? open : def.volumes;
}

function usePower(w: World, t: Actor, def: TitanDef | BossDef): void {
  const r = t.titan;
  if (!t.intent.power || !('power' in def) || r.braced || w.tick < r.powerReadyAt) return;
  r.powerReadyAt = w.tick + ticks(def.power.cooldown * stat(t.holder, 'titan.recharge'));
  // A power that moves differently says so itself, in `use`.
  setAct(w, t, POWER[t.def as TitanId].act, ticks(0.8));
  const source = `${def.id}.power`, muzzle = eyeOf(t), aim = aimOf(t), { damage, proc } = def.weapon;
  out(w, { t: 'fired', weapon: source, at: muzzle, aim, lastInMag: false, by: t.id, source: null, element: null });
  def.power.use({
    do: new Verbs(w, t.holder, { cause: null, action: 'titan', element: null, source, wreck: damage }), find: new Find(w, t.holder),
    body: t, muzzle, aim, charge: 1, damage, proc,
  });
}

function fire(w: World, t: Actor, def: TitanDef | BossDef, able: boolean): void {
  const r = t.titan, s = r.weapon, rapid = r.noHeat > 0;
  if (rapid) {
    r.noHeat--;
    s.heat = 0;
    if (!def.weapon.mag) s.reloadUntil = 0;
  }
  if (!able) s.charge = 0;
  // An enemy only keeps firing for longer: twice the bullets would be too much for someone on foot.
  stepWeapon(w, t, s, def.weapon, able && t.intent.fire, { faster: rapid && t.holder.isPlayer ? TUNING.rapidFire : 1 });
  if (!t.holder.owned.length && !t.fitted.length) { r.arms.length = 0; return; }
  const list = arms(t);
  for (let n = 0; n < list.length; n++) {
    const up = list[n], weapon = (up.def as PartDef).weapon;
    if (r.arms[n]?.id !== up.def.id) r.arms[n] = r.arms.find((a) => a.id === up.def.id) ?? newWeapon(up.def.id, weapon.mag);
    if (!able) r.arms[n].charge = 0;
    stepWeapon(w, t, r.arms[n], weapon, able && !!(t.intent.arms & (1 << n)), { arm: up });
  }
  r.arms.length = list.length;
}
