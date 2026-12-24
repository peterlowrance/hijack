import type { HitVolume, Owned, PartSlot } from '../core/types';
import type { Vec } from '../core/vec';
import type { Zone } from '../core/world';

/** Something glowing on a live boss that can be knocked out. */
export interface WeakPoint {
  /** 'part': one of the parts it rolled. The other three exist only on the Colossus. */
  kind: 'part' | 'leg' | 'battery' | 'heart';
  /** Id of the boss part it belongs to. Null on the Colossus's own legs, batteries and heart. */
  part: string | null;
  slot: PartSlot;
  /** Where it is, in body space. A legs part glows on more than one knee. */
  at: HitVolume[];
  /** Damage it still takes before it breaks. */
  hp: number; maxHp: number;
  /** Dark, and out of action, until this tick. 0 = working, Infinity = gone for good. */
  brokenUntil: number;
  /** The arrows that tear it off once it hangs loose. Made up the first time somebody grabs it, and the same on every try. */
  code: string | null;
  /** False while armour covers it: it does not glow and cannot be broken. */
  open: boolean;
}

/** What it is doing. `warn`: the attack is coming. `act`: it is happening. */
export interface BossMove {
  k: 'rest' | 'weapon' | 'arm' | 'leap' | 'charge' | 'stomp' | 'ult';
  stage: 'warn' | 'act' | 'rest';
  since: number; until: number;
  /** Where in the world it is aimed. */
  at: Vec;
  /** Which bits of `intent.arms` it holds down, and whether its own weapon joins in. */
  arms: number; fire: boolean;
  /** The part it is using. Breaking that part cancels the attack. */
  part: string | null;
}

/** What the Colossus is up to between its attacks. See boss/colossus.ts. */
export interface Fortress {
  /**
   * 'march': walking on its legs. 'fall': coming down. 'down': on its belly, climb it.
   * 'rise': shaking you off. 'heart': down for good, reactor open. 'ruin': killed, see boss/ruin.ts.
   */
  stage: 'march' | 'fall' | 'down' | 'rise' | 'heart' | 'ruin';
  since: number; until: number;
  /** Which way the hull points. Draw it from this: `actor.yaw` wobbles with its aim. */
  yaw: number;
  /** World positions. A lifted foot goes `from` where it stood `to` where it lands, between those two ticks. */
  feet: { at: Vec; from: Vec; to: Vec; lifts: number; lands: number; dead: boolean }[];
  nextFoot: number; nextStepAt: number;
  /** Middle of the ground it patrols, how far out it walks, and how far round it is, in radians. */
  home: Vec; reach: number; round: number;
  /** Ids of the boxes you climb while it is down. Not part of the arena, so the model draws them. */
  hull: number[];
  ventAt: number; vent: number;
  ringAt: number;
  /** Shockwaves rolling outwards along the ground: zones whose radius grows. */
  rings: Zone[];
}

/** Its way in, before the fight. Ticks, in the order they come. See boss/arrive.ts. */
export interface Arrival {
  /** Where it belongs, where it comes from, and where it ends up. `to` may still move until just before `burst`. */
  home: Vec; from: Vec; to: Vec;
  began: number;
  /** When there is something to see of it before it is there: ice cracking, a pipe tearing off, a bolt of lightning. */
  omens: number[];
  burst: number; land: number; name: number;
  /** When each of its parts lights up. */
  parts: number[];
  ready: number;
}

export interface WreckPart { part: string; slot: PartSlot; at: Vec }

/** What only bosses have. */
export interface BossRig {
  phase: number;
  ultReadyAt: number;
  /** Set once it lies still: the parts glowing on the wreck, for the player to rip. Null until then. */
  wreck: WreckPart[] | null;

  /** While it comes in. Null once it fights. */
  arrival: Arrival | null;
  /** False on a bare dummy, which does nothing. See `wakeBoss`. */
  awake: boolean;
  /** Every part it carries. `actor.fitted` leaves out cores and legs while they are knocked out. */
  parts: { id: string; slot: PartSlot; up: Owned }[];
  weak: WeakPoint[];
  /** Its body and armour, without anything that glows. */
  armour: HitVolume[];
  move: BossMove;
  /** Next tick each attack may be used, and the last time it was. */
  readyAt: Record<string, number>; usedAt: Record<string, number>;
  /** Last tick it had a clear view of its target. */
  seenAt: number;
  /** Direction it is walking, which way round its target it goes, and when it thinks about both again. */
  go: Vec; side: number; turnAt: number;
  /** Where it was a moment ago, to notice it is stuck. */
  was: Vec; wasAt: number;
  /** Height of the floor under a hovering boss. After losing a part it is on the ground until `sinkUntil`. */
  floor: number; sinkUntil: number;
  /** Where it last had solid ground under it, well inside the arena. */
  safe: Vec;
  fortress: Fortress | null;
}

export const newBossRig = (): BossRig => ({
  phase: 0, ultReadyAt: 0, wreck: null, arrival: null, awake: false, parts: [], weak: [], armour: [],
  move: { k: 'rest', stage: 'rest', since: 0, until: 0, at: { x: 0, y: 0, z: 0 }, arms: 0, fire: false, part: null },
  readyAt: {}, usedAt: {}, seenAt: 0, go: { x: 0, y: 0, z: 0 }, side: 1, turnAt: 0,
  was: { x: 0, y: 0, z: 0 }, wasAt: 0, floor: 0, sinkUntil: 0, safe: { x: 0, y: 0, z: 0 }, fortress: null,
});
