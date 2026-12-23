import * as THREE from 'three';
import type { SimEvent } from '../../game/core/events';
import type { PieceDef } from '../../game/core/types';
import type { WorldView } from '../../game/core/world';
import { createSeededRandom } from '../../game/random';
import { newPose, newRide, poseOf, rideAt, type RideNow, type Sprint } from '../../game/sprint';
import type { Fx } from '../fx';
import { inkMaterial } from '../ink';
import type { KitAssets } from '../kits';
import type { ArenaPlan } from '../kits/types';
import type { ArenaOptions, ArenaView, SetDressing } from '../kits/arena';
import { bucketGeometry, Pen } from '../kits/pen';
import { clamp01, smooth, type Frame, type ViewPart } from '../part';
import { LAUNCH } from './launch';
import { GO, healthCase, healthCross, hookMark } from './launch/hull';
import { drawPiece, stump } from './launch/pieces';
import { Sea } from './sea';
import type { Beats, Quake, SprintSet } from './set';
import { spot, Stage, type Item } from './stage';

const SETS: Record<string, SprintSet> = { 'shipyard.launch': LAUNCH };
/** Longest stretch of building between two breaths, in milliseconds. */
const SLICE = 10;
/** Share of the ship's lean that the world outside shows. All of it would put the sea over the bow. */
const LEAN = 0.6;
/** The ring that means "this is about to hit you" everywhere else in the game has this colour too. */
const DANGER = 0xff4a1c;
/** A fallen piece bounces this far, and is still after about a second. */
const BOUNCE = 0.07;
/** Metres behind the player and ahead of them between which ice on the water is there, and over how many it rises out of the haze. */
const BEHIND = 110, RISE = 60;
/** What falls away with the deck: how hard it tips and drops, and seconds until it is under water. */
const TIPS = 1.1, DROPS = 17, SINKS = 1.7;
/** What is to be picked up faces those who come along the way. */
const FACES = Math.PI / 2;
const UP = { x: 0, y: 1, z: 0 };

const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), q = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion(), grow = new THREE.Matrix4();

type Goes = Sprint['chase']['goes'];
const decksOf = (s: Sprint): Goes => s.chase.goes.filter((g) => !g.breaks);

/** The stretch before a boss: what falls, what is to be picked up and hooked, and the world going past outside. */
export class SprintView implements ViewPart {
  readonly group = new THREE.Group();
  /** 0..1 from the settings: how much the horizon leans. */
  sway = 1;
  quake: Quake = () => {};
  /** Shakes the view for as long as it goes on: 0..1, every frame. */
  rumble: (amount: number) => void = () => {};
  private readonly sea = new Sea();
  /** Leans with the ship; `past` in it is what goes by. */
  private readonly outside = new THREE.Group();
  private readonly past = new THREE.Group();
  /** What it meets, over and over, and where it ends up. */
  private readonly round = new THREE.Group();
  private readonly end = new THREE.Group();
  private readonly flow = new THREE.Group();
  private set: SprintSet | null = null;
  private s: Sprint | null = null;
  private near: Stage | null = null;
  /** `lap`: which time round each item is drawn at. NaN while it is on its way up. */
  private ice: { stage: Stage; items: readonly Item[]; lap: number[] } | null = null;
  private last: Stage | null = null;
  private decks: { stage: Stage; items: readonly Item[]; goes: Goes; down: boolean[]; arena: ArenaView; stands: { name: string; end: number }[] } | null = null;
  private things: Stage | null = null;
  private strips: Stage | null = null;
  private beats: Beats | null = null;
  private readonly owned: { dispose(): void }[] = [];
  private readonly lit: Record<'gate' | 'hook' | 'health', THREE.Mesh[]> = { gate: [], hook: [], health: [] };
  private readonly go = inkMaterial('glow', { color: GO, core: 1, fog: 0 });
  private readonly danger = inkMaterial('glow', { color: DANGER, core: 1, fog: 0 });
  private readonly pose = newPose();
  private readonly ride = newRide();
  private trailAt = 0;
  /** The item that stays behind where a piece has broken off, by the id of the piece. */
  private stumps: ReadonlyMap<string, number> = new Map();

  constructor(private readonly fx: Fx) {
    this.outside.add(this.past, this.round, this.end, this.flow, this.sea.mesh);
    this.group.add(this.outside);
  }

  /** What the arena is dressed in instead of its biome's backdrop. Null for a sprint without a set. */
  static dressing(s: { id: string } | null, plan: ArenaPlan): SetDressing | undefined {
    return s ? SETS[s.id]?.dressing(plan) : undefined;
  }

  /** What the arena leaves out, because it falls away behind the player and is drawn here. */
  static leaves(s: Sprint | null): Pick<ArenaOptions, 'loose'> {
    return s?.chase ? { loose: new Set(decksOf(s).map((g) => g.solid)) } : {};
  }

  /** Builds it behind the curtain, in slices. Null takes the last one down. */
  async load(s: Sprint | null, assets: KitAssets, arena: ArenaView): Promise<void> {
    this.strike();
    this.set = (s && SETS[s.id]) ?? null;
    if (!s || !this.set) return;
    this.s = s;
    let since = performance.now();
    for (const _ of this.build(s, this.set, assets, arena)) {
      if (performance.now() - since < SLICE) continue;
      await new Promise((done) => setTimeout(done));
      since = performance.now();
    }
  }

  private *build(s: Sprint, set: SprintSet, assets: KitAssets, arena: ArenaView): Generator<void> {
    const rnd = createSeededRandom(Math.round(Math.abs(s.pieces.reduce((n, { def }) => n * 3 + def.from.at.z, 7) + s.guards.length * 131)));
    this.near = yield* Stage.build(set.outside(rnd), assets, true);
    this.past.add(this.near.group);
    const ice = set.meets(rnd);
    this.ice = { stage: yield* Stage.build(ice, assets, true), items: ice, lap: ice.map(() => NaN) };
    this.flow.add(this.ice.stage.group);
    this.last = yield* Stage.build(set.end(rnd), assets, true);
    this.end.add(this.last.group);
    const pens = { past: new Pen(assets.atlas), round: new Pen(assets.atlas), end: new Pen(assets.atlas) };
    yield* set.far(pens, rnd);
    for (const kind of ['past', 'round', 'end'] as const) for (const [surface, b] of pens[kind].buckets) {
      if (!b.index.length) continue;
      const mesh = new THREE.Mesh(bucketGeometry(b), assets.materials[surface === 'ground' ? 'main' : surface]);
      mesh.frustumCulled = false;
      this.owned.push(mesh.geometry);
      this[kind].add(mesh);
      yield;
    }
    if (s.chase) {
      const goes = decksOf(s), items = goes.map(({ solid }): Item => ({ key: `deck${solid}`, draw: arena.sketch(solid), at: arena.placeOf(solid) }));
      this.decks = { stage: yield* Stage.build(items, assets, true, undefined, arena.floor), items, goes, down: items.map(() => false), arena, stands: [...set.stands] };
      this.group.add(this.decks.stage.group);
    }
    // Item n is piece n; the stumps and the cases of what gives back health come after them.
    const things: Item[] = s.pieces.map(({ def }) => ({ key: def.look === 'plate' ? 'plate' : def.id, draw: (pen) => drawPiece(pen, def), at: new THREE.Matrix4() }));
    for (const { def } of s.pieces) if (def.curve === 'fall') things.push({ key: `stump.${def.id}`, draw: (pen) => stump(pen, def), at: spot(def.from.at.x, def.from.at.y, def.from.at.z) });
    for (const h of s.health) things.push({ key: 'health', draw: healthCase, at: spot(h.at.x, h.at.y + 0.02, h.at.z, FACES) });
    const first = things.length, own = set.loose(rnd);
    things.push(...own);
    const stage = (this.things = yield* Stage.build(things, assets, true));
    own.forEach((_, i) => stage.show(first + i, false));
    this.group.add(this.things.group);
    this.strips = yield* Stage.build(s.pieces.flatMap(({ def }) => [1, 0].map(() => ({ key: def.id, draw: (pen: Pen) => outline(pen, def), at: new THREE.Matrix4() }))), assets, false, this.danger);
    this.group.add(this.strips.group);
    s.pieces.forEach((_, i) => { this.strips.show(i * 2, false); this.strips.show(i * 2 + 1, false); });

    const light = (kind: keyof typeof this.lit, draw: (pen: Pen) => void, x = 0, y = 0, z = 0): void => {
      const pen = new Pen(assets.atlas);
      draw(pen);
      const mesh = new THREE.Mesh(bucketGeometry(pen.buckets.get('lamp')), this.go);
      mesh.position.set(x, y, z);
      this.owned.push(mesh.geometry);
      this.lit[kind].push(mesh);
      this.group.add(mesh);
    };
    light('gate', (pen) => set.lights(pen));
    for (const { hook } of s.ways) if (hook) light('hook', hookMark, hook.x - 0.08, hook.y - 0.4, hook.z);
    for (const h of s.health) light('health', healthCross, h.at.x, h.at.y + 0.02, h.at.z);
    if (s.ride) this.sea.open(set.shore, set.bow);
    this.stumps = new Map(things.flatMap(({ key }, i) => (key.startsWith('stump.') ? [[key.slice(6), i] as const] : [])));
    this.beats = set.beats(s, this.near, { put: (i, at) => stage.put(first + i, at), show: (i, on) => stage.show(first + i, on) }, this.fx, (at, amount, reach) => this.quake(at, amount, reach));
  }

  event(ev: SimEvent, _w: WorldView): void {
    if (!this.s) return;
    this.beats?.event(ev);
    if (ev.t === 'piece' && ev.stage === 'rests') this.land(ev.id);
    if (ev.t === 'pickup') { this.fx.sparks(ev.at, UP, 14, GO, 7); this.fx.flash(ev.at, GO, 40, 8, 0.3); }
  }

  sync(f: Frame): void {
    const { s } = this;
    if (!s) return;
    const now = f.w.tick + f.alpha, { ride } = this;
    if (s.ride) this.carry(rideAt(s.ride, now, ride), f);
    s.pieces.forEach((piece, i) => this.place(piece, i, now, ride, f));
    if (this.decks) this.crumble(now, s.chase.at);
    this.trailAt = f.time >= this.trailAt ? f.time + 0.05 : this.trailAt;
    const beat = 1 + 0.1 * Math.sin(f.time * 7);
    // Only once there is something to hook across: before that it is just a beam.
    const hookable = s.ways.findIndex((w) => w.hook);
    // And not right in front of the eye, where it would be all there is to see.
    for (const mesh of this.lit.hook) { mesh.visible = s.reached >= hookable - 3 && s.reached < hookable && mesh.position.distanceTo(f.camera.position) > 7; mesh.scale.set(1, beat, beat); }
    s.health.forEach((h, i) => { this.lit.health[i].visible = !h.taken && !(s.chase && h.at.x < s.chase.at); this.lit.health[i].rotation.y = FACES + Math.sin(f.time * 1.5) * 0.3; });
    this.beats?.sync(f, ride, now);
  }

  /** The ship stands still and the world goes by: only two matrices change. */
  private carry(ride: Readonly<RideNow>, f: Frame): void {
    const { x } = f.camera.position, { set } = this;
    this.past.position.x = -ride.gone;
    this.round.position.x = -(ride.gone % set.loop);
    this.end.position.x = -ride.offset;
    this.meet(set, ride, x);
    // About the player, so that leaning never lifts the dock beside them.
    this.outside.rotation.set(-ride.roll * LEAN * this.sway, 0, -ride.pitch * LEAN * this.sway);
    this.outside.position.set(x, 0, 0).sub(p.set(x, 0, 0).applyEuler(this.outside.rotation));
    this.sea.flow(ride.gone, clamp01(ride.speed / 24), x);
    // The closer it is to falling away under the player, the more it shakes.
    const { chase } = this.s, close = !chase || chase.from === null || chase.at >= chase.def.to ? 0 : clamp01(1 - (x - chase.at - 7) / 20);
    this.rumble(Math.max(ride.shake, 0.4 * close));
  }

  /** Ice comes up out of the haze ahead, goes by, and is sent round to the front again once it is well behind. */
  private meet(set: SprintSet, ride: Readonly<RideNow>, x: number): void {
    const { stage, items, lap } = this.ice, from = x - BEHIND + ride.gone, to = Math.min(from + set.loop, set.front - ride.offset + ride.gone);
    this.flow.position.x = -ride.gone;
    items.forEach(({ at }, i) => {
      const e = at.elements, n = Math.ceil((from - e[12]) / set.loop), here = e[12] + n * set.loop;
      // Not on land, and not behind the place where it all ends.
      const up = here < set.shore + 24 ? 0 : smooth(clamp01((to - here) / RISE));
      if (up === 1 && lap[i] === n) return;
      lap[i] = up === 1 ? n : NaN;
      stage.show(i, up > 0);
      if (up) stage.put(i, m.copy(at).multiply(grow.makeScale(1, up, 1)).setPosition(here, e[13], e[14]));
    });
  }

  /** The deck behind the player: each stretch tips over its far edge and drops into the sea with all that stands on it. */
  private crumble(now: number, at: number): void {
    const { stage, items, goes, down, arena, stands } = this.decks;
    for (let i = stands.length - 1; i >= 0; i--) if (stands[i].end <= at) arena.showEdge(stands.splice(i, 1)[0].name, false);
    goes.forEach(({ end, goneAt }, i) => {
      if (goneAt === null || down[i]) return;
      const t = (now - goneAt) / 60;
      if (t > SINKS) { down[i] = true; stage.show(i, false); return; }
      stage.put(i, this.tip(m.copy(items[i].at), end, t));
    });
  }
  private tip(at: THREE.Matrix4, end: number, t: number): THREE.Matrix4 {
    return at.premultiply(grow.makeTranslation(-end, 0, 0)).premultiply(grow.makeRotationZ(Math.min(1.3, TIPS * t * t))).premultiply(grow.makeTranslation(end, -DROPS * Math.max(0, t - 0.25) ** 2, 0));
  }

  private place(piece: Sprint['pieces'][number], i: number, now: number, ride: Readonly<RideNow>, f: Frame): void {
    const { def, movesAt, restsAt, goneAt } = piece, { pose } = this, { at } = poseOf(piece, now, pose), falls = def.curve === 'fall';
    if (goneAt !== null) {
      const t = (now - goneAt) / 60;
      this.things.show(i, t < SINKS);
      if (this.stumps.has(def.id)) this.things.show(this.stumps.get(def.id), false);
      if (t < SINKS) this.things.put(i, this.tip(m.makeRotationFromEuler(e.set(pose.pitch, pose.yaw, pose.roll)).setPosition(at.x, at.y, at.z), at.x + def.size.x / 2, t));
      return;
    }
    let { pitch, roll } = pose;
    if (falls) {
      const over = Math.sign(def.to.pitch - def.from.pitch);
      if (movesAt === null || now < movesAt) {
        // It works itself loose: a tremble while the ship runs, and a lean once it is about to go.
        const loose = movesAt === null ? 0.25 : 1;
        pitch += over * (0.012 * Math.sin(f.time * 9 + i * 2) * (ride.shake + 0.1) + (movesAt === null ? 0 : 0.03)) * loose;
        roll += 0.01 * Math.sin(f.time * 13 + i) * ride.shake;
      } else if (now >= restsAt) {
        const t = (now - restsAt) / 60;
        pitch -= over * BOUNCE * Math.abs(Math.sin(t * 8)) * Math.exp(-4.5 * t);
      } else this.topple(def, pitch, over, clamp01((now - movesAt) / (restsAt - movesAt)), f);
      this.warn(def, i, movesAt === null || now >= restsAt ? 0 : clamp01((now - movesAt + def.wait * 60) / (restsAt - movesAt + def.wait * 60)));
    }
    this.things.put(i, m.makeRotationFromEuler(e.set(pitch, pose.yaw, roll)).setPosition(at.x, at.y, at.z));
  }

  /** On its way down it drags its stays along until they part, and sheds snow over the place where it will land. */
  private topple(def: PieceDef, pitch: number, over: number, t: number, f: Frame): void {
    const { at } = def.from, tall = def.size.y;
    p.set(at.x, at.y + Math.cos(pitch) * tall, at.z + Math.sin(pitch) * tall);
    for (const s of [-1, 1]) this.fx.grapple(p, q.set(at.x + s * 5, at.y + 0.2, at.z - over * 0.5), t, 0x10202c, 0.05);
    if (f.time < this.trailAt) return;
    const k = 0.4 + 0.6 * ((f.time * 7.3) % 1);
    this.fx.shed(q.set(at.x, at.y + Math.cos(pitch) * tall * k, at.z + Math.sin(pitch) * tall * k), 0.55);
  }

  /** The outline of where it lands, and a second one that grows until it fills the first: then it is there. */
  private warn({ to, size }: PieceDef, i: number, t: number): void {
    for (const k of [0, 1]) {
      this.strips.show(i * 2 + k, t > 0);
      if (t <= 0) continue;
      const s = k ? Math.max(0.06, t) * 0.94 : 1;
      this.strips.put(i * 2 + k, m.compose(p.set(to.at.x, to.at.y - size.x / 2 + 0.07 + k * 0.02, to.at.z + (Math.sin(to.pitch) * size.y) / 2), turn, scale.set(s, 1, s)));
    }
  }

  private land(id: string): void {
    const def = this.s.pieces.find((x) => x.def.id === id)?.def, { fx } = this;
    if (def?.curve !== 'fall') return;
    const { at, pitch } = def.to, over = Math.sin(pitch), floor = at.y - def.size.x / 2;
    for (let k = 1; k <= 5; k++) {
      p.set(at.x, floor + 0.1, at.z + over * def.size.y * (k / 5));
      fx.dust(p, 1.5, 6);
      if (k % 2) { fx.sparks(p, UP, 9, 0xffc93a, 11); fx.debris(p, UP, 4, 0.22, 8, floor); }
    }
    fx.groundCrack(p.set(at.x, floor + 0.02, at.z + over * def.size.y * 0.75), 4, 20);
    this.quake(p, 0.8, 60);
  }

  /** Takes it all down. The sea stays, unseen, for the next time. */
  private strike(): void {
    for (const st of [this.near, this.ice?.stage, this.last, this.decks?.stage, this.things, this.strips]) st?.dispose();
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
    for (const kind of Object.values(this.lit)) { for (const mesh of kind) mesh.removeFromParent(); kind.length = 0; }
    for (const g of [this.past, this.round, this.end, this.flow]) g.clear();
    this.near = this.ice = this.last = this.decks = this.things = this.strips = this.beats = this.s = null;
    this.sea.mesh.visible = false;
    this.trailAt = 0;
    Object.assign(this.ride, newRide());
    this.rumble(0);
  }

  dispose(): void {
    this.strike();
    this.sea.dispose();
    this.go.dispose();
    this.danger.dispose();
    this.group.removeFromParent();
  }
}

/** A frame on the deck, as wide and as long as the thing that will lie there. */
export function outline(pen: Pen, { size }: Pick<PieceDef, 'size'>): void {
  const x = size.x / 2 + 0.25, z = size.y / 2, t = 0.22;
  pen.ink('lamp');
  pen.one(() => {
    for (const s of [1, -1]) {
      pen.quad([s * x - t / 2, 0, z], [s * x + t / 2, 0, z], [s * x + t / 2, 0, -z], [s * x - t / 2, 0, -z]);
      pen.quad([-x, 0, s * z + t / 2], [x, 0, s * z + t / 2], [x, 0, s * z - t / 2], [-x, 0, s * z - t / 2]);
    }
  });
}
