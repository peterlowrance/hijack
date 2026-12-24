import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { ArenaLayout } from '../game/core/types';
import type { WorldView } from '../game/core/world';
import { PER_BIOME } from '../game/run/rooms';
import type { Sprint } from '../game/sprint';
import { BossesView } from './bosses';
import { CameraRig, type LiveLook } from './camera';
import { ChangesView } from './changes';
import { EffectsView } from './effects';
import { FrontView } from './front';
import { Fx } from './fx';
import { loadPoses } from './infantry';
import { JetsView } from './jets';
import { createInkPipeline, type InkPipeline, type InkStats } from './ink';
import { playerBody, type Barrel, type Frame, type ViewPart } from './part';
import { SceneryView } from './scenery';
import { ShotsView } from './shots';
import { SprintView } from './sprint';
import { TitansView } from './titans';
import { TroopsView } from './troops';
import { PodsView } from './pods';
import { WarningsView } from './warnings';

export interface ViewSettings {
  /** Horizontal degrees on a 16:9 screen. */
  fov: number;
  /** 0..1, camera shake, sway and tilt. */
  shake: number;
  /** No full-screen flashes. */
  reducedFlashes: boolean;
  /** Share of the screen's own pixels that are drawn, 0.5..1. */
  sharpness: number;
}

/** Point lights that effects take turns using. With the sun, and the cockpit's two, that makes six, and the number never changes. */
const EFFECT_LIGHTS = 3;
/** Never draws more pixels than a 1080p screen has: a 4K screen would ask for four times the work. The HUD is HTML and stays sharp. */
const MOST_PIXELS = 1920 * 1080;
/** Metres in front of the eye inside which fire and smoke are gone, and from which on they are whole. A cockpit needs more room than a face. */
const ROOM = { foot: [2, 7], seated: [6, 16] } as const;

/**
 * The world, drawn. One way only: it reads the simulation and its events and
 * never writes back. Each thing you see is one `ViewPart`.
 */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly titans = new TitansView();
  readonly scenery = new SceneryView();
  readonly bosses: BossesView;
  readonly front: FrontView;
  readonly fx: Fx;
  private readonly sprint: SprintView;
  private readonly changes: ChangesView;
  /** Called when any titan plants a foot, so the thump lands with the picture. */
  onFootfall: (who: number, at: { x: number; y: number; z: number }, strength: number) => void = () => {};
  /** Highest cost of any of the last two seconds of frames, so a check cannot catch a quiet moment. */
  readonly peak = { drawCalls: 0, triangles: 0 };

  private readonly ink: InkPipeline;
  private troops: TroopsView | null = null;
  private readonly effects: EffectsView;
  private parts: ViewPart[] = [];
  private readonly frame: Frame;
  private sharpness = 1;
  private readonly recent: { drawCalls: number; triangles: number }[] = [];
  private world: WorldView | null = null;
  private readonly toScreen = new THREE.Matrix4();
  /** Never drawn again: a shader is thrown away with its last material. */
  private readonly warm: THREE.Material[] = [];

  constructor(canvasParent: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    canvasParent.appendChild(this.renderer.domElement);
    this.ink = createInkPipeline(this.renderer);
    this.fx = new Fx({ seed: 1, lights: EFFECT_LIGHTS });
    this.front = new FrontView();
    this.effects = new EffectsView(this.fx, this.barrel, (id, out) => this.titans.chest(id, out), (id, out) => this.titans.hole(id, out));
    this.bosses = new BossesView(this.fx);
    this.sprint = new SprintView(this.fx);
    this.changes = new ChangesView(this.fx);
    const shots = new ShotsView(this.fx, this.barrel), warnings = new WarningsView(this.fx, this.barrel), pods = new PodsView(this.fx);
    this.scene.add(this.scenery.group, this.titans.group, this.bosses.group, this.sprint.group, this.changes.group, shots.group, warnings.group, pods.group, this.fx.group);
    this.parts = [this.scenery, this.titans, this.bosses, this.sprint, this.changes, shots, warnings, pods, this.effects];
    this.frame = { w: null, alpha: 0, dt: 0, gameDt: 0, time: 0, camera: this.rig.camera };
    this.rig.stand = (id, deep, from, to) => this.titans.stand(id, deep, from, to);
    this.front.theft = this.titans.theft;
    this.rig.partAt = this.front.partAt = (boss, part, spot, out) => this.titans.partAt(boss, part, spot, out);
    shots.onSalvo = this.front.salvo;
    this.bosses.quake = (at, amount, reach) => this.rig.shakeFrom(at, amount, reach);
    this.sprint.quake = this.bosses.quake;
    this.sprint.tread = (who, at) => this.onFootfall(who, at, 1);
    this.sprint.rumble = this.changes.rumble = (amount) => { this.rig.rumble = amount; };
    this.changes.quake = this.bosses.quake;
    this.titans.steps = {
      footfall: (who, at, strength) => {
        const mine = this.world && playerBody(this.world).id === who;
        if (mine) { this.rig.footfall(strength); this.front.footfall(strength); }
        else this.rig.shakeFrom(at, 0.3 * strength, 26);
        if (!this.changes.footfall(at, strength)) this.fx.dust(at, 0.9 + strength * 0.5, 6);
        this.onFootfall(who, at, strength);
      },
    };
    this.resize();
  }

  private readonly barrel: Barrel = (body, out, source) => {
    if (this.world && playerBody(this.world).id === body) { this.front.muzzle(this.rig.camera, out, source); return true; }
    if (source && this.titans.partMuzzle(body, source, out)) return true;
    return this.troops?.muzzle(body, out) || this.titans.muzzle(body, out) || (this.world !== null && this.bosses.muzzle(body, out, this.world, source));
  };

  /**
   * Loads what is drawn from files and builds every shader, so nothing stutters
   * later. `layout` is any arena: its look is what gets built first.
   */
  async load(layout: ArenaLayout, progress: (done: number) => void): Promise<void> {
    const poses = await loadPoses();
    this.troops = new TroopsView(poses);
    this.scene.add(this.troops.group);
    this.parts.splice(2, 0, this.troops, new JetsView(this.fx, (id, side, out) => this.troops.crowd.nozzle(id, side, out)));
    progress(0.1);
    this.titans.prepare();
    this.bosses.prepare();
    this.front.first.prepare();
    await breath();
    progress(0.25);
    await this.build(layout, 0);
    progress(0.35);

    // Everything on stage at once, for one hidden frame.
    const parade = this.titans.parade(), camera = this.rig.camera;
    const airs = this.scenery.rehearse();
    this.scene.add(parade, ...airs);
    camera.position.set(0, 3, 30);
    camera.updateMatrixWorld();
    this.rehearse();
    const shown = new Map<THREE.Object3D, boolean>(), empty: THREE.InstancedMesh[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) { shown.set(o, false); o.visible = true; }
      // A crowd of nobody is not drawn at all, and the driver would stop the game to get ready for the first soldier.
      if (o instanceof THREE.InstancedMesh && !o.count) { empty.push(o); o.count = 1; }
    });
    // Crowds, effects and warnings have shaders of their own. The bound target is part of a shader's identity.
    const stage = new THREE.WebGLRenderTarget(4, 4, { count: 2 });
    this.renderer.setRenderTarget(stage);
    const own = this.renderer.compileAsync(this.scene, camera);
    this.renderer.setRenderTarget(null);
    await own;
    progress(0.5);
    await this.ink.warmUp(this.scene, camera, this.front.first.front, (p) => progress(0.5 + p * 0.5));
    stage.dispose();
    shown.forEach((_, o) => (o.visible = false));
    for (const o of empty) o.count = 0;
    this.scene.remove(parade, ...airs);
    for (const a of airs) { a.geometry.dispose(); this.warm.push(a.material as THREE.Material); }
    parade.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
    this.fx.clear();
    this.clear();
  }

  /** One of every effect, so their shaders and buffers exist before the first shot. */
  private rehearse(): void {
    const at = { x: 0, y: 1, z: 0 };
    this.fx.titanExplosion(at);
    this.fx.burningGround(at);
    this.fx.crystals(at);
    this.fx.lightning(at, { x: 3, y: 1, z: 0 });
    this.fx.update(0.02, 0.02);
  }

  private async build(layout: ArenaLayout, fight: number, w: WorldView | null = null): Promise<void> {
    this.ink.setPalette(SceneryView.palette(layout.biome));
    const { scenery } = this, sprint = w?.sprint ?? null;
    await scenery.load(layout, fight, SprintView.dressing(sprint, layout), sprint ? SprintView.leaves(sprint as Sprint, layout) : ChangesView.leaves(w, layout));
    await this.sprint.load(sprint as Sprint | null, scenery.assets, scenery.arena, scenery.horizon);
    await this.changes.load(w, layout, scenery.arena, scenery.assets, scenery.horizon);
  }

  /** A new room. Slow enough to need a curtain; do not draw until it is done. */
  async enter(w: WorldView, layout: ArenaLayout): Promise<void> {
    this.clear();
    this.world = w;
    await this.build(layout, (w.fight?.spec.room ?? 0) % PER_BIOME, w);
    this.front.sun.copy(this.scenery.sunward);
    this.fx.ambientDust();
    this.rig.cut();
  }

  /** Draws the new room a few times unseen and waits for the graphics card, so its first uploads do not fall into the fight. */
  async settle(w: WorldView, look: Readonly<LiveLook>): Promise<void> {
    const gl = this.renderer.getContext(), pixel = new Uint8Array(4);
    // All the way round: whatever is behind the player has to be there as well.
    for (let i = 0; i < 4; i++) {
      this.sync(w, 1, 0, { yaw: look.yaw + (i + 1) * (Math.PI / 2), pitch: look.pitch });
      this.draw(0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      await breath();
    }
    this.rig.cut();
  }

  private clear(): void {
    for (const p of this.parts) p.clear?.();
    this.recent.length = 0;
    this.frame.time = 0;
  }

  apply(s: ViewSettings): void {
    this.rig.fov = s.fov;
    this.rig.shake = s.shake;
    this.sprint.sway = s.shake;
    this.titans.vigour = 0.35 + 0.65 * s.shake;
    this.fx.screen.reduced = s.reducedFlashes;
    this.front.apply(s.shake, s.reducedFlashes);
    if (this.sharpness !== s.sharpness) { this.sharpness = s.sharpness; this.resize(); }
  }

  resize(): void {
    const { innerWidth: w, innerHeight: h } = window;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, Math.sqrt(MOST_PIXELS / Math.max(1, w * h))) * this.sharpness);
    this.renderer.setSize(w, h);
    this.rig.camera.aspect = w / Math.max(1, h);
    this.rig.camera.updateProjectionMatrix();
    this.ink.resize();
  }

  /** What happened during the ticks since the last frame. */
  hear(events: readonly SimEvent[], w: WorldView): void {
    this.world = w;
    const me = playerBody(w).id;
    for (const ev of events) {
      this.rig.event(ev, w);
      this.front.event(ev, w);
      for (const p of this.parts) p.event?.(ev, w);
      if (ev.t === 'hit' && ev.target === me && !ev.dot) {
        const by = w.actors.find((a) => a.id === ev.by), seated = w.player.pilot.seat !== null;
        this.fx.screen.hurt(Math.min(1, seated ? ev.amount / 160 : 0.3 + ev.amount / 40), by ? this.rig.bearing(by.pos) : undefined);
      }
    }
  }

  /**
   * One frame. `alpha` is how far between ticks we are, `dt` real seconds, and
   * `look` the mouse's angle right now rather than at the last tick.
   */
  sync(w: WorldView, alpha: number, dt: number, look: Readonly<LiveLook>): void {
    const f = this.frame, time = (w.tick + alpha) / 60;
    this.world = w;
    f.w = w; f.alpha = alpha; f.dt = dt;
    f.gameDt = Math.min(0.1, Math.max(0, time - f.time));
    f.time = time;
    this.titans.sync(f);
    this.rig.tilt = this.titans.tilt(w);
    this.rig.sync(f, look);
    this.titans.rob(f);
    for (const p of this.parts) if (p !== this.titans) p.sync(f);
    this.front.sync(f, look);
    this.screen(w);
    this.fx.update(time, dt);
  }

  /** Speed lines, the hurt frame, and room to see through the smoke. */
  private screen(w: WorldView): void {
    const { pilot, mode } = w.player, { screen } = this.fx, speed = Math.hypot(pilot.vel.x, pilot.vel.y, pilot.vel.z);
    this.fx.room(pilot.seat ? ROOM.seated : ROOM.foot);
    const free = !pilot.seat && mode.k !== 'latched' && mode.k !== 'dead';
    screen.speed = free ? Math.min(0.9, Math.max(0, (speed - 15) / 20)) : 0;
    if (free) screen.heading(pilot.vel, this.rig.camera);
    // The hatch is in the middle of the picture, wherever you came flying from.
    else if (this.titans.theft.active) screen.heading(STILL, this.rig.camera);
    screen.danger = pilot.seat ? 0 : Math.max(0, 1 - pilot.hp / pilot.maxHp / 0.35) * 0.6;
  }

  /** Without hands or cockpit: for the title. */
  bare = false;

  draw(seconds: number): void {
    this.ink.render(this.scene, this.rig.camera, seconds, this.bare ? undefined : this.front.first.front);
    const { stats } = this.ink, n = this.recent.length < 120 ? this.recent.push({ drawCalls: 0, triangles: 0 }) - 1 : this.turn++ % 120;
    this.recent[n].drawCalls = stats.drawCalls;
    this.recent[n].triangles = stats.triangles;
    this.peak.drawCalls = this.peak.triangles = 0;
    for (const r of this.recent) {
      this.peak.drawCalls = Math.max(this.peak.drawCalls, r.drawCalls);
      this.peak.triangles = Math.max(this.peak.triangles, r.triangles);
    }
  }
  private turn = 0;

  get stats(): InkStats {
    return this.ink.stats;
  }

  /** Lights in both scenes, and how many of them cast shadows. */
  lights(): { lights: number; shadowLights: number } {
    let lights = 0, shadowLights = 0;
    for (const scene of [this.scene, this.front.first.front.scene]) {
      scene.traverse((o) => {
        if (!(o as THREE.Light).isLight) return;
        lights++;
        if (o.castShadow) shadowLights++;
      });
    }
    return { lights, shadowLights };
  }

  /** World to screen, for anything that floats over the picture. The same object every time. */
  matrix(): ArrayLike<number> {
    const { camera } = this.rig;
    return this.toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  }

  get counts(): { bodies: number; debris: number } {
    return { bodies: this.troops?.crowd.counts.bodies ?? 0, debris: this.scenery.flying };
  }
}

const STILL = { x: 0, y: 0, z: 0 };
/** Lets the loading bar move. */
const breath = (): Promise<void> => new Promise((done) => setTimeout(done));
