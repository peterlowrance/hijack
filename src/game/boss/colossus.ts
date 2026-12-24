// The Colossus: a fortress on four legs, and the last fight of a run.
//
//   march   Shoot or stomp its knees while it walks over you. Two broken legs bring it down.
//   down    On its belly for a while. Climb the ramps to the deck and destroy the two open batteries.
//   rise    It shakes you off and walks on, on what is left. Do it again.
//   heart   All four batteries gone: it never gets up. The reactor is open and every gun fires.
//   ruin    Killed. It comes apart piece by piece (boss/ruin.ts), and what is left is there to climb.
//
// It moves itself. Setting `tow` on itself each tick is how it tells the titan
// module to leave its body alone; that module still fires its weapons.
import { hurtSolid, strike } from '../core/damage';
import { foes } from '../core/holder';
import { Content } from '../core/registry';
import { DT, ticks } from '../core/tuning';
import type { Actor, HitVolume } from '../core/types';
import { add, copy, sub, turn, vec, yawOf, type Vec } from '../core/vec';
import { Verbs } from '../core/verbs';
import { out, type World } from '../core/world';
import type { Solid, SolidDef } from '../collision/solids';
import { teleport } from '../collision/capsule';
import { addTrooper } from '../director/arrivals';
import { slowDown } from '../player/mode';
import { idle, interrupt, setAct, stepAttacks, warn, wrap } from './brain';
import type { Arrival, Fortress, WeakPoint } from './rig';
import { PIVOT, RUIN, RUIN_SLOW, SUNK, TOPPLED } from './ruin';
import { DECK, DROP, styleOf } from './style';
import { dress, isUp, mend, stepWeak, worldOf } from './weak';

/** Body space, metres: half the width and length of the hull. */
const HULL = { x: 6, z: 11 };
/** Everything it covers lying down, legs aside: the towers on its flanks, the bow and the stern. */
const LYING = { x: 8.9, bow: -14.9, stern: 16.9 };
const FEET = [vec(8.5, 0, -8), vec(-8.5, 0, 8), vec(-8.5, 0, -8), vec(8.5, 0, 8)];

export const COLOSSUS = {
  /** Metres per second by how many legs still work. */
  speed: [0, 1.2, 1.8, 2.3, 2.8], turn: 0.28,
  /** Seconds between two feet, how long one is in the air, how wide and hard it lands. */
  step: 1, stepLame: 1.5, lift: 0.95, foot: 5, footDamage: 32, footTitan: 90,
  fall: 1.8, crash: 13, crashDamage: 40,
  down: 27, rise: 2.2,
  /** Shares of its whole hull. */
  leg: 0.05, battery: 0.058,
  ventGap: 3, vent: 2.6, ventDamage: 14,
  ringGap: 6, ringSpeed: 17, ringReach: 62, ringDamage: 28,
} as const;
/** What is left of the health bar with 0 to 4 batteries. */
const LEFT = [0.35, 0.5, 0.66, 0.83, 1];
/** Jumping this high clears a foot or a shockwave. */
const JUMPED = 0.9;
const DOWN = vec(0, -1, 0);
const near: Solid[] = [];

export function startFortress(w: World, a: Actor, guns: WeakPoint[]): void {
  const { size } = w.arena ?? { size: vec(90, 40, 90) }, reach = Math.min(20, Math.max(8, Math.min(size.x, size.z) * 0.15));
  const home = w.arena ? vec(0, a.boss.arrival?.home.y ?? a.pos.y, 0) : copy(a.pos), out_ = sub(a.pos, home);
  const spots = (part: HitVolume['part']): HitVolume[] => Content.bosses.get(a.def).volumes.filter((v) => v.weak && v.part === part);
  const point = (kind: WeakPoint['kind'], at: HitVolume[], share: number): WeakPoint =>
    ({ kind, part: null, slot: kind === 'leg' ? 'legs' : 'core', at, hp: a.maxHp * share, maxHp: a.maxHp * share, brokenUntil: 0, code: null, open: kind === 'leg' });
  const cores = spots('core');
  a.boss.weak = [
    ...spots('legs').map((v) => point('leg', [v], COLOSSUS.leg)),
    ...cores.slice(0, 4).map((v) => point('battery', [v], COLOSSUS.battery)),
    point('heart', cores.slice(4), Infinity),
    ...guns,
  ];
  a.boss.fortress = {
    stage: 'march', since: w.tick, until: Infinity, yaw: a.yaw,
    feet: FEET.map((f) => { const at = worldOf(a, f); return { at, from: copy(at), to: copy(at), lifts: 0, lands: 0, dead: false }; }),
    nextFoot: 0, nextStepAt: a.boss.arrival ? w.tick : a.boss.move.until, home, reach, round: Math.atan2(out_.z, out_.x),
    hull: [], ventAt: 0, vent: 0, ringAt: 0, rings: [],
  };
}

const batteries = (a: Actor): number => a.boss.weak.reduce((n, p) => n + (p.kind === 'battery' && !p.brokenUntil ? 1 : 0), 0);
/** With this many legs left, or fewer, it comes down. */
const lame = (a: Actor): number => (batteries(a) > 2 ? 2 : 0);
const legs = (a: Actor): number => a.boss.weak.reduce((n, p) => n + (p.kind === 'leg' && !p.brokenUntil ? 1 : 0), 0);
const verbs = (w: World, a: Actor, source: string): Verbs => new Verbs(w, a.holder, { cause: null, action: 'stomp', element: null, source });

export function stepColossus(w: World, a: Actor): void {
  const rig = a.boss, f = rig.fortress;
  holdStill(w, a, f);
  idle(a);
  const left = batteries(a), broke = stepWeak(w, a);
  if (broke.length) shaken(w, a, f, broke, left);
  // While batteries feed its hull, only destroying them takes the bar past the next mark.
  const now = batteries(a);
  if (now) a.hp = Math.max(a.hp, a.maxHp * (LEFT[now - 1] + 0.015));
  // Whatever broke the last one does not count twice: the heart always opens at its mark.
  else if (left && a.alive) a.hp = Math.max(a.hp, a.maxHp * LEFT[0]);
  if (a.status.has('frozen')) { f.until++; f.nextStepAt++; rig.move.until++; return; }

  if (f.stage === 'march') march(w, a, f);
  else if (f.stage === 'fall') { if (w.tick >= f.until) crash(w, a, f); }
  else if (f.stage === 'down') lieDown(w, a, f);
  else if (f.stage === 'rise') { if (w.tick >= f.until) standUp(w, a, f); }
  else heart(w, a, f);
}

function holdStill(w: World, a: Actor, f: Fortress): void {
  a.vel = vec();
  a.grounded = true;
  a.yaw = a.titan.torsoYaw = a.titan.legYaw = f.yaw;
  a.tow = { to: copy(a.pos), speed: 0, stopAt: Infinity, until: w.tick + 1 };
}
function enter(w: World, a: Actor, f: Fortress, stage: Fortress['stage'], seconds: number): void {
  f.stage = stage; f.since = w.tick; f.until = w.tick + ticks(seconds);
  setAct(w, a, stage, Math.min(seconds, 60));
}

/** Something broke, perhaps several things in one blast. */
function shaken(w: World, a: Actor, f: Fortress, broke: readonly WeakPoint[], left: number): void {
  const hit = (kind: WeakPoint['kind']): boolean => broke.some((p) => p.kind === kind);
  if (hit('leg')) {
    a.boss.weak.forEach((p, i) => { if (p.kind === 'leg') f.feet[i].dead = p.brokenUntil > 0; });
    if (f.stage === 'march') { if (legs(a) <= lame(a)) fall(w, a, f); else interrupt(w, a, 'stumble', 0.8); }
  } else if (hit('part') && a.ultAt === null) interrupt(w, a, 'flinch', 0.8);
  // A battery takes its share of the bar with it, whoever's bonuses are in force. The floor above catches what is too much.
  const mark = a.maxHp * LEFT[batteries(a)];
  if (left > batteries(a) && a.hp > mark) strike(w, w.player.holder, a, a.hp - mark, { proc: 0 });
}

// ---------- coming in ----------

/** Seconds a pair of feet is in the air on the way in, and between one pair and the other. */
const STRIDE = { air: 0.46, every: 0.52 };

/** Over the horizon, through the wall and on until it towers over the player. It walks round nobody, but its feet hurt nobody yet. */
export function strideIn(w: World, a: Actor, go: Arrival): void {
  const f = a.boss.fortress, now = w.tick, t = Math.min(1, (now - go.began) / Math.max(1, go.land - go.began));
  // Far away it covers the ground faster than anybody can tell, and slows down as it gets here.
  const at = (u: number): number => 1 - (1 - Math.min(1, u)) ** 1.7, k = at(t);
  f.yaw = yawOf(sub(go.to, go.from));
  holdStill(w, a, f);
  a.pos.x = go.from.x + (go.to.x - go.from.x) * k;
  a.pos.z = go.from.z + (go.to.z - go.from.z) * k;
  // Up from behind the horizon, on level ground well before the wall.
  a.pos.y = go.from.y + (go.to.y - go.from.y) * Math.min(1, k * 4);
  for (const foot of f.feet) if (foot.lands && now >= foot.lands) {
    foot.lands = 0;
    foot.at = copy(foot.to);
    out(w, { t: 'footstep', who: a.id, at: copy(foot.at), weight: 4 });
    flatten(w, foot.at, COLOSSUS.foot);
  }
  if (now % 6 === 0) flatten(w, a.pos, 5);
  if (now < f.nextStepAt || now >= go.land) return;
  f.nextStepAt = now + ticks(STRIDE.every);
  const pair = f.nextFoot;
  f.nextFoot = (pair + 2) % FEET.length;
  // Where the hull will be halfway through their stand.
  const later = at((now + ticks(STRIDE.air + STRIDE.every / 2) - go.began) / (go.land - go.began)), x = go.from.x + (go.to.x - go.from.x) * later - a.pos.x, z = go.from.z + (go.to.z - go.from.z) * later - a.pos.z;
  for (const n of [pair, pair + 1]) {
    const foot = f.feet[n], to = add(worldOf(a, FEET[n]), vec(x, 0, z));
    foot.from = copy(foot.at); foot.to = to;
    foot.lifts = now; foot.lands = now + ticks(STRIDE.air);
  }
}

// ---------- march ----------

function march(w: World, a: Actor, f: Fortress): void {
  const rig = a.boss, target = w.player.holder.body;
  if (w.tick < a.safeUntil) return;
  // Round and round its patch, never standing still long enough to camp under one knee.
  const speed = COLOSSUS.speed[legs(a)] * (a.ultAt === null ? 1 : 0.3);
  f.round += (speed / f.reach) * DT;
  const goal = vec(f.home.x + Math.cos(f.round + 0.25) * f.reach, 0, f.home.z + Math.sin(f.round + 0.25) * f.reach);
  const x = goal.x - a.pos.x, z = goal.z - a.pos.z, l = Math.hypot(x, z) || 1;
  const turnBy = wrap(yawOf(vec(x, 0, z)) - f.yaw), most = COLOSSUS.turn * DT;
  f.yaw += Math.min(most, Math.max(-most, turnBy));
  // It has fallen behind or been spun round: walk to the ring before going on along it.
  const astray = l > f.reach * 0.6;
  if (astray) f.round -= (speed / f.reach) * DT;
  a.pos.x += (x / l) * speed * DT; a.pos.z += (z / l) * speed * DT;
  a.vel = vec((x / l) * speed, 0, (z / l) * speed);
  walkFeet(w, a, f, turnBy, astray ? 0 : -speed / f.reach);
  if (target.alive) stepAttacks(w, a, Content.bosses.get(a.def), target);
  if (w.tick % 12 === 0) flatten(w, vec(a.pos.x, a.pos.y, a.pos.z), 3);
  noRiders(w, a, f);
}
/** You cannot stand on it while it walks: whoever drops onto the hull slides off the side. */
function noRiders(w: World, a: Actor, f: Fortress): void {
  const { pilot } = w.player, on = turn(sub(pilot.pos, a.pos), -f.yaw);
  if (pilot.seat || pilot.vel.y > 0 || Math.abs(on.x) > HULL.x || Math.abs(on.z) > HULL.z || on.y < DECK + 1 || on.y > DECK + DROP + 1) return;
  const off = turn(vec(on.x < 0 ? -12 : 12, 5, 0), f.yaw);
  pilot.vel = off; pilot.grounded = false;
}

/**
 * One foot at a time. Where it will land glows on the ground before it does. The hull still
 * has `turnBy` to turn, and its way bends by `bend` a second: a foot is planted where its corner will be
 * halfway through its stand, or it would trail ever further behind and drag the knee out of its volume.
 */
function walkFeet(w: World, a: Actor, f: Fortress, turnBy: number, bend: number): void {
  f.feet.forEach((foot, i) => {
    if (foot.dead) {
      // A broken leg drags along behind.
      const rest = worldOf(a, FEET[i]);
      foot.at = add(foot.at, sub(rest, foot.at), 0.06);
      foot.at.y = rest.y;
    } else if (foot.lands && w.tick >= foot.lands) {
      foot.lands = 0;
      foot.at = copy(foot.to);
      plant(w, a, foot.at);
    }
  });
  if (w.tick < f.nextStepAt) return;
  const n = f.nextFoot, foot = f.feet[n], living = legs(a);
  f.nextFoot = (n + 1) % FEET.length;
  if (foot.dead || foot.lands) return;
  f.nextStepAt = w.tick + ticks(living > 2 ? COLOSSUS.step : COLOSSUS.stepLame);
  const ahead = COLOSSUS.lift + COLOSSUS.step * 1.5, most = COLOSSUS.turn * ahead, yaw = f.yaw + Math.min(most, Math.max(-most, turnBy + bend * ahead));
  const to = add(add(a.pos, turn(FEET[n], yaw)), a.vel, ahead);
  const floor = w.solids.ray({ x: to.x, y: a.pos.y + 4, z: to.z }, DOWN, 6);
  to.y = floor ? a.pos.y + 4 - floor.dist : a.pos.y;
  foot.from = copy(foot.at); foot.to = to;
  foot.lifts = w.tick; foot.lands = w.tick + ticks(COLOSSUS.lift);
  warn(w, a, COLOSSUS.lift, copy(to), DOWN, COLOSSUS.foot);
}

function plant(w: World, a: Actor, at: Vec): void {
  out(w, { t: 'footstep', who: a.id, at: copy(at), weight: 4 });
  flatten(w, at, COLOSSUS.foot * 0.7);
  slam(w, a, at, COLOSSUS.foot, COLOSSUS.footDamage, COLOSSUS.footTitan, 'colossus.foot');
}
/** A blast along the ground: whoever is in the air is clear of it. */
function slam(w: World, a: Actor, at: Vec, radius: number, damage: number, titanDamage: number, source: string): void {
  const act = verbs(w, a, source), them = foes(w, a.holder, at, radius);
  act.burst(at, radius, damage, { push: 11, not: them.filter((t) => t.titan || t.pos.y - at.y > JUMPED) });
  for (const t of them) if (t.titan) act.hit(t, titanDamage, { proc: 0 });
}
function flatten(w: World, at: Vec, r: number): void {
  w.solids.query({ x: at.x - r, y: at.y + 0.2, z: at.z - r }, { x: at.x + r, y: at.y + 7, z: at.z + r }, near);
  for (const s of near) if (s.hp !== undefined) hurtSolid(w, s.id, Infinity, vec(0, -1, 0));
}

// ---------- down ----------

function fall(w: World, a: Actor, f: Fortress): void {
  interrupt(w, a, 'fall', COLOSSUS.fall);
  enter(w, a, f, 'fall', COLOSSUS.fall);
  for (const foot of f.feet) foot.lands = 0;
  // Folding up already: what is left of its legs is for next time.
  open(a, (p) => p.kind === 'part');
  warn(w, a, COLOSSUS.fall, copy(a.pos), DOWN, COLOSSUS.crash);
}

/** Between standing and lying, its guns and its eye move down with the hull. */
function pose(a: Actor, low: boolean): void {
  const by = low ? -DROP : DROP, shift = (v: HitVolume): HitVolume => ({ ...v, a: { ...v.a, y: v.a.y + by }, b: { ...v.b, y: v.b.y + by } });
  for (const p of a.boss.weak) if (p.kind === 'part') p.at = p.at.map(shift);
  a.eye += by;
  // Low enough to stand on, and no wider than the boxes.
  Object.assign(a, low ? { radius: HULL.x - 0.1, height: DECK - 0.1 } : { radius: styleOf(a).shape.radius, height: styleOf(a).shape.height });
  // Lying down, the boxes of the hull are its armour. Standing, these plates are.
  a.boss.armour = low ? [] : Content.bosses.get(a.def).volumes.filter((v) => !v.weak);
}
function open(a: Actor, which: (p: WeakPoint) => boolean): void {
  for (const p of a.boss.weak) p.open = which(p);
  dress(a);
}

function crash(w: World, a: Actor, f: Fortress): void {
  slam(w, a, a.pos, COLOSSUS.crash, COLOSSUS.crashDamage, COLOSSUS.crashDamage * 4, 'colossus.crash');
  out(w, { t: 'stomp', who: a.id, at: copy(a.pos), radius: COLOSSUS.crash });
  layHull(w, a, f);
  pose(a, true);
  const next = a.boss.weak.filter((p) => p.kind === 'battery' && !p.brokenUntil).slice(0, 2);
  open(a, (p) => next.includes(p));
  enter(w, a, f, 'down', COLOSSUS.down);
  f.ventAt = w.tick + ticks(4);
  crew(w, a, a.boss.phase > 0 ? ['grunt', 'shield', 'grunt', 'rocket'] : ['grunt', 'grunt', 'grunt']);
}

/** Its own soldiers come up on deck to guard the batteries. */
function crew(w: World, a: Actor, who: readonly string[]): void {
  who.forEach((id, i) => {
    const def = Content.enemies.all.find((e) => e.id === id);
    if (def) addTrooper(w, { def: def.id, at: worldOf(a, vec(i % 2 ? 3.6 : -3.6, DECK + 0.05, i < 2 ? 2 : -2)) });
  });
}

function lieDown(w: World, a: Actor, f: Fortress): void {
  vents(w, a, f);
  if (!batteries(a)) { openHeart(w, a, f); return; }
  const beaten = !a.boss.weak.some((p) => p.kind === 'battery' && isUp(p));
  if (beaten && f.until > w.tick + ticks(1.5)) f.until = w.tick + ticks(1.5);
  if (w.tick < f.until) return;
  open(a, () => false);
  // Two legs to break next time. Not beaten in time, you only have to break one again.
  a.boss.weak.forEach((p, i) => {
    if (p.kind !== 'leg' || !p.brokenUntil || legs(a) >= lame(a) + (beaten ? 2 : 1)) return;
    mend(w, a, p, p.maxHp * 0.7);
    f.feet[i].dead = false;
  });
  enter(w, a, f, 'rise', COLOSSUS.rise);
  warn(w, a, COLOSSUS.rise, worldOf(a, vec(0, DECK)), DOWN, HULL.z);
}

/** Hot steam from the deck, always from the vent nearest to you. */
function vents(w: World, a: Actor, f: Fortress): void {
  if (w.tick < f.ventAt) return;
  f.ventAt = w.tick + ticks(COLOSSUS.ventGap);
  const { body } = w.player.holder, on = turn(sub(body.pos, a.pos), -a.boss.fortress.yaw);
  if (Math.abs(on.x) > HULL.x || Math.abs(on.z) > HULL.z || on.y < DECK - 1) return;
  let best = 0;
  VENTS.forEach((v, i) => { if (Math.hypot(v.x - on.x, v.z - on.z) < Math.hypot(VENTS[best].x - on.x, VENTS[best].z - on.z)) best = i; });
  f.vent = best;
  const at = worldOf(a, VENTS[best]), act = verbs(w, a, 'colossus.vent');
  warn(w, a, 0.9, copy(at), DOWN, COLOSSUS.vent);
  act.after(0.9, () => act.burst(at, COLOSSUS.vent, COLOSSUS.ventDamage, { push: 5 }));
}
/** High enough over the roof of the keep to see the ground on every side of the hull, metres. */
const LOOKOUT = 29;
const VENTS = [vec(-3.6, DECK, -6), vec(3.6, DECK, -6), vec(-3.8, DECK, 0), vec(3.8, DECK, 0), vec(-3.6, DECK, 6), vec(3.6, DECK, 6), vec(0, DECK, -8.5), vec(0, DECK, 8.5)];

function clearHull(w: World, f: Fortress): void {
  for (const id of f.hull) w.solids.remove(id);
  f.hull = [];
}
/** Whoever is on it goes off to the nearer side, high enough to pick where they come down. */
function shakeOff(w: World, a: Actor, f: Fortress): void {
  for (const t of w.actors) {
    const on = turn(sub(t.pos, a.pos), -f.yaw);
    if (t === a || !t.alive || t.seat || Math.abs(on.x) > LYING.x + 1 || on.z < LYING.bow - 1 || on.z > LYING.stern + 1 || on.y < 2) continue;
    t.vel = turn(vec(on.x < 0 ? -11 : 11, 14, 0), f.yaw); t.grounded = false;
  }
}

function standUp(w: World, a: Actor, f: Fortress): void {
  clearHull(w, f);
  shakeOff(w, a, f);
  pose(a, false);
  a.boss.phase = Math.min(a.boss.phase + 1, 1);
  open(a, (p) => p.kind === 'leg' || p.kind === 'part');
  f.feet.forEach((foot, i) => { foot.at = worldOf(a, FEET[i]); foot.lands = 0; });
  f.nextStepAt = w.tick + ticks(1.5);
  enter(w, a, f, 'march', 9999);
  interrupt(w, a, 'roar', 1.2);
}

// ---------- the boxes you climb ----------

const box = (x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, pitch = 0): SolidDef => ({ c: vec(x, y + h / 2, z), h: vec(w / 2, h / 2, d / 2), yaw, pitch, tag: 'wall' });
/** Which way the two folded legs face, away from the hull. */
const SPLAY = Math.atan2(0.9, -0.43);

/**
 * What it is made of while it lies there, in body space with the bow at -z: the block with its deck, two ramps
 * made of its own fallen legs, and the city on top. The model in render/models/bosses/colossus is drawn to these.
 * This much of it outlasts its death.
 */
const BODY: readonly SolidDef[] = [
  box(0, 0, 0, HULL.x * 2, DECK, HULL.z * 2),
  ...([[1, 5], [-1, -5]] as const).map(([side, z]): SolidDef =>
    ({ c: vec(side * (HULL.x + 6.5), DECK / 2 - 1.1, z), h: vec(2.4, 1.25, 7.9), yaw: (side * Math.PI) / 2, pitch: Math.atan2(DECK, 14), tag: 'wall' })),
  // Rails that stop shots from below, with a gap where each ramp arrives.
  ...([[1, 5], [-1, -5]] as const).flatMap(([side, z]): SolidDef[] => {
    const x = side * (HULL.x - 0.25), low = [-HULL.z, z - 2.6], high = [z + 2.6, HULL.z];
    return [low, high].map(([from, to]) => ({ c: vec(x, DECK + 1.2, (from + to) / 2), h: vec(0.25, 1.2, (to - from) / 2), tag: 'wall' }));
  }),
  ...[1, -1].map((end): SolidDef => ({ c: vec(0, DECK + 1.2, end * (HULL.z - 0.25)), h: vec(HULL.x - 0.5, 1.2, 0.25), tag: 'wall' })),
  // The bridge to hide behind.
  box(0, DECK, 0, 3.8, 3, 4.8),
  // Bow: a bastion either side of the reactor, each with a gun on top.
  ...[1, -1].flatMap((x) => [box(x * 4.95, 0, -12.5, 3.1, 7.55, 3.3), box(x * 4.8, 0, -14.1, 1.9, 2.4, 1.6), box(x * 4.9, 7.5, -12, 2.3, 1.7, 2.3)]),
  // Stern: a block of its own.
  box(0, 0, 13.2, 11.6, 9.65, 4.4), box(-0.6, 9.5, 13.5, 7.5, 3.3, 3.4), box(-1.7, 12.7, 13.6, 4.2, 2.75, 2.8), box(-2.4, 15.4, 13.6, 2.1, 1.85, 1.7),
  box(-2.6, 1.6, 16, 4.7, 3.2, 1.7), box(-6.4, 2.9, 13.4, 1.8, 5.35, 2.8), box(6.4, 4.5, 13.2, 1.8, 3.75, 3),
  // On each flank a balcony with a gun.
  ...[1, -1].map((x) => box(x * 7.2, 3.2, x * -5, 2.9, 0.4, 3.4)),
  // The two legs that are no ramp, folded: foot, shin, the slab up past the knee, and the thigh back to the hull.
  ...[0, Math.PI].flatMap((by) => [
    box(11.5, 0, -10.4, 3.4, 1.2, 3.4, SPLAY), box(10.8, 0, -10.7, 3.3, 7, 2.6, SPLAY, -0.2), box(9.8, 4.8, -11.4, 3.6, 4.4, 3, SPLAY), box(10.6, 9, -12.3, 3.6, 3.2, 2.4, SPLAY),
    box(7.5, 4.7, -9.85, 2.6, 3.2, 6.2, Math.atan2(3.69, -2.89), -0.71),
  ].map((b): SolidDef => ({ ...b, c: turn(b.c, by), yaw: b.yaw + by }))),
];
/** The feet of the funnels. */
const FUNNELS: readonly SolidDef[] = [box(4.2, 9.5, 13.3, 2.5, 2.6, 2.5), box(1.7, 12.7, 13.9, 2.1, 2.6, 2.1), box(-4.7, 9.5, 12.95, 1.8, 6.9, 2.1)];
/** On each flank a tower beside the ramp, `sunk` metres into the sand. */
const towers = (sunk: number): SolidDef[] => [
  ...[1, -1].flatMap((x) => [box(x * 7.4, 0, 0, 2.9, 9.25 - sunk, 4.6), box(x * 8.3, 9.2 - sunk, -1.4, 1.3, 1.8, 1.4)]),
  box(7.3, 9.2 - sunk, 0.4, 2.3, 2.5, 3.1), box(-7.3, 9.2 - sunk, 0.4, 2.3, 4.2, 3.1), box(-7.2, 13.3 - sunk, 0.7, 1.6, 2.75, 2),
];
/** The keep that overhangs the bridge, floor by floor. */
const KEEP: readonly SolidDef[] = [
  box(0, 13.45, 0, 6.2, 3, 7.8), box(0, 16.4, 0.9, 5.6, 2.95, 5.4), box(-0.2, 19.3, 1.3, 3.8, 2.7, 3.8), box(-0.1, 22, 1.5, 2, 2.4, 2.2), box(0, 16.4, -2.7, 3.8, 2.3, 3),
];
/** Its four posts around the reactor's top. */
const POSTS: readonly SolidDef[] = [1, -1].flatMap((x) => [1, -1].map((z) => box(x * 2.1, 9.9, z * 2.55, 0.9, 3.6, 0.9)));
/** The keep's lowest floor while its shutters are down. They open with the reactor. */
const SHUTTERS = box(0, 9.95, 0, 4.8, 3.5, 5.9);
const ALIVE: readonly SolidDef[] = [...BODY, ...FUNNELS, ...towers(0), ...KEEP, ...POSTS, SHUTTERS];
/** What still stands while the keep is on its way down, and the keep once it lies over the bow. */
const STUMP: readonly SolidDef[] = [...BODY, ...towers(SUNK)];
const FALLEN: readonly SolidDef[] = KEEP.map((b) => {
  const c = Math.cos(TOPPLED), s = Math.sin(TOPPLED), y = b.c.y - PIVOT;
  return { ...b, c: vec(b.c.x, PIVOT + y * c + b.c.z * s, b.c.z * c - y * s), pitch: -TOPPLED };
});

const lay = (w: World, a: Actor, f: Fortress, boxes: readonly SolidDef[]): number[] =>
  w.solids.add(boxes.map((b) => ({ ...b, c: worldOf(a, b.c), yaw: f.yaw + (b.yaw ?? 0) })));

function layHull(w: World, a: Actor, f: Fortress): void {
  for (const t of w.actors) {
    if (t === a || !t.alive || t.seat) continue;
    const on = turn(sub(t.pos, a.pos), -f.yaw), room = t.radius + 0.3, x = LYING.x + room, bow = LYING.bow - room, stern = LYING.stern + room;
    if (Math.abs(on.x) >= x || on.z <= bow || on.z >= stern || on.y > DECK) continue;
    // Nobody ends up inside: out through the nearest side.
    if (x - Math.abs(on.x) < Math.min(on.z - bow, stern - on.z)) on.x = on.x < 0 ? -x : x; else on.z = on.z - bow < stern - on.z ? bow : stern;
    teleport(t, worldOf(a, on));
  }
  f.hull = lay(w, a, f, ALIVE);
}

// ---------- heart ----------

function openHeart(w: World, a: Actor, f: Fortress): void {
  a.boss.phase = 2;
  // Its own deck and rails are in the way of every other gun it has: from here on it shoots from the top of the keep.
  a.eye = LOOKOUT;
  open(a, (p) => p.kind === 'heart' || p.kind === 'part');
  w.solids.remove(f.hull.pop());
  enter(w, a, f, 'heart', 9999);
  interrupt(w, a, 'roar', 1.6);
  f.ringAt = w.tick + ticks(3);
  a.boss.ultReadyAt = w.tick + ticks(7);
  slam(w, a, a.pos, COLOSSUS.crash, 25, 60, 'colossus.heart');
}

/** Every gun it has left, steam on the deck, and shockwaves along the ground to jump over. */
function heart(w: World, a: Actor, f: Fortress): void {
  const target = w.player.holder.body;
  if (target.alive) stepAttacks(w, a, Content.bosses.get(a.def), target);
  vents(w, a, f);
  for (const r of f.rings) r.radius += COLOSSUS.ringSpeed * DT;
  if (f.rings.length && f.rings[0].until <= w.tick) f.rings.shift();
  if (w.tick < f.ringAt) return;
  f.ringAt = w.tick + ticks(COLOSSUS.ringGap);
  const act = verbs(w, a, 'colossus.ring'), at = copy(a.pos), start = HULL.x, struck = new Set<number>();
  warn(w, a, 0.9, copy(at), DOWN, HULL.z);
  act.after(0.9, () => {
    const ring = act.zone(at, {
      radius: start, seconds: (COLOSSUS.ringReach - start) / COLOSSUS.ringSpeed, every: DT,
      inside(them) {
        for (const t of them) {
          const gap = Math.abs(Math.hypot(t.pos.x - at.x, t.pos.z - at.z) - ring.radius);
          if (gap > 1 + t.radius || t.pos.y - at.y > JUMPED || struck.has(t.id)) continue;
          struck.add(t.id);
          act.hit(t, COLOSSUS.ringDamage * (t.titan ? 2.5 : 1), { proc: 0, push: vec(0, 6, 0) });
        }
      },
    });
    f.rings.push(ring);
  });
}

// ---------- ruin ----------

/** Where its parts wait: at the top of each ramp, on the bridge where the keep stood, and aft on the deck. High enough to be seen over the rail from the sand, and more than 3 m apart (`PILOT.partReach`). */
const LOOT = [vec(5.9, 9.2, 5), vec(-5.9, 9.2, -5), vec(0, 12.2, 1.6), vec(0, 10, 8.5)];

/** Every tick after its death. Killed on its legs or on its belly, it ends as the same wreck. Nothing that falls hurts anybody. */
export function endFortress(w: World, a: Actor): void {
  const f = a.boss.fortress;
  if (f.stage !== 'ruin') giveWay(w, a, f);
  holdStill(w, a, f);
  a.tow = null;
  const age = w.tick - f.since;
  if (age === ticks(RUIN.crash)) {
    out(w, { t: 'stomp', who: a.id, at: copy(a.pos), radius: COLOSSUS.crash });
    flatten(w, a.pos, HULL.z);
    if (!f.hull.length) { layHull(w, a, f); pose(a, true); }
  } else if (age === ticks(RUIN.leans)) {
    clearHull(w, f);
    f.hull = lay(w, a, f, STUMP);
  } else if (age === ticks(RUIN.keep)) {
    // Whoever has climbed back up already is thrown clear of it.
    shakeOff(w, a, f);
    f.hull.push(...lay(w, a, f, FALLEN));
  } else if (age === ticks(RUIN.still)) a.boss.wreck = a.boss.parts.map(({ id, slot }, i) => ({ part: id, slot, at: worldOf(a, LOOT[i % LOOT.length]) }));
}

function giveWay(w: World, a: Actor, f: Fortress): void {
  // Won by a scenario while it was still on its way: it dies where it was going.
  if (a.boss.arrival) { teleport(a, a.boss.arrival.to); a.boss.arrival = null; }
  f.stage = 'ruin'; f.since = w.tick; f.until = w.tick + ticks(RUIN.still);
  f.rings = [];
  open(a, () => false);
  for (const b of [w.player.pilot, w.player.holder.body]) b.safeUntil = Math.max(b.safeUntil, f.until);
  if (f.hull.length) shakeOff(w, a, f);
  slowDown(w, RUIN_SLOW);
}
