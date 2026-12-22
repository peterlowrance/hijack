// Plays the game the way a person does: by pressing keys. Nothing here touches the world except through InputFrame.
import { SolidGrid, type SolidDef } from '../../src/game/collision/solids';
import type { SimEvent } from '../../src/game/core/events';
import { stun } from '../../src/game/core/stun';
import { stepWorld } from '../../src/game/core/step';
import { glue } from '../../src/game/core/define';
import { give } from '../../src/game/core/triggers';
import type { Actor, Facts, UpgradeDef } from '../../src/game/core/types';
import { pitchOf, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { createWorld, drain, eyeOf, spawn, type World } from '../../src/game/core/world';
import { spawnTitan } from '../../src/game/titan/spawn';
import { Btn, type Button, type CodeKey } from '../../src/game/input';

export const GROUND: SolidDef = { c: vec(0, -1, 0), h: vec(150, 1, 150), tag: 'ground' };

export class Pad {
  yaw = 0; pitch = 0; x = 0; z = 0;
  events: SimEvent[] = [];
  modes: string[] = [];
  private held = 0; private pressed = 0; private keys: CodeKey[] = [];
  constructor(readonly w: World) {}
  get p() { return this.w.player; }
  get me() { return this.w.player.pilot; }
  /** Flat speed. */
  get speed() { return Math.hypot(this.me.vel.x, this.me.vel.z); }

  down(...b: Button[]): this { for (const k of b) { if (!(this.held & Btn[k])) this.pressed |= Btn[k]; this.held |= Btn[k]; } return this; }
  up(...b: Button[]): this { for (const k of b) this.held &= ~Btn[k]; return this; }
  tap(b: Button): this { this.pressed |= Btn[b]; return this; }
  key(k: CodeKey): this { this.keys.push(k); return this; }
  go(x: number, z: number): this { this.x = x; this.z = z; return this; }
  look(at: Vec): this { const to = sub(at, eyeOf(this.p.holder.body)); this.yaw = yawOf(to); this.pitch = pitchOf(to); return this; }

  tick(n = 1, each?: () => void): this {
    for (let i = 0; i < n; i++) {
      each?.();
      stepWorld(this.w, { moveX: this.x, moveZ: this.z, yaw: this.yaw, pitch: this.pitch, held: this.held, pressed: this.pressed, keys: this.keys });
      this.pressed = 0; this.keys = [];
      for (const e of drain(this.w)) { this.events.push(e); if (e.t === 'mode') this.modes.push(e.to); }
    }
    return this;
  }
  /** Ticks until it is true. Fails the test if that takes too long. */
  until(done: () => boolean, seconds: number, each?: () => void): number {
    for (let i = 0; i < seconds * 60; i++) { if (done()) return i; this.tick(1, each); }
    throw new Error(`still waiting after ${seconds} s: mode ${this.p.mode.k}, at ${JSON.stringify(this.me.pos)}`);
  }
  saw<T extends SimEvent['t']>(t: T): Extract<SimEvent, { t: T }>[] { return this.events.filter((e) => e.t === t) as Extract<SimEvent, { t: T }>[]; }
}

export function play(solids: SolidDef[] = [], at = vec()): Pad {
  const w = createWorld({ seed: 3, pilotAt: at });
  w.solids = new SolidGrid([GROUND, ...solids]);
  return new Pad(w).tick(20);
}
/** An empty shell that stands still. */
export const titan = (p: Pad, at: Vec, hp = 900, def = 'minigun'): Actor => spawn(p.w, { kind: 'titan', def, team: 'enemy', at, hp });
/** Down on its knee for a good while, ready to be stolen. */
export const stunned = (p: Pad, t: Actor): Actor => { stun(p.w, t, p.w.tick + 1200); return t; };
/** One with a pilot in it: it walks about and shoots. */
export const crewed = (p: Pad, at: Vec): Actor => spawnTitan(p.w, 'minigun', at);
export const trooper = (p: Pad, at: Vec, hp = 30): Actor => spawn(p.w, { kind: 'trooper', def: 'grunt', team: 'enemy', at, hp });
/** Collects one kind of fact as an upgrade would hear it. */
export function hear<K extends keyof Facts>(p: Pad, name: K): Facts[K][] {
  const heard: Facts[K][] = [];
  give(p.p.holder, { ...glue({ name, text: '', values: {}, on: { [name]: (_: unknown, ev: Facts[K]) => { heard.push(ev); } } }), id: `ears.${name}` } as UpgradeDef);
  return heard;
}
