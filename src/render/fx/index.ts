import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';
import { shared } from '../ink/material';
import { ELEMENT_COLORS } from '../ink/palettes';
import { fxMaterial } from './material';
import { gemShape, Pool, quadShape, stripShape } from './pool';
import { ScreenFx } from './screen';
import {
  Decal, decalFragment, decalVertex, Ribbon, ribbonFragment, ribbonVertex,
  Solid, solidFragment, solidVertex, Sprite, spriteFragment, spriteVertex,
} from './shaders';

export { fxScreenGlsl, fxScreenUniforms, ScreenFx } from './screen';

export type Element = keyof typeof ELEMENT_COLORS;
export interface Vec { readonly x: number; readonly y: number; readonly z: number }

export const FX_COLORS = {
  /** Ordinary gunfire. */
  gun: 0xff8a2a,
  enemyGun: 0xff4a2a,
  /** Everybody else's flames: red, without the white-hot middle of yours. */
  enemyFire: 0xff3d1e,
  explosion: 0xff6a24,
  shockwave: 0xffb63a,
  laser: 0xff2a1c,
  cable: 0xe8e0cc,
  /** A harpooner's: seen from anywhere, and nothing else is this yellow and this straight. */
  harpoon: 0xffc21e,
} as const;

export interface FxOptions {
  seed?: number;
  /** Pooled point lights, always in the scene. They are the only lights effects ever use. */
  lights?: number;
}

const MAST = 0xc9ccff;
/** Print in the biome's own inks instead of a fixed colour. */
const SCENERY = -1, GROUND = -2, SOOT = -3;
const UP: Vec = { x: 0, y: 1, z: 0 };
const STILL: Vec = { x: 0, y: 0, z: 0 };
const LASTING = 0, BRIEF = 1, HELD = 2;
const HELD_LINES = 48;

/**
 * Every effect in the world. Call spawn functions at any time, then `update` once
 * per frame just before rendering. Points are world metres, colours are hex.
 *
 * `grapple`, `laser` and `exhaust` show something that continues: call them every
 * frame while it lasts and they vanish by themselves when you stop.
 */
export class Fx {
  readonly group = new THREE.Group();
  readonly screen = new ScreenFx();

  private readonly time = { value: 0 };
  private readonly near = { value: new THREE.Vector2(1.5, 5) };
  private readonly sprites: Pool;
  private readonly ribbons: Pool;
  private readonly decals: Pool;
  private readonly solids: Pool;
  private readonly pools: Pool[];
  private readonly random: () => number;
  private readonly lamps: { light: THREE.PointLight; power: number; born: number; life: number }[] = [];
  private held = 0;
  private heldBefore = 0;
  private motes = false;
  // Scratch direction, so spawning allocates nothing.
  private readonly d = { x: 0, y: 1, z: 0 };
  private readonly q = { x: 0, y: 0, z: 0 };
  private readonly p = { x: 0, y: 0, z: 0 };
  private readonly s = { x: 0, y: 0, z: 0 };

  constructor(options: FxOptions = {}) {
    this.random = createSeededRandom(options.seed ?? 1);
    const uniforms = {
      uTime: this.time, uPixel: shared.pixel, uDotSize: shared.dotSize, uInk: shared.line,
      uScenery: shared.ramps.scenery, uGround: shared.ramps.ground, uFogColor: shared.fogColor, uFog: shared.fog, uRoom: this.near,
    };
    this.decals = new Pool('fx-decals', quadShape(), fxMaterial('fx-decal', decalVertex, decalFragment, uniforms, {
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), [80, 48]);
    this.solids = new Pool('fx-solids', gemShape(), fxMaterial('fx-solid', solidVertex, solidFragment, uniforms), [96, 224]);
    this.ribbons = new Pool('fx-ribbons', stripShape(14), fxMaterial('fx-ribbon', ribbonVertex, ribbonFragment, uniforms), [1, 230, HELD_LINES]);
    this.sprites = new Pool('fx-sprites', quadShape(), fxMaterial('fx-sprite', spriteVertex, spriteFragment, uniforms), [240, 400]);
    this.pools = [this.decals, this.solids, this.ribbons, this.sprites];
    // Decals first: later families test against their depth.
    this.pools.forEach((p, i) => { p.mesh.renderOrder = 10 + i; this.group.add(p.mesh); });
    this.group.name = 'fx';
    for (let i = 0; i < (options.lights ?? 4); i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 1.6);
      this.lamps.push({ light, power: 0, born: 0, life: 0 });
      this.group.add(light);
    }
  }

  /**
   * `time` is game time in seconds, so effects slow down with slow-mo and stop with
   * hit-stop. `realDt` drives the screen layer, which must keep moving.
   */
  update(time: number, realDt: number): void {
    // Held lines nobody asked for this frame go out.
    for (let i = this.held; i < this.heldBefore; i++) this.ribbons.claim(HELD, -1e6, 0);
    this.ribbons.rewind(HELD);
    this.heldBefore = this.held;
    this.held = 0;
    this.time.value = time;
    for (const l of this.lamps) {
      const t = l.life > 0 ? (time - l.born) / l.life : 1;
      l.light.intensity = t >= 0 && t < 1 ? l.power * (1 - t) * (1 - t) : 0;
    }
    for (const p of this.pools) p.flush(time);
    if (this.heldBefore) this.ribbons.mesh.visible = true;
    this.screen.update(realDt);
  }

  /** Metres in front of the eye that fire, smoke and rubble keep clear of: gone within the first, whole from the second. */
  room([gone, whole]: readonly [number, number]): void {
    this.near.value.set(gone, whole);
  }

  /** Removes everything at once, for example between arenas. */
  clear(): void {
    for (const p of this.pools) p.clear();
    for (const l of this.lamps) l.life = 0;
    this.held = this.heldBefore = 0;
    this.motes = false;
    this.screen.clear();
  }

  dispose(): void {
    for (const p of this.pools) p.dispose();
    for (const l of this.lamps) l.light.dispose();
    this.group.removeFromParent();
  }

  // ---------------------------------------------------------------- places

  /** Acid on the boil: a bubble bursts and spits drops that fall straight back in. Nothing floats off, or it would look like something to pick up. Call a few times a second. */
  fume(at: Vec, color: number): void {
    this.set(this.s, 0, 0.5, 0);
    this.sprite(BRIEF, Sprite.ring, at, this.s, 0.5, 0.35 + this.random() * 0.3, 1, color);
    for (let i = 0; i < 4; i++) {
      this.set(this.s, (this.random() - 0.5) * 1.8, 2.4 + this.random() * 2, (this.random() - 0.5) * 1.8);
      this.sprite(BRIEF, Sprite.smoke, at, this.s, 0.6 + this.random() * 0.15, 0.07 + this.random() * 0.08, 0.9, color, 0, 0, 11);
    }
  }

  /** A ring that opens around something to grab, once. `size` in metres. */
  ping(at: Vec, size: number, color: number): void {
    this.sprite(BRIEF, Sprite.ring, at, STILL, 0.5, size * 0.45, 2.3, color);
  }

  // ---------------------------------------------------------------- gunfire

  /** Star at a barrel. `size` in metres: 0.35 for a pistol, 2 for a titan cannon. */
  muzzleFlash(at: Vec, dir: Vec, size = 0.4, color: number = FX_COLORS.gun): void {
    this.sprite(BRIEF, Sprite.star, at, STILL, 0.07, size, 1.15, color, 9);
    // One long tongue along the barrel.
    this.set(this.q, at.x + dir.x * size * 2.4, at.y + dir.y * size * 2.4, at.z + dir.z * size * 2.4);
    this.ribbon(BRIEF, Ribbon.trail, at, this.q, 0.06, size * 0.3, 0, color);
    if (size > 1) this.flash(at, color, 30 * size, size * 8, 0.08);
  }

  /** Bullet line from barrel to hit point. */
  tracer(from: Vec, to: Vec, color: number = FX_COLORS.gun, width = 0.035): void {
    const far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const length = Math.min(9, far * 0.6 + 0.5);
    this.ribbon(BRIEF, Ribbon.tracer, from, to, 0.03 + (far + length) / 260, width, length, color, 1.6);
  }

  /** Shot hitting something hard: star, sparks and chips. `size` about 0.4 for a rifle. */
  impact(at: Vec, normal: Vec, size = 0.4, color: number = FX_COLORS.gun): void {
    this.set(this.q, at.x + normal.x * size * 0.3, at.y + normal.y * size * 0.3, at.z + normal.z * size * 0.3);
    this.sprite(BRIEF, Sprite.star, this.q, STILL, 0.13, size, 1.25, color, 8, 0, 0, size * 0.7);
    this.sparks(at, normal, 4, color, 6 + size * 4);
    this.debris(at, normal, 2, size * 0.14, 3.5);
  }

  /** Railgun shot: a torn bar of light that breaks up. */
  beam(from: Vec, to: Vec, width = 0.5, color: number = FX_COLORS.explosion, seconds = 0.45): void {
    this.ribbon(BRIEF, Ribbon.beam, from, to, seconds, width, 0, color, 2);
  }

  // ---------------------------------------------------------------- small pieces

  sparks(at: Vec, dir: Vec, count = 8, color: number = FX_COLORS.gun, speed = 9): void {
    for (let i = 0; i < count; i++) {
      this.cone(dir, 0.75);
      const v = speed * (0.4 + this.random() * 0.8);
      this.set(this.q, this.d.x * v, this.d.y * v, this.d.z * v);
      this.ribbon(BRIEF, Ribbon.spark, at, this.q, 0.25 + this.random() * 0.35, 0.02 + speed * 0.0012, 0.05 + this.random() * 0.04, color, 1.1, 1.6, 14);
    }
  }

  /** Cartoon puffs with inked edges. Without a colour they print in the biome's inks. */
  smoke(at: Vec, size = 1, count = 4, seconds = 1.4, color: number = SCENERY): void {
    for (let i = 0; i < count; i++) {
      this.scatter(at, size * 0.5);
      this.set(this.s, (this.random() - 0.5) * size, size * (0.5 + this.random() * 0.7), (this.random() - 0.5) * size);
      this.sprite(BRIEF, Sprite.smoke, this.q, this.s, seconds * (0.65 + this.random() * 0.5), size * (0.45 + this.random() * 0.35), 1.8, color, 0, 1.2);
    }
  }

  /** Water or snow thrown along `dir`, that rises and falls back. `size` is one puff in metres. */
  spray(at: Vec, dir: Vec, size: number, count: number, speed: number, spread = 0.3, color: number = GROUND): void {
    for (let i = 0; i < count; i++) {
      this.cone(dir, spread);
      const v = speed * (0.55 + this.random() * 0.6);
      this.scatter(at, size * 0.6);
      this.set(this.s, this.d.x * v, this.d.y * v, this.d.z * v);
      this.sprite(BRIEF, Sprite.smoke, this.q, this.s, 0.7 + this.random() * 0.7, size * (0.5 + this.random() * 0.6), 1.7, color, 0, 0.5, 13);
    }
  }

  /** A lump of snow coming loose and breaking up as it drops. */
  shed(at: Vec, size: number): void {
    this.scatter(at, size);
    this.set(this.s, (this.random() - 0.5) * 1.5, -1, (this.random() - 0.5) * 1.5);
    this.sprite(BRIEF, Sprite.smoke, this.q, this.s, 0.9 + this.random() * 0.4, size * (0.5 + this.random() * 0.5), 1.6, GROUND, 0, 0.2, 9);
  }

  /** Low ring of ground dust, for footsteps, landings and stomps. */
  dust(at: Vec, size = 1, count = 7): void {
    const turn = this.random() * 6.28;
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * 6.28, v = size * (2.4 + this.random() * 1.6), k = size * 0.4;
      this.set(this.q, at.x + Math.cos(a) * k, at.y + size * 0.16, at.z + Math.sin(a) * k);
      this.set(this.s, Math.cos(a) * v, size * 0.45, Math.sin(a) * v);
      this.sprite(BRIEF, Sprite.smoke, this.q, this.s, 0.5 + this.random() * 0.4, size * (0.26 + this.random() * 0.18), 2, GROUND, 0, 3.2);
    }
  }

  /**
   * Smoke or steam blown out of your own machine, right outside the glass. Everybody else's keeps its
   * distance from the eye; this is meant to cross the view, so it is thin and gone in half a second.
   */
  vent(at: Vec, dir: Vec, size = 0.5, count = 3, speed = 5, color: number = SCENERY): void {
    for (let i = 0; i < count; i++) {
      this.cone(dir, 0.22);
      const v = speed * (0.5 + this.random() * 0.8);
      this.scatter(at, size * 0.3);
      this.set(this.s, this.d.x * v, this.d.y * v + 0.4, this.d.z * v);
      this.sprite(BRIEF, Sprite.smoke, this.q, this.s, 0.32 + this.random() * 0.24, size * (0.5 + this.random() * 0.4), 2, color, 1, 3.5);
    }
  }

  /** Streaks of air past a machine moving along `dir`, around a point in front of it. */
  rush(at: Vec, dir: Vec, count = 4, wide = 7, long = 9): void {
    for (let i = 0; i < count; i++) {
      this.scatter(at, wide);
      this.set(this.s, this.q.x + dir.x * long, this.q.y + dir.y * long, this.q.z + dir.z * long);
      this.set(this.p, this.q.x - dir.x * long, this.q.y - dir.y * long, this.q.z - dir.z * long);
      this.ribbon(BRIEF, Ribbon.streak, this.s, this.p, 0.16 + this.random() * 0.1, 0.045 + this.random() * 0.045, long * 0.9, 0xffffff, 2);
    }
  }

  /**
   * A wall of dust that rolls outwards over the ground, from `radius` metres to about `reach`.
   * `towards` is a heading and `arc` how far to each side of it, in radians; half a turn is the whole ring.
   */
  dustWall(at: Vec, radius: number, reach: number, size: number, count: number, towards = 0, arc = Math.PI): void {
    const drag = 2.4;
    for (let i = 0; i < count; i++) {
      const a = towards + (((i + this.random() * 0.8) / count) * 2 - 1) * arc, v = (reach - radius) * drag * (0.85 + this.random() * 0.3), k = size * (0.75 + this.random() * 0.5);
      this.set(this.q, at.x - Math.sin(a) * radius, at.y + k * 0.5, at.z - Math.cos(a) * radius);
      this.set(this.s, -Math.sin(a) * v, k * 0.9, -Math.cos(a) * v);
      this.sprite(BRIEF, Sprite.smoke, this.q, this.s, 0.85 + this.random() * 0.4, k * 0.6, 1.9, GROUND, 0, drag);
    }
  }

  /** Rubble that flies, bounces once and lies still. `floor` is the ground height under it. `own`: the player threw it up, so it stays whole near the eye. */
  debris(at: Vec, dir: Vec, count = 8, size = 0.2, speed = 7, floor = 0, color: number = SCENERY, own = false): void {
    for (let i = 0; i < count; i++) {
      this.cone(dir, 0.8);
      const v = speed * (0.45 + this.random() * 0.8), k = size * (0.5 + this.random());
      this.set(this.q, this.d.x * v, this.d.y * v, this.d.z * v);
      this.solid(BRIEF, Solid.chunk, at, this.q, 1.6 + this.random() * 1.6, k, k * 0.8, color, (this.random() - 0.5) * 18, 0, 16, Math.min(floor + k * 0.3, at.y), own ? 1 : 0);
    }
  }

  /**
   * The ground breaks up: slabs jump out of it in rows, one after the other, away from `at`.
   * `towards` is a heading, `near` and `far` the first and last row in metres.
   */
  heave(at: Vec, towards: number, near: number, far: number, size = 1): void {
    const rows = Math.max(1, Math.min(4, Math.round((far - near) / 3.5) + 1));
    for (let row = 0; row < rows; row++) {
      const away = near + (rows > 1 ? (row / (rows - 1)) * (far - near) : 0), count = 6 + row;
      // Behind the ring that runs ahead of them.
      this.later(0.05 + row * 0.055);
      for (let i = 0; i < count; i++) {
        const a = towards + ((i + 0.2 + this.random() * 0.6) / count - 0.5) * 1.9, r = away + (this.random() - 0.5) * 1.6, x = -Math.sin(a), z = -Math.cos(a);
        const tall = size * (1 - row * 0.13) * (0.7 + this.random() * 0.8);
        this.set(this.q, at.x + x * r, at.y, at.z + z * r);
        // Tipped over, away from the blow.
        this.set(this.s, x * 0.75 + (this.random() - 0.5) * 0.7, 1, z * 0.75 + (this.random() - 0.5) * 0.7);
        this.solid(LASTING, Solid.crystal, this.q, this.s, 0.9 + this.random() * 0.5, tall, tall * 0.55, GROUND, 0, 0, 0, 0, 1);
      }
    }
    this.later(0);
  }

  /** Slabs hanging in the air and slowly turning, as around an ejecting pilot. */
  floatingDebris(at: Vec, radius = 8, count = 14, seconds = 3): void {
    for (let i = 0; i < count; i++) {
      this.scatter(at, radius);
      this.set(this.s, (this.random() - 0.5) * 2, 0.6 + this.random() * 1.6, (this.random() - 0.5) * 2);
      const k = 0.12 + this.random() * this.random() * 0.7;
      this.solid(BRIEF, Solid.chunk, this.q, this.s, seconds * (0.7 + this.random() * 0.5), k, k * 1.3, SCENERY, 1 + this.random() * 2.5, 0.4, 0, -1e5);
    }
  }

  /** Fills the air around the camera with drifting flakes until `clear`. Call once per arena. */
  ambientDust(count = 60, wind: Vec = { x: 0.5, y: -0.25, z: 0.2 }): void {
    if (this.motes) return;
    this.motes = true;
    this.drift(count, wind);
  }

  /** More flakes on top of those, moving another way. They stay until `clear` as well. */
  drift(count: number, wind: Vec): void {
    for (let i = 0; i < count; i++) {
      this.set(this.q, this.random() * 26, this.random() * 14, this.random() * 26);
      const at = this.sprites.claim(LASTING, this.time.value, 1e6);
      this.sprites.fill(at, this.q, wind, SCENERY, Sprite.mote);
      this.sprites.rest(at, 0.018 + this.random() * 0.03, 1, this.random() * 6, this.random(), 0, 0, 0, (this.random() - 0.5) * 3);
    }
  }

  // ---------------------------------------------------------------- on the ground

  shockwave(at: Vec, radius = 8, color: number = FX_COLORS.shockwave, seconds = 0.5, normal: Vec = UP): void {
    this.decal(BRIEF, Decal.shockwave, at, normal, radius, seconds, color);
  }

  groundCrack(at: Vec, radius = 4, seconds = 9, arms = 7): void {
    this.decal(LASTING, Decal.crack, at, UP, radius, seconds, 0, arms + Math.floor(this.random() * 4));
  }

  scorch(at: Vec, radius = 3, seconds = 14, normal: Vec = UP): void {
    this.decal(LASTING, Decal.scorch, at, normal, radius, seconds, 0);
  }

  /** Burning floor with standing flames. Pass how long the zone really lasts. `tall` 1 is a puddle on fire, 3 a wall of it. */
  burningGround(at: Vec, radius = 3, seconds = 4, tall = 1, color: number = ELEMENT_COLORS.fire): void {
    this.decal(LASTING, Decal.burn, at, UP, radius, seconds, color);
    const count = Math.min(22, Math.round(5 + radius * 3.2));
    for (let i = 0; i < count; i++) {
      // Even spread over the disc, tallest in the middle.
      const k = Math.sqrt((i + 0.5) / count), a = i * 2.39996 + this.random() * 0.5;
      this.set(this.q, at.x + Math.cos(a) * k * radius * 0.82, at.y, at.z + Math.sin(a) * k * radius * 0.82);
      this.sprite(LASTING, Sprite.lick, this.q, STILL, seconds * (0.9 + this.random() * 0.1), (1.05 - 0.45 * k) * (0.5 + 0.13 * radius) * (0.7 + this.random() * 0.5) * tall, 1, color, 0.55 + this.random() * 0.4);
    }
  }

  /** What enemies leave instead of blood: black ink on a surface, and drops in the air. */
  inkSplat(at: Vec, normal: Vec = UP, size = 1, dir: Vec = normal): void {
    this.decal(LASTING, Decal.splat, at, normal, size, 12, 0);
    for (let i = 0; i < 6; i++) {
      this.cone(dir, 0.6);
      const v = size * (3 + this.random() * 5);
      this.set(this.q, this.d.x * v, this.d.y * v, this.d.z * v);
      this.ribbon(BRIEF, Ribbon.spark, at, this.q, 0.35 + this.random() * 0.25, size * (0.03 + this.random() * 0.04), 0.045, SCENERY, 1.5, 1, 16);
    }
  }

  // ---------------------------------------------------------------- lines

  /** One jagged arc between two points, with small forks. However far off, it is a bold stroke with an ink edge. */
  lightning(from: Vec, to: Vec, color: number = ELEMENT_COLORS.shock, width = 0.15, seconds = 0.32): void {
    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, far = Math.hypot(x, y, z);
    this.ribbon(BRIEF, Ribbon.bolt, from, to, seconds, width, Math.min(0.13 * far, 1.4), color, 11);
    for (let i = 0; i < 2; i++) {
      const u = 0.25 + this.random() * 0.45, k = far * 0.16;
      this.set(this.s, from.x + x * u, from.y + y * u, from.z + z * u);
      this.set(this.q, this.s.x + x * 0.22 + (this.random() - 0.5) * k * 2, this.s.y + y * 0.22 + (this.random() - 0.5) * k * 2, this.s.z + z * 0.22 + (this.random() - 0.5) * k * 2);
      this.ribbon(BRIEF, Ribbon.bolt, this.s, this.q, seconds * 0.7, width * 0.6, k * 0.5, color, 5);
    }
  }

  /** Call every frame. `slack` 1 = just fired and whipping, 0 = pulled tight. */
  grapple(from: Vec, to: Vec, slack = 0, color: number = FX_COLORS.cable, width = 0.013): void {
    this.hold(Ribbon.cable, from, to, width, slack * 0.35, color, 1.5, slack);
  }

  /** Call every frame. `charge` 0..1: broken line while aiming, solid just before the shot. */
  laser(from: Vec, to: Vec, charge = 0, color: number = FX_COLORS.laser): void {
    this.hold(Ribbon.laser, from, to, 0.012 + 0.03 * charge * charge, 0, color, 1.1, charge);
  }

  /** Call every frame. Flame behind a rocket, jump-jet or dash, from the nozzle to its tip. */
  exhaust(nozzle: Vec, tip: Vec, width = 0.16, color: number = FX_COLORS.explosion): void {
    this.hold(Ribbon.trail, nozzle, tip, width, 0, color, 2, 0);
  }

  /** Call as a rocket moves, with its last and current position. Leaves puffs that hang in the air. `own`: they start right outside the glass and show there. */
  rocketTrail(from: Vec, to: Vec, size = 0.3, own = false): void {
    const far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const want = far / (size * 1.6), count = Math.floor(want) + (this.random() < want % 1 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const u = (i + this.random()) / count;
      this.set(this.q, from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u, from.z + (to.z - from.z) * u);
      this.set(this.s, (this.random() - 0.5) * size, size * 0.8, (this.random() - 0.5) * size);
      this.sprite(BRIEF, Sprite.smoke, this.q, this.s, 0.6 + this.random() * 0.35, size * (0.6 + this.random() * 0.4), 1.9, SCENERY, own ? 1 : 0, 1.5);
    }
  }

  /** Call every tick while a flamethrower fires. `dir` is a unit vector, `range` in metres. `own`: it starts right in front of the eye and stays whole there. */
  flamethrower(at: Vec, dir: Vec, range = 11, own = false, color: number = ELEMENT_COLORS.fire): void {
    for (let i = 0; i < 2; i++) {
      this.cone(dir, 0.14);
      const life = 0.5 + this.random() * 0.2, drag = 1.6, v = (range * drag) / (1 - Math.exp(-drag * life));
      this.set(this.s, this.d.x * v, this.d.y * v, this.d.z * v);
      this.sprite(BRIEF, Sprite.fireball, at, this.s, life, range * 0.032, 4.2, color, own ? 1 : 0, drag, -5);
    }
  }

  // ---------------------------------------------------------------- explosions

  /** Grenade or rocket. `radius` is the damage radius. */
  explosion(at: Vec, radius = 3, color: number = FX_COLORS.explosion, floor = 0): void {
    this.set(this.s, 0, floor, 0);
    this.sprite(BRIEF, Sprite.star, at, this.s, 0.2, radius * 1.25, 1.2, color, 13, 0, 0, radius * 0.4);
    for (let i = 0; i < 6; i++) this.fireball(at, radius, color, 0);
    this.spikes(at, radius * 1.5, 8, 0.34, color);
    this.smoke(at, radius * 0.7, 4, 1.1, SOOT);
    this.sparks(at, UP, 8, color, radius * 5);
    this.debris(at, UP, 7, radius * 0.08, radius * 3.2, floor);
    if (at.y - floor < radius) {
      this.set(this.q, at.x, floor, at.z);
      this.scorch(this.q, radius * 0.9);
      this.shockwave(this.q, radius * 1.7, undefined, 0.35);
    }
    this.flash(at, color, 40 * radius, radius * 4, 0.35);
  }

  /**
   * A titan going up: a huge spiked burst, billowing fire, rubble, a ring racing over the
   * ground and a cracked, burnt crater. `size` 1 = one titan. `at` is its chest.
   * Pair it with `screen.impact()` when the player is close or ejecting.
   */
  titanExplosion(at: Vec, size = 1, color: number = FX_COLORS.explosion, floor = 0): void {
    const R = 9 * size, bright = color === FX_COLORS.explosion ? 0xffc93a : color;
    this.set(this.s, 0, floor, 0);
    this.sprite(BRIEF, Sprite.star, at, this.s, 0.42, R * 1.5, 1.25, color, 17);
    this.sprite(BRIEF, Sprite.star, at, this.s, 0.3, R * 0.95, 1.3, bright, 11, 0, 0, 1.5 * size);
    this.spikes(at, R * 1.9, 26, 0.75, bright);
    this.spikes(at, R * 1.25, 14, 0.95, color);
    for (let i = 0; i < 16; i++) this.fireball(at, R * 0.72, color, i < 9 ? 0 : 0.12 + this.random() * 0.3);
    this.set(this.p, at.x, at.y + 2 * size, at.z);
    this.later(0.35);
    this.smoke(this.p, 5.5 * size, 8, 2, SOOT);
    this.later(0);
    this.sparks(at, UP, 26, bright, 30 * size);
    this.debris(at, UP, 26, 0.55 * size, 19 * size, floor);
    this.floatingDebris(at, R, 10);
    if (at.y - floor < R) {
      this.set(this.q, at.x, floor, at.z);
      this.groundCrack(this.q, R * 1.15, 14);
      this.scorch(this.q, R * 0.7, 18);
      this.shockwave(this.q, R * 2.6, undefined, 0.75);
      this.set(this.p, at.x, floor, at.z);
      this.dust(this.p, 3.2 * size, 12);
    }
    this.flash(at, color, 900 * size, 48 * size, 0.7);
  }

  // ---------------------------------------------------------------- elements

  /**
   * An element going off around a point on the ground: stomps, dashes, ejects, pulses.
   * `strength` 0..1 scales how much flies about, for small triggers.
   */
  element(element: Element, at: Vec, radius = 4, strength = 1): void {
    const color = ELEMENT_COLORS[element], many = (n: number) => Math.max(1, Math.round(n * strength));
    if (element === 'shock') {
      this.decal(BRIEF, Decal.shock, at, UP, radius, 0.5, color);
      const arcs = many(6), turn = this.random() * 6.28;
      for (let i = 0; i < arcs; i++) {
        const a = turn + (i / arcs) * 6.28, k = radius * (0.7 + this.random() * 0.3);
        this.set(this.q, at.x, at.y + 0.5, at.z);
        this.set(this.d, at.x + Math.cos(a) * k, at.y + 0.1 + this.random() * radius * 0.35, at.z + Math.sin(a) * k);
        this.ribbon(BRIEF, Ribbon.bolt, this.q, this.d, 0.3 + this.random() * 0.2, 0.07 + radius * 0.02, radius * 0.17, color, 4);
      }
      for (let i = many(4); i-- > 0;) {
        this.ringPoint(at, radius * 0.7, 0.8 + this.random() * 1.2);
        this.sprite(BRIEF, Sprite.bolt, this.q, STILL, 0.35 + this.random() * 0.2, 0.3 + radius * 0.07, 1, color);
      }
    } else if (element === 'fire') {
      this.decal(BRIEF, Decal.flames, at, UP, radius, 0.6, color);
      for (let i = many(13); i-- > 0;) {
        this.ringPoint(at, radius * (0.25 + this.random() * 0.7), 0);
        this.set(this.s, (this.q.x - at.x) * 1.2, 0.8, (this.q.z - at.z) * 1.2);
        this.sprite(BRIEF, Sprite.lick, this.q, this.s, 0.5 + this.random() * 0.4, 0.45 + radius * 0.2 * (0.5 + this.random()), 1, color, 0, 3);
      }
    } else if (element === 'frost') {
      this.decal(LASTING, Decal.ice, at, UP, radius, 2.2, color);
      this.crystals(at, radius * 0.75, many(12), 2, 0.5 + radius * 0.26);
      for (let i = many(9); i-- > 0;) {
        this.cone(UP, 0.8);
        const v = 4 + this.random() * 6;
        this.set(this.s, this.d.x * v, this.d.y * v, this.d.z * v);
        this.solid(BRIEF, Solid.shard, at, this.s, 0.5 + this.random() * 0.3, 0.35 + radius * 0.05, 0.07 + radius * 0.01, color, 0, 0.5, 14, 0);
      }
    } else if (element === 'magnet') {
      this.decal(BRIEF, Decal.magnet, at, UP, radius, 0.75, color);
      this.set(this.q, at.x, at.y + 1.1, at.z);
      this.sprite(BRIEF, Sprite.ring, this.q, STILL, 0.7, radius * 0.55, 1, color);
      // Loose rubble is dragged in: it is thrown inwards and stops at the middle.
      for (let i = many(9); i-- > 0;) {
        this.ringPoint(at, radius, 0.3 + this.random() * 1.5);
        this.set(this.s, (at.x - this.q.x) * 2.6, 0.4, (at.z - this.q.z) * 2.6);
        this.solid(BRIEF, Solid.chunk, this.q, this.s, 0.8, 0.12 + this.random() * 0.14, 0.12, SCENERY, 9, 2.6, 0, -1e5);
      }
    } else {
      this.decal(BRIEF, Decal.streaks, at, UP, radius * 1.15, 0.45, color);
      for (let i = many(16); i-- > 0;) {
        const a = this.random() * 6.28, k = radius * (0.25 + this.random() * 0.3), h = 0.25 + this.random() * 2;
        this.set(this.q, at.x + Math.cos(a) * k, at.y + h, at.z + Math.sin(a) * k);
        this.set(this.d, at.x + Math.cos(a) * radius * 1.6, at.y + h * 1.25, at.z + Math.sin(a) * radius * 1.6);
        this.ribbon(BRIEF, Ribbon.streak, this.q, this.d, 0.3 + this.random() * 0.18, 0.05 + radius * 0.012, radius * 1.05, color, 4);
      }
    }
  }

  /** Small mark over something affected by an element. Call about 6 times a second per target. */
  status(element: Element, at: Vec, size = 0.4): void {
    const color = ELEMENT_COLORS[element];
    this.scatter(at, size * 1.3);
    this.set(this.s, 0, 0.7, 0);
    if (element === 'shock') this.sprite(BRIEF, Sprite.bolt, this.q, STILL, 0.25, size, 1, color);
    else if (element === 'fire') this.sprite(BRIEF, Sprite.lick, this.q, this.s, 0.45, size * 1.1, 1, color);
    else if (element === 'frost') this.sprite(BRIEF, Sprite.crystal, this.q, this.s, 0.5, size * 0.9, 1, color, this.random() - 0.5);
    else if (element === 'magnet') this.sprite(BRIEF, Sprite.ring, at, STILL, 0.45, size * 2, 1, color);
    else this.sprite(BRIEF, Sprite.chevron, this.q, this.s, 0.4, size * 0.8, 1, color);
  }

  /**
   * An instant shot that carries an element: its line in that colour, and the element's own shapes riding on it.
   * Few of them, and early on its way: from there on it closes in on the aim point, which has to stay free.
   */
  charged(element: Element, from: Vec, to: Vec, heavy = false): void {
    const color = ELEMENT_COLORS[element], x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, far = Math.hypot(x, y, z), size = heavy ? 0.45 : 0.2;
    this.tracer(from, to, color, heavy ? 0.14 : 0.055);
    if (element === 'shock') return this.ribbon(BRIEF, Ribbon.bolt, from, to, 0.16, heavy ? 0.13 : 0.05, Math.min(0.05 * far, heavy ? 0.9 : 0.45), color, heavy ? 5 : 3);
    for (let i = 0, n = heavy ? 2 : 1; i < n; i++) {
      const u = 0.12 + this.random() * 0.3;
      this.set(this.p, from.x + x * u, from.y + y * u, from.z + z * u);
      this.mark(element, this.p, size);
    }
  }

  /** One small shape of an element, where something carrying it goes past or lands. */
  mark(element: Element, at: Vec, size = 0.3): void {
    const color = ELEMENT_COLORS[element];
    this.set(this.s, 0, 0.8, 0);
    if (element === 'shock') this.sprite(BRIEF, Sprite.bolt, at, STILL, 0.2, size, 1, color);
    else if (element === 'fire') this.sprite(BRIEF, Sprite.lick, at, this.s, 0.32, size * 1.2, 1, color);
    else if (element === 'frost') this.sprite(BRIEF, Sprite.crystal, at, this.s, 0.38, size, 1, color, (this.random() - 0.5) * 6);
    else if (element === 'magnet') this.sprite(BRIEF, Sprite.ring, at, STILL, 0.3, size * 1.15, 1, color);
    else this.sprite(BRIEF, Sprite.chevron, at, this.s, 0.26, size, 1, color);
  }

  /**
   * An element running away over the ground in front of you, row after row, as the answer to a stomp seen from the
   * seat: `towards` is a heading, `near` and `far` the first and last row in metres.
   */
  wave(element: Element, at: Vec, towards: number, near: number, far: number, size = 1): void {
    const color = ELEMENT_COLORS[element], rows = 4;
    for (let row = 0; row < rows; row++) {
      const away = near + (row / (rows - 1)) * (far - near), count = 6 + row;
      this.later(0.04 + row * 0.07);
      for (let i = 0; i < count; i++) {
        const a = towards + ((i + 0.25 + this.random() * 0.5) / count - 0.5) * 2, x = -Math.sin(a), z = -Math.cos(a), tall = size * (0.8 + this.random() * 0.5);
        this.set(this.q, at.x + x * away, at.y, at.z + z * away);
        if (element === 'fire') this.sprite(BRIEF, Sprite.lick, this.q, STILL, 0.6 + this.random() * 0.25, tall * 1.3, 1, color);
        else if (element === 'frost') this.solid(LASTING, Solid.crystal, this.q, this.set(this.s, x * 0.6, 1, z * 0.6), 1 + this.random() * 0.4, tall * 2.6, tall * 0.55, color, 0, 0, 0, 0, 1);
        else if (element === 'shock') {
          // Each row is one long bolt lying across your way, from post to post.
          const b = a + 2.1 / count, r = away + (this.random() - 0.5) * 1.5;
          this.set(this.p, at.x + x * away, at.y + 0.5 + this.random(), at.z + z * away);
          this.set(this.s, at.x - Math.sin(b) * r, at.y + 0.5 + this.random(), at.z - Math.cos(b) * r);
          this.ribbon(BRIEF, Ribbon.bolt, this.p, this.s, 0.45, 0.24 * size, 0.7 * size, color, 7);
        } else if (element === 'overdrive') {
          this.q.y += 0.9 + this.random() * 0.6;
          this.set(this.p, this.q.x + x * 9, this.q.y + 0.4, this.q.z + z * 9);
          if (i % 2) this.ribbon(BRIEF, Ribbon.streak, this.q, this.p, 0.4, 0.2 * size, 5, color, 6);
          else this.sprite(BRIEF, Sprite.chevron, this.q, this.set(this.s, x * 7, 0.5, z * 7), 0.55, tall * 0.95, 1, color);
        } else if (i % 2) { this.q.y += 1; this.sprite(BRIEF, Sprite.ring, this.q, STILL, 0.6, tall * 1.7, 1, color); }
      }
    }
    this.later(0);
  }

  /** A shot or dash carrying an element. Same shapes, drawn along a line. */
  elementTrail(element: Element, from: Vec, to: Vec): void {
    const color = ELEMENT_COLORS[element];
    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, far = Math.hypot(x, y, z);
    if (element === 'shock') return this.lightning(from, to, color, 0.08);
    if (element === 'overdrive') {
      for (let i = 0; i < 5; i++) {
        this.scatter(from, 0.7);
        this.set(this.d, this.q.x + x, this.q.y + y, this.q.z + z);
        this.ribbon(BRIEF, Ribbon.streak, this.q, this.d, 0.22 + this.random() * 0.12, 0.045, far * 0.7, color, 4);
      }
      return;
    }
    const count = Math.min(14, Math.ceil(far * 1.6));
    for (let i = 0; i < count; i++) {
      const u = (i + this.random()) / count;
      this.set(this.d, from.x + x * u, from.y + y * u, from.z + z * u);
      this.scatter(this.d, 0.22);
      this.set(this.s, 0, 0.5, 0);
      const life = 0.35 + u * 0.3;
      if (element === 'fire') this.sprite(BRIEF, Sprite.lick, this.q, this.s, life, 0.3 + this.random() * 0.3, 1, color);
      else if (element === 'frost') this.sprite(BRIEF, Sprite.crystal, this.q, this.s, life, 0.2 + this.random() * 0.2, 1, color, (this.random() - 0.5) * 6);
      else if (i % 2 === 0) this.sprite(BRIEF, Sprite.ring, this.d, STILL, life, 0.55, 1, color);
    }
  }

  /** Long splinters of ice thrown up in a fountain. `size` is the length of one in metres. */
  splinters(at: Vec, count: number, size: number, speed: number, floor = 0, color: number = ELEMENT_COLORS.frost): void {
    for (let i = 0; i < count; i++) {
      this.cone(UP, 0.6);
      const v = speed * (0.5 + this.random() * 0.6), k = size * (0.5 + this.random());
      this.set(this.s, this.d.x * v, this.d.y * v, this.d.z * v);
      this.solid(BRIEF, Solid.shard, at, this.s, 1 + this.random() * 0.8, k, k * 0.24, color, 0, 0.3, 22, floor);
    }
  }

  /** A pointed mast in the ground. */
  mast(at: Vec, height: number, seconds: number): void {
    this.solid(LASTING, Solid.crystal, at, UP, seconds, height, 0.42, MAST, 0, 0, 0, 0, 1);
    // Three stubby legs.
    for (let i = 0; i < 3; i++) {
      this.set(this.s, Math.cos(i * 2.1), 0.7, Math.sin(i * 2.1));
      this.solid(LASTING, Solid.crystal, at, this.s, seconds, height * 0.42, 0.26, MAST, 0, 0, 0, 0, 1);
    }
  }

  /** Ice crystals standing out of the ground, for frozen enemies and frost floors. */
  crystals(at: Vec, radius = 1, count = 7, seconds = 2, height = 1): void {
    for (let i = 0; i < count; i++) {
      const k = Math.sqrt((i + 0.3) / count), a = i * 2.39996 + this.random() * 0.8;
      const x = Math.cos(a) * k, z = Math.sin(a) * k;
      this.set(this.q, at.x + x * radius, at.y, at.z + z * radius);
      this.set(this.s, x * 0.75 + (this.random() - 0.5) * 0.3, 1, z * 0.75 + (this.random() - 0.5) * 0.3);
      const tall = height * (1.15 - 0.6 * k) * (0.7 + this.random() * 0.6);
      this.solid(LASTING, Solid.crystal, this.q, this.s, seconds * (0.9 + this.random() * 0.1), tall, tall * 0.19, ELEMENT_COLORS.frost, 0, 0, 0, 0);
    }
  }

  /** Coloured light on the surroundings for a moment. Reuses the light closest to going out. */
  flash(at: Vec, color: number, power = 60, reach = 14, seconds = 0.2): void {
    if (!this.lamps.length) return;
    let pick = this.lamps[0];
    for (const l of this.lamps) if (l.born + l.life < pick.born + pick.life) pick = l;
    pick.light.position.set(at.x, at.y, at.z);
    pick.light.color.setHex(color);
    pick.light.distance = reach;
    pick.power = power;
    pick.born = this.time.value;
    pick.life = seconds;
  }

  // ---------------------------------------------------------------- internals

  private delay = 0;
  /** Everything spawned until `later(0)` appears this many seconds from now. */
  private later(seconds: number): void {
    this.delay = seconds;
  }

  private fireball(at: Vec, radius: number, color: number, delay: number): void {
    this.scatter(at, radius * 0.45);
    this.set(this.s, (this.q.x - at.x) * 5, (this.q.y - at.y) * 4 + radius * 0.6, (this.q.z - at.z) * 5);
    this.later(delay);
    this.sprite(BRIEF, Sprite.fireball, this.q, this.s, 0.55 + radius * 0.06 + this.random() * 0.3, radius * (0.28 + this.random() * 0.22), 2, color, 0, 3.5);
    this.later(0);
  }

  private spikes(at: Vec, length: number, count: number, seconds: number, color: number): void {
    for (let i = 0; i < count; i++) {
      // Even over the sphere, few pointing straight down.
      const y = 1 - ((i + 0.5) / count) * 1.6, k = Math.sqrt(1 - y * y), a = i * 2.39996 + this.random() * 0.5;
      this.set(this.s, Math.cos(a) * k, y, Math.sin(a) * k);
      const long = length * (0.45 + this.random() * 0.6);
      this.solid(BRIEF, Solid.spike, at, this.s, seconds * (0.7 + this.random() * 0.4), long, long * 0.075, color, 0, 0, 0, 0);
    }
  }

  private hold(kind: number, from: Vec, to: Vec, width: number, bend: number, color: number, pixels: number, extra: number): void {
    if (this.held >= HELD_LINES) return;
    // Always the same slots, so a line that continues keeps its place.
    this.ribbon(HELD, kind, from, to, Infinity, width, bend, color, pixels, 0, 0, extra);
    this.held++;
  }

  private sprite(
    region: number, kind: number, at: Vec, v: Vec, life: number, size: number, grow: number, color: number,
    /** Star: number of spikes. Fireball and smoke: 1 is your own. Lick: loop seconds, 0 = burns once. Crystal: spin. */
    extra = 0, drag = 0, gravity = 0, pull = 0,
  ): void {
    const i = this.sprites.claim(region, this.time.value + this.delay, life);
    this.sprites.fill(i, at, v, color, kind);
    this.sprites.rest(i, size, grow, this.random() * 6.283, this.random(), drag, gravity, pull, extra);
  }

  private ribbon(
    region: number, kind: number, from: Vec, to: Vec, life: number, width: number, bend: number, color: number,
    pixels = 1.5, drag = 0, gravity = 0, extra = 0,
  ): void {
    const i = this.ribbons.claim(region, this.time.value + this.delay, life);
    this.ribbons.fill(i, from, to, color, kind);
    this.ribbons.rest(i, width, bend, pixels, this.random(), drag, gravity, extra, 0);
  }

  private decal(region: number, kind: number, at: Vec, normal: Vec, radius: number, life: number, color: number, spokes = 0): void {
    const i = this.decals.claim(region, this.time.value + this.delay, life);
    this.decals.fill(i, at, normal, color, kind);
    this.decals.rest(i, radius, 1, this.random() * 6.283, this.random(), spokes, 0, 0, 0);
  }

  private solid(
    region: number, kind: number, at: Vec, v: Vec, life: number, length: number, width: number, color: number,
    spin: number, drag: number, gravity: number, floor: number, own = 0,
  ): void {
    const i = this.solids.claim(region, this.time.value + this.delay, life);
    this.solids.fill(i, at, v, color, kind);
    this.solids.rest(i, length, width, spin, this.random(), drag, gravity, floor, own);
  }

  private set(v: { x: number; y: number; z: number }, x: number, y: number, z: number): Vec {
    v.x = x; v.y = y; v.z = z;
    return v;
  }

  /** Random unit vector in `d`, around `dir`. spread 0 = straight, 1 = any direction. */
  private cone(dir: Vec, spread: number): void {
    const y = this.random() * 2 - 1, a = this.random() * 6.283, k = Math.sqrt(1 - y * y);
    const X = dir.x * (1 - spread) + Math.cos(a) * k * spread, Y = dir.y * (1 - spread) + y * spread, Z = dir.z * (1 - spread) + Math.sin(a) * k * spread;
    // Never into the surface it came from.
    const back = Math.min(0, X * dir.x + Y * dir.y + Z * dir.z) * 2, n = Math.hypot(X, Y, Z) || 1;
    this.set(this.d, (X - back * dir.x) / n, (Y - back * dir.y) / n, (Z - back * dir.z) / n);
  }

  /** Random point near `at` in `q`. */
  private scatter(at: Vec, radius: number): void {
    const y = this.random() * 2 - 1, a = this.random() * 6.283, k = Math.sqrt(1 - y * y), r = radius * Math.cbrt(this.random());
    this.set(this.q, at.x + Math.cos(a) * k * r, at.y + y * r, at.z + Math.sin(a) * k * r);
  }

  private ringPoint(at: Vec, radius: number, height: number): void {
    const a = this.random() * 6.283;
    this.set(this.q, at.x + Math.cos(a) * radius, at.y + height, at.z + Math.sin(a) * radius);
  }
}
