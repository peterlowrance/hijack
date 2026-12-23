// The show: the main tank bursts, the acid boils up behind you, pipes go, and the head of the tower comes down. It only follows
// the chase, the strikes, the pieces and the Distiller, which the simulation sets off, so it looks the same however fast somebody climbs.
import * as THREE from 'three';
import { DECK, HEAD, TOWER } from '../../../game/content/sprints/refinery.boilover';
import type { SimEvent } from '../../../game/core/events';
import { newPose, poseOf, type Sprint } from '../../../game/sprint';
import { clamp01, smooth, type Frame } from '../../part';
import type { Beats, Props } from '../set';
import { LOOSE } from './loose';
import { AREA, STACKS, VATS } from './pit';
import { tankAt, WOUND } from './tank';
import { LEAK, LEAKS } from './tower';

const ACID = 0xc8ff2e, FIRE = 0xffa63a, SOOT = 0x15201a, STEAM = 0xf4ffe0, CABLE = 0x04120d;
const UP = { x: 0, y: 1, z: 0 };
/** Seconds between two small bubbles, two big ones, two puffs of the flare, two bursts beside the slide, and two bird calls of the wings. */
const BOILS = 0.06, SWELLS = 0.15, PUFFS = 0.13, JETS = 0.15;
/** How far everything outside leans when the tower goes, in radians, and over how many metres before the gate it comes back up again: by then you are off it. */
const LEANS = { roll: 0.4, pitch: 0.05, gate: 58, over: 15 } as const;
/** How far the head leans after each blow but the last, how it trembles, and how hard it slides into the acid once nobody needs it, in metres a second squared. */
const LOOSENS = 0.045, SINKS = 13;
/** The wave that it throws up: how high, where it begins, how fast it runs, a little ahead of whoever slides, and how much higher the acid stands behind it. */
const WAVE = { high: 3.8, from: 22, speed: 17, lifts: 2.5, seconds: 8 } as const;
/** Stays from the deck to the head: where they hold on to the deck, how high up the head, and the share of the fall at which each of them parts. */
const STAYS = [[-9, 9.5, 17, 0.16], [-9, -9.5, 24, 0.22], [2, 10.5, 13, 0.3], [2, -10.5, 20, 0.12]] as const;
/** Tanks that tear loose: seconds after it has come down (or before), how far out, how far ahead of the edge, and how fast they come past. */
const DRUMS = [[-0.75, 9.5, -4, 17], [-0.45, -11, -2, 21], [-0.1, 13, -6, 25], [0.25, -9, -8, 24], [0.7, 10.5, -4, 27], [1.05, -13, -2, 26], [1.5, 9, 2, 26], [1.9, -10, 4, 28]] as const;
const GRAVITY = 15;
const p = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3(), z = new THREE.Vector3();
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), k3 = new THREE.Vector3(), pose = newPose();
/** Height of the top deck, and where the tip of the head comes to lie. */
const TOP = DECK.top + TOWER.foot, TIP = 11.5 + Math.sqrt(HEAD.tall ** 2 - HEAD.drop ** 2);

type At = { x: number; y: number; z: number };
/** Acid that runs down something: its lip, which way it faces, how deep it falls and how wide it is. On the tower, and down the near side of each open tank. */
interface Run { x: number; y: number; z: number; turn: number; low: number; w: number }
const RUNS: readonly Run[] = [
  ...LEAKS.map(({ face, along, y, w }) => ({ x: face ? -11.5 : along, y, z: face ? along : 11.5, turn: face ? -Math.PI / 2 : 0, low: y - LEAK * 0.7, w })),
  ...VATS.slice(0, 4).map(({ x, z: zz, r, y, runs: [turn] }) => ({ x: x + Math.sin(turn) * (r + 0.5), y, z: zz + Math.cos(turn) * (r + 0.5), turn, low: 12, w: 3 })),
];
/** `size` 0: there is none. */
interface Bubble { x: number; z: number; size: number; from: number; seconds: number }

export class BoiloverBeats implements Beats {
  /** +1, or -1 mirrored: which side of the tower the first ramp is on. The Distiller and its tank are on the other. */
  private readonly side: number;
  private readonly head: Sprint['pieces'][number];
  /** The scene in which the Distiller climbs the chimney, and how high it was the last time. */
  private readonly climb: number; private was = -99;
  private readonly runs: Run[];
  /** Tick at which the player jumped off its tip. */
  private leftAt: number | null = null;
  private readonly bubbles: Bubble[] = Array.from({ length: LOOSE.bubbles.n }, () => ({ x: 0, z: 0, size: 0, from: 0, seconds: 1 }));
  /** Whether each tank has hit the acid, and each stay has parted. */
  private readonly sunk = DRUMS.map(() => false);
  private readonly parted = STAYS.map(() => -1);
  private boilAt = 0; private swellAt = 0; private puffAt = 0; private jetAt = 0; private rainAt = 0; private burnAt = 0; private dripAt = 0; private wakeAt = 0;
  private n = 0; private burns = 0; private jets = 0; private swells = 0; private blows = 0;
  /** Blows to the head so far, and when the last one landed. */
  private knocks = 0; private knockedAt = -9;
  private time = 0;

  constructor(private readonly on: Props) {
    const { s, loose } = on;
    this.climb = s.cameos.findIndex((c) => c.def.quiet);
    this.side = -Math.sign(s.cameos[this.climb + 1].def.to.z);
    this.head = s.pieces.find((x) => x.def.id === 'head');
    for (let i = 0; i < WOUND.count; i++) loose.put(i, tankAt(this.side));
    loose.show(LOOSE.head, true);
    for (let i = 0; i < LOOSE.birds.n; i++) loose.show(LOOSE.birds.at + i, true);
    for (let i = 0; i < LOOSE.streaks.n; i++) loose.show(LOOSE.streaks.at + i, true);
    this.runs = RUNS.map(({ x, y, z: zz, turn, low, w }) => ({ x, y, z: zz * this.side, turn: this.side > 0 ? turn : Math.PI - turn, low, w }));
  }

  event(ev: SimEvent): void {
    if (ev.t === 'cameo') { if (ev.stage === 'slams') { if (ev.scene === this.climb) this.claws(ev.at); else if (ev.scene) this.knock(ev.at, this.head.movesAt !== null); else this.crack(ev.at); } else if (ev.stage === 'enters') this.climbs(ev.at); }
    else if (ev.t === 'chase') { if (ev.stage === 'blasts') this.geyser(ev.at, 1); else if (ev.stage === 'surges') this.surges(ev.at); else if (ev.stage === 'bites') { this.splash(ev.at); this.on.quake(ev.at, 0.7, 30); } else if (ev.stage === 'swallows') this.geyser(ev.at, 1.6); }
    else if (ev.t === 'grapple') { if (Math.hypot(ev.at.x, ev.at.z) < 9) this.shaft(); }
    else if (ev.t === 'gone' && (ev.look === 'walkway' || ev.look === 'ramp')) this.sizzle(ev.at);
    else if (ev.t === 'strike') { if (ev.stage === 'marks') this.hiss(ev.at); else this.burst(ev.at); }
    else if (ev.t === 'piece' && ev.id === 'melts' && ev.stage === 'moves') for (const k of [-3, 0, 3]) this.sizzle({ x: ev.at.x, y: ev.at.y + 1, z: ev.at.z + k });
    else if (ev.t === 'piece' && ev.id === 'head' && ev.stage === 'rests') this.lands();
  }

  sync(f: Frame, _ride: unknown, now: number): void {
    const { s } = this.on, { movesAt, restsAt } = this.head;
    this.time = f.time;
    this.tilt(f, movesAt === null ? -1 : (now - movesAt) / 60);
    this.wave(restsAt === null ? -1 : (now - restsAt) / 60);
    if (s.chase.from !== null && now > s.chase.from) this.boil(f);
    this.swell(f);
    this.leave(f, now);
    this.topple(f, now);
    this.stays(now);
    this.dives(f);
    this.pours(f);
    this.stacks(f);
    this.drums(f, restsAt === null ? -9 : (now - restsAt) / 60);
    this.birds(f);
    this.rain(f, now);
    this.flare(f, now);
  }

  // ---------- the acid ----------

  /** How high it stands out there: it leans with the rest of the world. */
  private level(zz: number, f: Frame): number { return this.on.pool.mesh.position.y + (zz - f.camera.position.z) * Math.sin(0.6 * this.on.lean.roll); }

  /** Cracks after the first blow. After the second, the side of the tank is gone. */
  private crack(at: At): void {
    const { fx, loose, quake } = this.on, last = this.blows++ > 0, zz = this.side * (TOWER.tank.z + TOWER.tank.r), y = TOWER.foot;
    loose.show(WOUND.cracked, !last); loose.show(WOUND.burst, last); loose.show(WOUND.hole, last);
    fx.sparks(p.set(at.x - 4, at.y + 1, at.z), UP, 26, FIRE, 16);
    fx.debris(p, UP, 12, 0.5, 14, y + TOWER.floor);
    fx.smoke(p, 2.4, 5, 1.4);
    quake(p, last ? 1 : 0.45, 90);
    if (!last) return;
    p.set(TOWER.tank.x, y + 3, zz);
    // Low and to the sides: nobody may lose sight of the way, not even now.
    fx.titanExplosion(p, 0.9, ACID, y + TOWER.floor);
    for (let i = 0; i < 7; i++) fx.spray(p.set(TOWER.tank.x + (i - 3) * 1.8, y - 1 + (i % 3) * 1.6, zz), d.set((i - 3) * 0.2, 0.2 + (i % 3) * 0.12, this.side).normalize(), 2.3, 4, 17 + (i % 3) * 3, 0.2, ACID);
    fx.debris(p, d.set(0, 0.6, this.side).normalize(), 22, 0.9, 24, y + TOWER.floor);
    fx.flash(p.set(TOWER.tank.x, y + 6, zz * 0.5), ACID, 420, 55, 0.9);
  }

  /** It boils: small bubbles all round the player, inside the tower as well. */
  private boil(f: Frame): void {
    const { fx, pool, s } = this.on, { x, z: zz } = f.camera.position;
    if (f.time < this.boilAt) return;
    this.boilAt = f.time + BOILS;
    const k = this.n++, t = k * 2.4, r = 4 + ((k * 7) % 17);
    p.set(x + Math.cos(t) * r, 0, zz + Math.sin(t) * r).y = this.level(p.z, f) + 0.1;
    pool.ring(p.x, p.z, 1 + (k % 3), f.time);
    if (this.covers(p.x - x, p.z - zz)) return;
    if (k % 2) fx.fume(p, ACID); else fx.spray(p, UP, 0.7, 2, 5 + (k % 4), 0.3, ACID);
    if (k % 9 === 0 && s.doneAt === null) fx.vent(p, UP, 1.6, 2, 6, STEAM);
    // Up the middle of the tower it is wildest.
    if (k % 9 === 4 && Math.hypot(x, zz) < 12) { p.set(((k * 5) % 7) - 6, s.chase.at, ((k * 3) % 13) - 6); fx.spray(p, UP, 1.8, 6, 15, 0.12, ACID); pool.ring(p.x, p.z, 4, f.time); fx.flash(p.set(-2, s.chase.at + 3, 0), ACID, 260, 24, 0.5); }
  }

  /** Between their eyes and the next place to get to: nothing goes up there, or they could not see where they land. */
  private covers(dx: number, dz: number): boolean {
    const { ways, reached } = this.on.s, to = ways[Math.min(reached + 1, ways.length - 1)].at, from = ways[reached].at, tx = to.x - from.x, tz = to.z - from.z, l = Math.hypot(tx, tz) || 1;
    return (dx * tx + dz * tz) / l > 0 && Math.abs(dx * tz - dz * tx) / l < 5;
  }

  /** Big ones as well: each swells up beside the way, as big as a car or a house, trembles and bursts. The higher you are, the bigger and the further out. */
  private swell(f: Frame): void {
    const { fx, pool, loose, s } = this.on, { x, y, z: zz } = f.camera.position, risen = s.chase.from !== null && s.chase.at > s.chase.def.from + 0.5;
    if (risen && f.time >= this.swellAt) {
      this.swellAt = f.time + SWELLS;
      const b = this.bubbles.find((o) => o.size === 0), high = clamp01((y - s.chase.at - 6) / 18), { y: yaw } = f.camera.rotation;
      // Where they are looking, now to one side and now to the other, and never under the tower or a walkway.
      for (let tries = 0; b && tries < 6; tries++) {
        const n = this.swells++, turn = yaw + (n % 2 ? 1 : -1) * (0.12 + ((n * 7) % 10) * 0.07), r = 13 + ((n * 5) % 12) * (1.6 + high), bx = x - Math.sin(turn) * r, bz = zz - Math.cos(turn) * r;
        if (Math.max(Math.abs(bx), Math.abs(bz)) < 23 || bx > 54 || bx < -76 || Math.abs(bz) > 56 || (Math.abs(bz) < 8 && Math.abs(bx) > 23)) continue;
        Object.assign(b, { x: bx, z: bz, size: 2 + ((n * 3) % 5) * 0.6 + high * 2, from: f.time, seconds: 0.9 + ((n * 7) % 5) * 0.12 });
        break;
      }
    }
    this.bubbles.forEach((b, i) => {
      if (b.size === 0) return;
      const t = (f.time - b.from) / b.seconds, n = LOOSE.bubbles.at + i, yy = this.level(b.z, f);
      if (t < 1) {
        const k = b.size * smooth(clamp01(t * 1.15)), wobble = 1 + 0.07 * Math.sin(f.time * 17 + i) * t;
        loose.show(n, true);
        loose.put(n, m.compose(p.set(b.x, yy - k * 0.12, b.z), q.identity(), k3.set(k / wobble, k * wobble, k / wobble)));
        return;
      }
      loose.show(n, false);
      fx.spray(p.set(b.x, yy + b.size * 0.6, b.z), UP, b.size * 0.42, 6, 5 + b.size * 2.2, 0.6, ACID);
      fx.vent(p, UP, b.size * 0.5, 2, 5 + b.size, STEAM);
      pool.ring(b.x, b.z, b.size * 2.2, f.time);
      b.size = 0;
    });
  }

  /** The tip of the tower goes in, and the acid stands up: a wave runs past on both sides to the wall of the pit. */
  private wave(t: number): void {
    const { pool } = this.on;
    if (t < 0) return;
    if (t > WAVE.seconds) { pool.wave(0, 0); return; }
    const back = smooth(clamp01((t - 4) / (WAVE.seconds - 4)));
    pool.wave(WAVE.from + t * WAVE.speed, Math.max(0.01, WAVE.high * smooth(clamp01(t / 0.5)) * (1 - back)));
    // The pool is lower in front of a wave, and here it must not be.
    pool.mesh.position.y += WAVE.lifts * (1 - back);
  }

  /** A column of acid shoots up beside the way. */
  private geyser(at: At, big: number): void {
    const { fx, pool } = this.on;
    for (let i = 0; i < 4; i++) fx.spray(p.set(at.x, at.y + i * 0.6, at.z), UP, (2.4 - i * 0.3) * big, 4, (15 + i * 5) * big, 0.1 + i * 0.03, ACID);
    pool.ring(at.x, at.z, 5 * big, this.time);
    fx.flash(p.set(at.x, at.y + 4, at.z), ACID, 240, 26, 0.5);
  }

  /** Somebody waits for it: it goes wild all round their floor, and then it comes up over it. */
  private surges(at: At): void {
    const { fx, pool, quake } = this.on;
    for (let i = 0; i < 10; i++) { const t = i * 0.63, r = 7 + (i % 3) * 2; p.set(at.x + Math.cos(t) * r, at.y, at.z + Math.sin(t) * r); fx.spray(p, UP, 1.3, 3, 9 + (i % 3) * 2, 0.15, ACID); pool.ring(p.x, p.z, 4, this.time); }
    quake(at, 0.4, 40);
  }
  /** It is over their feet: low, or there would be nothing else to see. */
  private splash(at: At): void {
    const { fx, pool } = this.on;
    for (let i = 0; i < 6; i++) { p.set(at.x + Math.cos(i * 1.05) * 2.4, at.y, at.z + Math.sin(i * 1.05) * 2.4); fx.spray(p, UP, 0.6, 3, 4, 0.4, ACID); }
    pool.ring(at.x, at.z, 5, this.time);
    fx.flash(p.set(at.x, at.y + 1, at.z), ACID, 160, 10, 0.4);
  }

  /** Up the middle on the line: all that is below comes up after you, and stays just behind. */
  private shaft(): void {
    const { fx, pool, s, quake } = this.on, y = s.chase.at;
    for (const [x, zz, high] of [[-2, -7, 25], [-2, 7, 25], [0.5, -4, 21], [0.5, 4, 21]]) { for (let i = 0; i < 3; i++) fx.spray(p.set(x, y + i * 1.5, zz), UP, 2.4 - i * 0.5, 5, high + i * 3, 0.07, ACID); pool.ring(x, zz, 5, this.time); }
    fx.flash(p.set(-1, y + 7, 0), ACID, 420, 34, 0.9);
    quake(p, 0.5, 40);
  }

  /** A walkway goes under. */
  private sizzle(at: At): void {
    const { fx, pool } = this.on;
    for (let i = 0; i < 3; i++) { p.set(at.x + (i - 1) * 2.2, at.y, at.z + ((i * 2) % 3 - 1) * 2); fx.spray(p, UP, 1, 3, 7, 0.4, ACID); fx.vent(p, UP, 1.8, 2, 5, STEAM); pool.ring(p.x, p.z, 3, this.time); }
    fx.flash(p.set(at.x, at.y + 2, at.z), ACID, 160, 14, 0.6);
  }

  // ---------- the pipes ----------

  /** A joint in the main over the way whistles, and then lets go. */
  private hiss(at: At): void {
    const { fx } = this.on;
    fx.vent(p.set(at.x, at.y + 3.6, at.z), d.set(0, -1, 0), 0.7, 4, 7, STEAM);
    fx.sparks(p, d, 6, ACID, 6);
  }
  private burst(at: At): void {
    const { fx, quake } = this.on;
    p.set(at.x, at.y + 3.4, at.z);
    // Little light: it must not wash out the way.
    fx.muzzleFlash(p, d.set(0, -1, 0), 1.4, ACID);
    fx.flash(p, ACID, 50, 10, 0.3);
    fx.debris(p, d, 4, 0.3, 9, at.y);
    for (let i = 0; i < 3; i++) fx.spray(p, d.set((i - 1) * 0.16, -1, 0).normalize(), 1.1, 3, 17, 0.12, ACID);
    fx.shockwave(p.set(at.x, at.y + 0.1, at.z), 3.2, ACID);
    // Low: the rest of the way has to stay in sight.
    fx.spray(p, UP, 0.8, 4, 5, 0.5, ACID);
    fx.vent(p, UP, 0.9, 2, 5, STEAM);
    quake(p, 0.4, 26);
  }

  // ---------- the Distiller on the chimney ----------

  /** Its fists go into the chimney ahead: that comes apart under them, and acid runs out. */
  private claws(at: At): void {
    const { fx } = this.on;
    p.set(at.x + 4, at.y + 3, at.z);
    fx.sparks(p, d.set(1, 0.5, 0).normalize(), 18, FIRE, 15);
    fx.debris(p, d, 10, 0.8, 13, this.on.s.chase.at - 2);
    for (const w of [-1, 1]) fx.spray(p.set(at.x + 3, at.y + 2, at.z + w * 3), d.set(0.7, 0.4, w * 0.6).normalize(), 1.6, 3, 11, 0.25, ACID);
  }

  /** It comes out of the acid, and goes back into it; from there a boiling wake runs under the walkway to the tower, where it comes up again. */
  private dives(f: Frame): void {
    const { s, fx, pool, quake } = this.on, c = s.cameos[this.climb], next = s.cameos[this.climb + 1];
    if (c.from === null || next.from !== null && f.w.tick > next.from) return;
    const y = f.w.actors.find((x) => x.id === c.who)?.pos.y ?? -99, level = pool.mesh.position.y - 5, { x, z: zz } = c.def.to;
    if ((y - level) * (this.was - level) < 0 && c.from <= f.w.tick) {
      const out = y > this.was;
      for (let i = 0; i < 6; i++) { p.set(x + Math.cos(i * 1.05) * 5, level + 5, zz + Math.sin(i * 1.05) * 5); fx.spray(p, UP, out ? 2 : 3, 4, (out ? 14 : 22) + (i % 3) * 3, 0.16, ACID); }
      pool.ring(x, zz, 12, f.time);
      quake(p, 0.6, 90);
    }
    this.was = y;
    if (c.until === null || y > level || f.time < this.wakeAt) return;
    this.wakeAt = f.time + 0.06;
    const t = clamp01(((f.w.tick - c.until) / 60 - 0.8) / 2.2), to = next.def.from;
    p.set(x + (to.x - x) * t, pool.mesh.position.y, zz + (to.z - zz) * t);
    fx.spray(p, UP, 2, 3, 9, 0.3, ACID); pool.ring(p.x, p.z, 7, f.time);
  }

  // ---------- what runs and burns beside the way ----------

  /** Folds slide down every run of acid, faster and faster, and now and then it spatters where it comes over the edge. */
  private pours(f: Frame): void {
    const { loose, fx } = this.on, { at, n } = LOOSE.streaks, gone = this.head.movesAt !== null && f.w.tick >= this.head.movesAt;
    for (let i = 0; i < n; i++) {
      const r = this.runs[i % this.runs.length], beat = f.time * 0.62 + i * 0.37, t = beat - Math.floor(beat), k = t * t * 0.7 + t * 0.3, aside = (((Math.floor(beat) * 3 + i * 5) % 7) / 7 - 0.43) * r.w * 0.7;
      if (gone) { loose.show(at + i, false); continue; }
      // Just off the sheet that is drawn there
      p.set(r.x + Math.sin(r.turn) * 0.28 + Math.cos(r.turn) * aside, TOWER.foot + r.y - 1.4 - (r.y - r.low) * k, r.z + Math.cos(r.turn) * 0.28 - Math.sin(r.turn) * aside);
      loose.put(at + i, m.compose(p, q.setFromEuler(e.set(0, r.turn, 0)), k3.set(1, 0.8 + t, 1)));
    }
    if (gone || f.time < this.dripAt || f.camera.position.y < DECK.door + TOWER.foot) return;
    this.dripAt = f.time + 0.14;
    const r = this.runs[this.n % this.runs.length];
    fx.spray(p.set(r.x, TOWER.foot + r.y, r.z), d.set(Math.sin(r.turn), 0.5, Math.cos(r.turn)).normalize(), 0.9, 1, 4, 0.3, ACID);
  }

  /** What burns on the thin chimneys. */
  private stacks(f: Frame): void {
    if (f.time < this.burnAt || f.camera.position.y < DECK.door + TOWER.foot) return;
    this.burnAt = f.time + 0.055;
    const { x, y, z: zz } = STACKS[this.burns % STACKS.length], n = this.burns++;
    // They lean with everything out there: about the player, as `Outside` does it.
    const { lean } = this.on, { position } = f.camera;
    p.set(x, y + TOWER.foot + 1.5, zz * this.side).sub(position).applyEuler(e.set(-0.6 * lean.roll, 0, -0.6 * lean.pitch)).add(position);
    this.on.fx.spray(p, d.set(0.35, 1, 0).normalize(), 2.1, 1, 10, 0.12, FIRE);
    if (n % 11 === 0) this.on.fx.smoke(p.setY(p.y + 7), 3, 1, 2.6, SOOT);
  }

  // ---------- the head of the tower ----------

  /** The Distiller comes up the outside of the tower. */
  private climbs(at: At): void {
    const { fx, quake } = this.on;
    for (let i = 0; i < 6; i++) fx.spray(p.set(at.x + (i - 2.5) * 1.6, at.y - 4, at.z), d.set((i - 2.5) * 0.1, 1, 0).normalize(), 2.2, 4, 20, 0.2, ACID);
    fx.debris(p.set(at.x, at.y, at.z), UP, 14, 0.6, 14, at.y - 3);
    quake(p, 0.7, 60);
  }

  /** Both fists into the foot of the head: it leans a little further each time. The last time it breaks off. */
  private knock(at: At, last: boolean): void {
    const { fx, quake } = this.on, y = TOP;
    this.knocks++; this.knockedAt = this.time;
    if (!last) { fx.sparks(p.set(at.x, y + 2, at.z - this.side * 3.6), UP, 24, FIRE, 16); fx.debris(p, UP, 12, 0.5, 14, y); fx.smoke(p, 2, 4, 1.2); quake(p, 0.6, 70); return; }
    // On its far side, so that you see the foot of it tear.
    fx.explosion(p.set(at.x, y + 4, at.z + this.side * 3.5), 4, FIRE, y - 9);
    for (const k of [-3.4, 0, 3.4]) { fx.debris(p.set(at.x, y + 1, k), d.set(-0.4, 0.8, 0).normalize(), 9, 0.5, 15, y); fx.sparks(p, UP, 14, FIRE, 18); }
    quake(p, 1, 80);
  }

  /** Where the head is: it stands and sways, goes over, lies there, and in the end slides off into the acid. Its solid box is only there while it stands or lies. */
  private topple(f: Frame, now: number): void {
    const { head, leftAt, on: { loose } } = this, { def, movesAt, restsAt } = head, shaken = f.time - this.knockedAt;
    const leans = this.knocks * LOOSENS * (1 - Math.exp(-shaken * 5)) + 0.02 * Math.sin(shaken * 13) * Math.exp(-shaken * 2.4);
    let { pitch } = poseOf(head, now, pose);
    const { at } = pose;
    if (movesAt === null || now < movesAt) pitch += leans;
    else if (now < restsAt) pitch = def.from.pitch + leans + (def.to.pitch - def.from.pitch - leans) * ((now - movesAt) / (restsAt - movesAt)) ** 2.2;
    else if (leftAt === null) { const t = (now - restsAt) / 60; pitch -= 0.03 * Math.abs(Math.sin(t * 7)) * Math.exp(-3.5 * t); }
    else {
      // Down along its own length, tip first
      const t = (now - leftAt) / 60, way = 0.5 * SINKS * t * t;
      if (way > HEAD.tall * 1.3) { loose.show(LOOSE.head, false); return; }
      pitch += Math.min(0.5, t * t * 0.12);
      at.x += Math.sin(pitch) * way; at.y += Math.cos(pitch) * way;
    }
    loose.put(LOOSE.head, m.makeRotationFromEuler(e.set(pitch, pose.yaw, 0)).setPosition(at.x, at.y, at.z));
  }

  /** Thick stays hold it, until one after the other parts and whips back over the deck. */
  private stays(now: number): void {
    const { fx, s } = this.on, { movesAt, restsAt } = this.head;
    if (s.reached < this.head.def.on - 2 || (restsAt !== null && now > restsAt + 40)) return;
    const share = movesAt === null ? 0 : clamp01((now - movesAt) / (restsAt - movesAt));
    STAYS.forEach(([x, zz, high, goes], i) => {
      a.set(x, TOP + 0.9, zz);
      p.set(0, high, 0).applyMatrix4(m.makeRotationFromEuler(e.set(pose.pitch, pose.yaw, 0)).setPosition(pose.at.x, pose.at.y, pose.at.z));
      if (share < goes) { fx.grapple(a, p, 0, CABLE, 0.07); return; }
      if (this.parted[i] < 0) { this.parted[i] = this.time; z.lerpVectors(a, p, 0.4); fx.sparks(z, UP, 14, FIRE, 14); fx.flash(z, FIRE, 90, 16, 0.25); this.on.quake(a, 0.35, 40); }
      const t = (this.time - this.parted[i]) / 0.7;
      if (t >= 1) return;
      // Both halves: the lower one lashes back past the player, the upper one trails after the head.
      const k = 0.5 * (1 - t);
      fx.grapple(a, z.lerpVectors(a, p, k).add(d.set(-7 * t, 5 * Math.sin(t * Math.PI), 3 * Math.sin(t * 9))), 0.5, CABLE, 0.07);
      fx.grapple(p, z.lerpVectors(p, a, k).add(d.set(0, 4 * t, 2 * Math.sin(t * 8))), 0.5, CABLE, 0.07);
    });
  }

  /** And lies there: dust along all of it, and at its far end the acid stands up like a wall. */
  private lands(): void {
    const { fx, quake, pool, s } = this.on;
    for (let i = 1; i <= 5; i++) {
      const k = i / 6;
      p.set(11.5 + (TIP - 11.5) * k, TOP - HEAD.drop * k + 0.2, 0);
      for (const w of [-1, 1]) { fx.spray(p.setZ(w * 4.5), d.set(0, 0.5, w).normalize(), 1.8, 3, 9, 0.4, STEAM); fx.debris(p, d, 3, 0.5, 10, p.y - 8); }
    }
    for (const w of [-1, 1]) for (const [x, zz, high] of [[44, 9, 25], [50, 14, 29], [37, 13, 21]]) { p.set(x, s.chase.at, w * zz); for (let i = 0; i < 2; i++) fx.spray(p, UP, 3.8 - i, 6, high + i * 5, 0.13, ACID); pool.ring(p.x, p.z, 10, this.time); }
    fx.flash(p.set(34, TOP - 6, 0), ACID, 500, 60, 0.8);
    quake(p.set(20, TOP - 4, 0), 1, 120);
  }

  /** It goes the moment they are in the air. Whoever falls after all finds it where it was. */
  private leave({ camera: { position: { x } } }: Frame, now: number): void {
    const { restsAt, goneAt } = this.head;
    if (restsAt === null || now < restsAt) return;
    if (this.leftAt === null && x > TIP + 1.5) { this.leftAt = now; this.plunges(); }
    else if (this.leftAt !== null && goneAt === null && x < TIP - 5) { this.leftAt = null; this.on.loose.show(LOOSE.head, true); }
  }

  /** You are off it: it tears loose, goes down behind you, and the splash comes over your head. */
  private plunges(): void {
    const { fx, quake, pool, s } = this.on;
    for (const w of [-1, 1]) for (const [x, zz, high, big] of [[50, 5, 27, 3.4], [54, 11, 30, 3.8], [56, 17, 24, 3]]) { p.set(x, s.chase.at, w * zz); fx.spray(p, d.set(0.18, 1, 0).normalize(), big, 8, high, 0.12, ACID); fx.spray(p, d, big * 0.6, 4, high * 1.2, 0.2, STEAM); pool.ring(x, w * zz, 11, this.time); }
    fx.flash(p.set(54, DECK.gate + TOWER.foot + 8, 0), ACID, 600, 60, 1);
    quake(p, 1, 90);
  }

  /** What it threw up comes down again for a second, over the edge of the rock and on both sides of whoever has just landed there. */
  private rain(f: Frame, now: number): void {
    const { leftAt } = this, { fx } = this.on, t = leftAt === null ? -1 : (now - leftAt) / 60;
    if (t < 0 || t > 1.8 || f.time < this.rainAt) return;
    this.rainAt = f.time + 0.045;
    // Out of the sky ahead, beside the lane and never on it
    const n = this.n++, w = n % 2 ? 1 : -1;
    p.set(f.camera.position.x + 5 + ((n * 7) % 19), DECK.gate + TOWER.foot + 11 + (n % 4), w * (4.5 + ((n * 5) % 11)));
    fx.spray(p, d.set(0.5, -1, 0).normalize(), 1.2, 2, 17, 0.12, n % 4 ? ACID : STEAM);
    // And bursts on the floor
    p.set(p.x + 4 - ((n * 3) % 8), DECK.gate + TOWER.foot + 0.1, -p.z);
    if (t > 0.35 && Math.abs(p.z) < 9) { fx.fume(p, ACID); fx.dust(p, 0.7, 4); }
  }

  /** Tanks off the side of the tower come past on both sides, over and over, and hit the acid ahead of you. */
  private drums(f: Frame, t0: number): void {
    const { fx, loose, pool } = this.on;
    if (t0 < -2 || t0 > 9) return;
    DRUMS.forEach(([from, zz, x, speed], i) => {
      const t = t0 - from, n = LOOSE.drums.at + i;
      if (t < 0 || this.sunk[i]) return;
      p.set(x + speed * t, TOP + 3 + 5 * t - 0.5 * GRAVITY * t * t, zz * (1 + 0.12 * t));
      const floor = this.level(p.z, f);
      if (p.y < floor - 0.5) {
        this.sunk[i] = true;
        loose.show(n, false);
        for (let k = 0; k < 2; k++) fx.spray(p.setY(floor), UP, 2.8 - k, 6, 17 + k * 6, 0.16, ACID);
        pool.ring(p.x, p.z, 8, f.time);
        return;
      }
      loose.show(n, true);
      loose.put(n, m.makeRotationFromEuler(e.set(1.2 + t * (2.6 + (i % 3)), i * 1.3, t * 2.2)).setPosition(p.x, p.y, p.z));
    });
  }

  /** Fire on its top while it stands, a trail of it while it falls; then acid shoots up on both sides of whoever slides. */
  private flare(f: Frame, now: number): void {
    const { fx, s, pool } = this.on, { movesAt, restsAt } = this.head;
    if (f.time >= this.puffAt && (restsAt === null || now < restsAt)) {
      this.puffAt = f.time + PUFFS;
      p.set(0, HEAD.tall + 7, 0).applyMatrix4(m.makeRotationFromEuler(e.set(pose.pitch, pose.yaw, 0)).setPosition(pose.at.x, pose.at.y, pose.at.z));
      fx.spray(p, d.set(0.3, 1, 0).normalize(), 2.2, 1, 9, 0.2, FIRE);
      if (this.n % 3 === 0) fx.smoke(p.setY(p.y + 3), 3.4, 1, 3, SOOT);
      // It is coming apart at its foot already.
      if (this.knocks && (movesAt === null || now < movesAt)) { fx.sparks(p.set(4.5, TOP + 1.5, (this.n % 7) - 3), d.set(-1, 0.5, 0).normalize(), 5, FIRE, 9); fx.smoke(p, 1.4, 1, 0.9); }
    }
    if (restsAt === null || now < restsAt || s.doneAt !== null || f.time < this.jetAt) return;
    this.jetAt = f.time + JETS;
    const { x } = f.camera.position, n = this.jets++, w = n % 2 ? 1 : -1;
    // An alley of them, further out than the way: they frame it and hide none of it.
    if (x < 9 || x > 48) return;
    p.set(Math.min(56, x + 19 + (n % 4) * 5), 0, w * (9 + (n % 3) * 2.5)).y = this.level(p.z, f);
    for (let i = 0; i < 3; i++) fx.spray(p, UP, 2.8 - i * 0.6, 3, 15 + i * 7, 0.07, ACID);
    pool.ring(p.x, p.z, 6, f.time);
    if (n % 4 === 0) fx.flash(p.setY(p.y + 5), ACID, 220, 26, 0.4);
  }

  // ---------- the world ----------

  /** It tips: the tower, with you on it, and so the horizon, the pit and the acid go over the other way. Off the tower you stand straight again. */
  private tilt(f: Frame, t: number): void {
    const { lean } = this.on, shaken = this.time - this.knockedAt, on = clamp01((LEANS.gate - f.camera.position.x) / LEANS.over);
    const k = t < 0 ? 0 : (0.75 * smooth(clamp01(t / 2.2)) + 0.25 * smooth(clamp01((t - 2) / 2.5))) * smooth(on), sway = 0.018 * Math.sin(shaken * 6) * Math.exp(-shaken * 1.3);
    lean.roll = this.side * (LEANS.roll * k + (this.knocks ? sway + 0.02 * this.knocks * smooth(on) * (1 - smooth(clamp01(t / 2.2))) : 0));
    lean.pitch = -LEANS.pitch * k;
  }

  /** A flock that circles the tower at the height of its top. */
  private birds(f: Frame): void {
    for (let i = 0; i < LOOSE.birds.n; i++) {
      const t = f.time * 0.22 + i * 0.13 + (i % 3) * 0.05, r = 46 + (i % 4) * 5, beat = Math.sin(f.time * (7 + (i % 3)) + i * 2);
      p.set(AREA.x * 0.4 + Math.sin(t) * r, TOP + 1 + (i % 5) * 1.3 + Math.sin(f.time * 0.7 + i) * 1.5, Math.cos(t) * r);
      this.on.loose.put(LOOSE.birds.at + i, m.compose(p, q.setFromEuler(e.set(0, t + Math.PI / 2, -0.25)), k3.set(1.5, beat * 0.9 + 0.35, 1.5)));
    }
  }
}
