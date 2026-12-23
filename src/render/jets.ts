import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import type { Fx } from './fx';
import { floorUnder, type Frame, type ViewPart } from './part';

const FLAME = 0xff7a1c, CORE = 0xfff0c8, SMOKE = 0xffe2c4;
/** Metres of flame: under a pack that only idles, that is about to go, and that carries somebody. */
const IDLE = 0.22, SPIT = 0.8, BURN = 1.9;
/** Every so many metres away the flame of a flight is drawn once as big again, or nobody would see it across an arena. */
const SWELLS = 26;
/** While he hangs still the flame is all there is. His smoke draws the way up and down. */
const STILL: ReadonlySet<string> = new Set(['hang', 'aim', 'fire', 'caught']);
/** Landed, the pack coughs: steam in a column over his head, for as long as he is out of breath. */
const STEAM = 0xf4f0e6;
/** Seconds a pack drags its dead owner about before it goes up, and the most of those at once. */
const WILD = 0.7, MOST = 6;
/** Shot this many metres above the ground, he is in the air. */
const ALOFT = 1.5;

/** Finds one of the two nozzles on a soldier's back, alive or dead. False when he is not drawn. */
export type Nozzle = (id: number, side: 1 | -1, out: THREE.Vector3) => boolean;
interface Wild { id: number; until: number; x: number; y: number; z: number }

/** Killed in the air, a jetpack trooper does not just drop. */
export const aloft = (ev: Extract<SimEvent, { t: 'died' }>, w: WorldView): boolean => ev.def === 'jetpack' && !ev.frozen && ev.at.y - floorUnder(w, ev.at.x, ev.at.y, ev.at.z, -1e6) > ALOFT;

const p = new THREE.Vector3(), tip = new THREE.Vector3(), way = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);

/** The flames of jetpacks, what they do to the ground, and what becomes of one whose owner is dead. */
export class JetsView implements ViewPart {
  private readonly wild: Wild[] = [];
  private puffAt = 0;

  constructor(private readonly fx: Fx, private readonly nozzle: Nozzle) {}

  event(ev: SimEvent, w: WorldView): void {
    const { fx } = this;
    if (ev.t === 'jet' && ev.stage !== 'out') {
      const who = w.actors.find((a) => a.id === ev.who);
      if (who) fx.dust(who.pos, ev.stage === 'up' ? 1.1 : 0.5, ev.stage === 'up' ? 10 : 5);
    } else if (ev.t === 'died' && ev.def === 'jetpack' && !ev.frozen) {
      p.set(ev.at.x, ev.at.y + 1.1, ev.at.z);
      if (!aloft(ev, w)) { fx.explosion(p, 0.9, FLAME, floorUnder(w, ev.at.x, ev.at.y, ev.at.z)); return; }
      if (this.wild.length >= MOST) this.wild.shift();
      this.wild.push({ id: ev.target, until: w.tick / 60 + WILD, x: p.x, y: p.y, z: p.z });
    }
  }

  /** A white-hot core inside an orange flame, never twice the same length. */
  private flame(at: THREE.Vector3, dir: THREE.Vector3, long: number, wide: number, beat: number): void {
    const l = long * (0.85 + 0.15 * Math.sin(beat * 51) + 0.12 * Math.sin(beat * 83));
    this.fx.exhaust(at, tip.copy(at).addScaledVector(dir, l), wide, FLAME);
    this.fx.exhaust(at, tip.copy(at).addScaledVector(dir, l * 0.55), wide * 0.55, CORE);
  }

  sync({ w, time, gameDt, camera }: Frame): void {
    const { fx } = this, puff = gameDt > 0 && time >= this.puffAt;
    if (puff) this.puffAt = time + 0.07;
    for (const a of w.actors) {
      if (!a.alive || a.def !== 'jetpack' || a.status.has('frozen')) continue;
      const { jet, state } = a.troop, spits = state === 'kneel', big = jet.lit || spits ? 1 + camera.position.distanceTo(p.copy(a.pos as THREE.Vector3)) / SWELLS : 1, long = jet.lit ? BURN * (0.6 + 0.4 * big) : spits ? SPIT * big : IDLE;
      const tired = state === 'rest';
      // Blown back a little by the way he goes.
      way.set(-a.vel.x * 0.05, -1, -a.vel.z * 0.05).normalize();
      for (const side of [1, -1] as const) {
        if (!this.nozzle(a.id, side, p)) break;
        if (tired) {
          if (puff) { fx.smoke(p.setY(p.y + 0.9), 0.85, 1, 1.3, STEAM); if (Math.sin(time * 9 + a.id + side) > 0.7) fx.sparks(p, UP, 2, FLAME, 4); }
          continue;
        }
        this.flame(p, way, spits ? long * (0.5 + 0.5 * Math.abs(Math.sin(time * 19 + side))) : long, (jet.lit ? 0.2 : spits ? 0.15 : 0.08) * big, time + a.id + side);
        if (puff && (spits || (jet.lit && !STILL.has(state)))) fx.smoke(p.addScaledVector(way, long), 0.4, 1, 0.9, SMOKE);
      }
    }
    for (let i = this.wild.length - 1; i >= 0; i--) {
      const it = this.wild[i];
      if (time >= it.until) {
        p.set(it.x, it.y, it.z);
        fx.explosion(p, 1.9, FLAME, floorUnder(w, p.x, p.y, p.z, p.y - 40));
        this.wild.splice(i, 1);
        continue;
      }
      if (!this.nozzle(it.id, 1, p)) continue;
      // Straight out of the bells, wherever his tumbling points them.
      way.set(p.x - it.x, p.y - it.y, p.z - it.z);
      if (way.lengthSq() < 1e-6) way.copy(DOWN); else way.normalize().negate();
      this.flame(p, way, 2.2, 0.26, time + it.id);
      if (gameDt > 0) fx.rocketTrail(it, p, 0.3);
      it.x = p.x; it.y = p.y; it.z = p.z;
    }
  }

  clear(): void {
    this.wild.length = 0;
    this.puffAt = 0;
  }

  dispose(): void {}
}
