// Teaches by showing one key at the moment it is useful. No DOM: the HUD draws
// whatever `pick` returns. Things you have done a few times stop being shown.
import type { KeyAction } from '../settings';

/** What the HUD reader noticed about this moment. */
export interface Moment {
  place: 'foot' | 'air' | 'latched' | 'wreck' | 'titan' | 'busy';
  /** Seconds since the player got into, or out of, a titan. */
  settled: number;
  fighting: boolean;
  /** 0..1, or null when nothing is being ripped or climbed out of. */
  holding: number | null;
  /** The elite you are hanging on to is trying to throw you off. */
  bucked: boolean;
  /** A titan the grapple would reach right now, and whether it is stunned. */
  titanAhead: boolean; stunned: boolean;
  soldiersAhead: boolean; soldiersUnderfoot: boolean;
  attacked: boolean;
  wall: boolean;
  healthLow: boolean; ammoLow: boolean; twoGuns: boolean;
  /** In a titan. */
  hullLow: boolean; doomed: boolean; typing: boolean; powerReady: boolean; arms: string | null;
  /** The boss is dead and its parts are waiting. */
  parts: boolean; partInReach: string | null;
  doorInReach: string | null; doorsOpen: boolean;
}

export type LessonId =
  | 'move' | 'shoot' | 'jump' | 'dash' | 'wallrun' | 'slide' | 'closekill' | 'reload' | 'swap'
  | 'grapple' | 'stunned' | 'rip' | 'hangon'
  | 'drive' | 'stomp' | 'power' | 'arms' | 'code' | 'type' | 'climbout'
  | 'wreck' | 'part' | 'door' | 'doors';

export interface Lesson {
  id: LessonId;
  /** Keys to draw. Empty for plain advice. */
  keys: KeyAction[];
  hold: boolean;
  text: string;
  /** Printed in magenta, because it is about ripping something off. */
  rip: boolean;
  /** 0..1 for a key being held, otherwise null. */
  progress: number | null;
}

interface Rule {
  id: LessonId; keys: KeyAction[]; hold?: boolean; rip?: boolean;
  text: string | ((m: Moment) => string);
  /** Stops after the player has done it this many times. Left out: always shown when it applies. */
  until?: number;
  when(m: Moment): boolean;
}

const WASD: KeyAction[] = ['forward', 'left', 'back', 'right'];

/** Most urgent first. */
const RULES: readonly Rule[] = [
  { id: 'hangon', keys: [], text: 'Hang on! It is trying to shake you off', when: (m) => m.bucked },
  { id: 'rip', keys: ['use'], hold: true, rip: true, text: 'Rip the hatch open and take the titan', until: 8, when: (m) => m.place === 'latched' },
  { id: 'part', keys: ['use'], hold: true, rip: true, text: (m) => `Tear off ${m.partInReach}`, when: (m) => !!m.partInReach },
  { id: 'door', keys: ['use'], text: (m) => `Go through: ${m.doorInReach}`, when: (m) => !!m.doorInReach && m.place !== 'titan' },
  { id: 'type', keys: WASD, text: 'Press the arrows in order', until: 3, when: (m) => m.typing },
  { id: 'code', keys: ['code'], hold: true, text: 'Enter the code: your titan blows up and launches you clear', until: 6, when: (m) => m.place === 'titan' && (m.doomed || m.hullLow) && !m.typing },
  { id: 'wreck', keys: [], rip: true, text: 'Climb the wreck. Tear off one glowing part and keep it', when: (m) => m.parts && m.place !== 'titan' },
  { id: 'climbout', keys: ['use'], hold: true, text: 'Climb out. Doors are too small for a titan', until: 4, when: (m) => m.doorsOpen && m.place === 'titan' },
  { id: 'doors', keys: [], text: 'Pick a door. The sign shows what you win behind it', until: 3, when: (m) => m.doorsOpen },
  { id: 'stunned', keys: ['alt'], rip: true, text: 'That titan is stunned. Grapple to it and steal it', until: 5, when: (m) => m.stunned && m.titanAhead },
  { id: 'closekill', keys: [], text: 'Health low! Kill soldiers up close to heal', until: 6, when: (m) => m.healthLow && m.fighting && m.place !== 'titan' },
  { id: 'grapple', keys: ['alt'], text: 'Grapple onto the titan', until: 4, when: (m) => m.titanAhead },
  { id: 'dash', keys: ['dash'], text: 'Dash out of the way', until: 5, when: (m) => m.attacked && m.place !== 'latched' && m.place !== 'busy' },
  { id: 'drive', keys: ['fire'], text: 'The titan is yours. Shoot everything', until: 2, when: (m) => m.place === 'titan' && m.settled < 5 },
  { id: 'stomp', keys: ['jump'], text: 'Stomp the soldiers around your feet', until: 4, when: (m) => m.place === 'titan' && m.soldiersUnderfoot },
  { id: 'arms', keys: ['arms'], text: (m) => `Fire your boss arm: ${m.arms}`, until: 4, when: (m) => m.place === 'titan' && !!m.arms && m.fighting },
  { id: 'power', keys: ['alt'], text: "Use this titan's special power", until: 4, when: (m) => m.place === 'titan' && m.powerReady && m.fighting && m.settled > 5 },
  { id: 'move', keys: WASD, text: 'Move', until: 1, when: (m) => m.place === 'foot' && m.settled < 30 },
  { id: 'shoot', keys: ['fire'], text: 'Shoot', until: 1, when: (m) => (m.place === 'foot' || m.place === 'air') && m.soldiersAhead },
  { id: 'reload', keys: ['reload'], text: 'Reload', until: 3, when: (m) => m.place === 'foot' && m.ammoLow && !m.soldiersAhead },
  { id: 'swap', keys: ['swap'], text: 'Switch to your other weapon', until: 2, when: (m) => m.place === 'foot' && m.twoGuns && m.ammoLow },
  { id: 'jump', keys: ['jump'], text: 'Jump. Press again in the air to jump higher', until: 2, when: (m) => m.place === 'foot' && m.settled > 4 },
  { id: 'wallrun', keys: ['forward'], hold: true, text: 'Keep going along the wall to run on it', until: 3, when: (m) => m.place === 'air' && m.wall },
  { id: 'slide', keys: ['slide'], hold: true, text: 'Slide', until: 1, when: (m) => m.place === 'foot' && m.settled > 14 },
];

/** A shown prompt stays at least this long, so it can be read. */
const LEAST_SECONDS = 1.2;
/** These say what a titan can do. Out of the seat they are wrong at once. */
const SEATED: ReadonlySet<LessonId> = new Set(['drive', 'stomp', 'power', 'arms', 'code', 'type', 'climbout']);

export class Teacher {
  private readonly shown: Lesson = { id: 'move', keys: [], hold: false, text: '', rip: false, progress: null };
  private current: Rule | null = null;
  private since = 0;

  /** `done` counts how often each thing has been done. Keep it in the save, so nobody is taught twice. */
  constructor(readonly done: Partial<Record<LessonId, number>> = {}) {}

  learned(id: LessonId): void {
    this.done[id] = (this.done[id] ?? 0) + 1;
  }
  /** A new room, where the clock starts again at zero. */
  enter(): void { this.current = null; }
  /** What to show now. `now` is in seconds and only goes up within a room. The same object comes back every time. */
  pick(m: Moment, now: number): Lesson | null {
    const best = RULES.find((r) => (this.done[r.id] ?? 0) < (r.until ?? Infinity) && r.when(m)) ?? null;
    const urgent = best && this.current && RULES.indexOf(best) < RULES.indexOf(this.current);
    // Finishing the thing being taught clears it at once; otherwise it gets its moment.
    const finished = this.current && ((this.done[this.current.id] ?? 0) >= (this.current.until ?? Infinity) || (SEATED.has(this.current.id) && m.place !== 'titan'));
    if (best !== this.current && (!this.current || urgent || finished || now - this.since >= LEAST_SECONDS)) {
      this.current = best;
      this.since = now;
    }
    const r = this.current;
    if (!r) return null;
    const out = this.shown;
    out.id = r.id; out.keys = r.keys; out.hold = !!r.hold; out.rip = !!r.rip;
    // Advice that names something keeps its last wording once that thing is gone.
    if (r === best || out.text === '') out.text = typeof r.text === 'string' ? r.text : r.text(m);
    out.progress = r.hold ? m.holding : null;
    return out;
  }
}
