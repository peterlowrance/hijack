import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { ArenaLayout } from '../game/core/types';
import type { WorldView } from '../game/core/world';
import { INK_PALETTES, type BiomeId, type InkPalette } from './ink';
import { ArenaView, COLOSSUS_DISTANCE, GRAVEYARD, HorizonColossus, KitAssets, REFINERY, SHIPYARD, SKYCITY, type ArenaOptions, type Kit, type SetDressing } from './kits';
import { ease, type Frame, type ViewPart } from './part';

const KITS: Record<BiomeId, Kit> = { shipyard: SHIPYARD, refinery: REFINERY, skycity: SKYCITY, graveyard: GRAVEYARD };
/** Side of the square the sun's shadow covers, metres, and how far in front of the player its middle is. */
const SHADOW = 90, AHEAD = 24, TEXELS = 2048;

/** The arena, its doors and the sun. */
export class SceneryView implements ViewPart {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  readonly sunward = new THREE.Vector3(0.52, 0.72, 0.4).normalize();
  assets: KitAssets | null = null;
  arena: ArenaView | null = null;
  /** The boss of the graveyard, walking the horizon and closer with every fight there. */
  horizon: HorizonColossus | null = null;
  private open = 0;
  /** Set when the exits may be used. The gate at the end of a ride opens by itself when it hits. */
  doorsOpen = false;

  constructor() {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(TEXELS, TEXELS);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -SHADOW / 2, right: SHADOW / 2, top: SHADOW / 2, bottom: -SHADOW / 2, near: 5, far: 190 });
    this.group.add(this.sun, this.sun.target);
  }

  /** The moving air of every biome that has some, for the loading screen to build its shader. Its materials have to live as long as the game. */
  rehearse(): THREE.Mesh[] {
    return Object.values(KITS).flatMap((k) => k.air?.({ x: 100, y: 40, z: 100 }) ?? []);
  }

  /** Builds an arena in small slices, so music and the curtain keep running. `fight` counts the rooms of its biome from 0; the last is the boss's. `dressing` replaces its floor paint and backdrop; `loose` is what somebody else draws, because it will move. */
  async load(layout: ArenaLayout, fight: number, dressing?: SetDressing, loose?: Pick<ArenaOptions, 'loose' | 'redrawn'>): Promise<void> {
    const kit = KITS[layout.biome];
    this.arena?.dispose();
    this.arena = null;
    this.horizon?.dispose();
    this.horizon = null;
    if (this.assets?.kit !== kit) {
      this.assets?.dispose();
      this.assets = new KitAssets(kit);
    }
    this.arena = await ArenaView.load(layout, this.assets, { dressing, ...loose });
    if (this.arena.unknown.length) console.warn(`${layout.id}: drawn as plain blocks: ${this.arena.unknown.join(', ')}`);
    this.sunward.set(...kit.sun).normalize();
    this.group.add(this.arena.group);
    if (kit === GRAVEYARD && fight < COLOSSUS_DISTANCE.length) {
      this.horizon = new HorizonColossus(this.assets, COLOSSUS_DISTANCE[fight]);
      this.group.add(this.horizon.group);
    }
    this.open = 0;
    this.doorsOpen = false;
  }

  static palette(biome: BiomeId): InkPalette {
    return INK_PALETTES[biome];
  }

  event(ev: SimEvent, _w: WorldView): void {
    if (ev.t !== 'propBroken') return;
    const { x, y, z } = ev.push, force = Math.hypot(x, y, z) || 1;
    this.arena?.break(ev.solid, { x: x / force, y: y / force, z: z / force }, Math.min(14, 4 + force));
  }

  sync(f: Frame): void {
    this.arena?.update(f.gameDt);
    this.horizon?.update(f.time);
    const s = f.w.sprint, opensAt = s && (s.ride ? s.ride.hitsAt : s.doneAt), open = this.doorsOpen || (opensAt != null && f.w.tick >= opensAt) ? ease(this.open, 1, 3.5, f.dt) : 0;
    if (Math.abs(open - this.open) > 0.0005) this.arena?.setDoors((this.open = open));
    // The shadow box sits ahead of the player, on whole texels so edges do not crawl.
    const { position, rotation } = f.camera, texel = SHADOW / TEXELS, { target } = this.sun;
    target.position.set(position.x - Math.sin(rotation.y) * AHEAD, 0, position.z - Math.cos(rotation.y) * AHEAD);
    target.position.x = Math.round(target.position.x / texel) * texel;
    target.position.z = Math.round(target.position.z / texel) * texel;
    this.sun.position.copy(target.position).addScaledVector(this.sunward, 95);
    target.updateMatrixWorld();
  }

  get flying(): number {
    return this.arena?.debris.live ?? 0;
  }

  dispose(): void {
    this.arena?.dispose();
    this.horizon?.dispose();
    this.assets?.dispose();
  }
}
