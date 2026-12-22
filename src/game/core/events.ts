// What the simulation tells the outside world. The view, audio, HUD, voice and
// hit-stop read these; upgrades do not (they hear Facts, see types.ts).
// Plain data: ids and positions, never live actors.
import type { PlayerMode } from '../player/state';
import type { WeakPoint } from '../boss/rig';
import type { How, Kind, PartSlot } from './types';
import type { Vec } from './vec';
import type { BlowAction, Element, Finisher, StatusId } from './vocab';

/** What made it: a weapon, titan or upgrade id, or null when it is nothing with a name. Element decides colour and shape. */
interface Made { by: number; source: string | null; element: Element | null }

export type SimEvent =
  // Weapons and verbs. One per thing worth drawing.
  | ({ t: 'fired'; weapon: string; at: Vec; aim: Vec; lastInMag: boolean } & Made)
  /** An instant shot's path, from the eye. Draw it from the visible barrel. */
  | ({ t: 'tracer'; from: Vec; to: Vec } & Made)
  | ({ t: 'burst'; at: Vec; radius: number } & Made)
  | ({ t: 'cone'; at: Vec; aim: Vec; range: number; angle: number } & Made)
  | ({ t: 'arc'; from: Vec; to: Vec } & Made)
  | ({ t: 'pull'; at: Vec; radius: number } & Made)
  | ({ t: 'tether'; a: number; b: number; seconds: number } & Made)
  | ({ t: 'shatter'; target: number; at: Vec } & Made)
  | ({ t: 'heal'; amount: number } & Made)
  // Damage.
  | ({ t: 'hit'; target: number; at: Vec; amount: number; weak: boolean; dot: boolean; action: BlowAction | null } & Made)
  /** A shield stopped a shot, or a deflecting body sent it back. */
  | { t: 'blocked'; who: number; at: Vec; deflected: boolean }
  | ({ t: 'died'; target: number; kind: Kind; def: string; at: Vec; vel: Vec; frozen: boolean; action: BlowAction | null; how: How } & Made)
  | { t: 'status'; target: number; status: StatusId; on: boolean }
  | { t: 'kneel'; titan: number; seconds: number }
  | { t: 'doomed'; titan: number; seconds: number }
  | { t: 'propBroken'; solid: number; at: Vec; push: Vec }
  // The steal loop.
  | { t: 'mode'; from: PlayerMode['k']; to: PlayerMode['k'] }
  | { t: 'grapple'; at: Vec; target: number | null }
  /** `ticks`, with 'ripping': how much pulling it takes. */
  | { t: 'hatch'; titan: number; stage: 'ripping' | 'open' | 'thrown'; ticks?: number }
  | { t: 'stolen'; titan: number; def: string; chain: number }
  | { t: 'code'; result: 'key' | 'wrong' | 'done'; typed: number }
  | { t: 'ult'; titan: number; def: string; at: Vec; strike: number }
  | { t: 'eject'; at: Vec; vel: Vec }
  | { t: 'chainLost'; count: number }
  | { t: 'partRipped'; part: string; slot: PartSlot }
  /** A weak point of a live boss went dark, or came back. `seconds` until it does, Infinity for never. `part` is null on the Colossus's own. */
  | { t: 'bossPart'; boss: number; part: string | null; kind: WeakPoint['kind']; stage: 'broken' | 'back'; at: Vec; seconds: number }
  /** A boss coming in, before it fights: see boss/arrive.ts. Every 'omen' is nearer than the last. `part` is the one of its parts that lights up now. */
  | { t: 'arrival'; who: number; stage: 'omen' | 'burst' | 'land' | 'name' | 'part' | 'ready'; at: Vec; part: string | null }
  // On foot.
  | { t: 'reload'; who: number; weapon: string; seconds: number }
  /** The trigger was pulled on an empty gun. */
  | { t: 'dry'; who: number }
  /** F on foot: a punch, or the start of a glory kill. */
  | { t: 'melee'; who: number; glory: Finisher | null }
  /** A boot on the knee of a stunned titan, then hands on its hatch. */
  | { t: 'climb'; who: number; stage: 'knee' | 'hatch' }
  /** Worn down and staggering: open to a glory kill. */
  | { t: 'dazed'; who: number; seconds: number }
  /** You grabbed a titan that is still up, and it threw you off. */
  | { t: 'shrugged'; titan: number }
  | { t: 'swap'; weapon: string }
  /** Nothing in reach. `at` is where the hook gave up. */
  | { t: 'grappleMiss'; at: Vec }
  | { t: 'revived'; at: Vec }
  // Movement and warnings.
  | { t: 'move'; who: number; what: 'jump' | 'double' | 'dash' | 'slide' | 'wallrun' | 'mantle' | 'land'; speed: number }
  | { t: 'footstep'; who: number; at: Vec; weight: number }
  | { t: 'stomp'; who: number; at: Vec; radius: number }
  /** This body is about to attack. Show it on the body, on the ground or as a laser. */
  | { t: 'warn'; who: number; seconds: number; at: Vec; aim: Vec; radius: number }
  /** Something is falling from the sky and lands here. */
  | { t: 'pod'; id: number; at: Vec; seconds: number; radius: number; titan: boolean }
  // The room.
  | { t: 'spawned'; who: number; def: string; at: Vec }
  | { t: 'arena'; stage: 'start' | 'clear' };
