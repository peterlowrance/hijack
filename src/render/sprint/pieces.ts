// The big things that move once: how they tremble, topple, land and lie there, whatever they look like.
import * as THREE from 'three';
import type { PieceDef } from '../../game/core/types';
import { newPose, poseOf, type RideNow, type Sprint } from '../../game/sprint';
import type { Fx } from '../fx';
import type { KitAssets } from '../kits';
import type { Pen } from '../kits/pen';
import { clamp01, type Frame } from '../part';
import { going, SINKS } from './crumble';
import type { Quake, SprintSet } from './set';
import { spot, Stage, type Item } from './stage';

/** A fallen piece bounces this far, and is still after about a second. */
const BOUNCE = 0.07;
const UP = { x: 0, y: 1, z: 0 };
const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), q = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion();

/** One that comes down flat on a floor, so that its outline there says where not to stand. */
const flat = ({ curve, to }: PieceDef): boolean => curve === 'fall' && Math.abs(Math.cos(to.pitch)) < 0.1;
/** A point on its axis, `metres` from its foot. */
function along(o: THREE.Vector3, { at, yaw }: PieceDef['from'], pitch: number, metres: number): THREE.Vector3 {
  const out = Math.sin(pitch) * metres;
  return o.set(at.x + Math.sin(yaw) * out, at.y + Math.cos(pitch) * metres, at.z + Math.cos(yaw) * out);
}

/** Item n of the stage is piece n; the stumps come after them, and then whatever else the caller has. */
export class Pieces {
  private readonly pose = newPose();
  private trailAt = 0;
  private constructor(private readonly s: Sprint, readonly stage: Stage, readonly strips: Stage, private readonly stumps: ReadonlyMap<string, number>, private readonly fx: Fx, private readonly quake: Quake) {
    s.pieces.forEach((_, i) => { strips.show(i * 2, false); strips.show(i * 2 + 1, false); });
  }

  static *build(s: Sprint, set: SprintSet, more: readonly Item[], assets: KitAssets, danger: THREE.Material, fx: Fx, quake: Quake): Generator<void, { pieces: Pieces; first: number }> {
    const draw = (def: PieceDef) => (pen: Pen): void => { if (set.pieces[def.look]) set.pieces[def.look](pen, def); else console.warn(`${def.id}: nothing drawn for a piece called ${def.look}`); };
    const same = new Map<string, string>(), key = ({ look, size: { x, y, z }, id, curve }: PieceDef): string => (curve === 'fall' ? id : same.get(`${look}${x},${y},${z}`) ?? (same.set(`${look}${x},${y},${z}`, id), id));
    const items: Item[] = s.pieces.map(({ def }) => ({ key: key(def), draw: draw(def), at: new THREE.Matrix4() })), stumps = new Map<string, number>();
    if (set.stump) for (const { def } of s.pieces) if (def.curve === 'fall') { stumps.set(def.id, items.length); items.push({ key: `stump.${def.id}`, draw: (pen) => set.stump(pen, def), at: spot(def.from.at.x, def.from.at.y, def.from.at.z) }); }
    const first = items.length;
    items.push(...more);
    const stage = yield* Stage.build(items, assets, set.winds ? 'taken' : true);
    const strips = yield* Stage.build(s.pieces.flatMap(({ def }) => [1, 0].map(() => ({ key: def.id, draw: (pen: Pen) => outline(pen, def), at: new THREE.Matrix4() }))), assets, false, danger);
    return { pieces: new Pieces(s, stage, strips, stumps, fx, quake), first };
  }

  sync(f: Frame, now: number, ride: Readonly<RideNow>): void {
    this.s.pieces.forEach((piece, i) => this.place(piece, i, now, ride, f));
    if (f.time >= this.trailAt) this.trailAt = f.time + 0.05;
  }

  private place(piece: Sprint['pieces'][number], i: number, now: number, ride: Readonly<RideNow>, f: Frame): void {
    const { def, movesAt, restsAt, goneAt } = piece, { pose, stage } = this, { at } = poseOf(piece, now, pose), falls = def.curve === 'fall' && def.solid !== 'before';
    if (goneAt !== null) {
      const t = (now - goneAt) / 60;
      stage.show(i, t < SINKS);
      if (this.stumps.has(def.id)) stage.show(this.stumps.get(def.id), false);
      if (t < SINKS) stage.put(i, going(m.makeRotationFromEuler(e.set(pose.pitch, pose.yaw, pose.roll)).setPosition(at.x, at.y, at.z), this.s.chase.def.way, at.x + def.size.x / 2, t, i));
      return;
    }
    let { pitch, roll } = pose;
    if (falls) {
      const over = Math.sign(def.to.pitch - def.from.pitch);
      if (movesAt === null || now < movesAt) {
        // It works itself loose: a tremble while the place shakes, and a lean once it is about to go.
        const loose = movesAt === null ? 0.25 : 1;
        pitch += over * (0.012 * Math.sin(f.time * 9 + i * 2) * (ride.shake + 0.1) + (movesAt === null ? 0 : 0.03)) * loose;
        roll += 0.01 * Math.sin(f.time * 13 + i) * ride.shake;
      } else if (now >= restsAt) {
        const t = (now - restsAt) / 60;
        pitch -= over * BOUNCE * Math.min(1, 14 / def.size.y) * Math.abs(Math.sin(t * 8)) * Math.exp(-4.5 * t);
      } else if (flat(def)) this.topple(def, pitch, over, clamp01((now - movesAt) / (restsAt - movesAt)), f);
      if (flat(def)) this.warn(def, i, movesAt === null || now >= restsAt ? 0 : clamp01((now - movesAt + def.wait * 60) / (restsAt - movesAt + def.wait * 60)));
    }
    stage.put(i, m.makeRotationFromEuler(e.set(pitch, pose.yaw, roll)).setPosition(at.x, at.y, at.z));
  }

  /** On its way down it drags its stays along until they part, and sheds what lay on it over the place where it will land. */
  private topple({ from, size: { y: tall } }: PieceDef, pitch: number, over: number, t: number, f: Frame): void {
    const c = Math.cos(from.yaw), s = Math.sin(from.yaw);
    along(p, from, pitch, tall);
    for (const k of [-1, 1]) this.fx.grapple(p, q.set(from.at.x + k * 5 * c - over * 0.5 * s, from.at.y + 0.2, from.at.z - k * 5 * s - over * 0.5 * c), t, 0x10202c, 0.05);
    if (f.time < this.trailAt) return;
    this.fx.shed(along(q, from, pitch, tall * (0.4 + 0.6 * ((f.time * 7.3) % 1))), 0.55);
  }

  /** The outline of where it lands, and a second one that grows until it fills the first: then it is there. */
  private warn({ to, size }: PieceDef, i: number, t: number): void {
    for (const k of [0, 1]) {
      this.strips.show(i * 2 + k, t > 0);
      if (t <= 0) continue;
      const s = k ? Math.max(0.06, t) * 0.94 : 1;
      along(p, to, to.pitch, size.y / 2).y = to.at.y - size.z / 2 + 0.07 + k * 0.02;
      this.strips.put(i * 2 + k, m.compose(p, turn.setFromEuler(e.set(0, to.yaw, 0)), scale.set(s, 1, s)));
    }
  }

  /** One of them has come to rest: dust, sparks and rubble all along it. */
  land(id: string): void {
    const def = this.s.pieces.find((x) => x.def.id === id)?.def, { fx } = this;
    if (def?.curve !== 'fall' || def.solid === 'before') return;
    const { to, size } = def, low = size.z / 2;
    for (let k = 1; k <= 5; k++) {
      along(p, to, to.pitch, size.y * (k / 5));
      const floor = p.y - low;
      p.y = floor + 0.1;
      fx.dust(p, 1.5, 6);
      if (k % 2) { fx.sparks(p, UP, 9, 0xffc93a, 11); fx.debris(p, UP, 4, 0.22, 8, floor); }
    }
    along(p, to, to.pitch, size.y * 0.75);
    p.y += 0.02 - low;
    if (flat(def)) fx.groundCrack(p, 4, 20);
    this.quake(p, 0.8, 60);
  }

  dispose(): void { this.stage.dispose(); this.strips.dispose(); }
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
