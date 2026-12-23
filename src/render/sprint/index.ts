import * as THREE from 'three';
import type { SimEvent } from '../../game/core/events';
import type { WorldView } from '../../game/core/world';
import { createSeededRandom } from '../../game/random';
import { newRide, rideAt, type RideNow, type Sprint } from '../../game/sprint';
import type { Fx } from '../fx';
import { inkMaterial } from '../ink';
import type { KitAssets } from '../kits';
import type { ArenaPlan } from '../kits/types';
import type { ArenaOptions, ArenaView, SetDressing } from '../kits/arena';
import type { HorizonColossus } from '../kits/graveyard/colossus';
import { bucketGeometry, Pen } from '../kits/pen';
import { clamp01, type Frame, type ViewPart } from '../part';
import { BOILOVER } from './boilover';
import { Crumble, looseIn } from './crumble';
import { EXPRESS } from './express';
import { FloodView } from './flood';
import { FOOTSTEPS } from './footsteps';
import { LAUNCH } from './launch';
import { GO, healthCase, healthCross, hookMark } from './marks';
import { Pieces } from './pieces';
import type { Beats, Movable, Quake, SprintSet } from './set';
import { spot, type Item } from './stage';
import { Outside } from './travel';

export { outline } from './pieces';

/** One set per sprint, by its id. What a set can have: set.ts. */
const SETS: Record<string, SprintSet> = { 'shipyard.launch': LAUNCH, 'refinery.boilover': BOILOVER, 'skycity.express': EXPRESS, 'graveyard.footsteps': FOOTSTEPS };
/** Longest stretch of building between two breaths, in milliseconds. */
const SLICE = 10;
/** The ring that means "this is about to hit you" everywhere else in the game has this colour too. */
const DANGER = 0xff4a1c;
/** What is to be picked up faces those who come along the way. */
const FACES = Math.PI / 2;
const UP = { x: 0, y: 1, z: 0 };
/** Closer than this, in metres, a case with health is not drawn. */
const IN_THE_WAY = 2.6;
const NOTHING: Movable = { put: () => {}, show: () => {} };

/** The stretch before a boss: what falls, what is to be picked up and hooked, what rises, and the world outside. */
export class SprintView implements ViewPart {
  readonly group = new THREE.Group();
  /** 0..1 from the settings: how much the horizon leans. */
  sway = 1;
  quake: Quake = () => {};
  /** Shakes the view for as long as it goes on: 0..1, every frame. */
  rumble: (amount: number) => void = () => {};
  /** A boss that only the picture moves has put a foot down. */
  tread: (who: number, at: { x: number; y: number; z: number }) => void = () => {};
  private readonly outside = new Outside();
  private readonly flood = new FloodView();
  private s: Sprint | null = null;
  /** Where the cases with health begin on the stage of the pieces. */
  private cases = 0;
  private crumble: Crumble | null = null;
  private pieces: Pieces | null = null;
  private beats: Beats | null = null;
  private readonly owned: { dispose(): void }[] = [];
  private readonly lit: Record<'gate' | 'hook' | 'health', THREE.Mesh[]> = { gate: [], hook: [], health: [] };
  private readonly go = inkMaterial('glow', { color: GO, core: 1, fog: 0 });
  private readonly danger = inkMaterial('glow', { color: DANGER, core: 1, fog: 0 });
  private readonly ride = newRide();
  private readonly lean = { roll: 0, pitch: 0 };

  constructor(private readonly fx: Fx) {
    this.outside.group.add(this.flood.pool.mesh);
    this.group.add(this.outside.group);
  }

  /** What the arena is dressed in instead of its biome's backdrop. Null for a sprint without a set. */
  static dressing(s: { id: string } | null, plan: ArenaPlan): SetDressing | undefined {
    return s ? SETS[s.id]?.dressing(plan) : undefined;
  }

  /** What the arena leaves out, because it is drawn here. */
  static leaves(s: Sprint, plan: ArenaPlan): Pick<ArenaOptions, 'loose'> {
    return SETS[s.id] ? { loose: looseIn(s, plan, SETS[s.id]) } : {};
  }

  /** Builds it behind the curtain, in slices. Null takes the last one down. */
  async load(s: Sprint | null, assets: KitAssets, arena: ArenaView, horizon: HorizonColossus | null): Promise<void> {
    this.strike();
    const set = s && SETS[s.id];
    if (!set) return;
    let since = performance.now();
    for (const _ of this.build(s, set, assets, arena, horizon)) {
      if (performance.now() - since < SLICE) continue;
      await new Promise((done) => setTimeout(done));
      since = performance.now();
    }
    this.s = s;
  }

  private *build(s: Sprint, set: SprintSet, assets: KitAssets, arena: ArenaView, horizon: HorizonColossus | null): Generator<void> {
    const rnd = createSeededRandom(Math.round(Math.abs(s.pieces.reduce((n, { def }) => n * 3 + def.from.at.z, 7) + s.guards.length * 131)));
    yield* this.outside.build(set, assets, rnd, arena.plan);
    if (set.flood) yield* this.flood.build(set.flood, s, arena.plan, assets);
    this.crumble = yield* Crumble.build(s, set, assets, arena);
    // With the pieces: the cases of what gives back health, and what only the beats use.
    const own = set.loose?.(rnd, arena.plan) ?? [], quake: Quake = (at, amount, reach) => this.quake(at, amount, reach);
    const cases = s.health.map((h): Item => ({ key: 'health', draw: healthCase, at: spot(h.at.x, h.at.y + 0.02, h.at.z, FACES) }));
    const { pieces, first } = yield* Pieces.build(s, set, [...cases, ...own], assets, this.danger, this.fx, quake), { stage } = pieces, mine = first + cases.length;
    this.pieces = pieces; this.cases = first;
    own.forEach((_, i) => stage.show(mine + i, false));
    this.group.add(this.crumble.stage.group, stage.group, pieces.strips.group);

    const light = (kind: keyof typeof this.lit, draw: (pen: Pen) => void, x = 0, y = 0, z = 0): void => {
      const pen = new Pen(assets.atlas);
      draw(pen);
      const mesh = new THREE.Mesh(bucketGeometry(pen.buckets.get('lamp')), this.go);
      mesh.position.set(x, y, z);
      this.owned.push(mesh.geometry);
      this.lit[kind].push(mesh);
      this.group.add(mesh);
    };
    light('gate', (pen) => set.lights(pen, arena.plan));
    for (const { hook } of s.ways) if (hook) light('hook', hookMark, hook.x - 0.08, hook.y - 0.4, hook.z);
    for (const h of s.health) light('health', healthCross, h.at.x, h.at.y + 0.02, h.at.z);
    this.beats = set.beats({
      s, near: this.outside.near ?? NOTHING, loose: { put: (i, at) => stage.put(mine + i, at), show: (i, on) => stage.show(mine + i, on) },
      fx: this.fx, quake, horizon, tread: (at) => this.tread(s.cameos[0]?.who ?? 0, at), pool: set.flood ? this.flood.pool : null, lean: this.lean,
      gate: (on) => { arena.showDoors(on); for (const mesh of this.lit.gate) mesh.visible = on; },
    });
  }

  event(ev: SimEvent, _w: WorldView): void {
    if (!this.s) return;
    this.beats.event(ev);
    if (ev.t === 'piece' && ev.stage === 'rests') this.pieces.land(ev.id);
    if (ev.t === 'pickup') { this.fx.sparks(ev.at, UP, 14, GO, 7); this.fx.flash(ev.at, GO, 40, 8, 0.3); }
  }

  sync(f: Frame): void {
    const { s, ride } = this;
    if (!s) return;
    const now = f.w.tick + f.alpha, { position } = f.camera;
    if (s.ride) this.outside.carry(rideAt(s.ride, now, ride), position.x);
    this.outside.lean(s.ride ? ride : this.lean, this.sway, position);
    this.rumble(Math.max(ride.shake, 0.4 * this.closeness(position)));
    this.flood.sync(s, now, f.time);
    this.pieces.sync(f, now, ride);
    this.crumble.sync(now);
    this.mark(f);
    this.beats.sync(f, ride, now);
  }

  /** 0..1: the closer what drives the player on is, the more it shakes. */
  private closeness({ x, y }: THREE.Vector3): number {
    const { chase: c } = this.s;
    if (!c || c.from === null || c.at >= c.def.to) return 0;
    return c.def.way === 'along' ? clamp01(1 - (x - c.at - 7) / 20) : clamp01(1 - (y - c.at - c.surge - 4) / 9);
  }

  /** The green marks. */
  private mark(f: Frame): void {
    const { s, lit } = this, { chase } = s, beat = 1 + 0.1 * Math.sin(f.time * 7), hookable = s.ways.findIndex((w) => w.hook);
    // Only once there is something to hook across: before that it is just a beam. And not right in front of the eye, where it would be all there is to see.
    for (const mesh of lit.hook) { mesh.visible = s.reached >= hookable - 3 && s.reached < hookable && mesh.position.distanceTo(f.camera.position) > 7; mesh.scale.set(1, beat, beat); }
    s.health.forEach((h, i) => {
      // They stand on the running line: whoever does not need one runs through it, and must not see nothing but a green cross.
      const near = Math.hypot(h.at.x - f.camera.position.x, h.at.z - f.camera.position.z) < IN_THE_WAY;
      this.pieces.stage.show(this.cases + i, !near);
      lit.health[i].visible = !near && !h.taken && !(chase?.def.way === 'along' && h.at.x < chase.at); lit.health[i].rotation.y = FACES + Math.sin(f.time * 1.5) * 0.3;
    });
  }

  /** Takes it all down, but for what every sprint uses. */
  private strike(): void {
    this.outside.strike();
    this.flood.strike();
    this.crumble?.stage.dispose();
    this.pieces?.dispose();
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
    for (const kind of Object.values(this.lit)) { for (const mesh of kind) mesh.removeFromParent(); kind.length = 0; }
    this.crumble = this.pieces = this.beats = this.s = null;
    this.lean.roll = this.lean.pitch = 0;
    Object.assign(this.ride, newRide() satisfies RideNow);
    this.rumble(0);
  }

  dispose(): void {
    this.strike();
    this.outside.dispose();
    this.flood.dispose();
    this.go.dispose();
    this.danger.dispose();
    this.group.removeFromParent();
  }
}
