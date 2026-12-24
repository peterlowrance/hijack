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
  def?: string; source?: string | null; action?: string | null; aim?: Point; seconds?: number;
  /** For 'tear': the key that was typed, and how many are right so far. */
  key?: string | null; typed?: number;
  /** For 'hatch' being ripped: how long the pull is. */
  ticks?: number;
  lastInMag?: boolean; nth?: number; speed?: number; glory?: string | null; deflected?: boolean; strike?: number;
  look?: string;
  /** It happened with the feet in water or acid. */
  wet?: boolean;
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
  // The rest has no event to go by. Left out, its sound never plays.
  /** Gun id on foot, titan id in a seat. A change of gun is a swap. */
  weapon?: string;
  /** Charge of that weapon, 0..1: the bow being drawn, the railgun winding up. */
  charge?: number;
  reloading?: boolean;
  doorsOpen?: boolean;
  /** Reward cards are on screen. */
  choosing?: boolean;
  /** The pause menu is up. */
  paused?: boolean;
  /** The ship you are standing on: how fast it goes, 0..1, and whether there is ground under its keel. */
  ship?: number; aground?: boolean;
  /** The arena is changing around you, 0..1. */
  quake?: number;
  /** You are typing the password of a titan that fights to throw you off: how much of the time is gone, 0..1. Null when not. */
  struggle?: number | null;
  /** The nearest spot of water or acid, or null; how fast it is rising or falling, 0..1; and whether it is acid. */
  liquid?: Point | null; rush?: number; acid?: boolean;
  /** The nearest steam vent, or null. */
  steam?: Point | null;
}

const WAY = { W: 'up', A: 'left', S: 'down', D: 'right' } as const;
const TITAN_SHOT: Record<string, SfxId> = {
  railgun: 't_railgun', artillery: 't_missile', duelist: 't_blade', bulwark: 't_shotgun', tesla: 't_tesla', bomber: 't_bomb',
};
const GUN_SHOT: Record<string, SfxId> = {
  shotgun: 'shotgun', burst: 'burst', handcannon: 'handcannon', machinegun: 'machinegun', grenade: 'grenade', bow: 'bow', rpg: 'rpg',
};
const ENEMY_SHOT: Record<string, SfxId> = { grunt: 'e_rifle', shield: 'e_rifle', rocket: 'e_rocket', engineer: 'e_rifle', jetpack: 'e_rifle', harpooner: 'grapple_fire' };
const WARNING: Record<string, SfxId> = {
  sniper: 'warn_sniper', rocket: 'warn_rocket', harpooner: 'warn_rocket', drone: 'warn_drone', climber: 'warn_swarm',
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
/** Coming down on foot faster than this, in metres a second, is a crash landing: the start of a run. */
const HARD = 24;

const DRAW: Record<string, SfxId> = { bow: 'bow_draw', railgun: 't_rail_charge' };
/** Weapons whose blast has its own sound. */
const BLAST: Record<string, SfxId> = { grenade: 'grenade_explode', bow: 'bow_explode', rpg: 'rpg_explode' };
/** Seconds: the railgun digs in, the furnace wall burns, the bomber flies. */
const BRACE = 0.7, WALL_BURNS = 7, ULT_BURNS = 6, HOP = 1.05, METEOR = 1.5;
/** How far ahead the furnace's wall of fire lands. */
const WALL_AHEAD = 16;
/** Drones and jetpacks heard at once, and how long after its last movement one keeps buzzing. */
const BUZZ = 3, BUZZ_HOLD = 0.25;
/** Seconds into the recording of a hatch at which the metal gives. */
const GIVES = 0.7;
/** Shares of the time gone at which a titan with somebody on its hatch fights harder: it swings, stands up and claws, and gathers itself to throw. */
const FIGHTS = [0.25, 0.55, 0.88];
/** Kills this many seconds apart climb the scale together, a semitone each, up to an octave. */
const STREAK = 1.6, OCTAVE = 12;
/** Seconds between two groans of a moving ship: the shortest gap, and what is added in turn. */
const GROAN = 2.2, GROANS = [1.4, 0, 2.3, 0.7];

interface Drone { def: string; key: string; x: number; y: number; z: number; movedAt: number; far: number; on: boolean }

export class AudioCues {
  private held = new Map<string, { until: number; stop?: SfxId; at?: Point }>();
  /** Loops that end by the clock: key to end time. */
  private timed = new Map<string, number>();
  private drones = new Map<number, Drone>();
  /** The titan the player drives, or drove last. */
  private titan = '';
  private weapon: string | undefined;
  private drawing: SfxId | null = null;
  /** How the last enemy finished by hand is being finished. */
  private finisher: string | null = null;
  /** How far a boss is with its entrance. */
  private omens = 0;
  private lit = 0;
  private streak = { count: 0, until: 0 };
  private groans = { n: 0, at: 0 };
  private was = { reloading: false, doorsOpen: false, choosing: false, paused: false };

  constructor(private engine: AudioEngine, private world: AudioWorld) {}

  event(e: AudioEvent): void {
    const a = this.engine;
    const w = this.world;
    const mine = (id?: number | null) => id != null && w.isPlayer(id);
    const where = (id?: number | null): Point | undefined => (mine(id) || id == null ? undefined : w.posOf(id));
    switch (e.t) {
      case 'fired': {
        const at = mine(e.by) ? undefined : e.at;
        if (e.weapon!.endsWith('.power')) { this.power(e, at); break; }
        // The last round out clicks the gun empty.
        if (e.lastInMag && mine(e.by)) a.play('dry', { delay: 0.18 });
        const held = SUSTAINED[e.weapon!];
        if (held) this.sustain(`${held.loop}:${e.by}`, held, at);
        else {
          const id = GUN_SHOT[e.weapon!] ?? TITAN_SHOT[e.weapon!] ?? ENEMY_SHOT[e.weapon!] ?? 'e_shot_generic';
          // Every round of a pull is heard, each a little higher than the last.
          a.play(id, { at, pitch: 1 + (e.nth ?? 0) * 0.07 });
        }
        break;
      }
      case 'hit': {
        if (mine(e.target)) {
          if (e.dot) break;
          const titan = TITAN_SHOT[w.defOf(e.target!)!] || SUSTAINED[w.defOf(e.target!)!];
          a.play(titan ? 'hull_hit' : 'hurt');
          if (titan && (e.amount ?? 0) >= 40) a.play('glass_crack');
          if (e.source === 'harpooner') a.play('grapple_attach', { pitch: 0.7 });
        } else if (mine(e.by) && !e.dot) {
          const def = w.defOf(e.target!);
          a.play(e.weak ? 'hit_weak' : TITAN_SHOT[def!] || SUSTAINED[def!] ? 'hit_armour' : 'hit');
        }
        break;
      }
      case 'died': {
        const drone = this.drones.get(e.target!);
        if (drone) { a.stopLoop(drone.key); this.drones.delete(e.target!); }
        if (mine(e.target)) break; // 'mode' to dead and 'ult' speak for the player.
        const at = e.at;
        if (e.source === 'glory') { a.play('crunch'); if (this.finisher === 'jack') a.play('el_shock', { gain: 1.4 }); if (this.finisher === 'wall' || this.finisher === 'slam') a.play('land_titan', { pitch: 1.5, gain: 0.7 }); }
        if (e.frozen) a.play('shatter', { at });
        if (e.kind === 'titan' || e.kind === 'boss') a.play('big_explosion', { at });
        else if (e.kind === 'drone') a.play('e_die_drone', { at });
        else {
          if (e.def === 'jetpack' && !e.frozen) a.play('burst_small', { at });
          a.play('e_die', { at, pitch: e.kind === 'swarm' ? 1.7 : 1 });
        }
        if (!mine(e.by)) break;
        a.play('kill', { pitch: this.climb() });
        // Heard through the floor, so the hull does not muffle it.
        if (e.action === 'stomp') a.play('crunch', { gain: e.source === 'stomp' ? 1 : 0.6, pitch: e.source === 'stomp' ? 1 : 1.3 });
        break;
      }
      case 'status':
        if (e.on && STATUS[e.status!]) a.play(STATUS[e.status!], { at: where(e.target), gain: 0.7 });
        break;
      case 'burst':
        if (e.element) a.play(ELEMENT[e.element], { at: e.at });
        if (e.source !== 'pod') a.play(BLAST[e.source!] ?? ((e.radius ?? 0) >= 6 ? 'explosion' : 'burst_small'), { at: e.at });
        break;
      case 'blocked':
        // Turned back rings higher than stopped dead.
        a.play('shield_block', { at: mine(e.who) ? undefined : e.at, pitch: e.deflected ? 1.5 : 1 });
        break;
      case 'guardBroken': a.play('shield_block', { at: e.at, pitch: 0.55, gain: 1.6 }); a.play(e.titan ? 'land_titan' : 'crunch', { at: e.at, pitch: 1.2 }); break;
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
        // It heaves you off: the hatch slams, then you are in the air.
        if (e.from === 'latched' && e.to === 'foot') a.play('servo');
        if (e.to === 'latched') { a.play('grapple_attach'); a.play('land_titan', { gain: 0.7, pitch: 1.25 }); }
        if (e.to === 'titan' && e.from === 'boarding') a.play('seated');
        if (e.to === 'dead') { a.stopAll(); this.held.clear(); this.timed.clear(); a.play('death'); }
        // The strike waits for these three to wind up.
        if (e.to === 'ult') {
          if (this.titan === 'railgun') a.play('t_rail_charge');
          else if (this.titan === 'duelist') a.play('titan_melee');
          else if (this.titan === 'bomber') this.burn('thrust:me', 'thruster', METEOR);
        }
        break;
      case 'grapple': a.play('grapple_fire'); break;
      case 'hatch':
        // One recording: metal straining, and then giving way. However long the pull, it gives when the hatch does.
        if (e.stage === 'ripping' && e.ticks) {
          const pull = e.ticks / 60;
          a.play('hatch_rip', { from: Math.max(0, GIVES - pull), until: GIVES, pitch: Math.max(0.5, Math.min(1, GIVES / pull)) });
        }
        if (e.stage === 'open') { a.stop('hatch_rip'); a.play('hatch_rip', { from: GIVES }); }
        if (e.stage === 'thrown') a.play('hatch_throw');
        break;
      case 'stolen': this.titan = e.def!; a.chain(e.chain ?? 1); break;
      case 'code':
        if (e.result === 'key' && e.dir) a.codeKey(e.dir);
        if (e.result === 'wrong') a.play('wrong_key');
        if (e.result === 'done') { if (e.dir) a.codeKey(e.dir); a.play('code_done', { delay: 0.12 }); }
        break;
      case 'password':
        if (e.stage === 'asks') a.play('groan', { from: GIVES, pitch: 0.9, gain: 0.5 });
        // Its joints complain at every right key, and the notes are those of the code pad.
        if (e.stage === 'key' && e.dir) { a.codeKey(e.dir); a.play('hit_armour', { pitch: 0.7, gain: 0.7 }); }
        if (e.stage === 'wrong') a.play('wrong_key');
        if (e.stage === 'open') { if (e.dir) a.codeKey(e.dir); a.play('code_done', { delay: 0.08 }); a.play('hit_weak', { pitch: 0.7, gain: 1.2 }); }
        if (e.stage === 'late') { a.play('dash', { pitch: 0.5, gain: 1.4 }); a.play('big_explosion', { pitch: 1.5, gain: 0.35 }); a.play('groan', { from: GIVES, pitch: 0.6 }); }
        break;
      case 'tear': this.tear(e); break;
      case 'ult':
        a.play('ult', { at: where(e.titan) });
        if (!e.strike && (e.def === 'furnace' || e.def === 'bomber')) this.burn(`fire:${e.titan}`, 'fire_ground', ULT_BURNS, e.at);
        break;
      case 'eject': a.play('eject'); break;
      case 'dry': a.play('dry'); break;
      case 'melee':
        this.finisher = e.glory;
        a.play('dash', { pitch: e.glory ? 0.8 : 1.3, gain: 0.7 });
        // The first of the two blows, and the plug going in.
        if (e.glory === 'combo') a.play('crunch', { delay: 0.12, gain: 0.6, pitch: 1.3 });
        if (e.glory === 'jack') a.play('grapple_attach', { delay: 0.15, pitch: 1.4 });
        break;
      case 'climb': if (e.stage === 'knee') a.play('step_titan', { pitch: 1.5 }); else { a.play('grapple_attach'); a.play('land_titan', { gain: 0.5, pitch: 1.4 }); } break;
      case 'dazed': a.play('kneel', { at: where(e.who), pitch: 1.9, gain: 0.6 }); break;
      case 'shrugged': a.play('land_titan', { pitch: 1.2 }); a.play('hurt', { gain: 0.5 }); break;
      case 'grappleMiss': a.play('dry', { pitch: 1.4 }); break;
      case 'revived': a.play('heal', { pitch: 0.7 }); break;
      case 'bossPart': if (e.stage === 'broken') a.play('explosion', { at: e.at }); break;
      case 'pod':
        a.play('spawn', { at: e.at, delay: Math.max(0, (e.seconds ?? 0) - 0.55) });
        a.play('land_titan', { at: e.at, delay: e.seconds ?? 0, pitch: e.titan ? 0.8 : 1.15 });
        a.play('hatch_throw', { at: e.at, delay: (e.seconds ?? 0) + 0.28, pitch: e.titan ? 0.8 : 1.1 });
        break;
      case 'chainLost': if ((e.count ?? 0) > 1) a.play('chain_lost'); break;
      case 'partRipped': a.play('part_rip'); break;
      case 'move': {
        if (!mine(e.who)) break;
        const titan = TITAN_SHOT[w.defOf(e.who!)!] || SUSTAINED[w.defOf(e.who!)!];
        if (e.what === 'jump') a.play('jump');
        else if (e.what === 'double') a.play('double_jump');
        else if (e.what === 'mantle') a.play('step_foot', { pitch: 0.7 });
        else if (e.what === 'dash') a.play(titan ? 'titan_dash' : 'dash');
        else if (e.what === 'land') { a.play(titan ? 'land_titan' : 'land'); if (!titan && (e.speed ?? 0) > HARD) a.play('land_titan', { pitch: 1.3, gain: 0.8 }); }
        if (e.wet) a.play('splash', { pitch: titan ? 0.4 : 0.7, gain: titan ? 1 : 0.7 });
        break;
      }
      case 'jet': {
        // It coughs, it roars for as long as he flies, and it stops.
        const at = where(e.who), key = `jet:${e.who}`;
        if (e.stage === 'light') a.play('t_flame_start', { at, pitch: 1.5, gain: 0.6 });
        else if (e.stage === 'up' && at) { a.play('t_flame_start', { at, pitch: 1.1 }); this.drones.set(e.who!, { def: 'jetpack', key, ...at, movedAt: -1, far: 0, on: false }); }
        else { a.stopLoop(key); this.drones.delete(e.who!); }
        break;
      }
      case 'footstep': {
        const def = w.defOf(e.who!)!;
        const heavy = TITAN_SHOT[def] || SUSTAINED[def] || WARNING[def] === 'warn_boss';
        const at = mine(e.who) ? undefined : e.at;
        if (def === 'colossus') a.play('stomp', { at, pitch: 0.72 });
        else if (heavy) {
          a.play('step_titan', { at });
          if (!at) a.play('servo', { delay: 0.2 });
        } else if (!at) a.play('step_foot');
        if (e.wet) a.play('splash', { at, pitch: heavy ? 0.45 : 1.15, gain: heavy ? 0.9 : 0.4 });
        break;
      }
      case 'stomp':
        a.play('stomp', { at: mine(e.who) ? undefined : e.at });
        break;
      case 'warn': {
        const def = w.defOf(e.who!)!;
        const id = WARNING[def];
        if (id) a.play(id, { at: e.at });
        // A radius means a stomp. Otherwise the coil winds up as the warning ends.
        if (def === 'railgun' && !e.radius) a.play('t_rail_charge', { at: e.at, delay: e.seconds });
        break;
      }
      case 'piece': this.piece(e); break;
      case 'change':
        if (e.stage === 'warn') for (let i = 0; i < 4; i++) a.play('siren', { delay: i * 0.7, pitch: i % 2 ? 0.8 : 1.15 });
        break;
      case 'gone':
        if (e.look === 'root') a.play('t_flame_start', { at: e.at, pitch: 0.6 });
        else if (e.look === 'wagon' || e.look === 'express') a.play('big_explosion', { at: e.at, pitch: 0.85 });
        else if (e.look !== 'acid') a.play('groan', { at: e.at, from: GIVES, pitch: 0.7 });
        break;
      case 'vent': a.play('t_flame_start', { at: e.at, pitch: e.stage === 'hisses' ? 1.6 : 0.7, gain: e.stage === 'hisses' ? 0.5 : 1.2 }); break;
      case 'cameo':
        if (e.stage === 'enters') { a.play('big_explosion', { at: e.at }); a.play('groan', { at: e.at, from: GIVES, pitch: 0.55 }); a.play('warn_boss', { at: e.at, pitch: 0.6, delay: 0.4 }); }
        else if (e.stage === 'aims') { a.play('warn_boss', { at: e.at, pitch: 0.8 }); a.play('groan', { at: e.at, until: GIVES, pitch: 0.6, gain: 0.5 }); }
        else if (e.stage === 'slams') { a.play('stomp', { at: e.at, pitch: 0.6, gain: 1.3 }); a.play(w.defOf(e.who!) === 'icebreaker' ? 'shatter' : 'hatch_rip', { at: e.at, pitch: 0.6, gain: 0.8 }); }
        else if (e.stage === 'swings') { a.play('dash', { at: e.at, pitch: 0.4, gain: 1.6 }); a.play('warn_boss', { at: e.at, pitch: 0.7 }); a.play('shatter', { at: e.at, pitch: 0.7, delay: 0.35, gain: 0.7 }); }
        else { a.play('stomp', { at: e.at, pitch: 0.55, gain: 1.4 }); a.play('groan', { at: e.at, until: GIVES, pitch: 0.4, gain: 0.5 }); }
        break;
      case 'ride': this.ship(e.stage!); break;
      case 'strike': this.strike(e); break;
      case 'chase':
        if (e.stage === 'swallows') { a.play('splash', { pitch: 0.5, gain: 1.2 }); a.play('t_flame_start', { pitch: 0.6, gain: 0.6 }); break; }
        // Up it comes: you hear it before it is over the edge.
        if (e.stage === 'surges') { a.play('t_flame_start', { pitch: 0.45, gain: 1.2 }); a.play('groan', { until: GIVES, pitch: 0.5, gain: 0.7 }); break; }
        if (e.stage === 'starts') { a.play('big_explosion', { at: e.at, pitch: 0.7 }); a.play('groan', { from: GIVES, pitch: 0.45 }); } else a.play('explosion', { at: e.at, pitch: e.stage === 'bites' ? 0.8 : 0.95, gain: e.stage === 'bites' ? 1 : 0.6 });
        break;
      case 'pickup': a.play('heal'); break;
      case 'fell': a.play('hurt'); a.play('dash', { pitch: 0.6 }); break;
      case 'sprintDone': a.play('door_open'); break;
      case 'ruin': this.ruin(e); break;
      case 'arrival': this.entrance(e, w.defOf(e.who!)!); break;
      case 'spawned':
        a.play('spawn', { at: e.at });
        if (e.def === 'drone') {
          // Ids start again in each room.
          const key = `drone:${e.who}`;
          a.stopLoop(key);
          this.drones.set(e.who!, { def: 'drone', key, x: e.at!.x, y: e.at!.y, z: e.at!.z, movedAt: -1, far: 0, on: false });
        }
        break;
      case 'arena':
        if (e.stage === 'clear') { a.play('arena_clear'); break; }
        // The doors shut behind you, then the fight is on.
        this.omens = this.lit = 0;
        a.play('door_close');
        a.play('arena_start', { delay: 0.45 });
        break;
    }
  }

  /** A part of a living boss under your hands: you catch hold, the metal gives a bit more at every right key, and then all of it. */
  private tear(e: AudioEvent): void {
    const a = this.engine, n = e.typed ?? 0;
    if (e.stage === 'key' || e.stage === 'torn') a.codeKey(WAY[e.key as keyof typeof WAY]);
    if (e.stage === 'grab') { a.play('grapple_attach'); a.play('land_titan', { gain: 0.8, pitch: 1.1 }); a.play('groan', { from: GIVES, pitch: 0.8, gain: 0.6 }); }
    else if (e.stage === 'key') { a.play('groan', { from: GIVES, pitch: 0.75 + n * 0.12, gain: 0.7 + n * 0.12 }); a.play('hit_armour', { pitch: 0.75 - n * 0.06, gain: 1 }); }
    else if (e.stage === 'wrong') { a.play('wrong_key'); a.play('servo', { pitch: 1.4 }); }
    else if (e.stage === 'late') { a.play('dash', { pitch: 0.5, gain: 1.4 }); a.play('land_titan', { pitch: 0.8 }); a.play('groan', { from: GIVES, pitch: 0.55 }); }
    else {
      a.play('part_rip', { gain: 1.3 });
      a.play('hatch_rip', { from: GIVES, pitch: 0.7, gain: 1.3 });
      a.play('big_explosion', { pitch: 0.8 }); a.play('stomp', { pitch: 0.6, gain: 1.2 });
      a.play('prop_break', { pitch: 0.6, delay: 0.12 });
      a.play('kneel', { pitch: 0.7, delay: 0.3 });
      a.duck('music', -12, 1.6);
    }
  }

  /** The Colossus going down. Each step is a different thing giving way, and the last one is the power. */
  private ruin({ stage, at }: AudioEvent): void {
    const a = this.engine;
    if (stage === 'buckle') {
      a.play('groan', { at, from: GIVES, pitch: 0.45, gain: 1.4 });
      a.play('hatch_rip', { at, pitch: 0.45 });
      for (let i = 0; i < 3; i++) a.play('explosion', { at, delay: 0.25 + i * 0.35, pitch: 1.1 - i * 0.12 });
    } else if (stage === 'crash') {
      a.play('stomp', { at, pitch: 0.45, gain: 1.6 }); a.play('big_explosion', { at, pitch: 0.55, gain: 1.2 }); a.play('prop_break', { at, pitch: 0.5 });
      for (let i = 0; i < 6; i++) a.play('explosion', { at, delay: 0.15 + i * 0.12, pitch: 0.8 + i * 0.07, gain: 0.8 });
    } else if (stage === 'funnels') {
      a.play('hatch_rip', { at, pitch: 0.6 });
      for (let i = 0; i < 3; i++) a.play('land_titan', { at, delay: 0.7 + i * 0.22, pitch: 0.7 + i * 0.1 });
    } else if (stage === 'towers') {
      for (let i = 0; i < 2; i++) { a.play('explosion', { at, delay: 0.1 + i * 0.25, pitch: 0.65 }); a.play('prop_break', { at, delay: 0.35 + i * 0.25, pitch: 0.45 }); }
    } else if (stage === 'leans') {
      a.play('groan', { at, until: GIVES, pitch: 0.4, gain: 1.4 }); a.play('groan', { at, from: GIVES, pitch: 0.35, gain: 1.4, delay: 0.5 });
    } else if (stage === 'keep') {
      a.play('big_explosion', { at, pitch: 0.5, gain: 1.4 }); a.play('stomp', { at, pitch: 0.4, gain: 1.6 }); a.play('shatter', { at, pitch: 0.5, delay: 0.08 });
    } else if (stage === 'dark') a.play('t_minigun_spindown', { at, pitch: 0.45, gain: 1.5 });
  }

  /** What hits the way: it is heard coming, and it hits as what it is. */
  private strike(e: AudioEvent): void {
    const a = this.engine, { at, look } = e;
    if (e.stage === 'marks') a.play(look === 'bolt' ? 't_rail_charge' : look === 'shell' ? 'e_rocket' : 't_flame_start', { at, pitch: look === 'bolt' ? 1.3 : look === 'shell' ? 0.6 : 1.8, gain: 0.5 });
    else if (look === 'bolt') { a.play('t_railgun', { at, pitch: 0.6 }); a.play('explosion', { at, pitch: 0.6, delay: 0.05 }); }
    else if (look === 'shell') { a.play('explosion', { at, pitch: 0.8 }); a.play('prop_break', { at, pitch: 0.7 }); }
    else { a.play('t_flame_start', { at, pitch: 0.8, gain: 1.1 }); a.play('splash', { at, pitch: 0.7 }); a.play('prop_break', { at, pitch: 1.2, gain: 0.5 }); }
  }

  /** One of the big things that move once. `amount` is how many cubic metres it is; left out, it is as heavy as a crane. */
  private piece(e: AudioEvent): void {
    const a = this.engine, { at } = e, big = Math.max(0.35, Math.min(1.3, Math.cbrt(e.amount ?? 125) / 5)), low = 0.75 - big * 0.15;
    if (e.wet) { if (e.stage === 'rests') { a.play('splash', { at, pitch: 0.4, gain: big }); a.play('shatter', { at, pitch: 0.45, gain: 0.35 * big }); } return; }
    if (e.stage === 'moves') { a.play('groan', { at, until: GIVES, pitch: low - 0.1, gain: 0.6 * big }); return; }
    const delay = e.stage === 'stamps' ? e.seconds : 0;
    a.play('stomp', { at, delay, pitch: low, gain: 1.1 * big });
    a.play('land_titan', { at, delay, pitch: low, gain: 0.9 * big });
    a.play(e.look === 'ice' ? 'shatter' : 'prop_break', { at, delay, pitch: low, gain: big });
    if (big > 1) a.play('big_explosion', { at, delay, pitch: 0.55, gain: 0.7 });
  }

  /** What goes on for longer while an arena changes, and after: rumble, water, acid on the boil, steam. */
  private place(f: AudioFrame): void {
    const a = this.engine, { quake = 0, rush = 0, liquid, steam } = f;
    if (quake > 0) a.loop('quake', 'titan_hum', { gain: quake * 2.2, pitch: 0.4 + quake * 0.12 }); else a.stopLoop('quake', 0.6);
    if (liquid && rush > 0) a.loop('flood', 'slide', { gain: 0.3 + rush * 0.8, pitch: 0.34 + rush * 0.1 }); else a.stopLoop('flood', 0.8);
    if (liquid && f.acid) a.loop('boil', 'fire_ground', { at: liquid, gain: 0.9, pitch: 0.55 });
    else if (liquid) a.loop('boil', 'wind', { at: liquid, gain: 0.35, pitch: 0.5 });
    else a.stopLoop('boil', 0.6);
    if (steam) a.loop('steam', 'thruster', { at: steam, gain: 0.35, pitch: 1.7 }); else a.stopLoop('steam', 0.4);
  }

  /** A boss coming in. Every step of it has to pull the head round, so it is all placed in the world. */
  private entrance(e: AudioEvent, id: string): void {
    const a = this.engine, { at } = e, n = this.omens++;
    if (e.stage === 'omen') {
      if (!n) a.play('warn_boss', { at, pitch: 0.7 });
      if (id === 'stormcaller') { a.play('t_railgun', { at, pitch: 0.6 }); a.play('explosion', { at, pitch: 0.55, delay: 0.05 }); }
      else if (id === 'distiller') { a.play('hatch_rip', { at, pitch: 0.75 + n * 0.08 }); a.play('prop_break', { at, delay: 0.1 }); }
      else { a.play('shatter', { at, pitch: 0.5 + n * 0.05 }); a.play('stomp', { at, pitch: 0.7 + n * 0.05, gain: 0.5 + n * 0.06 }); }
      return;
    }
    if (e.stage === 'burst') {
      if (id === 'colossus') a.play('warn_boss', { at, pitch: 0.45 });
      else a.play('big_explosion', { at });
      if (id === 'icebreaker') a.play('shatter', { at, pitch: 0.6 });
      if (id === 'stormcaller') a.play('t_railgun', { at, pitch: 0.45 });
    } else if (e.stage === 'land') { a.play('stomp', { at, pitch: 0.6 }); a.play('land_titan', { at, pitch: 0.7 }); }
    else if (e.stage === 'name') { a.play('warn_boss', { at, pitch: 0.55 }); a.play('callout', { pitch: 0.55 }); a.duck('music', -7, 0.9); }
    else if (e.stage === 'part') { a.play('callout', { pitch: 0.8 + 0.16 * this.lit++ }); a.play('hit_weak', { pitch: 0.6 }); }
    else this.omens = this.lit = 0;
  }

  /** The ship under your feet breaks loose, meets the water, or runs into the ice. Everywhere at once, so it is not placed. */
  private ship(does: string): void {
    const a = this.engine;
    if (does === 'slides') {
      for (let i = 0; i < 3; i++) a.play('explosion', { pitch: 0.75 - i * 0.08, gain: 0.7, delay: i * 0.13 });
      a.play('stomp', { pitch: 0.5, delay: 0.4 });
      a.play('groan', { until: GIVES, pitch: 0.38, delay: 0.3, gain: 0.5 });
    } else if (does === 'splash') {
      a.play('stomp', { pitch: 0.42, gain: 0.9 });
      a.play('t_flame_start', { pitch: 0.4 });
      a.play('dash', { pitch: 0.3, delay: 0.1 });
    } else {
      a.play('big_explosion', { pitch: 0.7 });
      a.play('stomp', { pitch: 0.45 });
      a.play('shatter', { pitch: 0.45, delay: 0.06 });
      a.play('groan', { from: GIVES, pitch: 0.5, delay: 0.12, gain: 0.8 });
      a.play('groan', { until: GIVES, pitch: 0.3, delay: 1.1, gain: 0.3 });
    }
  }
  /** Its rumble and the wind go by its speed, its keel scrapes while it is on land, and now and then its plates complain. */
  private sail(speed: number, aground: boolean): void {
    const a = this.engine, now = a.ctx.currentTime, g = this.groans, going = speed > 0.02;
    if (going) a.loop('ship', 'titan_hum', { gain: 0.5 + speed * 1.8, pitch: 0.45 + speed * 0.2 }); else a.stopLoop('ship', 0.4);
    if (going && aground) a.loop('keel', 'slide', { gain: speed * 0.8, pitch: 0.3 + speed * 0.12 }); else a.stopLoop('keel', 0.4);
    if (going) a.loop('sea-wind', 'wind', { gain: speed * 1.2, pitch: 0.7 + speed * 0.35 }); else a.stopLoop('sea-wind', 0.4);
    if (!going) { g.at = now + GROAN; return; }
    if (now < g.at) return;
    a.play('groan', { until: GIVES, pitch: 0.36 + (g.n % 3) * 0.06, gain: 0.12 + speed * 0.13 });
    g.at = now + GROAN + GROANS[g.n++ % GROANS.length];
  }

  /** The stamp under a word on the screen. Bigger is louder and lower, and a rising count rises. */
  cheer(size: number, count: number): void {
    const a = this.engine;
    a.play('callout', { gain: 0.35 + size * 0.17, pitch: (1.3 - size * 0.12) * 2 ** (Math.min(count, OCTAVE) / OCTAVE / 2) });
    if (size >= 3) a.duck('music', -2 * size, 0.35);
  }

  /** The pitch of the next kill in a streak. */
  private climb(): number {
    const { currentTime: now } = this.engine.ctx, s = this.streak;
    s.count = now < s.until ? Math.min(OCTAVE, s.count + 1) : 0;
    s.until = now + STREAK;
    return 2 ** (s.count / OCTAVE);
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

    this.sail(f.ship ?? 0, !!f.aground);
    this.place(f);
    this.fight(f.struggle ?? null);
    this.hands(f);
    if (f.doorsOpen && !this.was.doorsOpen) a.play('door_open');
    if (f.choosing !== undefined && f.choosing !== this.was.choosing) a.play(f.choosing ? 'reward' : 'boon');
    if (f.paused && !this.was.paused) a.play('pause');
    this.was.doorsOpen = !!f.doorsOpen;
    this.was.choosing = !!f.choosing;
    this.was.paused = !!f.paused;
    this.buzz();

    const now = a.ctx.currentTime;
    for (const [key, until] of this.timed) {
      if (now < until) continue;
      this.timed.delete(key);
      a.stopLoop(key, 0.3);
    }
    for (const [key, h] of this.held) {
      if (now < h.until) continue;
      this.held.delete(key);
      a.stopLoop(key);
      if (h.stop) a.play(h.stop, { at: h.at });
    }
  }

  /** A titan fighting whoever hangs on its hatch: a motor that climbs and climbs, a groan each time it fights harder, and a tick that hurries. */
  private fight(gone: number | null): void {
    const a = this.engine;
    if (gone === null) {
      if (this.stage >= 0) { a.stopLoop('struggle', 0.15); this.stage = -1; }
      return;
    }
    a.loop('struggle', 'titan_hum', { gain: 0.5 + gone * 1.3, pitch: 0.7 + gone * gone * 1.3 });
    const stage = FIGHTS.findIndex((from) => gone < from), now = stage < 0 ? FIGHTS.length : stage;
    if (now > this.stage) {
      if (this.stage >= 0) a.play('groan', { until: GIVES, pitch: 0.55 + now * 0.14, gain: 0.45 + now * 0.15 });
      this.stage = now;
      this.tickAt = Math.max(this.tickAt, a.ctx.currentTime);
    }
    if (a.ctx.currentTime < this.tickAt) return;
    a.play('dry', { pitch: 1 + gone * 0.9, gain: 0.5 + gone * 0.5 });
    this.tickAt = a.ctx.currentTime + 0.5 - gone * 0.36;
  }
  private stage = -1; private tickAt = 0;

  /** Swap, reload and draw, from what is in the player's hands. */
  private hands(f: AudioFrame): void {
    const a = this.engine;
    // Climbing in or out of a titan is not a swap: both ends must be guns.
    if (f.weapon !== this.weapon && GUN_SHOT[f.weapon!] && GUN_SHOT[this.weapon!]) a.play('swap');
    this.weapon = f.weapon;
    if (f.reloading && !this.was.reloading) a.play('reload');
    this.was.reloading = !!f.reloading;
    const draw = f.charge ? DRAW[f.weapon!] ?? null : null;
    if (draw === this.drawing) return;
    if (this.drawing) a.stop(this.drawing);
    if (draw) a.play(draw);
    this.drawing = draw;
  }

  /** A titan's signature move. It arrives as a shot from '<titan>.power'. */
  private power(e: AudioEvent, at?: Point): void {
    const a = this.engine;
    switch (e.weapon!.slice(0, -'.power'.length)) {
      case 'minigun': a.play('t_minigun_spinup', { at }); break;
      case 'railgun':
        // An enemy's charge was already booked by its warning.
        if (!at) a.play('t_rail_charge');
        a.play('t_railgun', { at, delay: BRACE });
        break;
      case 'furnace': {
        a.play('t_flame_start', { at });
        const from = e.at!, aim = e.aim!, flat = WALL_AHEAD / (Math.hypot(aim.x, aim.z) || 1);
        this.burn(`fire:${e.by}`, 'fire_ground', WALL_BURNS, { x: from.x + aim.x * flat, y: from.y - 4, z: from.z + aim.z * flat });
        break;
      }
      case 'artillery': for (let i = 0; i < 6; i++) a.play('t_missile', { at, delay: i * 0.12 }); break;
      case 'duelist': a.play('titan_melee', { at }); break;
      case 'bulwark': a.play('t_shield_charge', { at }); break;
      case 'tesla': a.play('t_tesla', { at }); break;
      case 'bomber': this.burn(`thrust:${at ? e.by : 'me'}`, 'thruster', HOP, at); break;
    }
  }

  /** A loop that stops by itself. */
  private burn(key: string, id: SfxId, seconds: number, at?: Point): void {
    this.engine.loop(key, id, { at });
    this.timed.set(key, this.engine.ctx.currentTime + seconds);
  }

  /** The nearest few drones that are moving: a parked, frozen or paused motor is quiet. */
  private buzz(): void {
    const a = this.engine, now = a.ctx.currentTime;
    for (const [id, d] of this.drones) {
      const p = this.world.defOf(id) === d.def ? this.world.posOf(id) : undefined;
      if (!p) { a.stopLoop(d.key); this.drones.delete(id); continue; }
      if (p.x !== d.x || p.y !== d.y || p.z !== d.z) { d.x = p.x; d.y = p.y; d.z = p.z; d.movedAt = now; }
      d.far = d.movedAt >= 0 && now - d.movedAt < BUZZ_HOLD ? a.distance(d) : Infinity;
    }
    for (const d of this.drones.values()) {
      let nearer = 0;
      if (d.far < Infinity) for (const o of this.drones.values()) if (o.far < d.far) nearer++;
      const on = d.far < Infinity && nearer < BUZZ;
      if (on) a.loop(d.key, d.def === 'drone' ? 'drone_buzz' : 'thruster', { at: d });
      else if (d.on) a.stopLoop(d.key);
      d.on = on;
    }
  }

  private sustain(key: string, def: { loop: SfxId; start: SfxId; stop?: SfxId }, at?: Point): void {
    const a = this.engine;
    if (!this.held.has(key)) a.play(def.start, { at });
    this.held.set(key, { until: a.ctx.currentTime + HOLD, stop: def.stop, at });
    a.loop(key, def.loop, { at });
  }
}
