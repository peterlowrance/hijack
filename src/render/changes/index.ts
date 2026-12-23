import * as THREE from 'three';
import type { SimEvent } from '../../game/core/events';
import type { ArenaLayout, PieceDef } from '../../game/core/types';
import type { WorldView } from '../../game/core/world';
import { levelOf, type Change } from '../../game/director';
import { covers } from '../../game/director/liquid';
import { createSeededRandom } from '../../game/random';
import { newPose, poseOf } from '../../game/sprint';
import { boxOf, solidAfter, STAMP } from '../../game/sprint/pieces';
import type { Fx } from '../fx';
import { inkMaterial, shared } from '../ink/material';
import type { ArenaOptions, ArenaView, HorizonColossus, KitAssets, PlanSolid } from '../kits';
import type { Pen } from '../kits/pen';
import { register } from '../models/define';
import { clamp01, floorUnder, playerBody, smooth, type Frame, type ViewPart } from '../part';
import { outline } from '../sprint';
import type { Quake } from '../sprint/set';
import { Stage, type Item } from '../sprint/stage';
import { cracks, CRACKS, hole, lookOf } from './draw';
import { Pool } from './pool';
import { lies, type ChangeBeats, type ChangeLook, type Show } from './look';

export { changeLook, flat, indexOf, posed, type ChangeBeats, type ChangeLook, type Show } from './look';

/** By arena id, like the files in src/game/content/changes. */
export const looks = register<ChangeLook>('change', import.meta.glob('./arenas/*.ts', { eager: true }));

/** Longest stretch of building between two breaths, in milliseconds. */
const SLICE = 10;
/** The ring that means "this is about to hit you" everywhere else has this colour too. */
const DANGER = 0xff4a1c;
const STEAM = 0xf4f7f2;
const ICE = new Set(['ice', 'icewall']), EARTH = new Set(['mesa', 'dune', 'footing', 'root', 'ramp', 'floor', 'keelblock', 'terrace', 'brick']);
/** Never drawn as a box: the liquid that takes its place is there from the start. */
const WET = 'acid';
/** Seconds a root burns before it is gone. */
const BURNS = 1.3;
/** Seconds between two puffs of the thin column that stands over a vent at rest, how fast it rises for each metre of the throw, and metres within which it is worth it. */
const BREATH = 0.11, RISES = 11, NEAR = 70;
/** What the sky turns towards when things stop weighing much: zenith, middle, horizon. */
const DUSK = [[0.07, 0.09, 0.3], [0.3, 0.34, 0.74], [1, 0.86, 0.66]] as const;
const UP = { x: 0, y: 1, z: 0 };

const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), q = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion();
const matrixOf = (at: { x: number; y: number; z: number }, yaw: number, pitch: number, roll = 0): THREE.Matrix4 => m.makeRotationFromEuler(e.set(pitch, yaw, roll)).setPosition(at.x, at.y, at.z);
const volume = ({ size }: PieceDef): number => size.x * size.y * size.z;

type Plan = Change['plan'];
/** Boxes that leave the arena without breaking, and the floors beside them that get an edge. */
interface Leaves { loose: Set<number>; redrawn: Map<number, number> }
/** A box that goes: its items on the stage, and the seconds after which it does. */
interface Going { solid: number; wait: number; whole: number; cracked: number; piece: number | null; burnt: boolean }

function leavesOf(plan: Plan, layout: ArenaLayout): Leaves {
  const loose = new Set(plan.goes.filter((g) => layout.solids[g.solid].hp === undefined).map((g) => g.solid)), redrawn = new Map<number, number>();
  const touch = (a: PlanSolid, b: PlanSolid): boolean => Math.abs(a.c.x - b.c.x) < a.h.x + b.h.x + 0.1 && Math.abs(a.c.z - b.c.z) < a.h.z + b.h.z + 0.1 && Math.abs(a.c.y - b.c.y) < 0.5;
  for (const g of plan.goes) {
    if (layout.looks[g.solid] !== 'floor') continue;
    layout.looks.forEach((look, i) => { if (look === 'floor' && !loose.has(i) && touch(layout.solids[i], layout.solids[g.solid])) redrawn.set(i, Math.min(g.wait, redrawn.get(i) ?? Infinity)); });
  }
  return { loose, redrawn };
}

/**
 * An arena that changes before its last wave: what comes down, what goes, water and acid, steam, and weight that is lost.
 * All of it is built behind the curtain. What one arena does beyond that is in `arenas/<arena id>.ts`: see look.ts.
 */
export class ChangesView implements ViewPart {
  readonly group = new THREE.Group();
  quake: Quake = () => {};
  /** Shakes the view for as long as it goes on: 0..1, every frame. */
  rumble: (amount: number) => void = () => {};
  readonly pool = new Pool();
  private readonly danger = inkMaterial('glow', { color: DANGER, core: 1, fog: 0 });
  private readonly pose = newPose();
  private readonly sky = [shared.zenith, shared.middle, shared.horizon].map(({ value }) => ({ now: value, was: new THREE.Vector3(), then: new THREE.Vector3() }));
  private readonly random = createSeededRandom(23);

  private change: Change | null = null;
  private arena: ArenaView | null = null;
  private look: ChangeLook = {};
  private beats: ChangeBeats | null = null;
  private stage: Stage | null = null;
  private strips: Stage | null = null;
  private going: Going[] = [];
  private edges: { whole: number; torn: number; wait: number }[] = [];
  /** Items that show the place where a piece will land, and the piece. */
  private marks: { piece: number; x: number; y: number; z: number; yaw: number }[] = [];
  private ventsAt = 0;
  private stamped: boolean[] = [];
  /** Which pieces are drawn where they will be for now: nothing to do for those. */
  private still: ('before' | 'after' | null)[] = [];
  private wasWet = false;
  private level = -Infinity;
  private shakes = 0;
  private trailAt = 0;
  private breathAt = 0;
  private wakeAt = 0;
  private floatAt = 0;
  private lifted = false;
  private time = 0;

  constructor(private readonly fx: Fx) {
    this.group.add(this.pool.mesh);
  }

  /** What the arena has to leave out, because it is drawn here. */
  static leaves(w: WorldView | null, layout: ArenaLayout): Pick<ArenaOptions, 'loose' | 'redrawn'> {
    const c = w?.fight?.change as Change | null;
    if (!c) return {};
    const { loose, redrawn } = leavesOf(c.plan, layout);
    return { loose, redrawn: new Set(redrawn.keys()) };
  }

  /** Builds it behind the curtain, in slices. Without a change it takes the last one down. */
  async load(w: WorldView | null, layout: ArenaLayout, arena: ArenaView, assets: KitAssets, horizon: HorizonColossus | null = null): Promise<void> {
    this.strike();
    const c = w?.fight?.change as Change | null;
    if (!c) return;
    this.change = c;
    this.arena = arena;
    this.look = looks.has(layout.id) ? looks.get(layout.id) : {};
    let since = performance.now();
    for (const _ of this.build(w, c, layout, arena, assets, horizon)) {
      if (performance.now() - since < SLICE) continue;
      await new Promise((done) => setTimeout(done));
      since = performance.now();
    }
  }

  private *build(w: WorldView, c: Change, layout: ArenaLayout, arena: ArenaView, assets: KitAssets, horizon: HorizonColossus | null): Generator<void> {
    const { plan } = c, { loose, redrawn } = leavesOf(plan, layout), { kit, atlas } = assets, { look: set } = this, rnd = createSeededRandom(Math.round(Math.abs(plan.look.x * 7 + plan.look.z * 13)) + 5);
    const items: Item[] = [], add = (item: Item): number => items.push(item) - 1, own = (i: number): number => { const g = plan.goes.find((x) => x.piece === i); return g ? g.solid : -1; };
    // Item n is piece n.
    plan.pieces.forEach((def, i) => {
      const from = own(i), look = set.draw?.[def.id] ?? set.draw?.[def.look], { x: width, y: h, z: d } = def.size;
      add({
        key: `piece${i}`, at: new THREE.Matrix4(), painted: from >= 0 ? arena.placeOf(from) : matrixOf(def.to.at, def.to.yaw, def.to.pitch).clone(),
        draw: !look && from >= 0 ? arena.sketch(from) : (pen) => (look ?? lookOf(kit, def))(pen, { w: width, h, d, rnd: createSeededRandom(91 + i * 7919), atlas, occupied: () => false }),
      });
    });
    for (const g of plan.goes) {
      const look = layout.looks[g.solid], s = layout.solids[g.solid], at = arena.placeOf(g.solid), it: Going = { solid: g.solid, wait: g.wait, whole: -1, cracked: -1, piece: g.piece, burnt: false };
      this.going.push(it);
      if (!loose.has(g.solid) || look === WET) continue;
      if (g.piece === null || look === 'floor') it.whole = add({ key: `box${g.solid}`, at, draw: arena.sketch(g.solid, true) });
      if (look !== 'floor') continue;
      it.cracked = items.length;
      for (let step = 1; step <= CRACKS; step++) add({ key: `crack${g.solid}.${step}`, at, draw: (pen) => cracks(pen, s.h.x * 2, s.h.z * 2, s.h.y * 2 + 0.03, step, createSeededRandom(g.solid)) });
    }
    for (const [i, wait] of redrawn) this.edges.push({ wait, whole: add({ key: `whole${i}`, at: arena.placeOf(i), draw: arena.sketch(i, true) }), torn: add({ key: `torn${i}`, at: arena.placeOf(i), draw: arena.sketch(i) }) });
    this.ventsAt = items.length;
    for (const v of plan.vents) add({ key: `hole${v.radius}`, at: new THREE.Matrix4().makeTranslation(v.at.x, v.at.y, v.at.z), draw: (pen) => hole(pen, v.radius, createSeededRandom(3)) });
    const extras = items.length;
    items.push(...(set.extras?.(rnd, plan) ?? []));
    const stage = (this.stage = yield* Stage.build(items, assets, true, undefined, arena.floor));
    for (let i = this.ventsAt; i < items.length; i++) stage.show(i, false);
    this.group.add(stage.group);

    yield* this.outlines(w, plan, assets);
    if (plan.liquid) {
      const { liquid } = plan, area = set.pool?.(layout.size) ?? liquid.area ?? { x: 0, z: 0, w: layout.size.x, d: layout.size.z };
      // One that runs out is only seen among the boxes as they were.
      const falls = liquid.to < liquid.from, stays = layout.solids.filter((s, i) => i < layout.looks.length && layout.looks[i] !== WET && s.hp === undefined && (falls || !loose.has(i))), comes = falls ? [] : plan.pieces.filter(solidAfter).map((d) => boxOf(d, d.to));
      yield* this.pool.lay(liquid, area, kit.lamp, stays, comes);
    }
    // Everything in it lies at the bottom until it moves.
    this.wasWet = plan.goes.some((g) => layout.looks[g.solid] === WET);
    this.stamped = plan.pieces.map(() => false);
    this.still = plan.pieces.map(() => null);
    for (const s of this.sky) s.was.copy(s.now);
    this.sky.forEach((s, i) => s.then.fromArray(DUSK[i]));
    // The cracks in a floor go wherever it goes.
    const taken = plan.pieces.map((_, i) => this.going.find((g) => g.piece === i)), crack = (g: Going | undefined, at: THREE.Matrix4): void => { if (g && g.cracked >= 0) for (let k = 0; k < CRACKS; k++) stage.put(g.cracked + k, at); };
    const show: Show = {
      change: c, arena, horizon, fx: this.fx, quake: (at, amount, reach) => this.quake(at, amount, reach), pool: this.pool, level: () => this.level,
      goes: { put: (i, at) => { stage.put(this.going[i].whole, at); crack(this.going[i], at); }, show: (i, on) => stage.show(this.going[i].whole, on) },
      pieces: { put: (i, at) => { stage.put(i, at); crack(taken[i], at); }, show: (i, on) => stage.show(i, on) }, extras: { put: (i, at) => stage.put(extras + i, at), show: (i, on) => stage.show(extras + i, on) },
    };
    this.beats = set.beats?.(show) ?? null;
  }

  /** A frame on the floor for everything heavy that comes down from above. */
  private *outlines(w: WorldView, plan: Plan, assets: KitAssets): Generator<void> {
    const items: Item[] = [];
    plan.pieces.forEach((def, i) => {
      const { from, to, size } = def;
      if (!solidAfter(def) || (def.curve !== 'fall' && def.curve !== 'burst') || volume(def) < 12 || this.look.lands?.[def.id] === 'quiet') return;
      if (Math.hypot(from.at.x - to.at.x, from.at.y - to.at.y, from.at.z - to.at.z) < 1.5 && Math.abs(from.pitch - to.pitch) < 0.5) return;
      const { c } = boxOf(def, to), long = Math.abs(Math.sin(to.pitch)) * size.y + Math.abs(Math.cos(to.pitch)) * size.z, low = c.y - (Math.abs(Math.cos(to.pitch)) * size.y + Math.abs(Math.sin(to.pitch)) * size.z) / 2;
      const y = floorUnder(w, c.x, low + 0.6, c.z, -Infinity);
      if (low - y > 2.5) return;
      this.marks.push({ piece: i, x: c.x, y: y + 0.07, z: c.z, yaw: to.yaw });
      for (let k = 0; k < 2; k++) items.push({ key: `mark${i}`, draw: (pen: Pen) => outline(pen, { size: { x: size.x, y: long, z: 0 } }), at: new THREE.Matrix4() });
    });
    if (!items.length) return;
    this.strips = yield* Stage.build(items, assets, false, this.danger);
    items.forEach((_, i) => this.strips.show(i, false));
    this.group.add(this.strips.group);
  }

  event(ev: SimEvent, w: WorldView): void {
    const { change: c } = this;
    if (!c) return;
    this.beats?.event?.(ev, w);
    if (ev.t === 'piece') {
      const i = c.pieces.findIndex((x) => x.def.id === ev.id);
      if (i < 0) return;
      if (ev.stage === 'rests') this.land(c.pieces[i].def, w); else this.leave(c.pieces[i].def, w);
    } else if (ev.t === 'gone') {
      this.arena.opened(ev.solid);
      if (!c.plan.goes.some((g) => g.solid === ev.solid && g.piece !== null)) this.vanish(ev, w);
    } else if (ev.t === 'vent') this.vent(ev);
    if (this.level > -Infinity) this.splash(ev, w);
  }

  // ---------- once per picture ----------

  sync(f: Frame): void {
    const { change: c, stage } = this;
    this.time = f.time;
    if (!c || !stage) return;
    const now = f.w.tick + f.alpha, warned = c.warnedAt === null ? -1 : (now - c.warnedAt) / 60, moved = c.movesAt === null ? -Infinity : (now - c.movesAt) / 60;
    const grows = c.warnedAt === null ? 0 : clamp01((now - c.warnedAt) / (c.movesAt - c.warnedAt)), over = c.doneAt === null ? 0 : (now - c.doneAt) / 60;
    const shakes = c.stage === 'waits' ? 0 : c.stage === 'warn' ? 0.12 + 0.2 * grows : c.stage === 'moves' ? 0.42 : 0.35 * Math.max(0, 1 - over);
    if (shakes || this.shakes) this.rumble(this.shakes = shakes);

    c.pieces.forEach((piece, i) => this.place(piece, i, now, grows, f.time));
    for (const g of this.going) this.go(g, c, moved, grows, f);
    for (const x of this.edges) { stage.show(x.whole, moved < x.wait); stage.show(x.torn, moved >= x.wait); }
    this.mark(c, now, grows);
    this.wet(f, c, now);
    this.breathe(f, c, moved);
    if (c.plan.gravity < 1) this.lift(f, moved);
    if (now > this.trailAt * 60) this.trail(c, now, f);
    this.beats?.sync?.(f, warned, moved);
  }

  private place(piece: Change['pieces'][number], i: number, now: number, grows: number, time: number): void {
    const { def, movesAt, restsAt } = piece, started = movesAt !== null && now >= movesAt, floats = ICE.has(def.look) && this.level > def.to.at.y;
    const still = !started && !grows ? 'before' : started && now > restsAt + 90 && !floats ? 'after' : null;
    if (still && still === this.still[i]) return;
    this.still[i] = still;
    const { pose, stage } = this, { at } = poseOf(piece, now, pose), hits = def.curve === 'fall' || def.curve === 'burst';
    let { pitch, roll } = pose, { y } = at;
    // A giant's foot comes out of the sky and goes back there.
    stage.show(i, def.curve === 'stamp' ? started && now < restsAt : started || !(this.look.hidden?.includes(def.id) || this.waits(i)));
    if (!started) {
      // It works itself loose while the siren goes.
      pitch += 0.007 * grows * Math.sin(time * 31 + i * 2);
      roll += 0.006 * grows * Math.sin(time * 27 + i);
    } else if (now >= restsAt) {
      const t = (now - restsAt) / 60;
      if (hits && t < 1.5) y += 0.16 * Math.abs(Math.sin(t * 9)) * Math.exp(-5 * t);
      // Ice floats, but no further than a boot would notice.
      else if (floats) y += 0.025 * Math.sin(time * 1.3 + i * 1.7);
    }
    p.set(at.x, y, at.z);
    stage.put(i, matrixOf(p, pose.yaw, pitch, roll));
    if (def.curve === 'stamp' && started && !this.stamped[i] && now >= movesAt + (restsAt - movesAt) * STAMP.down) this.stamp(def, i);
  }
  /** Its box is still drawn whole, with the floor round it. */
  private waits(i: number): boolean {
    for (const g of this.going) if (g.piece === i) return g.whole >= 0;
    return false;
  }

  /** A box of the arena, until it goes: it cracks, or burns, and then it is not there. */
  private go(g: Going, c: Change, moved: number, grows: number, f: Frame): void {
    const { stage } = this, left = g.wait - moved;
    if (g.whole >= 0) stage.show(g.whole, left > 0);
    if (g.cracked >= 0) {
      // One that people walk on again keeps only the small ones, or nobody could tell which way it leans.
      const step = left > 0 ? Math.ceil(grows * CRACKS) : g.piece !== null && solidAfter(c.pieces[g.piece].def) ? 1 : CRACKS;
      for (let k = 1; k <= CRACKS; k++) stage.show(g.cracked + k - 1, k === step && (left > 0 || g.piece !== null));
      if (g.piece !== null && left <= 0) { const { at, yaw, pitch, roll } = poseOf(c.pieces[g.piece], f.w.tick + f.alpha, this.pose); stage.put(g.cracked + step - 1, matrixOf(at, yaw, pitch, roll)); }
    }
    if (g.burnt || left > BURNS || f.w.arena.looks[g.solid] !== 'root') return;
    g.burnt = true;
    const { c: at, h } = f.w.arena.solids[g.solid], r = Math.max(h.x, h.z);
    this.fx.burningGround(p.set(at.x, at.y - h.y, at.z), r, BURNS + 1.5, 1.6);
    this.fx.flash(p, 0xff7a1a, 120, 22, BURNS + 1);
  }

  /** The outline of where it lands, and a second one that grows until it fills the first: then it is there. */
  private mark(c: Change, now: number, grows: number): void {
    for (let n = 0; n < this.marks.length; n++) {
      const k = this.marks[n], { restsAt } = c.pieces[k.piece], def = c.pieces[k.piece].def, all = (c.def.warn + def.wait + def.seconds) * 60;
      const t = c.warnedAt === null || (restsAt !== null && now >= restsAt) ? 0 : clamp01((now - c.warnedAt) / all);
      for (let i = 0; i < 2; i++) {
        this.strips.show(n * 2 + i, t > 0);
        if (t <= 0) continue;
        const s = i ? Math.max(0.06, t) * 0.94 : 1;
        this.strips.put(n * 2 + i, m.compose(p.set(k.x, k.y + i * 0.02, k.z), turn.setFromAxisAngle(UP as THREE.Vector3, k.yaw), scale.set(s, 1, s)));
      }
    }
  }

  // ---------- coming down, and going ----------

  /** Calls `each` for a few places along the underside of a piece in its last place, with the floor below them. */
  private along(def: PieceDef, w: WorldView, each: (at: THREE.Vector3, floor: number) => void): void {
    const { c, h, yaw, pitch } = boxOf(def, def.to), n = Math.max(1, Math.min(5, Math.round(Math.max(h.x, h.y, h.z) / 2.5)));
    matrixOf(c, yaw, pitch);
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? (i / (n - 1)) * 1.8 - 0.9 : 0;
      p.set(h.x >= h.y && h.x >= h.z ? t * h.x : 0, h.y > h.x && h.y > h.z ? t * h.y : 0, h.z >= h.y && h.z > h.x ? t * h.z : 0).applyMatrix4(m);
      const thin = lies(def) ? h.z : h.y, floor = floorUnder(w, p.x, p.y - thin + 0.3, p.z, -Infinity);
      if (p.y - thin - floor < 4) each(p.setY(Math.max(floor, p.y - thin) + 0.1), floor);
      matrixOf(c, yaw, pitch);
    }
  }

  private leave(def: PieceDef, w: WorldView): void {
    if (def.seconds < 0.15 || this.look.lands?.[def.id] === 'quiet' || volume(def) < 8 || def.from.at.y < -4) return;
    const { at } = def.from;
    this.fx.dust(p.set(at.x, Math.max(at.y, floorUnder(w, at.x, at.y, at.z)) + 0.1, at.z), 1.6, 7);
    if (!EARTH.has(def.look) && !ICE.has(def.look)) this.fx.sparks(p, UP, 12, 0xffc93a, 10);
  }

  /** It has weight: dust all along it, sparks off steel, splinters off ice, cracks where it hits, and the whole place jumps. */
  private land(def: PieceDef, w: WorldView): void {
    this.arena.landed(boxOf(def, def.to));
    if (def.seconds < 0.15 || this.look.lands?.[def.id] === 'quiet' || def.curve === 'stamp') return;
    const { fx } = this, hits = def.curve === 'fall' || def.curve === 'burst', big = Math.cbrt(volume(def)), steel = !ICE.has(def.look) && !EARTH.has(def.look), { c } = boxOf(def, def.to);
    if (this.level > def.to.at.y && this.over(def.to.at.x, def.to.at.z)) {
      this.throwUp(def.to.at.x, def.to.at.z, hits ? 1.6 : 0.5, hits ? 9 : 3);
      if (hits) this.quake(c, 0.6, 60);
      return;
    }
    const size = Math.min(2.6, 0.5 + big * 0.28) * (hits ? 1 : 0.6);
    let k = 0;
    this.along(def, w, (at, floor) => {
      fx.dust(at, size, 6);
      if (hits && steel && k % 2 === 0) fx.sparks(at, UP, 9, 0xffc93a, 12);
      if (hits && k % 2 === 0) fx.debris(at, UP, 5, 0.12 + big * 0.03, 9, floor);
      if (hits && ICE.has(def.look)) fx.splinters(at, 4, 0.7, 8, floor);
      if (hits && k === 1 && big > 3 && at.y - floor < 0.5) fx.groundCrack(at, 2 + big * 0.5, 20);
      k++;
    });
    if (hits && big > 4) fx.dustWall(p.set(c.x, floorUnder(w, c.x, c.y, c.z) + 0.1, c.z), big * 0.7, big * 0.7 + 9, 1.8, 14);
    this.quake(c, Math.min(1, 0.25 + big * 0.09) * (hits ? 1 : 0.5), 45 + big * 5);
  }

  /** As big as a house, and gone again: the loudest thing in the game. */
  private stamp(def: PieceDef, i: number): void {
    const { at } = def.to, { fx } = this, wide = Math.max(def.size.x, def.size.z) / 2;
    this.stamped[i] = true;
    // A shin comes down on its foot, not on the ground.
    if (at.y > 1) return;
    p.set(at.x, 0.1, at.z);
    fx.dustWall(p, wide, wide + 26, 4, 26);
    fx.dustWall(p, wide, wide + 12, 2.6, 18);
    fx.shockwave(p, wide * 4, undefined, 0.9);
    fx.groundCrack(p, wide * 2, 5, 14);
    this.quake(p, 1, 160);
  }

  /** Something of the arena is not there any more: say so with what it was made of. */
  private vanish(ev: Extract<SimEvent, { t: 'gone' }>, w: WorldView): void {
    const { fx } = this, { look, at } = ev, { h, yaw = 0 } = w.arena.solids[ev.solid], low = at.y - h.y, r = Math.max(h.x, h.z), long = h.x > h.z;
    if (look === WET || look === 'dune' || look === 'footing') return;
    if (look === 'root') { fx.smoke(p.set(at.x, low + 0.5, at.z), 1.8, 7, 2.2, 0x15151c); fx.debris(p, UP, 8, 0.2, 5, low, 0x15151c); return; }
    const n = Math.max(1, Math.min(5, Math.round(r / 2)));
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? ((i / (n - 1)) * 2 - 1) * r * 0.85 : 0, s = Math.sin(yaw), c = Math.cos(yaw);
      p.set(at.x + t * (long ? c : s), low + h.y * 0.6, at.z + t * (long ? -s : c));
      fx.debris(p, UP, 6, 0.14 + Math.min(0.3, h.y * 0.05), 7, low);
      if (!EARTH.has(look) && i % 2 === 0) fx.sparks(p, UP, 8, 0xffc93a, 11);
      fx.dust(p.setY(low + 0.1), Math.min(2.6, 0.7 + h.y * 0.25), 6);
    }
    if (h.y * r > 12 && this.look.lands?.[look] !== 'quiet') { fx.explosion(p.set(at.x, at.y, at.z), Math.min(7, r), STEAM, low); this.quake(at, 0.7, 70); } else this.quake(at, 0.2, 25);
  }

  /** Whatever is on the way sheds snow or sand, and scrapes along the ground. One piece at a time. */
  private trail(c: Change, now: number, f: Frame): void {
    this.trailAt = f.time + 0.035;
    const n = c.pieces.length, first = Math.floor(this.random() * n);
    for (let k = 0; k < n; k++) {
      const piece = c.pieces[(first + k) % n], { def, movesAt, restsAt } = piece;
      if (movesAt === null || now < movesAt || now >= restsAt || volume(def) < 8) continue;
      const { at, yaw, pitch, roll } = poseOf(piece, now, this.pose), { size } = def;
      if (at.y < -20) continue;
      matrixOf(at, yaw, pitch, roll);
      p.set((this.random() - 0.5) * size.x, this.random() * size.y, (this.random() - 0.5) * size.z).applyMatrix4(m);
      if (this.level > -Infinity && this.over(p.x, p.z) && at.y < this.level) { this.throwUp(p.x, p.z, 0.5, 2); return; }
      this.fx.shed(p, 0.5 + Math.cbrt(volume(def)) * 0.1);
      const floor = floorUnder(f.w, p.x, p.y, p.z, -Infinity);
      if (p.y - floor < size.y * 0.5 + 1) this.fx.dust(p.setY(floor + 0.1), 1.2, 3);
      return;
    }
  }

  // ---------- water and acid ----------

  private over(x: number, z: number): boolean {
    const l = this.change.plan.liquid;
    return !!l && covers(l, x, z);
  }

  private wet(f: Frame, c: Change, now: number): void {
    const { liquid: l } = c;
    if (!l) return;
    const flows = l.from !== null && now >= l.from, t = flows ? clamp01((now - l.from) / (l.until - l.from)) : 0;
    // Unseen under the floor during the first picture, so that the graphics card has it before it is needed.
    if (!flows && !this.wasWet && f.w.tick > 0) { this.pool.hide(); return; }
    const level = flows ? levelOf(l, now) : l.def.from;
    this.level = flows ? level : -Infinity;
    this.pool.flow(level, flows ? 1 - smooth(clamp01((t - 0.75) * 4)) : 0, smooth(clamp01((t - 0.55) / 0.45)), f.time);
    if (!flows || f.time < this.wakeAt) return;
    // Everybody in it leaves a wake; the more, the faster.
    this.wakeAt = f.time + 0.09;
    const all = f.w.actors, first = Math.floor(this.random() * all.length);
    for (let i = 0, made = 0; i < all.length && made < 1; i++) {
      const a = all[(first + i) % all.length], fast = Math.hypot(a.vel.x, a.vel.z);
      if (!a.alive || a.seat || a.pos.y > level - 0.1 || a.pos.y + a.height < level || !this.over(a.pos.x, a.pos.z)) continue;
      this.pool.ring(a.pos.x, a.pos.z, a.radius * 1.6 + Math.min(1.4, fast * 0.12), f.time);
      if (fast > 3) this.spray(a.pos.x, a.pos.z, 0.18 + a.radius * 0.22, 2, 3 + fast * 0.2);
      made++;
    }
  }

  private spray(x: number, z: number, size: number, count: number, speed: number): void {
    const { look } = this.change.plan.liquid;
    if (look === 'acid') this.fx.spray(p.set(x, this.level + 0.1, z), UP, size, count, speed, 0.3, this.acid);
    else this.fx.spray(p.set(x, this.level + 0.1, z), UP, size, count, speed);
  }
  /** The refinery's own lamp colour: the only place with acid. */
  private readonly acid = 0xc8ff2e;
  /** Something big goes in or comes out. `size` is one puff in metres. */
  private throwUp(x: number, z: number, size: number, count: number): void {
    this.spray(x, z, size, count, 5 + size * 5);
    this.pool.ring(x, z, 1.2 + size * 2.6, this.time);
  }

  /** What breaks the surface: feet, shots, blasts and whoever lands in it. */
  private splash(ev: SimEvent, w: WorldView): void {
    const { level } = this;
    if (ev.t === 'tracer') {
      const { from, to } = ev;
      if (to.y >= level || from.y <= level) return;
      const t = (from.y - level) / (from.y - to.y), x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      if (this.over(x, z)) { this.spray(x, z, 0.22, 2, 6); this.pool.ring(x, z, 0.7, this.time); }
      return;
    }
    if (ev.t === 'burst' || ev.t === 'stomp') {
      if (Math.abs(ev.at.y - level) > ev.radius * 0.7 || !this.over(ev.at.x, ev.at.z)) return;
      const r = Math.min(7, ev.radius);
      this.pool.ring(ev.at.x, ev.at.z, r * 1.5, this.time);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.spray(ev.at.x + Math.cos(a) * r * 0.5, ev.at.z + Math.sin(a) * r * 0.5, 0.3 + r * 0.12, 2, 5 + r); }
    } else if (ev.t === 'footstep') { if (ev.at.y < level && this.over(ev.at.x, ev.at.z)) this.step(ev.at.x, ev.at.z, Math.min(1.4, ev.weight * 0.35)); }
    else if (ev.t === 'move' && ev.what !== 'wallrun') {
      const a = w.actors.find((b) => b.id === ev.who);
      if (a && a.pos.y < level + 0.1 && this.over(a.pos.x, a.pos.z)) this.throwUp(a.pos.x, a.pos.z, (ev.what === 'land' ? 0.55 : 0.35) * (a.titan ? 3 : 1), a.titan ? 9 : 5);
    }
  }
  private step(x: number, z: number, weight: number): void {
    this.spray(x, z, 0.2 + weight * 0.4, 3, 3 + weight * 3);
    this.pool.ring(x, z, 0.8 + weight * 2.4, this.time);
  }
  /** A titan has put a foot down, as the picture has it. True if it was in the wet, where there is no dust. */
  footfall(at: { x: number; y: number; z: number }, strength: number): boolean {
    if (!(at.y < this.level) || !this.over(at.x, at.z)) return false;
    this.step(at.x, at.z, 0.6 + strength * 0.5);
    return true;
  }

  // ---------- steam ----------

  /** A thin column all the time, thicker before it blows, and then one as high and wide as it will throw you. */
  private breathe(f: Frame, c: Change, moved: number): void {
    if (!c.vents.length || moved < 0) return;
    for (let i = 0; i < c.vents.length; i++) this.stage.show(this.ventsAt + i, true);
    if (f.gameDt <= 0) return;
    const now = f.w.tick + f.alpha, puff = f.time >= this.breathAt;
    if (puff) this.breathAt = f.time + BREATH;
    for (const v of c.vents) {
      const left = (v.blowsAt - now) / 60, near = Math.hypot(v.at.x - f.camera.position.x, v.at.z - f.camera.position.z) < NEAR;
      if (!near || left === Infinity) continue;
      p.set(v.at.x, v.at.y + 0.3, v.at.z);
      if (left <= 0) this.fx.spray(p, UP, v.radius * 0.8, 2, Math.sqrt(26 * v.high), 0.07, STEAM);
      else if (puff) this.fx.spray(p, UP, v.radius * (left < 1.3 ? 0.42 : 0.26), 1, Math.sqrt(RISES * v.high) * (left < 1.3 ? 1.15 : 1), 0.05, STEAM);
    }
  }
  private vent(ev: Extract<SimEvent, { t: 'vent' }>): void {
    if (ev.stage !== 'blows') return;
    p.set(ev.at.x, ev.at.y + 0.1, ev.at.z);
    this.fx.dust(p, ev.radius * 0.9, 9);
    this.fx.shockwave(p, ev.radius * 2, STEAM, 0.4);
    this.quake(p, 0.2, 20);
  }

  // ---------- low gravity ----------

  /** The sky darkens towards the top, dust rises, and rubble hangs in the air. */
  private lift(f: Frame, moved: number): void {
    if (moved < 0) return;
    const k = smooth(clamp01(moved / 2.5));
    if (k < 1 || !this.lifted) for (const s of this.sky) s.now.lerpVectors(s.was, s.then, k);
    if (!this.lifted && k >= 1) this.lifted = true;
    this.arena.debris.weight = f.w.gravity;
    if (this.floatAt === 0) this.fx.drift(90, { x: 0.15, y: 0.9, z: 0.1 });
    if (f.time < this.floatAt) return;
    this.floatAt = f.time + 1.1;
    const { pos } = playerBody(f.w), a = this.random() * 6.28, r = 9 + this.random() * 16;
    this.fx.floatingDebris(q.set(pos.x + Math.cos(a) * r, pos.y + 2 + this.random() * 4, pos.z + Math.sin(a) * r), 6, 6, 6);
  }

  /** Takes it all down. The pool stays, unseen, for the next time. */
  private strike(): void {
    this.stage?.dispose();
    this.strips?.dispose();
    this.pool.hide();
    if (this.shakes) this.rumble(this.shakes = 0);
    this.stage = this.strips = this.beats = this.change = this.arena = null;
    this.going = []; this.edges = []; this.marks = [];
    this.level = -Infinity;
    this.trailAt = this.breathAt = this.wakeAt = this.floatAt = 0;
    this.lifted = this.wasWet = false;
  }

  dispose(): void {
    this.strike();
    this.pool.dispose();
    this.danger.dispose();
    this.group.removeFromParent();
  }
}
