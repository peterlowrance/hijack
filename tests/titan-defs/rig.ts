// A flat field, a titan of any type with the player in it, and things to use it on.
import { SolidGrid, type SolidDef } from '../../src/game/collision/solids';
import type { SimEvent } from '../../src/game/core/events';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { give } from '../../src/game/core/triggers';
import type { Actor } from '../../src/game/core/types';
import { pitchOf, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { createWorld, drain, eyeOf, spawn, type World } from '../../src/game/core/world';
import { Btn, type Button, type CodeKey } from '../../src/game/input';
import { spawnTitan } from '../../src/game/titan';

export const GROUND: SolidDef = { c: vec(0, -1, 0), h: vec(150, 1, 150), tag: 'ground' };
export const wall = (x: number, z: number, h: Vec, hp?: number): SolidDef => ({ c: vec(x, h.y, z), h, hp, tag: 'wall' });

export class Seat {
  yaw = 0; pitch = 0; x = 0; z = 0;
  events: SimEvent[] = [];
  private held = 0; private pressed = 0; private keys: CodeKey[] = [];
  constructor(readonly w: World, readonly body: Actor) {}
  look(at: Vec): this { const to = sub(at, eyeOf(this.body)); this.yaw = yawOf(to); this.pitch = pitchOf(to); return this; }
  down(...b: Button[]): this { for (const k of b) { this.pressed |= Btn[k]; this.held |= Btn[k]; } return this; }
  up(...b: Button[]): this { for (const k of b) this.held &= ~Btn[k]; return this; }
  tap(b: Button): this { this.pressed |= Btn[b]; return this; }
  run(seconds: number, each?: () => void): this {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      each?.();
      stepWorld(this.w, { moveX: this.x, moveZ: this.z, yaw: this.yaw, pitch: this.pitch, held: this.held, pressed: this.pressed, keys: this.keys });
      this.pressed = 0; this.keys = [];
      this.events.push(...drain(this.w));
    }
    return this;
  }
  /** Types the code. The ult begins on the last letter. */
  ult(): this {
    this.down('code').run(1 / 60);
    for (const k of Content.titans.get(this.body.def).code) { this.keys.push(k as CodeKey); this.run(1 / 60); }
    return this.up('code');
  }
  saw<T extends SimEvent['t']>(t: T): Extract<SimEvent, { t: T }>[] { return this.events.filter((e) => e.t === t) as Extract<SimEvent, { t: T }>[]; }
}

/** The player at the controls of `id`, at the origin, looking along -z. */
export function drive(id: string, solids: SolidDef[] = [], ups: string[] = []): Seat {
  const w = createWorld({ seed: 5 });
  w.solids = new SolidGrid([GROUND, ...solids]);
  for (const u of ups) give(w.player.holder, Content.upgrades.get(u));
  const body = spawnTitan(w, id, vec());
  takeTitan(w, body);
  return new Seat(w, body).run(0.5);
}
/** A titan nobody drives, so it stands where it is put. Faces the origin unless told otherwise. */
export const dummy = (w: World, at: Vec, o: { id?: string; hp?: number; yaw?: number } = {}): Actor => {
  const def = Content.titans.get(o.id ?? 'minigun');
  const t = spawn(w, { kind: 'titan', def: def.id, team: 'enemy', at, hp: o.hp ?? 900, yaw: o.yaw ?? yawOf(sub(vec(), at)), volumes: def.volumes });
  t.intent.yaw = t.yaw;
  return t;
};
/** Somebody without a brain or a gun. */
export const soldier = (w: World, at: Vec, hp = 30): Actor => {
  const a = spawn(w, { kind: 'trooper', def: 'grunt', team: 'enemy', at, hp });
  a.status.set('frozen', { until: Infinity, stacks: 1, by: a.holder, cause: null, action: null, source: null, nextAt: Infinity });
  return a;
};
export const lost = (a: Actor): number => a.maxHp - a.hp;
