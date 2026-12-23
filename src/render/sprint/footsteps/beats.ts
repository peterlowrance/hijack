// The show: the Colossus walks and shoots, its shells come down round the way, and its foot comes down on it.
import * as THREE from 'three';
import { COMES_DOWN, FIELD, STAMPED } from '../../../game/content/sprints/graveyard.footsteps';
import type { SimEvent } from '../../../game/core/events';
import { createSeededRandom } from '../../../game/random';
import { inkMaterial } from '../../ink';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth, type Frame } from '../../part';
import type { Beats, Props } from '../set';
import { spot, type Item } from '../stage';
import { concrete } from './field';
import { Giant, greave, talon, trim, type Tread } from './giant';

const FIRE = 0xffa63a, SAND = 0xd9b98a, SOOT = 0x4a2418, UP = new THREE.Vector3(0, 1, 0);
/** What only the show uses, by where it is in the list. */
const CLAW = 0, SHADE = 4, SHELL = 5, SHELLS = 8, SHARD = SHELL + SHELLS, TRIM = SHARD + 12, GREAVE = TRIM + 1;
/** How much of the haze between it and the player its body keeps, and how much darker it is than anything else: whatever stands around, it is what the eye goes to. */
const HAZE = 0.5, DARK = -0.1;
/** Slabs of the ground on both sides of the road and the pit, tipped up by the blow, and none on the lane: [x, z, how far, which way]. */
const SHARDS = [[99, 7.4, 0.24, 2], [100.5, -7.2, 0.3, -2.3], [104, 7, 0.36, 0.9], [105, -7.3, 0.34, -1], [108, 7.4, 0.42, 0.5], [109, -7.8, 0.5, -0.6], [136.6, 7.2, 0.4, 2.6], [137, -7.6, 0.36, -2.7], [121, 12.4, 0.5, 1.6], [122, -12.6, 0.46, -1.5], [134, 12.4, 0.42, 2], [133, -12.2, 0.5, -2]] as const;
/** Seconds between two shells that land far off, where nobody is, and how long a shell can be seen on its way down. */
const FAR = 0.55, FALLS = 0.62;
/** Metres of its flight that can be seen: how high it starts, and how far back towards the gun. */
const HIGH = 62, AWAY = 34;
/** What comes after the player: seconds between two of its shells, how far behind its front they still land, how far to the sides, and how long somebody has to stand about until they have found them. */
const HUNT = { every: 0.16, deep: 9, wide: 12, finds: 1.8 } as const;
/** Height of the ground at a place on the way, seen from the side: ravines have none that anybody sees. */
const groundAt = (x: number): number => (FIELD.ravines.some(([a, b]) => x > a && x < b) ? -12 : x > FIELD.banks[0][0] && x < FIELD.banks[1][1] ? FIELD.high : 0);

const p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
type At = { x: number; y: number; z: number };

export function loose(rnd: () => number): Item[] {
  const at = spot(0, 0, 0), many = (n: number, item: Omit<Item, 'at'>): Item[] => Array.from({ length: n }, () => ({ ...item, at }));
  return [
    ...many(4, { key: 'talon', draw: (pen) => talon(pen, rnd) }),
    { key: 'shade', at, draw: (pen) => { pen.ink('main', -0.5); pen.at(0, 0, 0, () => pen.shape(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, k = i % 2 ? 1 : 0.9; return [Math.cos(a) * k, Math.sin(a) * k] as const; })), 0, -Math.PI / 2); } },
    ...many(SHELLS, { key: 'shell', draw: shell }),
    ...SHARDS.map((_, i) => ({ key: `shard${i % 3}`, at, draw: (pen: Pen) => concrete(pen, 5.4 - (i % 3) * 0.7, 0.9, 3.6 + (i % 3) * 0.5, rnd) })),
    { key: 'trim', at, draw: (pen) => trim(pen, rnd) },
    ...many(4, { key: 'greave', draw: (pen) => greave(pen, rnd) }),
  ];
}
/** As long as a man is tall, nose at the origin and the rest of it up behind, with its fire. */
function shell(pen: Pen): void {
  pen.ink('main', -0.4); pen.lathe([[0.02, 0], [0.34, 0.7], [0.4, 1.4], [0.4, 2.4], [0.28, 2.7]], 10);
  pen.ink('lamp'); pen.lathe([[0.3, 2.7], [0.36, 3.4], [0.02, 11]], 8);
}

let ink: THREE.ShaderMaterial | null = null;
/** One ink for its body, whichever run it is in. */
function inked(map: THREE.Texture): THREE.ShaderMaterial {
  ink ??= inkMaterial('armour', { map, mapStrength: 1, parts: true, patch: 0.16, fog: HAZE, value: DARK });
  ink.uniforms.uMap.value = map;
  return ink;
}

export class FootstepsBeats implements Beats {
  private readonly giant: Giant;
  private readonly foot: Props['s']['pieces'][number];
  private readonly under: number;
  /** Share of the way at which the foot is set off. */
  private readonly until: number;
  private readonly live = Array.from({ length: SHELLS }, () => ({ at: new THREE.Vector3(), hitsAt: -1 }));
  private next = 0; private farAt = 0; private n = 0; private sandAt = 0; private lies = false; private trailAt = 0; private huntAt = 0;
  private readonly eye = new THREE.Vector3();
  /** Where the next shell of the rest of the battle comes down: it is on its way. */
  private readonly aimed = new THREE.Vector3(0, -1, 0);
  private readonly rnd = createSeededRandom(4711);

  constructor(private readonly on: Props) {
    const { s, horizon } = on, side = -Math.sign(s.cameos[0].def.to.z);
    this.foot = s.pieces.find((x) => x.def.id === 'foot');
    this.under = s.cameos[0].def.past;
    let all = 0, to = 0;
    for (let i = 1; i < s.ways.length; i++) { const l = Math.hypot(s.ways[i].at.x - s.ways[i - 1].at.x, s.ways[i].at.y - s.ways[i - 1].at.y, s.ways[i].at.z - s.ways[i - 1].at.z); all += l; if (i <= this.foot.def.on) to += l; }
    this.until = to / all;
    this.giant = new Giant(horizon, side, (t) => this.tread(t));
    horizon.mesh.castShadow = true;
    horizon.mesh.material = inked((horizon.mesh.material as THREE.ShaderMaterial).uniforms.uMap.value);
    for (let i = 0; i < 4; i++) { on.loose.show(CLAW + i, true); on.loose.show(GREAVE + i, true); }
    on.loose.show(TRIM, true);
  }

  event(ev: SimEvent): void {
    if (ev.t === 'chase') { if (ev.stage === 'starts') this.salvo(); if (ev.stage === 'blasts') this.beside(ev.at); return; }
    if (ev.t !== 'strike') return;
    // Nothing gets at whoever lies under its foot but the foot itself.
    if (this.lies && Math.abs(ev.at.x - STAMPED.foot) < STAMPED.long / 2) { if (ev.stage === 'hits') this.grinds(ev.at); return; }
    if (ev.stage === 'marks') { this.fires(ev.at, ev.seconds); return; }
    this.bursts(ev.at);
  }

  sync(f: Frame, _ride: unknown, now: number): void {
    const { s, loose, horizon } = this.on, { giant, foot } = this, set = foot.movesAt === null ? null : (now - foot.movesAt) / 60 + COMES_DOWN.after - COMES_DOWN.falls;
    this.eye.copy(f.camera.position);
    giant.step(f.time, f.gameDt, s.progress / this.until, set, s.reached >= this.under);
    giant.feet.forEach((at, i) => loose.put(CLAW + i, m.makeRotationFromEuler(e.set(0.012 * at.y, i === giant.near ? 0 : giant.yaw + Math.PI / 2, 0, 'YXZ')).setPosition(at.x, at.y, at.z)));
    for (let i = 0; i < 4; i++) loose.put(GREAVE + i, horizon.where(i, m));
    loose.put(TRIM, horizon.where('hull', m));
    this.shadow(set);
    this.shells(f);
    if (set !== null && set >= COMES_DOWN.after) this.broken(set - COMES_DOWN.after);
    if (set !== null && f.time >= this.sandAt && s.doneAt === null) { this.sandAt = f.time + 0.07; this.sheds(); }
    this.hunts(f, now);
    if (f.time >= this.farAt && s.doneAt === null) { this.farAt = f.time + FAR; this.barrage(f); }
  }

  /** Its shadow says where, before anybody looks up. */
  private shadow(set: number | null): void {
    const { loose } = this.on, on = set !== null && set < COMES_DOWN.after - 0.04;
    loose.show(SHADE, on);
    if (on) { const k = 0.35 + 0.65 * smooth(clamp01(set / COMES_DOWN.after)); loose.put(SHADE, m.makeScale(9.5 * k, 1, 10.5 * k).setPosition(STAMPED.foot, 0.12, 0)); }
  }

  /** A flash at its great gun, and a moment later the shell can be seen coming down. */
  private fires(at: At, seconds: number): void {
    const { fx } = this.on, { giant } = this, live = this.live[(this.next = (this.next + 1) % SHELLS)];
    live.at.set(at.x, at.y, at.z);
    live.hitsAt = seconds;
    p.set(0, 97, 30).applyAxisAngle(UP, giant.yaw).add(giant.at);
    fx.muzzleFlash(p, d.subVectors(live.at, p).normalize(), 9, FIRE);
  }
  private shells(f: Frame): void {
    const puffs = f.time >= this.trailAt;
    const { loose, fx } = this.on, { giant } = this;
    this.live.forEach((l, i) => {
      l.hitsAt -= f.gameDt;
      const on = l.hitsAt > 0 && l.hitsAt < FALLS;
      loose.show(SHELL + i, on);
      if (!on) return;
      const t = l.hitsAt / FALLS;
      d.subVectors(giant.at, l.at).setY(0).normalize().multiplyScalar(AWAY).setY(HIGH);
      p.copy(l.at).addScaledVector(d, t);
      loose.put(SHELL + i, m.compose(p, turn.setFromUnitVectors(UP, q.copy(d).normalize()), one));
      if (puffs) fx.smoke(q.copy(p).addScaledVector(d, 0.2), 0.7, 1, 0.45, SOOT);
    });
    if (puffs) this.trailAt = f.time + 0.05;
  }

  /** All its guns at once, and the first of it comes down behind whoever runs. */
  private salvo(): void {
    const { fx, quake } = this.on;
    for (let i = 0; i < 4; i++) { this.gun(i); fx.muzzleFlash(p, d.subVectors(this.eye, p).normalize(), 8, FIRE); fx.tracer(p, q.set(this.eye.x - 12, 0, (i - 1.5) * 7), FIRE, 0.6); }
    quake(this.eye, 0.5, 30);
  }
  /** The front that keeps behind the player: shell after shell, over their head and into the ground they have just left. */
  private hunts(f: Frame, now: number): void {
    const { s: { chase: c, doneAt, stands }, fx } = this.on;
    if (!c || c.from === null || now < c.from || c.at >= c.def.to || doneAt !== null || f.time < this.huntAt) return;
    this.huntAt = f.time + HUNT.every;
    // Whoever stands about has them on all sides, and sees it.
    const k = this.n++, round = now - stands.since > HUNT.finds * 60, x = round ? this.eye.x - 6 + this.rnd() * 24 : c.at - this.rnd() * HUNT.deep, y = groundAt(x);
    p.set(x, y, round ? stands.at.z + (k % 4 < 2 ? 1 : -1) * (6 + this.rnd() * 9) : (this.rnd() * 2 - 1) * HUNT.wide);
    if (k % 2) fx.explosion(p, 2.4, FIRE, y);
    fx.spray(p, d.set(0.35, 1, (this.rnd() - 0.5) * 0.4).normalize(), 1.5, 2, 15, 0.16, SAND);
    // What flies furthest overtakes whoever runs.
    if (k % 3 === 0) fx.debris(p, d.set(0.9, 0.8, 0).normalize(), 5, 0.3, 19, y);
    if (k % 3 === 1) { d.copy(p); this.gun(k); fx.tracer(p, d, FIRE, 0.5); }
  }
  /** One that lands beside the way and in sight, so that nobody forgets what is behind them. */
  private beside(at: At): void {
    const { fx, quake } = this.on, y = groundAt(at.x), to = -Math.sign(at.z);
    p.set(at.x, Math.max(y, -8), at.z);
    fx.explosion(p, 3, FIRE, y);
    for (let i = 0; i < 2; i++) fx.spray(p, d.set((i - 0.5) * 0.3, 1, to * 0.2).normalize(), 1.9 - i * 0.4, 3, 17 + i * 6, 0.13, SAND);
    fx.debris(p, d.set(0.2, 1, to * 0.5).normalize(), 6, 0.35, 13, y);
    quake(p, 0.4, 34);
  }
  /** The mouth of one of the guns on its deck, into `p`. */
  private gun(k: number): void { p.set((k % 4 - 1.5) * 5, 74, 12).applyAxisAngle(UP, this.giant.yaw).add(this.giant.at); }

  /** Where one hits on the way: fire, stones and a ring, all of it low and soon gone, because there is more to come behind it. */
  private bursts(at: At): void {
    const { fx, quake } = this.on;
    p.set(at.x, at.y + 0.5, at.z);
    fx.explosion(p, 1.9, FIRE, at.y);
    fx.dustWall(p.setY(at.y), 1.5, 6, 0.9, 8);
    fx.debris(p, UP, 8, 0.32, 13, at.y);
    quake(p, 0.42, 34);
  }
  /** The rest of the battle: shells that land out in the desert on both sides, with columns of sand as high as a house. */
  private barrage(f: Frame): void {
    const { fx } = this.on, { aimed } = this, k = this.n++, { x } = f.camera.position, big = 1.3 + this.rnd() * 1.2;
    if (aimed.y > 0) {
      fx.explosion(aimed, 3.2 * big, FIRE, 0);
      for (let i = 0; i < 3; i++) fx.spray(aimed, d.set((this.rnd() - 0.5) * 0.3, 1, (this.rnd() - 0.5) * 0.3).normalize(), (1.9 - i * 0.3) * big, 3, (12 + i * 6) * Math.sqrt(big), 0.12, SAND);
    }
    aimed.set(x + 40 + this.rnd() * 90, 0.6, (k % 2 ? 1 : -1) * (32 + this.rnd() * 60));
    // From one of the guns on its deck, so that everybody can see whose they are.
    this.gun(k);
    fx.muzzleFlash(p, d.subVectors(aimed, p).normalize(), 4, FIRE);
    fx.tracer(p, aimed, FIRE, 0.5);
  }

  /** One of its feet is down, however far away: a ring of dust, a shake as strong as it is near, and the sound of it. */
  private tread({ x, z, leg, shut }: Tread): void {
    const { fx, quake, tread } = this.on, dist = Math.hypot(x - this.eye.x, z - this.eye.z), road = leg === this.giant.near && x === STAMPED.foot;
    p.set(x, 0, z);
    if (shut) this.closes();
    else if (road) this.stamps();
    else {
      fx.dustWall(p, 9, 30, 6, 14);
      for (let i = 0; i < 5; i++) fx.spray(q.set(x + Math.cos(i * 1.26) * 9, 1, z + Math.sin(i * 1.26) * 9), d.set(Math.cos(i * 1.26) * 0.5, 0.8, Math.sin(i * 1.26) * 0.5).normalize(), 5, 2, 17, 0.2, SAND);
      quake(this.eye, 0.12 + 0.5 * clamp01(1 - dist / 260), 30);
      // The sand jumps in front of whoever stands on it, however far off that was.
      if (this.eye.y < 3) for (let i = 0; i < 6; i++) { q.set(this.eye.x + 5 + i * 3, 0.1, (i % 2 ? 1 : -1) * (1.5 + i * 0.9)); fx.debris(q, UP, 3, 0.09, 4.5); fx.dust(q, 0.6, 3); }
    }
    // In the valley the walls shake with it, and sand runs off them on both sides of the way out.
    if (!road && this.eye.x > STAMPED.edge) for (let i = 0; i < 8; i++) { q.set(this.eye.x + 3 + i * 3, 2, (i % 2 ? 1 : -1) * 8.6); fx.shed(q, 1.5); if (i < 6) fx.debris(q, UP, 2, 0.3, 4, -STAMPED.deep); }
    // Heard from a third of the way: by its size it would be, and the sound engine knows only how far it is.
    tread(q.copy(p).sub(this.eye).multiplyScalar(1 / 3).add(this.eye));
  }

  /** On the road. */
  private stamps(): void {
    const { fx, quake } = this.on, x = STAMPED.foot;
    p.set(x, 0.1, 0);
    fx.dustWall(p, 10, 34, 2.2, 18);
    fx.shockwave(p, 30, 0xfff1cf, 0.8);
    fx.screen.impact(FIRE, 0.12);
    // Never over the pit: a crack is a picture on the ground, and whoever is down there would have it for a ceiling.
    fx.groundCrack(p.set(STAMPED.edge - 10, 0.05, 0), 9, 40);
    for (const k of [1, -1]) {
      fx.groundCrack(p.set(x - 3, 0.05, k * 14), 8, 40);
      for (let i = 0; i < 5; i++) { p.set(x - 11 + i * 5, 0.4, k * (6 + (i % 2) * 3)); fx.spray(p, d.set(-0.1, 0.8, k * 0.8).normalize(), 1.8, 2, 13 + (i % 3) * 3, 0.16, SAND); fx.debris(p, d.set(0.1, 1, k * 0.7).normalize(), 5, 0.6, 17, -4); }
    }
    quake(this.eye, 1, 30);
  }

  /** It goes through to the bottom of the pit, right behind whoever got out: the blast of it overtakes them. */
  private closes(): void {
    const { fx, quake } = this.on, x = STAMPED.foot + STAMPED.long / 2, y = -STAMPED.deep;
    fx.dustWall(p.set(x, y, 0), 2, 26, 1.3, 14, -Math.PI / 2, 0.5);
    for (const k of [1, -1]) {
      fx.debris(p.set(x + 0.5, y + 0.8, k * 2.5), d.set(1, 0.45, k * 0.1).normalize(), 9, 0.4, 21, y);
      fx.spray(p, d.set(1, 0.35, k * 0.12).normalize(), 1, 3, 20, 0.12, SAND);
      for (let i = 0; i < 4; i++) fx.shed(p.set(x + 3 + i * 5, 2.2, k * 8.8), 1.6);
    }
    fx.screen.impact(FIRE, 0.1);
    quake(this.eye, 1, 30);
  }
  /** It leans on whoever stays under it. */
  private grinds(at: At): void {
    const { fx, quake } = this.on;
    this.giant.grind();
    for (const k of [1, -1]) { fx.shed(p.set(at.x, at.y + 1.3, at.z + k * 1.5), 0.8); fx.debris(p, d.set(0.4, -0.4, k * 0.4).normalize(), 4, 0.2, 5, at.y); }
    quake(this.eye, 0.8, 30);
  }

  /** What it did to the ground. */
  private broken(t: number): void {
    const { loose } = this.on;
    if (!this.lies) {
      this.lies = t > 2;
      SHARDS.forEach(([x, z, tip, way], i) => {
        const k = clamp01((t - Math.abs(x - STAMPED.foot) * 0.006) / 0.28), a = tip * (k + 0.35 * Math.sin(k * Math.PI));
        loose.show(SHARD + i, k > 0);
        loose.put(SHARD + i, m.makeRotationFromEuler(e.set(0, way, a, 'YXZ')).setPosition(x, -0.75 + 0.5 * Math.sin(Math.min(1, k) * Math.PI), z));
      });
    }
  }
  /** Sand runs off its foot, while it hangs over the road and on to whoever slides through below. */
  private sheds(): void {
    const { fx } = this.on, k = this.n++, { x, y, z } = this.giant.feet[this.giant.near], a = k * 2.4;
    fx.shed(p.set(x + Math.cos(a) * 3.4, y - 0.6, z + Math.sin(a) * 4.4), 0.8);
    if (y > 1 && k % 2) fx.shed(p.set(x + Math.cos(a) * 8, y, z + Math.sin(a) * 8), 1.4);
  }
}
