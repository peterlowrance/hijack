// The world outside: it leans with the place, and goes past it if that travels. The place itself never moves.
import * as THREE from 'three';
import type { RideNow } from '../../game/sprint';
import type { KitAssets } from '../kits';
import { bucketGeometry, Pen } from '../kits/pen';
import { AIR } from '../kits/skycity/air';
import type { ArenaPlan } from '../kits/types';
import { clamp01, smooth } from '../part';
import { Sea } from './sea';
import type { Movable, SprintSet, Travels } from './set';
import { Stage, type Item } from './stage';

/** Share of the lean that the world outside shows. All of it would put the sea over the bow. */
const LEAN = 0.6;
/** Metres behind the player and ahead of them between which what it meets is there, and over how many it rises out of the haze. */
const BEHIND = 110, RISE = 60;
const m = new THREE.Matrix4(), p = new THREE.Vector3(), grow = new THREE.Matrix4();

export class Outside {
  readonly group = new THREE.Group();
  /** The items of what is left behind, for the beats. */
  near: Movable | null = null;
  private readonly sea = new Sea();
  /** What goes by; what it meets, over and over; where it ends up. `still` only leans. */
  private readonly past = new THREE.Group();
  private readonly round = new THREE.Group();
  private readonly end = new THREE.Group();
  private readonly flow = new THREE.Group();
  readonly still = new THREE.Group();
  private set: Travels | null = null;
  /** `lap`: which time round each item is drawn at. NaN while it is on its way up. */
  private met: { stage: Stage; items: readonly Item[]; lap: number[] } | null = null;
  private readonly stages: Stage[] = [];
  private readonly owned: { dispose(): void }[] = [];

  constructor() {
    this.group.add(this.past, this.round, this.end, this.flow, this.still, this.sea.mesh);
  }

  *build({ travels, skyline }: SprintSet, assets: KitAssets, rnd: () => number, plan: ArenaPlan): Generator<void> {
    this.set = travels ?? null;
    const weld = (pen: Pen, to: THREE.Group): void => {
      for (const [surface, b] of pen.buckets) {
        if (!b.index.length) continue;
        const mesh = new THREE.Mesh(bucketGeometry(b), assets.materials[surface === 'ground' ? 'main' : surface]);
        mesh.frustumCulled = false;
        this.owned.push(mesh.geometry);
        to.add(mesh);
      }
    };
    if (skyline) {
      const pen = new Pen(assets.atlas);
      yield* skyline(pen, rnd, plan);
      weld(pen, this.still);
      yield;
    }
    if (!travels) return;
    const near = yield* Stage.build(travels.outside(rnd), assets, true);
    this.past.add(near.group);
    this.near = near;
    const items = travels.meets(rnd), stage = yield* Stage.build(items, assets, true);
    this.met = { stage, items, lap: items.map(() => NaN) };
    this.flow.add(stage.group);
    const last = yield* Stage.build(travels.end(rnd), assets, true);
    this.end.add(last.group);
    this.stages.push(near, stage, last);
    const pens = { past: new Pen(assets.atlas), round: new Pen(assets.atlas), end: new Pen(assets.atlas) };
    yield* travels.far(pens, rnd);
    for (const kind of ['past', 'round', 'end'] as const) { weld(pens[kind], this[kind]); yield; }
    if (travels.sea) this.sea.open(travels.shore, travels.sea.bow);
  }

  /** Leans about the player, so that it never lifts what is right beside them. */
  lean({ roll, pitch }: { roll: number; pitch: number }, sway: number, { x, y, z }: THREE.Vector3): void {
    const { group } = this;
    if (!roll && !pitch) { group.rotation.set(0, 0, 0); group.position.set(0, 0, 0); return; }
    group.rotation.set(-roll * LEAN * sway, 0, -pitch * LEAN * sway);
    if (this.set) { y = 0; z = 0; }
    group.position.set(x, y, z).sub(p.set(x, y, z).applyEuler(group.rotation));
  }

  /** The place stands still and the world goes by: only a few matrices change. */
  carry(ride: Readonly<RideNow>, x: number): void {
    const { set } = this;
    if (!set) return;
    this.past.position.x = -ride.gone;
    this.round.position.x = -(ride.gone % set.loop);
    this.end.position.x = -ride.offset;
    this.meet(set, ride, x);
    AIR.value.set(x, ride.gone);
    if (set.sea) this.sea.flow(ride.gone, clamp01(ride.speed / 24), x);
  }

  /** It comes up out of the haze ahead, goes by, and is sent round to the front again once it is well behind. */
  private meet(set: Travels, ride: Readonly<RideNow>, x: number): void {
    const { stage, items, lap } = this.met, from = x - BEHIND + ride.gone, to = Math.min(from + set.loop, set.front - ride.offset + ride.gone);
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

  /** Takes it all down. The sea stays, unseen, for the next time. */
  strike(): void {
    for (const s of this.stages) s.dispose();
    for (const o of this.owned) o.dispose();
    this.stages.length = this.owned.length = 0;
    for (const g of [this.past, this.round, this.end, this.flow, this.still]) g.clear();
    this.met = this.near = this.set = null;
    this.sea.mesh.visible = false;
    AIR.value.set(0, 0);
  }

  dispose(): void { this.strike(); this.sea.dispose(); }
}
