// The Colossus as it is seen from the ground: how it walks. It keeps up with the player, not with a clock: it is always ahead,
// closer with every leg, and at the end one of its feet comes down on the road. Feet stand still while they stand.
import * as THREE from 'three';
import { COMES_DOWN, STAMPED } from '../../../game/content/sprints/graveyard.footsteps';
import type { HorizonColossus } from '../../kits/graveyard/colossus';
import { boss, plated, slots, type Rnd } from '../../kits/graveyard/steel';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth } from '../../part';

/** Where its feet stand beside and before its middle, in metres at the size it has here. */
const BESIDE = 23.75, BEFORE = 30.8;
/** Its way, seen from above with the player going towards +x: where it comes from, a bend, and where it is when its foot comes down. */
const FROM = [60, -165], BEND = [190, -105], OVER = [160, -36], LAST = -0.2;
/** Metres a second: strolling when nobody hurries it, at most, and once its foot is down, until the player is through and after that. */
const SPEED = { least: 2.2, most: 11, waits: 2.6, goes: 9 } as const;
/** Metres a foot may fall behind before it is lifted, seconds it is in the air, and how high it goes. */
const STRIDE = 17, SWING = 1.5, LIFT = 15;
/** This far behind, two feet go at a time and faster: somebody is in a hurry, and a leg only reaches so far. */
const LATE = 30;
/** The leg that comes down on the road is that of the front pair on the player's side. */
const LEGS = [[1, 1], [-1, -1], [-1, 1], [1, -1]] as const;
/** The bottom of its foot when the claws are on the ground: the drum in the middle hangs lower. */
export const DRUM = STAMPED.deep - STAMPED.sole;

/** `shut`: the one on the road has gone all the way down, behind whoever has just got through under it. */
export interface Tread { x: number; y: number; z: number; leg: number; shut?: boolean }

export class Giant {
  /** Where each foot is, and which way it all faces. */
  readonly feet = LEGS.map(() => new THREE.Vector3());
  readonly near: number;
  yaw = 0;
  /** How far it sinks into its knees right now, at its own size. */
  sway = 0;
  readonly at = new THREE.Vector3();
  private readonly swings = LEGS.map(() => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), lifts: 0, lands: -1 }));
  /** 0..1 along the way to where it stamps, and metres beyond. */
  private k = 0; private beyond = 0;
  private stampFrom: number | null = null;
  private dips = 0;
  /** Since when it has been on its way down through what held it up. */
  private shutAt: number | null = null; private closed = false;
  private readonly length: number;

  /** `s`: +1, or -1 mirrored. */
  constructor(private readonly horizon: HorizonColossus, private readonly s: number, private readonly treads: (t: Tread) => void) {
    this.near = LEGS.findIndex(([x, z]) => z > 0 && x === -s);
    this.length = Math.hypot(OVER[0] - FROM[0], OVER[1] - FROM[1]);
    LEGS.forEach((_, i) => horizon.bare(i));
    this.place();
    // In the middle of a stride, no two feet alike.
    LEGS.forEach((_, i) => this.ideal(i, [5, -7, -11, 9][i], this.feet[i]));
  }

  /** Point `k` of the way, and the heading there. */
  private place(): void {
    const { k, s } = this, a = 1 - k, q = (n: 0 | 1): number => a * a * FROM[n] + 2 * a * k * BEND[n] + k * k * OVER[n];
    const dx = a * (BEND[0] - FROM[0]) + k * (OVER[0] - BEND[0]), dz = a * (BEND[1] - FROM[1]) + k * (OVER[1] - BEND[1]), turn = k < 1 ? Math.atan2(dx, dz) : LAST;
    this.at.set(q(0) + Math.sin(LAST) * this.beyond, 0, s * (q(1) + Math.cos(LAST) * this.beyond));
    this.yaw = s > 0 ? turn : Math.PI - turn;
  }
  /** Where a foot would stand if the body never moved, `ahead` metres further on. */
  private ideal(leg: number, ahead: number, o: THREE.Vector3): THREE.Vector3 {
    const x = LEGS[leg][0] * BESIDE, z = LEGS[leg][1] * BEFORE + ahead, c = Math.cos(this.yaw), n = Math.sin(this.yaw);
    return o.set(this.at.x + x * c + z * n, 0, this.at.z - x * n + z * c);
  }

  /** `progress`: how far the player is on the way to the bank from where the foot can be seen. `drop`: height of the foot over the road, null before it is set off. */
  step(time: number, dt: number, progress: number, since: number | null, through: boolean): void {
    const { feet, swings, near } = this, landed = since !== null && since >= COMES_DOWN.after;
    if (since === null) this.k = Math.min(0.955, this.k + (Math.max(SPEED.least, Math.min(SPEED.most, (progress - this.k) * this.length * 0.5)) * dt) / this.length);
    else if (!landed) { this.stampFrom ??= this.k; this.k = this.stampFrom + (1 - this.stampFrom) * smooth(clamp01(since / COMES_DOWN.after)); }
    else { this.k = 1; this.beyond += (through ? SPEED.goes : SPEED.waits) * dt; }
    this.place();
    feet.forEach((foot, i) => {
      const w = swings[i];
      if (i === near && since !== null && !landed) { this.stamp(foot, w, since); return; }
      if (i === near && landed && w.lands === Infinity) { w.lands = -1; foot.set(STAMPED.foot, 0, 0); this.dips = 3.4; this.treads({ x: foot.x, y: 0, z: 0, leg: i }); return; }
      if (i === near && landed && through && !this.shuts(time, foot, i)) return;
      if (w.lands < time) {
        if (foot.y > 0) { foot.copy(w.to); this.dips = Math.max(this.dips, 1.6); this.treads({ x: foot.x, y: 0, z: foot.z, leg: i }); }
        return;
      }
      const t = clamp01((time - w.lifts) / (w.lands - w.lifts));
      foot.lerpVectors(w.from, w.to, smooth(clamp01(t * 1.15)));
      // Up slowly, and down like something that heavy.
      foot.y = Math.max(0.01, LIFT * (t < 0.55 ? smooth(t / 0.55) : 1 - ((t - 0.55) / 0.45) ** 2));
    });
    this.stride(time, since, landed, through);
    this.dips *= Math.exp(-2.2 * dt);
    this.sway = Math.sin(time * 0.7) * 0.5 - this.dips;
    this.horizon.stand(this.at.x, this.at.z, this.yaw, this.sway, feet, time);
  }

  /** The way under it closes as soon as the player is out. True once that is over and it may walk on. */
  private shuts(time: number, foot: THREE.Vector3, leg: number): boolean {
    this.shutAt ??= time;
    const t = time - this.shutAt;
    if (t > SHUT.stays) return true;
    foot.y = -STAMPED.sole * Math.min(1, (t / SHUT.seconds) ** 2);
    if (t < SHUT.seconds || this.closed) return false;
    this.closed = true; this.dips = 3;
    this.treads({ x: foot.x, y: -STAMPED.deep, z: 0, leg, shut: true });
    return false;
  }
  /** It grinds whoever lies about under it. */
  grind(): void { this.dips = Math.max(this.dips, 1.2); }

  /** The one that is furthest behind goes next, one at a time unless it is late. */
  private stride(time: number, since: number | null, landed: boolean, through: boolean): void {
    const c = Math.cos(this.yaw), n = Math.sin(this.yaw);
    const busy = this.swings.filter((w) => w.lands >= time && w.lands < Infinity).length;
    if (busy > 1) return;
    let last = -1, far = busy ? LATE : STRIDE;
    this.feet.forEach((foot, i) => {
      if (this.swings[i].lands >= time) return;
      if (i === this.near && since !== null && !(landed && through && time - (this.shutAt ?? time) > SHUT.stays)) return;
      this.ideal(i, 0, at);
      const behind = (at.x - foot.x) * n + (at.z - foot.z) * c;
      if (behind > (i === this.near && landed ? 0 : far)) { far = i === this.near && landed ? Infinity : behind; last = i; }
    });
    if (last < 0) return;
    const w = this.swings[last];
    w.from.copy(this.feet[last]);
    this.ideal(last, STRIDE * 0.95, w.to);
    w.lifts = time; w.lands = time + SWING * (far > LATE && far < Infinity ? 0.6 : 1);
    this.feet[last].y = 0.01;
  }

  /** The one you see coming: over to the road in a high bow, there it hangs, goes up a little, and then straight down. */
  private stamp(foot: THREE.Vector3, w: Giant['swings'][number], since: number): void {
    const { over, waits, slam, hangs, up, bow } = STAMP, down = COMES_DOWN.after - slam;
    if (w.lands !== Infinity) { w.from.copy(foot); w.lands = Infinity; }
    const t = clamp01(since / over), k = smooth(t), high = w.from.y + (hangs - w.from.y) * k + bow * Math.sin(Math.PI * t);
    foot.set(w.from.x + (STAMPED.foot - w.from.x) * k, since < down ? high + (up - hangs) * smooth(clamp01((since - waits) / (down - waits))) : up * (1 - ((since - down) / slam) ** 2), w.from.z * (1 - k));
  }
}
/**
 * Seconds until it is over the road, until it goes up (the name of the boss is off the screen by then) and for the blow itself, how high it hangs there and is raised to, and how much higher its way
 * there goes. Lower than what the simulation drops, or it would hang above the picture of everybody who looks along the road.
 */
const STAMP = { over: 1.75, waits: 2.5, slam: 0.42, hangs: 12.5, up: 14.8, bow: 10 } as const;
/** Seconds in which it closes, and until it is lifted again. */
const SHUT = { seconds: 0.26, stays: 1.7 } as const;
const at = new THREE.Vector3();

/** One of its feet: four claws that hold the ground on both sides of a drum. Its claws stand at y 0; under them the drum goes on down. */
export function talon(pen: Pen, rnd: Rnd): void {
  pen.ink('main', -0.34); pen.lathe([[2.3, -DRUM + 1], [2.4, 0], [3, 1], [4, 3.4]], 18);
  // The sole goes from one side of the pit to the other. A line of lamps along its edge shows how low it hangs.
  const { long, wide } = STAMPED, across = wide - 0.1;
  for (const k of [1, -1]) {
    pen.at(k * long / 2, -DRUM, 0, () => {
      pen.ink('main', -0.12); pen.slab([[-across / 2, 0], [across / 2, 0], [across / 2, 0.9], [across / 2 - 1.6, 1.9], [-across / 2 + 1.6, 1.9], [-across / 2, 0.9]], -1.1, 0, false);
      pen.quad([-across / 2 + 0.1, 0.12, 0.03], [across / 2 - 0.1, 0.12, 0.03], [across / 2 - 0.1, 0.82, 0.03], [-across / 2 + 0.1, 0.82, 0.03], pen.atlas.cell('hazard'));
      pen.ink('lamp'); pen.box(across - 0.6, 0.1, 0.12, 0, -0.08, -0.1);
    }, k * Math.PI / 2);
  }
  pen.ink('main', -0.4); pen.box(long - 0.1, 1.2, across, 0, -DRUM, 0, { skip: 'xX' });
  for (let x = -long / 2 + 0.7; x < long / 2; x += 1.2) { pen.ink('main', -0.08); pen.box(0.5, 0.2, across - 0.4, x, -DRUM - 0.04, 0, { skip: 'Y' }); }
  // And the ring it turns on.
  for (const y of [-1, -0.2]) { pen.ink('main', -0.02); pen.lathe([[2.42, y], [2.62, y + 0.1], [2.62, y + 0.45], [2.42, y + 0.55]], 18, false); }
  plated(pen, 8.6, 3.6, 8.6, 0, 3, 0, rnd, { bevel: 1.2, edge: 0.06 });
  plated(pen, 7, 5, 7, 0, 6.6, 0, rnd, { bevel: 1, edge: 0.02 });
  for (const turn of [0, 1, 2, 3]) pen.at(0, 0, 0, () => { slots(pen, 0, 8.2, 4, 2.2, 4); boss(pen, 0, 4.6, 1.1, 0.06, 0.3); }, (turn * Math.PI) / 2);
  pen.at(0, 11, 0, () => { pen.ink('main', 0); pen.lathe([[3, -3.6], [3.6, -3], [3.6, 3], [3, 3.6]], 16); }, 0, 0, Math.PI / 2);
  for (const s of [1, -1]) pen.at(s * 3.6, 11, 0, () => {
    boss(pen, 0, 0, 2.5, -0.34, 0.08); boss(pen, 0, 0, 1.5, 0.08, 0.5); boss(pen, 0, 0, 0.6, -0.3, 0.7);
    for (let i = 0; i < 8; i++) boss(pen, Math.cos(i * 0.785) * 2.05, Math.sin(i * 0.785) * 2.05, 0.26, 0.2, 0.22);
  }, (s * Math.PI) / 2);
  for (const turn of [1.02, Math.PI - 1.02, -1.02, 1.02 - Math.PI]) pen.at(0, 0, 0, () => {
    const w = 1.45;
    pen.ink('main', -0.16); pen.slab([[2.8, 1.7], [5.4, 2.6], [7.4, 1.4], [8.4, 0], [10.8, -0.3], [10.2, 2.4], [7.6, 6], [3, 6.4]], -w, w, true);
    pen.ink('main', 0.06); pen.slab([[4, 6], [7.4, 5.8], [10, 2.7], [9.4, 4], [7.7, 6.9], [4, 7.4]], -w * 0.66, w * 0.66, true);
    pen.ink('main', -0.4); pen.at(7.2, 4.1, 0, () => pen.lathe([[1.15, -w - 0.25], [1.15, w + 0.25]], 14), 0, Math.PI / 2);
    pen.ink('main', 0.14); pen.tube([[2.6, 9.4, 0], [7, 6.2, 0]], 0.5, 8);
    // Worn bright where it has walked.
    pen.ink('main', 0.3); pen.slab([[9, 0], [10.9, -0.32], [10.6, 1]], -w - 0.03, w + 0.03, true);
  }, turn);
}

/** What it wears round its shin: four plates, collars and pistons, and a ladder with a lamp on every landing, so that it can be seen how tall it is. From the knee at y 0 down. */
export function greave(pen: Pen, rnd: Rnd): void {
  for (const y of [-6.2, -22, -34]) { pen.ink('main', -0.02); pen.lathe([[y < -30 ? 2.6 : 3.7, y], [y < -30 ? 2.9 : 4, y + 0.3], [y < -30 ? 2.9 : 4, y + 1.3], [y < -30 ? 2.6 : 3.7, y + 1.6]], 12); }
  for (const turn of [0, 1, 2, 3]) pen.at(0, 0, 0, () => {
    plated(pen, 4.4, 13.4, 1, 0, -20, 3.1, rnd, { bevel: 0.4, edge: 0.08 });
    pen.ink('main', -0.42); pen.tube([[2.5, -20, 2.5], [2, -37, 2]], 0.52, 8);
    pen.ink('main', 0.16); pen.tube([[2.2, -29, 2.2], [1.9, -38, 1.9]], 0.32, 8);
    if (turn % 2) { slots(pen, 0, -14, 2.6, 4, 5); return; }
    for (let y = -36; y < -7; y += 0.9) { pen.ink('main', 0.2); pen.box(1.3, 0.16, 0.16, 0, y, 4.3 - (y < -21 ? 1 : 0), { skip: 'z' }); }
    for (const y of [-34.6, -21, -8]) { pen.ink('lamp'); pen.box(1.5, 0.45, 0.2, 0, y, 4.3 - (y < -30 ? 1.2 : 0)); }
  }, (turn * Math.PI) / 2);
}

/** What its hull wears: windows all over the keep, a furnace in its chest, and for those who look up ribs, lamps, bomb doors and pipes. In the hull's own frame. */
export function trim(pen: Pen, rnd: Rnd): void {
  pen.at(0, 0, 0, () => {
    pen.ink('lamp');
    // Keep: [half its width, half its length, where its middle is, height of a row]
    for (const [w, l, mid, y] of [[6, 6.5, -1, 60.4], [6, 6.5, -1, 63.4], [5, 5, -1.6, 69], [5, 5, -1.6, 72], [3.7, 3.7, -2.2, 77.4]]) for (const s of [1, -1]) {
      for (let z = -l + 1; z < l - 0.6; z += 1.7) if (rnd() < 0.8) pen.box(0.1, 0.9, 0.8, s * (w + 0.06), y, mid + z);
      for (let x = -w + 1; x < w - 0.6; x += 1.7) if (rnd() < 0.8) pen.box(0.8, 0.9, 0.1, x, y, mid + s * (l + 0.06));
    }
    for (const s of [1, -1]) for (let z = -17; z <= 17; z += 3.4) pen.box(0.12, 0.8, 1.5, s * 9.56, 52.6, z);
    for (const y of [48.2, 49.7, 51.2]) pen.box(9, 0.7, 0.12, 0, y, 21.56);
  });
  pen.at(0, 0, 0, () => {
    const w = 14.4, l = 30;
    pen.ink('main', -0.4); pen.box(w - 1, 0.5, l, 0, 43.4, 0, { skip: 'Y' });
    for (let z = -l / 2; z <= l / 2; z += 3) { pen.ink('main', -0.12); pen.box(w - 2, 0.8, 0.7, 0, 42.9, z, { bevel: 0.1, skip: 'Y' }); }
    for (const s of [1, -1]) {
      pen.ink('main', 0); pen.tube([[s * 2.4, 42.8, -13], [s * 2.4, 42.6, 0], [s * 3, 42.8, 13]], 0.5, 8);
      pen.ink('lamp'); for (let z = -11; z <= 11; z += 3) pen.box(0.9, 0.2, 1.3, s * 5, 42.8, z + 0.6, { skip: 'Y' });
      plated(pen, 3, 2.6, 5, s * 7.8, 40.8, 6, rnd, { bevel: 0.5 });
      pen.ink('main', -0.34); pen.tube([[s * 7.8, 41.8, 8], [s * 7.8, 40.6, 14]], 0.55, 8);
    }
    pen.ink('main', -0.5); pen.box(3, 0.3, 9, 0, 42.6, 0, { skip: 'Y' });
    pen.ink('main', 0.1); pen.box(0.3, 0.2, 9, 0, 42.45, 0, { skip: 'Y' });
  });
}
