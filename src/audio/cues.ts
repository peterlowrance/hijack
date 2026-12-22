// What the game says, turned into sound. A pure consumer: it takes plain event
// and state data (shaped like the simulation's) and only ever calls the engine.

import type { AudioEngine } from './engine';
import type { SfxId } from './sfx-table';
import type { Point } from './spatial';

/** A loose view of one simulation event; unused fields are ignored. */
export interface AudioEvent {
  t: string;
  by?: number; who?: number; target?: number | null; titan?: number; solid?: number;
  at?: Point; to?: unknown; from?: unknown;
  weapon?: string; what?: string; stage?: string; result?: string; kind?: string; status?: string;
  element?: string | null;
  radius?: number; chain?: number; count?: number; amount?: number;
  on?: boolean; weak?: boolean; dot?: boolean; frozen?: boolean;
  /** For 'code' keys: which way was typed. */
  dir?: 'up' | 'down' | 'left' | 'right';
}

export interface AudioWorld {
  /** True for the pilot and for the titan the player is driving. */
  isPlayer(id: number): boolean;
  /** Content id of an actor: 'grunt', 'sniper', 'minigun', 'icebreaker'... */
  defOf(id: number): string | undefined;
  posOf(id: number): Point | undefined;
}

/** Continuous things about the player, read once a frame. */
export interface AudioFrame {
  inTitan: boolean;
  /** Cockpit health 0..1, or null on foot. */
  titanHp: number | null;
  sliding: boolean;
  wallrunning: boolean;
  reeling: boolean;
  /** Metres per second through the air; wind rises with it. */
  airSpeed: number;
}

const TITAN_SHOT: Record<string, SfxId> = {
  railgun: 't_railgun', artillery: 't_missile', duelist: 't_blade', bulwark: 't_shotgun', tesla: 't_tesla', bomber: 't_bomb',
};
const GUN_SHOT: Record<string, SfxId> = {
  shotgun: 'shotgun', burst: 'burst', handcannon: 'handcannon', nailgun: 'nailgun', grenade: 'grenade', bow: 'bow',
};
const ENEMY_SHOT: Record<string, SfxId> = { grunt: 'e_rifle', shield: 'e_rifle', rocket: 'e_rocket' };
const WARNING: Record<string, SfxId> = {
  sniper: 'warn_sniper', rocket: 'warn_rocket', drone: 'warn_drone', climber: 'warn_swarm',
  icebreaker: 'warn_boss', distiller: 'warn_boss', stormcaller: 'warn_boss', colossus: 'warn_boss',
  minigun: 'warn_titan', railgun: 'warn_titan', furnace: 'warn_titan', artillery: 'warn_titan',
  duelist: 'warn_titan', bulwark: 'warn_titan', tesla: 'warn_titan', bomber: 'warn_titan',
};
const ELEMENT: Record<string, SfxId> = {
  shock: 'el_shock', fire: 'el_fire', frost: 'el_frost', magnet: 'el_magnet', overdrive: 'el_overdrive',
};
const STATUS: Record<string, SfxId> = {
  shocked: 'el_shock', burning: 'el_fire', frozen: 'el_frost', pulled: 'el_magnet', hasted: 'el_overdrive', melted: 'el_melt',
};

/** Sustained weapons are loops held open by their 'fired' events. */
const SUSTAINED: Record<string, { loop: SfxId; start: SfxId; stop?: SfxId }> = {
  minigun: { loop: 't_minigun', start: 't_minigun_spinup', stop: 't_minigun_spindown' },
  furnace: { loop: 't_flame', start: 't_flame_start' },
};
const HOLD = 0.16;

export class AudioCues {
  private held = new Map<string, { until: number; stop?: SfxId; at?: Point }>();

  constructor(private engine: AudioEngine, private world: AudioWorld) {}

  event(e: AudioEvent): void {
    const a = this.engine;
    const w = this.world;
    const mine = (id?: number | null) => id != null && w.isPlayer(id);
    const where = (id?: number | null): Point | undefined => (mine(id) || id == null ? undefined : w.posOf(id));
    switch (e.t) {
      case 'fired': {
        const at = mine(e.by) ? undefined : e.at;
        const held = SUSTAINED[e.weapon!];
        if (held) this.sustain(`${held.loop}:${e.by}`, held, at);
        else {
          const id = GUN_SHOT[e.weapon!] ?? TITAN_SHOT[e.weapon!] ?? ENEMY_SHOT[e.weapon!] ?? 'e_shot_generic';
          a.play(id, { at });
        }
        break;
      }
      case 'hit': {
        if (mine(e.target)) {
          if (e.dot) break;
          const titan = TITAN_SHOT[w.defOf(e.target!)!] || SUSTAINED[w.defOf(e.target!)!];
          a.play(titan ? 'hull_hit' : 'hurt');
          if (titan && (e.amount ?? 0) >= 40) a.play('glass_crack');
        } else if (mine(e.by) && !e.dot) {
          const def = w.defOf(e.target!);
          a.play(e.weak ? 'hit_weak' : TITAN_SHOT[def!] || SUSTAINED[def!] ? 'hit_armour' : 'hit');
        }
        break;
      }
      case 'died': {
        if (mine(e.target)) break; // 'mode' to dead and 'ult' speak for the player.
        const at = e.at;
        if (e.frozen) a.play('shatter', { at });
        if (e.kind === 'titan' || e.kind === 'boss') a.play('big_explosion', { at });
        else if (e.kind === 'drone') a.play('e_die_drone', { at });
        else a.play('e_die', { at, pitch: e.kind === 'swarm' ? 1.7 : 1 });
        if (mine(e.by)) a.play('kill');
        break;
      }
      case 'status':
        if (e.on && STATUS[e.status!]) a.play(STATUS[e.status!], { at: where(e.target), gain: 0.7 });
        break;
      case 'burst':
        if (e.element) a.play(ELEMENT[e.element], { at: e.at });
        a.play((e.radius ?? 0) >= 6 ? 'explosion' : 'burst_small', { at: e.at });
        break;
      case 'cone':
        if (e.element) a.play(ELEMENT[e.element], { at: e.at });
        break;
      case 'arc': a.play('el_shock', { at: e.to as Point }); break;
      case 'pull': a.play('el_magnet', { at: e.at }); break;
      case 'shatter': a.play('shatter', { at: e.at }); break;
      case 'heal': a.play('heal'); break;
      case 'propBroken': a.play('prop_break', { at: e.at }); break;
      case 'kneel': a.play('kneel', { at: where(e.titan) }); break;
      case 'doomed': if (mine(e.titan)) a.play('doomed'); else a.play('kneel', { at: where(e.titan) }); break;
      case 'mode':
        if (e.to === 'latched') a.play('grapple_attach');
        if (e.to === 'titan' && e.from === 'boarding') a.play('seated');
        if (e.to === 'dead') { a.stopAll(); this.held.clear(); a.play('death'); }
        break;
      case 'grapple': a.play('grapple_fire'); break;
      case 'hatch':
        // The rip strains for 0.7 s before it gives.
        if (e.stage === 'ripping') a.play('hatch_rip');
        if (e.stage === 'thrown') a.play('hatch_throw');
        break;
      case 'stolen': a.chain(e.chain ?? 1); break;
      case 'code':
        if (e.result === 'key' && e.dir) a.codeKey(e.dir);
        if (e.result === 'wrong') a.play('wrong_key');
        if (e.result === 'done') { if (e.dir) a.codeKey(e.dir); a.play('code_done', { delay: 0.12 }); }
        break;
      case 'ult': a.play('ult', { at: where(e.titan) }); break;
      case 'eject': a.play('eject'); break;
      case 'chainLost': if ((e.count ?? 0) > 1) a.play('chain_lost'); break;
      case 'partRipped': a.play('part_rip'); break;
      case 'move': {
        if (!mine(e.who)) break;
        const titan = TITAN_SHOT[w.defOf(e.who!)!] || SUSTAINED[w.defOf(e.who!)!];
        if (e.what === 'jump') a.play('jump');
        else if (e.what === 'double') a.play('double_jump');
        else if (e.what === 'dash') a.play(titan ? 'titan_dash' : 'dash');
        else if (e.what === 'land') a.play(titan ? 'land_titan' : 'land');
        break;
      }
      case 'footstep': {
        const def = w.defOf(e.who!)!;
        const heavy = TITAN_SHOT[def] || SUSTAINED[def] || WARNING[def] === 'warn_boss';
        const at = mine(e.who) ? undefined : e.at;
        if (heavy) a.play('step_titan', { at });
        else if (!at) a.play('step_foot');
        break;
      }
      case 'stomp':
        a.play('stomp', { at: mine(e.who) ? undefined : e.at });
        break;
      case 'warn': {
        const id = WARNING[w.defOf(e.who!)!];
        if (id) a.play(id, { at: e.at });
        break;
      }
      case 'spawned': a.play('spawn', { at: e.at }); break;
      case 'arena': a.play(e.stage === 'clear' ? 'arena_clear' : 'arena_start'); break;
    }
  }

  /** Once per rendered frame, after the events. */
  frame(f: AudioFrame): void {
    const a = this.engine;
    a.setInTitan(f.inTitan);
    a.alarm(f.titanHp);
    if (f.sliding) a.loop('slide', 'slide');
    else a.stopLoop('slide');
    if (f.wallrunning) a.loop('wallrun', 'wallrun');
    else a.stopLoop('wallrun');
    if (f.reeling) a.loop('reel', 'grapple_reel');
    else a.stopLoop('reel');
    const wind = Math.min(1, Math.max(0, (f.airSpeed - 9) / 25));
    if (wind > 0) a.loop('wind', 'wind', { gain: wind, pitch: 0.85 + wind * 0.45 });
    else a.stopLoop('wind', 0.25);

    const now = a.ctx.currentTime;
    for (const [key, h] of this.held) {
      if (now < h.until) continue;
      this.held.delete(key);
      a.stopLoop(key);
      if (h.stop) a.play(h.stop, { at: h.at });
    }
  }

  private sustain(key: string, def: { loop: SfxId; start: SfxId; stop?: SfxId }, at?: Point): void {
    const a = this.engine;
    if (!this.held.has(key)) a.play(def.start, { at });
    this.held.set(key, { until: a.ctx.currentTime + HOLD, stop: def.stop, at });
    a.loop(key, def.loop, { at });
  }
}
