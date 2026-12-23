/**
 * The arena changes once, in the pause before the last wave: siren, a pulsing LOOK, then it happens, then the last wave with
 * one elite titan in the new part. The rules it has to keep are in docs/ARENA-CHANGES.md; tests/director/change.test.ts checks them.
 *
 * To write one, add content/changes/<arena id>.ts (copy shipyard.stacks.ts):
 *  1. `shout` and `advice`: what happens and what to do, a few plain words each. `b.look(at)`: the middle of it, up where it can be seen.
 *  2. Things that come down or slide in are `b.piece(...)`: solid only while they stand still, so they never crush anybody. `at` is the
 *     middle of the foot. `lying(low, high, thick)` in director/build.ts gives the place of a piece whose top is a ramp between two points.
 *  3. Things of the arena that go: `b.gone(look, at)` to vanish, `b.loosen(look, at, ...)` to move away, `b.drop(look, at)` to fall out
 *     of the world. They are picked by the look they have in the arena file. Cover under a landing piece breaks by itself.
 *  4. `wait` is always seconds after the change begins. Keep the whole of it under about 6 seconds, and start with the biggest thing.
 *  5. `b.liquid(...)`: only where something dry is within 8 m from anywhere in it, and the dry places are at most 9 m apart.
 *  6. At least one new titan spot, the elite's, 3.4 m wide and with open sky; better two, and new places for soldiers as well.
 *     Old ones that end up in a box, in acid or over a drop are left out by themselves. Doors stay where they are: keep a way to each.
 *  7. `b.way(at, name)`: where the new part begins, so that nobody has to search for it.
 *  8. `rng` picks a version: another side, another order. The same seed always gives the same one.
 *  9. A crew line for the moment `change-<arena id>` in voice/lines.ts.
 * Look at it with ?arena=<arena id>&change=now, play it with &change=1, and with bots: cli.js fights --arena <arena id> --change.
 */
import { SolidGrid, type Solid, type SolidDef } from '../collision/solids';
import { hurtSolid } from '../core/damage';
import { newHolder } from '../core/holder';
import { LIMITS, ticks } from '../core/tuning';
import type { Actor, ArenaLayout, ChangeDef, Holder, PieceDef, Pose, SpawnKind } from '../core/types';
import { add, copy, vec, type Vec } from '../core/vec';
import { out, type World } from '../core/world';
import { insideSolid } from '../enemies/horde';
import { PILOT } from '../player/tuning';
import { Rng } from '../random';
import { boxOf, newPiece, solidAfter, stepPiece } from '../sprint/pieces';
import type { Piece } from '../sprint/state';
import type { Fight } from './fight';
import { floods, type Liquid } from './liquid';
import { blocked, standing } from './places';

type Spots = Record<Exclude<SpawnKind, 'pilot'>, Vec[]>;
/** What building one produces, before anything has happened. Pure data: the view draws from it while the curtain is shut. */
export interface ChangePlan {
  look: Vec;
  pieces: PieceDef[];
  /** Boxes of the arena, by index, and when they go. `piece` is the one that takes its place, if any. */
  goes: { solid: number; wait: number; piece: number | null }[];
  liquid: Liquid['def'] | null;
  vents: { at: Vec; radius: number; high: number }[];
  gravity: number;
  spawns: Spots;
  ways: { at: Vec; name: string; near: number }[];
}
export interface Vent { readonly at: Vec; readonly radius: number; readonly high: number; /** Tick it blows next. */ blowsAt: number }
export interface Change {
  readonly def: ChangeDef;
  readonly plan: ChangePlan;
  /** Seconds from its first move to its last. */
  readonly lasts: number;
  /** 'waits' until the last wave would come. */
  stage: 'waits' | 'warn' | 'moves' | 'done';
  /** It is time. The siren goes once nobody is on the way any more. */
  due: boolean;
  warnedAt: number | null; movesAt: number | null; doneAt: number | null;
  readonly pieces: Piece[];
  readonly liquid: Liquid | null;
  readonly vents: Vent[];
  /** The elite titan that follows has not been sent yet. */
  owes: boolean;
  /** Whose circles the vents are: nobody's, but enemies keep out of them. */
  readonly steam: Holder;
}

const VENT = { every: 4.5, warn: 1.3, blows: 0.6, /** Titans are heavy: the share of the height they get. */ titan: 0.15 } as const;
/** If somebody cannot be pushed out from under a piece, the fight goes on after this many seconds anyway. */
const PATIENCE = 3;
/** Metres everybody floats up when their weight goes. */
const FLOATS = 1.2;
const NOWHERE = vec(), FALLS = 40;
/** How the player is thrown off something that goes: metres up, metres past its edge, how soon, and how far down a floor may be. */
const TOSS = { high: 4, clear: 2.5, seconds: 0.95, down: 20 } as const;

// ---------- planning ----------

/** Metres from a point to a box, seen from above. 0 on or under it. */
function beside({ c, h, yaw = 0 }: SolidDef, at: Vec): number {
  const x = at.x - c.x, z = at.z - c.z, s = Math.sin(yaw), k = Math.cos(yaw);
  return Math.hypot(Math.max(0, Math.abs(x * k - z * s) - h.x), Math.max(0, Math.abs(x * s + z * k) - h.z));
}
/** Where a box stands, in the terms of a piece. The other way round: `boxOf`. */
function poseOfBox({ c, h, yaw = 0, pitch = 0 }: SolidDef): Pose {
  const s = Math.sin(pitch) * h.y;
  return { at: vec(c.x - Math.sin(yaw) * s, c.y - Math.cos(pitch) * h.y, c.z - Math.cos(yaw) * s), yaw, pitch, roll: 0 };
}

/** Runs a def's build once. The same arena and seed always give the same plan. */
export function planChange(def: ChangeDef, arena: ArenaLayout, seed: number): ChangePlan {
  const plan: ChangePlan = { look: null, pieces: [], goes: [], liquid: null, vents: [], gravity: 1, spawns: { infantry: [], titan: [], air: [] }, ways: [] };
  const { solids, looks } = arena, fail = (what: string, at: Vec): never => { throw new Error(`changes/${def.id}: ${what} near ${at.x}, ${at.y}, ${at.z}`); };
  const nearest = (look: string, at: Vec): number => {
    let best = -1, gap = Infinity;
    looks.forEach((l, i) => {
      if (l !== look) return;
      const { c } = solids[i], d = beside(solids[i], at) + Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) * 0.01;
      if (d < gap) { gap = d; best = i; }
    });
    return best < 0 ? fail(`no "${look}"`, at) : best;
  };
  const loosen: Parameters<ChangeDef['build']>[0]['loosen'] = (look, at, { to, ...p }) => {
    const i = nearest(look, at), box = solids[i], from = poseOfBox(box);
    if (box.hp !== undefined) fail(`"${look}" can be broken before it gets to move; use gone() and a piece`, at);
    plan.goes.push({ solid: i, wait: p.wait, piece: plan.pieces.length });
    plan.pieces.push({ ...p, look, size: vec(box.h.x * 2, box.h.y * 2, box.h.z * 2), from, to: { ...from, ...to } });
  };
  def.build({
    look(at) { plan.look = at; },
    piece: (p) => plan.pieces.push(p),
    gone(look, at, radius = 1, wait = 0) {
      const found = looks.flatMap((l, i) => (l === look && Math.hypot(solids[i].c.x - at.x, solids[i].c.z - at.z) <= radius ? [i] : []));
      if (!found.length) fail(`no "${look}" within ${radius} m`, at);
      for (const solid of found) plan.goes.push({ solid, wait, piece: null });
    },
    loosen,
    drop: (look, at, wait = 0) => loosen(look, at, {
      id: `drop.${plan.pieces.length}`, wait, seconds: 2.4, curve: 'fall', solid: 'never', to: { at: add(poseOfBox(solids[nearest(look, at)]).at, vec(0, -FALLS)) },
    }),
    liquid(l) { if (plan.liquid) fail('a second liquid', plan.look ?? NOWHERE); plan.liquid = l; },
    vent: (at, radius, high) => plan.vents.push({ at, radius, high }),
    gravity(share) { plan.gravity = share; },
    spawn: (kind, at) => plan.spawns[kind].push(at),
    way: (at, name, near = 5) => plan.ways.push({ at, name, near }),
  }, new Rng(seed, 'change'));
  if (!plan.look) throw new Error(`changes/${def.id}: say where to look, with b.look(...)`);
  return plan;
}

/** The arena as it is once everything has come to rest. For checks: the fight itself gets there box by box. */
export function arenaAfter(arena: ArenaLayout, { pieces, goes }: ChangePlan): ArenaLayout {
  const gone = new Set(goes.map((g) => g.solid)), left = arena.solids.map((s, i) => ({ s, look: arena.looks[i] })).filter((_, i) => !gone.has(i)), landed = pieces.filter(solidAfter);
  const grids = landed.map((p) => new SolidGrid([boxOf(p, p.to)])), kept = left.filter(({ s }) => s.hp === undefined || !grids.some((g) => under(g, s)));
  // Pieces go in front of the edge walls, which have no look.
  const edge = kept.findIndex((x) => x.look === undefined), at = edge < 0 ? kept.length : edge;
  kept.splice(at, 0, ...landed.map((p) => ({ s: boxOf(p, p.to), look: p.look })));
  return { ...arena, solids: kept.map((x) => x.s), looks: kept.filter((x) => x.look !== undefined).map((x) => x.look) };
}

/** Everything it needs is made here, before the first tick. */
export function newChange(w: World, def: ChangeDef, seed: number): Change {
  const plan = planChange(def, w.arena, seed), { pieces, goes, liquid } = plan;
  return {
    def, plan, lasts: Math.max(0, ...pieces.map((p) => p.wait + p.seconds), ...goes.map((g) => g.wait), liquid ? (liquid.wait ?? 0) + liquid.seconds : 0),
    stage: 'waits', due: false, warnedAt: null, movesAt: null, doneAt: null, owes: false,
    pieces: pieces.map((p) => newPiece(w, p)), liquid: liquid && { def: liquid, from: null, until: null },
    vents: plan.vents.map((v) => ({ ...v, blowsAt: Infinity })), steam: { ...newHolder(w.player.pilot, false), team: 'player' },
  };
}
/** The lowest floor anybody can stand on afterwards. */
export const lowest = ({ pieces }: ChangePlan): number => Math.min(0, ...pieces.filter(solidAfter).map((p) => boxOf(p, p.to)).map((b) => b.c.y + b.h.y));

/** It is under way: the last wave is held back and nobody new comes. */
export const changing = ({ change }: Fight): boolean => !!change?.due && change.stage !== 'done';

// ---------- every tick ----------

export function stepChange(w: World, f: Fight): void {
  const c = f.change;
  if (!c) return;
  if (c.stage === 'waits') { if (c.due && !f.pods.length) warn(w, c); return; }
  if (c.stage === 'warn') { if (w.tick < c.movesAt) return; begin(w, c); }
  if (c.stage === 'moves') for (const g of c.plan.goes) if (w.tick === c.movesAt + ticks(g.wait)) remove(w, g.solid, g.piece === null ? null : c.plan.pieces[g.piece]);
  for (const p of c.pieces) {
    if (p.end && p.restsAt === w.tick) crush(w, p.end);
    const lay = p.solid;
    stepPiece(w, p, true, NOWHERE);
    // Slides carry on across it, as on any other ice.
    if (p.solid !== lay && p.solid !== null && p.def.look === 'ice') f.hazards.ice.push(w.solids.solids[p.solid]);
  }
  for (const v of c.vents) blow(w, c, v);
  if (c.stage === 'moves' && over(w, c)) finish(w, f, c);
}

function warn(w: World, c: Change): void {
  c.stage = 'warn';
  c.warnedAt = w.tick;
  c.movesAt = w.tick + ticks(c.def.warn);
  out(w, { t: 'change', stage: 'warn', at: copy(c.plan.look), seconds: c.def.warn });
}

function begin(w: World, c: Change): void {
  c.stage = 'moves';
  w.gravity = c.plan.gravity;
  // Everybody comes off the ground a little, so it is felt the moment it is true.
  if (w.gravity < 1) for (const a of w.actors) if (a.alive && a.grounded && !a.seat && !a.tow && !a.boss) lift(w, a, FLOATS);
  if (c.liquid) {
    c.liquid.from = w.tick + ticks(c.liquid.def.wait ?? 0);
    c.liquid.until = c.liquid.from + ticks(c.liquid.def.seconds);
    // Paths go by where it will stand in the end.
    w.solids.touch();
  }
  c.vents.forEach((v, i) => { v.blowsAt = w.tick + ticks(VENT.warn + 0.5 + ((i * VENT.every) / c.vents.length)); });
  out(w, { t: 'change', stage: 'moves', at: copy(c.plan.look), seconds: c.lasts });
}

/** A box of the arena goes, or becomes a piece. Whoever stood on it drops. */
function remove(w: World, solid: number, as: PieceDef | null): void {
  const s = w.solids.solids[solid];
  if (!s.alive) return;
  if (s.hp !== undefined) { hurtSolid(w, solid, Infinity, vec(0, 1, 0)); return; }
  w.solids.remove(solid);
  if (as && solidAfter(as)) toss(w, s);
  out(w, { t: 'gone', solid, look: w.arena.looks[solid], at: copy(s.c) });
}

/** The player does not sink into something that slides off under their feet: the jolt throws them clear, to the nearest side with a floor. */
function toss(w: World, { min, max, c, h, ax, az }: Solid): void {
  const { pilot, mode } = w.player, { pos } = pilot;
  if (!pilot.alive || pilot.seat || mode.k !== 'foot' || !pilot.grounded || pos.x < min.x || pos.x > max.x || pos.z < min.z || pos.z > max.z || pos.y < max.y - 0.4) return;
  let far = Infinity, x = 0, z = 0;
  for (const [n, half] of [[ax, h.x], [az, h.z]] as const) for (const s of [1, -1]) {
    const out = half - s * ((pos.x - c.x) * n.x + (pos.z - c.z) * n.z), at = vec(pos.x + n.x * s * (out + TOSS.clear), pos.y, pos.z + n.z * s * (out + TOSS.clear));
    if (out < far && standing(w.solids, at, pilot.radius, pilot.height, TOSS.down)) { far = out; x = n.x * s; z = n.z * s; }
  }
  lift(w, pilot, TOSS.high);
  if (far === Infinity) return;
  const speed = (far + TOSS.clear) / TOSS.seconds;
  pilot.vel.x = x * speed; pilot.vel.z = z * speed;
}

/** Cover that something lands on breaks. */
function crush(w: World, end: SolidGrid): void {
  const [box] = end.solids;
  for (const s of w.solids.query(box.min, box.max)) if (s.hp !== undefined && under(end, s)) hurtSolid(w, s.id, Infinity, vec(0, -2, 0));
}
/** Any of 27 points spread over a box lies inside the other. */
function under(end: SolidGrid, { c, h, yaw = 0 }: SolidDef): boolean {
  const s = Math.sin(yaw), k = Math.cos(yaw);
  for (const i of [-0.9, 0, 0.9]) for (const j of [-0.9, 0, 0.9]) for (const l of [-0.9, 0, 0.9]) {
    if (insideSolid(end.solids, c.x + i * h.x * k + l * h.z * s, c.y + j * h.y, c.z - i * h.x * s + l * h.z * k, 0)) return true;
  }
  return false;
}

function over(w: World, c: Change): boolean {
  const late = w.tick - c.movesAt - ticks(c.lasts);
  return late >= 0 && (late > ticks(PATIENCE) || c.pieces.every((p) => !p.end || p.solid !== null));
}

function finish(w: World, f: Fight, c: Change): void {
  c.stage = 'done';
  c.doneAt = w.tick;
  f.spawns = openSpots(w, c);
  f.usedAt = f.spawns.infantry.map(() => -Infinity);
  c.owes = c.plan.spawns.titan.length > 0 && f.spec.titans.length > 0;
  w.solids.touch();
  out(w, { t: 'change', stage: 'done', at: copy(c.plan.look), seconds: 0 });
}
/** Old places that are still good, and the new ones. */
function openSpots(w: World, { plan }: Change): Spots {
  const { spawns } = w.arena;
  return {
    infantry: [...spawns.infantry.filter((p) => !floods(w, p) && standing(w.solids, p, 0.45, 1.8, 0.5)), ...plan.spawns.infantry],
    titan: [...spawns.titan.filter((p) => !floods(w, p, 'acid') && standing(w.solids, p, 1.7, 6, 0.5)), ...plan.spawns.titan],
    air: [...spawns.air.filter((p) => !blocked(w.solids, p, 1, 2)), ...plan.spawns.air],
  };
}

// ---------- vents ----------

function blow(w: World, c: Change, v: Vent): void {
  const left = v.blowsAt - w.tick;
  if (left === ticks(VENT.warn)) {
    if (w.marks.length < LIMITS.marks) w.marks.push({ id: w.nextId++, look: 'vent', element: null, at: copy(v.at), follow: null, radius: v.radius, from: w.tick, until: v.blowsAt, owner: c.steam });
    out(w, { t: 'vent', stage: 'hisses', at: copy(v.at), radius: v.radius, high: v.high, seconds: VENT.warn });
  }
  if (left > 0) return;
  if (!left) out(w, { t: 'vent', stage: 'blows', at: copy(v.at), radius: v.radius, high: v.high, seconds: VENT.blows });
  for (const a of w.actors) if (a.alive && !a.seat && !a.tow && !a.boss && a.kind !== 'drone' && Math.hypot(a.pos.x - v.at.x, a.pos.z - v.at.z) < v.radius && Math.abs(a.pos.y - v.at.y) < 1.5) lift(w, a, v.high);
  if (left <= -ticks(VENT.blows)) v.blowsAt += ticks(VENT.every);
}
/** Straight up, with every move of a pilot ready again. */
function lift(w: World, a: Actor, high: number): void {
  const { player: p } = w, me = a === p.pilot;
  if (me && (p.mode.k !== 'foot' || p.glory)) return;
  if (a.troop && a.troop.clingTo !== null) return;
  a.vel.y = Math.max(a.vel.y, Math.sqrt(2 * PILOT.gravity * w.gravity * high * (a.titan ? VENT.titan : 1)));
  a.grounded = false;
  if (me) { p.own.rising = false; p.gravity = PILOT.gravity; p.mantle = null; p.jumps = p.dashes = p.sliding = 0; }
}

/** For looking at it: the fight jumps to the end of the wave before the last. */
export function changeNow(w: World): void {
  const f = w.fight;
  if (!f?.change || f.change.due) return;
  Object.assign(f, { wave: Math.max(0, f.waves.length - 2), purse: 0, owed: 0 });
  f.change.due = true;
}
