// What the simulation tells the outside world. The view, audio, HUD, voice and
// hit-stop read these; upgrades do not (they hear Facts, see types.ts).
// Plain data: ids and positions, never live actors.
import type { PlayerMode } from '../player/state';
import type { Kind, PartSlot } from './types';
import type { Vec } from './vec';
import type { Element, StatusId } from './vocab';

/** What made it: an upgrade's id, or null for a direct act. Element decides colour and shape. */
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
  | ({ t: 'hit'; target: number; at: Vec; amount: number; weak: boolean; dot: boolean } & Made)
  /** A shield stopped a shot, or a deflecting body sent it back. */
  | { t: 'blocked'; who: number; at: Vec; deflected: boolean }
  | ({ t: 'died'; target: number; kind: Kind; def: string; at: Vec; vel: Vec; frozen: boolean } & Made)
  | { t: 'status'; target: number; status: StatusId; on: boolean }
  | { t: 'kneel'; titan: number; seconds: number }
  | { t: 'doomed'; titan: number; seconds: number }
  | { t: 'propBroken'; solid: number; at: Vec; push: Vec }
  // The steal loop.
  | { t: 'mode'; from: PlayerMode['k']; to: PlayerMode['k'] }
  | { t: 'grapple'; at: Vec; target: number | null }
  | { t: 'hatch'; titan: number; stage: 'ripping' | 'open' | 'thrown' }
  | { t: 'stolen'; titan: number; def: string; chain: number }
  | { t: 'code'; result: 'key' | 'wrong' | 'done'; typed: number }
  | { t: 'ult'; titan: number; def: string; at: Vec; strike: number }
  | { t: 'eject'; at: Vec; vel: Vec }
  | { t: 'chainLost'; count: number }
  | { t: 'partRipped'; part: string; slot: PartSlot }
  // Movement and warnings.
  | { t: 'move'; who: number; what: 'jump' | 'double' | 'dash' | 'slide' | 'wallrun' | 'land'; speed: number }
  | { t: 'footstep'; who: number; at: Vec; weight: number }
  | { t: 'stomp'; who: number; at: Vec; radius: number }
  /** An attack is coming. Show it on the body, on the ground or as a laser. */
  | { t: 'warn'; who: number; seconds: number; at: Vec; aim: Vec; radius: number }
  // The room.
  | { t: 'spawned'; who: number; def: string; at: Vec }
  | { t: 'arena'; stage: 'start' | 'clear' };
